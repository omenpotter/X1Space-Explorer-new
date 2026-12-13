# X1 Space Explorer — legal and disclosure drafts (December 2026)

**Status: APPROVED BY THE OWNER ON 13 Dec 2026 and built as `/Privacy` and `/Terms` (`src/pages/Privacy.jsx`,
`src/pages/Terms.jsx`), effective 13 December 2026, live once the owner merges and Base44 publishes.** The pages are
the source of truth from now on; this file keeps the code check behind them. Vercel Analytics is kept and disclosed
(owner did not ask to remove it). Postal address and governing law are left out.
Operator name and contact below are as the owner gave them on 13 Dec 2026. These texts extend
`docs/seo/X1SPACE_LEGAL_DRAFTS.md` after checking them against what the code on branch
`claude/focused-babbage-d3cifc` actually does. Publishing them needs the owner's explicit approval
and, where the owner chooses, review by a qualified legal adviser. Nothing here states a company
registration, jurisdiction, liability limit or legal right; every such point is marked **[OWNER]**.

## What the application does with data (checked in code)

| Area | What the code does | Where |
| --- | --- | --- |
| Blockchain lookups | The browser sends the address, signature, slot or mint you look up to public X1 RPC endpoints (`rpc.mainnet.x1.xyz`, failover `rpc.x1galaxy.io`). | `src/lib/x1/config.js`, `src/lib/x1/rpcClient.js` |
| Market data | Backend functions fetch pool, price and holder data from XDEX (`api.xdex.xyz`) and X1 Ninja (`api.x1.ninja`). Your browser does not contact these hosts directly. | `base44/shared/xdex.ts`, `base44/shared/ninja.ts` |
| Validator locations | Backend functions look up **validator node IPs** (public gossip data) with `get.geojs.io`. Visitors' own IPs are not sent there. | `base44/shared/validators.ts` |
| Rate limiting | Anonymous backend endpoints count requests per client IP (from the `cf-connecting-ip` header) in one-minute windows; signed-in AI features count per user per day. Counters are stored server-side with an expiry. | `base44/shared/rateLimit.ts`, `base44/entities/RateLimit.jsonc` |
| AI features | Sign-in required. Text you submit to the token analysis and verification assistant is sent through Base44's LLM integration (internet context disabled). | `src/lib/x1/ai.js`, `base44/shared/handlers.ts` |
| Sign-in | Base44 authentication; session data is kept in the browser. | `src/lib/AuthContext.jsx` |
| Browser storage | `localStorage`: theme, token watchlist, portfolio wallet addresses, dashboard layouts, followed validators, validator alert settings and whale-watcher settings. RPC results are cached in memory only. No advertising cookies are set by the app code. | `src/pages/*`, `src/components/common/ThemeToggle.jsx` |
| Analytics | `@vercel/analytics` is mounted in `App.jsx`. Its script loads from `/_vercel/insights/script.js`, a path only Vercel hosting serves; production is on Base44, so it most likely collects nothing there (inferred, not confirmed on the live site). | `src/App.jsx:93` |

## 1. Privacy Policy (draft)

**Operator:** RK Behelvi **[OWNER, optional: trading name and postal address, if you want them listed]**
**Contact:** support@arkbslabs.com
**Effective date:** **[OWNER: the day you publish]**

X1 Space Explorer is a read-only viewer for the public X1 blockchain. It never asks for, stores or
uses private keys or recovery phrases, and it cannot sign or send transactions.

**What you look up.** When you search for an address, transaction, block or token, your browser
sends that public identifier to public X1 RPC services to fetch the record. Those services are run
by third parties and may keep their own logs. Looking something up does not write anything to the
blockchain.

**Market and validator data.** Our servers fetch token, pool and price data from XDEX and X1 Ninja,
and the approximate location of validator nodes (not of visitors) from a geolocation service.

**Abuse protection.** To keep the service available, our backend counts requests per IP address in
short time windows. These counters expire automatically. **[OWNER: confirm retention of platform
logs at Base44 and any CDN.]**

