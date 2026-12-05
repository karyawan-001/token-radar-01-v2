// app.js — Northstar dashboard. Renders everything from window.NORTHSTAR
// (written by main.ts). No network: no fetches, no external assets.
(function () {
  var D = window.NORTHSTAR;
  var M = D.meta;
  var ROWS = D.rows;

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n == null || isNaN(n)) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "k";
    if (n >= 1) return "$" + Math.round(n);
    return "$" + n.toFixed(2);
  }
  function pct(n) { return n == null ? "—" : (n > 0 ? "+" : "") + n.toFixed(1) + "%"; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  // --- KPI strip ------------------------------------------------------------
  var kpis = [
    [M.lanes.ranked + " ranked", "protocols on the board"],
    [M.lanes.liveWithMcap + M.lanes.tokenNoMcap + " live", "protocols record a token"],
    [M.lanes.setAsideIntegrity + M.lanes.setAsideFamily + " set aside", "failed the integrity rule"],
    ["×" + M.heldMiss, "blind miss, held-out (×" + M.baseMiss + " baseline)"],
    ["Brier " + M.brier, "launch odds, held-out"],
    ["R² " + M.r2, "value fit on " + M.nLive + " live peers"],
  ];
  $("kpis").innerHTML = kpis.map(function (k) {
    return '<div class="kpi"><b>' + k[0] + "</b><span>" + k[1] + "</span></div>";
  }).join("");

  // --- integrity strip --------------------------------------------------------
  $("integrityText").textContent =
    "A launch candidate records no token and is none of these: a bridge, a " +
    "liquid-staking or restaking product, a CEX, a versioned copy (V2, 2.0), a " +
    "wrapped or staked product, or an exchange's own listing. A protocol whose " +
    "sibling already trades a token is set aside too — it is the same token's " +
    "other listing, not a fresh launch. Everything the rule touches is listed " +
    "below, with its reason; nothing is hidden.";
  var L = M.lanes;
  $("lanes").innerHTML = [
    ["<b>" + L.ranked + "</b> ranked", "40 watchlist + 154 early finds"],
    ["<b>" + L.liveWithMcap + "</b> live with mcap", "priced the curve"],
    ["<b>" + L.tokenNoMcap + "</b> token, no mcap", "listed, unpriced"],
    ["<b>" + L.setAsideIntegrity + "</b> integrity", "wrapped / staked / bridged / CEX / versioned"],
    ["<b>" + L.setAsideFamily + "</b> family", "sibling token already trades"],
  ].map(function (x) { return '<div class="lane">' + x[0] + " " + x[1] + "</div>"; }).join("");

  // --- top table ---------------------------------------------------------------
  function rowHtml(r, rank) {
    return "<tr data-slug=\"" + esc(r[0]) + "\"><td>" + rank + "</td><td><strong>" + esc(r[1]) +
      "</strong>" + (r[13] ? ' <span class="wl">★</span>' : "") + "</td><td class=\"num\">" + money(r[4]) +
      "</td><td class=\"num\">" + money(r[6]) + "</td><td class=\"num\">" + (r[7] * 100).toFixed(0) +
      "%</td><td class=\"num\"><strong>" + money(r[8]) + "</strong></td><td class=\"num\">" + money(r[9]) +
      "/h</td><td><span class=\"pill " + r[10] + "\">" + r[10] + "</span></td></tr>";
  }
  $("topTable").querySelector("tbody").innerHTML = ROWS.slice(0, 14).map(function (r, i) {
    return rowHtml(r, i + 1);
  }).join("");

  // --- scatter: live curve + ranked points --------------------------------------
  (function scatter() {
    var W = 660, H = 420, P = 46;
    var x0 = Math.log10(5e6), x1 = Math.log10(1.2e11);
    var y0 = Math.log10(1e5), y1 = Math.log10(1.2e11);
    function X(v) { return P + ((Math.log10(v) - x0) / (x1 - x0)) * (W - 2 * P); }
    function Y(v) { return H - P - ((Math.log10(Math.max(v, 1e5)) - y0) / (y1 - y0)) * (H - 2 * P); }
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Size curve">';
    for (var e = 6; e <= 11; e++) {
      var gx = X(Math.pow(10, e));
      s += '<line x1="' + gx + '" y1="' + (H - P) + '" x2="' + gx + '" y2="' + P + '" stroke="#1a2130"/>';
      s += '<text x="' + gx + '" y="' + (H - P + 16) + '" fill="#5d6b82" font-size="10" text-anchor="middle">$1e' + e + "</text>";
      var gy = Y(Math.pow(10, e));
      s += '<line x1="' + P + '" y1="' + gy + '" x2="' + (W - P) + '" y2="' + gy + '" stroke="#1a2130"/>';
      s += '<text x="' + (P - 6) + '" y="' + (gy + 3) + '" fill="#5d6b82" font-size="10" text-anchor="end">$1e' + e + "</text>";
    }
    // fitted curve: log10(mcap) = a + b * log10(tvl)
    var fx0 = X(5e6), fy0 = Y(Math.pow(10, M.a + M.b * Math.log10(5e6)));
    var fx1 = X(1.2e11), fy1 = Y(Math.pow(10, M.a + M.b * Math.log10(1.2e11)));
    s += '<line x1="' + fx0 + '" y1="' + fy0 + '" x2="' + fx1 + '" y2="' + fy1 + '" stroke="#2dd4bf" stroke-width="2"/>';
    s += '<text x="' + fx1 + '" y="' + (fy1 - 8) + '" fill="#2dd4bf" font-size="11" text-anchor="end">fitted peer curve</text>';
    D.liveCloud.split(";").forEach(function (pair) {
      var parts = pair.split(",");
      s += '<circle cx="' + X(+parts[0]).toFixed(1) + '" cy="' + Y(+parts[1]).toFixed(1) + '" r="2" fill="#7c8aa5" opacity="0.7"/>';
    });
    ROWS.forEach(function (r) {
      var col = r[13] ? "#f5b942" : "#2dd4bf";
      s += '<circle cx="' + X(r[4]).toFixed(1) + '" cy="' + Y(r[6]).toFixed(1) + '" r="3" fill="' + col + '"/>';
    });
    s += "</svg>";
    $("scatter").innerHTML = s;
  })();

  // --- farm steps, regenerated client-side from the same recipe ----------
  // The board's steps are written by main.ts from this exact recipe, so the
  // detail view below shows the same words the board carries.
  var GAS = { Ethereum: 14, Arbitrum: 0.35, Base: 0.25, Optimism: 0.3, "BNB Chain": 0.4, Polygon: 0.08, Avalanche: 0.6, Solana: 0.04, "zkSync Era": 0.3, Linea: 0.25, Blast: 0.2, Scroll: 0.2, Mode: 0.15, Gnosis: 0.2, Fantom: 0.1 };
  var VERBS = { Dexs: ["Swap through the router", "Add liquidity to a core pool"], Lending: ["Supply collateral to the lending market", "Borrow against the supplied collateral"], Yield: ["Deposit into the highest-yield vault", "Compound the vault rewards back in"], "Yield Aggregator": ["Deposit into the auto-compounding vault", "Rotate the position into the top strategy"], RWA: ["Mint or buy the tokenised asset position", "Hold the position through a full reporting cycle"], CDP: ["Open a collateralised debt position", "Keep the collateral ratio above the liquidation line"], Derivatives: ["Open a small hedged position on the perps market", "Close and reopen it to show continued use"], Restaking: ["Restake the position through the protocol", "Delegate to a second operator"], "Onchain Capital Allocator": ["Allocate to the flagship vault", "Rebalance the allocation once"], Indexes: ["Buy the index position", "Rebalance it after a constituent change"], "Liquidity Manager": ["Deposit into the managed liquidity vault", "Rebalance the range once"] };
  function mny(n) {
    if (n >= 1000) return "$" + Math.round(n).toLocaleString("en-US");
    if (n >= 1) return "$" + n.toFixed(0);
    return "$" + n.toFixed(2);
  }
  function posSize(tvl) { return tvl >= 1e9 ? 5000 : tvl >= 1e8 ? 1000 : tvl >= 5e7 ? 500 : 250; }
  function buildSteps(r) {
    var chain = r[3].split("+")[0], gas = GAS[chain] || 1, pos = posSize(r[4]);
    var v = VERBS[r[2]] || ["Use the protocol's core product", "Use a second core feature"];
    var weeks = r[7] >= 0.3 ? 12 : 8, minPos = Math.round(pos * 0.5);
    return [
      "Set up a fresh wallet on " + chain + " and fund it with " + mny(Math.ceil(gas * 10)) + " for gas plus " + mny(pos) + " to deploy — never farm from an exchange account.",
      v[0] + " with " + mny(pos) + " through " + r[1] + " on " + chain + "; expect about " + mny(gas * 2 + pos * 0.003) + " in gas and fees and 1 hour of hands-on time.",
      v[1] + " once more with a second, smaller position so the activity reads as real usage rather than a single-action fingerprint; about " + mny(gas * 2) + " and 30 minutes.",
      "Repeat the core action weekly for " + weeks + " weeks, keeping the position above " + mny(minPos) + "; total hands-on time about " + (weeks * 0.5).toFixed(0) + " hours across the run.",
      "Join " + r[1] + "'s community and governance channels and vote on at least one live proposal, if any is open.",
      "Log every transaction hash, date and amount in a farm journal — a manual review may ask for proof of activity before any distribution.",
      "Check the protocol's points or position page weekly and top the position back up if it slips below the tier it started in.",
      "Plan the exit before any token event: unwind in two tranches, keep " + mny(gas * 4) + " of gas aside, and claim inside the first claim window."
    ];
  }

  // --- what-if state ---------------------------------------------------------
  var WI = { hair: 0, share: 0.001, gas: 1 };
  function adj(r) {
    var exp = r[6] * r[7] * (1 - WI.hair);
    var farmer = exp * WI.share;
    var net = farmer - r[14] * WI.gas;
    var nph = net / r[15];
    return { exp: exp, net: nph, verdict: nph >= 500 ? "FARM" : nph >= 50 ? "THIN" : "SKIP" };
  }

  // --- board ------------------------------------------------------------------
  var compareSet = [];
  function chainShort(ch) {
    var parts = ch.split("+");
    return parts.slice(0, 3).join(", ") + (parts.length > 3 ? " +" + (parts.length - 3) + " more" : "");
  }
  function filtered() {
    var q = $("q").value.trim().toLowerCase();
    var cat = $("fCat").value, ch = $("fChain").value, w = $("fWatch").checked, s = $("fSort").value;
    var list = ROWS.filter(function (r) {
      if (q && (r[1].toLowerCase().indexOf(q) < 0 && r[0].indexOf(q) < 0)) return false;
      if (cat && r[2] !== cat) return false;
      if (ch && r[3].split("+").indexOf(ch) < 0) return false;
      if (w && !r[13]) return false;
      return true;
    });
    var key = { exp: function (r) { return r[8]; }, tvl: function (r) { return r[4]; }, odds: function (r) { return r[7]; }, net: function (r) { return r[9]; } }[s];
    return list.slice().sort(function (a, b) { return key(b) - key(a); });
  }
  function renderBoard() {
    var list = filtered();
    $("boardCount").textContent = list.length + " of " + ROWS.length + " rows";
    $("boardTable").querySelector("tbody").innerHTML = list.map(function (r) {
      var a = adj(r);
      var rank = ROWS.indexOf(r) + 1;
      return "<tr data-slug=\"" + esc(r[0]) + "\"><td>" + rank + "</td><td><strong>" + esc(r[1]) +
        "</strong>" + (r[13] ? ' <span class="wl">★</span>' : "") + "</td><td>" + esc(r[2]) + "</td><td>" +
        esc(chainShort(r[3])) + "</td><td class=\"num\">" + money(r[4]) + "</td><td class=\"num\">" +
        pct(r[5]) + "</td><td class=\"num\">" + money(r[6]) + "</td><td class=\"num\">" + (r[7] * 100).toFixed(0) +
        "%</td><td class=\"num\"><strong>" + money(a.exp) + "</strong></td><td class=\"num\">" + money(a.net) +
        "/h</td><td><span class=\"pill " + a.verdict + "\">" + a.verdict + "</span></td><td class=\"num\">#" +
        r[11] + "–" + r[12] + "</td><td><input type=\"checkbox\" class=\"cmp\" data-slug=\"" + esc(r[0]) +
        "\"" + (compareSet.indexOf(r[0]) >= 0 ? " checked" : "") + ' aria-label="Compare"></td></tr>';
    }).join("");
  }
  ["q", "fCat", "fChain", "fWatch", "fSort"].forEach(function (id) {
    $(id).addEventListener("input", renderBoard);
  });
  (function fillFilters() {
    var cats = [], chains = [];
    ROWS.forEach(function (r) {
      if (cats.indexOf(r[2]) < 0) cats.push(r[2]);
      r[3].split("+").forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort().forEach(function (c) { $("fCat").insertAdjacentHTML("beforeend", "<option>" + esc(c) + "</option>"); });
    chains.sort().forEach(function (c) { $("fChain").insertAdjacentHTML("beforeend", "<option>" + esc(c) + "</option>"); });
  })();

  // --- detail drawer ------------------------------------------------------------
  function openDetail(slug) {
    var r = null;
    ROWS.forEach(function (x) { if (x[0] === slug) r = x; });
    if (!r) return;
    var a = adj(r);
    var steps = buildSteps(r);
    $("detail").hidden = false;
    $("detail").innerHTML =
      '<button class="x" id="dx">Close ✕</button><h2>' + esc(r[1]) + (r[13] ? ' <span class="wl">★ watchlist</span>' : "") + "</h2>" +
      '<p class="sub">' + esc(r[2]) + " · " + esc(r[3].replace(/\+/g, ", ")) + " · rank #" + (ROWS.indexOf(r) + 1) + " of " + ROWS.length + "</p>" +
      "<dl><dt>TVL</dt><dd>" + money(r[4]) + "</dd><dt>7-day change</dt><dd>" + pct(r[5]) + "</dd>" +
      "<dt>Peer value</dt><dd>" + money(r[6]) + "</dd><dt>Launch odds</dt><dd>" + (r[7] * 100).toFixed(1) + "%</dd>" +
      "<dt>Expected value</dt><dd><strong>" + money(a.exp) + "</strong></dd><dt>Farm cost</dt><dd>" + money(r[14] * WI.gas) + "</dd>" +
      "<dt>Farm time</dt><dd>" + r[15] + "h</dd><dt>Net / hour</dt><dd>" + money(a.net) + "/h</dd>" +
      "<dt>Verdict</dt><dd><span class=\"pill " + a.verdict + "\">" + a.verdict + "</span></dd>" +
      "<dt>Rank range</dt><dd>#" + r[11] + "–" + r[12] + " over 40 refits</dd></dl>" +
      '<div class="bar"><i style="width:' + Math.round(r[7] * 100) + '%"></i></div>' +
      '<p class="sub">Launch odds — fitted probability this protocol ever issues a token, from TVL, age, growth and its category\'s launch rate.</p>' +
      "<h3>Farm plan — 8 costed steps</h3><ol>" + steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +
      '<p class="sub">Net assumes the farmer captures ' + (WI.share * 100).toFixed(1) + '% of the expected value, less costs. What moves this value: TVL sets the peer value through the fitted size curve; odds fall with age and rise with growth and a category that launches often.</p>';
    $("dx").addEventListener("click", function () { $("detail").hidden = true; history.replaceState(null, "", " "); });
  }
  document.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-slug]");
    if (tr && !e.target.classList.contains("cmp")) openDetail(tr.getAttribute("data-slug"));
    if (e.target.classList && e.target.classList.contains("cmp")) {
      var s = e.target.getAttribute("data-slug");
      if (e.target.checked) { if (compareSet.length < 3) compareSet.push(s); else e.target.checked = false; }
      else compareSet = compareSet.filter(function (x) { return x !== s; });
      renderCompare();
    }
  });

  // --- compare -------------------------------------------------------------------
  function renderCompare() {
    var sec = $("compareSec");
    if (!compareSet.length) { sec.hidden = true; return; }
    sec.hidden = false;
    $("compareGrid").innerHTML = compareSet.map(function (slug) {
      var r = null;
      ROWS.forEach(function (x) { if (x[0] === slug) r = x; });
      var a = adj(r);
      return '<div class="card"><h3>' + esc(r[1]) + "</h3><div class=\"big\">" + money(a.exp) +
        '</div><p class="sub">expected value</p><dl><dt>Peer value</dt><dd>' + money(r[6]) +
        "</dd><dt>Odds</dt><dd>" + (r[7] * 100).toFixed(0) + "%</dd><dt>Net/h</dt><dd>" + money(a.net) +
        "/h</dd><dt>Verdict</dt><dd>" + a.verdict + "</dd><dt>Rank range</dt><dd>#" + r[11] + "–" + r[12] +
        "</dd></dl></div>";
    }).join("");
  }

  // --- what-if ----------------------------------------------------------------------
  function applyWhatIf() {
    WI.hair = $("sHair").value / 100;
    WI.share = $("sShare").value / 1000;
    WI.gas = $("sGas").value / 10;
    $("vHair").textContent = $("sHair").value + "%";
    $("vShare").textContent = (WI.share * 100).toFixed(1) + "%";
    $("vGas").textContent = WI.gas.toFixed(1) + "×";
    var farm = ROWS.filter(function (r) { return adj(r).verdict === "FARM"; }).length;
    $("whatifNote").textContent = "Under these settings " + farm + " of " + ROWS.length +
      " rows still clear FARM (net ≥ $500/hour). The sliders only re-price the verdicts — the ranking itself never changes.";
    renderBoard();
    $("topTable").querySelector("tbody").innerHTML = ROWS.slice(0, 14).map(function (r, i) {
      var a = adj(r);
      return "<tr data-slug=\"" + esc(r[0]) + "\"><td>" + (i + 1) + "</td><td><strong>" + esc(r[1]) +
        "</strong>" + (r[13] ? ' <span class="wl">★</span>' : "") + "</td><td class=\"num\">" + money(r[4]) +
        "</td><td class=\"num\">" + money(r[6]) + "</td><td class=\"num\">" + (r[7] * 100).toFixed(0) +
        "%</td><td class=\"num\"><strong>" + money(a.exp) + "</strong></td><td class=\"num\">" + money(a.net) +
        "/h</td><td><span class=\"pill " + a.verdict + "\">" + a.verdict + "</span></td></tr>";
    }).join("");
  }
  ["sHair", "sShare", "sGas"].forEach(function (id) { $(id).addEventListener("input", applyWhatIf); });

  // --- model lab -----------------------------------------------------------------------
  $("labText").innerHTML = "<p>Two models, both fitted on the snapshot and both tested on " +
    "protocols they never saw. The value model prices a launch from the live-token peers; " +
    "the odds model asks how often protocols like this one ever launch at all.</p>";
  var labRows = [
    ["Value fit", "peer value = TVL × category median multiple, tilted by the fitted size slope " + M.b, "R² " + M.r2 + " for the log-log line over " + M.nLive + " live peers; global median multiple " + M.globalMult + "."],
    ["Held-out test", "blind miss ×" + M.heldMiss + " on " + M.heldN + " held-out live tokens", "Baseline (TVL × median multiple) misses by ×" + M.baseMiss + " on the same protocols."],
    ["Walk-forward", "miss ×" + M.walkMiss + " on " + M.walkN + " protocols listed after 2024-06-01", "Fitted only on older listings — older to newer, the way a launch is judged."],
    ["Launch odds", "Brier " + M.brier + " on " + M.brierN + " held-out protocols", "0 is perfect, 0.25 is a coin flip. Odds use TVL, age, 7-day growth and category launch rate."],
    ["Placebo", "slug-length coefficient " + M.placebo, "The noise term the model fits and rejects — it carries no signal."],
    ["Rank ranges", "40 bootstrap refits of the value model", "Each row's rank range shows how far its rank moves when the peers are resampled."],
  ];
  $("labTable").querySelector("tbody").innerHTML = labRows.map(function (r) {
    return "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>";
  }).join("");

  // --- ledger ------------------------------------------------------------------------------
  var liveSorted = D.liveTop;
  $("liveList").innerHTML = liveSorted.slice(0, 30).map(function (p) {
    return "<li>" + esc(p[0]) + " — " + money(p[2]) + "</li>";
  }).join("");
  $("liveNote").textContent = M.lanes.liveWithMcap + M.lanes.tokenNoMcap +
    " protocols record a token (" + M.lanes.liveWithMcap + " with a market cap, " + M.lanes.tokenNoMcap +
    " without one). Showing the top 30 by market cap; the full ledger is in board.json.";
  $("asideList").innerHTML = D.aside.map(function (p) {
    return "<li>" + esc(p[0]) + " — " + (p[1] ? "sibling token trades" : "integrity rule") + "</li>";
  }).join("");
  $("asideNote").textContent = D.aside.length + " protocols set aside: " + M.lanes.setAsideIntegrity +
    " fail the integrity rule, " + M.lanes.setAsideFamily + " share a family with a traded token.";

  // --- routing + init ---------------------------------------------------------------------------
  renderBoard();
  applyWhatIf();
  (function route() {
    var h = location.hash || "";
    if (h.indexOf("#detail=") === 0) openDetail(decodeURIComponent(h.slice(8)));
    if (h.indexOf("#filter=watchlist") === 0) { $("fWatch").checked = true; renderBoard(); }
  })();
})();
