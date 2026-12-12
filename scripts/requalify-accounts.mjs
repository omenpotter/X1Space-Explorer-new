// Re-runs the 2026-12-12 audit matrix against the NEW account code and live X1 mainnet RPC (read-only).
//
//   npx vite-node -c vitest.config.js scripts/requalify-accounts.mjs
//
// For every address in docs/audit/2026-12-12-baseline/matrix.json it loads the account the way the address page does
// (src/lib/x1/account/loader.js), compares the classification with an independent check of owner, executable flag and
// parsed type, and compares the displayed XNT balance with the exact lamports string from the RPC.
// An audited account that has since been closed on chain is re-checked independently (raw getAccountInfo and
// getBalance). If both confirm it is gone, the new code's "nonexistent" is correct: the row is reported as CLOSED,
// not as a failure. Writes docs/audit/2026-12-12-remediation/requalify.json. Exit code 1 if any row disagrees.
import fs from 'node:fs';

// ProgramDecoder pulls in UI modules that read `window` at import time; Node has none.
Object.assign(globalThis, { window: globalThis.window ?? globalThis, self: globalThis.self ?? globalThis, top: globalThis.top ?? globalThis });
const { parseJsonLossless, bigintReplacer } = await import('../src/lib/x1/lossless.js');
const { loadAccount } = await import('../src/lib/x1/account/loader.js');
const { formatXnt } = await import('../src/components/transactions/ProgramDecoder.jsx');

const RPC = process.env.RPC_URL || 'https://rpc.mainnet.x1.xyz';
const MATRIX = process.env.MATRIX || 'docs/audit/2026-12-12-baseline/matrix.json';
const OUT = process.env.OUT || 'docs/audit/2026-12-12-remediation/requalify.json';

/** Classification the new code must produce for each independently established truth from the audit. */
export const EXPECTED = {
  'wallet/system': ['wallet'],
  'spl-mint': ['mint'],
  't22-mint': ['mint'],
  'spl-account': ['token-account'],
  't22-account': ['token-account'],
  'program(upgradeable)': ['program'],
  'program(other loader)': ['native-program', 'loader-program'],
  'loader-owned:programData': ['program-data'],
  'stake:delegated': ['stake'],
  'vote:vote': ['vote'],
  nonexistent: ['nonexistent'],
};

/** Exact XNT string from a lamports integer string, with no floating point anywhere. */
export function exactXnt(lamportsText) {
  const s = String(lamportsText).padStart(10, '0');
  const whole = s.slice(0, -9).replace(/^0+(?=\d)/, '');
  const frac = s.slice(-9).replace(/0+$/, '');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${frac ? '.' + frac : ''}`;
}

let id = 0;
async function rpc(method, params) {
  const res = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  const text = await res.text();
  const body = parseJsonLossless(text);
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}
/** Same shape as rpcClient's rpcCall, which loadAccount expects. */
const rpcCall = (method, params) => rpc(method, params);

async function main() {
  const matrix = JSON.parse(fs.readFileSync(MATRIX, 'utf8'));
  const epoch = (await rpc('getEpochInfo', [])).epoch;
  const rows = [];
  for (const r of matrix.rows) {
    const row = { group: r.group, address: r.addr, truth: r.truth };
    try {
      const loaded = await loadAccount(r.addr, rpcCall, { currentEpoch: Number(epoch) });
      if (loaded.status !== 'ok') throw new Error(loaded.error || loaded.status);
      const c = loaded.classification;
      row.slot = loaded.slot;
      row.kind = c.kind;
      row.kindOk = (EXPECTED[r.truth] || []).includes(c.kind);
      if (!row.kindOk && c.kind === 'nonexistent' && r.truth !== 'nonexistent') {
        const info = await rpc('getAccountInfo', [r.addr, { encoding: 'base64' }]);
        const bal = await rpc('getBalance', [r.addr]);
        if (info?.value === null && String(bal?.value) === '0') {
          row.closedSinceAudit = true;
          row.kindOk = true;
        }
      }
      if (c.kind !== 'nonexistent') {
        const bal = await rpc('getBalance', [r.addr]);
        const raw = typeof bal.value === 'bigint' ? bal.value.toString() : String(bal.value);
        row.lamports = raw;
        row.shown = formatXnt(typeof bal.value === 'bigint' ? bal.value : BigInt(raw));
        row.exact = exactXnt(raw);
        row.balanceOk = row.shown === row.exact;
      } else row.balanceOk = true;
      if (c.kind === 'program-data') row.decodedOk = typeof c.decoded?.slot === 'bigint' && (c.decoded.immutable || !!c.decoded.upgradeAuthority);
      if (c.kind === 'mint') row.decodedOk = typeof c.decoded?.supplyRaw === 'bigint' && Number.isInteger(c.decoded.decimals);
      if (c.kind === 'token-account') row.decodedOk = !!c.decoded?.mint && !!c.decoded?.owner && typeof c.decoded.amountRaw === 'bigint';
      if (c.kind === 'stake') row.decodedOk = !!c.decoded;
      row.pass = row.kindOk && row.balanceOk && row.decodedOk !== false;
    } catch (e) {
      row.pass = false;
      row.error = String(e?.message || e);
    }
    rows.push(row);
    console.log(`${row.pass ? (row.closedSinceAudit ? 'CLOSED' : 'PASS') : 'FAIL'}  ${r.group.padEnd(14)} ${r.addr.slice(0, 8)}  ${row.kind ?? '-'}  ${row.shown ?? ''}${row.error ? '  ' + row.error : ''}`);
  }
  const failed = rows.filter((x) => !x.pass).length;
  const closed = rows.filter((x) => x.closedSinceAudit).length;
  fs.mkdirSync('docs/audit/2026-12-12-remediation', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ rpc: RPC, at: new Date().toISOString(), commitment: 'node default', total: rows.length, failed, closedSinceAudit: closed, rows }, bigintReplacer, 1));
  console.log(`\n${rows.length - failed}/${rows.length} rows pass${closed ? ` (${closed} closed on chain since the audit, confirmed independently)` : ''}. Written to ${OUT}`);
  process.exitCode = failed ? 1 : 0;
}

if (!process.env.REQUALIFY_NO_RUN) await main();
