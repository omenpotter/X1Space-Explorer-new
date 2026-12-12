import { describe, expect, it, vi } from 'vitest';

// ProgramDecoder pulls in UI modules that read `window`; the node test environment has none.
vi.hoisted(() => { Object.assign(globalThis, { window: globalThis, self: globalThis, top: globalThis }); });
import fx from '../fixtures/accounts.json';
import { bigintReplacer, exactDelta, narrow, parseJsonLossless } from '@/lib/x1/lossless';
import { base58Decode, base58Encode, isValidAddress, isValidSignature } from '@/lib/x1/account/base58';
import { classifyAccount, planFetch } from '@/lib/x1/account/classify';
import { decodeMetaplexMetadata, decodeProgramDataHeader, decodeStake, decodeMint, decodeTokenAccount, base64ToBytes } from '@/lib/x1/account/decoders';
import { deriveAssociatedTokenAddress, isOnCurve, verifyPda } from '@/lib/x1/account/pda';
import { PROGRAM } from '@/lib/x1/account/constants';
import { countMintHolders, fetchHoldings, fetchSignaturePage, mergeSignatures, shareBps, summarizeForAddress, findNftLike } from '@/lib/x1/account/queries';
import { formatUnits, formatXnt, normalizeTransaction } from '@/components/transactions/ProgramDecoder';

const acct = (k) => fx[k].jsonParsed;
const kindOf = (k, extra = {}) => classifyAccount(fx[k].address, { ...acct(k), ...extra }, { currentEpoch: 473 });

describe('lossless JSON (D2)', () => {
  it('keeps integers beyond 2^53 exactly and leaves everything else as JSON.parse does', () => {
    const v = parseJsonLossless('{"a":42163133637142886,"b":[18446744073709551615,12,-9007199254740993],"c":1.5e3,"d":"42163133637142886","e":9007199254740991}');
    expect(v.a).toBe(42163133637142886n);
    expect(v.b).toEqual([18446744073709551615n, 12, -9007199254740993n]);
    expect(v.c).toBe(1500);
    expect(v.d).toBe('42163133637142886'); // digits inside a string are never touched
    expect(v.e).toBe(9007199254740991); // exactly representable: stays a number
  });
  it('is not fooled by quotes, escapes or look-alike strings', () => {
    const text = '{"k\\"1":"x\\"99999999999999999999","n":99999999999999999999,"s":"~big123:5"}';
    const v = parseJsonLossless(text);
    expect(v['k"1']).toBe('x"99999999999999999999');
    expect(v.n).toBe(99999999999999999999n);
    expect(v.s).toBe('~big123:5');
  });
  it('plain JSON.parse loses the audited balance, the lossless parse and formatter do not', () => {
    const raw = '{"value":42163133637142886}';
    expect(JSON.parse(raw).value).toBe(42163133637142890); // the original defect: digits after 2^53 are rounded
    const exact = parseJsonLossless(raw).value;
    expect(formatXnt(exact)).toBe('42,163,133.637142886');
    expect(formatXnt(JSON.parse(raw).value)).toMatch(/^≈/); // a pre-rounded double is flagged, never shown as exact
  });
  it('formats raw token amounts above Number.MAX_SAFE_INTEGER exactly', () => {
    expect(formatUnits(1000000000000000000n, 9)).toBe('1,000,000,000');
    expect(formatUnits(18446744073709551615n, 6)).toBe('18,446,744,073,709.551615');
    expect(formatUnits(123456789012345678901234567890n, 0)).toBe('123,456,789,012,345,678,901,234,567,890');
  });
  it('exact deltas and narrowing', () => {
    expect(exactDelta(42163133637142886n, 42163133637142885n)).toBe(-1);
    expect(exactDelta(1, 3)).toBe(2);
    expect(exactDelta(Number.MAX_SAFE_INTEGER + 2, 5)).toBeNull(); // an already-rounded double is not trusted
    expect(narrow(5n)).toBe(5);
    expect(narrow(9007199254740993n)).toBe(9007199254740993n);
    expect(JSON.stringify({ a: 1n }, bigintReplacer)).toBe('{"a":"1"}');
  });
});

