#!/usr/bin/env python3
"""Build the monitor-first Command Center draft from the live source.

    python3 patch.py <live.html> <out.html>

Every edit is an exact match against the live page (version 1795451897-a9e0) and must match exactly once, so the build
stops if the live page has changed. Nothing here publishes anything.
"""
import re, sys, pathlib

HERE = pathlib.Path(__file__).parent
src_path, out_path = sys.argv[1], sys.argv[2]
s = open(src_path, encoding="utf-8").read()
n_edits = 0


def rep(old, new, count=1):
    global s, n_edits
    got = s.count(old)
    if got != count:
        sys.exit(f"patch.py: expected {count} match(es), found {got}, for:\n{old[:160]}")
    s = s.replace(old, new)
    n_edits += 1


def rex(pattern, new, flags=re.S):
    global s, n_edits
    s, got = re.subn(pattern, lambda m: new, s, flags=flags)
    if got != 1:
        sys.exit(f"patch.py: expected 1 regex match, found {got}, for:\n{pattern[:160]}")
    n_edits += 1


# ---------- styles ----------
rep('</style>\n\n<div class="app">', (HERE / "board.css").read_text() + '</style>\n\n<div class="app">')

# ---------- shell: 5 tabs (Week builder and Content queue move into MORE) ----------
rep('      <button class="navb" data-tab="week" id="tab-week" aria-selected="false"><span>WEEK</span><b id="nb-week"></b></button>\n', '')
rep('      <button class="navb" data-tab="content" id="tab-content" aria-selected="false"><span>CONTENT</span><b id="nb-content"></b></button>\n', '')
rep('  <button class="tabb" data-tab="week" aria-selected="false"><span>WEEK</span><b id="nb-weekm"></b></button>\n', '')
rep('  <button class="tabb" data-tab="content" aria-selected="false"><span>CONTENT</span><b id="nb-contentm"></b></button>\n', '')
rep('<button class="tabb" data-tab="automations" aria-selected="false"><span>AUTOMATIONS</span>', '<button class="tabb" data-tab="automations" aria-selected="false"><span>AUTO</span>')

# ---------- Today: summary line, the board with its cards, Needs you ----------
rep('''          <div class="prog"><b id="count">0<small>/0</small></b><div class="bar"><i id="barfill" style="width:0%"></i></div><span id="dayline"></span></div>
          <div class="nextl" id="upnext"></div>''', '''          <div class="sum" id="sumline" role="status"></div>''')
rep('''      <div id="brief"></div>
      <div id="clipcard"></div>
      <div id="air"></div>
      <div id="studios"></div>
''', '''      <div class="board" id="board" aria-label="Status board">
        <div id="br-brief"></div><div class="bcard" id="bc-brief" hidden><div id="brief"></div></div>
        <div id="br-posting"></div>
        <div id="br-clips"></div><div class="bcard" id="bc-clips" hidden><div id="clipcard"></div></div>
        <div id="br-studios"></div><div class="bcard" id="bc-studios" hidden><div id="studios"></div></div>
        <div id="br-air"></div><div class="bcard" id="bc-air" hidden><div id="air"></div></div>
        <div id="br-tasks"></div>
      </div>
      <div id="weekstrip"></div>
''')
rep('''      <div id="glance"></div>
      <div class="bstrip" id="bstrip" hidden></div>
''', '''      <div id="glance" hidden></div>
''')
# the day's full post list lives on the Calendar page, not on Today
rep('''    <section class="view" id="view-calendar" aria-labelledby="tab-calendar" hidden>
''', '''    <section class="view" id="view-calendar" aria-labelledby="tab-calendar" hidden>
      <div class="bstrip" id="bstrip" hidden></div>
''')
rep('''        <summary>MORE <span>Reminders · New playbook · Tools</span></summary>
        <div class="morebody">
''', '''        <summary>MORE <span>Week builder · Content queue · Archive · Reminders · Tools</span></summary>
        <div class="morebody">
          <div class="plays"><span class="lbl">OPEN</span><button type="button" class="btn sm" data-tab="week">BUILD MY WEEK</button><button type="button" class="btn sm" data-tab="content">CONTENT QUEUE <span id="cqn"></span></button></div>
          <div id="archive"></div>
''')
rep('''    <section class="view" id="view-week" aria-labelledby="tab-week" hidden>
''', '''    <section class="view" id="view-week" aria-label="Week builder" hidden>
      <div class="backrow"><button type="button" class="btn sm" data-tab="today">&lsaquo; TODAY</button></div>
''')
rep('''    <section class="view" id="view-content" aria-labelledby="tab-content" hidden>
''', '''    <section class="view" id="view-content" aria-label="Content queue" hidden>
      <div class="backrow"><button type="button" class="btn sm" data-tab="today">&lsaquo; TODAY</button></div>
''')

