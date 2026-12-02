// Rules behind the monitor-first Command Center. Run: node --test command-center/monitor-first/
const test=require("node:test"),assert=require("node:assert");
const M=require("./monitor.js");

const COPY="CRON_TZ=America/Los_Angeles 58 3-15/2 * * *";
const ms=iso=>Date.parse(iso);
// Dec 1 2026 is PST (UTC-8): 1:58 PM PT = 21:58Z

test("cronText reads step schedules and labels the zone",()=>{
  assert.equal(M.cronText("CRON_TZ=America/Los_Angeles 46 1-23/2 * * *"),"daily · every 2 hours at :46, 1a to 11p PT");
  assert.equal(M.cronText(COPY),"daily · every 2 hours at :58, 3a to 3p PT");
  assert.equal(M.cronText("CRON_TZ=America/Los_Angeles 47 5 * * *"),"daily · 5:47a PT");
  assert.equal(M.cronText("CRON_TZ=America/New_York 25 16-21 * * 1-5"),"weekdays · hourly at :25, 4p to 9p ET");
  assert.equal(M.cronText("CRON_TZ=America/Los_Angeles 38 17 * * 0"),"Sundays · 5:38p PT");
  assert.equal(M.cronText("CRON_TZ=America/Los_Angeles 46 5,11,17 * * *"),"daily · 5:46a, 11:46a, 5:46p PT");
  assert.equal(M.cronText("0 14 * * *"),"daily · 2:00p UTC");
  assert.equal(M.cronText(""),"runs when a page or another run asks");
});
test("cronText never prints raw cron text",()=>{
  for(const c of ["CRON_TZ=America/Los_Angeles 5 4 1 * *","CRON_TZ=America/Los_Angeles */7 * * * *","garbage"]){
    const t=M.cronText(c);assert.ok(!/CRON_TZ|\*/.test(t),t);
  }
});
test("cronClock gives the first run of the day as a clock time",()=>{
  assert.equal(M.cronClock("CRON_TZ=America/Los_Angeles 47 5 * * *"),"5:47 AM");
  assert.equal(M.cronClock("CRON_TZ=America/Los_Angeles 12 20 * * *"),"8:12 PM");
  assert.equal(M.cronClock("nope"),"");
});
test("cronPrev finds the last scheduled run at or before now",()=>{
  assert.equal(M.cronPrev(COPY,ms("2026-12-01T22:30:00Z")),ms("2026-12-01T21:58:00Z"));
  assert.equal(M.cronPrev(COPY,ms("2026-12-01T21:58:00Z")),ms("2026-12-01T21:58:00Z"));
  // 9 PM PT: the last run of the day was 3:58 PM PT
  assert.equal(M.cronPrev(COPY,ms("2026-12-02T05:00:00Z")),ms("2026-12-01T23:58:00Z"));
  // 2 AM PT next day: still yesterday's 3:58 PM run
  assert.equal(M.cronPrev(COPY,ms("2026-12-02T10:00:00Z")),ms("2026-12-01T23:58:00Z"));
  // weekdays only: Sunday looks back to Friday
  assert.equal(M.cronPrev("CRON_TZ=America/Los_Angeles 54 13 * * 1-5",ms("2026-12-06T20:00:00Z")),ms("2026-12-04T21:54:00Z"));
  assert.equal(M.cronPrev("garbage",ms("2026-12-01T22:30:00Z")),null);
});
test("cronPrev handles daylight saving time",()=>{
  // July is PDT (UTC-7): 1:58 PM PT = 20:58Z
  assert.equal(M.cronPrev(COPY,ms("2026-07-01T21:30:00Z")),ms("2026-07-01T20:58:00Z"));
});

