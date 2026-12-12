// lib/plans.ts - the read-only plan and paper worksheet behind every row.
//
// Seven short steps, all read-only and $0: nothing is signed, connected,
// authorised, deposited or paid. The step minutes come from ONE array, and
// the scenario's study_minutes is the sum of that array, so a plan and its
// worksheet can never disagree.
//
// Money is written to the cent ($131.16, never $2K), and basis points keep at
// least six decimals so a small share is never flattened to 0.
//
// No token issuance is promised. The snapshot carries no activity, reward or
// fee, so none is assumed: a reward stays unknown and HOLD means waiting for
// evidence, never holding a position.

import type { Row } from "./model.ts";

export interface FarmStep {
  step: number;
  text: string;
  minutes: number;
  cost_usd: number;
  stop: string;
  evidence: "snapshot" | "read-only check" | "conditional";
  phase: "pre-launch" | "paper" | "post-launch";
}

export interface Scenario {
  assumptions: {
    hourly_rate_usd: number;
    study_minutes: number;
    simulated_capital_usd: number;
    simulated_days: number;
    annual_cost_pct: number;
    extra_fee_usd: number;
  };
  study_cost_usd: number;
  simulated_outlay_usd: number;
  break_even_usd: number;
  value_at_break_even_bps: number | null;
  reward_basis: string;
  decision: "SKIP" | "HOLD" | "REVIEW";
  decision_reason: string;
  before: string[];
  after: string[];
}

// Public assumptions shared by every row so rows stay comparable.
export const ASSUMPTIONS = {
  hourly_rate_usd: 60,
  simulated_capital_usd: 1500,
  simulated_days: 30,
  annual_cost_pct: 5,
  extra_fee_usd: 10,
};

// The minutes of the seven steps, in order. 10+15+25+10+20+25+10 = 115.
export const STEP_MINUTES = [10, 15, 25, 10, 20, 25, 10];

export const STUDY_MINUTES = STEP_MINUTES.reduce((a, b) => a + b, 0);

const cents = (x: number): number => Math.round(x * 100) / 100;

// Exact to the cent: $1,500.00, $131.16, $0.01. No thousands abbreviation.
export function money(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  const s = Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (v < 0 ? "-$" : "$") + s;
}

export type Family = "dex" | "lending" | "vault" | "allocator" | "curator" | "bridge" | "yield" | "rwa" | "derivatives" | "basis" | "stable" | "general";

export function familyOf(row: Row): Family {
  const cat = row.category ?? "";
  if (/Basis|Funding|Arbitrage/i.test(cat)) return "basis";
  if (/Risk Curators/i.test(cat)) return "curator";
  if (/Onchain Capital Allocator|Liquidity Manager/i.test(cat)) return "allocator";
  if (/Liquid Staking|Restaking|Staking Pool|Yield Aggregator/i.test(cat)) return "yield";
  if (/Lending|CDP/i.test(cat)) return "lending";
  if (/Dexs|Launchpad/i.test(cat)) return "dex";
  if (/Bridge|Canonical Bridge|Cross Chain/i.test(cat)) return "bridge";
  if (/Derivatives|Options|Synthetics|Perps/i.test(cat)) return "derivatives";
  if (/RWA|Reserve|Treasury/i.test(cat)) return "rwa";
  if (/Stable|USD/i.test(cat)) return "stable";
  if (/Yield|Vault|Farm|CeDeFi/i.test(cat)) return "yield";
  return "general";
}

interface Draft { text: string; stop: string }

