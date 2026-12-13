// lib/refit.ts - the board model: a Huber ridge conditional estimate.
// V10 fits the size curve ln(TVL/1e8) - 0.5 ln(1 + TVL/5e7) with a category penalty of 10 and
// one column per first listed chain. V9 is the same fit without that column: same curve, same
// penalties, same symbol-filtered training rows, same G and M. The two differ by one block only.
//
// Target  y = ln(market cap / 1e7) - ln G - ln M   (G = sqrt(1+clip(7d,-50,50)/100),
//         M = clip(((180+days)/545)^0.2, 0.8, 1.2); a missing 7d or days gives 1).
// Features 1, z(ln(TVL/1e8)), z(ln(1 + deduplicated chain count)), one 0/1 column
//          per category seen in training, then (V10) one 0/1 column per first listed
//          chain with at least two distinct slugs behind it. z() uses training moments only.
// Fit     ridge diag(0,3,3,5,...); 20 solves. The FIRST solve is the ordinary
//          least-squares fit (every row weight 1); the next 19 reweight with
//          Huber (1 inside |r| <= ln3, ln3/|r| beyond).
// Value   round(exp(prediction) * 1e7 * G * M); the factors are multiplied back once,
//         and the rounding happens a single time at the end. G and M are exploratory
//         adjustments compared on this snapshot, not a forward backtest.
//
// Split   every fold starts from the full deduplicated priced library (128 rows) with
//          the seven excluded classes (bridges, liquid staking, restaked BTC, CEX)
//          removed, so V9 and V10 train and are scored on exactly the same rows.
//
// Ablation  the same ridge fit with G = M = 1, i.e. the raw ln(market cap / 1e7)
//          target and no factor layer. It is the V2 comparison kept beside the live
//          value; the live board, folds and resampling all use the factor model.

import { createHash } from "node:crypto";
import { valueOf, ageDays, type RawProtocol, type Snapshot } from "./model.ts";

export const EXCLUDED_CLASSES = new Set([
  "Bridge", "Canonical Bridge", "Cross Chain Bridge",
  "Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX",
]);

export const RIDGE = { intercept: 0, size: 3, chains: 3, category: 10, age: 3, change: 3, missing: 0 };
// Both v9 and v10 drop a row whose symbol repeats a larger-TVL record before any fit.
export type Model = "v9" | "v10";
export function sizeRaw(tvl: number, _mode: Model = "v10"): number { return Math.log(tvl / 1e8) - 0.5 * Math.log(1 + tvl / 5e7); }
const penaltyOf = (_mode: Model) => RIDGE;
export const SOLVES = 20;
export const HUBER = Math.log(3);

const sha256Hex = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");

export interface TrainingRow {
  slug: string;
  name: string;
  category: string;
  chains: number;
  first: string;
  tvl: number;
  mcap: number;
  change: number | null;
  age: number | null;
}

// The full deduplicated priced library: every protocol with a recorded token,
// positive market cap and positive TVL. Both models and both training sets are
// carved from this, so a fold never borrows rows it was not given.
export function pricedLibrary(snap: Snapshot): RawProtocol[] {
  const cand = snap.protocols.filter((p) => (p.gecko_id != null || p.symbol != null) && p.mcap_usd != null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const seenG = new Set<string>();
  const seenS = new Set<string>();
  const out: RawProtocol[] = [];
  for (const p of cand.slice().sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))) {
    if (p.gecko_id) { if (seenG.has(p.gecko_id)) continue; seenG.add(p.gecko_id); }
    if (p.symbol) { if (seenS.has(p.symbol)) continue; seenS.add(p.symbol); }
    out.push(p);
  }
  return out.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

export function asTraining(p: RawProtocol, asOf: string): TrainingRow {
  return {
    slug: p.slug, name: p.name, category: p.category ?? "*",
    chains: new Set(p.chains).size, first: p.chains[0] ?? '', tvl: p.tvl_usd, mcap: p.mcap_usd as number,
    change: p.change_7d, age: ageDays(p, asOf),
  };
}

// The test population: the library minus the classes the board never ranks.
export function testPopulation(library: RawProtocol[], asOf: string): TrainingRow[] {
  return library.filter((p) => !EXCLUDED_CLASSES.has(p.category ?? "")).map((p) => asTraining(p, asOf));
}