# ---------- scripts: Monitor rules before the page script ----------
rep('''</script>
<script>
(function(){
"use strict";''', '''</script>
<script>
''' + (HERE / "monitor.js").read_text() + '''</script>
<script>
(function(){
"use strict";''')

# settings that used to be typed into the page: settings/monitor overrides each default (no doc = these defaults)
rep('''let now=etNow();
''', '''let now=etNow();
const M=window.Monitor;
const MON_DEFAULT={copyCron:"CRON_TZ=America/Los_Angeles 58 3-15/2 * * *",briefAmCron:"CRON_TZ=America/Los_Angeles 47 5 * * *",briefPmCron:"CRON_TZ=America/Los_Angeles 12 20 * * *",archiveAfterDays:7,
  earlyCloses:{"2026-11-27":"13:00","2026-12-24":"13:00","2027-11-26":"13:00"},
  covered:{"shorts.daily.clips":{by:"Chart clipper",check:"clips"},"content.evergreen":{by:"Buffer top-up",check:"posts"},"daily.recap.post":{by:"GEEKRECORDER auto-post",check:"xpost"}},
  weekTargets:{instagram:[4,5,5,5,5,5,4],youtube:[2,2,2,2,2,2,2]},comingDays:7};
function mon(k){const m=S.monitor;return m&&m[k]!=null?m[k]:MON_DEFAULT[k]}
''')

# ---------- to-do: covered recurring tasks and archived one-offs leave Today ----------
rep('''    if(t.kind==="recurring"&&appliesOn(t,key)){
      const rec=S.day&&S.day.done&&S.day.done[t.id];''', '''    if(t.kind==="recurring"&&appliesOn(t,key)){
      if(coveredInfo(t))continue;
      const rec=S.day&&S.day.done&&S.day.done[t.id];''')
rep('''    }else if(t.kind==="oneoff"){
      if(!t.done&&t.snooze&&t.snooze>key)continue;''', '''    }else if(t.kind==="oneoff"){
      if(M.isArchived(t,key,mon("archiveAfterDays")))continue;
      if(!t.done&&t.snooze&&t.snooze>key)continue;''')

# one rejected save must not lock the page: only go read-only when the viewer really can't write
rep('''  if(code==="invalid_argument"&&S.canWrite){S.canWrite=false;setBanner("This view is read-only. Ask Matt for edit access to change tasks.");render();return}''',
    '''  if(code==="invalid_argument"&&S.canWrite){(async()=>{let c=null;try{const u=await window.claude.use("user");c=u&&u.can?await u.can("data.write"):null}catch(_){}
    if(c===false){S.canWrite=false;setBanner("This view is read-only. Ask Matt for edit access to change tasks.");render()}
    else{setBanner("Couldn't save that change (the data was rejected). Nothing else is affected.");setTimeout(()=>setBanner(""),8000)}})();return}''')

# the old renderToday (glance tiles + grouped to-do) goes; board.js has the new one
rex(r'function renderToday\(\)\{\n  const key=now\.key,trading=isTrading\(key\);.*?\+remLine\(\);\n\}\n', '')

# hero: no NEXT line; early closes
rep('''    else if(cur<960){mv="RTH open";ms=`closes in ${dur(960-cur)}`}''', '''    else if(cur<minsOf(M.closeTime(key,mon("earlyCloses")))){mv="RTH open";ms=`closes in ${dur(minsOf(M.closeTime(key,mon("earlyCloses")))-cur)}${M.closeTime(key,mon("earlyCloses"))!=="16:00"?" · early close":""}`}''')
rex(r'  renderWidget\(\);renderWxMore\(\);\n  if\(!S\.ready\.tasks\)return;\n  const open=todayItems\(\)\.filter\(i=>!i\.done\);.*?Everything for today is done\.</span>`;\n\}',
    '  renderWidget();renderWxMore();\n}')
