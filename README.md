# Tideline — a token launch radar

[![Bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jjjjokerrrr/tideline-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

An offline dashboard for the `make.fun` **token-radar-01** bounty. From a frozen DefiLlama
snapshot it ranks protocols that do not record a token by a **conditional implied value**:
what a token would plausibly be worth *if* the protocol's record held and a token carved
that value out of it. It is not a forecast that a token will be issued, and it is not
financial advice.

## Build and open

Node **22.18 or newer** (native TypeScript), no dependencies, no network:

```sh
# reads /input/snapshot.json and writes /output; or pass your own paths
node main.ts --input path/to/snapshot.json --output path/to/output
```

That writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and builds
`dossier.json` with the bundled `vendor/makefun-board.ts`. A run with fewer than three
screenshots fails; pass `--preview` to skip only the dossier while previewing.

Everything is offline and positional. After a `--preview` build, open the generated
`output/dashboard/index.html` directly over `file://` — the page loads `../data.js` with a
plain `<script>` tag. Keep `data.js`: it is the dashboard's only data source, and the page
fetches nothing at run time.

## Ten-row sample

```sh
node tools/sample.ts --input path/to/snapshot.json
```

Prints one JSON object: eight ranked rows (including Axis, the rank-1 row, a non-watchlist
candidate, a row with an unknown date and one with no category peer) plus the `wbtc` and
`aave-v3` exclusion controls, with raw fields, evidence and leave-one-out metrics.

## Screenshots

Captured from the real page at 1440×960, Chromium offline over `file://`, with no edits:

| Board | Axis detail | Filtered (Lending, by TVL) |
| --- | --- | --- |
| [![Board](screenshots/1-board.png)](screenshots/1-board.png) | [![Detail](screenshots/2-detail.png)](screenshots/2-detail.png) | [![Filtered](screenshots/3-filtered.png)](screenshots/3-filtered.png) |

To recapture, with local Python Playwright and a local Chromium or Edge:

```sh
python tools/capture.py --input path/to/snapshot.json
```

The script builds the page with `--preview` into a temporary directory, opens it offline,
asserts the expected rows and detail, and writes the three PNGs. It never edits the page.

## The value

```
implied value = TVL x c^w x s^(1-w)
  c = median market-cap/TVL among protocols in the same category that record a token
  s = median market-cap/TVL among the 15 protocols nearest in TVL
  n = same-category peers, w = n/(n+5)   (w = 0 when there is no category peer)
```

TVL is total value locked, not revenue. A size neighbour is a size comparison, not a peer.
Multiples are shown rounded; the value uses the unrounded figures. The seven-day change and
tracking age are kept as separate risk and revisit signals, never as part of the value.

## Selection and exclusions

A protocol that records a token is excluded whatever its market cap: the snapshot shows a
token exists, and this radar only ranks protocols it can treat as pre-token. That rule says
nothing about whether that token trades. Bridges, wrapped and staked derivatives, exchange
lines and version duplicates are excluded next, each for what the snapshot records.

A version family gets one slot, chosen only among members that record no token and pass the
other screens: a watchlist member wins first, then the highest version, then the largest TVL.
Its older siblings point at that winner. If a family has no such member, it takes no slot;
nothing is inferred about the family's token from that.

On the `make.fun` snapshot this leaves 207 ranked protocols: all 40 on the watchlist and 167
more, against 551 set aside.

An empty token record means the snapshot does not carry a token for that protocol. It is
not evidence that no token exists or that none will be issued.

## Validation, and what it does not prove

Each of the 128 reference protocols is held out in turn and valued from the rest:

| Model | Median error e | Typical error | Within 3x |
| --- | --- | --- | --- |
| TVL × 1 (baseline) | 1.7675 | 5.86× | 41 / 128 |
| Category-only median | 1.7104 | 5.53× | 37 / 128 |
| Size-only median | 1.4035 | 4.07× | 50 / 128 |
| **Mix (in use)** | **1.2743** | **3.58×** | **51 / 128** |
| Mix + momentum & age | 1.3714 | 3.94× | 47 / 128 |

Adding momentum and tracking age made the error worse, so the unadjusted
mix is kept and those signals stay separate. 3.58× is the median error on held-out protocols
inside this sample; it is a measure of this validation, not a promise that future values land
within 3.58×. These values are directional rankings, not point estimates.

## Layout

```
main.ts              entry point: board.json, data.js, dossier.json
lib/model.ts         buildRadar(): peers, medians, leave-one-out
lib/plans.ts         four or five read-only checks per protocol
dashboard/           index.html, app.css, app.js (offline page)
vendor/              make.fun's buildDossier, copied unchanged
tools/sample.ts      ten-row sample and validation JSON
tools/capture.py     screenshot capture (development)
```

## License

MIT. Copyright (c) 2026 Tideline contributors.