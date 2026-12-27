// Living greenery: trees grown in Blender (trunks, branches, twig ends), leaf and blossom cards, grass, flowers, fallen petals, birds.
import * as THREE from 'three';
import { rng, clamp, lerp, hex, TAU, sees, coarse, sendInst } from './util.js';
import { buildingMaterial, foliageMaterial, leafShadow, V3, U, std } from './gfx.js';

// ---------- leaf atlas, 4 x 2 tiles: 0 leaves, 1 blossom, 2 grass, 3 field flowers, 4 fallen petals, 5 maple, 6 shrub, 7 fallen leaves ----------
export const T = { leaf: 0, bloom: 1, grass: 2, flower: 3, petals: 4, maple: 5, shrub: 6, fallen: 7 };
export const tileUV = (t, u, v) => [(t % 4 + .012 + u * .976) / 4, 1 - ((t >> 2) + 1 - .012 - v * .976) / 2];
export function greenTexture(r) {
  const S = matchMedia('(pointer: coarse)').matches ? 256 : 512, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d'), R = rng(5);
  const tile = (t, f) => { g.save(); g.beginPath(); g.rect((t % 4) * S, (t >> 2) * S, S, S); g.clip(); g.translate((t % 4) * S, (t >> 2) * S); g.scale(S / 512, S / 512); f(); g.restore(); }, grey = v => `rgb(${v | 0},${v | 0},${v * .96 | 0})`;
  const leafAt = (x, y, a, s, v, w = .5) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * .1, -s * w * 1.3, s, 0); g.quadraticCurveTo(-s * .1, s * w * 1.3, -s, 0); g.fill(); g.strokeStyle = grey(v * .72); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-s * .9, 0); g.lineTo(s * .7, 0); g.stroke(); g.restore(); };
  const flower = (x, y, s, v, a, cIn, sq = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1, sq); for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * TAU / 5); g.fillStyle = v; g.strokeStyle = 'rgba(176,70,110,.30)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * .55, -s * .15, s * .62, -s * .85, s * .16, -s); g.lineTo(0, -s * .84); g.lineTo(-s * .16, -s); g.bezierCurveTo(-s * .62, -s * .85, -s * .55, -s * .15, 0, 0); g.fill(); g.stroke(); g.restore(); } g.fillStyle = cIn; g.beginPath(); g.arc(0, 0, s * .2, 0, 7); g.fill(); g.restore(); };
  tile(T.leaf, () => { // small painted leaves in tufts: every tuft is dark below and catches the light on top
    const B = []; for (let i = 0; i < 46; i++) { const a = i * 2.4, d = Math.sqrt(i / 46) * 196; B.push([256 + Math.cos(a) * d + (R() - .5) * 30, 256 + Math.sin(a) * d + (R() - .5) * 30, 40 + R() * 22, a]); } B.sort((p, q) => q[2] - p[2] + (R() - .5) * 30);
    for (let i = 0; i < 260; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 214; leafAt(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (R() - .5) * 1.4, 13 + R() * 9, 104 + R() * 30, .55); }
    for (const [x, y, r, o] of B) for (let k = 0; k < 24; k++) { const q = k / 24, a = R() * TAU, d = Math.sqrt(R()) * r, up = -Math.sin(a) * d / r; leafAt(x + Math.cos(a) * d, y + Math.sin(a) * d - q * 7, .5 + Math.cos(o) * .5 + (R() - .5) * 1.5, 12 + R() * 9, 132 + q * 48 + up * 44 + R() * 14 + (q > .8 && up > 0 ? 30 : 0), .5); } });
  tile(T.bloom, () => { g.strokeStyle = 'rgb(96,52,50)'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = R() * TAU; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + .4) * 90, 256 + Math.sin(a + .4) * 90, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); g.stroke(); } const knot = (x, y, r, v) => { g.fillStyle = `rgb(${v | 0},${v * .80 | 0},${v * .92 | 0})`; for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .46, 0, 7); g.fill(); } };
    // big painted bunches: a dark cushion, then a few large open flowers catching the light from above
    const L = []; for (let i = 0; i < 30; i++) { const a = i * 2.4, d = Math.sqrt(i / 30) * 176; L.push([256 + Math.cos(a) * d + (R() - .5) * 24, 256 + Math.sin(a) * d + (R() - .5) * 24, 46 + R() * 14]); } L.sort((a, b) => (a[1] - b[1]) * .4 + R() * 60 - 30); L.forEach(([x, y, r], i) => { const q = i / L.length; knot(x, y + r * .22, r, 176 + q * 26); for (let k = 0; k < 12; k++) { const a = R() * TAU, d = Math.sqrt(R()) * r * .88, up = clamp(.5 - Math.sin(a) * d / r * .6), v = 205 + up * 40 + q * 10; flower(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (.30 + R() * .13), `rgb(${Math.min(255, v + 8) | 0},${v | 0},${Math.min(255, v + 4) | 0})`, R() * TAU, 'rgb(240,168,186)', .74 + R() * .26); } }); });
  tile(T.grass, () => { for (let i = 0; i < 62; i++) { const q = i / 62, x = 60 + R() * 392, h = 180 + R() * 300, b = (x - 256) * .35 + (R() - .5) * 120, w = 8 + R() * 7; const gr = g.createLinearGradient(0, 512, 0, 512 - h); gr.addColorStop(0, grey(150 + q * 40)); gr.addColorStop(1, grey(205 + q * 50)); g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 512); g.quadraticCurveTo(x - w * .4 + b * .2, 512 - h * .6, x + b, 512 - h); g.quadraticCurveTo(x + w * .8 + b * .2, 512 - h * .5, x + w, 512); g.fill(); } });
  tile(T.flower, () => { const col = ['#ff5d6c', '#ffd23e', '#ffffff', '#ff8fc8', '#8a7bff', '#ff9a3c']; for (let i = 0; i < 40; i++) { const x = 40 + R() * 432, h = 60 + R() * 200, b = (R() - .5) * 60; g.strokeStyle = `rgb(${50 + R() * 30 | 0},${130 + R() * 50 | 0},50)`; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + b, 512 - h * .6, x + b, 512 - h); g.stroke(); } for (let i = 0; i < 22; i++) flower(50 + R() * 412, 90 + R() * 320, 34 + R() * 16, col[i % 6], R() * TAU, i % 6 === 1 ? '#c86a18' : '#ffe27a', .75 + R() * .25); });
  tile(T.petals, () => { for (let i = 0; i < 120; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 240, s = 9 + R() * 8, v = 205 + R() * 50; g.save(); g.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.rotate(R() * TAU); g.fillStyle = `rgb(255,${v * .82 | 0},${v * .92 | 0})`; g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(s, s * .4, s * .8, -s * .9, s * .2, -s); g.lineTo(0, -s * .7); g.lineTo(-s * .2, -s); g.bezierCurveTo(-s * .8, -s * .9, -s, s * .4, 0, s); g.fill(); g.restore(); } });
  const maple = (x, y, s, v, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); for (let k = 0; k < 5; k++) { const b = (k - 2) * .62 - Math.PI / 2, l = s * [.62, .9, 1.1, .9, .62][k]; g.lineTo(Math.cos(b - .31) * s * .34, Math.sin(b - .31) * s * .34); g.lineTo(Math.cos(b) * l, Math.sin(b) * l); } g.lineTo(Math.cos(1.6 - Math.PI / 2) * s * .34, Math.sin(1.6 - Math.PI / 2) * s * .34); g.lineTo(0, s * .3); g.closePath(); g.fill(); g.strokeStyle = grey(v * .7); g.lineWidth = 1.5; g.stroke(); g.restore(); };
  tile(T.maple, () => { for (let i = 0; i < 190; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 212; maple(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 26 + R() * 14, 150 + i / 190 * 100, a + 1.57 + (R() - .5)); } });
  tile(T.shrub, () => { for (let i = 0; i < 420; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 222; leafAt(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (R() - .5) * 1.4, 15 + R() * 10, 140 + i / 420 * 105 + R() * 10, .75); } });
  tile(T.fallen, () => { for (let i = 0; i < 34; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 226; leafAt(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, R() * TAU, 13 + R() * 9, 190 + R() * 60); } });
  const t = new THREE.CanvasTexture(c); t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); return t;
}

