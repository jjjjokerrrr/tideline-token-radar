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
  brief: string;
  stopBrief: string;
  day: string;
  paper_ops: number;
  paper_fee_usd: number;
  live?: string;
  stopLive?: string;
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
  guard: string;
  trial: { unit: string; check: string; tx: number; feeEach: number; poolPct: number; eligiblePct: number; basis: "identity" | "balance" | "proxy" | "unit" };
  decision: "VERIFY" | "TRACE" | "RECHECK" | "OBSERVE" | "STUDY";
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

// The minutes of the seven steps, in order; the per-category presets below apply.
export const STEP_MINUTES = [10, 15, 25, 10, 20, 25, 10];

export const STUDY_MINUTES = STEP_MINUTES.reduce((a, b) => a + b, 0);

const cents = (x: number): number => Math.round(x * 100) / 100;

// Exact to the cent: $1,500.00, $131.16, $0.01. No thousands abbreviation.
export function money(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  const s = Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (v < 0 ? "-$" : "$") + s;
}

export type Family = "dex" | "lending" | "vault" | "allocator" | "curator" | "bridge" | "yield" | "rwa" | "derivatives" | "basis" | "stable" | "chain" | "prediction" | "anchor_btc" | "otc" | "payments" | "insurance" | "governance" | "card" | "privacy" | "indexes" | "general";

export function familyOf(row: Row): Family {
  const cat = row.category ?? "";
  if (/Basis|Funding|Arbitrage/i.test(cat)) return "basis";
  if (/Risk Curators/i.test(cat)) return "curator";
  if (/Onchain Capital Allocator|Liquidity Manager/i.test(cat)) return "allocator";
  if (/Collateral Markets/i.test(cat)) return "lending";
  if (/Liquid Restaking|Restaking/i.test(cat)) return "yield";
  if (/Liquid Staking|Staking Pool|Yield Aggregator/i.test(cat)) return "yield";
  if (/Lending|CDP/i.test(cat)) return "lending";
  if (/Dexs|Launchpad/i.test(cat)) return "dex";
  if (/Anchor BTC|Decentralized BTC/i.test(cat)) return "anchor_btc";
  if (/Bridge|Canonical Bridge|Cross Chain/i.test(cat)) return "bridge";
  if (/Derivatives|Options|Synthetics|Perps/i.test(cat)) return "derivatives";
  if (/RWA|Reserve|Treasury/i.test(cat)) return "rwa";
  if (/Stable|USD/i.test(cat)) return "stable";
  if (/Yield|Vault|Farm|CeDeFi/i.test(cat)) return "yield";
  if (/Prediction Market/i.test(cat)) return "prediction";
  if (/^Chain$|Chain\b/i.test(cat)) return "chain";
  if (/OTC|Exchange\b.*(OTC)/i.test(cat)) return "otc";
  if (/Payments/i.test(cat)) return "payments";
  if (/Insurance/i.test(cat)) return "insurance";
  if (/Governance|Incentives/i.test(cat)) return "governance";
  if (/Card/i.test(cat)) return "card";
  if (/Privacy/i.test(cat)) return "privacy";
  if (/Indexes/i.test(cat)) return "indexes";
  return "general";
}

interface Draft { text: string; stop: string; day: string; brief: string; stopBrief: string; live?: string; stopLive?: string }

// Step 3 and step 6 per class: what to read before any token exists, and what
// to verify after one. Each names the record to keep, never a claimed mechanic:
// a balance-day rule is used only if the project's own terms state one.
interface SimCtx { cap: string; capNum: number; days: number; cash: string; openOps: number; name: string; tvl: number; n: number; }
interface ClassSpec {
  metric: string;   // the unit a launch would have to name in its docs
  path: string;     // the read-only route a reader would follow
  sim: (v: SimCtx) => string;
  ledger: string;   // what to log, and against which rule
  post: string;     // what to verify if a token is ever published
  daily_log: boolean;
  extra_docs: boolean;
}

