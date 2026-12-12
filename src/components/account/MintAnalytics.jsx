// Holder analysis for one mint. Largest holders are a small bounded read (top 20 accounts). Exact holder and
// token-account counts need a scan of every token account of the mint, so they run only on request.
import { useEffect, useState } from 'react';
import { Panel } from '@/components/ds/Primitives';
import { Unavailable } from '@/components/ds/States';
import { Button } from '@/components/ui/button';
import { formatUnits } from '@/components/transactions/ProgramDecoder';
import { rpcCall } from '@/lib/x1/rpcClient';
import { countMintHolders, fetchLargestHolders } from '@/lib/x1/account/queries';
import { integer } from '@/lib/format';
import { AddressLink, Row } from './common';

const pct = (bps) => (bps === null ? '—' : `${(bps / 100).toFixed(2)}%`);

export default function MintAnalytics({ mint, decoded, rpc = rpcCall }) {
  const [top, setTop] = useState(/** @type {Record<string, any>} */ ({ status: 'loading' }));
  const [counts, setCounts] = useState(/** @type {Record<string, any>} */ ({ status: 'idle' }));

  useEffect(() => {
    let live = true;
    setTop({ status: 'loading' });
    setCounts({ status: 'idle' });
    fetchLargestHolders(rpc, mint, decoded.supplyRaw)
      .then((rows) => live && setTop({ status: 'ready', rows }))
      .catch((e) => live && setTop({ status: 'error', message: e?.message }));
    return () => { live = false; };
  }, [mint, decoded.supplyRaw, rpc]);

  const run = async () => {
    setCounts({ status: 'loading' });
    try {
      setCounts({ status: 'ready', ...(await countMintHolders(rpc, mint, decoded.program)) });
    } catch (e) {
      setCounts({ status: 'error', message: e?.message || 'The scan did not finish.' });
    }
  };
  const topShare = top.status === 'ready' ? top.rows.reduce((a, r) => a + (r.shareBps ?? 0), 0) : null;

  return (
    <Panel title="Holders" description="Largest accounts come from the node (top 20 token accounts). Exact counts are computed from every token account of this mint, on request.">
      <dl className="grid gap-4 p-4 sm:grid-cols-3">
        <Row label="Unique holders (on chain)" hint={counts.status === 'ready' ? 'Distinct owners with a non-zero balance. Complete scan.' : undefined}>{counts.status === 'ready' ? <span className="tabular">{integer(counts.uniqueHolders)}</span> : <Unavailable reason="Not computed yet" />}</Row>
        <Row label="Token accounts" hint={counts.status === 'ready' ? `${integer(counts.nonZeroAccounts)} non-empty. One owner can have several accounts.` : undefined}>{counts.status === 'ready' ? <span className="tabular">{integer(counts.tokenAccounts)}</span> : <Unavailable reason="Not computed yet" />}</Row>
        <Row label="Top 20 accounts hold">{topShare === null ? <Unavailable /> : <span className="tabular">{pct(topShare)} of total supply</span>}</Row>
      </dl>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-sm">
        <Button type="button" variant="outline" size="sm" onClick={run} disabled={counts.status === 'loading'}>{counts.status === 'loading' ? 'Scanning token accounts…' : 'Count holders on chain'}</Button>
        <span className="text-xs text-ink-muted">Reads all token accounts of this mint once (owner and amount only). Large tokens can take several seconds.</span>
        {counts.status === 'error' && <span role="alert" className="text-sm text-negative">Could not complete: {counts.message}. No partial figure is shown.</span>}
      </div>
      {top.status === 'error' ? <p role="alert" className="border-t border-line px-4 py-4 text-sm text-warning">Largest holders could not be loaded: {top.message}</p> : top.status === 'ready' && top.rows.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="data-table">
            <caption className="sr-only">Largest token accounts of this mint</caption>
            <thead><tr><th scope="col">Token account</th><th scope="col">Owner</th><th scope="col" className="text-right">Balance</th><th scope="col" className="text-right">Share of supply</th></tr></thead>
            <tbody>{top.rows.map((r) => (
              <tr key={r.account}><td><AddressLink address={r.account} short copy={false} /></td><td>{r.owner ? <AddressLink address={r.owner} short copy={false} /> : '—'}</td><td className="tabular text-right">{decoded.decimals === null || r.amountRaw === null ? '—' : formatUnits(r.amountRaw, decoded.decimals)}</td><td className="tabular text-right">{pct(r.shareBps)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
