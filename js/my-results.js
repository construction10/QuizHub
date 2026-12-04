import { supabase } from "./supabase.js";

const root=document.querySelector("#my-results-app");
const showCompletionMessage=new URLSearchParams(location.search).get("completed")==="1";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=value=>Number(value||0);
const pct=value=>Math.max(0,Math.min(100,num(value)));
const date=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):"—";
const shortDate=value=>value?new Date(value).toLocaleDateString(undefined,{day:"numeric",month:"short"}):"—";
const fmt=value=>num(value).toLocaleString(undefined,{maximumFractionDigits:2});
const iconFor=name=>{
 const n=String(name||"").toLowerCase();
 if(/math/.test(n))return "∑";
 if(/phys/.test(n))return "⚡";
 if(/chem/.test(n))return "⚗";
 if(/ict|computer|information/.test(n))return "⌘";
 if(/bio/.test(n))return "🧬";
 return "✦";
};
async function requireUser(){
 const authRequest=supabase.auth.getUser();
 const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Sign-in check timed out. Please refresh the page and try again.")),12000));
 const {data:{user},error}=await Promise.race([authRequest,timeout]);
 if(error)throw error;
 if(!user){location.href="index.html";return null;}
 return user;
}

function showCompletionCelebration(attempt){
 const score=pct(attempt?.percentage);
 const message=score>=90
  ?{icon:"🏆",title:"Outstanding!",subtitle:"You're a Star!",body:"Fantastic work! You've shown excellent knowledge. Keep learning and keep shining!",tone:"gold"}
  :score>=75
   ?{icon:"🌟",title:"Great Job!",subtitle:"Keep It Up!",body:"You're doing really well. Keep practising and reach even higher!",tone:"green"}
   :score>=50
    ?{icon:"💪",title:"Good Effort!",subtitle:"You're Improving!",body:"Every step forward matters. Keep practising and your progress will grow!",tone:"blue"}
    :{icon:"❤️",title:"Don't Give Up!",subtitle:"Keep Trying!",body:"Every attempt makes you stronger. Learn from this one and try again!",tone:"rose"};
 const overlay=document.createElement("div");
 overlay.className="mr-celebration-backdrop";
 overlay.innerHTML='<section class="mr-celebration-card '+message.tone+'" role="dialog" aria-modal="true" aria-labelledby="mr-celebration-title"><button class="mr-celebration-close" type="button" aria-label="Close message">×</button><span class="mr-celebration-kicker">QUIZ COMPLETED</span><div class="mr-celebration-icon" aria-hidden="true">'+message.icon+'</div><h2 id="mr-celebration-title">'+message.title+'</h2><h3>'+message.subtitle+'</h3><p>'+message.body+'</p><div class="mr-celebration-score"><strong>'+Math.round(score)+'%</strong><span>YOUR SCORE</span></div><button class="mr-celebration-continue" type="button">Continue Learning <span aria-hidden="true">→</span></button><div class="mr-celebration-progress" aria-hidden="true"><i></i></div></section>';
 document.body.append(overlay);
 document.body.classList.add("mr-celebration-open");
 let timer;
 const close=()=>{
  if(!overlay.isConnected)return;
  clearTimeout(timer);
  overlay.classList.remove("is-visible");
  document.body.classList.remove("mr-celebration-open");
  setTimeout(()=>overlay.remove(),220);
  document.removeEventListener("keydown",onKey);
 };
 const onKey=e=>{if(e.key==="Escape")close();};
 overlay.querySelector(".mr-celebration-close").onclick=close;
 overlay.querySelector(".mr-celebration-continue").onclick=()=>{close();location.href="student-dashboard.html";};
 overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
 document.addEventListener("keydown",onKey);
 requestAnimationFrame(()=>overlay.classList.add("is-visible"));
 timer=setTimeout(close,5000);
}
function showError(error){
 root.innerHTML='<section class="results-error glass"><span>!</span><h2>Results could not be loaded</h2><p>'+esc(error?.message||"Please try again.")+'</p><button class="btn primary" id="retry-results">Try again</button></section>';
 root.querySelector("#retry-results")?.addEventListener("click",init);
}
function renderEmpty(){
 root.innerHTML='<section class="results-empty glass"><div class="results-empty-icon">✦</div><span class="eyebrow">YOUR LEARNING JOURNEY</span><h1>Your results will appear here</h1><p>Complete your first quiz to unlock your personal performance dashboard, answer reviews and achievements.</p><a class="btn primary" href="student-dashboard.html#learning">Explore quizzes →</a></section>';
}
function downloadResultsPDF(attempts){
 const total=attempts.length;
 const average=total?attempts.reduce((s,a)=>s+pct(a.percentage),0)/total:0;
 const best=total?Math.max(...attempts.map(a=>pct(a.percentage))):0;
 const earned=attempts.reduce((s,a)=>s+num(a.score),0);
 const possible=attempts.reduce((s,a)=>s+num(a.total_marks),0);
 const rows=attempts.map((a,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(a.quizzes?.title||"Quiz")+'</td><td>'+esc(a.quizzes?.lessons?.subjects?.name||"—")+'</td><td>'+esc(date(a.completed_at))+'</td><td>'+fmt(a.score)+' / '+fmt(a.total_marks)+'</td><td>'+Math.round(pct(a.percentage))+'%</td></tr>').join("");
 const printWindow=window.open("","_blank");
 if(!printWindow){alert("Please allow pop-ups for QuizHub to create your PDF report.");return;}
 printWindow.document.open();
 printWindow.document.write(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QuizHub - Results Report</title><style>
 *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172033;margin:0;padding:34px}header{border-bottom:3px solid #4f46e5;padding-bottom:18px;margin-bottom:24px}h1{font-size:27px;margin:0 0 6px;color:#312e81}header p,.muted{color:#64748b;font-size:12px;margin:0}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0 28px}.stat{border:1px solid #dbe1ef;border-radius:10px;padding:13px}.stat span{display:block;color:#64748b;font-size:10px;margin-bottom:7px}.stat strong{font-size:21px;color:#312e81}h2{font-size:17px;margin:24px 0 12px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{text-align:left;padding:10px 7px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#eef2ff;color:#3730a3;font-size:9px;text-transform:uppercase}footer{margin-top:25px;padding-top:12px;border-top:1px solid #e2e8f0;color:#64748b;font-size:10px}@media print{body{padding:0}@page{size:A4 landscape;margin:14mm}.stat{break-inside:avoid}tr{break-inside:avoid}}
 </style></head><body><header><h1>QuizHub · My Results</h1><p>Personal quiz performance report · Generated ${esc(new Date().toLocaleString())}</p></header><section class="stats"><div class="stat"><span>COMPLETED QUIZZES</span><strong>${total}</strong></div><div class="stat"><span>AVERAGE SCORE</span><strong>${Math.round(average)}%</strong></div><div class="stat"><span>PERSONAL BEST</span><strong>${Math.round(best)}%</strong></div><div class="stat"><span>TOTAL MARKS</span><strong>${fmt(earned)} / ${fmt(possible)}</strong></div></section><h2>Quiz history</h2><table><thead><tr><th>#</th><th>Quiz</th><th>Subject</th><th>Completed</th><th>Marks</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table><footer>Generated by QuizHub · Keep learning, keep improving.</footer><script>window.onload=()=>{window.focus();window.print();};<\/script></body></html>`);
 printWindow.document.close();
}
function shareLatestResultWhatsApp(attempt){
 const subject=attempt.quizzes?.lessons?.subjects?.name||"Quiz",title=attempt.quizzes?.title||"Quiz",score=pct(attempt.percentage);
 const message="🎓 My QuizHub Result\n\n📝 Quiz: "+title+"\n📚 Subject: "+subject+"\n🏆 Score: "+fmt(attempt.score)+" / "+fmt(attempt.total_marks)+" ("+Math.round(score)+"%)\n📅 Date: "+date(attempt.completed_at)+"\n\nKeep learning with QuizHub! 🚀";
 window.open("https://wa.me/?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");
}
async function shareLatestResultImage(attempt){
 const subject=attempt.quizzes?.lessons?.subjects?.name||"Quiz",title=attempt.quizzes?.title||"Quiz",score=Math.round(pct(attempt.percentage));
 const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=800;
 const ctx=canvas.getContext("2d");if(!ctx){alert("Image sharing is not supported in this browser.");return;}
 const gradient=ctx.createLinearGradient(0,0,1200,800);gradient.addColorStop(0,"#172554");gradient.addColorStop(.55,"#3730a3");gradient.addColorStop(1,"#6d28d9");ctx.fillStyle=gradient;ctx.fillRect(0,0,1200,800);
 ctx.fillStyle="rgba(255,255,255,.09)";ctx.beginPath();ctx.arc(1050,120,230,0,Math.PI*2);ctx.fill();
 ctx.fillStyle="#c7d2fe";ctx.font="700 30px Arial";ctx.fillText("QUIZHUB  •  MY RESULT",90,105);
 ctx.fillStyle="#fff";ctx.font="700 58px Arial";ctx.fillText("Quiz completed!",90,205);
 ctx.fillStyle="#fbbf24";ctx.font="700 112px Arial";ctx.fillText(score+"%",90,370);
 ctx.fillStyle="#e0e7ff";ctx.font="600 32px Arial";ctx.fillText(fmt(attempt.score)+" / "+fmt(attempt.total_marks)+" marks",95,430);
 ctx.fillStyle="#fff";ctx.font="700 34px Arial";ctx.fillText(title.slice(0,42),90,545);
 ctx.fillStyle="#c7d2fe";ctx.font="28px Arial";ctx.fillText("Subject: "+subject.slice(0,48),90,600);ctx.fillText("Completed: "+shortDate(attempt.completed_at),90,650);
 ctx.fillStyle="rgba(255,255,255,.75)";ctx.font="24px Arial";ctx.fillText("Keep learning, keep improving.",90,735);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob){alert("Could not create the result image.");return;}
 const file=new File([blob],"quizhub-result.png",{type:"image/png"});
 try{
  if(navigator.canShare?.({files:[file]})&&navigator.share)await navigator.share({files:[file],title:"My QuizHub Result",text:"My latest QuizHub quiz result 🎓"});
  else{const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="quizhub-result.png";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);alert("Result image downloaded. Attach it to your WhatsApp message.");}
 }catch(error){if(error?.name!=="AbortError")alert("Could not share the image. Please try again.");}
}
function renderOverview(attempts,rewards={}){
 const total=attempts.length;
 const average=total?attempts.reduce((s,a)=>s+pct(a.percentage),0)/total:0;
 const best=total?Math.max(...attempts.map(a=>pct(a.percentage))):0;
 const totalScore=attempts.reduce((s,a)=>s+num(a.score),0);
 const totalMarks=attempts.reduce((s,a)=>s+num(a.total_marks),0);
 const streakDays=new Set(attempts.map(a=>new Date(a.completed_at).toDateString())).size;
 const recent=attempts.slice(0,8).reverse();
 const bars=recent.map(a=>'<div class="mr-bar-col" title="'+esc(a.quizzes?.title||"Quiz")+' · '+Math.round(pct(a.percentage))+'%"><b>'+Math.round(pct(a.percentage))+'%</b><i style="--bar:'+pct(a.percentage)+'%"></i><small>'+esc(shortDate(a.completed_at))+'</small></div>').join("");
 const subjectMap=new Map();
 attempts.forEach(a=>{
  const subject=a.quizzes?.lessons?.subjects;
  if(!subject)return;
  const name=subject.name||"Other";
  const entry=subjectMap.get(name)||{name,count:0,sum:0,icon:iconFor(name)};
  entry.count++;entry.sum+=pct(a.percentage);subjectMap.set(name,entry);
 });
 const subjects=[...subjectMap.values()].sort((a,b)=>(b.sum/b.count)-(a.sum/a.count));
 const strongSubjects=subjects.filter(s=>s.sum/s.count>=75);
 const focusSubjects=subjects.filter(s=>s.sum/s.count<50);
 const developingSubjects=subjects.filter(s=>s.sum/s.count>=50&&s.sum/s.count<75);
 const subjectInsightCard=(s,type)=>'<article class="mr-insight-card '+type+'"><span>'+(type==="strength"?"🌟":type==="focus"?"🎯":"📈")+'</span><div><strong>'+esc(s.name)+'</strong><small>'+s.count+' quiz attempt'+(s.count===1?"":"s")+'</small></div><b>'+Math.round(s.sum/s.count)+'%</b><div class="mr-insight-track"><i style="width:'+pct(s.sum/s.count)+'%"></i></div></article>';
 const insightMarkup='<section class="mr-panel mr-insights"><div class="mr-panel-heading"><div><span class="eyebrow">PERSONAL STUDY INSIGHTS</span><h2>Strengths &amp; areas to improve</h2><p>Based on your average quiz score in each subject.</p></div><span class="mr-panel-symbol">🧭</span></div><div class="mr-insight-columns"><div><h3>🌟 Your strengths</h3>'+(strongSubjects.length?strongSubjects.map(s=>subjectInsightCard(s,"strength")).join(""):'<p class="mr-muted">Subjects averaging 75% or more will appear here.</p>')+'</div><div><h3>🎯 Needs more practice</h3>'+(focusSubjects.length?focusSubjects.map(s=>subjectInsightCard(s,"focus")).join(""):'<p class="mr-muted">No subjects below 50% at the moment. Keep it up!</p>')+'</div></div>'+(developingSubjects.length?'<div class="mr-developing"><strong>📈 Improving areas</strong><div>'+developingSubjects.map(s=>esc(s.name)+' · '+Math.round(s.sum/s.count)+'%').join(' &nbsp; • &nbsp; ')+'</div></div>':'')+'<small class="mr-disclaimer">Insights are based on recorded quiz attempts. More attempts provide a more reliable picture.</small></section>';
 const subjectCards=subjects.length?subjects.map(s=>'<article class="mr-subject-card"><span class="mr-subject-icon">'+s.icon+'</span><div><strong>'+esc(s.name)+'</strong><small>'+s.count+' attempt'+(s.count===1?"":"s")+'</small></div><b>'+Math.round(s.sum/s.count)+'%</b><div class="mr-mini-track"><i style="width:'+(s.sum/s.count)+'%"></i></div></article>').join(""):'<p class="mr-muted">Subject-wise results will appear when you complete quizzes.</p>';
 const achievementData=[
  {icon:"🚀",name:"First Step",desc:"Complete your first quiz",earned:total>=1},
  {icon:"🎯",name:"Sharp Shooter",desc:"Score 80% or more",earned:best>=80},
  {icon:"🏆",name:"Perfect Score",desc:"Get 100% in a quiz",earned:best>=100},
  {icon:"📚",name:"Quiz Explorer",desc:"Complete 10 quizzes",earned:total>=10},
  {icon:"🔥",name:"Consistent Learner",desc:"Complete quizzes on 5 different days",earned:streakDays>=5},
  {icon:"📈",name:"Rising Star",desc:"Average score of 70% or more",earned:average>=70}
 ];
 root.innerHTML=`
 <section class="mr-hero">
  <div class="mr-hero-copy"><span class="eyebrow">YOUR PERSONAL PERFORMANCE CENTER</span><h1>My Results <span>✦</span></h1><p>Every attempt is progress. See how far you have come.</p><div class="mr-hero-actions"><a class="mr-back-link" href="student-dashboard.html">← Back to dashboard</a><button class="mr-pdf-button" id="download-results-pdf" type="button"><span aria-hidden="true">↓</span> Download PDF</button><button class="mr-share-button" id="share-result-whatsapp" type="button"><span aria-hidden="true">◉</span> WhatsApp Share</button><button class="mr-share-image-button" id="share-result-image" type="button"><span aria-hidden="true">▧</span> Share Result Image</button></div></div>
  <div class="mr-hero-art" aria-hidden="true"><div class="mr-orbit orbit-one"></div><div class="mr-orbit orbit-two"></div><div class="mr-hero-trophy">🏆</div><span class="mr-spark spark-one">✦</span><span class="mr-spark spark-two">✧</span></div>
 </section>
 <section class="mr-stat-grid">
  <article class="mr-stat-card stat-blue"><span class="mr-stat-icon">📝</span><small>Completed quizzes</small><strong>${total}</strong><em>All your attempts</em></article>
  <article class="mr-stat-card stat-purple"><span class="mr-stat-icon">📊</span><small>Average score</small><strong>${Math.round(average)}%</strong><em>Across all attempts</em></article>
  <article class="mr-stat-card stat-green"><span class="mr-stat-icon">🌟</span><small>Personal best</small><strong>${Math.round(best)}%</strong><em>Your highest score</em></article>
  <article class="mr-stat-card stat-orange"><span class="mr-stat-icon">🎓</span><small>Total marks</small><strong>${fmt(totalScore)} <small>/ ${fmt(totalMarks)}</small></strong><em>Marks collected</em></article>
 </section>
 <section class="mr-content-grid">
  <article class="mr-panel mr-performance"><div class="mr-panel-heading"><div><span class="eyebrow">PROGRESS TRACKER</span><h2>Score progress</h2><p>Your latest 8 quiz attempts</p></div><span class="mr-panel-symbol">📈</span></div>
   ${bars?'<div class="mr-chart">'+bars+'</div>':'<div class="mr-empty-inline">Complete a quiz to build your progress chart.</div>'}
  </article>
  <article class="mr-panel mr-subjects"><div class="mr-panel-heading"><div><span class="eyebrow">SUBJECT BREAKDOWN</span><h2>Subject performance</h2><p>Average score by subject</p></div><span class="mr-panel-symbol">🧠</span></div><div class="mr-subject-list">${subjectCards}</div></article>
 </section>
 ${insightMarkup}
 <section class="mr-panel mr-achievements"><div class="mr-panel-heading"><div><span class="eyebrow">MILESTONES</span><h2>Achievements</h2><p>Keep learning to unlock rewards</p></div><span class="mr-xp-chip">⭐ ${num(rewards.total_xp)} XP</span></div><div class="mr-achievement-grid">${achievementData.map(x=>'<article class="mr-achievement '+(x.earned?"earned":"locked")+'"><span>'+x.icon+'</span><div><strong>'+x.name+'</strong><small>'+x.desc+'</small></div><b>'+(x.earned?"✓":"🔒")+'</b></article>').join("")}</div></section>
 <section class="mr-panel mr-history"><div class="mr-panel-heading"><div><span class="eyebrow">YOUR QUIZ JOURNEY</span><h2>Quiz history</h2><p>Select a result to review your answers.</p></div><span class="mr-history-count">${total} results</span></div>
  <div class="mr-table-wrap"><table><thead><tr><th>Quiz</th><th>Subject</th><th>Lesson</th><th>Date</th><th>Score</th><th>Result</th><th></th></tr></thead><tbody>${attempts.map(a=>'<tr><td><strong>'+esc(a.quizzes?.title||"Quiz")+'</strong></td><td>'+esc(a.quizzes?.lessons?.subjects?.name||"—")+'</td><td>'+esc(a.quizzes?.lessons?.title||"—")+'</td><td>'+esc(shortDate(a.completed_at))+'</td><td>'+fmt(a.score)+' / '+fmt(a.total_marks)+'</td><td><span class="mr-result-pill '+(pct(a.percentage)>=80?"good":pct(a.percentage)>=50?"mid":"low")+'">'+Math.round(pct(a.percentage))+'%</span></td><td><button class="btn ghost small" type="button" data-review="'+esc(a.id)+'">Review →</button></td></tr>').join("")}</tbody></table></div>
 </section>
 <section class="mr-footer-note"><span>💡</span><p>Review your mistakes, read explanations and try again. Small improvements add up to big results.</p></section>`;
 root.querySelector("#download-results-pdf")?.addEventListener("click",()=>downloadResultsPDF(attempts));
 root.querySelector("#share-result-whatsapp")?.addEventListener("click",()=>shareLatestResultWhatsApp(attempts[0]));
 root.querySelector("#share-result-image")?.addEventListener("click",()=>shareLatestResultImage(attempts[0]));
 root.querySelectorAll("[data-review]").forEach(button=>button.addEventListener("click",()=>openReview(button.dataset.review,button)));
}
async function openReview(id,button){
 if(button){button.disabled=true;button.textContent="Loading…";}
 try{
  const {data,error}=await supabase.rpc("get_quizhub_attempt_review",{p_attempt_id:id});
  if(error)throw error;
  const attempt=data?.attempt||data,answers=data?.answers||[];
  if(!attempt)throw Error("Result details are unavailable.");
  const overlay=document.createElement("div");overlay.className="mr-review-backdrop";
  const rows=answers.map((a,i)=>{
   const options=(a.options||[]).map(o=>{
    const selected=o.id===a.selected_option_id,correct=o.id===a.correct_option_id;
    return '<div class="mr-review-option '+(correct?"is-correct":"")+' '+(selected&&!correct?"is-wrong":"")+'"><span>'+(selected?"●":"○")+'</span>'+esc(o.option_text)+(correct?'<b>Correct answer</b>':selected?'<b>Your answer</b>':"")+'</div>';
   }).join("");
   return '<article class="mr-question-review"><div class="mr-question-top"><span>QUESTION '+(i+1)+'</span><b class="'+(a.is_correct?"correct":!a.selected_option_id?"unanswered":"incorrect")+'">'+(a.is_correct?"✓ Correct":!a.selected_option_id?"— Unanswered":"✕ Incorrect")+'</b></div><h3>'+esc(a.question_text||"Question")+'</h3><div class="mr-review-options">'+options+'</div><div class="mr-review-bottom"><span>Marks: <b>'+fmt(a.marks_awarded)+' / '+fmt(a.marks)+'</b></span></div>'+(a.explanation?'<div class="mr-explanation"><strong>💡 Explanation</strong><p>'+esc(a.explanation)+'</p></div>':'')+'</article>';
  }).join("");
  overlay.innerHTML='<section class="mr-review-dialog" role="dialog" aria-modal="true" aria-label="Quiz answer review"><header><div><span class="eyebrow">ANSWER REVIEW</span><h2>'+esc(attempt.quiz_title||"Quiz result")+'</h2><p>Lesson: <strong>'+esc(attempt.lesson_name||"—")+'</strong> · '+esc(date(attempt.completed_at))+'</p></div><button type="button" class="mr-review-close" aria-label="Close">×</button></header><div class="mr-review-score"><strong>'+fmt(attempt.score)+' / '+fmt(attempt.total_marks)+'</strong><span>'+Math.round(pct(attempt.percentage))+'% · '+answers.filter(a=>a.is_correct).length+' correct · '+answers.filter(a=>!a.is_correct&&a.selected_option_id).length+' incorrect · '+answers.filter(a=>!a.selected_option_id).length+' unanswered</span></div><div class="mr-review-list">'+(rows||'<p class="mr-empty-inline">No answer details were saved for this attempt.</p>')+'</div></section>';
  document.body.append(overlay);document.body.classList.add("mr-review-open");
  const close=()=>{overlay.remove();document.body.classList.remove("mr-review-open");document.removeEventListener("keydown",onKey);};
  const onKey=e=>{if(e.key==="Escape")close();};
  overlay.querySelector(".mr-review-close").onclick=close;overlay.addEventListener("click",e=>{if(e.target===overlay)close();});document.addEventListener("keydown",onKey);
 }catch(error){alert("Could not load answer review: "+error.message);}
 finally{if(button){button.disabled=false;button.textContent="Review →";}}
}
async function init(){
 try{
  root.innerHTML='<div class="results-loading glass"><span class="results-spinner"></span><strong>Loading your personal results…</strong></div>';
  const user=await requireUser();if(!user)return;
  import("./notifications.js?v=20261204-delete1").then(({initStudentNotifications})=>initStudentNotifications(user)).catch(error=>console.warn("Notifications could not be initialized:",error.message));
  const {data,error}=await supabase.from("quiz_attempts").select("id,quiz_id,score,total_marks,percentage,completed_at,quizzes(title,lessons(title,subjects(name)))").eq("user_id",user.id).order("completed_at",{ascending:false}).limit(200);
  if(error)throw error;
  const attempts=Array.isArray(data)?data:[];
  if(!attempts.length){renderEmpty();return;}
  let rewards={};
  try{const {data:rewardData,error:rewardError}=await supabase.rpc("get_my_rewards");if(rewardError)throw rewardError;rewards=rewardData||{};}catch(rewardError){console.warn("XP rewards could not be loaded:",rewardError.message);}
  renderOverview(attempts,rewards);
  if(showCompletionMessage){
   history.replaceState({},document.title,location.pathname+location.hash);
   showCompletionCelebration(attempts[0]);
  }
 }catch(error){showError(error);}
}
init();