export interface Fit {
  intercept: number;
  size: number;
  chains: number;
  byCategory: Record<string, number>;
  byFirst: Record<string, number>;
  age: number | null;
  change: number | null;
  means: { size: number; chains: number; age: number; change: number };
  sd: { size: number; chains: number };
  missing: { age: number; change: number };
  n: number;
  categories: string[];
  firsts: string[];
  augmented: boolean;
  adjusted: boolean;
  mode: Model;
  maxDelta: number;
  firstSolveWeighted: boolean;
}

export function moments(rows: TrainingRow[], mode: Model = "v10") {
  if (!rows.length) return { sizeMean: 0, sizeSd: 1, chainsMean: 0, chainsSd: 1, ageFill: 0, changeFill: 0 };
  const xs = rows.map((r) => sizeRaw(r.tvl, mode));
  const cs = rows.map((r) => Math.log(1 + r.chains));
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const ms = mean(xs), mc = mean(cs);
  const sd = (v: number[], m: number) => Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length) || 1;
  const known = (f: (r: TrainingRow) => number | null) => rows.map(f).filter((v): v is number => v != null);
  const mAge = mean(known((r) => r.age));
  const mChg = mean(known((r) => r.change));
  return { sizeMean: ms, sizeSd: sd(xs, ms), chainsMean: mc, chainsSd: sd(cs, mc), ageFill: mAge || 0, changeFill: mChg || 0 };
}

const asinh = (x: number) => Math.asinh(x);
const clipC = (v: number) => Math.max(-50, Math.min(50, v));

// Bounded multipliers that let TVL, 7-day change and tracking age all move the
// live value. Each is 1 when its input is missing, so a missing field never
// invents movement; the raw null stays in the row for the page to show.
//   G = sqrt(1 + clip(change_7d, -50, 50)/100)   ~0.71..1.22
//   M = clip(((180 + days)/545)^0.2, 0.8, 1.2)   days is the listed-age proxy
export function factorG(change: number | null): number {
  if (change == null || !Number.isFinite(change)) return 1;
  return Math.sqrt(1 + clipC(change) / 100);
}
export function factorM(days: number | null): number {
  if (days == null || !Number.isFinite(days) || days < 0) return 1;
  return Math.max(0.8, Math.min(1.2, Math.pow((180 + days) / 545, 0.2)));
}

function solve(A: number[][], b: number[]): number[] {
  const k = b.length;
  const M = A.map((row, i) => row.concat([b[i]]));
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) continue;
    const t = M[c]; M[c] = M[p]; M[p] = t;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (!f) continue;
      for (let q = c; q <= k; q++) M[r][q] -= f * M[c][q];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[k] / row[i]));
}

