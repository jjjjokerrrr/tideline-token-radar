// lib/refit.ts - the refit model, an independent estimate beside the legacy one.
//
// Target  y = ln(market cap / 1e7)
// Features 1, z(ln(TVL/1e8)), z(ln(1 + deduplicated chain count)), one 0/1 column
//          per category seen in training. z() uses training moments only.
// Fit     ridge diag(0,3,3,5,...); 20 solves. The FIRST solve is the ordinary
//          least-squares fit (every row weight 1); the next 19 reweight with
//          Huber (1 inside |r| <= ln3, ln3/|r| beyond).
// Value   round(exp(prediction) * 1e7).
//
// Split   every fold starts from the full deduplicated priced library (128 rows).
//          OLD trains on that fold's own training subset, excluded classes included.
//          NEW trains and both models are scored on the test set with the seven
//          excluded classes (bridges, liquid staking, restaked BTC, CEX) removed.
//
// Ablation  the same ridge with two more columns, ln(1 + days/30) and
//          asinh(clip(7d change, -50, 50)/5). Imputation values come from the
//          training set only; a missing value gets its training fill plus a
//          missing flag. The columns are a comparison, never the live value.

import { createHash } from "node:crypto";
import { valueOf, ageDays, type RawProtocol, type Snapshot } from "./model.ts";

export const EXCLUDED_CLASSES = new Set([
  "Bridge", "Canonical Bridge", "Cross Chain Bridge",
  "Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX",
]);

export const RIDGE = { intercept: 0, size: 3, chains: 3, category: 5, age: 3, change: 3, missing: 0 };
export const SOLVES = 20;
export const HUBER = Math.log(3);

const sha256Hex = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");

export interface TrainingRow {
  slug: string;
  name: string;
  category: string;
  chains: number;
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
    chains: new Set(p.chains).size, tvl: p.tvl_usd, mcap: p.mcap_usd as number,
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
  age: number | null;
  change: number | null;
  means: { size: number; chains: number; age: number; change: number };
  sd: { size: number; chains: number };
  missing: { age: number; change: number };
  n: number;
  categories: string[];
  augmented: boolean;
  maxDelta: number;
  firstSolveWeighted: boolean;
}

export function moments(rows: TrainingRow[]) {
  if (!rows.length) return { sizeMean: 0, sizeSd: 1, chainsMean: 0, chainsSd: 1, ageFill: 0, changeFill: 0 };
  const xs = rows.map((r) => Math.log(r.tvl / 1e8));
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

// Fit on training rows. First solve: plain least squares, every weight 1.
// Then 19 Huber reweightings. `augmented` adds the age and change columns.
export function fitModel(rows: TrainingRow[], augmented = false): Fit {
  const cats = [...new Set(rows.map((r) => r.category))].sort();
  const m = moments(rows);
  const n = rows.length;
  const p = 3 + cats.length + (augmented ? 2 + 2 : 0);
  const pen = [RIDGE.intercept, RIDGE.size, RIDGE.chains].concat(cats.map(() => RIDGE.category));
  const augPen = [RIDGE.age, RIDGE.change, RIDGE.missing, RIDGE.missing];
  const feature = (r: TrainingRow): number[] => {
    const base = [1,
      (Math.log(r.tvl / 1e8) - m.sizeMean) / m.sizeSd,
      (Math.log(1 + r.chains) - m.chainsMean) / m.chainsSd,
    ].concat(cats.map((c) => (c === r.category ? 1 : 0)));
    if (!augmented) return base;
    const ageVal = r.age == null ? Math.log(1 + m.ageFill / 30) : Math.log(1 + r.age / 30);
    const chgVal = r.change == null ? asinh(m.changeFill / 5) : asinh(clipC(r.change) / 5);
    return base.concat([ageVal, chgVal, r.age == null ? 1 : 0, r.change == null ? 1 : 0]);
  };
  const x = rows.map(feature);
  const y = rows.map((r) => Math.log(r.mcap / 1e7));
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
        rhs[a] += wts[i] * x[i][a] * y[i];
        for (let b = 0; b < p; b++) A[a][b] += wts[i] * x[i][a] * x[i][b];
      }
    }
    for (let a = 0; a < p; a++) A[a][a] += a < 3 + cats.length ? pen[a] : augPen[a - 3 - cats.length];
    const next = solve(A, rhs);
    maxDelta = Math.max(...next.map((v, j) => Math.abs(v - beta[j])));
    beta = next;
  }
  const byCategory: Record<string, number> = {};
  cats.forEach((c, i) => { byCategory[c] = beta[3 + i]; });
  const base = 3 + cats.length;
  return {
    intercept: beta[0], size: beta[1], chains: beta[2], byCategory,
    age: augmented ? beta[base] : null, change: augmented ? beta[base + 1] : null,
    means: { size: m.sizeMean, chains: m.chainsMean, age: m.ageFill, change: m.changeFill },
    sd: { size: m.sizeSd, chains: m.chainsSd },
    missing: augmented ? { age: beta[base + 2], change: beta[base + 3] } : { age: 0, change: 0 },
    n, categories: cats, augmented, maxDelta, firstSolveWeighted: false,
  };
}

