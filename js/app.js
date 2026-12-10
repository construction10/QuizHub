
import { supabase } from "./supabase.js";
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>[...root.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=(message,type="success")=>{let host=document.querySelector(".toast-stack");if(!host){host=document.createElement("div");host.className="toast-stack";host.setAttribute("aria-live","polite");document.body.append(host);}const item=document.createElement("div");item.className="app-toast "+(type==="error"?"is-error":"is-success");const mark=document.createElement("span");mark.className="toast-mark";mark.textContent=type==="error"?"!":"✓";const copy=document.createElement("span");copy.className="toast-copy";copy.textContent=String(message||"Something went wrong.");const close=document.createElement("button");close.type="button";close.className="toast-close";close.setAttribute("aria-label","Dismiss");close.textContent="×";close.onclick=()=>item.remove();item.append(mark,copy,close);host.append(item);requestAnimationFrame(()=>item.classList.add("is-visible"));setTimeout(()=>{item.classList.remove("is-visible");setTimeout(()=>item.remove(),220);},type==="error"?6500:3600);};
const msg=(el,t,bad=false)=>{if(el){el.textContent=t;el.className="notice "+(bad?"error":"success");}};
function uiDialog({title,message,value="",confirmLabel="Save",cancelLabel="Cancel",input=true,danger=false}={}){return new Promise(resolve=>{const overlay=document.createElement("div");overlay.className="ui-dialog-backdrop";const panel=document.createElement("section");panel.className="ui-dialog glass";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");const heading=document.createElement("h3");heading.textContent=title||"Please confirm";const body=document.createElement("p");body.textContent=message||"";panel.append(heading,body);let field=null;if(input){field=document.createElement("input");field.className="ui-dialog-input";field.value=value;panel.append(field);}const actions=document.createElement("div");actions.className="ui-dialog-actions";const cancel=document.createElement("button");cancel.type="button";cancel.className="btn ghost";cancel.textContent=cancelLabel;const accept=document.createElement("button");accept.type="button";accept.className="btn "+(danger?"danger":"primary");accept.textContent=confirmLabel;actions.append(cancel,accept);panel.append(actions);overlay.append(panel);document.body.append(overlay);const finish=result=>{overlay.classList.remove("is-open");setTimeout(()=>overlay.remove(),160);resolve(result);};cancel.onclick=()=>finish(null);accept.onclick=()=>finish(input?field.value:true);overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null);});overlay.addEventListener("keydown",e=>{if(e.key==="Escape")finish(null);if(e.key==="Enter"&&input){e.preventDefault();finish(field.value);}});requestAnimationFrame(()=>overlay.classList.add("is-open"));(field||accept).focus();});}
const uiPrompt=(label,value="")=>uiDialog({title:label,value});
const uiConfirm=(message,{danger=false}={})=>uiDialog({title:danger?"Delete permanently?":"Are you sure?",message,input:false,confirmLabel:danger?"Delete":"Continue",danger});
async function userOrLogin(){const {data:{user}}=await supabase.auth.getUser();if(!user){location.href="login.html";return null;}return user;}


function audienceFields(prefix){
 return '<label>Audience<select id="'+prefix+'-audience"><option value="all">All students</option><option value="O/L">O/L students</option><option value="A/L">A/L students</option><option value="grade">Selected grade</option></select></label>'+
 '<label id="'+prefix+'-grade-wrap" class="hidden">Education level<select id="'+prefix+'-grade-level"><option value="O/L">O/L</option><option value="A/L">A/L</option></select><span class="muted">Choose a grade</span><select id="'+prefix+'-grade"><option value="">All grades</option></select></label>';
}
async function setupAudienceFields(prefix,feedbackSelector){
 const audience=$("#"+prefix+"-audience"),level=$("#"+prefix+"-grade-level"),grade=$("#"+prefix+"-grade"),wrap=$("#"+prefix+"-grade-wrap");
 const loadGrades=async()=>{
  const {data:lev,error:le}=await supabase.from("education_levels").select("id").eq("code",level.value).maybeSingle();
  if(le)throw le;
  if(!lev){grade.innerHTML='<option value="">All grades</option>';return;}
  const {data:gs,error:ge}=await supabase.from("grades").select("name").eq("level_id",lev.id).eq("is_active",true).order("sort_order").order("name");
  if(ge)throw ge;
  grade.innerHTML='<option value="">All grades</option>'+(gs||[]).map(g=>'<option value="'+esc(g.name)+'">'+esc(g.name)+'</option>').join("");
 };
 audience.onchange=()=>{wrap.classList.toggle("hidden",audience.value!=="grade");if(audience.value==="grade")loadGrades().catch(e=>msg($(feedbackSelector),e.message,true));};
 level.onchange=()=>loadGrades().catch(e=>msg($(feedbackSelector),e.message,true));
}
function readAudience(prefix){
 const target=$("#"+prefix+"-audience").value;
 return {audience_level:target==="O/L"||target==="A/L"?target:target==="grade"?$("#"+prefix+"-grade-level").value:"all",
  audience_grade:target==="grade"?($("#"+prefix+"-grade").value||null):null};
}
async function studentMatchesAudience(user,level,grade){
 if(!level||level==="all")return true;
 const {data:profile,error}=await supabase.from("profiles").select("education_level,grade").eq("id",user.id).maybeSingle();
 if(error)throw error;
 return !!profile&&profile.education_level===level&&(!grade||profile.grade===grade);
}

async function showNewUserWelcome(user){
 if(user.user_metadata?.quizhub_welcome_pending!==true)return;
 try{
  const nextMetadata={...(user.user_metadata||{}),quizhub_welcome_pending:false};
  const {data,error}=await supabase.auth.updateUser({data:nextMetadata});
  if(error)throw error;
  if(data?.user)user.user_metadata=data.user.user_metadata||nextMetadata;
  await new Promise(resolve=>{
   const overlay=document.createElement("div");
   overlay.className="site-popup-backdrop quizhub-welcome-backdrop";
   overlay.setAttribute("aria-hidden","false");
   overlay.innerHTML=`<section class="site-popup-card quizhub-welcome-card" role="dialog" aria-modal="true" aria-label="Welcome to QuizHub">
    <button class="site-popup-close" type="button" aria-label="Close welcome message">×</button>
    <div class="site-popup-kicker"><span class="site-popup-brand">Quiz<span>Hub</span></span><span class="site-popup-kicker-label">WELCOME ABOARD</span></div>
    <h2>Welcome to QuizHub! 🎉</h2>
    <div class="site-popup-message">Your learning journey starts here! Explore lessons, take quizzes, track your progress and earn rewards as you learn. We’re glad to have you with us.</div>
    <button class="btn primary site-popup-dismiss" type="button">Let’s get started</button>
   </section>`;
   document.body.appendChild(overlay);
   document.body.classList.add("site-popup-open");
   let closed=false;
   const close=()=>{
    if(closed)return;closed=true;
    overlay.classList.add("is-closing");
    document.body.classList.remove("site-popup-open");
    overlay.addEventListener("transitionend",()=>overlay.remove(),{once:true});
    setTimeout(()=>overlay.remove(),320);
    document.removeEventListener("keydown",onKey);
    resolve();
   };
   const onKey=e=>{if(e.key==="Escape")close();};
   overlay.querySelectorAll(".site-popup-close,.site-popup-dismiss").forEach(button=>button.addEventListener("click",close));
   overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
   document.addEventListener("keydown",onKey);
   requestAnimationFrame(()=>overlay.classList.add("is-visible"));
  });
 }catch(error){console.warn("QuizHub new-user welcome could not be shown:",error.message);}
}
async function showActiveSitePopup(user){
 try{
  const {data:popup,error}=await supabase.from("site_popups").select("id,title,message,updated_at,audience_level,audience_grade").eq("is_active",true).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error)throw error;
  if(!popup)return;
  if(!await studentMatchesAudience(user,popup.audience_level,popup.audience_grade))return;
  const {data:{session}}=await supabase.auth.getSession();
  const sessionId=session?.access_token?.slice(-20)||"active-session";
  const seenKey="quizhub_popup_seen_"+user.id+"_"+popup.id+"_"+sessionId+"_"+(popup.updated_at||"");
  if(sessionStorage.getItem(seenKey))return;
  sessionStorage.setItem(seenKey,"1");
  const overlay=document.createElement("div");
  overlay.className="site-popup-backdrop";
  overlay.setAttribute("aria-hidden","false");
  overlay.innerHTML=`<section class="site-popup-card" role="dialog" aria-modal="true" aria-label="${esc(popup.title?.trim()||"QuizHub announcement")}">
   <button class="site-popup-close" type="button" aria-label="Close message">×</button>
   <div class="site-popup-kicker"><span class="site-popup-brand">Quiz<span>Hub</span></span><span class="site-popup-kicker-label">ANNOUNCEMENT</span></div>
   ${popup.title?.trim()?`<h2 id="site-popup-title">${esc(popup.title.trim())}</h2>`:""}
   <div class="site-popup-message">${esc(popup.message||"").replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\r?\n/g,"<br>")}</div>
   <button class="btn primary site-popup-dismiss" type="button">Got it</button>
  </section>`;
  document.body.appendChild(overlay);
  document.body.classList.add("site-popup-open");
  const close=()=>{
   overlay.classList.add("is-closing");
   document.body.classList.remove("site-popup-open");
   overlay.addEventListener("transitionend",()=>overlay.remove(),{once:true});
   setTimeout(()=>overlay.remove(),320);
   document.removeEventListener("keydown",onKey);
  };
  const onKey=e=>{if(e.key==="Escape")close();};
  overlay.querySelectorAll(".site-popup-close,.site-popup-dismiss").forEach(button=>button.addEventListener("click",close));
  overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
  document.addEventListener("keydown",onKey);
  requestAnimationFrame(()=>overlay.classList.add("is-visible"));
 }catch(error){console.warn("QuizHub popup could not be loaded:",error.message);}
}


async function initStudentNotifications(user){
 const bell=$("#notification-bell");if(!bell)return;
 const host=bell.parentElement;
 const panel=document.createElement("section");
 panel.className="qh-notification-panel";
 panel.id="qh-notification-panel";
 panel.hidden=true;
 panel.setAttribute("aria-label","Notifications");
 panel.innerHTML='<header class="qh-notification-head"><div><strong>Notifications</strong><small id="qh-notification-summary">Your latest updates</small></div><button type="button" class="text-btn" id="qh-notification-mark-all">Mark all read</button></header><div class="qh-notification-list" id="qh-notification-list"><div class="empty">Loading notifications…</div></div>';
 host.append(panel);
 bell.setAttribute("aria-controls",panel.id);
 const count=$("#notification-count");
 let rows=[];
 const render=()=>{
  const unread=rows.filter(x=>!x.read_at).length;
  count.textContent=unread>99?"99+":String(unread);
  count.classList.toggle("hidden",unread===0);
  $("#qh-notification-summary").textContent=unread?unread+" unread":"You're all caught up";
  const list=$("#qh-notification-list");
  list.innerHTML=rows.length?rows.map(row=>{
   const n=row.notification||{};
   return '<button type="button" class="qh-notification-item '+(row.read_at?"is-read":"is-unread")+'" data-notification-id="'+esc(row.id)+'"><span class="qh-notification-dot"></span><span class="qh-notification-copy"><strong>'+esc(n.title||"QuizHub notification")+'</strong><span>'+esc(n.message||"")+'</span><small>'+esc(n.created_at?new Date(n.created_at).toLocaleString():"")+'</small></span></button>';
  }).join(""):'<div class="empty">No notifications yet.</div>';
 };
 const load=async()=>{
  const {data,error}=await supabase.from("notification_recipients")
   .select("id,read_at,created_at,notification:notifications(id,title,message,created_at)")
   .eq("user_id",user.id).order("created_at",{ascending:false}).limit(50);
  if(error)throw error;
  rows=data||[];render();
 };
 const toggle=()=>{
  const opening=panel.hidden;
  panel.hidden=!opening;
  bell.setAttribute("aria-expanded",String(opening));
  if(opening)load().catch(e=>toast(e.message||"Could not load notifications.","error"));
 };
 bell.addEventListener("click",toggle);
 document.addEventListener("click",e=>{
  if(!host.contains(e.target)&&!panel.contains(e.target)){panel.hidden=true;bell.setAttribute("aria-expanded","false");}
 });
 $("#qh-notification-list").addEventListener("click",async e=>{
  const item=e.target.closest("[data-notification-id]");if(!item)return;
  const row=rows.find(x=>x.id===item.dataset.notificationId);if(!row)return;
  if(!row.read_at){
   const {error}=await supabase.from("notification_recipients").update({read_at:new Date().toISOString()}).eq("id",row.id).eq("user_id",user.id);
   if(error)return toast(error.message||"Could not update notification.","error");
   row.read_at=new Date().toISOString();render();
  }
 });
 $("#qh-notification-mark-all").addEventListener("click",async()=>{
  const ids=rows.filter(x=>!x.read_at).map(x=>x.id);if(!ids.length)return;
  const {error}=await supabase.from("notification_recipients").update({read_at:new Date().toISOString()}).in("id",ids).eq("user_id",user.id);
  if(error)return toast(error.message||"Could not mark notifications as read.","error");
  const now=new Date().toISOString();rows.forEach(x=>{if(!x.read_at)x.read_at=now;});render();
 });
 await load().catch(e=>{console.warn("Notifications could not be loaded:",e.message);$("#qh-notification-list").innerHTML='<div class="empty">Notifications are not ready yet. Please contact the administrator.</div>';});
 const channel=supabase.channel("quizhub-notifications-"+user.id)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"notification_recipients",filter:"user_id=eq."+user.id},payload=>{
   if(payload.new?.user_id===user.id)load().catch(e=>console.warn("Notification refresh failed:",e.message));
  })
  .on("postgres_changes",{event:"DELETE",schema:"public",table:"notification_recipients"},()=>load().catch(e=>console.warn("Notification refresh failed:",e.message))).subscribe();
 window.addEventListener("beforeunload",()=>{supabase.removeChannel(channel);},{once:true});
}

async function showActiveAdvertisement(user){
 let overlay=null,timer=null,waitTimer=null,firstCloseResolve,firstCloseDone=false;
 const firstClose=new Promise(resolve=>{firstCloseResolve=resolve;});
 try{
  const {data:ad,error}=await supabase.from("site_advertisements").select("id,title,image_url,display_duration_seconds,repeat_interval_seconds,max_displays,updated_at,audience_level,audience_grade").eq("is_active",true).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error)throw error;
  if(!ad)return;
  if(!await studentMatchesAudience(user,ad.audience_level,ad.audience_grade))return;
  const key="quizhub_ad_session_state_"+user.id+"_"+ad.id+"_"+(ad.updated_at||"");
  const readState=()=>{try{const value=JSON.parse(sessionStorage.getItem(key)||"null");return value&&typeof value==="object"?{count:Math.max(0,Number(value.count)||0),nextAt:Math.max(0,Number(value.nextAt)||0),disabled:value.disabled===true}:{count:0,nextAt:0,disabled:false};}catch{return {count:0,nextAt:0,disabled:false};}};
  const saveState=value=>{try{sessionStorage.setItem(key,JSON.stringify(value));}catch{}};
  const repeatSeconds=ad.repeat_interval_seconds==null?null:Math.max(10,Number(ad.repeat_interval_seconds)||10);
  const initial=readState();
  const reachedDisplayLimit=state=>ad.max_displays!==null&&ad.max_displays!==undefined&&state.count>=Number(ad.max_displays);
  if(reachedDisplayLimit(initial)||initial.disabled)return;
  // Prevent old saved states from replaying an already displayed ad immediately after refresh.
  if(initial.count>0&&!initial.nextAt){if(repeatSeconds===null){initial.disabled=true;saveState(initial);return;}initial.nextAt=Date.now()+repeatSeconds*1000;saveState(initial);}
  const openAd=()=>{
   const state=readState();
   if(state.disabled||reachedDisplayLimit(state))return;
   const delay=Math.max(0,(state.nextAt||0)-Date.now());
   if(delay>0){waitTimer=setTimeout(openAd,Math.min(delay,2147480000));return;}
   if(document.body.classList.contains("site-popup-open")){waitTimer=setTimeout(openAd,1200);return;}
   const count=state.count+1;
   const duration=Math.max(1,Number(ad.display_duration_seconds)||1);
   // Save immediately so refreshing while the ad is open cannot replay it.
   saveState({count,nextAt:repeatSeconds===null?0:Date.now()+(duration+repeatSeconds)*1000,disabled:repeatSeconds===null});
   supabase.from("site_advertisement_views").insert({advertisement_id:ad.id,user_id:user.id}).then(({error:viewError})=>{if(viewError)console.warn("Advertisement view could not be recorded:",viewError.message);});
   overlay=document.createElement("div");
   overlay.className="site-popup-backdrop quizhub-ad-backdrop";
   overlay.setAttribute("aria-hidden","false");
   overlay.innerHTML='<section class="site-popup-card quizhub-ad-card" role="dialog" aria-modal="true" aria-label="QuizHub advertisement">'+
    '<div class="site-popup-kicker"><span class="site-popup-brand">Quiz<span>Hub</span></span><span class="site-popup-kicker-label">ADVERTISEMENT</span></div>'+
    '<div class="quizhub-ad-image-wrap"><img class="quizhub-ad-image" src="'+esc(ad.image_url)+'" alt="QuizHub advertisement" loading="eager"></div>'+(ad.title?'<h2 class="quizhub-ad-title">'+esc(ad.title)+'</h2>':'')+
    '<div class="quizhub-ad-countdown" aria-live="polite">Please wait <strong>'+duration+'</strong> seconds…</div>'+
    '<button class="btn primary site-popup-dismiss quizhub-ad-close" type="button" disabled hidden>Close advertisement</button></section>';
   document.body.appendChild(overlay);
   document.body.classList.add("site-popup-open");
   requestAnimationFrame(()=>overlay.classList.add("is-visible"));
   const closeButton=overlay.querySelector(".quizhub-ad-close");
   const countdown=overlay.querySelector(".quizhub-ad-countdown strong");
   let remaining=duration;
   const tick=()=>{remaining--;if(countdown)countdown.textContent=String(Math.max(0,remaining));if(remaining<=0){clearInterval(timer);timer=null;closeButton.disabled=false;closeButton.hidden=false;overlay.querySelector(".quizhub-ad-countdown").textContent="You can now close this advertisement.";closeButton.focus();}};
   timer=setInterval(tick,1000);
   const close=()=>{
    if(closeButton.disabled)return;
    clearInterval(timer);timer=null;overlay.classList.add("is-closing");document.body.classList.remove("site-popup-open");
    overlay.addEventListener("transitionend",()=>overlay?.remove(),{once:true});setTimeout(()=>overlay?.remove(),320);
    if(!firstCloseDone){firstCloseDone=true;firstCloseResolve();}
    const nextCount=readState().count;
    if(repeatSeconds!==null&&!reachedDisplayLimit({count:nextCount})){const nextAt=Date.now()+repeatSeconds*1000;saveState({count:nextCount,nextAt,disabled:false});waitTimer=setTimeout(openAd,repeatSeconds*1000);}
    else saveState({count:nextCount,nextAt:0,disabled:true});
   };
   closeButton.addEventListener("click",close);
   overlay.addEventListener("click",e=>{if(e.target===overlay&&!closeButton.disabled)close();});
   const onKey=e=>{if(e.key==="Escape"&&!closeButton.disabled)close();};
   document.addEventListener("keydown",onKey);
   overlay.addEventListener("transitionend",e=>{if(e.target===overlay&&overlay.classList.contains("is-closing"))document.removeEventListener("keydown",onKey);});
  };
  const wait=Math.max(0,(initial.nextAt||0)-Date.now());
  if(wait)waitTimer=setTimeout(openAd,Math.min(wait,2147480000));else openAd();
  await firstClose;
 }catch(error){console.warn("QuizHub advertisement could not be loaded:",error.message);}
}
async function logout(){await supabase.auth.signOut();location.href="index.html";}
$$("[data-logout]").forEach(x=>x.addEventListener("click",e=>{e.preventDefault();logout()}));

const dashboardNav=$$(".topbar nav a[href^='#']");
function updateDashboardNav(){
 const current=location.hash||"#learning";
 dashboardNav.forEach(link=>{
  const active=link.getAttribute("href")===current;
  link.classList.toggle("active",active);
  if(active)link.setAttribute("aria-current","page");
  else link.removeAttribute("aria-current");
 });
}
dashboardNav.forEach(link=>link.addEventListener("click",()=>{
 const target=link.getAttribute("href");
 dashboardNav.forEach(item=>item.classList.toggle("active",item===link));
 if(target===location.hash)updateDashboardNav();
}));
window.addEventListener("hashchange",updateDashboardNav);
updateDashboardNav();