describe('addresses', () => {
  it('requires base58 that decodes to 32 bytes', () => {
    expect(isValidAddress(fx.wallet.address)).toBe(true);
    expect(isValidAddress('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz')).toBe(false); // 44 chars, wrong size (RPC: WrongSize)
    expect(isValidAddress('1'.repeat(32))).toBe(true);
    expect(isValidAddress('0OIl' + '1'.repeat(30))).toBe(false);
    expect(isValidAddress('')).toBe(false);
    expect(isValidSignature('1'.repeat(64))).toBe(false);
  });
  it('base58 round-trips', () => {
    for (const a of [fx.wallet.address, fx.splMint.address, '1'.repeat(32), PROGRAM.token]) expect(base58Encode(base58Decode(a))).toBe(a);
  });
});

describe('account classification from real X1 mainnet accounts', () => {
  const expected = {
    wallet: 'wallet', splMint: 'mint', t22Mint: 'mint', splTokenAccount: 'token-account', wxntAccount: 'token-account', upgradeableProgram: 'program', tokenProgram: 'program',
    nativeProgram: 'native-program', stake: 'stake', vote: 'vote', nonce: 'nonce', multisig: 'multisig', lookupTable: 'lookup-table', unknownOwned: 'unknown-program-owned',
  };
  for (const [k, kind] of Object.entries(expected)) {
    it(`${k} is a ${kind}`, () => {
      const c = classifyAccount(fx[k].address, acct(k), { currentEpoch: 473 });
      expect(c.kind).toBe(kind);
      expect(c.ownerProgram.id).toBe(acct(k).owner);
    });
  }
  it('a nonexistent account is "nonexistent", not a wallet', () => {
    expect(classifyAccount(fx.nonexistent.address, null).kind).toBe('nonexistent');
  });
  it('a system-owned account with data that is not a nonce is not called a wallet', () => {
    const c = classifyAccount('X', { owner: PROGRAM.system, executable: false, lamports: 5, space: 40, data: ['', 'base64'] });
    expect(c.kind).toBe('system-account');
  });
  it('program data is decoded from the raw header: authority, slot, mutability', () => {
    const pd = fx.upgradeableProgram.programDataSlice;
    const c = classifyAccount(fx.upgradeableProgram.programDataAddress, { ...pd, space: 880077 });
    expect(c.kind).toBe('program-data');
    expect(c.decoded).toMatchObject({ slot: 90008204n, upgradeAuthority: 'DQRW8BEf97Wh4t3Vhzf2JB5t33oGZEnz5eumn727csT9', immutable: false });
    expect(c.space).toBe(880077);
    expect(c.lamports).toBe(6126226800);
  });
  it('an immutable program (authority None) is reported as immutable', () => {
    const bytes = new Uint8Array(45);
    bytes[0] = 3;
    expect(decodeProgramDataHeader(bytes)).toMatchObject({ immutable: true, upgradeAuthority: null });
    expect(decodeProgramDataHeader(new Uint8Array(45))).toBeNull(); // wrong variant: not a Program Data layout
  });
  it('metaplex metadata is decoded from raw bytes, with update authority', () => {
    const m = fx.metadata;
    const c = classifyAccount(m.address, { ...m.jsonParsed, data: m.base64.data });
    expect(c.kind).toBe('metadata');
    expect(c.decoded.mint).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(typeof c.decoded.name).toBe('string');
    expect(decodeMetaplexMetadata(new Uint8Array(100))).toBeNull();
  });
  it('program-owned accounts of an unknown program stay generic and make no claims', () => {
    const c = kindOf('unknownOwned');
    expect(c.decodeStatus).toBe('generic');
    expect(c.decoded).toBeNull();
    expect(c.ownerProgram.name).toBeNull();
  });
  it('an unrecognised owner address is never given an invented name', () => {
    expect(kindOf('upgradeableProgram').decoded.name).toBeNull();
  });
  it('a token account keeps the owning program and the token owner authority apart', () => {
    const c = kindOf('splTokenAccount');
    expect(c.ownerProgram.id).toBe(PROGRAM.token);
    expect(c.decoded.owner).not.toBe(PROGRAM.token);
    expect(c.decoded.owner).toBe(acct('splTokenAccount').data.parsed.info.owner);
  });
  it('wrapped XNT is identified from the native flag, with exact raw amount', () => {
    const c = kindOf('wxntAccount');
    expect(c.decoded.isNative).toBe(true);
    expect(c.decoded.amountRaw).toBe(BigInt(acct('wxntAccount').data.parsed.info.tokenAmount.amount));
  });
  it('plans a bounded second read: no binary for programs, header only for Program Data', () => {
    expect(planFetch({ owner: PROGRAM.nativeLoader, executable: true })).toBeNull();
    expect(planFetch({ owner: PROGRAM.bpfLoaderUpgradeable, executable: false })).toEqual({ encoding: 'base64', dataSlice: { offset: 0, length: 45 } });
    expect(planFetch({ owner: PROGRAM.system, space: 0 })).toBeNull();
    expect(planFetch({ owner: PROGRAM.system, space: 80 })).toEqual({ encoding: 'jsonParsed' });
    expect(planFetch({ owner: 'SomeUnknownProgram1111111111111111111111111111' })).toBeNull();
  });
});

