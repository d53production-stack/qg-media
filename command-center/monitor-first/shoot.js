// Loads the built draft against a fixture of real data (database docs, Buffer posts, scheduled tasks) behind a fake window.claude,
// prints what the board says, checks redraw behaviour and takes screenshots. Nothing here talks to the live Command Center.
// Usage: node shoot.js <draft.html> <fixture.json> <outDir> [nowIso] [tag]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [,, page_, fixture, outDir, nowIso, tag_] = process.argv;
const F = JSON.parse(fs.readFileSync(fixture, 'utf8'));
const NOW = nowIso || F.readAt, TAG = tag_ || 'now';

function shim(F) {
  const DB = F.db, subs = [];
  const get = p => { const [c, id] = [p.slice(0, p.indexOf('/')), p.slice(p.indexOf('/') + 1)]; return (DB[c] || {})[id] };
  const docSnap = (p) => { const d = get(p); return { exists: !!d, id: p.split('/').pop(), data: () => d } };
  const collSnap = (name, f) => ({ docs: Object.entries(DB[name] || {}).filter(([, d]) => !f || f(d)).map(([id, d]) => ({ id, data: () => d })) });
  const fire = () => { for (const s of subs) s() };
  const write = (p, data, merge) => { const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1); DB[c] = DB[c] || {}; if (data === null) delete DB[c][id]; else DB[c][id] = merge ? { ...(DB[c][id] || {}), ...data } : data; (window.__writes = window.__writes || []).push(p); setTimeout(fire, 0) };
  const docRef = p => ({ onSnapshot: cb => { const f = () => cb(docSnap(p)); subs.push(f); setTimeout(f, 0); return () => {} }, get: async () => docSnap(p), set: async d => write(p, d), update: async d => write(p, d, true), delete: async () => write(p, null) });
  const coll = (name, f) => ({
    onSnapshot: cb => { const g = () => cb(collSnap(name, f)); subs.push(g); setTimeout(g, 0); return () => {} },
    where: (k, op, v) => coll(name, d => (!f || f(d)) && (op === '>=' ? d[k] >= v : op === '==' ? d[k] === v : true)),
    orderBy: () => coll(name, f), limit: () => coll(name, f), doc: id => docRef(name + '/' + id)
  });
  const db = { collection: n => coll(n), doc: docRef };
  const calls = window.__calls = [];
  const answer = (server, tool, inp) => {
    calls.push(tool + ':' + (inp.after || inp.cursor || ''));
    if (window.__mcpFail) throw { code: 'tool_error' };
    if (tool === 'list_posts') { const i = inp.after ? F.buffer.findIndex(p => p.pageInfo.endCursor === inp.after) + 1 : 0; return { payload: { posts: F.buffer[i] || { edges: [], pageInfo: {} } }, cache: { storedAt: Date.now() } } }
    if (tool === 'list_triggers') return { payload: F.triggers[inp.cursor || ''] || { data: [], has_more: false }, cache: { storedAt: Date.now() } };
    return { payload: {} };
  };
  const mcp = {
    watchTool: (s, t, inp, h) => { setTimeout(() => { try { h({ type: 'data', result: answer(s, t, inp) }) } catch (e) { h({ type: 'error', error: e }) } }, 0); return () => {} },
    callTool: async (s, t, inp) => answer(s, t, inp), invalidate: async () => {}, listTools: async () => []
  };
  const user = { can: async () => true, isOwner: () => true, canEdit: () => true, id: async () => 'u_test' };
  window.claude = { use: async n => n === 'db' ? db : n === 'mcp' ? mcp : n === 'user' ? user : null };
}

(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync(outDir, { recursive: true });
  const file = 'file://' + path.resolve(page_);
  let bad = 0;
  for (const [w, h, dev] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: 'dark' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) });
    await page.clock.setFixedTime(new Date(NOW));
    await page.addInitScript(shim, F);
    await page.goto(file, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const dump = await page.evaluate(() => ({
      sum: (document.getElementById('sumline') || {}).innerText,
      rows: [...document.querySelectorAll('#board .brd')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
      needs: [...document.querySelectorAll('#today .nrow,#today li.row')].map(r => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 110)),
      nav: [...document.querySelectorAll('.navb')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
      banner: (document.getElementById('banner') || {}).innerText || '',
      calls: window.__calls, writes: window.__writes || []
    }));
    if (dev === 'desktop') console.log(JSON.stringify(dump, null, 1));
    if (dump.writes.length) { bad++; console.log('FAIL: page wrote on load', dump.writes) }
    await page.screenshot({ path: `${outDir}/today-${dev}-${TAG}.png`, fullPage: true });
    // open every board card: each must fold out, and stay open across a redraw
    const cards = await page.locator(`#board .brd[data-act="bcard"]`).count(); console.log(dev, "open by default", await page.locator(`#board .brd[aria-expanded="true"]`).evaluateAll(a => a.map(b => b.dataset.card)));
    for (let i = 0; i < cards; i++) { const b = page.locator(`#board .brd[data-act="bcard"]`).nth(i); if (await b.getAttribute("aria-expanded") !== "true") await b.click() }
    await page.waitForTimeout(300);
    const openN = await page.locator('#board .brd[aria-expanded="true"]').count();
    await page.evaluate(() => { const d = document.querySelector('#today details'); if (d) d.open = true; const i = document.querySelector('#quick,#today input[type=text],input[type=text]'); if (i) { i.value = 'half typed'; i.dataset.probe = '1' } });
    await page.evaluate(() => window.dispatchEvent(new Event('hashchange')));
    await page.clock.setFixedTime(new Date(Date.parse(NOW) + 61e3)); await page.waitForTimeout(1200);
    const after = await page.evaluate(() => ({ open: document.querySelectorAll('#board .brd[aria-expanded="true"]').length, det: !!(document.querySelector('#today details') || {}).open, typed: (document.querySelector('[data-probe]') || {}).value }));
    console.log(dev, 'cards', cards, 'opened', openN, 'after redraw', JSON.stringify(after));
    if (openN !== cards || after.open !== cards) { bad++; console.log('FAIL: cards did not stay open') }
    await page.screenshot({ path: `${outDir}/today-open-${dev}-${TAG}.png`, fullPage: true });
    for (const tab of ['automations', 'calendar', 'projects', 'analytics']) {
      await page.locator(`${dev === 'phone' ? '.tabb' : '.navb'}[data-tab="${tab}"]`).click(); await page.waitForTimeout(700);
      await page.screenshot({ path: `${outDir}/${tab}-${dev}-${TAG}.png`, fullPage: true });
    }
    const sched = await page.evaluate(() => document.querySelectorAll('#automations .srow, #automations [data-trig], #automations .sched .row').length);
    const autoText = await page.evaluate(() => (document.querySelector('.view:not([hidden])') || document.body).innerText);
    console.log(dev, 'overflow-x', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), 'raw cron on page', /CRON_TZ|\d+ \d+(-\d+)?(\/\d+)? \* \* /.test(autoText), 'sched rows', sched);
    console.log(dev, errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors');
    if (errors.length) bad++;
    await ctx.close();
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