// Fit on training rows. Target (v3): ln(mcap/1e7) - ln G - ln M when `adjust`.
// First solve: plain least squares, every weight 1; then 19 Huber reweightings.
// The V2 comparison fits the raw ln(mcap/1e7) with G = M = 1. `augmented` is the
// superseded two-extra-column fit, kept only so callers can inspect it; the board
// and all folds use the factor model.
export function fitModel(rows: TrainingRow[], adjust = true, augmented = false, mode: Model = "v10"): Fit {
  const cats = [...new Set(rows.map((r) => r.category))].sort();
  const m = moments(rows, mode), ridge = penaltyOf(mode);
  const n = rows.length;
  // First listed chain, a proxy that only reflects the order of the snapshot list
  // and never a claim about a main chain. A column needs at least two distinct
  // slugs behind it, so one repeated bootstrap draw can never earn a coefficient.
  const seen: Record<string, Set<string>> = {};
  if (mode === "v10") for (const r of rows) if (r.first) (seen[r.first] ??= new Set()).add(r.slug);
  const firsts = Object.keys(seen).filter((k) => seen[k].size >= 2).sort();
  const p = 3 + cats.length + firsts.length + (augmented ? 2 + 2 : 0);
  const pen = [ridge.intercept, ridge.size, ridge.chains].concat(cats.map(() => ridge.category), firsts.map(() => ridge.category));
  const augPen = [RIDGE.age, RIDGE.change, RIDGE.missing, RIDGE.missing];
  const feature = (r: TrainingRow): number[] => {
    const base = [1,
      (sizeRaw(r.tvl, mode) - m.sizeMean) / m.sizeSd,
      (Math.log(1 + r.chains) - m.chainsMean) / m.chainsSd,
    ].concat(cats.map((c) => (c === r.category ? 1 : 0)), firsts.map((c) => (c === r.first ? 1 : 0)));
    if (!augmented) return base;
    const ageVal = r.age == null ? Math.log(1 + m.ageFill / 30) : Math.log(1 + r.age / 30);
    const chgVal = r.change == null ? asinh(m.changeFill / 5) : asinh(clipC(r.change) / 5);
    return base.concat([ageVal, chgVal, r.age == null ? 1 : 0, r.change == null ? 1 : 0]);
  };
  const x = rows.map(feature);
  // v3 removes the movement the factors explain, so G and M can be multiplied
  // back once at prediction time. The V2 comparison (adjust = false) fits raw.
  const y = rows.map((r) => Math.log(r.mcap / 1e7) - (adjust ? Math.log(factorG(r.change)) + Math.log(factorM(r.age)) : 0));
  let beta = new Array(p).fill(1);
  let maxDelta = 0;
  for (let it = 0; it < SOLVES; it++) {
    // First solve is unweighted; later solves use Huber weights from the
    // residuals of the solve before them.
    const wts = new Array(n).fill(1);
    if (it > 0) {
      for (let i = 0; i < n; i++) {
        const r = y[i] - x[i].reduce((a, v, j) => a + v * beta[j], 0);
        wts[i] = Math.abs(r) <= HUBER ? 1 : HUBER / Math.abs(r);
      }
    }
    const A: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
    const rhs: number[] = new Array(p).fill(0);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < p; a++) {
        if (x[i][a] === 0) continue;
        rhs[a] += wts[i] * x[i][a] * y[i];
        for (let b = 0; b < p; b++) A[a][b] += wts[i] * x[i][a] * x[i][b];
      }
    }
    const firstEnd = 3 + cats.length + firsts.length;
    for (let a = 0; a < p; a++) A[a][a] += a < firstEnd ? pen[a] : augPen[a - firstEnd];
    const next = solve(A, rhs);
    maxDelta = Math.max(...next.map((v, j) => Math.abs(v - beta[j])));
    beta = next;
  }
  const byCategory: Record<string, number> = {};
  cats.forEach((c, i) => { byCategory[c] = beta[3 + i]; });
  const byFirst: Record<string, number> = {};
  firsts.forEach((c, i) => { byFirst[c] = beta[3 + cats.length + i]; });
  const base = 3 + cats.length + firsts.length;
  return {
    intercept: beta[0], size: beta[1], chains: beta[2], byCategory, byFirst,
    age: augmented ? beta[base] : null, change: augmented ? beta[base + 1] : null,
    adjusted: adjust,
    means: { size: m.sizeMean, chains: m.chainsMean, age: m.ageFill, change: m.changeFill },
    sd: { size: m.sizeSd, chains: m.chainsSd },
    missing: augmented ? { age: beta[base + 2], change: beta[base + 3] } : { age: 0, change: 0 },
    n, categories: cats, firsts, augmented, mode, maxDelta, firstSolveWeighted: false,
  };
}

export interface Decomposition {
  intercept: number;
  size: number;
  chains: number;
  category: number;
  categoryName: string | null;
  firstChain: number;
  firstName: string | null;
  age: number | null;
  change: number | null;
  // The factor layer: the exact multipliers and the log space they add.
  g: number;
  m: number;
  log_g: number;
  log_m: number;
  log_sum: number;      // ln G + ln M, the part the factors contribute
  base_log: number;     // the ridge prediction before the factors
  predictionLog: number; // base_log + log_sum, the number that becomes dollars
  base_value: number;    // 1e7 * exp(base_log), unrounded
  value_exact: number;   // 1e7 * exp(predictionLog), unrounded
  value: number;         // rounded once, the board figure
  components: { feature: string; raw: number; z: number; contribution: number }[];
}

