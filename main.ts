#!/usr/bin/env node
// main.ts - Tideline, the token launch radar entry for make.fun token-radar-01.
//
//   node main.ts                          reads /input/snapshot.json, writes /output
//   node main.ts --input <file|dir> --output <dir>
//
// What it writes into the output directory:
//   board.json     {rows: [{slug, name, rank, implied_value_usd, farm_steps}]}
//   data.js        window.TIDELINE = {as_of, summary, validation, rows, excluded,
//                  refit, snapshot} for the offline page, loaded with a plain
//                  <script> tag; snapshot is the input data, never executable
//   dashboard/     copied from this repository's dashboard/
//   screenshots/   copied from this repository's screenshots/
//   dossier.json   buildDossier(output, {text_max_bytes: 65536}), raw bytes
//
// The board value is the Huber ridge conditional estimate from lib/refit.ts
// (log TVL and chain count standardised, one column per category), multiplied
// by the exploratory G and M factors; dashboard/replay.js recomputes it from the
// raw snapshot in the browser and checks every value and rank. Each row also
// carries scenario.trial (a paper trial, unit/check/tx/feeEach/poolPct/
// eligiblePct) and scenario.guard (a snapshot-only risk note, or an empty string).
// Nothing here reads a clock, so two runs hash identically.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRadar } from "./lib/model.ts";
import { boardLine, buildFarmSteps, buildScenario, checkPlan } from "./lib/plans.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

const here = dirname(fileURLToPath(import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const ROWS_MIN = 100;
const ROWS_MAX = 4_000;
const VALUE_MAX = 100_000_000_000_000;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1] as string;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg("input", "/input");
const inputFile = inputArg.endsWith(".json") ? inputArg : join(inputArg, "snapshot.json");
if (!existsSync(inputFile)) {
  process.stderr.write(`tideline: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg("output", process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
const preview = process.argv.includes("--preview");

const snap = JSON.parse(readFileSync(inputFile, "utf8"));
const radar = buildRadar(snap);

// The board keeps the model's order and rank; every row carries its plan.
// board.json asks for plain strings, so each entry is one self-contained English
// sentence: the action, its approximate minutes, that it is a $0 read and the
// condition that would stop it. The structured steps go to data.js instead.
const plans = new Map<string, ReturnType<typeof buildFarmSteps>>();
const scenarios = new Map<string, ReturnType<typeof buildScenario>>();
const boardRows = radar.rows.map((r) => {
  const steps = buildFarmSteps(r);
  const problems = checkPlan(steps);
  if (problems.length) {
    process.stderr.write(`tideline: the plan for ${r.slug} is not usable: ${problems.join("; ")}\n`);
    process.exit(1);
  }
  plans.set(r.slug, steps);
  scenarios.set(r.slug, buildScenario(r));
  return {
    slug: r.slug,
    name: r.name,
    rank: r.rank as number,
    implied_value_usd: r.implied_value_usd,
    farm_steps: steps.map(boardLine),
  };
});

// Gate-shaped checks before anything is written.
const problems: string[] = [];
if (boardRows.length < ROWS_MIN || boardRows.length > ROWS_MAX) problems.push(`${boardRows.length} rows (${ROWS_MIN} to ${ROWS_MAX} expected)`);
const seen = new Set<string>();
for (const r of boardRows) {
  if (!(r.rank > 0) || !Number.isInteger(r.rank)) problems.push(`${r.slug}: rank ${r.rank}`);
  if (!(r.implied_value_usd > 0) || r.implied_value_usd > VALUE_MAX) problems.push(`${r.slug}: value ${r.implied_value_usd}`);
  if (!r.name) problems.push(`${r.slug}: no name`);
  if (seen.has(r.slug)) problems.push(`${r.slug}: listed twice`);
  seen.add(r.slug);
}
for (let i = 0; i < boardRows.length; i++) {
  if (boardRows[i]!.rank !== i + 1) problems.push(`rank ${boardRows[i]!.rank} at row ${i + 1}`);
  if (i > 0 && boardRows[i - 1]!.implied_value_usd < boardRows[i]!.implied_value_usd) problems.push(`${boardRows[i]!.slug}: value rises as rank ascends`);
}
const missing = snap.watchlist.filter((s: string) => !seen.has(s));
if (missing.length) problems.push(`watchlist rows not on the board: ${missing.join(", ")}`);
if (problems.length) {
  process.stderr.write(`tideline: the board would be refused: ${problems.slice(0, 5).join("; ")}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "board.json"), `${JSON.stringify({ rows: boardRows })}\n`);

// data.js: the whole model evidence plus the plan, never truncated.
const payload = {
  as_of: radar.summary.as_of,
  summary: radar.summary,
  validation: radar.validation,
  // The page reads the structured steps (text, minutes, cost, stop, evidence,
  // phase) and the reproducible scenario beside each row.
  rows: radar.rows.map((r) => ({ ...r, farm_steps: plans.get(r.slug) ?? buildFarmSteps(r), scenario: scenarios.get(r.slug) ?? buildScenario(r) })),
  // Excluded rows carry the snapshot's own fields, joined by slug, so the two
  // exclusion tables can be searched and shown. A field the snapshot leaves empty
  // stays null here; nothing is filled in.
  excluded: radar.excluded.map((e) => {
    const p = snap.protocols.find((q: { slug: string }) => q.slug === e.slug);
    return {
      ...e,
      tvl_usd: p ? p.tvl_usd : null,
      mcap_usd: p ? p.mcap_usd : null,
      chains: p ? p.chains : null,
      symbol: p ? p.symbol : null,
      gecko_id: p ? p.gecko_id : null,
      category: e.category ?? (p ? p.category : null),
    };
  }),
  // Coefficients, folds and the resample spread of the board model, so the page
  // can read them without recomputing anything.
  refit: radar.refit,
  // The input snapshot itself, verbatim and inert: plain data for replay.js,
  // which recomputes the board from these fields in the browser. No code here.
  snapshot: snap,
};
const dataJs = `// Tideline dashboard data, generated by main.ts. Load with <script src="data.js"> under file://.\nwindow.TIDELINE = ${JSON.stringify(payload)};\n`;
writeFileSync(join(out, "data.js"), dataJs);

function copyFiles(fromLabel: string, to: string): string[] {
  const from = join(here, fromLabel);
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith(".")) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dash = copyFiles("dashboard", join(out, "dashboard"));
const shots = copyFiles("screenshots", join(out, "screenshots"));

// A real submission carries a page and three to four screenshots. Without
// them the dossier cannot be built and the run fails. Only an explicit
// --preview skips the dossier, for looking at board.json and data.js before
// the page is shot; every other run behaves as before.
if (!preview && shots.length < 3) {
  process.stderr.write(
    `tideline: screenshots/ holds ${shots.length} image${shots.length === 1 ? "" : "s"}; a submission needs 3 to 4 (board, detail, filtered view).` +
    " Add them, or pass --preview to skip the dossier while previewing.\n",
  );
  process.exit(1);
}
if (!preview && dash.length === 0) {
  process.stderr.write("tideline: dashboard/ is empty; a submission needs index.html beside its css and js. Pass --preview to skip the dossier.\n");
  process.exit(1);
}

// The dossier is written last, from what is actually in the output directory.
let dossier: { ok: boolean; bytes: number; error: string | null; built: boolean } = { ok: true, bytes: 0, error: null, built: false };
if (preview) {
  dossier = { ok: true, bytes: 0, error: null, built: false };
} else {
  try {
    const bytes = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES });
    writeFileSync(join(out, "dossier.json"), bytes);
    dossier = { ok: true, bytes: bytes.length, error: null, built: true };
  } catch (err) {
    dossier = { ok: false, bytes: 0, error: String(err instanceof Error ? err.message : err), built: false };
  }
}
if (!dossier.ok) {
  process.stderr.write(`tideline: the dossier could not be built: ${dossier.error}\n`);
  process.exit(1);
}

