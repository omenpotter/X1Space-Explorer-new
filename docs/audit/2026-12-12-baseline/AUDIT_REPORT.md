# X1 Space Explorer — Production Qualification & Blockchain Accuracy Audit

Audit date: 2026-12-12 · Repo HEAD = origin/main = `a7e0429` ("Update base44 packages") · Mode: READ-ONLY (no tracked file modified; `git status` clean apart from this untracked `audit-output/` folder and `node_modules/`, `dist/`).
Chain evidence: X1 mainnet RPC `https://rpc.mainnet.x1.xyz` (solana-core 4.1.3), finalized commitment, finalized slot ≈ 99,787,7xx, epoch 473.

## 0. Verification limits (read first)
This sandbox's network allows only `rpc.mainnet.x1.xyz` among the project's hosts. Blocked: `x1space.xyz`, `app.xdex.xyz`/`api.xdex.xyz`, `rpc.x1galaxy.io` (failover RPC), `get.geojs.io`. Consequently:

| Area | Status |
|---|---|
| Production site, deployed-vs-GitHub sync, live robots/sitemap/headers, Base44 publish state | **BLOCKED** (no host access, no Base44 admin) |
| Google Search Console (main-sitemap "couldn't fetch", Contact indexing, Base44 reporting) | **BLOCKED** — manual checks in §14 |
| XDEX pools, prices, volume, reserves (Phase 8), 5 XDEX pool matrix rows | **BLOCKED** (api.xdex.xyz); repo's live accuracy suite fails on this for that reason |
| Playwright browser suite, Core Web Vitals, mobile/tablet/desktop visual review, cross-browser, axe accessibility | **NOT RUN** (suite needs the XDEX/geojs hosts and a functions server; no layout verdicts are claimed) |
| Base44 entity permissions as actually enforced | **BLOCKED** — only the committed `rls` definitions were read |
| Failover RPC `rpc.x1galaxy.io` behaviour | **BLOCKED** |

Scores in §10 are therefore capped where evidence is missing.

## 1. Executive summary
Evidence-backed picture: the **transaction/block/RPC layer is accurate and carefully written** (18/18 sampled transactions matched independent RPC decoding; finalized blocks, leaders and fee recipients agree). Types, lint and 416/417 unit tests pass; the production build succeeds. The **Address/account explorer, however, does not meet the Phase 2 requirement** to classify account types — it shows only owner program, executable flag and size, and it applies the *wallet* queries to every address (mints, token accounts, stake, program data are not decoded). A **confirmed numeric defect** shows wrong low digits for balances above ~9.0M XNT. Legal pages (Privacy, Terms) do not exist in the app, Glossary is missing from the sitemap and llms.txt, the repo's own test suite is red at HEAD, and `npm audit` reports 1 critical + 3 high advisories.

**Verdict: NOT YET qualified at 9.5/10. Conditionally production-viable as a read-only explorer for transactions/blocks/validators; blocked from the claim "zero known material inaccuracies" by defects D1–D4. Estimated overall 7.0/10.**

## 2. Repository & deployment baseline
- `git rev-parse HEAD` = `origin/main` = `a7e0429c31fca47002b7b3a7ad041c2ced241be3`. Working branch `claude/focused-babbage-d3cifc` has no divergent commits. 379 tracked files; stack: Vite + React 18 SPA, Base44 SDK, 16 Base44 backend functions + shared TS modules, 2 entities (`GlossaryTerm`, `RateLimit`), 1 actor.
- Deployed/published sync: **BLOCKED**. Manual check: compare Base44 "published version" commit with `a7e0429` and confirm Glossary entity records exist in production.
- Build prints `VITE_BASE44_APP_ID is not set` locally — expected outside `base44 build`; not a defect.
- `vercel.json` (security headers, SPA rewrite) exists, but hosting is Base44; whether those headers are served in production is unverified (D12).
- Recent SEO/Glossary regression check: the only regression found in the repo is D7 (Glossary description length breaks `tests/frontend/seo.test.js`; Glossary absent from sitemap).

