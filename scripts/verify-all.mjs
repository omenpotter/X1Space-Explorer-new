#!/usr/bin/env node
// Cross-platform version of scripts/verify-all.sh (works in Windows PowerShell, macOS and Linux).
// Writes docs/upgrade/verify-log.txt, then re-runs the 67-account matrix (scripts/requalify-accounts.mjs).
// Needs Node 20+, network access to the public X1 RPC, XDEX and geojs.io, and Playwright's Chromium:
//   npm ci && npm i --no-save playwright && npx playwright install chromium && node scripts/verify-all.mjs
// Set SKIP_REQUALIFY=1 to leave out the account matrix.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const LOG = path.join('docs', 'upgrade', 'verify-log.txt');
const WIN = process.platform === 'win32';
fs.mkdirSync(path.dirname(LOG), { recursive: true });
fs.writeFileSync(LOG, '');

const append = (s) => fs.appendFileSync(LOG, s);
const say = (s) => { console.log(s); append(s + '\n'); };
const step = (name) => { console.log(''); say(`=== ${name} ===`); };

const major = Number(process.versions.node.split('.')[0]);
const git = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
say(`commit: ${(git.stdout || 'unknown').trim()}`);
say(`date: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`);
say(`node: ${process.version} on ${process.platform}`);
if (major < 20) {
  say('Node 20 or newer is required (vitest and Playwright refuse older versions). Stopping.');
  process.exit(1);
}

// Runs a command through the shell, appends its output to the log, never stops the pass.
function run(name, cmd, env = {}) {
  step(name);
  return new Promise((resolve) => {
    const child = spawn(cmd, { shell: true, env: { ...process.env, ...env } });
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    child.on('close', (code) => { say(`[${name}] exit ${code}`); resolve(code); });
  });
}

function startServer(cmd, logFile, env = {}) {
  const out = fs.openSync(logFile, 'w');
  return spawn(cmd, { shell: true, detached: !WIN, stdio: ['ignore', out, out], env: { ...process.env, ...env } });
}
function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (WIN) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');
  } catch { /* already gone */ }
}
async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.status < 500) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const results = {};
const live = { NODE_USE_ENV_PROXY: '1', LIVE: '1' };
const proxy = { NODE_USE_ENV_PROXY: '1' };

results.eslint = await run('eslint', 'npx eslint .');
results.typecheck = await run('typecheck', 'npm run typecheck');
results.build = await run('production build', 'npm run build');
results.unit = await run('unit + contract tests', 'npx vitest run');
await run('npm audit (all)', 'npm audit');
await run('npm audit (production)', 'npm audit --omit=dev');

const tmp = fs.mkdtempSync(path.join(fs.realpathSync((await import('node:os')).tmpdir()), 'x1verify-'));
const preview = startServer('npx vite preview --port 4173 --host 127.0.0.1 --strictPort', path.join(tmp, 'preview.log'));
const functions = startServer('npx vite-node -c vitest.config.js scripts/dev-functions-server.ts', path.join(tmp, 'functions.log'), proxy);
const cleanup = () => { stopServer(preview); stopServer(functions); };
process.on('SIGINT', () => { cleanup(); process.exit(130); });

step('local servers');
const appUp = await waitFor('http://127.0.0.1:4173/', 60000);
const fnUp = await waitFor('http://127.0.0.1:8787/', 60000);
say(`app preview on 4173: ${appUp ? 'up' : 'DID NOT START'}`);
say(`functions server on 8787: ${fnUp ? 'up' : 'DID NOT START'}`);
if (!appUp || !fnUp) {
  for (const f of ['preview.log', 'functions.log']) {
    say(`--- ${f} ---`);
    try { append(fs.readFileSync(path.join(tmp, f), 'utf8') + '\n'); } catch { /* none */ }
  }
}

try {
  results.smoke = await run('live smoke', 'npx vitest run tests/live/smoke.test.ts', live);
  results.accuracy = await run('live accuracy', 'npx vitest run tests/live/accuracy.test.ts --disable-console-intercept --reporter=verbose', live);
  results.browser = await run('browser suite', 'node tests/e2e/run.mjs', proxy);
  results.detail = await run('detail routes', 'node tests/e2e/detail.mjs', proxy);
  results.x1view = await run('X1 View', 'node tests/e2e/x1view.mjs', proxy);
  results.keyboard = await run('keyboard audit', 'node tests/e2e/keyboard.mjs', proxy);
  results.seo = await run('SEO metadata', 'node tests/e2e/seo.mjs', proxy);
  results.perf = await run('performance and RPC cost', 'node tests/e2e/perf.mjs', { ...proxy, PERF_WINDOW_MS: '45000' });
  results.network = await run('network/credential audit', 'node tests/e2e/network.mjs', proxy);
  results.matrix = await run('expanded live matrix (blocks, skipped slots, failed tx, token accounts, pools)', 'node tests/e2e/matrix.mjs', proxy);
} finally {
  cleanup();
}

step('bundle credential scan');
const pattern = /fbx_[0-9a-f]{20,}|api-key=[A-Za-z0-9]{16,}|X1_NINJA_API_KEY|x1_[A-Za-z0-9]{20,}/;
const hits = [];
let maps = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      if (p.endsWith('.map')) maps++;
      if (pattern.test(fs.readFileSync(p, 'latin1'))) hits.push(p);
    }
  }
};
if (fs.existsSync('dist')) walk('dist');
say(hits.length ? `credential patterns found in: ${hits.join(', ')}` : 'no credential patterns in dist');
say(`source maps in dist: ${maps}`);
results.bundle = hits.length || maps ? 1 : 0;

if (process.env.SKIP_REQUALIFY !== '1') {
  results.requalify = await run('67-account requalification', 'npx --yes vite-node -c vitest.config.js scripts/requalify-accounts.mjs', proxy);
}

// Production is checked last and read-only: plain GET requests to the live site. It needs no local server.
results.production = await run('production site headers and SEO files', 'node tests/e2e/prod.mjs', proxy);

step('summary');
for (const [k, v] of Object.entries(results)) say(`${v === 0 ? 'PASS' : 'FAIL'}  ${k}`);
say('DONE');
console.log(`\nFull log: ${path.resolve(LOG)}`);
