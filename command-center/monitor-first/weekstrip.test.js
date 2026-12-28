// Rules for the "This week" posting strip on Today: one cell per day, per channel, against that day's target.
const test = require('node:test'), assert = require('node:assert');
const M = require('./monitor.js');
const T = { instagram: [4, 5, 5, 5, 5, 5, 4], youtube: [2, 2, 2, 2, 2, 2, 2] }; // Sun..Sat
const NOW = Date.parse('2026-12-29T19:00:00Z'); // Tue Dec 29, 11 AM PT
const p = (day, channel, status, dueAt) => ({ day, channel, status, dueAt: dueAt || day + 'T16:00:00Z' });

test('a past day whose sent posts meet every target is confirmed', () => {
  const posts = [...Array(5)].map(() => p('2026-12-28', 'instagram', 'sent')).concat([p('2026-12-28', 'youtube', 'sent'), p('2026-12-28', 'youtube', 'sent')]);
  const d = M.weekDay(posts, '2026-12-28', T, NOW, '2026-12-29');
  assert.equal(d.word, 'confirmed');
  assert.deepEqual(d.byCh.instagram, { sent: 5, queued: 0, failed: 0, target: 5, gap: 0 });
});

test('a past day short of its target is failed, even with no errors', () => {
  const posts = [p('2026-12-28', 'instagram', 'sent'), p('2026-12-28', 'youtube', 'sent'), p('2026-12-28', 'youtube', 'sent')];
  const d = M.weekDay(posts, '2026-12-28', T, NOW, '2026-12-29');
  assert.equal(d.word, 'failed');
  assert.equal(d.byCh.instagram.gap, 4);
});

test('an error post makes the day failed', () => {
  const posts = [p('2026-12-30', 'youtube', 'error')];
  assert.equal(M.weekDay(posts, '2026-12-30', T, NOW, '2026-12-29').word, 'failed');
});

test('a scheduled post past its time by more than 15 minutes counts as failed', () => {
  const posts = [p('2026-12-29', 'instagram', 'scheduled', '2026-12-29T14:00:00Z')];
  const d = M.weekDay(posts, '2026-12-29', T, NOW, '2026-12-29');
  assert.equal(d.byCh.instagram.failed, 1);
  assert.equal(d.word, 'failed');
});

test('a future day fully queued is pending with no gap', () => {
  const posts = [...Array(5)].map(() => p('2026-12-31', 'instagram', 'scheduled')).concat([p('2026-12-31', 'youtube', 'scheduled'), p('2026-12-31', 'youtube', 'scheduled')]);
  const d = M.weekDay(posts, '2026-12-31', T, NOW, '2026-12-29');
  assert.equal(d.word, 'pending');
  assert.equal(d.gap, 0);
});

test('a future day short of posts stays pending and reports the gap', () => {
  const posts = [p('2026-12-31', 'instagram', 'scheduled'), p('2026-12-31', 'youtube', 'scheduled')];
  const d = M.weekDay(posts, '2026-12-31', T, NOW, '2026-12-29');
  assert.equal(d.word, 'pending');
  assert.equal(d.gap, 5);
});

test('channels with no target are ignored, posts on other days do not count', () => {
  const posts = [p('2026-12-31', 'tiktok', 'scheduled'), p('2027-01-01', 'instagram', 'scheduled')];
  const d = M.weekDay(posts, '2026-12-31', T, NOW, '2026-12-29');
  assert.equal(d.byCh.tiktok, undefined);
  assert.equal(d.byCh.instagram.queued, 0);
});

test('no Buffer data at all reads unknown', () => {
  assert.equal(M.weekDay(null, '2026-12-31', T, NOW, '2026-12-29').word, 'unknown');
});
