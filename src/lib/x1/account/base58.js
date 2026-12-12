// Base58 (Bitcoin alphabet) used for X1 addresses and signatures.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MAP = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]));

/** @returns {Uint8Array|null} bytes, or null when the string is not base58 */
export function base58Decode(str) {
  if (typeof str !== 'string' || str.length === 0) return null;
  let zeros = 0;
  while (zeros < str.length && str[zeros] === '1') zeros++;
  const bytes = [];
  for (let i = zeros; i < str.length; i++) {
    let carry = MAP[str[i]];
    if (carry === undefined) return null;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(zeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) out[zeros + i] = bytes[bytes.length - 1 - i];
  return out;
}

/** @param {Uint8Array} bytes */
export function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) out += ALPHABET[digits[i]];
  return out;
}

/** A valid X1/Solana address: base58 that decodes to exactly 32 bytes. */
export function isValidAddress(value) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false;
  const bytes = base58Decode(value);
  return !!bytes && bytes.length === 32;
}

/** A valid transaction signature: base58 that decodes to exactly 64 bytes. */
export function isValidSignature(value) {
  if (typeof value !== 'string' || value.length < 80 || value.length > 90) return false;
  const bytes = base58Decode(value);
  return !!bytes && bytes.length === 64;
}
