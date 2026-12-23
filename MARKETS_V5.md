# Markets 5.0 — AA Advisory

## Installation

Extract the ZIP. Upload the complete root-level runtime files to your existing GitHub repository, replacing the matching filenames. These include the HTML, both Python files and all JS/CSS layers. This package is cumulative with Markets 4.0.

Do **not** delete or replace the existing data directory, archives, audio, GitHub settings or .github/workflows/update.yml. The existing Daily Market News Update workflow already installs yfinance (including pandas), feedparser and google-genai and runs fetch_news.py. No new dependencies or API secrets are required. The optional tests and validation workflow should be uploaded together, preserving paths. GitHub web upload requires extracting the ZIP first; do not upload the ZIP itself.

Once Pages has deployed the files, manually trigger Daily Market News Update. The first successful expanded run should create data/universe.json (official membership cache), data/fundamentals.json (rolling valuation cache), and data/status.json (tiny update manifest). The site works with old snapshots before this run.

## Data coverage

- The pipeline attempts to fetch all 500 Nifty 500 constituents using the exchange archive and Nifty Indices CSV URLs; files must pass complete-count, required-header, series, unique-symbol and hostname validation.
- It attempts Nifty 100, Nifty Midcap 150 and Nifty Smallcap 250 membership as a partition. Cap groups are assigned only if all three lists are complete and exactly partition the Nifty 500 list. Otherwise the same-membership cached classifications are used where available, or they are marked unclassified.
- Existing legacy tracked tickers are retained, even if outside the index, to preserve watchlists and company links. Total requested may therefore exceed 500, and the homepage reports priced Nifty 500 constituents separately.
- In case all constituent endpoints are unavailable, the last validated 500-member cache is retained. On the very first run with no cache, the old universe remains available and the interface explicitly says the full list is unverified. Nifty 500 coverage is not guaranteed until the first successful official download; do not interpret 500 as a verified current count until the UI confirms it.
- Price history is fetched in groups of 35 with four concurrent workers, a rolling time budget and consecutive-failure cutoff. A yfinance group request may still make multiple underlying Yahoo requests; this is not a licensed bulk exchange feed. The broad-market update will retain the previous published snapshot when less than 40% of requested prices are available, or if an established broad snapshot suffers a large coverage drop.
- Stock quotes older than the Nifty/Sensex benchmark quote date are excluded. Figures remain latest available adjusted daily observations, not real-time NSE data.
- One-year adjusted OHLC history derives 52-week high/low when enough observations are available. Only the latest 132 observations are retained per equity to preserve charts and control archive size.
- Fundamentals refresh on a rolling best-effort basis: up to 20 due companies per workflow, seven-day target, with a shorter time budget and failure backoff. New coverage builds gradually. Already cached valuations remain dated. Do not treat missing valuations as zero.
- Group returns are equal-weight average daily changes in available member quotes, not official index performance. News tagging uses company names, word boundaries, aliases and uppercase symbols; it is heuristic and may miss or misclassify an ambiguous reference.
- The two existing scheduled full AI briefings and four lightweight updates are unchanged. The 2-minute poll checks data/status.json first and fetches the expanded data only when its timestamp changes, with legacy fallback.

Constituent information: https://www.niftyindices.com/indices/equity/broad-based-indices/NIFTY-500
Primary CSV: https://nsearchives.nseindia.com/content/indices/ind_nifty500list.csv
Yahoo download API: https://ranaroussi.github.io/yfinance/reference/api/yfinance.download.html

Public source availability, runner rate limits and Yahoo redistribution rights are not guaranteed. yfinance describes Yahoo data access as personal use; before public or commercial distribution, verify appropriate data licences. Feed redistribution terms also remain the site's owner's responsibility. Archive JSON is compact but a much larger universe increases storage; monitor repository and Pages storage, especially because older archives are not deleted automatically.

## Premium UI

The CSS layer adds restrained gradients, lightly illuminated borders, shadow depth, glass navigation, hover and press effects, smoother drawer transitions and route animations. Motion is disabled for users with reduced-motion preferences. Prices continue using directional green and rose. The coverage card displays price coverage, available cap categories, breadth and data quality. Company selectors and the command palette accept full company names.

All Markets 4 features remain: editorial briefing, advisory views, direct regulator RSS, source provenance, archive, weekly review, research, watchlists and audio. No production data included.

## Validation

18 offline Python tests (including simulated 500-stock grouping, cache fallback, quote analytics, and valuation rotation) plus JS syntax, analytics, editorial, Markets 4 and Markets 5 render checks passed. The official CSV download and 500 live Yahoo requests could not be run in this restricted environment, and local full browser rendering was unavailable. First-run validation is required in GitHub Actions. Confirm the actual coverage counts and check the refreshed layout on desktop and mobile.
