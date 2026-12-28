# Dec 28 refresh of the Today page (draft, waiting on Matt's OK)

Builds on the Dec 1 monitor-first draft, rebuilt on live version 1796192546-3d24 (patch.py applied cleanly, 63 edits).

New on Today:
- **Posts this week**: Mon..Sun columns, Instagram and YouTube posts in Buffer (sent + queued) against each day's goal. Goals live in `settings/monitor.weekTargets` (default IG 4/5/5/5/5/5/4 Sun..Sat, YT 2). Rules: `Monitor.weekDay` in monitor.js, tests in weekstrip.test.js.
- **Coming up · next 7 days**: dated one-offs ahead of their day.
- Needs you sorts by a task's `order` inside each rank.

`task-plan.json` is the proposed to-do change (remove / deactivate / patch / add). Nothing is applied to the live database until Matt says go; back up the tasks collection and the live page first.

Preview artifact (snapshot data, nothing saves): https://claude.ai/artifact/SY8TaLeLsUBBCDsLsntY5w
Review list: https://claude.ai/artifact/4LWfZRi7ZEFziahoTvB7Td
