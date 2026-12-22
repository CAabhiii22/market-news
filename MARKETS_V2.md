# Markets 2.0 — AA Advisory

This upgrade extends the existing GitHub Pages terminal. It is an additive static frontend with the original HTML, Python update job, archived snapshots and local preferences retained. No paid services or backend are added.

## Research workspace

- **Charts:** 1W, 1M, 3M and (with v2 history) 6M; keyboard/pointer crosshair, return or price view, adjustable range and pan, SMA 20/50, CSV and fullscreen. Use the comparison selector or the existing up-to-four-stock compare list for normalized overlays.
- **Screener:** search, conviction, beta, trend, sector, sentiment and signal filters; sortable table, presets and CSV.
- **Heatmap and sector rotation:** coverage-labelled equal-weight tile view; weekly/monthly excess returns vs Nifty 50, clickable quadrants and archived trails.
- **Correlation:** select matrix cells to inspect date-aligned paired observations, scatter and return overlays; CSV. Legacy 3M stored matrix remains readable.
- **Portfolio:** browser-local quantities and cost basis, marked values, unrealized P/L, exposure/concentration, covered beta, annualized risk and scenario analysis; pair correlations where dated history exists.
- **History:** load up to 30 archive dates, compare two snapshots, replay with speed and stop controls, historical macro regime, descriptive event-outcome tracking.
- **Alerts:** local threshold, absolute daily movement or conviction alerts evaluate new latest snapshots while the page is open; pause/remove controls. These are not push notifications.
- **News:** sentiment/impact/source filters, save/unsave, policy notes, linked tickers, earnings and related sources. Command palette now has actionable results. Layout and theme persist; setup import/export includes new preferences.

## Compatibility and data integrity

- Current v1 JSON remains supported; existing charts use observation order. Legacy overlays are explicitly relative-observation comparisons, not synchronized dates. Date-aligned correlations, 6M history, sector classification, score factor breakdown and dated portfolio risk require the next successful run of the v2 Python pipeline.
- Price series are daily adjusted closes from Yahoo Finance and are not real-time exchange quotes. Matching common session dates does not imply synchronized international market closing times. Missing values are shown as unavailable.
- A standing best-effort equity universe based on the existing ticker map complements the news-driven universe; breadth is for tracked securities only. More symbols can lengthen scheduled runs or encounter source limits.
- The existing twice-daily GitHub Actions cadence is unchanged. The frontend checks for a newer snapshot every two minutes while the latest view is visible. Archive views and replay never trigger alerts.
- Existing seeded IPO tracker remains visible and is clearly described as a dated, non-live reference. No exchange-restricted scraping or unofficial subscription API was added. GMP is unofficial.
- The score retains its prior heuristic base and components, is not a probability or recommendation. The raw contributions are emitted alongside the bounded score.
- Portfolio values exclude fees, taxes and dividends; historical risk is hypothetical at current weights. Scenario P/L is linear beta sensitivity only. Event follow-through is descriptive, not a strategy backtest.
- Audio is offered only for the latest snapshot because the existing file is not separately archived.
- Holdings and settings reside in localStorage; export a setup backup before clearing browser storage. Existing watchlist, compare and saved-links storage keys are preserved.

## Validate locally (no data refresh required)

```sh
python -m unittest discover -s tests -p 'test_*.py' -v
node --check markets-v2.js
node tests/test_analytics.cjs
python -m http.server 8765
```

Open http://127.0.0.1:8765. Browser smoke checks (in a separate terminal):

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node tests/browser-smoke.cjs
```

The PR validation workflow runs the offline calculations and browser smoke test, including a synthetic dated-history fixture used only in tests. The scheduled data writer is unchanged; don't commit synthetic or locally generated test data.

## Deployment

Review the feature branch and PR checks first. Merge only after confirming visuals and behavior, then manually dispatch the existing Daily Market News Update workflow to generate v2 history (or wait for the next scheduled run). The app reads relative paths, so it works behind the planned /markets/ reverse proxy. No Vercel changes are included.
