// Typed decoders. Each takes data already returned by the RPC (jsonParsed or raw bytes) and returns plain
// objects with exact values: raw token amounts, lamports and epochs are decimal strings or bigint, never doubles.
import { base58Encode } from './base58';
import { U64_MAX } from './constants';

const big = (v) => {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' && Number.isSafeInteger(v)) return BigInt(v);
  if (typeof v === 'string' && /^\d+$/.test(v)) return BigInt(v);
  return null;
};

/** Decode base64 account data (as returned with encoding "base64") to bytes. */
export function base64ToBytes(b64) {
  if (typeof b64 !== 'string') return null;
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// ---- token program ------------------------------------------------------------------------------------------

/** @param {any} info parsed.info of a mint */
export function decodeMint(info, tokenProgramId) {
  const supply = big(info?.supply);
  const decimals = Number.isInteger(info?.decimals) ? info.decimals : null;
  const exts = Array.isArray(info?.extensions) ? info.extensions : [];
  const find = (name) => exts.find((e) => e?.extension === name)?.state;
  const transferFee = find('transferFeeConfig');
  const meta = find('tokenMetadata');
  return {
    kind: 'mint',
    program: tokenProgramId,
    decimals,
    supplyRaw: supply,
    isInitialized: info?.isInitialized !== false,
    mintAuthority: info?.mintAuthority ?? null,
    freezeAuthority: info?.freezeAuthority ?? null,
    extensions: exts.map((e) => e?.extension).filter(Boolean),
    transferFee: transferFee ? {
      authority: transferFee.transferFeeConfigAuthority ?? null,
      withdrawAuthority: transferFee.withdrawWithheldAuthority ?? null,
      withheld: big(transferFee.withheldAmount),
      older: transferFee.olderTransferFee ?? null,
      newer: transferFee.newerTransferFee ?? null,
    } : null,
    metadata: meta ? { name: String(meta.name ?? ''), symbol: String(meta.symbol ?? ''), uri: typeof meta.uri === 'string' ? meta.uri : null, updateAuthority: meta.updateAuthority ?? null, source: 'token-2022 extension' } : null,
    metadataPointer: find('metadataPointer') ?? null,
    raw: info,
  };
}

/** @param {any} info parsed.info of a token account */
export function decodeTokenAccount(info, tokenProgramId) {
  const amount = big(info?.tokenAmount?.amount);
  return {
    kind: 'token-account',
    program: tokenProgramId,
    mint: info?.mint ?? null,
    owner: info?.owner ?? null, // the token owner authority, NOT the program that owns the account
    amountRaw: amount,
    decimals: Number.isInteger(info?.tokenAmount?.decimals) ? info.tokenAmount.decimals : null,
    state: info?.state ?? null,
    isNative: !!info?.isNative,
    rentExemptReserve: info?.rentExemptReserve?.amount ? big(info.rentExemptReserve.amount) : null,
    delegate: info?.delegate ?? null,
    delegatedAmountRaw: info?.delegatedAmount?.amount !== undefined ? big(info.delegatedAmount.amount) : null,
    closeAuthority: info?.closeAuthority ?? null,
    extensions: (Array.isArray(info?.extensions) ? info.extensions : []).map((e) => e?.extension).filter(Boolean),
  };
}

export function decodeMultisig(info) {
  return {
    kind: 'multisig',
    required: Number.isInteger(info?.numRequiredSigners) ? info.numRequiredSigners : null,
    valid: Number.isInteger(info?.numValidSigners) ? info.numValidSigners : null,
    signers: Array.isArray(info?.signers) ? info.signers.filter((s) => typeof s === 'string') : [],
  };
}

// ---- system / nonce -----------------------------------------------------------------------------------------

export function decodeNonce(parsed) {
  const info = parsed?.info;
  return {
    kind: 'nonce',
    state: parsed?.type ?? null, // "initialized" | "uninitialized"
    authority: info?.authority ?? null,
    blockhash: info?.blockhash ?? null,
    lamportsPerSignature: info?.feeCalculator?.lamportsPerSignature !== undefined ? big(info.feeCalculator.lamportsPerSignature) : null,
  };
}

// ---- stake --------------------------------------------------------------------------------------------------

/**
 * Stake account. Activation state is derived from the delegation epochs and the current epoch; the RPC does not
 * return a warm-up/cool-down amount here, so partial activation is not computed and the status says so.
 */
export function decodeStake(parsed, currentEpoch = null) {
  const info = parsed?.info;
  const del = info?.stake?.delegation;
  const act = del ? big(del.activationEpoch) : null;
  const deact = del ? big(del.deactivationEpoch) : null;
  let status = 'undelegated';
  if (parsed?.type === 'uninitialized') status = 'uninitialized';
  else if (del && currentEpoch !== null && act !== null && deact !== null) {
    const e = BigInt(currentEpoch);
    if (deact !== U64_MAX && e > deact) status = 'inactive';
    else if (deact !== U64_MAX) status = 'deactivating';
    else if (e <= act) status = 'activating';
    else status = 'active';
  } else if (del) status = 'delegated';
  return {
    kind: 'stake',
    state: parsed?.type ?? null,
    staker: info?.meta?.authorized?.staker ?? null,
    withdrawer: info?.meta?.authorized?.withdrawer ?? null,
    lockup: info?.meta?.lockup ?? null,
    rentExemptReserve: info?.meta?.rentExemptReserve !== undefined ? big(info.meta.rentExemptReserve) : null,
    voter: del?.voter ?? null,
    delegatedLamports: del ? big(del.stake) : null,
    activationEpoch: act,
    deactivationEpoch: deact === U64_MAX ? null : deact,
    creditsObserved: info?.stake?.creditsObserved ?? null,
    status,
    statusNote: del && currentEpoch === null ? 'Current epoch unavailable' : 'Derived from activation/deactivation epochs and the current epoch; warm-up and cool-down fractions are not computed.',
  };
}

// ---- vote ---------------------------------------------------------------------------------------------------

export function decodeVote(parsed) {
  const info = parsed?.info;
  const credits = Array.isArray(info?.epochCredits) ? info.epochCredits : [];
  const last = credits[credits.length - 1];
  return {
    kind: 'vote',
    nodePubkey: info?.nodePubkey ?? null,
    authorizedVoter: info?.authorizedVoters?.[0]?.authorizedVoter ?? null,
    authorizedWithdrawer: info?.authorizedWithdrawer ?? null,
    commission: Number.isFinite(info?.commission) ? info.commission : null,
    rootSlot: info?.rootSlot ?? null,
    lastEpochCredits: last ? { epoch: Number(last.epoch), credits: big(last.credits), previousCredits: big(last.previousCredits) } : null,
    epochsWithCredits: credits.length,
  };
}

// ---- upgradeable loader -------------------------------------------------------------------------------------

export function decodeProgramAccount(parsed) {
  return { kind: 'program', programData: parsed?.info?.programData ?? null };
}

/**
 * ProgramData header from raw bytes (first 45 bytes are enough):
 * u32 variant (3), u64 slot, Option<Pubkey> upgrade authority (1 tag byte + 32 bytes).
 * Returns null when the bytes do not have that layout.
 */
export function decodeProgramDataHeader(bytes) {
  if (!bytes || bytes.length < 13) return null;
  const v = dv(bytes);
  if (v.getUint32(0, true) !== 3) return null;
  const slot = v.getBigUint64(4, true);
  const tag = bytes[12];
  if (tag === 0) return { slot, upgradeAuthority: null, immutable: true };
  if (tag !== 1 || bytes.length < 45) return null;
  return { slot, upgradeAuthority: base58Encode(bytes.slice(13, 45)), immutable: false };
}

// ---- address lookup table -----------------------------------------------------------------------------------

export function decodeLookupTable(parsed) {
  const info = parsed?.info;
  const addresses = Array.isArray(info?.addresses) ? info.addresses : [];
  const deact = info?.deactivationSlot !== undefined ? big(info.deactivationSlot) : null;
  return {
    kind: 'lookup-table',
    authority: info?.authority ?? null,
    addressCount: addresses.length,
    addresses,
    deactivationSlot: deact === null || deact === U64_MAX ? null : deact,
    lastExtendedSlot: info?.lastExtendedSlot !== undefined ? big(info.lastExtendedSlot) : null,
    frozen: !info?.authority,
  };
}

// ---- Metaplex token metadata --------------------------------------------------------------------------------

const readString = (bytes, off) => {
  if (off + 4 > bytes.length) return null;
  const len = dv(bytes).getUint32(off, true);
  if (len > 1024 || off + 4 + len > bytes.length) return null;
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(off + 4, off + 4 + len)).replace(/\0+$/g, '').trim();
  return { text, next: off + 4 + len };
};

/** Metadata account (key byte 4): update authority, mint, name, symbol, uri. Null when the layout does not match. */
export function decodeMetaplexMetadata(bytes) {
  if (!bytes || bytes.length < 69 || bytes[0] !== 4) return null;
  const updateAuthority = base58Encode(bytes.slice(1, 33));
  const mint = base58Encode(bytes.slice(33, 65));
  const name = readString(bytes, 65);
  if (!name) return null;
  const symbol = readString(bytes, name.next);
  if (!symbol) return null;
  const uri = readString(bytes, symbol.next);
  if (!uri) return null;
  return { kind: 'metadata', updateAuthority, mint, name: name.text, symbol: symbol.text, uri: uri.text || null };
}
