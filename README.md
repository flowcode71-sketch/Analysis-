# My Charts
Free dark charting site for crypto, gold and forex. No server, no payment, no API key.

## Publish
1. Create a free account at github.com.
2. New repository, name it `my-charts`, choose **Public**.
3. **Add file > Upload files**, upload every file (not the folder), then **Commit changes**.
4. **Settings > Pages > Deploy from a branch > main, / (root) > Save**.
5. After a few minutes open `https://YOUR-USERNAME.github.io/my-charts/`

## Install
Android/desktop Chrome: menu > Install app (or Add to Home screen). iPhone Safari: Share > Add to Home Screen.

## What works where
- **BTC, ETH:** Binance data, indicators, saved drawings, price alerts, status.
- **Gold (XAUUSD):** Hyperliquid xyz:GOLD perpetual drawn with Lightweight Charts, same indicators, drawings and alerts as crypto. Label: "Gold perpetual, may differ from broker XAUUSD".
- **Forex:** TradingView widget with its own indicators and drawing tools. Widget drawings may not be saved, and site alerts do not apply.
- **Why no Twelve Data key:** its free Basic plan is listed as "internal non-display usage" (twelvedata.com/pricing, checked 27 Nov 2026), so it is not used to draw charts.

## Limits
- Alerts sound only while the page is open and awake. Tap the page once after reloading to enable sound. Phones may pause background pages.
- Crypto trades all week, so "Market closed" does not apply; the widget handles market hours for gold and forex.
- Drawings, favourites and alerts are stored only in your browser.

## Test after publishing
Open each symbol and timeframe; try each chart type, indicator, drawing, alert, search, star and full screen; switch internet off and on.

## Options levels (Part 2, partial)
1. Repo **Settings > Secrets and variables > Actions > New repository secret**: add `ALPACA_API_KEY` and `ALPACA_SECRET_KEY` (from your free Alpaca *paper* account > API keys).
2. **Settings > Actions > General > Workflow permissions > Read and write**.
3. **Actions > Update options levels > Run workflow** (manual button). It also runs weekdays 18:33 Kenya time.
4. Reload the site: BTC shows S/R zones and the gamma flip. If a run fails, old levels stay and nothing is invented.
