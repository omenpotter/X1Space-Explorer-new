// Bounded, testable read helpers for the account pages. Each takes an `rpc(method, params, key, ttl, opts)` function
// so tests can inject a stub. Nothing here scans an unbounded set unless the caller asked for it explicitly
// (`countMintHolders`), and every list reports whether it is complete.
import { PROGRAM } from './constants';
import { base58Encode, base58Decode } from './base58';
import { decodeMint, decodeProgramDataHeader, decodeStake, decodeTokenAccount, base64ToBytes } from './decoders';
import { deriveAssociatedTokenAddress, verifyPda } from './pda';
import { exactDelta, toBigInt } from '../lossless';

export const SIGNATURE_PAGE = 25;
export const MAX_HISTORY = 1000;
const TOKEN_PROGRAMS = [PROGRAM.token, PROGRAM.token2022];
const L = { lossless: true };

// ---- signature history (cursor pagination) ------------------------------------------------------------------

/**
 * One page of signatures, newest first. `before` is the last signature of the previous page.
 * The page is complete (no older history) only when the node returns fewer rows than asked for.
 */
export async function fetchSignaturePage(rpc, address, { before = null, limit = SIGNATURE_PAGE } = {}) {
  const cfg = { limit, ...(before ? { before } : {}) };
  const rows = await rpc('getSignaturesForAddress', [address, cfg], null, 'short', L);
  const items = Array.isArray(rows) ? rows : [];
  return { items, cursor: items.length ? items[items.length - 1].signature : before, exhausted: items.length < limit };
}

/** Append a page to an existing list, dropping signatures already present (a node may repeat the boundary row). */
export function mergeSignatures(existing, incoming) {
  const seen = new Set(existing.map((r) => r.signature));
  const fresh = [];
  for (const r of incoming) {
    if (r?.signature && !seen.has(r.signature)) {
      seen.add(r.signature);
      fresh.push(r);
    }
  }
  return [...existing, ...fresh];
}

/**
 * What one transaction did to one address. `tx` is the output of normalizeTransaction.
 * Native amounts are exact (number when safe, bigint otherwise). For a failed transaction no transfer took place:
 * only the fee is charged, and that is all that is reported.
 */
export function summarizeForAddress(tx, address) {
  const idx = tx.accounts.findIndex((a) => a.address === address);
  const acct = idx >= 0 ? tx.accounts[idx] : null;
  const feePayer = tx.feePayer === address;
  const fee = feePayer && Number.isFinite(tx.feeLamports) ? BigInt(tx.feeLamports) : 0n;
  const total = acct && acct.delta !== null ? BigInt(acct.delta) : null;
  let net = null; // balance change excluding the fee this address paid
  if (total !== null) net = tx.success === false ? 0n : total + fee;
  const tokens = tx.success === false ? [] : tx.tokenChanges.filter((t) => t.owner === address || t.account === address);
  let direction = 'none';
  if (net !== null && net > 0n) direction = 'in';
  else if (net !== null && net < 0n) direction = 'out';
  else if (tokens.some((t) => t.delta > 0n)) direction = tokens.some((t) => t.delta < 0n) ? 'swap' : 'in';
  else if (tokens.some((t) => t.delta < 0n)) direction = 'out';
  const direct = tx.instructions.filter((i) => i.programId === address).length;
  const viaCpi = tx.instructions.reduce((n, i) => n + i.inner.filter((x) => x.programId === address).length, 0);
  return {
    success: tx.success,
    feePaid: feePayer ? fee : null,
    nativeNet: net === null ? null : exactDelta(0, net),
    nativeTotal: total === null ? null : exactDelta(0, total),
    tokens,
    direction,
    programs: tx.programIds,
    innerPrograms: tx.innerProgramIds,
    invokedDirectly: direct,
    invokedViaCpi: viaCpi,
  };
}

// ---- token holdings -----------------------------------------------------------------------------------------

