# Collection Money V1.6 — GitHub Pages
Static, mobile-friendly HTML/CSS/JavaScript. No images, servers, paid APIs, Supabase or Cloudflare.

## 1. Run on Windows in VS Code
Install Git and Python if missing. Extract the ZIP, open the extracted collection-money-local folder in VS Code, and open Terminal.

    py -m http.server 5500 --directory docs

Open http://localhost:5500. On macOS/Linux use python3 in place of py.
This test site has its own separate browser data. Stop it with Ctrl+C.

## 2. Deploy to GitHub
Create a new EMPTY public repository named collection-money on github.com (do not add a README). Use a public repository only for the blank source code, never records. In VS Code terminal from the project folder run:

    git init
    git add docs README.md .gitignore test.cjs
    git commit -m "Collection Money V1.6"
    git branch -M main
    git remote add origin https://github.com/YOUR_USERNAME/collection-money.git
    git push -u origin main

Replace YOUR_USERNAME; if Git requests an identity, configure git user.name and user.email and repeat the commit. If Git asks to sign in, follow the Git credential manager browser prompt. Do not paste passwords or access tokens into app code.

In GitHub open Settings > Pages > Source: Deploy from a branch > main > /docs > Save. Wait for the deployment. Open the published HTTPS address shown there:

    https://YOUR_USERNAME.github.io/collection-money/

## 3. Phone and Notion
Paste the link into your private Notion page as a regular link, not an uploaded HTML file or embed. Open in Chrome/Safari in regular (not private) mode. Optionally add to home screen; use the same browser and address every time. Verify by entering a small test value, closing the tab and reopening the same URL. Remove the test data before real use. Tap Request persistent storage if available.
Do not enter real records in a public Notion page.

## 4. Collect
Date defaults to the current local date, which stays with the draft until you reset/change it. Enter location, customer and serial bags. ID 2 has cash and card; IDs 1, 5 and 18 have cash; the other machines have total fields. Check machines as you finish. Add notes if needed. Dashboard sums all recorded fields, not just cash. Blank amounts are not treated as entered in reports.

## 5. PDF and backup
Tap View full report > Prepare PDF > Download PDF. If downloads are blocked use Open PDF, Share PDF (if supported), or Print / Save PDF. Copy report for Notion. The standalone PDF uses EUR text and basic Latin characters; unusual symbols may be replaced. The browser print option retains Unicode.
Download backup or Show backup text to copy JSON privately. Restore via the file picker or paste text and confirm. Save a backup before resetting. JSON backup includes all current draft fields. It is not encrypted. Clear collection requires explicit confirmation, resets all entries and notes, and starts a new current date.

## 6. Storage
The site stores the current draft using localStorage immediately and mirrors it to IndexedDB. It loads the newest available copy at startup. No collection record is sent to GitHub or elsewhere by the app. No account login is included: anyone with access to your unlocked browser may read the data. A public Pages site exposes the blank machine layout, not local records. Use a device passcode and do not share backup files publicly. Do not edit the same collection in multiple tabs; use one tab. Phone and PC are independent; transfer JSON manually. Browser storage can be erased by OS/browser cleanup, private mode, or changing the site URL, so keep external backups. The app does not import old Notion attachment data automatically and is not guaranteed to open offline. It is not a permanent cloud database.

## 7. Update code later
    git add docs
    git commit -m "Update collection app"
    git push

The stable URL stays the same as long as the repo and Pages address remain unchanged.

## 8. Optional tests
Install Node.js and run:
    node test.cjs
Or write a sample PDF using:
    node test.cjs sample-test.pdf
Never commit any real JSON or PDF.

Official deployment docs: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
# Collection_money
