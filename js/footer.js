import { supabase } from "./supabase.js";

async function loadFooter(){
  const host=document.getElementById("quizhub-site-footer");
  if(!host)return;
  try{
    const {data,error}=await supabase.from("website_footer_settings").select("*").eq("id",true).maybeSingle();
    if(error)throw error;
    const s=data||{enabled:true,show_contact:true,show_developer:true,email_address:"",telegram_link:"",developer_name:"Thenuka"};
    if(!s.enabled){host.remove();return;}
    const contact=!!s.show_contact&&(!!s.email_address||!!s.telegram_link);
    const developer=!!s.show_developer&&!!s.developer_name;
    if(!contact&&!developer){host.remove();return;}
    const links=[];
    if(s.email_address)links.push('<a class="qh-footer-link" href="mailto:'+encodeURIComponent(s.email_address).replace(/%40/g,"@")+'">✉ Email</a>');
    if(s.telegram_link)links.push('<a class="qh-footer-link" href="'+escapeAttr(s.telegram_link)+'" target="_blank" rel="noopener noreferrer">➤ Telegram</a>');
    host.innerHTML='<div class="qh-footer-inner">'+
      (contact?'<div class="qh-footer-contact"><span class="qh-footer-contact-title">Contact Us</span><div class="qh-footer-contact-links" aria-label="Contact links">'+links.join("")+'</div></div>':'<span></span>')+
      (developer?'<div class="qh-footer-credit"><span class="qh-footer-dev-mark" aria-hidden="true">&lt;/&gt;</span><div class="qh-footer-credit-text"><span>Developed by</span><strong>'+escapeHtml(s.developer_name)+'</strong></div></div>':'')+
      '</div>';
  }catch(error){
    console.warn("QuizHub footer settings could not be loaded:",error);
    host.remove();
  }
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(value){return escapeHtml(value);}
loadFooter();