## 3. Feature inventory (from `src/pages`, 29 pages)
Dashboard, NetworkHealth, NetworkMap, Blocks/BlockDetail, Transactions/TransactionDetail/TransactionFlow, AddressLookup, Validators/ValidatorDetail/Compare/Alerts, Leaderboard, StakingCalculator, TokenExplorer, LPExplorer, WhaleWatcher, Search, PortfolioTracker, Watchlist, CustomDashboard, ApiDocs, Learn, Glossary, About, Contact, OAuthConsent.
**Absent:** Privacy Policy, Terms of Use, dedicated Program page (program Data/upgrade authority), dedicated mint/token-account/stake-account views on the address page, NFT/metadata-account views, multisig/nonce decoding, instruction decoding for XDEX and custom programs (correctly shown as unknown — see §4).

## 4. Blockchain verification matrix
Method: accounts sampled deterministically from the first entries of `getProgramAccounts` (finalized) and from finalized blocks; "truth" classification derived independently from `owner`, `executable` and `jsonParsed` type; "Explorer shows" executes the app's own `getProgramInfo`/`formatXnt` logic and reads `AddressLookup.jsx`. Full rows in `matrix.json`, `tx.json`.

| Category | Target | Sampled | Truth (RPC) | Explorer-displayed | Result |
|---|---|---|---|---|---|
| Wallets | 10 | 10 | System-owned, non-exec | "Owner: System Program"; balance exact (≤2^53) | **PARTIAL** — no "wallet" classification; balances correct except D2 |
| SPL mints | 10 | 10 | Tokenkeg-owned `mint`, 82 B | "Owner: SPL Token", rent balance only; no supply/decimals/authorities on this page | **PARTIAL (D1)** |
| Token-2022 mints | 10 | 10 | Tokenz-owned `mint` | Same | **PARTIAL (D1)** |
| Token accounts | 10 | **7** (only 7 largest-account hits obtainable) | Tokenkeg `account` | Treated as owner address: runs `getTokenAccountsByOwner` on the token account itself → "No token holdings"; mint/owner/amount not shown | **FAIL (D1)** |
| Executable programs | 10 | 13 | 5 upgradeable (owner BPFLoaderUpgradeable), 8 native/loader-v2 | Upgradeable: "Executable program" + loader name. NativeLoader/other loader owner: unlabeled address | **PARTIAL** |
| Program Data | 5 | 5 | `programData` owned by loader | Shown only as "Owner: BPF Upgradeable Loader"; upgrade authority/slot/immutability not shown | **FAIL (D1)** |
| Stake accounts | 5 | 5 | Stake-owned `delegated` | "Owner: Stake Program"; no delegation/state | **PARTIAL (D1)** |
| Vote accounts | 5 | 5 | Vote-owned `vote` | Decoded panel (commission, root slot, identity, voter, withdrawer) | **PASS** |
| XDEX pools | 5 | 0 | — | — | **BLOCKED** |
| Multisig / nonce / NFT / metadata / WXNT / PDA | — | not sampled | — | No handling present in `src` | **UNSUPPORTED / not verified** |
| Closed/nonexistent | — | 2 | `value: null`, 0 lamports | "Address not found" only if no signatures/tokens either | **PASS** |
| Invalid | — | 2 | Base58-length-valid but RPC `WrongSize` (-32602) | Passes `isValidAddress` (length+charset only) → page shows "could not be loaded" error, not "invalid address" | **PARTIAL (D8)** |
| Transactions | 20 | 18 (1 v0, 5 token-moving, 0 failed — none occurred in scanned blocks) | status/fee/payer/programs/inner count vs `jsonParsed` | All fields matched; Σ(balance deltas) = −fee in every case (no double-count) | **PASS** (failed-tx & ALT-heavy cases only covered by repo fixtures, not live) |
| Blocks | 10 | 6 (consecutive finalized blocks; the 60-slot window contained 0 skipped slots, so skipped-slot handling was not exercised) | height/time/parent/leader/fee-recipient | Leader == fee reward recipient; heights contiguous | **PASS (skipped-slot path not exercised live)** |
| Network | — | epoch, supply, inflation, votes | 314 current / 60 delinquent vote accounts, 216,000 slots/epoch, 60-s samples | Consistent with app config (216000) | **PASS (spot)** |

Program classification: unknown programs are shown by address with no fabricated names or decoded instructions (`getProgramInfo` knows 11 well-known IDs only). Correct and honest; custom/XDEX instruction decoding is unsupported.