// One block per category, keyed by the snapshot category (see familyOf). Every
// sentence says what to look up or log, and never asserts that points, fees or
// a token exist. No rate is assumed to be real: the only numbers are the stated
// paper assumptions.
const CLASS: Record<Family, ClassSpec> = {
  general: {
    metric: "recorded balance",
    path: "Read the terms and the channel that publishes them.",
    sim: (c) => `Paper walk: book ${c.cap} for ${c.days} days against the recorded balance, opening ${c.openOps} simulated transactions; every figure is a conditional trial, not a real position.`,
    ledger: "Ledger: the limit, the unit and the channel checked",
    stop: "Stop if the terms name no unit",
    post: "Confirm the same channel still publishes the limit, the unit and who may claim",
    daily_log: false, extra_docs: true,
  },
  basis: {
    metric: "hedged notional",
    path: "Read basis terms; name the hedged leg.",
    sim: (c) => `Paper walk: split ${c.cap} into two legs, ${money(c.capNum / 2)} long the hedged leg and ${money(c.capNum / 2)} short the hedge venue, ${c.days} days, opening ${c.openOps} simulated transactions; log funding both sides and the spread.`,
    ledger: "Ledger: basis, hedge leg, redemption",
    stop: "Stop if combined funding exceeds the recorded spread",
    post: "Check the hedge venue still publishes a basis and redemptions settle on time",
    daily_log: true, extra_docs: true,
  },
  curator: {
    metric: "vault balance",
    path: "Split operator from vault; read assets and exit queue.",
    sim: (c) => `Paper walk: assume two named vaults, split ${c.cap} into ${money(c.capNum / 2)} each for ${c.days} days, opening ${c.openOps} simulated transactions; log balances, the largest borrower and the exit queue.`,
    ledger: "Log each vault balance and its named operator.",
    post: "Confirm the mandate list, fee and any eligibility date are published together",
    daily_log: true, extra_docs: true,
  },
  allocator: {
    metric: "venue balance",
    path: "Trace capital to named venues; note caps and exits.",
    sim: (c) => `Paper walk: place ${c.cap} across two named venues for ${c.days} days; record each venue balance, its cap headroom and the exit path.`,
    ledger: "Log venue, balance, cap and the day read.",
    post: "Check the venue list against your recorded page and flag silent additions",
    daily_log: true, extra_docs: false,
  },
  lending: {
    metric: "supplied balance",
    path: "Read borrow and supply caps with the oracle per asset.",
    sim: (c) => `Paper walk: supply ${c.cap} at the quoted utilisation for ${c.days} days, opening ${c.openOps} simulated transactions; log borrow headroom, a borrower health factor and the withdrawal path.`,
    ledger: "Log supplied balance, utilisation and cap headroom per read.",
    post: "Re-read caps and oracle; a change without notice is a stop",
    daily_log: true, extra_docs: false,
  },
  dex: {
    metric: "venue balance",
    path: "Quote one notional, read-only: depth and impact.",
    sim: (c) => `Paper walk: assume a stated pair and band, place ${c.cap} two-sided for ${c.days} days, opening ${c.openOps} simulated transactions; log the out-of-range level, depth and fee tier.`,
    ledger: "Log depth, impact and the fee tier the quote used.",
    post: "Re-quote the same notional and compare impact with the recorded day",
    daily_log: true, extra_docs: false,
  },
  vault: {
    metric: "vault balance",
    path: "List vaults, strategies and redemption terms.",
    sim: (c) => `Paper walk: ${c.cap} in the named vault for ${c.days} days, opening ${c.openOps} simulated transactions; log share price, the strategy set and the queued exit time.`,
    ledger: "Log share price, exit terms and queue time per read.",
    post: "Verify queued exits still settle inside the published time",
    daily_log: false, extra_docs: false,
  },
  rwa: {
    metric: "reserve value",
    path: "Read issuer docs: backing, custodian, redemption.",
    sim: (c) => `Paper walk: ${c.cap} using a documented NAV per unit if eligible, held ${c.days} days against the latest attestation, opening ${c.openOps} simulated transactions; log the redemption minimum, who may redeem and its window.`,
    ledger: "Log balance, attestation date and redemption window.",
    post: "Confirm the redemption window and the latest attestation are current",
    daily_log: false, extra_docs: true,
  },
  derivatives: {
    metric: "settled trade volume",
    path: "Read margin, funding and liquidation terms.",
    sim: (c) => `Paper walk: ${c.cap} as margin on the quoted contract for ${c.days} days, opening ${c.openOps} simulated transactions; set the position so the maintenance margin stays under half of it, and log funding per day.`,
    ledger: "Log funding, open interest and the liquidation price per read.",
    post: "Re-read funding and liquidation terms; compare with your copy",
    daily_log: true, extra_docs: false,
  },
  yield: {
    metric: "staked balance",
    path: "Read how the balance is used; note rate labels.",
    sim: (c) => `Paper walk: ${c.cap} through the named strategy or staking route for ${c.days} days, opening ${c.openOps} simulated transactions; log any receipt token and its underlying and the unstake delay.`,
    ledger: "Log balance, strategy and the quoted rate\u2019s label per read.",
    post: "Confirm the strategy set is unchanged and any rate is still labelled base",
    daily_log: false, extra_docs: false,
  },
  stable: {
    metric: "reserve value",
    path: "Read the peg, collateral and reset condition.",
    sim: (c) => `Paper walk: ${c.cap} of the asset for ${c.days} days, opening ${c.openOps} simulated transactions; log its reserve figure, collateral share, mint and redeem path.`,
    ledger: "Log peg, collateral share and oracle reading.",
    post: "Re-read collateral and oracle before treating the peg as stable",
    daily_log: true, extra_docs: true,
  },
  bridge: {
    metric: "custodied or mirrored assets",
    path: "Find locked assets; read delay and admin control.",
    sim: (c) => `Paper walk: route ${c.cap} through the bridge and back over ${c.days} days, opening ${c.openOps} simulated transactions; log queue length, delay and who can change the admin.`,
    ledger: "Log queue length, delay and the admin control observed.",
    post: "Check the withdrawal queue is open and admin control has not moved",
    daily_log: true, extra_docs: true,
  },
  chain: {
    metric: "staked balance",
    path: "Read validator economics and published exits.",
    sim: (c) => `Paper walk: ${c.cap} as a described chain deposit for ${c.days} days, opening ${c.openOps} simulated transactions; log the block producer share, unbonding time and the official bridge.`,
    ledger: "Log balance, validator set and the block producer\u2019s stated share.",
    post: "Confirm the official bridge and validator set are unchanged",
    daily_log: false, extra_docs: true,
  },
  prediction: {
    metric: "resolved contract volume",
    path: "Read resolved markets only: settlement, disputes.",
    sim: (c) => `Paper walk: replay ${c.days} days of resolved contracts with no position, opening ${c.openOps} simulated transactions; log the resolution source, the settlement date and any disputed outcome.`,
    ledger: "Log resolved volume, settlement date, dispute outcome.",
    post: "Re-read settlement rules and any dispute history for changes",
    daily_log: false, extra_docs: true,
  },
  anchor_btc: {
    metric: "BTC anchored",
    path: "Read peg, custodian and redemption path.",
    sim: (c) => `Paper walk: ${c.cap} of anchored BTC for ${c.days} days, opening ${c.openOps} simulated transactions; log backing, attestation date, mint and redeem time.`,
    ledger: "Log anchored amount, custodian and redemption time.",
    post: "Verify the custodian or federation has not changed and redemptions clear",
    daily_log: false, extra_docs: true,
  },
  otc: {
    metric: "settled trade volume",
    path: "Read matching, settlement and fee rules.",
    sim: (c) => `Paper walk: ${c.cap} as an unfilled order for ${c.days} days; record the implied fill size, the settlement leg and the fee per paper fill.`,
    ledger: "Log quoted size, settlement leg and fee per paper fill.",
    post: "Confirm settlement rules and fee schedule are unchanged",
    daily_log: false, extra_docs: true,
  },
  payments: {
    metric: "routed balance",
    path: "Read routing rules and the fee schedule.",
    sim: (c) => `Paper walk: ${c.cap} as channel liquidity for ${c.days} days, opening ${c.openOps} simulated transactions; log routed value, channel balance and the fee taken per route.`,
    ledger: "Log channel or route balance, routed value and fee per read.",
    post: "Re-read routing and fee rules for changes",
    daily_log: true, extra_docs: true,
  },
  insurance: {
    metric: "cover written, claims",
    path: "Read cover terms, pricing and claims.",
    sim: (c) => `Paper walk: ${c.cap} of described cover for ${c.days} days, opening ${c.openOps} simulated transactions; log the quoted premium, the covered events and the settled claims record.`,
    ledger: "Log cover amount, quoted premium and settled claims per read.",
    post: "Confirm the cover terms and claim record are published together",
    daily_log: false, extra_docs: true,
  },
  governance: {
    metric: "published incentive budget",
    path: "Read the programme, budget and accrual rule.",
    sim: (c) => `Paper walk: ${c.cap} of described participation for ${c.days} days; record the budget, the accrual rule and the share you would expect.`,
    ledger: "Log described participation, budget and the accrual rule.",
    post: "Confirm the budget and accrual rule are published together",
    daily_log: false, extra_docs: true,
  },
  card: {
    metric: "card spend or deposit",
    path: "Read cashback terms and region limits.",
    sim: (c) => `Paper walk: ${c.cap} of described deposit for ${c.days} days, opening ${c.openOps} simulated transactions; log the quoted cashback rate, the settlement asset and the eligibility region.`,
    ledger: "Log deposit balance, quoted cashback and eligibility region.",
    post: "Confirm the terms and region are unchanged",
    daily_log: false, extra_docs: true,
  },
  privacy: {
    metric: "shielded balance",
    path: "Read proof, relayer and compliance rules.",
    sim: (c) => `Paper walk: ${c.cap} of described privacy use for ${c.days} days, opening ${c.openOps} simulated transactions; log the relayer fee, the exit route and any compliance note.`,
    ledger: "Log routed balance, relayer fee and any compliance note.",
    post: "Re-read the proof and relayer rules for changes",
    daily_log: false, extra_docs: true,
  },
  indexes: {
    metric: "index units",
    path: "Read basket, rebalance rule and fees.",
    sim: (c) => `Paper walk: ${c.cap} tracked for ${c.days} days, opening ${c.openOps} simulated transactions; log the basket weights, the next rebalance date and the stated fee.`,
    ledger: "Log basket weights, rebalance date and stated fee.",
    post: "Confirm the basket and rebalance rule are unchanged",
    daily_log: false, extra_docs: true,
  },
};
// Cash cost of the paper assumptions: carrying $1,500 for 30 days at 5%/yr is
// $6.16 and the stated fee is $10.00, so $16.16 is spent before any study time.
const BALANCE_UNITS = new Set(["vault balances", "supplied balance", "staked balance", "venue balance", "reserve value", "shielded balance"]);
function basisOf(row: Row, unit: string): "identity" | "balance" | "proxy" | "unit" {
  if (guardOf(row)) return "identity";
  if (BALANCE_UNITS.has(unit)) return "balance";
  if (unit === "hedged notional") return "proxy";
  return "unit";
}
const cashCost = (cap: number, pct: number, days: number) => cap * (pct / 100) * (days / 365);

