// lib/model.ts - token-radar conditional implied value (Node 22 native TS, no deps).
//
// Legacy baseline (not the board order): value = TVL * c^w * s^(1-w), whole dollars
//   c = ordinary median of same-category mcap/TVL peers
//   s = median of the 15 peers nearest in |ln(TVL ratio)| (slug breaks ties)
//   n = peer count, w = n/(n+5)  (w = 0 with no peers)
// Conditional: what a token would plausibly be worth IF the protocol's snapshot
// record held and a token carved that value out. No launch is claimed.
//
// Identity: gecko_id is the dedupe key first, then symbol; a non-empty gecko_id
// OR a non-empty shared symbol excludes a peer. Dates use as_of alone.
//
// The board order and the headline value come from the refit block below: a
// Huber ridge from lib/refit.ts. The legacy formula above is kept as a baseline
// and never sets the order.

import { bootstrap, contrastDated, contrastFamily, decompose, familyKey, fitModel as fitRefit, pricedLibrary, signalsFor, symbolFiltered, testPopulation } from "./refit.ts";

export interface RawProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: RawProtocol[];
  watchlist: string[];
}

const CAP_USD = 1e14; // rules' per-row ceiling
const CLIP_PCT = 50;

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : NaN);
const r6 = (x: number): number => Math.round(x * 1e6) / 1e6;

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const a = xs.slice().sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function quantile(xs: number[], f: number): number {
  if (!xs.length) return NaN;
  const a = xs.slice().sort((p, q) => p - q);
  const pos = clamp(f, 0, 1) * (a.length - 1);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

// ---------------------------------------------------------------- primitives

const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGES = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const word = (w: string) => new RegExp("(^|[^a-z])" + w + "([^a-z]|$)", "i");
const BRIDGE_CATS = new Set(["Bridge", "Canonical Bridge", "Cross Chain Bridge"]);
// Only the legacy derivative classes. The watchlist's own definition excludes
// Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and
// CEX - and nothing else - so those are the only categories screened on shape.
const LEGACY_DERIV_CATS = new Set(["Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX"]);

export interface Age { days: number | null; status: "known" | "unknown"; note: string }

export function ageOf(p: RawProtocol, asOf: string): Age {
  if (!p.listed_at) return { days: null, status: "unknown", note: "listed_at is null: tracking age unknown, never imputed" };
  const d = (Date.parse(asOf + "T00:00:00Z") - Date.parse(p.listed_at + "T00:00:00Z")) / 864e5;
  if (!Number.isFinite(d) || d < 0) return { days: null, status: "unknown", note: "listed_at '" + p.listed_at + "' is not a usable date before as_of: age unknown" };
  return { days: +d.toFixed(2), status: "known", note: Math.round(d) + " days tracked before " + asOf };
}

export function clip7d(x: number | null): { value: number; clipped: boolean; status: "known" | "unknown" } {
  if (typeof x !== "number" || !Number.isFinite(x)) return { value: 0, clipped: false, status: "unknown" };
  return { value: clamp(x, -CLIP_PCT, CLIP_PCT), clipped: Math.abs(x) > CLIP_PCT, status: "known" };
}

export interface Classified { in: boolean; kind: string; reason: string; versioned: boolean; versionRank: number; because?: string }

export function classify(p: RawProtocol, watch: Set<string>, family: Map<string, RawProtocol[]>): Classified {
  const cat = p.category ?? "";
  const name = p.name.trim();
  const v = VERSION_SUFFIX.exec(p.name);
  const versioned = v != null;
  const versionRank = v ? Number(v[1].replace(/[vV]/, "")) || 1 : 1;
  const base = { in: false, versioned, versionRank };
  const tokened = p.gecko_id != null || p.symbol != null;

  // 1. A watchlist row is always a subject: the house's rule already screened it.
  if (watch.has(p.slug)) return { ...base, in: true, kind: "subject", reason: "on the house watchlist, which is a screening list and not a clean bill" };

  // 2. An existing token excludes a row. Recorded fact only, never inferred.
  if (tokened) {
    const sibs = (family.get(p.slug) ?? []).filter((q) => q.slug !== p.slug);
    const newerTokened = sibs.some((q) => versionedOf(q) && versionRankOf(q) > versionRank);
    return { ...base, in: false, kind: "has_token", reason: "records a token (gecko_id='" + String(p.gecko_id) + "', symbol='" + String(p.symbol) + "')" + (newerTokened ? "; a newer sibling line of the same family is also tracked" : "") };
  }

  // 3. Shape markers, drawn only from fields the snapshot carries.
  if (word("wrapped").test(name)) return { ...base, in: false, kind: "wrapped", reason: "name carries a 'wrapped' word: a wrapped form of another asset, not an issuer" };
  if (word("staked").test(name) || word("staking").test(name)) return { ...base, in: false, kind: "wrapped", reason: "name carries a 'staked'/'staking' word: a receipt or derivative, not an issuer" };
  if (LEGACY_DERIV_CATS.has(cat)) return { ...base, in: false, kind: "derivative", reason: "category '" + cat + "' is a staked, restaked or exchange class, a derivative line rather than an issuer" };
  if (BRIDGE_CATS.has(cat)) return { ...base, in: false, kind: "bridge", reason: "category '" + cat + "': a bridge class, it moves an asset rather than issuing one" };
  if (EXCHANGES.test(name)) return { ...base, in: false, kind: "exchange", reason: "name begins with an exchange's name: an exchange line, not an issuer" };

  // 4. A version line: the newest token-free member of the family holds the
  //    slot. The family is taken whole, ITSELF INCLUDED, so the winner is never
  //    chosen from a set that already excluded it.
  const familyRows = family.get(p.slug) ?? [p];
  if (versioned || familyRows.length > 1) {
    const keeper = familyKeeper(familyRows, watch);
    if (keeper && keeper.slug === p.slug) {
      const others = familyRows.filter((q) => q.slug !== p.slug).map((q) => q.slug);
      return { ...base, in: true, kind: "version", reason: others.length ? "newest token-free line of " + others.join(", ") : "the family's only line" };
    }
    return { ...base, in: false, kind: "version", reason: "older line: " + (keeper ? keeper.slug : "a qualifying sibling") + " is the newest token-free member of its family" };
  }
  return { ...base, in: true, kind: "subject", reason: "records no token and carries no wrapped, staked, bridge, exchange or version marker" };
}

const versionedOf = (q: RawProtocol): boolean => VERSION_SUFFIX.test(q.name);

// Does a protocol carry one of the shape markers that keep it off the board?
// The same tests classify() applies, so a family winner can never be a row
// that classify() would then reject for a second reason.
function shapeExcluded(q: RawProtocol): boolean {
  const cat = q.category ?? "";
  const name = q.name.trim();
  return word("wrapped").test(name) || word("staked").test(name) || word("staking").test(name) ||
    LEGACY_DERIV_CATS.has(cat) || BRIDGE_CATS.has(cat) || EXCHANGES.test(name) || word("wrapped").test(cat) ||
    /staked|wrapped|restaked/i.test(cat);
}

// The one member of a family that may hold the board slot. The family is
// passed WHOLE, self included. Order, in the spirit of the house watchlist:
//   1. a watchlist row wins (the house's own screen already kept it);
//   2. then the highest version number, then the highest TVL, then the slug;
//   3. only token-free members that pass the shape screens qualify, so a family
//      whose current line records a token yields no winner and nothing is
//      invented for it. A one-member family is that member.
export function familyKeeper(fam: RawProtocol[], watch?: Set<string>): RawProtocol | null {
  const qualifies = (q: RawProtocol) => q.gecko_id == null && q.symbol == null && !shapeExcluded(q);
  const free = fam.filter(qualifies);
  if (!free.length) return null;
  const watched = watch ? free.filter((q) => watch.has(q.slug)) : [];
  const pool = watched.length ? watched : free;
  return pool.slice().sort((a, b) =>
    versionRankOf(b) - versionRankOf(a) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))[0] ?? null;
}
const versionRankOf = (q: RawProtocol): number => {
  const v = VERSION_SUFFIX.exec(q.name);
  return v ? Number(v[1].replace(/[vV]/, "")) || 1 : 1;
};

