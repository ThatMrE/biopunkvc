/* ============================================================
   BIOPUNK — The Early-Stage Biotech Capital Map
   Vanilla JS: render + search + filter + sort + submit.
   Data lives in assets/data.js (window.CAPITAL_MAP).
   Deal level and funding amount bands come from assets/segments.js.
   ============================================================ */
(function () {
  "use strict";

  var MAP = { sources: [], updated: "" };
  var SOURCES = [];
  var dataReady = false;

  var TYPES = [
    "Accelerator", "Incubator/Lab Space", "Pre-seed/Seed VC", "Corporate VC", "Venture Studio",
    "University/Gap Fund", "Government Grant", "Philanthropic Grant", "Fellowship",
    "Angel/Syndicate", "Prize/Competition", "Crowdfunding", "DeSci/DAO"
  ];
  var REGIONS = [
    "Global", "North America", "Europe", "Asia-Pacific", "Latin America",
    "Middle East", "Africa"
  ];
  var PAGE = 60; // cards rendered per "Show more" step
  var SECTORS = [
    "Therapeutics", "Oncology & Immunology", "Neuroscience", "Rare & Genetic Disease",
    "Longevity & Aging", "Global & Infectious Health", "Biosecurity & Biodefense",
    "Diagnostics & Devices",
    "Genomics", "Platforms & Tools", "Digital & Data / TechBio",
    "Synbio & Biomanufacturing", "Agtech & Food", "Climate & Industrial Bio",
    "Cross-cutting / All Biotech", "General (any field)"
  ];
  var CAPITALS = ["Non-dilutive", "Equity", "Convertible/SAFE", "Mixed"];
  var STAGES = ["Idea", "Pre-seed", "Pre-seed–Seed", "Seed"];
  var STAGE_RANK = { "Idea": 0, "Pre-seed": 1, "Pre-seed–Seed": 2, "Seed": 3 };
  var CALLS = ["Rolling", "Cohorts", "Recurring", "Closed"];

  // Deal level and funding amount come from assets/segments.js.
  var SEG = window.CapitalSegments || null;
  var LEVELS = SEG ? SEG.LEVELS : [];
  var BANDS = SEG ? SEG.BANDS : [];
  var BAND_LABEL = {};
  BANDS.forEach(function (b) { BAND_LABEL[b.key] = b.label; });

  function annotateSources() {
    SOURCES.forEach(function (s) {
      s._levels = SEG ? SEG.levelsOf(s) : [];
      s._bands = SEG ? SEG.bandsOf(s) : [];
      s._range = SEG ? SEG.amountRange(s) : null;
    });
  }

  // ---- State ----
  var state = { q: "", type: "", sector: "", region: "", capital: "", stage: "", call: "", level: "", band: "", openOnly: false, sort: "type" };
  var shown = PAGE;
  // which state keys are "advanced" (live in the collapsible panel)
  var ADVANCED = ["region", "capital", "stage", "call", "openOnly"];

  // ---- Helpers ----
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function callLabel(c) {
    if (c === "Rolling") return "Rolling · apply anytime";
    if (c === "Cohorts") return "Cohorts · batch intake";
    if (c === "Recurring") return "Recurring call";
    if (c === "Closed") return "Not currently open";
    return c;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

  // A source has one main sector and can list more in the optional "sectors" field.
  function inSector(item, sector) {
    return item.sector === sector || (!!item.sectors && item.sectors.indexOf(sector) !== -1);
  }

  function count(field, value) {
    var n = 0;
    for (var i = 0; i < SOURCES.length; i++) {
      if (field === "sector" ? inSector(SOURCES[i], value) : SOURCES[i][field] === value) n++;
    }
    return n;
  }

  function matches(item) {
    if (state.level && item._levels.indexOf(state.level) === -1) return false;
    if (state.band && item._bands.indexOf(state.band) === -1) return false;
    if (state.type && item.type !== state.type) return false;
    if (state.sector && !inSector(item, state.sector)) return false;
    if (state.region && item.region !== state.region) return false;
    if (state.capital && item.capital !== state.capital) return false;
    if (state.stage && item.stage !== state.stage) return false;
    if (state.call && item.call !== state.call) return false;
    if (state.openOnly && item.call === "Closed") return false;
    if (state.q) {
      var hay = (item.name + " " + item.focus + " " + item.sector + " " + (item.sectors || []).join(" ") + " " + item.geo + " " + (item.region || "") + " " +
                 item.hq + " " + item.blurb + " " + item.type + " " + item.capital + " " + item.stage + " " +
                 item._levels.join(" ") + " " + (item.amount || "")).toLowerCase();
      var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < terms.length; i++) { if (hay.indexOf(terms[i]) === -1) return false; }
    }
    return true;
  }

  function sortItems(a, b) {
    if (state.sort === "az") return a.name.localeCompare(b.name);
    if (state.sort === "stage") {
      var d = (STAGE_RANK[a.stage] || 9) - (STAGE_RANK[b.stage] || 9);
      return d !== 0 ? d : a.name.localeCompare(b.name);
    }
    if (state.sort === "level") {
      var la = LEVELS.indexOf(a._levels[0]), lb = LEVELS.indexOf(b._levels[0]);
      return la !== lb ? la - lb : a.name.localeCompare(b.name);
    }
    if (state.sort === "amount-up" || state.sort === "amount-down") {
      // Sources with no published amount go last in both directions.
      if (!a._range || !b._range) return a._range ? -1 : b._range ? 1 : a.name.localeCompare(b.name);
      var da = state.sort === "amount-up" ? a._range[0] - b._range[0] : b._range[1] - a._range[1];
      return da !== 0 ? da : a.name.localeCompare(b.name);
    }
    if (state.sort === "sector") {
      var sa = SECTORS.indexOf(a.sector), sb = SECTORS.indexOf(b.sector);
      if (sa === -1) sa = 99; if (sb === -1) sb = 99;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name);
    }
    var ta = TYPES.indexOf(a.type), tb = TYPES.indexOf(b.type);
    if (ta === -1) ta = 99; if (tb === -1) tb = 99;
    if (ta !== tb) return ta - tb;
    return a.name.localeCompare(b.name);
  }

  // ---- Rendering ----
  var gridEl, countEl;

  function cardHTML(item) {
    var host = item.url ? '<a class="ext" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer" aria-label="Visit ' + esc(item.name) + '">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/></svg></a>' : '';
    var nameInner = item.url
      ? '<a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">' + esc(item.name) + '</a>'
      : esc(item.name);
    var meta = [];
    if (item.amount) meta.push('<span class="card-amount">' + esc(item.amount) + '</span>');
    if (item._levels.length) meta.push('<span><b>Level</b> ' + esc(item._levels.join(" · ")) + '</span>');
    if (item.stage)  meta.push('<span><b>Stage</b> ' + esc(item.stage) + '</span>');
    if (item.geo)    meta.push('<span><b>Where</b> ' + esc(item.geo) + '</span>');
    if (item.sector) meta.push('<span><b>Sector</b> ' + esc([item.sector].concat(item.sectors || []).join(" · ")) + '</span>');

    return '' +
      '<article class="card" data-type="' + esc(item.type) + '">' +
        '<div class="card-top">' +
          '<div class="card-name">' + nameInner + '</div>' + host +
        '</div>' +
        '<div class="badges">' +
          '<span class="badge badge-type" data-type="' + esc(item.type) + '">' + esc(item.type) + '</span>' +
          '<span class="badge badge-cap">' + esc(item.capital) + '</span>' +
          (item.call ? '<span class="badge badge-call" data-call="' + esc(item.call) + '" title="Application status">' + esc(callLabel(item.call)) + '</span>' : '') +
        '</div>' +
        '<p class="card-blurb">' + esc(item.blurb) + '</p>' +
        '<div class="card-meta">' + meta.join("") + '</div>' +
      '</article>';
  }

  // ---- Active-filter pills ----
  var PILL_DEFS = [
    { key: "q",        label: "Search",   get: function () { return state.q ? '“' + state.q + '”' : ""; }, clear: function () { state.q = ""; var s = $("#search"); if (s) s.value = ""; } },
    { key: "level",    label: "Level",    get: function () { return state.level ? SEG.LEVEL_LABEL[state.level] : ""; }, clear: function () { state.level = ""; } },
    { key: "band",     label: "Amount",   get: function () { return state.band ? BAND_LABEL[state.band] : ""; }, clear: function () { state.band = ""; sync("#f-band"); } },
    { key: "type",     label: "Category", get: function () { return state.type; },    clear: function () { state.type = ""; sync("#f-type"); } },
    { key: "sector",   label: "Sector",   get: function () { return state.sector; },  clear: function () { state.sector = ""; sync("#f-sector"); } },
    { key: "region",   label: "Region",   get: function () { return state.region; },  clear: function () { state.region = ""; sync("#f-region"); } },
    { key: "capital",  label: "Capital",  get: function () { return state.capital; }, clear: function () { state.capital = ""; sync("#f-capital"); } },
    { key: "stage",    label: "Stage",    get: function () { return state.stage; },   clear: function () { state.stage = ""; sync("#f-stage"); } },
    { key: "call",     label: "Status",   get: function () { return state.call; },    clear: function () { state.call = ""; sync("#f-status"); } },
    { key: "openOnly", label: "",         get: function () { return state.openOnly ? "Accepting now" : ""; }, clear: function () { state.openOnly = false; var o = $("#open-only"); if (o) o.checked = false; } }
  ];
  function sync(sel) { var e = $(sel); if (e) e.value = state[e.dataset.field]; }

  function renderPills() {
    var wrap = $("#active-pills");
    if (!wrap) return;
    wrap.innerHTML = "";
    var any = false;
    PILL_DEFS.forEach(function (d) {
      var val = d.get();
      if (!val) return;
      any = true;
      var pill = el("button", "pill");
      pill.type = "button";
      pill.innerHTML = (d.label ? '<span class="pk">' + esc(d.label) + '</span> ' : "") + esc(val) + ' <span class="x" aria-hidden="true">×</span>';
      pill.setAttribute("aria-label", "Remove filter " + (d.label ? d.label + " " : "") + val);
      pill.addEventListener("click", function () { d.clear(); update(); });
      wrap.appendChild(pill);
    });
    wrap.classList.toggle("hidden", !any);
    // advanced-filter count on the "More filters" button
    var adv = ADVANCED.filter(function (k) { return state[k]; }).length;
    var badge = $("#more-count");
    if (badge) { badge.textContent = adv ? adv : ""; badge.classList.toggle("hidden", !adv); }
  }

  function render() {
    if (!dataReady) return;
    var list = SOURCES.filter(matches).sort(sortItems);
    countEl.innerHTML = '<b>' + list.length + '</b> of ' + SOURCES.length + ' sources';
    var rnd = $("#random"); if (rnd) rnd.disabled = !list.length;
    if (!list.length) {
      gridEl.innerHTML = '<div class="empty"><h3>No matches</h3><p>Try clearing a filter or broadening your search.</p></div>';
      return;
    }
    // Render in pages: a thousand cards at once makes every keystroke slow.
    var html = list.slice(0, shown).map(cardHTML).join("");
    var left = list.length - shown;
    if (left > 0) {
      html += '<div class="more-wrap"><button type="button" class="show-more" id="show-more">Show ' +
        Math.min(PAGE, left) + ' more <span class="show-more-left">' + left + ' not shown</span></button></div>';
    }
    gridEl.innerHTML = html;
    var btn = $("#show-more");
    if (btn) btn.addEventListener("click", function () { shown += PAGE; render(); });
  }

  // ---- Random source ----
  // Shows one source, picked at random from the current results, above the grid.
  var lastPick = null;
  function closeRandom() {
    var box = $("#random-pick");
    if (box) { box.classList.add("hidden"); box.innerHTML = ""; }
  }
  function showRandom() {
    if (!dataReady) return;
    var box = $("#random-pick");
    if (!box) return;
    var list = SOURCES.filter(matches);
    if (!list.length) { closeRandom(); return; }
    var pick = list[Math.floor(Math.random() * list.length)];
    // Do not show the same source two times in a row when there is a choice.
    for (var tries = 0; tries < 5 && list.length > 1 && pick === lastPick; tries++) {
      pick = list[Math.floor(Math.random() * list.length)];
    }
    lastPick = pick;
    box.innerHTML =
      '<div class="random-head">' +
        '<span class="random-title">Random pick <span class="random-of">1 of ' + list.length +
          (list.length === SOURCES.length ? '' : ' matching') + ' sources</span></span>' +
        '<span class="random-actions">' +
          '<button type="button" class="random-again" id="random-again">Roll again</button>' +
          '<button type="button" class="random-close" id="random-close" aria-label="Close random pick">×</button>' +
        '</span>' +
      '</div>' + cardHTML(pick);
    box.classList.remove("hidden");
    $("#random-again").addEventListener("click", function () { showRandom(); var b = $("#random-again"); if (b) b.focus(); });
    $("#random-close").addEventListener("click", function () { closeRandom(); var b = $("#random"); if (b) b.focus(); });
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (box.scrollIntoView) box.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }

  // A filter change starts again from the first page. "Show more" does not.
  function update() {
    if (!dataReady) return;
    shown = PAGE; closeRandom(); renderLevels(); renderPills(); render();
  }

  // ---- Deal-level chips ----
  function renderLevels() {
    var chips = document.querySelectorAll("#level-chips .chip");
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute("aria-pressed", String(chips[i].dataset.level === state.level));
    }
  }
  function buildLevels() {
    var wrap = $("#level-chips");
    if (!wrap || !SEG) return;
    var defs = [{ key: "", label: "All", n: SOURCES.length, hint: "Every source" }].concat(LEVELS.map(function (l) {
      var n = 0;
      for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i]._levels.indexOf(l) !== -1) n++;
      return { key: l, label: SEG.LEVEL_LABEL[l], n: n, hint: SEG.LEVEL_HINT[l] };
    }));
    defs.forEach(function (d) {
      var b = el("button", "chip");
      b.type = "button";
      b.dataset.level = d.key;
      b.title = d.hint;
      b.innerHTML = esc(d.label) + ' <span class="cnt">' + d.n + '</span>';
      b.addEventListener("click", function () { state.level = d.key; update(); });
      wrap.appendChild(b);
    });
  }
  function buildBands() {
    var sel = $("#f-band");
    if (!sel || !SEG) return;
    sel.dataset.field = "band";
    var html = '<option value="">Any amount</option>';
    BANDS.forEach(function (b) {
      var n = 0;
      for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i]._bands.indexOf(b.key) !== -1) n++;
      if (n) html += '<option value="' + esc(b.key) + '">' + esc(b.label) + ' (' + n + ')</option>';
    });
    sel.innerHTML = html;
    sel.addEventListener("change", function () { state.band = sel.value; update(); });
  }

  // ---- Selects ----
  function fillSelect(sel, values, allLabel, labelFn) {
    if (!sel) return;
    var field = sel.dataset.field;
    var html = '<option value="">' + allLabel + '</option>';
    values.forEach(function (v) {
      var c = count(field, v);
      if (c > 0) html += '<option value="' + esc(v) + '">' + esc(labelFn ? labelFn(v) : v) + ' (' + c + ')</option>';
    });
    sel.innerHTML = html;
  }

  function clearAll() {
    if (!dataReady) return;
    state = { q: "", type: "", sector: "", region: "", capital: "", stage: "", call: "", level: "", band: "", openOnly: false, sort: state.sort };
    ["#search"].forEach(function (s) { var e = $(s); if (e) e.value = ""; });
    ["#f-type", "#f-sector", "#f-region", "#f-capital", "#f-stage", "#f-status", "#f-band"].forEach(sync);
    var oo = $("#open-only"); if (oo) oo.checked = false;
    update();
  }

  // ---- Submit form (Netlify Forms) ----
  function wireForm() {
    var form = $("#submit-form");
    if (!form) return;
    var typeSel = $("#form-type");
    if (typeSel) {
      TYPES.forEach(function (t) { var o = el("option"); o.value = t; o.textContent = t; typeSel.appendChild(o); });
      var other = el("option"); other.value = "Other"; other.textContent = "Other / not sure"; typeSel.appendChild(other);
    }
    var statusEl = $("#form-status");
    form.addEventListener("submit", function (e) {
      var bot = form.querySelector('input[name="bot-field"]');
      if (bot && bot.value) { e.preventDefault(); return; }
      e.preventDefault();
      var data = new FormData(form);
      var body = new URLSearchParams();
      data.forEach(function (v, k) { body.append(k, v); });
      statusEl.textContent = "Submitting…"; statusEl.className = "form-status";
      fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() })
        .then(function (r) {
          if (!r.ok) throw new Error("net");
          statusEl.textContent = "Thank you — your submission was received. We review additions before they go live.";
          statusEl.className = "form-status ok"; form.reset();
        })
        .catch(function () {
          statusEl.innerHTML = 'Submission failed. Please email <a href="mailto:er.creates@gmail.com">er.creates@gmail.com</a> or open a GitHub issue.';
          statusEl.className = "form-status err";
        });
    });
  }

  // ---- Reveal on scroll ----
  function wireReveal() {
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach(function (n) { n.classList.add("visible"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("visible"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -60px 0px" });
    document.querySelectorAll(".reveal").forEach(function (n) { io.observe(n); });
  }

  function setControlsEnabled(on) {
    ["#search", "#f-type", "#f-sector", "#f-band", "#f-region", "#f-capital", "#f-stage", "#f-status", "#f-sort", "#open-only", "#clear", "#random"].forEach(function (sel) {
      var node = $(sel);
      if (node) node.disabled = !on;
    });
  }

  function dataScriptSrc() {
    var preload = document.querySelector('link[rel="preload"][as="script"][href*="data.js"]');
    return preload ? preload.getAttribute("href") : "/assets/data.js";
  }

  function loadDataset() {
    if (window.CAPITAL_MAP && Array.isArray(window.CAPITAL_MAP.sources)) {
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector("script[data-capital-map]");
      if (existing) {
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", function () { reject(new Error("data")); });
        return;
      }
      var script = document.createElement("script");
      script.src = dataScriptSrc();
      script.async = true;
      script.dataset.capitalMap = "1";
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error("data")); };
      document.head.appendChild(script);
    });
  }

  function showLoadError() {
    if (gridEl) {
      gridEl.setAttribute("aria-busy", "false");
      gridEl.innerHTML = '<div class="empty"><h3>Could not load the map</h3><p>Refresh the page to try again.</p></div>';
    }
    if (countEl) countEl.textContent = "Could not load funding sources";
  }

  function hydrateMap() {
    MAP = window.CAPITAL_MAP || { sources: [], updated: "" };
    SOURCES = Array.isArray(MAP.sources) ? MAP.sources.slice() : [];
    annotateSources();
    dataReady = true;

    var upd = $("#updated-date"); if (upd && MAP.updated) upd.textContent = MAP.updated;
    var total = $("#stat-total"); if (total) total.textContent = SOURCES.length;
    var nd = $("#stat-nondil"); if (nd) nd.textContent = SOURCES.filter(function (s) { return s.capital === "Non-dilutive"; }).length;
    var typesCount = $("#stat-types"); if (typesCount) typesCount.textContent = new Set(SOURCES.map(function (s) { return s.type; })).size;

    var typeSel = $("#f-type");     if (typeSel) { typeSel.dataset.field = "type";    fillSelect(typeSel, TYPES, "All categories"); }
    var secSel  = $("#f-sector");   if (secSel)  { secSel.dataset.field = "sector";   fillSelect(secSel, SECTORS, "All sectors"); }
    var regSel  = $("#f-region");   if (regSel)  { regSel.dataset.field = "region";   fillSelect(regSel, REGIONS, "Any region"); }
    var capSel  = $("#f-capital");  if (capSel)  { capSel.dataset.field = "capital";  fillSelect(capSel, CAPITALS, "Any capital type"); }
    var stgSel  = $("#f-stage");    if (stgSel)  { stgSel.dataset.field = "stage";    fillSelect(stgSel, STAGES, "Any stage"); }
    var calSel  = $("#f-status");   if (calSel)  { calSel.dataset.field = "call";     fillSelect(calSel, CALLS, "Any status", callLabel); }

    buildLevels();
    buildBands();

    var s = $("#search");
    if (s) s.placeholder = "Search " + SOURCES.length + " sources — name, focus, geography…";

    if (gridEl) gridEl.setAttribute("aria-busy", "false");
    setControlsEnabled(true);
    update();
  }

  function afterFirstPaint(fn) {
    if (window.requestAnimationFrame) {
      requestAnimationFrame(function () { requestAnimationFrame(fn); });
    } else {
      setTimeout(fn, 0);
    }
  }

  // ---- Boot ----
  function boot() {
    gridEl = $("#grid");
    countEl = $("#result-count");

    var typeSel = $("#f-type");
    var secSel  = $("#f-sector");
    var regSel  = $("#f-region");
    var capSel  = $("#f-capital");
    var stgSel  = $("#f-stage");
    var calSel  = $("#f-status");

    var s = $("#search");
    if (s) {
      var t = null;
      s.addEventListener("input", function () {
        clearTimeout(t);
        t = setTimeout(function () { state.q = s.value.trim(); update(); }, 120);
      });
    }
    if (typeSel) typeSel.addEventListener("change", function () { state.type = typeSel.value; update(); });
    if (secSel)  secSel.addEventListener("change", function () { state.sector = secSel.value; update(); });
    if (regSel)  regSel.addEventListener("change", function () { state.region = regSel.value; update(); });
    if (capSel)  capSel.addEventListener("change", function () { state.capital = capSel.value; update(); });
    if (stgSel)  stgSel.addEventListener("change", function () { state.stage = stgSel.value; update(); });
    if (calSel)  calSel.addEventListener("change", function () { state.call = calSel.value; update(); });
    var sortSel = $("#f-sort"); if (sortSel) sortSel.addEventListener("change", function () { if (!dataReady) return; state.sort = sortSel.value; shown = PAGE; render(); });
    var openOnly = $("#open-only"); if (openOnly) openOnly.addEventListener("change", function () { state.openOnly = openOnly.checked; update(); });
    var clr = $("#clear"); if (clr) clr.addEventListener("click", clearAll);
    var rndBtn = $("#random"); if (rndBtn) rndBtn.addEventListener("click", showRandom);

    // More-filters disclosure
    var moreBtn = $("#more-toggle"), morePanel = $("#more-panel");
    if (moreBtn && morePanel) {
      moreBtn.addEventListener("click", function () {
        var open = morePanel.hasAttribute("hidden");
        if (open) morePanel.removeAttribute("hidden"); else morePanel.setAttribute("hidden", "");
        moreBtn.setAttribute("aria-expanded", String(open));
      });
    }

    wireForm();
    wireReveal();
    var y = document.getElementById("year"); if (y) y.textContent = "2026";

    afterFirstPaint(function () {
      loadDataset().then(hydrateMap).catch(showLoadError);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