/** All token accounts of a wallet under both token programs. Each program's failure is reported, not hidden. */
export async function fetchHoldings(rpc, owner) {
  const settled = await Promise.allSettled(TOKEN_PROGRAMS.map((programId) => rpc('getTokenAccountsByOwner', [owner, { programId }, { encoding: 'jsonParsed' }], null, 'short', L)));
  const accounts = [];
  const failedPrograms = [];
  settled.forEach((res, i) => {
    const programId = TOKEN_PROGRAMS[i];
    if (res.status !== 'fulfilled') {
      failedPrograms.push(programId);
      return;
    }
    for (const entry of res.value?.value || []) {
      const info = entry?.account?.data?.parsed?.info;
      if (entry?.account?.data?.parsed?.type !== 'account' || !info?.mint) continue;
      const d = decodeTokenAccount(info, programId);
      if (d.amountRaw === null) continue;
      accounts.push({ account: entry.pubkey, ...d });
    }
  });
  return { accounts, failedPrograms, complete: failedPrograms.length === 0 };
}

/** Marks which token accounts are the wallet's associated token account for their mint (re-derived, not assumed). */
export async function markAssociated(owner, accounts) {
  return Promise.all(accounts.map(async (a) => {
    const derived = await deriveAssociatedTokenAddress(owner, a.mint, a.program, PROGRAM.associatedToken);
    return { ...a, isAssociated: !!derived && derived.address === a.account };
  }));
}

/**
 * Of the non-empty single-unit holdings (decimals 0, balance 1), which belong to a mint with supply 1 and no mint
 * authority. That is "NFT-like": it says nothing about collection membership, creator or authenticity.
 */
export async function findNftLike(rpc, accounts, cap = 100) {
  const cands = accounts.filter((a) => a.decimals === 0 && a.amountRaw === 1n).slice(0, cap);
  if (!cands.length) return { nftLike: new Set(), checked: 0, capped: false };
  const mints = [...new Set(cands.map((a) => a.mint))];
  const res = await rpc('getMultipleAccounts', [mints, { encoding: 'jsonParsed' }], null, 'short', L);
  const out = new Set();
  (res?.value || []).forEach((acc, i) => {
    const info = acc?.data?.parsed?.info;
    if (acc?.data?.parsed?.type === 'mint' && info?.decimals === 0 && String(info.supply) === '1' && !info.mintAuthority) out.add(mints[i]);
  });
  return { nftLike: out, checked: mints.length, capped: accounts.filter((a) => a.decimals === 0 && a.amountRaw === 1n).length > cap };
}

// ---- stake relationships ------------------------------------------------------------------------------------

/** Stake accounts where `wallet` is the staker (offset 12) or the withdrawer (offset 44). */
export async function fetchStakeRelations(rpc, wallet, currentEpoch) {
  const q = (offset) => rpc('getProgramAccounts', [PROGRAM.stake, { encoding: 'jsonParsed', filters: [{ memcmp: { offset, bytes: wallet } }] }], null, 'short', L);
  const [asStaker, asWithdrawer] = await Promise.allSettled([q(12), q(44)]);
  const byKey = new Map();
  const add = (res) => {
    if (res.status !== 'fulfilled') return;
    for (const e of Array.isArray(res.value) ? res.value : []) {
      if (!byKey.has(e.pubkey)) byKey.set(e.pubkey, { address: e.pubkey, lamports: e.account.lamports, ...decodeStake(e.account.data?.parsed, currentEpoch) });
    }
  };
  add(asStaker);
  add(asWithdrawer);
  return { accounts: [...byKey.values()], complete: asStaker.status === 'fulfilled' && asWithdrawer.status === 'fulfilled' };
}

// ---- mints --------------------------------------------------------------------------------------------------