export function planMinutes(row: Row): number[] {
  const c = CLASS[familyOf(row)];
  const n = row.refit.category_peers;
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? row.age.days : null;
  return [
    10,
    n < 3 ? 20 : 15,
    20 + (c.extra_docs ? 5 : 0),
    chg == null || age == null || Math.abs(chg) >= 10 ? 15 : 10,
    20 + (c.daily_log ? 5 : 0),
    20,
    10,
  ];
}

// A short amount, used inside sentences ("$1,500.0k" is wrong, so keep the full
// money() string and only shorten where a sentence would overflow).
const usd = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2) + "%";

// When the reader re-reads, by decision. The date is the reader's own schedule,
// not a claim about what will be published by then.
function recheckDay(decision: string, age: number | null): number {
  if (decision === "VERIFY") return 7;
  if (decision === "RECHECK") return 7;
  if (decision === "TRACE") return 7;
  if (decision === "OBSERVE") return age == null ? 30 : Math.max(1, 90 - age);
  return 30;
}

// UTC only: the re-read date comes from the snapshot as_of, never a clock.
function recheckDate(asOf: string, days: number): string {
  const t = Date.parse(asOf + "T00:00:00Z") + days * 864e5;
  return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : asOf;
}

export function buildFarmSteps(row: Row): FarmStep[] {
  const c = CLASS[familyOf(row)], ck = CHECK[familyOf(row)];
  const chain = row.chains[0] ?? "an unrecorded chain";
  const cat = row.category ?? "unrecorded";
  const n = row.refit.category_peers;
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? Math.round(row.age.days as number) : null;
  const sc = buildScenario(row);
  const f = sc.assumptions;
  const cap = money(f.simulated_capital_usd);
  const days = f.simulated_days;
  const carry = cents(f.simulated_capital_usd * (f.annual_cost_pct / 100) * (days / 365));
  const cash = money(cents(carry + f.extra_fee_usd));
  const total = money(cents(sc.break_even_usd));
  const mins = planMinutes(row);
  const tvl = row.raw.tvl_usd;
  const floor90 = Math.round(tvl * 0.9);
  const when = recheckDay(sc.decision, age);
  const on = recheckDate(row.as_of, when);
  const dayJoin = recheckDate(row.as_of, 7);
  const dayMonth = recheckDate(row.as_of, 30);
  const peer = row.refit.comparables[0];
  const r0 = peer && peer.tvl_usd > 0 && peer.mcap_usd > 0 ? peer.mcap_usd / peer.tvl_usd : null;
  const ratio = r0 == null ? null : (r0 < 0.01 ? r0.toPrecision(3) : r0.toFixed(2)) + "x";
  const tx = ck.tx, each = cents(f.extra_fee_usd / tx);
  const why = sc.decision === "TRACE" ? "peers first" : sc.decision === "RECHECK" ? "volatile or missing field" : sc.decision === "OBSERVE" ? "90-day floor" : "monthly read";
  const guard = guardOf(row);
  const SNAP = 'snapshot ' + row.as_of;
  const openOps = Math.floor(tx / 2), closeOps = tx - openOps;
  const ops = [0, 0, 0, 0, openOps, closeOps, 0];
  const d: Draft[] = [];
  d.push({
    stop: "Stop: TVL under " + usd(floor90) + " (research assumption).",
    text: "Read " + row.name + " (" + chain + "): " + usd(tvl) + " TVL, #" + row.rank + " at " + row.as_of + " snapshot; re-read " + on + ", " + why + ".",
    day: "Day 0",
    brief: "Read " + row.name + " (" + chain + "): " + usd(tvl) + " TVL, #" + row.rank,
    live: "Read " + row.name + " (" + chain + "): {TVL} TVL, #{RANK}",
    stopLive: "TVL under {FLOOR}",
    stopBrief: "TVL under " + usd(floor90),
  });
  d.push(n === 0
    ? {
        stop: "Stop: no verified peer yet.",
        text: "No " + cat + " peer on record; find and verify one before comparing.",
        day: "Day 0",
        brief: "Find a verified " + cat + " peer",
        stopBrief: "No verified peer",
      }
    : {
        stop: "Stop if that peer cannot be checked.",
        text: (n === 1 ? "Only peer " : "Nearest of " + n + ": ") + (peer?.name ?? "the peer") + (ratio ? " at " + ratio + " mcap/TVL" : " re-read") + "; verify it on the record.",
        day: "same day",
        brief: (n === 1 ? "Check " : "Nearest of " + n + ": check ") + (peer?.name ?? "the peer") + (ratio ? " at " + ratio + " cap/TVL" : ""),
        stopBrief: "Peer cannot be checked",
      });
  d.push({
    stop: "Stop if the clause names no unit or date.",
    text: "Log the official clause: unit (" + ck.unit + "), cut-off, who qualifies, and whether this activity counts in that unit for this address. Do not assume it is open.",
    day: "same day",
    brief: (basisOf(row, ck.unit) === "identity" ? "Verify issuer and eligibility: unit " + ck.unit + ", cut-off, who qualifies" : basisOf(row, ck.unit) === "unit" ? "Log a denominator first: unit " + ck.unit + ", cut-off, who qualifies" : basisOf(row, ck.unit) === "proxy" ? "Check hedged notional terms before assuming parity: unit " + ck.unit : "Log the clause: unit " + ck.unit + ", cut-off, who qualifies"),
    stopBrief: "Clause names no unit or date",
  });
  d.push({
    stop: "Stop: " + ck.exit + ".",
    text: c.path + " " + ck.prove + " Log " + ck.rec + " for " + row.name + ".",
    day: "same day",
    brief: "Log " + row.name + " · " + ck.rec,
    stopBrief: ck.exit,
  });
  const fam = familyOf(row);
  d.push({
    stop: "Stop if a step asks for a signature.",
    text: c.sim({ cap, capNum: f.simulated_capital_usd, days, cash, openOps, name: row.name, tvl, n }).replace("1 simulated transactions", "1 simulated transaction") + " Paper only: " + SIM[fam] + ".",
    day: "day 0",
    brief: "Paper " + cap + " · 30d · " + SIM[fam],
    live: "Paper {CAP} · 30d · " + SIM[fam],
    stopLive: "A step asks for a signature",
    stopBrief: "A step asks for a signature",
  });
  const d7 = chg == null ? "7d missing, not zero" : "7d base " + sign(chg), exitStop = EXIT_STOP[fam];
  d.push({
    stop: "Stop if " + exitStop[0].toLowerCase() + exitStop.slice(1) + ".",
    text: c.ledger.replace(/\.$/, "") + "; " + d7 + "; D7 " + dayJoin + " · D30 " + dayMonth + ". Paper exit: " + paper(EXIT[fam], f.simulated_capital_usd) + ".",
    day: "Day 7, Day 30",
    brief: "Log " + ck.unit + "; " + paper(EXIT[fam], f.simulated_capital_usd),
    live: "Paper · " + EXIT[fam],
    stopBrief: exitStop,
    stopLive: exitStop,
  });
  d.push({
    stop: "Stop on unverified address, terms or fee.",
    text: "If issued: " + c.post.charAt(0).toLowerCase() + c.post.slice(1) + ". After confirming the official contract and eligibility, multiply unlocked units by the bid and subtract the cost once; fees are already inside " + total + ".",
    day: "If issued",
    brief: "If issued: address, who qualifies; unlocked units × bid vs " + total,
    live: "If issued: " + c.post.replace(/\.$/, "") + ". Verify contract & eligibility. Unlocked units × bid − {COST}.",
    stopBrief: "Unverified address, terms or fee",
  });
  if (guard) d[0].text = "Verify first. " + hint(row) + " " + d[0].text;
  if (row.refit.sibling_check) d[1].text = d[1].text.replace(/\.$/, "") + ". Check " + row.refit.sibling_check.matched.join(", ") + ": same first word, marked; not proof of one asset.";
  const phases: FarmStep["phase"][] = ["pre-launch", "pre-launch", "pre-launch", "pre-launch", "paper", "paper", "post-launch"];
  const evidence: FarmStep["evidence"][] = ["snapshot", "snapshot", "conditional", "conditional", "conditional", "conditional", "conditional"];
  const feeAt = (i: number) => (ops[i] === 0 ? 0 : Math.round((cents((f.extra_fee_usd * (ops.slice(0, i + 1).reduce((a2, b2) => a2 + b2, 0))) / tx) - cents((f.extra_fee_usd * (ops.slice(0, i).reduce((a2, b2) => a2 + b2, 0))) / tx)) * 100) / 100);
  if (guard) { d[0].brief = "Verify issuer and parent for " + row.name; d[0].stopBrief = "Issuer or asset unclear"; d[0].live = d[0].brief; d[0].stopLive = d[0].stopBrief; }
  return d.map((x, i) => ({ step: i + 1, text: x.text, minutes: mins[i], cost_usd: 0, stop: x.stop, evidence: evidence[i], phase: phases[i], day: x.day, paper_ops: ops[i], paper_fee_usd: feeAt(i), brief: x.brief, stopBrief: x.stopBrief, live: x.live ?? x.brief, stopLive: x.stopLive ?? x.stopBrief }));
}
export function boardLine(s: FarmStep): string {
  const stop = String(s.stop || "").replace(/^\s*stop\s*[:\u2014\u2013-]?\s*/i, "").replace(/\.$/, "");
  const fee = s.paper_fee_usd ?? 0, ops = s.paper_ops ?? 0;
  const line = `${s.text} ${s.day ? `(${s.day}) ` : ""}$0 real, ${s.minutes} min.${ops ? ` Paper: ${ops} simulated transaction${ops === 1 ? "" : "s"}, ${money(fee)} fee.` : " No simulated transaction."} Stop: ${stop}.`;
  const clipped = line.length > 600 ? `${line.slice(0, 597).trimEnd()}...` : line;
  return clipped.length < 20 ? `${clipped} Approx. ${s.minutes} min, $0 read-only.` : clipped;
}

