# Tideline — a token launch radar
[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
![The default board](screenshots/1-board.png)

Tideline asks what a launch would be worth for protocols that record no token marker, and whether
a paper trial would cover its cost. It ranks 207 of 758 snapshot records by conditional market cap
and puts a read-only plan beside each. Nothing predicts a launch, a date or a reward. A missing
marker is not evidence that a token is absent.

The default board opens with Sentora Curator selected.
[OnRe in full with the formula, comparables, trial and all seven steps](screenshots/2-detail.png).
[RWA at a 5% pool in Paper test mode](screenshots/3-filtered.png).
[The model page with the first sector holdout open](screenshots/4-audit.png).

Node 22.23.5 builds. Screenshots also need Python, Playwright and a local Chromium or Edge.
Everything runs offline from `file://`. Open `out/dashboard/index.html` and `../data.js` loads by
relative path, with no server and no external service.

```
node main.ts --input path/to/snapshot.json --output out
node main.ts --input path/to/snapshot.json --output out --preview
node tools/sample.ts --input path/to/snapshot.json
python tools/capture.py --input path/to/snapshot.json --out screenshots
```

The numbers come from one sealed snapshot (`as_of` 2026-11-14). Nothing here carries over to
another.

## What is on the board

Of the 758 records, **207 are ranked**, **416 carry a token marker** and are set aside, and
**135 are set aside** for other reasons. A token marker means the record supplies a gecko_id or
symbol. Of the 207, 40 come from the watchlist and 167 from the shape screen in `lib/model.ts`.
That screen keeps rows with no marker, no wrapped or staked or bridge or exchange wording, and the
newest line of their family.

The conditional value is

```
USD ≈ $10m × exp(fit) × G × M
```

where fit is a Huber ridge (20 solves, category penalty 10) on the curved term
`ln(TVL/1e8) − 0.5·ln(1 + TVL/5e7)`, `log(1+chains)` and sector, fitting
`ln(cap/1e7) − ln G − ln M`, trained on 86 rows (a record whose symbol repeats a larger-TVL record
trains nothing, 90 → 86). **G = √(1+clip(7d, ±50)/100)**, **M = clip(((180+days)/545)^0.2, 0.8,
1.2)**. A missing input leaves the matching multiplier at 1. Both are exploratory choices on this snapshot. 120
resampled fits show how the rank moves when the model is refitted. That spread describes
fit stability and is not a chance of a launch.

**Peers** counts same-sector marked training rows. **TVL distance** is `max(ref/candidate,
candidate/ref)` to the nearest. One peer at ×3.0 is thinner than nine at ×1.4.

## What the page checks (v9)

The browser refits the V8 model from the snapshot it carries. V9 keeps all 207 V8 conditional
values and snapshot ranks. It uses the splits and block boundaries Node supplies, then fits and
compares the two Node-backed groups itself. Every other group and ablation is generated in the
browser. The split itself is not independently generated.

Each split refits on its training rows with five models — TVL only, no G, no M, neither, Radar —
1,070 predictions in all:

| Held out | n | TVL only | no G | no M | neither | Radar | Radar P80 | within 3× | Radar order |
|---|---|---|---|---|---|---|---|---|---|
| Sectors (28 whole sectors) | 90 | 3.794 | 2.916 | 3.071 | 3.120 | **2.879** | 11.087 | 46 | 175/275 |
| 5 name buckets | 90 | 3.392 | **2.807** | 2.986 | 2.956 | 2.809 | 11.667 | 49 | 508/794 |
| 3 later-listing blocks | 34 | **2.168** | 2.737 | 2.605 | 2.693 | 2.649 | 13.615 | 18 | 108/178 |

Error is `exp(median |log(predicted/actual)|)`, the typical miss. P80 exponentiates the 80th
percentile of absolute log errors. Within 3× counts every row whose error stays at or below three times.
Order is right pairs over all same-fold pairs whose actual values differ. TVL only is its own fit
on log TVL.

Each of the 28 sectors is held out whole once. Names hash into five buckets (90 distinct labels,
keeping a label together but saying nothing about real families). Three blocks are held out by
listing date on earlier records only. Prices share one snapshot, so this is not a time backtest.

On later listings log TVL wins (2.168 against 2.649). In buckets
dropping G is slightly better. Inside sectors TVL only keeps order better, 190 of 275 pairs
against 175. G and M are exploratory on one snapshot and every tail error here is large.

## Paper trials

The trial is a paper stress test and not income. The default run assumes $1,500 of simulated
capital, eligible TVL at 25% of a row's TVL, $60 per hour of study, 30 days at 5% a year, $10 of
fees and a 1% pool of the conditional value. Share equals capital divided by capital plus eligible
TVL, and gross equals value times pool times share. Cost covers study time, 30 days of opportunity
cost and the fees. Spend is $0. The seven steps are read-only and stop at the first failed check.
A row can pause for an identity review, a missing denominator or a proxy that is not switched on.

At the default 1% pool 129 rows can be tried and none breaks even. 25 wait on an identity check,
46 lack a matching denominator and 7 need the proxy switched on. At a 5% pool 44 rows cover their
cost and only 1 still covers when the pool is halved. In the RWA filter 16 rows give 7 that cover
and 1 that covers at half pool. OnRe
(#3) and Binaryx Platform (#101) both take 110 minutes and $126.16. At 5% they net −$95.15 and
+$159.80, and at half pool −$110.66 and +$16.82.

Paper test sorts by net/h. Every number follows pool, eligible share, capital, rate and fee.
Export writes the filtered rows as JSON with assumptions and each row's step copy.

## Layout

`main.ts` builds. `lib/` holds model, refit and plans. `dashboard/` is the page. `tools/` the
sample and screenshot script holds the four offline pictures.

## Provenance

The native DSH session wrote and revised the repository files and the screenshot script. Codex
worked outside the repository on research, design, prompts, independent review, and ran that
script. DSH imported the screenshots unedited. No prototype code entered the repository.

## Licence

MIT.