// Step 3 and step 6 per class: what to read before any token exists, and what
// to verify after one. Each names the record to keep, never a claimed mechanic:
// a balance-day rule is used only if the project's own terms state one.
const CLASS: Record<Family, { pre: string; paper: string; post: string }> = {
  curator: {
    pre: "list each vault, the operator address and the assets accepted, and note which vault holds most of the balance",
    paper: "if the terms state a balance-day rule, log daily eligible balances x days; otherwise log only the terms you read and stop",
    post: "compare the published mandate list and any eligibility date with the docs you recorded, and note who can change the fee",
  },
  allocator: {
    pre: "trace the venues, underlying assets and the share in each from the public flow pages",
    paper: "record per-venue balances and the day each was read; a balance-day sum only if the terms say so",
    post: "check the venue list and any eligibility snapshot against the recorded venues, and flag silent additions",
  },
  lending: {
    pre: "read supply caps, borrow caps and the oracle for each asset on the market page",
    paper: "record supplied balance, cap headroom and the day read; a cap holds no reward, so log the cap note, not a yield",
    post: "re-read caps and oracle; a cap or oracle change without notice is a stop, not a signal",
  },
  dex: {
    pre: "quote a small notional read-only and record price impact, pool depth and the fee tier used",
    paper: "log the quoted impact and depth on the days read; a volume-based rule is used only if the terms state one",
    post: "re-quote the same notional and compare the impact with the day one was recorded",
  },
  bridge: {
    pre: "identify which assets are locked or mirrored, the withdrawal delay and the admin control",
    paper: "log the queue length and withdrawal delay per day read; a bridge holds another token, so record that fact",
    post: "check the withdrawal queue is open and the admin control has not moved",
  },
  rwa: {
    pre: "read the issuer documents: what backs the balance, the custodian and the reporting cadence",
    paper: "record the latest attestation date and the redemption window; a balance-day share only if the terms state it",
    post: "confirm the redemption window and the latest attestation are both current",
  },
  derivatives: {
    pre: "read margin, funding and liquidation terms if published, and the venue rules",
    paper: "log funding and open interest on the days read; a volume rule only if the terms state one",
    post: "re-read funding and liquidation terms and compare with the recorded copy",
  },
  basis: {
    pre: "record the spot-perp basis, the hedge venue and redemption terms if stated",
    paper: "log the basis and the hedge balance daily; a hedged-notional rule only if the terms state one",
    post: "check the basis is still legible and that redemptions settle on time",
  },
  stable: {
    pre: "read the peg design, collateral and any reset condition from the issuer docs",
    paper: "record the peg, collateral share and the day read; a supply-based rule only if the terms state one",
    post: "re-read the collateral and oracle before treating the peg as stable",
  },
  yield: {
    pre: "see how the balance is put to work and whether any published rate is labelled base or promotional",
    paper: "log the balance and the strategy on the days read; never convert an unpublished reward into a rate",
    post: "confirm the strategy or validator set is unchanged and any rate is still described as base",
  },
  vault: {
    pre: "list each vault, its strategy and redemption terms if stated",
    paper: "record each vault balance and its exit terms; a balance-day sum only if the terms state one",
    post: "verify queued exits still settle within the published time",
  },
  general: {
    pre: "read how the figure is counted and which parts could be counted again after a launch",
    paper: "record the figure, its definition and the day read; no rule, no accrual",
    post: "re-read the same definition and compare it with the recorded copy",
  },
};

