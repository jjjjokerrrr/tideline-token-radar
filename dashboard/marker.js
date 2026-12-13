((G) => {
"use strict";
const BRIDGE = new Set(["Bridge", "Canonical Bridge", "Cross Chain Bridge"]);
const DERIV = new Set(["Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX"]);
const EXCH = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const word = (w) => new RegExp("(^|[^a-z])" + w + "([^a-z]|$)", "i");
const tokened = (p) => p.gecko_id != null || p.symbol != null;
const cap = (p) => (typeof p.mcap_usd === "number" && p.mcap_usd > 0 ? p.mcap_usd : 0);
const shape = (p) => {
const cat = p.category ?? "", name = p.name.trim();
return word("wrapped").test(name) || word("staked").test(name) || word("staking").test(name) ||
DERIV.has(cat) || BRIDGE.has(cat) || EXCH.test(name) || word("wrapped").test(cat) || /staked|wrapped|restaked/i.test(cat);
};
const rank = (p) => { const v = VER.exec(p.name); return v ? Number(v[1].replace(/[vV]/, "")) || 1 : 1; };
const keyOf = (p) => p.name.replace(VER, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const guardOf = (p) => {
const cat = (p.category ?? "").toLowerCase(), name = (p.name ?? "").toLowerCase();
if (/^chain$|(^|\s)chain$/.test(cat)) return "chain";
if (/stable|usd/.test(cat) || /wrapper/.test(name)) return "stable";
if (/staking pool|restaking/.test(cat)) return "staking";
if (/anchor btc|decentralized btc/.test(cat) || /btc/.test(name)) return "btc";
if (/lending|cdp/.test(cat) && tokened(p)) return "marker";
return "";
};
const siblingOf = (p, all) => {
const w = String(p.slug).split("-")[0].toLowerCase();
if (w.length < 3) return null;
const hit = all.find((q) => q.slug !== p.slug && String(q.slug).split("-")[0].toLowerCase() === w && tokened(q));
return hit ? hit.slug : null;
};
function screen(snap) {
const watch = new Set(snap.watchlist || []), groups = new Map();
snap.protocols.forEach((p) => { const k = keyOf(p); (groups.get(k) || groups.set(k, []).get(k)).push(p); });
const out = [];
for (const p of snap.protocols) {
let kind = "subject", listed = false;
const clash = watch.has(p.slug) && tokened(p);
if (watch.has(p.slug)) listed = true;
else if (tokened(p)) { kind = cap(p) > 0 ? "marked-cap" : "marked"; }
else if (shape(p)) { if (word("wrapped").test(p.name) || word("staked").test(p.name) || word("staking").test(p.name)) kind = "wrapped"; else if (DERIV.has(p.category ?? "")) kind = "derivative"; else if (BRIDGE.has(p.category ?? "")) kind = "bridge"; else if (EXCH.test(p.name)) kind = "exchange"; else kind = "wrapped"; }
else {
const fam = groups.get(keyOf(p)) || [p];
const free = fam.filter((q) => !tokened(q) && !shape(q));
const picks = watch.size ? free.filter((q) => watch.has(q.slug)) : [];
const pool = picks.length ? picks : free;
const keep = pool.slice().sort((a, b) => rank(b) - rank(a) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))[0] || null;
if (!VER.test(p.name) && fam.length === 1) listed = true;
else if (keep && keep.slug === p.slug) { listed = true; }
else kind = "version";
}
out.push({ slug: p.slug, kind: listed ? "subject" : kind, listed, clash, guard: guardOf(p), sibling: siblingOf(p, snap.protocols) });
}
return out;
}
function screenRadar(D) {
const errs = [], push = (m) => { if (errs.length < 12) errs.push(m); };
const src = D && D.snapshot ? D : { rows: (D && D.rows) || [], excluded: (D && D.excluded) || [], snapshot: D };
const snap = src.snapshot;
if (!snap || !Array.isArray(snap.protocols)) return { ok: false, errors: ["no snapshot"] };
const mine = new Map(screen(snap).map((x) => [x.slug, x]));
const rows = src.rows, ex = src.excluded, seen = new Set();
const same = (k, m) => k === m || (k === "has_token" && (m === "marked" || m === "marked-cap"));
rows.forEach((r) => seen.add(r.slug));
ex.forEach((r) => seen.add(r.slug));
snap.protocols.forEach((p) => { if (!seen.has(p.slug)) push("missing:" + p.slug); });
if (seen.size !== snap.protocols.length) push("coverage " + seen.size + " of " + snap.protocols.length);
rows.forEach((r) => { const m = mine.get(r.slug); if (!m || !m.listed) push("ranked but screened out:" + r.slug); });
mine.forEach((x) => { if (x.clash) push("watchlist row carries a token marker:" + x.slug); });
ex.forEach((r) => { const m = mine.get(r.slug); if (!m) return; if (m.listed) push("set aside but screened in:" + r.slug); if (!same(r.kind, m.kind)) push("kind " + r.slug + ": " + r.kind + " vs " + m.kind); });
let guarded = 0;
rows.forEach((r) => {
const m = mine.get(r.slug);
const want = !!(m && (m.guard || m.sibling)), have = !!(r.scenario && r.scenario.guard);
if (want) guarded++;
if (have !== want) push("guard " + r.slug + ": " + have + " vs " + want);
});
const sibAll = [...mine.values()].filter((x) => x.listed && x.sibling), kinds = {};
mine.forEach((x) => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
const rest = [...mine.values()].filter((x) => !x.listed), marked = rest.filter((x) => x.kind === "marked" || x.kind === "marked-cap").length, aside = rest.length - marked;
const evidence = [...mine.values()].map((x) => ({ slug: x.slug, kind: x.kind, sibling: x.sibling }));
return { ok: !errs.length, errors: errs,
counts: { ranked: rows.length, markedCap: kinds["marked-cap"] || 0, marked, aside, guarded, siblings: sibAll.length, sum: rows.length + marked + aside, kinds },
triggers: sibAll.map((x) => x.slug), evidence };
}
G.screenRadar = screenRadar;
if (typeof module !== "undefined" && module.exports) module.exports = { screenRadar };
})(typeof window !== "undefined" ? window : globalThis);