// ---------------------------------------------------------------- rows

export interface Peer {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
  isMedian?: boolean;
}

export interface Row {
  rank: number | null;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  raw: { tvl_usd: number; change_7d: number | null; listed_at: string | null; mcap_usd: null; gecko_id: null; symbol: null };
  as_of: string;
  age: Age;
  change: { raw: number | null; clipped: number; status: "known" | "unknown"; note: string };
  on_watchlist: boolean;
  floor_usd: number;
  kind: string;
  implied_value_usd: number;
  legacy: { implied_value_usd: number; formula: string; c: number | null; s: number; n: number; w: number; nearest_n: number };
  evidence: {
    formula: string;
    c: number;
    s: number;
    n: number;
    w: number;
    nearest_n: number;
    category_basis: string;
    size_basis: string;
    category_sample: Peer[];
    nearest_sample: Peer[];
    c_median_object: string | null;
    s_median_object: string | null;
    interval_p25_p75: { low: number; high: number; basis: string };
    confidence: "high" | "medium" | "low";
    confidence_reason: string;
  };
  signals: { momentum_7d: string; tracking_age: string; note: string };
  // The second estimate, from lib/refit.ts. The fields above are unchanged, so
  // the legacy value stays readable beside it.
  refit: {
    implied_value_usd: number;
    rank: number;
    log_prediction: number;
    decomposition: { intercept: number; size: number; chains: number; category: number; categoryName: string | null; firstChain: number; firstName: string | null };
    // The factor layer, so a reader can rebuild the dollars term by term.
    factors: { g: number; m: number; log_g: number; log_m: number; log_sum: number; base_log: number; base_value: number; value_exact: number; change_raw: number | null; days_raw: number | null };
    factors_applied: boolean;
    components: { feature: string; raw: number; z: number; contribution: number }[];
    category_peers: number;
    weak_evidence: boolean;
    // marker state read straight from the snapshot, used only for the risk note
    has_token_marker: boolean;
    family_has_marker: boolean;
    // The first word of the slug, when a marked row starts with the same word.
    sibling_check: { word: string; matched: string[]; via: string[] } | null;
    comparables: { name: string; slug: string; tvl_usd: number; mcap_usd: number }[];
    signals: { kind: string; text: string }[];
    rank_band: { p10: number; p90: number; median: number; top10: number; reps: number; note: string };
  };
}

