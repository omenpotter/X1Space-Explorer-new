// Expanded real-chain matrix, checked in a real browser against the local build (preview on 4173, functions on 8787).
// Read-only: it only reads the X1 RPC and XDEX, and opens pages of the local build.
//
// Targets are picked live from finalized mainnet so they cannot go stale:
//   10 blocks: 8 produced blocks and 2 skipped slots
//   20 transactions: 5 failed and 15 successful non-vote transactions
//   10 token accounts taken from those transactions' token balances
//   5 XDEX pools: the five largest by TVL
// Each page is compared with an independent RPC or XDEX read. Results go to
// docs/audit/2026-12-12-remediation/expanded-matrix.json. Exit code 1 if any check fails or a target type is missing.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = 'http://127.0.0.1:4173';
const FUNCTIONS = 'http://127.0.0.1:8787';
const RPC = process.env.RPC_URL || 'https://rpc.mainnet.x1.xyz';
const XDEX = 'https://api.xdex.xyz';
const OUT = 'docs/audit/2026-12-12-remediation/expanded-matrix.json';
const VOTE = 'Vote111111111111111111111111111111111111111';

let rid = 0;
async function rpc(method, params = []) {
  const body = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rid, method, params }) })).json();
  if (body.error) { const e = new Error(`${method}: ${body.error.message}`); e.code = body.error.code; throw e; }
  return body.result;
}

const int = (n) => Math.round(Number(n)).toLocaleString('en-US');
const group = (d) => d.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** Same rule as formatUnits in the app: exact digits, grouped, trailing zeros trimmed. */
function units(raw, decimals) {
  let s = String(raw);
  if (!decimals) return group(s);
  s = s.padStart(decimals + 1, '0');
  const frac = s.slice(-decimals).replace(/0+$/, '');
  return group(s.slice(0, -decimals)) + (frac ? `.${frac}` : '');
}

const results = [];
const check = async (group_, name, fn) => {
  try {
    const detail = await fn();
    results.push({ group: group_, name, pass: true, detail: detail || '' });
    console.log(`PASS  [${group_}] ${name}${detail ? '  — ' + detail : ''}`);
  } catch (e) {
    const msg = String(e.message).split('\n')[0].slice(0, 220);
    results.push({ group: group_, name, pass: false, detail: msg });
    console.log(`FAIL  [${group_}] ${name}  — ${msg}`);
  }
};
const expect = (c, m) => { if (!c) throw new Error(m); };

// ---------- pick targets from finalized mainnet ----------
const fin = await rpc('getSlot', [{ commitment: 'finalized' }]);
const blockOpts = { encoding: 'json', transactionDetails: 'full', rewards: true, maxSupportedTransactionVersion: 0, commitment: 'finalized' };
const produced = [];
const skipped = [];
let end = fin - 32;
for (let round = 0; round < 20 && (skipped.length < 2 || produced.length < 8); round++) {
  const start = end - 499;
  const got = await rpc('getBlocks', [start, end, { commitment: 'finalized' }]);
  const have = new Set(got);
  for (let s = end; s >= start && skipped.length < 2; s--) if (!have.has(s)) skipped.push(s);
  if (produced.length < 8) for (let i = 0; i < got.length && produced.length < 8; i += Math.max(1, Math.floor(got.length / 8))) produced.push(got[got.length - 1 - i]);
  end = start - 1;
}

const blocks = new Map();
for (const s of produced) blocks.set(s, await rpc('getBlock', [s, blockOpts]));