test("feedState: a report from the last scheduled copy is fresh for the whole gap",()=>{
  const last="2026-12-01T21:56:00Z"; // Air pushed 2 min before the 1:58 PM copy
  for(const now of ["2026-12-01T22:00:00Z","2026-12-01T23:10:00Z","2026-12-01T23:57:00Z"])
    assert.equal(M.feedState(last,ms(now),COPY).state,"fresh",now);
});
test("feedState: the next run gets a grace period, then a missing report is silent",()=>{
  const last="2026-12-01T19:56:00Z"; // from the 11:58 AM copy; the 1:58 PM copy never landed
  assert.equal(M.feedState(last,ms("2026-12-01T22:10:00Z"),COPY).state,"fresh");
  assert.equal(M.feedState(last,ms("2026-12-01T22:40:00Z"),COPY).state,"silent");
});
test("feedState: evenings and nights do not alarm when the last copy of the day landed",()=>{
  const last="2026-12-01T23:57:00Z";
  assert.equal(M.feedState(last,ms("2026-12-02T05:00:00Z"),COPY).state,"fresh");
  assert.equal(M.feedState(last,ms("2026-12-02T11:50:00Z"),COPY).state,"fresh");
  // after the 3:58 AM copy plus grace, yesterday's report is stale
  assert.equal(M.feedState(last,ms("2026-12-02T12:40:00Z"),COPY).state,"silent");
});
test("feedState: no report, a bad date or an unreadable schedule",()=>{
  assert.equal(M.feedState("",ms("2026-12-01T22:00:00Z"),COPY).state,"silent");
  assert.equal(M.feedState("not a date",ms("2026-12-01T22:00:00Z"),COPY).state,"silent");
  assert.equal(M.feedState("2026-12-01T21:00:00Z",ms("2026-12-01T22:00:00Z"),"garbage").state,"fresh");
  assert.equal(M.feedState("2026-12-01T10:00:00Z",ms("2026-12-01T22:00:00Z"),"garbage").state,"silent");
  // a report stamped in the future (clock skew) is fresh, not an error
  assert.equal(M.feedState("2026-12-01T22:05:00Z",ms("2026-12-01T22:00:00Z"),COPY).state,"fresh");
});

const AM="CRON_TZ=America/Los_Angeles 47 5 * * *",TZ="America/Los_Angeles";
test("briefState: confirmed needs the doc; a late brief is failed, not pending",()=>{
  assert.equal(M.briefState(true,AM,ms("2026-12-01T14:00:00Z"),"2026-12-01",TZ),"confirmed");
  assert.equal(M.briefState(false,AM,ms("2026-12-01T12:00:00Z"),"2026-12-01",TZ),"pending");  // 4 AM, not due yet
  assert.equal(M.briefState(false,AM,ms("2026-12-01T14:00:00Z"),"2026-12-01",TZ),"pending");  // 6:00 AM, 13 min after
  assert.equal(M.briefState(false,AM,ms("2026-12-01T14:30:00Z"),"2026-12-01",TZ),"failed");   // 6:30 AM
  assert.equal(M.briefState(false,"garbage",ms("2026-12-01T14:30:00Z"),"2026-12-01",TZ),"unknown");
});

test("isoWeek and deskCurrent: only this week and later count as waiting",()=>{
  assert.equal(M.isoWeek("2026-12-01"),"2026-W49");
  assert.equal(M.isoWeek("2026-11-29"),"2026-W48");
  assert.equal(M.isoWeek("2027-01-01"),"2026-W53");
  assert.equal(M.isoWeek("2027-01-04"),"2027-W01");
  assert.equal(M.deskCurrent("2026-W48","2026-12-01"),false);
  assert.equal(M.deskCurrent("2026-W49","2026-12-01"),true);
  assert.equal(M.deskCurrent("2026-W50","2026-12-01"),true);
  assert.equal(M.deskCurrent("vf-some-video","2026-12-01"),true); // not a week id: no opinion, keep counting
});

test("isArchived: old dated one-offs leave the list; Chuy, ASAP and undated stay",()=>{
  const t=(o)=>({kind:"oneoff",done:false,...o}),day="2026-12-01";
  assert.equal(M.isArchived(t({due:"2026-11-22"}),day,7),true);
  assert.equal(M.isArchived(t({due:"2026-11-24"}),day,7),false); // exactly 7 days
  assert.equal(M.isArchived(t({due:"2026-11-10",assignedBy:"chuy"}),day,7),false);
  assert.equal(M.isArchived(t({due:"2026-11-10",asap:true}),day,7),false);
  assert.equal(M.isArchived(t({}),day,7),false);
  assert.equal(M.isArchived(t({due:"2026-11-10",done:true}),day,7),false);
  assert.equal(M.isArchived({kind:"recurring",due:"2026-11-10"},day,7),false);
  assert.equal(M.isArchived(t({due:"2026-11-10",snooze:"2026-12-05"}),day,7),false); // Matt moved it himself
});