// the peer rule, shared by the live model and the leave-one-out test
function peersOf(target: RawProtocol, candidates: RawProtocol[]): RawProtocol[] {
  const sym = target.symbol ?? null;
  const gid = target.gecko_id ?? null;
  return candidates.filter((q) => {
    if (q.slug === target.slug) return false;
    if (gid && q.gecko_id && q.gecko_id === gid) return false;
    if (sym && q.symbol && q.symbol === sym) return false;
    return true;
  });
}

const mult = (q: RawProtocol): number => q.mcap_usd! / q.tvl_usd;

function cOf(target: RawProtocol, peers: RawProtocol[]): { c: number; n: number; sample: RawProtocol[] } {
  const cat = target.category ?? null;
  if (cat == null) return { c: NaN, n: 0, sample: [] };
  const same = peers.filter((q) => q.category === cat);
  return { c: median(same.map(mult)), n: same.length, sample: same };
}

function sOf(target: RawProtocol, peers: RawProtocol[], k = 15): { s: number; n: number; sample: RawProtocol[] } {
  const d = (q: RawProtocol) => Math.abs(Math.log(q.tvl_usd / target.tvl_usd));
  const near = peers.slice().sort((a, b) => d(a) - d(b) || (a.slug < b.slug ? -1 : 1)).slice(0, k);
  return { s: median(near.map(mult)), n: near.length, sample: near };
}

// The live rule. n counts SAME-CATEGORY peers (cc.n), never the whole pool: the
// weight belongs to the group whose median c is the category median. With no
// same-category peer n = 0, w = 0 and the value is the size median alone.
export function valueOf(target: RawProtocol, candidates: RawProtocol[]) {
  const peers = peersOf(target, candidates);
  const cc = cOf(target, peers);
  const ss = sOf(target, peers);
  const n = cc.n;
  const w = n / (n + 5);
  const c = n > 0 && Number.isFinite(cc.c) ? cc.c : NaN;
  const logV = n > 0 && Number.isFinite(c)
    ? Math.log(target.tvl_usd) + w * Math.log(c) + (1 - w) * Math.log(ss.s)
    : Math.log(target.tvl_usd) + Math.log(ss.s);
  const value = clamp(Math.exp(logV), 1, CAP_USD);
  return { peers, cc, ss, n, w, c, s: ss.s, logV, value };
}

