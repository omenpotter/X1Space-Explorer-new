# X1 Space Explorer — remediation and re-qualification report

Date: 2026-12-12 · Branch: `claude/focused-babbage-d3cifc`, merged by the owner into `main` as `e6710bb` · Baseline: `a7e0429`
Audit evidence: `docs/audit/2026-12-12-baseline/` (report, `matrix.json`, `tx.json`, scripts)

## Release verdict: **HOLD**

**Status on 12 Dec (superseded by the final verification below).** The code fixes for every confirmed defect (D1–D11) are on `main` and every offline check is green.
On the owner's machine (12 Dec, `e6710bb`) the 67-account audit matrix re-ran against live mainnet
with **67 / 67** correct classifications and exact balances (§8). The release stays on HOLD because
the browser suites, the live smoke/accuracy suites, the expanded matrix targets and the production,
XDEX, failover-RPC and geolocation checks have not yet produced a result. The owner-side commands in
§15 close these gaps. No score below is raised beyond what the evidence supports.

**9.5 pass (12 Dec, afternoon).** The owner asked for every category to reach 9.5. A code and security
review found four more defects (D12, P1, S1, S2 in §2), all fixed. The scores in §16 cannot reach 9.5 from
code alone: what holds each one below 9.5 is evidence that only a run on a networked machine or an owner
decision can produce. `scripts/verify-all.mjs` now produces that evidence in one run (§15).

**Final verification (13 Dec, `b98f8ab`).** The owner ran `node scripts/verify-all.mjs` on current `main` on
Windows, Node 22, against live mainnet: **16 of 17 stages pass**, including the browser suite 95 / 95, detail routes
38 / 38, the expanded live matrix 46 / 46 and the 67-account re-run. The only failures are two response headers on
the production site, Content-Security-Policy and Permissions-Policy, which Base44 hosting sets and the owner has not
yet decided on. The verdict stays **HOLD** for those headers and the other owner items in §17.

**Full pass (13 Dec, `f048e07`).** After the owner approved the Base44 "restrict browser features" setting and PR 12
taught the production check to read the CSP from the page's meta tag, the owner re-ran `node scripts/verify-all.mjs`
on `main` at `f048e07` (Windows, Node 22, live mainnet): **all 17 stages pass**, production check **13 / 13**. The same
day CORS was narrowed in code (§9, branch `claude/owner-items`) and the legal pages were completed with the operator
details the owner gave (§13). The verdict stays **HOLD** only for publishing the legal pages and confirming the sitemap
in Google Search Console (§17).

## 1. Original findings and their resolution

| # | Sev. | Finding | Resolution on branch | Evidence |
| --- | --- | --- | --- | --- |
| D1 | High | No account-type classification | `src/lib/x1/account/{classify,decoders,pda,queries,loader}.js`; type-specific panels in `src/components/account/*`; `AddressLookup.jsx` rewritten around the classifier | `tests/frontend/account.test.js` against live-captured fixtures (`tests/fixtures/accounts.json`) |
| D2 | Med | Lamports lose digits above 2^53 | `src/lib/x1/lossless.js` (bigint-safe JSON), `rpcClient` lossless mode, `formatXnt` exact for bigint and marks unsafe doubles as `≈` | Regression test for `42163133.637142886` XNT and values above `Number.MAX_SAFE_INTEGER` |
| D3 | Med | History capped at 25, no stake panel | Cursor-paginated `AccountHistory.jsx` (dedup, "partial" labels, optional fees/amounts per page); `StakeRelationsPanel` | Pagination + dedup tests |
| D4 | Med | "Market cap" was total supply × price; holder source unlabelled | Column relabelled FDV; reported market cap only when the source gives it, with source; `supplyRaw` exact supply; holder counts labelled "X1 Ninja (reported)" | `tests/backend/handlers.test.ts` |
| D5 | Med | Glossary description 174 > 165 chars | Shortened to 162 | `tests/frontend/seo.test.js` |
| D6 | Med | Glossary missing from sitemap, generator, `llms.txt` | Added to all three | New "indexing closure" tests |
| D7 | Med | No Privacy/Terms | Drafts in `docs/legal/LEGAL_DRAFTS_2026-12.md`, checked against the code. **Not published** — owner approval required | — |
| D8 | Low | Address check was length + alphabet only | Strict base58 decode to 32 bytes (addresses) / 64 bytes (signatures), used by search and decoder | Address tests |
| D9 | Low | `getSignaturesForAddress` swallowed errors | Errors now propagate | Code review |
| D10 | Low | Loaders/native programs unlabelled | Program table in `account/constants.js` (each id read from mainnet) | Classification tests |
| D11 | Low | Commitment undocumented | Address page states slot, read time and node-default commitment | UI text |

