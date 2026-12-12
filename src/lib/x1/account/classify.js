// Universal account classification.
//
// Input is an account exactly as the RPC returned it (`getAccountInfo`, jsonParsed or base64). Classification rests
// only on the *owning program*, the executable flag, the data layout and the decoded `parsed.type`. A valid public key
// is never assumed to be a wallet, and an off-curve address is never called a PDA here (see pda.js for verification).
//
// Two different "owners" exist and are kept apart in the result:
//   - `ownerProgram`: the program that owns the account (account.owner).
//   - token `owner` (inside `decoded` for token accounts): the wallet/authority allowed to move the tokens.
import { PROGRAM, PROGRAM_NAMES, NATIVE_PROGRAMS } from './constants';
import { base64ToBytes, decodeLookupTable, decodeMetaplexMetadata, decodeMint, decodeMultisig, decodeNonce, decodeProgramAccount, decodeProgramDataHeader, decodeStake, decodeTokenAccount, decodeVote } from './decoders';

/** @typedef {'nonexistent'|'wallet'|'system-account'|'nonce'|'mint'|'token-account'|'multisig'|'stake'|'vote'|'program'|'program-data'|'native-program'|'loader-program'|'lookup-table'|'metadata'|'unknown-program-owned'|'program-owned-unparsed'} AccountKind */

export const KIND_LABELS = {
  nonexistent: 'No account',
  wallet: 'Wallet (system account)',
  'system-account': 'System-owned account with data',
  nonce: 'Nonce account',
  mint: 'Token mint',
  'token-account': 'Token account',
  multisig: 'Token multisig',
  stake: 'Stake account',
  vote: 'Vote account',
  program: 'Upgradeable program',
  'program-data': 'Program Data account',
  'native-program': 'Native program',
  'loader-program': 'Executable program',
  'lookup-table': 'Address lookup table',
  metadata: 'Token metadata account',
  'unknown-program-owned': 'Program-owned account (layout unknown)',
  'program-owned-unparsed': 'Program-owned account (could not be decoded)',
};

export const programName = (id) => PROGRAM_NAMES[id] || null;

const isTokenProgram = (id) => id === PROGRAM.token || id === PROGRAM.token2022;

/** Size of the account data in bytes, from `space` when the RPC gives it, otherwise computed from base64. */
export function accountSpace(account) {
  if (Number.isFinite(account?.space)) return account.space;
  const d = account?.data;
  if (Array.isArray(d) && typeof d[0] === 'string' && d[1] === 'base64') {
    const s = d[0];
    const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((s.length * 3) / 4) - pad);
  }
  return null;
}

/**
 * @param {string} address
 * @param {any|null} account  `result.value` of getAccountInfo (null = no such account)
 * @param {{ currentEpoch?: number|null }} [opts]
 */
