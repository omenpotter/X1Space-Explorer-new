// Read-only check of the live production site: security headers, robots.txt, sitemap and canonical tag.
// It sends plain GET requests to https://x1space.xyz and changes nothing.
// Production headers are set by the host (Base44), not by this repository, so a missing header here is a hosting
// setting for the owner to decide on. Results go to docs/audit/2026-12-12-remediation/prod-check.json.
import fs from 'node:fs';

const SITE = process.env.PROD_URL || 'https://x1space.xyz';
const OUT = 'docs/audit/2026-12-12-remediation/prod-check.json';
const results = [];
const check = async (name, fn) => {
  try {
    const detail = await fn();
    results.push({ name, pass: true, detail: detail || '' });
    console.log(`PASS  ${name}${detail ? '  — ' + detail : ''}`);
  } catch (e) {
    const msg = String(e.message).replace(/\s+/g, ' ').trim().slice(0, 300);
    results.push({ name, pass: false, detail: msg });
    console.log(`FAIL  ${name}  — ${msg}`);
  }
};
const expect = (c, m) => { if (!c) throw new Error(m); };
const get = (path) => fetch(new URL(path, SITE), { redirect: 'follow', headers: { 'user-agent': 'x1space-verify/1.0' } });

const home = await get('/');
const html = await home.text();
const h = (k) => home.headers.get(k) || '';
const headers = Object.fromEntries(home.headers.entries());

await check('home page answers 200 over HTTPS', async () => {
  expect(home.ok, `status ${home.status}`);
  expect(home.url.startsWith('https://'), `final URL ${home.url}`);
  return home.url;
});
await check('HTTP redirects to HTTPS', async () => {
  const r = await fetch(SITE.replace(/^https:/, 'http:'), { redirect: 'manual' });
  const loc = r.headers.get('location') || '';
  expect(r.status >= 300 && r.status < 400 && loc.startsWith('https://'), `status ${r.status}, location "${loc}"`);
  return `${r.status} to ${loc}`;
});
await check('Strict-Transport-Security is set', async () => {
  const v = h('strict-transport-security');
  const age = Number(/max-age=(\d+)/i.exec(v)?.[1] || 0);
  expect(age >= 15552000, `"${v || 'missing'}" (want max-age of at least 180 days)`);
  return v;
});
await check('X-Content-Type-Options is nosniff', async () => {
  expect(/nosniff/i.test(h('x-content-type-options')), `"${h('x-content-type-options') || 'missing'}"`);
});
await check('framing is blocked (X-Frame-Options or CSP frame-ancestors)', async () => {
  const xfo = h('x-frame-options');
  const csp = h('content-security-policy');
  expect(/deny|sameorigin/i.test(xfo) || /frame-ancestors/i.test(csp), `X-Frame-Options "${xfo || 'missing'}", CSP "${csp || 'missing'}"`);
  return xfo || 'CSP frame-ancestors';
});
await check('Referrer-Policy is set', async () => {
  expect(h('referrer-policy'), 'missing');
  return h('referrer-policy');
});
// Base44 lets an app turn on a restrictive Permissions-Policy header (its "browser permissions" setting) but not
// set a Content-Security-Policy header. The site ships its CSP in a <meta http-equiv> tag, which browsers enforce
// the same way except for frame-ancestors; framing is covered by the X-Frame-Options check above. So the CSP check
// accepts the header or the meta tag and says which one it found.
const metaCsp = /<meta\b[^>]*http-equiv\s*=\s*["']content-security-policy["'][^>]*>/i.exec(html)?.[0] || '';
const metaCspValue = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(metaCsp)?.slice(1).find(Boolean) || '';
await check('Content-Security-Policy is set (response header, or meta tag where the host allows no header)', async () => {
  const header = h('content-security-policy');
  expect(header || metaCspValue, 'missing: no CSP response header and no CSP meta tag in the served HTML');
  expect(header || /default-src/i.test(metaCspValue), `CSP meta tag has no default-src: "${metaCspValue.slice(0, 80)}"`);
  return header ? `header: ${header.slice(0, 100)}` : `meta tag only (Base44 allows no CSP header): ${metaCspValue.slice(0, 100)}`;
});
await check('Permissions-Policy is set', async () => {
  expect(h('permissions-policy'), 'missing (Base44 setting: Security, Browser permissions)');
  return h('permissions-policy').slice(0, 120);
});
await check('server does not advertise its software version', async () => {
  const leak = ['server', 'x-powered-by'].map((k) => h(k)).filter((v) => /\d+\.\d+/.test(v));
  expect(leak.length === 0, leak.join(', '));
});
await check('robots.txt is served and points to a sitemap', async () => {
  const r = await get('/robots.txt');
  const t = await r.text();
  expect(r.ok && /user-agent/i.test(t), `status ${r.status}`);
  expect(/sitemap:/i.test(t), 'no Sitemap line');
  return (/sitemap:\s*(\S+)/i.exec(t)?.[1]) || '';
});
await check('sitemap.xml is served as XML with URLs', async () => {
  const r = await get('/sitemap.xml');
  const t = await r.text();
  expect(r.ok && /<(urlset|sitemapindex)/.test(t), `status ${r.status}, starts "${t.slice(0, 60).replace(/\s+/g, ' ')}"`);
  return `${(t.match(/<loc>/g) || []).length} entries`;
});
await check('home page has a canonical link on the production domain', async () => {
  const c = /<link[^>]+rel=["']canonical["'][^>]*>/i.exec(html)?.[0] || '';
  const href = /href=["']([^"']+)/i.exec(c)?.[1] || '';
  expect(href.startsWith(SITE), `canonical "${href || 'missing'}"`);
  return href;
});
// Attribute order and quoting vary between hosts, so read every <meta> tag's attributes by name.
const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => Object.fromEntries([...m[0].matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((a) => [a[1].toLowerCase(), a[2] ?? a[3]])));
const meta = (key) => metas.find((m) => (m.name || m.property || '').toLowerCase() === key)?.content || '';
const clean = (v) => String(v).replace(/\s+/g, ' ').trim();
await check('home page has a title and description', async () => {
  const title = clean(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] || '');
  const desc = clean(meta('description'));
  expect(title && desc, `title "${title || 'missing'}", description "${desc.slice(0, 60) || 'missing'}", og:description "${clean(meta('og:description')).slice(0, 60) || 'missing'}", ${metas.length} meta tags in the served HTML`);
  return `${title} | ${desc.slice(0, 60)}`;
});

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(OUT, JSON.stringify({ ranAt: new Date().toISOString(), site: SITE, finalUrl: home.url, status: home.status, headers, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