function startStudentPresence(user){
 let busy=false;
 const heartbeat=async()=>{
  if(busy||document.hidden)return;
  busy=true;
  try{
   const {error}=await supabase.from("student_presence").upsert(
    {user_id:user.id,last_seen_at:new Date().toISOString()},
    {onConflict:"user_id"}
   );
   if(error)console.warn("Student online status could not be updated:",error.message);
  }catch(error){console.warn("Student online status could not be updated:",error.message);}
  finally{busy=false;}
 };
 heartbeat();
 setInterval(heartbeat,25000);
 window.addEventListener("focus",heartbeat);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)heartbeat();});
}
async function profile(user){const {data,error}=await supabase.from("profiles").select("*").eq("id",user.id).maybeSingle();if(error)throw error;return data||{full_name:user.user_metadata?.full_name||"",education_level:user.user_metadata?.education_level||"O/L",grade:user.user_metadata?.grade||""};}
async function levels(){const {data,error}=await supabase.from("education_levels").select("*").eq("is_active",true).order("code");if(error)throw error;return data||[];}
async function grades(levelId){const {data,error}=await supabase.from("grades").select("*").eq("level_id",levelId).eq("is_active",true).order("sort_order").order("name");if(error)throw error;return data||[];}
function options(items,selected="",placeholder="Choose…"){return `<option value="">${placeholder}</option>`+items.map(x=>`<option value="${esc(x.id)}" data-name="${esc(x.name||x.title||x.code)}" data-code="${esc(x.code||"")}" ${x.id===selected?"selected":""}>${esc(x.name||x.title||x.code)}</option>`).join("");}
async function initAuth(){
 const form=$("#login-form");
 // If a valid session already exists, skip the login form and continue to the dashboard.
 if(form){
  const {data:{session},error}=await supabase.auth.getSession();
  if(!error&&session){
   location.replace("student-dashboard.html");
   return;
  }
 }
 if(form)form.addEventListener("submit",async e=>{
  e.preventDefault();const b=$("button[type=submit]",form);b.disabled=true;
  try{
   const email=$("#login-email").value.trim();
   const {error}=await supabase.auth.signInWithPassword({email,password:$("#login-password").value});
   if(error)throw error;
   location.href="student-dashboard.html";
  }catch(x){msg($("#auth-message"),x.message||"Unable to sign in. Please check your email and password.",true);}
  finally{b.disabled=false;}
 });
 const sf=$("#signup-form");
 if(sf){
  const lv=$("#signup-level"),gr=$("#signup-grade"),stream=$("#signup-stream"),gradeWrap=$("#signup-grade-wrap"),streamWrap=$("#signup-stream-wrap"),submit=$("button[type=submit]",sf);
  gr.disabled=true;stream.disabled=true;
  try{
   const ls=await levels();
   if(!ls.length)throw Error("No active education categories were found. Please contact the site administrator.");
   lv.innerHTML='<option value="">Choose level</option>'+ls.map(x=>`<option value="${x.id}" data-code="${esc(x.code)}">${esc(x.code)} — ${esc(x.name)}</option>`).join("");
   submit.disabled=false;
  }catch(e){msg($("#signup-message"),"Cannot load O/L and A/L categories. The database permissions need to be fixed. "+e.message,true);submit.disabled=true;}
  lv.addEventListener("change",async()=>{
   const code=lv.selectedOptions[0]?.dataset.code;
   gradeWrap.classList.toggle("hidden",code==="A/L");streamWrap.classList.toggle("hidden",code!=="A/L");
   gr.required=code==="O/L";stream.required=code==="A/L";
   gr.value="";stream.value="";gr.disabled=true;stream.disabled=true;
   try{
    if(code==="A/L"){
     const {data,error}=await supabase.from("subject_streams").select("id,name").is("grade_id",null).eq("is_active",true).order("name");if(error)throw error;
     stream.innerHTML=options(data||[],"","Choose A/L stream");stream.disabled=!(data||[]).length;
     if(!(data||[]).length)msg($("#signup-message"),"No A/L streams are available yet. Please contact the administrator.",true);
    }else if(code==="O/L"){
     const gs=await grades(lv.value);gr.innerHTML=options(gs,"","Choose O/L grade");gr.disabled=!gs.length;
     if(!gs.length)msg($("#signup-message"),"No O/L grades have been added yet.",true);
    }else{
     gr.innerHTML='<option value="">Choose O/L grade</option>';stream.innerHTML='<option value="">Choose A/L stream</option>';
    }
   }catch(e){msg($("#signup-message"),"Could not load education options: "+e.message,true);}
  });
  sf.addEventListener("submit",async e=>{
   e.preventDefault();const b=$("button[type=submit]",sf);if(b.disabled)return;b.disabled=true;
   try{
    const code=lv.selectedOptions[0]?.dataset.code;
    if(!lv.value||!code)throw Error("Please select your education category.");
    const isAL=code==="A/L",gradeName=isAL?null:gr.selectedOptions[0]?.dataset.name,streamId=isAL?stream.value:null;
    if(isAL&&!streamId)throw Error("Please select your A/L subject stream.");
    if(!isAL&&!gr.value)throw Error("Please select your O/L grade.");
    if($("#signup-password").value!==$("#signup-confirm").value)throw Error("Passwords do not match.");
    const fullName=$("#signup-name").value.trim(),email=$("#signup-email").value.trim();
    const {data,error}=await supabase.auth.signUp({email,password:$("#signup-password").value,options:{emailRedirectTo:new URL("index.html",location.href).href,data:{full_name:fullName,education_level:code,grade:gradeName,subject_stream_id:streamId,quizhub_welcome_pending:true}}});
    if(error)throw error;
    if(!data.user)throw Error("The account could not be created. Please try again.");
    if(data.session){
     const {error:pe}=await supabase.from("profiles").upsert({id:data.user.id,full_name:fullName,education_level:code,grade:gradeName,subject_stream_id:streamId,updated_at:new Date().toISOString()});
     if(pe)console.warn("Profile upsert warning; the database signup trigger should create the profile:",pe.message);
     msg($("#signup-message"),"Account created successfully. Redirecting to your dashboard…");
     setTimeout(()=>location.href="student-dashboard.html",900);
    }else{
     msg($("#signup-message"),"Account created. Please check your email (including Spam) and confirm your email address, then return here to sign in.");
     b.disabled=false;
    }
   }catch(x){msg($("#signup-message"),x.message||"Account creation failed. Please try again.",true);b.disabled=false;}
  });
 }
 const rf=$("#reset-form");
 if(rf)rf.addEventListener("submit",async e=>{
  e.preventDefault();const b=$("button[type=submit]",rf);b.disabled=true;
  try{
   const redirectTo=new URL("reset-password.html",location.href).href;
   const {error}=await supabase.auth.resetPasswordForEmail($("#reset-email").value.trim(),{redirectTo});
   if(error)throw error;
   msg($("#reset-message"),"If the account exists, a password reset link has been sent. Check your inbox and Spam folder.");
  }catch(x){msg($("#reset-message"),x.message,true);}
  finally{b.disabled=false;}
 });
 const pf=$("#update-password-form");
 if(pf){
  const {data:{session},error}=await supabase.auth.getSession();
  if(error||!session){msg($("#password-message"),"This reset link is invalid or has expired. Please request a new password reset link.",true);$("button[type=submit]",pf).disabled=true;}
  pf.addEventListener("submit",async e=>{
   e.preventDefault();const b=$("button[type=submit]",pf);b.disabled=true;
   try{
    const password=$("#new-password").value;
    if(password.length<6)throw Error("Use at least 6 characters for your new password.");
    if(password!==$("#confirm-new-password").value)throw Error("Passwords do not match.");
    const {error:ue}=await supabase.auth.updateUser({password});if(ue)throw ue;
    msg($("#password-message"),"Password updated successfully. Redirecting to sign in…");
    await supabase.auth.signOut();setTimeout(()=>location.href="login.html",1000);
   }catch(x){msg($("#password-message"),x.message,true);b.disabled=false;}
  });
 }
}
async function initStudent(){
 const root=$("#student-app");if(!root)return;
 try{
 const user=await userOrLogin();if(!user)return;
 startStudentPresence(user);
 let p=await profile(user);
 const ls=await levels();
 let selectedLevel=ls.find(x=>x.code===p.education_level)||ls[0];
 let selectedGrades=selectedLevel?.code==="O/L"?await grades(selectedLevel.id):[];
 let selectedGrade=selectedLevel?.code==="O/L"?(selectedGrades.find(x=>x.name===p.grade)||selectedGrades[0]||null):null;
 let selectedStreamId=p.subject_stream_id||localStorage.getItem("quizhub_stream_"+user.id)||"";
 const streamKey="quizhub_stream_"+user.id;
 root.innerHTML=`
 <div id="student-dashboard-content">
 <section class="glass welcome"><div><span class="eyebrow">STUDENT SPACE</span><h1>Welcome, ${esc(p.full_name||user.email)} 👋</h1><p>Choose a lesson and keep building your knowledge.</p></div><span class="chip" id="education-summary">${p.education_level==="A/L"?"A/L · Choose stream":p.education_level==="O/L"?"O/L · Grade "+esc(p.grade||"—"):"Select education"}</span></section>
 <section class="glass rewards-overview" id="rewards-overview" aria-label="Your XP and level progress">
  <div class="rewards-overview-head"><div><span class="eyebrow">YOUR QUIZHUB REWARDS</span><h2>⭐ XP &amp; Level Progress</h2><p>Complete different quizzes, build a study streak and unlock rewards.</p></div><span class="rewards-level-pill" id="rewards-level-pill">Level 1</span></div>
  <div class="rewards-stat-grid">
   <article class="rewards-stat"><span>⭐ Total XP</span><strong id="rewards-total-xp">0 XP</strong></article>
   <article class="rewards-stat"><span>🎯 Current level</span><strong id="rewards-level-name">Beginner</strong></article>
   <article class="rewards-stat"><span>🔥 Daily streak</span><strong id="rewards-current-streak">0 days</strong></article>
   <article class="rewards-stat"><span>🏅 Quizzes completed</span><strong id="rewards-quiz-count">0</strong></article>
  </div>
  <div class="rewards-progress-area"><div class="rewards-progress-label"><strong id="rewards-next-level">Next: Learner</strong><span id="rewards-progress-text">0 / 100 XP</span></div><div class="rewards-progress-track"><span id="rewards-progress-fill"></span></div></div>
  <div class="rewards-activity"><strong>Recent XP activity</strong><div id="rewards-activity-list"><span class="muted">Loading rewards…</span></div></div>
  <div class="rewards-badge-action"><span>Track your achievements and unlocked rewards.</span><button class="btn ghost small" id="open-badge-gallery" type="button">🏅 Badge Gallery <span aria-hidden="true">↗</span></button></div>
 </section>
 <div class="badge-gallery-modal-backdrop" id="badge-gallery-modal" aria-hidden="true">
  <section class="badge-gallery-modal" role="dialog" aria-modal="true" aria-labelledby="badge-gallery-title">
   <header class="badge-gallery-modal-head"><div><span class="eyebrow">YOUR ACHIEVEMENTS</span><h2 id="badge-gallery-title">🏅 Badge Gallery</h2><p>Unlock badges as you reach learning milestones.</p></div><span class="badge-gallery-count" id="badge-gallery-count">0 / 6 earned</span><button class="badge-gallery-modal-close" type="button" aria-label="Close Badge Gallery">×</button></header>
   <div class="badge-gallery-grid" id="badge-gallery-grid"><div class="empty">Loading your badges…</div></div>
   <p class="badge-gallery-note" id="badge-gallery-note">Complete quizzes to start unlocking badges.</p>
  </section>
 </div>
 <section class="glass analytics-intro" id="analytics"><div class="section-title"><div><span class="eyebrow">QUIZHUB INSIGHTS</span><h2><span class="qh-inline-icon" aria-hidden="true">📊</span> Analytics & Leaderboard</h2><p class="muted">Your performance, platform activity and top student rankings.</p></div><button class="btn ghost small" id="refresh-analytics" type="button">↻ Refresh</button></div><div id="analytics-content"><div class="empty">Loading analytics…</div></div></section>
 <section class="glass profile-panel" id="education">
  <div class="section-title"><div><span class="eyebrow">LEARNING PROFILE</span><h2><span class="qh-inline-icon" aria-hidden="true">🎓</span> Education settings</h2><p class="muted">Choose O/L grade or A/L subject stream.</p></div></div>
  <form id="education-form" class="profile-grid">
   <label>Education category<select id="education-level" required>${options(ls.map(x=>({id:x.id,name:x.code+" — "+x.name,code:x.code})),selectedLevel?.id||"","Choose category")}</select></label>
   <label id="education-grade-field">Grade<select id="education-grade" required>${options(selectedGrades,selectedGrade?.id||"","Choose O/L grade")}</select></label>
   <label id="stream-field" class="education-conditional">Subject stream<select id="education-stream"><option value="">Choose subject stream</option></select></label>
   <div class="form-end"><button class="btn primary" id="save-education">Save education settings</button><span id="education-message" aria-live="polite"></span></div>
  </form>
 </section>

 <section id="learning"><div class="section-title"><div><span class="eyebrow">LEARNING LIBRARY</span><h2><span class="qh-inline-icon" aria-hidden="true">📚</span> Your subjects & lessons</h2></div></div>
 <div id="learning-tree" class="tree-grid"><div class="empty">Loading your learning library…</div></div></section>
 <section class="glass" id="history"><div class="section-title"><div><span class="eyebrow">YOUR ACTIVITY</span><h2><span class="qh-inline-icon" aria-hidden="true">📈</span> Quiz history</h2></div></div><div id="history-list">Loading results…</div></section>

 </div><section class="glass mobile-leaderboard-view hidden" id="mobile-leaderboard-view"></section>
 <div class="profile-modal-backdrop" id="profile-modal" aria-hidden="true">
  <section class="profile-modal glass" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
   <header class="profile-modal-header"><div><span class="eyebrow">YOUR ACCOUNT</span><h2 id="profile-modal-title">Profile settings</h2><p class="muted">Manage your QuizHub profile and learning details.</p></div><button type="button" class="profile-modal-close" id="close-profile-modal" aria-label="Close">×</button></header>
   <div class="profile-modal-body">
    <section class="profile-avatar-editor"><div class="profile-avatar-preview" id="profile-avatar-preview"></div><div><strong id="profile-display-name">${esc(p.full_name||"Student")}</strong><span>${esc(user.email||"")}</span><div class="profile-avatar-actions"><label class="btn ghost avatar-upload-label" for="profile-avatar-file">Change photo</label><button class="btn ghost remove-avatar-btn" type="button" id="remove-profile-avatar" >Remove photo</button><input id="profile-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><small>JPG, PNG or WEBP · up to 3 MB</small></div></div></section>
    <section class="profile-modal-section"><span class="eyebrow">PERSONAL INFORMATION</span><form id="profile-form" class="profile-grid"><label>Full name<input id="p-name" value="${esc(p.full_name)}" required maxlength="80"></label><label>Email address<input value="${esc(user.email)}" disabled></label><div class="form-end"><button class="btn primary">Save profile</button><span id="profile-message" aria-live="polite"></span></div></form></section>

    <section class="profile-modal-section profile-account-links"><span class="eyebrow">QUICK LINKS</span><div class="profile-account-actions"><a class="btn ghost" href="admin-dashboard.html">Admin</a><button class="btn ghost" type="button" id="profile-logout">Log out</button></div></section>

    <section class="profile-modal-section"><span class="eyebrow">ACCOUNT SECURITY</span><h3>Change password</h3><form id="profile-password-form" class="profile-grid"><label>New password<input id="profile-new-password" type="password" minlength="6" autocomplete="new-password" required></label><label>Confirm new password<input id="profile-confirm-password" type="password" minlength="6" autocomplete="new-password" required></label><div class="form-end"><button class="btn ghost">Update password</button><span id="profile-password-message" aria-live="polite"></span></div></form></section>

    <section class="profile-modal-section profile-feedback-section">
     <span class="eyebrow">YOUR VOICE MATTERS</span>
     <h3>Give Feedback</h3>
     <p class="muted">Share a suggestion or report a problem to help us improve QuizHub.</p>
     <form id="profile-feedback-form" class="profile-feedback-form">
      <label for="profile-feedback-category">Feedback type
       <select id="profile-feedback-category" required>
        <option value="">Choose feedback type</option>
        <option value="Suggestion">Suggestion</option>
        <option value="Problem">Report a Problem</option>
        <option value="Other">Other</option>
       </select>
      </label>
      <label for="profile-feedback-message">Your feedback
       <textarea id="profile-feedback-message" rows="3" maxlength="1500" placeholder="Write your feedback here..." required></textarea>
      </label>
      <div class="profile-feedback-actions">
       <button class="btn ghost" type="submit" id="profile-feedback-submit">Send Feedback</button>
       <span id="profile-feedback-status" aria-live="polite"></span>
      </div>
     </form>
    </section>
   </div>
  </section>
 </div>`;

  async function loadRewards(){
   const host=$("#badge-gallery-grid");
   try{
    const {data,error}=await supabase.rpc("get_my_rewards");
    if(error)throw error;
    const rewards=data||{},xp=Math.max(0,Number(rewards.total_xp)||0);
    const levels=[{name:"Beginner",min:0},{name:"Learner",min:100},{name:"Explorer",min:250},{name:"Achiever",min:450},{name:"Expert",min:700},{name:"Champion",min:1000},{name:"Master",min:1500},{name:"Legend",min:2200},{name:"Grand Master",min:3000}];
    let current=0;for(let i=0;i<levels.length;i++){if(xp>=levels[i].min)current=i;}
    const next=levels[Math.min(current+1,levels.length-1)];
    const currentLevel=levels[current],isMax=current===levels.length-1;
    const progress=isMax?100:Math.max(0,Math.min(100,((xp-currentLevel.min)/(next.min-currentLevel.min))*100));
    $("#rewards-total-xp").textContent=xp.toLocaleString()+" XP";
    $("#rewards-level-name").textContent=currentLevel.name;
    $("#rewards-level-pill").textContent="LEVEL "+(current+1);
    $("#rewards-current-streak").textContent=(Number(rewards.current_streak)||0)+" days";
    $("#rewards-quiz-count").textContent=Number(rewards.quiz_count)||0;
    $("#rewards-next-level").textContent=isMax?"Maximum level reached":"Next: "+next.name;
    $("#rewards-progress-text").textContent=isMax?xp.toLocaleString()+" XP total":xp.toLocaleString()+" / "+next.min.toLocaleString()+" XP";
    $("#rewards-progress-fill").style.width=progress+"%";
    const transactions=Array.isArray(rewards.transactions)?rewards.transactions:[];
    $("#rewards-activity-list").innerHTML=transactions.length?transactions.map(t=>'<div class="rewards-activity-row"><span>'+esc(t.reason||"QuizHub reward")+'</span><strong>+'+Number(t.amount||0)+' XP</strong></div>').join(""):'<span class="muted">Your XP activity will appear here after your first quiz.</span>';
    const badges=Array.isArray(rewards.badges)?rewards.badges:[];
    const earned=badges.filter(b=>b.earned).length;
    $("#badge-gallery-count").textContent=earned+" / "+badges.length+" earned";
    host.innerHTML=badges.map(b=>'<article class="badge-preview-card '+(b.earned?"is-earned":"is-locked")+'"><span class="badge-preview-icon">'+esc(b.icon||"🏅")+'</span><strong>'+esc(b.name)+'</strong><small>'+esc(b.description)+'</small><span class="badge-preview-status">'+(b.earned?"✓ Earned":"🔒 Locked")+'</span></article>').join("");
    $("#badge-gallery-note").textContent=earned?"Great work! Keep learning to unlock the remaining badges.":"Complete different quizzes and build your streak to unlock these badges.";
   }catch(error){
    $("#rewards-total-xp").textContent="—";
    $("#rewards-level-name").textContent="Setup needed";
    $("#rewards-activity-list").innerHTML='<span class="muted">XP rewards are not ready yet. Run QUIZHUB_XP_REWARDS_SETUP.sql in Supabase SQL Editor, then refresh this page.</span>';
    if(host)host.innerHTML='<div class="empty">Badge progress will appear after the Supabase rewards setup is completed.</div>';
    console.warn("QuizHub rewards could not be loaded:",error.message);
   }
  }
  loadRewards();
  const badgeModal=$("#badge-gallery-modal");
  if(badgeModal){
   document.body.appendChild(badgeModal);
   const openBadges=()=>{badgeModal.classList.add("is-open");badgeModal.setAttribute("aria-hidden","false");document.body.classList.add("badge-gallery-modal-open");badgeModal.querySelector(".badge-gallery-modal-close")?.focus();};
   const closeBadges=()=>{badgeModal.classList.remove("is-open");badgeModal.setAttribute("aria-hidden","true");document.body.classList.remove("badge-gallery-modal-open");$("#open-badge-gallery")?.focus();};
   $("#open-badge-gallery")?.addEventListener("click",openBadges);
   badgeModal.querySelector(".badge-gallery-modal-close")?.addEventListener("click",closeBadges);
   badgeModal.addEventListener("click",e=>{if(e.target===badgeModal)closeBadges();});
   document.addEventListener("keydown",e=>{if(e.key==="Escape"&&badgeModal.classList.contains("is-open"))closeBadges();});
  }
  root.addEventListener("click",e=>{if(e.target.closest("[data-open-mobile-leaderboard]")){$("#student-dashboard-content").classList.add("hidden");$("#mobile-leaderboard-view").classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"});}if(e.target.closest("[data-close-mobile-leaderboard]")){$("#mobile-leaderboard-view").classList.add("hidden");$("#student-dashboard-content").classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"});}});
 $("#profile-form").onsubmit=async e=>{e.preventDefault();try{const fullName=$("#p-name").value.trim();if(!fullName)throw Error("Please enter your name.");const {error}=await supabase.from("profiles").upsert({id:user.id,full_name:fullName,updated_at:new Date().toISOString()});if(error)throw error;p={...p,full_name:fullName};$("#profile-display-name").textContent=fullName;$(".welcome h1").textContent="Welcome, "+fullName+" 👋";msg($("#profile-message"),"Profile saved.");}catch(x){msg($("#profile-message"),x.message,true)}};

 const modal=$("#profile-modal"),avatarButton=$("#profile-avatar-trigger");
 // Keep the dialog outside the dashboard layout so parent overflow/stacking styles cannot clip it.
 document.body.appendChild(modal);
 showNewUserWelcome(user).finally(()=>showActiveAdvertisement(user).finally(()=>showActiveSitePopup(user)));
 initStudentNotifications(user).catch(error=>console.warn("QuizHub notifications could not start:",error.message));
 const avatarMarkup=()=>p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="Profile avatar">':'<span aria-hidden="true">'+esc((p.full_name||user.email||"S").trim().charAt(0).toUpperCase())+'</span>';
 const paintAvatar=()=>{const mark=avatarMarkup();$("#profile-avatar-preview").innerHTML=mark;avatarButton.innerHTML=mark;};
 paintAvatar();
 const openProfile=()=>{modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.classList.add("profile-modal-open");};
 const closeProfile=()=>{modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");document.body.classList.remove("profile-modal-open");};
 avatarButton?.addEventListener("click",openProfile);
 $("#profile-logout").addEventListener("click",logout);
 $("#remove-profile-avatar").addEventListener("click",async()=>{
  if(!p.avatar_url)return toast("There is no profile photo to remove.","error");
  const button=$("#remove-profile-avatar");button.disabled=true;
  try{
   const {error}=await supabase.from("profiles").update({avatar_url:null,updated_at:new Date().toISOString()}).eq("id",user.id);
   if(error)throw error;
   p={...p,avatar_url:null};paintAvatar();toast("Profile photo removed.");
  }catch(x){toast(x.message||"Could not remove profile photo.","error");}
  finally{button.disabled=false;}
 });
 $("#close-profile-modal").onclick=closeProfile;
 modal.addEventListener("click",e=>{if(e.target===modal)closeProfile();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("is-open"))closeProfile();});
 $("#profile-avatar-file").onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
   if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Please choose a JPG, PNG or WEBP image.");
   if(file.size>3*1024*1024)throw Error("Please choose an image smaller than 3 MB.");
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
   const path=user.id+"/"+Date.now()+"."+ext;
   const {error:uploadError}=await supabase.storage.from("quizhub-avatars").upload(path,file,{upsert:true,contentType:file.type});
   if(uploadError)throw uploadError;
   const {data:publicData}=supabase.storage.from("quizhub-avatars").getPublicUrl(path);
   const avatarUrl=publicData?.publicUrl;
   const {error:updateError}=await supabase.from("profiles").upsert({id:user.id,avatar_url:avatarUrl,updated_at:new Date().toISOString()});
   if(updateError)throw updateError;
   p={...p,avatar_url:avatarUrl};paintAvatar();toast("Profile photo updated.");
  }catch(x){toast(x.message||"Could not upload profile photo.","error");}
  finally{e.target.value="";}
 };
 $("#profile-password-form").onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,b=$("button[type=submit]",form);b.disabled=true;
  try{
   const password=$("#profile-new-password").value;
   if(password.length<6)throw Error("Use at least 6 characters for your new password.");
   if(password!==$("#profile-confirm-password").value)throw Error("Passwords do not match.");
   const {error}=await supabase.auth.updateUser({password});if(error)throw error;
   form.reset();msg($("#profile-password-message"),"Password updated successfully.");
  }catch(x){msg($("#profile-password-message"),x.message,true);}
  finally{b.disabled=false;}
 };
 $("#profile-feedback-form").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=$("#profile-feedback-submit"),status=$("#profile-feedback-status");
  const category=$("#profile-feedback-category").value;
  const message=$("#profile-feedback-message").value.trim();
  if(!category||!message){msg(status,"Please choose a feedback type and enter your feedback.",true);return;}
  button.disabled=true;
  try{
   const {error}=await supabase.from("feedback").insert({user_id:user.id,category,message});
   if(error)throw error;
   form.reset();
   msg(status,"Thank you! Your feedback has been sent.");
  }catch(x){
   msg(status,x.message||"Could not send feedback. Please try again.",true);
  }finally{
   button.disabled=false;
  }
 });
 const isAL=()=>$("#education-level").selectedOptions[0]?.dataset.code==="A/L";
 async function loadEducationStreams(){
  if(!isAL()){
   selectedStreamId="";
   $("#stream-field").classList.add("hidden");
   $("#education-stream").innerHTML='<option value="">Not required for O/L</option>';
   $("#education-stream").disabled=true;
   return;
  }
  $("#stream-field").classList.remove("hidden");
  $("#education-stream").disabled=false;
  const {data,error}=await supabase.from("subject_streams").select("id,name").is("grade_id",null).eq("is_active",true).order("name");
  if(error)throw error;
  const streams=data||[];
  const saved=streams.some(x=>x.id===selectedStreamId)?selectedStreamId:"";
  selectedStreamId=saved||"";
  $("#education-stream").innerHTML=options(streams,selectedStreamId,"Choose subject stream");
  const selected=streams.find(x=>x.id===selectedStreamId);
  $("#education-summary").textContent=selected?"A/L · "+selected.name:"A/L · Choose stream";
 }
 async function loadEducationGrades(preferredName=""){
  if(isAL()){
   selectedGrades=[];selectedGrade=null;
   $("#education-grade-field").classList.add("hidden");
   $("#education-grade").innerHTML='<option value="">Not required for A/L</option>';
   $("#education-grade").required=false;
  }else{
   selectedGrades=await grades($("#education-level").value);
   selectedGrade=selectedGrades.find(x=>x.name===preferredName)||selectedGrades[0]||null;
   $("#education-grade-field").classList.remove("hidden");
   $("#education-grade").required=true;
   $("#education-grade").innerHTML=options(selectedGrades,selectedGrade?.id||"","Choose O/L grade");
  }
  await loadEducationStreams();
 }
 $("#education-level").onchange=async()=>{
  selectedStreamId="";selectedGrade=null;
  try{await loadEducationGrades();await loadTree();}catch(x){msg($("#education-message"),x.message,true);}
 };
 $("#education-grade").onchange=async()=>{
  selectedGrade=selectedGrades.find(x=>x.id===$("#education-grade").value)||null;
  try{await loadTree();}catch(x){msg($("#education-message"),x.message,true);}
 };
 $("#education-stream").onchange=async()=>{
  selectedStreamId=$("#education-stream").value;
  loadTree().catch(x=>msg($("#education-message"),x.message,true));
 };
 try{
  if(isAL()){$("#education-grade-field").classList.add("hidden");$("#education-grade").required=false;$("#education-grade").innerHTML='<option value="">Not required for A/L</option>';}
  else{$("#education-grade-field").classList.remove("hidden");$("#education-grade").required=true;}
  await loadEducationStreams();
 }catch(x){msg($("#education-message"),"Could not load education streams/subjects: "+x.message,true);}
 $("#education-form").onsubmit=async e=>{
  e.preventDefault();
  const level=$("#education-level").selectedOptions[0],grade=$("#education-grade").selectedOptions[0],stream=$("#education-stream").selectedOptions[0];
  const b=$("#save-education");b.disabled=true;
  try{
   if(!level?.value)throw Error("Please select your education category.");
   const isLevelAL=level.dataset.code==="A/L";
   if(isLevelAL&&!stream?.value)throw Error("For A/L, please select your subject stream.");
   if(!isLevelAL&&!grade?.value)throw Error("For O/L, please select your grade.");
   const streamId=isLevelAL?stream.value:null,gradeName=isLevelAL?null:(grade.dataset.name||grade.textContent);
   const {error}=await supabase.from("profiles").upsert({id:user.id,education_level:level.dataset.code||level.textContent.split(" — ")[0],grade:gradeName,subject_stream_id:streamId,updated_at:new Date().toISOString()});
   if(error)throw error;
   selectedStreamId=streamId||"";
   if(streamId)localStorage.setItem(streamKey,streamId);else localStorage.removeItem(streamKey);
   p={...p,education_level:level.dataset.code||level.textContent.split(" — ")[0],grade:gradeName,subject_stream_id:streamId};
   selectedLevel=ls.find(x=>x.id===level.value)||selectedLevel;
   if(isLevelAL){selectedGrades=[];selectedGrade=null;}else selectedGrade=selectedGrades.find(x=>x.id===grade.value)||selectedGrade;
   $("#education-summary").textContent=isLevelAL?"A/L · "+stream.textContent:"O/L · Grade "+gradeName;
   msg($("#education-message"),"Education settings saved.");
   activeSubjectViewId="";subjectCache.clear();await loadTree();
  }catch(x){msg($("#education-message"),x.message,true);}
  finally{b.disabled=false;}
 };
 let activeSubjectViewId="";
 // Keep grade and subject data already loaded for this session so opening/backing out of a subject
 // does not repeat the same Supabase requests.
 const subjectCache=new Map();
 let treeRenderVersion=0;
 async function loadTree(){
  const renderVersion=++treeRenderVersion;
  const level=ls.find(x=>x.id===$("#education-level").value);
  if(!level){$("#learning-tree").innerHTML='<div class="empty">Please choose your education category above.</div>';return;}
  const isLevelAL=level.code==="A/L";
  let chosen=[];
  let gradeLabel="";
  if(isLevelAL){
   const streamId=$("#education-stream").value||selectedStreamId;
   if(!streamId){$("#learning-tree").innerHTML='<div class="empty">Please select your A/L subject stream above.</div>';return;}
   const cacheKey="AL";
   let allSubjects=subjectCache.get(cacheKey);
   if(!allSubjects){
    const {data,error}=await supabase.from("subjects").select("*").is("grade_id",null).eq("is_active",true).order("sort_order").order("name");if(error)throw error;
    allSubjects=data||[];subjectCache.set(cacheKey,allSubjects);
   }
   const {data:assignments,error:assignmentError}=await supabase.from("subject_stream_assignments").select("subject_id").eq("stream_id",streamId);
   if(assignmentError)throw assignmentError;
   const visibleSubjectIds=new Set((assignments||[]).map(x=>x.subject_id));
   chosen=allSubjects.filter(s=>visibleSubjectIds.has(s.id));
  }else{
   const gradeId=$("#education-grade").value;
   if(!gradeId){$("#learning-tree").innerHTML='<div class="empty">Please choose your O/L grade above.</div>';return;}
   const g=selectedGrades.find(x=>x.id===gradeId);
   if(!g){$("#learning-tree").innerHTML='<div class="empty">No learning content has been added for this grade yet.</div>';return;}
   gradeLabel=" · Grade "+g.name;
   let rows=subjectCache.get(gradeId);
   if(!rows){
    const {data,error}=await supabase.from("subjects").select("*").eq("grade_id",gradeId).eq("is_active",true).order("sort_order").order("name");if(error)throw error;
    rows=data||[];subjectCache.set(gradeId,rows);
   }
   chosen=rows;
  }
  if(!chosen.length){$("#learning-tree").innerHTML='<div class="empty">No subjects are available for this selection yet.</div>';return;}
  if(activeSubjectViewId){
   const subject=chosen.find(s=>s.id===activeSubjectViewId);
   if(!subject){activeSubjectViewId="";return loadTree();}
   const sectionLabel=level.code+gradeLabel;
   $("#learning-tree").innerHTML=`<div class="subject-detail-view"><button type="button" class="btn ghost subject-back" data-subject-back>← All subjects</button><header class="subject-detail-heading"><span class="chip">${esc(sectionLabel)}</span><h3>${esc(subject.name)}</h3><p>Choose a quiz to start learning.</p></header><div class="qh-subject-loading" role="status" aria-live="polite"><span class="qh-subject-loading-spinner" aria-hidden="true"></span><strong>Loading your quizzes</strong><span class="qh-subject-loading-copy">Getting lessons and quizzes ready for you…</span><span class="qh-subject-loading-track" aria-hidden="true"><span></span></span></div></div>`;
   const {data:ll,error:le}=await supabase.from("lessons").select("*").eq("subject_id",subject.id).eq("is_published",true).order("published_at",{ascending:true,nullsFirst:false}).order("created_at",{ascending:true});if(le)throw le;
   const lessonIds=(ll||[]).map(l=>l.id);let quizzesByLesson={};
   if(lessonIds.length){const {data:qq,error:qe}=await supabase.from("quizzes").select("*").in("lesson_id",lessonIds).eq("is_published",true).order("created_at",{ascending:true});if(qe)throw qe;for(const q of (qq||[])){(quizzesByLesson[q.lesson_id]??=[]).push(q);}}
   const quizIds=Object.values(quizzesByLesson).flat().map(q=>q.id);let completedQuizIds=new Set();
   if(quizIds.length){const {data:attempts,error:attemptError}=await supabase.from("quiz_attempts").select("quiz_id").eq("user_id",user.id).in("quiz_id",quizIds);if(attemptError)throw attemptError;completedQuizIds=new Set((attempts||[]).map(a=>a.quiz_id));}
   const lessonHtml=(ll||[]).map(l=>{const cards=(quizzesByLesson[l.id]||[]).map(q=>{const completed=completedQuizIds.has(q.id);return `<article class="student-quiz-card"><div class="student-quiz-info"><strong><span class="qh-quiz-icon" aria-hidden="true">🎯</span>${esc(q.title)}</strong><span>${q.duration_minutes} minutes</span>${completed?'<span class="student-quiz-completed">✓ Completed</span>':""}</div><a class="btn primary small" href="quiz.html?id=${q.id}">Start quiz</a></article>`;}).join("");return `<section class="subject-lesson"><h4><span class="qh-lesson-icon" aria-hidden="true">📖</span>${esc(l.title)}</h4>${cards?'<div class="student-quiz-grid">'+cards+'</div>':'<div class="qh-no-quizzes" role="status"><span class="qh-no-quizzes-icon" aria-hidden="true">📝</span><strong>No Quizzes Available Yet</strong><span>New quizzes will appear here when they are ready.</span></div>'}</section>`;}).join("");
   $("#learning-tree").innerHTML=`<div class="subject-detail-view"><button type="button" class="btn ghost subject-back" data-subject-back>← All subjects</button><header class="subject-detail-heading"><span class="chip">${esc(sectionLabel)}</span><h3>${esc(subject.name)}</h3><p>Choose a quiz to start learning.</p></header>${lessonHtml||'<div class="qh-no-quizzes" role="status"><span class="qh-no-quizzes-icon" aria-hidden="true">📝</span><strong>No Quizzes Available Yet</strong><span>New quizzes will appear here when they are ready.</span></div>'}</div>`;
  }else{
   const subjectIds=chosen.map(s=>s.id),sectionLabel=level.code+gradeLabel;
   $("#learning-tree").innerHTML=chosen.map(s=>`<button type="button" class="glass subject-card subject-select-card" data-open-subject="${esc(s.id)}"><span class="chip">${esc(sectionLabel)}</span><span class="subject-card-title"><span class="qh-subject-icon" aria-hidden="true">📘</span>${esc(s.name)}</span><span class="subject-card-hint">Explore quizzes <span aria-hidden="true">→</span></span></button>`).join("");
   (async()=>{
    const {data:publishedLessons,error:publishedLessonsError}=await supabase.from("lessons").select("id,subject_id").in("subject_id",subjectIds).eq("is_published",true);
    if(publishedLessonsError)throw publishedLessonsError;
    const lessonSubjectMap=new Map((publishedLessons||[]).map(l=>[l.id,l.subject_id]));
    const lessonIds=(publishedLessons||[]).map(l=>l.id),recentSubjectIds=new Set();
    if(lessonIds.length){
     const recentCutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();
     const {data:recentQuizzes,error:recentQuizError}=await supabase.from("quizzes").select("lesson_id,created_at").in("lesson_id",lessonIds).eq("is_published",true).gte("created_at",recentCutoff);
     if(recentQuizError)throw recentQuizError;
     (recentQuizzes||[]).forEach(q=>{const subjectId=lessonSubjectMap.get(q.lesson_id);if(subjectId)recentSubjectIds.add(subjectId);});
    }
    if(renderVersion!==treeRenderVersion||activeSubjectViewId)return;
    recentSubjectIds.forEach(subjectId=>{
     const card=$(`[data-open-subject="${subjectId}"]`,$("#learning-tree"));
     const title=card?.querySelector(".subject-card-title");
     if(title&&!title.querySelector(".subject-new-badge"))title.insertAdjacentHTML("beforeend",'<span class="subject-new-badge" aria-label="New quizzes available">NEW</span>');
    });
   })().catch(error=>console.warn("Subject badges could not be refreshed:",error.message));
  }
 }
 $("#learning-tree").onclick=async e=>{const back=e.target.closest("[data-subject-back]"),open=e.target.closest("[data-open-subject]");if(back){activeSubjectViewId="";await loadTree();return;}if(open){activeSubjectViewId=open.dataset.openSubject;await loadTree();/* After the subject quizzes finish rendering, explicitly position that interface in view instead of restoring a stale scroll position. */const detail=$("#learning-tree .subject-detail-view");if(detail)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!detail.isConnected)return;const top=detail.getBoundingClientRect().top+window.scrollY-100;window.scrollTo({top:Math.max(0,top),behavior:"instant"});}));}};
 async function loadHistory(){
  const host=$("#history-list");if(!host)return;
  const bindRefresh=()=>{const button=$("[data-history-refresh]",host);if(button)button.onclick=()=>loadHistory();};
  host.innerHTML='<div class="history-loading">Updating your quiz history…</div>';
  const {data,error}=await supabase.from("quiz_attempts").select("id,score,total_marks,percentage,completed_at,quizzes(title)").eq("user_id",user.id).order("completed_at",{ascending:false}).limit(20);
  if(error){host.innerHTML='<div class="history-error"><span>'+esc(error.message)+'</span><button type="button" class="history-refresh-btn" data-history-refresh>Try again</button></div>';bindRefresh();return;}
  const attempts=Array.isArray(data)?data:[];
  const scoreOf=a=>Number(a.score)||0,totalOf=a=>Number(a.total_marks)||0;
  const percentOf=a=>{
   const stored=Number(a.percentage);
   if(a.percentage!==null&&a.percentage!==undefined&&Number.isFinite(stored))return Math.max(0,Math.min(100,stored));
   return totalOf(a)>0?Math.max(0,Math.min(100,scoreOf(a)/totalOf(a)*100)):0;
  };
  const average=attempts.length?attempts.reduce((sum,a)=>sum+percentOf(a),0)/attempts.length:0;
  const best=attempts.length?Math.max(...attempts.map(percentOf)):0;
  const recent=attempts.slice(0,8).reverse();
  const dateLabel=value=>{if(!value)return"—";const d=new Date(value);return Number.isNaN(d.getTime())?"—":d.toLocaleDateString(undefined,{day:"numeric",month:"short"});};
  const bars=recent.map(a=>{
   const value=percentOf(a);
   return '<div class="history-chart-column" title="'+esc(a.quizzes?.title||"Quiz")+' · '+Math.round(value)+'%"><span class="history-chart-value">'+Math.round(value)+'%</span><div class="history-chart-track"><i style="--bar-height:'+value+'%"></i></div><small>'+esc(dateLabel(a.completed_at))+'</small></div>';
  }).join("");
  const rows=attempts.slice(0,5).map(a=>'<tr><td>'+esc(a.quizzes?.title||"Quiz")+'</td><td>'+esc(dateLabel(a.completed_at))+'</td><td>'+scoreOf(a)+' / '+totalOf(a)+'</td><td><span class="history-result-pill">'+Math.round(percentOf(a))+'%</span></td></tr>').join("");
  host.innerHTML='<div class="history-analysis"><div class="history-analysis-top"><div><span class="eyebrow">YOUR PERFORMANCE</span><p>Updated '+esc(new Date().toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}))+'</p></div><button type="button" class="history-refresh-btn" data-history-refresh><span aria-hidden="true">↻</span> Refresh</button></div><div class="history-summary-grid"><article class="history-summary-card"><span class="qh-stat-label"><i aria-hidden="true">🕒</i> Recent attempts</span><strong>'+attempts.length+'</strong><small>Latest '+attempts.length+' results</small></article><article class="history-summary-card"><span class="qh-stat-label"><i aria-hidden="true">🎯</i> Average score</span><strong>'+Math.round(average)+'%</strong><small>Recent performance</small></article><article class="history-summary-card"><span class="qh-stat-label"><i aria-hidden="true">🏅</i> Best score</span><strong>'+Math.round(best)+'%</strong><small>Personal best</small></article></div><section class="history-chart-panel"><div class="history-chart-heading"><div><b>Score trend</b><small>'+recent.length+' most recent quizzes</small></div><span class="history-chart-legend"><i></i> Score</span></div>'+(recent.length?'<div class="history-chart" role="img" aria-label="Bar chart of the latest '+recent.length+' quiz scores">'+bars+'</div>':'<div class="history-chart-empty">Complete a quiz to see your score trend here.</div>')+'</section><div class="history-recent-heading"><b>Recent results</b><span>Latest 5</span></div>'+(rows?'<div class="table-wrap history-table-wrap"><table><thead><tr><th>Quiz</th><th>Date</th><th>Score</th><th>Result</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="history-chart-empty">No completed quizzes yet.</div>')+'</div>';
  bindRefresh();
 }
 async function loadAnalytics(){
  const host=$("#analytics-content");if(!host)return;
  host.innerHTML='<div class="empty">Updating your analytics…</div>';
  const {data,error}=await supabase.rpc("get_quizhub_analytics");
  if(error){host.innerHTML='<div class="notice error">Analytics could not be loaded. Please run the latest analytics SQL setup in Supabase. '+esc(error.message)+'</div>';return;}
  const platform=data?.platform||{},me=data?.me||{},board=data?.leaderboard||[],recent=data?.recent||[];
  const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:1});
  const pct=n=>fmt(n)+"%";
  const rank=me.rank?("#"+me.rank):(me.rank_status==="provisional"?"Provisional":"—");
  const rankNote=me.rank_status==="provisional"?"Complete "+Math.max(0,5-Number(me.completed_count||0))+" more quiz"+(5-Number(me.completed_count||0)===1?"":"zes")+" to qualify for Official Rank.":me.rank_status==="official"?"Official Rank · adjusted average":"Complete quizzes to earn your rank.";
  const bars=recent.length?'<div class="analytics-bars">'+recent.slice().reverse().map(x=>'<div class="analytics-bar-row"><span>'+esc((x.quiz_title||"Quiz").slice(0,25))+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(0,Math.min(100,Number(x.percentage)||0))+'%"></i></div><b>'+pct(x.percentage)+'</b></div>').join("")+'</div>':'<div class="empty">Complete a quiz to see your progress chart.</div>';
  const rows=board.length?board.map(x=>'<tr class="'+(x.is_me?'leaderboard-you':'')+'"><td><span class="rank-number">'+(x.rank<=3?["🥇","🥈","🥉"][x.rank-1]:x.rank)+'</span></td><td><strong>'+esc(x.display_name||"Student")+(x.is_me?' <small>(You)</small>':'')+'</strong></td><td>'+pct(x.adjusted_average_percentage)+'</td><td>'+fmt(x.completed_count)+'</td><td>'+pct(x.best_percentage)+'</td></tr>').join(""):'<tr><td colspan="5">No students have qualified for Official Rank yet. Complete at least 5 quizzes to enter the leaderboard.</td></tr>';
  host.innerHTML='<div class="analytics-platform-grid"><article class="analytics-stat"><span class="qh-stat-label"><i aria-hidden="true">👥</i> Students participated</span><strong>'+fmt(platform.students)+'</strong><small>Across QuizHub</small></article><article class="analytics-stat"><span class="qh-stat-label"><i aria-hidden="true">🏆</i> Quizzes completed</span><strong>'+fmt(platform.attempts)+'</strong><small>Total attempts</small></article><article class="analytics-stat"><span class="qh-stat-label"><i aria-hidden="true">📝</i> Published quizzes</span><strong>'+fmt(platform.published_quizzes)+'</strong><small>Available in the library</small></article><article class="analytics-stat"><span class="qh-stat-label"><i aria-hidden="true">📊</i> Platform average</span><strong>'+pct(platform.average_percentage)+'</strong><small>High '+pct(platform.highest_percentage)+' · Low '+pct(platform.lowest_percentage)+'</small></article></div><div class="analytics-section-title"><div><span class="eyebrow">MY PERFORMANCE</span><h3>Your learning summary</h3></div><span class="analytics-rank-chip">Overall rank '+rank+'</span></div><div class="analytics-personal-grid"><article class="analytics-stat personal"><span>Average score</span><strong>'+pct(me.average_percentage)+'</strong><small>Across your completed quizzes</small></article><article class="analytics-stat personal"><span class="qh-stat-label"><i aria-hidden="true">🥇</i> Highest score</span><strong>'+pct(me.highest_percentage)+'</strong><small>Your personal best</small></article><article class="analytics-stat personal"><span class="qh-stat-label"><i aria-hidden="true">📈</i> Lowest score</span><strong>'+pct(me.lowest_percentage)+'</strong><small>Room to improve</small></article><article class="analytics-stat personal"><span class="qh-stat-label"><i aria-hidden="true">✅</i> Quizzes completed</span><strong>'+fmt(me.completed_count)+'</strong><small>Total marks: '+fmt(me.total_score)+' / '+fmt(me.total_marks)+'</small></article></div><div class="analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-heading"><div><span class="eyebrow">RECENT RESULTS</span><h3>Score progress</h3></div></div>'+bars+'</section><section class="analytics-panel"><div class="analytics-panel-heading"><div><span class="eyebrow">YOUR POSITION</span><h3>Leaderboard summary</h3></div></div><div class="analytics-rank-summary"><div class="analytics-rank-big">'+rank+'</div><p>'+esc(rankNote)+'</p></div><div class="analytics-mini-stats"><span>Adjusted average <b>'+pct(me.adjusted_average_percentage)+'</b></span><span>Actual average <b>'+pct(me.average_percentage)+'</b></span></div></section></div><section class="analytics-panel leaderboard-panel"><div class="analytics-panel-heading"><div><span class="eyebrow">TOP PERFORMERS</span><h3>Top 10 leaderboard</h3><p class="muted">Official Rank requires at least 5 completed quizzes. Sorted by adjusted average.</p></div></div><div class="table-wrap"><table class="leaderboard-table"><thead><tr><th>Rank</th><th>Student</th><th>Average</th><th>Quizzes</th><th>Best</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
  const mobileBoard=$("#mobile-leaderboard-view");if(mobileBoard)mobileBoard.innerHTML='<div class="mobile-leaderboard-heading"><button type="button" class="btn ghost small" data-close-mobile-leaderboard>← Back to dashboard</button><span class="eyebrow">QUIZHUB RANKINGS</span><h2>Leaderboard</h2><p class="muted">Top 10 eligible students · minimum 5 completed quizzes · adjusted average.</p></div><section class="analytics-panel leaderboard-panel"><div class="table-wrap"><table class="leaderboard-table"><thead><tr><th>Rank</th><th>Student</th><th>Average</th><th>Quizzes</th><th>Best</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
  host.insertAdjacentHTML("beforeend",'<button type="button" class="btn primary mobile-leaderboard-open" data-open-mobile-leaderboard>Open full leaderboard →</button>');
 }
 $("#refresh-analytics").onclick=()=>loadAnalytics();
 await Promise.all([loadTree().catch(e=>{$("#learning-tree").innerHTML='<div class="empty">Could not load learning content: '+esc(e.message)+'</div>'; }),loadHistory(),loadAnalytics()]);
 }catch(e){root.innerHTML=`<div class="glass notice error">${esc(e.message)}</div>`;}
}

