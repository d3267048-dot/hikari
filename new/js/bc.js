// Pictures packed 4:1 and 8:1 for the graphics chip, in background threads while the city loads.
// Laptop graphics share memory with everything else: this is what keeps the game from being thrown out.
import * as THREE from 'three';

function core() {
  const half = (s, w, h) => { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), d = new Uint8Array(W * H * 4), sx = w > 1 ? 4 : 0, sy = h > 1 ? w * 4 : 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * (h > 1 ? 2 : 1) * w + x * (w > 1 ? 2 : 1)) * 4, o = (y * W + x) * 4; for (let c = 0; c < 4; c++) d[o + c] = (s[a + c] + s[a + sx + c] + s[a + sy + c] + s[a + sx + sy + c] + 2) >> 2; } return d; };
  const R = new Uint8Array(16), G = new Uint8Array(16), B = new Uint8Array(16), A = new Uint8Array(16);
  function encode(s, w, h, alpha) {
    const bw = Math.max(1, w + 3 >> 2), bh = Math.max(1, h + 3 >> 2), out = new Uint8Array(bw * bh * (alpha ? 16 : 8)); let o = 0;
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let mr = 0, mg = 0, mb = 0, r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0, a0 = 255, a1 = 0;
      for (let y = 0; y < 4; y++) { const yy = Math.min(by * 4 + y, h - 1) * w; for (let x = 0; x < 4; x++) { const p = (yy + Math.min(bx * 4 + x, w - 1)) * 4, i = y * 4 + x, r = R[i] = s[p], g = G[i] = s[p + 1], b = B[i] = s[p + 2], a = A[i] = s[p + 3]; mr += r; mg += g; mb += b; if (r < r0) r0 = r; if (r > r1) r1 = r; if (g < g0) g0 = g; if (g > g1) g1 = g; if (b < b0) b0 = b; if (b > b1) b1 = b; if (a < a0) a0 = a; if (a > a1) a1 = a; } }
      if (alpha) { out[o] = a1; out[o + 1] = a0; if (a1 > a0) { let lo = 0, hi = 0; const k = 7 / (a1 - a0); for (let i = 0; i < 16; i++) { const q = Math.round((a1 - A[i]) * k), v = q === 0 ? 0 : q === 7 ? 1 : q + 1; if (i < 8) lo |= v << i * 3; else hi |= v << (i - 8) * 3; } out[o + 2] = lo; out[o + 3] = lo >> 8; out[o + 4] = lo >> 16; out[o + 5] = hi; out[o + 6] = hi >> 8; out[o + 7] = hi >> 16; } o += 8; }
      // the main direction of colour inside the block
      mr /= 16; mg /= 16; mb /= 16; let dr = r1 - r0, dg = g1 - g0, db = b1 - b0;
      if (dr + dg + db > 3) { let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0; for (let i = 0; i < 16; i++) { const r = R[i] - mr, g = G[i] - mg, b = B[i] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; } for (let k = 0; k < 3; k++) { const x = dr * rr + dg * rg + db * rb, y = dr * rg + dg * gg + db * gb, z = dr * rb + dg * gb + db * bb, m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1; dr = x / m; dg = y / m; db = z / m; }
        const l = dr * dr + dg * dg + db * db || 1; let t0 = 1e9, t1 = -1e9; for (let i = 0; i < 16; i++) { const t = ((R[i] - mr) * dr + (G[i] - mg) * dg + (B[i] - mb) * db) / l; if (t < t0) t0 = t; if (t > t1) t1 = t; } const q = (t1 - t0) / 32; t0 += q; t1 -= q; r1 = mr + dr * t1; r0 = mr + dr * t0; g1 = mg + dg * t1; g0 = mg + dg * t0; b1 = mb + db * t1; b0 = mb + db * t0; }
      const c5 = v => v < 0 ? 0 : v > 255 ? 31 : v * 31 / 255 + .5 | 0, c6 = v => v < 0 ? 0 : v > 255 ? 63 : v * 63 / 255 + .5 | 0; let c0 = c5(r1) << 11 | c6(g1) << 5 | c5(b1), c1 = c5(r0) << 11 | c6(g0) << 5 | c5(b0); if (c0 < c1) { const t = c0; c0 = c1; c1 = t; } let ix = 0;
      if (c0 !== c1) { const e0 = [(c0 >> 11) * 255 / 31, (c0 >> 5 & 63) * 255 / 63, (c0 & 31) * 255 / 31], e1 = [(c1 >> 11) * 255 / 31, (c1 >> 5 & 63) * 255 / 63, (c1 & 31) * 255 / 31], x = e1[0] - e0[0], y = e1[1] - e0[1], z = e1[2] - e0[2], k = 3 / (x * x + y * y + z * z); for (let i = 15; i >= 0; i--) { let q = Math.round(((R[i] - e0[0]) * x + (G[i] - e0[1]) * y + (B[i] - e0[2]) * z) * k); q = q <= 0 ? 0 : q >= 3 ? 1 : q + 1; ix = ix << 2 | q; } }
      out[o] = c0; out[o + 1] = c0 >> 8; out[o + 2] = c1; out[o + 3] = c1 >> 8; out[o + 4] = ix; out[o + 5] = ix >> 8; out[o + 6] = ix >> 16; out[o + 7] = ix >>> 24; o += 8;
    } return out;
  }
  return (s, w, h, alpha) => { const m = []; for (;;) { m.push({ data: encode(s, w, h, alpha), width: w, height: h }); if (w === 1 && h === 1) return m; s = half(s, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } };
}
let pool = null, job = 0, here = null; const wait = new Map();
function workers() {
  if (pool) return pool; pool = []; try { const u = URL.createObjectURL(new Blob([`const f=(${core})(); onmessage=e=>{ const {id,b,w,h,a}=e.data,m=f(new Uint8Array(b),w,h,a); postMessage({id,m},m.map(q=>q.data.buffer)); };`], { type: 'text/javascript' })); for (let i = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) >> 1)); i > 0; i--) { const w = new Worker(u); w.onmessage = e => { const q = wait.get(e.data.id); wait.delete(e.data.id); q?.r(e.data.m); }; w.onerror = () => { pool = []; for (const q of wait.values()) q.r((here ??= core())(new Uint8Array(q.b), q.w, q.h, q.a)); wait.clear(); }; pool.push(w); } } catch { pool = []; } return pool;
}
const pack = (data, w, h, a) => { const P = workers(); if (!P.length) return Promise.resolve((here ??= core())(data, w, h, a)); const id = ++job; return new Promise(r => { const keep = data.slice(); wait.set(id, { r, b: keep.buffer, w, h, a }); P[id % P.length].postMessage({ id, b: data.buffer, w, h, a }, [data.buffer]); }); };
let can = null; export const packs = r => can ??= !!(r && r.getContext().getExtension('WEBGL_compressed_texture_s3tc'));
const set = (t, m, o) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = o.aniso || 4; t.needsUpdate = true; t.onUpdate = () => { for (const q of m) q.data = null; t.onUpdate = null; }; return t; };
// data: rows from the bottom up, as the chip wants them
export async function packed(data, w, h, o = {}) { const m = await pack(data, w, h, !!o.alpha); return set(new THREE.CompressedTexture(m, w, h, o.alpha ? THREE.RGBA_S3TC_DXT5_Format : THREE.RGB_S3TC_DXT1_Format), m, o); }
export async function packedArray(data, w, h, n, o = {}) { // all layers of one size level lie side by side
  const z = w * h * 4, L = await Promise.all(Array.from({ length: n }, (_, i) => pack(data.slice(i * z, (i + 1) * z), w, h, !!o.alpha))), m = L[0].map((q, k) => { const s = q.data.length, d = new Uint8Array(s * n); for (let i = 0; i < n; i++) { d.set(L[i][k].data, i * s); L[i][k].data = null; } return { data: d, width: q.width, height: q.height }; }); const t = new THREE.CompressedArrayTexture(m, w, h, n, o.alpha ? THREE.RGBA_S3TC_DXT5_Format : THREE.RGB_S3TC_DXT1_Format); return set(t, m, o);
}
export function pixels(src, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, h); g.scale(1, -1); g.drawImage(src, 0, 0, w, h); const d = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer); c.width = c.height = 1; return d; }