## 2. Additional findings during implementation

- RPC endpoints were trusted without checking which network they serve. `rpcClient` now verifies the
  genesis hash (`4SvBP3omtvcCVWdxq1zBY5cDp4wndjsThb6nEMn6iMdN`) before using an endpoint, limits
  concurrency and retries once.
- XDEX pool normalisation is now covered by tests proving missing values stay `null` and are never
  shown as zero, and unsafe logo URLs are dropped (added in the continuation session).
- Search used length heuristics for signatures/addresses; it now uses the strict validators.

Found in the 9.5 pass (12 Dec, afternoon):

| # | Sev. | Finding | Fix | Evidence |
| --- | --- | --- | --- | --- |
| D12 | Low | Block page rounded the block's total fees to 6 decimals, hiding the last 3 lamport digits | Total kept in whole lamports and shown with the exact formatter used everywhere else | `tests/e2e/matrix.mjs` compares the shown total with the sum of `meta.fee` for 8 live blocks |
| P1 | Med | Every page downloaded the whole app. `NavigationTracker` imported `pages.config.js`, which imports all 28 pages eagerly, and the chart library was a named chunk that also captured `clsx`, which the shell uses, so it was preloaded on every page | Tracker reads page names from a lazy glob; chart library left to load with the pages that draw charts | First-load JavaScript (entry plus preloads, gzip) **406 KB to 173 KB** on the same build; 488 / 488 unit tests |
| S1 | Low | Token page sent any `mint` value from the address bar to the API | Checked with the strict address validator first; a clear "not a valid mint" state | Code review |
| S2 | Low | Explorer and XDEX links built from data without URL encoding | `encodeURIComponent` on every interpolated value | Code review |
| Q1 | Low | 6 ESLint warnings (unused variables) | Removed | ESLint 0 errors, 0 warnings |

## 3. Backup and rollback

- Backup branch: `backup/pre-remediation-a7e0429` (pushed).
- Rollback: `main` is untouched. Discarding the branch or closing the PR fully reverts.

## 4. Implementation summary

Phases 1, 2, 3, 4, 6, 7, 8, 12 implemented; 5 (program view) implemented inside the address page
(`ProgramPanel`, `ProgramDataPanel`, paginated history, upgrade authority, immutability, deploy
slot); 9 and 10 covered by unit tests only; 11 partially (identity check, concurrency, retry,
honest partial states); 13 drafted; 14 reuses the existing design primitives; 15–16 partially.

## 5. Changed files

34 application/test files changed (+2,086 / −388), excluding audit evidence, fixtures and the
lockfile. Full list: `git diff --stat a7e0429..claude/focused-babbage-d3cifc`.

## 6. Account-type support

| Type | Classified | Decoded panel | Fixture from live chain |
| --- | --- | --- | --- |
| Wallet (system) | ✓ | holdings, stake relations, history | 3 |
| SPL / Token-2022 mint | ✓ | supply, decimals, authorities, extensions | 3 + 3 |
| Token account (incl. ATA check, wrapped XNT) | ✓ | mint, owner authority, amount, state, delegate, close authority | 3 + 3 |
| Upgradeable / native / loader program | ✓ | program data, upgrade authority, immutability | 5 + 3 + 5 |
| Program Data | ✓ | authority, deploy slot, size | via program fixtures |
| Stake / Vote | ✓ | authorities, delegation, activation, commission, credits | 3 + 3 |
| Nonce / Multisig / Lookup table / Metadata | ✓ | decoded fields | 3 / 3 / 3 / 4 |
| Unknown program-owned | ✓ | honest generic view | 3 |
| Nonexistent / invalid | ✓ | explicit states | 3 |
| NFT | heuristic only (decimals 0, supply 1, mint authority disabled), labelled "NFT-like" | — | — |
| XDEX pools/vaults | not decoded on-chain (XDEX unreachable) | — | — |