async function initQuiz(){
 const root=$("#quiz-app");if(!root)return;
 try{
  const user=await userOrLogin();if(!user)return;
  const id=new URLSearchParams(location.search).get("id");if(!id)throw Error("No quiz selected.");
  startStudentPresence(user);
  // Reuse this key after a refresh/network retry until the server confirms the save.
  const pendingAttemptStorageKey="quizhub_pending_attempt_"+user.id+"_"+id;
  let attemptKey=null;
  try{attemptKey=sessionStorage.getItem(pendingAttemptStorageKey);}catch(_){}
  if(!attemptKey){attemptKey=crypto.randomUUID();try{sessionStorage.setItem(pendingAttemptStorageKey,attemptKey);}catch(_){}}
  const {data:q,error}=await supabase.from("quizzes").select("*,lessons(title,subjects(name))").eq("id",id).single();if(error)throw error;
  const {data:questions,error:qe}=await supabase.from("questions").select("*").eq("quiz_id",id).order("created_at",{ascending:true}).order("sort_order",{ascending:true});if(qe)throw qe;if(!questions?.length)throw Error("This quiz has no questions yet.");
  const ids=questions.map(x=>x.id);
  const {data:opts,error:oe}=await supabase.from("student_quiz_options").select("*").in("question_id",ids).order("sort_order");if(oe)throw oe;
  let current=0,left=Math.max(1,Number(q.duration_minutes)||1)*60,locked=false,finished=false,answerSubmitted=false;
  const answers={};let score=0,advanceTimer=null,totalMarks=questions.reduce((n,x)=>n+Number(x.marks||0),0);
  root.innerHTML=`<section class="glass quiz-heading quiz-heading-modern"><div><span class="eyebrow">${esc(q.lessons?.subjects?.name||"QUIZ")} · ${esc(q.lessons?.title||"LESSON")}</span><h1>${esc(q.title)}</h1><p>${questions.length} questions · ${q.duration_minutes} minutes</p></div><span class="timer" id="timer">${String(Math.floor(left/60)).padStart(2,"0")}:${String(left%60).padStart(2,"0")}</span></section><section class="glass quiz-progress-shell"><div class="quiz-progress-top"><span id="quiz-progress-label">QUESTION 1 OF ${questions.length}</span><strong id="quiz-progress-percent">0%</strong></div><div class="quiz-progress-track"><span id="quiz-progress-bar"></span></div></section><form id="attempt-form" class="quiz-one-form" novalidate><div id="question-list"></div><div id="answer-feedback" aria-live="polite"></div><button class="btn primary submit-quiz" type="submit">Submit Answer <span aria-hidden="true">→</span></button></form><div id="quiz-result"></div>`;
  const form=$("#attempt-form"),questionHost=$("#question-list"),feedback=$("#answer-feedback"),submit=$(".submit-quiz");
  function renderQuestion(){
   if(advanceTimer){clearTimeout(advanceTimer);advanceTimer=null;}
   locked=false;answerSubmitted=false;feedback.innerHTML="";
   const x=questions[current],questionOpts=(opts||[]).filter(o=>o.question_id===x.id);
   const pct=Math.round((current/questions.length)*100);
   $("#quiz-progress-label").textContent=`QUESTION ${current+1} OF ${questions.length}`;
   $("#quiz-progress-percent").textContent=`${pct}%`;
   $("#quiz-progress-bar").style.width=`${pct}%`;
   const questionMarkup=`<article class="glass question-card quiz-question-active"><div class="question-meta"><span>QUESTION ${String(current+1).padStart(2,"0")} / ${String(questions.length).padStart(2,"0")}</span><span>${x.marks} mark(s)</span></div><h2>${esc(x.question_text)}</h2><div class="quiz-answer-list">${questionOpts.map((o,i)=>`<label class="answer-option quiz-answer-option"><input type="radio" name="answer" value="${o.id}"><span class="answer-letter">${String.fromCharCode(65+i)}</span><span class="answer-copy">${esc(o.option_text)}</span></label>`).join("")}</div></article>`;
   if(questionHost.firstElementChild){
    questionHost.classList.add("question-transition-out");
    setTimeout(()=>{
     questionHost.innerHTML=questionMarkup;
     questionHost.classList.remove("question-transition-out");
     questionHost.classList.add("question-transition-in");
     requestAnimationFrame(()=>requestAnimationFrame(()=>questionHost.classList.remove("question-transition-in")));
    },140);
   }else questionHost.innerHTML=questionMarkup;
   submit.disabled=false;submit.innerHTML='Submit Answer <span aria-hidden="true">→</span>';
  }
  async function finishQuiz(){
   if(finished)return;
   if(advanceTimer){clearTimeout(advanceTimer);advanceTimer=null;}
   finished=true;clearInterval(timer);
   submit.disabled=true;submit.textContent="Saving your result…";
   try{
    const {data,error}=await supabase.rpc("submit_quiz_attempt",{p_quiz_id:id,p_answers:answers,p_attempt_key:attemptKey});if(error)throw error;
    try{sessionStorage.removeItem(pendingAttemptStorageKey);}catch(_){}
    let xpEarned=0,xpRewardChecked=false;
    try{
     const [xpResult,attemptResult]=await Promise.all([
      supabase.from("xp_transactions").select("amount,created_at").eq("user_id",user.id).eq("source_key","quiz:"+id).maybeSingle(),
      supabase.from("quiz_attempts").select("completed_at").eq("id",data.attempt_id).maybeSingle()
     ]);
     if(xpResult.error)throw xpResult.error;
     if(attemptResult.error)throw attemptResult.error;
     xpRewardChecked=true;
     const xpRow=xpResult.data,savedAttempt=attemptResult.data;
     if(xpRow&&savedAttempt&&new Date(xpRow.created_at).getTime()===new Date(savedAttempt.completed_at).getTime())xpEarned=Number(xpRow.amount)||0;
    }catch(xpError){console.warn("XP reward display could not be loaded:",xpError.message);}
    $("#quiz-progress-label").textContent="QUIZ COMPLETED";$("#quiz-progress-percent").textContent="100%";$("#quiz-progress-bar").style.width="100%";
    form.classList.add("hidden");
     $("#quiz-result").innerHTML=`<section class="glass result-card quiz-final-result"><div class="result-icon">🏆</div><span class="eyebrow">QUIZ COMPLETED</span><h2>${data.score} / ${data.total_marks}</h2><p class="result-percent">${data.percentage}%</p><p class="quiz-final-summary">You answered ${Object.keys(answers).length} of ${questions.length} questions.</p><p class="quiz-xp-earned">${xpEarned>0?"⭐ You earned +"+xpEarned+" XP!":xpRewardChecked?"ℹ️ No new quiz XP: XP is awarded once per different quiz.":"XP rewards setup is not enabled yet. Please ask the site administrator to finish the setup."}</p><p class="quiz-final-summary">Opening your results dashboard…</p><a class="btn primary" href="my-results.html?completed=1">View My Results Now →</a></section>`;
     setTimeout(()=>{location.href="my-results.html?completed=1";},2500);
   }catch(err){finished=false;submit.disabled=false;submit.textContent="Try saving again";msg($("#quiz-result"),err.message,true);}
  }
  renderQuestion();
  const timer=setInterval(()=>{left=Math.max(0,left-1);const t=$("#timer");if(t)t.textContent=`${String(Math.floor(left/60)).padStart(2,"0")}:${String(left%60).padStart(2,"0")}`;if(left===0)finishQuiz();},1000);
  form.onsubmit=async e=>{
   e.preventDefault();if(locked||finished)return;
   const chosen=$('input[name="answer"]:checked',form);if(!chosen){feedback.innerHTML='<div class="quiz-feedback quiz-feedback-warn">Please select an answer first.</div>';return;}
   locked=true;submit.disabled=true;submit.textContent="Checking answer…";
   const question=questions[current],selectedId=chosen.value;answers[question.id]=selectedId;
   try{
    const {data,error}=await supabase.rpc("check_quiz_answer",{p_quiz_id:id,p_question_id:question.id,p_option_id:selectedId});if(error)throw error;
    if(data.is_correct)score+=Number(question.marks||0);
    $$(".quiz-answer-option",questionHost).forEach(label=>{
     const input=$("input",label);input.disabled=true;
     if(input.value===data.correct_option_id)label.classList.add("answer-correct");
     else if(input.checked)label.classList.add("answer-incorrect");
    });
    feedback.innerHTML=data.is_correct
     ?`<div class="quiz-feedback quiz-feedback-correct"><span class="feedback-symbol">✓</span><div><strong>Correct answer!</strong><p>Well done. Correct answer: <b>${esc(data.correct_option_text||"")}</b></p>${data.explanation?`<p class="quiz-explanation">${esc(data.explanation)}</p>`:""}</div></div>`
     :`<div class="quiz-feedback quiz-feedback-wrong"><span class="feedback-symbol">✕</span><div><strong>Not quite right</strong><p>Correct answer: <b>${esc(data.correct_option_text||"")}</b></p>${data.explanation?`<p class="quiz-explanation">${esc(data.explanation)}</p>`:""}</div></div>`;
    answerSubmitted=true;locked=false;
    const completedPct=Math.round(((current+1)/questions.length)*100);
    $("#quiz-progress-bar").style.width=`${completedPct}%`;
    $("#quiz-progress-percent").textContent=`${completedPct}%`;
    submit.disabled=true;
    submit.textContent=current===questions.length-1?"Finishing quiz in 2.5 seconds…":"Next question in 2.5 seconds…";
    advanceTimer=setTimeout(()=>{
     advanceTimer=null;
     if(current>=questions.length-1)finishQuiz();
     else{current++;renderQuestion();}
    },2500);
   }catch(err){locked=false;submit.disabled=false;submit.textContent="Submit Answer";msg(feedback,err.message,true);}
  };
 }catch(e){root.innerHTML=`<div class="glass notice error">${esc(e.message)}</div>`;}
}
async function initAdmin(){
 const root=$("#admin-app");if(!root)return;try{const user=await userOrLogin();if(!user)return;const {data:role,error:re}=await supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();if(re)throw re;if(role?.role!=="admin"){root.innerHTML='<section class="glass notice error"><h2>Admin access required</h2><p>This account has not been assigned the administrator role.</p><a href="student-dashboard.html">Return to student dashboard</a></section>';return;}
 root.innerHTML=`<section class="glass welcome"><div><span class="eyebrow">QUIZHUB CONTROL CENTER</span><h1>Content management</h1><p>Create and publish the learning structure without editing code.</p></div><span class="chip">Administrator</span></section>
 <div class="admin-layout"><aside class="glass admin-nav"><button class="active" data-tab="structure">Learning structure</button><button data-tab="quiz">Quizzes & questions</button><button data-tab="students">Students</button><button data-tab="feedback">Feedback</button><button data-tab="notifications">Notifications</button><button data-tab="popups">Popup messages</button><button data-tab="ads">Advertisements</button></aside>
 <section class="glass admin-content" id="admin-content"></section></div>`;
 $$("[data-tab]").forEach(b=>b.onclick=()=>{ $$("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));if(b.dataset.tab!=="students"&&window.quizHubStudentAdminRefresh){clearInterval(window.quizHubStudentAdminRefresh);window.quizHubStudentAdminRefresh=null;}if(b.dataset.tab==="structure")structureTab();if(b.dataset.tab==="quiz")quizTab();if(b.dataset.tab==="students")studentTab();if(b.dataset.tab==="feedback")feedbackTab();if(b.dataset.tab==="notifications")notificationsTab();if(b.dataset.tab==="popups")sitePopupsTab();if(b.dataset.tab==="ads")advertisementsTab();});
 await structureTab();
 }catch(e){root.innerHTML=`<div class="glass notice error">${esc(e.message)}</div>`;}
}
async function structureTab(){
 const c=$("#admin-content");if(!c)return;
 const {data:ls,error}=await supabase.from("education_levels").select("*").order("code");if(error)return msg(c,error.message,true);
 c.innerHTML=`<span class="eyebrow">STEP 1</span><h2>Education category</h2>
 <div class="admin-form"><label>Category<select id="a-level">${options(ls,"","Choose category")}</select></label><label id="admin-grade-field">O/L Grade<select id="a-grade"><option value="">Choose O/L grade</option></select></label></div><div id="grade-list" class="manage-list"></div>
 <section id="stream-management"><hr><span class="eyebrow">STEP 2 · A/L ONLY</span><h2>Subject streams</h2><p class="muted">A/L streams are shared across Grade 12 and Grade 13. Select a stream only; no A/L grade is required.</p>
 <div class="admin-form"><label>New subject stream<input id="new-stream" placeholder="e.g. Physical Science"></label><button class="btn primary" id="add-stream">Add subject stream</button></div><div id="stream-list" class="manage-list"></div></section>
 <hr><span class="eyebrow">STEP 3</span><h2>Subjects</h2><p class="muted">For A/L, entering a subject name already used in another stream links the existing subject. Its lessons and quizzes are shared automatically.</p>
 <div id="admin-stream-select-wrap"><label>Subject stream<select id="a-stream"><option value="">Choose subject stream</option></select></label></div>
 <div class="admin-form"><label>Subject name<input id="new-subject" placeholder="e.g. Physics"></label><button class="btn primary" id="add-subject">Add / link subject</button></div><div id="subject-list" class="manage-list"></div>
 <hr><span class="eyebrow">STEP 4</span><h2>Lessons</h2><div class="admin-form"><label>Subject<select id="a-subject"><option value="">Choose subject</option></select></label><label>Lesson title<input id="new-lesson" placeholder="Lesson title"></label><button class="btn primary" id="add-lesson">Add lesson</button></div><div id="lesson-list" class="manage-list"></div><div id="admin-msg"></div>`;
 const lv=$("#a-level"),gr=$("#a-grade"),stream=$("#a-stream"),sub=$("#a-subject");
 const selectedLevel=()=>ls.find(x=>x.id===lv.value);
 const isAL=()=>selectedLevel()?.code==="A/L";
 async function loadGrades(){
  try{if(isAL()){$("#admin-grade-field").classList.add("hidden");gr.required=false;gr.innerHTML='<option value="">Not required for A/L</option>';$("#grade-list").innerHTML="";await loadStreams();return;}$("#admin-grade-field").classList.remove("hidden");gr.required=true;const keep=gr.value;const a=await grades(lv.value);gr.innerHTML=options(a,keep,"Choose O/L grade");if(a.some(x=>x.id===keep))gr.value=keep;
   $("#grade-list").innerHTML=a.map(x=>`<div class="manage-item"><span>${esc(x.name)}</span><button class="text-btn" data-del-grade="${x.id}">Deactivate</button></div>`).join("");
   $$("[data-del-grade]").forEach(b=>b.onclick=()=>toggleRow("grades",b.dataset.delGrade,false));
   await loadStreams();
  }catch(e){msg($("#admin-msg"),"Could not load grades: "+e.message,true);}
 }
 async function loadStreams(){
  const show=isAL();$("#stream-management").classList.toggle("hidden",!show);$("#admin-stream-select-wrap").classList.toggle("hidden",!show);
  if(!show){stream.innerHTML='<option value="">Not required for O/L</option>';await loadSubjects();return;}
  try{
   const keep=stream.value;
   const {data,error}=await supabase.from("subject_streams").select("*").is("grade_id",null).order("name");if(error)throw error;
   const active=(data||[]).filter(x=>x.is_active);
   stream.innerHTML=options(active,keep,"Choose subject stream");
   if(active.some(x=>x.id===keep))stream.value=keep;
   $("#stream-list").innerHTML=active.map(x=>`<div class="manage-item"><span>${esc(x.name)}</span><button class="text-btn" data-deactivate-stream="${x.id}">Deactivate</button></div>`).join("");
   $$("[data-deactivate-stream]").forEach(b=>b.onclick=async()=>{const {error}=await supabase.from("subject_streams").update({is_active:false}).eq("id",b.dataset.deactivateStream);if(error)msg($("#admin-msg"),error.message,true);else{stream.value="";await loadStreams();}});
   await loadSubjects();
  }catch(e){msg($("#admin-msg"),"Could not load subject streams: "+e.message,true);}
 }
 async function loadSubjects(){
  try{
   if(!isAL()&&!gr.value){sub.innerHTML=options([]);$("#subject-list").innerHTML="";await loadLessons();return;}
   let query=supabase.from("subjects").select("*").eq("is_active",true);
   if(isAL()){
    if(!stream.value){sub.innerHTML=options([]);$("#subject-list").innerHTML='<div class="empty">Choose an A/L subject stream first.</div>';await loadLessons();return;}
    query=query.is("grade_id",null);
   }else query=query.eq("grade_id",gr.value).is("stream_id",null);
   const {data,error}=await query.order("name");if(error)throw error;
   let active=data||[],assignmentRows=[],allStreams=[];
   if(isAL()){
    const [{data:links,error:linkError},{data:streamsData,error:streamsError}]=await Promise.all([
     supabase.from("subject_stream_assignments").select("subject_id,stream_id"),
     supabase.from("subject_streams").select("id,name").is("grade_id",null).eq("is_active",true).order("name")
    ]);
    if(linkError)throw linkError;if(streamsError)throw streamsError;
    allStreams=streamsData||[];const globalStreamIds=new Set(allStreams.map(x=>x.id));
    assignmentRows=(links||[]).filter(x=>globalStreamIds.has(x.stream_id));
    const assignedIds=new Set(assignmentRows.filter(x=>x.stream_id===stream.value).map(x=>x.subject_id));
    active=active.filter(x=>assignedIds.has(x.id));
   }
   const keep=sub.value;sub.innerHTML=options(active,keep,"Choose subject");if(active.some(x=>x.id===keep))sub.value=keep;
   $("#subject-list").innerHTML=active.map(x=>{
    const links=assignmentRows.filter(a=>a.subject_id===x.id),count=links.length;
    const shared=count>1?'<small class="chip">Shared · '+count+' streams</small>':"";
    return '<div class="manage-item"><span>'+esc(x.name)+' '+shared+'</span><div class="manage-actions">'+
     (isAL()?'<button type="button" class="text-btn" data-share-subject="'+x.id+'">Share with streams</button><button type="button" class="text-btn" data-unassign-subject="'+x.id+'">Remove from this stream</button><button type="button" class="text-btn danger" data-global-deactivate="'+x.id+'">Deactivate everywhere</button>':'<button type="button" class="text-btn" data-del-sub="'+x.id+'">Deactivate</button>')+
     '</div></div>';
   }).join("")||'<div class="empty">No subjects assigned to this stream yet.</div>';
   $$('[data-share-subject]').forEach(b=>b.onclick=async()=>{
    try{
     const subject=active.find(x=>x.id===b.dataset.shareSubject);if(!subject)return;
     const assigned=new Set(assignmentRows.filter(x=>x.subject_id===subject.id).map(x=>x.stream_id));
     const available=allStreams.filter(x=>!assigned.has(x.id));
     if(!available.length){toast("This subject is already assigned to every active stream.");return;}
     const overlay=document.createElement("div");overlay.className="ui-dialog-backdrop";
     const panel=document.createElement("section");panel.className="ui-dialog glass";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
     panel.innerHTML='<h3>Share '+esc(subject.name)+'</h3><p>Select the A/L streams that should use this existing subject. Lessons, quizzes and results will stay together.</p><div class="subject-share-options">'+available.map(x=>'<label class="subject-share-option"><input type="checkbox" value="'+esc(x.id)+'"> <span>'+esc(x.name)+'</span></label>').join("")+'</div><div class="ui-dialog-actions"><button type="button" class="btn ghost" data-share-cancel>Cancel</button><button type="button" class="btn primary" data-share-save>Share subject</button></div>';
     overlay.append(panel);document.body.append(overlay);requestAnimationFrame(()=>overlay.classList.add("is-open"));
     const close=()=>{overlay.classList.remove("is-open");setTimeout(()=>overlay.remove(),160);};
     panel.querySelector("[data-share-cancel]").onclick=close;overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
     panel.querySelector("[data-share-save]").onclick=async()=>{
      const ids=[...panel.querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.value);
      if(!ids.length){toast("Select at least one stream.","error");return;}
      const save=panel.querySelector("[data-share-save]");save.disabled=true;save.textContent="Sharing…";
      try{
       const {error:shareError}=await supabase.from("subject_stream_assignments").upsert(ids.map(streamId=>({subject_id:subject.id,stream_id:streamId,grade_id:null})),{onConflict:"subject_id,stream_id",ignoreDuplicates:true});
       if(shareError)throw shareError;close();await loadSubjects();toast("Subject shared with the selected streams.");
      }catch(error){save.disabled=false;save.textContent="Share subject";toast(error.message||"Could not share subject.","error");}
     };
    }catch(error){toast(error.message||"Could not open sharing options.","error");}
   });
   $$('[data-unassign-subject]').forEach(b=>b.onclick=async()=>{
    if(!(await uiConfirm("Remove this subject from the selected stream? Its lessons, quizzes and student results will remain available in other assigned streams.",{danger:true})))return;
    const {error:removeError}=await supabase.from("subject_stream_assignments").delete().eq("subject_id",b.dataset.unassignSubject).eq("stream_id",stream.value);
    if(removeError)toast(removeError.message,"error");else{if(sub.value===b.dataset.unassignSubject)sub.value="";await loadSubjects();toast("Subject removed from this stream.");}
   });
   $$('[data-global-deactivate]').forEach(b=>b.onclick=async()=>{
    if(!(await uiConfirm("Deactivate this subject in EVERY A/L stream? Its assignments, lessons, quizzes and student results will be preserved. You can reactivate it below.",{danger:true})))return;
    const {error:updateError}=await supabase.from("subjects").update({is_active:false}).eq("id",b.dataset.globalDeactivate);
    if(updateError)toast(updateError.message,"error");else{if(sub.value===b.dataset.globalDeactivate)sub.value="";await loadSubjects();toast("Subject deactivated in all streams. Existing learning data was preserved.");}
   });
   $$('[data-del-sub]').forEach(b=>b.onclick=()=>toggleRow("subjects",b.dataset.delSub,false));
   if(isAL()){
    const {data:inactive,error:inactiveError}=await supabase.from("subjects").select("id,name").is("grade_id",null).eq("is_active",false).order("name");
    if(inactiveError)throw inactiveError;
    let archive=$("#inactive-subject-list");
    if(!archive){archive=document.createElement("div");archive.id="inactive-subject-list";$("#subject-list").after(archive);}
    archive.innerHTML=(inactive||[]).length?'<h4 class="muted">Deactivated A/L subjects</h4>'+(inactive||[]).map(x=>'<div class="manage-item"><span>'+esc(x.name)+'</span><button type="button" class="text-btn" data-reactivate-subject="'+x.id+'">Reactivate</button></div>').join(""):"";
    $$('[data-reactivate-subject]',archive).forEach(b=>b.onclick=async()=>{
     b.disabled=true;try{const {error:reactivateError}=await supabase.from("subjects").update({is_active:true}).eq("id",b.dataset.reactivateSubject);if(reactivateError)throw reactivateError;await loadSubjects();toast("Subject reactivated. Its previous stream assignments are restored.");}
     catch(error){b.disabled=false;toast(error.message||"Could not reactivate subject.","error");}
    });
   }else{$("#inactive-subject-list")?.remove();}
   await loadLessons();
  }catch(e){msg($("#admin-msg"),"Could not load subjects: "+e.message,true);}
 }
 async function loadLessons(){
  try{
   if(!sub.value){$("#lesson-list").innerHTML="";return;}
   const {data,error}=await supabase.from("lessons").select("*").eq("subject_id",sub.value).order("sort_order").order("created_at");
   if(error)throw error;
   $("#lesson-list").innerHTML=(data||[]).map(x=>`<div class="manage-item"><span>${esc(x.title)} <small>${x.is_published?"Published":"Draft"}</small></span><div class="manage-actions"><button type="button" class="text-btn" data-edit-lesson="${x.id}">Edit</button><button type="button" class="text-btn" data-pub-lesson="${x.id}" data-value="${!x.is_published}">${x.is_published?"Unpublish":"Publish"}</button><button type="button" class="text-btn danger" data-delete-lesson="${x.id}" data-title="${esc(x.title)}">Delete</button></div></div>`).join("")||'<div class="empty">No lessons have been created for this subject yet.</div>';
   $$("[data-edit-lesson]").forEach(b=>b.onclick=async()=>{
    const lessonId=b.dataset.editLesson;
    const {data:lesson,error:lessonError}=await supabase.from("lessons").select("id,title").eq("id",lessonId).single();
    if(lessonError){toast(lessonError.message,"error");return;}
    const nextTitle=await uiPrompt("Edit lesson title",lesson.title||"");
    if(nextTitle===null)return;
    const title=String(nextTitle).trim();
    if(!title){toast("Lesson title cannot be empty.","error");return;}
    b.disabled=true;
    try{
     const {error:updateError}=await supabase.from("lessons").update({title}).eq("id",lessonId);
     if(updateError)throw updateError;
     await loadLessons();toast("Lesson updated successfully.");
    }catch(error){toast(error.message||"Could not update lesson.","error");b.disabled=false;}
   });
   $$("[data-pub-lesson]").forEach(b=>b.onclick=async()=>{
    b.disabled=true;
    try{
     const {error:updateError}=await supabase.from("lessons").update({is_published:b.dataset.value==="true"}).eq("id",b.dataset.pubLesson);
     if(updateError)throw updateError;
     await loadLessons();toast(b.dataset.value==="true"?"Lesson published.":"Lesson unpublished.");
    }catch(error){toast(error.message||"Could not update lesson status.","error");b.disabled=false;}
   });
   $$("[data-delete-lesson]").forEach(b=>b.onclick=async()=>{
    const lessonTitle=b.dataset.title||"this lesson";
    const confirmed=await uiConfirm(`Delete "${lessonTitle}" permanently? Any quizzes, questions, student attempts and saved results linked to this lesson will also be permanently deleted. This cannot be undone.`,{danger:true});
    if(!confirmed)return;
    b.disabled=true;
    try{
     const {error:deleteError}=await supabase.from("lessons").delete().eq("id",b.dataset.deleteLesson);
     if(deleteError)throw deleteError;
     await loadLessons();toast("Lesson deleted.");
    }catch(error){toast(error.message||"Could not delete lesson.","error");b.disabled=false;}
   });
  }catch(e){msg($("#admin-msg"),"Could not load lessons: "+e.message,true);}
 }
 lv.onchange=async()=>{gr.value="";stream.value="";sub.value="";await loadGrades();};
 gr.onchange=async()=>{stream.value="";sub.value="";await loadStreams();};
 stream.onchange=async()=>{sub.value="";await loadSubjects();};
 sub.onchange=loadLessons;
 $("#add-stream").onclick=async()=>{
  try{if(!isAL())throw Error("Subject streams are only available for A/L.");
   const name=$("#new-stream").value.trim();if(!name)throw Error("Enter a subject stream name.");
   const {data:existing,error:findError}=await supabase.from("subject_streams").select("id,name,is_active").is("grade_id",null);if(findError)throw findError;
   const match=(existing||[]).find(x=>x.name.trim().toLowerCase()===name.toLowerCase());let createdStreamId="";
   if(match){if(match.is_active)throw Error("This subject stream already exists for this grade.");const {error}=await supabase.from("subject_streams").update({is_active:true}).eq("id",match.id);if(error)throw error;createdStreamId=match.id;msg($("#admin-msg"),"Existing subject stream reactivated.");}
   else{const {data:created,error}=await supabase.from("subject_streams").insert({grade_id:null,name}).select("id").single();if(error)throw error;createdStreamId=created.id;msg($("#admin-msg"),"Subject stream added.");}
   $("#new-stream").value="";await loadStreams();if(createdStreamId){stream.value=createdStreamId;await loadSubjects();}
  }catch(e){msg($("#admin-msg"),e.code==="23505"?"This subject stream already exists for this grade.":e.message,true);}
 };
 $("#add-subject").onclick=async()=>{
  try{
   const name=$("#new-subject").value.trim();if(!isAL()&&!gr.value)throw Error("Please choose an O/L grade first.");if(!name)throw Error("Enter a subject name.");
   if(isAL()&&!stream.value)throw Error("Please choose an A/L subject stream first.");
   let find=supabase.from("subjects").select("id,name,is_active,created_at").order("created_at",{ascending:true});
   if(isAL())find=find.is("grade_id",null);else find=find.eq("grade_id",gr.value).is("stream_id",null);
   const {data:existing,error:findError}=await find;if(findError)throw findError;
   const sameName=(existing||[]).filter(x=>x.name.trim().toLowerCase()===name.toLowerCase());
   // Prefer the active canonical subject. If it was deactivated, the migration's
   // oldest archived row is the canonical record; never pick a newer duplicate first.
   const match=sameName.find(x=>x.is_active)||sameName[0]||null;
   let subjectId="";
   if(match){subjectId=match.id;if(!match.is_active){const {error}=await supabase.from("subjects").update({is_active:true}).eq("id",match.id);if(error)throw error;}}
   else{const payload=isAL()?{grade_id:null,stream_id:stream.value,name}:{grade_id:gr.value,stream_id:null,name};const {data:created,error}=await supabase.from("subjects").insert(payload).select("id").single();if(error)throw error;subjectId=created.id;}
   if(isAL()){const {error:assignError}=await supabase.from("subject_stream_assignments").upsert({subject_id:subjectId,stream_id:stream.value,grade_id:null},{onConflict:"subject_id,stream_id",ignoreDuplicates:true});if(assignError)throw assignError;}
   $("#new-subject").value="";await loadSubjects();msg($("#admin-msg"),match?"Existing subject linked to this stream.":"Subject added and linked to this stream.");
  }catch(e){msg($("#admin-msg"),e.code==="23505"?"This subject already exists.":e.message,true);}
 };
$("#add-lesson").onclick=async()=>{
  const button=$("#add-lesson"),titleInput=$("#new-lesson");
  try{
   const title=titleInput.value.trim();
   if(!sub.value)throw Error("Please choose a subject first.");
   if(!title)throw Error("Enter a lesson title.");
   button.disabled=true;
   const {error}=await supabase.from("lessons").insert({subject_id:sub.value,title,is_published:false});
   if(error)throw error;
   // Keep the subject selection and entered lesson title intact after creation.
   await loadLessons();
   msg($("#admin-msg"),"Lesson added as draft. Your form details have been kept.");
  }catch(e){msg($("#admin-msg"),e.message,true);}
  finally{button.disabled=false;}
 };
 if(ls[0]){lv.value=ls.find(x=>x.code==="O/L")?.id||ls[0].id;await loadGrades();}
}

async function toggleRow(table,id,value,column="is_active"){const {error}=await supabase.from(table).update({[column]:value}).eq("id",id);if(error)toast(error.message,"error");else structureTab();}
async function quizTab(){
 const c=$("#admin-content");if(!c)return;
 const stateKey="quizhub_admin_quiz_builder_selection_v2";
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(stateKey)||"{}")||{};}catch{saved={};}
 const [{data:levels,error:levelError},{data:grades,error:gradeError},{data:streams,error:streamError},{data:subjects,error:subjectError},{data:quizzes,error:quizError},{data:subjectAssignments,error:assignmentError}]=await Promise.all([
  supabase.from("education_levels").select("id,code").order("code"),
  supabase.from("grades").select("id,name,level_id").eq("is_active",true).order("sort_order").order("name"),
  supabase.from("subject_streams").select("id,name,grade_id,is_active").is("grade_id",null).eq("is_active",true).order("name"),
  supabase.from("subjects").select("id,name,grade_id,stream_id,is_active").eq("is_active",true).order("name"),
  supabase.from("quizzes").select("*,lessons(id,title,subject_id,subjects(id,name,grade_id,stream_id,grades(name,level_id),subject_streams(name)))").order("created_at",{ascending:true}),
  supabase.from("subject_stream_assignments").select("subject_id,stream_id")
 ]);
 const failed=[levelError,gradeError,streamError,subjectError,quizError,assignmentError].find(Boolean);
 if(failed)return msg(c,failed.message,true);
 const levelRows=levels||[],gradeRows=grades||[],streamRows=streams||[],subjectRows=subjects||[],quizRows=quizzes||[],subjectAssignmentRows=subjectAssignments||[];
 const levelId=code=>levelRows.find(x=>x.code===code)?.id||"";
 const streamOptions=streamRows.filter(x=>x.is_active).sort((a,b)=>a.name.localeCompare(b.name));
 c.innerHTML=`<span class="eyebrow">QUIZ BUILDER</span><h2>Create a quiz</h2>
 <form id="quiz-create" class="admin-form wide">
  <label>1. Section<select id="q-section" required>${options([{id:"O/L",name:"O/L"},{id:"A/L",name:"A/L"}],saved.section||"","Choose section")}</select></label>
  <label id="q-stream-wrap" class="hidden">2. A/L Stream<select id="q-stream"><option value="">Choose stream</option>${streamOptions.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")}</select></label>
  <label id="q-grade-wrap">2. O/L Grade<select id="q-grade" required disabled><option value="">Choose O/L grade</option></select></label>
  <label id="q-subject-wrap">3. Subject<select id="q-subject" required disabled><option value="">Choose section first</option></select></label>
  <label id="q-lesson-wrap">4. Lesson<select id="q-lesson" required disabled><option value="">Choose subject first</option></select></label>
  <label>New Quiz Title<input id="q-title" required placeholder="Enter quiz title" disabled></label>
  <label>Time limit (minutes)<input id="q-time" type="number" min="1" max="300" value="15" disabled></label>
  <button class="btn primary" id="q-create-btn" disabled>Create draft quiz</button>
 </form>
 <div id="quiz-msg"></div>
 <section id="lesson-quizzes"><h2 class="subheading">Existing quizzes</h2><p class="muted">Choose a section to view its quizzes. The list will narrow as you select a stream, grade, subject and lesson.</p><div class="manage-list" id="q-existing-list"></div></section>
 <div id="question-editor"></div>`;
 const sectionSelect=$("#q-section"),streamSelect=$("#q-stream"),streamWrap=$("#q-stream-wrap"),gradeWrap=$("#q-grade-wrap"),gradeSelect=$("#q-grade"),subjectSelect=$("#q-subject"),lessonSelect=$("#q-lesson");
 const titleInput=$("#q-title"),timeInput=$("#q-time"),createButton=$("#q-create-btn"),existingList=$("#q-existing-list");
 const persist=()=>{try{localStorage.setItem(stateKey,JSON.stringify({section:sectionSelect.value,stream:streamSelect.value,grade:gradeSelect.value,subject:subjectSelect.value,lesson:lessonSelect.value}));}catch{}};
 const selectedLevel=()=>levelId(sectionSelect.value);
 const selectedStreamRow=()=>streamRows.find(x=>x.id===streamSelect.value)||null;
 const selectedSubject=()=>subjectRows.find(x=>x.id===subjectSelect.value)||null;
 function setOptions(select,rows,placeholder,keep=""){
  select.innerHTML=options(rows.map(x=>({id:x.id,name:x.name})),keep,placeholder);
 }
 function resetExisting(message="Choose a section to view existing quizzes."){
  existingList.innerHTML='<p class="muted">'+esc(message)+'</p>';
 }
 function currentQuizFilter(q){
  const section=sectionSelect.value,subject=q.lessons?.subjects;
  if(!section||!subject)return false;
  if(section==="A/L"){
   if(subject.grade_id!==null)return false;
   if(streamSelect.value&&!subjectAssignmentRows.some(a=>a.subject_id===subject.id&&a.stream_id===streamSelect.value))return false;
  }else{
   if(subject.grades?.level_id!==selectedLevel())return false;
   if(gradeSelect.value&&subject.grade_id!==gradeSelect.value)return false;
  }
  if(subjectSelect.value&&subject.id!==subjectSelect.value)return false;
  if(lessonSelect.value&&q.lesson_id!==lessonSelect.value)return false;
  return true;
 }
 function bindQuizActions(){
  $$("[data-pub-quiz]",existingList).forEach(b=>b.onclick=async()=>{
   const {error}=await supabase.from("quizzes").update({is_published:b.dataset.value==="true"}).eq("id",b.dataset.pubQuiz);
   if(error)toast(error.message,"error");else{const q=quizRows.find(x=>x.id===b.dataset.pubQuiz);if(q)q.is_published=b.dataset.value==="true";renderExistingQuizzes();}
  });
  $$("[data-open-quiz]",existingList).forEach(b=>b.onclick=()=>questionEditor(b.dataset.openQuiz));
  $$("[data-edit-quiz]",existingList).forEach(b=>b.onclick=async()=>{
   const q=quizRows.find(x=>x.id===b.dataset.editQuiz);if(!q)return;
   const title=await uiPrompt("Quiz title",q.title);if(title===null)return;
   const duration=await uiPrompt("Time limit in minutes",String(q.duration_minutes));if(duration===null)return;
   const n=Number(duration);
   if(!title.trim()||!Number.isInteger(n)||n<1||n>300)return toast("Please enter a quiz title and a time limit between 1 and 300 minutes.","error");
   const {error}=await supabase.from("quizzes").update({title:title.trim(),duration_minutes:n}).eq("id",q.id);
   if(error)toast(error.message,"error");else{q.title=title.trim();q.duration_minutes=n;renderExistingQuizzes();}
  });
  $$("[data-delete-quiz]",existingList).forEach(b=>b.onclick=async()=>{
   if(!(await uiConfirm("This will permanently delete the quiz, its questions and all student attempts/results. This cannot be undone.",{danger:true})))return;
   const {error}=await supabase.from("quizzes").delete().eq("id",b.dataset.deleteQuiz);
   if(error)toast(error.message,"error");else{const index=quizRows.findIndex(x=>x.id===b.dataset.deleteQuiz);if(index>=0)quizRows.splice(index,1);renderExistingQuizzes();}
  });
 }
 function renderExistingQuizzes(){
  if(!sectionSelect.value){resetExisting();return;}
  const list=quizRows.filter(currentQuizFilter);
  const scope=lessonSelect.value?"this lesson":subjectSelect.value?"this subject":sectionSelect.value==="O/L"&&gradeSelect.value?"this O/L grade":sectionSelect.value==="A/L"&&streamSelect.value?"this A/L stream":sectionSelect.value+" section";
  existingList.innerHTML=list.length?'<p class="muted">'+list.length+' quiz'+(list.length===1?"":"zes")+' in '+esc(scope)+'.</p>'+list.map(q=>`<article class="quiz-admin-item"><div><b>${esc(q.title)}</b><small>${esc(q.lessons?.subjects?.name||"Subject")} · ${esc(q.lessons?.title||"Lesson")} · ${q.is_published?"Published":"Draft"}</small></div><button class="btn small ghost" data-open-quiz="${q.id}">Manage questions</button><button class="text-btn" data-edit-quiz="${q.id}">Edit</button><button class="text-btn" data-delete-quiz="${q.id}">Delete</button><button class="text-btn" data-pub-quiz="${q.id}" data-value="${!q.is_published}">${q.is_published?"Unpublish":"Publish"}</button></article>`).join(""):'<p class="muted">No quizzes have been created for this selection yet.</p>';
  bindQuizActions();
 }
 async function loadGrades(keep=""){
  const rows=sectionSelect.value==="O/L"?gradeRows.filter(g=>g.level_id===levelId("O/L")):[];
  setOptions(gradeSelect,rows,"Choose O/L grade",keep);
  gradeSelect.disabled=!rows.length;
  if(!rows.length)gradeSelect.innerHTML='<option value="">'+(sectionSelect.value==="A/L"?"Not required for A/L":"No O/L grades available")+'</option>';
 }
 async function loadSubjects(keep=""){
  const gradeId=gradeSelect.value,section=sectionSelect.value;
  let rows=[];
  if(section==="O/L"&&gradeId)rows=subjectRows.filter(s=>s.grade_id===gradeId&&!s.stream_id);
  else if(section==="A/L"&&streamSelect.value){
   const assigned=new Set(subjectAssignmentRows.filter(a=>a.stream_id===streamSelect.value).map(a=>a.subject_id));
   rows=subjectRows.filter(s=>s.grade_id===null&&assigned.has(s.id));
  }
  setOptions(subjectSelect,rows,"Choose subject",keep);
  subjectSelect.disabled=!rows.length;
  if(!rows.length)subjectSelect.innerHTML='<option value="">'+(section==="A/L"?(streamSelect.value?"No subjects in this stream":"Choose A/L stream first"):(gradeId?"No subjects created for this grade":"Choose O/L grade first"))+'</option>';
 }
 async function loadLessons(keep=""){
  const subject=selectedSubject();
  const {data,error}=subject?await supabase.from("lessons").select("id,title").eq("subject_id",subject.id).order("sort_order").order("title"):{data:[],error:null};
  if(error){lessonSelect.innerHTML='<option value="">Unable to load lessons</option>';msg($("#quiz-msg"),error.message,true);return;}
  setOptions(lessonSelect,(data||[]).map(x=>({id:x.id,name:x.title})),"Choose lesson",keep);
  lessonSelect.disabled=!(data||[]).length;
  if(!(data||[]).length)lessonSelect.innerHTML='<option value="">No lessons available for this subject</option>';
 }
 function updateCreateAvailability(){
  const pathReady=sectionSelect.value==="A/L"?Boolean(streamSelect.value):Boolean(gradeSelect.value);
  const enabled=Boolean(sectionSelect.value&&pathReady&&subjectSelect.value&&lessonSelect.value);
  titleInput.disabled=!enabled;timeInput.disabled=!enabled;createButton.disabled=!enabled;
 }
 async function onSectionChange(keep={}) {
  const isAL=sectionSelect.value==="A/L";
  streamWrap.classList.toggle("hidden",!isAL);gradeWrap.classList.toggle("hidden",isAL);
  streamSelect.required=isAL;gradeSelect.required=!isAL;
  if(!isAL)streamSelect.value="";
  if(isAL&&keep.stream){const wanted=streamRows.find(x=>x.id===keep.stream||x.name===keep.stream);if(wanted)streamSelect.value=wanted.id;}
  await loadGrades(keep.grade||"");
  if(isAL){
   await loadSubjects(keep.subject||"");
   if(keep.subject&&subjectSelect.value===keep.subject)await loadLessons(keep.lesson||"");
   else{lessonSelect.innerHTML='<option value="">Choose subject first</option>';lessonSelect.disabled=true;}
  }else if(keep.grade&&gradeSelect.value===keep.grade){
   await loadSubjects(keep.subject||"");
   if(keep.subject&&subjectSelect.value===keep.subject)await loadLessons(keep.lesson||"");
  }else{
   subjectSelect.innerHTML='<option value="">Choose O/L grade first</option>';subjectSelect.disabled=true;
   lessonSelect.innerHTML='<option value="">Choose subject first</option>';lessonSelect.disabled=true;
  }
  updateCreateAvailability();persist();renderExistingQuizzes();
 }
 sectionSelect.onchange=async()=>{streamSelect.value="";gradeSelect.value="";subjectSelect.value="";lessonSelect.value="";await onSectionChange();};
 streamSelect.onchange=async()=>{subjectSelect.value="";lessonSelect.value="";await loadSubjects();lessonSelect.innerHTML='<option value="">Choose subject first</option>';lessonSelect.disabled=true;updateCreateAvailability();persist();renderExistingQuizzes();};
 gradeSelect.onchange=async()=>{subjectSelect.value="";lessonSelect.value="";await loadSubjects();lessonSelect.innerHTML='<option value="">Choose subject first</option>';lessonSelect.disabled=true;updateCreateAvailability();persist();renderExistingQuizzes();};
 subjectSelect.onchange=async()=>{lessonSelect.value="";await loadLessons();updateCreateAvailability();persist();renderExistingQuizzes();};
 lessonSelect.onchange=()=>{updateCreateAvailability();persist();renderExistingQuizzes();};
 $("#quiz-create").onsubmit=async e=>{
  e.preventDefault();
  if(!sectionSelect.value||!selectedSubject()||!lessonSelect.value)return;
  if(sectionSelect.value==="O/L"&&!gradeSelect.value)return;
  if(sectionSelect.value==="A/L"&&!selectedStreamRow())return toast("Please choose a valid A/L stream.","error");
  createButton.disabled=true;
  try{
   const {data:createdQuiz,error}=await supabase.from("quizzes").insert({lesson_id:lessonSelect.value,title:titleInput.value.trim(),duration_minutes:Number(timeInput.value)}).select("id").single();
   if(error)throw error;
   const subject=selectedSubject(),lessonName=lessonSelect.options[lessonSelect.selectedIndex]?.textContent||"Lesson";
   quizRows.push({id:createdQuiz.id,lesson_id:lessonSelect.value,title:titleInput.value.trim(),duration_minutes:Number(timeInput.value),is_published:false,lessons:{title:lessonName,subjects:{id:subject.id,name:subject.name,grade_id:subject.grade_id,stream_id:subject.stream_id,grades:sectionSelect.value==="O/L"?{level_id:selectedLevel()}:null,subject_streams:{name:sectionSelect.value==="A/L"?selectedStreamRow()?.name:null}}}});
   titleInput.value="";renderExistingQuizzes();persist();
   toast("Quiz created successfully. You can now add questions.");
   await questionEditor(createdQuiz.id);
  }catch(x){msg($("#quiz-msg"),x.message,true);}
  finally{updateCreateAvailability();}
 };
 resetExisting();
 // Restore the last valid selection in order. Invalid/deactivated choices are safely skipped.
 if(saved.section==="O/L"||saved.section==="A/L"){
  sectionSelect.value=saved.section;
  await onSectionChange(saved);
  if(saved.section==="O/L"&&saved.grade&&gradeSelect.value===saved.grade){
   await loadSubjects(saved.subject||"");
   if(saved.subject&&subjectSelect.value===saved.subject)await loadLessons(saved.lesson||"");
  }
  updateCreateAvailability();persist();renderExistingQuizzes();
 }
}
async function questionEditor(id){
 const box=$("#question-editor");
 const {data:quiz,error:qe}=await supabase.from("quizzes").select("id,title").eq("id",id).single();
 if(qe)return msg(box,qe.message,true);
 // Always use the quiz ID confirmed by Supabase, never an unverified/stale UI value.
 const quizId=quiz.id;
 const {data:questions,error:qe2}=await supabase.from("questions").select("*").eq("quiz_id",quizId).order("sort_order");
 if(qe2)return msg(box,qe2.message,true);
 const all=["A","B","C","D","E"];let mode=0,editing=null;
 const list=(questions||[]).map(x=>'<div class="manage-item"><span>'+esc(x.question_text)+'</span><small>'+x.marks+' mark(s)</small><button class="text-btn" data-edit-question="'+x.id+'">Edit</button><button class="text-btn" data-delete-question="'+x.id+'">Delete</button></div>').join("")||'<div class="empty">No questions have been added yet.</div>';
 function bindList(){
  box.querySelectorAll("[data-edit-question]").forEach(btn=>btn.onclick=async()=>{
   const qid=btn.dataset.editQuestion;
   const {data:q,error}=await supabase.from("questions").select("*").eq("id",qid).single();if(error)return toast(error.message,"error");
   const {data:opts,error:oe}=await supabase.from("options").select("*").eq("question_id",qid).order("sort_order");if(oe)return toast(oe.message,"error");
   if(!opts||opts.length<4)return toast("This question does not have all four required answers.","error");
   render(opts.length>=5?5:4);editing=qid;
   const card=box.querySelector('[data-question-slot="0"]');card.querySelector(".bulk-question-text").value=q.question_text||"";
   all.slice(0,mode).forEach((letter,i)=>card.querySelector('[data-option="'+letter+'"]').value=opts[i]?.option_text||"");
   card.querySelector(".bulk-correct").value=all[Math.max(0,opts.findIndex(o=>o.is_correct))]||"A";
   box.scrollIntoView({behavior:"smooth",block:"start"});
  });
  box.querySelectorAll("[data-delete-question]").forEach(btn=>btn.onclick=async()=>{
   if(!(await uiConfirm("This question will be permanently deleted.",{danger:true})))return;
   const {error}=await supabase.from("questions").delete().eq("id",btn.dataset.deleteQuestion);
   if(error)toast(error.message,"error");else questionEditor(id);
  });
 }
 function picker(){
  mode=0;editing=null;
  box.innerHTML='<hr><span class="eyebrow">QUESTION EDITOR</span><h2>'+esc(quiz.title)+'</h2><section class="question-mode-picker"><h3>Choose question format</h3><p class="muted">Choose how many answer options each question has. You can paste up to 10 questions at once.</p><div class="question-mode-buttons"><button type="button" class="btn primary" data-mode="4">4 answers per question <small>A–D</small></button><button type="button" class="btn primary" data-mode="5">5 answers per question <small>A–E</small></button></div></section><h2 class="subheading">Questions already added</h2><div class="manage-list">'+list+'</div>';
  box.querySelectorAll("[data-mode]").forEach(btn=>btn.onclick=()=>render(Number(btn.dataset.mode)));
  bindList();
 }
 function promptText(n){
  const letters=all.slice(0,n);
  const options=letters.map((v,i)=>v+") පිළිතුර "+(i+1)).join("\n");
  return "ඔබ ශ්‍රී ලංකාවේ විෂය නිර්දේශයට අදාළ MCQ ප්‍රශ්න සකස් කරන ගුරුවරයෙකු ලෙස කටයුතු කරන්න. මම ලබාදෙන PDF පාඩම් කොටස පමණක් භාවිතා කර ප්‍රශ්න කට්ටල 2ක් සකස් කරන්න. එක් කට්ටලයකට ප්‍රශ්න 10 බැගින්, මුළු ප්‍රශ්න 20ක් ලබාදෙන්න.\n\n"+
   "කට්ටලය 01 සහ කට්ටලය 02 එකිනෙකට වෙනස් විය යුතුයි. දෙවන කට්ටලයේ පළමු කට්ටලයේ ප්‍රශ්න නැවත අසන්න එපා. ප්‍රශ්න සියල්ල සිංහලෙන්, පැහැදිලිව සහ පාඩමේ කරුණු මත පමණක් සකස් කරන්න.\n"+
   "සෑම ප්‍රශ්නයකටම පිළිතුරු විකල්ප "+n+"ක් පමණක් ("+letters.join(", ")+") සහ නිවැරදි පිළිතුර එකක් ලබාදෙන්න. නිවැරදි පිළිතුරු අකුරු විවිධ ලෙස බෙදාහරින්න.\n\n"+
   "ප්‍රතිදානය කට්ටල දෙක සඳහා වෙන වෙනම Code Block දෙකකින් ලබාදෙන්න. එක් එක් Code Block එක ඇතුළත පමණක් පහත ආකෘතිය භාවිතා කරන්න. QUESTION 1 සිට QUESTION 10 දක්වා අංකනය එක් එක් කට්ටලයට නැවත ආරම්භ කරන්න.\n"+
   "QUESTION 1: ප්‍රශ්නය\n"+options+"\nCORRECT ANSWER: A\n\n"+
   "QUESTION 2: ප්‍රශ්නය\n"+options+"\nCORRECT ANSWER: B\n"+
   "මේ ආකාරයට QUESTION 10 දක්වා ලබාදෙන්න.\n\n"+
   "ඉතා වැදගත්: පේළි වෙන් කිරීමට සැබෑ New Line පමණක් භාවිතා කරන්න. Backslash (\\), Slash හෝ වෙනත් වෙන්කිරීමේ සංකේත පේළි අවසානයේ කිසිවිටෙක නොදමන්න. Code Block ඇතුළත අමතර විස්තර හෝ හැඳින්වීම් නොදමන්න. ප්‍රශ්න 20ක් සකස් කිරීමට කරුණු ප්‍රමාණවත් නොවේ නම් කරුණු නිර්මාණය නොකර ඒ බව කියන්න.\n\n"+
   "PDF එකෙන් පිටපත් කළ පාඩම් කොටස:\n[මෙතැන පාඩම් කොටස ඇතුළත් කරන්න]";
 }
 function render(n){
  mode=n;editing=null;const letters=all.slice(0,n);
  const cards=Array.from({length:10},(_,i)=>'<section class="question-bulk-card" data-question-slot="'+i+'"><div class="question-bulk-heading"><h3>Question '+(i+1)+'</h3><span>Optional</span></div><label>Question<textarea class="bulk-question-text" rows="2" placeholder="Write question '+(i+1)+'"></textarea></label><div class="question-bulk-options">'+letters.map(v=>'<label>Option '+v+'<input class="bulk-option" data-option="'+v+'" placeholder="Answer '+v+'"></label>').join("")+'</div><label>Correct answer<select class="bulk-correct">'+letters.map((v,j)=>'<option value="'+v+'" '+(j===0?'selected':'')+'>'+v+'</option>').join("")+'</select></label></section>').join("");
  box.innerHTML='<hr><span class="eyebrow">QUESTION EDITOR</span><h2>'+esc(quiz.title)+'</h2><div class="question-mode-current"><span>Selected format</span><strong>'+n+' answers per question ('+letters.join(", ")+')</strong><button type="button" class="btn ghost small" id="change-mode">Change format</button></div><section class="question-import-panel"><div><span class="eyebrow">BULK IMPORT · 10 QUESTIONS</span><h3>Paste questions from ChatGPT</h3><p class="muted">Generate 10 questions in this format, copy all of them and paste once below.</p></div><textarea id="question-bulk-paste" rows="12" placeholder="QUESTION 1: ...&#10;'+letters.map(v=>v+') ...').join("&#10;")+'&#10;CORRECT ANSWER: B&#10;&#10;QUESTION 2: ..."></textarea><div class="question-import-actions"><button type="button" class="btn ghost" id="copy-question-format">Copy ChatGPT prompt</button><button type="button" class="btn primary" id="fill-questions">Fill 10 questions</button></div><p class="muted question-import-hint">Format: QUESTION 1:, '+letters.map(v=>v+')').join(", ")+', CORRECT ANSWER: B. Repeat through QUESTION 10.</p></section><form id="question-create" class="question-bulk-form"><div class="question-bulk-grid">'+cards+'</div><div class="question-bulk-submit"><button class="btn primary" type="submit">Save all completed questions</button><span class="muted">Empty slots are ignored. Save 1–10 complete questions.</span></div></form><div id="question-msg"></div><h2 class="subheading">Questions already added</h2><div class="manage-list">'+list+'</div>';
  $("#change-mode").onclick=picker;
  $("#copy-question-format").onclick=()=>{GenUI.copy(promptText(n));toast("ChatGPT prompt copied. Paste it into ChatGPT with your PDF.");};
  function parse(raw){
   const blocks=[];let cur=null,active="";
   raw.replace(/\r/g,"").split("\n").forEach(original=>{
    const line=original.replace(/\\+\s*$/,"").trim();if(!line||line.startsWith("```"))return;
    const h=line.match(/^(?:QUESTION|Q)\s*(10|[1-9])\s*[:.)-]\s*(.*)$/i)||line.match(/^(10|[1-9])[.)]\s+(.+)$/);
    if(h){cur={question:(h[2]||"").trim(),options:{},correct:"A"};blocks.push(cur);active="";return;}
    if(!cur)return;
    const c=line.match(/^(?:CORRECT(?:\s+ANSWER)?|ANSWER|නිවැරදි\s*පිළිතුර)\s*[:=-]\s*([A-E])/i);
    if(c){cur.correct=c[1].toUpperCase();active="";return;}
    const o=line.match(/^([A-E])\s*[).:-]\s*(.*)$/i);
    if(o){active=o[1].toUpperCase();cur.options[active]=o[2].trim();return;}
    if(active)cur.options[active]+=(cur.options[active]?" ":"")+line;else cur.question+=(cur.question?" ":"")+line;
   });
   return blocks.slice(0,10);
  }
  $("#fill-questions").onclick=()=>{
   const raw=$("#question-bulk-paste").value.trim();if(!raw)return toast("Paste the ChatGPT questions first.","error");
   const parsed=parse(raw);if(!parsed.length)return toast("Question format not recognised. Use Copy ChatGPT prompt.","error");
   parsed.forEach((item,i)=>{
    const card=box.querySelector('[data-question-slot="'+i+'"]');card.querySelector(".bulk-question-text").value=item.question;
    letters.forEach(v=>card.querySelector('[data-option="'+v+'"]').value=item.options[v]||"");
    card.querySelector(".bulk-correct").value=letters.includes(item.correct)?item.correct:"A";
   });
   toast(parsed.length+" question(s) filled. Review and save.");
  };
  box.querySelectorAll("[data-edit-question]").forEach(btn=>btn.onclick=async()=>{
   const qid=btn.dataset.editQuestion,{data:q,error}=await supabase.from("questions").select("*").eq("id",qid).single();if(error)return toast(error.message,"error");
   const {data:opts,error:oe}=await supabase.from("options").select("*").eq("question_id",qid).order("sort_order");if(oe)return toast(oe.message,"error");
   if(!opts||opts.length<4)return toast("This question does not have all four required answers.","error");
   render(opts.length>=5?5:4);editing=qid;const card=box.querySelector('[data-question-slot="0"]');
   card.querySelector(".bulk-question-text").value=q.question_text||"";
   all.slice(0,mode).forEach((v,i)=>card.querySelector('[data-option="'+v+'"]').value=opts[i]?.option_text||"");
   card.querySelector(".bulk-correct").value=all[Math.max(0,opts.findIndex(o=>o.is_correct))]||"A";
  });
  $("#question-create").onsubmit=async e=>{
   e.preventDefault();const submit=$("#question-create button[type=submit]");submit.disabled=true;
   try{
    const done=[];box.querySelectorAll("[data-question-slot]").forEach((card,i)=>{
     const q=card.querySelector(".bulk-question-text").value.trim(),opts=letters.map(v=>card.querySelector('[data-option="'+v+'"]').value.trim());
     if(!q&&!opts.some(Boolean))return;
     if(!q||opts.some(v=>!v))throw Error("Question "+(i+1)+" is incomplete. Fill its question and all "+n+" answers, or leave it empty.");
     const correct=card.querySelector(".bulk-correct").value;done.push({q,opts,correctIndex:letters.indexOf(correct)});
    });
    if(!done.length)throw Error("Enter at least one complete question.");
    if(editing&&done.length!==1)throw Error("Edit only Question 1 when updating an existing question.");
    if(editing){
     const qid=editing;const {data:old,error:oe}=await supabase.from("options").select("*").eq("question_id",qid).order("sort_order");if(oe)throw oe;
     const {error:uq}=await supabase.from("questions").update({question_text:done[0].q}).eq("id",qid);if(uq)throw uq;
     for(let i=0;i<done[0].opts.length;i++){
      const payload={question_id:qid,option_text:done[0].opts[i],is_correct:i===done[0].correctIndex,sort_order:i+1};
      const result=old[i]?await supabase.from("options").update(payload).eq("id",old[i].id):await supabase.from("options").insert(payload);if(result.error)throw result.error;
     }
     const removed=old.slice(done[0].opts.length);if(removed.length){const {error}=await supabase.from("options").delete().in("id",removed.map(x=>x.id));if(error)throw error;}
     editing=null;await questionEditor(id);toast("Question and answers updated.");
    }else{
     const inserted=[];
     try{
      for(let i=0;i<done.length;i++){
       const {data:q,error}=await supabase.from("questions").insert({quiz_id:quizId,question_text:done[i].q,sort_order:(questions||[]).length+i+1}).select().single();if(error)throw error;
       inserted.push(q.id);
       const {error:oe}=await supabase.from("options").insert(done[i].opts.map((v,j)=>({question_id:q.id,option_text:v,is_correct:j===done[i].correctIndex,sort_order:j+1})));if(oe)throw oe;
      }
     }catch(err){if(inserted.length)await supabase.from("questions").delete().in("id",inserted);throw err;}
     await questionEditor(id);toast(done.length+" questions saved successfully.");
    }
   }catch(err){msg($("#question-msg"),err.message||"Could not save questions.",true);}
   finally{if(submit.isConnected)submit.disabled=false;}
  };
 }
 picker();
}
async function sitePopupsTab(){
 const c=$("#admin-content");if(!c)return;
 const {data:items,error}=await supabase.from("site_popups").select("id,title,message,is_active,created_at,updated_at").order("created_at",{ascending:false});
 if(error)return msg(c,error.message,true);
 c.innerHTML=`<span class="eyebrow">SITE ANNOUNCEMENTS</span><h2>Popup messages</h2>
 <p class="muted">Create a message for students. Only the newest active message is shown when a student opens the dashboard after signing in.</p>
 <form id="site-popup-form" class="admin-form wide">
  <label>Popup title (optional)<input id="site-popup-title-input" maxlength="100" placeholder="e.g. Important announcement"></label>
  <label>Message<textarea id="site-popup-message-input" rows="5" maxlength="3000" required placeholder="Type the message students should see…"></textarea></label>
  ${audienceFields("site-popup")}
  <label class="site-popup-active-choice"><input id="site-popup-active-input" type="checkbox" checked> Show this message immediately</label>
  <button class="btn primary" type="submit">Save popup message</button>
 </form>
 <div id="site-popup-admin-feedback" aria-live="polite"></div>
 <h2 class="subheading">Saved messages</h2>
 <div class="manage-list site-popup-admin-list">${(items||[]).map(item=>`<article class="quiz-admin-item site-popup-admin-item">
  <div class="site-popup-admin-copy"><b>${esc(item.title||"Message without a title")}</b><small>${item.is_active?"Active":"Inactive"} · ${new Date(item.created_at).toLocaleString()}</small><p>${esc(item.message).replace(/\r?\n/g," ")}</p></div>
  <button type="button" class="text-btn" data-popup-toggle="${item.id}" data-active="${item.is_active}">${item.is_active?"Deactivate":"Activate"}</button>
  <button type="button" class="text-btn danger" data-popup-delete="${item.id}">Delete</button>
 </article>`).join("")||'<div class="empty">No popup messages have been created yet.</div>'}</div>`;
 setupAudienceFields("site-popup","#site-popup-admin-feedback");
 $("#site-popup-form").onsubmit=async e=>{
  e.preventDefault();const button=$('button[type="submit"]',e.currentTarget);button.disabled=true;
  try{
   const title=$("#site-popup-title-input").value.trim(),message=$("#site-popup-message-input").value.trim(),active=$("#site-popup-active-input").checked,audience=readAudience("site-popup");
   if(title.length>100)throw Error("The title must be 100 characters or fewer.");
    if(!message)throw Error("Please enter a message.");
   if(active){const {error:deactivateError}=await supabase.from("site_popups").update({is_active:false}).eq("is_active",true);if(deactivateError)throw deactivateError;}
   const {error:insertError}=await supabase.from("site_popups").insert({title:title||null,message,is_active:active,...audience});if(insertError)throw insertError;
   await sitePopupsTab();
   toast("Popup message saved.");
  }catch(x){msg($("#site-popup-admin-feedback"),x.message,true);}
  finally{if(button.isConnected)button.disabled=false;}
 };
 $$("[data-popup-toggle]").forEach(button=>button.onclick=async()=>{
  button.disabled=true;
  try{
   const activate=button.dataset.active!=="true";
   if(activate){const {error:deactivateError}=await supabase.from("site_popups").update({is_active:false}).eq("is_active",true);if(deactivateError)throw deactivateError;}
   const {error:updateError}=await supabase.from("site_popups").update({is_active:activate}).eq("id",button.dataset.popupToggle);if(updateError)throw updateError;
   await sitePopupsTab();
   toast(activate?"Popup message activated.":"Popup message deactivated.");
  }catch(x){toast(x.message||"Could not update popup message.","error");button.disabled=false;}
 });
 $$("[data-popup-delete]").forEach(button=>button.onclick=async()=>{
  if(!confirm("Delete this popup message permanently?"))return;
  button.disabled=true;
  try{const {error:deleteError}=await supabase.from("site_popups").delete().eq("id",button.dataset.popupDelete);if(deleteError)throw deleteError;await sitePopupsTab();toast("Popup message deleted.");}
  catch(x){toast(x.message||"Could not delete popup message.","error");button.disabled=false;}
 });
}