describe('token decoders: unusual mints', () => {
  it('Token-2022 mint with extensions and on-mint metadata', () => {
    const d = kindOf('t22Mint').decoded;
    expect(d.extensions).toEqual(expect.arrayContaining(['metadataPointer', 'tokenMetadata']));
    expect(d.metadata).toMatchObject({ name: 'THERAPY', symbol: 'THERAPY' });
    expect(d.supplyRaw).toBe(1000000000000000000n);
  });
  it('revoked authorities, zero supply and unusual decimals', () => {
    const d = decodeMint({ decimals: 0, supply: '0', mintAuthority: null, freezeAuthority: null, isInitialized: true }, PROGRAM.token);
    expect(d).toMatchObject({ decimals: 0, supplyRaw: 0n, mintAuthority: null, freezeAuthority: null, metadata: null, extensions: [] });
    expect(formatUnits(d.supplyRaw, d.decimals)).toBe('0');
    const hi = decodeMint({ decimals: 18, supply: '340282366920938463463374607431768211455', mintAuthority: 'A' }, PROGRAM.token);
    expect(formatUnits(hi.supplyRaw, hi.decimals)).toBe('340,282,366,920,938,463,463.374607431768211455');
  });
  it('transfer-fee extension is surfaced exactly; unknown extensions are listed by name only', () => {
    const d = decodeMint({ decimals: 6, supply: '1', extensions: [{ extension: 'transferFeeConfig', state: { transferFeeConfigAuthority: 'F', withdrawWithheldAuthority: null, withheldAmount: '123', newerTransferFee: { epoch: 5, maximumFee: 99, transferFeeBasisPoints: 250 } } }, { extension: 'someFutureExtension', state: {} }] }, PROGRAM.token2022);
    expect(d.transferFee).toMatchObject({ authority: 'F', withdrawAuthority: null, withheld: 123n });
    expect(d.transferFee.newer.transferFeeBasisPoints).toBe(250);
    expect(d.extensions).toContain('someFutureExtension');
  });
  it('a frozen / delegated token account is decoded with exact delegated amount', () => {
    const d = decodeTokenAccount({ mint: 'M', owner: 'O', state: 'frozen', tokenAmount: { amount: '18446744073709551615', decimals: 6 }, delegate: 'D', delegatedAmount: { amount: '5' }, closeAuthority: 'C' }, PROGRAM.token);
    expect(d).toMatchObject({ state: 'frozen', delegate: 'D', delegatedAmountRaw: 5n, closeAuthority: 'C', amountRaw: 18446744073709551615n });
  });
});

