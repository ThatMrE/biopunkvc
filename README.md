# Biopunk — The Early-Stage Biotech Capital Map

**[biopunkvc.com](https://biopunkvc.com)** is an open, continuously-updated map of the
**earliest financing for biotech founders — in every form**: non-dilutive grants,
accelerators, pre-seed & seed VCs, venture studios, fellowships, angel syndicates,
prizes, and crowdfunding.

Biopunk is a **resource, not a fund.** The investing happens at
[haus.fund](https://haus.fund). The ecosystem hub is
[biopunk.community](https://biopunk.community), and the wider house is
[haus.fund](https://haus.fund).

## What is here

A fast, framework-free static site. Everything is plain HTML, CSS and JS, with no build step.

```
index.html          Landing page + the interactive Capital Map
favicon.svg          Tab icon
assets/styles.css    Styles (dark / neon-green / punk-pink brand)
assets/segments.js   Deal level and funding amount rules (no DOM; also runs in Node)
assets/data.js       THE DATA — the directory of funding sources (edit this to contribute)
assets/app.js        Rendering, search, filtering, sorting, submit-form logic
assets/map-preview.webp  Static Capital Map preview for first paint (PNG fallback beside it)
assets/og.png        Social preview image (Open Graph and Twitter)
netlify.toml         Netlify config (www→apex redirect, headers, no-cache for data.js)
_redirects           www→apex redirect
LICENSE              MIT
```

## The data model

Every funding source in `assets/data.js` is one object:

```js
{
  id:     "indiebio-sosv",              // slug (unique)
  name:   "IndieBio (SOSV)",
  type:   "Accelerator",                // see categories below
  capital:"Mixed",                      // Non-dilutive | Equity | Convertible/SAFE | Mixed
  stage:  "Pre-seed–Seed",              // Idea | Pre-seed | Pre-seed–Seed | Seed
  amount: "$250K–$525K",                // check / grant size (free text)
  geo:    "US (SF, NY)",                // who can apply (free text)
  region: "North America",              // Global | North America | Europe | Asia-Pacific | Latin America | Middle East | Africa
  focus:  "All biotech / deep-tech bio",
  url:    "https://indiebio.co",
  hq:     "San Francisco / New York (SOSV)",
  blurb:  "One sentence on what/whom they fund at the earliest stage.",
  call:   "Rolling",                    // Rolling | Cohorts | Recurring | Closed
  sector: "Therapeutics"                // theme, see the sector list below
}
```

**Categories (`type`):** Accelerator · Incubator/Lab Space · Pre-seed/Seed VC · Corporate VC ·
Venture Studio · University/Gap Fund · Government Grant · Philanthropic Grant · Fellowship ·
Angel/Syndicate · Prize/Competition · Crowdfunding · DeSci/DAO.

**Region (`region`):** one of seven values. Use `Global` when the source accepts applicants
from more than one region. The free-text `geo` field holds the detail, for example
`US (Massachusetts)`.

**Sectors (`sector`):** Therapeutics · Oncology & Immunology · Neuroscience · Rare & Genetic
Disease · Longevity & Aging · Global & Infectious Health · Biosecurity & Biodefense · Diagnostics &
Devices · Genomics ·
Platforms & Tools · Digital & Data / TechBio · Synbio & Biomanufacturing · Agtech & Food ·
Climate & Industrial Bio · Cross-cutting / All Biotech · General (any field). Use
`General (any field)` for a funder that is not bio-specific but takes biotech and science
founders, for example a general accelerator or a builder fellowship. Sector is a soft theme tag that comes
from each entry's focus text, so you can slice the map by area. A source has one main
`sector`. The optional `sectors` array adds more, for example
`sectors: ["Biosecurity & Biodefense"]` on a general fund that also backs biodefense
companies; the source then shows under each of those sector filters. Category and Sector are
separate axes: a "Pre-seed/Seed VC" can also be "Agtech & Food". The filter bar keeps
Category and Sector visible and puts region, capital, stage, status and sort behind a
"More filters" disclosure. Active filters appear as removable pills. The grid shows 60 cards
at a time and a "Show more" button loads the next 60.

**Deal level and funding amount:** the map has two more filters that come from the fields
above, so an entry needs no new field. `assets/segments.js` holds the rules.

- *Deal level* is a row of buttons: Grants & non-dilutive · Angel · Accelerator · Pre-seed ·
  Seed. Angel/Syndicate, Crowdfunding and DeSci/DAO are "Angel". Accelerator,
  Incubator/Lab Space and Venture Studio are "Accelerator". Grant categories with
  `Non-dilutive` capital are "Grants". Each fund goes to "Pre-seed", "Seed" or both, from its
  `stage`.
- *Funding amount* reads the `amount` text, changes it to approximate US dollars and puts
  the entry in each band that its range reaches: Under $50K · $50K–$250K · $250K–$1M ·
  $1M–$5M · Over $5M. An entry with no published figure goes to "In-kind (no cash)" or
  "Amount not published". Write `amount` as a figure for one recipient, for example
  `$250K–$1M` or `Up to €50K`. The reader ignores fund sizes and program totals.
- To correct a derived value, add `level: "Seed"` (or a list) or `amountUsd: [250000, 1000000]`
  to the entry.

**Application status (`call`):** `Rolling` (apply anytime) · `Cohorts` (batch intake) ·
`Recurring` (cyclical call/RFA) · `Closed` (dormant). Each card shows this state and the
filter bar accepts it, so a founder can find what is **open to apply to** right now. Live
deadlines shift, so `call` holds these durable states rather than hard dates. Always
follow the source's link for the current window.

The page paints the hero, filters and a static preview first. `assets/app.js` then
loads `assets/data.js` and fills the counts, filters and cards. One new entry still
updates everything.

## Contribute a funding source

Two ways, both welcome:

1. **On the site** — use the *"Add a funding source"* form on
   [biopunkvc.com](https://biopunkvc.com). Submissions go to Netlify Forms. We review
   them before they reach the map.
2. **Open a PR** — add or correct an object in `assets/data.js`, keeping it valid JS.
   Keep `blurb` to one honest sentence and prefer real, verifiable amounts (approximate
   ranges are fine; use `"Varies"` when unknown). Add `(reported)` when the figure comes
   from a third party and `(example)` when it is one named deal or award. Write American
   English (`program`, `check`, `center`); keep the spelling of proper names.
   After you change a file in `assets/`, run
   `python3 .github/checks/check_asset_version.py --write`. It updates the version on the
   asset links in `index.html`. A check on the PR fails if the version is not current.

## Run locally

No dependencies:

```bash
python3 -m http.server 8099    # then open http://127.0.0.1:8099
```

## Deploy

Push to `main`. Netlify serves the repo root verbatim. The CDN in front of the site keeps
`/assets` files for some hours, so `index.html` loads each asset with a version
(`?v=...`) that is a hash of the asset files. A new deploy has a new version, and
visitors get the new files at once. `DEPLOYMENT.md` covers the domain, the caching
rules and the form setup.

## License

[MIT](LICENSE). Copyright 2026 Elliot Roth.

---
&copy; 2026 Biopunk · Building the map of the earliest capital for biotech.