async function notificationsTab(){
 const c=$("#admin-content");if(!c)return;
 const {data:items,error}=await supabase.from("notifications").select("id,title,message,created_at").order("created_at",{ascending:false}).limit(30);
 if(error)return msg(c,error.message,true);
 c.innerHTML='<span class="eyebrow">STUDENT COMMUNICATION</span><h2>In-App Notifications</h2>'+
 '<p class="muted">Send an instant notification to all students, O/L, A/L, or a selected grade. Notifications appear in the bell while students are using QuizHub and remain in their notification history.</p>'+
 '<form id="qh-notification-form" class="admin-form wide">'+
 '<label>Notification title <span class="muted">(optional)</span><input id="qh-notification-title" maxlength="120" placeholder="Leave blank to send without a title"></label>'+
 '<label>Message<textarea id="qh-notification-message" rows="4" maxlength="3000" required placeholder="Write your notification…"></textarea></label>'+
 '<label>Audience<select id="qh-notification-audience"><option value="all">All students</option><option value="O/L">O/L students</option><option value="A/L">A/L students</option><option value="grade">Selected grade</option></select></label>'+
 '<label id="qh-notification-grade-wrap" class="hidden">Education level<select id="qh-notification-grade-level"><option value="O/L">O/L</option><option value="A/L">A/L</option></select><span class="muted">Choose a grade</span><select id="qh-notification-grade"><option value="">All grades</option></select></label>'+
 '<button class="btn primary" type="submit" id="qh-notification-send">Send notification</button></form>'+
 '<div id="qh-notification-feedback" aria-live="polite"></div>'+
 '<h2 class="subheading">Recently sent</h2><div class="manage-list qh-notification-admin-list">'+
 ((items||[]).map(n=>'<article class="quiz-admin-item"><div><b>'+esc(n.title||'Notification')+'</b><small>'+new Date(n.created_at).toLocaleString()+'</small><p>'+esc(n.message)+'</p></div><button type="button" class="text-btn danger" data-notification-delete="'+esc(n.id)+'">Delete</button></article>').join("")||'<div class="empty">No notifications have been sent yet.</div>')+'</div>';
 $$(".qh-notification-admin-list [data-notification-delete]").forEach(button=>button.onclick=async()=>{
  if(!confirm("Delete this notification for all students? This cannot be undone."))return;
  button.disabled=true;
  try{const {error:deleteError}=await supabase.from("notifications").delete().eq("id",button.dataset.notificationDelete);if(deleteError)throw deleteError;toast("Notification deleted for all students.");await notificationsTab();}
  catch(error){toast(error.message||"Could not delete notification.","error");button.disabled=false;}
 });
 const audience=$("#qh-notification-audience"),level=$("#qh-notification-grade-level"),grade=$("#qh-notification-grade"),wrap=$("#qh-notification-grade-wrap");
 const loadGrades=async()=>{
  const {data:lev,error:le}=await supabase.from("education_levels").select("id").eq("code",level.value).maybeSingle();
  if(le)throw le;
  if(!lev){grade.innerHTML='<option value="">All grades</option>';return;}
  const {data:gs,error:ge}=await supabase.from("grades").select("name").eq("level_id",lev.id).eq("is_active",true).order("sort_order").order("name");
  if(ge)throw ge;
  grade.innerHTML='<option value="">All grades</option>'+(gs||[]).map(g=>'<option value="'+esc(g.name)+'">'+esc(g.name)+'</option>').join("");
 };
 audience.onchange=()=>{
  wrap.classList.toggle("hidden",audience.value!=="grade");
  if(audience.value==="grade")loadGrades().catch(e=>msg($("#qh-notification-feedback"),e.message,true));
 };
 level.onchange=()=>loadGrades().catch(e=>msg($("#qh-notification-feedback"),e.message,true));
 $("#qh-notification-form").onsubmit=async e=>{
  e.preventDefault();
  const button=$("#qh-notification-send");button.disabled=true;
  try{
   const target=audience.value;
   const educationLevel=target==="O/L"||target==="A/L"?target:target==="grade"?level.value:null;
   const targetGrade=target==="grade"?(grade.value||null):null;
   const {data,error}=await supabase.rpc("send_quizhub_notification",{
    p_title:$("#qh-notification-title").value.trim()||null,
    p_message:$("#qh-notification-message").value.trim(),
    p_education_level:educationLevel,
    p_grade:targetGrade
   });
   if(error)throw error;
   toast("Notification sent successfully.");
   await notificationsTab();
  }catch(error){msg($("#qh-notification-feedback"),error.message||"Could not send notification.",true);}
  finally{if(button.isConnected)button.disabled=false;}
 };
}