export function buildFarmSteps(row: Row): FarmStep[] {
  const fam = familyOf(row);
  const chain = row.chains[0] ?? "an unrecorded chain";
  const cat = row.category ?? "no recorded category";
  const n = row.refit.category_peers;
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? Math.round(row.age.days as number) : null;
  const cls = CLASS[fam];
  const sc = buildScenario(row);
  const a = sc.assumptions;
  const d: Draft[] = [];
  // 1 baseline
  d.push({ stop: "Stop if today's figure differs from the snapshot by more than 10%.",
    text: "Record " + row.name + " (" + cat + ", " + chain + ") from the " + row.as_of + " snapshot: " + money(row.raw.tvl_usd) + " locked, ranked #" + row.rank + " at " + money(row.refit.implied_value_usd) + "." });
  // 2 peers or the evidence gap
  d.push(n < 3
    ? { stop: "Stop relying on this rank: it is structural, not comparative.",
        text: "Note the gap: only " + n + " same-category peers back this row, so treat the rank as structural and re-read it next snapshot." }
    : { stop: "Stop if the named peers no longer report a comparable market cap.",
        text: "Check the " + n + " same-category peers, starting with " + (row.refit.comparables[0]?.name ?? "the nearest") + ", and confirm each still reports the TVL and cap used." });
  // 3 class read-before-launch
  d.push({ stop: "Stop if none of this is documented: an undocumented mechanic is not studied.",
    text: "On " + chain + ", " + cls.pre + "; record only what the public dashboard and docs actually state." });
  // 4 signals: missing change and missing tracking start handled separately
  const growth = chg == null
    ? "The seven-day change is missing, so no momentum can be read."
    : Math.abs(chg) >= 10 ? "The figure moved " + chg.toFixed(2) + "% in seven days, a large move." : "The figure moved " + chg.toFixed(2) + "% in seven days, inside drift.";
  const track = age == null
    ? "The tracking start is missing, so age is unknown and never assumed young."
    : age < 90 ? "Tracked only " + age + " days, too young for a steady reading." : "Tracked " + age + " days.";
  d.push({ stop: chg == null || age == null ? "Stop until the missing field appears in a later snapshot." : "Stop trusting a single week until a second reading repeats it.",
    text: growth + " " + track + " Date the next read before using either." });
  // 5 paper worksheet, exact money
  d.push({ stop: "Stop at paper: nothing is deposited, swapped, authorised or signed.",
    text: "Paper only: " + money(a.simulated_capital_usd) + " for " + a.simulated_days + " days at " + a.annual_cost_pct + "% annual carry plus " + money(a.extra_fee_usd) + " fees; the study alone is " + a.study_minutes + " min = " + money(sc.study_cost_usd) + "." });
  // 6 class paper record + post-launch check
  d.push({ stop: "Stop on unexplained unlocks, silent fee changes, or any request to connect or sign.",
    text: "Paper record: " + cls.paper + ". If a token is ever issued, " + cls.post + "." });
  // 7 decision
  d.push({ stop: "Stop whenever the evidence does not clear the bar; not acting is the default.",
    text: "Decide " + sc.decision + ": " + sc.decision_reason + ". Log the date, the figures read and this decision." });
  return d.map((x, i) => ({ step: i + 1, text: x.text, minutes: STEP_MINUTES[i], cost_usd: 0, stop: x.stop, evidence: i === 2 || i === 5 ? "conditional" : i === 1 || i === 3 ? "snapshot" : i === 0 ? "snapshot" : "conditional", phase: i === 4 || i === 6 ? "paper" : i === 5 ? "post-launch" : "pre-launch" } as FarmStep));
}

// The board line: the action, its minutes, the $0 read and its stop rule.
export function boardLine(s: FarmStep): string {
  const stop = String(s.stop || "").replace(/^\s*stop\s*[:\u2014\u2013-]?\s*/i, "").replace(/\.$/, "");
  const line = `${s.text} Approx. ${s.minutes} min, $0 read-only. Stop: ${stop}.`;
  const clipped = line.length > 600 ? `${line.slice(0, 597).trimEnd()}...` : line;
  return clipped.length < 20 ? `${clipped} Approx. ${s.minutes} min, $0 read-only.` : clipped;
}

