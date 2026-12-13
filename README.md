# Tideline — a token launch radar
[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
![The board](screenshots/1-board.png)
[OnRe detail, with the formula, the trial and the seven steps](screenshots/2-detail.png) ·
[RWA filtered at a 5% pool, with Net and Covers](screenshots/3-filtered.png) ·
[Model checks, with the family fold open](screenshots/4-audit.png)

Tideline ranks protocols that record no token by a **conditional value**: what a launch of
that protocol would be worth if the snapshot record held and a token carved that value out.
It is not a forecast of timing, and nothing here promises a token, a reward or a return. A
missing marker is not proof that a protocol has no token.

## Run it

```
node main.ts --input path/to/snapshot.json --output out                   # board, page data, dossier
node main.ts --input path/to/snapshot.json --output out --preview         # skip the dossier
node tools/sample.ts --input path/to/snapshot.json [--out sample.json]    # the ten-row sample
python tools/capture.py --input path/to/snapshot.json --out screenshots   # four screenshots
```

Node 22 runs the build. Open `out/dashboard/index.html` from disk; the page loads `../data.js`
and never reaches the network. Re-taking the screenshots needs Python, Playwright and a local
Chromium or Edge. The money figures come from the assumptions on the page and can be edited.
The data here is the sealed snapshot with `as_of` 2026-11-14, and the page header shows that date;
rebuild against another snapshot and the header changes with it.

## The board

758 records become **207 ranked**, **416 marked** and **135 set aside**. The watchlist stays
whole at 40 rows; the other 167 come from the shape screen. `classify()` in `lib/model.ts`
keeps a row when it records no token, its name and category carry no wrapped, staked, bridge or
exchange marker, and it is the newest token-free line of its family.

Values come from `fitModel()` in `lib/refit.ts`: y = ln(cap / 1e7) − ln G − ln M is fitted by
Huber ridge on a standardised size term, ln(TVL / 1e8) − 0.5 ln(1 + TVL / 5e7), the
standardised ln(1 + distinct chain count) and a category column at penalty 10; 20 solves under a Huber threshold
of ln 3. G = sqrt(1 + clip(7d, −50, 50) / 100) and M = clip(((180 + days) / 545)^0.2, 0.8, 1.2),
1 when the input is missing, multiply the result back once, and the value is rounded once.
G and M were chosen by comparison on this snapshot, so they are exploratory. 120 resamples
give the rank band; that band is fit stability, not a chance of a launch.

The training set starts from the pinned records with a positive cap and TVL: 90 rows after the
shape screen, then a row whose symbol repeats a larger-TVL record elsewhere in the snapshot is
dropped from training only, leaving 86. A dated start is not a requirement.

## The checks

Two held-out groupings compare V7 and V8 on the same rows, each fitted on its own side. The
error is exp(median |ln(predicted / actual)|): the typical multiple by which a prediction
misses, so lower is better. P80 reports the tail, and order hits count same-fold pairs whose
actual caps differ and whose predicted order is kept.

| Group | Rows | V7 median | V8 median | V7 P80 | V8 P80 | V8 within 3× | V8 order hits |
|---|---|---|---|---|---|---|---|
| Family | 90 | 2.897× | 2.809× | 13.518× | 11.667× | 49 | 508/794 |
| Newer | 34 | 2.660× | 2.649× | 16.698× | 13.615× | 18 | 108/178 |

Family folds keep every naming family on one side. The newer blocks are cut only on tracking
dates, so prices come from the same snapshot, and each block is trained on earlier dated
records of other families. Node makes these per-fold predictions; the browser does not train a
fold. It rebuilds the board, the resamples and the sensitivity from the snapshot, and recomputes
these summaries from the per-row predictions passed to it, reporting a failure if a row
disagrees. These are same-snapshot groupings, not a backtest, and they do not predict a launch.

## Paper trials

A detail opens with the formula, the comparable rows it leans on, and what removing one
training row does to it. The plan is seven read-only steps with a date, simulated operations
and fees, minutes and a stop rule: real spend is **$0**, and the simulated fee is a paper
cost. The trial uses $1,500 of paper capital for 30 days at 5% a year, study time at $60 an
hour and a $10 fee budget, summed to that row's break-even.

For Axis the plan is 115 minutes: $115.00 of time, $6.16 of carry and $10.00 of fees, a
break-even of $131.16. The row pauses by default; with the 1:1 proxy switched on, at a 1% pool
and 25% of TVL, the conditional value is $17,033,633 at rank 24 and the paper gross is $14.57, the net
−$116.59, and with no reward −$131.16. Doubling its recorded TVL moves the value to $21,905,706
at rank 12 and the net to −$121.79, as the paper share shrinks. The trial pauses for an identity review, for a recorded unit without
a denominator, and for a proxy that was never enabled.

## Reproducing the screenshots

```
python tools/capture.py --input path/to/snapshot.json --out screenshots
```

The script builds `main.ts --preview` into a temporary directory of its own, opens it in a
local Chromium or Edge with Playwright at 1440×960 with device scale 1, and records real
clicks: the board, OnRe's detail, RWA at a 5% pool and the model page with its first fold
open. It fails on any page error, console error, network request, failed check, sideways
overflow or missing element, and it never edits the page, injects a style or touches a pixel.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, factors, folds, held-out audit rows
lib/plans.ts         seven-step plans and the paper budget
dashboard/index.html page shell
dashboard/app.css    styles
dashboard/app.js     board, filters, linked scenario
dashboard/views.js   detail, model, records and scenario pages
dashboard/replay.js  the model again, in the browser
dashboard/marker.js  identity screen audit
tools/sample.ts      the ten-row sample
tools/capture.py     the four offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```

## Provenance

The native DSH session wrote the source and this script. Codex studied the model and the
starter outside the repository, proposed the specifications, reviewed the results and runs the
screenshots; none of its prototype code entered this repository.

## Licence

MIT.