## 5. Confirmed defects
| ID | Sev | Defect | Evidence | Fix |
|---|---|---|---|---|
| D1 | **High** | Address page has no account-type classification. Everything is queried as a wallet (token holdings, signatures); mints, token accounts, stake, program data, multisig, nonce show only owner/size. Phase 2 says "do not classify every valid public key as a wallet" — the page does not misclassify explicitly, but also does not classify, and token-account addresses return "No token holdings". | `AddressLookup.jsx:141-170,265-340`; matrix rows for mint/token-account/program-data/stake | Add a `classifyAccount(accountInfo)` using owner+executable+jsonParsed `type`; render type-specific panels (mint: supply/decimals/authorities/extensions; token account: mint/owner authority/amount/state; program: ProgramData, upgrade authority, last-deployed slot; stake: state/voter/stake). Keep "owner program" vs "owner authority" labelled separately. |
| D2 | **Medium** | Lamports parsed as JS `number`; above 2^53 (≈9.007M XNT) low digits are wrong while shown with 9-decimal "exact" formatting. Largest account `X1SPrgr…2kg`: RPC `42163133637142886` lamports → explorer **42,163,133.637142888** (exact …886). Total/circulating supply (1.07e18 / 4.84e16 lamports) also exceed 2^53. | `/tmp` run of `formatXnt` on live `getBalance`; `ProgramDecoder.jsx:125` | Parse RPC responses with a BigInt-safe JSON reader or use string lamports; display ≥2^53 values without false precision. |
| D3 | Medium | Wallet history is capped at 25 signatures, no pagination (honestly labelled "there may be more"); no incoming/outgoing split, fees, stake accounts or NFTs on the address page, even though `getStakeAccounts` exists and is unused. | `AddressLookup.jsx:20,145`; `X1RpcService.jsx:94` | Add `before` cursor pagination; add stake panel. |
| D4 | Medium | "Market cap" = **total** supply × price (labelled "Total supply × price" on detail, plain "Market cap" in table column). That is FDV unless supply is fully circulating. Holder counts come from third-party X1 Ninja, not from chain, and do not distinguish unique holders from token accounts. | `tokens.ts:266-279,318`; `TokenExplorer.jsx:31,181,498` | Rename column "FDV (total supply × price)" or compute circulating supply; label holder source and unit; consider on-chain `getTokenLargestAccounts`/token-account counts. |
| D5 | Medium | Repo's own suite red at HEAD: `tests/frontend/seo.test.js` — Glossary meta description 174 chars > 165 limit. 416/417 pass. | vitest run | Shorten `PAGE_DESCRIPTIONS.Glossary` (or raise limit deliberately). |
| D6 | Medium | Glossary missing from `public/sitemap-pages.xml` (15 URLs, matches historical count — Glossary not among them), from `scripts/generate-sitemaps.mjs`, and from `public/llms.txt`. | grep; sitemap listing | Add `/Glossary` to generator + regenerate; add to llms.txt. |
| D7 | Medium | No Privacy Policy or Terms of Use page/route/sitemap entry exists. A legal draft (`docs/seo/X1SPACE_LEGAL_DRAFTS.md`) exists but is unpublished and needs owner/legal approval. `@vercel/analytics` is bundled, so a privacy/analytics disclosure is expected. | `src/pages` listing; grep | Owner to approve text; then publish routes, footer links, sitemap. (No legal approval invented here.) |
| D8 | Low | `isValidAddress` checks only length 32–44 + base58; strings that don't decode to 32 bytes pass and surface as an RPC error rather than "not a valid address". | `ProgramDecoder.jsx:76`; RPC `WrongSize` | Decode base58 and require 32 bytes (`base58Decode` already exists). |
| D9 | Low | `X1Rpc.getSignaturesForAddress` swallows errors and returns `[]` (would present RPC failure as "no history"). No current caller found in `src`; AddressLookup uses `rpcCall` directly and handles errors properly. | `X1RpcService.jsx:149-160` | Remove or rethrow. |
| D10 | Low | NativeLoader (and other loaders) are unlabeled; program pages don't label the program itself. Only 11 known program IDs. | matrix | Extend known list from authoritative X1 sources. |
| D11 | Low | Commitment level is never specified or shown; RPC default (finalized) applies. Correct but undocumented. | `grep commitment src` → none | State "finalized" in UI/API docs; consider `confirmed` for live widgets with a label. |

