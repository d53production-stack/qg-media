/* ---- monitor-first Today ----
   Rules: Monitor (monitor.js, tests in qg-media command-center/monitor-first). Today opens on one status board, a row per feed.
   Each row's card folds open under it. Under the board sits Needs you: what failed, then the few tasks that are Matt's. */
function coveredInfo(t){const c=mon("covered")||{};return t.coveredBy?{by:String(t.coveredBy),check:"record"}:(c[t.id]||null)}
function copyCron(){const t=LIVE.sched.state==="live"&&LIVE.sched.list.find(x=>x.id===COPY_TRIGGER&&x.enabled);return (t&&t.cron_expression)||mon("copyCron")}
function feedFresh(iso){return M.feedState(iso,Date.now(),copyCron()).state==="fresh"}
function briefCron(slot){const t=LIVE.sched.state==="live"&&LIVE.sched.list.find(x=>x.name===BRIEF_TASK[slot]&&x.enabled);return (t&&t.cron_expression)||mon(slot==="am"?"briefAmCron":"briefPmCron")}
function events(){const e=S.monitor&&S.monitor.events;return Array.isArray(e)&&e.length?e:EVENTS}
function clockT(iso){const t=Date.parse(iso||"");return t?new Date(t).toLocaleTimeString("en-US",{timeZone:(S.home&&S.home.tz)||"America/Los_Angeles",hour:"numeric",minute:"2-digit"}):""}
const BOARD_AB={instagram:"IG",tiktok:"TT",youtube:"YT"};

