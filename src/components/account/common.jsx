import { Link } from 'react-router-dom';
import { CopyButton, Pill } from '@/components/ds/Primitives';
import { programName } from '@/lib/x1/account/classify';
import { shortAddress } from '@/lib/format';
import { createPageUrl } from '@/utils';

export const accountUrl = (address) => `${createPageUrl('AddressLookup')}?address=${encodeURIComponent(address)}`;

/** @param {{ label?: any, children?: any, hint?: any }} props */
export function Row({ label, children, hint }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 min-w-0 break-words text-sm text-ink">
        {children}
        {/* Inside the dd: a definition list group may hold only dt and dd elements (axe definition-list). */}
        {hint ? <span className="mt-0.5 block text-xs text-ink-faint">{hint}</span> : null}
      </dd>
    </div>
  );
}

/** Address that links to its own account view, with the recognised program name when there is one. */
export function AddressLink({ address, short = false, copy = true }) {
  if (!address) return null;
  const name = programName(address);
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
      {name ? <span className="font-medium">{name}</span> : null}
      <Link to={accountUrl(address)} title={address} className={`mono text-ink-soft hover:text-brand ${short ? '' : 'break-all'}`}>{short ? shortAddress(address, 6, 6) : address}</Link>
      {copy ? <CopyButton value={address} label="Copy address" /> : null}
    </span>
  );
}

/** Authority fields: an unset (revoked) authority is a meaningful state, not a missing value. */
export function Authority({ address, unsetLabel = 'None (disabled)' }) {
  return address ? <AddressLink address={address} /> : <span className="text-ink-muted">{unsetLabel}</span>;
}

const TONES = {
  wallet: 'brand', mint: 'violet', 'token-account': 'neutral', multisig: 'neutral', stake: 'positive', vote: 'positive', program: 'warning', 'native-program': 'warning', 'loader-program': 'warning',
  'program-data': 'warning', 'lookup-table': 'neutral', nonce: 'neutral', metadata: 'violet', nonexistent: 'neutral',
};
export function KindPill({ kind, label }) {
  return <Pill tone={TONES[kind] || 'neutral'}>{label}</Pill>;
}
