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
  guard: string;
  trial: { unit: string; check: string; tx: number; feeEach: number; poolPct: number; eligiblePct: number };
  decision: "TRACE" | "RECHECK" | "OBSERVE" | "STUDY";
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

interface Draft { text: string; stop: string }

// Step 3 and step 6 per class: what to read before any token exists, and what
// to verify after one. Each names the record to keep, never a claimed mechanic:
// a balance-day rule is used only if the project's own terms state one.
interface ClassSpec {
  metric: string;   // the unit a launch would have to name in its docs
  path: string;     // the read-only route a reader would follow
  sim: (cap: string, days: number, cash: string) => string;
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
  basis: {
    metric: "hedged notional",
    path: "Read basis terms; describe the hedged leg.",
    sim: (cap, d, cash) => {
      var n0 = Number(cap.replace(/[^0-9.]/g, "")), bill = Number(cash.replace(/[^0-9.]/g, ""));
      var pct = n0 > 0 ? (bill / n0) * 100 : 0;
      return "Paper: " + cap + ", " + d + " days, bill " + cash + "; needs net funding " + pct.toFixed(3) + "% of capital over the term.";
    },
    ledger: "Ledger: basis, hedge leg, redemption",
    post: "Check the hedge venue still publishes a basis and redemptions settle on time",
    daily_log: true, extra_docs: true,
  },
  curator: {
    metric: "vault balances managed",
    path: "Split operator from vault; read assets and exit queue.",
    sim: (cap, d, cash) => "Paper: " + cap + " as two $750 halves for " + d + " days (" + cash + " cash); record each vault's share.",
    ledger: "Log each vault balance and its named operator.",
    post: "Confirm the mandate list, fee and any eligibility date are published together",
    daily_log: true, extra_docs: true,
  },
  allocator: {
    metric: "venue balances, days deployed",
    path: "Trace capital to named venues; note caps and exits.",
    sim: (cap, d, cash) => "Paper: place " + cap + " across two named venues for " + d + " days; record each share and cap headroom.",
    ledger: "Log venue, balance, cap and the day read.",
    post: "Check the venue list against your recorded page and flag silent additions",
    daily_log: true, extra_docs: false,
  },
  lending: {
    metric: "supplied balance",
    path: "Read supply/borrow caps and the oracle per asset.",
    sim: (cap, d, cash) => "Paper: supply " + cap + " against the quoted utilisation for " + d + " days; record cap headroom.",
    ledger: "Log supplied balance, utilisation and cap headroom per read.",
    post: "Re-read caps and oracle; a change without notice is a stop",
    daily_log: true, extra_docs: false,
  },
  dex: {
    metric: "liquidity or volume",
    path: "Quote a small notional read-only: depth and impact.",
    sim: (cap, d, cash) => "Paper: " + cap + " of liquidity in a stated price band for " + d + " days (" + cash + " cash); log the quoted impact.",
    ledger: "Log depth, impact and the fee tier the quote used.",
    post: "Re-quote the same notional and compare impact with the recorded day",
    daily_log: true, extra_docs: false,
  },
  vault: {
    metric: "vault share-days",
    path: "List vaults, strategies and redemption terms.",
    sim: (cap, d, cash) => "Paper: " + cap + " in the dominant vault for " + d + " days (" + cash + " cash); log share-days and exit time.",
    ledger: "Log share price, exit terms and queue time per read.",
    post: "Verify queued exits still settle inside the published time",
    daily_log: false, extra_docs: false,
  },
  rwa: {
    metric: "balance-days vs attestation",
    path: "Read issuer docs: backing, custodian, redemption.",
    sim: (cap, d, cash) => "Paper: " + cap + " held " + d + " days; record the attestation date at each read.",
    ledger: "Log balance, attestation date and redemption window.",
    post: "Confirm the redemption window and the latest attestation are current",
    daily_log: false, extra_docs: true,
  },
  derivatives: {
    metric: "open interest or funding days",
    path: "Read margin, funding and liquidation terms.",
    sim: (cap, d, cash) => "Paper: " + cap + " as margin against the quoted liquidation distance for " + d + " days; log funding.",
    ledger: "Log funding, open interest and the liquidation price per read.",
    post: "Re-read funding and liquidation terms; compare with your copy",
    daily_log: true, extra_docs: false,
  },
  yield: {
    metric: "balance-days in the strategy",
    path: "Read how the balance is used; note rate labels.",
    sim: (cap, d, cash) => "Paper: " + cap + " in the named strategy for " + d + " days; record the label of any quoted rate.",
    ledger: "Log balance, strategy and the quoted rate's label per read.",
    post: "Confirm the strategy set is unchanged and any rate is still labelled base",
    daily_log: false, extra_docs: false,
  },
  stable: {
    metric: "supply or minted balance",
    path: "Read the peg, collateral and reset condition.",
    sim: (cap, d, cash) => "Paper: " + cap + " of the stable asset for " + d + " days; log peg and collateral share.",
    ledger: "Log peg, collateral share and oracle reading.",
    post: "Re-read collateral and oracle before treating the peg as stable",
    daily_log: true, extra_docs: true,
  },
  bridge: {
    metric: "custodied or mirrored assets",
    path: "Find locked assets; read delay and admin control.",
    sim: (cap, d, cash) => "Paper: route " + cap + " through the bridge for " + d + " days; record queue length each read.",
    ledger: "Log queue length, delay and the admin control observed.",
    post: "Check the withdrawal queue is open and admin control has not moved",
    daily_log: true, extra_docs: true,
  },
  chain: {
    metric: "staked or deposited balance",
    path: "Read validator economics and published exits.",
    sim: (cap, d, cash) => "Paper: " + cap + " as a described chain deposit for " + d + " days; log the block producer's share.",
    ledger: "Log balance, validator set and the block producer's stated share.",
    post: "Confirm the official bridge and validator set are unchanged",
    daily_log: false, extra_docs: true,
  },
  prediction: {
    metric: "resolved contract volume",
    path: "Read resolved markets only: settlement, disputes.",
    sim: (cap, d, cash) => "Paper: replay " + d + " days of resolved contracts; record volume and any disputed settlement.",
    ledger: "Log resolved volume, settlement date, dispute outcome.",
    post: "Re-read settlement rules and any dispute history for changes",
    daily_log: false, extra_docs: true,
  },
  anchor_btc: {
    metric: "BTC anchored, holding days",
    path: "Read peg, custodian and redemption path.",
    sim: (cap, d, cash) => "Paper: " + cap + " of anchored BTC for " + d + " days; log the mint and redeem route each read.",
    ledger: "Log anchored amount, custodian and redemption time.",
    post: "Verify the custodian or federation has not changed and redemptions clear",
    daily_log: false, extra_docs: true,
  },
  otc: {
    metric: "settled trade volume",
    path: "Read matching, settlement and fee rules.",
    sim: (cap, d, cash) => "Paper: " + cap + " as a described order over " + d + " days; record the implied fill and settlement leg.",
    ledger: "Log quoted size, settlement leg and fee per paper fill.",
    post: "Confirm settlement rules and fee schedule are unchanged",
    daily_log: false, extra_docs: true,
  },
  payments: {
    metric: "routed value or liquidity",
    path: "Read routing rules and the fee schedule.",
    sim: (cap, d, cash) => "Paper: " + cap + " of channel liquidity for " + d + " days; log routed value and fees per read.",
    ledger: "Log channel or route balance, routed value and fee per read.",
    post: "Re-read routing and fee rules for changes",
    daily_log: true, extra_docs: true,
  },
  insurance: {
    metric: "cover written, claims",
    path: "Read cover terms, pricing and claims.",
    sim: (cap, d, cash) => "Paper: " + cap + " of described cover for " + d + " days; record the premium quote and claim history.",
    ledger: "Log cover amount, quoted premium and settled claims per read.",
    post: "Confirm the cover terms and claim record are published together",
    daily_log: false, extra_docs: true,
  },
  governance: {
    metric: "published incentive budget",
    path: "Read the programme, budget and accrual rule.",
    sim: (cap, d, cash) => "Paper: " + cap + " of described participation for " + d + " days; record the budget share you would expect.",
    ledger: "Log described participation, budget and the accrual rule.",
    post: "Confirm the budget and accrual rule are published together",
    daily_log: false, extra_docs: true,
  },
  card: {
    metric: "card spend or deposit",
    path: "Read cashback terms and region limits.",
    sim: (cap, d, cash) => "Paper: " + cap + " of described deposit for " + d + " days; record the quoted cashback terms.",
    ledger: "Log deposit balance, quoted cashback and eligibility region.",
    post: "Confirm the terms and region are unchanged",
    daily_log: false, extra_docs: true,
  },
  privacy: {
    metric: "minted notes or routed balance",
    path: "Read proof, relayer and compliance rules.",
    sim: (cap, d, cash) => "Paper: " + cap + " of described privacy use for " + d + " days; log relayer fees and any compliance note.",
    ledger: "Log routed balance, relayer fee and any compliance note.",
    post: "Re-read the proof and relayer rules for changes",
    daily_log: false, extra_docs: true,
  },
  indexes: {
    metric: "index units",
    path: "Read basket, rebalance rule and fees.",
    sim: (cap, d, cash) => "Paper: " + cap + " tracked for " + d + " days; log the basket weights and rebalance date.",
    ledger: "Log basket weights, rebalance date and stated fee.",
    post: "Confirm the basket and rebalance rule are unchanged",
    daily_log: false, extra_docs: true,
  },
};