// ---------- trees ----------
let kinds = null;
export async function loadTrees() { kinds = await fetch('models/trees.json').then(r => r.json()); for (const [seed, H, wide, tall] of [[11, 10.5, 1, 1], [23, 12.5, 1.12, .92], [37, 9, .92, 1.1], [41, 8, 1.25, .8]]) kinds.push(oak(seed, H, wide, tall)); kinds.push(poplar(), windPine(), elder(), willow()); }
export const BIG = [5, 6, 7, 8, 11, 12]; // broad old trees: a bent trunk, a few strong limbs, a crown of rounded masses
function oak(seed, H, wide, tall) {
  const R = rng(seed), bx = (R() - .5) * 1.5, bz = (R() - .5) * 1.5, L = [], at = (x, y, z, r) => L.push([x * H * wide + bx, y * H * tall + H * (1 - tall) * .45, z * H * wide + bz, r * H]); at(0, .74, 0, .235);
  const n = 6, o = R() * TAU; for (let i = 0; i < n; i++) { const a = o + i / n * TAU + (R() - .5) * .35, d = .25 + R() * .06; at(Math.cos(a) * d, .585 + R() * .09, Math.sin(a) * d, .150 + R() * .035); } for (let i = 0; i < 4; i++) { const a = o + .6 + i / 4 * TAU, d = .13 + R() * .04; at(Math.cos(a) * d, .86 + R() * .05, Math.sin(a) * d, .125 + R() * .03); } for (let i = 0; i < 3; i++) { const a = R() * TAU, d = .33 + R() * .05; at(Math.cos(a) * d, .50 + R() * .06, Math.sin(a) * d, .085 + R() * .02); }
  const y1 = H * .40, T = [[0, 0, 0, .062 * H], [bx * .10, H * .06, bz * .10, .040 * H], [bx * .35 + .12, H * .18, bz * .35, .034 * H], [bx * .7, H * .30, bz * .7 + .1, .030 * H], [bx, y1, bz, .027 * H], [bx, H * .66, bz, .012 * H]], tubes = [T]; for (let i = 1; i <= n; i++) { const [x, y, z] = L[i], s = H * (.27 + R() * .10); tubes.push([[bx * .8, s, bz * .8, .019 * H], [bx + (x - bx) * .34, s + (y - s) * .55, bz + (z - bz) * .34, .014 * H], [bx + (x - bx) * .80, y - H * .02, bz + (z - bz) * .80, .007 * H]]); }
  return { big: 1, H, L, tubes, seed };
}
// 9 a tall slim tree; 10 a pine bent by the wind, with flat pads; 11 a giant with roots that crawl over the ground; 12 a willow
const spec = (seed, H, L, tubes, o = {}) => ({ big: 1, H, L, tubes, seed, ...o });
function poplar() { const R = rng(71), H = 11, L = []; for (let i = 0; i < 9; i++) { const t = i / 8, a = i * 2.2; L.push([Math.cos(a) * .16, 2.4 + t * 7.2, Math.sin(a) * .16, 1.42 * (1 - t ** 1.5 * .66) * (i ? 1 : .84) + R() * .06, 1.35]); } return spec(71, H, L, [[[0, 0, 0, .34], [.05, .7, 0, .22], [0, 2.4, .05, .19], [.06, 5, 0, .14], [0, 8, 0, .07], [0, 10, 0, .02]]]); }
function windPine() { const L = [[1.9, 6.7, .1, 1.7, .42], [.4, 6.0, -1.3, 1.35, .40], [3.5, 5.9, .7, 1.35, .40], [-1.0, 4.7, .7, 1.35, .38], [2.7, 4.9, -1.5, 1.2, .38], [1.5, 7.6, .3, 1.05, .5], [-.3, 3.6, -1.2, .9, .4]], T = [[0, 0, 0, .46], [-.25, .7, 0, .33], [-.65, 1.9, .1, .28], [-.35, 3.2, .1, .24], [.55, 4.6, 0, .20], [1.3, 5.9, .05, .14], [1.7, 7, .2, .05]]; return spec(83, 7.6, L, [T, [[.55, 4.6, 0, .13], [1.7, 4.9, -.7, .09], [2.7, 4.8, -1.4, .04]], [[1.1, 5.5, 0, .13], [2.4, 5.7, .3, .09], [3.5, 5.8, .7, .04]], [[-.35, 3.2, .1, .13], [-.8, 4.0, .4, .08], [-1, 4.6, .7, .04]], [[.7, 4.9, 0, .11], [.6, 5.5, -.7, .07], [.4, 5.9, -1.2, .04]], [[-.5, 2.6, .1, .10], [-.45, 3.2, -.7, .06], [-.3, 3.5, -1.1, .03]]]); }
function elder() { const o = oak(97, 13.5, 1.18, .86), R = rng(98), T = o.tubes[0]; T.forEach((p, i) => p[3] *= i ? 1.55 : 1.7); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + R() * .4, l = 2.3 + R() * 1.7, b = a + (R() - .5) * .9, c = Math.cos(a), s = Math.sin(a); o.tubes.push([[c * .5, 1.5 + R() * .5, s * .5, .30], [c * 1.15, .62, s * 1.15, .27], [c * 1.15 + Math.cos(b) * l * .4, .22, s * 1.15 + Math.sin(b) * l * .4, .20], [c * 1.15 + Math.cos(b) * l * .75, .10, s * 1.15 + Math.sin(b) * l * .75, .13], [c * 1.15 + Math.cos(b) * l, -.06, s * 1.15 + Math.sin(b) * l, .05]]); } return o; }
function willow() { const R = rng(61), L = [[0, 6.6, 0, 1.75, .8]]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R() * .4; L.push([Math.cos(a) * 1.75, 5.9 + R() * .5, Math.sin(a) * 1.75, 1.25, .8]); } const T = [[0, 0, 0, .52], [.1, .6, .05, .36], [.35, 1.9, .1, .29], [.1, 3.4, .1, .24], [0, 5, 0, .16], [0, 6.6, 0, .06]], t = [T]; for (let i = 1; i < 7; i++) { const [x, y, z] = L[i]; t.push([[.1, 3.1 + R() * .8, .1, .15], [x * .5, 5 + R() * .3, z * .5, .10], [x, y, z, .04]]); } return spec(61, 8, L, t, { hang: 1 }); }
function oakWood(o) {
  const mk = sides => { const v = [], ix = [], s = []; for (const t of o.tubes) { const b = v.length / 3, main = t === o.tubes[0]; t.forEach(([x, y, z, r], i) => { const p = t[Math.max(0, i - 1)], q = t[Math.min(t.length - 1, i + 1)], d = V3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), a = V3(Math.abs(d.y) > .95 ? 1 : 0, Math.abs(d.y) > .95 ? 0 : 1, 0).cross(d).normalize(), c = d.clone().cross(a); for (let k = 0; k < sides; k++) { const w = k / sides * TAU, f = main && i < 2 ? 1 + .38 * Math.cos(w * 3 + 1) * (i ? .35 : 1) : 1, e = [Math.cos(w) * r * f, Math.sin(w) * r * f]; v.push(x + a.x * e[0] + c.x * e[1], i || !main ? y + a.y * e[0] + c.y * e[1] : -.12, z + a.z * e[0] + c.z * e[1]); s.push(w * r, y * 1.0 + i * .3); } if (i) for (let k = 0; k < sides; k++) { const A = b + (i - 1) * sides + k, B = b + (i - 1) * sides + (k + 1) % sides; ix.push(A, B, A + sides, B, B + sides, A + sides); } }); }
    const g = new THREE.BufferGeometry(), n = v.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal.array; let dot = 0; for (let i = 0; i < sides; i++) dot += N[sides * 3 + i * 3] * (v[sides * 3 + i * 3] - o.tubes[0][1][0]) + N[sides * 3 + i * 3 + 2] * (v[sides * 3 + i * 3 + 2] - o.tubes[0][1][2]); if (dot < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(.5), 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2)); for (const [k, q] of [['aK', 0], ['aI', 0], ['aM', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(n).fill(q), 1)); return g; };
  const a = mk(8), b = mk(5); return [a, b, b];
}
function oakCrown(o, tile, seed) {
  const top = Math.max(...o.L.map(l => l[1] + l[3] * (l[4] || 1))), lo = Math.min(...o.L.map(l => l[1] - l[3] * (l[4] || 1))), [cx, cy, cz] = o.L[0], ICO = [0, 1].map(d => new THREE.IcosahedronGeometry(1, d).attributes.position.array);
  const mk = (dens, size, det) => { const R = rng(seed), p = [], n = [], u = [], c = [], ix = [], inside = (x, y, z, me, k) => o.L.some((l, i) => i !== me && Math.hypot(x - l[0], (y - l[1]) / (l[4] || 1), z - l[2]) < l[3] * k);
    const mid = tileUV(tile, .5, .5), sp = .055; o.L.forEach(([x, y, z, r, fl = 1]) => { const P = ICO[det], b = p.length / 3; for (let i = 0; i < P.length; i += 3) { const wob = 1 + .10 * Math.sin(P[i] * 5 + seed) * Math.cos(P[i + 2] * 4 + r); p.push(x + P[i] * r * .86 * wob, y + P[i + 1] * r * .80 * fl * wob, z + P[i + 2] * r * .86 * wob); n.push(P[i], P[i + 1], P[i + 2]); u.push(mid[0] + P[i] * sp, mid[1] + P[i + 1] * sp * 2); const s = .06 + clamp(P[i + 1] * .5 + .5) * .24; c.push(s, s, s); } for (let i = 0; i < P.length / 3; i++) ix.push(b + i); });
    o.L.forEach(([x, y, z, r, fl = 1], li) => { const N = Math.max(dens > 8 ? 16 : 7, Math.round(dens * r * r)); for (let i = 0; i < N; i++) { const h = 1 - 2 * (i + .5) / N, a = i * 2.39996 + li, q = Math.sqrt(1 - h * h), nx = Math.cos(a) * q, ny = h, nz = Math.sin(a) * q, rr = r * (.90 + R() * .14), X = x + nx * rr, Y = y + ny * rr * .94 * fl, Z = z + nz * rr; if (inside(X, Y, Z, li, .84)) continue; const side = R() < .30, f = V3(nx, ny, nz); if (side) f.set(nz + (R() - .5) * .6, (R() - .5) * .9, -nx + (R() - .5) * .6); else f.add(V3((R() - .5) * .8, (R() - .5) * .8, (R() - .5) * .8)); f.normalize(); const t = V3(0, 1, .01).cross(f).normalize(), b = f.clone().cross(t), ro = (R() - .5) * 1.6, s = size * (.75 + R() * .45) * (.55 + r * .22), co = Math.cos(ro) * s, si = Math.sin(ro) * s;
      const e = V3((X - cx) / (o.H * .42), (Y - cy) / (o.H * .3), (Z - cz) / (o.H * .42)), nn = V3(nx, ny, nz).multiplyScalar(.8).add(e.multiplyScalar(.45)); nn.y += .10; nn.normalize(); const sh = clamp(.30 + ny * .26 + (Y - lo) / (top - lo) * .42 + (R() - .5) * .16, .08, 1), i0 = p.length / 3;
      for (const [E, G] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(X + (t.x * co + b.x * si) * E + (b.x * co - t.x * si) * G, Y + (t.y * co + b.y * si) * E + (b.y * co - t.y * si) * G, Z + (t.z * co + b.z * si) * E + (b.z * co - t.z * si) * G); n.push(nn.x, nn.y, nn.z); u.push(...tileUV(tile, E * .5 + .5, G * .5 + .5)); c.push(sh, sh, sh); } ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); } });
    if (o.hang) { const N = Math.round(dens * 9), W = size * .42; for (let i = 0; i < N; i++) { const a = i * 2.39996, q = 1.5 + 1.55 * Math.sqrt((i + .5) / N), x = Math.cos(a) * q, z = Math.sin(a) * q, y1 = 6.7 - q * .55 + R() * .3, y0 = 1.7 + R() * 1.5 + (3.05 - q) * .6, f = a + (R() - .5) * 1.2, ex = Math.cos(f) * W, ez = Math.sin(f) * W, S = 3; for (let k = 0; k < S; k++) { const A = lerp(y1, y0, k / S), B = lerp(y1, y0, (k + 1) / S), ka = 1 - k / S * .35, kb = 1 - (k + 1) / S * .35, i0 = p.length / 3, sa = .62 - k * .13, sb = .62 - (k + 1) * .13; for (const [e, Y, w, s, v] of [[-1, A, ka, sa, 1], [1, A, ka, sa, 1], [1, B, kb, sb, 0], [-1, B, kb, sb, 0]]) { p.push(x + ex * e * w, Y, z + ez * e * w); n.push(Math.cos(a) * .85, .5, Math.sin(a) * .85); u.push(...tileUV(tile, .5 + e * .30, .1 + v * .8)); const q2 = s + (R() - .5) * .08; c.push(q2, q2, q2); } ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); } } } // hanging branches
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(ix); return g; };
  return [mk(9.2, .96, 1), mk(4.4, 1.36, 0), mk(1.7, 1.9, 0)];
}
function woodGeometry(o) { if (o.big) return oakWood(o);
  const g = new THREE.BufferGeometry(), n = o.v.length / 3, ix = []; for (let i = 0; i < o.f.length; i += 4) { const [a, b, c, d] = o.f.slice(i, i + 4); ix.push(a, b, c, a, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.v, 3)); g.setIndex(ix); g.computeVertexNormals(); const s = new Float32Array(n * 2), N = g.attributes.normal.array; for (let i = 0; i < n; i++) { s[i * 2] = Math.atan2(N[i * 3], N[i * 3 + 2]) * .35; s[i * 2 + 1] = o.v[i * 3 + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(.5), 2)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); for (const [k, v] of [['aK', 0], ['aI', 0], ['aM', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(n).fill(v), 1));
  const far = g.clone(); far.setIndex(ix.slice(0, 40 * 6)); return [g, far, coarse(far, .45, THREE.BufferGeometry)];
}
function crownGeometry(o, tile, seed) { if (o.big) return oakCrown(o, tile, seed);
  const R = rng(seed), P = [], seen = {}; for (let i = 0; i < o.t.length; i += 3) { const p = [o.t[i], o.t[i + 1], o.t[i + 2]], k = p.map(v => Math.round(v / .62)).join(); if (!seen[k] && p[1] > 2.05) { seen[k] = 1; P.push(p); } }
  const lo = Math.min(...P.map(p => p[1])), hi = Math.max(...P.map(p => p[1])), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[2], 0) / P.length, cy = lo + (hi - lo) * .35, rad = Math.max(...P.map(p => Math.hypot(p[0] - cx, p[2] - cz)));
  const mk = (pts, per, size) => { const p = [], n = [], u = [], c = [], ix = []; for (const q of pts) for (let k = 0; k < per; k++) {
    const x = q[0] + (R() - .5) * size * 1.1, y = q[1] + (R() - .35) * size * .8, z = q[2] + (R() - .5) * size * 1.1; const o2 = V3((x - cx) / rad, (y - cy) / (hi - cy + .4), (z - cz) / rad), out = clamp(o2.length()), nn = o2.clone().normalize(); nn.y += .15; nn.normalize();
    const f = nn.clone().add(V3((R() - .5) * 1.3, (R() - .5) * .9, (R() - .5) * 1.3)).normalize(), t = V3(0, 1, 0).cross(f).normalize(), b = f.clone().cross(t), ro = R() * TAU, s = size * (.8 + R() * .45), co = Math.cos(ro) * s, si = Math.sin(ro) * s; const sh = clamp(.12 + out * .42 + clamp((y - lo) / (hi - lo)) * .42 + (R() - .5) * .22);
    const i0 = p.length / 3; for (const [e, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + (t.x * co + b.x * si) * e + (b.x * co - t.x * si) * g, y + (t.y * co + b.y * si) * e + (b.y * co - t.y * si) * g, z + (t.z * co + b.z * si) * e + (b.z * co - t.z * si) * g); n.push(nn.x, nn.y, nn.z); u.push(...tileUV(tile, e * .5 + .5, g * .5 + .5)); c.push(sh, sh, sh); } ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(ix); return g; };
  return [mk(P, 3, .66), mk(P.filter((_, i) => i % 2 === 0), 1, 1.25)];
}
const LOOKS = { pink: [T.bloom, [[.95, .82, .86], [.96, .88, .90], [.96, .91, .92], [.93, .77, .82]]], green: [T.leaf, [[.60, .70, .30], [.53, .66, .29], [.67, .72, .33]]], deep: [T.leaf, [[.41, .56, .31], [.36, .52, .33]]], maple: [T.maple, [[.88, .52, .24], [.84, .40, .24], [.90, .66, .30]]] };
const BARK = { pink: [.42, .27, .25], green: [.50, .36, .25], deep: [.42, .32, .25], maple: [.44, .30, .24] };
export class Grove {
  constructor(tex) {
    const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); w.needsUpdate = true; this.wood = buildingMaterial(w); this.list = []; this.mat = { pink: foliageMaterial(tex, [.88, .68, .80]), leaf: foliageMaterial(tex, [.56, .70, .66]), maple: foliageMaterial(tex, [.74, .38, .34]) }; this.sh = leafShadow(tex); this.im = []; this.woodG = kinds.map(woodGeometry); this.crownG = {}; this.tex = tex;
  }
  crown(m, kind) { return crownGeometry(kinds[m], LOOKS[kind][0], 7 + m); }
  add(R, x, y, z, s, kind, sp) { let m = kind === 'pink' ? R.pick([0, 1, 4, 3, 12, 8, 6]) : kind === 'maple' ? R.pick([1, 4]) : R.pick(kind === 'deep' ? [9, 10, 7, 9, 10, 5] : [5, 6, 7, 8, 5, 7]); if (sp) m = sp; if (BIG.includes(m)) s *= .82; const [, cs] = LOOKS[kind]; this.list.push({ x, y, z, s, m, kind, r: R() * TAU, c: R.pick(cs) }); }
  build(G) {
    const by = {}; for (const t of this.list) { t.m4 = new THREE.Matrix4().makeRotationY(t.r).scale(V3(t.s, t.s * (.94 + (t.r % .12)), t.s)).setPosition(t.x, t.y, t.z); (by['w' + t.m] ??= []).push(t); (by[t.kind + t.m] ??= []).push(t); }
    for (const [k, l] of Object.entries(by)) { const wood = k[0] === 'w', m = l[0].m, kind = l[0].kind, geo = wood ? this.woodG[m] : this.crownG[k] ??= crownGeometry(kinds[m], LOOKS[kind][0], 7 + m), mat = wood ? this.wood : this.mat[kind === 'pink' || kind === 'maple' ? kind : 'leaf'];
      const lod = geo.map(g => { const o = new THREE.InstancedMesh(g, mat, l.length); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.count = 0; o.renderOrder = wood ? -4 : -3; G.add(o); return o; }); this.im.push({ l, lod, wood }); }
  }
  cull(cam, dist, near = 42, hidden) {
    // Crown and trunk share a placement. Test it only once per camera change.
    const pass = this.pass = (this.pass || 0) + 1, far2 = (dist+20)**2;
    for (const k of this.im) {
      const n = [0,0,0], visible = k.visibleList ??= [];
      visible.length = 0;
      for (const t of k.l) {
        if (t.dead) continue;
        if (t.pass !== pass) {
          const dx = t.x-cam.x, dz = t.z-cam.z;
          t.pass = pass;
          t.d = dx*dx+dz*dz;
          t.draw = t.d <= far2 && sees(dx,dz,(t.m>4?8:5)*t.s) && !hidden?.(dx,dz,9*t.s,t.y,19*t.s);
        }
        if (t.draw) visible.push(t);
      }
      visible.sort((a,b)=>a.d-b.d);
      const limit = k.wood ? 80*80 : 85*85;
      for (const t of visible) {
        const q = Math.min(k.lod.length-1, t.d>limit ? 2 : t.d>near*near ? 1 : 0), m = k.lod[q];
        m.setMatrixAt(n[q], t.m4);
        m.setColorAt(n[q]++, COL.setRGB(...(k.wood ? BARK[t.kind] : t.c)));
      }
      k.lod.forEach((m,q)=>sendInst(m,n[q]));
    }
  }
}
const COL = new THREE.Color();

