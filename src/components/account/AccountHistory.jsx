// Cursor-paginated transaction history for any address. Older pages are fetched on request ("before" = last
// signature seen). Amounts and fees are optional and bounded: they need one getTransaction per row, so they are only
// loaded for the rows on screen when the user asks.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileSearch, XCircle } from 'lucide-react';
import { Panel, Pill, CopyButton } from '@/components/ds/Primitives';
import { EmptyState, ErrorState } from '@/components/ds/States';
import { Button } from '@/components/ui/button';
import { formatUnits, formatXnt, normalizeTransaction } from '@/components/transactions/ProgramDecoder';
import { rpcCall } from '@/lib/x1/rpcClient';
import { fetchSignaturePage, mergeSignatures, summarizeForAddress, MAX_HISTORY, SIGNATURE_PAGE } from '@/lib/x1/account/queries';
import { DASH, integer, shortAddress, timeAgo } from '@/lib/format';
import { createPageUrl } from '@/utils';

const detailUrl = (sig) => `${createPageUrl('TransactionDetail')}?sig=${encodeURIComponent(sig)}`;
const DIRECTION = { in: ['Incoming', 'positive'], out: ['Outgoing', 'negative'], swap: ['Swap', 'brand'], none: ['No transfer', 'neutral'] };

async function inBatches(items, size, fn) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