## 7. Before/after accuracy

| Check | Baseline | Branch |
| --- | --- | --- |
| Largest account balance | `…888` (wrong) | `42,163,133.637142886` (exact, test) |
| Token-account address | "No token holdings" | Token account panel |
| Transactions (18 sampled) | matched | normaliser unchanged except exact deltas; tests pass |

## 8. Real-chain verification matrix

Live captures exist for 3–5 accounts per type (fixtures above) plus the original audit matrix
(10 wallets, 10+10 mints, 7 token accounts, 5 program data, 5 stake, 5 vote, 18 tx, 6 blocks).
**Not done:** the expanded targets (10 token accounts, 20 tx, 10 blocks including skipped slots,
failed transactions, 5 XDEX pools) against the new code. Status: **INCOMPLETE** until 13 Dec; see the final run below.

`tests/e2e/matrix.mjs` (run by `scripts/verify-all.mjs`) now covers these targets in a real browser. It picks them
live from finalized mainnet so they cannot go stale: 8 produced blocks and 2 skipped slots, 5 failed and 15 successful
non-vote transactions, 10 token accounts from those transactions (both token programs where available) and the 5
largest XDEX pools. Each page is compared with an independent RPC or XDEX read: transaction count, failed count, exact
fee total, blockhash and parent slot for blocks; "no block" (not "future") for skipped slots; status, failure note,
exact fee, slot and fee payer for transactions; classification and exact raw and formatted balance for token accounts;
mints, TVL within 5 % and on-chain account for pools. It writes `expanded-matrix.json` here.

**Owner run, 2026-12-12 12:18 (Asia/Qatar 15:18), commit `e6710bb`, Windows, live mainnet RPC:**
`scripts/requalify-accounts.mjs` re-ran all 67 rows of `docs/audit/2026-12-12-baseline/matrix.json`
through the new account loader: **67 / 67 PASS** — 10 wallets, 10 SPL mints, 10 Token-2022 mints,
7 token accounts, 13 program rows (native, loader and upgradeable), 5 Program Data, 5 stake, 5 vote,
2 non-existent addresses. Each row's classification matched an independent owner/executable/type
check and each displayed balance equalled the exact `getBalance` lamports.

**Owner run, 2026-12-13, commit `b98f8ab`, Windows, Node 22, live mainnet:** the expanded matrix found every
target type (8 blocks, 2 skipped slots, 5 failed and 15 successful non-vote transactions, 10 token accounts,
5 XDEX pools) and passed **46 / 46** checks in Chromium. The 67-account re-run passed again. Status: **COMPLETE**.
Two test-harness problems surfaced on the way and were fixed in the tests, not the app (PRs 9 and 10): labels
drawn in capitals by CSS defeated a case-sensitive wait, and a busy pool-vault token account changed between the
test's RPC read and the page's read (each account now gets up to three tries against RPC reads taken just before
and after the page; a mismatch while the balance holds still fails at once).

## 9. Security audit

`npm audit`: **0** (was 1 critical, 3 high), all and production, re-checked 12 Dec afternoon.

Reviewed in the 9.5 pass:

