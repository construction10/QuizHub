import { supabase } from "./supabase.js";
const $=(selector,root=document)=>root.querySelector(selector);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=(message,error=false)=>{
 let host=document.querySelector(".toast-stack");if(!host){host=document.createElement("div");host.className="toast-stack";host.setAttribute("aria-live","polite");document.body.append(host);}
 const item=document.createElement("div");item.className="app-toast "+(error?"is-error":"is-success");
 const mark=document.createElement("span");mark.className="toast-mark";mark.textContent=error?"!":"✓";
 const copy=document.createElement("span");copy.className="toast-copy";copy.textContent=String(message||"Something went wrong.");
 item.append(mark,copy);host.append(item);requestAnimationFrame(()=>item.classList.add("is-visible"));
 setTimeout(()=>{item.classList.remove("is-visible");setTimeout(()=>item.remove(),220);},error?6500:3600);
};
export async function initStudentNotifications(user){
 const bell=$("#notification-bell");if(!bell||bell.dataset.notificationsReady==="true")return;
 bell.dataset.notificationsReady="true";const host=bell.parentElement;
 const panel=document.createElement("section");panel.className="qh-notification-panel";panel.id="qh-notification-panel";panel.hidden=true;panel.setAttribute("aria-label","Notifications");
 panel.innerHTML='<header class="qh-notification-head"><div><strong>Notifications</strong><small id="qh-notification-summary">Your latest updates</small></div><button type="button" class="text-btn" id="qh-notification-mark-all">Mark all read</button></header><div class="qh-notification-list" id="qh-notification-list"><div class="empty">Loading notifications…</div></div>';
 host.append(panel);bell.setAttribute("aria-controls",panel.id);const count=$("#notification-count");let rows=[];
 const render=()=>{
  const unread=rows.filter(x=>!x.read_at).length;count.textContent=unread>99?"99+":String(unread);count.classList.toggle("hidden",unread===0);
  $("#qh-notification-summary").textContent=unread?unread+" unread":"You're all caught up";
  $("#qh-notification-list").innerHTML=rows.length?rows.map(row=>{const n=row.notification||{};return '<button type="button" class="qh-notification-item '+(row.read_at?"is-read":"is-unread")+'" data-notification-id="'+esc(row.id)+'"><span class="qh-notification-dot"></span><span class="qh-notification-copy">'+(n.title?'<strong>'+esc(n.title)+'</strong>':'')+'<span>'+esc(n.message||"")+'</span><small>'+esc(n.created_at?new Date(n.created_at).toLocaleString():"")+'</small></span></button>';}).join(""):'<div class="empty">No notifications yet.</div>';
 };
 const load=async()=>{const {data,error}=await supabase.from("notification_recipients").select("id,read_at,created_at,notification:notifications(id,title,message,created_at)").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50);if(error)throw error;rows=data||[];render();};
 const toggle=()=>{const opening=panel.hidden;panel.hidden=!opening;bell.setAttribute("aria-expanded",String(opening));if(opening)load().catch(e=>toast(e.message||"Could not load notifications.",true));};
 bell.addEventListener("click",toggle);
 document.addEventListener("click",e=>{if(!host.contains(e.target)){panel.hidden=true;bell.setAttribute("aria-expanded","false");}});
 $("#qh-notification-list").addEventListener("click",async e=>{const item=e.target.closest("[data-notification-id]");if(!item)return;const row=rows.find(x=>x.id===item.dataset.notificationId);if(!row||row.read_at)return;const now=new Date().toISOString();const {error}=await supabase.from("notification_recipients").update({read_at:now}).eq("id",row.id).eq("user_id",user.id);if(error)return toast(error.message||"Could not update notification.",true);row.read_at=now;render();});
 $("#qh-notification-mark-all").addEventListener("click",async()=>{const ids=rows.filter(x=>!x.read_at).map(x=>x.id);if(!ids.length)return;const now=new Date().toISOString();const {error}=await supabase.from("notification_recipients").update({read_at:now}).in("id",ids).eq("user_id",user.id);if(error)return toast(error.message||"Could not mark notifications as read.",true);rows.forEach(x=>{if(!x.read_at)x.read_at=now;});render();});
 await load().catch(e=>{$("#qh-notification-list").innerHTML='<div class="empty">Notifications are not ready yet. Please contact the administrator.</div>';console.warn("Notifications could not be loaded:",e.message);});
 const channel=supabase.channel("quizhub-notifications-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notification_recipients",filter:"user_id=eq."+user.id},payload=>{if(payload.new?.user_id===user.id)load().catch(e=>console.warn("Notification refresh failed:",e.message));})\n .on("postgres_changes",{event:"DELETE",schema:"public",table:"notification_recipients"},()=>load().catch(e=>console.warn("Notification refresh failed:",e.message))).subscribe();
 window.addEventListener("beforeunload",()=>{supabase.removeChannel(channel);},{once:true});
}
