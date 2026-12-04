import { supabase } from "./supabase.js";

const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const waitForAdminNav=()=>{
  const nav=document.querySelector("#admin-app .admin-nav");
  if(!nav)return false;
  if(nav.querySelector('[data-tab="footer-settings"]'))return true;
  const button=document.createElement("button");
  button.type="button";button.dataset.tab="footer-settings";button.textContent="Website Footer Settings";
  nav.append(button);
  button.addEventListener("click",()=>{
    nav.querySelectorAll("[data-tab]").forEach(item=>item.classList.toggle("active",item===button));
    if(window.quizHubStudentAdminRefresh){clearInterval(window.quizHubStudentAdminRefresh);window.quizHubStudentAdminRefresh=null;}
    renderFooterSettings();
  });
  return true;
};
const observer=new MutationObserver(()=>{if(waitForAdminNav())observer.disconnect();});
observer.observe(document.getElementById("admin-app")||document.body,{childList:true,subtree:true});
waitForAdminNav();

async function renderFooterSettings(){
  const content=document.getElementById("admin-content");
  if(!content)return;
  content.innerHTML='<div class="empty">Loading footer settings…</div>';
  try{
    const {data:userResult,error:userError}=await supabase.auth.getUser();
    if(userError)throw userError;
    if(!userResult.user)throw new Error("Please sign in again.");
    const {data:role,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",userResult.user.id).maybeSingle();
    if(roleError)throw roleError;
    if(role?.role!=="admin")throw new Error("Administrator access required.");
    const {data,error}=await supabase.from("website_footer_settings").select("*").eq("id",true).maybeSingle();
    if(error)throw error;
    const s=data||{enabled:true,show_contact:true,show_developer:true,email_address:"",telegram_link:"",developer_name:"Thenuka"};
    content.innerHTML=`
      <span class="eyebrow">WEBSITE APPEARANCE</span><h2>Website Footer Settings</h2>
      <p class="muted">Manage the compact footer shown at the bottom of the Student Dashboard. Changes appear on the website after saving.</p>
      <form id="qh-footer-settings-form">
        <div class="admin-form">
          <label class="qh-footer-toggle" style="display:flex;align-items:center;gap:9px"><input id="qh-footer-enabled" style="width:auto;margin:0" type="checkbox" ${s.enabled?"checked":""}> Enable footer</label>
          <label class="qh-footer-toggle" style="display:flex;align-items:center;gap:9px"><input id="qh-footer-contact-enabled" style="width:auto;margin:0" type="checkbox" ${s.show_contact?"checked":""}> Show Contact Us section</label>
          <label class="qh-footer-toggle" style="display:flex;align-items:center;gap:9px"><input id="qh-footer-developer-enabled" style="width:auto;margin:0" type="checkbox" ${s.show_developer?"checked":""}> Show Developer section</label>
        </div>
        <hr><span class="eyebrow">CONTACT DETAILS</span>
        <div class="admin-form">
          <label>Email address<input id="qh-footer-email" type="email" maxlength="254" value="${escapeHtml(s.email_address||"")}" placeholder="your-email@example.com"></label>
          <label>Telegram profile / chat link<input id="qh-footer-telegram" type="url" maxlength="500" value="${escapeHtml(s.telegram_link||"")}" placeholder="https://t.me/yourusername"></label>
        </div>
        <p class="muted">Leave a field empty to remove that contact link. Contact Us can also be hidden independently.</p>
        <hr><span class="eyebrow">DEVELOPER CREDIT</span>
        <div class="admin-form"><label>Developer name<input id="qh-footer-developer" maxlength="80" value="${escapeHtml(s.developer_name||"")}" placeholder="Thenuka"></label></div>
        <p class="muted">Leave the name empty to remove the developer credit. You can hide this section independently.</p>
        <div class="form-end"><button class="btn primary" type="submit" id="qh-footer-save">Save Footer Settings</button><span id="qh-footer-feedback" aria-live="polite"></span></div>
      </form>`;
    const form=document.getElementById("qh-footer-settings-form");
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const save=document.getElementById("qh-footer-save"),feedback=document.getElementById("qh-footer-feedback");
      const email=document.getElementById("qh-footer-email").value.trim();
      const telegram=document.getElementById("qh-footer-telegram").value.trim();
      const developer=document.getElementById("qh-footer-developer").value.trim();
      if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){feedback.textContent="Enter a valid email address.";return;}
      if(telegram&&!/^https:\/\/(t\.me|telegram\.me)\//i.test(telegram)){feedback.textContent="Use a Telegram link starting with https://t.me/.";return;}
      save.disabled=true;save.textContent="Saving…";feedback.textContent="";
      const payload={id:true,enabled:document.getElementById("qh-footer-enabled").checked,show_contact:document.getElementById("qh-footer-contact-enabled").checked,show_developer:document.getElementById("qh-footer-developer-enabled").checked,email_address:email||null,telegram_link:telegram||null,developer_name:developer||null,updated_at:new Date().toISOString()};
      const {error:saveError}=await supabase.from("website_footer_settings").upsert(payload,{onConflict:"id"});
      save.disabled=false;save.textContent="Save Footer Settings";
      if(saveError){feedback.textContent="Could not save: "+saveError.message;feedback.className="notice error";}
      else{feedback.textContent="Footer settings saved successfully.";feedback.className="notice success";}
    });
  }catch(error){content.innerHTML='<div class="notice error">Could not load footer settings: '+escapeHtml(error.message)+'<br><br>Make sure the footer database setup SQL has been run in Supabase.</div>';}
}