// The worksheet. Costs: study (minutes x rate), carry over the simulated days,
// and a fee allowance. No reward is assumed; break-even is the cost that would
// have to be recovered, and its share of the conditional value keeps full
// precision in basis points.
export function buildScenario(row: Row): Scenario {
  const a = { ...ASSUMPTIONS, study_minutes: STUDY_MINUTES };
  const study = (a.study_minutes / 60) * a.hourly_rate_usd;
  const carry = a.simulated_capital_usd * (a.annual_cost_pct / 100) * (a.simulated_days / 365);
  const outlay = cents(a.simulated_capital_usd + carry + a.extra_fee_usd);
  // $131.16 on the shared assumptions (study $115.00 + carry $6.16 + fees
  // $10.00): the money a complete read of this plan would put at risk, and
  // nothing is paid because every step is read-only. Against the conditional
  // value that is the share a future claim would have to cover, kept in full
  // precision so a small share is never flattened to 0.
  const costToCarry = cents(study + carry + a.extra_fee_usd);
  const value = row.refit.implied_value_usd;
  const breakEven = costToCarry;
  const bps = value > 0 ? (breakEven / value) * 10000 : null;
  const weak = row.refit.weak_evidence;
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? (row.age.days as number) : null;
  let decision: Scenario["decision"];
  let reason: string;
  if (weak) {
    decision = "SKIP";
    reason = "fewer than three same-category peers: study time would buy no comparison";
  } else if (chg == null || age == null) {
    decision = "REVIEW";
    reason = (chg == null ? "the seven-day change is missing" : "the tracking start is missing") + ", so the next snapshot must fill it before a decision";
  } else if (Math.abs(chg) >= 10) {
    decision = "REVIEW";
    reason = "the figure moved " + chg.toFixed(2) + "% in seven days; read it again before any paper study";
  } else if (age < 90) {
    decision = "HOLD";
    reason = "tracked " + Math.round(age) + " days; wait for more evidence, and holding means no position is taken";
  } else {
    decision = "HOLD";
    reason = row.refit.category_peers + " peers and a stable tracking record justify a paper study only; waiting for evidence, no position";
  }
  const before = [
    "Study: " + money(cents(study)) + " for " + a.study_minutes + " min at " + money(a.hourly_rate_usd) + "/h, read-only",
    "Evidence: " + row.refit.category_peers + " peers, rank #" + row.rank + " at " + money(value),
    "Signals: " + (chg == null ? "7-day change missing" : chg.toFixed(2) + "% over 7 days") + "; " + (age == null ? "tracking start missing" : "tracked " + Math.round(age) + " days"),
  ];
  const after = [
    "Paper: " + money(outlay) + " for " + a.simulated_days + " days (carry " + money(cents(carry)) + ", fees " + money(a.extra_fee_usd) + "), nothing paid",
    "Cost to carry: " + money(costToCarry) + "; break-even against the conditional value: " + money(breakEven) + (bps == null ? "" : " = " + bps.toFixed(6) + " bps"),
    "Reward: unknown; the snapshot records no activity, so none is assumed",
    "Decision: " + decision,
  ];
  return {
    assumptions: a,
    study_cost_usd: cents(study),
    simulated_outlay_usd: outlay,
    break_even_usd: breakEven,
    value_at_break_even_bps: bps,
    reward_basis: "unknown: the snapshot records no activity, reward or fee; break-even is the cost to recover, not a return",
    decision, decision_reason: reason, before, after,
  };
}

// Self-check: 6 or 7 steps, 20 to 600 chars, a time from STEP_MINUTES, a $0
// cost, a stop rule, no on-chain instruction.
export function checkPlan(steps: FarmStep[]): string[] {
  const problems: string[] = [];
  if (steps.length < 6 || steps.length > 7) problems.push(`${steps.length} steps (6 to 7 expected)`);
  const total = steps.reduce((a, s) => a + s.minutes, 0);
  if (steps.length === 7 && total !== STUDY_MINUTES) problems.push(`step minutes total ${total}, expected ${STUDY_MINUTES}`);
  const banned = /connect (?:your )?wallet|sign (?:a |the )?(?:transaction|message)|approve (?:a |the )?spend|send (?:usdc|usdt|funds)/i;
  steps.forEach((s, i) => {
    const len = s.text.trim().length;
    if (len < 20 || len > 600) problems.push(`step ${i + 1} is ${len} chars (20 to 600 expected)`);
    if (s.minutes !== STEP_MINUTES[i]) problems.push(`step ${i + 1} has ${s.minutes} min, expected ${STEP_MINUTES[i]}`);
    if (s.cost_usd !== 0) problems.push(`step ${i + 1} is not a zero-cost read`);
    if (s.stop.trim().length < 12) problems.push(`step ${i + 1} has no stop rule`);
    if (banned.test(s.text) || banned.test(s.stop)) problems.push(`step ${i + 1} instructs an on-chain action`);
    const line = boardLine(s);
    if (line.length < 20 || line.length > 600) problems.push(`step ${i + 1} board line is ${line.length} chars`);
  });
  return problems;
}