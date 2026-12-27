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
const PACK = 7092658; // bytes, written by pack.py for the progress bar
let pack; export const loadPack = onP => pack ??= (async () => {
  const res = await fetch('../models/pack.json' + (window.VER || '')), rd = res.body?.getReader(); let j; if (rd) { const parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onP?.(Math.min(1, n / PACK)); } j = JSON.parse(await new Blob(parts).text()); } else j = await res.json();
  const out = {}; await Promise.all(Object.entries(j).map(async ([k, [len, b64]]) => { const z = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), q = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), a = new Uint8Array(len), w = len >> 2; for (let p = 0; p < 4; p++) for (let i = 0, o = p * w; i < w; i++) a[i * 4 + p] = q[o + i]; a.set(q.subarray(w * 4), w * 4); out[k] = a.buffer; })); return k => out[k];
})();

// What the camera can see on the ground plane: things outside this wedge are not even sent to the graphics chip.
const eye = { x: 0, z: 0, s: 1, c: 0 };
export function setEye(cam, dir) { const l = Math.hypot(dir.x, dir.z) || 1e-3, t = Math.tan(cam.fov * Math.PI / 360), f = Math.max(.05, l - t * Math.abs(dir.y)), a = Math.min(1.57, Math.atan(t * cam.aspect / f) + .14); eye.x = dir.x / l; eye.z = dir.z / l; eye.s = Math.sin(a); eye.c = Math.cos(a); }
// after culling: an empty batch costs nothing, a full one sends only the rows in use
export function sendInst(m, n) { m.count = n; m.visible = n > 0; if (!n) return; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
export const sees = (dx, dz, r) => { const f = dx * eye.x + dz * eye.z; return f > -r && Math.abs(dx * eye.z - dz * eye.x) * eye.c - f * eye.s < r; };
// the same shape with fewer triangles: corners that share a small cell become one
export function coarse(g, cell, Geo) { const p = g.attributes.position.array, ix = g.index.array, at = new Map(), rep = i => { const k = Math.round(p[i * 3] / cell) + ',' + Math.round(p[i * 3 + 1] / cell) + ',' + Math.round(p[i * 3 + 2] / cell); let j = at.get(k); if (j === undefined) at.set(k, j = i); return j; }, out = [], seen = new Set(); for (let i = 0; i < ix.length; i += 3) { const a = rep(ix[i]), b = rep(ix[i + 1]), c = rep(ix[i + 2]); if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(k)) { seen.add(k); out.push(a, b, c); } } const f = new Geo(); for (const n in g.attributes) f.setAttribute(n, g.attributes[n]); f.setIndex(out); return f; }
// share equal corners: a mesh without an index makes the chip do every corner again
export function weld(g, names, Geo, Attr) { const A = names.map(n => g.attributes[n]), at = new Map(), pick = [], ix = [], src = g.index ? g.index.array : null, N = src ? src.length : A[0].count; for (let q = 0; q < N; q++) { const i = src ? src[q] : q; let k = ''; for (const a of A) for (let j = 0; j < a.itemSize; j++) k += Math.round(a.array[i * a.itemSize + j] * 2000) + ','; let v = at.get(k); if (v === undefined) { at.set(k, v = pick.length); pick.push(i); } ix.push(v); } const f = new Geo(); A.forEach((a, n) => { const o = new a.array.constructor(pick.length * a.itemSize); pick.forEach((i, v) => { for (let j = 0; j < a.itemSize; j++) o[v * a.itemSize + j] = a.array[i * a.itemSize + j]; }); f.setAttribute(names[n], new Attr(o, a.itemSize, a.normalized)); }); f.setIndex(ix); return f; }