// Peer multiples stay at full precision: rounding here would reorder a median.
const toPeers = (xs: RawProtocol[]): Peer[] =>
  xs.map((q) => ({ slug: q.slug, name: q.name, category: q.category, tvl_usd: q.tvl_usd, mcap_usd: q.mcap_usd as number, multiple: mult(q) }));

// Sort by the multiple, then mark the middle row (both middle rows when the
// count is even, where the median is their mean). Sorting makes the choice
// independent of the order the snapshot happened to store.
function markMedian(peers: Peer[]): Peer[] {
  const sorted = peers.slice().sort((a, b) => b.multiple - a.multiple || (a.slug < b.slug ? -1 : 1));
  const n = sorted.length;
  const mid = n === 0 ? [] : n % 2 === 1 ? [sorted[(n - 1) / 2].slug] : [sorted[n / 2 - 1].slug, sorted[n / 2].slug];
  return peers.map((p) => ({ ...p, isMedian: mid.indexOf(p.slug) >= 0 }));
}

// ---------------------------------------------------------------- board + exits

export interface Excluded { slug: string; name: string; category: string | null; kind: string; reason: string }

// Identity family: the name with its version suffix stripped, so aave-v2 and
// aave-v4 are one family and a version-suffixed row is never treated as
// unrelated to its base name.
function familyMap(protocols: RawProtocol[]): Map<string, RawProtocol[]> {
  const keyOf = (p: RawProtocol) => p.name.replace(VERSION_SUFFIX, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const groups = new Map<string, RawProtocol[]>();
  for (const p of protocols) {
    const k = keyOf(p);
    const l = groups.get(k) ?? [];
    l.push(p);
    groups.set(k, l);
  }
  const out = new Map<string, RawProtocol[]>();
  for (const p of protocols) out.set(p.slug, groups.get(keyOf(p)) ?? []);
  return out;
}

export function buildRadar(snap: Snapshot) {
  const asOf = snap.as_of;
  const watch = new Set(snap.watchlist);
  const protocols = snap.protocols;
  // reference library: every protocol with a recorded token, positive mcap and TVL
  const library = protocols.filter((p) => (p.gecko_id != null || p.symbol != null) && num(p.mcap_usd) > 0 && num(p.tvl_usd) > 0);
  // dedupe the library by gecko_id first, then symbol (largest TVL wins)
  const seenG = new Set<string>(), seenS = new Set<string>();
  const lib: RawProtocol[] = [];
  for (const p of library.slice().sort((a, b) => b.tvl_usd - a.tvl_usd)) {
    if (p.gecko_id) { if (seenG.has(p.gecko_id)) continue; seenG.add(p.gecko_id); }
    if (p.symbol) { if (seenS.has(p.symbol)) continue; seenS.add(p.symbol); }
    lib.push(p);
  }
  const fam = familyMap(protocols);
  const excluded: Excluded[] = [];
  const candidates: RawProtocol[] = [];
  for (const p of protocols) {
    if (p.gecko_id != null || p.symbol != null) {
      if (!(num(p.mcap_usd) > 0)) {
        excluded.push({ slug: p.slug, name: p.name, category: p.category, kind: "has_token", reason: "snapshot records " + (p.gecko_id ? "gecko_id='" + String(p.gecko_id) + "'" : "symbol='" + String(p.symbol) + "'") + " but reports no market cap; excluded from launch candidates" });
        continue;
      }
    }
    const c = classify(p, watch, fam);
    if (c.in) candidates.push(p);
    else excluded.push({ slug: p.slug, name: p.name, category: p.category, kind: c.kind, reason: c.reason });
  }
  const rows: Row[] = candidates.map((p) => {
    const v = valueOf(p, lib);
    const catMults = v.cc.sample.map(mult);
    const nearMults = v.ss.sample.map(mult);
    const hasCat = v.n > 0 && Number.isFinite(v.c);
    const wM = hasCat ? v.w : 0;
    // The band always uses each group's own 25th/75th percentile multiples, so
    // a row with no same-category peer still gets a real size-group band.
    const q = (xs: number[], f: number, fallback: number) => { const x = quantile(xs, f); return Number.isFinite(x) && x > 0 ? Math.log(x) : Math.log(fallback); };
    const loLog = wM * q(catMults, 0.25, hasCat ? v.c : v.s) + (1 - wM) * q(nearMults, 0.25, v.s);
    const hiLog = wM * q(catMults, 0.75, hasCat ? v.c : v.s) + (1 - wM) * q(nearMults, 0.75, v.s);
    const age = ageOf(p, asOf);
    const ch = clip7d(p.change_7d);
    const catSample = markMedian(toPeers(v.cc.sample));
    const nearSample = markMedian(toPeers(v.ss.sample));
    // Confidence is set by the same-category sample size: >=8 strong, >=3 medium,
    // otherwise weak. It never changes the estimate.
    const confidence: Row["evidence"]["confidence"] = v.n >= 8 ? "high" : v.n >= 3 ? "medium" : "low";
    const nText = hasCat ? String(v.n) : "0 (no same-category peer: w = 0)";
    const intervalLow = Math.max(1, Math.round(Math.exp(Math.log(p.tvl_usd) + loLog)));
    const intervalHigh = Math.max(1, Math.round(Math.exp(Math.log(p.tvl_usd) + hiLog)));
    return {
      rank: null,
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      raw: { tvl_usd: p.tvl_usd, change_7d: p.change_7d, listed_at: p.listed_at, mcap_usd: p.mcap_usd, gecko_id: p.gecko_id, symbol: p.symbol },
      as_of: asOf, age,
      change: { raw: p.change_7d, clipped: ch.value, status: ch.status, note: ch.status === "unknown" ? "change_7d is null: momentum unknown, shown as unknown and never invented" : (ch.clipped ? "change_7d " + p.change_7d + "% clipped to " + ch.value + "%" : "change_7d " + p.change_7d + "%") },
      on_watchlist: watch.has(p.slug), floor_usd: num(snap.floor_usd), kind: "subject",
      // The board value is the refit's; the legacy value is kept beside it.
      implied_value_usd: 0,
      legacy: {
        implied_value_usd: Math.max(1, Math.round(v.value)),
        formula: hasCat
          ? "TVL x c^w x s^(1-w) = " + p.tvl_usd + " x " + v.c + "^" + v.w + " x " + v.s + "^" + (1 - v.w) + " = " + v.value
          : "TVL x s (w = 0) = " + p.tvl_usd + " x " + v.s + " = " + v.value,
        c: hasCat ? v.c : null, s: v.s, n: v.n, w: v.w, nearest_n: v.ss.n,
      },
      evidence: {
        // The legacy multiple evidence, kept under the benchmark it belongs to.
        formula: hasCat
          ? "TVL x c^w x s^(1-w) = " + p.tvl_usd + " x " + v.c + "^" + v.w + " x " + v.s + "^" + (1 - v.w) + " = " + v.value
          : "TVL x s (w = 0) = " + p.tvl_usd + " x " + v.s + " = " + v.value,
        // c, s and w keep full floating-point precision here; only prose rounds.
        c: hasCat ? v.c : null, s: v.s, n: v.n, w: v.w, nearest_n: v.ss.n,
        category_basis: p.category == null
          ? "the snapshot records no category for this protocol, so there is no same-category group: w = 0 and the value is the size median alone"
          : v.n === 0
            ? "category '" + p.category + "': no same-category peer in the reference library, so w = 0 and the value is the size median alone"
            : "category '" + p.category + "': " + v.n + " same-category peers, ordinary median of their mcap/TVL",
        size_basis: "the " + v.ss.n + " peers nearest in |ln(TVL ratio)| (slug breaks ties), ordinary median of their mcap/TVL",
        category_sample: catSample, nearest_sample: nearSample,
        c_median_object: catSample.find((x) => x.isMedian)?.slug ?? null,
        s_median_object: nearSample.find((x) => x.isMedian)?.slug ?? null,
        interval_p25_p75: {
          low: intervalLow, high: intervalHigh,
          basis: "the same log blend of each group's own 25th/75th percentile multiples: the category group when w > 0, the size group when w = 0. A readability band, not a confidence interval",
        },
        confidence,
        confidence_reason: "same-category sample n = " + nText + " (>=8 strong, >=3 medium, below that weak) with " + v.ss.n + " size peers behind s",
      },
      signals: {
        momentum_7d: ch.status === "unknown" ? "unknown" : ch.value + "% (7-day TVL change)",
        tracking_age: age.status === "unknown" ? "unknown" : Math.round(age.days as number) + " days",
        note: "the seven-day change and the tracking age feed the G and M factors, so they do move the estimate, with 1 when the input is missing",
      },
    };
  });
  // The second estimate, fitted on the same sample its folds use. The board
  // order stays the legacy order.
  // The refit trains and scores on the same 128-row library, minus excluded classes.
  const refitLib = pricedLibrary(snap);
  const testRows = testPopulation(refitLib, asOf);
  const ruled = symbolFiltered(snap.protocols, refitLib);
  const train = testPopulation(ruled.kept, asOf);
  const keep = new Set(train.map((r) => r.slug));
  const fit = fitRefit(train, true);
  const boot = bootstrap(train, rows.map((r) => ({ slug: r.slug, category: r.category, chains: r.chains, tvl: r.raw.tvl_usd, age: r.age.status === "known" ? r.age.days : null, change: r.raw.change_7d })), 120);
  const bandOf = new Map(boot.bands.map((b) => [b.slug, b]));
  for (const r of rows) {
    const d = decompose(fit, { category: r.category, chains: r.chains, tvl: r.raw.tvl_usd, age: r.age.status === "known" ? r.age.days : null, change: r.raw.change_7d });
    const sameCat = train.filter((t) => t.category === (r.category ?? "*") && t.slug !== r.slug);
    const compared = sameCat
      .slice()
      .sort((a, b) => Math.abs(Math.log(a.tvl / r.raw.tvl_usd)) - Math.abs(Math.log(b.tvl / r.raw.tvl_usd)) || (a.slug < b.slug ? -1 : 1))
      .slice(0, 3);
    const bd = bandOf.get(r.slug);
    r.refit = {
      implied_value_usd: d.value,
      rank: 0,
      log_prediction: d.predictionLog,
      factors: {
        g: d.g, m: d.m, log_g: d.log_g, log_m: d.log_m, log_sum: d.log_sum,
        base_log: d.base_log, base_value: d.base_value, value_exact: d.value_exact,
        change_raw: r.raw.change_7d, days_raw: r.age.status === "known" ? r.age.days : null,
      },
      factors_applied: true,
      decomposition: { intercept: d.intercept, size: d.size, chains: d.chains, category: d.category, categoryName: d.categoryName, firstChain: d.firstChain, firstName: d.firstName },
      components: d.components,
      category_peers: sameCat.length,
      weak_evidence: sameCat.length < 3,
      has_token_marker: r.raw.gecko_id != null || r.raw.symbol != null,
      family_has_marker: protocols.some((q) => q.slug !== r.slug && familyKey(q.slug) === familyKey(r.slug) && (q.gecko_id != null || q.symbol != null)),
      sibling_check: (() => {
        const word = String(r.slug).split("-")[0].toLowerCase();
        if (word.length < 3) return null;
        const hits = protocols.filter((q) => q.slug !== r.slug && String(q.slug).split("-")[0].toLowerCase() === word && (q.gecko_id != null || q.symbol != null));
        if (!hits.length) return null;
        return { word: word, matched: hits.slice(0, 3).map((q) => q.slug), via: hits.slice(0, 3).map((q) => (q.gecko_id ? "gecko " + String(q.gecko_id) : "symbol " + String(q.symbol))) };
      })(),
      comparables: compared.map((c) => ({ name: c.name, slug: c.slug, tvl_usd: c.tvl, mcap_usd: c.mcap })),
      signals: signalsFor({ change: r.raw.change_7d, age: r.age.status === "known" ? r.age.days : null, peerCount: sameCat.length }),
      rank_band: {
        p10: bd ? bd.p10 : 0, p90: bd ? bd.p90 : 0, median: bd ? bd.median : 0, top10: bd ? bd.top10 : 0,
        reps: boot.reps,
        note: "spread of the refit over " + boot.reps + " resampled refits (seed " + boot.seed + "): fit stability, not a probability of launching or of any place",
      },
    };
  }
  // The refit is the board: its value and rank are the ranked ones; the legacy
  // value stays beside it as the benchmark.
  rows.sort((a, b) => b.refit.implied_value_usd - a.refit.implied_value_usd || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => {
    r.rank = i + 1;
    r.refit.rank = i + 1;
    r.implied_value_usd = r.refit.implied_value_usd;
  });

  const validation = validate(lib, asOf);
  const families = contrastFamily(refitLib, testRows, keep);
  const dated = contrastDated(refitLib, testRows, keep, testPopulation(refitLib, asOf), snap);
  const refit = {
    training_rows: train.length,
    test_rows: testRows.length,
    symbol_rule: { dropped: ruled.dropped, note: "v10 removes a row whose symbol also sits on a larger-TVL record; ties on TVL are kept" },
    contrast: { family: families, dated, note: "v9 and v10 share the curve, the penalties, the symbols-filtered training rows and G and M. They differ only in the first-chain column of v10. Both are fitted and scored on the same held-out rows." },
    categories: fit.categories.length,
    coefficients: { intercept: fit.intercept, size: fit.size, chains: fit.chains, byCategory: fit.byCategory, byFirst: fit.byFirst },
    means: fit.means, sd: fit.sd,
    target: "ln(mcap/1e7) - ln G - ln M; prediction multiplies 1e7 * exp(log) * G * M, rounded once",
    factors: {
      G: "sqrt(1 + clip(change_7d, -50, 50)/100); 1 when change_7d is missing",
      M: "clip(((180 + days)/545)^0.2, 0.8, 1.2); 1 when the tracking start is missing",
      note: "days is the listed-tracking-age proxy, not a true pre-token history",
    },
    version: "V10: the size feature is ln(TVL/1e8) - 0.5 ln(1 + TVL/5e7), the category penalty is 10, and a training row whose symbol repeats a larger-TVL record is dropped. One more column per first listed chain, kept only when at least two distinct slugs carry it, enters with the same penalty 10. G and M act on the value, and the 120 resamples use the same code path. V9 is the same fit without the first-chain column.",
    selection_note: "chosen after exploring this snapshot: compare the folds below before trusting the ordering",
    ridge: { intercept: 0, size: 3, chains: 3, category: 10, firstChain: 10 },
    last_max_delta: fit.maxDelta,
    contrast_rows: { family: families.rows.length, dated: dated.rows.length },
    bootstrap: { reps: boot.reps, seed: boot.seed },
    methodology: "fits y = ln(mcap/1e7) - ln G - ln M on an intercept, the standardised size feature ln(TVL/1e8) - 0.5 ln(1 + TVL/5e7), standardised ln(1 + deduplicated chains), one 0/1 column per training category and one 0/1 on the first listed chain; ridge diag(0,3,3,10,...), 20 weighted least-squares passes, Huber weights at ln3, and G x M multiplied back once at prediction. Every first-chain column carries the same penalty, and a label with fewer than two distinct slugs gets no column.",
  };
  return {
    rows, excluded, refit,
    summary: {
      as_of: asOf, protocols: protocols.length, watchlist: watch.size,
      candidates: rows.length, excluded: excluded.length,
      watchlist_on_board: rows.filter((r) => r.on_watchlist).length,
      library: lib.length, library_before_dedupe: library.length,
      as_of_used: asOf,
    },
    validation,
  };
}

// ---------------------------------------------------------------- B. leave-one-out

export interface LooMetric { name: string; e: number; folded: number; within3x: number; n: number; note: string }

type Mode = "tvl" | "cat" | "size" | "mix" | "adj";

// One prediction of `target` from `others`, exactly the live rule; `adj` is
// the mixed rule with volatility and tracking-age added to the size distance.
function predict(mode: Mode, target: RawProtocol, others: RawProtocol[], asOf: string): number {
  const peers = peersOf(target, others);
  if (mode === "tvl") return target.tvl_usd * 1;
  if (mode === "cat") {
    const same = peers.filter((q) => q.category === target.category);
    const c = same.length >= 3 ? median(same.map(mult)) : median(peers.map(mult));
    return Number.isFinite(c) ? target.tvl_usd * c : target.tvl_usd;
  }
  if (mode === "size") {
    const ss = sOf(target, peers);
    return target.tvl_usd * (Number.isFinite(ss.s) ? ss.s : 1);
  }
  if (mode === "mix") return valueOf(target, others).value;
  // adj: size distance gains 0.25*min(2,|ln((30+ageA)/(30+ageB))|) + 0.25*|cA-cB|/25,
  // each term 0 when either side is unknown.
  const cA = clip7d(target.change_7d).value;
  const ageA = ageDays(target, asOf);
  const d = (q: RawProtocol) => {
    const ageB = ageDays(q, asOf);
    const ageTerm = ageA != null && ageB != null ? 0.25 * Math.min(2, Math.abs(Math.log((30 + ageA) / (30 + ageB)))) : 0;
    const chg = target.change_7d == null || q.change_7d == null ? 0 : (0.25 * Math.abs(clip7d(q.change_7d).value - cA)) / 25;
    return Math.abs(Math.log(q.tvl_usd / target.tvl_usd)) + ageTerm + chg;
  };
  const near = peers.slice().sort((x, y) => d(x) - d(y) || (x.slug < y.slug ? -1 : 1)).slice(0, 15);
  const ss = median(near.map(mult));
  const cc = cOf(target, peers);
  const n = cc.n, w = n / (n + 5);
  const c = n > 0 && Number.isFinite(cc.c) ? cc.c : NaN;
  return Number.isFinite(c)
    ? Math.exp(Math.log(target.tvl_usd) + w * Math.log(c) + (1 - w) * Math.log(ss))
    : Math.exp(Math.log(target.tvl_usd) + Math.log(ss));
}

// Tracking age in days, measured from snapshot.as_of to listed_at. A missing or
// unusable listed_at returns null and contributes 0 to any distance.
export function ageDays(p: RawProtocol, asOf: string): number | null {
  if (!p.listed_at) return null;
  const d = (Date.parse(asOf + "T00:00:00Z") - Date.parse(p.listed_at + "T00:00:00Z")) / 864e5;
  return Number.isFinite(d) && d >= 0 ? d : null;
}

// Every reference protocol is held out of its own peer set in turn; the error
// is |ln(predicted/actual)|, its median is e, and the 3x count is the share
// inside one order-of-magnitude band.
export function validate(lib: RawProtocol[], asOf: string): { metrics: LooMetric[]; chosen: Mode; note: string } {
  const metrics: LooMetric[] = [];
  for (const mode of ["tvl", "cat", "size", "mix", "adj"] as Mode[]) {
    const errs: number[] = [];
    let within = 0, total = 0;
    for (const target of lib) {
      const others = lib.filter((q) => q.slug !== target.slug);
      const pred = predict(mode, target, others, asOf);
      if (!(pred > 0) || !Number.isFinite(pred)) continue;
      total++;
      const e = Math.abs(Math.log(pred / (target.mcap_usd as number)));
      errs.push(e);
      if (e <= Math.log(3)) within++;
    }
    const e = median(errs);
    metrics.push({ name: mode, e: r6(e), folded: r6(Math.exp(e)), within3x: within, n: total, note: LOO_NOTE[mode] });
  }
  const mix = metrics.find((x) => x.name === "mix")!;
  const adj = metrics.find((x) => x.name === "adj")!;
  const chosen: Mode = adj.e <= mix.e ? "adj" : "mix";
  return {
    metrics, chosen,
    note: "e = median |ln(predicted/actual)| over all " + mix.n + " reference protocols, each valued with itself and any peer sharing its gecko_id or symbol removed; folded = exp(e) is the typical error in multiples; within3x counts predictions inside one 3x band. adj is chosen only when its e is not worse than the plain mix.",
  };
}

const LOO_NOTE: Record<Mode, string> = {
  tvl: "implied value = TVL exactly: the naive baseline",
  cat: "same-category median multiple, falling back to the whole-library median when a category has fewer than 3 peers",
  size: "median multiple of the 15 nearest peers by |ln(TVL ratio)|",
  mix: "the live rule: c^w * s^(1-w) with w = n/(n+5)",
  adj: "the live rule with tracking age and 7-day change added to the size distance",
};

export default buildRadar;