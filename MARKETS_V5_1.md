# Markets 5.1 — coverage and IPO schedule hotfix

## Installation
Upload/replace these five files at the root of your existing v5 GitHub repository:
- index.html
- fetch_news.py
- market_universe.py
- markets-v5.js
- nifty500_reference.csv (new)

The existing CSS, earlier scripts, workflows and data/ archives stay in place.
The tests directory in this ZIP contains optional updated regression tests.
Commit the changes, then go to Actions → Daily Market News Update → Run workflow
(on main). Wait for completion and the Pages deployment, then refresh the site.

## Stock coverage
The December 23 run fell back to the original 52 symbols because constituent
downloads/validation failed. The patch retains official constituents as first
choice, then a valid cached official universe, then a bundled 500-row historical
reference before reverting to legacy symbols. Legacy stocks remain tracked.
Reference membership is explicitly not verified as current. All price counts
are based on actually available quotes. Failed downloads or Yahoo Finance limits
can still reduce the number of priced stocks.

The reference file is a normalized copy of the constituent CSV in this public
repository at its July 24, 2026 commit (not an independently certified index
effective date):
https://github.com/Sksamarth/STOCKSCAN/blob/17a5fe49dd1e69e95c82f9061ac46ef867a8856d/ind_nifty500list.csv

Official validation and diagnostics were improved. The first expansion can
publish a visibly partial result; an established broad snapshot is protected
against a major coverage regression.

## IPO schedule
Open/Upcoming/Closed are derived from scheduled issue dates. The current view
uses today's IST calendar date; archive views use the snapshot date. The last
scheduled day is shown as Open with a closing-day cutoff caveat. These are
schedule-derived statuses, not exchange confirmation. Seeded IPO terms,
subscription and GMP have not been made live by this fix.

## Testing
21 Python regression tests and both IPO and v5 frontend regression scripts
passed locally. A real full-universe GitHub Actions download was not run here.
