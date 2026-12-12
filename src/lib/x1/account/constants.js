// Program identifiers the classifier recognises. Every id here was read from X1 mainnet (getAccountInfo) during the
// 2026-12 qualification: the account exists, is executable, and has the owner listed in `loader`.
// A name is attached only to ids in this table; anything else is reported by address.

export const PROGRAM = {
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token2022: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  associatedToken: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  stake: 'Stake11111111111111111111111111111111111111',
  vote: 'Vote111111111111111111111111111111111111111',
  computeBudget: 'ComputeBudget111111111111111111111111111111',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  memoV1: 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo',
  addressLookupTable: 'AddressLookupTab1e1111111111111111111111111',
  bpfLoaderUpgradeable: 'BPFLoaderUpgradeab1e11111111111111111111111',
  nativeLoader: 'NativeLoader1111111111111111111111111111111',
  metaplexMetadata: 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
};

export const NATIVE_MINT = 'So11111111111111111111111111111111111111112';

export const PROGRAM_NAMES = {
  [PROGRAM.system]: 'System Program',
  [PROGRAM.token]: 'SPL Token',
  [PROGRAM.token2022]: 'Token-2022',
  [PROGRAM.associatedToken]: 'Associated Token Account',
  [PROGRAM.stake]: 'Stake Program',
  [PROGRAM.vote]: 'Vote Program',
  [PROGRAM.computeBudget]: 'Compute Budget',
  [PROGRAM.memo]: 'Memo',
  [PROGRAM.memoV1]: 'Memo (v1)',
  [PROGRAM.addressLookupTable]: 'Address Lookup Table',
  [PROGRAM.bpfLoaderUpgradeable]: 'BPF Upgradeable Loader',
  [PROGRAM.nativeLoader]: 'Native Loader',
  [PROGRAM.metaplexMetadata]: 'Metaplex Token Metadata',
};

/** Programs that are part of the validator itself (owned by the Native Loader). */
export const NATIVE_PROGRAMS = new Set([PROGRAM.system, PROGRAM.stake, PROGRAM.vote, PROGRAM.computeBudget, PROGRAM.bpfLoaderUpgradeable, PROGRAM.addressLookupTable]);

/** u64::MAX: the "never" sentinel used for stake deactivation epochs and lookup-table deactivation slots. */
export const U64_MAX = 18446744073709551615n;
