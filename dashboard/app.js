
(() => {
"use strict";
var D = window.TIDELINE;
if (!D || !D.rows) { document.body.insertAdjacentHTML("afterbegin", '<div style="padding:32px;font:14px system-ui">No data: build data.js beside dashboard/ with node main.ts.</div>'); return; }
var R = D.rows, RID = D.refit || {}, SUM = D.summary || {};
const el = (s, r) => (r || document).querySelector(s);
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
var F0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
var F2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = (n) => (n == null || !isFinite(n) ? "—" : F0.format(n));
const usd2 = (n) => (n == null || !isFinite(n) ? "—" : F2.format(n));
const short = (n) => {
  if (n == null || !isFinite(n)) return "—";
  const [d, suf] = n >= 1e9 ? [1e9, "B"] : n >= 1e6 ? [1e6, "M"] : n >= 1e3 ? [1e3, "K"] : [1, ""];
  return "$" + (d === 1 ? Math.round(n) : (n / d).toFixed(d === 1e9 ? 2 : d === 1e6 ? 1 : 0)) + suf;
};
var TOP = Math.max.apply(null, R.map((r) => r.implied_value_usd));
var PEERED = R.filter((r) => r.refit.category_peers >= 3).length;
var WATCH = R.filter((r) => r.on_watchlist).length;
var CATS = new Set(R.map((r) => r.category || "(none)")).size;
el("#src-date").textContent = D.as_of || "—";


const pct = (v) => {
  if (v == null || !isFinite(v)) return "<span>—</span>";
  const up = v > 0.0001, dn = v < -0.0001;
  return `<span class="${up ? "pos" : dn ? "neg" : ""} n">${up ? "+" : dn ? "−" : ""}${Math.abs(v).toFixed(2)}%</span>`;
};
const decOf = (r) => (r.scenario && r.scenario.decision) || "STUDY";


var EX = D.excluded || [];
var recorded = EX.filter((e) => { return e.kind === "has_token"; }).length;
var other = EX.length - recorded;
el("#facts").innerHTML = [
  '<button class="fact on" data-go="board"><b>' + R.length + "</b>pre-token candidates <span>(no token recorded)</span></button>",
  '<button class="fact" data-go="board" data-preset="w"><b>' + (SUM.watchlist_on_board || 0) + "/" + (SUM.watchlist || 0) + "</b>watchlist</button>",
  '<button class="fact" data-go="board" data-preset="x"><b>+' + (R.length - (SUM.watchlist_on_board || 0)) + "</b>extended</button>",
  '<button class="fact rec" data-go="records"><b>' + recorded + "</b>recorded <span>(gecko id or symbol)</span></button>",
  '<button class="fact other" data-go="excluded"><b>' + other + "</b>other exclusions</button>",
  '<button class="fact" data-go="model"><b>' + (SUM.protocols || 0) + "</b>protocols in the snapshot</button>"
].join("");
var LOO = (RID.folds || {}).loo || {}, FAM = (RID.folds || {}).family || {}, COH = (RID.folds || {}).cohort || {};
var f3 = [["LOO", LOO], ["Family", FAM], ["Cohort", COH]].filter((x) => { return x[1] && x[1].legacy; });
el("#heroside").innerHTML = '<button class="hsum" data-go="model"><div class="k">' + (RID.training_rows || 0) + " of " + (SUM.library || 0) + " priced · " + ((RID.bootstrap || {}).reps || 0) + ' refits</div>' +
  '<table class="mini"><tr><th></th><th>Legacy</th><th>No G,M</th><th>Live</th></tr>' + f3.map((x) => {
    var f = x[1];
    return "<tr><td>" + x[0] + '</td><td class="n">' + f.legacy.folded.toFixed(4) + '×</td><td class="n">' + (f.ablation ? f.ablation.folded.toFixed(4) + "×" : "—") + '</td><td class="n"><b>' + f.refit.folded.toFixed(4) + "×</b></td></tr>";
  }).join("") + '</table><div class="k">Held-out error ↓ · Top 10 = hits in 120 refits</div></button>';


var state = { q: "", cat: "", chain: "", list: "", dec: "", peers: false, key: "rank", dir: 1 };
const opt = (v, t) => '<option value="' + esc(v) + '">' + esc(t) + "</option>";
var cats = {}; R.forEach((r) => { cats[r.category || "(none)"] = 1; });
var chains = {}; R.forEach((r) => { (r.chains || []).forEach((c) => { chains[c] = 1; }); });
el("#f-cat").innerHTML = opt("", "All categories") + Object.keys(cats).sort().map((c) => { return opt(c, c); }).join("");
el("#f-chain").innerHTML = opt("", "All chains") + Object.keys(chains).sort().map((c) => { return opt(c, c); }).join("");
function match(r) {
  if (state.q) {
    var q = state.q.toLowerCase();
    var hay = (r.name + " " + r.slug + " " + (r.category || "") + " " + (r.chains || []).join(" ")).toLowerCase();
    if (hay.indexOf(q) < 0) return false;
  }
  if (state.cat && (r.category || "(none)") !== state.cat) return false;
  if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
  if (state.list === "w" && !r.on_watchlist) return false;
  if (state.list === "x" && r.on_watchlist) return false;
  if (state.dec && decOf(r) !== state.dec) return false;
  if (state.peers && !(r.refit.category_peers >= 3)) return false;
  return true;
}
var KP = {
  rank: (r) => { return r.rank; },
  name: (r) => { return r.name.toLowerCase(); },
  tvl: (r) => { return r.raw.tvl_usd; },
  c7: (r) => { return r.raw.change_7d; },
  days: (r) => { return r.age.status === "known" ? r.age.days : null; },
  val: (r) => { return r.implied_value_usd; },
  top10: (r) => { return r.refit.rank_band.top10; },
  dec: (r) => { return decOf(r); }
};
var COLS = [
  { k: "rank", t: "#", c: "" }, { k: "name", t: "Protocol", c: "" },
  { k: "tvl", t: "TVL", c: "r" }, { k: "c7", t: "7d", c: "r" },
  { k: "days", t: "Days", c: "r" }, { k: "val", t: "Implied USD", c: "r" },
  { k: "top10", t: "Top 10", c: "r" },
  { k: "dec", t: "Research", c: "" }
];
function sorted(list) {
  return list.slice().sort(function (a, b) {
    var f = KP[state.key], x = f(a), y = f(b);
    if (x == null && y == null) return a.rank - b.rank;
    if (x == null) return 1;
    if (y == null) return -1;
    if (x < y) return -state.dir;
    if (x > y) return state.dir;
    return a.rank - b.rank;
  });
}
function head() {
  el("#head").innerHTML = COLS.map((c) => {
    var on = state.key === c.k;
    var aria = on ? ' aria-sort="' + (state.dir > 0 ? "ascending" : "descending") + '"' : "";
    return "<th" + aria + ' class="' + c.c + '"><button data-sort="' + c.k + '">' + c.t + '<span class="ar">' + (on ? (state.dir > 0 ? "▲" : "▼") : "↕") + "</span></button></th>";
  }).join("");
}


var current = [];
var selectedSlug = null;
function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }); var n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : Math.round((b[n / 2 - 1] + b[n / 2]) / 2)) : null; }
function render() {
  current = sorted(R.filter(match));
  if (!current.some((r) => { return r.slug === selectedSlug; })) selectedSlug = current.length ? current[0].slug : null;
  el("#body").innerHTML = current.map((r) => {
    var w = Math.max(3, Math.round((r.implied_value_usd / TOP) * 40));
    var sel = r.slug === selectedSlug ? " sel" : "";
    return '<tr data-slug="' + esc(r.slug) + '" tabindex="0" class="' + sel.trim() + '">' +
      '<td class="n">' + r.rank + "</td>" +
      '<td class="pcell"><b>' + esc(r.name) + (r.on_watchlist ? ' <span class="star">★</span>' : "") + '</b><span>' + esc(r.category || "no category") + " · " + esc((r.chains || [])[0] || "—") + "</span></td>" +
      '<td class="r n">' + short(r.raw.tvl_usd) + "</td>" +
      '<td class="r n">' + pct(r.raw.change_7d) + "</td>" +
      '<td class="r n">' + (r.age.status === "known" ? Math.round(r.age.days) + "d" : "—") + "</td>" +
      '<td class="r"><div class="vcell"><span class="bar2"><i style="width:' + w + 'px"></i></span><b class="n">' + usd(r.implied_value_usd) + "</b></div></td>" +
      '<td class="r n"><span class="t10"><i style="width:' + Math.round(r.refit.rank_band.top10 / (r.refit.rank_band.reps || 120) * 26) + 'px"></i><b>' + r.refit.rank_band.top10 + "</b>/" + (r.refit.rank_band.reps || 120) + "</span></td>" +
      '<td><span class="tag t-' + decOf(r) + '">' + decOf(r) + "</span></td></tr>";
  }).join("");
  el("#empty").hidden = current.length > 0;
  el("#empty").innerHTML = 'No row matches these filters. <button class="btn" id="emptyReset">Reset</button>';
  if (el("#emptyReset")) el("#emptyReset").onclick = reset;
  el("#count").innerHTML = "<b>" + current.length + "</b> of " + R.length + " shown";
  var pb = el("#f-peers");
  if (pb) { pb.textContent = "≥3 peers (" + R.filter((r) => { return r.refit.category_peers >= 3; }).length + ")"; }
  var bar = el("#fbar");
  var filtered = !!(state.q || state.cat || state.chain || state.list || state.dec || state.peers);
  if (!filtered) { bar.hidden = true; bar.innerHTML = ""; }
  else {
    var med = median(current.map((r) => { return r.implied_value_usd; }));
    var wl = current.filter((r) => { return r.on_watchlist; }).length;
    var cnt = { TRACE: 0, RECHECK: 0, OBSERVE: 0, STUDY: 0 };
    current.forEach((r) => { cnt[decOf(r)]++; });
    var mins = current.reduce(function (a, r) { return a + (r.scenario ? r.scenario.assumptions.study_minutes : 0); }, 0);
    bar.hidden = false;
    bar.innerHTML = "<b>" + current.length + "</b> matching &middot; median " + (med == null ? "—" : usd(med)) + " &middot; " + wl + " watchlist &middot; study " + (mins / 60).toFixed(1) + " h" +
      '<span class="cmp">TRACE ' + cnt.TRACE + " &middot; RECHECK " + cnt.RECHECK + " &middot; OBSERVE " + cnt.OBSERVE + " &middot; STUDY " + cnt.STUDY + "</span>";
      '<span class="cmp">TRACE ' + cnt.TRACE + " &middot; RECHECK " + cnt.RECHECK + " &middot; OBSERVE " + cnt.OBSERVE + " &middot; STUDY " + cnt.STUDY + "</span>";
  }
  renderPanel();
  renderSpot();
}
function reset() {
  state.q = ""; state.cat = ""; state.chain = ""; state.list = ""; state.dec = ""; state.peers = false; state.key = "rank"; state.dir = 1;
  var pb = el("#f-peers"); if (pb) { pb.setAttribute("aria-pressed", "false"); pb.className = "btn"; }
  ["#q", "#f-cat", "#f-chain", "#f-list", "#f-dec"].forEach((id) => { el(id).value = ""; });
  head();
  render();
}