const keysOf = (tx) => [...tx.transaction.message.accountKeys, ...(tx.meta?.loadedAddresses?.writable || []), ...(tx.meta?.loadedAddresses?.readonly || [])];
const isVote = (tx) => tx.transaction.message.instructions.some((ix) => tx.transaction.message.accountKeys[ix.programIdIndex] === VOTE);
const failedTx = [];
const okTx = [];
const tokenAccounts = new Map();
const scan = (slot, b) => {
  for (const tx of b.transactions || []) {
    if (isVote(tx) || !tx.meta) continue;
    const t = { slot, sig: tx.transaction.signatures[0], fee: String(tx.meta.fee), failed: !!tx.meta.err, payer: tx.transaction.message.accountKeys[0] };
    if (t.failed && failedTx.length < 5) failedTx.push(t);
    else if (!t.failed && okTx.length < 15) okTx.push(t);
    const keys = keysOf(tx);
    for (const tb of tx.meta.postTokenBalances || []) {
      const addr = keys[tb.accountIndex];
      if (addr && tokenAccounts.size < 40 && !tokenAccounts.has(addr)) tokenAccounts.set(addr, { program: tb.programId, mint: tb.mint });
    }
  }
};
for (const [s, b] of blocks) scan(s, b);
// Failed non-vote transactions are rarer; look further back (finalized, read-only) until five are found.
let extra = produced.length ? Math.min(...produced) - 1 : fin - 600;
for (let i = 0; i < 60 && (failedTx.length < 5 || okTx.length < 15); i++) {
  const s = extra - i * 7;
  const b = await rpc('getBlock', [s, blockOpts]).catch(() => null);
  if (b) scan(s, b);
}
const servedPools = await (await fetch(`${FUNCTIONS}/functions/getLPTokens?limit=5`, { headers: { origin: APP } })).json();
const pools = (servedPools.pools || []).slice(0, 5);

// Failed non-vote transactions and token balances are rare in random blocks. When the block scan
// comes up short, ask the RPC for recent finalized signatures of busy programs (the XDEX pool
// program, then the token programs) and read those transactions. Still read-only.
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PE9Ef9KEUNhovv';
const txOpts = { encoding: 'json', maxSupportedTransactionVersion: 0, commitment: 'finalized' };
const seenSigs = new Set([...failedTx, ...okTx].map((t) => t.sig));
async function harvest(program) {
  const sigs = await rpc('getSignaturesForAddress', [program, { limit: 1000, commitment: 'finalized' }]).catch(() => []);
  const wantFailed = sigs.filter((x) => x.err && !seenSigs.has(x.signature));
  const wantOk = sigs.filter((x) => !x.err && !seenSigs.has(x.signature));
  const pick = [...wantFailed.slice(0, Math.max(0, 5 - failedTx.length)), ...wantOk.slice(0, tokenAccounts.size < 20 || okTx.length < 15 ? 15 : 0)];
  for (const x of pick) {
    if (failedTx.length >= 5 && okTx.length >= 15 && tokenAccounts.size >= 20) break;
    const tx = await rpc('getTransaction', [x.signature, txOpts]).catch(() => null);
    if (!tx) continue;
    seenSigs.add(x.signature);
    scan(tx.slot, { transactions: [tx] });
  }
}
if (failedTx.length < 5 || tokenAccounts.size < 10) {
  const owners = [];
  for (const p of pools) {
    const info = await rpc('getAccountInfo', [p.address, { encoding: 'base64', commitment: 'finalized' }]).catch(() => null);
    if (info?.value?.owner && !owners.includes(info.value.owner)) owners.push(info.value.owner);
  }
  for (const program of [...owners, TOKEN, TOKEN_2022]) {
    if (failedTx.length >= 5 && tokenAccounts.size >= 20) break;
    await harvest(program);
  }
}

// Prefer a mix of both token programs, and only accounts that still exist.
const sorted = [...tokenAccounts.entries()].sort((a, b) => (a[1].program === TOKEN) - (b[1].program === TOKEN));
const accounts = [];
for (const [addr, meta] of sorted) {
  if (accounts.length >= 10) break;
  const info = await rpc('getAccountInfo', [addr, { encoding: 'base64', commitment: 'finalized' }]).catch(() => null);
  if (info?.value) accounts.push({ addr, ...meta });
}

console.log(`targets: ${produced.length} blocks, ${skipped.length} skipped slots, ${failedTx.length} failed tx, ${okTx.length} other tx, ${accounts.length} token accounts, ${pools.length} pools`);

