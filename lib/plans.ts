// lib/plans.ts - the action library behind every row of the Tideline board.
//
// buildFarmSteps(row) returns 4 or 5 English steps for one protocol, each 20 to
// 600 characters and most 80 to 135, so a detail view shows four or five at
// once. Each step is a read-only check with a time estimate, a $0 cost and the
// condition that would stop it; the evidence class is a separate field, not a
// tag stuck on the end of the sentence.
//
// Two comparisons back the value and are never mixed (see lib/model.ts):
//   c  the SAME-CATEGORY median multiple, with its own peer list
//      (evidence.category_sample); n counts that list, so n = 0 means size-only
//   s  the SIZE median multiple of the nearest-TVL protocols
//      (evidence.nearest_sample); it is a size comparison, not a peer set
//
// TVL here is TOTAL VALUE LOCKED, not revenue, not yield, not a collateral
// guarantee, and not an amount on any single chain. Product mechanics are
// written as "if stated", because the snapshot does not establish them. No fee,
// point, airdrop or yield is asserted. Every step costs $0: nothing is signed.

import type { Row } from "./model.ts";

export interface FarmStep { step: number; text: string; minutes: number; cost_usd: number; stop: string; evidence: string }

export type Family = "dex" | "lending" | "vault" | "allocator" | "curator" | "bridge" | "yield" | "rwa" | "derivatives" | "basis" | "stable" | "general";

export function familyOf(row: Row): Family {
  const cat = row.category ?? "";
  if (/Liquid Staking|Restaking|Staking Pool|Yield Aggregator/i.test(cat)) return "yield";
  if (/Risk Curators/i.test(cat)) return "curator";
  if (/Onchain Capital Allocator|Liquidity Manager/i.test(cat)) return "allocator";
  if (/Lending|CDP/i.test(cat)) return "lending";
  if (/Dexs|Launchpad/i.test(cat)) return "dex";
  if (/Bridge|Canonical Bridge|Cross Chain/i.test(cat)) return "bridge";
  if (/Derivatives|Options|Synthetics|Perps/i.test(cat)) return "derivatives";
  if (/RWA|Reserve|Treasury/i.test(cat)) return "rwa";
  if (/Yield|Vault|Farm|CeDeFi/i.test(cat)) return "yield";
  if (/Stable|USD/i.test(cat)) return "stable";
  if (/Basis|Funding|Arbitrage/i.test(cat)) return "basis";
  return "general";
}

function fmtUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

interface Draft { text: string; minutes: number; stop: string; evidence: string }