const lines = [
  `tideline: input ${resolve(inputFile)} (as_of ${radar.summary.as_of})`,
  `tideline: ${boardRows.length} board rows, ${radar.summary.watchlist_on_board}/${snap.watchlist.length} watchlist rows covered, ${radar.rows.filter((r: { on_watchlist: boolean }) => !r.on_watchlist).length} candidates beyond the watchlist, ${radar.summary.excluded} excluded`,
  `tideline: main model REFIT (ridge diag(0,3,3,5,...), 20 solves, the first unweighted); legacy TVL x c^w x s^(1-w) is the benchmark (${radar.validation.chosen}, e=${radar.validation.metrics.find((mm: { name: string }) => mm.name === radar.validation.chosen)?.e}), output ${resolve(out)}`,
  `tideline: refit ${radar.refit.training_rows} training rows; held-out exp(median |ln error|) old/new/ablation: loo ${radar.refit.folds.loo.legacy.folded}/${radar.refit.folds.loo.refit.folded}/${radar.refit.folds.loo.ablation?.folded}, family ${radar.refit.folds.family.legacy.folded}/${radar.refit.folds.family.refit.folded}/${radar.refit.folds.family.ablation?.folded}, cohort ${radar.refit.folds.cohort.legacy.folded}/${radar.refit.folds.cohort.refit.folded}/${radar.refit.folds.cohort.ablation?.folded} on ${radar.refit.folds.cohort.refit.samples} rows; shared targets ${radar.refit.folds.shared_targets}; bootstrap ${radar.refit.bootstrap.reps} reps seed ${radar.refit.bootstrap.seed}`,
  `tideline: dashboard ${dash.length} file(s), screenshots ${shots.length} image(s), dossier ${dossier.built ? `${dossier.bytes} bytes` : `skipped (--preview)`}`,
] ;
process.stdout.write(lines.join("\n") + "\n");