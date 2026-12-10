// Decodes the inlined asset pack (see scripts/vite-gb-assets.mjs): base64 ->
// inflate -> one ArrayBuffer per GLB. No network, so it works from file://.
//
// The browser's own decoders do the heavy part when they exist (a data: URL
// fetch for the base64, DecompressionStream for the deflate): they run off the
// main thread, so a slow phone keeps painting the loading card. fflate is the
// fallback (older engines), synchronous as before.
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

async function nativeInflate() {
  if (typeof DecompressionStream !== 'function' || typeof fetch !== 'function' || typeof Response !== 'function') return null;
  const res = await fetch(`data:application/octet-stream;base64,${PACK}`);
  if (!res.ok || !res.body) return null;
  const out = await new Response(res.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  return new Uint8Array(out);
}

// -> Promise<Map<name, ArrayBuffer>>
export async function unpack() {
  const map = new Map();
  if (!INDEX.length) return map;
  let raw = null;
  try {
    raw = await nativeInflate();
  } catch {
    raw = null; // blocked data: fetch, no deflate-raw support ...
  }
  if (!raw) raw = inflateSync(b64ToBytes(PACK));
  for (const [name, off, len] of INDEX) map.set(name, raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + len));
  return map;
}