// Value one subject with a fit whose moments came from training rows only. The
// factor multipliers are applied here, after the ridge terms, so every path
// (board, folds, resampling) passes through the same code.
export function decompose(fit: Fit, row: { category: string | null; chains: string[] | number; tvl: number; first?: string | null; age?: number | null; change?: number | null }): Decomposition {
  const chains = typeof row.chains === "number" ? row.chains : new Set(row.chains).size;
  const sizeValue = sizeRaw(row.tvl, fit.mode);
  const chainsRaw = Math.log(1 + chains);
  const zSize = (sizeValue - fit.means.size) / fit.sd.size;
  const zChains = (chainsRaw - fit.means.chains) / fit.sd.chains;
  const cat = row.category ?? null;
  const catCoef = cat != null && fit.byCategory[cat] !== undefined ? fit.byCategory[cat] : 0;
  // An array keeps its order, so its head is the first listed chain. A bare count
  // falls back to the row's own `first` field; an unseen or thin first chain adds 0.
  const first = typeof row.chains === "number" ? row.first ?? null : row.chains[0] ?? null;
  const firstCoef = first != null && fit.byFirst[first] !== undefined ? fit.byFirst[first] : 0;
  const parts = [
    { feature: "intercept", raw: 1, z: 0, contribution: fit.intercept },
    { feature: "ln(TVL/1e8) - 0.5 ln(1 + TVL/5e7), standardised", raw: sizeValue, z: zSize, contribution: fit.size * zSize },
    { feature: "ln(1 + chains), standardised", raw: chainsRaw, z: zChains, contribution: fit.chains * zChains },
    { feature: "category " + (cat ?? "(none, no column)"), raw: catCoef === 0 ? 0 : 1, z: 0, contribution: catCoef },
    { feature: "first listed chain " + (first ?? "(none, no column)"), raw: firstCoef === 0 ? 0 : 1, z: 0, contribution: firstCoef },
  ];
  let ageC: number | null = null, chgC: number | null = null;
  const age = row.age ?? null, change = row.change ?? null;
  if (fit.augmented) {
    const ageVal = age == null ? Math.log(1 + fit.means.age / 30) : Math.log(1 + age / 30);
    const chgVal = change == null ? asinh(fit.means.change / 5) : asinh(clipC(change) / 5);
    ageC = (fit.age as number) * ageVal + (age == null ? fit.missing.age : 0);
    chgC = (fit.change as number) * chgVal + (change == null ? fit.missing.change : 0);
    parts.push({ feature: "ln(1 + days/30)" + (age == null ? " (filled)" : ""), raw: ageVal, z: 0, contribution: ageC });
    parts.push({ feature: "asinh(clip(7d,+-50)/5)" + (change == null ? " (filled)" : ""), raw: chgVal, z: 0, contribution: chgC });
  }
  const baseLog = parts.reduce((a, q) => a + q.contribution, 0);
  const g = fit.adjusted ? factorG(change) : 1;
  const m = fit.adjusted ? factorM(age) : 1;
  const logSum = Math.log(g) + Math.log(m);
  parts.push({ feature: "G: sqrt(1 + clip(7d,-50,50)/100)" + (change == null ? " (missing, 1)" : ""), raw: g, z: 0, contribution: Math.log(g) });
  parts.push({ feature: "M: ((180 + days)/545)^0.2, clipped 0.8-1.2" + (age == null ? " (missing, 1)" : ""), raw: m, z: 0, contribution: Math.log(m) });
  const predictionLog = baseLog + logSum;
  const exact = 1e7 * Math.exp(predictionLog);
  return {
    intercept: fit.intercept, size: fit.size * zSize, chains: fit.chains * zChains,
    category: catCoef, categoryName: cat, firstChain: firstCoef, firstName: first, age: ageC, change: chgC,
    g, m, log_g: Math.log(g), log_m: Math.log(m), log_sum: logSum,
    base_log: baseLog, predictionLog, base_value: 1e7 * Math.exp(baseLog), value_exact: exact,
    value: Math.round(exact), components: parts,
  };
}

// ---------------------------------------------------------------- evaluation