rep('''  const open=isTrading(now.key)&&now.hm>="09:30"&&now.hm<"16:00";''', '''  const open=isTrading(now.key)&&now.hm>="09:30"&&now.hm<M.closeTime(now.key,mon("earlyCloses"));''')

# ---------- Automations: no record is unknown, never missed ----------
rep('''    let hit=0,due=0;
    const dots=days.map(k=>{''', '''    let hit=0,due=0,unk=0;
    const dots=days.map(k=>{''')
rep('''      due++;return `<i class="miss" title="${k}: missed"></i>`;''', '''      unk++;return `<i class="unk" title="${k}: no record, unknown"></i>`;''')
rep('''<div class="rate">${due?`${hit}/${due} on time`:"no runs yet"}</div>''', '''<div class="rate">${hit||unk?`${hit} confirmed${unk?` · ${unk} unknown`:""}`:"no runs yet"}</div>''')
rep('''    <div class="group"><div class="ghead"><span>Studio intake · last check</span>''', '''    ${coveredRows()}
    <div class="group"><div class="ghead"><span>Studio intake · last check</span>''')

# ---------- nav ----------
rep('''    const items=todayItems(),sa=S.sready?studioAlerts(S.studios,Date.now()).total:0;
    set("nb-today",sa?String(sa):String(items.filter(i=>!i.done).length),sa>0);''', '''    set("nb-today",S._needs?String(S._needs):"",(S._alerts||0)>0);''')
rep('''  const up=EVENTS.filter(e=>e[0]>=now.key).slice(0,10);''', '''  const up=events().filter(e=>e[0]>=now.key).slice(0,10);''')
rep('''    const ev=EVENTS.filter(e=>e[0]===d).map(e=>e[1]);''', '''    const ev=events().filter(e=>e[0]===d).map(e=>e[1]);''')
rep('''try{const t=localStorage.getItem("qg.tab");if(TABS.includes(t))S.tab=t}catch(_){}''', '''try{const t=localStorage.getItem("qg.tab");if(TABS.includes(t)&&t!=="week"&&t!=="content")S.tab=t}catch(_){}''')

# ---------- Calendar: stale sources stop warning ----------
rep('''  if(planStale(pl,Date.now())){
    const t=Date.parse(pl.updatedAt||pl.asOf||""),when=t?" · LAST COPIED "+esc(f(dayIn(new Date(t).toISOString()))):"";
    return `<div class="live"><span class="warn">PLAN (PUBLISHING DESK) RUNS OUT: UNKNOWN${when} · OVER 3 DAYS OLD, RE-COPY THE PLAN FROM THE PUBLISHING DESK</span></div>`;
  }''', '''  /* a plan nobody has copied for 3 days says nothing about the runway: show nothing rather than a standing alarm */
  if(planStale(pl,Date.now()))return "";''')
rep('''function schedPosts(){
  const all=(S.sched&&Array.isArray(S.sched.posts))?S.sched.posts:[];''', '''/* the hand-copied Meta week only counts for its own week and the one after */
function schedOld(){const w=S.sched&&S.sched.weekOf;return !w||w<addDays(now.key,-14)}
function schedPosts(){
  const all=(S.sched&&!schedOld()&&Array.isArray(S.sched.posts))?S.sched.posts:[];''')
rep('''S.sched?`${esc(String(S.sched.sourceLabel||S.sched.source||"").toUpperCase())}''', '''S.sched&&!schedOld()?`${esc(String(S.sched.sourceLabel||S.sched.source||"").toUpperCase())}''')
rep('''${S.plan?" + PLANNED (PUBLISHING DESK)":""} · TIMES IN''', '''${S.plan&&!planStale(S.plan,Date.now())?" + PLANNED (PUBLISHING DESK)":""} · TIMES IN''')