## 6. Security findings
- **Dependencies (`npm audit`)**: 4 vulnerabilities — **cross-spawn (critical, dev/Windows-only command injection)**, **dompurify ≤3.4.18 (high; installed at 3.4.17 as a transitive dependency — likely jsPDF; prod-bundle inclusion not confirmed)**, **ws (high, DoS; transitive of SDK socket client)**, engine.io-client (high). `npm audit --omit=dev`: 3 high. All have `npm audit fix` available. Severity in practice: Low–Medium (client-side PDF export path; no server evidence).
- **XSS**: no `dangerouslySetInnerHTML` except shadcn `chart.jsx` (static CSS variables). Token metadata fetched server-side with `safeHttpsUrl`; client `safeUrl` blocks `javascript:`/`data:` (allows `//host`, low). Glossary text is rendered as React text (safe); `related_url` is passed to `<Link>` but the entity is admin-write only.
- **SSRF**: dedicated `base44/shared/ssrf.ts`, image proxy takes `kind`+`id`, never a URL. Source read only; not probed (no host access).
- **CORS / rate limiting**: origin allow-list echo; per-IP fixed-window limiter with stricter handling when IP is unknown. Counters in `RateLimit` entity.
- **Entities**: `RateLimit` — create/read/update/delete admin only (description says "no app user"; admins can still read it — acceptable). `GlossaryTerm` — `read: {}` (public read by design), writes admin-only. Reasonable, but **actual enforcement unverified** (BLOCKED).
- **Headers/CSP**: `vercel.json` sets nosniff, XFO DENY, HSTS, COOP, Permissions-Policy and `Content-Security-Policy: frame-ancestors 'none'` only — no `script-src`/`connect-src`. Production delivery on Base44 unverified.
- **Secrets**: the repo's own bundle scan was not run; no secrets observed in sources read. Not exhaustive.
- No state-changing or load testing was performed. RPC use was bounded (a few hundred read calls; four `getProgramAccounts` with 0-byte slices).

## 7. SEO / indexing findings (repo-level; live = BLOCKED)
- Per-route title/canonical/robots handled client-side in `pageMeta.js`; **initial HTML is the generic home shell** (canonical omitted deliberately) — crawlers that don't render JS see home metadata for every route (known SPA limitation; Google renders JS).
- NOINDEX set covers personal and entity-space pages (Address, Transaction, Block, Search, etc.); `ValidatorDetail?id=` indexable for valid pubkeys. `robots.txt` disallows `/functions/`, OAuthConsent, CustomDashboard, PortfolioTracker, Watchlist.
- Sitemap index lists pages (15) and validators (336); Glossary absent (D6). Main sitemap "couldn't fetch" and Contact indexing state: **reverify manually**.
- Glossary body content that depends on entity records is client-rendered, so if the entity is empty or JS-less crawling occurs, only the static intro is visible.

## 8. Performance findings
- Build OK. `dist` 3.4 MB. Largest chunks: `index` 448 KB, `charts` 417 KB, `jspdf` 400 KB, `html2canvas` 199 KB, `react` 172 KB, `countries-110m` 108 KB (all raw, uncompressed; lazy-loading of jspdf/html2canvas not verified).
- RPC client: one 8 s timeout, ordered failover with 15 s cooldown, in-flight de-duplication, TTL cache; polling intervals are conservative (blocks 15 s, validators 60 s). Block polls fetch full blocks (~400 KB each, per config comment).
- Core Web Vitals, mobile throttling, accessibility scans: **not measured**.

## 9. Regression test results
| Check | Result |
|---|---|
| ESLint | exit 0, 0 errors, 5 warnings (unused vars) |
| `tsc -p jsconfig.json` | exit 0 |
| `vite build` | success |
| Vitest (11 files) | **416 pass / 1 fail** (D5) |
| Live accuracy suite (`LIVE=1`) | 3 pass / 4 fail — all 4 attributable to blocked hosts (XDEX, geojs → fewer than 10 listed tokens, fetch failed); not evidence of app defects |
| Browser (Playwright) suites | not run |
| `npm audit` | 1 critical, 3 high (§6) |
Coverage gap: no automated test asserts account classification or ≥2^53 lamport formatting; no fixtures for multisig/nonce/ALT-heavy/failed-swap cases beyond those in `tests/`.