// The worksheet. Costs: study (minutes x rate), carry over the simulated days,
// and a fee allowance. No reward is assumed; break-even is the cost that would
// have to be recovered, and its share of the conditional value keeps full
// precision in basis points.

// Read-only paper checks. Each says what to look at, what to write down and what
// would make the reader stop. Nothing here is an activity, a fee or a reward.
// One paper action per family: what the reader books on paper, and in which unit.
const SIM: Record<Family, string> = {
  bridge: "Walk one route from source to destination on paper",
basis: "Book the hedge leg and its funding sign",
curator: "Deposit half each into two vaults of different managers",
allocator: "Book venues by cap headroom, in venue units",
lending: "Size a supply only, with no borrow",
dex: "Quote one equal notional on both routes",
vault: "Book assets, fee and queue slot",
yield: "Match each receipt to one underlying",
rwa: "If eligible, divide paper capital by published NAV per unit",
derivatives: "Book the fill at the published mark",
stable: "Compare reserve with issued supply",
chain: "Read the fee token and the validator set",
prediction: "Track the settled result and any dispute only",
anchor_btc: "Match wrapped supply to one ledger",
otc: "Book the size the named desk quotes",
payments: "Read the settlement unit, then book one payment",
insurance: "List covered events, book the reserve",
governance: "Read proposals, quorum and outcome",
card: "Read merchant eligibility, then book one reward",
privacy: "Book balances inside the shielded pool",
indexes: "Rerank at one paper notional",
general: "Book the limit in its stated unit",
};

