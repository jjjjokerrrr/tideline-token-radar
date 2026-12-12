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
`file://` HTML reading `../data.js` relative to `dashboard/index.html`, so it works with no
network. `capture.py` needs Python Playwright and a local Chromium or Edge.

## First pass

1. Open the board. The mast's pick card shows the highest-ranked **STUDY** row in the current
   filter; only when none is present does it fall back to the best-ranked row and label that
   row's own decision. On a clean load it is **OnRe #4** ($31,590,154, 9 peers, 110 min,
   break-even $126.16). Click **Open 7-step paper plan** to read and adjust it.
2. Choose category **Basis Trading**: the pick becomes **Tori Finance #21** ($18,354,679,
   115 min, break-even $131.16). The same eight-row group drives the interval chart on the right.
3. Search **Axis**: it is **#26** with a conditional value of **$16,825,941**. Its plan re-reads
   in 4 days, when tracking reaches 90 days, with a stop at TVL below $63,130,819.
   Break-even is $115.00 study + $6.16 carry + $10.00 fees = **$131.16**.

Filters compose: search, category, chain, watchlist/extended, decision and **≥3 peers** stack
with each other, and Reset clears all of them. **Top 10** is the number of the 120 resampled
refits in which the row placed in the top ten, not a probability. The **P10–P90 rank band**
is the spread of that same refitting, not a forecast.

The paper budget and the what-if sandbox change only the figures you type: the plan and the
board are loaded from the snapshot. Two hundred and seven rows carry a value; **416 recorded**
rows (a gecko id or symbol is present, which does not prove the token trades) and **135 other
exclusions** are listed in their own searchable tables.

## The model

The third-version estimator is unchanged: `value = 10^7 * exp(base) * G * M`, with `base` a
ridge fit on `ln(mcap/1e7) − ln G − ln M`, `G = sqrt(1 + clip(7d, −50, 50)/100)` and
`M = clip(((180 + days)/545)^0.2, 0.8, 1.2)`. 128 priced comparables give 90 training rows.
Only the plan wording and the checks on this page are new.

On load the browser recomputes every value from the raw TVL, 7-day change, chains and days,
then checks ranks, ordering, the seven steps, zero-cost steps, stepping minutes, the exact
break-even and the row totals. The mast strip shows the result; a mismatch turns it red.

The **Model** tab holds all 90 family-fold holdout rows with their actual, predicted and
legacy market caps, so any figure below can be read off the page.

| Held out | Targets | Legacy | No G,M | Live |
|---|---|---|---|---|
| Leave one out | 90 | 4.1558× | 3.2140× | **3.2075×** |
| Whole family (5 folds) | 90 | 3.8038× | **2.8905×** | 2.8970× |
| Newer tracked cohort | 26 | 3.6795× | 2.6757× | **2.6354×** |

Values are exp(median |ln(predicted/actual)|); all three columns score the same targets.
In the five-fold family split **46 of 90** rows land within 3× and **51 of 90** beat the legacy
error. The family fold is slightly worse than the no-factor fit, and the settings were compared
while looking at these same results, so the choice is exploratory: a backtest on one snapshot
is not a prediction.

One extreme case is honest about the limits. **Rain** was held out with an actual market cap of
**$2,646,363,290**; the model put it at **$5,464,025** and the legacy rule at $6,536,186.
Small samples and a single snapshot allow misses like that, and the page shows the row.

## Limits

One frozen snapshot; the folds reuse it, so they measure fit, not future accuracy. Peer
counts below three make a rank structural, which is why those rows ask for TRACE. The 1.077%
net funding in a Basis plan is $16.16 of cost on $1,500 of paper capital over 30 days, a
rounded ratio and not annualised. Every assumption can be edited in the paper budget; the
listed plans stay at their initial defaults. Nothing here promises a token, a reward or a
return, and no step transfers, signs or pays anything.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, G and M, folds, held-out audit rows
lib/plans.ts         per-category seven-step plans and the paper budget
dashboard/           index.html, app.css, app.js
tools/sample.ts      the ten-row sample
tools/capture.py     the three offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```

## Licence

MIT.