# ---------- feeds follow the copy schedule ----------
rep('''  const old=r.readAt&&Date.now()-Date.parse(r.readAt)>3*36e5;''', '''  const old=!feedFresh(r.updatedAt||r.readAt);''')
rep('''  const fresh=age<=((a.staleAfterMinutes||10)*60e3),silent=age>AIR_SILENT;''', '''  const fresh=age<=((a.staleAfterMinutes||10)*60e3),silent=!feedFresh(a.lastSeen);''')
rep('''  const a=S.air;if(!a||!a.apps){el.innerHTML="";return}''', '''  const a=S.air;if(!a||!a.apps){el.innerHTML="";S._air=null;return}''')
rep('''  const rf=refreshNow("air");''', '''  S._air={word:silent?"unknown":probs.length?"failed":"confirmed",posted:!!postToday,postedAt:post&&postToday?tm(post.at):"",detail:silent?`No report since ${dy(a.lastSeen)} ${tm(a.lastSeen)}`:probs.length?`${probs.length} problem${probs.length>1?"s":""}: ${probs[0]}`:`Recap ${exToday?"exported":"not yet"} · X post ${postToday?"posted":"not yet"} · ${fresh?"live":"as of "+tm(a.lastSeen)}`};
  const rf=refreshNow("air");''')
rep('''  const t=Date.parse(checkedAt||"");if(!t)return true;
  const h=ptHour(nowMs),limit=h>=4&&h<16?STUDIO_STALE_COPY_MS:STUDIO_STALE_NIGHT_MS;
  return nowMs-t>limit;''', '''  const t=Date.parse(checkedAt||"");if(!t)return true;
  return M.feedState(checkedAt,nowMs,copyCron()).state!=="fresh";''')
rep('''  const pick=jobs.find(j=>j.status==="failed")||jobs[0]||null;''', '''  const today=M.tzParts(nowMs,"America/Los_Angeles").day,live=jobs.filter(j=>!(j.status==="pending"&&!M.deskCurrent(j.id,today)));
  const pick=live.find(j=>j.status==="failed")||live[0]||null;''')
rep('''  let failed=0,waiting=0;
  for(const [name,doc] of docs){''', '''  let failed=0,waiting=0;const today=M.tzParts(nowMs,"America/Los_Angeles").day;
  for(const [name,doc] of docs){''')
rep('''else if(name==="desk"&&j.status==="pending"&&String(j.raw||"").toUpperCase()==="PREVIEW")waiting++;''', '''else if(name==="desk"&&j.status==="pending"&&String(j.raw||"").toUpperCase()==="PREVIEW"&&M.deskCurrent(j.id,today))waiting++;''')
rep('''  if(!S.sready||!S.studios.size){el.innerHTML="";return}
  const nowMs=Date.now(),tz=(S.home&&S.home.tz)||"America/Los_Angeles";
  const tm=''', '''  if(!S.sready||!S.studios.size){el.innerHTML="";S._stu=null;return}
  const nowMs=Date.now(),tz=(S.home&&S.home.tz)||"America/Los_Angeles";
  const tm=''')
rep('''  const list=rows.map(({name,doc,row})=>{
    const j=row.job,url=(doc&&doc.url)||"",label=(doc&&doc.label)||STUDIO_LABEL[name];''', '''  {const pend=rows.find(r=>!r.row.stale&&r.row.status==="pending"),desk=S.studios.get("desk"),nStale=rows.filter(r=>r.row.stale).length;
    S._stu={word:alerts.failed?"failed":anyStale?"unknown":(pend||alerts.waiting)?"pending":"confirmed",waiting:alerts.waiting,deskUrl:(desk&&desk.url)||"",
      detail:alerts.failed?`${alerts.failed} failed`:allStale?`No check since ${tm(newest)||"ever"}`:anyStale?`${nStale} not checked on schedule`:alerts.waiting?`Publishing Desk: ${alerts.waiting} waiting on your OK`:pend?`In progress: ${(pend.row.job&&(pend.row.job.title||pend.row.job.id))||STUDIO_LABEL[pend.name]}`:`${rows.length} studios checked ${tm(newest)}`}}
  const list=rows.map(({name,doc,row})=>{
    const j=row.job,url=(doc&&doc.url)||"",label=(doc&&doc.label)||STUDIO_LABEL[name];''')

# ---------- Buffer window reaches back far enough for the 5-day clip history ----------
rep('''  return {organizationId:org,dueAt:{start:addDays(mon,off)+"T00:00:00Z",''', '''  const wk=addDays(mon,off),back=addDays(now.key,-10);
  return {organizationId:org,dueAt:{start:(wk<back?wk:back)+"T00:00:00Z",''')
rep('''const BUF_PAGES=5;''', '''const BUF_PAGES=8;''')

