#!/usr/bin/env node
// tools/sample.ts - ten-protocol acceptance sample of the shipped model.
//
//   node tools/sample.ts --input <snapshot.json> [--out <file>]
//
// Prints ONE JSON object to stdout (or writes it to --out): { as_of, summary,
// folds, rows }. `rows` holds exactly ten distinct protocols:
//   - 8 ranked rows picked by criteria (Axis, rank 1, a row outside the
//     watchlist, a row with a missing date, one with a missing 7-day change,
//     one with no same-category peer, a new category, then fill by rank),
//   - wbtc and aave-v3 as exclusion controls, with a null value and the reason
//     the snapshot excludes them.
// Values come from buildRadar(); nothing is hardcoded.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildRadar } from "../lib/model.ts";
import { buildScenario, buildFarmSteps } from "../lib/plans.ts";
import type { Row, Snapshot } from "../lib/model.ts";

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

const input = arg("--input");
const out = arg("--out");
if (!input) {
  process.stderr.write("usage: node tools/sample.ts --input <snapshot.json> [--out <file>]\n");
  process.exit(2);
}

const snap = JSON.parse(readFileSync(resolve(input), "utf8")) as Snapshot;
const radar = buildRadar(snap);

// The eight ranked rows, criteria first, then fill by rank.
const picked: Row[] = [];
const ledger: { label: string; slug: string | null }[] = [];
const take = (label: string, test: (r: Row) => boolean) => {
  const hit = radar.rows.find((r) => !picked.includes(r) && test(r));
  if (hit) picked.push(hit);
  ledger.push({ label, slug: hit ? hit.slug : null });
};
const takeSlug = (label: string, slug: string) => {
  const hit = radar.rows.find((r) => !picked.includes(r) && r.slug === slug);
  if (hit) picked.push(hit);
  ledger.push({ label, slug: hit ? hit.slug : null });
};

takeSlug("axis", "axis");
take("rank 1", (r) => r.rank === 1);
take("outside the watchlist", (r) => !r.on_watchlist);
take("tracking start missing", (r) => r.age.status === "unknown");
take("7-day change missing", (r) => r.change.status === "unknown");
take("no same-category peer", (r) => r.refit.category_peers === 0);
take("a category not yet shown", (r) => !picked.some((p) => p.category === r.category));
for (const r of radar.rows) {
  if (picked.length >= 8) break;
  if (!picked.includes(r)) {
    picked.push(r);
    ledger.push({ label: "fill by rank", slug: r.slug });
  }
}

// The two controls keep their snapshot fields and the model's exclusion reason.
const controlSlugs = ["wbtc", "aave-v3"];
const controls = controlSlugs.map((slug) => {
  const raw = snap.protocols.find((p) => p.slug === slug);
  const ex = radar.excluded.find((e) => e.slug === slug);
  return {
    kind: "excluded_control",
    slug,
    name: raw ? raw.name : null,
    category: raw ? raw.category : null,
    rank: null,
    implied_value_usd: null,
    on_board: radar.rows.some((r) => r.slug === slug),
    snapshot_fields: raw
      ? {
          tvl_usd: raw.tvl_usd,
          change_7d: raw.change_7d,
          listed_at: raw.listed_at,
          mcap_usd: raw.mcap_usd,
          gecko_id: raw.gecko_id,
          symbol: raw.symbol,
        }
      : null,
    excluded_kind: ex ? ex.kind : null,
    excluded_reason: ex ? ex.reason : "not in the snapshot protocols list",
  };
});

const ranked = picked.map((r) => {
  const e = r.refit;
  return {
    kind: "ranked_row",
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    on_watchlist: r.on_watchlist,
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    raw: r.raw,
    evidence_of_entry: {
      on_watchlist: r.on_watchlist,
      token_record: "none in the snapshot: gecko_id and symbol are null",
      reason: r.on_watchlist
        ? "on the watchlist: no recorded token and no wrapper, bridge, exchange or version marker"
        : "extended candidate: no recorded token, not a bridge or wrapped line, and the newest token-free member of its family",
    },
    age: r.age,
    change: r.change,
    signals: e.signals,
    refit: {
      value: e.implied_value_usd,
      rank: e.rank,
      log_prediction: e.log_prediction,
      decomposition: e.decomposition,
      category_peers: e.category_peers,
      weak_evidence: e.weak_evidence,
      comparables: e.comparables,
      rank_band: e.rank_band,
      factors: e.factors,
      factors_applied: e.factors_applied,
    },
    legacy: r.legacy,
    decision: (() => { const sc = buildScenario(r); const steps = buildFarmSteps(r); return { decision: sc.decision, reason: sc.decision_reason, break_even_usd: sc.break_even_usd, study_minutes: sc.assumptions.study_minutes, step_minutes: steps.map((x) => x.minutes), study_cost_usd: sc.study_cost_usd, simulated_outlay_usd: sc.simulated_outlay_usd }; })(),
  };
});

const folds = radar.refit.folds;
const foldRow = (name: string, f: { legacy: { folded: number; within3x: number; samples: number }; refit: { folded: number; within3x: number }; ablation: { folded: number; within3x: number } | null }) => ({
  name,
  targets: f.refit.samples,
  exp_median_abs_log_error: { legacy: f.legacy.folded, refit: f.refit.folded, without_growth_and_age: f.ablation ? f.ablation.folded : null },
  within_3x: { legacy: f.legacy.within3x, refit: f.refit.within3x, without_growth_and_age: f.ablation ? f.ablation.within3x : null },
});

const result = {
  as_of: radar.summary.as_of,
  summary: {
    protocols: radar.summary.protocols,
    watchlist: radar.summary.watchlist,
    ranked: radar.rows.length,
    extended: radar.rows.length - radar.summary.watchlist_on_board,
    excluded: radar.summary.excluded,
    priced_library: radar.summary.library,
    training_rows: radar.refit.training_rows,
    sample_ranked: ranked.length,
    sample_controls: controls.length,
  },
  folds: {
    timing: "exp(median |ln(predicted/actual)|) over held-out targets",
    rows: [
      foldRow("leave one out", folds.loo),
      foldRow("family folds", folds.family),
      foldRow("newer tracked cohort", folds.cohort),
    ],
    shared_targets: folds.shared_targets,
    date_cutoff: folds.details.cohortCut,
    bootstrap: radar.refit.bootstrap,
  },
  selection_basis: {
    axes: [
      "axis is the reference row",
      "rank 1 shows the top of the board",
      "one row outside the watchlist shows the extended set",
      "one row per missing field shows how the page treats unknown",
      "one row with no category peer has a zero category offset, so it has a zero category contribution to the log base; G and M still apply",
      "a fresh category plus rank fill keeps categories spread",
    ],
    ledger,
  },
  rows: [...ranked, ...controls],
};

const text = JSON.stringify(result, null, 2);
if (out) writeFileSync(resolve(out), text + "\n");
process.stdout.write(text + "\n");
