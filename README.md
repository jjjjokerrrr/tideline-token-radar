# Tideline — a token launch radar

[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

An offline dashboard for the `make.fun` token-radar-01 bounty. It ranks protocols that
record no token by a **conditional value**: what a token would be worth if the protocol's
snapshot record held and a token carved that value out. It is not a forecast of launch
timing, and nothing here promises a token or a reward.

![Board](screenshots/1-board.png)

[Detail view](screenshots/2-detail.png) · [Filtered view](screenshots/3-filtered.png)

## Run

Node 22.18 or newer, no dependencies, no network:

```sh
node main.ts --input path/to/snapshot.json --output path/to/output
```
```sh
node main.ts --input path/to/snapshot.json --output out --preview   # skip dossier, copy dashboard and available screenshots
```

`--preview` always skips the dossier (it does not require the screenshots); a normal run
writes `board.json`, `data.js`, copies `dashboard/` and whatever `screenshots/` already holds, then builds
`dossier.json` with `vendor/makefun-board.ts` and fails if fewer than three screenshots exist. Open `output/dashboard/index.html` directly over
`file://`; it reads `../data.js` relative to `dashboard/index.html` and fetches nothing.

```sh
node tools/sample.ts --input path/to/snapshot.json            # stdout
node tools/sample.ts --input path/to/snapshot.json --out s.json
```

Ten protocols: Axis, rank 1, a row outside the watchlist, a missing tracking start, a
missing 7-day change, no category peer, a fresh category, a rank fill, plus `wbtc` and
`aave-v3` as exclusion controls with a null value and the recorded reason.

To reproduce the three screenshots, install Python Playwright and a Chromium or Edge locally
(no download happens inside the script):

```sh
python tools/capture.py --input path/to/snapshot.json --out screenshots
```

It builds with `--preview` into a temporary directory, opens the page offline at 1440×960 and
writes `1-board.png` (207 rows), `2-detail.png` (Axis) and `3-filtered.png` (Basis Trading, 8
rows). It never edits the page.

## The value

```
log = b0 + b1·z(ln(TVL/1e8)) + b2·z(ln(1+chains)) + b_category
value = round(1e7 · exp(log))
```

A ridge fit on ln(market cap / 1e7) over protocols that record a token with a positive market
cap and TVL. Penalty diag(0,3,3,5,...), 20 weighted least-squares solves, the first
unweighted, then Huber weights at 3x. Standardisation uses training moments only. The main value uses no age or 7-day change; only
the optional-feature variant fills a missing age or 7-day value with a training mean plus a
missing flag. The page shows each row's terms and the exact dollar step.

Samples: the **90** comparable protocols (bridges, liquid staking, restaked BTC and exchanges
removed) train the model; the **128** deduplicated priced protocols are the library both
models draw from. Dedupe keeps one row per Gecko id, then per symbol. A protocol that records
a token is excluded whatever its market cap; so are bridges, wrapped and staked derivatives,
exchange lines and older version siblings. An empty token record means the snapshot carries
none, not that none exists.

Example, Axis: log = 0.6826354699700349, so round(1e7 · exp(0.6826354699700349)) = $19,790,867
(rank 20, band #11–50
over 120 resamples). The earlier multiple rule gives $30,011,568 and is kept as a benchmark.

## Validation

A held group is removed from the full 128-row library first. The old rule then trains on that
remaining library; the refit trains on the same rows, filtered to comparable categories, and
both are scored on the same held-out targets. exp(median |ln(predicted/actual)|), lower is better:

| Held out | Targets | Old | Refit | + age & 7d |
|---|---|---|---|---|
| One at a time | 90 | 4.156 | 3.214 | 3.157 |
| Whole family | 90 | 3.804 | 2.891 | 3.231 |
| Newer tracked cohort | 26 | 3.680 | 2.676 | 2.591 |

Age and 7-day growth help two folds and hurt the family fold, so they stay review signals and
do not enter the value. The family fold hashes each slug with its version suffix stripped into five buckets and removes
the whole family; the date fold holds out protocols listed on or after the 70th-percentile date
and drops the date-less rows from that fold only. The design was explored on this snapshot
before the folds were run, and the folds reuse the same snapshot: the date cohort orders one
day of data, it is not a future test. The board point estimate comes from one fit on all 90 comparable protocols; the 120 resampled
refits (seed 20261114) only describe rank stability, not a probability.

## Worksheet

Study time is 115 minutes at $60/h = $115.00; carrying $1,500 for 30 days at 5%/yr = $6.16;
fees $10.00. Break-even is therefore $131.16, a share of the conditional value shown in basis
points. The reward is unknown and none is assumed. SKIP means the evidence is too thin,
HOLD means wait for more evidence (no position is held), REVIEW means read it again after the
next snapshot. Every step is read-only and $0.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         buildRadar(): exclusions, rows, legacy benchmark, folds
lib/refit.ts         ridge fit, fold evaluation, fixed-seed resampling
lib/plans.ts         seven read-only steps and the paper worksheet
dashboard/           index.html, app.css, app.js (offline page)
vendor/              make.fun's buildDossier, copied unchanged
tools/sample.ts      ten-protocol sample
tools/capture.py     three screenshots (development)
```

## License

MIT. Copyright (c) 2026 Tideline contributors.