// Cash cost of the paper assumptions: carrying $1,500 for 30 days at 5%/yr is
// $6.16 and the stated fee is $10.00, so $16.16 is spent before any study time.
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
  const peer = row.refit.comparables[0];
  const r0 = peer && peer.tvl_usd > 0 && peer.mcap_usd > 0 ? peer.mcap_usd / peer.tvl_usd : null;
  const ratio = r0 == null ? null : (r0 < 0.01 ? r0.toPrecision(3) : r0.toFixed(2)) + "x";
  const why = sc.decision === "TRACE" ? "peers first" : sc.decision === "RECHECK" ? "volatile or missing field" : sc.decision === "OBSERVE" ? "90-day floor" : "monthly read";
  const d: Draft[] = [];
  d.push({
    stop: "Stop: TVL under " + usd(floor90) + " (research assumption).",
    text: "Read " + row.name + " (" + chain + "): " + usd(tvl) + " TVL, #" + row.rank + " at " + row.as_of + " snapshot; re-read " + on + ", " + why + ".",
  });
  d.push(n === 0
    ? {
        stop: "Stop: no verified peer yet.",
        text: "No " + cat + " peer on record; find and verify one before comparing.",
      }
    : {
        stop: "Stop if that peer cannot be checked.",
        text: (n === 1 ? "Only peer " : "Nearest of " + n + ": ") + (peer?.name ?? "the peer") + (ratio ? " at " + ratio + " mcap/TVL" : " re-read") + "; verify it on the record.",
      });
  d.push({
    stop: "Stop if the clause names no unit or date.",
    text: "Log the official clause: unit (" + c.metric + "), cut-off, who qualifies.",
  });
  d.push({
    stop: "Stop: " + ck.exit + ".",
    text: c.path + " Log " + ck.rec + " for " + row.name + ".",
  });
  d.push({
    stop: "Stop if a step asks for a signature.",
    text: c.sim(cap, days, cash),
  });
  const d7 = chg == null ? "7d missing, not zero" : "7d base " + sign(chg);
  d.push({
    stop: "Stop if no rule, unit or date is logged.",
    text: c.ledger.replace(/\.$/, "") + "; " + d7 + "; log from " + row.as_of + ", recheck +7d and +30d.",
  });
  d.push({
    stop: "Stop on unverified address, terms or fee.",
    text: c.post.charAt(0).toUpperCase() + c.post.slice(1) + "; if a launch is announced, check the official address, who qualifies and the fee; net amount vs " + total + ".",
  });
  const phases: FarmStep["phase"][] = ["pre-launch", "pre-launch", "pre-launch", "pre-launch", "paper", "paper", "post-launch"];
  const evidence: FarmStep["evidence"][] = ["snapshot", "snapshot", "conditional", "conditional", "conditional", "conditional", "conditional"];
  return d.map((x, i) => ({ step: i + 1, text: x.text, minutes: mins[i], cost_usd: 0, stop: x.stop, evidence: evidence[i], phase: phases[i] }));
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

