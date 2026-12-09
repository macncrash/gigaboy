// Decodes the inlined asset pack (see scripts/vite-gb-assets.mjs): base64 ->
// inflate -> one ArrayBuffer per GLB. No network, so it works from file://.
import { PACK, INDEX, CATALOG } from 'virtual:gb-assets';
import { inflateSync } from 'fflate';

function b64ToBytes(s) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(s);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export { CATALOG };

// -> Map<name, ArrayBuffer>
export function unpack() {
  const map = new Map();
  if (!INDEX.length) return map;
  const raw = inflateSync(b64ToBytes(PACK));
  for (const [name, off, len] of INDEX) map.set(name, raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + len));
  return map;
}
