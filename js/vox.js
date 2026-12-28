// Houses as they are: every model is cut into columns of 20 cm, each with the pieces that are solid in it.
// Feet stand on the top of a piece, the body bumps into the pieces between knee and head: walls, railings, balconies, chimneys, stairs.
import { loadPack } from './util.js';
const G = .2, CELL = 16, STEP = .5; let J, C, S, F = {}; const grid = new Map(); let stamp = 0;
export const loadVox = async v => { const [j, b] = await Promise.all([fetch('models/vox.json' + v).then(r => r.json()), loadPack().then(f => f('vox'))]); J = j.k; C = new Uint8Array(b, 0, j.c); S = new Uint16Array(b, j.c); };
export const hasVox = k => !!J?.[k];
const model = k => F[k] ??= (() => { const [nx, nz, ox, oz, c, s, h] = J[k], at = new Uint32Array(nx * nz + 1); let n = s; for (let i = 0; i < nx * nz; i++) { at[i] = n; n += C[c + i] * 2; } at[nx * nz] = n; return { nx, nz, ox, oz, at, h }; })();
export function addVox(k, x, y, z, r, s = 1) {
  const m = model(k), c = Math.cos(r), n = Math.sin(r), X = [], Z = []; for (const u of [m.ox, m.ox + m.nx * G]) for (const v of [m.oz, m.oz + m.nz * G]) { X.push(x + (u * c + v * n) * s); Z.push(z + (v * c - u * n) * s); }
  const o = { m, x, y, z, c, n, s, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z), y1: y + m.h * s, q: 0 }; for (let i = Math.floor(o.x0 / CELL); i <= Math.floor(o.x1 / CELL); i++) for (let j = Math.floor(o.z0 / CELL); j <= Math.floor(o.z1 / CELL); j++) { const g = i * 1000 + j; let a = grid.get(g); if (!a) grid.set(g, a = []); a.push(o); } return o;
}
function near(x0, z0, x1, z1, f) { stamp++; for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (const o of grid.get(i * 1000 + j) || []) if (o.q !== stamp && o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0) { o.q = stamp; f(o); } }
const cell = (m, i, j) => i < 0 || j < 0 || i >= m.nx || j >= m.nz ? -1 : i * m.nz + j;
const loc = (o, x, z) => { const a = (x - o.x) / o.s, b = (z - o.z) / o.s; return [(a * o.c - b * o.n - o.m.ox) / G, (a * o.n + b * o.c - o.m.oz) / G]; };
// the highest thing to stand on that is not above y + step
export function voxGround(x, z, y, step = STEP) { let g = boxGround(x, z, y, step); near(x, z, x, z, o => { const [u, v] = loc(o, x, z), k = cell(o.m, Math.floor(u), Math.floor(v)); if (k < 0) return; const a = o.m.at, l = (y + step - o.y) / o.s * 100; for (let i = a[k + 1] - 2; i >= a[k]; i -= 2) if (S[i + 1] <= l) { g = Math.max(g, o.y + S[i + 1] / 100 * o.s); break; } }); return g; }
// the lowest thing over the head
export function voxCeil(x, z, y) { let g = boxCeil(x, z, y); near(x - .2, z - .2, x + .2, z + .2, o => { for (const [e, f] of [[0, 0], [.17, 0], [-.17, 0], [0, .17], [0, -.17]]) { const [u, v] = loc(o, x + e, z + f), k = cell(o.m, Math.floor(u), Math.floor(v)); if (k < 0) continue; const a = o.m.at, l = (y + .7 - o.y) / o.s * 100; for (let i = a[k]; i < a[k + 1]; i += 2) if (S[i] >= l) { g = Math.min(g, o.y + S[i] / 100 * o.s); break; } } }); return g; }
const bad = (m, k, lo, hi) => { for (let i = m.at[k]; i < m.at[k + 1]; i += 2) if (S[i + 1] > lo && S[i] < hi) return true; return false; };
export function voxCollide(p, r, y, tall = 1.6) {
  let hit = boxCollide(p, r, y, tall); near(p.x - r, p.z - r, p.x + r, p.z + r, o => {
    const m = o.m, lo = (y + STEP - o.y) / o.s * 100, hi = (y + tall - o.y) / o.s * 100; if (lo > m.h * 100 + 5 || hi < 0) return; let [u, v] = loc(o, p.x, p.z); const R = Math.min(r, .3) / o.s / G; let moved = false;
    for (let it = 0; it < 5; it++) {
      const i0 = Math.floor(u), j0 = Math.floor(v), c0 = cell(m, i0, j0); let bd = R, bu = 0, bv = 0;
      if (c0 >= 0 && bad(m, c0, lo, hi)) { // inside something: out through the nearest free column
        let best = null; for (let q = 1; q < 9 && !best; q++) for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== q) continue; const k = cell(m, i0 + a, j0 + b); if (k >= 0 && bad(m, k, lo, hi)) continue; const d = Math.hypot(i0 + a + .5 - u, j0 + b + .5 - v); if (!best || d < best[0]) best = [d, i0 + a + .5, j0 + b + .5]; }
        if (!best) break; u = best[1]; v = best[2]; moved = true; continue;
      }
      for (let i = Math.floor(u - R); i <= Math.floor(u + R); i++) for (let j = Math.floor(v - R); j <= Math.floor(v + R); j++) { const k = cell(m, i, j); if (k < 0 || !bad(m, k, lo, hi)) continue; const du = u - Math.max(i, Math.min(i + 1, u)), dv = v - Math.max(j, Math.min(j + 1, v)), d = Math.hypot(du, dv); if (d < bd && d > 1e-5) { bd = d; bu = du / d; bv = dv / d; } }
      if (bd >= R - 1e-4) break; u += bu * (R - bd + 1e-3); v += bv * (R - bd + 1e-3); moved = true;
    }
    if (!moved) return; hit = true; const a = (u * G + m.ox) * o.s, b = (v * G + m.oz) * o.s; p.x = o.x + a * o.c + b * o.n; p.z = o.z - a * o.n + b * o.c;
  }); return hit;
}
// how far a ray goes before it meets a house
export function voxRay(x, y, z, dx, dy, dz, max) { let best = boxRay(x, y, z, dx, dy, dz, max); near(Math.min(x, x + dx * max), Math.min(z, z + dz * max), Math.max(x, x + dx * max) + .01, Math.max(z, z + dz * max) + .01, o => { for (let t = 0; t < best; t += .07) { const [u, v] = loc(o, x + dx * t, z + dz * t), k = cell(o.m, Math.floor(u), Math.floor(v)); if (k < 0) continue; const h = (y + dy * t - o.y) / o.s * 100; for (let i = o.m.at[k]; i < o.m.at[k + 1]; i += 2) if (S[i] <= h && S[i + 1] >= h) { best = t; return; } } }); return best; }
// ---------- the same questions for things made of plain boxes: outside stairs ----------
const bx = [];
export function addBoxes(b, x, y, z, r) { const c = Math.cos(r), n = Math.sin(r), R = Math.max(...b.map(q => Math.hypot(Math.max(-q[0], q[1]), Math.max(-q[4], q[5])))), cx = (Math.min(...b.map(q => q[0])) + Math.max(...b.map(q => q[1]))) / 2, cz = (Math.min(...b.map(q => q[4])) + Math.max(...b.map(q => q[5]))) / 2; const X = x + cx * c + cz * n, Z = z - cx * n + cz * c, q = Math.max(...b.map(e => Math.max(Math.abs(e[0] - cx), Math.abs(e[1] - cx)))), w = Math.max(...b.map(e => Math.max(Math.abs(e[4] - cz), Math.abs(e[5] - cz)))), h = Math.hypot(q, w) + .5; bx.push({ b, x, y, z, c, n, X, Z, h, top: Math.max(...b.map(e => e[3])) }); }
const each = (x, z, f) => { for (const o of bx) if (Math.abs(x - o.X) < o.h && Math.abs(z - o.Z) < o.h) f(o, (x - o.x) * o.c - (z - o.z) * o.n, (x - o.x) * o.n + (z - o.z) * o.c); };
export function boxGround(x, z, y, step = STEP) { let g = -99; each(x, z, (o, u, v) => { for (const q of o.b) if (u > q[0] - .02 && u < q[1] + .02 && v > q[4] - .02 && v < q[5] + .02 && o.y + q[3] <= y + step) g = Math.max(g, o.y + q[3]); }); return g; }
export function boxCeil(x, z, y) { let g = 99; each(x, z, (o, u, v) => { for (const q of o.b) if (u > q[0] - .15 && u < q[1] + .15 && v > q[4] - .15 && v < q[5] + .15 && o.y + q[2] > y + .7) g = Math.min(g, o.y + q[2]); }); return g; }
export function boxCollide(p, r, y, tall = 1.6) { let hit = false; const R = Math.min(r, .24); each(p.x, p.z, (o, u, v) => { let mv = false; for (let it = 0; it < 4; it++) { let bd = 1e-3, bu = 0, bv = 0; for (const q of o.b) { if (o.y + q[3] <= y + STEP || o.y + q[2] >= y + tall) continue; const a = Math.max(q[0], Math.min(q[1], u)), b = Math.max(q[4], Math.min(q[5], v)), du = u - a, dv = v - b, d = Math.hypot(du, dv); if (d >= R) continue; if (d > 1e-5) { if (R - d > bd) { bd = R - d; bu = du / d * (R - d); bv = dv / d * (R - d); } } else { const e = [u - q[0], q[1] - u, v - q[4], q[5] - v], m = e.indexOf(Math.min(...e)); bd = 9; bu = m === 0 ? -e[0] - R : m === 1 ? e[1] + R : 0; bv = m === 2 ? -e[2] - R : m === 3 ? e[3] + R : 0; } } if (!bu && !bv) break; u += bu; v += bv; mv = true; } if (mv) { hit = true; p.x = o.x + u * o.c + v * o.n; p.z = o.z - u * o.n + v * o.c; } }); return hit; }
export function boxRay(x, y, z, dx, dy, dz, max) { let best = max; each(x + dx * max / 2, z + dz * max / 2, o => { const X = (x - o.x) * o.c - (z - o.z) * o.n, Z = (x - o.x) * o.n + (z - o.z) * o.c, a = dx * o.c - dz * o.n, b = dx * o.n + dz * o.c, Y = y - o.y; for (const q of o.b) { let t0 = 0, t1 = best; for (const [s, d, l, h] of [[X, a, q[0], q[1]], [Y, dy, q[2], q[3]], [Z, b, q[4], q[5]]]) { if (Math.abs(d) < 1e-6) { if (s < l || s > h) { t0 = 9e9; break; } } else { let m = (l - s) / d, n = (h - s) / d; if (m > n) [m, n] = [n, m]; t0 = Math.max(t0, m); t1 = Math.min(t1, n); } } if (t0 <= t1 && t0 < best) best = t0; } }); return best; }