/** @param {{ address: string, role?: 'wallet'|'program'|'mint'|'account', rpc?: any }} props */
export default function AccountHistory({ address, role = 'account', rpc = rpcCall }) {
  const [state, setState] = useState({ items: [], cursor: null, exhausted: false, status: 'loading', error: null });
  const [details, setDetails] = useState({});
  const [detailsBusy, setDetailsBusy] = useState(false);
  const run = useRef(0);

  const load = useCallback(async (before) => {
    const id = run.current;
    setState((s) => ({ ...s, status: before ? 'more' : 'loading', error: null }));
    try {
      const page = await fetchSignaturePage(rpc, address, { before });
      if (id !== run.current) return;
      setState((s) => {
        const items = before ? mergeSignatures(s.items, page.items) : mergeSignatures([], page.items);
        return { items, cursor: page.cursor, exhausted: page.exhausted || items.length >= MAX_HISTORY, status: 'ready', error: null };
      });
    } catch (err) {
      if (id !== run.current) return;
      setState((s) => ({ ...s, status: s.items.length ? 'ready' : 'error', error: err?.message || 'The X1 RPC did not respond.' }));
    }
  }, [address, rpc]);

  useEffect(() => {
    run.current += 1;
    setDetails({});
    setState({ items: [], cursor: null, exhausted: false, status: 'loading', error: null });
    load(null);
  }, [address, load]);

  const loadDetails = async () => {
    const id = run.current;
    const todo = state.items.filter((r) => !details[r.signature]).slice(0, 100);
    setDetailsBusy(true);
    await inBatches(todo, 4, async (row) => {
      try {
        const raw = await rpc('getTransaction', [row.signature, { encoding: 'json', maxSupportedTransactionVersion: 0 }], null, 'short', { lossless: true });
        if (id !== run.current) return;
        const summary = raw ? summarizeForAddress(normalizeTransaction(raw), address) : { missing: true };
        setDetails((d) => ({ ...d, [row.signature]: summary }));
      } catch {
        if (id === run.current) setDetails((d) => ({ ...d, [row.signature]: { failedToLoad: true } }));
      }
    });
    if (id === run.current) setDetailsBusy(false);
  };

  const { items, status, error, exhausted } = state;
  const description = status === 'loading' ? undefined : exhausted
    ? `${integer(items.length)} signature${items.length === 1 ? '' : 's'}: the node has no older history for this address.`
    : `The latest ${integer(items.length)} signatures. Older history exists; load more to continue. Nodes may prune very old history.`;
  const undetailed = items.filter((r) => !details[r.signature]).length;

  return (
    <Panel title="Transactions" description={description} actions={items.length > 0 && undetailed > 0 ? <Button type="button" variant="outline" size="sm" onClick={loadDetails} disabled={detailsBusy}>{detailsBusy ? 'Loading amounts…' : 'Show amounts and fees'}</Button> : null}>
      {status === 'loading' ? (
        <p role="status" className="px-4 py-6 text-sm text-ink-muted">Loading transactions…</p>
      ) : status === 'error' ? (
        <ErrorState title="Transactions could not be loaded" description={error} onRetry={() => load(null)} className="py-8" />
      ) : items.length === 0 ? (
        <EmptyState icon={FileSearch} title="No transactions found" description="The node has no signatures for this address. It may be new or unused, or its history may be pruned." />
      ) : (
        <>
          {error && <p role="alert" className="border-b border-line px-4 py-3 text-sm text-warning">The next page could not be loaded ({error}). The list below is incomplete.</p>}
          <div className="overflow-x-auto">
            <table className="data-table">
              <caption className="sr-only">Transaction signatures involving {address}</caption>
              <thead><tr><th scope="col">Signature</th><th scope="col">Status</th><th scope="col" className="hidden sm:table-cell">Slot</th>{Object.keys(details).length > 0 && <><th scope="col">Direction</th><th scope="col" className="text-right">Amount (XNT)</th><th scope="col" className="hidden text-right md:table-cell">Fee paid</th><th scope="col" className="hidden lg:table-cell">Tokens</th>{role === 'program' && <th scope="col" className="hidden lg:table-cell">Invocation</th>}</>}<th scope="col" className="text-right">Time</th></tr></thead>
              <tbody>
                {items.map((s) => {
                  const dt = details[s.signature];
                  const ok = dt && !dt.failedToLoad && !dt.missing;
                  const [dirLabel, dirTone] = ok ? DIRECTION[dt.direction] : [null, null];
                  return (
                    <tr key={s.signature}>
                      <td><span className="inline-flex items-center gap-1"><Link to={detailUrl(s.signature)} title={s.signature} className="mono text-brand hover:underline">{shortAddress(s.signature, 8, 6)}</Link><CopyButton value={s.signature} label="Copy signature" /></span></td>
                      <td>{s.err ? <Pill tone="negative" icon={XCircle}>Failed</Pill> : <Pill tone="positive" icon={CheckCircle2}>Success</Pill>}</td>
                      <td className="hidden sm:table-cell">{Number.isFinite(s.slot) ? <Link to={`${createPageUrl('BlockDetail')}?slot=${s.slot}`} className="mono tabular text-ink-soft hover:text-brand">{integer(s.slot)}</Link> : DASH}</td>
                      {Object.keys(details).length > 0 && (
                        <>
                          <td>{ok ? <Pill tone={s.err ? 'neutral' : dirTone}>{s.err ? 'Failed: no transfer' : dirLabel}</Pill> : dt ? <span className="text-xs text-ink-muted">unavailable</span> : DASH}</td>
                          <td className="tabular text-right">{ok && dt.nativeNet !== null ? formatXnt(dt.nativeNet, { sign: true }) : DASH}</td>
                          <td className="tabular hidden text-right md:table-cell">{ok && dt.feePaid !== null ? formatXnt(dt.feePaid) : DASH}</td>
                          <td className="hidden lg:table-cell text-xs">{ok && dt.tokens.length ? dt.tokens.map((t) => <span key={`${t.account}`} className="mr-2 whitespace-nowrap">{t.decimals === null ? '?' : formatUnits(t.delta, t.decimals, { sign: true })} <span className="mono text-ink-faint" title={t.mint}>{shortAddress(t.mint, 4, 4)}</span></span>) : DASH}</td>
                          {role === 'program' && <td className="hidden lg:table-cell text-xs">{ok ? `${dt.invokedDirectly ? `${dt.invokedDirectly} direct` : ''}${dt.invokedDirectly && dt.invokedViaCpi ? ', ' : ''}${dt.invokedViaCpi ? `${dt.invokedViaCpi} via CPI` : ''}${!dt.invokedDirectly && !dt.invokedViaCpi ? 'listed as account' : ''}` : DASH}</td>}
                        </>
                      )}
                      <td className="text-right text-ink-muted" title={s.blockTime ? new Date(s.blockTime * 1000).toLocaleString() : undefined}>{s.blockTime ? timeAgo(s.blockTime * 1000) : DASH}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-ink-muted">
            <span>Amounts are this address's net balance change excluding the fee it paid; a failed transaction moves nothing. Fees and amounts are read from each transaction.</span>
            {!exhausted && <Button type="button" variant="outline" size="sm" onClick={() => load(state.cursor)} disabled={status === 'more'}>{status === 'more' ? 'Loading…' : `Load ${SIGNATURE_PAGE} older`}</Button>}
          </div>
        </>
      )}
    </Panel>
  );
}
