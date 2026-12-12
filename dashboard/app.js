/* Tideline - offline board, row detail, method and exclusions. Reads window.TIDELINE only. */
(function () {
  "use strict";
  var D = window.TIDELINE;
  if (!D || !D.rows) { document.body.insertAdjacentHTML("afterbegin", '<div style="padding:36px;font:14px system-ui">No data: build data.js with node main.ts and keep it beside dashboard/.</div>'); return; }
  var rows = D.rows.slice();
  var refit = D.refit || {};
  var sum = D.summary || {};
  var grp = D.groups || {};
  var el = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var NF0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var NF2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function usd(n) { return n == null || !isFinite(n) ? "--" : NF0.format(n); }
  function usd2(n) { return n == null || !isFinite(n) ? "--" : NF2.format(n); }
  function short(n) { if (n == null || !isFinite(n)) return "--"; if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B"; if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M"; if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K"; return "$" + Math.round(n); }
  var TOP = Math.max.apply(null, rows.map(function (r) { return r.implied_value_usd; }));

  function glyph(r) {
    var h = 2166136261, s = r.slug;
    for (var i = 0; i < s.length; i++) { h = (Math.imul(h, 16777619) ^ s.charCodeAt(i)) >>> 0; }
    var ini = (r.name || "?").replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join("") || "?";
    var hue = h % 360, sat = 30 + ((h >> 9) % 22), lig = 30 + ((h >> 17) % 16);
    return '<span class="gl" style="background:hsl(' + hue + " " + sat + "% " + lig + '%)">' + esc(ini) + "</span>";
  }
  function pct(v) {
    if (v == null || !isFinite(v)) return '<span class="z">--</span>';
    var c = v > 0.0001 ? "up" : v < -0.0001 ? "dn" : "z";
    var ar = v > 0.0001 ? "&#9650;" : v < -0.0001 ? "&#9660;" : "&middot;";
    var sg = v > 0.0001 ? "+" : v < -0.0001 ? "- " : "";
    return '<span class="' + c + '">' + ar + " " + sg + Math.abs(v).toFixed(2) + "%</span>";
  }
  function ageCell(r) {
    if (!r.age || r.age.status !== "known") return '<span class="z" title="tracking start not recorded">--</span>';
    return '<span class="track">' + Math.round(r.age.days) + "d</span>";
  }
  function bandCell(r) {
    var b = r.refit && r.refit.rank_band;
    if (!b || !b.p90) return '<span class="z">--</span>';
    var W = 46, span = Math.max(207, rows.length);
    function x(v) { return 2 + (Math.max(0, Math.min(v, span)) / span) * (W - 4); }
    var lo = x(b.p10), hi = x(b.p90), me = x(r.rank);
    var svg = '<svg width="' + W + '" height="10" aria-hidden="true"><line x1="2" y1="5" x2="' + (W - 2) + '" y2="5" stroke="#e2ddd2" stroke-width="3" stroke-linecap="round"/><line x1="' + lo.toFixed(1) + '" y1="5" x2="' + Math.max(lo + 1, hi).toFixed(1) + '" y2="5" stroke="#2f8f7e" stroke-width="3" stroke-linecap="round"/><circle cx="' + me.toFixed(1) + '" cy="5" r="2" fill="#07201f"/></svg>';
    return '<div class="band">' + svg + '<span class="bt">#' + b.p10 + "&ndash;" + b.p90 + " &middot; top10 " + b.top10 + "/" + b.reps + "</span></div>";
  }

  /* ---------- coverage strip and exclusion summary ---------- */
  el("#src-date").textContent = D.as_of || "--";
  var kinds = {};
  (D.excluded || []).forEach(function (e) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; });
  var KIND_HEX = { has_token: "#c9a15a", derivative: "#8fb5ae", bridge: "#6aa9a0", wrapped: "#a3c4bd", version: "#d8c9a8" };
  el("#cov-total").textContent = sum.protocols || rows.length;
  el("#cov-ranked").textContent = rows.length;
  el("#cov-flag").textContent = (sum.watchlist_on_board || 0) + "/" + (sum.watchlist || 0);
  var ranked = rows.length, excl = (D.excluded || []).length, pool = ranked + excl;
  el("#cov-bar").innerHTML = '<span style="width:' + (ranked / pool * 100).toFixed(2) + '%;background:#54d8c0"></span><span style="width:' + (excl / pool * 100).toFixed(2) + '%;background:#1d4a45"></span>';
  el("#cov-note").innerHTML = "<span><em>" + (sum.watchlist || 0) + "</em> on the watchlist, all ranked</span><span><em>" + (ranked - (sum.watchlist_on_board || 0)) + "</em> extended candidates</span><span><em>" + excl + "</em> excluded</span><span><em>" + (refit.training_rows || 0) + "</em> fitted</span><span><em>" + (sum.library || 0) + "</em> priced</span>";
  el("#strip-excl").innerHTML = Object.keys(kinds).sort(function (a, b) { return kinds[b] - kinds[a]; }).map(function (k) {
    return '<div class="exl"><i style="background:' + (KIND_HEX[k] || "#7fa59f") + '"></i><b>' + kinds[k] + "</b><span>" + esc(k.replace(/_/g, " ")) + "</span></div>";
  }).join("");

  /* ---------- fold evidence: old vs new, per fold ---------- */
  // One fold: the held-out error before and after the refit, plus the tested
  // age+growth variant. Lower is better; the arrow reads old -> new.
  function foldCard(f, label, hint) {
    var o = f.legacy, n = f.refit, a = f.ablation;
    var maxE = Math.max(o.folded, n.folded, a ? a.folded : 0);
    return '<div class="fc"><div class="fc-t">' + esc(label) + "</div>" +
      '<div class="fc-m"><s>' + o.folded.toFixed(2) + '&times;</s><span>&rarr;</span><b>' + n.folded.toFixed(2) + "&times;</b><i class=\"dir\">lower is better</i></div>" +
      '<div class="fc-b"><i style="width:' + (n.folded / maxE * 100).toFixed(1) + '%;background:#2f8f7e"></i></div>' +
      '<div class="fc-n">Old &rarr; refit &middot; exp(median |ln(pred/actual)|); within 3&times;: ' + o.within3x + " &rarr; <b>" + n.within3x + "</b> of " + n.samples + " &middot; " + esc(hint) + (a ? '<br><em>Adding both features &rarr; ' + a.folded.toFixed(2) + "&times; (" + a.within3x + ")</em>" : "") + "</div></div>";
  }
  if (refit.folds) {
    el("#folds").innerHTML = foldCard(refit.folds.loo, "Leave one out", "one target held out at a time") +
      foldCard(refit.folds.family, "Family folds", "whole family removed") +
      foldCard(refit.folds.cohort, "Newer tracked cohort", "held out: listed on or after " + (refit.folds.details ? (refit.folds.details.cohortCut || "") : "") + "; training uses earlier dates") +
      '<div class="fc"><div class="fc-t">Age and 7d: optional features</div><div class="fc-m"><b style="font-size:14px">not used</b></div><div class="fc-n">Adding both features improves leave-one-out and the newer cohort but worsens family folds (' + (refit.folds.family.refit.folded.toFixed(2) + "&times; &rarr; " + refit.folds.family.ablation.folded.toFixed(2) + "&times;") + '), so they stay review signals only.</div></div>';
  }

  /* ---------- extra evidence: decision split and signal spread ---------- */
  function decisionSplit() {
    var d = { SKIP: 0, HOLD: 0, REVIEW: 0 };
    rows.forEach(function (r) { var k = decision(r); if (d[k] != null) d[k]++; });
    var tot = rows.length || 1;
    var order = ["HOLD", "REVIEW", "SKIP"];
    var bar = order.map(function (k) { var w = d[k] / tot * 100; return '<span style="width:' + w.toFixed(2) + '%;background:' + (k === "HOLD" ? "#2f8f7e" : k === "REVIEW" ? "#d9a441" : "#c0705a") + '"></span>'; }).join("");
    var leg = order.map(function (k) { return '<span><i style="background:' + (k === "HOLD" ? "#2f8f7e" : k === "REVIEW" ? "#d9a441" : "#c0705a") + '"></i>' + k + " " + d[k] + "</span>"; }).join("");
    el("#dec-split").innerHTML = '<div class="cov-bar" style="margin:0 0 6px">' + bar + '</div><div class="cov-note">' + leg + "</div>";
  }
  function signalSpread() {
    var chgKnown = rows.filter(function (r) { return r.change.status !== "unknown"; }).length;
    var ageKnown = rows.filter(function (r) { return r.age.status === "known"; }).length;
    var moved = rows.filter(function (r) { return r.change.status !== "unknown" && Math.abs(r.change.raw) >= 10; }).length;
    var young = rows.filter(function (r) { return r.age.status === "known" && r.age.days < 90; }).length;
    var thin = rows.filter(function (r) { return r.refit.weak_evidence; }).length;
    el("#sig-spread").innerHTML = "<span><em>" + chgKnown + "/" + rows.length + "</em> with a 7-day figure</span><span><em>" + ageKnown + "/" + rows.length + "</em> with a tracking start</span><span><em>" + moved + "</em> moved 10% or more</span><span><em>" + young + "</em> tracked under 90 days</span><span><em>" + thin + "</em> thin evidence</span>";
  }

  /* ---------- filters and sort ---------- */
  var state = { q: "", list: "", cat: "", dec: "", key: "rank", dir: 1 };
  function opt(v, t) { return '<option value="' + esc(v) + '">' + esc(t) + "</option>"; }
  var cats = {};
  rows.forEach(function (r) { cats[r.category || "(unrecorded)"] = 1; });
  el("#f-cat").innerHTML = opt("", "All categories") + Object.keys(cats).sort().map(function (c) { return opt(c, c); }).join("");
  function decision(r) { return (r.scenario && r.scenario.decision) || "HOLD"; }
  function matches(r) {
    if (state.q) {
      var q = state.q.toLowerCase();
      var hay = (r.name + " " + r.slug + " " + (r.category || "") + " " + (r.chains || []).join(" ")).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    if (state.list === "w" && !r.on_watchlist) return false;
    if (state.list === "x" && r.on_watchlist) return false;
    if (state.cat && (r.category || "(unrecorded)") !== state.cat) return false;
    if (state.dec && decision(r) !== state.dec) return false;
    return true;
  }
  function keyOf(r, k) {
    if (k === "rank") return r.rank;
    if (k === "name") return r.name.toLowerCase();
    if (k === "tvl") return r.raw.tvl_usd;
    if (k === "c7") return r.change.status === "unknown" ? null : r.change.raw;
    if (k === "age") return r.age.status === "known" ? r.age.days : null;
    if (k === "peers") return r.refit.category_peers;
    return r.implied_value_usd;
  }
  var COLS = [
    { k: "rank", t: "#", c: "" }, { k: "name", t: "Protocol", c: "" },
    { k: "tvl", t: "TVL", c: "r", sm: 1 }, { k: "c7", t: "7d", c: "r", sm: 1 },
    { k: "age", t: "Tracked", c: "r", sm: 1 }, { k: "peers", t: "Peers", c: "r", sm: 1 },
    { k: "val", t: "Conditional value", c: "r" }, { k: "", t: "Rank band", c: "", sm: 1 },
    { k: "dec", t: "Decision", c: "", sm: 1 }, { k: "", t: "", c: "" }
  ];

  function sorted(list) {
    var out = list.slice();
    out.sort(function (a, b) {
      var x, y;
      if (state.key === "dec") { x = decision(a); y = decision(b); }
      else if (state.key === "") { x = a.rank; y = b.rank; }
      else { x = keyOf(a, state.key); y = keyOf(b, state.key); }
      if (x == null && y == null) return a.rank - b.rank;
      if (x == null) return 1;
      if (y == null) return -1;
      if (x < y) return -state.dir;
      if (x > y) return state.dir;
      return a.rank - b.rank;
    });
    return out;
  }
  function head() {
    el("#head").innerHTML = COLS.map(function (c) {
      if (!c.k) return '<th class="' + (c.c || "") + (c.sm ? " hsm" : "") + '">' + c.t + "</th>";
      var on = state.key === c.k;
      var aria = on ? ' aria-sort="' + (state.dir > 0 ? "ascending" : "descending") + '"' : "";
      var ar = on ? (state.dir > 0 ? "&#9650;" : "&#9660;") : "&#8645;";
      return "<th" + aria + ' class="' + c.c + (c.sm ? " hsm" : "") + '"><button data-sort="' + c.k + '">' + c.t + '<span class="ar">' + ar + "</span></button></th>";
    }).join("");
  }
  var current = [];
  function tally() {
    var filtered = !!(state.q || state.list || state.cat || state.dec);
    var w = current.filter(function (r) { return r.on_watchlist; }).length;
    var mins = current.reduce(function (a, r) { return a + (r.scenario ? r.scenario.assumptions.study_minutes : 0); }, 0);
    var vals = current.map(function (r) { return r.implied_value_usd; });
    var med = vals.length ? vals.slice().sort(function (a, b) { return a - b; })[vals.length >> 1] : 0;
    el("#tally").innerHTML = (filtered ? '<span class="fchip">Filtered</span>' : "") + "<b>" + current.length + "</b> of " + rows.length + " &middot; <em>" + w + "</em> watchlist &middot; <em>" + Math.round(mins / 60) + "h</em> study if read in full";
    var rb = el("#reset");
    if (rb) rb.classList.toggle("on", filtered);
    // A filter gets its own compact evidence line, kept apart from the header totals.
    var bar = el("#fbar");
    if (bar) {
      if (!filtered) { bar.hidden = true; bar.innerHTML = ""; }
      else {
        var n = current.length;
        var medianUsd = 0;
        if (n) {
          var sv = current.map(function (r) { return r.implied_value_usd; }).sort(function (a, b) { return a - b; });
          medianUsd = n % 2 ? sv[(n - 1) / 2] : Math.round((sv[n / 2 - 1] + sv[n / 2]) / 2);
        }
        var thin = current.filter(function (r) { return r.refit.weak_evidence; }).length;
        var pick = { SKIP: 0, HOLD: 0, REVIEW: 0 };
        current.forEach(function (r) { pick[decision(r)]++; });
        var tot = n || 1;
        var bar3 = ["HOLD", "REVIEW", "SKIP"].map(function (k) {
          return '<i style="width:' + (pick[k] / tot * 100).toFixed(2) + '%;background:' + (k === "HOLD" ? "#2f8f7e" : k === "REVIEW" ? "#d9a441" : "#c0705a") + '"></i>';
        }).join("");
        bar.hidden = false;
        var pickTxt = "HOLD <b>" + pick.HOLD + "</b> &middot; REVIEW <b>" + pick.REVIEW + "</b> &middot; SKIP <b>" + pick.SKIP + "</b>";
        var medTxt = n ? usd(medianUsd) : "--";
        var lead = n ? "" : " &mdash; no rows match, clear the filters";
        bar.innerHTML = '<div class="fb-t"><b>' + n + "</b> matching" + lead + '</div>' +
          '<div class="fb-m"><span>watchlist <b>' + w + "</b></span>" +
          "<span>median value <b>" + medTxt + "</b></span>" +
          "<span>thin evidence <b>" + thin + "</b></span>" +
          "<span>" + pickTxt + "</span></div>" +
          (n ? '<div class="fb-b">' + bar3 + "</div>" : "");
      }
    }
  }
  function body() {
    current = sorted(rows.filter(matches));
    var tb = el("#body");
    tb.innerHTML = current.map(function (r) {
      var bar = Math.max(2, Math.round((r.implied_value_usd / TOP) * 46));
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0">' +
        '<td class="rk n">' + r.rank + "</td>" +
        '<td><div class="pn">' + glyph(r) + '<div style="min-width:0"><div class="nm">' + esc(r.name) + (r.on_watchlist ? ' <span class="star" title="On the watchlist">&#9733;</span>' : "") + '</div><div class="cat">' + esc(r.category || "no recorded category") + "</div></div></div></td>" +
        '<td class="r n hsm">' + short(r.raw.tvl_usd) + "</td>" +
        '<td class="r n hsm">' + pct(r.change.status === "unknown" ? null : r.change.raw) + "</td>" +
        '<td class="r n hsm">' + ageCell(r) + "</td>" +
        '<td class="r n hsm"><span class="peers' + (r.refit.category_peers < 3 ? " bad" : "") + '" title="' + (r.refit.weak_evidence ? "fewer than three peers: thin evidence" : "same-category peers") + '">' + r.refit.category_peers + "</span></td>" +
        '<td class="r"><div class="val"><span class="micro"><i style="width:' + bar + 'px"></i></span><b class="n">' + usd(r.implied_value_usd) + "</b></div></td>" +
        '<td class="hsm">' + bandCell(r) + "</td>" +
        '<td class="hsm"><span class="dec d-' + decision(r) + '">' + decision(r) + "</span></td>" +
        '<td class="r"><span class="z">&rsaquo;</span></td></tr>';
    }).join("");
    el("#empty").hidden = current.length > 0;
    el("#empty").innerHTML = 'No protocol matches these filters. <button class="btn" id="emptyReset">Clear filters</button>';
    var er = el("#emptyReset"); if (er) er.onclick = reset;
    tally();
  }
  function updateFoot() {
    var c = COLS.filter(function (x) { return x.k === state.key; })[0] || COLS[0];
    el("#foot").innerHTML = "Sorted by <b>" + esc(c.t || "rank") + "</b> (" + (state.dir > 0 ? "ascending" : "descending") + "). Conditional value: what a token would be worth if the record held; it is not a forecast and no launch or reward is promised. The fit uses " + (refit.training_rows || 0) + " comparable protocols from a library of " + (sum.library || 0) + " priced ones.";
  }
  function reset() {
    state.q = ""; state.list = ""; state.cat = ""; state.dec = ""; state.key = "rank"; state.dir = 1;
    el("#q").value = ""; el("#f-list").value = ""; el("#f-cat").value = ""; el("#f-dec").value = "";
    head(); body(); updateFoot();
  }

  /* ---------- row detail ---------- */
  var view = "board", lastSlug = null, returnScroll = 0;
  function show(name) {
    ["board", "row", "method", "excluded"].forEach(function (p) { el("#" + p).hidden = p !== name; });
    view = name;
    document.querySelectorAll(".tab").forEach(function (t) { t.classList.toggle("on", t.getAttribute("data-go") === name || (name === "row" && t.getAttribute("data-go") === "board")); });
  }
  function go(name) {
    if (name === "board") { show("board"); window.scrollTo(0, returnScroll); }
    else if (name === "method") { renderMethod(); show("method"); window.scrollTo(0, 0); }
    else { renderExcluded(); show("excluded"); window.scrollTo(0, 0); }
  }
  function compCell(list) {
    if (!list || !list.length) return '<div class="note">No same-category peer in the training sample.</div>';
    return '<table class="ptab"><thead><tr><th>Peer</th><th class="r">TVL</th><th class="r">Market cap</th></tr></thead><tbody>' + list.map(function (c) {
      return "<tr><td>" + esc(c.name) + '</td><td class="r n">' + short(c.tvl_usd) + '</td><td class="r n">' + short(c.mcap_usd) + "</td></tr>";
    }).join("") + "</tbody></table>";
  }
  function bpsText(be, value) {
    if (!(value > 0)) return "Break-even share: n/a";
    var bps = (be / value) * 10000;
    return "Break-even is " + (bps < 1 ? bps.toFixed(6) : bps.toFixed(3)) + " bps of the conditional value";
  }
  function evCard(r) {
    var f = refit.folds || {};
    var lf = f.loo || {}, fam = f.family || {}, coh = f.cohort || {};
    var dd = f.details || {};
    var lines = [
      ["Training rows", (refit.training_rows || 0) + " of " + (dd.library || 0) + " priced, " + (refit.categories || 0) + " categories"],
      ["Retained after dedupe", (sum.library || 0) + " protocols (gecko id first, then symbol)"],
      ["Fold targets", (lf.refit ? lf.refit.samples : 0) + " leave-one-out, " + (fam.refit ? fam.refit.samples : 0) + " family, " + (coh.refit ? coh.refit.samples : 0) + " cohort"],
      ["Date cutoff", (dd.cohortCut || "n/a") + "; " + (dd.cohortMissingDates || 0) + " rows without a date excluded from that fold"],
      ["Shared family rows dropped", String(dd.cohortDroppedSharedFamily || 0)],
    ];
    return '<div class="card" style="margin-bottom:10px"><h2>Model evidence <button class="btn" id="ev-details" style="float:right;margin-top:-4px;text-transform:none;letter-spacing:0">Show model evidence</button></h2><div id="ev-body" hidden><table class="big"><tbody>' +
      lines.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td class="r">' + esc(x[1]) + "</td></tr>"; }).join("") +
      "</tbody></table><div class=\"note\">A held fold trains on its own subset only. Old and new are scored on the same targets. A conditional value is not a forecast and no reward is promised.</div></div></div>";
  }
  function details(r) {
    var e = r.refit, sc = r.scenario, d = e.decomposition, lv = r.legacy, b = e.rank_band;
    var a0 = sc.assumptions, total = (r.farm_steps || []).reduce(function (a, s) { return a + s.minutes; }, 0);
    // The headline: the value itself, its fit rank band and the top-10 count.
    var head = '<div class="vhead"><div class="vh-l"><div class="vh-k">Conditional value</div><div class="vh-v n">' + usd(e.implied_value_usd) + '</div>' +
      '<div class="vh-s">rank #' + r.rank + ' &middot; band #' + b.p10 + '&ndash;' + b.p90 + ' &middot; top 10 in ' + b.top10 + '/' + b.reps + ' resamples</div></div>' +
      '<div class="vh-r"><span class="dec d-' + sc.decision + '">' + sc.decision + '</span><div class="vh-n">' + esc(sc.decision_reason) + '</div></div></div>';
    var kv = [
      ["Category", r.category || "unrecorded", (r.chains || []).slice(0, 2).join(", ") || "chains unrecorded"],
      ["Locked TVL", short(r.raw.tvl_usd), "as_of " + r.as_of],
      ["7-day", r.change.status === "unknown" ? "--" : r.change.raw.toFixed(2) + "%", r.change.status === "unknown" ? "not recorded" : "review signal"],
      ["Tracked", r.age.status === "known" ? Math.round(r.age.days) + "d" : "--", r.age.status === "known" ? r.raw.listed_at : "start not recorded"],
      ["Peers", String(e.category_peers), e.weak_evidence ? "thin evidence" : "same-category"],
      ["Legacy", short(lv.implied_value_usd), "old rule: " + (refit.folds ? refit.folds.loo.legacy.folded.toFixed(2) + "x error" : "n/a")]
    ];
    var kvh = '<div class="kv">' + kv.map(function (x) { return '<div><div class="k">' + esc(x[0]) + '</div><div class="v">' + esc(x[1]) + "<small>" + esc(x[2]) + "</small></div></div>"; }).join("") + "</div>";
    var steps = (r.farm_steps || []).map(function (s) {
      return '<li><div class="tx">' + esc(s.text) + '</div><div class="mt"><span>Approx. <b>' + s.minutes + ' min</b></span><span><b>$0</b> read-only</span><span class="st">' + esc(s.stop) + "</span></div></li>";
    }).join("");
    // Left column: the recomputation, its evidence, and the live worksheet at its foot.
    // Signed log terms, then the exact dollar step, so a reader can reproduce the row.
    function signed(v) { return (v < 0 ? "\u2212 " : "+ ") + Math.abs(v).toFixed(6); }
    var fml = '<div class="fml n">' + "log\u2091 = " + d.intercept.toFixed(6) + " " + signed(d.size) + " size " + signed(d.chains) + " chains " + signed(d.category) + " (" + esc(d.categoryName || "none") + ") = <b>" + e.log_prediction.toFixed(6) + "</b>" +
      '<div class="fml2">USD = 10<sup>7</sup> &times; exp(' + e.log_prediction.toFixed(6) + ") = <b>" + usd(e.implied_value_usd) + "</b></div></div>";
    var decomp = '<table class="decomp">' + e.components.map(function (c) {
      var f = c.feature.replace("ln(TVL / 1e8), standardised", "size").replace("ln(1 + chains), standardised", "chains");
      return "<tr><td>" + esc(f) + '</td><td class="r ' + (c.contribution >= 0 ? "pos" : "neg") + '">' + (c.contribution >= 0 ? "+" : "-") + Math.abs(c.contribution).toFixed(4) + "</td></tr>";
    }).join("") + "</table>";
    var left = '<div class="card"><h2>How to recompute</h2>' + fml + '<div class="note">Terms are shown to 6 decimals; the value uses the unrounded terms. Each row below is one term.</div>' + decomp +
      '<h2 style="margin-top:10px">Model comparables</h2>' + compCell(e.comparables) +
      '<button class="btn" id="ev-details" style="margin-top:10px;width:100%">Show model evidence</button>' +
      '<div id="ev-body" hidden><div class="note">Legacy rule ' + esc(lv.formula) + " &rarr; " + usd(lv.implied_value_usd) + ". Ridge detail: intercept, standardised size, standardised chains, category; rounded here, unrounded in the value.</div>" + evBody(r) + "</div></div>";
    var sim = '<div class="card"><h2>Paper worksheet</h2><div class="sim">' +
      '<label class="lab" for="s-cap">Capital</label><input id="s-cap" type="range" min="100" max="10000" step="100" value="' + a0.simulated_capital_usd + '" aria-label="Simulated capital in US dollars"><span class="sv n" id="v-cap">' + usd2(a0.simulated_capital_usd) + '</span>' +
      '<label class="lab" for="s-rate">Rate</label><input id="s-rate" type="range" min="10" max="300" step="5" value="' + a0.hourly_rate_usd + '" aria-label="Hourly rate in US dollars"><span class="sv n" id="v-rate">' + usd2(a0.hourly_rate_usd) + '/h</span>' +
      '<label class="lab" for="s-days">Days</label><input id="s-days" type="range" min="7" max="365" step="1" value="' + a0.simulated_days + '" aria-label="Simulated days held"><span class="sv n" id="v-days">' + a0.simulated_days + ' d</span></div>' +
      '<div class="simout"><div class="so"><div class="k">Study</div><div class="v n" id="o-study">' + usd2(sc.study_cost_usd) + '</div></div><div class="so"><div class="k">Outlay</div><div class="v n" id="o-out">' + usd2(sc.simulated_outlay_usd) + '</div></div><div class="so"><div class="k">Break-even</div><div class="v n" id="o-be">' + usd2(sc.break_even_usd) + '</div></div></div>' +
      '<div class="note" id="o-bps">' + bpsText(sc.break_even_usd, e.implied_value_usd) + ". Reward unknown; nothing is paid.</div>" +
      '<button class="btn" id="s-reset" style="margin-top:6px">Restore defaults</button></div>';
    // Right column: the plan, then a compact risk read.
    var right = '<div class="card"><h2>Plan before any position</h2><p class="note" style="margin-top:0">Fixed example, ' + total + ' min, $0 each. Nothing is signed, connected or paid.</p><ol class="steps">' + steps + "</ol></div>";
    var risk = '<div class="card risk"><h2>Current risk read</h2><ul class="ul">' + (e.signals || []).map(function (s) { return "<li><b>" + esc(s.kind) + "</b> " + esc(s.text) + "</li>"; }).join("") + "</ul>" +
      '<div class="note">Age and 7-day change are review triggers only. ' + (r.change.status === "unknown" ? "No seven-day figure. " : "") + (r.age.status === "unknown" ? "No tracking start." : "") + "</div></div>";
    return head + kvh + '<div class="two"><div>' + left + sim + "</div><div>" + right + risk + "</div></div>";
  }
  // The numbers behind the fold, kept in one collapsible block.
  function evBody(r) {
    var d = r.refit.decomposition;
    var f = refit.folds || {}, dd = f.details || {};
    var b = r.refit.rank_band;
    var lines = [
      ["Intercept, unrounded", d.intercept.toFixed(9)],
      ["Size term", d.size.toFixed(9)],
      ["Chains term", d.chains.toFixed(9)],
      ["Category term", d.category.toFixed(9)],
      ["Legacy vs refit", usd(r.legacy.implied_value_usd) + " vs " + usd(r.refit.implied_value_usd)],
      ["Leave-one-out error", (f.loo ? f.loo.legacy.folded.toFixed(3) + "x old vs " + f.loo.refit.folded.toFixed(3) + "x refit" : "n/a")],
      ["Rank band", "#" + b.p10 + " to #" + b.p90 + " over " + b.reps + " resamples; median #" + b.median + "; top 10 in " + b.top10],
      ["Training rows", (refit.training_rows || 0) + " comparable, fitted from a library of " + (dd.library || 0) + " priced"],
      ["Date cutoff", (dd.cohortCut || "n/a") + "; " + (dd.cohortMissingDates || 0) + " rows without a date excluded"]
    ];
    var weak = r.refit.weak_evidence
      ? '<p class="note">' + r.refit.category_peers + " same-category peers is under three, so the fit rests on size and chains rather than a comparative group; read the rank as structural.</p>"
      : "";
    return '<div class="tscroll"><table class="big"><tbody>' + lines.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td class="r n">' + esc(x[1]) + "</td></tr>"; }).join("") + "</tbody></table></div>" + weak;
  }
  function openRow(slug, keepScroll) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    lastSlug = slug;
    if (!keepScroll) returnScroll = window.scrollY;
    var box = el("#row");
    box.innerHTML = '<div class="dh"><button class="back" id="back">&larr; Back to board</button><div><h1>' + glyph(r) + " " + esc(r.name) + '</h1><div class="sub">' + esc(r.category || "no recorded category") + " &middot; " + esc((r.chains || []).join(", ") || "chains unrecorded") + (r.on_watchlist ? ' &middot; <span class="star">&#9733;</span> watchlist' : " &middot; extended") + '</div></div><div class="nav"><button class="btn" id="prev">&uarr; Previous</button><button class="btn" id="next">&darr; Next</button></div></div>' + details(r);
    show("row"); window.scrollTo(0, 0);
    el("#back").onclick = function () { show("board"); window.scrollTo(0, returnScroll); };
    el("#prev").onclick = function () { step(-1); };
    el("#next").onclick = function () { step(1); };
    var ev = el("#ev-details");
    if (ev) ev.onclick = function () {
      var body = el("#ev-body");
      body.hidden = !body.hidden;
      ev.textContent = body.hidden ? "Show model evidence" : "Hide model evidence";
    };
    bindSim(r);
  }
  function step(delta) {
    var list = current.length ? current : rows;
    var idx = list.findIndex(function (x) { return x.slug === lastSlug; });
    var j = Math.max(0, Math.min(list.length - 1, idx + delta));
    // Back to the board must land on the list position the reader left, not at top.
    if (list[j]) openRow(list[j].slug, true);
  }
  function bindSim(r) {
    var sc = r.scenario, a = sc.assumptions, studyMin = a.study_minutes, value = r.refit.implied_value_usd;
    var cap = el("#s-cap"), rate = el("#s-rate"), days = el("#s-days");
    if (!cap) return;
    function calc() {
      var C = +cap.value, R = +rate.value, Dy = +days.value;
      var study = (studyMin / 60) * R;
      var carry = C * (a.annual_cost_pct / 100) * (Dy / 365);
      var out = C + carry + a.extra_fee_usd;
      var be = study + carry + a.extra_fee_usd;
      el("#v-cap").textContent = usd2(C);
      el("#v-rate").textContent = usd2(R) + "/h";
      el("#v-days").textContent = Dy + " d";
      el("#o-study").textContent = usd2(study);
      el("#o-out").textContent = usd2(out);
      el("#o-be").textContent = usd2(be);
      el("#o-bps").textContent = bpsText(be, value) + ". Reward unknown; nothing is paid.";
    }
    [cap, rate, days].forEach(function (x) { x.oninput = calc; });
    el("#s-reset").onclick = function () {
      cap.value = a.simulated_capital_usd; rate.value = a.hourly_rate_usd; days.value = a.simulated_days; calc();
    };
    calc();
  }
  /* ---------- method ---------- */
  function renderMethod() {
    var box = el("#method");
    if (box.dataset.done) return;
    var F = refit.folds || {};
    function row(label, f, pick) {
      var o = f.legacy, n = f.refit, a = f.ablation;
      var cls = pick ? "pick" : "";
      return '<tr class="' + cls + '"><td>' + esc(label) + '</td><td class="r n">' + n.samples + '</td><td class="r n">' + o.folded.toFixed(3) + '</td><td class="r n">' + n.folded.toFixed(3) + '</td><td class="r n">' + o.within3x + '</td><td class="r n">' + n.within3x + '</td><td class="r n">' + (a ? a.folded.toFixed(3) + " / " + a.within3x : "n/a") + "</td></tr>";
    }
    var table = F.loo
      ? '<div class="tscroll"><table class="big"><thead><tr><th>Held out</th><th class="r">Targets</th><th class="r">Old &times;</th><th class="r">New &times;</th><th class="r">Old 3&times;</th><th class="r">New 3&times;</th><th class="r">Age+growth &times; / 3&times;</th></tr></thead><tbody>' +
        row("Leave one out", F.loo, true) + row("Family folds", F.family, false) + row("Tracked-date cohort", F.cohort, false) +
        "</tbody></table></div>"
      : "";
    var d = F.details || {};
    box.innerHTML = '<div class="ph"><h1>Method</h1><p>Ridge refit on ln(market cap / 1e7), learned from the priced library and scored only on protocols held out of it.</p></div>' +
      '<div class="m3"><div class="card"><h2>Fit</h2><div class="note" style="margin-top:0">Intercept, standardised ln(TVL/1e8), standardised ln(1+chains), and one 0/1 column per training category. Ridge penalty diag(0,3,3,5,...), 20 weighted least-squares solves, the first unweighted, then Huber weights at 3x.</div><h2 style="margin-top:10px">Sample</h2><div class="note" style="margin-top:0">' + (refit.training_rows || 0) + " rows from " + (d.library || sum.library || 0) + " priced comparables across " + (refit.categories || 0) + ' categories. Missing age and 7-day values are filled with training-set means plus a missing flag.</div></div>' +
      '<div class="card"><h2>How a fold is cut</h2><div class="note" style="margin-top:0">Every fold starts from the full ' + (d.library || sum.library || 0) + '-row library. The held-out group (one row, one family, or a date cohort) is removed from BOTH training sets first. The old rule then fits on that remaining library; the refit also drops the bridge, staking, restaked-BTC and exchange classes. Only the scored targets are identical.</div><h2 style="margin-top:10px">Dates</h2><div class="note" style="margin-top:0">The newer cohort is listed on or after ' + esc(d.cohortCut || "n/a") + " and training uses earlier dates; the " + (d.cohortMissingDates || 0) + ' rows without a listed date are excluded from that fold. Family folds group slugs with their version suffix removed and hash the result into five buckets.</div></div>' +
      '<div class="card"><h2>What the folds do and do not say</h2><div class="note" style="margin-top:0">Leave-one-out holds out one target at a time and does not test a whole family; family isolation is measured separately by the family folds. The date cohort is an ordering of the same snapshot, not a future test. Within-3x counts predictions inside one 3x band. A conditional value is not a forecast: no launch, timing or reward is claimed.</div></div></div>' +
      '<div class="card">' + table + '<div class="note">Exp(median |ln error|), so 4.16&times; is a typical miss of about four times; lower is better. Age &amp; 7d is shown only as a tested variant.</div></div>' +
      '<div class="card"><h2>Exclusion rules</h2><ul class="ul"><li>A protocol that records a token is excluded whatever its market cap; that says nothing about whether the token trades.</li><li>Bridges, wrapped and staked derivatives, exchange lines and older version siblings are excluded for what the snapshot records.</li><li>An empty token record means the snapshot carries none, not that none exists.</li></ul></div>';
    box.dataset.done = "1";
  }

  /* ---------- exclusions ---------- */
  var KIND_NAME = { has_token: "Records a token", derivative: "Staked / exchange line", bridge: "Bridge", wrapped: "Wrapped or staked", version: "Older version" };
  function renderExcluded() {
    var box = el("#excluded");
    if (!box.dataset.done) {
      var kinds = {};
      (D.excluded || []).forEach(function (e) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; });
      box.innerHTML = '<div class="ph"><h1>Excluded</h1><p>' + (D.excluded || []).length + " protocols set aside: " + Object.keys(kinds).sort().map(function (k) { return kinds[k] + " " + k.replace(/_/g, " "); }).join(" &middot; ") + '.</p></div>' +
        '<div class="ph" style="margin-bottom:8px"><label class="srch" style="max-width:420px"><input id="qx" type="search" placeholder="Search exclusion reasons, e.g. wbtc, bridge, AAVE" autocomplete="off"></label><span class="cnt" id="xc"></span></div>' +
        '<div class="exlist" id="exlist"></div>';
      box.dataset.done = "1";
    }
    var list = el("#exlist"), count = el("#xc"), qi = el("#qx");
    function draw(q) {
      q = (q || "").toLowerCase();
      var hits = (D.excluded || []).filter(function (e) { return !q || (e.slug + " " + e.name + " " + (e.category || "") + " " + e.reason).toLowerCase().indexOf(q) >= 0; });
      count.innerHTML = "<b>" + hits.length + "</b> of " + (D.excluded || []).length;
      list.innerHTML = hits.map(function (e) {
        return '<div class="exr"><div><div class="en">' + esc(e.name) + ' <span class="kd">' + esc(KIND_NAME[e.kind] || e.kind) + '</span></div><div class="es">' + esc(e.slug) + " &middot; " + esc(e.category || "no category") + '</div></div><div class="er">' + esc(e.reason) + "</div><span></span></div>";
      }).join("") || '<div class="exr"><div>No match.</div><div></div><span></span></div>';
    }
    qi.oninput = function () { draw(qi.value); };
    if (!box.dataset.filled) { draw(""); box.dataset.filled = "1"; }
  }

  /* ---------- global events ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    var th = t.closest("[data-sort]");
    if (th) { var k = th.getAttribute("data-sort"); if (state.key === k) state.dir = -state.dir; else { state.key = k; state.dir = 1; } head(); body(); updateFoot(); return; }
    var tr = t.closest("tr[data-slug]");
    if (tr) { openRow(tr.getAttribute("data-slug")); return; }
    var nav = t.closest("[data-go]");
    if (nav) { ev.preventDefault(); go(nav.getAttribute("data-go")); }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (view === "row") { show("board"); window.scrollTo(0, returnScroll); }
      else if (view !== "board") go("board");
      return;
    }
    var onRow = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-slug");
    if (ev.key === "Enter" && onRow) { ev.preventDefault(); openRow(onRow); return; }
    if (view === "row" && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) { ev.preventDefault(); step(ev.key === "ArrowLeft" ? -1 : 1); }
  });

  /* ---------- wiring and boot ---------- */
  el("#q").addEventListener("input", function (e) { state.q = e.target.value.trim(); body(); updateFoot(); });
  el("#f-list").addEventListener("change", function (e) { state.list = e.target.value; body(); updateFoot(); });
  el("#f-cat").addEventListener("change", function (e) { state.cat = e.target.value; body(); updateFoot(); });
  el("#f-dec").addEventListener("change", function (e) { state.dec = e.target.value; body(); updateFoot(); });
  el("#reset").addEventListener("click", reset);
  decisionSplit(); signalSpread();
  head(); body(); updateFoot(); show("board");
})();