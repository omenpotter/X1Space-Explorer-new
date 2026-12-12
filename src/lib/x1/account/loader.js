// Fetches an account in two bounded steps and classifies it.
//  1. A "lite" read (no data bytes) gives owner, executable flag, lamports and data size for any account.
//  2. Only the owners this explorer can decode get a typed read, so a 1 MB program binary is never downloaded.
import { classifyAccount, planFetch } from './classify';
import { isValidAddress } from './base58';

/**
 * @param {string} address
 * @param {(method: string, params: any[], cacheKey?: any, cacheDuration?: any, opts?: any) => Promise<any>} rpc
 * @param {{ currentEpoch?: number|null }} [opts]
 * @returns {Promise<{ status: 'invalid'|'ok'|'error', classification?: any, slot?: number, error?: string }>}
 */
export async function loadAccount(address, rpc, opts = {}) {
  if (!isValidAddress(address)) return { status: 'invalid' };
  try {
    const lite = await rpc('getAccountInfo', [address, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }], null, 'short', { lossless: true });
    const slot = lite?.context?.slot;
    if (!lite?.value) return { status: 'ok', slot, classification: classifyAccount(address, null, opts) };
    const plan = planFetch(lite.value);
    let value = lite.value;
    if (plan) {
      const typed = await rpc('getAccountInfo', [address, plan], null, 'short', { lossless: true });
      if (typed?.value) value = { ...typed.value, space: Number.isFinite(typed.value.space) ? typed.value.space : lite.value.space };
      else value = null; // closed between the two reads
    }
    return { status: 'ok', slot, classification: classifyAccount(address, value, opts) };
  } catch (err) {
    return { status: 'error', error: err?.message || 'The X1 RPC did not respond.' };
  }
}