# ---------- scheduled tasks: read every page ----------
rex(r'  const o=resultObj\(ev\.result,"data"\);\n  if\(!o\|\|!Array\.isArray\(o\.data\)\)\{L\.state="error";L\.err="unexpected_reply";render\(\);return\}\n  L\.list=o\.data\.filter\(.*?\n  L\.asOf=\(ev\.result\.cache&&ev\.result\.cache\.storedAt\)\|\|Date\.now\(\);L\.state="live";L\.err=null;render\(\);\n\}',
    '''  const o=resultObj(ev.result,"data");
  if(!o||!Array.isArray(o.data)){L.state="error";L.err="unexpected_reply";render();return}
  /* the list comes in size-limited pages (a handful of tasks each): follow the cursor until it ends */
  const seq=++schedSeq,asOf=(ev.result.cache&&ev.result.cache.storedAt)||Date.now();
  M.collectPages(c=>LIVE.mcp.callTool("Claude Code Remote","list_triggers",{limit:100,cursor:c},{cache:{staleTime:10*60e3,gcTime:864e5}}).then(r=>resultObj(r,"data")),20,o).then(r=>{
    if(seq!==schedSeq)return;
    const seen=new Set();
    L.list=r.items.filter(t=>t&&t.name&&!seen.has(t.id)&&seen.add(t.id)&&!/^limit_wake/.test(t.name)&&t.created_kind!=="ROUTINE_CREATED_KIND_SYSTEM");
    L.partial=!r.complete;L.asOf=asOf;L.state="live";L.err=null;render();
  });
}
let schedSeq=0;''')
rep('''${L.more?" · SOME POSTS NOT SHOWN":""}</span>${btn}</div>`;''', '''${L.more?" · SOME POSTS NOT SHOWN":""}${L.partial?" · SOME TASKS NOT READ":""}</span>${btn}</div>`;''')
rex(r'function cronText\(c\)\{\n  if\(!c\)return "runs when a page or another run asks";.*?\n\}\nfunction schedHTML', 'function cronText(c){return M.cronText(c)}\nfunction schedHTML')

# ---------- one redraw: cards first, then Today and the board; keep what is open or typed ----------
rep('''  const a=document.activeElement,fid=a&&a.id,val=a&&a.value,sel=a&&a.selectionStart;
  syncPostedTasks();reconcileReminders();autoCheckins();renderStart();renderTools();renderBuffer();renderToday();renderAutos();renderPlays();renderNav();renderContent();renderLearned();renderProjects();renderWeek();renderWeekly();renderBrief();renderAir();renderStudios();renderClipCard();renderAnalytics();
  if(fid&&(fid.startsWith("padd-")||fid==="pbName")){const el=$(fid);if(el){el.value=val;el.focus();try{el.setSelectionRange(sel,sel)}catch(e){}}}''',
    '''  const ui=uiSnap();
  syncPostedTasks();reconcileReminders();autoCheckins();renderStart();renderTools();renderBuffer();renderBrief();renderAir();renderStudios();renderClipCard();renderToday();renderBoard();renderArchive();renderAutos();renderPlays();renderNav();renderContent();renderLearned();renderProjects();renderWeek();renderWeekly();renderAnalytics();
  uiRestore(ui);''')

# ---------- brief card: real times ----------
rep('''No brief yet today. The morning brief lands at 6:25 AM and tonight's around 9 PM.''', '''No brief yet today. The morning brief lands around ${esc(M.cronClock(briefCron("am"))||"5:47 AM")} and tonight's around ${esc(M.cronClock(briefCron("pm"))||"8:12 PM")}.''')

# ---------- chart clips: planned skips, the trading day runs to the next open, history only where Buffer was read ----------
rep('''  if(!sentToBuffer(clip))return "unknown";
  return Date.parse(ctx.now)<=closeOf(ctx)?"pending":"failed";''', '''  if(!sentToBuffer(clip))return "unknown";
  // the clipper finished clean and queued this clip on other channels only: a planned skip here, not a miss
  if(ctx.skipOk&&clip.report&&Object.keys(clip.report.posts||{}).length>0)return "skipped";
  return Date.parse(ctx.now)<=closeOf(ctx)?"pending":"failed";''')
