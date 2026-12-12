# X1 Space Explorer — remediation and re-qualification report

Date: 2026-12-12 · Branch: `claude/focused-babbage-d3cifc`, merged by the owner into `main` as `e6710bb` · Baseline: `a7e0429`
Audit evidence: `docs/audit/2026-12-12-baseline/` (report, `matrix.json`, `tx.json`, scripts)

## Release verdict: **HOLD**

The code fixes for every confirmed defect (D1–D11) are on `main` and every offline check is green.
On the owner's machine (12 Dec, `e6710bb`) the 67-account audit matrix re-ran against live mainnet
with **67 / 67** correct classifications and exact balances (§8). The release stays on HOLD because
the browser suites, the live smoke/accuracy suites, the expanded matrix targets and the production,
XDEX, failover-RPC and geolocation checks have not yet produced a result. The owner-side commands in
§15 close these gaps. No score below is raised beyond what the evidence supports.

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
failed transactions, 5 XDEX pools) against the new code. Status: **INCOMPLETE**.

**Owner run, 2026-12-12 12:18 (Asia/Qatar 15:18), commit `e6710bb`, Windows, live mainnet RPC:**
`scripts/requalify-accounts.mjs` re-ran all 67 rows of `docs/audit/2026-12-12-baseline/matrix.json`
through the new account loader: **67 / 67 PASS** — 10 wallets, 10 SPL mints, 10 Token-2022 mints,
7 token accounts, 13 program rows (native, loader and upgradeable), 5 Program Data, 5 stake, 5 vote,
2 non-existent addresses. Each row's classification matched an independent owner/executable/type
check and each displayed balance equalled the exact `getBalance` lamports.

## 9. Security advisories

`npm audit`: **0** (was 1 critical, 3 high). Fixed with lockfile-only, semver-compatible updates.

## 10. Test results (continuation session, offline)

- ESLint: 0 errors, 6 warnings · TypeScript: pass · Build: pass
- Vitest: **488 / 488** (baseline 416 / 417), including server-side renders of every account panel with live-captured accounts (`tests/frontend/panels.test.jsx`)
- Owner's Windows run at `e6710bb`: ESLint 0 errors / 6 warnings, typecheck pass, build pass, Vitest **488 / 488**, `npm audit` 0 (all and production), bundle credential scan clean, 0 source maps
- Live accuracy suite (`tests/live`): **not run** — X1 RPC unreachable from this sandbox; the owner's first attempt used WSL with Node 18 and never selected the live tests (environment, not app); `scripts/verify-all.mjs` fixes this
- Browser suites (`tests/e2e`, Chromium/Firefox/WebKit): **not run** (no browser could be downloaded in the sandbox; the owner's first attempt refused to start under Node 18)
- **Owner's full run, `c8a7d05`, Windows, Node 22, live mainnet (12 Dec 15:38 Qatar):** ESLint, typecheck, build, 488 unit tests, both audits, live smoke, **live accuracy**, X1 View 26/26, keyboard 7/7, SEO 16/16, performance and RPC cost, network/credential audit and bundle scan all **pass**. Browser suite 93/95, detail routes 35/38, account matrix 65/67. The five failures and their fixes (PR "Fix the five failures from the owner's full run"): a test that assumed a filter always has results; a test that read the navigation before a lazily loaded page finished; a future-slot block page that waited on a slow `getBlock` (now answered from the chain tip); an invalid definition list on the address page (hint moved into the `dd`, now unit-tested); two audited vote accounts closed on chain since the audit (now confirmed independently and reported as CLOSED, not failed).
- Matrix re-run script dry-run against a local stub built from the fixtures: mechanics verified (a deliberately wrong row fails); **not a live result**

## 11. Performance and accessibility

Not measured. Largest JS chunks: `index` 492 KB, `charts` 417 KB, `jspdf` 400 KB (raw sizes; gzip not measured). Core Web Vitals and accessibility audits remain owner-side (§15).

## 12. SEO / GEO / AEO

D5 and D6 closed and tested. Child sitemaps unchanged apart from the Glossary entry. Live robots,
canonical and Search Console state: unverified.

## 13. Legal documents

Drafts only, in `docs/legal/LEGAL_DRAFTS_2026-12.md`. Owner decisions needed: operator details,
Vercel Analytics keep/remove, AI provider terms, effective date. No routes added.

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

Then: check security headers on x1space.xyz (Base44 may not serve `vercel.json`), confirm Search
Console sitemap status, and approve or edit the legal drafts.

## 16. Scorecard (evidence-based)

| Category | Baseline | Now | Why not higher |
| --- | --- | --- | --- |
| Blockchain data accuracy | 7.0 | 9.0 | 67 / 67 audit accounts correct on live mainnet; expanded targets (failed tx, skipped slots, XDEX pools) not re-run |
| Wallet explorer | 6.0 | 8.5 | Pagination, stake, holdings done; not browser-tested |
| Token explorer | 6.5 | 8.0 | FDV/labels fixed; XDEX live data unverified |
| Program explorer | 4.5 | 8.0 | Program Data, upgrade authority, immutability, paginated history; no browser test |
| Transaction explorer | 9.0 | 9.0 | Unchanged core; failed-tx and skipped-slot cases still not live-verified |
| Security | 7.0 | 8.5 | 0 advisories, RPC identity check; production headers unverified |
| SEO | 7.0 | 8.0 | D5/D6 closed; live state unverified |
| Production readiness | 6.5 | 7.5 | Browser, live and legal items open |

No category reaches 9.5 yet; the remaining gap is verification, not known defects.

## 17. Verdict

**HOLD** pending §15. No known material blockchain inaccuracy remains in the code under test, but
that claim is not yet proven against the expanded live matrix or in a real browser. Do not merge to
`main` or publish to Base44 until those runs pass and the owner approves.