// The second paper task: what to review, then how to leave on paper. A row is only
// ever booked here, never sent; every amount is the simulated capital.
const EXIT_STOP: Record<Family, string> = {
bridge: "Delivered amount cannot be matched to the route",
basis: "Funding erases the simulated spread",
curator: "The queue blocks the simulated withdrawal",
allocator: "Venue caps force the withdrawal below plan",
lending: "Available liquidity cannot cover the exit",
dex: "The exit quote moves beyond the logged band",
vault: "The exit queue outlasts the simulated window",
yield: "Receipts no longer match the named underlying",
rwa: "Redemption minimum exceeds the test amount",
derivatives: "Margin or mark prevents the simulated close",
stable: "The attestation date falls behind the record",
chain: "A validator change cannot be reconciled",
prediction: "A dispute leaves the result unresolved",
anchor_btc: "Backing falls short of the wrapped supply",
otc: "The desk no longer quotes the logged size",
payments: "The settled unit differs from the logged one",
insurance: "Cancelling needs more notice than the window",
governance: "The published outcome contradicts the tally",
card: "Merchant eligibility expires before settlement",
privacy: "The exit route leaves a balance unreadable",
indexes: "The tracking gap widens past the log",
general: "The stated unit cannot be read at exit",
};
const EXIT: Record<Family, string> = {
  bridge: "D7 reconcile delivered against sent. D30 exit {PART} and log the fee and wait",
basis: "D7 re-read funding. D30 unwind {HALF} and log the basis paid",
curator: "D7 check borrower concentration. D30 exit {HALF} and log queue time",
allocator: "D7 re-check venue caps. D30 withdraw {HALF} and log headroom",
lending: "D7 re-check the supply cap. D30 read the withdrawable amount",
dex: "D7 re-quote both routes. D30 exit {PART} and log the spread",
vault: "D7 re-read fee and queue. D30 exit {PART} and log queue days",
yield: "D7 re-match receipts. D30 exit {PART} and log the credited unit",
rwa: "D7 check holder cut-off. D30 test a {PART} redemption and log days to cash",
derivatives: "D7 re-check margin and mark. D30 close {PART} at the mark",
stable: "D7 re-read the attestation. D30 redeem {PART} and log settlement days",
chain: "D7 re-read the validator set. D30 log any validator change",
prediction: "D7 re-read the rules. D30 log resolution or dispute",
anchor_btc: "D7 re-check backing. D30 redeem {PART} and log attestation age",
otc: "D7 re-read the quote. D30 close {PART} and log the desk fee",
payments: "D7 re-read fees. D30 send {PART} on paper and log the settled unit",
insurance: "D7 re-read covered events. D30 cancel {PART} and log the notice",
governance: "D7 re-check quorum. D30 log the proposal outcome",
card: "D7 re-read the fee schedule. D30 spend {PART} on paper and log fees",
privacy: "D7 re-read the exit route. D30 exit {PART} and log the shielded balance",
indexes: "D7 re-read constituents. D30 exit {PART} and log the tracking gap",
general: "D7 re-read the limit. D30 exit {PART} and log the stated unit",
};