rep('''  const s={total:(clips||[]).length,count:0,confirmed:0,pending:0,failed:0,unknown:0,word:"unknown"};
  let missing=0;
  for(const c of clips){if(!c.posts[ch]){if(c.report&&sentToBuffer(c))missing++;continue}s.count++;s[postWord(c.posts[ch])]++}''',
    '''  const s={total:(clips||[]).length,count:0,confirmed:0,pending:0,failed:0,unknown:0,skipped:0,word:"unknown"};
  let missing=0;
  for(const c of clips){if(!c.posts[ch]){if(c.report&&sentToBuffer(c)){if(ctx.skipOk&&Object.keys(c.report.posts||{}).length>0)s.skipped++;else missing++}continue}s.count++;s[postWord(c.posts[ch])]++}
  s.total-=s.skipped;s.none=!s.count&&!missing&&s.skipped>0;''')
rep('''function ctx(day,now,buffer){return {day,now,buffer,endMin:ROOM_END}}
function clipDay(nowIso){let d=CS.etDay(nowIso);while(!isTradingDay(d))d=prevDay(d);return d}''',
    '''function ctx(day,now,buffer,run){return {day,now,buffer,endMin:ROOM_END,skipOk:!!run&&String(run.status||"").toLowerCase()==="done"&&!String(run.message||"").trim()}}
// the card stays on a trading day until the next session opens (9:30 AM ET), so the evening's result is still there at night
function clipDay(nowIso){const p=CS.etParts(nowIso);let d=p.day;if(isTradingDay(d)&&p.min<9*60+30)d=prevDay(d);while(!isTradingDay(d))d=prevDay(d);return d}''')
rep('''  const c=ctx(day,nowIso,buffer),clips=CS.groupClips(pickPosts(posts,day,run),run);''', '''  const c=ctx(day,nowIso,buffer,run),clips=CS.groupClips(pickPosts(posts,day,run),run);''')
rep('''word:dayWord(creation,channels.map(x=>x.word)),job:jobLine(run,day,nowIso)};''', '''word:dayWord(creation,channels.filter(x=>!x.none).map(x=>x.word)),job:jobLine(run,day,nowIso)};''')
rep('''  const when=run&&run.updatedAt?`<span class="when">REPORTED ${esc(tm(run.updatedAt).toUpperCase())}</span>`:`<span class="when">NO REPORT YET</span>`;''',
    '''  S._clip={word:st.word,isToday,head:head.replace(/^Chart clips · /,"")};
  const bufFrom=String(bufInput().dueAt.start).slice(0,10);
  const when=run&&run.updatedAt?`<span class="when">REPORTED ${esc(tm(run.updatedAt).toUpperCase())}</span>`:`<span class="when">NO REPORT YET</span>`;''')
rep('''const w=d===day?st.word:T.dayStatus(posts,runOf(d),d,nowIso,bst).word;''', '''const w=d===day?st.word:d<=bufFrom?"unknown":T.dayStatus(posts,runOf(d),d,nowIso,bst).word;''')
rep(''':opens?"room opens "+esc(tm(new Date(CS.windowStart(day)).toISOString())):"none in Buffer"}''', ''':s.skipped?esc(s.skipped)+" not sent to this channel":opens?"room opens "+esc(tm(new Date(CS.windowStart(day)).toISOString())):"none in Buffer"}''')

# ---------- connection lost: say so, offer a reload, and reload by itself when the page comes back into view ----------
rep('''function onSubErr(e){setBanner("Lost the live connection to your planner. Reload to reconnect.");$("sync").textContent="Disconnected"}''',
    '''function onSubErr(e){S.lost=true;const b=$("banner");b.innerHTML='Lost the live connection to your planner. <button type="button" class="btn sm" data-act="reload">RELOAD</button>';b.hidden=false;$("sync").textContent="Disconnected"}''')
rep('''  db.doc("settings/tools").onSnapshot(''', '''  db.doc("settings/monitor").onSnapshot(s=>{S.monitor=s.exists?s.data():null;for(const h of (S.monitor&&Array.isArray(S.monitor.holidays)?S.monitor.holidays:[]))HOLIDAYS.add(h);tick();render()},onSubErr);
  db.doc("settings/tools").onSnapshot(''')

# ---------- the board code ----------
rep('''/* clock */
function tick(){''', (HERE / "board.js").read_text() + '''
/* clock */
function tick(){''')
rep('''tick();renderStart();renderToday();''', '''tick();renderStart();renderToday();renderBoard();''')

open(out_path, "w", encoding="utf-8").write(s)
print(f"patch.py: {n_edits} edits applied, {len(s.encode())} bytes -> {out_path}")