| Area | Finding | Status |
| --- | --- | --- |
| Backend errors and logging | Generic 500s, fixed error codes, no request data, secrets or upstream bodies logged (`entry.ts`, `http.ts`) | Pass |
| Request bodies | Hard byte cap while streaming, JSON objects only | Pass |
| Rate limits | Keyed on the platform's `cf-connecting-ip`; `x-forwarded-for` deliberately ignored | Pass |
| AI functions | Sign-in required; per-user, per-IP and global daily quotas reserved before the model call; fail closed without an atomic store; strict input allowlists; model output validated | Pass |
| SSRF (token and validator images) | Hostname, resolved-address and redirect checks. Residual: DNS rebinding between check and fetch cannot be pinned from code (documented in `ssrf.ts`) | Pass, residual Low |
| CORS | Narrowed 13 Dec: echoes only `https://x1space.xyz`, `https://www.x1space.xyz`, this app's own Base44 hosts (`x1space.base44.app`, `6925a01e5ef12e2172de9257.base44.app`, `<name>--6925a01e5ef12e2172de9257.base44.app` previews) and any extra origins in `ALLOWED_ORIGINS`. Other `*.base44.app` apps and plain-http origins are refused. `localhost` and `127.0.0.1` are allowed only when `ALLOW_LOCAL_ORIGINS=true`, which only the local dev server sets; it is not a deployed secret. Unit-tested (`tests/backend/core.test.ts`) | Fixed in code; live after the owner merges and Base44 redeploys the functions |
| Untrusted links and images | `safeUrl`, `rel="noopener noreferrer"`, `referrerPolicy="no-referrer"`; mint now validated (S1), link values encoded (S2) | Pass |
| Stored data | Only preferences and watchlists in `localStorage`; no tokens or keys | Pass |
| Bundle | No credential patterns, 0 source maps | Pass |
| Production headers | Set by Base44. Owner's run at `f048e07`: HSTS, nosniff, framing protection, Referrer-Policy and Permissions-Policy sent; no version leaks (production check 13 / 13) | Pass |
| Content-Security-Policy | Base44 cannot send a CSP header, so the policy is the `<meta http-equiv>` tag in `index.html` (`default-src 'self' https:`, `object-src 'none'`, `frame-src 'none'`, `base-uri` and `form-action 'self'`). Residual: `script-src` still allows `'unsafe-inline'` and `https:` because Base44 injects its own scripts; a stricter policy needs Base44's script list | Pass, residual Low |

## 10. Test results (continuation session, offline)

- **Full pass, owner's machine, `f048e07`, 13 Dec (Windows, Node 22, live mainnet):** all 17 stages of
  `scripts/verify-all.mjs` pass, including browser 95 / 95, detail routes 38 / 38, expanded matrix 46 / 46,
  the 67-account re-run and the production check **13 / 13** (Permissions-Policy header; CSP from the meta tag).
- **CORS change, this sandbox, 13 Dec (`claude/owner-items`):** ESLint and typecheck pass; Vitest **489 / 489**
  (one new test for the local-origin switch). Needs the owner's next `verify-all` run to confirm in the browser.