test("collectPages follows cursors and reports an incomplete read",async()=>{
  const pages={"":{data:[1,2],has_more:true,next_cursor:"a"},a:{data:[3],has_more:true,next_cursor:"b"},b:{data:[4],has_more:false}};
  const r=await M.collectPages(c=>Promise.resolve(pages[c||""]),10);
  assert.deepEqual(r,{items:[1,2,3,4],complete:true});
  const cut=await M.collectPages(c=>Promise.resolve(pages[c||""]),2);
  assert.deepEqual(cut,{items:[1,2,3],complete:false});
  const broke=await M.collectPages(c=>c?Promise.reject(new Error("x")):Promise.resolve(pages[""]),10);
  assert.deepEqual(broke,{items:[1,2],complete:false});
  const first={data:[9],has_more:true,next_cursor:"b"};
  const seeded=await M.collectPages(c=>Promise.resolve(pages[c||""]),10,first);
  assert.deepEqual(seeded,{items:[9,4],complete:true});
  // a server that keeps handing back the same cursor must not loop forever
  const loop=await M.collectPages(()=>Promise.resolve({data:[1],has_more:true,next_cursor:"same"}),50);
  assert.equal(loop.complete,false);assert.ok(loop.items.length<=3);
});

test("postingSummary: sent, queued, failed and late posts for one day",()=>{
  const now=ms("2026-12-01T20:00:00Z"),day="2026-12-01";
  const p=(channel,status,dueAt,d)=>({channel,status,dueAt,day:d||day});
  let s=M.postingSummary([p("instagram","sent","2026-12-01T14:00:00Z"),p("tiktok","sent","2026-12-01T15:00:00Z"),p("tiktok","scheduled","2026-12-01T23:00:00Z"),p("youtube","sent","2026-11-30T15:00:00Z","2026-11-30")],day,now);
  assert.equal(s.word,"pending");assert.equal(s.total,3);assert.equal(s.sent,2);assert.equal(s.next,"2026-12-01T23:00:00Z");
  s=M.postingSummary([p("instagram","sent","2026-12-01T14:00:00Z")],day,now);
  assert.equal(s.word,"confirmed");
  s=M.postingSummary([p("instagram","sent","2026-12-01T14:00:00Z"),p("tiktok","error","2026-12-01T15:00:00Z")],day,now);
  assert.equal(s.word,"failed");assert.equal(s.failed,1);
  // still "scheduled" 16 minutes after its time: it did not go out
  s=M.postingSummary([p("tiktok","scheduled","2026-12-01T19:44:00Z")],day,now);
  assert.equal(s.word,"failed");assert.equal(s.late,1);
  s=M.postingSummary([p("tiktok","scheduled","2026-12-01T19:50:00Z")],day,now);
  assert.equal(s.word,"pending");
  s=M.postingSummary([],day,now);
  assert.equal(s.word,"unknown");assert.equal(s.total,0);
  s=M.postingSummary(null,day,now);assert.equal(s.word,"unknown");
});

test("boardSummary counts the words",()=>{
  assert.deepEqual(M.boardSummary(["confirmed","confirmed"]),{failed:0,unknown:0,pending:0,confirmed:2,word:"confirmed"});
  assert.equal(M.boardSummary(["confirmed","pending","unknown"]).word,"unknown");
  assert.equal(M.boardSummary(["confirmed","pending"]).word,"pending");
  assert.equal(M.boardSummary(["unknown","failed"]).word,"failed");
  assert.equal(M.boardSummary([]).word,"unknown");
});

test("closeTime: early closes end the session at 1 PM ET",()=>{
  const early={"2026-12-24":"13:00"};
  assert.equal(M.closeTime("2026-12-24",early),"13:00");
  assert.equal(M.closeTime("2026-12-23",early),"16:00");
  assert.equal(M.closeTime("2026-12-23",null),"16:00");
});