function niceTicks(lo, hi, n) {
  var span = hi - lo;
  if (!(span > 0)) return [lo];
  var step = Math.pow(10, Math.floor(Math.log10(span / n)));
  var m = step;
  [1, 2, 5, 10].forEach((k) => { if (step * k < span / n * 1.6) m = step * k; });
  var out = [];
  for (var v = Math.ceil(lo / m) * m; v <= hi + 1e-9; v += m) out.push(v);
  return out;
}
function fmtAxis(v) {
  var a = Math.abs(v);
  if (a >= 1e9) return "$" + (v / 1e9).toFixed(1) + "B";
  if (a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + "M";
  if (a >= 1e3) return "$" + Math.round(v / 1e3) + "K";
  return "$" + Math.round(v);
}
function scatter(rows, sel) {
  var W = 340, H = 210, L = 40, Rr = 10, T = 8, B = 26;
  var xs = rows.map((r) => { return Math.log10(Math.max(1, r.raw.tvl_usd)); });
  var ys = rows.map((r) => { return Math.log10(Math.max(1, r.implied_value_usd)); });
  var pad = (v) => { var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v); var p = Math.max(0.15, (hi - lo) * 0.08); return [lo - p, hi + p]; };
  var xr = pad(xs), yr = pad(ys);
  var px = (v) => { return L + ((Math.log10(Math.max(1, v)) - xr[0]) / (xr[1] - xr[0])) * (W - L - Rr); };
  var py = (v) => { return H - B - ((Math.log10(Math.max(1, v)) - yr[0]) / (yr[1] - yr[0])) * (H - T - B); };
  var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="TVL against implied value, both log scale" class="chart">';
  niceTicks(xr[0], xr[1], 4).forEach((t) => {
    var x = L + ((t - xr[0]) / (xr[1] - xr[0])) * (W - L - Rr);
    s += '<line x1="' + x.toFixed(1) + '" y1="' + T + '" x2="' + x.toFixed(1) + '" y2="' + (H - B) + '" stroke="#e7e1d3"/>';
    s += '<text x="' + x.toFixed(1) + '" y="' + (H - B + 12) + '" font-size="9" fill="#5c6b70" text-anchor="middle">' + fmtAxis(Math.pow(10, t)) + "</text>";
  });
  niceTicks(yr[0], yr[1], 4).forEach((t) => {
    var y = H - B - ((t - yr[0]) / (yr[1] - yr[0])) * (H - T - B);
    s += '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - Rr) + '" y2="' + y.toFixed(1) + '" stroke="#e7e1d3"/>';
    s += '<text x="' + (L - 5) + '" y="' + (y + 3).toFixed(1) + '" font-size="9" fill="#5c6b70" text-anchor="end">' + fmtAxis(Math.pow(10, t)) + "</text>";
  });
  s += '<path d="M' + L + " " + T + "V" + (H - B) + "H" + (W - Rr) + '" fill="none" stroke="#c9c1b0"/>';
  rows.forEach((r) => {
    var isSel = sel && r.slug === sel.slug;
    var c = r.on_watchlist ? "#b8820c" : "#0f7d6e";
    s += '<circle cx="' + px(r.raw.tvl_usd).toFixed(1) + '" cy="' + py(r.implied_value_usd).toFixed(1) + '" r="' + (isSel ? 5.5 : 2.6) + '" fill="' + c + '" fill-opacity="' + (isSel ? 1 : 0.5) + '" stroke="' + (isSel ? "#08222f" : "none") + '" stroke-width="1.6" data-point="' + esc(r.slug) + '"/>';
  });
  s += '</svg><div class="legend"><span><i style="background:#0f7d6e"></i>extended</span><span><i style="background:#b8820c"></i>watchlist ★</span></div>';
  return s;
}
function intervals(rows, sel) {
  var list = rows.slice(0, 8);
  var W = 340, rowH = 26, T = 22, B = 22, L = 128, Rr = 8;
  var H = T + list.length * rowH + B;
  var span = R.length + 1;
  var px = (v) => { return L + (Math.max(0, Math.min(span, v)) / span) * (W - L - Rr); };
  var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Rank intervals of the filtered group" class="chart">';
  niceTicks(0, span, 4).filter((t) => { return t >= 1; }).forEach((t) => {
    var x = px(t);
    s += '<line x1="' + x.toFixed(1) + '" y1="' + (T - 6) + '" x2="' + x.toFixed(1) + '" y2="' + (H - B) + '" stroke="#e7e1d3"/>';
    s += '<text x="' + x.toFixed(1) + '" y="' + (H - B + 13) + '" font-size="9" fill="#5c6b70" text-anchor="middle">#' + Math.round(t) + "</text>";
  });
  s += '<text x="' + L + '" y="12" font-size="9" fill="#5c6b70">simulated rank (120 refits) → lower is better</text>';
  list.forEach(function (r, i) {
    var y = T + i * rowH + rowH / 2;
    var bd = r.refit.rank_band, isSel = sel && r.slug === sel.slug;
    var nm = r.name.length > 22 ? r.name.slice(0, 21) + "…" : r.name;
    s += '<text x="0" y="' + (y + 3) + '" font-size="10.5" fill="' + (isSel ? "#0b2a3a" : "#3b4a4e") + '" font-weight="' + (isSel ? 700 : 500) + '">' + esc(nm) + "</text>";
    s += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - Rr) + '" y2="' + y + '" stroke="#f1ecdf"/>';
    s += '<line x1="' + px(bd.p10).toFixed(1) + '" y1="' + y + '" x2="' + px(bd.p90).toFixed(1) + '" y2="' + y + '" stroke="' + (isSel ? "#0f7d6e" : "#7fb3aa") + '" stroke-width="' + (isSel ? 5 : 3) + '" stroke-linecap="round"/>';
    s += '<circle cx="' + px(r.rank).toFixed(1) + '" cy="' + y + '" r="3" fill="#b8820c" stroke="#fff" stroke-width="1" data-point="' + esc(r.slug) + '"/>';
  });
  if (rows.length > list.length) s += '<text x="0" y="' + (H - 3) + '" font-size="9" fill="#5c6b70">First ' + list.length + " of " + rows.length + " rows</text>";
  s += '</svg><div class="legend"><span><i style="background:#0f7d6e;width:14px;height:4px;border-radius:2px"></i>P10–P90 band</span><span><i style="background:#0b2a3a"></i>median</span><span><i style="background:#b8820c"></i>board rank</span></div>';
  return s;
}
function selectedBlock(sel) {
  if (!sel) return '<div class="ex">No row matches these filters. <button class="btn" id="panelReset">Reset</button></div>';
  var f = sel.refit.factors, sc = sel.scenario || {};
  var mins = (sel.farm_steps || []).reduce(function (a, s) { return a + s.minutes; }, 0);
  var why = sel.refit.weak_evidence ? "Only " + sel.refit.category_peers + " same-category peer" + (sel.refit.category_peers === 1 ? "" : "s") + ", so TRACE comparables before trusting the rank." : sel.refit.category_peers + " same-category peer" + (sel.refit.category_peers === 1 ? "" : "s") + " back the fit.";
  var h = '<div class="pickbox"><div class="pk"><b>' + esc(sel.name) + "</b> <span class=\"tag t-" + decOf(sel) + "\">" + decOf(sel) + '</span></div>';
  h += '<div class="pv n">' + usd(sel.implied_value_usd) + "</div>";
  h += '<div class="pr">rank #' + sel.rank + " · P10–P90 #" + sel.refit.rank_band.p10 + "–" + sel.refit.rank_band.p90 + " of " + sel.refit.rank_band.reps + " refits · top 10 in " + sel.refit.rank_band.top10 + " of " + sel.refit.rank_band.reps + "</div>";
  h += '<div class="pf n">' + usd(f.base_value) + " base × " + f.g.toFixed(4) + " G × " + f.m.toFixed(4) + " M ≈ " + usd(sel.implied_value_usd) + " · Peers " + sel.refit.category_peers + "</div>";
  h += '<div class="pn">' + why + " Study " + Math.round(mins) + " min, $0 reads; break-even " + usd2(sc.break_even_usd) + " over " + ((sc.assumptions || {}).simulated_days || 30) + " paper days.</div>";
  h += '<button class="btn primary" data-open="' + esc(sel.slug) + '">Open detail</button></div>';
  return h;
}
// The mast's research pick: the highest-placed STUDY row in the current filter,
// independent of the table's sort. It links straight to that row's seven steps.
function renderSpot() {
  const box = el("#spot");
  const rows = current.slice().sort((a, b) => a.rank - b.rank);
  if (!rows.length) { box.innerHTML = '<div class="spotin empty-spot">No row matches these filters.</div>'; box.hidden = false; return; }
  // STUDY first when the filter has one; otherwise the best-placed row whatever it does.
  const r = rows.find((x) => decOf(x) === "STUDY") || rows[0];
  const d = decOf(r), st = r.farm_steps || [], mins = st.reduce((t, s) => t + s.minutes, 0), sc = r.scenario || {};
  const days = r.age.status === "known" ? Math.round(r.age.days) + " d" : "unknown";
  box.hidden = false;
  box.innerHTML = '<button class="spotin" data-open="' + esc(r.slug) + '"><div class="k">Highest ranked · ' + d + '</div>' +
    '<div class="sn">' + esc(r.name) + ' <span class="rk">#' + r.rank + "</span></div>" +
    '<div class="sd">' + esc(r.category || "no category") + " · " + days + " tracked · " + short(r.implied_value_usd) + "</div>" +
    '<div class="sd">' + r.refit.category_peers + " peers · " + st.length + " steps · " + mins + " min · break-even " + usd2(sc.break_even_usd) + "</div>" +
    '<div class="go">Open 7-step paper plan →</div></button>';
}