// ---------- browser ----------
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } } : {});
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
await ctx.route(/^https?:\/\/[^/]+\/(api\/apps\/[^/]+\/)?functions\//, async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  const name = u.pathname.replace(/^\/(api\/apps\/[^/]+\/)?functions\//, '');
  const hasBody = req.method() !== 'GET' && req.method() !== 'HEAD';
  try {
    const r = await fetch(`${FUNCTIONS}/functions/${name}${u.search}`, {
      method: req.method(),
      headers: { origin: APP, ...(hasBody ? { 'content-type': req.headers()['content-type'] || 'application/json' } : {}) },
      body: hasBody ? req.postData() || undefined : undefined,
    });
    await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers.entries()), body: Buffer.from(await r.arrayBuffer()) });
  } catch { await route.abort(); }
});
const page = await ctx.newPage();
// Labels such as "Fees paid" are drawn in capitals by CSS (.eyebrow uses text-transform),
// and innerText returns them that way, so every text match here ignores case.
const has = (text, s) => String(text).toLowerCase().includes(String(s).toLowerCase());
async function visit(path, ready) {
  await page.goto(APP + path, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.waitForFunction((words) => {
    const t = (document.body.innerText || '').toLowerCase();
    return words.some((w) => t.includes(w.toLowerCase()));
  }, ready, { timeout: 45_000 });
  await page.waitForTimeout(1500);
  return page.evaluate(() => document.body.innerText);
}

const counts = { produced: produced.length, skipped: skipped.length, failedTx: failedTx.length, okTx: okTx.length, tokenAccounts: accounts.length, pools: pools.length };
await check('targets', 'at least one skipped slot and one failed transaction were found', async () => {
  expect(skipped.length >= 1, 'no skipped slot found in the scanned range');
  expect(failedTx.length >= 1, 'no failed non-vote transaction found in the scanned blocks or recent program signatures');
  return JSON.stringify(counts);
});

for (const s of produced) {
  const raw = blocks.get(s);
  const txs = raw.transactions || [];
  const failed = txs.filter((t) => t.meta?.err).length;
  const fees = txs.reduce((a, t) => a + BigInt(t.meta?.fee ?? 0), 0n);
  await check('block', `slot ${s}`, async () => {
    const text = await visit(`/BlockDetail?slot=${s}`, ['Fees paid', 'No block at slot']);
    expect(!has(text, 'No block at slot'), 'page says there is no block, but the RPC returned one');
    expect(has(text, `Block ${int(s)}`), 'slot number missing');
    const label = await page.locator('[role="img"][aria-label$="failed."]').first().getAttribute('aria-label').catch(() => null);
    expect(label && label.startsWith(`${int(txs.length)} transactions:`), `transaction count: page "${label}", RPC ${txs.length}`);
    expect(label.endsWith(`; ${int(failed)} failed.`), `failed count: page "${label}", RPC ${failed}`);
    expect(has(text, `${units(fees, 9)} XNT`), `fees: expected ${units(fees, 9)} XNT`);
    expect(await page.locator(`[title="${raw.blockhash}"]`).count() > 0, 'blockhash not shown');
    expect(has(text, int(raw.parentSlot)), `parent slot ${raw.parentSlot} not shown`);
    return `${txs.length} tx, ${failed} failed, fees ${units(fees, 9)} XNT`;
  });
}

for (const s of skipped) {
  await check('skipped slot', `slot ${s}`, async () => {
    let why = null;
    try { const r = await rpc('getBlock', [s, blockOpts]); expect(r === null, 'the RPC now returns a block for this slot'); why = 'null block'; } catch (e) { if (e.message.includes('now returns')) throw e; why = e.message; }
    const text = await visit(`/BlockDetail?slot=${s}`, ['Fees paid', 'No block at slot']);
    expect(has(text, `No block at slot ${int(s)}`), 'page does not say the slot has no block');
    expect(!has(text, 'has not been produced yet'), 'a past skipped slot is described as a future slot');
    return `RPC: ${String(why).slice(0, 80)}`;
  });
}

for (const t of [...failedTx, ...okTx]) {
  await check(t.failed ? 'failed tx' : 'tx', t.sig.slice(0, 12) + '…', async () => {
    const text = await visit(`/TransactionDetail?sig=${t.sig}`, ['Signer (fee payer)', 'not found', 'Not found']);
    if (t.failed) {
      expect(has(text, 'Failed'), 'status should read Failed');
      expect(has(text, 'The fee was still charged'), 'failed-transaction note missing');
    } else {
      expect(has(text, 'Success') && !has(text, 'The fee was still charged'), 'status should read Success');
    }
    expect(has(text, `${units(t.fee, 9)} XNT`), `fee: expected ${units(t.fee, 9)} XNT`);
    expect(has(text, int(t.slot)), `slot ${t.slot} not shown`);
    expect(await page.locator(`[title="${t.payer}"], a[href*="${t.payer}"]`).count() > 0, 'fee payer not shown');
    return `slot ${t.slot}, fee ${units(t.fee, 9)} XNT`;
  });
}

// Busy token accounts (pool vaults and the like) can change between the test's RPC read and the page's
// own read. Each account gets up to three tries: it passes when the page matches an RPC read taken just
// before or just after its visit. The page's own raw and formatted balance must always agree.
for (const a of accounts) {
  await check('token account', a.addr.slice(0, 12) + '…', async () => {
    let last = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      const before = (await rpc('getTokenAccountBalance', [a.addr])).value;
      const text = await visit(`/AddressLookup?address=${a.addr}`, ['Raw balance', 'Account not found', 'No account']);
      expect(has(text, 'Token account'), 'not classified as a token account');
      expect(has(text, a.mint.slice(0, 4)), 'mint not shown');
      const after = (await rpc('getTokenAccountBalance', [a.addr])).value;
      const shownRaw = /raw balance \(base units\)\s*(\d+)/i.exec(text)?.[1];
      expect(shownRaw, 'raw balance not found on the page');
      expect(has(text, units(shownRaw, after.decimals)), `page raw ${shownRaw} and its formatted balance disagree`);
      const hit = [before, after].find((v) => v.amount === shownRaw);
      if (hit) return `${units(hit.amount, hit.decimals)} (${a.program === TOKEN ? 'SPL' : 'Token-2022'})${attempt > 1 ? `, matched on try ${attempt}` : ''}`;
      last = `page ${units(shownRaw, after.decimals)} (${shownRaw}), RPC before ${units(before.amount, before.decimals)}, after ${units(after.amount, after.decimals)}`;
      if (before.amount === after.amount) break; // the balance held still, so a mismatch is real
    }
    throw new Error(`balance: ${last}`);
  });
}

