# Tideline — a token launch radar
[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

![The default board](screenshots/1-board.png)

[OnRe in full](screenshots/2-detail.png) · [RWA at a 5% pool](screenshots/3-filtered.png) · [Held-out checks](screenshots/4-audit.png)

Tideline asks one question about protocols that record no token marker. What would a launch be
worth if one happened and would a 30-day paper trial even cover its cost? It answers with a
conditional market cap, evidence behind it and a read-only plan you can work through on paper.
Nothing predicts a launch, a date or a reward. An unmarked record does not prove that a token is
absent, and a marker does not confirm that trading is live.

## Run it

Tested with Node 22.23.5. Only recapturing the images needs Python, Playwright and a local Chromium or Edge
on Windows. It runs offline from `file://`. Open `out/dashboard/index.html` and `../data.js` loads by a
relative path, with no server.

```
node main.ts --input path/to/snapshot.json --output out
node main.ts --input path/to/snapshot.json --output preview --preview
node tools/sample.ts --input path/to/snapshot.json
python tools/capture.py --input path/to/snapshot.json --out screenshots
```

A normal build copies the four images and writes dossier.json. Use a fresh output directory for each
run. The `--preview` flag skips dossier generation. The sample prints ten rows as JSON. Every figure
below comes from one sealed snapshot dated 2026-11-14.

## A three-minute tour

The board opens in Value ranks with Sentora Curator first at 40,221,515 USD. That is a conditional
cap with an identity check pending. Its TVL is 234.2 times that of API3, its only sector peer in
training. Search `onre` for #10 at 22,154,436 USD and click the name. The detail lists each estimate
factor, the peer it leans on, the trial and all seven steps with stop conditions. OnRe takes 110
minutes.

Under the first panel, Remove one training peer refits the model without one training row. The menu
defaults to the row whose removal moves the most names out of the top ten. With `reservoir-protocol`
held out, Armitage falls from #8 to #11 and Tori Finance from #9 to #12 while USDD rises from #12 to
#6 and Steakhouse Financial from #16 to #10. The 86 removals produce 17,802 candidate
values. Six removals change the top ten, and seven names stay in it every time. Reverse chains
refits with the lists reversed on both sides. It moves 196 names by up to 47 places and replaces
three in the top ten.

Back on the board, Clear the search, pick RWA, move the pool to 5% and switch to Farm test. Rows sort
by net per hour and the side panel compares the largest active cap with the best net per hour. Export
writes the filtered rows as JSON. Editing TVL reprices one row and may change the order. Cost coverage is
recomputed at that TVL under the 120 fitted models. The low case scales the current cap by the
original Q1-to-cap ratio. Rank diagnostics stay on the snapshot. The other inputs apply across the
board. Reset inputs restores the defaults.

Model lab switches between four held-out groups. Use All records to check which protocols made the
cut and why.

## Who is on the board

758 snapshot records become 207 ranked candidates, 416 marked records and 135 set aside. The 207 are
the 40 official watchlist rows plus 167 found by the shape screen in `lib/model.ts`. Of the 416
marked records, 128 carry a positive market cap and 288 do not. The 135 set aside split into 72
derivative lines, 42 bridges, 20 wrapped lines and 1 older version.

Of the ranked rows, 52 need an identity check, 6 of them on the watchlist. The set is the earlier 25
chain, stablecoin and shared-prefix rows plus 21 rows that sit at or above the 50M USD TVL floor off
the watchlist and 10 rows whose name ends in a version number, and the three groups overlap. Without
a parent field the snapshot cannot settle the relationship, so the row is flagged, not excluded. The
52 badge stacks with the Watchlist filter. A missing marker cannot prove that no token exists, and
All records lists every row with its reason.

Dropping bridge, liquid staking, liquid restaking, restaked BTC and CEX categories leaves 90 test
targets among the 128 priced rows. Four of those 90 share a symbol with a larger-TVL record, leaving 86
training rows.

## The estimate

```
cap ≈ 10M × exp(fit) × G × M
target = ln(cap / 10M) − ln G − ln M
G = sqrt(1 + clip(change_7d, −50, 50) / 100)
M = clip(((180 + days) / 545)^0.2, 0.8, 1.2)
```

fit is a Huber ridge on two continuous inputs, standardised. The first is the curved size
ln(TVL/1e8) − 0.5 ln(1 + TVL/5e7). The second is the log of one plus the distinct chain count. Two
sets of indicator columns follow, one per sector and one per first-listed chain. The fit runs 20
weighted passes with δ = ln 3. Slope is penalised by 3 and every indicator by 10. A first-chain column
needs two distinct slugs in this training set. A missing 7D or tracking age leaves its own multiplier
at 1. A first chain is a list-order label, so order moves the estimate, and it need not be a main
chain. Days count time tracked in the snapshot.

Rank P10–P90 comes from 120 resamples with a fixed seed. Drop one reports the minimum and maximum
ranks in 86 separate fits, each missing one training row. For the peer error replay, multiply each of
those candidate values by the omitted peer's actual cap divided by its held-out prediction. Q1 and Q3
refer to those scaled dollar values. These checks do not estimate launch odds.

## Checks that can fail

Model lab scores 304 held-out targets with six fits, which is 1,824 predictions. The groups overlap,
so the totals do not add to a fresh population. Errors are exp(median |ln(pred/actual)|), lower is
better.

| Held out | n | TVL only | No first | Radar | Radar P80 | Radar order |
|---|---|---|---|---|---|---|
| Sectors | 90 | 3.794 | 2.879 | 2.840 | 11.45 | 178/275 |
| Name buckets | 90 | 3.392 | 2.809 | 2.634 | 10.60 | 508/794 |
| Later listings | 34 | 2.168 | 2.649 | 2.593 | 13.59 | 110/178 |
| First chain out | 90 | 3.215 | 3.086 | 3.263 | 12.12 | 465/771 |

Order counts correctly ranked pairs within the same fold among pairs with different known caps. P80
gives the 80th percentile miss factor. No first omits the first-listed chain, the same column that
Reverse chains swaps end for end. The lab also removes G, M and both in separate fits. TVL alone
beats Radar on both later listings and unseen first chains. Removing the first-chain term also helps
on unseen chains. The sector holdout misses `rain` by 565×. Model choices reflect exploration on this
same snapshot. The later blocks share one price date, so they cannot test future performance.

## The paper trial

Share = capital / (capital + eligible TVL). Gross = cap × pool × share. Estimated cost is study time,
30 days of carry and a fee allowance. The default assumes 1,500 simulated dollars, eligible TVL at
25% of the row, a 1% pool, 60 dollars an hour, 5% a year over 30 days and 10 dollars of fees. Real
spend stays 0 and no step asks for a signature.

115 rows carry a balance denominator and 92 pause, 52 for identity, 34 for a missing unit and 6
because the notional proxy is off. At the default 1% pool no row breaks even. A 5% pool covers 37
ranked rows, 3 still cover at half pool and none at the lower quartile of the replay. In the RWA
filter 16 rows give 7, 3 and 0, with 1 paused.

In the 5% RWA example the highest-value unpaused row, Lofty (#7), and Vault Street (#124) both cost $126.16. They net
-$57.63 and +$170.89 at the pool, -$91.89 and +$22.37 at half pool, -$100.51 and -$19.91 at Q1, and
-$126.16 with no reward. OnRe, #10, runs its seven steps in 110 minutes. At a 1% pool the gross is
$4.30 against a cost of $126.16, so the break-even pool is 29.32%. Day 30 tests a redemption of a
quarter of the paper capital and logs days to cash. All proceeds are hypothetical and a failed step
ends the route.

## Provenance

The native DSH session wrote and maintains these files and the screenshot script. Codex worked
outside the repository on research, design, implementation prompts and fragments through a local
bridge, test feedback and independent checks that included Wolfram. Codex ran the capture script on
an identical copy, DSH imported the screenshots unedited, and Codex handled local git and packaging.
An earlier DSH session checked eligibility. Both native DSH sessions fit in full. Adding the
separate Codex coordination and QA log exceeds the collector's combined 256 MiB cap. The intended
record includes both DSH sessions and declares the omitted Codex log as an over-cap gap.

## Licence

MIT.