async function advertisementsTab(){
 const c=$("#admin-content");if(!c)return;
 const {data:items,error}=await supabase.from("site_advertisements").select("*").order("created_at",{ascending:false});
 if(error)return msg(c,error.message,true);
 const activeAnalyticsAd=(items||[]).find(item=>item.is_active);
 const selectedAnalyticsAd=activeAnalyticsAd?.id||(items||[])[0]?.id||"";
 c.innerHTML=`<span class="eyebrow">PROMOTION MANAGEMENT</span><h2>QuizHub advertisements</h2>
 <p class="muted">Upload an image advertisement. Only one advertisement can be active at a time.</p>
 <form id="quizhub-ad-form" class="admin-form wide">
  <label>Advertisement title (optional)<input id="quizhub-ad-title" maxlength="100" placeholder="Short title"></label>
  ${audienceFields("quizhub-ad")}
  <label>Advertisement image (JPG, PNG or WebP)<input id="quizhub-ad-image" type="file" accept="image/png,image/jpeg,image/webp" required></label>
  <label>Minimum display time (seconds)<input id="quizhub-ad-duration" type="number" min="1" max="300" value="8" required></label>
  <label>Wait after closing before showing again (seconds) <span class="muted">(optional)</span><input id="quizhub-ad-interval" type="number" min="10" max="86400" placeholder="Leave blank to disable automatic repeat"></label>
  <label>Maximum total displays per user <span class="muted">(optional)</span><input id="quizhub-ad-count" type="number" min="1" max="10" placeholder="Leave blank for no limit"></label>
  <label class="site-popup-active-choice"><input id="quizhub-ad-active" type="checkbox" checked> Activate this advertisement after saving</label>
  <button class="btn primary" type="submit">Upload advertisement</button>
 </form>
 <div id="quizhub-ad-feedback" aria-live="polite"></div>
 <h2 class="subheading">Advertisement analytics</h2>
 <p class="muted">Views are recorded whenever an advertisement is opened by a signed-in student. Unique viewers count each student once in the selected period.</p>
 <div class="ad-analytics-toolbar">
  <label>Advertisement<select id="ad-analytics-ad">${(items||[]).map(item=>'<option value="'+esc(item.id)+'"'+(item.id===selectedAnalyticsAd?' selected':'')+'>'+esc(item.title||"QuizHub advertisement")+(item.is_active?' · Active':'')+'</option>').join("")}</select></label>
  <label>From<input id="ad-analytics-from" type="date"></label>
  <label>To<input id="ad-analytics-to" type="date"></label>
  <button type="button" class="btn ghost small" id="ad-analytics-refresh">↻ Refresh</button>
 </div>
 <div id="ad-analytics-content"><div class="empty">Loading advertisement analytics…</div></div>
 <h2 class="subheading">Saved advertisements</h2>
 <div class="manage-list quizhub-ad-admin-list">${(items||[]).map(item=>`<article class="quiz-admin-item quizhub-ad-admin-item">
  <img src="${esc(item.image_url)}" alt="" loading="lazy">
  <div class="quizhub-ad-admin-copy"><b>${esc(item.title||"QuizHub advertisement")}</b><small>${item.is_active?"Active":"Inactive"} · ${item.display_duration_seconds}s display · ${item.repeat_interval_seconds==null?"No automatic repeat":item.repeat_interval_seconds+"s repeat interval"} · ${item.max_displays==null?"Unlimited displays":item.max_displays+" total displays"}</small><small>${new Date(item.created_at).toLocaleString()}</small></div>
  <button type="button" class="text-btn" data-ad-toggle="${item.id}" data-active="${item.is_active}">${item.is_active?"Deactivate":"Activate"}</button>
  <button type="button" class="text-btn danger" data-ad-delete="${item.id}" data-path="${esc(item.image_path)}">Delete</button>
 </article>`).join("")||'<div class="empty">No advertisements have been uploaded yet.</div>'}</div>`;
 setupAudienceFields("quizhub-ad","#quizhub-ad-feedback");
 const fromInput=$("#ad-analytics-from"),toInput=$("#ad-analytics-to"),adFilter=$("#ad-analytics-ad"),analyticsHost=$("#ad-analytics-content");
 const today=new Date(),startDate=new Date(today);startDate.setDate(today.getDate()-29);
 const dateKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
 fromInput.value=dateKey(startDate);toInput.value=dateKey(today);
 function renderAdAnalytics(rows,from,to){
  const days=new Map(),users=new Set(),cur=new Date(from+"T00:00:00"),last=new Date(to+"T00:00:00");
  while(cur<=last){days.set(dateKey(cur),{views:0,users:new Set()});cur.setDate(cur.getDate()+1);}
  rows.forEach(row=>{const d=days.get(dateKey(new Date(row.viewed_at)));if(d){d.views++;if(row.user_id){d.users.add(row.user_id);users.add(row.user_id);}}});
  const values=Array.from(days.entries()).map(([date,v])=>({date:date.slice(5),views:v.views,unique:v.users.size}));
  const max=Math.max(1,...values.map(v=>Math.max(v.views,v.unique))),W=760,H=260,L=45,R=15,T=18,B=42,PW=W-L-R,PH=H-T-B;
  const xx=i=>L+(values.length<2?PW/2:i*PW/(values.length-1)),yy=v=>T+PH-v/max*PH,bw=Math.max(3,Math.min(14,PW/Math.max(1,values.length)*.55));
  let bars="";
  values.forEach((v,i)=>{const x=xx(i)-bw/2,y1=yy(v.views),y2=yy(v.unique);bars+='<rect x="'+x.toFixed(1)+'" y="'+y1.toFixed(1)+'" width="'+bw+'" height="'+(T+PH-y1).toFixed(1)+'" rx="3" fill="#6177e8"><title>'+v.date+': '+v.views+' views</title></rect><rect x="'+(x+bw*.25).toFixed(1)+'" y="'+y2.toFixed(1)+'" width="'+(bw*.5).toFixed(1)+'" height="'+(T+PH-y2).toFixed(1)+'" rx="2" fill="#20a889"><title>'+v.date+': '+v.unique+' unique viewers</title></rect>';});
  let grid="";[0,.25,.5,.75,1].forEach(r=>{const y=T+PH-r*PH;grid+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="currentColor" opacity=".13"/><text x="'+(L-9)+'" y="'+(y+4)+'" text-anchor="end" fill="currentColor" font-size="10">'+Math.round(max*r)+'</text>';});
  const step=Math.max(1,Math.ceil(values.length/7));let labels="";
  values.forEach((v,i)=>{if(i%step===0||i===values.length-1)labels+='<text x="'+xx(i)+'" y="'+(H-18)+'" text-anchor="middle" fill="currentColor" font-size="10">'+esc(v.date)+'</text>';});
  analyticsHost.innerHTML='<div class="ad-analytics-stats"><div class="ad-analytics-stat"><span>Total views</span><strong>'+rows.length.toLocaleString()+'</strong></div><div class="ad-analytics-stat"><span>Unique viewers</span><strong>'+users.size.toLocaleString()+'</strong></div><div class="ad-analytics-stat"><span>Days analysed</span><strong>'+values.length.toLocaleString()+'</strong></div></div><div class="ad-analytics-chart-wrap"><div class="ad-analytics-legend"><span><i class="ad-legend-views"></i>Total views</span><span><i class="ad-legend-unique"></i>Unique viewers</span></div><svg class="ad-analytics-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Daily advertisement views and unique viewers graph">'+grid+bars+labels+'</svg></div><p class="muted ad-analytics-note">Daily unique viewers count a student once per day. The summary counts each student once across the selected date range.</p>';
 }
 async function loadAdAnalytics(){
  analyticsHost.innerHTML='<div class="empty">Loading advertisement analytics…</div>';
  try{
   const selectedAdId=adFilter.value;
   if(!selectedAdId){analyticsHost.innerHTML='<div class="empty">Select an advertisement to view its analytics. No advertisement is currently available.</div>';return;}
   const from=fromInput.value,to=toInput.value;if(!from||!to||from>to)throw Error("Please choose a valid date range.");
   const start=new Date(from+"T00:00:00").toISOString(),end=new Date(to+"T00:00:00");end.setDate(end.getDate()+1);
   const allRows=[];let offset=0;
   while(true){
    let q=supabase.from("site_advertisement_views").select("advertisement_id,user_id,viewed_at").eq("advertisement_id",selectedAdId).gte("viewed_at",start).lt("viewed_at",end.toISOString()).order("viewed_at",{ascending:true}).range(offset,offset+999);
    const {data,error}=await q;if(error)throw error;
    allRows.push(...(data||[]));
    if(!data||data.length<1000)break;
    offset+=1000;
   }
   renderAdAnalytics(allRows,from,to);
  }catch(error){analyticsHost.innerHTML='<div class="notice error">Analytics could not be loaded. Run SITE_ADVERTISEMENT_ANALYTICS_SETUP.sql in Supabase SQL Editor. '+esc(error.message)+'</div>';}
 }
 $("#ad-analytics-refresh").onclick=loadAdAnalytics;adFilter.onchange=loadAdAnalytics;fromInput.onchange=loadAdAnalytics;toInput.onchange=loadAdAnalytics;
 await loadAdAnalytics();
 $("#quizhub-ad-form").onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,button=$('button[type="submit"]',form);button.disabled=true;
  let uploadedPath="";
  try{
   const file=$("#quizhub-ad-image").files[0];
   if(!file)throw Error("Please choose an advertisement image.");
   if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Please upload a JPG, PNG or WebP image.");
   if(file.size>5*1024*1024)throw Error("The image must be 5 MB or smaller.");
   const audience=readAudience("quizhub-ad");
   const duration=Number($("#quizhub-ad-duration").value),intervalRaw=$("#quizhub-ad-interval").value.trim(),countRaw=$("#quizhub-ad-count").value.trim();
   const interval=intervalRaw===""?null:Number(intervalRaw),maxDisplays=countRaw===""?null:Number(countRaw);
   if(!Number.isInteger(duration)||duration<1||duration>300)throw Error("Display time must be between 1 and 300 seconds.");
   if(interval!==null&&(!Number.isInteger(interval)||interval<10||interval>86400))throw Error("Repeat interval must be between 10 and 86400 seconds, or left blank.");
   if(maxDisplays!==null&&(!Number.isInteger(maxDisplays)||maxDisplays<1||maxDisplays>10))throw Error("Maximum displays must be between 1 and 10, or left blank.");
   const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"-");
   uploadedPath=(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2))+"/"+safeName;
   const {error:uploadError}=await supabase.storage.from("quizhub-advertisements").upload(uploadedPath,file,{upsert:false,contentType:file.type});
   if(uploadError)throw uploadError;
   const {data:publicData}=supabase.storage.from("quizhub-advertisements").getPublicUrl(uploadedPath);
   const active=$("#quizhub-ad-active").checked;
   if(active){const {error:offError}=await supabase.from("site_advertisements").update({is_active:false}).eq("is_active",true);if(offError)throw offError;}
   const {error:insertError}=await supabase.from("site_advertisements").insert({title:$("#quizhub-ad-title").value.trim()||null,image_url:publicData.publicUrl,image_path:uploadedPath,display_duration_seconds:duration,repeat_interval_seconds:interval,max_displays:maxDisplays,is_active:active,...audience});
   if(insertError)throw insertError;
   await advertisementsTab();toast("Advertisement uploaded successfully.");
  }catch(error){
   if(uploadedPath)await supabase.storage.from("quizhub-advertisements").remove([uploadedPath]);
   msg($("#quizhub-ad-feedback"),error.message,true);
  }finally{if(button.isConnected)button.disabled=false;}
 };
 $$("[data-ad-toggle]").forEach(button=>button.onclick=async()=>{
  button.disabled=true;
  try{
   const activate=button.dataset.active!=="true";
   if(activate){const {error:offError}=await supabase.from("site_advertisements").update({is_active:false}).eq("is_active",true);if(offError)throw offError;}
   const {error:updateError}=await supabase.from("site_advertisements").update({is_active:activate}).eq("id",button.dataset.adToggle);if(updateError)throw updateError;
   await advertisementsTab();toast(activate?"Advertisement activated.":"Advertisement deactivated.");
  }catch(error){toast(error.message||"Could not update advertisement.","error");button.disabled=false;}
 });
 $$("[data-ad-delete]").forEach(button=>button.onclick=async()=>{
  if(!confirm("Delete this advertisement permanently?"))return;
  button.disabled=true;
  try{
   const {error:deleteError}=await supabase.from("site_advertisements").delete().eq("id",button.dataset.adDelete);if(deleteError)throw deleteError;
   // site_advertisement_views are removed automatically by the database foreign key (ON DELETE CASCADE).
   const {error:storageError}=await supabase.storage.from("quizhub-advertisements").remove([button.dataset.path]);if(storageError)console.warn("Advertisement image cleanup failed:",storageError.message);
   await advertisementsTab();toast("Advertisement deleted.");
  }catch(error){toast(error.message||"Could not delete advertisement.","error");button.disabled=false;}
 });
}

