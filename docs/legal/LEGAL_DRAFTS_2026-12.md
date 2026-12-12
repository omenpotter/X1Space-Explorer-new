# X1 Space Explorer — legal and disclosure drafts (December 2026)

**Status: DRAFT. Not approved, not routed, not linked from the site.** These texts extend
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
| Analytics | `@vercel/analytics` is mounted in `App.jsx`. Production hosting is Base44, so whether Vercel Analytics actually collects anything in production is **unverified**. | `src/App.jsx:93` |

## 1. Privacy Policy (draft)

**Operator:** ARKBS Labs **[OWNER: legal entity name and address, if any]**
**Contact:** support@arkbslabs.com
**Effective date:** **[OWNER]**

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
the text you submit is processed by an AI model through our hosting provider's integration, and we
count your daily usage to apply limits. **[OWNER: confirm the model provider and its retention terms
before publishing.]**

**Data in your browser.** The site stores your preferences and the lists you build (theme, token
watchlist, portfolio wallet addresses, dashboard layouts, followed validators and alert settings) in
your browser's local storage. They stay on your device. Clearing site data removes them.

**Analytics.** **[OWNER: confirm whether Vercel Analytics is active on x1space.xyz. If it is, state
that it collects aggregated, cookie-free page-view data; if not, remove the component or this
paragraph.]**

**Your choices and rights.** **[OWNER: add the rights and request process that apply to you.]**
Email support@arkbslabs.com with any privacy question. Never send private keys or seed phrases.

## 2. Terms of Use (draft)

**[OWNER: operator name, effective date, governing law and dispute terms.]**

1. X1 Space Explorer shows public data from the X1 blockchain and third-party market sources for
   information only. It is not financial, investment, tax or legal advice.
2. The service is read-only. It does not hold funds, sign transactions or act for you on chain.
3. Do not use the service to attack, overload or scrape it beyond reasonable use; automated
   access is subject to rate limits.
4. Token names, logos, validator names and listings can be published by anyone. Their appearance
   here is not an endorsement or a verification of authenticity.
5. **[OWNER: any warranty disclaimer or liability limit must come from the owner or their adviser;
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
**[OWNER: add the analytics statement decided above.]**

## Before publishing (owner checklist)

- [ ] Fill every **[OWNER]** item, or delete it.
- [ ] Decide on Vercel Analytics (keep and disclose, or remove `<Analytics />`).
- [ ] Confirm the AI model provider and its data terms.
- [ ] Approve the final text in writing; then add `/Privacy` and `/Terms` routes, footer links and sitemap entries.
