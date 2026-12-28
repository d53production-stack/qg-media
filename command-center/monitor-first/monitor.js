// QG Command Center monitor rules. Pure functions shared by the page and its tests (monitor.test.js).
// Status words are only: confirmed, pending, failed, unknown. Confirmed needs evidence; no evidence is unknown, never failed.
(function(root){
const DAYMS=864e5;
const TZ_LABEL={"America/Los_Angeles":"PT","America/New_York":"ET","UTC":"UTC"};
const DOW_PLURAL=["Sundays","Mondays","Tuesdays","Wednesdays","Thursdays","Fridays","Saturdays"],DOW_SHORT=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function tzParts(ms,tz){
  const p=new Intl.DateTimeFormat("en-US",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms));
  const g=t=>(p.find(q=>q.type===t)||{}).value;
  return {day:`${g("year")}-${g("month")}-${g("day")}`,min:(+g("hour"))*60+(+g("minute"))};
}
// UTC instant of a wall-clock minute on a day in a time zone
function tzInstant(day,min,tz){
  const guess=Date.parse(day+"T00:00:00Z")+min*60e3,p=tzParts(guess,tz);
  return guess-((Date.parse(p.day+"T00:00:00Z")+p.min*60e3)-guess);
}
const addDays=(key,n)=>{const d=new Date(key+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const dowOf=key=>new Date(key+"T12:00:00Z").getUTCDay();

/* cron: "CRON_TZ=<zone> m h dom mon dow". Only plain minute lists and hour lists/ranges/steps are read; anything else is "custom". */
function expand(field,lo,hi){
  const out=new Set();
  for(const part of String(field).split(",")){
    const m=/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);if(!m)return null;
    let a=lo,b=hi;
    if(m[1]!=="*"){const r=m[1].split("-").map(Number);a=r[0];b=r.length>1?r[1]:(m[2]?hi:r[0])}
    const step=m[2]?+m[2]:1;if(!step||a<lo||b>hi||a>b)return null;
    for(let v=a;v<=b;v+=step)out.add(v);
  }
  return [...out].sort((x,y)=>x-y);
}
function parseCron(c){
  const s=String(c||"").trim();if(!s)return null;
  const m=/^CRON_TZ=(\S+)\s+(.*)$/.exec(s),tz=m?m[1]:"UTC",f=(m?m[2]:s).trim().split(/\s+/);
  if(f.length<5)return null;
  const mins=expand(f[0],0,59),hours=expand(f[1],0,23),dows=f[4]==="*"?null:expand(f[4].replace(/7/g,"0"),0,6);
  if(!mins||!hours||(f[4]!=="*"&&!dows))return null;
  try{tzParts(0,tz)}catch(_){return null}
  return {tz,mins,hours,dows,custom:f[2]!=="*"||f[3]!=="*"||mins.length>1};
}
// last scheduled run at or before nowMs (UTC ms), or null when the schedule can't be read
function cronPrev(c,nowMs){
  const p=parseCron(c);if(!p||p.custom)return null;
  let day=tzParts(nowMs,p.tz).day;
  for(let i=0;i<9;i++,day=addDays(day,-1)){
    if(p.dows&&!p.dows.includes(dowOf(day)))continue;
    for(let h=p.hours.length-1;h>=0;h--){const t=tzInstant(day,p.hours[h]*60+p.mins[0],p.tz);if(t<=nowMs)return t}
  }
  return null;
}
const h12=h=>`${h%12||12}${h<12?"a":"p"}`;
function cronText(c){
  if(!String(c||"").trim())return "runs when a page or another run asks";
  const p=parseCron(c);
  if(!p)return "custom schedule";
  const zone=TZ_LABEL[p.tz]||p.tz.split("/").pop().replace(/_/g," ");
  if(p.custom)return "custom schedule "+zone;
  const d=p.dows,days=!d||d.length===7?"daily":d.join()==="1,2,3,4,5"?"weekdays":d.length===1?DOW_PLURAL[d[0]]:d.map(x=>DOW_SHORT[x]).join("/");
  const mm=String(p.mins[0]).padStart(2,"0"),H=p.hours;
  const step=H.length>1?H[1]-H[0]:0,even=H.length>2&&H.every((h,i)=>!i||h-H[i-1]===step);
  let when;
  if(step===1&&(even||H.length===2))when=`hourly at :${mm}, ${h12(H[0])} to ${h12(H[H.length-1])}`;
  else if(even&&H.length>3)when=`every ${step} hours at :${mm}, ${h12(H[0])} to ${h12(H[H.length-1])}`;
  else when=H.map(h=>`${h%12||12}:${mm}${h<12?"a":"p"}`).join(", ");
  return `${days} · ${when} ${zone}`;
}
function cronClock(c){
  const p=parseCron(c);if(!p||p.custom)return "";
  const h=p.hours[0];return `${h%12||12}:${String(p.mins[0]).padStart(2,"0")} ${h<12?"AM":"PM"}`;
}

/* A feed (status/air, studio/*, reminders/*) is written by a scheduled copy. It is fresh when its last report comes from the
   last scheduled copy (the report may be stamped up to lagMs before the copy ran). A copy that is due gets graceMs to land.
   So a 2-hour schedule never alarms mid-gap, and nights never alarm once the day's last copy landed. */
function feedState(lastIso,nowMs,cron,opt){
  const lagMs=(opt&&opt.lagMs)||30*60e3,graceMs=(opt&&opt.graceMs)||25*60e3;
  const last=Date.parse(lastIso||"");
  if(!last)return {state:"silent",expected:null};
  const prev=cronPrev(cron,nowMs);
  if(prev==null)return {state:nowMs-last<=3*3600e3?"fresh":"silent",expected:null};
  if(last>=prev-lagMs)return {state:"fresh",expected:prev};
  if(nowMs-prev<=graceMs){const before=cronPrev(cron,prev-1);if(before!=null&&last>=before-lagMs)return {state:"fresh",expected:prev}}
  return {state:"silent",expected:prev};
}
/* brief: confirmed only when today's doc exists. Missing 30 minutes after its scheduled time is failed. */
function briefState(hasDoc,cron,nowMs,todayKey,tz){
  if(hasDoc)return "confirmed";
  const prev=cronPrev(cron,nowMs);if(prev==null)return "unknown";
  if(tzParts(prev,tz).day!==todayKey)return "pending";
  return nowMs-prev>30*60e3?"failed":"pending";
}
function isoWeek(key){
  const d=new Date(key+"T12:00:00Z"),dn=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-dn+3);
  const y=d.getUTCFullYear(),jan4=new Date(Date.UTC(y,0,4,12)),w=1+Math.round(((d-jan4)/DAYMS-3+((jan4.getUTCDay()+6)%7))/7);
  return `${y}-W${String(w).padStart(2,"0")}`;
}
// a Publishing Desk week only waits on Matt while it is this week or a later one
function deskCurrent(jobId,todayKey){return !/^\d{4}-W\d{2}$/.test(String(jobId||""))||String(jobId)>=isoWeek(todayKey)}
// a dated one-off nobody touched for `days` days leaves the list (kept in the archive, never deleted)
function isArchived(t,todayKey,days){
  if(!t||t.kind!=="oneoff"||t.done||t.assignedBy||t.asap||!t.due)return false;
  if(t.snooze&&t.snooze>todayKey)return false;
  return t.due<addDays(todayKey,-(days==null?7:days));
}
/* read every page of a cursor-paged list. fetchPage(cursor) resolves {data,has_more,next_cursor}. */
async function collectPages(fetchPage,maxPages,first){
  const items=[],seen=new Set();let page=first||null,n=0,cursor="";
  for(;;){
    if(!page){try{page=await fetchPage(cursor)}catch(_){return {items,complete:false}}}
    n++;
    if(!page||!Array.isArray(page.data))return {items,complete:false};
    items.push(...page.data);
    if(!page.has_more||!page.next_cursor)return {items,complete:true};
    if(n>=(maxPages||12)||seen.has(page.next_cursor))return {items,complete:false};
    seen.add(page.next_cursor);cursor=page.next_cursor;page=null;
  }
}
/* today's posts in Buffer. posts: [{channel,status,dueAt,day}] */
function postingSummary(posts,dayKey,nowMs){
  const list=(posts||[]).filter(p=>p&&p.day===dayKey),s={word:"unknown",total:list.length,sent:0,failed:0,late:0,queued:0,next:null,byCh:{}};
  for(const p of list){
    const st=String(p.status||"").toLowerCase(),c=s.byCh[p.channel]||(s.byCh[p.channel]={sent:0,total:0});c.total++;
    if(st==="sent"){s.sent++;c.sent++}
    else if(st==="error"||st==="failed")s.failed++;
    else if(p.dueAt&&nowMs>Date.parse(p.dueAt)+15*60e3)s.late++;
    else{s.queued++;if(p.dueAt&&(!s.next||p.dueAt<s.next))s.next=p.dueAt}
  }
  s.word=!s.total?"unknown":(s.failed||s.late)?"failed":s.queued?"pending":"confirmed";
  return s;
}
/* one day of the "This week" strip: per channel sent, queued, failed against that day's target (targets per channel, Sun..Sat).
   confirmed = a past day whose sent posts meet every target; failed = an error, a post 15+ min late, or a past day short;
   pending = today or later with nothing failed (gap says how many posts are still missing); unknown = Buffer not read */
function weekDay(posts,dayKey,targets,nowMs,todayKey){
  if(!Array.isArray(posts))return {word:"unknown",gap:0,byCh:{}};
  const dow=new Date(dayKey+"T12:00:00Z").getUTCDay(),byCh={};
  for(const c of Object.keys(targets||{}))byCh[c]={sent:0,queued:0,failed:0,target:(targets[c]||[])[dow]||0,gap:0};
  for(const p of posts){
    if(!p||p.day!==dayKey||!byCh[p.channel])continue;
    const c=byCh[p.channel],st=String(p.status||"").toLowerCase();
    if(st==="sent")c.sent++;
    else if(st==="error"||st==="failed")c.failed++;
    else if(p.dueAt&&nowMs>Date.parse(p.dueAt)+15*60e3)c.failed++;
    else c.queued++;
  }
  let gap=0,failed=0,short=0;
  for(const c of Object.values(byCh)){c.gap=Math.max(0,c.target-c.sent-c.queued);gap+=c.gap;failed+=c.failed;if(c.sent<c.target)short++}
  const past=dayKey<todayKey;
  const word=failed?"failed":past?(short?"failed":"confirmed"):"pending";
  return {word,gap,byCh};
}
function boardSummary(words){
  const s={failed:0,unknown:0,pending:0,confirmed:0};
  for(const w of words||[])if(w in s)s[w]++;
  s.word=s.failed?"failed":s.unknown?"unknown":s.pending?"pending":s.confirmed?"confirmed":"unknown";
  return s;
}
function closeTime(key,early){return (early&&early[key])||"16:00"}

const api={tzParts,tzInstant,addDays,parseCron,cronPrev,cronText,cronClock,feedState,briefState,isoWeek,deskCurrent,isArchived,collectPages,postingSummary,boardSummary,closeTime,weekDay};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.Monitor=api;
})(this);