// ---------- birds: a flock sits on the ground and bursts into the air when somebody runs at it ----------
export class Birds {
  constructor(scene, n = 60) {
    const p = [], w = [], c = [], tri = (a, b, d, k, col) => { for (const v of [a, b, d]) { p.push(...v); w.push(k * (Math.abs(v[0]) > .06 ? 1 : 0)); c.push(...col); } }, B = [.93, .95, .98], D = [.40, .42, .52];
    for (const s of [-1, 1]) { tri([0, .07, .17], [s * .05, .05, 0], [0, .1, -.02], 0, B); tri([0, 0, .1], [s * .05, .05, 0], [0, .07, .17], 0, B); tri([0, 0, .1], [0, .02, -.12], [s * .05, .05, 0], 0, B); tri([s * .05, .05, 0], [0, .02, -.12], [0, .1, -.02], 0, D); tri([0, .05, -.1], [s * .06, .04, -.24], [0, .04, -.22], 0, D); tri([s * .03, .07, .09], [s * .34, .07, .02], [s * .03, .07, -.09], 1, D); tri([s * .34, .07, .02], [s * .24, .07, -.1], [s * .03, .07, -.09], 1, D); } tri([.02, .06, .16], [-.02, .06, .16], [0, .05, .22], 0, [1, .66, .2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.f = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aFl', this.f);
    const mat = std({ uniforms: U, side: THREE.DoubleSide, vertexShader: `attribute vec3 color; attribute float aW,aFl; varying vec3 vC; void main(){ vC=color; vec3 p=position; float a=aFl<0.?1.25:sin(aFl)*.95; if(aW>.5){ float s=sign(p.x),x=abs(p.x)-.03; p.x=s*(.03+x*cos(a)*(aFl<0.?.25:1.)); p.y+=x*sin(a)*(aFl<0.?-.12:1.); } gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.); }`, fragmentShader: `uniform vec3 uSky,uSunCol; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*(uSky*1.05+uSunCol*.75),1.); }` });
    this.m = new THREE.InstancedMesh(g, mat, n); this.m.frustumCulled = false; scene.add(this.m); this.b = Array.from({ length: n }, (_, i) => ({ i, on: false, ph: i * 1.7 })); this.t = 0; this.R = rng(99);
  }
  flock(px, pz, ground, free) { const R = this.R; for (let k = 0; k < 14; k++) { const a = R() * TAU, d = 14 + R() * 16, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (!free(x, z)) continue; const l = this.b.filter(b => !b.on).slice(0, 5 + R() * 5 | 0); for (const b of l) { const u = x + (R() - .5) * 3.4, v = z + (R() - .5) * 3.4; if (!free(u, v)) continue; Object.assign(b, { on: true, fly: 0, x: u, y: ground(u, v, 1) + .02, z: v, r: R() * TAU, s: .9 + R() * .35, hop: R() * 2 }); } return; } }
  wedge(p) { const R = this.R, l = this.b.filter(b => !b.on).slice(0, 13), a = R() * TAU, x = p.x - Math.sin(a) * 90 + (R() - .5) * 40, z = p.z - Math.cos(a) * 90 + (R() - .5) * 40, y = p.y + 26 + R() * 12; l.forEach((b, i) => { const k = (i + 1 >> 1) * (i % 2 ? 1 : -1); Object.assign(b, { on: true, fly: .01, sky: 1, x: x + Math.cos(a) * k * 1.9 - Math.sin(a) * Math.abs(k) * 1.6, y: y - Math.abs(k) * .12, z: z - Math.sin(a) * k * 1.9 - Math.cos(a) * Math.abs(k) * 1.6, vx: Math.sin(a) * 8.5, vz: Math.cos(a) * 8.5, vy: 0, s: 2.1 }); }); } // birds going home in the evening
  update(dt, players, ground, free, night) { if ((this.w = (this.w ?? 6) - dt) < 0 && players.length) { this.w = night > .01 && night < .7 ? 13 : 40; if (night < .7) this.wedge(players[0]); }
    const R = this.R; this.t -= dt; if (this.t <= 0 && players.length) { this.t = 2.5; if (night < .5 && this.b.filter(b => b.on && !b.fly).length < 16) this.flock(players[0].x, players[0].z, ground, free); }
    let n = 0; for (const b of this.b) { if (!b.on) continue; if (!b.fly) { for (const p of players) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < 4.6 + R() * .8) { b.fly = .001; const a = Math.atan2(dx, dz) + (R() - .5) * 1.1; b.vx = Math.sin(a) * (5 + R() * 3); b.vz = Math.cos(a) * (5 + R() * 3); b.vy = 3.4 + R() * 2; } else if (d > 60) b.on = false; } b.hop -= dt; if (b.hop < 0) { b.hop = .5 + R() * 2.5; b.r += (R() - .5) * 2; if (R() < .6) { const u = b.x + Math.sin(b.r) * .22, v = b.z + Math.cos(b.r) * .22; if (free(u, v)) { b.x = u; b.z = v; } } } }
      else { b.fly += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt * Math.min(1, b.fly * 3); b.vy = b.sky ? 0 : Math.max(.7, b.vy - dt * .8); b.r = Math.atan2(b.vx, b.vz); if (b.fly > (b.sky ? 24 : 7)) { b.on = false; b.sky = 0; } }
      const hopY = b.fly ? 0 : Math.max(0, Math.sin(b.hop * 9)) * .03 * (b.hop < .35 ? 1 : 0); M4.makeRotationY(b.r).scale(SC.setScalar(b.s * 1.15)).setPosition(b.x, b.y + hopY, b.z); this.m.setMatrixAt(n, M4); this.f.array[n++] = b.fly ? 100 + b.fly * (b.sky ? 9 : 26) + b.ph : -1; }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.f.needsUpdate = true;
  }
}
const M4 = new THREE.Matrix4(), SC = V3();
export { hex };