## 10. Evidence-based scorecard (0–10)
| Category | Score | Basis |
|---|---|---|
| Blockchain data accuracy | 7.0 | Tx/block/vote/validator correct; D1, D2, D4 outstanding |
| Wallet explorer | 6.0 | Correct balances/holdings; no pagination/stake/NFT; D2, D3 |
| Token explorer | 6.5 | Source-reviewed only (backend needs XDEX); D4; mint decoding good in backend, absent on address page |
| Program explorer | 4.5 | No program-data/upgrade-authority view; 11 known IDs |
| Transaction explorer | 9.0 | 18/18 live matches; honest handling of unknowns |
| Validator & staking analytics | 7.5 | Spot-checked vote accounts/epoch; not exhaustively compared |
| XDEX integration | n/a (BLOCKED) — not scored; code defensive (nulls not zeros) |
| Security | 7.0 | Strong code-level design; unresolved audit advisories; header/CSP/entity enforcement unverified |
| Performance | 6.5 | Sound RPC design; bundle sizes notable; no CWV data |
| Reliability | 7.5 | Failover/timeouts/dedupe good; failover endpoint unverifiable |
| UI/UX, Mobile, Accessibility | not scored — no browser evidence this session |
| SEO | 7.0 | Solid repo config; D6; live state unverified |
| GEO/AEO | 7.0 | llms.txt present but omits Glossary |
| API documentation | 7.0 | Page present; completeness not field-verified |
| Maintainability | 8.0 | Typed checks pass, shared modules, tests, docs |
| Production readiness | 6.5 | D1/D2/D5/D7 and unverified production state |
No category is scored 9.5; none can be until D1–D7 are fixed and BLOCKED items verified.

## 11. Priority classification
- **Critical:** none confirmed.
- **High:** D1.
- **Medium:** D2, D3, D4, D5, D6, D7, dependency advisories.
- **Low:** D8–D11, unlabeled NativeLoader, commitment disclosure.

## 12. Recommended fixes
See table in §5; plus `npm audit fix` (verify jsPDF/dompurify path still builds), add tests for classification and 2^53 formatting, add a mint/token-account/program-data fixture set (`audit-output/matrix.json` is a ready starting list).

## 13. Missing functionality (vs established explorers)
Account-type pages (mint, token account, stake, program/ProgramData, multisig, nonce, NFT/metadata), paginated history, holder tables from chain, circulating-supply market cap, Privacy/Terms pages, instruction decoding for XDEX and custom programs (would need verified IDLs).

## 14. Manual owner actions
1. Confirm Base44 published commit == `a7e0429`; confirm `GlossaryTerm` records exist.
2. In Search Console: inspect main `sitemap.xml` fetch error, resubmit; confirm Contact indexed; confirm Base44 reporting link.
3. Confirm production response headers (`curl -I https://x1space.xyz`) include those in `vercel.json`; decide on a real CSP.
4. Approve legal text (`X1SPACE_LEGAL_DRAFTS.md`) before any publication.
5. Verify Base44 entity RLS in the dashboard matches `base44/entities/*.jsonc`.
6. Re-run this audit from a network that allows `x1space.xyz`, `api.xdex.xyz`, `get.geojs.io`, `rpc.x1galaxy.io` to close the BLOCKED rows (XDEX pools, browser/CWV/a11y).

## 15. Implementation plan (awaiting your approval; nothing implemented)
1. D5, D6 (+llms.txt) — tiny, low-risk.
2. D2 + D8 — BigInt-safe lamports and strict address validation, with tests.
3. D1 — `classifyAccount` + type-specific panels (largest work item), with live-fixture tests from `matrix.json`.
4. D3, D4 — pagination, stake panel, FDV/holder labelling.
5. Dependency updates and re-test; Privacy/Terms after owner approval.
6. Re-audit with unrestricted network and publish a verified 9.5 scorecard.

## 16. Final verdict
**Not yet production-qualified at 9.5/10 and not entitled to claim "zero known material inaccuracies"**: confirmed defects D1 and D2 are material to the accuracy requirement. The transaction/block core is verified accurate and reliable. Re-qualification is feasible after items 1–5 and a re-run with the blocked hosts available.
