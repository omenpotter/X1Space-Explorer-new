import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, FileSearch, Search, Wallet } from 'lucide-react';
import PageHeader from '@/components/shell/PageHeader';
import { CopyButton, Panel, StatCard } from '@/components/ds/Primitives';
import { EmptyState, ErrorState, Skeleton, StatSkeleton, TableSkeleton } from '@/components/ds/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatXnt } from '@/components/transactions/ProgramDecoder';
import AccountHistory from '@/components/account/AccountHistory';
import { AddressLink, KindPill, Row } from '@/components/account/common';
import { GenericPanel, LookupTablePanel, MetadataPanel, MintPanel, MultisigPanel, NoncePanel, ProgramDataPanel, ProgramPanel, StakePanel, TokenAccountPanel, VotePanel } from '@/components/account/AccountPanels';
import { HoldingsPanel, StakeRelationsPanel } from '@/components/account/WalletPanels';
import MintAnalytics from '@/components/account/MintAnalytics';
import { rpcCall } from '@/lib/x1/rpcClient';
import { api } from '@/lib/x1/api';
import { X1_CONFIG } from '@/lib/x1/config';
import { isValidAddress } from '@/lib/x1/account/base58';
import { loadAccount } from '@/lib/x1/account/loader';
import { fetchHoldings, fetchProgramDataInfo, fetchStakeRelations, findNftLike, findProgramForProgramData, markAssociated } from '@/lib/x1/account/queries';
import { verifyPda } from '@/lib/x1/account/pda';
import { base58Decode } from '@/lib/x1/account/base58';
import { PROGRAM } from '@/lib/x1/account/constants';
import { safeUrl } from '@/lib/safeUrl';
import { DASH, integer } from '@/lib/format';

const MAX_TOKEN_NAMES = 20;
const WALLETLIKE = new Set(['wallet', 'system-account', 'nonexistent', 'nonce', 'unknown-program-owned', 'program-owned-unparsed', 'multisig', 'metadata']);

function LoadingView() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading address">
      <Skeleton className="h-16 w-full rounded-xl" />
      <StatSkeleton count={4} />
      <Panel><TableSkeleton rows={4} columns={4} /></Panel>
    </div>
  );
}

