# X1 Space Explorer: Google Search Console steps (owner)

The sitemap is ready. These steps happen in the owner's Google account, so only the owner can do them.

## What is already in place (checked 13 Dec 2026)

- `https://x1space.xyz/robots.txt` allows crawling (blocks only `/functions/` and personal pages) and names the sitemap.
- `https://x1space.xyz/sitemap.xml` is a sitemap index of two files, all URLs on `https://x1space.xyz`:
  - `sitemap-pages.xml`: 18 public pages (Privacy and Terms added 13 Dec).
  - `sitemap-validators.xml`: 336 validator pages (a snapshot; new validators are still found through links).
- The production check (`tests/e2e/prod.mjs`) confirmed the live robots.txt, sitemap and canonical tags on `f048e07`.

## Steps

1. Open https://search.google.com/search-console and choose **Add property**.
2. Pick one way to prove you own the site:
   - **Domain property (recommended):** enter `x1space.xyz`. Google shows a TXT record. Add it at your domain
     registrar's DNS settings, wait a few minutes, then press **Verify**. This covers `www` and every page.
   - **URL-prefix property:** enter `https://x1space.xyz/`, choose **HTML tag**, and send Claude the `content="..."`
     value. Claude adds the tag to `index.html` in a small PR; after you merge it and Base44 publishes, press **Verify**.
3. In the verified property, open **Sitemaps**, enter `sitemap.xml` and press **Submit**.
4. Within a day the status should read **Success** with both child sitemaps listed. Pages are indexed gradually
   over the following weeks; check **Pages** and **Core Web Vitals** then.

Optional: in Bing Webmaster Tools, choose **Import from Google Search Console** to cover Bing with the same sitemap.
