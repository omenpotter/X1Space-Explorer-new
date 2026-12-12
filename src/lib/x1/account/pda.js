// Program-derived address derivation and verification.
//
// An address that is off the ed25519 curve is only a *necessary* condition for being a PDA: roughly half of all
// random 32-byte strings are off-curve. So off-curve alone proves nothing here. An address is reported as a PDA only
// when it is re-derived from explicit seeds and a program id (see `verifyPda`).
import { base58Decode, base58Encode } from './base58';

const P = (1n << 255n) - 19n;
const D = mod(-121665n * modInv(121666n));

/** @param {bigint} a @param {bigint} [m] */
function mod(a, m = P) {
  const r = a % m;
  return r >= 0n ? r : r + m;
}
/** @param {bigint} b @param {bigint} e @param {bigint} [m] */
function modPow(b, e, m = P) {
  let r = 1n;
  b = mod(b, m);
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}
function modInv(a) {
  return modPow(mod(a), P - 2n);
}

/** True when the 32 bytes decode to a point on the ed25519 curve (RFC 8032 point decompression). */
export function isOnCurve(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 32) return false;
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i]);
  if (y >= P) return false;
  const y2 = (y * y) % P;
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  // x^2 = u / v; a square root exists iff (u/v)^((p-1)/2) is 1 (or u is 0).
  const x2 = (u * modInv(v)) % P;
  if (x2 === 0n) return (bytes[31] & 0x80) === 0; // x = 0 with the sign bit set is not a valid encoding
  return modPow(x2, (P - 1n) / 2n) === 1n;
}

async function sha256(data) {
  return new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', data));
}

const MARKER = new TextEncoder().encode('ProgramDerivedAddress');

/** createProgramAddress: null when the result lies on the curve (not a valid PDA). */
export async function createProgramAddress(seeds, programId) {
  const pid = base58Decode(programId);
  if (!pid || pid.length !== 32) return null;
  const parts = [];
  for (const s of seeds) {
    if (s.length > 32) return null;
    parts.push(s);
  }
  parts.push(pid, MARKER);
  const total = parts.reduce((a, p) => a + p.length, 0);
  const buf = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  const hash = await sha256(buf);
  return isOnCurve(hash) ? null : hash;
}

/** findProgramAddress: highest bump (255 down to 0) that gives an off-curve address. */
export async function findProgramAddress(seeds, programId) {
  for (let bump = 255; bump >= 0; bump--) {
    const addr = await createProgramAddress([...seeds, Uint8Array.of(bump)], programId);
    if (addr) return { address: base58Encode(addr), bump };
  }
  return null;
}

/**
 * Re-derive the address from seeds and a program, and say whether `address` matches (any bump).
 * @returns {Promise<{ isPda: boolean, bump?: number }>}
 */
export async function verifyPda(address, seeds, programId) {
  const found = await findProgramAddress(seeds, programId);
  return found && found.address === address ? { isPda: true, bump: found.bump } : { isPda: false };
}

/** Associated token account address for (wallet, token program, mint). */
export async function deriveAssociatedTokenAddress(owner, mint, tokenProgram, associatedTokenProgram) {
  const o = base58Decode(owner);
  const m = base58Decode(mint);
  const t = base58Decode(tokenProgram);
  if (!o || !m || !t) return null;
  return findProgramAddress([o, t, m], associatedTokenProgram);
}
