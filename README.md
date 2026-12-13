# Tideline — a token launch radar
[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
![The board](screenshots/1-board.png)
[Axis detail, with the what-if sandbox and the seven-step plan](screenshots/2-detail.png) ·
[Basis Trading filtered, with the group comparison panel](screenshots/3-filtered.png) ·
[Model tests, with the dated fold open](screenshots/4-audit.png)

An offline dashboard for the make.fun `token-radar-01` bounty. It ranks protocols that
record no token by a **conditional value**: what a token would be worth if the snapshot
record held and a launch carved that value out. It is not a forecast of launch timing,
and nothing here promises a token, a reward or a return.
## Run it

After running the first command, open `out/dashboard/index.html` in a browser. Keep `out/data.js` in place. No server is required.

```
node main.ts --input path/to/snapshot.json --output out                   # board, dossier, page data
node main.ts --input path/to/snapshot.json --output out --preview         # skip the dossier
node tools/sample.ts --input path/to/snapshot.json [--out sample.json]    # the ten-row sample
python tools/capture.py --input path/to/snapshot.json --out screenshots   # four screenshots
```

The build needs Node.js 22.18 or later (tested locally with 22.23.5) and nothing else. The page is plain `file://` HTML that loads
`../data.js`, so it never reaches the network. Re-taking the screenshots needs Python Playwright
with `sync_playwright` and a local Chromium or Edge; the script opens the build at 1440x960 with
device scale 1, records no DOM changes, and writes 1-board, 2-detail, 3-filtered and 4-audit.

## The board

The snapshot holds 758 protocols: **207 candidates**, **416 marked** and **135 set aside**. 128
of the marked rows carry a positive market cap and 288 do not. A marker is what the snapshot
records; an empty marker does not prove a protocol has no token.

Each row shows its rank, name with chain and category beneath, TVL, 7-day change, tracked days,
the conditional cap, the number of same-category comparable rows and the P10-P90 band across 120
resampled refits. Columns sort on click. A star marks a watchlist row; an orange `!` marks a row
with an identity review flag. The guard filter has three states: all rows, rows with the flag,
and rows without it. Search, category, chain, list and decision narrow the same table, and Export
writes the filtered rows as JSON.

The right card plots TVL against the conditional cap in log scale, with a dashed parity line;
points are teal, the selected point turns orange, and clicking one selects the row. With filters
on, it switches to rank bands. Selecting a row shows its rank, comparable count, band, the reason
for its decision, its identity flag, and what removing one comparable would do to its value and
rank.

## Identity review

25 candidates carry a review flag: 18 from the row's own name or category (a chain, a stablecoin
or wrapper shape, a staking route, a BTC derivative) and 7 where the slug's first segment, at
least three characters, matches a marked row, for example `mezo-earn` next to `mezo-bridge`, or
`gmx-solana` next to `gmx-evm`. The shared word is a lead for a human check, not evidence that
an asset already has a token. All 182 rows without a flag stay on the board, and that board still
holds all 40 watchlist rows.

## The cap model

```
cap = round(1e7 * exp(base) * G * M)
G   = sqrt(1 + clip(7d, -50, 50) / 100)
M   = clip(((180 + tracked days) / 545) ^ 0.2, 0.8, 1.2)
```

The fit works on `y = ln(cap / 1e7) - ln G - ln M`, with `base = intercept + c1 * z(ln(TVL / 1e8)) + c2 * z(ln(1 + chain count)) + category term`, 20 solves under a Huber threshold of `ln 3`, a ridge penalty `diag(0, 3, 3, 5, ...)`, and one final `round` when the factors are multiplied back. G and M were chosen by comparison on this same snapshot, so they are exploratory, not fitted parameters; a missing input makes the factor 1. The training set starts from the marked rows with a positive cap **and a positive TVL**, ranks
them by TVL, deduplicates by Gecko id or symbol and drops seven classes exactly: Bridge, Canonical
Bridge, Cross Chain Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX. 128 rows
become **90**. A dated start is not a requirement.

Error is the factor `exp(median(abs(log(predicted / observed))))`, lower is better. The TVL-only baseline is each row's TVL times the training median cap per TVL. Family folds: 2.897 against 4.712; dated blocks: 2.660 against 4.617. The ordering test compares pairs held out in the
same fold. Only protocol pairs with different actual caps count, and a tie in the prediction
does not win. Five family folds (90 rows): Full **503/794**, TVL-only baseline **497/794**.
Three blocks dated by listing (34 rows): Full **108/178**, baseline **104/178**. Dropping G and
M together gives **511/794** on the family folds, so the full model is not best at every margin.
The browser refits from the raw snapshot, rebuilds the screen, the values and the 120 resamples,
and compares them row by row with the build. These are same-snapshot groupings, not a historical
backtest, and nothing here predicts a future launch.

## Detail and paper trial

A detail view opens with five figures: the conditional cap, the snapshot inputs, the rank band,
the comparable count and the decision. A what-if form recomputes the value from edited TVL, 7-day
change and tracked days. The most sensitive peer note does not follow those edits: it comes from
90 deletion refits on the original value.

The seven read-only steps list dates, minutes, simulated operations and fees, and a stop rule for each step. Actual spend is **$0**.

The paper trial uses $1,500 of paper capital for 30 days at 5% a year, plus a $10 fee
budget across three to six simulated transactions. Study time at $60 an hour, capital cost and
fees are listed apart and summed to that row's break-even, so the figure differs by row. For Axis:
115 minutes is $115.00, capital cost $6.16 and fees $10.00, a break-even of $131.16; at a 1% pool
and 25% of TVL the paper gross is $14.39, the net -$116.77, and with no reward -$131.16. The group
card runs the same arithmetic at 5% for one to ten filtered rows. No reward is known.

## Try it

1. Filter category **Basis Trading**: eight rows and a pool card, one net figure per row.
2. Move the pool slider; the net figures change; nothing is paid.
3. Search **Axis**, open it: #26, $16,825,941, and the seven steps on one screen.
4. Open **Model tests**: five model rows, the family and dated folds, and the identity screen.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, G and M, folds, held-out audit rows
lib/plans.ts         per-category seven-step plans and the paper budget
dashboard/index.html page shell
dashboard/app.css    styles
dashboard/app.js     board, panel, detail and study pages
dashboard/replay.js  in-browser refit and resampling audit
dashboard/marker.js  identity screen audit
tools/sample.ts      the ten-row sample
tools/capture.py     the four offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```

## Licence

MIT.