export const absLog = (pred: number, actual: number) => Math.abs(Math.log(pred / actual));
const medianOf = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const a = xs.slice().sort((p, q) => p - q), m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
export function familyKey(slug: string): string {
  return slug.toLowerCase().replace(/[- ]v?[0-9]+(\.[0-9]+)*$/, "");
}
export function familyBucket(slug: string): number {
  return parseInt(sha256Hex(familyKey(slug)).slice(0, 8), 16) % 5;
}
// The rule both v9 and v10 share: a library row whose symbol also sits on a larger-TVL record is dropped.
export function symbolFiltered(pool: RawProtocol[], library: RawProtocol[]): { kept: RawProtocol[]; dropped: { slug: string; symbol: string; rival: string }[] } {
  const kept: RawProtocol[] = [], dropped: { slug: string; symbol: string; rival: string }[] = [];
  for (const p of library) {
    const sym = p.symbol ?? null;
    const rival = sym == null ? undefined : pool.find((q) => q.tvl_usd > p.tvl_usd && (q.symbol ?? null) === sym);
    if (rival) dropped.push({ slug: p.slug, symbol: sym as string, rival: rival.slug });
    else kept.push(p);
  }
  return { kept, dropped };
}
export interface ModelScore { name: string; targets: number; median_exp: number; p80_exp: number; within_3x: number; order_hits: number; pairs: number }
export interface ComparisonRow { slug: string; actual: number; v9: number; v10: number; fold: number }
type ScoreRows = { fold: number; actual: number; pred: number }[];
const q80 = (xs: number[]): number => { if (!xs.length) return NaN; const a = xs.slice().sort((p, z) => p - z); return a[Math.min(a.length - 1, Math.ceil(0.8 * (a.length - 1)))]; };
const scoreOf = (name: string, pairs: ScoreRows): ModelScore => {
  const errs = pairs.map((p) => absLog(p.pred, p.actual));
  let hits = 0, total = 0;
  const byFold = new Map<number, ScoreRows>();
  pairs.forEach((p) => byFold.set(p.fold, (byFold.get(p.fold) ?? []).concat([p])));
  for (const g of byFold.values()) for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) {
    if (g[x].actual === g[y].actual) continue;
    total++;
    if ((g[x].pred - g[y].pred) * (g[x].actual - g[y].actual) > 0) hits++;
  }
  return { name, targets: pairs.length, median_exp: +Math.exp(medianOf(errs)).toFixed(5), p80_exp: +Math.exp(q80(errs)).toFixed(3),
    within_3x: errs.filter((e) => e <= Math.log(3)).length, order_hits: hits, pairs: total };
};
// Two fits on one held-out set: V9 and V10 share the curve, the penalties, the symbol-filtered
// training rows and the factors. They differ only in the first-chain block, so both are fitted
// on the same training rows and the caller passes one filtered list.
const predictPair = (held: TrainingRow[], v9: TrainingRow[], v10: TrainingRow[], fold: number, lib: Map<string, RawProtocol>, out: ComparisonRow[], s7: ScoreRows, s8: ScoreRows) => {
  const f7 = fitModel(v10, true, false, "v9"), f8 = fitModel(v10, true, false, "v10");
  for (const h of held) {
    const raw = lib.get(h.slug);
    if (!raw) continue;
    const subject = { category: raw.category, chains: raw.chains, tvl: raw.tvl_usd, age: h.age, change: h.change };
    const p7 = decompose(f7, subject).value, p8 = decompose(f8, subject).value;
    s7.push({ fold, actual: h.mcap, pred: p7 });
    s8.push({ fold, actual: h.mcap, pred: p8 });
    out.push({ slug: h.slug, actual: h.mcap, v9: p7, v10: p8, fold });
  }
};
const survivors = (rows: TrainingRow[], keep: Set<string>) => rows.filter((r) => keep.has(r.slug));
// Family half: the same sha256 buckets, both sides held out on the same rows.
export function contrastFamily(library: RawProtocol[], rows: TrainingRow[], keep: Set<string>): { v9: ModelScore; v10: ModelScore; targets: number; rows: ComparisonRow[] } {
  const lib = new Map(library.map((p) => [p.slug, p]));
  const out: ComparisonRow[] = [], s7: ScoreRows = [], s8: ScoreRows = [];
  for (let b = 0; b < 5; b++) {
    const inFold = new Set(library.filter((p) => familyBucket(p.slug) === b).map((p) => p.slug));
    const train = rows.filter((r) => !inFold.has(r.slug));
    predictPair(rows.filter((r) => familyBucket(r.slug) === b), train, survivors(train, keep), b, lib, out, s7, s8);
  }
  return { v9: scoreOf("family / v9", s7), v10: scoreOf("family / v10", s8), targets: s8.length, rows: out };
}
// Dated half: five boundaries cut the clean population by its listing dates, three blocks are held out.
// A block is every row whose date is at or after the start and before the end, so one day stays whole.
export function contrastDated(library: RawProtocol[], rows: TrainingRow[], keep: Set<string>, population: TrainingRow[], snap: Snapshot): { v9: ModelScore; v10: ModelScore; targets: number; blocks: { start: string; end: string | null; held: number }[]; rows: ComparisonRow[] } {
  const lib = new Map(library.map((p) => [p.slug, p]));
  const dateOf = (r: TrainingRow) => lib.get(r.slug)?.listed_at ?? snapBy.get(r.slug)?.listed_at ?? null;
  const snapBy = new Map<string, RawProtocol>(snap.protocols.map((p) => [p.slug, p]));
  const dated = population.filter((r) => dateOf(r) != null).sort((x, y) => (dateOf(x)! < dateOf(y)! ? -1 : dateOf(x)! > dateOf(y)! ? 1 : 0));
  const n = dated.length, cutAt = (i: number) => dateOf(dated[Math.floor((n * i) / 6)]);
  const starts = [3, 4, 5].map(cutAt), ends = [cutAt(4), cutAt(5), null] as (string | null)[];
  const out: ComparisonRow[] = [], s7: ScoreRows = [], s8: ScoreRows = [], blocks: { start: string; end: string | null; held: number }[] = [];
  for (let b = 0; b < 3; b++) {
    const start = starts[b] as string, end = ends[b];
    const band = dated.filter((r) => dateOf(r)! >= start && (end == null || dateOf(r)! < end));
    const held = band;
    const fams = new Set(band.map((h) => familyKey(h.slug)));
    const earlier = rows.filter((r) => { const t = dateOf(r); return t != null && t < start && !fams.has(familyKey(r.slug)); });
    // the symbol rule inside this block looks only at records dated before the block starts
    const pool = snap.protocols.filter((p) => p.listed_at != null && p.listed_at < start);
    const ruled = new Set(symbolFiltered(pool, earlier.map((r) => lib.get(r.slug))).kept.map((p) => p.slug));
    blocks.push({ start, end, held: held.length });
    if (held.length) predictPair(held, earlier, earlier.filter((r) => ruled.has(r.slug)), b, lib, out, s7, s8);
  }
  return { v9: scoreOf("dated / v9", s7), v10: scoreOf("dated / v10", s8), targets: s8.length, blocks, rows: out };
}