/** Share of supply in basis points (exact integer arithmetic), or null when supply is zero/unknown. */
export function shareBps(amount, supply) {
  const a = toBigInt(amount);
  const s = toBigInt(supply);
  if (a === null || s === null || s <= 0n) return null;
  return Number((a * 10000n) / s);
}

/** Top token accounts of a mint (at most 20, as the RPC returns) with their owners resolved. */
export async function fetchLargestHolders(rpc, mint, supplyRaw) {
  const res = await rpc('getTokenLargestAccounts', [mint], null, 'short', L);
  const rows = res?.value || [];
  const accountsInfo = rows.length ? await rpc('getMultipleAccounts', [rows.map((r) => r.address), { encoding: 'jsonParsed' }], null, 'short', L) : { value: [] };
  return rows.map((r, i) => ({
    account: r.address,
    amountRaw: toBigInt(r.amount),
    owner: accountsInfo?.value?.[i]?.data?.parsed?.info?.owner ?? null,
    shareBps: shareBps(r.amount, supplyRaw),
  }));
}

/**
 * Exact on-chain holder statistics for one mint. This reads every token account of the mint in one
 * getProgramAccounts call (owner + amount only), so it is run only when the user asks for it.
 * `complete` is true because the node returned the full filtered set; a failure throws and nothing partial is shown.
 */
export async function countMintHolders(rpc, mint, tokenProgram, { timeoutMs = 30000 } = {}) {
  /** @type {any[]} */
  const filters = [{ memcmp: { offset: 0, bytes: mint } }];
  if (tokenProgram === PROGRAM.token) filters.push({ dataSize: 165 });
  const rows = await rpc('getProgramAccounts', [tokenProgram, { encoding: 'base64', dataSlice: { offset: 32, length: 40 }, filters }], null, 'short', { timeoutMs });
  const owners = new Set();
  let nonZero = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const b = base64ToBytes(r.account.data[0]);
    if (!b || b.length < 40) continue;
    const amount = new DataView(b.buffer, b.byteOffset, b.byteLength).getBigUint64(32, true);
    if (amount > 0n) {
      nonZero++;
      owners.add(base58Encode(b.slice(0, 32)));
    }
  }
  return { tokenAccounts: rows.length, nonZeroAccounts: nonZero, uniqueHolders: owners.size, complete: true };
}

// ---- programs -----------------------------------------------------------------------------------------------

/** Program Data header and balance for an upgradeable program, plus proof the address is the derived one. */
export async function fetchProgramDataInfo(rpc, programId, programDataAddress) {
  const [res, lite] = await Promise.all([
    rpc('getAccountInfo', [programDataAddress, { encoding: 'base64', dataSlice: { offset: 0, length: 45 } }], null, 'short', L),
    rpc('getAccountInfo', [programDataAddress, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }], null, 'short', L),
  ]);
  const v = res?.value;
  if (!v) return { found: false };
  const header = decodeProgramDataHeader(base64ToBytes(v.data[0]));
  const pid = base58Decode(programId);
  const derived = pid ? await verifyPda(programDataAddress, [pid], PROGRAM.bpfLoaderUpgradeable) : { isPda: false };
  return { found: true, header, lamports: v.lamports, space: lite?.value?.space ?? v.space ?? null, derivedFromProgram: derived.isPda, slot: res.context?.slot };
}

/** The program that points at a Program Data account, found with one tightly filtered scan (36-byte program accounts). */
export async function findProgramForProgramData(rpc, programDataAddress) {
  const rows = await rpc('getProgramAccounts', [PROGRAM.bpfLoaderUpgradeable, { encoding: 'base64', dataSlice: { offset: 0, length: 0 }, filters: [{ dataSize: 36 }, { memcmp: { offset: 4, bytes: programDataAddress } }] }], null, 'short', L);
  const hit = Array.isArray(rows) && rows.length === 1 ? rows[0].pubkey : null;
  return { program: hit, ambiguous: Array.isArray(rows) && rows.length > 1 };
}

export { decodeMint };