// The category-specific read. Each family asks about the capital structure that
// decides whether its locked value means the same as its peers', and leaves any
// product mechanic to "if stated".
function categoryCheck(fam: Family, row: Row, chain: string, cat: string): Draft {
  switch (fam) {
    case "curator":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if the operator address or vault exit cannot be checked at all",
        text: `List ${row.name} vaults on ${chain}: delegated risk exposure, operator address, and which vault holds most of the ${fmtUsd(row.raw.tvl_usd)} locked; note exit terms if stated.` };
    case "allocator":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if the capital cannot be traced to any named venue at all",
        text: `Trace where ${row.name} places the ${fmtUsd(row.raw.tvl_usd)} locked on ${chain}: venues, underlying assets, and the share in each; note any venue you cannot verify.` };
    case "lending":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if collateral caps or the oracle cannot be read at all",
        text: `Read ${row.name} markets on ${chain}: collateral caps, borrow caps, the oracle per asset, and which market holds most of the ${fmtUsd(row.raw.tvl_usd)} locked.` };
    case "dex":
      return { evidence: "read-only quote, nothing signed", minutes: 20, stop: "Stop if the quote cannot be obtained without signing",
        text: `Quote a small swap on ${row.name} (${chain}) without signing: record price impact, pool depth and the fee tier the quote used.` };
    case "bridge":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if the backing assets or admin control cannot be identified at all",
        text: `Read ${row.name} on ${chain}: which assets are locked or mirrored behind the ${fmtUsd(row.raw.tvl_usd)}, withdrawal delay and admin control, if stated.` };
    case "rwa":
      return { evidence: "read-only, issuer documents", minutes: 25, stop: "Stop if neither custody nor the asset description is public",
        text: `Read ${row.name} issuer documents for its ${fmtUsd(row.raw.tvl_usd)} locked on ${chain}: what the assets are, reporting cadence, and redemption terms if stated.` };
    case "derivatives":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if margin or liquidation terms are not published anywhere",
        text: `Read ${row.name} (${chain}) margin, funding and liquidation terms if stated; record what a small read-only quote implies for slippage.` };
    case "basis":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if the hedge venue or redemption terms are not described",
        text: `Review ${row.name} (${chain}) only if its docs describe them: spot-perp basis, hedge venue, redemption terms; otherwise record the basis as undisclosed.` };
    case "stable":
      return { evidence: "read-only on public pages", minutes: 25, stop: "Stop if collateral design is not documented at all",
        text: `Read ${row.name} peg design on ${chain}: the assets backing the ${fmtUsd(row.raw.tvl_usd)} locked, the oracle, and any reset condition if stated.` };
    case "yield":
      return { evidence: "read-only on public pages", minutes: 20, stop: "Stop if no page describes how the locked value is used",
        text: `See how the ${fmtUsd(row.raw.tvl_usd)} locked in ${row.name} on ${chain} is used per the project pages: strategy or validator set, and whether any rate is labelled promotional.` };
    case "vault":
      return { evidence: "read-only on public pages", minutes: 20, stop: "Stop if redemption terms are not published for any vault",
        text: `List ${row.name} vaults on ${chain}: strategy label, redemption terms if stated, and which vault dominates the ${fmtUsd(row.raw.tvl_usd)} locked.` };
    default:
      return { evidence: "read-only on public pages", minutes: 20, stop: "Stop if no page describes what the figure counts",
        text: `Read what ${row.name} (${cat}) counts in its ${fmtUsd(row.raw.tvl_usd)} on ${chain}: the components, and whether any balance is the protocol's own holdings.` };
  }
}

