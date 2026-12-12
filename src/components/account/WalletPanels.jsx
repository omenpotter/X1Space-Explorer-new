import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { Panel, Pill } from '@/components/ds/Primitives';
import { EmptyState } from '@/components/ds/States';
import { TokenAvatar } from '@/components/ds/Avatar';
import { formatUnits, formatXnt } from '@/components/transactions/ProgramDecoder';
import { PROGRAM } from '@/lib/x1/account/constants';
import { DASH, integer, shortAddress } from '@/lib/format';
import { accountUrl, AddressLink } from './common';

const PROGRAM_LABEL = { [PROGRAM.token]: ['SPL Token', 'neutral'], [PROGRAM.token2022]: ['Token-2022', 'violet'] };

export function HoldingsPanel({ holdings, names, nft, showEmpty = false }) {
  const rows = holdings.accounts.filter((a) => showEmpty || a.amountRaw > 0n);
  const empty = holdings.accounts.length - holdings.accounts.filter((a) => a.amountRaw > 0n).length;
  const mints = new Set(rows.map((r) => r.mint));
  return (
    <Panel title="Token holdings" description={`Every token account owned by this wallet under SPL Token and Token-2022 (${integer(rows.length)} non-empty across ${integer(mints.size)} token${mints.size === 1 ? '' : 's'}${empty ? `; ${empty} empty account${empty === 1 ? '' : 's'} hidden` : ''}). Several accounts can hold the same token; each is its own row.`}>
      {!holdings.complete && <p role="alert" className="border-b border-line px-4 py-3 text-sm text-warning">Holdings under {holdings.failedPrograms.map((p) => PROGRAM_LABEL[p]?.[0] || p).join(' and ')} could not be loaded, so this list is incomplete.</p>}
      {rows.length === 0 ? (
        <EmptyState icon={Wallet} title="No token holdings" description={holdings.complete ? 'This wallet owns no non-empty token accounts.' : 'None were found in the programs that responded.'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <caption className="sr-only">Token accounts owned by this wallet</caption>
            <thead><tr><th scope="col">Token</th><th scope="col" className="text-right">Balance</th><th scope="col" className="hidden md:table-cell">Program</th><th scope="col" className="hidden lg:table-cell">Token account</th></tr></thead>
            <tbody>
              {rows.map((h) => {
                const t = names[h.mint];
                const [plabel, ptone] = PROGRAM_LABEL[h.program] || ['Token program', 'neutral'];
                return (
                  <tr key={h.account}>
                    <td>
                      <span className="flex min-w-0 items-center gap-3">
                        <TokenAvatar token={t || { mint: h.mint }} size={28} />
                        <span className="min-w-0">
                          <Link to={accountUrl(h.mint)} className="block truncate font-medium text-ink hover:text-brand">{t ? t.name || t.symbol || 'Unnamed token' : 'Unlisted token'}{t?.symbol && t?.name ? <span className="ml-2 text-xs text-ink-muted">{t.symbol}</span> : null}</Link>
                          <span className="mono block text-xs text-ink-faint" title={h.mint}>{shortAddress(h.mint, 6, 6)}</span>
                        </span>
                        {nft?.has(h.mint) && <Pill tone="violet" title="Decimals 0, supply 1, mint authority disabled. Says nothing about collection or authenticity.">NFT-like</Pill>}
                      </span>
                    </td>
                    <td className="tabular text-right">{formatUnits(h.amountRaw, h.decimals ?? 0)}{h.state && h.state !== 'initialized' ? <span className="ml-1 text-xs text-warning">({h.state})</span> : null}</td>
                    <td className="hidden md:table-cell"><span className="inline-flex gap-1"><Pill tone={ptone}>{plabel}</Pill>{h.isAssociated === true && <Pill tone="positive" title="Re-derived from the wallet, token program and mint">Associated</Pill>}{h.isNative && <Pill tone="brand">Wrapped XNT</Pill>}</span></td>
                    <td className="hidden lg:table-cell"><Link to={accountUrl(h.account)} className="mono text-xs text-ink-muted hover:text-brand" title={h.account}>{shortAddress(h.account, 6, 6)}</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const STAKE_TONE = { active: 'positive', activating: 'warning', deactivating: 'warning', inactive: 'neutral' };
export function StakeRelationsPanel({ stake }) {
  if (!stake) return null;
  const total = stake.accounts.reduce((a, s) => a + (s.delegatedLamports ?? 0n), 0n);
  return (
    <Panel title="Stake accounts" description="Stake accounts where this wallet is the staker or the withdrawer. Status is derived from activation and deactivation epochs.">
      {!stake.complete && <p role="alert" className="border-b border-line px-4 py-3 text-sm text-warning">One of the two stake lookups failed, so this list may be incomplete.</p>}
      {stake.accounts.length === 0 ? (
        <p className="px-4 py-5 text-sm text-ink-muted">No stake accounts reference this wallet as staker or withdrawer.</p>
      ) : (
        <>
          <p className="px-4 pt-3 text-sm text-ink-soft">Total delegated: <span className="tabular font-medium text-ink">{formatXnt(total)} XNT</span> across {integer(stake.accounts.length)} account{stake.accounts.length === 1 ? '' : 's'}.</p>
          <div className="overflow-x-auto">
            <table className="data-table">
              <caption className="sr-only">Stake accounts related to this wallet</caption>
              <thead><tr><th scope="col">Stake account</th><th scope="col">Status</th><th scope="col" className="text-right">Delegated (XNT)</th><th scope="col" className="hidden md:table-cell">Validator</th><th scope="col" className="hidden lg:table-cell">Epochs</th></tr></thead>
              <tbody>
                {stake.accounts.slice(0, 50).map((s) => (
                  <tr key={s.address}>
                    <td><AddressLink address={s.address} short /></td>
                    <td><Pill tone={STAKE_TONE[s.status] || 'neutral'}>{s.status}</Pill></td>
                    <td className="tabular text-right">{s.delegatedLamports === null ? DASH : formatXnt(s.delegatedLamports)}</td>
                    <td className="hidden md:table-cell">{s.voter ? <AddressLink address={s.voter} short copy={false} /> : DASH}</td>
                    <td className="hidden lg:table-cell text-xs tabular">{s.delegatedLamports === null ? DASH : `activated ${String(s.activationEpoch)}${s.deactivationEpoch !== null ? `, deactivating ${String(s.deactivationEpoch)}` : ''}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {stake.accounts.length > 50 && <p className="border-t border-line px-4 py-3 text-xs text-ink-muted">Showing the first 50 of {integer(stake.accounts.length)} stake accounts. The total above covers all of them.</p>}
        </>
      )}
    </Panel>
  );
}