// The paper amounts used in the default copy; the page swaps in its own capital.
const paperAmounts = (capNum: number) => ({ HALF: money(cents(capNum / 2)), PART: money(cents(capNum / 4)) });
const paper = (text: string, capNum: number) => {
  const a = paperAmounts(capNum);
  return text.replace(/\{(HALF|PART|CAP)\}/g, (_, k) => (k === "CAP" ? money(capNum) : a[k as "HALF" | "PART"]));
};
const CHECK: Record<Family, { obj: string; rec: string; exit: string; tx: number; unit: string; prove: string }> = {
  bridge: { obj: "the source and destination chain on the recorded route and its delivered amount", rec: "route, delivered unit and any wait at the destination, per read", exit: "the delivered amount cannot be matched to one route", tx: 4, unit: "delivered volume", prove: "Walk one recorded route from source to destination, then log the delivered unit and the wait at each end" },
basis: { obj: "the hedge leg named in the terms and its funding figure", rec: "basis in % and the funding sign, per read", exit: "the hedge leg or the published basis disappears", tx: 5, unit: "hedged notional" , prove: "Set the hedge leg and its funding figure side by side; log basis per read and the sign of the funding." },
curator: { obj: "each vault's largest single borrower and its reported limit", rec: "largest borrower share of the vault, in %", exit: "one borrower passes the stated limit", tx: 4, unit: "vault balances" , prove: "Split the vault into two groups by manager; log each manager's limit and the largest borrower inside it." },
allocator: { obj: "the named venues, their caps and what share the record shows", rec: "venue name, balance and cap headroom, per read", exit: "a venue appears that the record does not name", tx: 4, unit: "venue balance" , prove: "List each venue with its cap; log balance against cap headroom so an unnamed venue shows up." },
lending: { obj: "collateral factors, liquidation threshold and oracle per asset", rec: "distance to liquidation, in % of the threshold", exit: "the oracle or a factor changes without notice", tx: 4, unit: "supplied balance" , prove: "Log the supply cap and borrowed share; enter the record only if withdrawal headroom stays above the paper draw." },
dex: { obj: "a bounded quote at a stated notional on each route", rec: "quoted depth and impact in %, at one size", exit: "the quote cannot be bound to one size", tx: 6, unit: "quoted liquidity" , prove: "Quote one stated size per route; log the quoted band and slippage in % at that size, then the fill." },
vault: { obj: "each vault's assets, fee and withdrawal queue", rec: "assets, fee in % and queue length, per read", exit: "the fee or the queue is no longer published", tx: 4, unit: "vault assets" , prove: "Log assets, fee and queue length; enter the paper record at the queue slot the terms state." },
yield: { obj: "the receipt token and what the staking route credits", rec: "receipt underlyings and the credited unit, per read", exit: "a receipt cannot be matched to one underlying", tx: 5, unit: "staked balance" , prove: "Match each receipt to its underlying; log the credited unit before booking any paper balance." },
rwa: { obj: "the latest reserve proof, NAV per unit and the minimum redemption", rec: "reserve proof date, NAV per unit and redemption minimum", exit: "reserve proof or NAV is missing", tx: 3, unit: "reserve value" , prove: "Compare a quarter of the paper capital with the redemption minimum. Record the window and closing date. Stop if NAV is unavailable." },
derivatives: { obj: "the margin rule, mark source and settlement window", rec: "initial margin in % and the mark source", exit: "settlement terms are not stated", tx: 5, unit: "open interest" , prove: "Log initial margin, the mark source and the settlement window; book the paper fill at the mark." },
stable: { obj: "reserve attestation, issuer list and redemption terms", rec: "reserve figure and who may redeem", exit: "attestation is stale or unsigned", tx: 3, unit: "reserve value" , prove: "Compare the reserve figure with issued supply; log who may redeem and the stated settlement time." },
chain: { obj: "the fee token, its supply page and the validator set", rec: "fee token symbol, supply and validator count", exit: "the fee token is not the native unit", tx: 4, unit: "fee token supply" , prove: "Log the fee token, its supply page and the validator count; note whether the fee unit is native." },
prediction: { obj: "market rules, resolution source and settlement timing", rec: "resolution source and the settlement date", exit: "the resolution source is unstated", tx: 4, unit: "open interest" , prove: "Log the resolution source and the settlement date; book the paper position only after both." },
anchor_btc: { obj: "the wrapper's backing, attestation and redemption route", rec: "backing figure, attestation date, redemption terms", exit: "backing cannot be matched to one ledger", tx: 4, unit: "wrapped supply" , prove: "Match the wrapped supply to one ledger; log the attestation date and the redemption terms." },
otc: { obj: "the quoted desk terms and who states the price", rec: "the quoted unit and the quote source", exit: "the price is stated by no named party", tx: 3, unit: "quoted notional" , prove: "Log the quoted unit and the party stating the price; book the paper size at that quote." },
payments: { obj: "the settlement asset, fee and who settles", rec: "settlement asset and fee, per read", exit: "the settlement asset is unnamed", tx: 3, unit: "settled volume" , prove: "Log the settlement asset, the fee and who settles; record paper volume in the settlement unit." },
insurance: { obj: "covered events, claim process and the reserve backing it", rec: "the covered event list and the reserve figure", exit: "the covered events are not listed", tx: 3, unit: "covered value" , prove: "List the covered events and the reserve figure; log each claim window before booking." },
governance: { obj: "proposal counts, quorum and the voting unit", rec: "proposals and quorum in the stated unit", exit: "the voting unit is not stated", tx: 4, unit: "votes cast" , prove: "Log proposals, quorum and the voting unit; note who may vote and the deadline." },
card: { obj: "the issuer, the settlement asset and the fee schedule", rec: "settlement asset and fee, per read", exit: "the settlement asset is unnamed", tx: 3, unit: "spend volume" , prove: "Log the settlement asset and the fee per spend; book paper spend in that asset." },
privacy: { obj: "the shielded pool size and its exit route", rec: "pool size and exit terms, per read", exit: "the exit route is not documented", tx: 4, unit: "shielded balance" , prove: "Log the pool size and the exit route; book paper balances only inside the shielded pool." },
indexes: { obj: "the index constituents and the stated weights", rec: "constituent list and weights, per read", exit: "constituents are not published", tx: 3, unit: "indexed notional" , prove: "Log constituents and weights; recompute the index level at one paper notional." },
general: { obj: "the operating limit and the unit the record uses", rec: "the limit and the unit, per read", exit: "the unit is not stated", tx: 3, unit: "recorded balance" , prove: "Log the operating limit and its unit; enter the paper record only in that unit." },
};