function renderPanel() {
  var box = el("#panel");
  var filtered = !!(state.q || state.cat || state.chain || state.list || state.dec || state.peers);
  var sel = current.filter((r) => { return r.slug === selectedSlug; })[0] || null;
  if (!current.length) {
    box.innerHTML = '<h3>Evidence</h3>' + selectedBlock(null);
    if (el("#panelReset")) el("#panelReset").onclick = reset;
    return;
  }
  if (!filtered) {
    box.innerHTML = '<h3>TVL vs implied value</h3>' + scatter(current, sel) + selectedBlock(sel);
    return;
  }
  var group = current;
  var med = median(group.map((r) => { return r.implied_value_usd; }));
  var lead = group.reduce(function (a, b) { return b.rank < a.rank ? b : a; }, group[0]);
  var h = '<h3>Group evidence · ' + group.length + ' rows</h3>' + intervals(group, sel);
  h += '<div class="cmp2"><div><span>Group median value</span><b>' + usd(med) + '</b></div>' +
    '<div><span>Leader</span><b>' + esc(lead.name) + ' · ' + usd(lead.implied_value_usd) + '</b></div></div>';
  if (sel && sel.slug !== lead.slug) {
    h += '<div class="cmp3"><span>Selected vs group median</span><b>' + (sel.implied_value_usd >= med ? '+' : '−') + usd(Math.abs(sel.implied_value_usd - med)) + '</b></div>';
  }
  h += selectedBlock(sel);
  box.innerHTML = h;
}


