// Teacher Pack container (.studinpack) — WebCrypto only, no network, no library.
// Layout: "SIPK"(4) | ver(1) | flags(1) | salt(16) | iterations u32 BE(4) | nonce(12) | ciphertext+tag.
// Bytes 0..38 are the AEAD additional data. Key = PBKDF2-HMAC-SHA256(password, salt, iterations).
// Mirror of StudIn Pro src-tauri/src/db/pack_crypto.rs; both are tested against dev-tests/fixtures/golden-v1.studinpack.
const HEADER = 38, MAX_ITER = 2000000, MAX_FILE = 8 * 1024 * 1024;
const MAGIC = [0x53, 0x49, 0x50, 0x4b];
const subtle = () => globalThis.crypto.subtle;

export function isPack(bytes) {
  return bytes.length > HEADER + 16 && MAGIC.every((b, i) => bytes[i] === b);
}

async function key(pass, salt, iter, usage) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, usage);
}

export async function openPack(pass, bytes) {
  if (bytes.length > MAX_FILE) throw new Error('pack_too_large');
  if (!isPack(bytes)) throw new Error('not_a_pack');
  if (bytes[4] !== 1) throw new Error('pack_newer_version');
  const iter = new DataView(bytes.buffer, bytes.byteOffset).getUint32(22);
  if (iter < 1 || iter > MAX_ITER) throw new Error('pack_damaged');
  try {
    const k = await key(pass, bytes.slice(6, 22), iter, ['decrypt']);
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: bytes.slice(26, 38), additionalData: bytes.slice(0, HEADER) }, k, bytes.slice(HEADER));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch (e) { throw new Error('wrong_password_or_damaged'); }
}

export async function sealPack(pass, obj, iter = 600000) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const head = new Uint8Array(HEADER);
  head.set(MAGIC, 0); head[4] = 1; head[5] = 0; head.set(salt, 6);
  new DataView(head.buffer).setUint32(22, iter); head.set(nonce, 26);
  const k = await key(pass, salt, iter, ['encrypt']);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce, additionalData: head }, k, new TextEncoder().encode(JSON.stringify(obj))));
  const out = new Uint8Array(HEADER + ct.length);
  out.set(head, 0); out.set(ct, HEADER);
  return out;
}