// Snapshot-only risk notes: what the record itself says about the marked family
// and the asset, before any other reading. Empty when nothing applies.
function siblingNote(row: Row): string {
  const s = row.refit.sibling_check;
  if (!s) return "";
  return "Another row, " + s.matched.join(", ") + ", shares the first word '" + s.word + "' and carries a marker (" + s.via.join("; ") + "); review whether they are the same product. This is not proof of one asset.";
}
const VER_TAIL = /\s(v\d+(\.\d+)?|\d+\.\d+)$/i;
// Short prompts for the first step: which line of the record to check, and no claim about what it means.
function hint(row: Row): string {
  const cat = (row.category ?? "").toLowerCase(), name = (row.name ?? "").toLowerCase(), size = row.raw.tvl_usd >= row.floor_usd;
  const cues: string[] = [];
  if (row.refit.has_token_marker === true) cues.push("a token already on record");
  if (size && !row.on_watchlist) cues.push("off-list at size");
  if (VER_TAIL.test(row.name)) cues.push("the product version");
  if (/^chain$|(^|\s)chain$/.test(cat)) cues.push("a native chain token");
  if (/stable|usd/.test(cat) || /wrapper/.test(name)) cues.push("the claim behind the wrapper");
  if (/staking pool|restaking/.test(cat)) cues.push("the receipt of staking");
  if (/anchor btc|decentralized btc/.test(cat) || /btc/.test(name)) cues.push("the backing of the BTC line");
  if (row.refit.family_has_marker === true) cues.push("the marked version of this family");
  if (row.refit.sibling_check) cues.push("the marked sibling " + row.refit.sibling_check.matched.join(", "));
  return cues.length ? "Check " + cues.join(", ") + ", then the issuer, accounts that receive units and the stated terms. Stop on mismatch." : "";
}
function guardOf(row: Row): string {
  const cat = (row.category ?? "").toLowerCase(), name = (row.name ?? "").toLowerCase();
  const own = row.refit.has_token_marker === true, fam = row.refit.family_has_marker === true, sib = siblingNote(row);
  // The first reason that fits, then any marked sibling the snapshot already names.
  const off = !row.on_watchlist && row.raw.tvl_usd >= row.floor_usd ? "Off-list at or above the TVL floor. Parent data is absent. Confirm issuer and parent before counting a separate asset." : "";
  const edition = VER_TAIL.test(row.name) ? "Version suffix. Check whether earlier releases share one asset." : "";
  const say = (t: string) => [t,sib,off,edition].filter(Boolean).join(" ");
  if (own) return say("The snapshot already records a token marker for this row; confirm which asset it belongs to before any other reading.");
  if (/^chain$|(^|\s)chain$/.test(cat)) return say("This row is a chain: it may already have a native fee token outside the record; confirm ownership before any other reading.");
  if (/stable|usd/.test(cat) || /wrapper/.test(name)) return say("This is a stablecoin or wrapper-shaped record: the unit may be a claim on another asset; confirm which asset is being read.");
  if (/staking pool|restaking/.test(cat)) return say("This is a staking or restaking route: a receipt may stand for an asset already marked elsewhere; trace the receipt first.");
  if (/anchor btc|decentralized btc/.test(cat) || /btc/.test(name)) return say("This row is BTC-related and may be a derivative of an asset already recorded; check the backing before any other reading.");
  if (fam) return say("Another version of this family already carries a token marker; this unmarked row may be a duplicate view; recheck ownership first.");
  return say("");
}

