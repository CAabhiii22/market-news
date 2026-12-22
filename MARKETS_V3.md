# Markets 3.0 — AA Advisory

**Understand the markets. Not just follow them.**

Markets 3.0 changes the information hierarchy without removing Markets 2.0's research tools. The default Today page is a daily financial briefing for readers of all experience levels; the technical workspace remains accessible through Research.

## Update the existing project

This upgrade was built against the latest confirmed Markets 2.0 source on the repository's main branch. Extract the archive into the repository root, replacing files with matching names. The package intentionally excludes all generated data and the scheduled data workflow.

Required runtime files:
- `index.html` — complete replacement.
- `markets-v2.js` — complete replacement with navigation/events and editorial story rendering.
- `markets-v2.css` — original, unchanged stylesheet included for convenience.
- `markets-v3.js` — new editorial frontend.
- `markets-v3.css` — new responsive editorial styles.
- `fetch_news.py` — complete replacement, including optional structured editorial fields and market mood components.

Keep `data/` (including audio and archives), `.github/workflows/update.yml`, and the existing repository secret. Upload optional test files and `.github/workflows/validate-markets.yml` for regression checks. No secrets are included. Do not upload the zip itself; extract it first. Keep all six runtime files in the repository root.

## Reading experience

- **Today:** factual big-picture summary from the selected snapshot, market mood, the existing executive brief and audio, three priority stories, domestic/global context, upcoming reported developments, watchlist-related stories, and definitions.
- **Markets:** existing indices, region/timeframe switches, sector cards, and detailed drawers; contextual definitions explain the metrics.
- **Intelligence:** existing searchable, filterable, saveable news, policy, earnings, signals, and follow-through. Cards show reporting and interpretation separately.
- **IPO Watch:** existing filters and IPO details, explicitly identified as seeded reference data, not an automatically updated exchange feed.
- **Calendar:** reported event dates with verification guidance.
- **Archive:** read individual dated snapshots, replay, and load a seven-calendar-day rewind using only available archives. The rewind is not a complete weekly report when coverage is sparse.
- **Research:** the existing chart, screener, heatmap, rotation, correlation, portfolio, history, and alert tools. Full dashboard retains the original layout and saved section-order controls.

The nav supports shareable `?view=today`, `?view=markets`, etc. The project stays dark-first, static, and backend-free.

## Data and AI

The editorial homepage works immediately with old snapshots. Newly generated snapshots add optional `articles[].editorial` fields and `macro_regime.drivers`. The AI request uses the existing Gemini enrichment call with a revised prompt; it does not add an API call. If the key is unavailable, existing rule-based data remains usable. AI explanations are labelled, not silently presented as independently verified facts.

Do not treat co-occurring news as proof of why the market moved. Market moves are recorded quote changes; global assets may have differing trading hours. Mood is the existing heuristic score, and not a forecast or recommendation. Events are reported dates, not confirmed schedules. The IPO tracker remains seeded; alerts evaluate snapshots while open.

After updating, allow the existing scheduled workflow to run or manually dispatch Daily Market News Update. The pipeline and frontend remain backward-compatible; full editorial explanations and driver breakdowns will only appear after a successful refresh.

## Validation

Run locally from the repository root:

```sh
python -m unittest discover -s tests -p 'test_*.py' -v
node --check markets-v2.js
node --check markets-v3.js
node tests/test_analytics.cjs
node tests/test_editorial.cjs
python -m http.server 8765
```

Open `http://localhost:8765`. Browser smoke testing (in another terminal):

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node tests/browser-smoke.cjs
```

The optional validation workflow is intended for pull-request and manual checks. The offline tests and static checks passed in development. The actual browser and live Gemini/Yahoo calls were not available for end-to-end validation in that development environment. Test mobile and desktop layouts, navigation, source links, archived sessions, and the research tools before merging into production.
