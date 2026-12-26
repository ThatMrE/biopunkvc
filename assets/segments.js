/* ============================================================
   BIOPUNK — deal level and funding amount segments.
   Pure functions, no DOM. Loaded by index.html before app.js and
   usable from Node (module.exports) for tests and data checks.

   Deal level: where a source sits on the path from a first grant
   or angel check to a seed round. A source can sit on two steps.
   Funding amount: the published check or award size, changed to
   approximate US dollars and put in a band. Rates are rough and
   are used only to choose a band.

   A source can set `level` (text or list) or `amountUsd`
   ([low, high]) in data.js to replace the derived value.
   ============================================================ */
(function (root) {
  "use strict";

  var LEVELS = ["Grant", "Angel", "Accelerator", "Pre-seed", "Seed"];
  var LEVEL_LABEL = {
    "Grant": "Grants & non-dilutive",
    "Angel": "Angel",
    "Accelerator": "Accelerator",
    "Pre-seed": "Pre-seed",
    "Seed": "Seed"
  };
  var LEVEL_HINT = {
    "Grant": "Grants, fellowships, prizes and gap funds that take no equity",
    "Angel": "Individual angels, angel groups, syndicates, crowdfunding and DAOs",
    "Accelerator": "Accelerators, incubators, lab space and venture studios",
    "Pre-seed": "Funds that invest at idea or pre-seed",
    "Seed": "Funds that invest at seed"
  };

  // Bands in US dollars. `hi` is exclusive.
  var BANDS = [
    { key: "lt50k",    label: "Under $50K",   lo: 0,       hi: 50e3 },
    { key: "50k-250k", label: "$50K–$250K",   lo: 50e3,    hi: 250e3 },
    { key: "250k-1m",  label: "$250K–$1M",    lo: 250e3,   hi: 1e6 },
    { key: "1m-5m",    label: "$1M–$5M",      lo: 1e6,     hi: 5e6 },
    { key: "gt5m",     label: "Over $5M",     lo: 5e6,     hi: Infinity },
    { key: "inkind",   label: "In-kind (no cash)" },
    { key: "na",       label: "Amount not published" }
  ];

  // Approximate US dollars for one unit. Used only to choose a band.
  var RATES = {
    "US$": 1, "USD": 1, "$": 1,
    "€": 1.08, "EUR": 1.08, "£": 1.27, "GBP": 1.27, "CHF": 1.13,
    "C$": 0.73, "CA$": 0.73, "CAD": 0.73, "A$": 0.66, "AU$": 0.66, "AUD": 0.66, "NZ$": 0.6, "NZD": 0.6,
    "S$": 0.75, "SGD": 0.75, "HK$": 0.128, "HKD": 0.128, "NT$": 0.031, "TWD": 0.031,
    "R$": 0.18, "BRL": 0.18, "MX$": 0.055, "MXN": 0.055,
    "¥": 0.0067, "JPY": 0.0067, "RMB": 0.14, "CNY": 0.14, "₩": 0.00073, "KRW": 0.00073,
    "₹": 0.012, "INR": 0.012, "Rs": 0.012,
    "SEK": 0.095, "NOK": 0.093, "DKK": 0.145, "PLN": 0.25, "CZK": 0.043,
    "AED": 0.272, "SAR": 0.267, "QAR": 0.275, "₪": 0.27, "ILS": 0.27, "NIS": 0.27,
    "CLP": 0.0011, "COP": 0.00025, "ARS": 0.001, "PEN": 0.27, "UYU": 0.025,
    "ZAR": 0.055, "R": 0.055, "MYR": 0.22, "RM": 0.22, "THB": 0.028, "IDR": 0.000062, "PHP": 0.017, "VND": 0.00004,
    "MUR": 0.022, "RWF": 0.0007, "MAD": 0.1, "FCFA": 0.0017, "XOF": 0.0017, "XAF": 0.0017, "OMR": 2.6, "TRY": 0.024, "TL": 0.024, "NGN": 0.00065, "₦": 0.00065, "KES": 0.0077, "KSh": 0.0077
  };
  var UNITS = {
    "k": 1e3, "thousand": 1e3,
    "m": 1e6, "mn": 1e6, "mm": 1e6, "million": 1e6,
    "b": 1e9, "bn": 1e9, "billion": 1e9,
    "l": 1e5, "lakh": 1e5, "lakhs": 1e5, "cr": 1e7, "crore": 1e7, "crores": 1e7
  };

  // Longest codes first, so "US$" wins over "$" and "R$" over "R".
  var CODES = Object.keys(RATES).sort(function (a, b) { return b.length - a.length; });
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  var CUR = "(?:" + CODES.map(function (c) {
    // Letter codes need a word edge so "R" does not match inside a word.
    return /^[A-Za-z]+$/.test(c) ? "\\b" + escRe(c) + "(?![A-Za-z])" : escRe(c);
  }).join("|") + ")";
  var NUM = "\\d[\\d,]*(?:\\.\\d+)?";
  var UNIT = "(?:\\s?(?:thousand|million|billion|lakhs?|crores?|mn|mm|bn|[Cc][Rr]|[kKmMbBL])s?(?![A-Za-z]))?";
  // CUR num unit, then an optional second half of a range: "–" / "-" / "to" (CUR)? num unit
  var AMOUNT_RE = new RegExp(
    "(" + CUR + ")\\s?(" + NUM + ")(" + UNIT + ")" +
    "(?:\\s?(?:–|—|-|to)\\s?(" + CUR + ")?\\s?(" + NUM + ")(" + UNIT + "))?", "g");

  // A number followed by one of these words is the size of a fund or a budget,
  // not what one company or person can get.
  var NOT_A_CHECK = /^[^;.()]{0,40}?\b(fund(?!ing)|funds|pot|pots|purse|commitment|committed|target|budget|aum|under management|endowment|raised|close[d]?|vehicle|valuation|turnover|revenue|in total|total|approved|invested|per peer review|per review)\b/i;
  // "$4M to 56 grantees", "A$30M across 69 projects": a total shared by many.
  var SHARED_BY_MANY = /^\+?\s*(?:to|across|among|between)\s+(?:about |over |more than |some )?\d/i;
  // "₩18,000/m² per month": a rent, not an award.
  var IS_A_RENT = /^\s?(?:\/|per )\s?(?:m²|m2|sq|bench|desk)/i;
  var BEFORE_NOT_A_CHECK = /\b(fund of|budget of|pot of|pool of funds of|endowment of|turnover (?:under|of|below)|revenue (?:under|of|below)|raised|valued at|valuation of|investor tickets from|tickets from)\s*(?:about|around|over|up to|~)?\s*$/i;
  // A source whose amount is "Varies (...)" gets a band only when the note gives a
  // size for one recipient, not a program total.
  var PER_RECIPIENT = /typical|usually|generally|reported|received|per |each|up to|from |average|median|initial|first|cheque|check|ticket|awards? of|grants? of|range|between|about \S+ per|–/i;
  // Peso amounts are written with a code and a dollar sign: "CLP $15M".
  var PESO_RE = /\b(CLP|COP|ARS|MXN|PEN|UYU)\s?\$/g;

  function unitValue(u) {
    u = (u || "").trim().replace(/([kKmMbBL])s$/, "$1");
    if (!u) return 1;
    if (u === "L") return UNITS.l;                       // lakh is written with a capital L
    return UNITS[u.toLowerCase()] || 1;
  }
  function toNumber(s) { return parseFloat(String(s).replace(/,/g, "")); }

  /** Published amount as [low, high] in approximate US dollars, or null. */
  function amountRange(item) {
    if (item && Array.isArray(item.amountUsd) && item.amountUsd.length === 2) return item.amountUsd.slice();
    var text = String((item && item.amount) || "").replace(PESO_RE, "$1 ");
    if (/^\s*varies/i.test(text) && !PER_RECIPIENT.test(text.replace(/^\s*varies[^(;:,]*/i, ""))) return null;
    var found = [], approx = [], m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(text))) {
      var before = text.slice(0, m.index);
      var rate = RATES[m[1]] || 1;
      var u1 = unitValue(m[3]), a = toNumber(m[2]);
      // "R" is the rand only with a unit or a large number: "R61" is a grant code.
      if (m[1] === "R" && !m[3] && a < 1000) continue;
      var vals = [a * u1 * rate], end = m.index + m[0].length;
      if (m[5] != null) {
        var rate2 = m[4] ? (RATES[m[4]] || rate) : rate;
        var u2 = unitValue(m[6]), b = toNumber(m[5]);
        if (!m[3] && m[6] && a < 1000) { u1 = u2; vals[0] = a * u1 * rate; }   // "$1–5M" means $1M to $5M
        if (!m[4] && !m[6] && m[3] && b < a * u1) {
          // "€3.9M to 8 laureates": the second number is not money. Stop after the first.
          end = m.index + m[0].indexOf(m[3]) + m[3].length;
          AMOUNT_RE.lastIndex = end;
        } else {
          vals.push(b * u2 * rate2);
        }
      }
      var after = text.slice(end);
      if (NOT_A_CHECK.test(after) || SHARED_BY_MANY.test(after) || IS_A_RENT.test(after) || BEFORE_NOT_A_CHECK.test(before)) continue;
      // "₹15L–₹75L (~$18K–$90K)": the bracket already gives the dollar value.
      if (/\(\s*(?:[~≈]|about |approx\.? )\s*$/.test(before)) approx = approx.concat(vals);
      found = found.concat(vals);
    }
    if (approx.length) found = approx;
    found = found.filter(function (v) { return isFinite(v) && v > 0; });
    if (!found.length) return null;
    return [Math.min.apply(null, found), Math.max.apply(null, found)];
  }

  // No figure, and the text describes support in kind: space, a bench, mentoring.
  var INKIND_RE = /\b(in-kind|in kind|no cash|non-cash|equity-free program|free program|lab space|lab bench|lab access|bench space|wet labs?|wet-lab|rent-free|rental|residenc(?:y|ies)|membership|mentoring|golden ticket|co-working|coworking)/i;

  /** Keys of every band the source's published amount reaches. */
  function bandsOf(item) {
    var r = amountRange(item);
    if (!r) {
      var text = String((item && item.amount) || "");
      return [!/^\s*varies/i.test(text) && INKIND_RE.test(text) ? "inkind" : "na"];
    }
    var out = [];
    for (var i = 0; i < BANDS.length; i++) {
      var b = BANDS[i];
      if (b.lo == null) continue;
      if (r[0] < b.hi && r[1] >= b.lo) out.push(b.key);
    }
    return out;
  }

  var ANGEL_TYPES = { "Angel/Syndicate": 1, "Crowdfunding": 1, "DeSci/DAO": 1 };
  var ACCEL_TYPES = { "Accelerator": 1, "Incubator/Lab Space": 1, "Venture Studio": 1 };
  var GRANT_TYPES = { "Government Grant": 1, "Philanthropic Grant": 1, "Fellowship": 1, "Prize/Competition": 1, "University/Gap Fund": 1 };

  function byStage(stage) {
    if (stage === "Seed") return ["Seed"];
    if (stage === "Pre-seed–Seed") return ["Pre-seed", "Seed"];
    return ["Pre-seed"];                                  // Idea, Pre-seed, or not set
  }

  /** Deal levels of a source, in ladder order. Always at least one. */
  function levelsOf(item) {
    if (!item) return [];
    if (item.level) {
      var set = [].concat(item.level).filter(function (l) { return LEVELS.indexOf(l) !== -1; });
      if (set.length) return set;
    }
    var t = item.type, out;
    if (ANGEL_TYPES[t]) out = ["Angel"];
    else if (ACCEL_TYPES[t]) out = ["Accelerator"];
    else if (GRANT_TYPES[t]) {
      if (item.capital === "Non-dilutive") out = ["Grant"];
      else if (item.capital === "Mixed") out = ["Grant"].concat(byStage(item.stage));
      else out = byStage(item.stage);                     // a public or university fund that takes equity
    }
    else out = byStage(item.stage);                       // Pre-seed/Seed VC, Corporate VC, other
    return LEVELS.filter(function (l) { return out.indexOf(l) !== -1; });
  }

  var api = {
    LEVELS: LEVELS, LEVEL_LABEL: LEVEL_LABEL, LEVEL_HINT: LEVEL_HINT, BANDS: BANDS,
    levelsOf: levelsOf, amountRange: amountRange, bandsOf: bandsOf
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CapitalSegments = api;
})(typeof window !== "undefined" ? window : this);
