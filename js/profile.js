import { supabase } from "./supabase.js";

const $ = (selector, root=document) => root.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const notice = (el, message, error=false) => {
 if (!el) return;
 el.textContent = message;
 el.className = "notice " + (error ? "error" : "success");
};
const toast = (message, error=false) => {
 let host=document.querySelector(".toast-stack");
 if(!host){host=document.createElement("div");host.className="toast-stack";host.setAttribute("aria-live","polite");document.body.append(host);}
 const item=document.createElement("div");item.className="app-toast "+(error?"is-error":"is-success");
 const mark=document.createElement("span");mark.className="toast-mark";mark.textContent=error?"!":"✓";
 const copy=document.createElement("span");copy.className="toast-copy";copy.textContent=message;
 item.append(mark,copy);host.append(item);requestAnimationFrame(()=>item.classList.add("is-visible"));
 setTimeout(()=>{item.classList.remove("is-visible");setTimeout(()=>item.remove(),220);},3600);
};
async function initProfile(){
 const trigger=$("#profile-avatar-trigger");
 if(!trigger)return;
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError)throw authError;
 if(!user){location.href="index.html";return;}
 const {data,error}=await supabase.from("profiles").select("*").eq("id",user.id).maybeSingle();
 if(error)throw error;
 let profile=data||{full_name:user.user_metadata?.full_name||"",avatar_url:null};
 const modal=document.createElement("div");
 modal.className="profile-modal-backdrop";
 modal.id="profile-modal";
 modal.setAttribute("aria-hidden","true");
 modal.innerHTML=`
 <section class="profile-modal glass" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
  <header class="profile-modal-header"><div><span class="eyebrow">YOUR ACCOUNT</span><h2 id="profile-modal-title">Profile settings</h2><p class="muted">Manage your QuizHub profile and learning details.</p></div><button type="button" class="profile-modal-close" id="close-profile-modal" aria-label="Close">×</button></header>
  <div class="profile-modal-body">
   <section class="profile-avatar-editor"><div class="profile-avatar-preview" id="profile-avatar-preview"></div><div><strong id="profile-display-name">${esc(profile.full_name||"Student")}</strong><span>${esc(user.email||"")}</span><div class="profile-avatar-actions"><label class="btn ghost avatar-upload-label" for="profile-avatar-file">Change photo</label><button class="btn ghost remove-avatar-btn" type="button" id="remove-profile-avatar">Remove photo</button><input id="profile-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><small>JPG, PNG or WEBP · up to 3 MB</small></div></div></section>
   <section class="profile-modal-section"><span class="eyebrow">PERSONAL INFORMATION</span><form id="profile-form" class="profile-grid"><label>Full name<input id="p-name" value="${esc(profile.full_name||"")}" required maxlength="80"></label><label>Email address<input value="${esc(user.email||"")}" disabled></label><div class="form-end"><button class="btn primary">Save profile</button><span id="profile-message" aria-live="polite"></span></div></form></section>
   <section class="profile-modal-section profile-account-links"><span class="eyebrow">QUICK LINKS</span><div class="profile-account-actions"><a class="btn ghost" href="admin-dashboard.html">Admin</a><button class="btn ghost" type="button" id="profile-logout">Log out</button></div></section>
   <section class="profile-modal-section"><span class="eyebrow">ACCOUNT SECURITY</span><h3>Change password</h3><form id="profile-password-form" class="profile-grid"><label>New password<input id="profile-new-password" type="password" minlength="6" autocomplete="new-password" required></label><label>Confirm new password<input id="profile-confirm-password" type="password" minlength="6" autocomplete="new-password" required></label><div class="form-end"><button class="btn ghost">Update password</button><span id="profile-password-message" aria-live="polite"></span></div></form></section>
   <section class="profile-modal-section profile-feedback-section"><span class="eyebrow">YOUR VOICE MATTERS</span><h3>Give Feedback</h3><p class="muted">Share a suggestion or report a problem to help us improve QuizHub.</p><form id="profile-feedback-form" class="profile-feedback-form"><label for="profile-feedback-category">Feedback type<select id="profile-feedback-category" required><option value="">Choose feedback type</option><option value="Suggestion">Suggestion</option><option value="Problem">Report a Problem</option><option value="Other">Other</option></select></label><label for="profile-feedback-message">Your feedback<textarea id="profile-feedback-message" rows="3" maxlength="1500" placeholder="Write your feedback here..." required></textarea></label><div class="profile-feedback-actions"><button class="btn ghost" type="submit" id="profile-feedback-submit">Send Feedback</button><span id="profile-feedback-status" aria-live="polite"></span></div></form></section>
  </div>
 </section>`;
 document.body.append(modal);
 const avatarMarkup=()=>profile.avatar_url?'<img src="'+esc(profile.avatar_url)+'" alt="Profile avatar">':'<span aria-hidden="true">'+esc((profile.full_name||user.email||"S").trim().charAt(0).toUpperCase())+'</span>';
 const paintAvatar=()=>{const markup=avatarMarkup();$("#profile-avatar-preview",modal).innerHTML=markup;trigger.innerHTML=markup;};
 const open=()=>{modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.classList.add("profile-modal-open");};
 const close=()=>{modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");document.body.classList.remove("profile-modal-open");};
 paintAvatar();
 trigger.addEventListener("click",open);
 $("#close-profile-modal",modal).addEventListener("click",close);
 modal.addEventListener("click",e=>{if(e.target===modal)close();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("is-open"))close();});
 $("#profile-logout",modal).addEventListener("click",async()=>{const {error}=await supabase.auth.signOut();if(error){toast(error.message,true);return;}location.href="index.html";});
 $("#profile-form",modal).addEventListener("submit",async e=>{
  e.preventDefault();const button=$("button[type=submit]",e.currentTarget);button.disabled=true;
  try{const fullName=$("#p-name",modal).value.trim();if(!fullName)throw Error("Please enter your name.");
   const {error}=await supabase.from("profiles").upsert({id:user.id,full_name:fullName,updated_at:new Date().toISOString()});if(error)throw error;
   profile={...profile,full_name:fullName};$("#profile-display-name",modal).textContent=fullName;paintAvatar();notice($("#profile-message",modal),"Profile saved.");
  }catch(x){notice($("#profile-message",modal),x.message,true);}finally{button.disabled=false;}
 });
 $("#remove-profile-avatar",modal).addEventListener("click",async()=>{
  if(!profile.avatar_url){toast("There is no profile photo to remove.",true);return;}
  const button=$("#remove-profile-avatar",modal);button.disabled=true;
  try{const {error}=await supabase.from("profiles").update({avatar_url:null,updated_at:new Date().toISOString()}).eq("id",user.id);if(error)throw error;profile={...profile,avatar_url:null};paintAvatar();toast("Profile photo removed.");}
  catch(x){toast(x.message||"Could not remove profile photo.",true);}finally{button.disabled=false;}
 });
 $("#profile-avatar-file",modal).addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Please choose a JPG, PNG or WEBP image.");if(file.size>3*1024*1024)throw Error("Please choose an image smaller than 3 MB.");
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",path=user.id+"/"+Date.now()+"."+ext;
   const {error:uploadError}=await supabase.storage.from("quizhub-avatars").upload(path,file,{upsert:true,contentType:file.type});if(uploadError)throw uploadError;
   const {data:publicData}=supabase.storage.from("quizhub-avatars").getPublicUrl(path),avatarUrl=publicData?.publicUrl;
   const {error:updateError}=await supabase.from("profiles").upsert({id:user.id,avatar_url:avatarUrl,updated_at:new Date().toISOString()});if(updateError)throw updateError;
   profile={...profile,avatar_url:avatarUrl};paintAvatar();toast("Profile photo updated.");
  }catch(x){toast(x.message||"Could not upload profile photo.",true);}finally{e.target.value="";}
 });
 $("#profile-password-form",modal).addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget,button=$("button[type=submit]",form);button.disabled=true;
  try{const password=$("#profile-new-password",modal).value;if(password.length<6)throw Error("Use at least 6 characters for your new password.");if(password!==$("#profile-confirm-password",modal).value)throw Error("Passwords do not match.");
   const {error}=await supabase.auth.updateUser({password});if(error)throw error;form.reset();notice($("#profile-password-message",modal),"Password updated successfully.");
  }catch(x){notice($("#profile-password-message",modal),x.message,true);}finally{button.disabled=false;}
 });
 $("#profile-feedback-form",modal).addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget,button=$("#profile-feedback-submit",modal),status=$("#profile-feedback-status",modal),category=$("#profile-feedback-category",modal).value,message=$("#profile-feedback-message",modal).value.trim();
  if(!category||!message){notice(status,"Please choose a feedback type and enter your feedback.",true);return;}button.disabled=true;
  try{const {error}=await supabase.from("feedback").insert({user_id:user.id,category,message});if(error)throw error;form.reset();notice(status,"Thank you! Your feedback has been sent.");}
  catch(x){notice(status,x.message||"Could not send feedback. Please try again.",true);}finally{button.disabled=false;}
 });
}
initProfile().catch(error=>{console.error("QuizHub profile could not be loaded:",error);});