export interface Decomposition {
  intercept: number;
  size: number;
  chains: number;
  category: number;
  categoryName: string | null;
  age: number | null;
  change: number | null;
  predictionLog: number;
  value: number;
  components: { feature: string; raw: number; z: number; contribution: number }[];
}

// Value one subject with a fit whose moments came from training rows only.
export function decompose(fit: Fit, row: { category: string | null; chains: string[] | number; tvl: number; age?: number | null; change?: number | null }): Decomposition {
  const chains = typeof row.chains === "number" ? row.chains : new Set(row.chains).size;
  const sizeRaw = Math.log(row.tvl / 1e8);
  const chainsRaw = Math.log(1 + chains);
  const zSize = (sizeRaw - fit.means.size) / fit.sd.size;
  const zChains = (chainsRaw - fit.means.chains) / fit.sd.chains;
  const cat = row.category ?? null;
  const catCoef = cat != null && fit.byCategory[cat] !== undefined ? fit.byCategory[cat] : 0;
  const parts = [
    { feature: "intercept", raw: 1, z: 0, contribution: fit.intercept },
    { feature: "ln(TVL / 1e8), standardised", raw: sizeRaw, z: zSize, contribution: fit.size * zSize },
    { feature: "ln(1 + chains), standardised", raw: chainsRaw, z: zChains, contribution: fit.chains * zChains },
    { feature: "category " + (cat ?? "(none, no column)"), raw: catCoef === 0 ? 0 : 1, z: 0, contribution: catCoef },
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
  const predictionLog = parts.reduce((a, q) => a + q.contribution, 0);
  return {
    intercept: fit.intercept, size: fit.size * zSize, chains: fit.chains * zChains,
    category: catCoef, categoryName: cat, age: ageC, change: chgC, predictionLog,
    value: Math.round(Math.exp(predictionLog) * 1e7), components: parts,
  };
}
// ---------------------------------------------------------------- evaluation

export interface FoldMetric { name: string; samples: number; e: number; folded: number; within3x: number }
export interface EvalResult { legacy: FoldMetric; refit: FoldMetric; ablation: FoldMetric | null; note: string }

const absLog = (pred: number, actual: number) => Math.abs(Math.log(pred / actual));
function medianOf(xs: number[]): number {
  if (!xs.length) return NaN;
  const a = xs.slice().sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function summarise(name: string, pairs: { pred: number; actual: number }[]): FoldMetric {
  const errs = pairs.map((p) => absLog(p.pred, p.actual));
  const e = medianOf(errs);
  return { name, samples: pairs.length, e: +e.toFixed(4), folded: +Math.exp(e).toFixed(4), within3x: pairs.filter((p) => absLog(p.pred, p.actual) <= Math.log(3)).length };
}

// Score one held-out set. OLD is trained on `trainRaw` (the fold's own subset of
// the 128-row library, excluded classes included) and may use it as its peer
// library. NEW is trained on `trainNew` and scored against its own fit; the
// ablation is the same fit with the age/change columns.
export function scoreFold(name: string, held: TrainingRow[], trainRaw: RawProtocol[], trainNew: TrainingRow[], asOf: string, fullLibrary: RawProtocol[]): EvalResult {
  const fit = fitModel(trainNew, false);
  const fitAug = fitModel(trainNew, true);
  const legacyPairs: { pred: number; actual: number }[] = [];
  const refitPairs: { pred: number; actual: number }[] = [];
  const ablPairs: { pred: number; actual: number }[] = [];
  for (const h of held) {
    const raw = fullLibrary.find((q) => q.slug === h.slug);
    if (!raw) continue;
    legacyPairs.push({ pred: valueOf(raw, trainRaw).value, actual: h.mcap });
    const subject = { category: raw.category, chains: raw.chains, tvl: raw.tvl_usd, age: h.age, change: h.change };
    refitPairs.push({ pred: decompose(fit, subject).value, actual: h.mcap });
    ablPairs.push({ pred: decompose(fitAug, subject).value, actual: h.mcap });
  }
  void asOf;
  return {
    legacy: summarise(name + " / legacy", legacyPairs),
    refit: summarise(name + " / refit", refitPairs),
    ablation: summarise(name + " / refit+age+growth", ablPairs),
    note: "OLD trains on " + trainRaw.length + " rows (excluded classes included); NEW trains on " + trainNew.length + " rows (excluded classes removed); both are scored on " + held.length + " held-out rows",
  };
}

export function familyKey(slug: string): string {
  return slug.toLowerCase().replace(/[- ]v?[0-9]+(\.[0-9]+)*$/, "");
}
export function familyBucket(slug: string): number {
  return parseInt(sha256Hex(familyKey(slug)).slice(0, 8), 16) % 5;
}

export interface Folds {
  loo: EvalResult;
  family: EvalResult;
  cohort: EvalResult;
  shared_targets: boolean;
  details: {
    library: number;
    test_population: number;
    familyBuckets: { bucket: number; held: number; old_train: number; new_train: number }[];
    cohortCut: string | null;
    cohortTest: number;
    cohortTrain: number;
    cohortDroppedSharedFamily: number;
    cohortMissingDates: number;
  };
}

// The three folds share ONE held-out set: the test population (excluded
// classes removed). What differs is how the training set is carved.
export function runFolds(library: RawProtocol[], testRows: TrainingRow[], asOf: string): Folds {
  const libBySlug = new Map(library.map((p) => [p.slug, p]));

  // A. leave one out: the target leaves both training sets entirely.
  const looL: { pred: number; actual: number }[] = [];
  const looR: { pred: number; actual: number }[] = [];
  const looA: { pred: number; actual: number }[] = [];
  for (const h of testRows) {
    const raw = libBySlug.get(h.slug);
    if (!raw) continue;
    const trainRaw = library.filter((p) => p.slug !== h.slug);
    const trainNew = testRows.filter((r) => r.slug !== h.slug);
    const fit = fitModel(trainNew, false);
    const fitAug = fitModel(trainNew, true);
    const subject = { category: raw.category, chains: raw.chains, tvl: raw.tvl_usd, age: h.age, change: h.change };
    looL.push({ pred: valueOf(raw, trainRaw).value, actual: h.mcap });
    looR.push({ pred: decompose(fit, subject).value, actual: h.mcap });
    looA.push({ pred: decompose(fitAug, subject).value, actual: h.mcap });
  }
  const loo: EvalResult = {
    legacy: summarise("loo / legacy", looL),
    refit: summarise("loo / refit", looR),
    ablation: summarise("loo / refit+age+growth", looA),
    note: "each target removed from both training sets; OLD keeps the other 127 library rows as peers",
  };

  // B. family fold: held families are taken from the FULL 128-row library, so a
  // library row whose family sits in this fold leaves the old training set even
  // when that row is not itself a test target (excluded-class siblings).
  const famL: { pred: number; actual: number }[] = [];
  const famR: { pred: number; actual: number }[] = [];
  const famA: { pred: number; actual: number }[] = [];
  const buckets: Folds["details"]["familyBuckets"] = [];
  for (let b = 0; b < 5; b++) {
    const heldFams = new Set(library.filter((p) => familyBucket(p.slug) === b).map((p) => familyKey(p.slug)));
    const inFold = new Set(library.filter((p) => familyBucket(p.slug) === b).map((p) => p.slug));
    const held = testRows.filter((r) => familyBucket(r.slug) === b);
    const trainRaw = library.filter((p) => !inFold.has(p.slug));
    const trainNew = testRows.filter((r) => familyBucket(r.slug) !== b);
    buckets.push({ bucket: b, held: held.length, old_train: trainRaw.length, new_train: trainNew.length });
    const fit = fitModel(trainNew, false);
    const fitAug = fitModel(trainNew, true);
    for (const h of held) {
      const raw = libBySlug.get(h.slug) as RawProtocol;
      const subject = { category: raw.category, chains: raw.chains, tvl: raw.tvl_usd, age: h.age, change: h.change };
      famL.push({ pred: valueOf(raw, trainRaw).value, actual: h.mcap });
      famR.push({ pred: decompose(fit, subject).value, actual: h.mcap });
      famA.push({ pred: decompose(fitAug, subject).value, actual: h.mcap });
    }
  }
  const family: EvalResult = {
    legacy: summarise("family / legacy", famL),
    refit: summarise("family / refit", famR),
    ablation: summarise("family / refit+age+growth", famA),
    note: "five folds on the full 128-row library: held families come from the library, so OLD loses every one of their rows (test targets and excluded-class siblings alike)",
  };

  // C. tracked-date cohorts: cutoff is the floor(0.70 n)-th listed_at of the 128-row
  // library (0-based); rows without a date are excluded from this fold entirely.
  const dated = library.map((p) => ({ p, at: p.listed_at })).filter((x): x is { p: RawProtocol; at: string } => x.at != null);
  const sortedDates = dated.map((x) => x.at).sort();
  const cutIdx = Math.floor(0.7 * sortedDates.length);
  const cutoff = sortedDates.length ? sortedDates[cutIdx] : null;
  const datedTest = testRows.filter((r) => {
    const p = libBySlug.get(r.slug);
    return p != null && p.listed_at != null;
  });
  const testSet = cutoff == null ? [] : datedTest.filter((r) => (libBySlug.get(r.slug) as RawProtocol).listed_at! >= cutoff);
  const testFams = new Set(testSet.map((r) => familyKey(r.slug)));
  const earlyRaw = cutoff == null ? [] : library.filter((p) => p.listed_at != null && p.listed_at < cutoff && !testFams.has(familyKey(p.slug)));
  const earlyNew = cutoff == null ? [] : testRows.filter((r) => {
    const p = libBySlug.get(r.slug);
    return p != null && p.listed_at != null && p.listed_at < cutoff && !testFams.has(familyKey(r.slug));
  });
  const droppedShared = cutoff == null ? 0 : library.filter((p) => p.listed_at != null && p.listed_at < cutoff && testFams.has(familyKey(p.slug))).length;
  const cohortResult = scoreFold("cohort", testSet, earlyRaw, earlyNew, asOf, library);

  const sharedTargets =
    loo.refit.samples === family.refit.samples &&
    (cohortResult.refit.samples === cohortResult.legacy.samples) &&
    (cohortResult.refit.samples === cohortResult.ablation?.samples);
  return {
    loo, family, cohort: cohortResult, shared_targets: sharedTargets,
    details: {
      library: library.length,
      test_population: testRows.length,
      familyBuckets: buckets,
      cohortCut: cutoff,
      cohortTest: testSet.length,
      cohortTrain: earlyNew.length,
      cohortDroppedSharedFamily: droppedShared,
      cohortMissingDates: library.length - dated.length,
    },
  };
}
// ---------------------------------------------------------------- bootstrap

// Fixed-seed LCG (Numerical Recipes 32-bit): same seed, same draws, so the
// interval is reproducible byte for byte.
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export interface Band { slug: string; p10: number; p90: number; median: number; top10: number }

// Resample the training rows with replacement, refit, rank every subject by the
// refit value. These are fit-stability ranks, not a probability of launching.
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
    const fit = fitModel(sample, false);
    const vals = subjects.map((s) => decompose(fit, { category: s.category, chains: s.chains, tvl: s.tvl, age: s.age, change: s.change }).value);
    const order = subjects.map((s, i) => ({ i, v: vals[i] })).sort((a, c) => c.v - a.v || (subjects[a.i].slug < subjects[c.i].slug ? -1 : 1));
    order.forEach((o, r) => { ranks[o.i].push(r + 1); if (r < 10) top[o.i]++; });
  }
  const q = (xs: number[], f: number) => {
    const a = xs.slice().sort((p, z) => p - z);
    return a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  };
  const bands: Band[] = subjects.map((s, i) => ({
    slug: s.slug, p10: q(ranks[i], 0.1), p90: q(ranks[i], 0.9), median: q(ranks[i], 0.5), top10: top[i],
  }));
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