export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export function bootstrap(
  rows: TrainingRow[],
  subjects: { slug: string; category: string | null; chains: string[]; tvl: number; age: number | null; change: number | null }[],
  reps = 120,
  seed = 20261114,
): { bands: Band[]; reps: number; seed: number } {
  const rand = lcg(seed);
  const ranks: number[][] = subjects.map(() => []);
  const top = new Array(subjects.length).fill(0);
  for (let b = 0; b < reps; b++) {
    const sample: TrainingRow[] = [];
    for (let i = 0; i < rows.length; i++) sample.push(rows[Math.floor(rand() * rows.length)]);
    const fit = fitModel(sample, true);
    const values = subjects.map((s) => decompose(fit, { category: s.category, chains: s.chains, tvl: s.tvl, age: s.age, change: s.change }).value);
    const order = subjects.map((s, i) => ({ i, v: values[i] })).sort((x, y) => y.v - x.v || (subjects[x.i].slug < subjects[y.i].slug ? -1 : 1));
    order.forEach((o, r) => { ranks[o.i].push(r + 1); if (r < 10) top[o.i]++; });
  }
  const q = (xs: number[], f: number) => { const a = xs.slice().sort((p, z) => p - z); return a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))]; };
  const bands: Band[] = subjects.map((s, i) => ({ slug: s.slug, p10: q(ranks[i], 0.1), p90: q(ranks[i], 0.9), median: q(ranks[i], 0.5), top10: top[i] }));
  return { bands, reps, seed };
}
// ---------------------------------------------------------------- review signals

export interface Signal { kind: "growth" | "age" | "missing" | "peers" | "thin"; text: string }

// The row's own recorded figures, read from the test population. Growth and
// tracking age only decide when to look again; they never enter the value.
export function signalsFor(p: { change: number | null; age: number | null; peerCount: number }): Signal[] {
  const out: Signal[] = [];
  if (p.change == null) out.push({ kind: "missing", text: "seven-day change is not in the snapshot: review the project page before acting" });
  else if (Math.abs(p.change) >= 10) out.push({ kind: "growth", text: "tracked value moved " + p.change.toFixed(2) + "% in seven days: a large move, re-check on the next snapshot" });
  else out.push({ kind: "growth", text: "tracked value moved " + p.change.toFixed(2) + "% in seven days: inside the usual drift" });
  if (p.age == null) out.push({ kind: "missing", text: "tracking start is not recorded: age unknown, never assumed young" });
  else if (p.age < 90) out.push({ kind: "age", text: "tracked only " + Math.round(p.age) + " days: too young to read its multiple as steady" });
  else out.push({ kind: "age", text: "tracked " + Math.round(p.age) + " days: enough to read a multiple, still not a forecast" });
  if (p.peerCount < 3) out.push({ kind: "thin", text: "fewer than three same-category peers in the test population: weak evidence" });
  else out.push({ kind: "peers", text: p.peerCount + " same-category peers in the test population" });
  return out;
}