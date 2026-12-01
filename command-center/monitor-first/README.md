# Command Center: monitor-first Today + 13 fixes (draft)

Draft rebuild of the QG Command Center page. Nothing here is live. The live page is only changed after Matt says go.

Design and the 13 audited bugs: "QG Command Center audit: findings and fix plan" (Claude Doc, option B approved 2026-12-01).

## What changes
- Today opens on one status board: Brief, Posting, Chart clips, Studios, Recap Mac, Tasks. Each row carries one word (confirmed, pending, failed, unknown) and folds open to its full card.
- "Needs you" lists failed rows first, then open one-off tasks. Daily tasks an automation already does moved to Automations ("Done by an automation") and show that automation's own evidence.
- Dated one-offs more than 7 days past due leave the list into MORE > Archive (page-side only, nothing is deleted or written).
- Tabs go from 7 to 5. Week builder and Content queue stay reachable from MORE.
- Fixes: feed freshness follows the copy schedule (no false "silent" alarms), scheduled tasks read every page, clip tracker history and planned YouTube skips, clip card holds until 9:30 AM ET, readable schedules, past Publishing Desk weeks ignored, real brief times, redraws keep open sections and typed text, early closes, reload banner.

## Files
- `monitor.js` / `monitor.test.js`: pure status rules and their tests.
- `board.js`, `board.css`: the Today board, Needs you, archive.
- `patch.py`: builds the draft from a copy of the live page. Every edit must match exactly once or the build stops.
- `shoot.js`: loads the draft against a fixture of real data behind a fake `window.claude`, checks it and takes screenshots.
- `../chart-clips/cc-top/clipstatus.js`, `cliptracker.js`: same clip rules as the page.

## Build and test
    node --test command-center/monitor-first/monitor.test.js
    node --test command-center/chart-clips/cc-top/clipstatus.test.js command-center/chart-clips/cc-top/cliptracker.test.js
    python3 command-center/monitor-first/patch.py <live.html> <draft.html>
    node command-center/monitor-first/shoot.js <draft.html> <fixture.json> <outDir> [nowIso] [tag]

## Go-live (needs Matt's OK)
1. Snapshot the live page, rebuild the draft from that exact version, publish to the same artifact with capabilities left unchanged.
2. Optional data: `settings/monitor` (holidays, early closes, which daily tasks an automation covers), remove the stale "Black Friday Lab" tool link.
3. Follow-up in qg-command: brief.py's to-do count should use the same archive and covered rules.
