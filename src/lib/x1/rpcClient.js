// Unified JSON-RPC client for the browser: one timeout, ordered failover with a
// short cooldown for failing endpoints, in-flight request de-duplication and an
// optional TTL cache. Every RPC call in the app goes through here.
import { X1_CONFIG } from './config';
import { getCached, setCache } from '@/components/x1/RpcCache';
import { parseJsonLossless } from './lossless';

const endpoints = X1_CONFIG.rpcEndpoints;
const cooldownUntil = new Array(endpoints.length).fill(0);
const inflight = new Map();
let preferred = 0;
let nextId = 1;

export class RpcError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = 'RpcError';
    this.kind = kind; // 'rpc' (node returned an error) | 'network' | 'timeout'
  }
}

// Concurrency limit: a page that fans out many reads must not flood the public node.
const MAX_CONCURRENT = 8;
let active = 0;
const waiting = [];
function acquire() {
  if (active < MAX_CONCURRENT) { active++; return Promise.resolve(); }
  return new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else active--;
}

// Network identity: an endpoint is used only if its genesis hash is X1 mainnet's. The result is remembered per
// endpoint, so the check costs one extra call per endpoint per visit. An unreachable endpoint is not marked wrong.
const identity = new Map(); // endpoint -> 'ok' | 'wrong'
async function verifyIdentity(endpoint, timeoutMs) {
  if (!X1_CONFIG.genesisHash || identity.has(endpoint)) return identity.get(endpoint) !== 'wrong';
  const hash = await post(endpoint, 'getGenesisHash', [], timeoutMs, { lossless: false });
  identity.set(endpoint, hash === X1_CONFIG.genesisHash ? 'ok' : 'wrong');
  return hash === X1_CONFIG.genesisHash;
}
export function __resetRpcClientForTests() {
  identity.clear();
  cooldownUntil.fill(0);
  inflight.clear();
  preferred = 0;
}

async function post(endpoint, method, params, timeoutMs, { lossless = false } = {}) {
  await acquire();
  try {
    return await postUnlimited(endpoint, method, params, timeoutMs, lossless);
  } finally {
    release();
  }
}

async function postUnlimited(endpoint, method, params, timeoutMs, lossless) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
      signal: controller.signal,
    });
    if (!res.ok) throw new RpcError(`RPC HTTP ${res.status}`, 'network');
    const data = lossless && typeof res.text === 'function' ? parseJsonLossless(await res.text()) : await res.json();
    if (data.error) throw new RpcError(data.error.message || 'RPC error', 'rpc');
    return data.result;
  } catch (err) {
    if (err instanceof RpcError) throw err;
    throw new RpcError(err?.name === 'AbortError' ? 'RPC request timed out' : 'RPC network error', err?.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

async function withFailover(method, params, timeoutMs, lossless = false, attempt = 0) {
  let lastError = new RpcError('All RPC endpoints failed', 'network');
  // A node's own JSON-RPC answer (for example "Block not available for slot N") is the real
  // result of the request. If other endpoints are merely unreachable, report that answer
  // instead of the later network failure.
  let nodeError = null;
  const now = Date.now();
  // Endpoints in cooldown are tried last rather than skipped, so a full outage still gets a retry.
  const order = endpoints.map((_, i) => (preferred + i) % endpoints.length)
    .sort((a, b) => (cooldownUntil[a] > now ? 1 : 0) - (cooldownUntil[b] > now ? 1 : 0));
  for (const idx of order) {
    try {
      if (!(await verifyIdentity(endpoints[idx], timeoutMs))) {
        lastError = new RpcError(`Endpoint ${endpoints[idx]} is not X1 mainnet (genesis hash mismatch)`, 'network');
        cooldownUntil[idx] = Date.now() + 10 * 60 * 1000;
        continue;
      }
      const result = await post(endpoints[idx], method, params, timeoutMs, { lossless });
      preferred = idx;
      cooldownUntil[idx] = 0;
      return result;
    } catch (err) {
      lastError = err;
      if (err.kind === 'rpc' && !nodeError) nodeError = err;
      // A node-level error (bad params, unsupported method) will not improve on another attempt
      // against the same node, but another endpoint may support it, so keep going.
      if (err.kind !== 'rpc') cooldownUntil[idx] = Date.now() + 15000;
    }
  }
  if (nodeError) throw nodeError;
  // Every endpoint was unreachable or timed out: one short retry covers a transient blip without hammering the node.
  if (attempt < 1 && lastError.kind !== 'rpc') {
    await new Promise((r) => setTimeout(r, 400));
    return withFailover(method, params, timeoutMs, lossless, attempt + 1);
  }
  throw lastError;
}

/**
 * @param {string} method
 * @param {any[]} [params]
 * @param {string|null} [cacheKey]  cache the result under this key
 * @param {'short'|'medium'|'long'} [cacheDuration]
 * @param {{ timeoutMs?: number, lossless?: boolean }} [opts]  lossless: integers beyond 2^53 come back as bigint
 */
export async function rpcCall(method, params = [], cacheKey = null, cacheDuration = 'short', opts = {}) {
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached !== null && cached !== undefined) return cached;
  }
  const lossless = opts.lossless === true;
  const key = (lossless ? 'L:' : '') + method + ':' + JSON.stringify(params);
  let pending = inflight.get(key);
  if (!pending) {
    pending = withFailover(method, params, opts.timeoutMs ?? X1_CONFIG.rpcTimeoutMs, lossless).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  const result = await pending;
  if (cacheKey) setCache(cacheKey, result, cacheDuration);
  return result;
}

export function getRpcEndpoints() {
  return [...endpoints];
}

export default { rpcCall, getRpcEndpoints };
