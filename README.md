# Badge Budget

Badge Budget helps estimate the Steam Trading Cards needed to craft badges and prepares Steam Market pages for purchases. It does not place orders or buy cards automatically.

## Features

- Scans Steam badge pages and estimates the cost to level badges up to level 5.
- Optionally subtracts cards you already own from the estimate.
- Adds badges to a cart, then prepares a combined Market page for one level or up to level 5.
- Refreshes prices before opening a purchase page and warns about missing listings or incomplete data.
- Detects cards that were not bought in a partial Steam order and prepares a retry using current Market prices.
- Leaves the final review and purchase confirmation to you on Steam.

## Install from GitHub

1. On the GitHub repository page, select **Code** → **Download ZIP**.
2. Extract the ZIP file. Keep the extracted folder structure intact.
3. In Chrome, open `chrome://extensions`.
4. Turn on **Developer mode**.
5. Select **Load unpacked** and choose the extracted project folder containing `manifest.json` (not the ZIP file or the `data` folder).
6. Sign in to Steam, then open a Steam badge page. The extension adds its panel there.

## Using the extension

1. On your Steam badge page, select **Calculate**. Enable **Subtract cards I own** if you want owned cards excluded from the estimate.
2. Add badges to the cart to combine them. Choose **+1 level** or **Up to level 5**, then open the prepared Market page.
3. Review the prices, quantities, and total on Steam. Place and confirm the order yourself.
4. If Steam only completes part of an order, Badge Budget shows the cards that remain. Select the ones to retry and open the prepared page; review and place that order on Steam yourself.

Market prices and availability can change at any time, so always check the final order on Steam before confirming it.
