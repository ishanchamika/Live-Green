# Live Green Agri Solutions

Open H:\flower-shop in VS Code. Run npm start and visit http://localhost:4200.
On a fresh checkout run npm ci first. Keep the same browser profile and port for repeat visits.

## First walkthrough

1. From Home, open Stock and select Add item.
2. Enter Clay pot, Pots and grow bags, 6 inch, PT001 and 450. Save and reload.
3. Search for pt001. Try saving another size with that code to see the duplicate check.

Each size is a separate sellable item. The catalog stores selling prices in hundredths of a rupee. Opening quantities are whole units. Edit replaces the count on hand and keeps the code fixed. Older items without a count show Quantity not set. These counts have no associated purchase costs or batch history. Purchase and Reports are navigation previews.

## How a save works

The project uses feature folders with ports and adapters. Start in src/app/features/stock.

| File | Responsibility |
| --- | --- |
| stock.page.html and stock.page.ts | Form, search, loading and feedback |
| application/catalog.service.ts | Coordinate saving and publish state after storage succeeds |
| domain/item.ts | Validate input, normalize codes and convert prices to integer cents |
| application/catalog.repository.ts | Define what storage must do |
| data/browser-catalog.ts | Implement storage with IndexedDB for browser development |
| data/sqlite-catalog.ts | Implement storage with parameterized SQLite statements on device |

src/app/app.routes.ts chooses the adapter and shares one catalog between Home and Stock.
src/app/shell holds navigation and planned screens. src/shop.scss contains shared visual styles.
src/app/core/database opens the native database and defines the initial schema.

Keep domain functions free of Angular and database calls. Pages call services. Services depend on repository contracts. Only adapters know storage details.

## Extending the project

- To change code rules, edit domain/item.ts and its spec.
- To add a persisted field, update the model, form, both adapters and tests. For existing installations add a versioned migration before changing queries. CREATE TABLE IF NOT EXISTS alone cannot upgrade a table.
- For Purchase, add features/purchase and replace its preview route. Reuse one database connection across native repositories. Save purchases and batches in one transaction. Keep item codes stable once referenced.
- For Sell, allocate batches oldest first and save the bill and stock deductions together. Capture prices and costs at sale time.

## Checks

Run npm run build, npm run test:unit and npm run lint.
For npm run test:e2e install Chromium with npx playwright install chromium or set $env:PLAYWRIGHT_CHANNEL='chrome' in PowerShell to use installed Chrome.

## Storage limits

Browser and Android WebView test builds each use their own IndexedDB storage. The Capacitor adapter uses SQLite. Manual backup transfers saved data between installations. There is no automatic sync.

## Dashboard

Home is the default route. See src/app/features/home for the overview and shell for tab navigation. Category counts represent catalog entries, not units on hand. Sales and inventory alerts require future transaction data. Authentication is not implemented.

## Product options

More → Categories, sizes & types manages two shared lists. Existing catalog values are included on first load. Sizes are optional. Renames update linked products in one transaction. Only unused entries can be deleted. Browser storage uses IndexedDB version 3. SQLite adds the catalog_options table on open.

## Windows Android phone testing

Run these commands in the project root. Android Studio is optional. The lightweight test apps use WebView and IndexedDB. They do not exercise Capacitor plugins or SQLite.

1. Enable Developer options and USB debugging on the Android phone. Connect one phone by USB and approve this PC on the phone. Run adb devices and look for device beside the serial number.
2. Run npm run phone:live for Live Green Live. Keep this terminal open and save changes in VS Code. The USB tunnel connects the phone to the local Angular server on port 8123. Ctrl+C stops the session. Reconnect and rerun if unplugged. No separate ionic serve is required.
3. Run npm run phone:install to rebuild and update Live Green Test over USB. This version runs offline. To build without connecting a phone, use npm run phone:apk and copy mobile-build/Live-Green-Test.apk to your phone.

Live Green Live has separate data. Keep the original Live Green Test installed to preserve its records. Back up important data separately. Never uninstall to fix a signature mismatch. Keep the original local test key at %USERPROFILE%\.android\live-green-preview.jks out of Git. These test keys are unsuitable for production.

The build script uses Android SDK 35, Build Tools 35.0.0, platform-tools and JDK 17. Set LIVE_GREEN_JDK to override the JDK location. Native Java and manifest changes require restarting the command. Disable USB debugging when finished.


## Cash sales

