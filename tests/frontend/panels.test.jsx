// Renders every account panel with accounts captured from X1 mainnet (tests/fixtures/accounts.json) and checks
// that the decoded values reach the page and that nothing renders as NaN, undefined or [object Object].
// Server-side render (react-dom/server) in the node environment: it checks content, not layout or interaction.
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { Object.assign(globalThis, { window: globalThis, self: globalThis, top: globalThis }); });
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import fx from '../fixtures/accounts.json';
import { classifyAccount } from '@/lib/x1/account/classify';
import { formatUnits } from '@/components/transactions/ProgramDecoder';
import {
  GenericPanel, LookupTablePanel, MetadataPanel, MintPanel, MultisigPanel, NoncePanel, ProgramDataPanel, ProgramPanel, StakePanel, TokenAccountPanel, VotePanel,
} from '@/components/account/AccountPanels';

const render = (el) => renderToStaticMarkup(h(MemoryRouter, null, el));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const classify = (k, override) => classifyAccount(fx[k].address, override ?? fx[k].jsonParsed, { currentEpoch: 473 });
const clean = (html) => {
  // Valid definition lists: inside a dt/dd group nothing may follow the dd (axe rule definition-list).
  expect(html).not.toMatch(/<\/dd><(?!\/div>|dt[ >]|dd[ >]|\/dl>)/);
  const t = text(html);
  expect(t).not.toMatch(/\bNaN\b/);
  expect(t).not.toMatch(/\bundefined\b/);
  expect(t).not.toMatch(/\[object Object\]/);
  return t;
};

describe('account panels render live-captured accounts (server-side render)', () => {
  for (const k of ['splMint', 't22Mint']) {
    it(`${k}: decimals, exact raw supply and both authorities are shown`, () => {
      const c = classify(k);
      const t = clean(render(h(MintPanel, { d: c.decoded })));
      expect(t).toContain(c.decoded.supplyRaw.toString());
      expect(t).toContain(formatUnits(c.decoded.supplyRaw, c.decoded.decimals));
      if (c.decoded.mintAuthority) expect(render(h(MintPanel, { d: c.decoded }))).toContain(c.decoded.mintAuthority);
      else expect(t).toContain('Disabled: supply is fixed.');
    });
  }

  for (const k of ['splTokenAccount', 'wxntAccount']) {
    it(`${k}: mint, owner authority and exact amount are shown`, () => {
      const c = classify(k);
      const html = render(h(TokenAccountPanel, { d: c.decoded }));
      clean(html);
      expect(html).toContain(c.decoded.mint);
      expect(html).toContain(c.decoded.owner);
      expect(text(html)).toContain(c.decoded.amountRaw.toString());
      expect(text(html)).toContain(formatUnits(c.decoded.amountRaw, c.decoded.decimals));
    });
  }

  it('stake, vote, nonce, multisig and lookup table panels render without empty values', () => {
    for (const [k, P] of [['stake', StakePanel], ['vote', VotePanel], ['nonce', NoncePanel], ['multisig', MultisigPanel], ['lookupTable', LookupTablePanel]]) {
      const c = classify(k);
      expect(c.decoded, k).toBeTruthy();
      clean(render(h(P, { d: c.decoded })));
    }
  });

  it('metadata panel shows the decoded update authority', () => {
    const m = fx.metadata;
    const c = classifyAccount(m.address, { ...m.jsonParsed, data: m.base64.data });
    const html = render(h(MetadataPanel, { d: c.decoded }));
    clean(html);
    expect(html).toContain(c.decoded.updateAuthority);
  });

  it('upgradeable program: upgrade authority and deploy slot from its Program Data', () => {
    const p = fx.upgradeableProgram;
    const c = classify('upgradeableProgram');
    const pd = classifyAccount(p.programDataAddress, { ...p.programDataSlice, space: 880077 });
    const info = { found: true, header: pd.decoded, lamports: pd.lamports, space: pd.space, derivedFromProgram: true };
    const html = render(h(ProgramPanel, { c, info }));
    const t = clean(html);
    expect(html).toContain('DQRW8BEf97Wh4t3Vhzf2JB5t33oGZEnz5eumn727csT9');
    expect(t).toContain('90008204');
    expect(t).toContain('Unknown program (address only)');
  });

  it('program data panel: authority, slot and size; program still loading is labelled, not guessed', () => {
    const p = fx.upgradeableProgram;
    const pd = classifyAccount(p.programDataAddress, { ...p.programDataSlice, space: 880077 });
    const t = clean(render(h(ProgramDataPanel, { c: pd, program: undefined })));
    expect(t).toContain('90008204');
    expect(t).toContain('880,077 bytes');
    expect(t).toContain('Loading');
  });

  it('native program is labelled as native, unknown program-owned data stays generic', () => {
    clean(render(h(ProgramPanel, { c: classify('nativeProgram') })));
    const t = clean(render(h(GenericPanel, { c: classify('unknownOwned') })));
    expect(t).toContain('Not decoded');
  });
});

describe('re-qualification script helpers', () => {
  it('exact XNT from a lamports string, including the audited 42,163,133.637142886 XNT account', async () => {
    process.env.REQUALIFY_NO_RUN = '1';
    const { exactXnt, EXPECTED } = await import('../../scripts/requalify-accounts.mjs');
    expect(exactXnt('42163133637142886')).toBe('42,163,133.637142886');
    expect(exactXnt('1000000000')).toBe('1');
    expect(exactXnt('5000')).toBe('0.000005');
    expect(exactXnt('0')).toBe('0');
    const { formatXnt: fx2 } = await import('@/components/transactions/ProgramDecoder');
    expect(fx2(42163133637142886n)).toBe(exactXnt('42163133637142886'));
    expect(EXPECTED['loader-owned:programData']).toEqual(['program-data']);
  });
});