var view = "board", lastSlug = null, backScroll = 0;
var CO = RID.coefficients || { intercept: 0, size: 0, chains: 0, byCategory: {} };
var ME = RID.means || { size: 0, chains: 0 }, SD = RID.sd || { size: 1, chains: 1 };
function baseOf(cat, tvl, chains) {
  var zs = (Math.log(tvl / 1e8) - ME.size) / SD.size;
  var zc = (Math.log(1 + chains) - ME.chains) / SD.chains;
  var zcat = CO.byCategory && CO.byCategory[cat] != null ? CO.byCategory[cat] : 0;
  return { base: CO.intercept + CO.size * zs + CO.chains * zc + zcat, parts: { intercept: CO.intercept, size: CO.size * zs, chains: CO.chains * zc, cat: zcat } };
}
function Gof(chg) { return chg == null || !isFinite(chg) ? 1 : Math.sqrt(1 + Math.max(-50, Math.min(50, chg)) / 100); }
function Mof(days) { return days == null || !isFinite(days) || days < 0 ? 1 : Math.max(0.8, Math.min(1.2, Math.pow((180 + days) / 545, 0.2))); }
function show(name) {
  ["board", "row", "model", "records", "excluded"].forEach((p) => { el("#" + p).hidden = p !== name; });
  view = name;
  document.querySelectorAll(".tab").forEach((t) => { t.classList.toggle("on", t.getAttribute("data-go") === name || (name === "row" && t.getAttribute("data-go") === "board")); });
}
function go(name) {
  if (name === "board") { show("board"); window.scrollTo(0, backScroll); return; }
  if (name === "model") renderModel();
  if (name === "records") renderRecords();
  if (name === "excluded") renderOther();
  show(name); window.scrollTo(0, 0);
}
// Small builders keep the detail markup readable without repeating markup.
const o = (k, id) => '<div class="o"><div class="k">' + k + '</div><div class="v n" id="' + id + '">—</div></div>';
const field = (id, label, val) => '<label for="' + id + '">' + label + '</label><input id="' + id + '" type="number" step="any" value="' + (val == null ? "" : val) + '" aria-label="' + label + '"><span class="sv" id="' + id + '-v"></span>';

