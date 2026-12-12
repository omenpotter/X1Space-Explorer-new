// One detail panel per account type. Every value shown is read from the decoded account; a field the chain does not
// provide is shown as unavailable, and a disabled authority is shown as such rather than as missing data.
import { Link } from 'react-router-dom';
import { Panel, Pill } from '@/components/ds/Primitives';
import { Unavailable } from '@/components/ds/States';
import { formatUnits, formatXnt } from '@/components/transactions/ProgramDecoder';
import { PROGRAM, PROGRAM_NAMES } from '@/lib/x1/account/constants';
import { integer, DASH } from '@/lib/format';
import { safeUrl } from '@/lib/safeUrl';
import { AddressLink, Authority, Row, accountUrl } from './common';

const grid = 'grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3';
const epoch = (v) => (v === null || v === undefined ? <Unavailable /> : <span className="tabular">{String(v)}</span>);

export function MintPanel({ d, tokenInfo }) {
  const supply = d.supplyRaw === null || d.decimals === null ? null : formatUnits(d.supplyRaw, d.decimals);
  const name = d.metadata?.name || tokenInfo?.name || null;
  const symbol = d.metadata?.symbol || tokenInfo?.symbol || null;
  return (
    <>
      <Panel title="Token mint" description={`Decoded from the ${d.program === PROGRAM.token2022 ? 'Token-2022' : 'SPL Token'} mint account.`}>
        <dl className={grid}>
          <Row label="Token program"><AddressLink address={d.program} /></Row>
          <Row label="Decimals">{d.decimals === null ? <Unavailable /> : <span className="tabular">{d.decimals}</span>}</Row>
          <Row label="Total supply" hint={d.supplyRaw === 0n ? 'Zero supply: nothing has been minted.' : 'Exact on-chain total supply, not circulating supply.'}>
            {supply === null ? <Unavailable /> : <span className="tabular">{supply}</span>}
          </Row>
          <Row label="Raw supply (base units)">{d.supplyRaw === null ? <Unavailable /> : <span className="tabular mono text-xs">{d.supplyRaw.toString()}</span>}</Row>
          <Row label="Mint authority" hint={d.mintAuthority ? 'Can mint more supply.' : 'Disabled: supply is fixed.'}><Authority address={d.mintAuthority} /></Row>
          <Row label="Freeze authority" hint={d.freezeAuthority ? 'Can freeze holder accounts.' : 'Disabled: accounts cannot be frozen.'}><Authority address={d.freezeAuthority} /></Row>
          {!d.isInitialized && <Row label="State"><Pill tone="warning">Not initialized</Pill></Row>}
        </dl>
      </Panel>
      <Panel title="Metadata" description={d.metadata ? 'Read from the mint\'s own Token-2022 metadata extension. Self-published by whoever controls the update authority; it is not verification.' : 'No on-mint metadata. Name and symbol may exist in a separate metadata account or an external listing.'}>
        <dl className={grid}>
          <Row label="Name">{name ? <span>{name}</span> : <Unavailable reason="No metadata found" />}</Row>
          <Row label="Symbol">{symbol ? <span>{symbol}</span> : <Unavailable reason="No metadata found" />}</Row>
          <Row label="Metadata update authority">{d.metadata ? <Authority address={d.metadata.updateAuthority} /> : <Unavailable reason="Applies to Token-2022 metadata" />}</Row>
          {d.metadata?.uri ? <Row label="Metadata URI (untrusted)"><a href={safeUrl(d.metadata.uri)} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all text-brand hover:underline">{d.metadata.uri}</a></Row> : null}
        </dl>
      </Panel>
      {d.extensions.length > 0 && (
        <Panel title="Token-2022 extensions" description="Extensions change how the token behaves when it is sent. Unsupported extensions are listed by name only.">
          <div className="space-y-3 p-4">
            <ul className="flex flex-wrap gap-2">{d.extensions.map((e) => <li key={e}><Pill tone="violet">{e}</Pill></li>)}</ul>
            {d.transferFee && (
              <dl className="grid gap-4 sm:grid-cols-2">
                <Row label="Transfer fee (current)">{d.transferFee.newer ? `${d.transferFee.newer.transferFeeBasisPoints / 100}% (max ${String(d.transferFee.newer.maximumFee)} base units), from epoch ${String(d.transferFee.newer.epoch)}` : <Unavailable />}</Row>
                <Row label="Fee config authority"><Authority address={d.transferFee.authority} /></Row>
                <Row label="Withdraw-withheld authority"><Authority address={d.transferFee.withdrawAuthority} /></Row>
                <Row label="Withheld in mint">{d.transferFee.withheld === null || d.decimals === null ? <Unavailable /> : formatUnits(d.transferFee.withheld, d.decimals)}</Row>
              </dl>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

export function TokenAccountPanel({ d, mintInfo, associated }) {
  return (
    <Panel title="Token account" description="A token account holds one token for one owner. The account is owned by the token program; the owner below is the authority that controls the tokens.">
      <dl className={grid}>
        <Row label="Mint"><AddressLink address={d.mint} /></Row>
        <Row label="Token owner (authority)" hint="The wallet or program allowed to move these tokens."><AddressLink address={d.owner} /></Row>
        <Row label="Owning token program"><AddressLink address={d.program} /></Row>
        <Row label="Balance">{d.amountRaw === null || d.decimals === null ? <Unavailable /> : <span className="tabular">{formatUnits(d.amountRaw, d.decimals)}</span>}</Row>
        <Row label="Raw balance (base units)"><span className="tabular mono text-xs">{d.amountRaw === null ? DASH : d.amountRaw.toString()}</span></Row>
        <Row label="State"><Pill tone={d.state === 'initialized' ? 'positive' : 'warning'}>{d.state || 'unknown'}</Pill></Row>
        <Row label="Native (wrapped XNT)">{d.isNative ? <Pill tone="brand">Wrapped XNT</Pill> : 'No'}</Row>
        <Row label="Associated token account" hint="Re-derived from owner, token program and mint.">{associated === undefined ? <Unavailable reason="Not checked" /> : associated ? <Pill tone="positive">Yes</Pill> : 'No (a separately created token account)'}</Row>
        <Row label="Delegate">{d.delegate ? <><AddressLink address={d.delegate} /> <span className="text-xs text-ink-muted">up to {d.delegatedAmountRaw === null || d.decimals === null ? DASH : formatUnits(d.delegatedAmountRaw, d.decimals)}</span></> : <span className="text-ink-muted">None</span>}</Row>
        <Row label="Close authority"><Authority address={d.closeAuthority} unsetLabel="None (the owner closes it)" /></Row>
        {d.rentExemptReserve !== null && <Row label="Rent-exempt reserve (wrapped XNT)">{formatXnt(d.rentExemptReserve)} XNT</Row>}
        {mintInfo && <Row label="Token">{mintInfo.name || mintInfo.symbol ? `${mintInfo.name || ''} ${mintInfo.symbol ? `(${mintInfo.symbol})` : ''}` : <Unavailable reason="No listed name" />}</Row>}
      </dl>
    </Panel>
  );
}

export function MultisigPanel({ d }) {
  return (
    <Panel title="Token multisig" description="An m-of-n authority that can be set as a mint, freeze or token owner authority.">
      <dl className={grid}>
        <Row label="Required signatures">{d.required ?? <Unavailable />}</Row>
        <Row label="Configured signers">{d.valid ?? <Unavailable />}</Row>
      </dl>
      <ul className="space-y-1 border-t border-line p-4 text-sm">{d.signers.map((s) => <li key={s}><AddressLink address={s} /></li>)}</ul>
    </Panel>
  );
}

export function NoncePanel({ d }) {
  return (
    <Panel title="Durable nonce account" description="Holds a stored blockhash so a transaction can be signed offline and sent later.">
      <dl className={grid}>
        <Row label="State"><Pill tone={d.state === 'initialized' ? 'positive' : 'warning'}>{d.state || 'unknown'}</Pill></Row>
        <Row label="Nonce authority"><Authority address={d.authority} /></Row>
        <Row label="Stored blockhash"><span className="mono break-all text-xs">{d.blockhash || DASH}</span></Row>
        <Row label="Lamports per signature">{d.lamportsPerSignature === null ? <Unavailable /> : <span className="tabular">{d.lamportsPerSignature.toString()}</span>}</Row>
      </dl>
    </Panel>
  );
}

const STATUS_TONE = { active: 'positive', activating: 'warning', deactivating: 'warning', inactive: 'neutral', undelegated: 'neutral', delegated: 'neutral', uninitialized: 'neutral' };
export function StakePanel({ d }) {
  return (
    <Panel title="Stake account" description={d.statusNote}>
      <dl className={grid}>
        <Row label="Status"><Pill tone={STATUS_TONE[d.status] || 'neutral'}>{d.status}</Pill></Row>
        <Row label="Delegated stake">{d.delegatedLamports === null ? <span className="text-ink-muted">Not delegated</span> : <span className="tabular">{formatXnt(d.delegatedLamports)} XNT</span>}</Row>
        <Row label="Validator (vote account)">{d.voter ? <AddressLink address={d.voter} /> : <span className="text-ink-muted">None</span>}</Row>
        <Row label="Activation epoch">{d.delegatedLamports === null ? DASH : epoch(d.activationEpoch)}</Row>
        <Row label="Deactivation epoch">{d.delegatedLamports === null ? DASH : d.deactivationEpoch === null ? <span className="text-ink-muted">Not deactivating</span> : epoch(d.deactivationEpoch)}</Row>
        <Row label="Rent-exempt reserve">{d.rentExemptReserve === null ? <Unavailable /> : `${formatXnt(d.rentExemptReserve)} XNT`}</Row>
        <Row label="Stake authority"><AddressLink address={d.staker} /></Row>
        <Row label="Withdraw authority"><AddressLink address={d.withdrawer} /></Row>
        <Row label="Lockup">{d.lockup && (d.lockup.unixTimestamp || d.lockup.epoch) ? `until epoch ${d.lockup.epoch} / ${new Date(d.lockup.unixTimestamp * 1000).toLocaleDateString()}, custodian ${d.lockup.custodian}` : 'None'}</Row>
      </dl>
    </Panel>
  );
}

export function VotePanel({ d }) {
  return (
    <Panel title="Vote account" description="Read from the parsed vote account. Open the validator profile for stake, skip rate and ranking.">
      <dl className={grid}>
        <Row label="Commission">{d.commission === null ? <Unavailable /> : `${d.commission}%`}</Row>
        <Row label="Root slot">{d.rootSlot === null ? <Unavailable /> : <span className="tabular">{integer(Number(d.rootSlot))}</span>}</Row>
        <Row label="Latest epoch credits">{d.lastEpochCredits ? <span className="tabular">epoch {d.lastEpochCredits.epoch}: {d.lastEpochCredits.credits !== null && d.lastEpochCredits.previousCredits !== null ? String(d.lastEpochCredits.credits - d.lastEpochCredits.previousCredits) : DASH} earned</span> : <Unavailable />}</Row>
        <Row label="Node identity">{d.nodePubkey ? <AddressLink address={d.nodePubkey} /> : <Unavailable />}</Row>
        <Row label="Authorized voter">{d.authorizedVoter ? <AddressLink address={d.authorizedVoter} /> : <Unavailable />}</Row>
        <Row label="Authorized withdrawer">{d.authorizedWithdrawer ? <AddressLink address={d.authorizedWithdrawer} /> : <Unavailable />}</Row>
      </dl>
    </Panel>
  );
}

export function LookupTablePanel({ d }) {
  return (
    <Panel title="Address lookup table" description="A table of addresses that versioned transactions reference by index.">
      <dl className={grid}>
        <Row label="Addresses stored"><span className="tabular">{integer(d.addressCount)}</span></Row>
        <Row label="Authority">{d.frozen ? <Pill>Frozen (no authority)</Pill> : <AddressLink address={d.authority} />}</Row>
        <Row label="Deactivation slot">{d.deactivationSlot === null ? <span className="text-ink-muted">Active</span> : <span className="tabular">{d.deactivationSlot.toString()}</span>}</Row>
      </dl>
      {d.addresses.length > 0 && <ul className="max-h-64 space-y-1 overflow-auto border-t border-line p-4 text-sm">{d.addresses.slice(0, 50).map((a) => <li key={a}><AddressLink address={a} short /></li>)}{d.addresses.length > 50 && <li className="text-xs text-ink-muted">Showing the first 50 of {integer(d.addresses.length)}.</li>}</ul>}
    </Panel>
  );
}

export function MetadataPanel({ d }) {
  return (
    <Panel title="Token metadata account" description="A Metaplex metadata account. Name, symbol and URI are written by the update authority and are not verified by this explorer.">
      <dl className={grid}>
        <Row label="Mint"><AddressLink address={d.mint} /></Row>
        <Row label="Name">{d.name || <Unavailable />}</Row>
        <Row label="Symbol">{d.symbol || <Unavailable />}</Row>
        <Row label="Update authority"><AddressLink address={d.updateAuthority} /></Row>
        {d.uri ? <Row label="URI (untrusted)"><a href={safeUrl(d.uri)} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all text-brand hover:underline">{d.uri}</a></Row> : null}
      </dl>
    </Panel>
  );
}

export function ProgramPanel({ c, info }) {
  const d = c.decoded;
  const programName = d.name || PROGRAM_NAMES[c.address] || null;
  const authority = info?.found ? info.header : null;
  return (
    <Panel title="Program" description="An executable account. Its name is shown only when the address is on this explorer's verified list; nothing is guessed.">
      <dl className={grid}>
        <Row label="Recognised name">{programName || <span className="text-ink-muted">Unknown program (address only)</span>}</Row>
        <Row label="Type">{c.kind === 'native-program' ? 'Native (built into the validator)' : c.kind === 'program' ? 'Upgradeable program' : 'Executable (other loader)'}</Row>
        <Row label="Loader"><AddressLink address={c.ownerProgram.id} /></Row>
        {d.programData && <Row label="Program Data account"><AddressLink address={d.programData} /></Row>}
        {c.kind === 'program' && (
          <>
            <Row label="Upgrade authority" hint={authority ? (authority.immutable ? 'Immutable: the code can no longer be changed.' : 'Upgradeable: this authority can replace the code.') : undefined}>
              {info === undefined ? <Unavailable reason="Loading" /> : !authority ? <Unavailable reason="Program Data could not be read" /> : authority.immutable ? <Pill>Immutable</Pill> : <AddressLink address={authority.upgradeAuthority} />}
            </Row>
            <Row label="Last deployed slot">{authority ? <Link to={`${'/blockdetail'}?slot=${authority.slot}`} className="tabular text-ink-soft hover:text-brand">{authority.slot.toString()}</Link> : <Unavailable />}</Row>
            <Row label="Program Data balance">{info?.found ? `${formatXnt(info.lamports)} XNT` : <Unavailable />}</Row>
            <Row label="Program Data size">{info?.found && info.space !== null ? `${integer(info.space)} bytes` : <Unavailable />}</Row>
            <Row label="Program Data address check" hint="Re-derived from the program address and the loader.">{info?.found ? (info.derivedFromProgram ? <Pill tone="positive">Matches the derived address</Pill> : <Pill tone="warning">Does not match the derived address</Pill>) : <Unavailable />}</Row>
          </>
        )}
      </dl>
    </Panel>
  );
}

export function ProgramDataPanel({ c, program }) {
  const d = c.decoded;
  return (
    <Panel title="Program Data account" description="Holds the deployed code of an upgradeable program. The code itself is not displayed.">
      <dl className={grid}>
        <Row label="Program">{program?.program ? <AddressLink address={program.program} /> : program?.ambiguous ? <Unavailable reason="More than one program points here" /> : program === undefined ? <Unavailable reason="Loading" /> : <Unavailable reason="No program account points here" />}</Row>
        <Row label="Upgrade authority">{d.immutable ? <Pill>Immutable</Pill> : <AddressLink address={d.upgradeAuthority} />}</Row>
        <Row label="Deployment slot"><Link to={`/blockdetail?slot=${d.slot}`} className="tabular text-ink-soft hover:text-brand">{d.slot.toString()}</Link></Row>
        <Row label="Data size">{c.space === null ? <Unavailable /> : `${integer(c.space)} bytes`}</Row>
        <Row label="Derived from program" hint="Re-derived from the program address and the loader.">{program?.derived === undefined ? <Unavailable reason="Needs the program" /> : program.derived ? <Pill tone="positive">Yes</Pill> : <Pill tone="warning">No</Pill>}</Row>
      </dl>
    </Panel>
  );
}

export function GenericPanel({ c }) {
  return (
    <Panel title="Account data" description={c.notes[0] || 'Raw account fields from the RPC.'}>
      <dl className={grid}>
        <Row label="Owning program"><AddressLink address={c.ownerProgram?.id} /></Row>
        <Row label="Decoding">{c.decodeStatus === 'decoded' ? 'Decoded' : 'Not decoded (raw fields only)'}</Row>
      </dl>
    </Panel>
  );
}

export { accountUrl };