export function buildFarmSteps(row: Row): FarmStep[] {
  const fam = familyOf(row);
  const chain = row.chains[0] ?? "an unrecorded chain";
  const otherChains = row.chains.slice(1, 3).join(", ");
  const cat = row.category ?? "no recorded category";
  const ev = row.evidence;
  // The two comparisons, kept apart: same-category peers only from
  // category_sample, size neighbours only from nearest_sample and labelled so.
  // The peer that IS the median: sort by the multiple on the same rows the
  // display uses and take the middle one (two on an even count, averaged).
  // Sorted by slug only to break exact ties, so the citation is reproducible.
  const medians = (sample: { name?: string; slug: string; multiple: number }[]) => {
    const sorted = sample.slice().sort((a, b) => b.multiple - a.multiple || (a.slug < b.slug ? -1 : 1));
    const n = sorted.length;
    if (!n) return [];
    return n % 2 === 0 ? [sorted[n / 2 - 1], sorted[n / 2]] : [sorted[(n - 1) / 2]];
  };
  const fmtPeer = (x: { name?: string; slug: string; multiple: number }) => (x.name || x.slug) + " (" + x.multiple.toFixed(4) + "x)";
  const catMed = medians(ev.category_sample).map(fmtPeer).join(" and ");
  const sizeMed = medians(ev.nearest_sample).map(fmtPeer).join(" and ");
  const pairNote = medians(ev.category_sample).length === 2 ? ", averaged because the count is even" : "";
  const confidence = ev.confidence;

  const drafts: Draft[] = [
    { evidence: "read-only on the snapshot and project pages", minutes: 15, stop: "Stop if the TVL has moved much more than 10% from the snapshot date",
      text: `Check ${row.name} (${cat}, ${chain}) against the snapshot taken ${row.as_of}: the ${fmtUsd(row.raw.tvl_usd)} locked should still describe it${otherChains ? `, and the other chains listed (${otherChains}) should still appear` : ""}.` },
  ];

  // (2) The same-category comparison, or an honest statement that there is none.
  if (ev.n > 0) {
    drafts.push({
      evidence: "the snapshot's own peer records",
      minutes: 20,
      stop: "Stop relying on the category median if the named examples no longer carry a comparable market cap",
      text: `Recheck c = ${(ev.c as number).toFixed(3)} against ${catMed}${pairNote}: open those pages and confirm the snapshot's mcap/TVL for them still holds.` });
  } else {
    drafts.push({
      evidence: "the snapshot's own size neighbours",
      minutes: 20,
      stop: "Stop treating this as a category estimate at all: no peers exist, so only size supports it",
      text: `There is no ${cat} peer, so the value rests on size: recheck s = ${ev.s.toFixed(3)} against ${sizeMed}${medians(ev.nearest_sample).length === 2 ? ", averaged because the count is even" : ""} and note their mcap/TVL.` });
  }

  drafts.push(categoryCheck(fam, row, chain, cat));

  // (4) Momentum and tracking age: signals for when to revisit, never value.
  const ch = row.change.status === "unknown" ? "the seven-day change is not recorded" : `locked value moved ${row.change.raw}% in seven days`;
  const age = row.age.status === "unknown" ? "its tracking start is not recorded" : `it has been tracked ${Math.round(row.age.days as number)} days`;
  const revisit = row.change.status === "unknown" || row.age.status === "unknown" ? "Revisit when the next snapshot fills the missing field" : "Revisit on the next snapshot";
  drafts.push({
    evidence: "recorded fields, read as signals",
    minutes: 10,
    stop: "Stop treating a single week as a trend unless a second dated reading repeats it",
    text: `Note the risk read: ${ch} and ${age} as of ${row.as_of}. ${revisit}; treat the move as trend only if it repeats.` });

  // (5) The read-only study, and when it is enough for this row.
  const pages = fam === "rwa" ? "redemption" : fam === "bridge" ? "in/out flow" : fam === "dex" ? "pool depth" : "deposit and exit";
  const thin = ev.n < 3;
  drafts.push({
    evidence: "read-only project pages",
    minutes: 15,
    stop: thin ? "Stop short of acting on this row while its evidence is under three same-category peers" : "Stop once the one assumption the estimate needs most is either confirmed or refuted",
    text: thin
      ? `Read the ${pages} pages on ${chain} only; with ${ev.n === 0 ? "no" : `only ${ev.n}`} same-category peer${ev.n === 1 ? "" : "s"}, revisit when the next snapshot adds one.`
      : `Record a dated note from the ${pages} pages on ${chain}; revisit when the next snapshot changes ${cat} peers or the seven-day figure.` });

  return drafts.slice(0, 5).map((d, i) => ({ step: i + 1, text: d.text, minutes: d.minutes, cost_usd: 0, stop: d.stop, evidence: d.evidence }));
}

// The board line for one step: the sentence, its time, its $0 read and its stop.
// Kept between 20 and 600 characters for board.json.
export function boardLine(s: FarmStep): string {
  const stopOf = (st: FarmStep) => String(st.stop || "").replace(/^\s*stop(?:\s*[:\u2014\u2013-])?\s+/i, "").replace(/\.$/, "");
  const line = `${s.text} Approx. ${s.minutes} min, $0 read-only. Stop: ${stopOf(s)}.`;
  const clipped = line.length > 600 ? `${line.slice(0, 597).trimEnd()}...` : line;
  return clipped.length < 20 ? `${clipped} Approx. ${s.minutes} min, $0 read-only.` : clipped;
}

// The self-check main.ts runs before writing: 4 or 5 steps, 20 to 600 chars,
// a time, a $0 cost and a stop reason each. Empty means the plan is sound.
export function checkPlan(steps: FarmStep[]): string[] {
  const problems: string[] = [];
  if (steps.length < 4 || steps.length > 5) problems.push(`${steps.length} steps (4 to 5 expected)`);
  steps.forEach((s, i) => {
    const len = s.text.trim().length;
    if (len < 20 || len > 600) problems.push(`step ${i + 1} is ${len} chars (20 to 600 expected)`);
    if (!(s.minutes > 0)) problems.push(`step ${i + 1} has no time estimate`);
    if (s.cost_usd !== 0) problems.push(`step ${i + 1} is not a zero-cost read`);
    if (s.stop.trim().length < 20) problems.push(`step ${i + 1} has no clear stop reason`);
    const board = boardLine(s);
    if (board.length < 20 || board.length > 600) problems.push(`step ${i + 1} board line is ${board.length} chars`);
  });
  return problems;
}