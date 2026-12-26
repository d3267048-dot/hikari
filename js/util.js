export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function rng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = a => a[Math.floor(r() * a.length)];
  return r;
}
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// model geometry travels as deflated base64 in one json file: some hosts refuse raw binary files
const PACK = 5777032; // bytes, written by pack.py for the progress bar
let pack; export const loadPack = onP => pack ??= (async () => {
  const res = await fetch('models/pack.json'), rd = res.body?.getReader(); let j; if (rd) { const parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onP?.(Math.min(1, n / PACK)); } j = JSON.parse(await new Blob(parts).text()); } else j = await res.json();
  const out = {}; await Promise.all(Object.entries(j).map(async ([k, [len, b64]]) => { const z = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), q = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), a = new Uint8Array(len), w = len >> 2; for (let p = 0; p < 4; p++) for (let i = 0, o = p * w; i < w; i++) a[i * 4 + p] = q[o + i]; a.set(q.subarray(w * 4), w * 4); out[k] = a.buffer; })); return k => out[k];
})();