Sell → add one or more products → View cart → enter cash or choose Exact → Complete sale → review the bill → Confirm sale. Back to cart keeps your entries without recording payment or changing stock.
A bill can have no discount, a fixed rupee discount or a percentage with two decimal places. Percentage discounts round to the nearest cent once on the subtotal. Customer details are optional, kept locally on that bill and visible on its receipt. Past bills reopens completed sales.

features/sell/domain/sale.ts calculates money in integer cents and validates stock. The shared catalog repository commits stock and sales together. IndexedDB stores bills in sales and SQLite stores sales with a JSON lines column. Each line records the item code, name, variant, category, quantity, selling price, buying price when known and stock before and after. Receipts omit cost prices. The bill stores the discount method, entered value, amount deducted in cents, totals, cash received, change, local business date and UTC timestamp.

The open cart is held in memory. Completed bills are local to the device. This version has no returns, bill reversal, or PDF export. Use sample data during testing.


## Manual backup and recovery

Install Live Green Test as an update. Do not uninstall it first. Open More → Backup and restore. Use Back up, enter and repeat a unique password of at least 10 characters, then Prepare backup. Choose a new destination. Keep a verified .livegreen file off your phone and store the password separately. There is no password reset. If Drive is unavailable in the system picker, save locally and copy the file to a laptop or upload it manually. Check that a remote upload has finished.

Before resetting your phone, open the off-device copy via Restore → Choose .livegreen file → Check backup. Verify the date and counts. Cancel here to leave records unchanged. For a full recovery choose Save safety copy. It uses the same password as the incoming file. Only after the write is verified, type restore and select Replace all records. This overwrites current data and reloads the app. Close other tabs and finish open carts first.

Format version 1 uses AES-256-GCM with a fresh salt and nonce, and PBKDF2-SHA256 with 600000 iterations. The limit is 64 MiB. Includes saved catalog, product pictures, category and size lists, and cash bills with their line items. There are no stored preferences in this version. Browser export requires a secure context and the File System Access save picker. The Android test apps use the system document picker. SQLite restore uses an explicit transaction and IndexedDB restores all three stores in one transaction.

## Expenses and daily cash

Open More → Expenses. Select Set opening cash to enter the money in the drawer before sales begin. Each local calendar day starts at zero unless you set an opening figure. There is no automatic carryover. To correct an earlier day, use Custom and set both dates to that day.

Add paid expenses and choose Shop cash, Personal money or Bank account. Tap a history entry to edit or delete it. The period summary includes every category and source. Search and filters narrow the history only. This week starts on Monday.

- Remaining sales cash = completed cash sales after discounts minus expenses paid from shop cash.
- Expected shop cash = daily opening cash plus remaining sales cash. This assumes no other cash movements.
- Total expenses includes all three payment sources. These cash figures do not measure profit.

New encrypted backups use schema 4 and include expenses, category settings and opening cash. Older schema 3 backups remain readable. Replacing all records from an older backup clears the expense ledger. Keep the safety copy to recover the previous records.

## Dashboard history and profit

On Home, use View period for day, week, month, year or custom dates. Both endpoints are included. Tap the displayed day to open the date picker, or step through days with the arrows. Catalog counts always show current inventory. Tap sales, bills, discounts, units sold or total expenses for details. The Expenses link opens the selected period.

Net profit = sales after discounts − units sold × each item's buying price saved on its bill − all recorded expenses, including personal and bank payments. Opening cash and change do not affect profit. Missing buying prices make the displayed figure an upper bound. Tap Units sold to find the affected products. Later price edits do not change old bills. Profit reflects recorded costs only.

## First launch after reinstalling Live Green Test

The Android app opens recovery automatically when local setup, Drive settings and shop records are absent. An update with existing records skips this screen. Choose **Start fresh** to work offline without importing. Manual recovery remains available in More → Backup and restore.

1. Tap **Choose from Drive or phone**. In the Android file picker, open the menu, choose the correct Google Drive account and open **Live Green Backups**. If Drive is unavailable, download the backup to the phone and select it from Downloads.
2. Pick a .livegreen file. Where supported, long-press to select several backups of the same shop with the same password.
3. Enter the original backup password and tap **Restore shop**. The app verifies all selected files before writing anything. It uses the newest creation timestamp inside the encrypted files. If a file fails verification, retry with a known good file. An empty snapshot will not replace the shop.
4. Check the restored counts and open your shop. Reconnect automatic uploads with your Apps Script URL, upload key and password in backup settings.

Android removes the stored key and Drive settings on uninstall or data clearing. The upload script cannot read your Drive files back to the phone. Keep your backup password and connection details securely outside the app. The app can recover only data saved in a backup. Never clear your only copy to test recovery.