function openRow(slug, keep) {
  const r = R.find((x) => x.slug === slug);
  if (!r) return;
  if (!keep) backScroll = window.scrollY || 0;
  lastSlug = slug;
  selectedSlug = slug;
  const f = r.refit.factors, sc = r.scenario || {}, a = sc.assumptions || {}, rb = r.refit.rank_band;
  const d7 = r.raw.change_7d, days = r.age.status === "known" ? r.age.days : null;
  const b = baseOf(r.category || "*", r.raw.tvl_usd, (r.chains || []).length);
  const dec = decOf(r), decTxt = '<span class="tag t-' + dec + '">' + dec + "</span>";
  const steps = (r.farm_steps || []).map((s) => '<li><div class="tx">' + esc(s.text) + '<span class="ph">' + esc(s.phase) + '</span></div><div class="mt"><span>' + s.minutes + ' min</span><span>$0 read-only</span><span class="st">' + esc(s.stop) + "</span></div></li>").join("");
  const comps = (r.refit.comparables || []).map((c) => "<tr><td>" + esc(c.name) + '</td><td class="r">' + short(c.tvl_usd) + '</td><td class="r">' + short(c.mcap_usd) + '</td><td class="r n">' + (c.tvl_usd > 0 && c.mcap_usd > 0 ? (c.mcap_usd / c.tvl_usd).toFixed(2) + "×" : "—") + "</td></tr>").join("");
  const n = r.refit.category_peers;
  const peerTxt = n === 0 ? "No priced peer: the rank is structural." : n + " same-category peer" + (n === 1 ? "" : "s") + (r.refit.weak_evidence ? "; under three, so TRACE first." : ".");
  const bl = [["b-cap", "Capital", a.simulated_capital_usd], ["b-days", "Days", a.simulated_days], ["b-rate", "Carry %/yr", a.annual_cost_pct], ["b-fee", "Fees", a.extra_fee_usd], ["b-hours", "Hourly $", a.hourly_rate_usd]];
  const budgetIn = bl.map((x) => '<span class="lb"><span>' + x[1] + '</span><input id="' + x[0] + '" type="number" min="0" step="any" value="' + x[2] + '" aria-label="' + x[1] + '"></span>').join("");
  const carry = (a.simulated_capital_usd || 0) * ((a.annual_cost_pct || 0) / 100) * ((a.simulated_days || 0) / 365);
  const html =
    '<div class="dh"><button class="btn" id="back">← Board</button><div><h1>' + esc(r.name) + (r.on_watchlist ? ' <span class="star">★</span>' : "") + '</h1><div class="sub">' + esc(r.category || "no category") + " · " + esc((r.chains || []).join(", ")) + " · " + (r.on_watchlist ? "watchlist" : "extended") + '</div></div><div class="nav2"><button class="btn" id="prev">↑ Prev</button><button class="btn" id="next">Next ↓</button></div></div>' +
    '<div class="big"><div><div class="k">Implied value</div><div class="v">' + usd(r.implied_value_usd) + '</div><div class="k">rank #' + r.rank + " · P10–P90 #" + rb.p10 + "–" + rb.p90 + " of " + rb.reps + ' refits</div></div><div><div class="k">Decision</div><div class="v sm">' + decTxt + '</div><div class="k">' + esc(sc.decision_reason || "") + '</div></div><div><div class="k">TVL · 7d · days</div><div class="v sm">' + short(r.raw.tvl_usd) + " · " + (d7 == null ? "—" : d7.toFixed(2) + "%") + " · " + (days == null ? "—" : Math.round(days) + "d") + "</div></div></div>" +
    '<div class="two"><div><div class="card"><h3>How the value is built</h3>' +
    '<div class="fml">value = 10<sup>7</sup> × exp(' + f.base_log.toFixed(6) + ") × " + f.g.toFixed(6) + " × " + f.m.toFixed(6) + " ≈ <b>" + usd(r.implied_value_usd) + '</b></div>' +
    '<div class="note"><b>Log contributions</b> · intercept ' + b.parts.intercept.toFixed(4) + " · size " + b.parts.size.toFixed(4) + " · chains " + b.parts.chains.toFixed(4) + " · " + esc(r.category || "no category") + " " + b.parts.cat.toFixed(4) + "<br>Multiplying factors: <b>G " + f.g.toFixed(4) + "</b> · <b>M " + f.m.toFixed(4) + "</b> · missing input takes 1.</div>" +
    '<h3>What-if sandbox</h3><div class="sim">' + field("w-tvl", "TVL", r.raw.tvl_usd) + field("w-7d", "7-day %", d7) + field("w-days", "Days", days) + "</div>" +
    '<div class="out">' + o("Scenario", "w-val") + o("Sim. rank", "w-rank") + o("vs board", "w-diff") + "</div>" +
    '<div class="note" id="w-fac"></div><div class="impact"><div><span>Base</span><b id="impact-base">—</b></div><div><span>7d (G)</span><b id="impact-g">—</b></div><div><span>Days (M)</span><b id="impact-m">—</b></div></div><div class="note" id="w-warn"></div><button class="btn" id="w-reset">Reset to snapshot</button>' +
    '<details class="audit"><summary>Audit trail</summary><div id="w-audit"></div></details></div>' +
    '<div class="card"><h3>Comparables</h3><table class="tbl"><tr><th>Peer</th><th class="r">TVL</th><th class="r">MCap</th><th class="r">M/T</th></tr>' + comps + '</table><div class="note">' + peerTxt + "</div></div></div>" +
    '<div><div class="card"><h3>Plan · 7 read-only steps</h3><ol class="steps">' + steps + '</ol><div class="note">Study ' + usd2(sc.study_cost_usd) + " · carry " + usd2(carry) + " · fees $10 · break-even " + usd2(sc.break_even_usd) + ". Nothing is signed or paid.</div></div>" +
    '<div class="card budget"><h3>Paper budget · assumptions, nothing paid</h3><div class="sim">' + budgetIn + "</div>" +
    '<div class="out">' + o("Study", "b-study") + o("Carry", "b-carry") + o("Fees", "b-feev") + "</div>" +
    '<div class="out">' + o("Break-even", "b-be") + o("of value", "b-bps") + '<div class="o"><div class="k">Reward</div><div class="v" style="font-size:12px">unknown</div></div></div>' +
    '<div class="err" id="b-err"></div><button class="btn" id="b-reset">Reset budget</button></div></div>';
  el("#row").innerHTML = html;
  show("row");
  window.scrollTo(0, 0);
  el("#back").onclick = () => { show("board"); window.scrollTo(0, backScroll); };
  el("#prev").onclick = () => step(-1);
  el("#next").onclick = () => step(1);
  bindSandbox(r);
  bindBudget(r);
  const at = current.findIndex((x) => x.slug === slug);
  el("#prev").disabled = at <= 0;
  el("#next").disabled = at < 0 || at >= current.length - 1;
}
// Previous / next follow the list on screen, not the board order.
function step(delta) {
  if (!current.length) return;
  const i = current.findIndex((x) => x.slug === lastSlug);
  const j2 = Math.min(current.length - 1, Math.max(0, (i < 0 ? 0 : i) + delta));
  if (current[j2] && current[j2].slug !== lastSlug) openRow(current[j2].slug, true);
}
// The snapshot values of a row, untouched: the starting point of every recompute.
const exactState = (r) => ({ tvl: r.raw.tvl_usd, change: r.raw.change_7d, days: r.age.status === "known" ? r.age.days : null });
// Value a state from the exported coefficients. Both the sandbox and audit() go here.
function valueOfState(r, s) {
  const b = baseOf(r.category || "*", s.tvl, (r.chains || []).length);
  const g = Gof(s.change), m = Mof(s.days);
  return { base: b.base, parts: b.parts, g: g, m: m, value: Math.round(1e7 * Math.exp(b.base) * g * m) };
}
function bindSandbox(r) {
  var t = el("#w-tvl"), c7 = el("#w-7d"), dy = el("#w-days");
  if (!t) return;
  var s = exactState(r);
  var bad = { tvl: false, change: false, days: false };
  function num(v) {
    var raw = String(v == null ? "" : v).trim();
    if (raw === "") return null;
    var x = Number(raw);
    return isFinite(x) ? x : NaN;
  }
  function calc() {
    var res = valueOfState(r, s);
    el("#w-val").textContent = usd(res.value);
    var others = R.filter((x) => { return x.slug !== r.slug; });
    var rank = 1 + others.filter((x) => { return x.implied_value_usd > res.value; }).length;
    el("#w-rank").textContent = "#" + rank + " of " + R.length;
    var diff = res.value - r.implied_value_usd;
    el("#w-diff").textContent = diff === 0 ? "same" : (diff > 0 ? "+" : "−") + usd(Math.abs(diff));
    el("#w-tvl-v").textContent = short(s.tvl);
    el("#w-7d-v").textContent = s.change == null ? "missing → 1" : (s.change > 0 ? "+" : s.change < 0 ? "−" : "") + Math.abs(s.change).toFixed(4) + "%";
    el("#w-days-v").textContent = s.days == null ? "missing → 1" : s.days + " d";
    var cl = s.change == null ? null : Math.max(-50, Math.min(50, s.change));
    el("#w-fac").textContent = "base " + res.base.toFixed(6) + " · G " + res.g.toFixed(6) + " · M " + res.m.toFixed(6);
    // Display-only attribution: base, then G, then M. The order is fixed, so the
    // split is order-dependent and is not a causal claim.
    var rawBase = 1e7 * Math.exp(res.base);
    var impBase = Math.round(rawBase), impMid = Math.round(rawBase * res.g);
    var sg = (v) => { return (v > 0 ? "+" : v < 0 ? "−" : "") + usd(Math.abs(v)); };
    var cl2 = (v) => { return v > 0 ? "pos" : v < 0 ? "neg" : ""; };
    el("#impact-base").textContent = usd(impBase);
    el("#impact-g").textContent = sg(impMid - impBase);
    el("#impact-g").className = "iv n " + cl2(impMid - impBase);
    el("#impact-m").textContent = sg(res.value - impMid);
    el("#impact-m").className = "iv n " + cl2(res.value - impMid);
    var warn = [];
    if (bad.tvl || !(s.tvl > 0)) warn.push("TVL must be above zero; the last valid TVL is used.");
    if (bad.change) warn.push("7-day % must be a number; G uses the last valid value.");
    if (bad.days || (s.days != null && s.days < 0)) warn.push("Days must be zero or more; M uses 1 until fixed.");
    if (s.change != null && Math.abs(s.change) > 50) { var sq = (v) => { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%"; }; warn.push("7-day " + sq(s.change) + " clipped to " + sq(cl) + " inside G."); }
    if (s.days != null && (s.days < 0 || s.days > 100000)) warn.push("Days out of range; M is clipped at 0.8–1.2.");
    if (s.tvl != null && s.tvl > 1e11) warn.push("TVL far beyond the training range; comparison with peers weakens.");
    el("#w-warn").textContent = warn.join(" ");
    var B = CO.byCategory || {}, cc = B[r.category];
    var aud = [["Category", r.category || "(none)", ""], ["Chains", (r.chains || []).length, (r.chains || []).join(", ")],
      ["TVL", s.tvl, "size " + res.parts.size.toFixed(6)], ["7-day", s.change == null ? "missing" : s.change + "%", "G " + res.g.toFixed(6)],
      ["Days", s.days == null ? "missing" : s.days + " d", "M " + res.m.toFixed(6)], ["Intercept coef", CO.intercept.toFixed(9), "contribution " + res.parts.intercept.toFixed(6)],
      ["Category coef", cc != null ? cc.toFixed(9) : "0 (unknown)", res.parts.cat.toFixed(6)], ["Base log", res.base.toFixed(9), "value " + usd(res.value)], ["Rank band", "P10–P90", "#" + r.refit.rank_band.p10 + "–#" + r.refit.rank_band.p90]];
    el("#w-audit").innerHTML = '<table class="tbl"><tr><th>Input</th><th>Raw</th><th>Contribution</th></tr>' + aud.map((x) => {
      return "<tr><td>" + esc(x[0]) + '</td><td class="n">' + esc(x[1]) + '</td><td class="n">' + esc(x[2]) + "</td></tr>";
    }).join("") + "</table>";
  }
  t.oninput = () => { var v = num(t.value); bad.tvl = v != null && !(v > 0); if (v != null && v > 0) { s.tvl = v; bad.tvl = false; } calc(); };
  c7.oninput = () => { var v = num(c7.value); bad.change = v != null && !isFinite(v); if (isFinite(v) || v == null) s.change = v; calc(); };
  dy.oninput = () => { var v = num(dy.value); bad.days = v != null && (v < 0 || !isFinite(v)); if (v == null || (isFinite(v) && v >= 0)) s.days = v; calc(); };
  el("#w-reset").onclick = () => {
    s = exactState(r); bad.tvl = bad.change = bad.days = false;
    t.value = String(r.raw.tvl_usd);
    c7.value = r.raw.change_7d == null ? "" : String(r.raw.change_7d);
    dy.value = r.age.status === "known" ? String(r.age.days) : "";
    calc();
  };
  calc();
}

function bindBudget(r) {
  var KEYS = ["b-cap", "b-days", "b-rate", "b-fee", "b-hours"];
  if (!el("#b-cap")) return;
  var dflt = {
    "b-cap": (r.scenario && r.scenario.assumptions.simulated_capital_usd) || 1500,
    "b-days": (r.scenario && r.scenario.assumptions.simulated_days) || 30,
    "b-rate": (r.scenario && r.scenario.assumptions.annual_cost_pct) || 5,
    "b-fee": (r.scenario && r.scenario.assumptions.extra_fee_usd) || 10,
    "b-hours": (r.scenario && r.scenario.assumptions.hourly_rate_usd) || 60,
  };
  function calc() {
    var v = {}, bad = [];
    KEYS.forEach((k) => {
      var n = el("#" + k), raw = n ? String(n.value).trim() : "";
      var x = raw === "" || !/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(raw) ? NaN : Number(raw);
      if (!isFinite(x) || x < 0) bad.push(k);
      v[k] = x;
    });
    var err = el("#b-err");
    if (bad.length) {
      err.textContent = "Enter zero or a positive number for: " + bad.join(", ") + ".";
      ["#b-study", "#b-carry", "#b-feev", "#b-be", "#b-bps"].forEach((id) => { el(id).textContent = "—"; });
      return;
    }
    err.textContent = "";
    var w = (r.scenario && r.scenario.assumptions.study_minutes) || 0;
    var study = (w / 60) * v["b-hours"];
    var carry = v["b-cap"] * (v["b-rate"] / 100) * (v["b-days"] / 365);
    var be = study + carry + v["b-fee"];
    var value = r.refit.implied_value_usd;
    el("#b-study").textContent = w + " min · " + usd2(study);
    el("#b-carry").textContent = usd2(carry);
    el("#b-feev").textContent = usd2(v["b-fee"]);
    el("#b-be").textContent = usd2(be);
    el("#b-bps").textContent = value > 0 ? (Math.round(be * 100) / 100 / value * 10000).toFixed(6) + " bps" : "—";
  }
  KEYS.forEach((k) => { var n = el("#" + k); if (n) n.oninput = calc; });
  var rst = el("#b-reset");
  if (rst) rst.onclick = () => { KEYS.forEach((k) => { el("#" + k).value = String(dflt[k]); }); calc(); };
  calc();
}

function renderModel() {
  const box = el("#model");
  if (box.dataset.done) return;
  const F = RID.folds || {}, det = F.details || {};
  const e = (x) => Math.abs(Math.log(x.pred / x.actual));
  const frow = (n, f) => f && f.refit ? "<tr><td>" + n + '</td><td class="r">' + f.refit.samples + '</td><td class="r">' + f.legacy.folded.toFixed(4) + '</td><td class="r">' + (f.ablation ? f.ablation.folded.toFixed(4) : "-") + '</td><td class="r"><b>' + f.refit.folded.toFixed(4) + "</b></td></tr>" : "";
  const A = (F.familyAudit || []).slice();
  const med = (v) => { const s = v.slice().sort((p, q) => p - q), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const within = A.filter((x) => e(x) <= Math.log(3)).length;
  const beats = A.filter((x) => e(x) < Math.abs(Math.log(x.baseline / x.actual))).length;
  const fan = Math.exp(med(A.map(e)));
  A.sort((p, q) => e(q) - e(p));
  const rows = A.map((x) => "<tr" + (e(x) > Math.log(3) ? ' class="hot"' : "") + "><td>" + esc(x.name) + "</td><td>" + esc(x.category) + '</td><td class="r">b' + x.bucket + '</td><td class="r">' + usd(x.actual) + '</td><td class="r">' + usd(x.pred) + '</td><td class="r">' + usd(x.baseline) + '</td><td class="r">' + Math.exp(e(x)).toFixed(2) + "×</td></tr>").join("");
  const cats = Object.keys(CO.byCategory || {}).map((k) => [k, CO.byCategory[k]]).sort((p, q) => q[1] - p[1]);
  box.innerHTML = '<h2>Model</h2><div class="cards">' +
    '<div class="card"><h3>How the value is built</h3><div class="fml">value = 10<sup>7</sup> × exp(base) × G × M</div><ul>' +
    "<li>base = ridge on ln(mcap/1e7) − ln G − ln M: intercept, standardised TVL, chains, one column per category.</li>" +
    "<li><b>G</b> = √(1+clip(7d,−50,50)/100): 0.707 at −50%, 1.000 flat, 1.225 at +50%. <b>M</b> = clip(((180+days)/545)^0.2, 0.8, 1.2).</li>" +
    "<li>days is listed-tracking age, not proof a token was absent; a missing 7d or start takes 1 and is flagged.</li>" +
    "<li>Ridge diag(0,3,3,5,...), 20 solves, Huber at 3x, rounded once.</li></ul></div>" +
    '<div class="card"><h3>Sample</h3><ul><li><b>' + (det.library || SUM.library) + ' priced</b>: positive mcap and TVL, deduped by gecko id, then symbol.</li><li><b>' + RID.training_rows + ' train</b>: comparable categories, minus bridges, liquid staking, restaked BTC and CEX.</li><li><b>Target</b>: ln(mcap/1e7) − ln G − ln M; V2 fits raw with G = M = 1.</li><li><b>' + ((RID.bootstrap || {}).reps || 120) + ' resampled refits</b> give P10–P90 bands: stability, not launch probability.</li></ul></div>' +
    '<div class="card"><h3>Coefficients</h3><table class="tbl"><tr><th>Term</th><th class="r">Value</th></tr><tr><td>intercept</td><td class="r">' + CO.intercept.toFixed(6) + '</td></tr><tr><td>size</td><td class="r">' + CO.size.toFixed(6) + '</td></tr><tr><td>chains</td><td class="r">' + CO.chains.toFixed(6) + '</td></tr></table><div class="note">mean / sd: size ' + ME.size.toFixed(4) + " / " + SD.size.toFixed(4) + " · chains " + ME.chains.toFixed(4) + " / " + SD.chains.toFixed(4) + "</div></div></div>" +
    '<div class="card"><h3>Category coefficients, log space</h3><div class="scroll"><table class="tbl">' + cats.map((c) => '<tr><td>' + esc(c[0]) + '</td><td class="r n">' + c[1].toFixed(6) + "</td></tr>").join("") + "</table></div></div>" +
    '<div class="card"><h3>Held-out · exp(median |ln(pred/actual)|) ↓</h3><p class="note">Leave-one-out holds one target; family holds every version of a family in 5 buckets; cohort holds listings on or after ' + (det.cohortCut || "—") + '. Same targets in all three columns.</p><div class="scroll"><table class="tbl"><tr><th>Held out</th><th class="r">n</th><th class="r">Legacy</th><th class="r">No G,M</th><th class="r">Live</th></tr>' + frow("leave one out", F.loo) + frow("whole family", F.family) + frow("newer cohort", F.cohort) + "</table></div></div>" +
    '<div class="card"><h3>Decision rule</h3><ul><li><b>TRACE</b>: under three same-category peers.</li><li><b>RECHECK</b>: 7d or start missing, or |7d| ≥ 10%.</li><li><b>OBSERVE</b>: tracked under 90 days.</li><li><b>STUDY</b>: otherwise.</li></ul></div>' +
    '<div class="card"><h3>Read with care</h3><ul><li>The family fold is slightly worse than the no-factor fit: settings were compared on this snapshot, so the choice is exploratory.</li><li>Folds reuse one snapshot: fit quality, not future accuracy. No token, reward or return is promised.</li></ul></div>' +
    '<div class="card"><h3>Family-fold held-out rows · ' + A.length + ' rows, worst error first</h3><div class="sumbox"><div><span>exp(median |ln|)</span><b>' + (isFinite(fan) ? fan.toFixed(4) + "×" : "—") + '</b></div><div><span>within 3×</span><b>' + within + " of " + A.length + '</b></div><div><span>beats legacy</span><b>' + beats + " of " + A.length + '</b></div></div><div class="scroll"><table class="tbl audit-tbl"><tr><th>Protocol</th><th>Category</th><th class="r">Fold</th><th class="r">Actual</th><th class="r">Predicted</th><th class="r">Legacy</th><th class="r">Error</th></tr>' + rows + '</table></div><p class="note">One held-out protocol per row; its family left training first. Error exp(|ln(pred/actual)|), 1.00 exact, over 3× shaded. The three figures are computed here. Exploratory, not a forecast.</p></div>';
  box.dataset.done = "1";
}
function exTable(kindFilter, qid, lid, cid) {
  var rows = EX.filter(kindFilter);
  var q = el(qid), list = el(lid), cnt = el(cid);
  function draw() {
    var v = (q.value || "").toLowerCase();
    var hits = rows.filter((e) => { return !v || (e.slug + " " + e.name + " " + (e.category || "") + " " + (e.symbol || "") + " " + (e.gecko_id || "") + " " + (e.reason || "")).toLowerCase().indexOf(v) >= 0; });
    cnt.innerHTML = "<b>" + hits.length + "</b> of " + rows.length;
    list.innerHTML = '<div class="scroll"><table class="tbl"><tr><th>Protocol</th><th class="r">TVL</th><th class="r">MCap</th><th>Symbol</th><th>Why excluded</th></tr>' + hits.map((e) => {
      return '<tr><td><b>' + esc(e.name) + '</b><br><span class="note">' + esc(e.slug) + ' · ' + esc(e.category || '-') + (e.gecko_id ? ' · ' + esc(e.gecko_id) : '') + '</span></td><td class="r">' + short(e.tvl_usd) + '</td><td class="r">' + (e.mcap_usd == null || !(e.mcap_usd > 0) ? '—' : short(e.mcap_usd)) + '</td><td>' + esc(e.symbol || '—') + '</td><td>' + esc(e.reason || '') + '</td></tr>';
    }).join("") + "</table></div>";
  }
  q.oninput = draw;
  draw();
}
// Both exclusion views are the same table with a different filter and copy.
const exView = (id, title, lede, keep, q, list, cnt) => {
  el("#" + id).innerHTML = '<h2>' + title + '</h2><p class="lede">' + lede + '</p><div class="bar"><label class="srch"><input id="' + q.slice(1) + '" type="search" placeholder="Search" aria-label="Search ' + title + '"></label><span class="cnt" id="' + cnt.slice(1) + '"></span></div><div id="' + list.slice(1) + '"></div>';
  exTable(keep, q, list, cnt);
};
const renderRecords = () => exView("records", "Token records", "These record a gecko id or symbol, so they are not launch candidates; the snapshot does not show whether the token trades.", (e) => e.kind === "has_token", "#rq", "#rlist", "#rc");
const renderOther = () => exView("excluded", "Other exclusions", "Bridges, wrapped and staked lines, exchanges and older version siblings, excluded by snapshot record.", (e) => e.kind !== "has_token", "#oq", "#olist", "#oc");

document.addEventListener("click", (ev) => {
  const t = ev.target, sort = t.closest("[data-sort]");
  if (sort) { const k = sort.getAttribute("data-sort"); state.dir = state.key === k ? -state.dir : 1; state.key = k; head(); render(); return; }
  const open = t.closest("[data-open]");
  if (open) return openRow(open.getAttribute("data-open"));
  const pt = t.closest("[data-point]");
  if (pt) { selectedSlug = pt.getAttribute("data-point"); return render(); }
  const tr = t.closest("tr[data-slug]");
  if (tr) return openRow(tr.getAttribute("data-slug"));
  const nav = t.closest("[data-go]");
  if (nav) {
    ev.preventDefault();
    const preset = nav.getAttribute("data-preset");
    if (preset) { state.list = preset; el("#f-list").value = preset; render(); }
    go(nav.getAttribute("data-go"));
  }
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") { if (view === "row") { show("board"); window.scrollTo(0, backScroll); } else if (view !== "board") go("board"); return; }
  const slug = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-slug");
  if (ev.key === "Enter" && slug) { ev.preventDefault(); openRow(slug); }
});
[["#q", "q", "input", true], ["#f-cat", "cat", "change"], ["#f-chain", "chain", "change"], ["#f-list", "list", "change"], ["#f-dec", "dec", "change"]].forEach(([id, key, ev, trim]) =>
  el(id).addEventListener(ev, (e) => { state[key] = trim ? e.target.value.trim() : e.target.value; render(); }));
el("#f-peers").addEventListener("click", (e) => {
  state.peers = !state.peers;
  e.currentTarget.setAttribute("aria-pressed", String(state.peers));
  e.currentTarget.className = "btn" + (state.peers ? " primary" : "");
  render();
});
el("#reset").addEventListener("click", reset);

// Recompute every shown figure from the raw fields. Any disagreement, including a
// reordered board, a broken step list or a wrong cost, turns the strip red.
function audit() {
  const bad = [];
  let steps = 0;
  R.forEach((r, i) => {
    if (valueOfState(r, exactState(r)).value !== r.implied_value_usd) bad.push("value " + r.slug);
    if (r.rank !== i + 1) bad.push("rank " + r.slug);
    if (i && R[i - 1].implied_value_usd < r.implied_value_usd) bad.push("order " + r.slug);
    const fs = r.farm_steps || [], sc = r.scenario || {}, a = sc.assumptions || {};
    steps += fs.length;
    if (fs.length !== 7 || fs.some((s) => s.cost_usd !== 0)) bad.push("steps " + r.slug);
    const mins = fs.reduce((t, s) => t + s.minutes, 0);
    if (mins !== a.study_minutes) bad.push("minutes " + r.slug);
    const be = Math.round((mins * a.hourly_rate_usd / 60 + a.simulated_capital_usd * a.annual_cost_pct / 100 * a.simulated_days / 365 + a.extra_fee_usd) * 100) / 100;
    if (!isFinite(be) || !isFinite(sc.break_even_usd) || Math.abs(be - sc.break_even_usd) > 0.005) bad.push("cost " + r.slug);
  });
  const all = R.concat(EX);
  if (new Set(all.map((x) => x.slug)).size !== all.length) bad.push("duplicate slug");
  if (all.length !== SUM.protocols) bad.push("total " + all.length);
  if (R.length !== SUM.candidates) bad.push("candidates " + R.length);
  if (EX.length !== SUM.excluded) bad.push("excluded " + EX.length);
  const wl = R.filter((r) => r.on_watchlist).length;
  if (wl !== WATCH || wl !== SUM.watchlist_on_board || wl !== SUM.watchlist) bad.push("watchlist " + wl + " vs " + SUM.watchlist);
  if (!isFinite(SUM.watchlist_on_board) || !isFinite(SUM.watchlist)) bad.push("watchlist summary");
  const ok = bad.length === 0, box = el("#verify");
  box.className = "verify " + (ok ? "ok" : "bad");
  box.textContent = ok
    ? R.length + "/" + R.length + " values & ranks verified · " + steps.toLocaleString("en-US") + " steps · " + WATCH + " watchlist · " + CATS + " categories"
    : "CHECK FAILED (" + bad.length + "): " + bad.slice(0, 4).join(", ");
}
audit();
head();
render();
show("board");
})();