// Read-only paper checks. Each says what to look at, what to write down and what
// would make the reader stop. Nothing here is an activity, a fee or a reward.
const CHECK: Record<Family, { obj: string; rec: string; exit: string; tx: number; unit: string }> = {
basis: { obj: "the hedge leg named in the terms and its funding figure", rec: "basis in % and the funding sign, per read", exit: "the hedge leg or the published basis disappears", tx: 5, unit: "hedged notional" },
curator: { obj: "each vault's largest single borrower and its reported limit", rec: "largest borrower share of the vault, in %", exit: "one borrower passes the stated limit", tx: 4, unit: "vault balances" },
allocator: { obj: "the named venues, their caps and what share the record shows", rec: "venue name, balance and cap headroom, per read", exit: "a venue appears that the record does not name", tx: 4, unit: "venue balance" },
lending: { obj: "collateral factors, liquidation threshold and oracle per asset", rec: "distance to liquidation, in % of the threshold", exit: "the oracle or a factor changes without notice", tx: 4, unit: "supplied balance" },
dex: { obj: "a bounded quote at a stated notional on each route", rec: "quoted depth and impact in %, at one size", exit: "the quote cannot be bound to one size", tx: 6, unit: "quoted liquidity" },
vault: { obj: "each vault's assets, fee and withdrawal queue", rec: "assets, fee in % and queue length, per read", exit: "the fee or the queue is no longer published", tx: 4, unit: "vault assets" },
yield: { obj: "the receipt token and what the staking route credits", rec: "receipt underlyings and the credited unit, per read", exit: "a receipt cannot be matched to one underlying", tx: 5, unit: "staked balance" },
rwa: { obj: "the reserve documents and the redemption route they name", rec: "reserve figure, unit and the redemption window", exit: "the reserve document is withdrawn", tx: 3, unit: "reserve value" },
derivatives: { obj: "the margin rule, mark source and settlement window", rec: "initial margin in % and the mark source", exit: "settlement terms are not stated", tx: 5, unit: "open interest" },
stable: { obj: "reserve attestation, issuer list and redemption terms", rec: "reserve figure and who may redeem", exit: "attestation is stale or unsigned", tx: 3, unit: "reserve value" },
chain: { obj: "the fee token, its supply page and the validator set", rec: "fee token symbol, supply and validator count", exit: "the fee token is not the native unit", tx: 4, unit: "fee token supply" },
prediction: { obj: "market rules, resolution source and settlement timing", rec: "resolution source and the settlement date", exit: "the resolution source is unstated", tx: 4, unit: "open interest" },
anchor_btc: { obj: "the wrapper's backing, attestation and redemption route", rec: "backing figure, attestation date, redemption terms", exit: "backing cannot be matched to one ledger", tx: 4, unit: "wrapped supply" },
otc: { obj: "the quoted desk terms and who states the price", rec: "the quoted unit and the quote source", exit: "the price is stated by no named party", tx: 3, unit: "quoted notional" },
payments: { obj: "the settlement asset, fee and who settles", rec: "settlement asset and fee, per read", exit: "the settlement asset is unnamed", tx: 3, unit: "settled volume" },
insurance: { obj: "covered events, claim process and the reserve backing it", rec: "the covered event list and the reserve figure", exit: "the covered events are not listed", tx: 3, unit: "covered value" },
governance: { obj: "proposal counts, quorum and the voting unit", rec: "proposals and quorum in the stated unit", exit: "the voting unit is not stated", tx: 4, unit: "votes cast" },
card: { obj: "the issuer, the settlement asset and the fee schedule", rec: "settlement asset and fee, per read", exit: "the settlement asset is unnamed", tx: 3, unit: "spend volume" },
privacy: { obj: "the shielded pool size and its exit route", rec: "pool size and exit terms, per read", exit: "the exit route is not documented", tx: 4, unit: "shielded balance" },
indexes: { obj: "the index constituents and the stated weights", rec: "constituent list and weights, per read", exit: "constituents are not published", tx: 3, unit: "indexed notional" },
general: { obj: "the operating limit and the unit the record uses", rec: "the limit and the unit, per read", exit: "the unit is not stated", tx: 3, unit: "recorded balance" },
};