**Accounts and AI features.** Signing in uses Base44 authentication. If you use the AI features,
the text you submit is sent to Base44, our hosting provider, which processes it with an AI model from
a provider Base44 chooses. Web search is turned off for these requests. We count your daily usage to
apply limits. Do not submit personal or confidential information to the AI features. **[OWNER: check
Base44's privacy terms for how long it and its AI providers keep this text, and add that here.]**

**Data in your browser.** The site stores your preferences and the lists you build (theme, token
watchlist, portfolio wallet addresses, dashboard layouts, followed validators and alert settings) in
your browser's local storage. They stay on your device. Clearing site data removes them.

**Analytics.** **[OWNER: choose one.]**
*Option A (recommended, remove Vercel Analytics from the code):* We do not use analytics or tracking
tools of our own. Our hosting provider may keep standard server logs.
*Option B (keep it, only if the site moves to Vercel hosting):* We use Vercel Web Analytics to count
page views. It sets no cookies and does not identify individual visitors.

**Your choices and rights.** You can clear the data stored in your browser at any time through your
browser settings. To ask what we hold about your account, or to have it deleted, email
support@arkbslabs.com. **[OWNER: add any legal rights that apply where you operate, for example
under the EU GDPR, and how quickly you will answer.]** Never send private keys or seed phrases.

**Changes.** We will post any change to this policy on this page with a new effective date.

## 2. Terms of Use (draft)

**Operator:** RK Behelvi · **Contact:** support@arkbslabs.com · **Effective date:** **[OWNER]**
**[OWNER: governing law and how disputes are handled, if you want to state them.]**

By using X1 Space Explorer you agree to these terms.

1. X1 Space Explorer shows public data from the X1 blockchain and third-party market sources for
   information only. It is not financial, investment, tax or legal advice.
2. The service is read-only. It does not hold funds, sign transactions or act for you on chain.
3. Do not use the service to attack, overload or scrape it beyond reasonable use; automated
   access is subject to rate limits.
4. Token names, logos, validator names and listings can be published by anyone. Their appearance
   here is not an endorsement or a verification of authenticity.
5. Features that use AI produce automated text that can be wrong. Check it before relying on it.
6. We may change, pause or stop any part of the service, and may update these terms by posting a new
   version with a new effective date.
7. Questions about these terms: support@arkbslabs.com.
8. **[OWNER: any warranty disclaimer or liability limit must come from the owner or their adviser;
   this draft deliberately makes none.]**

## 3. Blockchain data accuracy notice (draft)

Values are read directly from X1 RPC at the time shown on each page, at the node's default
(finalized) commitment unless a page says otherwise. Balances and supplies are shown with exact
integer arithmetic. Live chain state changes between reads, RPC nodes can be briefly behind, and
some history may be pruned by the node; when a list is incomplete the page says so. Verify
important records independently before relying on them.

## 4. Market data notice (draft)

Prices, liquidity, volume and holder counts come from XDEX and X1 Ninja and can be delayed,
incomplete or unavailable; a missing value is shown as unavailable, never as zero. "FDV" is total
on-chain supply × price and is not circulating market capitalisation. Holder counts reported by
X1 Ninja are labelled as such and are not independently verified on-chain counts.

## 5. Cookie and storage notice (draft)

The site uses browser local storage for your preferences and the lists you build, and Base44 may
store sign-in session data. It sets no advertising or cross-site tracking cookies in its own code.
**[OWNER: use the analytics option chosen in the Privacy Policy.]**

## Before publishing (owner checklist)

- [x] Operator name and contact (given 13 Dec 2026).
- [ ] Fill or delete the remaining **[OWNER]** items: postal address (optional), effective date, governing law (optional), rights.
- [ ] Decide on Vercel Analytics (option A: remove `<Analytics />`, recommended while hosting stays on Base44; option B: keep and disclose).
- [ ] Check Base44's privacy terms for how long AI text is kept, and add it.
- [ ] Approve the final text in writing; then add `/Privacy` and `/Terms` routes, footer links and sitemap entries.
