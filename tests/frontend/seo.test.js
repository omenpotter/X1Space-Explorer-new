import { describe, it, expect } from 'vitest';
import { metaFor, structuredData, serializeJsonLd, PAGE_DESCRIPTIONS, PAGE_TITLES, NOINDEX, isPubkeyLike } from '@/lib/pageMeta';
import { PAGES, eligibleValidators } from '../../scripts/generate-sitemaps.mjs';
import fs from 'node:fs';

const VOTE = '7ZPky9oA5bDzCwpuBk9BshFX3BXNXzN9DjpnRcphNGtn';

describe('descriptions', () => {
  it('every indexable page has a unique description of useful length', () => {
    const indexable = Object.keys(PAGE_TITLES).filter((p) => !NOINDEX.has(p) && p !== 'ValidatorDetail');
    const seen = new Set();
    for (const p of indexable) {
      const d = PAGE_DESCRIPTIONS[p];
      expect(d, p).toBeTruthy();
      expect(d.length, p).toBeGreaterThanOrEqual(70);
      expect(d.length, p).toBeLessThanOrEqual(165);
      expect(seen.has(d), p).toBe(false);
      seen.add(d);
    }
  });
});

describe('public identity and trust pages', () => {
  it('uses the approved homepage title and description before and after hydration', () => {
    const home = metaFor('/');
    const html = fs.readFileSync('index.html', 'utf8');
    expect(home.title).toBe('X1 Space Explorer | X1 Blockchain Explorer');
    expect(home.description).toBe('X1 Space Explorer lets you look up X1 mainnet blocks, transactions, addresses, validators, and tokens, and track liquidity pools and network health.');
    expect(html).toContain(`<title>${home.title}</title>`);
    expect(html).toContain(`name="description" content="${home.description}"`);
    expect(html).not.toContain('rel="canonical"');
  });

  it.each(['About', 'Contact', 'Privacy', 'Terms'])('indexes /%s with its own canonical and sitemap entry', (page) => {
    const canonical = `https://x1space.xyz/${page}`;
    expect(metaFor(`/${page.toLowerCase()}`, true, '?ref=example')).toMatchObject({ canonical, robots: 'index, follow' });
    expect(fs.readFileSync('public/sitemap-pages.xml', 'utf8')).toContain(`<loc>${canonical}</loc>`);
  });

  it('identifies the website once and includes the visible support email on Contact', () => {
    const home = structuredData(metaFor('/'))['@graph'];
    expect(home.filter((node) => node['@type'] === 'WebApplication')).toHaveLength(1);
    expect(home.find((node) => node['@type'] === 'WebSite').name).toBe('X1 Space Explorer');
    const contact = structuredData(metaFor('/Contact'))['@graph'];
    expect(contact.find((node) => node['@type'] === 'Organization').email).toBe('support@arkbslabs.com');
    expect(structuredData(metaFor('/AddressLookup'))).toBeNull();
  });
});

describe('validator entity URLs', () => {
  it('valid vote pubkey -> self-referencing canonical, indexable', () => {
    const m = metaFor('/validatordetail', true, `?id=${VOTE}`);
    expect(m.canonical).toBe(`https://x1space.xyz/ValidatorDetail?id=${VOTE}`);
    expect(m.robots).toBe('index, follow');
  });
  it('missing, malformed or hostile id -> noindex and no new canonical', () => {
    for (const q of ['', '?id=', '?id=abc', '?id=<script>', `?id=${VOTE}0OIl`, '?foo=bar']) {
      const m = metaFor('/ValidatorDetail', true, q);
      expect(m.robots, q).toBe('noindex, follow');
      expect(m.canonical, q).toBe('https://x1space.xyz/ValidatorDetail');
    }
  });
  it('query strings never create canonicals on other pages', () => {
    expect(metaFor('/TokenExplorer', true, '?mint=abc&q=x').canonical).toBe('https://x1space.xyz/TokenExplorer');
    expect(metaFor('/Blocks', true, '?page=9').canonical).toBe('https://x1space.xyz/Blocks');
  });
  it('isPubkeyLike', () => {
    expect(isPubkeyLike(VOTE)).toBe(true);
    expect(isPubkeyLike('0'.repeat(40))).toBe(false);
  });
});

