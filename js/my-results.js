import { supabase } from "./supabase.js";

const root=document.querySelector("#my-results-app");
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
 const {data:{user},error}=await supabase.auth.getUser();
 if(error)throw error;
 if(!user){location.href="index.html";return null;}
 return user;
}
function showError(error){
 root.innerHTML='<section class="results-error glass"><span>!</span><h2>Results could not be loaded</h2><p>'+esc(error?.message||"Please try again.")+'</p><button class="btn primary" id="retry-results">Try again</button></section>';
 root.querySelector("#retry-results")?.addEventListener("click",init);
}
function renderEmpty(){
 root.innerHTML='<section class="results-empty glass"><div class="results-empty-icon">✦</div><span class="eyebrow">YOUR LEARNING JOURNEY</span><h1>Your results will appear here</h1><p>Complete your first quiz to unlock your personal performance dashboard, answer reviews and achievements.</p><a class="btn primary" href="student-dashboard.html#learning">Explore quizzes →</a></section>';
}
function renderOverview(attempts){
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
  <div class="mr-hero-copy"><span class="eyebrow">YOUR PERSONAL PERFORMANCE CENTER</span><h1>My Results <span>✦</span></h1><p>Every attempt is progress. See how far you have come.</p><a class="mr-back-link" href="student-dashboard.html">← Back to dashboard</a></div>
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
 <section class="mr-panel mr-achievements"><div class="mr-panel-heading"><div><span class="eyebrow">MILESTONES</span><h2>Achievements</h2><p>Keep learning to unlock rewards</p></div><span class="mr-xp-chip">⭐ ${Math.round(totalScore)} XP*</span></div><div class="mr-achievement-grid">${achievementData.map(x=>'<article class="mr-achievement '+(x.earned?"earned":"locked")+'"><span>'+x.icon+'</span><div><strong>'+x.name+'</strong><small>'+x.desc+'</small></div><b>'+(x.earned?"✓":"🔒")+'</b></article>').join("")}</div><small class="mr-disclaimer">*XP is an estimated score-based display, not a separately stored reward balance.</small></section>
 <section class="mr-panel mr-history"><div class="mr-panel-heading"><div><span class="eyebrow">YOUR QUIZ JOURNEY</span><h2>Quiz history</h2><p>Select a result to review your answers.</p></div><span class="mr-history-count">${total} results</span></div>
  <div class="mr-table-wrap"><table><thead><tr><th>Quiz</th><th>Subject</th><th>Date</th><th>Score</th><th>Result</th><th></th></tr></thead><tbody>${attempts.map(a=>'<tr><td><strong>'+esc(a.quizzes?.title||"Quiz")+'</strong></td><td>'+esc(a.quizzes?.lessons?.subjects?.name||"—")+'</td><td>'+esc(shortDate(a.completed_at))+'</td><td>'+fmt(a.score)+' / '+fmt(a.total_marks)+'</td><td><span class="mr-result-pill '+(pct(a.percentage)>=80?"good":pct(a.percentage)>=50?"mid":"low")+'">'+Math.round(pct(a.percentage))+'%</span></td><td><button class="btn ghost small" type="button" data-review="'+esc(a.id)+'">Review →</button></td></tr>').join("")}</tbody></table></div>
 </section>
 <section class="mr-footer-note"><span>💡</span><p>Review your mistakes, read explanations and try again. Small improvements add up to big results.</p></section>`;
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
  overlay.innerHTML='<section class="mr-review-dialog" role="dialog" aria-modal="true" aria-label="Quiz answer review"><header><div><span class="eyebrow">ANSWER REVIEW</span><h2>'+esc(attempt.quiz_title||"Quiz result")+'</h2><p>'+esc(date(attempt.completed_at))+'</p></div><button type="button" class="mr-review-close" aria-label="Close">×</button></header><div class="mr-review-score"><strong>'+fmt(attempt.score)+' / '+fmt(attempt.total_marks)+'</strong><span>'+Math.round(pct(attempt.percentage))+'% · '+answers.filter(a=>a.is_correct).length+' correct · '+answers.filter(a=>!a.is_correct&&a.selected_option_id).length+' incorrect · '+answers.filter(a=>!a.selected_option_id).length+' unanswered</span></div><div class="mr-review-list">'+(rows||'<p class="mr-empty-inline">No answer details were saved for this attempt.</p>')+'</div></section>';
  document.body.append(overlay);document.body.classList.add("mr-review-open");
  const close=()=>{overlay.remove();document.body.classList.remove("mr-review-open");document.removeEventListener("keydown",onKey);};
  const onKey=e=>{if(e.key==="Escape")close();};
  overlay.querySelector(".mr-review-close").onclick=close;overlay.addEventListener("click",e=>{if(e.target===overlay)close();});document.addEventListener("keydown",onKey);
 }catch(error){alert("Could not load answer review: "+error.message);}
 finally{if(button){button.disabled=false;button.textContent="Review →";}}
}
async function init(){
 try{
  const user=await requireUser();if(!user)return;
  root.innerHTML='<div class="results-loading glass"><span class="results-spinner"></span><strong>Loading your personal results…</strong></div>';
  const {data,error}=await supabase.from("quiz_attempts").select("id,quiz_id,score,total_marks,percentage,completed_at,quizzes(title,lessons(title,subjects(name)))").eq("user_id",user.id).order("completed_at",{ascending:false}).limit(200);
  if(error)throw error;
  const attempts=Array.isArray(data)?data:[];
  if(!attempts.length){renderEmpty();return;}
  renderOverview(attempts);
 }catch(error){showError(error);}
}
init();
