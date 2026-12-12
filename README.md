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
node main.ts --input path/to/snapshot.json --output out                   # board, dossier, page data
node main.ts --input path/to/snapshot.json --output out --preview         # skip the dossier
node tools/sample.ts --input path/to/snapshot.json [--out sample.json]    # the ten-row sample
python tools/capture.py --input path/to/snapshot.json --out screenshots   # three screenshots
```

The build needs only Node v22.23.5, no dependencies. The page is plain `file://` HTML that
loads `../data.js`, so it never reaches the network. Re-taking the screenshots needs Python
Playwright and a local Chromium or Edge at 1440x960, device scale 1.

## What is on the board

The snapshot holds 758 protocols. 207 are ranked: 40 watchlist rows and 167 extended rows.
416 carry a token marker and 135 are set aside by shape; a marker is what the snapshot says,
not proof the token still trades. The 90 training rows come from a 128-row priced library, the
protocols with a positive market cap and TVL and a token marker; that library is deduplicated
by Gecko id then symbol, and bridge, staking and exchange classes are removed. The ranked set is
therefore a selection, not a census.

## The cap model

Target and value, as in `lib/refit.ts`:

```
y      = ln(cap / 1e7) - ln G - ln M        # what the ridge is fitted on
value  = round(exp(base) * 1e7 * G * M)     # the factors are multiplied back once
G      = sqrt(1 + clip(change_7d, -50, 50) / 100)
M      = clip(((180 + tracked_days) / 545) ^ 0.2, 0.8, 1.2)
```

A missing 7d or tracking start makes that factor 1. Age is listed-tracking age, not proof a
token was absent. The design is intercept, standardised ln(TVL / 1e8), standardised
ln(1 + deduplicated chains) and one column per category, fitted by ridge diag(0,3,3,5,...),
20 solves, the first unweighted then Huber at ln 3. Settings for G and M were compared on this
same snapshot, so they are exploratory and not a statement about future accuracy. 120 resampled
refits give the P10-P90 rank bands.

The board page refits from the raw snapshot in the browser. Metrics are median multiplicative
error, `exp(median(abs(log(predicted / observed))))`, so 2.897x means the typical row is off by
that factor. The family fold over 90 rows gives 2.897x against 4.712x for the TVL-only baseline
(row TVL times the training median cap per TVL), and three dated blocks over 34 rows give 2.660x
against 4.617x. Full has the lower mean absolute log error, but its median is not always best.

Family buckets are labels from the build; the 13.52x spread is computed in the browser as
`exp` of the 73rd smallest absolute log error over the 90 family holdouts, a spread and not a
confidence interval. The three dated blocks hit 26 of 34 inside bands fitted on their own
training rows. All of these are same-snapshot groupings, not a historical backtest.

## Record similarity

A second study, with its own sample: every protocol with positive TVL whose category is not one
of the seven excluded classes (Bridge, Canonical Bridge, Cross Chain Bridge, CEX, Liquid Staking,
Liquid Restaking, Restaked BTC) and whose name does not contain wrapped, staked, staking or
restaked as a whole word. The label is a Gecko id or a symbol; a bare market cap does not count.
The fit is a ridge logistic on log TVL, deduplicated chain count, the clipped 7-day change,
logged tracked days and one column per category, all standardised on the training side. Folds and dated groups merge rows sharing a protocol family, a symbol or a Gecko id, so a
marked version never teaches its own sibling. AUC is the chance a marked row scores above an
unmarked one; Brier is mean squared error of the score against the label, and the baseline is
each training fold's positive rate. Five folds over 511 rows reach AUC 0.778 and Brier 0.186
against 0.242; the newer split over 132 rows reaches AUC 0.745 and Brier 0.200 against 0.292.
The score describes how alike a record is to marked ones; it is not a launch probability.

## Plans, flags and paper trials

Each ranked row carries a seven-step plan: read-only, zero actual cost, every step with a stop
condition. The `guard` note is separate from the decision: it fires from the category, the name,
or another version of the same family already carrying a marker, and covers 18 rows. The
decision (STUDY, OBSERVE, RECHECK, TRACE) comes from the number of same-category peers, the
7-day change and tracked age.

The default paper assumptions are $1,500 of capital for 30 days at 5% a year, fees of $10 in
total across the scenario's transaction count times the fee each, and $60 an hour for study
time. A detail opens with 1% of the conditional cap as a hypothetical total pool; the group comparison
uses a 5% slider. A single row's paper share is C / (C + 0.25 x TVL), the capital over capital
plus 25% of that protocol's TVL, and its net is pool x share - bill. These are assumptions and
illustrative sums, not expected rewards; no reward is known.

For Axis at 1%: the conditional cap is $16,825,941, its share of the pool is $14.39, the paper
bill is $131.16, the net at that pool is -$116.77, and with no reward the loss is -$131.16. The
detail view also recomputes the value from edited inputs and reports the single training deletion
that moves the row most, by absolute log ratio.

## Try it

1. Filter category **Basis Trading**: eight rows, and a pool card under the table.
2. Move the pool slider; the per-row net figures change; nothing is paid.
3. Search **Axis** and open it: #26, $16,825,941, and the seven steps on one screen.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         rows, exclusions, summary
lib/refit.ts         ridge fit, G and M, folds, held-out audit rows
lib/plans.ts         per-category seven-step plans and the paper budget
dashboard/index.html page shell
dashboard/app.css    styles
dashboard/app.js     board, panel, detail and study pages
dashboard/replay.js  in-browser refit and sample-outside audit
dashboard/marker.js  record-similarity study
tools/sample.ts      the ten-row sample
tools/capture.py     the three offline screenshots
vendor/              makefun-board.ts, byte-identical to the starter
```

## Licence

MIT.
