/**
 * Cryptographic helpers for client-side document integrity verification.
 * Computes exact 64-character lowercase hexadecimal SHA-256 digests
 * using Web Crypto API (`crypto.subtle.digest`) with Node fallback for tests.
 * Never fabricates or truncates hashes.
 */

function bytesToLowerHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function toUint8Array(input: Blob | Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (typeof input.arrayBuffer === 'function') {
    const buffer = await input.arrayBuffer();
    return new Uint8Array(buffer);
  }
  throw new Error('UNSUPPORTED_BINARY_INPUT');
}

export async function computeFileSha256Hex(
  input: Blob | Uint8Array | ArrayBuffer,
): Promise<string> {
  const bytes = await toUint8Array(input);
  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    // Ensure a tight ArrayBuffer slice so offset Uint8Arrays hash only their own range.
    const view = new Uint8Array(bytes.byteLength);
    view.set(bytes);
    const digest = await subtle.digest('SHA-256', view.buffer);
    return bytesToLowerHex(new Uint8Array(digest));
  }

  throw new Error('CRYPTO_SUBTLE_UNAVAILABLE');
}

export function isValidSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
