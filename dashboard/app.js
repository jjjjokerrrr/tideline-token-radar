/* Tideline dashboard - renders window.TIDELINE from ../data.js, fully offline. */
(function () {
  "use strict";
  var D = window.TIDELINE;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var el = function (tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  if (!D) {
    document.body.insertAdjacentHTML("afterbegin", '<div style="padding:40px;font:14px sans-serif;color:#b3261e">No dashboard data: build data.js with <code>node main.ts</code> and place it beside dashboard/.</div>');
    return;
  }

  /* ---------- format helpers ---------- */
  var usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  function money(n) { return n == null || !isFinite(n) ? "—" : usd0.format(n); }
  function short(n) {
    if (n == null || !isFinite(n)) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
    return "$" + Math.round(n);
  }
  function pct(v) {
    if (v == null || !isFinite(v)) return '<span class="dash">—</span>';
    // Down is green in investing screens (value fell); up is red. The sign is
    // always printed, so colour is never the only cue.
    // Up is green and down is red; the sign is always printed too.
    var cls = v > 0.0001 ? "up" : v < -0.0001 ? "dn" : "z";
    var arrow = v > 0.0001 ? "▲" : v < -0.0001 ? "▼" : "·";
    var sign = v > 0.0001 ? "+" : v < -0.0001 ? "−" : "";
    return '<span class="pct ' + cls + '">' + arrow + " " + sign + Math.abs(v).toFixed(2) + "%</span>";
  }
  function days(r) { return r.age.status === "known" ? Math.round(r.age.days) + "d" : "—"; }
  function evClass(r) { return r.evidence.n === 0 ? "s-none" : "s-" + r.evidence.confidence; }
  // One vocabulary everywhere on the page: strong (n >= 8), moderate (3-7), thin (< 3).
  function strength(n) { return n >= 8 ? "strong" : n >= 3 ? "moderate" : "thin"; }

  function evLabel(r) {
    var e = r.evidence;
    if (e.n === 0) return "no peer";
    return (e.confidence === "high" ? "strong" : e.confidence === "medium" ? "moderate" : "thin") + " · " + e.n;
  }

  /* deterministic glyph from the slug: colour + initials */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function glyph(r) {
    var h = hash(r.slug);
    var hue = h % 360, sat = 34 + (h >> 8) % 26, lig = 32 + (h >> 16) % 20;
    var fg = "#fff";
    var initials = r.name.replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join("") || "?";
    return '<span class="glyph" style="background:hsl(' + hue + " " + sat + "% " + lig + "%)" + ';color:' + fg + '">' + esc(initials) + "</span>";
  }

  /* ---------- nav ---------- */
  $("#nav-date").textContent = D.as_of;
  var VIEWS = ["radar", "method", "exclusions"];
  function show(view) {
    // Any top-level navigation leaves the detail view, whatever the target.
    $("#detail").hidden = true;
    VIEWS.forEach(function (v) { var s = $("#" + v); if (s) s.hidden = v !== view; });
    document.querySelectorAll(".tab").forEach(function (t) {
      var on = t.getAttribute("data-view") === view;
      t.classList.toggle("on", on); t.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (view === "method") renderMethod();
    if (view === "exclusions") renderExclusions();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-view]");
    if (t) { e.preventDefault(); show(t.getAttribute("data-view")); }
  });

  /* ---------- hero ---------- */
  var rows = D.rows.slice();
  var stats = [
    [rows.length, "candidates"],
    [D.summary.watchlist_on_board + " of " + D.summary.watchlist, "watchlist"],
    [D.summary.library, "priced peers"]
  ];
  $("#hero-stats").innerHTML = stats.map(function (s) { return '<div class="hs"><b class="num">' + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>"; }).join("");

  function drawDist() {
    // Padding keeps the rank ticks and the dollar labels inside the panel: the
    // left gutter holds the axis values, the bottom band the #1 / #n marks.
    var svg = $("#dist"), W = 420, H = 160, L = 49, R = 14, T = 20, B = 34;
    var vals = rows.map(function (r) { return r.implied_value_usd; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    var lmax = Math.ceil(Math.log10(max) * 2) / 2, lmin = Math.floor(Math.log10(min) * 2) / 2;
    var x = function (i) { return L + (rows.length < 2 ? 0 : (i / (rows.length - 1)) * (W - L - R)); };
    var y = function (v) { return T + (1 - (Math.log10(v) - lmin) / (lmax - lmin)) * (H - T - B); };
    var pts = rows.map(function (r, i) { return [x(i), y(r.implied_value_usd)]; });
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    var area = line + " L" + x(rows.length - 1).toFixed(1) + " " + (H - B) + " L" + L + " " + (H - B) + " Z";
    var out = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none"/><defs><linearGradient id="gA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fd1bd" stop-opacity=".42"/><stop offset="1" stop-color="#4fd1bd" stop-opacity="0"/></linearGradient></defs>';
    var ticks = [1e6, 1e7, 1e8, 1e9, 1e10].filter(function (t) { return t >= Math.pow(10, lmin) && t <= Math.pow(10, lmax); });
    // At most three axis labels, 10px or larger, so the curve stays readable.
    var stepT = ticks.length > 3 ? Math.ceil(ticks.length / 3) : 1;
    ticks.filter(function (_, i) { return i % stepT === 0; }).forEach(function (t) {
      out += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '" stroke="#ffffff" stroke-opacity=".1"/>';
      out += '<text x="' + (L - 6) + '" y="' + (y(t) + 3.5).toFixed(1) + '" text-anchor="end" font-size="15" fill="#a9ccc5" font-family="ui-monospace,monospace">' + (t >= 1e9 ? t / 1e9 + "B" : t / 1e6 + "M") + "</text>";
    });
    out += '<path d="' + area + '" fill="url(#gA)"/>';
    out += '<path d="' + line + '" fill="none" stroke="#7fe6d6" stroke-width="1.5" stroke-linejoin="round"/>';
    var marks = [0, Math.round(rows.length / 2), rows.length - 1].filter(function (v, i, a) { return a.indexOf(v) === i; });
    marks.forEach(function (i) {
      var r = rows[i], p = pts[i];
      out += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6" fill="#eafffa" stroke="#0c2621" stroke-width="1"/>';
      // 15px labels, at least 12px of clearance above the point (a 15px
      // baseline sits at least 16px clear), and the first/last labels pulled
      // ~36px inward so neither leaves the panel nor touches the line.
      var lx = Math.min(Math.max(p[0], L + 36), W - R - 36);
      var ly = Math.max(p[1] - 12, T + 16);
      out += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle" font-size="15" fill="#eefaf7" font-family="ui-monospace,monospace">' + short(r.implied_value_usd) + "</text>";
    });
    out += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="#ffffff" stroke-opacity=".22"/>';
    out += '<text x="' + (L + 36) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="15" fill="#a9ccc5">#1</text>';
    out += '<text x="' + (W - R - 36) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="15" fill="#a9ccc5">#' + rows.length + "</text>";
    svg.innerHTML = out;
  }
  drawDist();

  /* ---------- filters + sort ---------- */
  var state = { q: "", cat: "", chain: "", ev: "", watch: false, key: "rank", dir: 1 };
  function uniq(xs) { var s = {}; xs.forEach(function (x) { if (x) s[x] = 1; }); return Object.keys(s).sort(); }
  var cats = uniq(rows.map(function (r) { return r.category; }));
  var chs = uniq([].concat.apply([], rows.map(function (r) { return r.chains; })));
  $("#f-cat").innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("");
  $("#f-chain").innerHTML = '<option value="">All chains</option>' + chs.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("");

  function matches(r) {
    if (state.q) {
      var q = state.q.toLowerCase();
      var hay = (r.name + " " + (r.category || "") + " " + r.chains.join(" ") + " " + r.slug).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    if (state.cat && r.category !== state.cat) return false;
    if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
    if (state.watch && !r.on_watchlist) return false;
    if (state.ev === "nopeer" && r.evidence.n !== 0) return false;
    if (state.ev && state.ev !== "nopeer" && r.evidence.confidence !== state.ev) return false;
    return true;
  }

  var COLS = [
    { k: "rank", t: "Rank", c: "", s: 1 },
    { k: "name", t: "Protocol", c: "", s: 1 },
    { k: "chains", t: "Chain", c: "", s: 1, sm: true },
    { k: "tvl", t: "TVL", c: "r", s: 1, sm: true },
    { k: "c7", t: "7d", c: "r", s: 1, sm: true },
    { k: "age", t: "Tracked", c: "r", s: 1, sm: true },
    { k: "ev", t: "Evidence", c: "", s: 1, sm: true },
    { k: "val", t: "Implied value", c: "r", s: 1 }
  ];
  function keyVal(r, k) {
    if (k === "rank") return r.rank;
    if (k === "name") return r.name.toLowerCase();
    if (k === "chains") return r.chains[0] ? r.chains[0].toLowerCase() : null;
    if (k === "tvl") return r.raw.tvl_usd;
    if (k === "c7") return r.change.status === "unknown" ? null : r.change.raw;
    if (k === "age") return r.age.status === "known" ? r.age.days : null;
    if (k === "ev") return r.evidence.n;
    return r.implied_value_usd;
  }
  function sorted(list) {
    var out = list.slice();
    out.sort(function (a, b) {
      var x = keyVal(a, state.key), y = keyVal(b, state.key);
      if (x == null && y == null) return a.rank - b.rank;
      if (x == null) return 1;
      if (y == null) return -1;
      if (x < y) return -1 * state.dir;
      if (x > y) return 1 * state.dir;
      return a.rank - b.rank;
    });
    return out;
  }

  var maxVal = Math.max.apply(null, rows.map(function (r) { return r.implied_value_usd; }));
  var current = [];

  function renderHead() {
    $("#head").innerHTML = COLS.map(function (c) {
      var on = state.key === c.k;
      var ar = on ? (state.dir > 0 ? "▲" : "▼") : "⇅";
      var aria = on ? (state.dir > 0 ? ' aria-sort="ascending"' : ' aria-sort="descending"') : "";
      return "<th" + aria + ' class="' + c.c + (c.sm ? " hideSm" : "") + '"><button data-sort="' + c.k + '">' + c.t + '<span class="ar">' + ar + "</span></button></th>";
    }).join("");
  }

  function renderBody() {
    current = sorted(rows.filter(matches));
    $("#count").innerHTML = "<b>" + current.length + "</b> of " + rows.length + " rows";
    var body = $("#body");
    var frag = document.createDocumentFragment();
    current.forEach(function (r) {
      var tr = el("tr");
      tr.setAttribute("data-slug", r.slug);
      tr.setAttribute("tabindex", "0");
      tr.setAttribute("role", "button");
      tr.setAttribute("aria-label", r.name + ", implied value " + money(r.implied_value_usd));
      if (lastSlug === r.slug && !$("#detail").hidden) tr.className = "sel";
      var bar = Math.max(2, Math.round((r.implied_value_usd / maxVal) * 52));
      tr.innerHTML =
        '<td class="rk num">' + r.rank + "</td>" +
        '<td><div class="proto">' + glyph(r) + '<div style="min-width:0"><div class="pname"><span>' + esc(r.name) + "</span>" + (r.on_watchlist ? '<span class="star" title="On the snapshot watchlist">★</span>' : "") + '</div><div class="psub">' + esc(r.category || "no recorded category") + "</div></div></div></td>" +
        '<td class="hideSm"><div class="chips">' + r.chains.slice(0, 2).map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("") + (r.chains.length > 2 ? '<span class="chip more">+' + (r.chains.length - 2) + "</span>" : "") + "</div></td>" +
        '<td class="r num hideSm">' + short(r.raw.tvl_usd) + "</td>" +
        '<td class="r num hideSm">' + pct(r.change.status === "unknown" ? null : r.change.raw) + "</td>" +
        '<td class="r num hideSm">' + days(r) + "</td>" +
        '<td class="hideSm"><span class="ev ' + evClass(r) + '"><i></i>' + evLabel(r) + "</span></td>" +
        '<td class="r"><div class="val"><span class="bar"><i style="width:' + bar + 'px"></i></span><span class="amount num">' + money(r.implied_value_usd) + "</span></div></td>";
      frag.appendChild(tr);
    });
    body.innerHTML = "";
    body.appendChild(frag);
    $("#empty").hidden = current.length !== 0;
  }

  var lastSlug = null;
  document.addEventListener("click", function (e) {
    var th = e.target.closest("[data-sort]");
    if (th) {
      var k = th.getAttribute("data-sort");
      if (state.key === k) state.dir = -state.dir; else { state.key = k; state.dir = 1; }
      renderHead(); renderBody(); updateFoot();
      return;
    }
    var tr = e.target.closest("tr[data-slug]");
    if (tr) openDetail(tr.getAttribute("data-slug"));
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !$("#detail").hidden) { closeDetail(); }
    if (e.key === "Enter" && document.activeElement && document.activeElement.matches("tr[data-slug]")) {
      // Prevent the default activation: without this the new focus target (Back)
      // receives the same key press and closes the view that was just opened.
      e.preventDefault();
      openDetail(document.activeElement.getAttribute("data-slug"));
    }
  });

  // Text input filters on typing only; a select fires change when it is picked.
  // Nothing listens to blur, so leaving the search box can never rebuild the
  // table under a click that is already landing on a row.
  function bindText(id, fn) {
    var n = $(id);
    n.addEventListener("input", function () { fn(n.value); renderBody(); });
  }
  function bindSelect(id, fn) {
    var n = $(id);
    n.addEventListener("change", function () { fn(n.value); renderBody(); });
  }
  bindText("#q", function (v) { state.q = v.trim(); });
  bindSelect("#f-cat", function (v) { state.cat = v; });
  bindSelect("#f-chain", function (v) { state.chain = v; });
  bindSelect("#f-ev", function (v) { state.ev = v; });
  $("#f-watch").addEventListener("change", function (e) { state.watch = e.target.checked; renderBody(); });
  function clearAll() {
    state.q = ""; state.cat = ""; state.chain = ""; state.ev = ""; state.watch = false;
    $("#q").value = ""; $("#f-cat").value = ""; $("#f-chain").value = ""; $("#f-ev").value = ""; $("#f-watch").checked = false;
    renderBody();
  }
  $("#clear").addEventListener("click", clearAll);
  $("#reset").addEventListener("click", clearAll);

  function updateFoot() {
    var col = COLS.filter(function (c) { return c.k === state.key; })[0];
    $("#foot").innerHTML = "Sorted by <b>" + col.t + "</b> (" + (state.dir > 0 ? "ascending" : "descending") + "). " +
      '<span class="star">★</span> marks a protocol on the snapshot watchlist. Values are conditional implied values in US dollars, not forecasts.';
  }
  updateFoot();

  /* ---------- detail ---------- */
  function openDetail(slug) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    lastSlug = slug;
    expandedGroups = {};
    var d = $("#detail"), sc = window.scrollY;
    d.dataset.returnScroll = String(sc);
    d.innerHTML = detailHtml(r);
    d.hidden = false;
    $("#radar").hidden = true;
    d.querySelector(".back").focus();
    window.scrollTo(0, 0);
  }
  function closeDetail() {
    var d = $("#detail"), sc = Number(d.dataset.returnScroll || 0);
    d.hidden = true; $("#radar").hidden = false;
    window.scrollTo(0, sc);
    document.querySelectorAll("tr.sel").forEach(function (t) { t.classList.remove("sel"); });
    var row = document.querySelector('tr[data-slug="' + lastSlug + '"]');
    if (row) { row.classList.add("sel"); row.focus(); }
  }
  document.addEventListener("click", function (e) { if (e.target.closest(".back")) closeDetail(); });

  // One peer group of the evidence. Rows are sorted by the full-precision
  // multiple; the default view is the MIDDLE of that sort, so the median the
  // value actually used is always on screen. An even count shows both middle
  // rows and says the median is their mean.
  function peerTable(list, label, medianSlug, expanded) {
    if (!list || !list.length) return "";
    var sorted = list.slice().sort(function (a, b) { return b.multiple - a.multiple || (a.slug < b.slug ? -1 : 1); });
    var n = sorted.length, even = n % 2 === 0;
    var lo = even ? n / 2 - 1 : (n - 1) / 2;
    var midIdx = even ? [lo, lo + 1] : [lo];
    var shownIdx = expanded
      ? sorted.map(function (_, i) { return i; })
      : even ? [Math.max(0, lo - 1), lo, lo + 1, Math.min(n - 1, lo + 2)]
             : [lo - 1, lo, lo + 1].filter(function (i) { return i >= 0 && i < n; });
    var keep = {}, rows = [];
    shownIdx.concat(midIdx).forEach(function (i) { if (!keep[i]) { keep[i] = 1; rows.push(i); } });
    rows.sort(function (a, b) { return a - b; });
    var rowsHtml = rows.map(function (idx) {
      var p = sorted[idx];
      var isMid = midIdx.indexOf(idx) >= 0;
      return '<tr class="' + (isMid ? "mid" : "") + '"><td>' + esc(p.name || p.slug) + '</td><td class="r num">' + short(p.tvl_usd) + '</td><td class="r num">' + short(p.mcap_usd) + '</td><td class="r num">' + p.multiple.toFixed(4) + "</td></tr>";
    }).join("");
    var medVals = midIdx.map(function (i) { return sorted[i].multiple; });
    var medLabel = even ? "mean of the two middle rows" : "the middle row";
    var head = '<div class="phead"><span>' + label.charAt(0).toUpperCase() + label.slice(1) + " sources · " + n + '</span><span class="pmed num">median ' + medianOf(medVals).toFixed(4) + " (" + medLabel + ")</span></div>";
    var toggle = n > rows.length
      ? '<button class="more-btn" data-more="' + label + '">Show all ' + n + "</button>"
      : expanded && n > 4 ? '<button class="more-btn" data-more="' + label + '">Show median only</button>' : "";
    // The whole group - heading, table and its own button - sits in one wrapper,
    // and only that wrapper is ever replaced: the other group and the card
    // around it never move.
    return '<div class="pgroup" data-group="' + label + '">' + head +
      '<div class="pscroll"><table class="ptab"><thead><tr><th>Peer</th><th class="r">TVL</th><th class="r">Market cap</th><th class="r">mcap/TVL</th></tr></thead><tbody>' + rowsHtml + "</tbody></table></div>" +
      toggle + "</div>";
  }
  function medianOf(xs) { var a = xs.slice().sort(function (p, q) { return p - q; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }

  function detailHtml(r) {
    var e = r.evidence, hasPeer = e.n > 0 && e.c != null;
    var nTxt = hasPeer ? e.n : "0 (size-only)";
    var wTxt = hasPeer ? e.w.toFixed(4) : "0";
    var formula = hasPeer
      ? "TVL × c<sup>w</sup> × s<sup>(1−w)</sup> = " + money(r.raw.tvl_usd) + " × <b>" + e.c.toFixed(4) + "</b><sup>" + e.w.toFixed(4) + "</sup> × <b>" + e.s.toFixed(4) + "</b><sup>" + (1 - e.w).toFixed(4) + "</sup>"
      : "TVL × <b>s</b> = " + money(r.raw.tvl_usd) + " × <b>" + e.s.toFixed(4) + "</b> &nbsp;(w = 0, no category peer)";
    var kv = [
      ["Rank", "#" + r.rank],
      ["Category", r.category || "not recorded"],
      ["Chains", r.chains.join(", ") || "not recorded"],
      ["TVL", short(r.raw.tvl_usd)],
      ["7-day", r.change.status === "unknown" ? "unknown" : r.change.raw + "%"],
      ["Tracked", r.age.status === "known" ? Math.round(r.age.days) + " days" : "unknown"]
    ];
    var factors = [
      ["c · category median", hasPeer ? e.c.toFixed(4) : "—", hasPeer ? e.n + " same-category peers" : "no category peer"],
      ["s · size median", e.s.toFixed(4), e.nearest_n + " nearest-TVL"],
      ["w · weight", wTxt, hasPeer ? "n/(n+" + 5 + "), n = " + e.n : "falls back to size"],
      ["n · peers", nTxt, (hasPeer ? strength(e.n) : "size only") + " evidence"]
    ];
    var plan = r.farm_steps || [];
    var stopText = function (s) { return String(s.stop || "").trim(); };
    var steps = plan.map(function (s) {
      return `<li><div class="tx">${esc(s.text)}</div><div class="mt"><span>Approx. <b>${s.minutes} min</b></span><span><b>$0</b> read-only</span><span class="st">${esc(stopText(s))}</span></div></li>`;
    }).join("");
    var totalMin = plan.reduce(function (a, s) { return a + (s.minutes || 0); }, 0);
    var notes = [];
    if (r.change.status === "unknown") notes.push("The seven-day change is not recorded in the snapshot; it is shown as unknown and was never imputed.");
    if (r.age.status === "unknown") notes.push("The tracking start is not recorded, so age is unknown and never assumed to be young.");
    if (!hasPeer) notes.push("No same-category protocol records a token, so no category multiple is invented: the value is the size median alone.");
    if (Math.abs(r.change.clipped || 0) >= 10) notes.push("The last week moved sharply; treat it as a signal to revisit, not as evidence of a trend.");

    return '' +
      '<button class="back">← Back to radar</button>' +
      '<div class="dhead"><div><div class="nm">' + glyph(r) + '<h1>' + esc(r.name) + "</h1></div>" +
      '<div class="sub">' + esc(r.category || "no recorded category") + " · " + esc(r.chains.join(", ") || "chains not recorded") + " · <b>Token not recorded in snapshot</b>" + (r.on_watchlist ? ' · <span class="star">★ watchlist</span>' : " · beyond watchlist") + "</div></div>" +
      '<div class="dval"><div class="lab">CONDITIONAL IMPLIED VALUE</div><div class="amt num">' + money(r.implied_value_usd) + '</div><div class="band">peer range ' + short(e.interval_p25_p75.low) + " – " + short(e.interval_p25_p75.high) + "</div></div></div>" +
      '<div class="kv">' + kv.map(function (p) { return '<div><div class="k">' + p[0] + '</div><div class="v num">' + esc(p[1]) + "</div></div>"; }).join("") + "</div>" +
      '<div class="cols2">' +
        '<div class="card" style="margin-top:12px"><h2>How to recompute</h2><p style="font-size:12.5px">The total value locked in the protocol is scaled by two medians of market-cap-to-TVL multiples: one from its category, one from similarly sized protocols, blended by how much category evidence exists. Multiples are shown rounded to four places; the value is computed from the unrounded figures.</p>' +
          '<div class="formula num">' + formula + "</div>" +
          '<div class="factors">' + factors.map(function (f) { return '<div class="fc"><div class="k">' + f[0] + '</div><div class="v num">' + esc(f[1]) + '</div><div class="n">' + f[2] + "</div></div>"; }).join("") + "</div>" +
          (hasPeer ? "" : '<div class="w0">Size-only: no protocol in the same category records a tradable token, so w = 0 and only the nearest-TVL size median sets the multiple.</div>') +
          '<h3>Category peers behind c</h3>' + (hasPeer
            ? peerTable(e.category_sample, "category", e.c_median_object, false) + '<p class="note">All ' + e.n + " same-category peers (" + (e.n >= 8 ? "strong" : e.n >= 3 ? "moderate" : "thin") + " evidence); c carries weight w = " + e.w.toFixed(3) + " against the size median.</p>"
            : '<p class="note">No protocol in this category records a tradable token, so no c exists and none is invented; w = 0 and the value is the size median alone.</p>') +
          '<h3>Size neighbours behind s</h3>' + peerTable(e.nearest_sample, "size", e.s_median_object, false) +
        "</div>" +
        '<div class="card" style="margin-top:12px"><h2>Plan before any position</h2><p class="planmeta">' + plan.length + " read-only checks · approx. <b>" + totalMin + " min in all</b> · <b>$0</b> total, nothing signed or transferred.</p>" +
          '<ol class="steps">' + steps + "</ol>" +
          '<div class="note">Steps never sign, transfer or spend. Any product mechanic is "if stated" until the project documents it.</div>' +
        "</div>" +
      "</div>" +
      '<div class="card"><h2>Signals and limits</h2>' +
        (notes.length ? '<ul class="ul">' + notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : '<p style="font-size:12.5px">The record is complete for this row: tracking age and seven-day change are both present.</p>') +
        '<p style="font-size:12.5px">A conditional implied value: what a token would be worth if the protocol\'s record held and a token carved that value out. It is not a claim that a token will be issued, and no reward is promised.</p>' +
      "</div>";
  }
  // Expanded state is per protocol AND per group, and resets whenever a detail
  // view opens, so the two groups toggle independently and every new protocol
  // starts collapsed on its median rows.
  var expandedGroups = {};
  document.addEventListener("click", function (e) {
    var m = e.target.closest("[data-more]");
    if (!m) return;
    var group = m.getAttribute("data-more");
    var key = (lastSlug || "") + ":" + group;
    expandedGroups[key] = !expandedGroups[key];
    var wrap = m.closest(".pgroup");
    if (wrap) wrap.outerHTML = renderGroup(lastSlug, group, expandedGroups[key]);
  });
  function renderGroup(slug, label, expanded) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return "";
    var isCat = label === "category";
    return peerTable(isCat ? r.evidence.category_sample : r.evidence.nearest_sample, label, isCat ? r.evidence.c_median_object : r.evidence.s_median_object, expanded);
  }

  /* ---------- method ---------- */
  function renderMethod() {
    var box = $("#method");
    if (box.dataset.done === "1") return;
    var v = D.validation;
    var m = v.metrics;
    var pick = v.chosen;
    var names = { tvl: "TVL × 1 (naive baseline)", cat: "Category-only median", size: "Size-only median", mix: "Mix · c^w · s^(1−w) (in use)", adj: "Mix + momentum & tracking age" };
    var trs = m.map(function (x) {
      return '<tr class="' + (x.name === pick ? "pick" : "") + (x.name === "adj" ? " adj" : "") + '"><td>' + names[x.name] + (x.name === pick ? '<span class="badge">in use</span>' : "") + '</td><td class="r num">' + x.e.toFixed(4) + '</td><td class="r num">' + x.folded.toFixed(2) + "×</td><td class=\"r num\">" + x.within3x + " / " + x.n + "</td></tr>";
    }).join("");
    box.innerHTML = '' +
      '<div class="page-head"><h1>Method</h1><p>How each implied value is built, and how well it would have predicted protocols whose token already trades.</p></div>' +
      '<div class="card"><h2>The estimate</h2>' +
        '<p>Every candidate gets <b>TVL × c<sup>w</sup> × s<sup>(1−w)</sup></b>. TVL is the locked value the snapshot records. <b>c</b> is the ordinary median of market-cap-to-TVL multiples across protocols in the same category that record a token and a positive market cap. <b>s</b> is the same median over the 15 protocols nearest in TVL. <b>n</b> counts the same-category peers and <b>w = n/(n+5)</b>, so a thin category leans on size and a category with no peer gives w = 0.</p>' +
        '<h3>Reference library &amp; exclusion</h3>' +
        '<ul class="ul"><li>' + D.summary.library + ' protocols record a token with positive market cap and TVL; they are the comparable set, deduplicated by Gecko id first, then symbol.</li>' +
        '<li>A candidate never sees itself, or any peer sharing its non-empty Gecko id or non-empty symbol, in its own peer list.</li>' +
        '<li>The size neighbours are a size comparison, not a category peer set; they are labelled that way wherever they appear.</li></ul>' +
        '<h3>What the board is</h3>' +
        '<p>' + D.summary.watchlist_on_board + ' of ' + D.summary.watchlist + ' watchlist protocols are ranked, plus ' + (D.summary.candidates - D.summary.watchlist_on_board) + ' candidates beyond the watchlist, and ' + D.summary.excluded + ' protocols are set aside. A watchlist is a floor, never a ceiling: a protocol with no recorded token that carries no wrapper, bridge, exchange or version marker is a candidate wherever it ranks.</p>' +
      '</div>' +
      '<div class="card"><h2>Leave-one-out validation</h2>' +
        '<p>Each of the ' + (m[0] ? m[0].n : 0) + ' reference protocols is held out in turn, valued from the rest, and compared with the market cap it actually records. <b>e</b> is the median |ln(predicted ÷ actual)|; the multiplier is exp(e).</p>' +
        '<table class="metrics"><thead><tr><th>Model</th><th class="r">e</th><th class="r">typical error</th><th class="r">within 3×</th></tr></thead><tbody>' + trs + "</tbody></table>" +
        '<p style="margin-top:10px">Adding momentum and tracking age to the distance made the error <b>worse</b> (' + (m.filter(function (x) { return x.name === "adj"; })[0] || {}).e + " versus " + (m.filter(function (x) { return x.name === "mix"; })[0] || {}).e + '), so the unadjusted mix stays in use. The seven-day change and tracking age are kept as independent risk and revisit signals, never as value.</p>' +
        '<p style="font-size:12.5px;color:#63757a">' + esc(v.note) + "</p>" +
      "</div>" +
      '<div class="card"><h2>Reading a value honestly</h2><ul class="ul">' +
        '<li>A conditional implied value assumes the snapshot record holds and a token carves value out of the protocol. No token is promised, and no timing is claimed.</li>' +
        '<li>Market multiples are dispersed: a typical held-out error near 3.6× is the model\'s real resolution, not a small uncertainty.</li>' +
        '<li>Unrecorded fields stay unknown — no date or growth is imputed — and are flagged on each row.</li>' +
        '<li>An empty token record in the snapshot means the snapshot carries no token for that protocol; it is not proof that none exists.</li></ul></div>';
    box.dataset.done = "1";
  }

  /* ---------- exclusions ---------- */
  function renderExclusions() {
    var box = $("#exclusions");
    if (box.dataset.done !== "1") {
      var kinds = {};
      D.excluded.forEach(function (e) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; });
      var kindTxt = Object.keys(kinds).sort().map(function (k) { return k + " " + kinds[k]; }).join(" · ");
      box.innerHTML = '<div class="page-head"><h1>Exclusions</h1><p>' + D.excluded.length + " protocols set aside: " + esc(kindTxt) + ".</p></div>" +
        '<div class="card"><p style="font-size:12.5px">A protocol is excluded for what the snapshot records, never as a judgment about its future. "Records a token" means its market already prices it; a bridge or wrapped product mirrors a token that trades. Where a market cap is missing the reason says so — that is not a claim that no token exists.</p></div>' +
        '<div class="exhead"><label class="search"><input id="qx" type="search" placeholder="Search exclusions, e.g. wbtc, aave-v3, bridge" autocomplete="off"></label><span class="count" id="xc">—</span></div>' +
        '<div class="exlist" id="exlist"></div>';
      box.dataset.done = "1";
    }
    var list = $("#exlist"), count = $("#xc");
    function draw(q) {
      q = (q || "").toLowerCase();
      var hits = D.excluded.filter(function (e) { return !q || (e.slug + " " + e.name + " " + (e.category || "") + " " + e.reason).toLowerCase().indexOf(q) >= 0; });
      count.innerHTML = "<b>" + hits.length + "</b> of " + D.excluded.length;
      list.innerHTML = hits.map(function (e) {
        return '<div class="ex"><span class="glyph" style="background:#eef2f1;color:#5b6f6a">' + esc((e.name[0] || "?").toUpperCase()) + '</span><div><div class="nm">' + esc(e.name) + '</div><div class="cat">' + esc(e.slug) + " · " + esc(e.category || "no category") + '</div></div><div class="rs">' + esc(e.reason) + '</div><span class="kd">' + esc(e.kind) + "</span></div>";
      }).join("");
    }
    var qi = $("#qx");
    qi.oninput = function () { draw(qi.value); };
    draw("");
  }

  /* ---------- boot ---------- */
  renderHead();
  renderBody();
  show("radar");
})();