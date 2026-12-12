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
node main.ts --input path/to/snapshot.json --output out                   # board, Dossier, screenshots
node main.ts --input path/to/snapshot.json --output out --preview         # skip dossier
node tools/sample.ts --input path/to/snapshot.json [--out sample.json]    # the ten-row sample
python tools/capture.py --input path/to/snapshot.json --out screenshots   # three screenshots
```

Node v22.23.5 runs the TypeScript directly; there are no dependencies. The page is plain
`file://` HTML and reads `../data.js` relative to `dashboard/index.html`, so it works with
no network. `capture.py` needs Python Playwright and a locally installed Chromium or Edge.

## Read the board

The header counts the snapshot in full: **207 pre-token candidates** (no token recorded),
**40/40** of the watchlist, **+167 extended** candidates, **416 recorded** (a gecko id or
symbol is present, which does not by itself prove the token trades), **135 other
exclusions**, and **758** protocols. Clicking a count applies the matching filter or tab.

Every ranked row carries its rank, TVL, 7-day change, tracked days, implied value, a
research label and its evidence: same-category peers, their TVL and market cap, the rank
band over 120 resampled refits, and a seven-step read-only plan with minutes, a stop rule
and a paper cost. Sort any column, press Enter on a row, and return to the board with
the same filter, sort and scroll position.

Exclusions are listed, searchable and stay in two tables: **Token records** (416 rows) and
**Other exclusions** (135: bridges, wrapped and staked lines, exchanges, older versions).

## The model

```
value = 10^7 * exp(base) * G * M
base  = intercept + b_size*z(ln(TVL/1e8)) + b_chains*z(ln(1+chains)) + b_category
target: y = ln(mcap/1e7) - ln G - ln M      (G and M are multiplied back once)
G     = sqrt(1 + clip(7d, -50, 50)/100)     bounds 0.7071 .. 1.2247
M     = clip(((180 + days)/545)^0.2, 0.8, 1.2)   days is listed-tracking age
```

`base` is a ridge fit (`diag(0,3,3,5,...)`) with 20 weighted passes, the first unweighted
and the rest Huber at 3x. A missing 7-day change or tracking start contributes exactly 1
and is flagged, so nothing is invented. 128 priced comparables give 90 training rows
(seven excluded classes removed); the board's point estimate is one fit on all 90, and
the 120 seeded refits describe rank stability, not a probability of launching.

| Held out | Targets | V1 | V2 (G=M=1) | V3 live |
|---|---|---|---|---|
| Leave one out | 90 | 4.1558x | 3.214x | **3.2075x** |
| Whole family (5 folds) | 90 | 3.8038x | **2.8905x** | 2.897x |
| Newer tracked cohort | 26 | 3.6795x | 2.6757x | **2.6354x** |

All three columns are scored on the same targets: exp(median |ln(predicted/actual)|), lower
is better. Each fold removes the held
group from the full library first and scores both models on the same targets. V3 wins two
folds and loses the family fold to V2. The factor choice is **exploratory**: the settings
and thresholds were chosen while looking at these same fold results on one snapshot, so they
are not an independent blind test and the folds do not measure forward accuracy.

## The sample and the worksheet

`tools/sample.ts` prints eight ranked rows plus two exclusion controls (`wbtc`, a bridge;
`aave-v3`, `snapshot records symbol='AAVE' but reports no market cap`), with each row's
raw fields, factors, rank band, comparables and decision. Running it on the current
snapshot gives, for Axis: rank **#26**, value **$16,825,941**, 7 same-category peers,
G 1.0116, M 0.8664, decision **OBSERVE**, seven steps of **10+15+25+10+25+20+10 = 115
minutes** and a break-even of **$131.16** ($115.00 study + $6.16 carry + $10.00 fees).
The paper budget lets you change capital, days, carry, fees and rate; it never touches the
plan or the board.

## Limits

One frozen snapshot; folds reuse it, so they measure fit, not future accuracy. Peer counts
below three make the rank structural, which is why those rows ask for TRACE. No step
transfers, signs, trades or pays anything.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, G and M, folds, resampling
lib/plans.ts         per-category seven-step plans and the paper budget
dashboard/           index.html, app.css, app.js
tools/sample.ts      the ten-row sample
tools/capture.py     the three offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```

## Licence

MIT.