export function buildScenario(row: Row): Scenario {
  const a = { ...ASSUMPTIONS, study_minutes: planMinutes(row).reduce((x, y) => x + y, 0) };
  const n = row.refit.category_peers;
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
  const ck = CHECK[familyOf(row)];
  const tx = ck.tx;
  const trial = { unit: ck.unit, check: ck.obj, tx, feeEach: a.extra_fee_usd / tx, poolPct: 1, eligiblePct: 25, basis: basisOf(row, ck.unit) };
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? (row.age.days as number) : null;
  // Four mutually exclusive research tasks. The first rule that matches wins, so
  // every row gets exactly one, and the reason quotes the figure that fired it.
  let decision: Scenario["decision"];
  let reason: string;
  const guard = guardOf(row);
  if (guard) {
    const sib = row.refit.sibling_check;
    decision = "VERIFY";
    reason = "identity first: " + guard.replace(/^(This|The) row /, "the row ").replace(/\.$/, "") + ", or stop";
  } else if (n < 3) {
    decision = "TRACE";
    reason = (n === 0 ? "no same-category peers, so the rank is structural" : "only " + n + " same-category " + (n === 1 ? "peer" : "peers") + ", so trace comparables first");
  } else if (chg == null || age == null) {
    decision = "RECHECK";
    reason = (chg == null ? "the 7-day change is missing" : "the tracking start is missing") + "; recheck when the next snapshot fills it";
  } else if (Math.abs(chg) >= 10) {
    decision = "RECHECK";
    reason = "the figure moved " + (chg > 0 ? "+" : "") + chg.toFixed(2) + "% in seven days, at or beyond the ±10% threshold, with " + n + (n === 1 ? " peer" : " peers");
  } else if (age < 90) {
    decision = "OBSERVE";
    reason = "tracked " + Math.round(age) + " days with " + n + (n === 1 ? " peer" : " peers") + ": too short a sample to study yet";
  } else {
    decision = "STUDY";
    reason = n + (n === 1 ? " peer, " : " peers, ") + age + " days tracked and " + (chg == null ? "no 7-day figure" : chg.toFixed(2) + "% over seven days");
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
    "Basis: " + trial.basis + (trial.basis === "identity" ? "; time and simulated cost only, no share or return" : trial.basis === "proxy" ? "; time and simulated cost only until a 1:1 TVL basis is enabled" : trial.basis === "unit" ? "; no denominator in the unit, so time and simulated cost only" : "; unit " + trial.unit + " is counted as recorded"),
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
    guard: guardOf(row), trial,
  };
}

// Self-check: 6 or 7 steps, 20 to 600 chars, a time from STEP_MINUTES, a $0
// cost, a stop rule, no on-chain instruction.
export function checkPlan(steps: FarmStep[]): string[] {
  const problems: string[] = [];
  if (steps.length < 6 || steps.length > 7) problems.push(`${steps.length} steps (6 to 7 expected)`);
  const total = steps.reduce((a, s) => a + s.minutes, 0);
  if (!(total > 0)) problems.push(`step minutes total ${total}`);
  const banned = /connect (?:your )?wallet|sign (?:a |the )?(?:transaction|message)|approve (?:a |the )?spend|send (?:usdc|usdt|funds)/i;
  steps.forEach((s, i) => {
    const len = s.text.trim().length;
    if (len < 20 || len > 600) problems.push(`step ${i + 1} is ${len} chars (20 to 600 expected)`);
    if (!STEP_MINUTES.includes(s.minutes)) problems.push(`step ${i + 1} has ${s.minutes} min, outside the plan presets`);
    if (s.cost_usd !== 0) problems.push(`step ${i + 1} is not a zero-cost read`);
    if (s.stop.trim().length < 12) problems.push(`step ${i + 1} has no stop rule`);
    if (banned.test(s.text) || banned.test(s.stop)) problems.push(`step ${i + 1} instructs an on-chain action`);
    const line = boardLine(s);
    if (line.length < 20 || line.length > 600) problems.push(`step ${i + 1} board line is ${line.length} chars`);
  });
  return problems;
}
// The contract the page and the tests both rely on: the scenario's study time is
// exactly the sum of this row's seven steps, and the decision is one of four.
export function checkScenario(row: Row): string[] {
  const steps = buildFarmSteps(row);
  const sc = buildScenario(row);
  const problems: string[] = [];
  const sum = steps.reduce((a, s) => a + s.minutes, 0);
  if (sum !== sc.assumptions.study_minutes) problems.push(`steps sum ${sum}, scenario says ${sc.assumptions.study_minutes}`);
  if (["VERIFY", "TRACE", "RECHECK", "OBSERVE", "STUDY"].indexOf(sc.decision) < 0) problems.push(`unknown decision ${sc.decision}`);
  if (steps.length !== 7) problems.push(`${steps.length} steps`);
  return problems.concat(checkPlan(steps));
}