async function feedbackTab(){
 const c=$("#admin-content");if(!c)return;
 c.innerHTML=`<span class="eyebrow">STUDENT MESSAGES</span><h2>Feedback management</h2>
 <p class="muted">Review suggestions and problem reports sent by QuizHub students.</p>
 <div class="feedback-admin-toolbar">
  <label>Filter by type<select id="feedback-admin-filter"><option value="">All feedback types</option><option value="Suggestion">Suggestions</option><option value="Problem">Problem reports</option><option value="Other">Other</option></select></label>
  <label>Search<input id="feedback-admin-search" type="search" placeholder="Search message or student name…"></label>
  <button type="button" class="btn ghost" id="feedback-admin-refresh">↻ Refresh</button>
 </div>
 <div id="feedback-admin-status" aria-live="polite"><div class="empty">Loading feedback…</div></div>`;
 const host=$("#feedback-admin-status"),filter=$("#feedback-admin-filter"),search=$("#feedback-admin-search");
 let feedbackRows=[];
 const dateLabel=value=>{if(!value)return"—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});};
 function render(){
  const category=filter.value,term=search.value.trim().toLowerCase();
  const rows=feedbackRows.filter(row=>{
   const student=row.studentName||"Student";
   return (!category||row.category===category)&&(!term||[student,row.message,row.category,row.user_id].some(value=>String(value||"").toLowerCase().includes(term)));
  });
  const count=feedbackRows.length;
  host.innerHTML=`<div class="feedback-admin-summary"><span><strong>${count}</strong> ${count===1?"message":"messages"} received</span><span>${rows.length} shown</span></div>
   ${rows.length?`<div class="table-wrap feedback-admin-table-wrap"><table class="feedback-admin-table"><thead><tr><th>Student</th><th>Type</th><th>Message</th><th>Received</th><th>Action</th></tr></thead><tbody>${rows.map(row=>`<tr>
    <td><strong>${esc(row.studentName||"Student")}</strong><small class="feedback-student-id">${esc(row.user_id||"")}</small></td>
    <td><span class="feedback-category-badge ${row.category==="Problem"?"is-problem":row.category==="Suggestion"?"is-suggestion":"is-other"}">${esc(row.category==="Problem"?"Problem report":row.category||"Other")}</span></td>
    <td class="feedback-message-cell">${esc(row.message||"")}</td>
    <td class="feedback-date-cell">${esc(dateLabel(row.created_at))}</td>
    <td><button type="button" class="text-btn danger" data-feedback-delete="${esc(row.id)}">Delete</button></td>
   </tr>`).join("")}</tbody></table></div>`:'<div class="empty">No feedback matches this filter.</div>'}`;
  $$("[data-feedback-delete]",host).forEach(button=>button.onclick=async()=>{
   if(!(await uiConfirm("Permanently delete this feedback message?",{danger:true})))return;
   button.disabled=true;
   try{const {error}=await supabase.from("feedback").delete().eq("id",button.dataset.feedbackDelete);if(error)throw error;await load();toast("Feedback deleted.");}
   catch(error){toast(error.message||"Could not delete feedback.","error");button.disabled=false;}
  });
 }
 async function load(){
  host.innerHTML='<div class="empty">Loading feedback…</div>';
  try{
   const {data,error}=await supabase.from("feedback").select("id,user_id,category,message,created_at").order("created_at",{ascending:false}).limit(300);
   if(error)throw error;
   feedbackRows=(data||[]).map(row=>({...row,studentName:""}));
   const ids=[...new Set(feedbackRows.map(row=>row.user_id).filter(Boolean))];
   if(ids.length){
    const {data:profiles,error:profileError}=await supabase.from("profiles").select("id,full_name").in("id",ids);
    if(profileError)console.warn("Feedback student names could not be loaded:",profileError.message);
    const names=new Map((profiles||[]).map(profile=>[profile.id,profile.full_name]));
    feedbackRows=feedbackRows.map(row=>({...row,studentName:names.get(row.user_id)||"Student"}));
   }
   render();
  }catch(error){
   host.innerHTML='<div class="notice error">Feedback could not be loaded. Check the feedback table SELECT permission and the admin-only SELECT policy in Supabase. '+esc(error.message)+'</div>';
  }
 }
 filter.onchange=render;search.oninput=render;$("#feedback-admin-refresh").onclick=load;
 await load();
}
async function studentTab(){
 const c=$("#admin-content");if(!c)return;
 if(window.quizHubStudentAdminRefresh)clearInterval(window.quizHubStudentAdminRefresh);
 c.innerHTML='<div class="empty">Loading student management…</div>';
 let overview=null;
 const number=n=>Number(n||0).toLocaleString();
 const percent=n=>n===null||n===undefined?"—":number(n)+"%";
 const date=value=>value?new Date(value).toLocaleDateString():"—";
 const dateTime=value=>value?new Date(value).toLocaleString():"—";
 const safeName=s=>esc(s||"Student");
 function render(){
  const students=overview?.students||[];
  const daily=overview?.daily_registrations||[];
  const top=overview?.top_performer;
  const active=overview?.most_active;
  const maxDaily=Math.max(1,...daily.map(x=>Number(x.registrations)||0));
  const bars=daily.map(x=>'<div class="student-reg-day" title="'+esc(date(x.day))+' · '+number(x.registrations)+' registrations"><i style="height:'+Math.max(3,((Number(x.registrations)||0)/maxDaily)*100)+'%"></i><span>'+esc(new Date(x.day+"T00:00:00").toLocaleDateString(undefined,{day:"numeric"}))+'</span></div>').join("");
  c.innerHTML=
   '<div class="student-admin-heading"><div><span class="eyebrow">USER MANAGEMENT</span><h2>Student Management</h2><p class="muted">Monitor registered students, online activity and learning performance.</p></div><button class="btn ghost small" id="refresh-student-management" type="button">↻ Refresh</button></div>'+
   '<section class="student-overview-grid">'+
    '<article class="student-overview-card online"><span>Live Online</span><strong>'+number(overview.live_online)+'</strong><small>Heartbeat within last 90 seconds</small><i class="student-live-dot"></i></article>'+
    '<article class="student-overview-card"><span>Total Registered</span><strong>'+number(overview.total_students)+'</strong><small>Registered student accounts</small></article>'+
    '<article class="student-overview-card"><span>Total Quiz Attempts</span><strong>'+number(overview.total_attempts)+'</strong><small>All completed quiz attempts</small></article>'+
    '<article class="student-overview-card"><span>Average Score</span><strong>'+percent(overview.average_score)+'</strong><small>Across all student attempts</small></article>'+
    '<article class="student-overview-card"><span>Active Students · 30 days</span><strong>'+number(overview.active_students_30d)+'</strong><small>Completed at least one quiz</small></article>'+
    '<article class="student-overview-card"><span>New This Month</span><strong>'+number(overview.new_this_month)+'</strong><small>New student registrations</small></article>'+
   '</section>'+
   '<section class="student-highlights-grid">'+
    '<article class="student-highlight"><span class="eyebrow">TOP PERFORMER</span><strong>'+safeName(top?.full_name)+'</strong><small>'+(top?percent(top.average_percentage)+' average · '+number(top.attempts_count)+' attempts':'No quiz results yet')+'</small></article>'+
    '<article class="student-highlight"><span class="eyebrow">MOST ACTIVE STUDENT</span><strong>'+safeName(active?.full_name)+'</strong><small>'+(active?number(active.attempts_count)+' completed attempts':'No quiz attempts yet')+'</small></article>'+
   '</section>'+
   '<section class="student-registration-panel"><div class="student-panel-heading"><div><span class="eyebrow">REGISTRATION GROWTH</span><h3>Daily new registrations</h3><p class="muted">Last 30 days</p></div></div><div class="student-registration-chart">'+bars+'</div></section>'+
   '<section class="student-list-panel"><div class="student-panel-heading"><div><span class="eyebrow">REGISTERED ACCOUNTS</span><h3>Students</h3></div><span class="student-list-count">'+number(students.length)+' shown</span></div>'+
    '<div class="student-list-tools"><input id="student-search" type="search" placeholder="Search by student name or email…"><select id="student-filter"><option value="all">All students</option><option value="online">Online now</option><option value="active30">Active in last 30 days</option><option value="inactive30">No quiz in last 30 days</option></select></div>'+
    '<div class="table-wrap"><table class="student-management-table"><thead><tr><th>Student</th><th>Education</th><th>Grade</th><th>Quiz attempts</th><th>Average</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody id="student-management-rows"></tbody></table></div>'+
    '<p class="muted student-table-note">Select a student to view their profile and quiz history. The online count refreshes automatically.</p></section>';
  const search=$("#student-search"),filter=$("#student-filter"),rows=$("#student-management-rows");
  function drawRows(){
   const q=(search.value||"").trim().toLowerCase(),f=filter.value;
   const shown=students.filter(s=>{
    const matches=!q||String(s.full_name||"").toLowerCase().includes(q)||String(s.email||"").toLowerCase().includes(q);
    const isActive=!!s.last_attempt_at&&Date.now()-new Date(s.last_attempt_at).getTime()<=30*86400000;
    return matches&&(f==="all"||(f==="online"&&s.is_online)||(f==="active30"&&isActive)||(f==="inactive30"&&!isActive));
   });
   rows.innerHTML=shown.length?shown.map(s=>'<tr><td><div class="student-table-person"><span class="student-table-avatar">'+esc((s.full_name||s.email||"S").trim().slice(0,1).toUpperCase())+'</span><span><strong>'+safeName(s.full_name)+'</strong><small>'+esc(s.email||"Email unavailable")+'</small></span></div></td><td>'+esc(s.education_level||"—")+'</td><td>'+esc(s.grade||"—")+'</td><td>'+number(s.attempts_count)+'</td><td>'+percent(s.average_percentage)+'</td><td>'+date(s.created_at)+'</td><td><span class="student-status '+(s.is_online?"is-online":"is-offline")+'">'+(s.is_online?"Online":"Offline")+'</span></td><td><button class="btn ghost small" type="button" data-view-student="'+esc(s.id)+'">View</button></td></tr>').join(""):'<tr><td colspan="8" class="empty">No students match your search.</td></tr>';
   c.querySelectorAll("[data-view-student]").forEach(b=>b.onclick=()=>openStudent(b.dataset.viewStudent));
  }
  search.oninput=drawRows;filter.onchange=drawRows;drawRows();
  $("#refresh-student-management").onclick=()=>loadOverview(true);
 }
 async function openStudent(id){
  const s=(overview?.students||[]).find(x=>x.id===id);if(!s)return;
  // Mount the drawer directly under body so parent layout/overflow/transform
  // styles cannot clip or reposition the fixed side panel.
  const existing=document.querySelector(".student-drawer-backdrop");
  if(existing)existing.remove();
  const backdrop=document.createElement("div");
  backdrop.className="student-drawer-backdrop";
  backdrop.innerHTML='<aside class="student-profile-drawer" role="dialog" aria-modal="true" aria-label="Student profile"><div class="student-drawer-topbar"><span>STUDENT DETAILS</span><button class="student-drawer-close" type="button" aria-label="Close profile">×</button></div><div class="student-drawer-loading"><span class="student-drawer-spinner"></span><strong>Loading student profile…</strong><small>Please wait</small></div></aside>';
  document.body.append(backdrop);
  document.body.classList.add("student-drawer-lock");
  requestAnimationFrame(()=>backdrop.classList.add("is-open"));
  const close=()=>{
   if(!backdrop.isConnected)return;
   backdrop.classList.remove("is-open");
   document.body.classList.remove("student-drawer-lock");
   setTimeout(()=>backdrop.remove(),260);
   document.removeEventListener("keydown",onKey);
  };
  const onKey=e=>{if(e.key==="Escape")close();};
  document.addEventListener("keydown",onKey);
  backdrop.querySelector(".student-drawer-close").onclick=close;
  backdrop.onclick=e=>{if(e.target===backdrop)close();};
  const {data:history,error}=await supabase.rpc("get_quizhub_admin_student_history",{p_student_id:id});
  if(!backdrop.isConnected)return;
  const panel=backdrop.querySelector(".student-profile-drawer");
  const results=Array.isArray(history)?history:[];
  panel.innerHTML=
   '<div class="student-drawer-topbar"><span>STUDENT DETAILS</span><button class="student-drawer-close" type="button" aria-label="Close profile">×</button></div>'+
   '<div class="student-drawer-profile-head"><span class="student-drawer-avatar">'+esc((s.full_name||s.email||"S").trim().slice(0,1).toUpperCase())+'</span><span class="eyebrow">STUDENT PROFILE</span><h2>'+safeName(s.full_name)+'</h2><p>'+esc(s.email||"Email unavailable")+'</p><span class="student-status '+(s.is_online?"is-online":"is-offline")+'">'+(s.is_online?"Online now":"Offline")+'</span></div>'+
   '<div class="student-drawer-section"><h3>Personal information</h3><dl><div><dt>Education</dt><dd>'+esc(s.education_level||"—")+'</dd></div><div><dt>Grade</dt><dd>'+esc(s.grade||"—")+'</dd></div><div><dt>Registered</dt><dd>'+dateTime(s.created_at)+'</dd></div><div><dt>Last login</dt><dd>'+dateTime(s.last_sign_in_at)+'</dd></div></dl></div>'+
   '<div class="student-drawer-section"><h3>Student statistics</h3><div class="student-drawer-stats"><div><strong>'+number(s.attempts_count)+'</strong><small>Quiz attempts</small></div><div><strong>'+percent(s.average_percentage)+'</strong><small>Average score</small></div><div><strong>'+percent(s.highest_percentage)+'</strong><small>Highest score</small></div></div></div>'+
   '<div class="student-drawer-section"><h3>Quiz history</h3>'+(error?'<p class="notice error">'+esc(error.message)+'</p>':results.length?'<div class="student-history-list">'+results.map(x=>'<article><div><strong>'+esc(x.quiz_title||"Quiz")+'</strong><small>'+dateTime(x.completed_at)+'</small></div><b>'+number(x.score)+' / '+number(x.total_marks)+' <span>'+percent(x.percentage)+'</span></b></article>').join("")+'</div>':'<p class="empty">This student has not completed any quizzes yet.</p>')+'</div>'+
   '<div class="student-drawer-section student-delete-zone"><h3>Danger zone</h3><p class="muted">Permanently delete this student account and all related learning records, results, rewards and profile data.</p><button class="btn danger" type="button" id="delete-student-account">Delete student permanently</button></div>';
  panel.querySelector(".student-drawer-close").onclick=close;
  panel.querySelector("#delete-student-account").onclick=async()=>{
   const button=panel.querySelector("#delete-student-account");
   const typed=await uiDialog({title:"Permanently delete student?",message:"This action cannot be undone. The student's login account, profile, quiz attempts, answers, marks, averages, rewards, notifications and related records will be deleted. Type DELETE to confirm.",value:"",confirmLabel:"Delete permanently",danger:true});
   if(typed===null)return;
   if(String(typed).trim()!=="DELETE"){toast("Confirmation text did not match. Student was not deleted.","error");return;}
   button.disabled=true;button.textContent="Deleting…";
   try{
    const {data:files,error:listError}=await supabase.storage.from("quizhub-avatars").list(id,{limit:100});
    if(listError)throw new Error("Could not check the student's profile photo storage. No data was deleted. "+listError.message);
    const avatarPaths=(files||[]).filter(file=>file.name&&file.metadata).map(file=>id+"/"+file.name);
    const {error:deleteError}=await supabase.rpc("delete_quizhub_student",{p_student_id:id});
    if(deleteError)throw deleteError;
    let storageWarning="";
    if(avatarPaths.length){
     const {error:storageError}=await supabase.storage.from("quizhub-avatars").remove(avatarPaths);
     if(storageError)storageWarning=" The account and database records were deleted, but profile photo cleanup needs attention: "+storageError.message;
    }
    close();
    toast("Student account and related database records deleted."+storageWarning,storageWarning?"error":"success");
    await loadOverview(true);
   }catch(deleteFailure){
    button.disabled=false;button.textContent="Delete student permanently";
    toast(deleteFailure.message||"Could not delete this student.","error");
   }
  };
 }
 async function loadOverview(showLoading=false){
  if(showLoading)c.querySelectorAll("#refresh-student-management").forEach(b=>{b.disabled=true;b.textContent="Refreshing…";});
  const {data,error}=await supabase.rpc("get_quizhub_admin_student_overview");
  if(error){if(!overview)c.innerHTML='<div class="notice error">Could not load Student Management. Run STUDENT_MANAGEMENT_SETUP.sql in Supabase SQL Editor first. '+esc(error.message)+'</div>';else toast(error.message,"error");return;}
  overview=data||{};if(!document.querySelector('[data-tab="students"].active'))return;render();
 }
 await loadOverview();
 window.quizHubStudentAdminRefresh=setInterval(()=>loadOverview(),25000);
}

initAuth();initStudent();initQuiz();initAdmin();