function boardRows(){
  const nowMs=Date.now(),rows=[];
  /* brief: confirmed only when today's doc is there */
  if(!S.briefsReady)rows.push({key:"brief",label:"Brief",word:"unknown",detail:"Loading"});
  else{
    const {am,pm}=briefDocs(),ca=briefCron("am"),cp=briefCron("pm");
    const a=M.briefState(!!am,ca,nowMs,now.key,DAYTZ),p=M.briefState(!!pm,cp,nowMs,now.key,DAYTZ);
    const pPrev=M.cronPrev(cp,nowMs),pmDue=!!pm||(pPrev!=null&&M.tzParts(pPrev,DAYTZ).day===now.key);
    const w=pmDue?p:a,doc=pmDue?pm:am,name=pmDue?"Night brief":"Morning brief",due=M.cronClock(pmDue?cp:ca);
    let d=w==="confirmed"?`${name} in at ${clockT(doc&&doc.updatedAt)||"?"}`:w==="pending"?`${name} due ${due||"later"}`:w==="failed"?`${name} did not arrive${due?" (due "+due+")":""}`:`${name}: schedule not readable`;
    if(pmDue&&a==="failed")d+=" · morning brief missed";
    const b=briefShown(),open=b?briefOpenSugs(b).length:0;
    if(open)d+=` · ${open} to confirm`;
    rows.push({key:"brief",label:"Brief",word:(pmDue&&a==="failed"&&w!=="failed")?"failed":w,detail:d});
  }
  /* posting: today's Buffer posts, read live */
  {const LB=LIVE.buffer;
    if(LB.state==="live"){
      const s=M.postingSummary(LB.posts,now.key,nowMs);
      const ch=Object.keys(BOARD_AB).map(c=>`${BOARD_AB[c]} ${s.byCh[c]?s.byCh[c].sent+"/"+s.byCh[c].total:"0"}`).join(" · ");
      rows.push({key:"posting",label:"Posting",tab:"calendar",word:s.word,detail:s.total?`${ch}${s.failed?` · ${s.failed} failed`:""}${s.late?` · ${s.late} did not go out`:""}${s.next?` · next ${clockT(s.next)}`:""}`:"Nothing in Buffer for today yet"});
    }else rows.push({key:"posting",label:"Posting",tab:"calendar",word:"unknown",detail:LB.state==="loading"?"Checking Buffer":LIVE.mcp===false?"Live data only works inside claude.ai":"Buffer not read"+(LB.err?" ("+LB.err+")":"")});
  }
  {const k=S._clip;rows.push({key:"clips",label:"Chart clips",word:k?k.word:"unknown",detail:k?k.head:"Clip tracker not loaded"})}
  {const k=S._stu;rows.push({key:"studios",label:"Studios",word:k?k.word:"unknown",detail:k?k.detail:S.sready?"No studio has reported yet":"Loading"})}
  {const k=S._air;rows.push({key:"air",label:"Recap Mac",word:k?k.word:"unknown",detail:k?k.detail:"Recap Mac is not reporting"})}
  /* scheduled tasks */
  {const L=LIVE.sched;
    if(L.state==="live"){
      const on=L.list.filter(t=>t.enabled),failed=on.filter(t=>t.last_run&&/FAILED/.test(t.last_run.status||""));
      const late=on.filter(t=>t.cron_expression&&t.next_run_at&&nowMs>Date.parse(t.next_run_at)+30*60e3);
      const next=on.filter(t=>t.cron_expression&&t.next_run_at&&Date.parse(t.next_run_at)>nowMs).sort((x,y)=>x.next_run_at<y.next_run_at?-1:1)[0];
      const timed=on.filter(t=>t.cron_expression).length;
      const word=failed.length?"failed":L.partial?"unknown":late.length?"pending":"confirmed";
      const detail=failed.length?`${failed.length} failed: ${failed.slice(0,2).map(t=>t.name).join(", ")}`:L.partial?`Could not read every task (${L.list.length} read)`:late.length?`${late.length} late to start: ${late[0].name}`:`${timed} on a timer · 0 failed${next?` · next ${clockT(next.next_run_at)} ${next.name}`:""}`;
      rows.push({key:"tasks",label:"Tasks",word,detail,tab:"automations"});
    }else rows.push({key:"tasks",label:"Tasks",word:"unknown",detail:L.state==="loading"?"Checking the scheduled tasks":LIVE.mcp===false?"Live data only works inside claude.ai":"Scheduled tasks not read"+(L.err?" ("+L.err+")":""),tab:"automations"});
  }
  return rows;
}
/* what goes at the top of Needs you: every failed row, a Publishing Desk week waiting on an OK, brief suggestions to confirm */
function boardAlerts(rows){
  const out=rows.filter(r=>r.word==="failed").map(r=>({text:`${r.label}: ${r.detail}`,card:r.tab?"":r.key,tab:r.tab||""}));
  const st=S._stu;if(st&&st.waiting)out.push({text:`Publishing Desk: ${st.waiting} week${st.waiting>1?"s":""} waiting on your OK`,href:st.deskUrl||"",card:"studios",info:true});
  if(S.briefsReady){const b=briefShown(),n=b&&b.day>=addDays(now.key,-1)?briefOpenSugs(b).length:0;if(n)out.push({text:`Brief: ${n} suggestion${n>1?"s":""} to confirm`,card:"brief",info:true})}
  return out;
}
// the daily machines (chart clipper, recap recorder) stay open: their progress is what Matt comes to see
const CARD_OPEN={clips:1,air:1};
function cardOpen(k,word){return gOpen("card:"+k,!!CARD_OPEN[k]||word==="failed")}
function renderBoard(){
  if(!$("board"))return;
  const rows=S._board||boardRows();
  for(const r of rows){
    const el=$("br-"+r.key);if(!el)continue;
    const open=r.tab?false:cardOpen(r.key,r.word);
    el.innerHTML=`<button type="button" id="brb-${r.key}" class="brd ${r.word}" ${r.tab?`data-tab="${esc(r.tab)}"`:`data-act="bcard" data-card="${r.key}" aria-expanded="${open}" aria-controls="bc-${r.key}"`}><span class="bl">${esc(r.label)}</span><b class="${r.word}">${r.word.toUpperCase()}</b><span class="bd" title="${esc(r.detail)}">${esc(r.detail)}</span><span class="bx" aria-hidden="true">${r.tab?"&rsaquo;":""}</span></button>`;
    const c=$("bc-"+r.key);if(c)c.hidden=!open;
  }
  const s=M.boardSummary(rows.map(r=>r.word)),needs=S._needs||0;
  const head=s.failed?`<b class="bad">${s.failed} FAILED</b>`:s.unknown?`<b class="dim">${s.unknown} UNKNOWN</b>`:s.pending?`<b class="ok">ON TRACK</b>`:`<b class="ok">ALL CONFIRMED</b>`;
  const parts=[["confirmed",s.confirmed],["pending",s.pending],["unknown",s.failed?s.unknown:0]].filter(x=>x[1]).map(x=>`${x[1]} ${x[0]}`);
  renderWeekStrip();
  $("sumline").innerHTML=`${head}<span>${esc(parts.join(" · "))}</span>${S.ready.tasks?`<span class="${needs?"need":""}">${needs?needs+" need"+(needs>1?"":"s")+" you":"nothing needs you"}</span>`:""}`;
}
/* This week: one column per day (Mon..Sun), Instagram and YouTube posts in Buffer against that day's target (settings/monitor weekTargets) */
const WK_AB={instagram:"IG",youtube:"YT"};
function renderWeekStrip(){
  const el=$("weekstrip");if(!el)return;
  const LB=LIVE.buffer,live=LB.state==="live",tg=mon("weekTargets")||{},nowMs=Date.now();
  const dow=new Date(now.key+"T12:00:00Z").getUTCDay(),monK=addDays(now.key,-((dow+6)%7));
  const days=[...Array(7)].map((_,i)=>addDays(monK,i));
  const cells=days.map(k=>{
    const d=M.weekDay(live?LB.posts:null,k,tg,nowMs,now.key),pwd=new Date(k+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"}).toUpperCase();
    const chs=Object.keys(WK_AB).filter(c=>d.byCh[c]).map(c=>{const x=d.byCh[c],n=x.sent+x.queued;return `<span class="pwc${x.failed?" bad":x.gap?" gap":""}"><i>${WK_AB[c]}</i><b>${n}</b><small>/${x.target}</small></span>`}).join("");
    const note=d.word==="unknown"?"not read":d.word==="failed"?(Object.values(d.byCh).some(x=>x.failed)?"failed":"short"):d.gap?d.gap+" to fill":d.word==="confirmed"?"all out":"queued";
    return `<li class="pwd ${d.word}${k===now.key?" today":""}"><div class="pwh"><span>${pwd}</span><span>${esc(k.slice(5).replace("-","/"))}</span></div>${chs}<div class="pwn">${esc(note)}</div></li>`;
  }).join("");
  const sub=live?"Buffer, read live · count = sent + queued / goal":LB.state==="loading"?"Checking Buffer":"Buffer not read · counts unknown";
  el.innerHTML=`<div class="group pwk"><div class="ghead"><span>Posts this week</span><button type="button" class="lnk" data-tab="calendar">FULL LIST &rsaquo;</button></div><ol class="pwks">${cells}</ol><div class="pwsub">${esc(sub)}</div></div>`;
}
function archivedTasks(){return [...S.tasks.values()].filter(t=>(!t.area||t.area==="work")&&M.isArchived(t,now.key,mon("archiveAfterDays"))).sort((a,b)=>a.due<b.due?1:-1)}
/* Coming up: one-offs dated in the next few days, so the week's to-dos are visible before their day */
function comingHTML(){
  const n=mon("comingDays")||7,end=addDays(now.key,n);
  const list=[...S.tasks.values()].filter(t=>t.kind==="oneoff"&&!t.done&&(!t.area||t.area==="work")&&t.due&&t.due>now.key&&t.due<=end).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:String(a.time||"99").localeCompare(String(b.time||"99")));
  if(!list.length)return "";
  const day=k=>new Date(k+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).toUpperCase();
  let last="",rows="";
  for(const t of list){
    if(t.due!==last){rows+=`<li class="cday">${esc(day(t.due))}</li>`;last=t.due}
    rows+=`<li class="crow"><span class="t">${esc(t.title)}</span><span class="m">${t.time?esc(fmtTime(t.time))+" ET":""}${t.group?`<i>${esc(t.group)}</i>`:""}</span></li>`;
  }
  return `<details class="group grp" data-g="Coming"${gOpen("Coming",true)?" open":""}><summary><div class="ghead"><span>Coming up · next ${esc(n)} days</span><span>${list.length}</span></div></summary><ul class="list clist">${rows}</ul></details>`;
}
function renderToday(){
  if(!S.ready.tasks)return;
  const items=todayItems(),rows=S._board=boardRows(),alerts=boardAlerts(rows);
  const rank=i=>i.t.asap?0:i.t.assignedBy?1:i.t.group==="Waiting on you"?2:3;
  const ones=items.filter(i=>i.t.kind==="oneoff"&&!i.done).sort((a,b)=>rank(a)-rank(b)||((a.t.order||0)-(b.t.order||0))||((a.t.due||"9")<(b.t.due||"9")?-1:1));
  const daily=items.filter(i=>i.t.kind==="recurring"&&!i.t.auto),dOpen=daily.filter(i=>!i.done);
  const finished=items.filter(i=>i.done&&!i.t.auto).sort((a,b)=>((b.rec&&b.rec.at)||"")<((a.rec&&a.rec.at)||"")?-1:1);
  S._needs=alerts.filter(a=>!a.info).length+ones.length;S._alerts=alerts.filter(a=>!a.info).length;
  const aHTML=alerts.map(a=>`<div class="nrow${a.info?" info":""}"><div class="t">${esc(a.text)}</div><div class="btns">${a.href&&/^https:\/\//.test(a.href)?`<a class="btn sm" href="${esc(a.href)}" target="_blank" rel="noopener">OPEN &#8599;</a>`:a.tab?`<button type="button" class="btn sm" data-tab="${esc(a.tab)}">OPEN</button>`:`<button type="button" class="btn sm" data-act="bshow" data-card="${esc(a.card)}">SHOW</button>`}</div></div>`).join("");
  const needN=alerts.length+ones.length;
  $("today").innerHTML=eodHTML(ones.concat(dOpen))
    +`<div class="group" id="needs"><div class="ghead"><span>Needs you</span><span>${needN}</span></div>${aHTML}${ones.length?`<ul class="list">${ones.map(i=>rowHTML(i,"today")).join("")}</ul>`:""}${needN?"":`<div class="empty" style="margin-top:0">Nothing needs you right now. The board above is the day.</div>`}</div>`
    +comingHTML()
    +(daily.length?`<details class="group grp" data-g="Daily"${gOpen("Daily",dOpen.length>0)?" open":""}><summary><div class="ghead"><span>Daily, by hand</span><span>${daily.length-dOpen.length}/${daily.length}</span></div></summary><ul class="list">${dOpen.concat(daily.filter(i=>i.done)).map(i=>rowHTML(i,"today")).join("")}</ul></details>`:"")
    +(finished.length?`<details class="group grp donegrp" data-g="__done"${gOpen("__done",false)?" open":""}><summary><div class="ghead"><span>Done today</span><span>${finished.length}</span></div></summary><ul class="list">${finished.map(i=>rowHTML(i,"today")).join("")}</ul></details>`:"")+remLine();
}
function renderArchive(){
  const el=$("archive");if(!el)return;
  const list=S.ready.tasks?archivedTasks():[],n=mon("archiveAfterDays");
  {const q=$("cqn");if(q)q.textContent=S.cready?String(S.content.size):""}
  el.innerHTML=list.length?`<details class="group grp" id="archDet" style="margin-top:0"><summary><div class="ghead"><span>Archive · to-dos more than ${esc(n)} days past due</span><span>${list.length}</span></div></summary><ul class="list">${list.map(t=>`<li class="row arc"><div class="body"><div class="t">${esc(t.title)}</div><div class="meta"><span>was due ${esc(t.due.slice(5).replace("-","/"))}</span>${t.group?`<span>${esc(t.group)}</span>`:""}<span class="id">${esc(t.id)}</span></div></div><div class="tags">${S.canWrite?`<button type="button" class="btn sm" data-act="archback" data-id="${esc(t.id)}">BRING BACK</button><button type="button" class="btn sm" data-act="archdone" data-id="${esc(t.id)}">DONE</button>`:""}</div></li>`).join("")}</ul></details>`:"";
}
/* recurring tasks an automation now does: shown on Automations with the automation's own evidence, never as Matt's to-do */
function coveredStatus(t,c){
  if(c.check==="clips"){const k=S._clip;if(!k)return {word:"unknown",note:"clip tracker not loaded"};return {word:k.word,note:String(k.head||"").toLowerCase()}}
  if(c.check==="posts"){if(LIVE.buffer.state!=="live")return {word:"unknown",note:"Buffer not read"};const s=M.postingSummary(LIVE.buffer.posts,now.key,Date.now()),min=(t.target&&t.target.min)||1;const badN=s.failed+s.late;return {word:s.sent>=min?"confirmed":badN?"failed":"pending",note:`${s.sent} sent today, goal ${min}${badN?` · ${badN} failed`:""}`}}
  if(c.check==="xpost"){const a=S._air;if(!a||a.word==="unknown")return {word:"unknown",note:"no report from the Recap Mac"};return a.posted?{word:"confirmed",note:"posted to X"+(a.postedAt?" "+a.postedAt:"")}:{word:"pending",note:"not posted yet"}}
  const rec=S.day&&S.day.done&&S.day.done[t.id];
  return rec&&!rec.skip?{word:"confirmed",note:"checked in"+(rec.by?" by "+rec.by:"")}:{word:"unknown",note:"no check-in today"};
}
function coveredRows(){
  const list=[...S.tasks.values()].filter(t=>t.kind==="recurring"&&t.active!==false&&coveredInfo(t));
  if(!list.length)return "";
  return `<div class="group"><div class="ghead"><span>Done by an automation · today</span><span>${list.length}</span></div><div class="list">${list.map(t=>{
    const c=coveredInfo(t),st=appliesOn(t,now.key)?coveredStatus(t,c):{word:"",note:"not scheduled today"};
    return `<div class="srow"><div class="body" style="padding:0"><div class="t">${esc(t.title)}</div><div class="meta"><span>via ${esc(c.by)}</span><span class="id">${esc(t.id)}</span></div></div><div class="when"><span>${esc(st.note)}</span>${st.word?`<span class="chip w-${st.word}">${st.word.toUpperCase()}</span>`:""}</div></div>`}).join("")}</div><div class="live"><span>THESE USED TO BE DAILY TO-DOS. EACH ONE NOW SHOWS ITS AUTOMATION'S OWN EVIDENCE.</span></div></div>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const act=b.dataset.act;
  if(act==="bcard"||act==="bshow"){
    const k=b.dataset.card,c=$("bc-"+k);if(!c)return;
    const open=act==="bshow"?true:c.hidden;setGOpen("card:"+k,open);renderBoard();
    if(open)(act==="bshow"?$("br-"+k):c).scrollIntoView({block:act==="bshow"?"start":"nearest",behavior:"smooth"});
  }else if(act==="archback"||act==="archdone"){
    const t=S.tasks.get(b.dataset.id);if(!t||!S.db||!S.canWrite)return;
    if(act==="archdone"){markDone(t,"matt");toast("Checked off")}
    else{const patch={due:now.key};S.tasks.set(t.id,{...t,...patch});updTask(t.id,patch);render();toast("Back on Today")}
  }else if(act==="reload"){location.reload()}
});
/* keep what Matt has open or typed across redraws: the page redraws on every data change and once a minute */
function uiKey(d){
  if(d.id)return "#"+d.id;
  if(d.dataset.g)return "g:"+d.dataset.g;
  if(d.dataset.tid)return "t:"+d.dataset.tid;
  const v=d.closest("section.view"),s=d.querySelector("summary");
  return "s:"+(v?v.id:"")+":"+(s?s.textContent.replace(/[\d\s]+/g," ").trim().slice(0,40):"");
}
function uiSnap(){
  const o={d:{},v:{},s:{},f:null};
  document.querySelectorAll("details").forEach(d=>{o.d[uiKey(d)]=d.open});
  document.querySelectorAll("input[id],textarea[id]").forEach(i=>{if(i.type!=="checkbox"&&i.value)o.v[i.id]={el:i,value:i.value}});
  document.querySelectorAll(".bhist,.tprompt pre").forEach((e,i)=>{if(e.scrollTop)o.s[i]=e.scrollTop});
  const a=document.activeElement;if(a&&a.id&&a!==document.body)o.f={id:a.id,el:a,sel:a.selectionStart};
  return o;
}
function uiRestore(o){
  document.querySelectorAll("details").forEach(d=>{const k=uiKey(d);if(k in o.d&&d.open!==o.d[k])d.open=o.d[k]});
  for(const id in o.v){const el=$(id);if(el&&el!==o.v[id].el&&!el.value)el.value=o.v[id].value}
  document.querySelectorAll(".bhist,.tprompt pre").forEach((e,i)=>{if(o.s[i])e.scrollTop=o.s[i]});
  if(o.f){const el=$(o.f.id);if(el&&el!==o.f.el){el.focus({preventScroll:true});try{if(o.f.sel!=null)el.setSelectionRange(o.f.sel,o.f.sel)}catch(_){}}}
}
document.addEventListener("visibilitychange",()=>{if(S.lost&&document.visibilityState==="visible")location.reload()});