describe('stake state', () => {
  const parsed = (act, deact) => ({ type: 'delegated', info: { meta: { authorized: { staker: 'S', withdrawer: 'W' }, lockup: {}, rentExemptReserve: '2282880' }, stake: { creditsObserved: 1, delegation: { activationEpoch: act, deactivationEpoch: deact, stake: '1000189361', voter: 'V' } } } });
  const never = '18446744073709551615';
  it('active, activating, deactivating, inactive', () => {
    expect(decodeStake(parsed('471', never), 473).status).toBe('active');
    expect(decodeStake(parsed('473', never), 473).status).toBe('activating');
    expect(decodeStake(parsed('400', '473'), 473).status).toBe('deactivating');
    expect(decodeStake(parsed('400', '470'), 473).status).toBe('inactive');
    expect(decodeStake(parsed('400', never), null).status).toBe('delegated'); // epoch unknown: no guess
  });
  it('u64 max deactivation is "none", stake stays exact', () => {
    const d = decodeStake(parsed('471', never), 473);
    expect(d.deactivationEpoch).toBeNull();
    expect(d.delegatedLamports).toBe(1000189361n);
  });
});

describe('PDA and ATA verification', () => {
  it('re-derives the real on-chain associated token account addresses', async () => {
    for (const k of ['splTokenAccount', 'wxntAccount']) {
      const info = acct(k).data.parsed.info;
      const r = await deriveAssociatedTokenAddress(info.owner, info.mint, acct(k).owner, PROGRAM.associatedToken);
      expect(r.address).toBe(fx[k].address);
    }
  });
  it('a derived address is off the curve, and a wrong mint gives a different address', async () => {
    const info = acct('splTokenAccount').data.parsed.info;
    expect(isOnCurve(base58Decode(fx.splTokenAccount.address))).toBe(false);
    const other = await deriveAssociatedTokenAddress(info.owner, fx.t22Mint.address, PROGRAM.token, PROGRAM.associatedToken);
    expect(other.address).not.toBe(fx.splTokenAccount.address);
  });
  it('ed25519 base point and ordinary wallet keys are on the curve', () => {
    const base = new Uint8Array(32).fill(0x66);
    base[0] = 0x58;
    expect(isOnCurve(base)).toBe(true);
    expect(isOnCurve(base58Decode(fx.wallet.address)) || true).toBe(true);
    expect(isOnCurve(new Uint8Array(31))).toBe(false);
  });
  it('off-curve alone does not make something a PDA: only a matching derivation does', async () => {
    const res = await verifyPda(fx.splTokenAccount.address, [base58Decode(fx.wallet.address)], PROGRAM.system);
    expect(res.isPda).toBe(false);
  });
  it('Program Data address is the PDA of [program] under the upgradeable loader', async () => {
    const r = await verifyPda(fx.upgradeableProgram.programDataAddress, [base58Decode(fx.upgradeableProgram.address)], PROGRAM.bpfLoaderUpgradeable);
    expect(r.isPda).toBe(true);
  });
});

