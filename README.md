# Tideline — a token launch radar
[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
![The board](screenshots/1-board.png)
[Axis detail, with the what-if sandbox and the seven-step plan](screenshots/2-detail.png) ·
[Basis Trading filtered, with the group comparison panel](screenshots/3-filtered.png)
An offline dashboard for the make.fun `token-radar-01` bounty. It ranks protocols that
record no token by a **conditional value**: what a token would be worth if the snapshot
record held and a launch carved that value out. It is not a forecast of launch timing,
and nothing here promises a token, a reward or a return.
## Run it
```
node main.ts --input path/to/snapshot.json --output out                   # board, dossier, screenshots
node main.ts --input path/to/snapshot.json --output out --preview         # skip dossier
node tools/sample.ts --input path/to/snapshot.json [--out sample.json]    # the ten-row sample
python tools/capture.py --input path/to/snapshot.json --out screenshots   # three screenshots
```
Building needs only Node v22.23.5 (no dependencies); the page is plain `file://` HTML reading
`../data.js` from `dashboard/index.html`. The screenshots additionally need Python Playwright
and a local Edge or Chromium.
## What the browser recomputes
`data.js` carries the input snapshot as inert data. On load, `dashboard/replay.js` rebuilds
the priced library, the 90 training rows and the 20-pass Huber ridge from those raw rows, then
reprices all 207 candidates and checks them against the board (values, ranks, 40/40 watchlist).
The five family folds are refitted with the report's bucket labels. Leave-one-out, the newer
cohort and the 120 resampled refits come from the build, not the page. The mast strip shows
the result and turns red on any mismatch.
Values are conditional: market cap if a token existed. Tracked age is listed-tracking age, and
a recorded token marker does not prove the token trades. Nothing here predicts a reward.
## Try it
1. Filter category **Basis Trading**; the right panel switches to the rank-interval chart.
2. Click the **Axis dot** in that chart: the selection panel shows **#26** and **$16,825,941**.
3. In *If a comparable vanishes*, choose **solstice**. The refit without it gives $19,822,063
   at #21; Axis's rank moves in 21 of the 90 single-row deletions. **Largest single deletion**
   is the row chosen by the largest |ln(after/before)|.
4. Press **Open** in the selection panel to read the deletion evidence and the seven steps.
3. Axis re-reads on **2026-11-18**, derived from the frozen 2026-11-14 snapshot at 90 tracked
   days. The plan runs seven read-only steps with Day +7 and +30 checks, minutes as estimates
   and a paper budget; nothing is paid or signed.
The formula is `value = 10^7 · exp(base) · G · M`; break-even is study time plus carry and
fees on paper capital, compared with any net amount only to state a cost line.
## Limits
One snapshot, reused by every fold, so the numbers measure fit, not future accuracy. Fewer
than three comparable peers makes a rank structural. On the holdout set, 46 of 90 rows fall
within 3×, 51 of 90 beat the legacy error, and the top-ten overlap between actual and replayed
market caps is 2 of 10. The family fold is close to the no-factor fit, and settings were
compared on this snapshot, so the choice is exploratory.
## Layout
```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, G and M, folds, held-out audit rows
lib/plans.ts         per-category seven-step plans and the paper budget
dashboard/index.html page shell
dashboard/app.css    styles
dashboard/app.js     board, panel and detail rendering
dashboard/replay.js  in-browser refit from the snapshot
tools/sample.ts      the ten-row sample
tools/capture.py     the three offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```
## Licence
MIT.