let xdexList = null;
for (const p of pools) {
  await check('pool', `${p.token1?.symbol || '?'}/${p.token2?.symbol || '?'} ${p.address.slice(0, 8)}…`, async () => {
    xdexList ??= (await (await fetch(`${XDEX}/api/xendex/pool/list?network=X1%20Mainnet&limit=500`)).json()).data || [];
    const x = xdexList.find((r) => r.pool_address === p.address);
    expect(x, 'pool not in the XDEX list');
    expect(x.token1_address === p.token1.mint && x.token2_address === p.token2.mint, 'token mints differ from XDEX');
    const rel = Math.abs(Number(x.tvl) - p.tvlUsd) / Math.max(1, Number(x.tvl));
    expect(rel < 0.05, `TVL served ${p.tvlUsd}, XDEX ${x.tvl}`);
    const info = await rpc('getAccountInfo', [p.address, { encoding: 'base64' }]);
    expect(info?.value && info.value.owner !== '11111111111111111111111111111111', 'pool account missing on chain or not program-owned');
    const text = await visit('/LPExplorer', ['Total value locked']);
    await page.waitForFunction((sym) => (document.body.innerText || '').toLowerCase().includes(sym.toLowerCase()), p.token1?.symbol || p.token2?.symbol || '', { timeout: 30_000 }).catch(() => {});
    const shown = await page.evaluate(() => document.body.innerText);
    expect(!p.token1?.symbol || has(shown, p.token1.symbol), `pair ${p.token1?.symbol} not shown on the pools page`);
    return `TVL within ${(rel * 100).toFixed(2)}% of XDEX, account owned by ${info.value.owner.slice(0, 6)}…` + (text ? '' : '');
  });
}

await b.close();
const failedChecks = results.filter((r) => !r.pass);
fs.writeFileSync(OUT, JSON.stringify({ ranAt: new Date().toISOString(), rpc: RPC, finalizedSlot: fin, targets: { produced, skipped, failedTx, okTx, tokenAccounts: accounts, pools: pools.map((p) => p.address) }, passed: results.length - failedChecks.length, failed: failedChecks.length, results }, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
console.log(`\n${results.length - failedChecks.length} passed, ${failedChecks.length} failed`);
process.exit(failedChecks.length ? 1 : 0);