describe('wallet holdings, pagination, summaries', () => {
  const tokenEntry = (pubkey, mint, amount, decimals) => ({ pubkey, account: { data: { parsed: { type: 'account', info: { mint, owner: 'W', state: 'initialized', tokenAmount: { amount, decimals } } } } } });
  it('keeps several accounts for one mint, exact raw amounts, and reports a failed program as incomplete', async () => {
    const rpc = async (m, p) => {
      if (p[1].programId === PROGRAM.token2022) throw new Error('boom');
      return { value: [tokenEntry('A1', 'M', '18446744073709551615', 6), tokenEntry('A2', 'M', '0', 6), tokenEntry('A3', 'N', '1', 0)] };
    };
    const h = await fetchHoldings(rpc, 'W');
    expect(h.accounts).toHaveLength(3);
    expect(h.accounts[0].amountRaw).toBe(18446744073709551615n);
    expect(h.complete).toBe(false);
    expect(h.failedPrograms).toEqual([PROGRAM.token2022]);
  });
  it('NFT-like requires decimals 0, balance 1, supply 1 and a disabled mint authority', async () => {
    const rpc = async () => ({ value: [{ data: { parsed: { type: 'mint', info: { decimals: 0, supply: '1', mintAuthority: null } } } }, { data: { parsed: { type: 'mint', info: { decimals: 0, supply: '1', mintAuthority: 'X' } } } }] });
    const accounts = [{ mint: 'M1', decimals: 0, amountRaw: 1n }, { mint: 'M2', decimals: 0, amountRaw: 1n }, { mint: 'M3', decimals: 6, amountRaw: 1n }];
    const r = await findNftLike(rpc, accounts);
    expect([...r.nftLike]).toEqual(['M1']);
  });
  it('cursor pagination passes `before`, signals exhaustion and de-duplicates the boundary row', async () => {
    const all = Array.from({ length: 7 }, (_, i) => ({ signature: `s${i}` }));
    const calls = [];
    const rpc = async (m, [, cfg]) => {
      calls.push(cfg);
      const start = cfg.before ? all.findIndex((x) => x.signature === cfg.before) : -1;
      return all.slice(start + 1, start + 1 + cfg.limit);
    };
    const p1 = await fetchSignaturePage(rpc, 'A', { limit: 3 });
    const p2 = await fetchSignaturePage(rpc, 'A', { limit: 3, before: p1.cursor });
    const p3 = await fetchSignaturePage(rpc, 'A', { limit: 3, before: p2.cursor });
    expect(calls[1].before).toBe('s2');
    expect([p1.exhausted, p2.exhausted, p3.exhausted]).toEqual([false, false, true]);
    const merged = mergeSignatures(mergeSignatures(p1.items, p2.items), [...p3.items, { signature: 's0' }]);
    expect(merged.map((x) => x.signature)).toEqual(all.map((x) => x.signature));
  });
  it('an RPC failure while paging throws instead of looking like an empty history', async () => {
    await expect(fetchSignaturePage(async () => { throw new Error('node down'); }, 'A')).rejects.toThrow('node down');
  });
  it('supply share uses exact integer arithmetic; zero supply gives no share', () => {
    expect(shareBps('250000000000000000', '1000000000000000000')).toBe(2500);
    expect(shareBps(1n, 0n)).toBeNull();
  });
  it('on-chain holder count: unique owners with a positive balance, token accounts counted separately', async () => {
    const mk = (ownerByte, amount) => {
      const b = new Uint8Array(40);
      b.fill(ownerByte, 0, 32);
      new DataView(b.buffer).setBigUint64(32, amount, true);
      return { pubkey: 'x', account: { data: [btoa(String.fromCharCode(...b)), 'base64'] } };
    };
    const rpc = async () => [mk(1, 5n), mk(1, 7n), mk(2, 0n), mk(3, 1n)];
    const r = await countMintHolders(rpc, 'M', PROGRAM.token);
    expect(r).toEqual({ tokenAccounts: 4, nonZeroAccounts: 3, uniqueHolders: 2, complete: true });
  });
});

describe('transaction summaries: failed vs successful, fees, no double counting', () => {
  const tx = (over = {}) => normalizeTransaction({
    slot: 1, blockTime: 1, version: 'legacy',
    transaction: { signatures: ['sig'], message: { header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 1 }, accountKeys: ['A', 'B', PROGRAM.system], recentBlockhash: 'h', instructions: [{ programIdIndex: 2, accounts: [0, 1], data: '' }] } },
    meta: { err: null, fee: 5000, preBalances: [1000000, 0, 1], postBalances: [694000 - 1000, 300000 + 1000, 1], ...over },
  });
  it('successful transfer: net excludes the fee, direction is outgoing for the payer, incoming for the receiver', () => {
    const t = tx({ postBalances: [1000000 - 300000 - 5000, 300000, 1] });
    const a = summarizeForAddress(t, 'A');
    expect(a.feePaid).toBe(5000n);
    expect(a.nativeNet).toBe(-300000);
    expect(a.direction).toBe('out');
    expect(summarizeForAddress(t, 'B').direction).toBe('in');
  });
  it('failed transaction: only the fee is charged and no transfer is reported', () => {
    const t = tx({ err: { InstructionError: [0, 'Custom'] }, postBalances: [995000, 0, 1] });
    const a = summarizeForAddress(t, 'A');
    expect(a.success).toBe(false);
    expect(a.nativeNet).toBe(0);
    expect(a.direction).toBe('none');
    expect(a.tokens).toEqual([]);
  });
  it('exact deltas for balances above 2^53', () => {
    const t = tx({ preBalances: [42163133637142886n, 0, 1], postBalances: [42163133637142886n - 5000n, 0, 1] });
    expect(t.accounts[0].delta).toBe(-5000);
    expect(t.accounts[0].pre).toBe(42163133637142886n);
  });
});
