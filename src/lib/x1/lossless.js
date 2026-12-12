// Lossless JSON for blockchain integers.
//
// JSON.parse turns every number into an IEEE-754 double, which is exact only up to 2^53 - 1
// (9,007,199,254,740,991). Lamport balances above about 9.0 million XNT, total supplies and u64 sentinel values
// (for example rentEpoch 18446744073709551615) lose their low digits that way. `parseJsonLossless` keeps every
// integer literal beyond that limit as a BigInt and leaves every other value exactly as JSON.parse would.

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const NUMBER = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

/** True when a JSON number literal is an integer written with more digits than a double can hold exactly. */
function isUnsafeInteger(token) {
  if (token.length < 16 || /[.eE]/.test(token)) return false;
  const v = BigInt(token);
  return v > MAX_SAFE || v < -MAX_SAFE;
}

/**
 * @param {string} text  JSON text
 * @returns {any} parsed value; integers outside the safe range are bigint
 */
export function parseJsonLossless(text) {
  if (!/\d{16,}/.test(text)) return JSON.parse(text);
  // A per-call random tag means no string in the document can collide with it.
  const tag = `~big${Math.random().toString(36).slice(2)}:`;
  let out = '';
  let last = 0;
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (c === 34 /* " */) {
      i++;
      while (i < n) {
        const d = text.charCodeAt(i);
        if (d === 92 /* \ */) i += 2;
        else if (d === 34) { i++; break; } else i++;
      }
    } else if (c === 45 || (c >= 48 && c <= 57)) {
      NUMBER.lastIndex = i;
      const m = NUMBER.exec(text);
      if (!m) { i++; continue; }
      const token = m[0];
      if (isUnsafeInteger(token)) {
        out += `${text.slice(last, i)}"${tag}${token}"`;
        last = i + token.length;
      }
      i += token.length;
    } else {
      i++;
    }
  }
  out += text.slice(last);
  return JSON.parse(out, (_k, v) => (typeof v === 'string' && v.startsWith(tag) ? BigInt(v.slice(tag.length)) : v));
}

/** Number when the value is exactly representable, otherwise bigint. Keeps ordinary comparisons (`> 0`, `=== 0`) working. */
export function narrow(value) {
  const b = typeof value === 'bigint' ? value : BigInt(value);
  return b >= -MAX_SAFE && b <= MAX_SAFE ? Number(b) : b;
}

/** Exact bigint from a number (only if it is a safe integer), bigint or integer string; null otherwise. */
export function toBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return Number.isSafeInteger(value) ? BigInt(value) : null;
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
  return null;
}

/** post - pre as an exact value (Number when safe, bigint otherwise); null if either side is not an exact integer. */
export function exactDelta(pre, post) {
  const a = toBigInt(pre);
  const b = toBigInt(post);
  return a === null || b === null ? null : narrow(b - a);
}

/** True for a finite number or any bigint. */
export const isQuantity = (v) => typeof v === 'bigint' || (typeof v === 'number' && Number.isFinite(v));

/** JSON.stringify replacer that writes bigint as a decimal string. */
export const bigintReplacer = (_k, v) => (typeof v === 'bigint' ? v.toString() : v);