export default function AddressLookup() {
  const [params, setParams] = useSearchParams();
  const address = (params.get('address') || '').trim();
  const valid = isValidAddress(address);
  const [input, setInput] = useState(address);
  const [inputError, setInputError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(/** @type {Record<string, any>} */ ({ status: 'idle' }));
  const [extra, setExtra] = useState(/** @type {Record<string, any>} */ ({}));

  useEffect(() => setInput(address), [address]);

  // 1. Load and classify the account.
  useEffect(() => {
    if (!valid) { setState({ status: 'idle' }); return undefined; }
    let cancelled = false;
    setState({ status: 'loading' });
    setExtra({});
    (async () => {
      const epochInfo = await rpcCall('getEpochInfo', []).catch(() => null);
      const res = await loadAccount(address, rpcCall, { currentEpoch: epochInfo?.epoch ?? null });
      if (cancelled) return;
      if (res.status === 'error') setState({ status: 'error', message: res.error });
      else setState({ status: 'ready', c: res.classification, slot: res.slot, at: Date.now(), epoch: epochInfo?.epoch ?? null });
    })();
    return () => { cancelled = true; };
  }, [address, valid, attempt]);

  // 2. Type-specific reads, each independent so one failure leaves the rest of the page intact.
  const c = state.status === 'ready' ? state.c : null;
  useEffect(() => {
    if (!c) return undefined;
    let cancelled = false;
    const put = (patch) => { if (!cancelled) setExtra((e) => ({ ...e, ...patch })); };
    const kind = c.kind;
    if (WALLETLIKE.has(kind) || kind === 'program-data') {
      fetchHoldings(rpcCall, address).then(async (h) => {
        const accounts = await markAssociated(address, h.accounts);
        put({ holdings: { ...h, accounts } });
        const nonEmpty = accounts.filter((a) => a.amountRaw > 0n);
        const mints = [...new Set(nonEmpty.map((a) => a.mint))].slice(0, MAX_TOKEN_NAMES);
        Promise.allSettled(mints.map((m) => api.token(m))).then((rs) => {
          const names = {};
          rs.forEach((r, i) => { if (r.status === 'fulfilled' && r.value?.token) names[mints[i]] = r.value.token; });
          put({ names });
        });
        findNftLike(rpcCall, nonEmpty).then((n) => put({ nft: n.nftLike })).catch(() => {});
      }).catch((err) => put({ holdingsError: err?.message || 'failed' }));
    }
    if (kind === 'wallet' || kind === 'nonexistent' || kind === 'system-account') {
      fetchStakeRelations(rpcCall, address, state.epoch).then((s) => put({ stake: s })).catch(() => put({ stakeError: true }));
    }
    if (kind === 'program' && c.decoded.programData) {
      fetchProgramDataInfo(rpcCall, address, c.decoded.programData).then((i) => put({ pdInfo: i })).catch(() => put({ pdInfo: { found: false } }));
    }
    if (kind === 'program-data') {
      findProgramForProgramData(rpcCall, address).then(async (p) => {
        let derived;
        if (p.program) derived = (await verifyPda(address, [base58Decode(p.program)], PROGRAM.bpfLoaderUpgradeable)).isPda;
        put({ progFor: { ...p, derived } });
      }).catch(() => put({ progFor: { program: null } }));
    }
    if (kind === 'token-account') {
      api.token(c.decoded.mint).then((r) => put({ mintToken: r?.token || null })).catch(() => {});
      markAssociated(c.decoded.owner, [{ account: address, mint: c.decoded.mint, program: c.decoded.program }]).then((r) => put({ associated: r[0].isAssociated })).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [c, address, state.epoch]);

  const submit = (e) => {
    e.preventDefault();
    const value = input.trim();
    if (!isValidAddress(value)) {
      setInputError('An address is base58 text that decodes to 32 bytes (usually 32 to 44 characters, without 0, O, I or l).');
      return;
    }
    setInputError(null);
    setParams({ address: value });
  };
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const explorer = safeUrl(`${X1_CONFIG.explorerUrl}/address/${encodeURIComponent(address)}`);
  const historyRole = useMemo(() => (c ? (['program', 'native-program', 'loader-program'].includes(c.kind) ? 'program' : c.kind === 'mint' ? 'mint' : WALLETLIKE.has(c.kind) ? 'wallet' : 'account') : 'account'), [c]);

  return (
    <>
      <PageHeader icon={Wallet} title="Account explorer" description="Any X1 address: its type is determined from the owning program and the account data, then decoded. Wallets, tokens, programs, stake, vote and more." />

      <form onSubmit={submit} className="panel mb-6 p-4" noValidate>
        <label htmlFor="address-query" className="eyebrow mb-1.5 block">Address</label>
        <div className="flex flex-wrap gap-2">
          <Input id="address-query" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste an X1 address" autoComplete="off" spellCheck={false} aria-invalid={inputError ? 'true' : undefined} aria-describedby={inputError ? 'address-query-error' : undefined} className="mono min-w-[16rem] flex-1" />
          <Button type="submit" className="bg-brand text-brand-ink hover:bg-brand/90"><Search className="mr-2 h-4 w-4" aria-hidden="true" />Look up</Button>
        </div>
        {inputError && <p id="address-query-error" role="alert" className="mt-2 text-sm text-negative">{inputError}</p>}
      </form>

      {!address && <Panel><EmptyState icon={Wallet} title="Enter an address" description="Paste an address above, or open one from a transaction." /></Panel>}
      {address && !valid && <Panel><EmptyState icon={FileSearch} title="That is not a valid address" description="A valid address is base58 text that decodes to exactly 32 bytes. Nothing was looked up." /></Panel>}
      {valid && state.status === 'loading' && <LoadingView />}
      {valid && state.status === 'error' && <Panel><ErrorState title="The account could not be loaded" description={`${state.message} This is a connection problem, not a statement that the account does not exist.`} onRetry={retry} /></Panel>}

      {valid && c && (
        <div className="space-y-6">
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <KindPill kind={c.kind} label={c.label} />
              <span className="mono break-all text-sm text-ink">{address}</span>
              <CopyButton value={address} label="Copy address" />
            </div>
            <span className="flex items-center gap-4 text-sm">
              <Link to={`/transactionflowpage?address=${encodeURIComponent(address)}`} className="text-brand hover:underline">View flow</Link>
              <a href={explorer} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink-muted hover:text-ink">X1 explorer<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Balance" value={<span>{formatXnt(c.lamports)} <span className="text-base text-ink-muted">XNT</span></span>} hint={c.kind === 'nonexistent' ? 'No account exists at this address' : 'Exact lamports, converted without rounding'} tone="brand" />
            <StatCard label="Account type" value={<span className="text-lg">{c.label}</span>} hint={c.decodeStatus === 'decoded' ? 'Decoded from the account data' : 'Raw account fields only'} />
            <StatCard label="Owning program" value={c.ownerProgram ? <span className="text-base">{c.ownerProgram.name || 'Unrecognised'}</span> : DASH} hint={c.ownerProgram ? <AddressLink address={c.ownerProgram.id} short copy={false} /> : undefined} />
            <StatCard label="Data size" value={c.space === null ? DASH : <span>{integer(c.space)} <span className="text-base text-ink-muted">bytes</span></span>} hint={c.executable ? 'Executable' : undefined} />
          </div>
          <p className="-mt-3 text-xs text-ink-faint">Read from the X1 RPC at slot {state.slot ? integer(state.slot) : DASH} (node default commitment), {new Date(state.at).toLocaleTimeString()}. Live chain state changes; values here are a snapshot.</p>

          {c.kind === 'nonexistent' && <Panel title="No account at this address"><p className="px-4 py-5 text-sm text-ink-muted">{c.notes[0]} Any history and token accounts that reference this address are shown below.</p></Panel>}
          {c.kind === 'wallet' && <Panel title="Wallet"><p className="px-4 py-5 text-sm text-ink-muted">{c.notes[0]}</p></Panel>}
          {c.kind === 'mint' && <MintPanel d={c.decoded} tokenInfo={extra.mintToken} />}
          {c.kind === 'mint' && <MintAnalytics mint={address} decoded={c.decoded} />}
          {c.kind === 'token-account' && <TokenAccountPanel d={c.decoded} mintInfo={extra.mintToken} associated={extra.associated} />}
          {c.kind === 'multisig' && <MultisigPanel d={c.decoded} />}
          {c.kind === 'nonce' && <NoncePanel d={c.decoded} />}
          {c.kind === 'stake' && <StakePanel d={c.decoded} />}
          {c.kind === 'vote' && <><VotePanel d={c.decoded} /><p className="text-sm"><Link to={`/validatordetail?id=${encodeURIComponent(address)}`} className="text-brand hover:underline">Open the validator profile</Link></p></>}
          {c.kind === 'lookup-table' && <LookupTablePanel d={c.decoded} />}
          {c.kind === 'metadata' && <MetadataPanel d={c.decoded} />}
          {(c.kind === 'program' || c.kind === 'native-program' || c.kind === 'loader-program') && <ProgramPanel c={c} info={c.kind === 'program' ? extra.pdInfo : undefined} />}
          {c.kind === 'program-data' && <ProgramDataPanel c={c} program={extra.progFor} />}
          {['unknown-program-owned', 'program-owned-unparsed', 'system-account'].includes(c.kind) && <GenericPanel c={c} />}
          {c.notes.length > 0 && !['nonexistent', 'wallet'].includes(c.kind) && <p className="text-xs text-ink-muted">{c.notes.join(' ')}</p>}

          {extra.holdings && <HoldingsPanel holdings={extra.holdings} names={extra.names || {}} nft={extra.nft} />}
          {extra.holdingsError && <Panel title="Token holdings"><p role="alert" className="px-4 py-5 text-sm text-warning">Token holdings could not be loaded: {extra.holdingsError}</p></Panel>}
          {extra.stake && <StakeRelationsPanel stake={extra.stake} />}

          <AccountHistory address={address} role={historyRole} />

          {c.ownerProgram && (
            <Panel title="Raw account fields" description="As returned by getAccountInfo.">
              <dl className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Row label="Owner program"><AddressLink address={c.ownerProgram.id} short /></Row>
                <Row label="Executable">{c.executable ? 'Yes' : 'No'}</Row>
                <Row label="Lamports"><span className="tabular">{c.lamports.toString()}</span></Row>
                <Row label="Data size">{c.space === null ? DASH : `${integer(c.space)} bytes`}</Row>
              </dl>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