- ESLint: 0 errors, 6 warnings · TypeScript: pass · Build: pass
- Vitest: **488 / 488** (baseline 416 / 417), including server-side renders of every account panel with live-captured accounts (`tests/frontend/panels.test.jsx`)
- Owner's Windows run at `e6710bb`: ESLint 0 errors / 6 warnings, typecheck pass, build pass, Vitest **488 / 488**, `npm audit` 0 (all and production), bundle credential scan clean, 0 source maps
- Live accuracy suite (`tests/live`): **not run** — X1 RPC unreachable from this sandbox; the owner's first attempt used WSL with Node 18 and never selected the live tests (environment, not app); `scripts/verify-all.mjs` fixes this
- Browser suites (`tests/e2e`, Chromium/Firefox/WebKit): **not run** (no browser could be downloaded in the sandbox; the owner's first attempt refused to start under Node 18)
- **Owner's full run, `c8a7d05`, Windows, Node 22, live mainnet (12 Dec 15:38 Qatar):** ESLint, typecheck, build, 488 unit tests, both audits, live smoke, **live accuracy**, X1 View 26/26, keyboard 7/7, SEO 16/16, performance and RPC cost, network/credential audit and bundle scan all **pass**. Browser suite 93/95, detail routes 35/38, account matrix 65/67. The five failures and their fixes (PR "Fix the five failures from the owner's full run"): a test that assumed a filter always has results; a test that read the navigation before a lazily loaded page finished; a future-slot block page that waited on a slow `getBlock` (now answered from the chain tip); an invalid definition list on the address page (hint moved into the `dd`, now unit-tested); two audited vote accounts closed on chain since the audit (now confirmed independently and reported as CLOSED, not failed).
- Matrix re-run script dry-run against a local stub built from the fixtures: mechanics verified (a deliberately wrong row fails); **not a live result**
- **Final run, owner's machine, `b98f8ab`, 13 Dec (Windows, Node 22, live mainnet):** ESLint, typecheck, build,
  Vitest, both `npm audit` runs, live smoke, live accuracy, browser suite **95 / 95**, detail routes **38 / 38**,
  X1 View 26 / 26, keyboard 7 / 7, SEO 16 / 16, performance and RPC cost, network/credential audit, expanded
  matrix **46 / 46**, bundle scan (0 source maps) and the 67-account re-run all **pass**. Production check
  **11 / 13**: Content-Security-Policy and Permissions-Policy are not sent by the Base44 host (owner decision).
  The map test's raw-address check counts only public addresses; the run found none outside text that validator
  operators published about themselves.
- **9.5 pass, this sandbox, 12 Dec afternoon:** ESLint 0 errors, **0 warnings**; typecheck pass; build pass; Vitest **488 / 488**; `npm audit` 0. The new matrix and production checks parse and are wired into the runner; they need the network and a browser, so they have **not run yet**

## 11. Performance and accessibility

Owner's run at `c8a7d05`: performance and RPC cost, keyboard 7 / 7 and X1 View 26 / 26 pass; axe found one
definition-list violation, fixed in PR 7.

First-load JavaScript (the entry script plus everything `index.html` preloads, gzip), measured on the build:
**406 KB before P1, 173 KB after**. The entry chunk went from 492 KB to 223 KB raw. The PDF export (`jspdf`,
`html2canvas`) and the chart library now load only on the pages that use them. Core Web Vitals on the production
site are not measured.

## 12. SEO / GEO / AEO

D5 and D6 closed and tested. Child sitemaps unchanged apart from the Glossary entry. Live robots.txt,
sitemap, canonical, title and description verified on x1space.xyz by the production check (`f048e07`).
`robots.txt` names `https://x1space.xyz/sitemap.xml`, a sitemap index of `sitemap-pages.xml` (16 pages) and
`sitemap-validators.xml` (336 validators, a snapshot). Search Console submission is the owner's step
(`docs/seo/SEARCH_CONSOLE.md`); not yet confirmed.

## 13. Legal documents

Ready for owner approval in `docs/legal/LEGAL_DRAFTS_2026-12.md`, with the operator name and contact the owner
gave on 13 Dec. Still open: postal address (optional), Vercel Analytics keep or drop, confirming the AI model
terms Base44 applies, effective date, and written approval to publish. No routes added; nothing published.

## 14. Environment blockers

The continuation sandbox could not reach `rpc.mainnet.x1.xyz`, `rpc.x1galaxy.io`, `api.xdex.xyz`,
`api.x1.ninja`, `get.geojs.io` or `x1space.xyz`. The original session could reach only the X1 RPC.

## 15. Owner actions (commands to run on a networked machine)

Any shell, Windows PowerShell included (Node 20 or newer):

```
git fetch origin
git checkout main
git pull
npm ci
npm i --no-save playwright
npx playwright install chromium
node scripts/verify-all.mjs     # lint, types, build, unit, live, browser, SEO, perf, network audit, then the 67-account re-run
```

`scripts/verify-all.sh` still works in a Linux or macOS bash. On Windows, run the Node version
rather than `bash`, which may start WSL with a different Node.

Both write `docs/upgrade/verify-log.txt`; the matrix re-run writes
`docs/audit/2026-12-12-remediation/requalify.json` and exits 1 if any of the 67 audited accounts is
classified differently from an independent owner/executable/type check or shows a balance that is
not the exact lamports value. (The baseline `docs/audit/2026-12-12-baseline/*.mjs` scripts contain
sandbox paths and are kept as evidence only.)

The runner now also runs the expanded live matrix (§8) and a read-only check of the production site's headers,
`robots.txt`, `sitemap.xml` and canonical tag (`tests/e2e/prod.mjs`, writes `prod-check.json`).

Still the owner's: confirm the sitemap in Google Search Console, give the operator details, decide on Vercel
Analytics and the AI provider terms for the legal pages, and decide on a CSP once the production check shows what
Base44 serves.

## 16. Scorecard (evidence-based)

| Category | Baseline | Now | Evidence | What would justify more |
| --- | --- | --- | --- | --- |
| Blockchain data accuracy | 7.0 | 9.5 | 67 / 67 audit accounts and expanded matrix 46 / 46 on live mainnet (`b98f8ab`); live accuracy suite passes | — |
| Wallet explorer | 6.0 | 9.5 | Clean browser run 95 / 95 and detail routes 38 / 38 on current `main`; 10 wallets exact in the 67-account run | — |
| Token explorer | 6.5 | 9.5 | 10 token accounts exact in the matrix, SPL and Token-2022 mints correct, prices and pool totals agree with XDEX | — |
| Program explorer | 4.5 | 9.5 | 13 program rows and 5 Program Data correct live; clean browser run | — |
| Transaction explorer | 9.0 | 9.5 | 5 failed and 15 successful transactions, 8 blocks and 2 skipped slots match the RPC in the matrix | — |
| Performance | — | 9.0 | Perf check passes; first-load JS cut from 406 to 173 KB gzip (P1) | Core Web Vitals measured on production |
| Security | 7.0 | 9.0 | 0 advisories, hardened backend (§9); production check 13 / 13 at `f048e07` (HSTS, nosniff, framing, Referrer-Policy, Permissions-Policy, meta CSP); CORS narrowed and unit-tested | CORS confirmed live after deploy, and a CSP without `'unsafe-inline'` / `https:` in `script-src` (needs Base44's script list) |
| SEO | 7.0 | 9.0 | SEO metadata 16 / 16; live robots.txt, sitemap, canonical, title and description verified on x1space.xyz | Sitemap confirmed in Google Search Console |
| Production readiness | 6.5 | 8.5 | All 17 automated stages pass on `main` (`f048e07`), live mainnet, real browser | Published legal pages and the sitemap confirmed in Search Console |

Five categories now reach 9.5 on evidence from the owner's run. Performance, security, SEO and production readiness
stay below 9.5 because what they need is a hosting setting, a published legal page or an external confirmation, not
a code change. A score is raised only when the evidence in its row exists.

## 17. Verdict

**HOLD.** On current `main` (`f048e07`) every automated check passes, the production check included, against live mainnet in a real browser,
including the expanded matrix, and no known blockchain inaccuracy or critical security issue remains in the code.
The release stays on HOLD for owner items that no code change can close:

1. ~~Content-Security-Policy and Permissions-Policy headers on the Base44 host (production check 11 / 13).~~
   13 Dec, with the owner's yes: Base44's "restrict browser features" setting turned on for the app, so the
   published site sends a restrictive Permissions-Policy (camera, microphone, location, payment and USB for the site
   only; magnetometer and gyroscope off). The app uses none of these. Base44 does not let an app set a CSP response
   header, so the site's CSP stays in its `<meta http-equiv>` tag, and the production check now accepts that and
   says so. Confirmed by the owner's run at `f048e07`: production check 13 / 13.
2. Legal pages: operator name and contact filled in from the owner (13 Dec). Still needed: Vercel Analytics keep or
   drop, the AI model terms, effective date, and the owner's written approval; then add the routes and publish.
3. ~~CORS: keep or narrow the `*.base44.app` and localhost origins (§9).~~ Narrowed in code (§9); confirm with the
   next `verify-all` run after merge.
4. Verify x1space.xyz in Google Search Console and submit `https://x1space.xyz/sitemap.xml` (owner's Google account).

Do not publish to Base44 production until the owner approves.