describe('structured data', () => {
  it('home has Organization, WebSite and WebApplication; inner pages have breadcrumbs', () => {
    const home = structuredData(metaFor('/'))['@graph'].map((n) => n['@type']);
    expect(home).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'WebPage', 'WebApplication']));
    const v = structuredData(metaFor('/ValidatorDetail', true, `?id=${VOTE}`))['@graph'];
    const bc = v.find((n) => n['@type'] === 'BreadcrumbList');
    expect(bc.itemListElement.map((i) => i.item)).toEqual(['https://x1space.xyz/', 'https://x1space.xyz/Validators', `https://x1space.xyz/ValidatorDetail?id=${VOTE}`]);
    expect(structuredData(metaFor('/Learn'))['@graph'].some((n) => n['@type'] === 'TechArticle' && n.dateModified)).toBe(true);
  });
  it('404 pages have no structured data', () => {
    expect(structuredData(metaFor('/nope'))).toBeNull();
  });
  it('never contains ratings or reviews', () => {
    for (const p of Object.keys(PAGE_TITLES)) expect(JSON.stringify(structuredData(metaFor(`/${p}`)) || {})).not.toMatch(/aggregateRating|"review"/i);
  });
  it('serializer cannot close a script element', () => {
    const s = serializeJsonLd({ name: '</script><img src=x onerror=alert(1)>' });
    expect(s).not.toMatch(/</);
    expect(JSON.parse(s).name).toContain('</script>');
  });
});

describe('sitemaps', () => {
  it('sitemap pages are exactly the indexable pages', () => {
    for (const p of PAGES.filter(Boolean)) {
      expect(PAGE_TITLES[p], p).toBeTruthy();
      expect(NOINDEX.has(p), p).toBe(false);
    }
    const xml = fs.readFileSync('public/sitemap-pages.xml', 'utf8');
    expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url)).toEqual(PAGES.map((page) => `https://x1space.xyz/${page}`));
    expect(fs.readFileSync('public/sitemap.xml', 'utf8')).toMatch(/<sitemapindex/);
  });
  it('validator eligibility excludes delinquent, unstaked and malformed accounts', () => {
    const out = eligibleValidators({
      current: [{ votePubkey: VOTE, activatedStake: 5 }, { votePubkey: 'bad<key>', activatedStake: 9 }, { votePubkey: '11111111111111111111111111111111', activatedStake: 0 }],
      delinquent: [{ votePubkey: '9oCgTnLY7akSYPaLmTh6TdcXZ49raaBDMdVePXcwNCGB', activatedStake: 100 }],
    });
    expect(out).toEqual([VOTE]);
  });
  it('every validator sitemap URL is a valid indexable entity URL', () => {
    const xml = fs.readFileSync('public/sitemap-validators.xml', 'utf8');
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThan(0);
    for (const u of locs) {
      const url = new URL(u);
      const m = metaFor(url.pathname, true, url.search);
      expect(m.canonical).toBe(u);
      expect(m.robots).toBe('index, follow');
    }
  });
});

describe('indexing closure (D5, D6)', () => {
  const indexable = Object.keys(PAGE_TITLES).filter((p) => !NOINDEX.has(p) && p !== 'ValidatorDetail' && p !== 'Dashboard');
  it('every indexable page is in the pages sitemap', () => {
    const xml = fs.readFileSync('public/sitemap-pages.xml', 'utf8');
    for (const p of indexable) expect(xml, p).toContain(`<loc>https://x1space.xyz/${p}</loc>`);
  });
  it('llms.txt lists the Glossary and every guide page it links to is a real indexable page', () => {
    const txt = fs.readFileSync('public/llms.txt', 'utf8');
    expect(txt).toContain('https://x1space.xyz/Glossary');
    for (const [, path] of txt.matchAll(/\]\(https:\/\/x1space\.xyz\/([A-Za-z]+)\)/g)) expect(indexable, path).toContain(path);
  });
  it('account, transaction and block views are never indexable, whatever the address', () => {
    for (const page of ['AddressLookup', 'TransactionDetail', 'BlockDetail', 'TransactionFlowPage']) {
      const m = metaFor(`/${page}`, true, '?address=' + 'A'.repeat(44));
      expect(m.robots).toMatch(/noindex/);
    }
  });
  it('robots.txt keeps private routes out and points at the sitemap index', () => {
    const r = fs.readFileSync('public/robots.txt', 'utf8');
    for (const p of ['/OAuthConsent', '/CustomDashboard', '/PortfolioTracker', '/Watchlist', '/functions/']) expect(r).toContain(`Disallow: ${p}`);
    expect(r).toContain('Sitemap: https://x1space.xyz/sitemap.xml');
  });
});