// Snapshot-only risk notes: what the record itself says about the marked family
// and the asset, before any other reading. Empty when nothing applies.
function guardOf(row: Row): string {
  const cat = (row.category ?? "").toLowerCase(), name = (row.name ?? "").toLowerCase();
  const own = row.refit.has_token_marker === true, fam = row.refit.family_has_marker === true;
  if (own) return "The snapshot already records a token marker for this row; confirm which asset it belongs to before any other reading.";
  if (/^chain$|(^|\s)chain$/.test(cat)) return "This row is a chain: it may already have a native fee token outside the record; confirm ownership before any other reading.";
  if (/stable|usd/.test(cat) || /wrapper/.test(name)) return "This is a stablecoin or wrapper-shaped record: the unit may be a claim on another asset; confirm which asset is being read.";
  if (/staking pool|restaking/.test(cat)) return "This is a staking or restaking route: a receipt may stand for an asset already marked elsewhere; trace the receipt first.";
  if (/anchor btc|decentralized btc/.test(cat) || /btc/.test(name)) return "This row is BTC-related and may be a derivative of an asset already recorded; check the backing before any other reading.";
  if (fam) return "Another version of this family already carries a token marker; this unmarked row may be a duplicate view; recheck ownership first.";
  return "";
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
  const trial = { unit: ck.unit, check: ck.obj, tx, feeEach: a.extra_fee_usd / tx, poolPct: 1, eligiblePct: 25 };
  const chg = row.raw.change_7d;
  const age = row.age.status === "known" ? (row.age.days as number) : null;
  // Four mutually exclusive research tasks. The first rule that matches wins, so
  // every row gets exactly one, and the reason quotes the figure that fired it.
  let decision: Scenario["decision"];
  let reason: string;
  if (n < 3) {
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
  if (["TRACE", "RECHECK", "OBSERVE", "STUDY"].indexOf(sc.decision) < 0) problems.push(`unknown decision ${sc.decision}`);
  if (steps.length !== 7) problems.push(`${steps.length} steps`);
  return problems.concat(checkPlan(steps));
}