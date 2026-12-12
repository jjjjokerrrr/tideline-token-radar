#!/usr/bin/env node
// tools/sample.ts - ten-row acceptance sample for the token-radar model.
//
//   node tools/sample.ts --input <snapshot.json> [--out <file>]
//
// Prints ONE JSON object to stdout: { as_of, summary, validation, coverage, rows }.
// rows holds exactly 10 distinct protocols: 8 ranked live rows from
// buildRadar(snap), plus two exclusion controls (wbtc, aave-v3) carrying their
// snapshot fields and the reason the model excludes them. Only the two control
// slugs and the eight selection criteria are fixed here.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildRadar } from "../lib/model.ts";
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

// --- the eight ranked rows: criteria first, then fill by rank, dedupe by slug.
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

takeSlug("axis, the watchlist anchor", "axis");
take("the rank-1 row", (r) => r.rank === 1);
take("a candidate outside the watchlist", (r) => !r.on_watchlist);
take("a row whose tracking start is unknown", (r) => r.age.status === "unknown");
take("a row whose 7-day change is unknown", (r) => r.change.status === "unknown");
take("a row with no same-category peer (w = 0)", (r) => r.evidence.n === 0);
const cats = new Set(picked.map((r) => r.category));
take("a category not yet shown", (r) => !cats.has(r.category));
for (const r of radar.rows) {
  if (picked.length >= 8) break;
  if (!picked.includes(r)) {
    picked.push(r);
    ledger.push({ label: "fill by rank", slug: r.slug });
  }
}

// --- the two exclusion controls, taken from the model own excluded list.
const controlSlugs = ["wbtc", "aave-v3"];
const controls = controlSlugs.map((slug) => {
  const raw = snap.protocols.find((p) => p.slug === slug);
  const ex = radar.excluded.find((e) => e.slug === slug);
  return {
    slug,
    rank: null as null,
    implied_value_usd: null as null,
    name: raw ? raw.name : null,
    category: raw ? raw.category : null,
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
    on_board: radar.rows.some((r) => r.slug === slug),
  };
});

const rows = [
  ...picked.map((r) => ({
    kind: "candidate",
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    slug: r.slug,
    name: r.name,
    category: r.category,
    on_watchlist: r.on_watchlist,
    as_of: r.as_of,
    raw: r.raw,
    age: r.age,
    change: r.change,
    evidence: r.evidence,
    signals: r.signals,
  })),
  ...controls.map((c) => ({
    kind: "excluded_control",
    rank: c.rank,
    implied_value_usd: c.implied_value_usd,
    slug: c.slug,
    name: c.name,
    category: c.category,
    on_board: c.on_board,
    snapshot_fields: c.snapshot_fields,
    excluded_kind: c.excluded_kind,
    excluded_reason: c.excluded_reason,
  })),
];

const coverage = {
  has_axis: picked.some((r) => r.slug === "axis"),
  has_rank1: picked.some((r) => r.rank === 1),
  has_non_watchlist: picked.some((r) => !r.on_watchlist),
  has_unknown_date: picked.some((r) => r.age.status === "unknown"),
  has_unknown_change: picked.some((r) => r.change.status === "unknown"),
  has_w0_row: picked.some((r) => r.evidence.n === 0),
  distinct_categories: new Set(picked.map((r) => r.category ?? "(none)")).size,
  distinct_slugs: new Set(rows.map((r) => r.slug)).size,
  selection_ledger: ledger,
};

const result = {
  as_of: radar.summary.as_of,
  summary: { ...radar.summary, sample_rows: rows.length, sample_ranked: picked.length, sample_excluded: controls.length },
  validation: radar.validation,
  coverage,
  rows,
};

const text = JSON.stringify(result, null, 2);
if (out) writeFileSync(resolve(out), text + "\n");
process.stdout.write(text + "\n");