export function classifyAccount(address, account, opts = {}) {
  if (account === null || account === undefined) {
    return { address, kind: 'nonexistent', label: KIND_LABELS.nonexistent, ownerProgram: null, executable: false, lamports: 0, space: null, decoded: null, decodeStatus: 'none', notes: ['The RPC reports no account at this address. It may never have been funded, or it was closed.'] };
  }
  const ownerId = account.owner;
  const base = {
    address,
    ownerProgram: { id: ownerId, name: programName(ownerId) },
    executable: !!account.executable,
    lamports: account.lamports,
    space: accountSpace(account),
    decoded: null,
    decodeStatus: 'generic',
    notes: [],
  };
  const parsed = account.data?.parsed;
  const programTag = account.data?.program;
  const make = (kind, decoded, extra = {}) => ({ ...base, kind, label: KIND_LABELS[kind], decoded, decodeStatus: decoded ? 'decoded' : 'generic', ...extra });

  // ---- executable accounts: programs ----
  if (account.executable) {
    if (ownerId === PROGRAM.bpfLoaderUpgradeable && parsed?.type === 'program') {
      return make('program', { ...decodeProgramAccount(parsed), name: programName(address), loader: 'BPF Upgradeable Loader' });
    }
    if (ownerId === PROGRAM.nativeLoader) {
      return make('native-program', { name: programName(address), loader: 'Native Loader', builtin: NATIVE_PROGRAMS.has(address) });
    }
    return make('loader-program', { name: programName(address), loader: programName(ownerId) || 'Unrecognised loader' }, { notes: ['Executable account owned by a loader this explorer does not decode further.'] });
  }

  // ---- system program: wallets, nonce accounts ----
  if (ownerId === PROGRAM.system) {
    if (programTag === 'nonce') return make('nonce', decodeNonce(parsed));
    if (base.space === 0) return make('wallet', null, { decodeStatus: 'decoded', notes: ['Owned by the System Program with no data. Whether a key pair controls it is not knowable from the chain.'] });
    return make('system-account', null, { notes: ['Owned by the System Program but holds data of an unrecognised layout.'] });
  }

  // ---- token programs ----
  if (isTokenProgram(ownerId)) {
    const t = parsed?.type;
    if (t === 'mint') return make('mint', decodeMint(parsed.info, ownerId));
    if (t === 'account') return make('token-account', decodeTokenAccount(parsed.info, ownerId));
    if (t === 'multisig') return make('multisig', decodeMultisig(parsed.info));
    return make('program-owned-unparsed', null, { notes: ['Owned by a token program but the RPC could not parse the data as a mint, account or multisig.'] });
  }

  if (ownerId === PROGRAM.stake) {
    return parsed ? make('stake', decodeStake(parsed, opts.currentEpoch ?? null)) : make('program-owned-unparsed', null);
  }
  if (ownerId === PROGRAM.vote) {
    return parsed?.type === 'vote' ? make('vote', decodeVote(parsed)) : make('program-owned-unparsed', null);
  }
  if (ownerId === PROGRAM.addressLookupTable) {
    return parsed?.type === 'lookupTable' ? make('lookup-table', decodeLookupTable(parsed)) : make('program-owned-unparsed', null);
  }

  // ---- upgradeable loader: Program Data (non-executable) ----
  if (ownerId === PROGRAM.bpfLoaderUpgradeable) {
    const d = account.data;
    const bytes = Array.isArray(d) && d[1] === 'base64' ? base64ToBytes(d[0]) : null;
    const header = bytes ? decodeProgramDataHeader(bytes) : null;
    if (header) return make('program-data', { kind: 'program-data', ...header });
    return make('program-owned-unparsed', null, { notes: ['Owned by the upgradeable loader but the header did not match the Program Data layout.'] });
  }

  // ---- Metaplex metadata ----
  if (ownerId === PROGRAM.metaplexMetadata) {
    const d = account.data;
    const bytes = Array.isArray(d) && d[1] === 'base64' ? base64ToBytes(d[0]) : null;
    const meta = bytes ? decodeMetaplexMetadata(bytes) : null;
    if (meta) return make('metadata', meta);
    return make('program-owned-unparsed', null, { notes: ['Owned by the Metaplex metadata program but not a metadata (key 4) account.'] });
  }

  return make('unknown-program-owned', null, { notes: ['The owning program is not one this explorer decodes, so only raw account fields are shown. Nothing is inferred about the contents.'] });
}

/** Which data encoding to request for a second, typed fetch, given the "lite" account (no data). */
export function planFetch(lite) {
  if (!lite) return null;
  const o = lite.owner;
  if (lite.executable) return o === PROGRAM.bpfLoaderUpgradeable ? { encoding: 'jsonParsed' } : null;
  if (o === PROGRAM.system) return lite.space === 80 ? { encoding: 'jsonParsed' } : null;
  if (isTokenProgram(o) || o === PROGRAM.stake || o === PROGRAM.vote || o === PROGRAM.addressLookupTable) return { encoding: 'jsonParsed' };
  if (o === PROGRAM.bpfLoaderUpgradeable) return { encoding: 'base64', dataSlice: { offset: 0, length: 45 } };
  if (o === PROGRAM.metaplexMetadata) return { encoding: 'base64' };
  return null;
}
