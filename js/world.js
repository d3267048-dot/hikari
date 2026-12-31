// The city: 9 x 9 blocks, every block one merged mesh. Same seed on every device, so nothing about it is sent over the network.
import { ROOFS } from './roofs.js';
import * as THREE from 'three';
import { rng, clamp, hex, mul, smooth, TAU, loadPack, sees, sendInst, tidy } from './util.js';
import { Grove, greenTexture, tileUV, T as TL } from './green.js';
import { STOPS } from './metro.js';
import { Props, propMat, geo as propGeo, addHouses, farOf, loadFar, boxOf, stand, STANDS } from './props.js';
import { Land, FarTown } from './land.js';
import { drawWorld } from './map.js';
import { EXTRA } from './extra.js'; import { furnish, shopSigns, BOARDS, timetable, SHOPS, SITES, TRADE, TURF, pic } from './places.js';
export { SHOPS, SITES, TRADE, TURF };
import { packs, packed, pixels, twice } from './bc.js';
import { at as cell, ROAD, land, slope, inCity, deckAt, region, shape, WATER, PLACE, O as LO, END, shoreE, shoreS } from './terrain.js';
import { JETTY } from './rural.js';
import { hider, covered } from './hide.js';
import { HULL } from './hulls.js';
import { STAIRS, bridge } from './stairs.js'; import { BRIDGES } from './routes.js';
import { loadVox, hasVox, addVox, addBoxes, voxGround, voxCollide, voxRay, voxCeil } from './vox.js';
import { L, SIGN, V3, U, worldMaterial, buildingMaterial, contactMaterial, lineMaterial, foliageMaterial, waterMaterial, signMaterial, signTexture, GlowBatch, makeSky, quality } from './gfx.js';

export const P = 80, N = 9, HALF = 360, RW = 8; // pitch, blocks per side, half size, half road width
export const cx = i => (i - 4) * P;
const W = [1, 1, 1];

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; this.ln = []; }
  quad(a, b, c, d, n, uv, cols, l, k = 0) {
    const s = this.p.length / 3; for (const v of [a, b, c, d]) this.p.push(v[0], v[1], v[2]);
    for (let j = 0; j < 4; j++) { this.n.push(n[0], n[1], n[2]); this.u.push(uv[j][0], uv[j][1]); const q = cols.length === 4 ? cols[j] : cols; this.c.push(q[0], q[1], q[2]); this.l.push(l, k); }
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  line(...v) { this.ln.push(...v); }
  // axis aligned box from the ground up. o: l side layer, k kind, c colour, us metres per tile, win facade units, top layer/colour, ink outline
  box(x, y, z, w, h, d, o = {}) {
    const { l = L.plain, k = 0, c = W, us = 4, win, tl = l, tc = c, ink = true, ao = .72, uo = [0, 0], faces = 63, tk = 0 } = o;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h, lo = mul(c, ao);
    const U = (len) => win ? Math.max(1, Math.round(len / 3)) / 4 : len / us, VV = win ? Math.max(1, Math.round(h / 3.2)) / 4 : h / us;
    const side = (a, b, n, len) => { const u = U(len), [p, q] = uo; this.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [[p, q], [p + u, q], [p + u, q + VV], [p, q + VV]], [lo, lo, c, c], l, k); };
    if (faces & 1) side([x0, z1], [x1, z1], [0, 0, 1], w); if (faces & 2) side([x1, z1], [x1, z0], [1, 0, 0], d); if (faces & 4) side([x1, z0], [x0, z0], [0, 0, -1], w); if (faces & 8) side([x0, z0], [x0, z1], [-1, 0, 0], d);
    if (faces & 16) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[x0 / us, -z1 / us], [x1 / us, -z1 / us], [x1 / us, -z0 / us], [x0 / us, -z0 / us]], tc, tl, tk);
    if (faces & 32 && y > .3) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [[0, 0], [w / us, 0], [w / us, d / us], [0, d / us]], lo, tl, 0);
    if (ink) { const b = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; for (let i = 0; i < 4; i++) { const p = b[i], q = b[(i + 1) % 4]; this.line(p[0], y, p[1], p[0], y1, p[1], p[0], y1, p[1], q[0], y1, q[1]); if (y > .3) this.line(p[0], y, p[1], q[0], y, q[1]); } }
  }
  beam(a, b, w, c) { const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = V3(0, 1, 0).cross(d); if (u.lengthSq() < .01) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u), K = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (q, [e, f]) => [q[0] + (u.x * e + v.x * f) * w / 2, q[1] + (u.y * e + v.y * f) * w / 2, q[2] + (u.z * e + v.z * f) * w / 2]; for (let i = 0; i < 4; i++) { const k = K[i], m = K[(i + 1) % 4], n = u.clone().multiplyScalar((k[0] + m[0]) / 2).add(v.clone().multiplyScalar((k[1] + m[1]) / 2)); this.quad(P(a, k), P(a, m), P(b, m), P(b, k), [n.x, n.y, n.z], [[0, 0], [w / 4, 0], [w / 4, 1], [0, 1]], c, L.plain); this.line(...P(a, k), ...P(b, k)); } }
  cyl(x, y, z, r, h, o = {}) {
    const { l = L.plain, k = 0, c = W, r2 = r, seg = 8, ao = .75, cap = true, us = 2 } = o; const lo = mul(c, ao);
    for (let i = 0; i < seg; i++) {
      const a = i / seg * TAU, b = (i + 1) / seg * TAU, m = (a + b) / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      this.quad([x + cb * r, y, z + sb * r], [x + ca * r, y, z + sa * r], [x + ca * r2, y + h, z + sa * r2], [x + cb * r2, y + h, z + sb * r2], [Math.cos(m), 0, Math.sin(m)], [[(i + 1) / seg * 2, 0], [i / seg * 2, 0], [i / seg * 2, h / us], [(i + 1) / seg * 2, h / us]], [lo, lo, c, c], l, k);
      if (cap && r2 > .02) this.quad([x + cb * r2, y + h, z + sb * r2], [x + ca * r2, y + h, z + sa * r2], [x, y + h, z], [x, y + h, z], [0, 1, 0], [[0, 0], [.1, 0], [.1, .1], [0, .1]], c, l, k);
    }
  }
  ball(x, y, z, r, o = {}) { const { l = L.plain, k = 0, c = W, sy = 1, seg = 8 } = o, m = 4; for (let j = 0; j < m; j++) { const a = j / m * Math.PI, b = (j + 1) / m * Math.PI; for (let i = 0; i < seg; i++) { const p = i / seg * TAU, q = (i + 1) / seg * TAU; const v = (t, f) => [x + Math.sin(t) * Math.cos(f) * r, y + Math.cos(t) * r * sy, z + Math.sin(t) * Math.sin(f) * r]; const t = (a + b) / 2, f = (p + q) / 2; this.quad(v(b, q), v(b, p), v(a, p), v(a, q), [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)], [[0, 0], [.2, 0], [.2, .2], [0, .2]], mul(c, .8 + .2 * Math.cos(t)), l, k); } } }
  // tiled roof with upturned eaves; ridge along x (ax=0) or z (ax=1); hip pulls the ridge ends in
  roof(x, y, z, w, d, h, o = {}) {
    const { c = W, l = L.tile, ax = 0, hip = 0, lift = .35, gc = [.9, .82, .66], over = .9 } = o; if (ax) { [w, d] = [d, w]; }
    const hw = w / 2 + over, hd = d / 2 + over; SLOPES.push({ x, y, z, hw, hd, h, ax, hip, lift }); const T = ax ? (a, b, e) => [x + e, y + b, z + a] : (a, b, e) => [x + a, y + b, z + e], fl = ax ? -1 : 1, rl = hw - hip;
    const nrm = (a, b, q) => { const u = V3(...b).sub(V3(...a)), v = V3(...q).sub(V3(...a)); const n = u.cross(v).normalize(); return n; };
    const Q = (a, b, e, f, uv, col, ly) => { let n = nrm(a, b, e); let q = [a, b, e, f], t = uv; if (n.y < -.01 || (Math.abs(n.y) < .02 && ((n.x * (a[0] - x) + n.z * (a[2] - z)) < 0))) { n.negate(); q = [b, a, f, e]; t = [uv[1], uv[0], uv[3], uv[2]]; } this.quad(...q, [n.x, n.y, n.z], t, col, ly); if (n.y > .1) this.quad(q[1], q[0], q[3], q[2], [-n.x * .3, -.9, -n.z * .3], t, [.62, .44, .32], L.wood); };
    for (const s of [1, -1]) {
      const mid = hd * .5, my = h * .42; // two pitches give the curved profile
      for (const e of [1, -1]) { const ex = e * hw, mx = e * (hw + rl) / 2, rx = e * rl; const u = hw / 3;
        Q(T(0, 0, s * hd), T(ex, lift, s * hd), T(hip ? mx : ex, my, s * mid), T(0, my, s * mid), [[0, 0], [u, 0], [u, hd / 6], [0, hd / 6]], [mul(c, .8), mul(c, .85), c, c], l);
        Q(T(0, my, s * mid), T(hip ? mx : ex, my, s * mid), T(rx, h, 0), T(0, h, 0), [[0, hd / 6], [u, hd / 6], [u, hd / 3], [0, hd / 3]], [c, c, mul(c, 1.1), mul(c, 1.1)], l);
        Q(T(0, -.02, s * hd), T(ex, lift - .02, s * hd), T(ex, -.25 + lift, s * hd), T(0, -.27, s * hd), [[0, 0], [1, 0], [1, .1], [0, .1]], [.25, .17, .14], L.plain);
        this.line(...T(0, 0, s * hd), ...T(ex, lift, s * hd));
        if (hip && s === 1) { const m2 = mid; Q(T(ex, lift, hd), T(ex, lift, -hd), T(mx, my, -m2), T(mx, my, m2), [[0, 0], [hd / 1.5, 0], [hd / 1.5, 1], [0, 1]], mul(c, .92), l); Q(T(mx, my, m2), T(mx, my, -m2), T(rx, h, 0), T(rx, h, 0), [[0, 1], [1, 1], [.5, 2], [.5, 2]], c, l); }
        else if (!hip) { const gx = e * (hw - over); Q(T(gx, -.05, s * (hd - over)), T(gx, my - .1, s * mid), T(gx, h - .1, 0), T(gx, -.05, 0), [[0, 0], [.5, .5], [1, 1], [1, 0]], gc, L.plain); this.line(...T(ex, lift, s * hd), ...T(ex, my, s * mid), ...T(ex, my, s * mid), ...T(ex, h, 0)); }
      }
    }
    const rl2 = rl * 2; if (ax) this.box(x, y + h - .12, z, .4, .4, rl2, { c: mul(c, .7) }); else this.box(x, y + h - .12, z, rl2, .4, .4, { c: mul(c, .7) });
  }
  fine(max = 9) { // long flat pieces are cut up, so that they can follow a bent street
    const { p, n, u, c, l } = this, I = this.i, out = [], mid = new Map(), M2 = max * max, half = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let m = mid.get(k); if (m === undefined) { m = p.length / 3; mid.set(k, m); for (let q = 0; q < 3; q++) { p.push((p[a * 3 + q] + p[b * 3 + q]) / 2); n.push((n[a * 3 + q] + n[b * 3 + q]) / 2); c.push((c[a * 3 + q] + c[b * 3 + q]) / 2); } u.push((u[a * 2] + u[b * 2]) / 2, (u[a * 2 + 1] + u[b * 2 + 1]) / 2); l.push(l[a * 2], l[a * 2 + 1]); } return m; }, len = (a, b) => (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2, st = [];
    for (let i = 0; i < I.length; i += 3) { st.push([I[i], I[i + 1], I[i + 2]]); while (st.length) { const [a, b, d] = st.pop(), x = len(a, b), y = len(b, d), z = len(d, a), w = Math.max(x, y, z); if (w <= M2) out.push(a, b, d); else if (w === x) { const m = half(a, b); st.push([a, m, d], [m, b, d]); } else if (w === y) { const m = half(b, d); st.push([a, b, m], [a, m, d]); } else { const m = half(d, a); st.push([a, b, m], [m, b, d]); } } } this.i = out;
  }
  mesh(mat, cloth) { this.fine();
    const g = new THREE.BufferGeometry(); const n8 = new Int8Array(this.n.length); this.n.forEach((v, i) => n8[i] = Math.round(clamp(v, -1, 1) * 127)); const c8 = new Uint8Array(this.c.length); this.c.forEach((v, i) => c8[i] = clamp(v) * 255);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true)); g.setAttribute('aL', new THREE.BufferAttribute(new Uint8Array(this.l), 2)); const hang = []; if (cloth) { const L = this.l, rest = []; for (let i = 0; i < this.i.length; i += 3) { const k = L[this.i[i] * 2 + 1]; (k > 5 && k < 9 ? hang : rest).push(this.i[i], this.i[i + 1], this.i[i + 2]); } this.i = rest; } g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.layers.enable(1); if (hang.length) { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(hang); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of hang) b.expandByPoint(v.fromArray(this.p, i * 3)); q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += .5; const c = new THREE.Mesh(q, cloth); c.matrixAutoUpdate = false; c.renderOrder = -6; c.layers.enable(1); m.add(c); } return m;
  }
}
class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // a standing tuft: two crossed cards, or a flat one lying on the ground
  tuft(R, x, y, z, w, h, tile, c = [1, 1, 1]) { for (let k = 0; k < 2; k++) { const a = R() * 3.14 + k * 1.57, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, i0 = this.p.length / 3; for (const [e, g] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { this.p.push(x + dx * e, y + h * g, z + dz * e); this.n.push(0, 1, 0); this.u.push(...tileUV(tile, e * .5 + .5, g)); const q = .84 + .16 * g; this.c.push(c[0] * q, c[1] * q, c[2] * q); } this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); } }
  flat(R, x, y, z, s, tile, c = [1, 1, 1]) { const a = R() * TAU, co = Math.cos(a) * s, si = Math.sin(a) * s, i0 = this.p.length / 3; for (const [e, g] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { this.p.push(x + co * e - si * g, y, z + si * e + co * g); this.n.push(0, 1, 0); this.u.push(...tileUV(tile, e * .5 + .5, g * .5 + .5)); this.c.push(...c); } this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
  clump(R, x, y, z, rx, ry, rz, n, s, c1, c2, tile = 6) {
    for (let k = 0; k < n; k++) {
      const u = R() * 2 - 1, a = R() * TAU, q = Math.sqrt(1 - u * u), nx = q * Math.cos(a), ny = u, nz = q * Math.sin(a), r = .72 + R() * .3; const px = x + nx * rx * r, py = y + ny * ry * r, pz = z + nz * rz * r, sz = s * (.75 + R() * .5);
      // card roughly faces outward, randomly rolled
      const f = V3(nx + (R() - .5) * 1.1, ny + (R() - .5) * .9, nz + (R() - .5) * 1.1).normalize(), t = V3(0, 1, 0).cross(f).normalize(); if (!isFinite(t.x)) t.set(1, 0, 0); const b = f.clone().cross(t), ro = R() * TAU, co = Math.cos(ro) * sz, si = Math.sin(ro) * sz;
      const X = [t.x * co + b.x * si, t.y * co + b.y * si, t.z * co + b.z * si], Y = [b.x * co - t.x * si, b.y * co - t.y * si, b.z * co - t.z * si]; const m = clamp((ny * .5 + .5) * .8 + R() * .3), c = [0, 1, 2].map(j => (c1[j] + (c2[j] - c1[j]) * m));
      const i0 = this.p.length / 3; for (const [e, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(px + X[0] * e + Y[0] * g, py + X[1] * e + Y[1] * g, pz + X[2] * e + Y[2] * g); this.n.push(nx * .8 + f.x * .1, ny * .8 + .2, nz * .8 + f.z * .1); this.u.push(...tileUV(tile, e * .5 + .5, g * .5 + .5)); this.c.push(...c); } this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
  // small stuff is cut into 4x4 patches that share one buffer, so only the patches near the camera are drawn
  mesh(mat, X, Z) { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); const big = [], cut = {}; for (let i = 0; i < this.i.length; i += 6) { const a = this.i[i], far = X === undefined || !(this.u[a * 2] >= .5 && this.u[a * 2 + 1] >= .5), k = Math.floor((this.p[a * 3] - X) / 20) + ',' + Math.floor((this.p[a * 3 + 2] - Z) / 20); const l = far ? big : cut[k] ??= []; for (let j = 0; j < 6; j++) l.push(this.i[i + j]); }
    const mk = ix => { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(ix); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of ix) b.expandByPoint(v.fromArray(this.p, i * 3)); q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += 1; const m = new THREE.Mesh(q, mat); m.matrixAutoUpdate = false; return m; };
    return { big: big.length ? mk(big) : null, small: Object.values(cut).map(mk) }; }
}

// ---------- collision ----------
const CELL = 10, grid = new Map(); let solids = [], stamp = 0, thinH = false; export const thinHit = () => thinH;
export function solid(x, z, w, d, h, y = 0) {
  const s = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h, q: 0 }; solids.push(s);
  for (let i = Math.floor(s.x0 / CELL); i <= Math.floor(s.x1 / CELL); i++) for (let j = Math.floor(s.z0 / CELL); j <= Math.floor(s.z1 / CELL); j++) { const k = i * 1000 + j; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(s); }
  return s;
}
function near(x0, z0, x1, z1, f) { stamp++; for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const a = grid.get(i * 1000 + j); if (a) for (const s of a) if (s.q !== stamp) { s.q = stamp; f(s); } } }
const sidewalk = (x, z) => { const fx = ((x + 40) % P + P) % P, fz = ((z + 40) % P + P) % P; return Math.abs(x) < HALF && Math.abs(z) < HALF && fx > RW && fx < P - RW && fz > RW && fz < P - RW || Math.abs(x) < HALF && fx > RW && fx < P - RW && Math.abs(z - 120) < RW ? .15 : 0; };
// the canal is open water between the roads that cross it
const inCanal = (x, z) => Math.abs(z - 120) < 5.6 && Math.abs(x) < HALF && Math.abs(((x + 40) % P + P) % P - P / 2) < P / 2 - RW;
// drawn roofs that people walk on: the same two pitches as in Geo.roof
const SLOPES = [], slope1 = (s, x, z) => { const a = Math.abs(s.ax ? z - s.z : x - s.x), e = Math.abs(s.ax ? x - s.x : z - s.z); if (a > s.hw || e > s.hd) return -99; const f = t => t < .5 ? .84 * t : .42 + (t - .5) * 1.16, t = 1 - e / s.hd, q = s.hip ? (s.hw - a) / s.hip : 1, m = Math.min(t, q); return s.y + (m >= 1 ? s.h : f(m) * s.h) + s.lift * a / s.hw * Math.max(0, 1 - 2 * m); };
const nearSlopes = (x, z, f) => { for (const s of SLOPES) if (Math.abs(x - s.x) < (s.ax ? s.hd : s.hw) + .5 && Math.abs(z - s.z) < (s.ax ? s.hw : s.hd) + .5) f(s); };
// canopies and gantries that were only drawn: x, z, width, depth, height of the top (found by /tops: every drawn top compared with what holds the feet)
const DECKS = [[2.9,-138,51.0,7.5,5.3],[342,155,13.5,7.5,23.6],[342,165,13.5,7.5,23.6],[342,235,13.5,7.5,23.6],[342,245,13.5,7.5,23.6],[342,315,13.5,7.5,23.6],[342,325,13.5,7.5,23.6],[351.5,160,35.5,2.5,25.1],[351.5,240,35.5,2.5,25.1],[351.5,320,35.5,2.5,25.1],[0,0,7.5,7.5,61.2],[-26,-137.9,5.0,7.5,5.3],[162,243,21.5,1.5,10.5],[326.5,160,7.5,2.5,25.1],[326.5,240,7.5,2.5,25.1],[326.5,320,7.5,2.5,25.1],[332,160,3.5,3.5,27.6],[332,240,3.5,3.5,27.6],[332,320,3.5,3.5,27.6],[-368,-126.3,1.5,3.0,5.4],[-288,-126.3,1.5,3.0,5.4],[-208,-126.3,1.5,3.0,5.4],[-128,-126.3,1.5,3.0,5.4],[-48,-126.3,1.5,3.0,5.4],[32,-126.3,1.5,3.0,5.4],[112,-126.3,1.5,3.0,5.4],[192,-126.3,1.5,3.0,5.4],[272,-126.3,1.5,3.0,5.4],[-368,-113.8,1.5,3.0,5.4],[-288,-113.8,1.5,3.0,5.4],[-208,-113.8,1.5,3.0,5.4],[-128,-113.8,1.5,3.0,5.4],[-48,-113.8,1.5,3.0,5.4],[32,-113.8,1.5,3.0,5.4],[112,-113.8,1.5,3.0,5.4],[192,-113.8,1.5,3.0,5.4],[272,-113.8,1.5,3.0,5.4],[0.0,-9.0,19.5,1.5,12.0],[-9.0,0.75,1.5,18.0,12.0],[0.0,-8.0,13.5,0.6,12.0],[9.0,0.75,1.5,18.0,12.0],[0.0,-7.5,7.5,0.6,12.0],[-8.0,0.0,0.6,13.5,12.0],[8.0,0.0,0.6,13.5,12.0],[-7.5,0.0,0.6,7.5,12.0],[7.5,0.0,0.6,7.5,12.0],[0.0,8.5,7.5,2.5,12.0],[-5.25,8.75,3.0,2.0,12.0],[5.0,8.75,2.5,2.0,12.0],[-7.5,9.0,1.5,1.5,12.0],[7.5,9.0,1.5,1.5,12.0],[0.0,-6.25,14.5,2.0,30.0],[-6.25,1.0,2.0,12.5,30.0],[6.25,1.0,2.0,12.5,30.0],[0.0,6.25,10.5,2.0,30.0],[0.0,-4.5,10.5,1.5,41.0],[-4.5,0.75,1.5,9.0,41.0],[4.5,0.75,1.5,9.0,41.0],[0.0,4.5,7.5,1.5,41.0],[-172.0,-2.0,0.6,28.5,2.91],[-142.0,-1.75,0.6,28.0,2.91],[-157.0,12.0,29.5,0.6,2.91],[-5.5,-126.5,49.5,0.6,7.3],[24.75,-126.5,11.0,0.6,7.3],[-5.25,-167.0,1.0,1.5,6.04],[0.0,-167.0,9.5,0.6,6.03],[6.5,-166.75,1.5,1.0,6.05],[0.0,-164.0,13.5,0.6,5.39],[0.5,-163.5,12.5,0.6,5.27],[-5.0,-113.5,49.5,0.6,7.3],[-159.5,-6.0,0.6,12.5,4.41],[-151.25,-12.0,10.0,0.6,4.41],[-146.5,-5.75,0.6,12.0,4.41],[-153.0,0.0,12.5,0.6,4.41],[-336.25,-111.0,7.0,0.6,4.81],[-329.5,-111.0,6.5,0.6,4.57],[-320.0,-111.0,11.5,0.6,4.65],[-256.25,-111.0,7.0,0.6,4.81],[-249.5,-111.0,6.5,0.6,4.57],[-240.0,-111.0,11.5,0.6,4.65],[-176.25,-111.0,7.0,0.6,4.81],[-169.5,-111.0,6.5,0.6,4.57],[-160.0,-111.0,11.5,0.6,4.65],[-336.25,-49.0,7.0,0.6,4.81],[-322.75,-49.0,20.0,0.6,4.64],[-256.25,-49.0,7.0,0.6,4.81],[-242.75,-49.0,20.0,0.6,4.64],[-176.25,-49.0,7.0,0.6,4.81],[-162.75,-49.0,20.0,0.6,4.64],[-336.25,-31.0,7.0,0.6,4.81],[-329.5,-31.0,6.5,0.6,4.57],[-320.0,-31.0,11.5,0.6,4.65],[-256.25,-31.0,7.0,0.6,4.81],[-249.5,-31.0,6.5,0.6,4.57],[-240.0,-31.0,11.5,0.6,4.65],[-176.25,-31.0,7.0,0.6,4.81],[-169.5,-31.0,6.5,0.6,4.57],[-160.0,-31.0,11.5,0.6,4.65],[-336.25,31.0,7.0,0.6,4.81],[-322.75,31.0,20.0,0.6,4.64],[-256.25,31.0,7.0,0.6,4.81],[-242.75,31.0,20.0,0.6,4.64],[-176.25,31.0,7.0,0.6,4.81],[-162.75,31.0,20.0,0.6,4.64],[-336.25,49.0,7.0,0.6,4.81],[-329.5,49.0,6.5,0.6,4.57],[-320.0,49.0,11.5,0.6,4.65],[-256.25,49.0,7.0,0.6,4.81],[-249.5,49.0,6.5,0.6,4.57],[-240.0,49.0,11.5,0.6,4.65],[-176.25,49.0,7.0,0.6,4.81],[-169.5,49.0,6.5,0.6,4.57],[-160.0,49.0,11.5,0.6,4.65],[-336.25,111.0,7.0,0.6,4.81],[-322.75,111.0,20.0,0.6,4.64],[-256.25,111.0,7.0,0.6,4.81],[-242.75,111.0,20.0,0.6,4.64],[-176.25,111.0,7.0,0.6,4.81],[-162.75,111.0,20.0,0.6,4.64],[333.75,-140.5,9.0,0.6,9.45],[329.5,-136.5,0.6,7.5,9.45],[338.0,-136.5,0.6,7.5,9.45],[225.25,-300.5,9.0,0.6,9.45],[221.0,-296.5,0.6,7.5,9.45],[229.5,-296.5,0.6,7.5,9.45],[7.25,99.5,9.0,0.6,9.45],[3.0,103.5,0.6,7.5,9.45],[11.5,103.5,0.6,7.5,9.45],[181.25,-300.5,9.0,0.6,9.45],[177.0,-296.5,0.6,7.5,9.45],[156.0,-263.25,0.6,8.0,9.45],[160.5,-259.5,8.5,0.6,9.45],[216.75,-140.5,9.0,0.6,9.45],[212.5,-136.5,0.6,7.5,9.45],[266.5,-103.0,0.6,7.5,9.45],[262.0,-99.5,8.5,0.6,9.45],[316.25,-60.5,9.0,0.6,9.45],[312.0,-56.5,0.6,7.5,9.45],[240.0,-1.25,2.5,1.0,2.07],[240.0,1.25,1.5,1.0,2.07],[56.75,99.5,9.0,0.6,9.45],[52.5,103.5,0.6,7.5,9.45],[-80.0,238.75,2.5,1.0,2.07],[-80.0,241.25,1.5,1.0,2.07],[-138.5,-19.5,1.5,1.5,3.78],[230.0,-103.0,5.5,0.6,6.59],[254.25,-57.0,5.0,0.6,6.59],[308.25,103.0,5.0,0.6,6.59],[59.25,174.0,5.0,0.6,6.59],[-239.0,306.0,5.5,0.6,6.59],[27.25,-113.5,5.0,0.6,7.3]];
const settle = () => { SLOPES.push({ x: 240, y: 3.75, z: 161, hw: 20.75, hd: 4.75, h: 1.6, ax: 0, hip: 0, lift: 0 }); for (const [x, z, w, d, y] of DECKS) solid(x, z, w, d, .2, y - .2).air = 1; for (const r of SLOPES) for (const s of solids) { const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; if (s.x1 - s.x0 > 2 && s.z1 - s.z0 > 2 && slope1(r, x, z) > 0 && s.y1 > r.y && s.y0 < r.y && s.y1 < r.y + r.h + 1) s.y1 = r.y; } }; // a box under a roof ends at the eaves
const ponds = []; // small waters with a level of their own
export const waterAt = (x, z) => { if (inCity(x, z)) return inCanal(x, z) ? WATER : pondAt(x, z); const p = pondAt(x, z); return p > -90 ? p : land(x, z) < WATER ? WATER : -99; };
const pondAt = (x, z) => { for (const p of ponds) { const a = (x - p.x) / p.rx, b = (z - p.z) / p.rz; if (p.round ? a * a + b * b < 1 : Math.abs(a) < 1 && Math.abs(b) < 1) return p.y; } return -99; };
// the bare ground, without things standing on it; y picks the bridge or what is under it
export const floorAt = (x, z, y = 1e3) => inCity(x, z) ? inCanal(x, z) ? -3 : sidewalk(x, z) : Math.max(land(x, z), deckAt(x, z, y));
export const districtName = (x, z) => inCity(x, z) ? DNAME[districtAt(x, z)] : region(x, z);
let LIVE = false; // once the town stands, houses are felt by their own shape and not by a box
export const ceilAt = (x, z, y) => { let g = LIVE ? voxCeil(x, z, y) : 99; near(x, z, x, z, s => { if (!s.vx && !s.hull && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y0 > y + .7 && s.y0 < g) g = s.y0; }); nearSlopes(x, z, s => { const t = slope1(s, x, z); if (t > y + .85 && t - .15 < g && y < s.y) g = t - .15; }); return g; };
export const wallHit = (x, y, z, dx, dy, dz, max, thick = 0) => LIVE ? voxRay(x, y, z, dx, dy, dz, rayHit(x, y, z, dx, dy, dz, max, thick, 1)) : rayHit(x, y, z, dx, dy, dz, max);
export function groundAt(x, z, y) { let g = floorAt(x, z, y); if (LIVE) g = Math.max(g, voxGround(x, z, y)); near(x, z, x, z, s => { if (LIVE && s.vx) return; if (!(x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1)) return; if (s.rf?.q.lod) { if (y + .8 < eave(s)) return; const t = roofY(s, x, z); if (t <= y + .8 && t > g) g = t; } else if (s.y1 <= y + .5 && s.y1 > g) g = s.y1; }); nearSlopes(x, z, s => { const t = slope1(s, x, z); if (t <= y + .8 && t > g) g = t; }); return g; }
// the real roof over a house: heights of its model on a grid, made when somebody first gets up there
const RC = .4;
function roofMap(q) {
  if (q.rm) return q.rm; const geo = q.lod[0].geometry, p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count; geo.boundingBox || geo.computeBoundingBox(); const b = geo.boundingBox, W = Math.ceil((b.max.x - b.min.x) / RC) + 1, D = Math.ceil((b.max.z - b.min.z) / RC) + 1, H = new Float32Array(W * D).fill(-1);
  for (let i = 0; i < n; i += 3) { const [A, B, C2] = [0, 1, 2].map(k => { const v = ix ? ix.getX(i + k) : i + k; return [(p.getX(v) - b.min.x) / RC, p.getY(v), (p.getZ(v) - b.min.z) / RC]; }), d = (B[0] - A[0]) * (C2[2] - A[2]) - (C2[0] - A[0]) * (B[2] - A[2]); if (Math.abs(d) < 1e-6) continue; const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C2[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C2[0]))), z0 = Math.max(0, Math.floor(Math.min(A[2], B[2], C2[2]))), z1 = Math.min(D - 1, Math.ceil(Math.max(A[2], B[2], C2[2]))); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const u = ((x - A[0]) * (C2[2] - A[2]) - (C2[0] - A[0]) * (z - A[2])) / d, v = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d; if (u < -.05 || v < -.05 || u + v > 1.05) continue; const h = A[1] + (B[1] - A[1]) * u + (C2[1] - A[1]) * v, k = z * W + x; if (h > H[k]) H[k] = h; } }
  const l = [...H].filter(h => h > 2).sort((a, c) => a - c); return q.rm = { H, W, D, x: b.min.x, z: b.min.z, ev: l.length ? l[l.length * .12 | 0] : q.h };
}
const eave = s => s.rf.ev ??= s.rf.y + roofMap(s.rf.q).ev - .6;
function roofY(s, x, z) { const { q, x: X, y, z: Z, r } = s.rf, m = roofMap(q), c = Math.cos(r), n = Math.sin(r), dx = x - X, dz = z - Z, u = (dx * c - dz * n - m.x) / RC, v = (dx * n + dz * c - m.z) / RC, i = Math.round(u), j = Math.round(v); let h = -1; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { if (i + a < 0 || j + b < 0 || i + a >= m.W || j + b >= m.D) continue; h = m.H[(j + b) * m.W + i + a]; if (h > 0) break; } return h > 0 ? y + h : -99; }
const CX = HALF + RW;
export function collide(p, r, y, tall = 1.6) {
  let hit = false; thinH = false; if (LIVE) hit = voxCollide(p, r, y, tall); for (let it = 0; it < 2; it++) near(p.x - r, p.z - r, p.x + r, p.z + r, s => { if (LIVE && s.vx) return;
    if (s.rf?.q.lod && y + .5 >= eave(s)) { if (p.x < s.x0 || p.x > s.x1 || p.z < s.z0 || p.z > s.z1 || roofY(s, p.x, p.z) <= y + .85) return; for (let e = .2; e < 1.7; e += .2) for (let a = 0; a < 6.28; a += .785) { const X = p.x + Math.cos(a) * e, Z = p.z + Math.sin(a) * e; if (roofY(s, X, Z) <= y + .85) { p.x = X; p.z = Z; hit = true; return; } } return; } /* up on the roof: only what stands on it is in the way */
    if (s.y1 <= y + .5 || s.y0 >= y + tall) return; const qx = clamp(p.x, s.x0, s.x1), qz = clamp(p.z, s.z0, s.z1); let dx = p.x - qx, dz = p.z - qz; const d = Math.hypot(dx, dz);
    if (d >= r) return; hit = true; if (s.x1 - s.x0 < 1 && s.z1 - s.z0 < 1) thinH = true; if (d > 1e-5) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; } else { const a = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], m = a.indexOf(Math.min(...a)); if (m === 0) p.x = s.x0 - r; else if (m === 1) p.x = s.x1 + r; else if (m === 2) p.z = s.z0 - r; else p.z = s.z1 + r; }
  });
  nearSlopes(p.x, p.z, s => { if (y < s.y - .3 || slope1(s, p.x, p.z) <= y + .85) return; for (let e = .2; e < 3; e += .2) for (let a = 0; a < 6.28; a += .785) { const X = p.x + Math.cos(a) * e, Z = p.z + Math.sin(a) * e; if (slope1(s, X, Z) <= y + .85) { p.x = X; p.z = Z; hit = true; return; } } }); // the gable of a drawn roof
  if (p.x < -CX || p.z < -CX || p.x > CX || p.z > CX) { // steep hillsides push back
    const [a, b] = slope(p.x, p.z), s = Math.hypot(a, b), lim = r > .8 ? .82 : 1.2; if (s > lim && deckAt(p.x, p.z, y) < -90 && y < land(p.x, p.z) + 1.2) { const k = Math.min(.3, (s - lim) * .4); p.x -= a / s * k; p.z -= b / s * k; hit = true; }
    const A = LO + 46, B = END - 30; if (p.x < A || p.x > B) { p.x = clamp(p.x, A, B); hit = true; } if (p.z < A || p.z > B) { p.z = clamp(p.z, A, B); hit = true; } } return hit;
}
// a street object standing in this circle that gives way at this speed
export function breakAt(x, z, r, v, y = 0) { let b = null; near(x - r, z - r, x + r, z + r, s => { if (b || !s.brk || s.brk.o.dead || v < s.brk.need || s.y0 > y + 1.5 || s.y1 < y) return; const dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1); if (dx * dx + dz * dz < r * r) b = s.brk; }); return b; }
export const smallSolids = () => solids.filter(s => !s.land && !s.hull && s.x1 - s.x0 < 2.8 && s.z1 - s.z0 < 2.8);
// how much steeper to look from a point so that low things (tables, stalls, benches) behind the hero do not hide him
export function overLow(x, y, z, ux, uz, k0, D) {
  let up = 0; near(Math.min(x, x + ux * D), Math.min(z, z + uz * D), Math.max(x, x + ux * D), Math.max(z, z + uz * D), s => {
    if (s.hull || s.vx || s.y1 > y + 1.1 || s.y0 > y) return; let a = 0, b = D; for (const [o, d, p, q] of [[x, ux, s.x0 - .3, s.x1 + .3], [z, uz, s.z0 - .3, s.z1 + .3]]) { if (Math.abs(d) < 1e-6) { if (o < p || o > q) return; continue; } const m = (p - o) / d, n = (q - o) / d; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)); }
    if (a < b && b > .7 && y + k0 * a < s.y1 + .25) up = Math.max(up, Math.min(1.25, (s.y1 + .25 - y) / Math.max(a, .7) - k0)); }); return up;
}
// distance along a ray to the first solid (camera and line of sight)
export function rayHit(ox, oy, oz, dx, dy, dz, max, thick = 0, fine = 0) {
  let best = max; near(Math.min(ox, ox + dx * max), Math.min(oz, oz + dz * max), Math.max(ox, ox + dx * max), Math.max(oz, oz + dz * max), s => {
    if (s.hull || fine && s.vx) return; if (thick && s.x1 - s.x0 < thick && s.z1 - s.z0 < thick) return;
    let t0 = 0, t1 = best; for (const [o, d, a, b] of [[ox, dx, s.x0, s.x1], [oy, dy, s.y0, s.y1], [oz, dz, s.z0, s.z1]]) { if (Math.abs(d) < 1e-6) { if (o < a || o > b) return; } else { let p = (a - o) / d, q = (b - o) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return; } } if (t0 > .05 && t0 < best) best = t0;
  }); if (!inCity(ox + dx * best, oz + dz * best)) for (let t = .6; t < best; t += .6) if (oy + dy * t < land(ox + dx * t, oz + dz * t) + .12) { best = t; break; } return best;
}

export const POI = {}, loot = [], parked = [], lamps = [], canals = [];
export const district = (i, j) => i === 7 && j === 1 ? 'school' : i <= 2 && j <= 2 ? 'park' : i <= 2 && j <= 5 ? 'old' : i <= 5 && j <= 2 ? 'station' : i <= 5 && j <= 5 ? 'neon' : i >= 6 && j >= 6 ? 'port' : i >= 6 ? 'apart' : 'home';
export const DNAME = { neon: 'Неоновый центр', old: 'Квартал Сакура', park: 'Храм Инари', port: 'Порт', school: 'Школа Асахи', station: 'Вокзал Хикари', apart: 'Набережная', home: 'Заречье' };
export const districtAt = (x, z) => district(clamp(Math.round(x / P) + 4, 0, 8), clamp(Math.round(z / P) + 4, 0, 8));
const isCanal = (i, j) => j === 6; // canal replaces the road north of row 6 and runs into the sea
export const RAIL = { z: -120, y: 6.4 }; // elevated line above the road between rows 2 and 3

// Keep hero art sharp. Only the 21 building atlases use a smaller mip chain on memory-constrained devices.
const buildingAtlas = (url, big) => twice(url, u => oneAtlas(u, big));
async function oneAtlas(url, big) {
  if (packs()) try { const im = await createImageBitmap(await (await fetch(url)).blob()), n = Math.min(im.width, (quality.compact ? 512 : 1024) * (big ? 2 : 1)), d = pixels(im, n, n); im.close(); return await packed(d, n, n, { aniso: quality.shared ? 4 : 8 }); } catch { /* the plain way below */ }
  if (quality.compact && typeof createImageBitmap === 'function') {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.statusText);
      const img = await createImageBitmap(await res.blob(), {
        resizeWidth: big ? 1024 : 512, resizeHeight: big ? 1024 : 512, resizeQuality: 'high', imageOrientation: 'flipY'
      });
      const tex = new THREE.Texture(img);
      tex.flipY = false;
      tex.needsUpdate = true;
      return tex;
    } catch { /* Fall back on browsers without WebP bitmap resizing. */ }
  }
  return new THREE.TextureLoader().loadAsync(url);
}
export async function loadKit(base = 'models/b/') {
  const [kit] = await Promise.all([fetch(base + 'kit.json').then(r => r.json()), loadVox(window.VER || ''), loadFar()]); await Promise.all(Object.entries(kit).map(async ([k, o]) => {
    const [buf, t] = await Promise.all([loadPack().then(f => f('b/' + (o.geo || k))), buildingAtlas(base + k + '.webp', o.n2)]); t.anisotropy = quality.shared ? 4 : 8; const v = o.nv, g = o.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, 0, v * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, v * 12, v * 2), 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, v * 20, v * 3), 3, true)); g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(buf, v * 23, v), 1)); g.setAttribute('aI', new THREE.BufferAttribute(new Uint8Array(buf, v * 24, v), 1)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(buf, v * 25, v), 1)); const o1 = v * 26 + (-(v * 26) & 3), o2 = o1 + v * 8; g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(buf, o1, v * 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o2, o.n), 1)); o.t = t; o.list = []; 
  })); return kit;
}
// treasure chests: base and lid are two instanced meshes, the lid swings open when somebody takes the coins
let chestKit = null;
export async function loadChest() { const [j, f, t] = await Promise.all([fetch('models/chest.json').then(r => r.json()), loadPack(), new THREE.TextureLoader().loadAsync('models/chest.webp')]); const buf = f('chest'); t.anisotropy = 4; let o = 0; const geo = n => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, o, n * 3), 3)); o += n * 12; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, o, n * 2), 2)); o += n * 8; g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(buf, o, n * 3), 3)); o += n * 12; for (const a of ['aK', 'aI']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n), 1)); return g; }; chestKit = { g: j.n.map(geo), t, hy: j.hy, hz: j.hz }; }
const CM = new THREE.Matrix4(), CL = new THREE.Matrix4();
export function drawChests(w, cam, dt, open) { const c = w.chest; let n = 0; for (const l of c.list) { l.o += ((open(l) ? 1 : 0) - l.o) * Math.min(1, dt * 7); const dx = l.x - cam.x, dz = l.z - cam.z, d2 = dx * dx + dz * dz; if (d2 > 3600 || n >= c.max || d2 > 80 && (!sees(dx, dz, 1.2) || w.hidden?.(dx, dz, 1.2, l.y, 1.6))) continue; CM.makeRotationY(l.r).setPosition(l.x, l.y, l.z); c.m[0].setMatrixAt(n, CM); CL.makeRotationX(-1.75 * l.o).setPosition(0, chestKit.hy, chestKit.hz); c.m[1].setMatrixAt(n++, CM.multiply(CL)); } for (const m of c.m) { m.count = n; m.instanceMatrix.needsUpdate = true; } }
// shops move into real houses of the town: the nearest fitting front to a wanted spot
function townShops(kit, light, grove) {
  const used = [], F = ['cafeA', 'terrace', 'brickA', 'old4', 'mid1', 'mid3']; for (const [t, n, x, z, who] of [['food', '24/7 у вокзала', -40, -170, 'ped3'], ['cafe', 'Кофейня «Луна»', 60, -20, 'ped1'], ['arms', 'Оружие Старого города', -200, 60, 'ped5'], ['pharm', 'Аптека на набережной', 250, 70, 'ped4'], ['food', 'Продукты «Мидори»', -240, -20, 'ped2'], ['pharm', 'Ночная аптека', -70, 30, 'ped6'], ['arms', 'Лунная сталь', 90, 60, 'ped7'], ['cafe', 'Чайная «Канал»', -210, 90, 'ped0'], ['garage', 'Автосервис Рин', 250, -60, 'ped3'], ['food', 'Лавка в Заречье', -240, 220, 'ped2'], ['garage', 'Гараж 88', 60, 190, 'ped5'], ['cafe', 'Кафе «Порт»', 170, 190, 'ped1'], ['inn', 'Отель «Хикари»', 40, -170, 'ped6']]) {
    let b = null, bd = 1e9; for (const k of F) for (const o of kit[k].list) { if (Math.abs(o.x) > HALF || Math.abs(o.z) > HALF) continue; const d = Math.hypot(o.x - x, o.z - z) + (t === 'garage' && k !== 'brickA' ? 25 : 0) + (t === 'cafe' && k !== 'cafeA' ? 30 : 0) + (k[0] === 'm' || k === 'old4' ? 40 : 0); if (d < bd && !used.includes(o)) { bd = d; b = o; b.k = k; } }
    if (!b) continue; used.push(b); const q = kit[b.k], s = Math.round(Math.sin(b.r)), c = Math.round(Math.cos(b.r)), e = q.fd / 2; grove.list = grove.list.filter(o => { const dx = o.x - b.x, dz = o.z - b.z, f = dx * s + dz * c, l = Math.abs(dx * c - dz * s); if (f < 0 || f > e + 9 || l > 6.5) return true; near(o.x, o.z, o.x, o.z, k => { if (k.x1 - k.x0 < 1.6 && Math.abs(k.y1 - k.y0 - 6) < .01) { k.y1 = -9; k.y0 = -10; } /* the trunk only, not the pillar next to it */ }); return false; }); /* nothing grows in front of a shop */ const px = b.x + s * (e + 2.4), pz = b.z + c * (e + 2.4); SHOPS.push({ id: SHOPS.length, t, n, who, x: px, z: pz, y: .15, r: b.r, kx: b.x + s * (e + 1.1) + c * 2.3, kz: b.z + c * (e + 1.1) - s * 2.3, ky: .15, sign: [b.x + s * (e + .42), 3.55, b.z + c * (e + .42), c, s], sw: Math.min(5.4, q.fw * .55) }); SITES.push({ n, x: px, z: pz, ic: pic(t), c: TRADE[t][1], k: 'shop' }); light(b.x + s * (e + 1.4), 3.1, b.z + c * (e + 1.4), [1, .8, .5], 1.8, 6, .4); }
}
export function buildWorld(scene, renderer, kit, onStep) {
  LIVE = false; shape(); SHOPS.length = SITES.length = 0;
  const signTex = signTexture(renderer); // also fills SIGN, which the block builders use
  const R = rng(20261), G = new THREE.Group(), wm = worldMaterial(), wc = worldMaterial(1), lm = lineMaterial(), leaf = greenTexture(renderer), fm = foliageMaterial(leaf), grove = new Grove(leaf), signs = { p: [], n: [], u: [], c: [], i: [] }, chunks = [], wires = [];
  // boxes on the walls and roofs, and what sticks out of the houses at the height of a person: [x, z, width, depth, top, bottom]
  const BOXED = { acA: [.12, .22, 1.1, .5, 1.1, -.28], acB: [.12, .22, 1.16, .5, 1.68, -.28], acC: [.12, .22, 1.94, .5, 1.1, -.28], pipes: [.9, .24, 2.17, .5, 3.6], ventA: [0, 0, .8, .8, 1], chimA: [0, 0, .7, .7, 1.4] };
  const JUT = {"old1":[[-4.04,5.2,0.72,0.8,0.55],[4.16,5.28,0.8,0.8,0.75]],"old2":[[-4.8,5.44,0.8,0.8,0.55],[4.88,5.52,0.8,0.8,0.75]],"old3":[[-3.52,5.2,0.8,0.8,0.55],[3.68,5.28,0.8,0.8,0.75]],"old4":[[-5.52,5.44,0.8,0.8,0.55],[5.68,5.52,0.8,0.8,0.75]],"old5":[[-4.04,5.2,0.72,0.8,0.55],[4.16,5.28,0.8,0.8,0.75]],"old6":[[-4.52,5.44,0.72,0.8,0.55],[4.64,5.52,0.8,0.8,0.75]],"mid4":[[-4.88,6.52,1.76,0.56,2.1]],"tall1":[[-5.92,7.04,1.76,0.64,2.1]],"dzA":[[-2.16,6.68,1.6,0.56,0.95],[1.84,6.6,2.08,0.4,2.1]],"dzB":[[-2.92,-4.6,2.8,0.4,2.1]],"dzC":[[1.76,4.68,1.44,0.72,0.94]],"cafeA":[[-3.64,4.64,0.88,0.64,1.57]],"terrace":[[4.88,5.68,1.28,2.08,2.1]],"towerA":[[-2.2,4.8,1.68,0.8,1.0]],"hsL":[[6.08,-0.28,0.32,4.24,2.1]]};
  const props = new Props(), turned = (x, z, y, r, [u, v, w, d, h, y0 = 0]) => { const c = Math.cos(r), n = Math.sin(r), q = Math.abs(c), e = Math.abs(n); return solid(x + u * c + v * n, z - u * n + v * c, w * q + d * e, w * e + d * q, h - y0, y + y0); },
    prop = (k, x, z, r = 0, y = .15, s = 1) => { props.add(k, x, y, z, r, s); if (BOXED[k]) turned(x, z, y, r, BOXED[k]); }; addHouses(kit); for (const k in STAIRS) { const s = STAIRS[k]; kit['s_' + k] = { fw: 1, fd: 1, w: 12, d: 12, h: 15, g: s.g, far: s.far, t: kit.brickA.t, list: [], pal: 1 }; }
  const glow = new GlowBatch(11000); let g, lv;
  const C = { red: hex(0xc23a2c), wood: hex(0x7a4d30), dark: hex(0x3c3034), white: hex(0xf2ead8), steel: hex(0x6c7078), cream: hex(0xe8d5a8), post: hex(0xd2622e), green: [hex(0x42672f), hex(0x9dab52)], deep: [hex(0x2f5236), hex(0x73904a)], pink: [hex(0xf48cb8), hex(0xffd6e6)], maple: [hex(0xe8602c), hex(0xffc04c)], bloom: [hex(0xf04038), hex(0xffe8e0)], bloom2: [hex(0xffa030), hex(0xfff0a0)] };
  const FN = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // face index to outward normal

  const light = (x, y, z, c, size = 2.6, pool = 6, streak = .9) => { glow.add(x, y, z, c[0], c[1], c[2], size, 0); if (pool) glow.add(x, .19, z, c[0], c[1], c[2], pool, 1); if (streak) glow.add(x, .05, z, c[0], c[1], c[2], streak, 2, y); lamps.push({ x, y, z, c, r: pool || 5 }); };
  const signQuad = (cx0, y, cz, w, h, nx, nz, s, k = R() < .1 ? .02 : 1, ph = R()) => { const rx = nz, rz = -nx, b = signs.p.length / 3; for (const [e, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { signs.p.push(cx0 + rx * e * w / 2, y + t * h, cz + rz * e * w / 2); signs.n.push(nx, 0, nz); signs.u.push(e < 0 ? s.uv[0] : s.uv[2], t ? s.uv[3] : s.uv[1]); signs.c.push(k, ph, 0); } signs.i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  // sign that sticks out of a wall and reads from both street directions
  const bladeSign = (x, y, z, f, w, h, s) => { const [nx, nz] = FN[f], ox = x + nx * (w / 2 + .25), oz = z + nz * (w / 2 + .25), k = R() < .12 ? .02 : 1; const tx = nz, tz = -nx; g.box(ox, y, oz, nx ? w + .06 : .3, h + .06, nx ? .3 : w + .06, { c: C.dark }); signQuad(ox + tx * .17, y + .03, oz + tz * .17, w, h, tx, tz, s, k); signQuad(ox - tx * .17, y + .03, oz - tz * .17, w, h, -tx, -tz, s, k); light(ox, y + h * .5, oz, mul(s.c, .8), h * .75, 0, w * .9); glow.add(ox, .2, oz, s.c[0] * .8, s.c[1] * .8, s.c[2] * .8, 5, 1); };
  const wallSign = (x, y, z, f, w, h, s) => { const [nx, nz] = FN[f]; g.box(x + nx * .12, y, z + nz * .12, nx ? .24 : w + .1, h + .1, nx ? w + .1 : .24, { c: C.dark }); signQuad(x + nx * .27, y + .05, z + nz * .27, w, h, nx, nz, s); light(x + nx * .8, y + h / 2, z + nz * .8, mul(s.c, .55), Math.max(w, h) * .62, 0, w * .4); };
  const lantern = (x, y, z, r = .32, c = C.red) => { g.ball(x, y, z, r, { c, k: 3, sy: 1.25 }); g.cyl(x, y + r * 1.15, z, r * .5, .08, { c: C.dark, seg: 6 }); g.cyl(x, y - r * 1.3, z, r * .5, .08, { c: C.dark, seg: 6 }); light(x, y, z, [1, .42, .2], r * 6, 3.4, .35); };
  const tree = (x, z, s = 1, kind = 'green', y = .15, sp) => {
    grove.add(R, x, y, z, s * 1.28, kind, sp); { const w = (sp === 11 ? 1.5 : .55) * s; solid(x, z, w, w, 6); } const n = kind === 'pink' ? 5 : 2; for (let k = 0; k < n; k++) { const a = R() * TAU, d = R() * 2.6 * s; lv.flat(R, x + Math.cos(a) * d, y + .045 + k * .004, z + Math.sin(a) * d, .8 + R() * .7, kind === 'pink' ? TL.petals : TL.fallen, kind === 'pink' ? [1, .92, .96] : kind === 'maple' ? [1, .55, .25] : [.60, .60, .30]); }
    for (let k = 0; k < 4; k++) { const a = R() * TAU; lv.tuft(R, x + Math.cos(a) * .5 * s, y, z + Math.sin(a) * .5 * s, .7, .34 + R() * .16, TL.grass, C.green[1]); }
  };
  const bushes = [], bush = (x, z, s = 1, kind = 'deep', y = .15) => { bushes.push([x, z, s, y]); lv.clump(R, x, y + .42 * s, z, .85 * s, .58 * s, .85 * s, 20, .46 * s, C[kind][0], C[kind][1]); if (R() < .6) lv.clump(R, x, y + .5 * s, z, .92 * s, .62 * s, .92 * s, 8, .24 * s, [1, .55, .75], [1, .8, .9], TL.bloom); };
  const shade = [], ring = (x, z, w, d, y, r = 1.7) => { const a = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (k, o) => [x + a[k][0] * (w / 2 + o), y, z + a[k][1] * (d / 2 + o)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = [[P(i, -.2), 1], [P(j, -.2), 1], [P(j, r), 0], [P(i, r), 0]]; for (const k of [0, 2, 1, 0, 3, 2]) shade.push(...q[k][0], q[k][1]); } };
  const DT = [[1, .98, .96], [.82, .95, 1.04], [1.06, .86, .78], [.88, 1, .84], [1.08, .95, .72], [.94, .90, 1]], HT = [[1.20, 1.12, 1.00], [1.26, 1.10, .92], [1.08, 1.13, 1.14], [1.24, 1.04, .94], [1.14, 1.16, 1.02], [1.22, 1.16, 1.10]], E2 = rng(515); const TI = [[1, .98, .94], [1.06, .98, .88], [.97, .97, .97], [1.06, .95, .88], [1.02, 1, .90]];
  // every shop on the ground floor gets a name of its own over the door
  const shopNames = (q, x, y, z, f, n) => { const [nx, nz] = FN[f], H0 = [0, 2, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 18, 19, 20]; let h = Math.abs(Math.round(x * 5 + z * 11)); for (let i = 0; i < n; i++) { const o = -q.fw / 2 + q.fw * (i + .5) / n, w = Math.min(q.fw / n - .75, 2.9), X = x + nz * o + nx * (q.fd / 2 + .06), Z = z - nx * o + nz * (q.fd / 2 + .06); h = h * 31 + 1717 & 65535; g.box(X + nx * .12, y + 3.0, Z + nz * .12, nx ? .24 : w + .1, .80, nx ? w + .1 : .24, { c: C.dark }); signQuad(X + nx * .27, y + 3.05, Z + nz * .27, w, .70, nx, nz, SIGN.h[H0[(h >> 4) % H0.length]], 1, (h % 97) / 97); } };
  // things on the flat roofs: somewhere to climb, hide and jump from
  const RSOL = { tankW: [2.8, 2.6, 3.05], stairH: [2.8, 2.4, 2.68], billB: [6.4, .4, 4.3], mastA: [.7, .7, 2.6], dishB: [.8, .8, 1.3], ringA: [.7, .7, 1], combA: [.4, .4, 1], drumR: [.7, .7, 1.2] }, RCH = { tankW: .5, stairH: .75, billB: .62, mastA: .45, dishB: .55, ringA: .35, combA: .45, drumR: .4 };
  const roofSet = (k, x, z, f, y) => { const T = ROOFS[k]; if (!T) return; const q = rng(Math.abs(Math.round(x * 7 + z * 13)) + 31), r = [0, Math.PI / 2, Math.PI, -Math.PI / 2][f], c = Math.round(Math.cos(r)), n = Math.round(Math.sin(r)), Y = y + T.h; for (const [m, a, b] of T.at) { if (q() > RCH[m]) continue; const X = x + a * c + b * n, Z = z - a * n + b * c, [w, d, h] = RSOL[m]; props.add(m, X, Y, Z, r + (m === 'dishB' ? (q() - .5) * 1.2 : 0), 1); solid(X, Z, f % 2 ? d : w, f % 2 ? w : d, h, Y); if (m === 'tankW') solid(X, Z, 1.25, 1.25, 5.3, Y); else if (m === 'mastA') light(X, Y + 5, Z, [1, .15, .1], 1.6, 0, 0); else if (m === 'stairH') light(X - .35 * c + 1.4 * n, Y + 2.3, Z + .35 * n + 1.4 * c, [1, .78, .46], 1.6, 4, .2); else if (m === 'billB') { const [nx, nz] = FN[f], i = q() * SIGN.h.length | 0; for (const e of [0, 1]) signQuad(X + nx * .15, Y + 2.76 - e * 1.5, Z + nz * .15, 6.0, 1.45, nx, nz, SIGN.h[(i + e * 7) % SIGN.h.length], 1, q()); for (const e of [-2.2, 2.2]) light(X + e * c + n, Y + 4.2, Z - e * n + c, [1, .9, .7], 1.8, 0, 0); } } };
  const put = (k, x, z, f, o = {}) => { const q = kit[k], side = f % 2, w = side ? q.fd : q.fw, d = side ? q.fw : q.fd, y = o.y ?? .15; q.list.push({ x, y, z, wall: !o.soft && !o.rot && /^(mid|tall|med)\d/.test(k) ? [w,d] : null, r: [0, Math.PI / 2, Math.PI, -Math.PI / 2][f] + (o.rot || 0), c: o.c || (e => k[0] === 'd' && k[1] === 'z' ? DT[Math.abs(Math.round(x * 3 + z * 5)) % DT.length] : e)(R.pick(k.startsWith('hs') ? HT : TI)) }); if (!o.soft) { const sd = solid(x, z, w, d, q.h, y - .1); if (hasVox(k)) sd.vx = 1; sd.rf = { q, x, y, z, r: [0, Math.PI / 2, Math.PI, -Math.PI / 2][f] + (o.rot || 0) }; } if (!o.soft) for (const b of JUT[k] || []) turned(x, z, y, [0, Math.PI / 2, Math.PI, -Math.PI / 2][f] + (o.rot || 0), b).vx = hasVox(k) ? 1 : 0; if (!o.soft && !o.rot) roofSet(k, x, z, f, y); if (!o.soft && STAIRS[k] && !STAIRS[k].only) kit['s_' + k].list.push({ x, y, z, wall: null, r: [0, Math.PI / 2, Math.PI, -Math.PI / 2][f] + (o.rot || 0), c: [1, 1, 1] }); if (k === 'dzC') for (const e of [0, 2]) { const [nx, nz] = FN[(f + e) % 4], h = Math.abs(Math.round(x * 5 + z * 11)) + e * 3, d = e ? 3.55 : 5.05; signQuad(x + nx * d, y + 3.02, z + nz * d, 5.2, .82, nx, nz, SIGN.h[h % SIGN.h.length], 1, .4); } if (!o.soft && !o.rot && /^(mid|tall)\d/.test(k)) shopNames(q, x, y, z, f, k === 'mid3' || k[0] === 't' ? 4 : 3); ring(x, z, w, d, y + .025); for (let e = 0; e < (o.soft ? 0 : 9); e++) { const v = E2() < .5, s = E2() < .5 ? 1 : -1, a = (E2() - .5) * .92, px = x + (v ? s * (w / 2 + .16) : a * w), pz = z + (v ? a * d : s * (d / 2 + .16)); if (inCanal(px, pz)) continue; lv.tuft(E2, px, y, pz, .34 + E2() * .4, .14 + E2() * .22, TL.grass, E2() < .5 ? C.green[1] : C.deep[1]); if (e < 2) lv.flat(E2, px, y + .035, pz, .55, TL.fallen, [.62, .56, .32]); } if (!o.soft) for (const s of [-1, 1]) if (E2() < .30) { const v = E2() < .5, t = E2() < .5 ? 1 : -1, px = x + (v ? s * (w / 2 + .42) : t * (w / 2 - .7)), pz = z + (v ? t * (d / 2 - .7) : s * (d / 2 + .42)); if (inCanal(px, pz)) continue; const k = ['potsA', 'barrelB', 'crateB', 'potTreeA', 'potsA', 'barrelA'][E2() * 6 | 0]; prop(k, px, pz, E2() * 6, y); if (k[0] !== 'p') solid(px, pz, .7, .7, 1, y - .1); } /* things stand at the corners */ return { ...q, w, d }; };
  // yard side: doors, air conditioners, pipes, cameras
  const backside = (q, x, z, f) => { const [nx, nz] = FN[(f + 2) % 4], X = x + nx * (q.fd / 2 + .02), Z = z + nz * (q.fd / 2 + .02), r = Math.atan2(nx, nz), at = (k, o, y) => prop(k, X + nz * o, Z - nx * o, r, y), w = q.fw; const old = zone === 'old'; at('door' + R.int(old ? 0 : 1, old ? 3 : 5), -w * .22, .15); if (R() < .5) at('pipes', w * .16, .15); else if (!old) at(R.pick(['acB', 'acC']), w * .2, .9); if (!old) for (let y = 4.4; y < Math.min(q.h - 3, 14); y += 3.2) for (const o of [-.3, .05, .32]) if (R() < .42) at(R.pick(['acA', 'acA', 'acB', 'acC']), w * o, y); if (R() < .45) at('cctv', w * .42, 3.3); };
  const dress = (k, x, z, f, neon) => { const q = kit[k]; if (q.pal) { const [nx, nz] = FN[f], X = x + nx * (q.fd / 2 + 1), Z = z + nz * (q.fd / 2 + 1); light(X, 2.6, Z, [1, .72, .42], 1.4, 5.5, .5); if (k === 'brickA') for (const o of [-3.9, 3.9]) light(X + nz * o, 2.2, Z - nx * o, [1, .74, .42], 2.2, 5, .6); return; } backside(q, x, z, f); const [nx, nz] = FN[f], X = x + nx * q.fd / 2, Z = z + nz * q.fd / 2, w = q.fw, top = q.h - 3.5; const at = o => [X + nz * o * w, Z - nx * o * w]; light(X + nx * 1.4, 2.4, Z + nz * 1.4, [1, .72, .42], 1.4, 5.5, .5); if (!neon) return; for (const o of top > 14 ? [-.45, 0, .45] : [-.45, .45]) if (R() < neon) { const h = Math.min(top - 4.6, 3.6 + R() * 3.4), [a, b] = at(o); if (h > 2.4) bladeSign(a, 4.5 + R(), b, f, h / 4, h, R.pick(SIGN.v)); if (top > 17 && R() < .6) bladeSign(a, 13.5, b, f, 1.35, 5.4, R.pick(SIGN.v)); } if (R() < neon * .7) { const [a, b] = at(0), l = Math.min(w * .62, 7); wallSign(a, 4.35, b, f, l, l / 4, R.pick(SIGN.h)); } if (top > 14 && R() < neon * .5) { const [a, b] = at(.05), l = Math.min(w * .8, 10); wallSign(a, top - l / 2, b, f, l, l / 2, R.pick(SIGN.b)); } };
  const flowers = (x, z, y = .15, n = 5) => { for (let k = 0; k < n; k++) { const a = R() * TAU, d = R() * .75; lv.tuft(R, x + Math.cos(a) * d, y, z + Math.sin(a) * d, .62, .42 + R() * .14, TL.flower); lv.tuft(R, x + Math.cos(a + 2) * d, y, z + Math.sin(a + 2) * d, .7, .34, TL.grass, C.green[1]); } };
  let zone = 'neon'; const lamp = (x, z, f) => { const [nx, nz] = FN[f], old = zone === 'old' || zone === 'park' || zone === 'home'; if (old) { prop('lampB', x, z, Math.atan2(-nz, nx)); const a = x + nx * .93, b = z + nz * .93; light(a, 2.95, b, [1, .76, .42], 2.4, 7.5, .7); light(x, 3.25, z, [1, .76, .42], 1.5, 0, 0); } else { prop('lampA', x, z, (x * 3 + z) % 6); light(x, 3.5, z, [1, .80, .48], 3.0, 8.5, .8); } solid(x, z, .5, .5, 4); };
  // A cloth panel, with UVs fixed to its top rail on either side.
  const cloth = (x,z,f,y,w,h,col,kind) => {
    const [nx,nz]=FN[f], rows=kind===8?6:3;
    const point=([u,v])=>{
      const d=.027*Math.sin(12*u+v), o=(u-.5)*w;
      const hem=kind===7?-.045:.14;
      return [x+nx*d+nz*o,y-h*(1-v)+hem*Math.sin(Math.PI*u)*(1-v)**4,z+nz*d-nx*o];
    };
    for(let i=0;i<5;i++) for(let j=0;j<rows;j++){
      const uv=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b])=>[a/5,b/rows]);
      g.quad(...uv.map(point),[nx,0,nz],uv,col,L.plain,kind);
      if(kind!==7)g.quad(...uv.reverse().map(point),[-nx,0,-nz],uv,col,L.plain,kind);
    }
  };
  const banner = (x,z,f,col) => {
    const [nx,nz]=FN[f];
    g.box(x+nx*.52,4.9,z+nz*.52,nx?1.25:.065,.075,nz?1.25:.065,{c:C.dark,ink:false});
    g.box(x+nx*1.13,4.87,z+nz*1.13,.13,.135,.13,{c:hex(0xf6bb52)});
    cloth(x+nx*.63,z+nz*.63,(f+1)%4,4.92,.84,2.38,col,8);
  };
  const pole = (x, z) => { const c = hex(0x9a6a44); g.cyl(x, 0, z, .17, 9, { l: L.wood, c, seg: 7, r2: .13 }); g.box(x, 8.2, z, 2.4, .14, .14, { c }); g.box(x, 7.5, z, 1.8, .12, .12, { c }); g.cyl(x + .5, 6.1, z + .1, .33, 1, { l: L.wood, c: hex(0xb08458), seg: 8 }); g.cyl(x - .45, 6.3, z + .1, .28, .8, { l: L.wood, c: hex(0xa87c50), seg: 8 }); solid(x, z, .4, .4, 9); };
  const wire = (x0, y0, z0, x1, y1, z1, sag = 1) => { for (let i = 0; i < 6; i++) { const f = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t]; wires.push(...f(i / 6), ...f((i + 1) / 6)); } };
  const vending = (x, z, f) => { const [nx, nz] = FN[f], c = R.pick([hex(0xd83a3a), hex(0x3a78d8), hex(0xe8e4dc), hex(0x2aa87a)]); g.box(x, .15, z, nx ? .8 : 1.1, 1.95, nx ? 1.1 : .8, { c }); const X = x + nx * .42, Z = z + nz * .42; g.box(X, .95, Z, nx ? .05 : .92, 1, nx ? .92 : .05, { c: hex(0xdff4ff), k: 3, ink: false }); for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) { const o = (b - 2) * .17; g.box(X + nx * .03 + (nx ? 0 : o), 1.05 + a * .3, Z + nz * .03 + (nz ? 0 : o), .1, .19, .1, { c: R.pick([hex(0xe84a3a), hex(0xf0b030), hex(0x3a9a5a), hex(0x3a68c8), hex(0xf4f0e4)]), k: 3, ink: false }); } light(X + nx * .5, 1.4, Z + nz * .5, [.6, .85, 1], 2.2, 3, .5); solid(x, z, nx ? .8 : 1.1, nx ? 1.1 : .8, 2.1); loot.push({ x: X + nx * .7, z: Z + nz * .7, y: .15, k: 'vend' }); };
  const crate = (x, z, y = .15) => { g.box(x, y, z, .95, .8, .95, { l: L.wood, us: 2, c: hex(0xe0b884) }); solid(x, z, .95, .95, .8, y); loot.push({ x, z, y: y + .8, k: 'crate', px: x, pz: z }); };
  const bin = (x, z) => { prop('binA', x, z, R() * 6); solid(x, z, .6, .6, 1); loot.push({ x, z, y: 1.05, k: 'bin' }); };
  const bench = (x, z, ax) => { prop('benchA', x, z, (ax ? Math.PI / 2 : 0) + (R() < .5 ? Math.PI : 0)); solid(x, z, ax ? .7 : 1.8, ax ? 1.8 : .7, .6); };
  // thick old posts with iron caps; the rope hangs in an arc and is twisted from two strands
  const rope = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(d / 4.2)), ux = (x1 - x0) / d, uz = (z1 - z0) / d, A = hex(0xdcc290), B = hex(0xcbab76); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, c = [[1.72, 1.0, .66], [1.58, .90, .60], [1.80, 1.08, .72]][i % 3]; g.box(x, .1, z, .38, 1.28, .38, { l: L.wood, us: 1.5, c }); g.box(x, 1.38, z, .44, .07, .44, { l: L.wood, us: 1, c }); g.box(x, .98, z, .42, .07, .42, { c: hex(0x4a3a34), ink: false }); if (i < n) { const l = d / n, K = 12, P = k => { const u = k / K; return [x + ux * (.19 + (l - .38) * u), 1.04 - .30 * 4 * u * (1 - u), z + uz * (.19 + (l - .38) * u)]; }; for (let k = 0; k < K; k++) { g.beam(P(k), P(k + 1), .085, k % 2 ? A : B); } } } };
  const roofBits = (x, y, z, w, d, tall) => { if (w < 6) return; if (R() < .6) { const a = x + (R() - .5) * w * .5, b = z + (R() - .5) * d * .5; for (const [e, f] of [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]]) g.box(a + e, y, b + f, .12, 1.1, .12, { c: C.dark, ink: false }); g.cyl(a, y + 1.1, b, 1.25, 2, { l: L.wood, c: hex(0xc89868), seg: 10 }); g.cyl(a, y + 3.1, b, 1.4, .8, { r2: .05, c: hex(0x7a4a34), seg: 10 }); solid(a, b, 2.3, 2.3, 2.8, y + 1.1); } for (let i = 0; i < 3; i++) if (R() < .7) { const a = [x + (R() - .5) * w * .7, y, z + (R() - .5) * d * .7, 1.2 + R(), .9 + R() * .6, 1 + R()]; g.box(...a, { l: L.metal, c: hex(0xb8c0c4), us: 2 }); solid(a[0], a[2], a[3], a[5], a[4], y); } if (w > 7) { prop(['ventA', 'dishA', 'chimA'][(x * 7 + z | 0) % 3 & 3] || 'ventA', x - w * .3, z + d * .28, 0, y); prop('dishA', x + w * .34, z - d * .3, 1, y); } if (tall && R() < .5) { g.cyl(x, y, z, .06, 6, { c: C.red, seg: 5 }); light(x, y + 6, z, [1, .15, .1], 2, 0, 0); } };
  const awning = (x, y, z, f, w, col) => { const [nx, nz] = FN[f], n = Math.round(w / .8); for (let i = 0; i < n; i++) { const o = (i + .5) / n * w - w / 2, a = o - w / n / 2, b = o + w / n / 2, rx = nz, rz = -nx, q = (e, out, yy) => [x + rx * e + nx * out, yy, z + rz * e + nz * out]; const c = i % 2 ? C.white : col; g.quad(q(a, 1.3, y - .45), q(b, 1.3, y - .45), q(b, 0, y), q(a, 0, y), [nx * .5, .86, nz * .5], [[0, 0], [1, 0], [1, 1], [0, 1]], c, L.plain); g.quad(q(a, 1.3, y - .72), q(b, 1.3, y - .72), q(b, 1.3, y - .45), q(a, 1.3, y - .45), [nx, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]], c, L.plain); } };

  const FAC = ['beige', 'apart', 'brick', 'glass', 'teal'], TINT = [hex(0xffffff), hex(0xffeccc), hex(0xe8e4ff), hex(0xffdccc), hex(0xdcf4f4), hex(0xfff4c4)];
  // city building with a shop floor. front = list of faces that look at a street
  const tower = (x, z, w, d, fl, front, neon) => {
    const st = fl > 9 ? R.pick(['glass', 'beige', 'teal', 'apart']) : R.pick(FAC), c = R.pick(TINT), gh = 4, h = fl * 3.2, uo = [R.int(0, 90) / 4 * 4 / 4, R.int(0, 40)], sh = R.pick([L.shopA, L.shopB, L.shopC, L.shopD]);
    g.box(x, .15, z, w, gh, d, { l: L.concrete, c: mul(c, .8), us: 6, faces: 15 }); front.forEach(f => { const [nx, nz] = FN[f], len = nx ? d : w; const hw = len / 2 - .1, X = x + nx * (w / 2 + .04), Z = z + nz * (d / 2 + .04), rx = nz, rz = -nx, u = Math.max(1, Math.round(len / 4)) / 2, o = R.int(0, 1) / 2; g.quad([X - rx * hw, .15, Z - rz * hw], [X + rx * hw, .15, Z + rz * hw], [X + rx * hw, gh + .1, Z + rz * hw], [X - rx * hw, gh + .1, Z - rz * hw], [nx, 0, nz], [[o, 0], [o + u, 0], [o + u, 1], [o, 1]], W, sh, 4); if (R() < .45) awning(x + nx * w / 2, 3.35, z + nz * d / 2, f, Math.min(len, 6), R.pick([C.red, hex(0x2c5a8c), hex(0x2f7a50)])); if (R() < .8) glow.add(X + nx * 2.2, .2, Z + nz * 2.2, 1, .75, .45, 5.5, 1); });
    g.box(x, gh + .15, z, w + .5, .35, d + .5, { c: mul(c, .7) }); g.box(x, gh + .5, z, w, h, d, { l: L[st], k: 1, c, win: 1, uo, faces: 15 }); const ty = gh + .5 + h; g.box(x, ty, z, w + .6, .7, d + .6, { l: L.concrete, c: mul(c, .85), us: 6 }); roofBits(x, ty + .7, z, w, d, fl > 9);
    if (st === 'apart' || st === 'beige') front.forEach(f => { const [nx, nz] = FN[f]; if (R() < .7) for (let i = 1; i < fl; i++) { const ln = (nx ? d : w) * .86; g.box(x + nx * (w / 2 + .45), gh + .3 + i * 3.2, z + nz * (d / 2 + .45), nx ? .9 : ln, .16, nx ? ln : .9, { c: mul(c, .75) }); g.box(x + nx * (w / 2 + .86), gh + .46 + i * 3.2, z + nz * (d / 2 + .86), nx ? .07 : ln, .85, nx ? ln : .07, { c: mul(c, .95), ink: i % 2 === 0 }); } });
    for (let i = 0; i < 3; i++) if (R() < .5) { const f = R.int(0, 3), [nx, nz] = FN[f], o = (R() - .5) * (nx ? d : w) * .8; g.box(x + nx * (w / 2 + .15) + nz * o, gh, z + nz * (d / 2 + .15) - nx * o, .22, h * (.5 + R() * .5), .22, { c: R.pick([hex(0x5a7a80), hex(0x8a6a50), hex(0x70747a)]) }); }
    if (neon) front.forEach(f => { const [nx, nz] = FN[f], len = nx ? d : w, X = x + nx * w / 2, Z = z + nz * d / 2; const k = len > 13 ? 2 : 1; for (let i = 0; i < k + 1; i++) if (R() < neon) { const o = (k === 1 ? [-.44, .44] : [-.46, 0, .46])[i] * len; if (o === undefined) continue; const sh2 = 4 + R() * Math.min(5, h * .4); bladeSign(X + nz * o, gh + .9 + R() * 2, Z - nx * o, f, sh2 / 4, sh2, R.pick(SIGN.v)); if (h > 18 && R() < .5) bladeSign(X + nz * o, gh + 12, Z - nx * o, f, 1.3, 5.2, R.pick(SIGN.v)); } if (R() < neon) wallSign(X, gh + .55, Z, f, Math.min(len * .7, 7), Math.min(len * .7, 7) / 4, R.pick(SIGN.h)); if (h > 14 && R() < neon * .55) wallSign(X, ty - 6.5, Z, f, Math.min(len * .8, 11), Math.min(len * .8, 11) / 2, R.pick(SIGN.b)); });
    solid(x, z, w, d, ty + 1);
  };
  const oldHouse = (x, z, w, d, fl, front) => {
    const st = R.pick(['old', 'old', 'woodwin', 'beige']), c = R.pick([hex(0xffffff), hex(0xf8e4c0), hex(0xf0d8c0), hex(0xe8dcc8)]), f = front[0], [nx, nz] = FN[f], h = fl * 3.2, uo = [R.int(0, 60), R.int(0, 20)];
    g.box(x, .15, z, w, .5, d, { l: L.stone, us: 3 }); let y = .65; const gw = R.pick([[L.wood, 0xf0c89c], [L.plain, 0xffe4a8], [L.plain, 0xc8ecd8], [L.plain, 0xffb088], [L.wood, 0xf0d8b8], [L.plain, 0xffeec8], [L.plain, 0x9cdcc8]]); g.box(x, y, z, w, 3.2, d, { l: gw[0], c: hex(gw[1]), us: 4, faces: 15 }); for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(x + s * w / 2, y, z + t * d / 2, .3, 3.2, .3, { l: L.wood, c: hex(0x9a6844) });
    front.forEach(q => { const [a, b] = FN[q], len = a ? d : w; const X = x + a * (w / 2 + .05), Z = z + b * (d / 2 + .05), n = Math.floor(len / 2.6); for (let i = 0; i < n; i++) { const o = (i + .5 - n / 2) * 2.5; const open = R() < .6; g.box(X + b * o, .85, Z - a * o, a ? .08 : 2, 2.3, a ? 2 : .08, { l: open ? L.old : L.wood, k: open ? 1 : 0, win: open ? 1 : 0, c: open ? W : hex(0xa87850), uo: [R.int(0, 9) / 4, R.int(0, 9) / 4] }); } if (R() < .75) for (const s of [-1, 1]) lantern(X + a * .7 + b * s * len * .34, 2.95, Z + b * .7 - a * s * len * .34, .3, R.pick([C.red, C.red, hex(0xf0e0b8)])); });
    y += 3.2; const step = .5; g.box(x + nx * .5, y, z + nz * .5, w + (nx ? 1.4 : .8), .22, d + (nz ? 1.4 : .8), { l: L.tile, us: 3, c: hex(0xe08860) });
    let cw = w, cd = d; for (let i = 1; i < fl; i++) { g.box(x, y, z, cw, 3.2, cd, { l: L[st], k: 1, c, win: 1, uo: [uo[0], uo[1] + i / 4], faces: 15 }); y += 3.2; if (i < fl - 1 || R() < .4) g.box(x, y - .1, z, cw + 1, .2, cd + 1, { l: L.wood, c: hex(0x9a6a48) }); if (R() < .3) { cw -= step; cd -= step; } if (R() < .4) { const a = R() < .5 ? 1 : -1; g.box(x + nx * (cw / 2 + .5) + nz * a * cw * .2, y - 2.2, z + nz * (cd / 2 + .5) - nx * a * cd * .2, nx ? 1 : 2.4, .14, nx ? 2.4 : 1, { l: L.wood }); g.box(x + nx * (cw / 2 + .95) + nz * a * cw * .2, y - 2.1, z + nz * (cd / 2 + .95) - nx * a * cd * .2, nx ? .08 : 2.4, .8, nx ? 2.4 : .08, { l: L.wood, us: 2 }); } }
    if (R() < .72) g.roof(x, y, z, cw, cd, 2.2 + R() * 1.2, { ax: cw > cd ? 0 : 1, c: R.pick([hex(0x5c80b8), hex(0xd06850), hex(0x4c9c90), hex(0x8c6ca8), hex(0xb07050)]), hip: R() < .4 ? 1.8 : 0 }); else { g.box(x, y, z, cw + 1.2, .4, cd + 1.2, { l: L.tile, c: hex(0xe09068), us: 3 }); roofBits(x, y + .4, z, cw, cd); }
    if (R() < .5) { const s = R.pick(SIGN.v); bladeSign(x + nx * w / 2 + nz * w * .4, 4.3, z + nz * d / 2 - nx * d * .4, f, .8, 3.2, s); } if (R() < .6) { const o = (R() < .5 ? -1 : 1) * .42; g.box(x + nx * (w / 2 + .15) + nz * o * w, .6, z + nz * (d / 2 + .15) - nx * o * d, .24, h, .24, { c: hex(0x5a8a80) }); }
    solid(x, z, w, d, y + 2);
  };
  const house = (x, z, w, d, f) => {
    const [nx, nz] = FN[f], c = R.pick([hex(0xffffff), hex(0xfff0dc), hex(0xe4f4f0), hex(0xffe0d0), hex(0xf0ecff)]), rc = R.pick([hex(0xa85c40), hex(0x9c5038), hex(0x5c78a8), hex(0xb86c48), hex(0x5c9084)]), bw = hex(0xd05848);
    const ho = { l: L.beige, k: 1, c, win: 1, uo: [R.int(0, 60), R.int(0, 9)], faces: 15 }; g.box(x, .15, z, w, 3.2, d, ho); g.box(x, .15, z, w + .16, .75, d + .16, { c: bw, l: L.brick, us: 24 }); g.roof(x, 3.3, z, w, d, .9, { hip: 1.5, ax: w > d ? 0 : 1, over: .8, lift: .05, c: rc }); g.box(x, 3.4, z, w - 2, 3.2, d - 2, ho); g.roof(x, 6.6, z, w - 2, d - 2, 2.1, { ax: w > d ? 0 : 1, c: rc, lift: .1, gc: [1, .93, .78] });
    const X = x + nx * (w / 2 + .1), Z = z + nz * (d / 2 + .1); g.box(X, .15, Z, nx ? .3 : 1.7, 2.6, nx ? 1.7 : .3, { c: [1, .97, .9] }); g.box(X + nx * .12, .3, Z + nz * .12, nx ? .14 : 1.2, 2.2, nx ? 1.2 : .14, { l: L.wood, c: R.pick([hex(0xff9070), hex(0x90d0ff), hex(0xffffff)]) });
    light(x + nx * (w / 2 + .5), 2.95, z + nz * (d / 2 + .5), [1, .8, .5], 1.5, 3.5, 0); solid(x, z, w, d, 8); for (const s of [-1, 1]) { const o = s * (nx ? d : w) * .32; bush(X + nx * .7 + nz * o, Z + nz * .7 - nx * o, .9); flowers(X + nx * 1.9 + nz * o, Z + nz * 1.9 - nx * o); } g.box(x + nx * (w / 2 + 3.4), .16, z + nz * (d / 2 + 3.4), nx ? 6.6 : 1.8, .04, nx ? 1.8 : 6.6, { l: L.pave, us: 4, ink: false, faces: 16 });
  };
  const garage = (x, z, f) => { const [, nz] = FN[f], w = 5.2, d = 6.5; g.box(x, .15, z, w, 2.9, d, { c: hex(0xfff0d0), faces: 15 }); g.box(x, .15, z, w + .14, .75, d + .14, { c: hex(0xd05848), l: L.brick, us: 24 }); g.box(x, .15, z + nz * (d / 2 + .04), 4, 2.4, .12, { l: L.wood, us: 8, c: hex(0xffe0b8) }); for (let i = 1; i < 4; i++) g.box(x, .15 + i * .6, z + nz * (d / 2 + .11), 4, .06, .04, { c: hex(0x9a6844), ink: false }); g.roof(x, 3, z, w, d, 1.9, { ax: 1, c: hex(0xa85c40), lift: 0, over: .55, gc: hex(0xe8c49c) }); g.box(x, .16, z + nz * (d / 2 + 5), 4.4, .04, 10, { l: L.pave, us: 4, ink: false, faces: 16 }); solid(x, z, w, d, 5); };
  const wall = (x, z, w, d, h = 1.7) => { g.box(x, .15, z, w, h, d, { l: L.concrete, us: 3, c: hex(0xe8dcc8) }); g.box(x, .15 + h, z, w + .2, .15, d + .2, { l: L.tile, us: 2, c: hex(0xd87858) }); solid(x, z, w, d, h + .3); };
  const beacon = (id, x, z, y = .15) => { g.cyl(x, y, z, 1.7, .4, { l: L.stone, seg: 8 }); g.cyl(x, y + .4, z, .95, .5, { l: L.stone, seg: 8, r2: .7 }); g.box(x, y + .9, z, .7, 1.7, .7, { l: L.stone, us: 2 }); g.box(x, y + 2.6, z, 1.5, .2, 1.5, { l: L.stone, us: 2 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(x + a * .5, y + 2.8, z + b * .5, .16, 1, .16, { l: L.stone, us: 1 }); g.roof(x, y + 3.8, z, 1.3, 1.3, 1, { hip: .9, over: .5, lift: .25 }); solid(x, z, 2, 2, 5, y); POI[id] = { x, z, y, h: y + 3.3 }; };
  const spot = (id, x, z, y = .15, f = 0) => { POI[id] = { x, z, y, f }; };

  // ---------- blocks ----------
  const lots = { // perimeter plots of a downtown block, two rows back to back with an alley
    dense(X, Z, set, neon) {
      let last = ''; for (const s of [-1, 1]) { let x = -28; while (true) { const fit = set.filter(k => kit[k].fw <= 28.4 - x && k !== last), k = fit.length ? R.pick(fit) : set.find(k => kit[k].fw <= 28.4 - x); if (!k) break; last = k; const w = kit[k].fw, corner = x === -28 ? 3 : 0, f = s > 0 ? 0 : 2, px = X + x + w / 2, pz = Z + s * (27.4 - kit[k].fd / 2); put(k, px, pz, f); dress(k, px, pz, f, neon); if (corner && neon && R() < neon) bladeSign(X + x, 5 + R(), pz + 3, 3, 1.1, 4.4, R.pick(SIGN.v)); x += w + (R() < .35 ? 1.9 : .35); } if (28 - x > 3.4) { const tx = X + (x + 28) / 2; tree(tx, Z + s * 22, .9, R.pick(['pink', 'green', 'green'])); bush(tx + 1, Z + s * 25.6, .9); } }
      for (let i = 0; i < 4; i++) { const a = X + R.range(-25, 25), b = Z + (R() - .5) * 2; R() < .5 ? crate(a, b) : bin(a, b); }
    },
  };
  // a lane that winds and climbs between houses set at an angle, with yards behind them
  const WIND = { '0,4': 1, '2,3': 2, '2,5': 3, '1,7': 4, '4,7': 5, '7,5': 6 }, wind = (X, Z, D, n) => {
    const S = rng(4000 + n * 97), a = 6.2 + S() * .8, ph = n * 1.9, c = z => a * Math.sin(z * .076 + ph), rise = [1.05, .75, 1.2][n % 3], H = z => rise * smooth(27, 15, Math.abs(z)), set = D === 'home' ? ['hsL', 'hsN', 'hsP', 'hsD', 'hsK', 'hsJ', 'hsQ'] : D === 'apart' ? ['hsM', 'hsO', 'hsS', 'hsG', 'hsK', 'hsC', 'hsR'] : ['hsN', 'hsK', 'hsD', 'hsQ', 'hsA', 'hsJ', 'hsG', 'hsS'];
    g.box(X, .15, Z, 57, .015, 57, { l: L.grass, us: 7, c: [.68, .77, .60], ink: false, faces: 16 }); for (let z = -28; z <= 28; z += 1) { const h = H(z); g.box(X + c(z), .15, Z + z, 5.6, h + .03, 1.03, { l: L.stone, tl: L.plaza, us: 4 }); if (h > .05) solid(X + c(z), Z + z, 5.6, 1.03, h + .03, .15); }
    let last = n; for (const s of [-1, 1]) for (const z of [-19.4, -6.6, 6.4, 19.2]) { last = (last + 1 + (S() * 3 | 0)) % set.length; const k = set[last], q = kit[k], y = .15 + H(z), m = a * .076 * Math.cos(z * .076 + ph), rot = clamp(Math.atan(m), -.3, .3) * 1, x = c(z) + s * (3.0 + q.fd / 2), f = s < 0 ? 1 : 3; if (H(z) > .06) { g.box(X + x + s * .3, .15, Z + z, q.fd + 1.5, H(z) - .01, q.fw + 1.2, { l: L.stone, us: 4 }); solid(X + x + s * .3, Z + z, q.fd + 1.5, q.fw + 1.2, H(z), .15); } put(k, X + x, Z + z, f, { y, rot }); light(X + c(z) + s * 2.4, y + 2.5, Z + z, [1, .74, .44], 1.6, 0, 0); glow.add(X + c(z), y + .06, Z + z, 1, .70, .40, 5, 1);
      const w = s < 0 ? -28 : 28, e = x + s * (q.fd / 2 + 1), room = Math.abs(w - e); if (room > 4) { const mx = (w + e) / 2; if (S() < .8) tree(X + mx, Z + z - 2.6, .8 + S() * .4, S.pick(['green', 'deep', 'green', 'maple', 'pink'])); bush(X + mx + s * 1.4, Z + z + 2.6, .8); flowers(X + mx - s, Z + z + 1); } }
    for (const z of [-23, -13, 0, 13, 23]) { const x = c(z), y = .15 + H(z); wire(X + x - 4.2, y + 5.1, Z + z - 1, X + x + 4.2, y + 5.1, Z + z + 1, .7); for (let k = 1; k < 5; k++) { const t = k / 5; lantern(X + x - 4.2 + 8.4 * t, y + 4.7 - 2.8 * t * (1 - t), Z + z - 1 + 2 * t, .27, k % 2 ? C.red : hex(0xffd27a)); } light(X + x, y + 4, Z + z, [1, .6, .34], 1.3, 0, 0); }
    const T = (k, x, z, r, y = 0) => { prop(k, X + x, Z + z, r, .15 + H(z) + y); const b = boxOf(k); if (b[4] > .3) solid(X + x, Z + z, Math.min(1.2, b[3] - b[0]), Math.min(1.2, b[5] - b[2]), b[4], .15 + H(z)); }; const e = n % 2 ? 1 : -1; // the way in: a gate on one end, an old thing worth a look on the other
    prop(D === 'apart' ? 'mapB' : n % 3 === 1 ? 'toriiA' : 'gateS', X + c(-28.2) + (D === 'apart' ? 4 : 0), Z - 28.2, 0, .15); if (D !== 'apart') for (const s of [-1, 1]) solid(X + c(-28.2) + s * (n % 3 === 1 ? 2.3 : 1), Z - 28.2, .4, .4, 3);
    T(['wellA', 'jizoA', 'potBig', 'basinA', 'pumpA', 'bookC'][n - 1], c(0) + e * 2.3, -.2, e > 0 ? -Math.PI / 2 : Math.PI / 2); for (const z of [-12.8, .2, 12.9]) for (const s of [-1, 1]) if (S() < .8) T(S.pick(D === 'apart' ? ['chalkA', 'recyA', 'scootA', 'boxesA', 'iceBox'] : ['shelfP', 'bucketA', 'sacksA', 'andonA', 'bonsaiB', 'firewd', 'milkB', 'broomA', 'vegBox']), c(z) + s * 3.3, z + .3, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    SITES.push({ n: ['Извилистый переулок', 'Лестничный переулок', 'Фонарный переулок', 'Садовая улочка', 'Кривая улочка', 'Кофейный проезд'][n - 1], x: X + c(0), z: Z, ic: '灯', c: '#b8563a', k: 'place' });
  };
  // what lies around in every part of the town; small things stand by the walls and on the pavement, big ones where there is room
  const THINGS = {
    old: ['broomA', 'bucketA', 'umbS', 'shoesA', 'milkB', 'gasA', 'sacksA', 'basketV', 'boxesA', 'beerCr', 'andonA', 'jizoA', 'potBig', 'shelfP', 'vegBox', 'trellA', 'firewd', 'axeBl', 'teaLow', 'stoolA', 'bonsaiA', 'bonsaiB', 'postR', 'signDir', 'wellA', 'pumpA', 'sakeB', 'windA', 'basinA'],
    home: ['trikeA', 'ballA', 'hoopA', 'carpF', 'gasA', 'milkB', 'bucketA', 'vegBox', 'barrowA', 'scareA', 'mattA', 'chairP', 'parasT', 'scootA', 'tyresA', 'toolBx', 'shelfP', 'fenceD', 'fenceC', 'sandA', 'umbS', 'postR', 'pumpA'],
    neon: ['chalkA', 'signRd', 'signTri', 'postR', 'recyA', 'newsA', 'boxE', 'gachaA', 'iceBox', 'arcadA', 'kiosk', 'scootA', 'coneA', 'barrA', 'spkA', 'boxesA', 'beerCr', 'recyA'], station: ['chalkA', 'busSt', 'mapB', 'bikeR', 'postR', 'recyA', 'newsA', 'bookC', 'gachaA', 'signRd', 'boxE', 'kiosk', 'coneA', 'spkA', 'iceBox'],
    apart: ['bikeR', 'scootA', 'recyA', 'boxE', 'signTri', 'busSt', 'chalkA', 'mattA', 'hoopA', 'ballA', 'boxesA', 'gasA', 'bookC', 'postR', 'parasT', 'chairP', 'swingA', 'tyresA'], park: ['slideA', 'swingA', 'sandA', 'seesaw', 'mapB', 'signDir', 'recyA', 'parasT', 'kiosk', 'ballA', 'basinA', 'shishiA', 'stepsS', 'bonsaiB', 'andonA'],
    port: ['forkA', 'reelA', 'palA', 'pipeS', 'palB', 'reelA', 'netsA', 'crabP', 'anchorA', 'buoyA', 'oarsA', 'fishDr', 'ropeC', 'fishBx', 'palletA', 'tyresA', 'pipesP', 'planksA', 'bricksP', 'coneA', 'barrA', 'sawH', 'toolBx', 'boxesA', 'barrowA'], school: ['hoopA', 'bikeR', 'ballA', 'recyA', 'swingA', 'sandA', 'mapB', 'coneA'], shrine: ['emaA', 'omikA', 'sakeB', 'incenA', 'foxA', 'bellA', 'basinA', 'andonA', 'stepsS', 'shishiA', 'jizoA', 'windA'] };
  const things = (X, Z, D, key) => {
    if (D !== 'port') { const T = rng(5511 + X * 5 + Z * 3); for (let k = 0, m = 0; k < 26 && m < 4; k++) { const v = T() < .5, s = T() < .5 ? 1 : -1, o = T.range(-24, 24), w = T.range(24.5, 28), x = X + (v ? s * w : o), z = Z + (v ? o : s * w); if (!free(x, z, 1.0)) continue; m++; stand('chat', x, .15, z, T() * 6.28, { a: [1, 3, 10, 9, 12, 5][T() * 6 | 0], b: [0, 2, 11, 4, 6, 7][T() * 6 | 0] }); } } // neighbours talking on the pavement
    const S = rng(8801 + X * 3 + Z * 7), list = THINGS[key === '1,1' ? 'shrine' : D], n = D === 'park' && key !== '1,1' ? 14 : 22; let q = S() * list.length | 0; for (let k = 0; k < n; k++) { const id = list[q = (q + 1) % list.length], b = boxOf(id), w = b[3] - b[0], d = b[5] - b[2], big = Math.max(w, d), hgt = b[4]; for (let t = 0; t < 14; t++) { const v = S() < .5, s = S() < .5 ? 1 : -1, ring = D !== 'park' && key !== '1,1' && D !== 'port' && big < 1.7 && S() < .6, o = S.range(-25, 25), x = X + (ring ? v ? s * 28.55 : o : S.range(-26, 26)), z = Z + (ring ? v ? o : s * 28.55 : S.range(-26, 26)), r = ring ? v ? s * Math.PI / 2 : s > 0 ? 0 : Math.PI : (S() * 4 | 0) * Math.PI / 2 + (S() - .5) * .3; if ((D === 'park' && (Math.abs(x - X) < 3.4 || Math.abs(z - Z) < 3.4)) || !free(x, z, big / 2 + .2)) continue; prop(id, x, z, r, .15); if (hgt > .28) { const side = Math.abs(Math.sin(r)) > .7; solid(x, z, (side ? d : w) * .85, (side ? w : d) * .85, hgt); } break; } }
    for (let k = 0; k < 3; k++) { const v = S() < .5, o = S.range(-22, 22), s = S() < .5 ? 1 : -1; prop('grateA', X + (v ? s * 32.35 : o), Z + (v ? o : s * 32.35), v ? Math.PI / 2 : 0, 0); prop('manhA', X + (v ? 40 : o), Z + (v ? o : 40), 0, .005); prop('pebbA', X + S.range(-27, 27), Z + s * 28.1, S() * 6, .15); }
  };
  const parks = [], park = (X, Z, name, id) => { // lawns, crossing paths, a round basin with a fountain
    g.box(X, .15, Z, 62, .02, 62, { l: L.grass, us: 7, c: [.72, .82, .62], ink: false, faces: 16 }); for (const [w, d] of [[5, 62], [62, 5]]) g.box(X, .16, Z, w, .03, d, { l: L.plaza, us: 5, ink: false, faces: 16 }); g.cyl(X, .15, Z, 11.5, .06, { l: L.plaza, seg: 28 }); g.cyl(X, .15, Z, 6.6, .62, { l: L.stone, seg: 24 }); g.cyl(X, .15, Z, 1.1, 1.7, { l: L.stone, seg: 10, r2: .5 }); g.cyl(X, 1.85, Z, 1.7, .22, { l: L.stone, seg: 14, r2: 1.9 }); solid(X, Z, 9.2, 9.2, .62); solid(X, Z, 12.6, 5, .62); solid(X, Z, 5, 12.6, .62); solid(X, Z, 1.9, 1.9, 2); parks.push([X, Z, 6.1, 6.1, .84, .8]); POI[id] = { x: X, z: Z, y: .8, f: 0 }; SITES.push({ n: name, x: X, z: Z, ic: '園', c: '#3f8f4a', k: 'place' });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); bench(X + c * 9.6, Z + s * 9.6, 0); lamp(X + c * 13.5, Z + s * 13.5, k); prop(k % 2 ? 'teaA' : 'stallA', X + c * 26, Z + s * 26, -a + Math.PI / 2); solid(X + c * 26, Z + s * 26, 2, 2, 1); } for (let k = 0; k < 26; k++) { const a = k / 26 * TAU + R() * .2, d = 17 + R() * 11, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; if (Math.abs(x - X) < 4 || Math.abs(z - Z) < 4 || Math.abs(x - X) > 28 || Math.abs(z - Z) > 28 || !free(x, z, 1.4)) continue; tree(x, z, .95 + R() * .8, R.pick(['pink', 'pink', 'green', 'maple', 'deep']), .17); }
    for (let k = 0; k < 24; k++) { const s = R() < .5 ? -1 : 1, v = R() < .5 ? -1 : 1, x = X + s * R.range(4, 28), z = Z + v * R.range(4, 28); if (Math.hypot(x - X, z - Z) < 13 || !free(x, z, .8)) continue; k % 3 ? flowers(x, z, .17, 6) : bush(x, z, .9 + R() * .5, 'green', .17); } for (let k = 0; k < 170; k++) { const x = X + R.range(-29, 29), z = Z + R.range(-29, 29); if (Math.abs(x - X) < 3 || Math.abs(z - Z) < 3 || Math.hypot(x - X, z - Z) < 12.5 || !free(x, z, .2)) continue; lv.tuft(R, x, .17, z, .6 + R() * .4, .26 + R() * .3, TL.grass, R() < .5 ? C.green[1] : C.deep[1]); }
  };
  const special = {
    '3,7'(X, Z) { park(X, Z, 'Парк Комэ', 'park1'); }, '7,4'(X, Z) { park(X, Z, 'Парк у моря', 'park2'); },
    '2,4'(X, Z) { // the hill: three stone terraces, stairs, crooked lanes, a very old tree on top
      const deck = (x, z, w, d, y, h) => { g.box(X + x, y, Z + z, w, h, d, { l: L.stone, us: 4, tl: L.plaza }); solid(X + x, Z + z, w, d, h, y); const c = hex(0xc4b498), t = y + h; for (const s of [-1, 1]) { g.box(X + x, t - .16, Z + z + s * (d / 2 + .02), w + .3, .22, .34, { l: L.stone, us: 2, c }); g.box(X + x + s * (w / 2 + .02), t - .16, Z + z, .34, .22, d + .3, { l: L.stone, us: 2, c }); }
        for (let k = 0; k < (w + d) * .55; k++) { const v = R() < .5, s = R() < .5 ? 1 : -1, a = R() - .5, px = X + x + (v ? s * (w / 2 + .1) : a * w), pz = Z + z + (v ? a * d : s * (d / 2 + .1)); R() < .4 ? lv.clump(R, px, t - .25 - R() * h * .5, pz, v ? .2 : .7, .42, v ? .7 : .2, 7, .32, C.green[0], C.green[1]) : lv.tuft(R, px, y, pz, .5, .2 + R() * .2, TL.grass, C.green[1]); } };
      const stair = (x, z, f, w, y, h) => { const [nx, nz] = FN[f], n = Math.round(h / .3), T = .44; for (let k = 0; k < n - 1; k++) { const o = (k + .5) * T, hh = h - (k + 1) * .3; g.box(X + x + nx * o, y, Z + z + nz * o, nx ? T : w, hh, nz ? T : w, { l: L.stone, us: 2, tl: L.plaza, c: hex(k % 2 ? 0xfff4e0 : 0xeadcc4) }); solid(X + x + nx * o, Z + z + nz * o, nx ? T : w, nz ? T : w, hh, y); }
        const l = (n - 1) * T; for (const s of [-1, 1]) { const ex = nz * s * (w / 2 + .16), ez = nx * s * (w / 2 + .16); for (let k = 0; k < n; k++) { const o = (k + .5) * l / n; g.box(X + x + nx * o + ex, y, Z + z + nz * o + ez, nx ? l / n + .02 : .32, h - k * h / n + .12, nz ? l / n + .02 : .32, { l: L.stone, us: 2 }); } solid(X + x + nx * l / 2 + ex, Z + z + nz * l / 2 + ez, nx ? l : .32, nz ? l : .32, h + .1, y); const px = X + x + nx * (l + .1) + ex, pz = Z + z + nz * (l + .1) + ez; g.box(px, y, pz, .4, .95, .4, { l: L.stone, us: 1 }); g.box(px, y + .95, pz, .3, .34, .3, { k: 3, c: hex(0xffd890) }); g.cyl(px, y + 1.29, pz, .34, .2, { l: L.stone, r2: .05, seg: 4 }); light(px, y + 1.1, pz, [1, .72, .4], 1.3, 0, 0); solid(px, pz, .4, .4, 1.3, y); } };
      deck(0, 0, 50, 50, .15, 1.2); deck(3, -2, 30, 28, 1.35, 1.5); deck(7, -6, 13, 12, 2.85, 1.5);
      stair(0, 25, 0, 3.4, .15, 1.2); stair(-25, 9, 3, 3, .15, 1.2); stair(25, -4, 1, 3, .15, 1.2); stair(-6, -25, 2, 3, .15, 1.2); stair(4, 12, 0, 3, 1.35, 1.5); stair(-12, -1, 3, 2.8, 1.35, 1.5); stair(12, -16, 2, 2.6, 1.35, 1.5); stair(.5, -2.2, 3, 2.6, 2.85, 1.5); stair(8, 0, 0, 2.6, 2.85, 1.5);
      for (const [k, x, z, f, y, rot] of [['hsD', -19.6, 19.2, 0, 1.35, .05], ['hsA', -8.4, 19.4, 0, 1.35, -.03], ['hsJ', 9.6, 19.0, 0, 1.35, .04], ['hsH', 19.6, 19.6, 0, 1.35, -.05], ['hsD', -19.4, -1.6, 1, 1.35, .04], ['hsC', -18.8, -18.8, 3, 1.35, -.02], ['hsD', -6.6, 5.6, 1, 2.85, -.05], ['hsB', -5.6, -10.6, 1, 2.85, .03]]) { put(k, X + x, Z + z, f, { y, rot }); const [nx, nz] = FN[f], q = kit[k]; light(X + x + nx * (q.fd / 2 + 1), y + 2.4, Z + z + nz * (q.fd / 2 + 1), [1, .72, .42], 1.5, 0, 0); }
      tree(X + 10, Z - 9, 1.15, 'green', 4.35, 11); tree(X + 15.4, Z + 8.6, .95, 'pink', 2.85); tree(X + 21.6, Z - 12, 1.05, 'deep', 1.35); tree(X + 21.8, Z + 6, .95, 'green', 1.35); tree(X + 2, Z - 20.6, 1, 'pink', 1.35); tree(X + 17, Z - 21, .95, 'maple', 1.35); const p2 = (k, x, z, y, r = 0, w = .8) => { prop(k, X + x, Z + z, r, y); solid(X + x, Z + z, w, w, 1, y); };
      p2('benchA', 11.6, -1.4, 4.35, 0, 1.4); p2('benchA', 3.4, -5.4, 4.35, 0, 1.4); p2('toriiA', 3.4, -9.8, 4.35, Math.PI / 2, .3); p2('cartA', 20.5, 13.2, 1.35, .3, 1.6); p2('stallA', 20.8, -19.6, 1.35, -.4, 2); p2('tableA', 14.8, 3.6, 2.85, .2, 1.3); p2('barrelA', -13.2, 13.4, 1.35); p2('crateB', -14.3, 13.6, 1.35, .4); p2('potTreeA', -2.6, 13.6, 1.35); p2('potsA', 14.4, 13.8, 1.35); p2('potsA', -13.4, -12.8, 1.35); p2('planterA', 1.4, 8.6, 2.85, .1, 1); p2('bikeA', 3.2, 21.4, 1.35, 1.4, .5); p2('catA', 6.4, -1.2, 4.35, 1, .1);
      for (const [x0, z0, x1, z1, y] of [[-12, 12, 2, 8, 6.8], [-13, -6, -13.4, 14, 5.2], [14, 15, 15, 2, 6.2]]) { wire(X + x0, y, Z + z0, X + x1, y, Z + z1, .7); for (let k = 1; k < 6; k++) { const t = k / 6; lantern(X + x0 + (x1 - x0) * t, y - .55 - .7 * 4 * t * (1 - t), Z + z0 + (z1 - z0) * t, .24, k % 2 ? C.red : hex(0xf0c070)); } } for (let k = 0; k < 12; k++) flowers(X + R.range(-23, 23), Z - 23.6, 1.35, 2); for (let k = 0; k < 6; k++) bush(X + 23.4, Z + R.range(-22, 22), .7 + R() * .4, 'green', 1.35); SITES.push({ n: 'Старый холм', x: X + 7, z: Z - 5, ic: '山', c: '#6f8f48', k: 'place' }); POI.hill = { x: X + 5, z: Z - 5, y: 4.35, f: 0 };
    },
    '4,4'(X, Z) { // tower square, the boss arena
      for (let a = 0; a < 4; a++) { const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][a]; let px = 11, y = .15; for (const [q, h] of [[8, 12], [5.6, 14], [3.6, 16], [2, 18]]) { g.beam([X + s[0] * px, y, Z + s[1] * px], [X + s[0] * q, y + h, Z + s[1] * q], 1.5 - y * .012, C.red); const s2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(a + 1) % 4]; g.beam([X + s[0] * px, y, Z + s[1] * px], [X + s2[0] * q, y + h, Z + s2[1] * q], .45, C.white); g.beam([X + s2[0] * px, y, Z + s2[1] * px], [X + s[0] * q, y + h, Z + s[1] * q], .45, C.white); px = q; y += h; } solid(X + s[0] * 10, Z + s[1] * 10, 3.4, 3.4, 8); }
      for (const [y, w] of [[11, 17], [25, 12.4], [40, 8.4], [57, 5.6]]) { g.box(X, y, Z, w + 2, 1, w + 2, { c: C.white, l: L.metal }); } g.box(X, 26, Z, 14, 4, 14, { l: L.glass, k: 1, win: 1 }); g.box(X, 58, Z, 7.5, 3.2, 7.5, { l: L.glass, k: 1, win: 1 }); g.cyl(X, 61, Z, 1.2, 14, { c: C.red, r2: .7 }); g.cyl(X, 75, Z, .5, 16, { c: C.white, r2: .15 });
      for (const y of [12, 26, 41, 58, 66, 75, 91]) light(X, y, Z, y > 60 ? [1, .3, .2] : [1, .6, .3], y > 60 ? 6 : 13, 0, 0); for (const y of [30.2, 61.4]) for (let a = 0; a < 4; a++) { const [nx, nz] = FN[a], w = y > 50 ? 3.9 : 7.1; light(X + nx * w, y - 2, Z + nz * w, [.4, .8, 1], 5, 0, 0); }
      beacon('b5', X, Z); for (const [a, b] of [[-22, -22], [22, -22], [22, 22], [-22, 22]]) { g.cyl(X + a, .15, Z + b, 2.6, .7, { l: L.stone, seg: 10 }); tree(X + a, Z + b, 1.15, 'pink', .8); solid(X + a, Z + b, 4.6, 4.6, .7); } for (let i = -1; i < 2; i += 2) { bench(X + i * 16, Z - 24); bench(X + i * 16, Z + 24); vending(X + i * 26, Z + 3, i > 0 ? 3 : 1); } spot('arena', X, Z + 15);
    },
    '4,2'(X, Z) { // station with the last train
      g.box(X, .15, Z - 16, 50, 9, 13.4, { l: L.beige, k: 1, win: 1, faces: 14 }); g.box(X, 9.15, Z - 16, 52, .8, 15, { l: L.concrete, us: 6 }); g.roof(X, 9.9, Z - 16.4, 50, 13, 4, { hip: 6, c: hex(0xe06a50) }); solid(X, Z - 15.9, 52, 15, 12); solid(X, Z - 7.6, 13.4, 1.8, 10); prop('stationA', X, Z - 8.6, 0, .15);
      wallSign(X, 7.15, Z - 7.66, 0, 9, 2.0, SIGN.h[23]); light(X, 12.3, Z - 7, [1, .9, .6], 5, 0, 0); for (const s of [-1, 1]) { light(X + s * 4, 4.6, Z - 6, [1, .82, .5], 2.6, 7, .8); for (const o of [10, 20]) light(X + s * o, 7.2, Z - 7.7, [1, .8, .48], 1.8, 5, 0); for (const o of [3.2, 6.1]) solid(X + s * o, Z - 4.8, .5, .5, 5); }
      prop('boardA', X - 11, Z - 5.4, .12); for (const s of [-1, 1]) solid(X - 11 + s * 2.6, Z - 5.4 - s * .3, .4, .4, 5); BOARDS.push({ draw: timetable, sw: 5.2, sign: [X - 11 + .022, 2.82 + .15, Z - 5.21, 1, .12] }); light(X - 11, 3.6, Z - 4.9, [1, .7, .3], 1.5, 0, 0); for (const o of [8.6, 9.8, 11]) { prop('ticketM', X + o, Z - 7.4); solid(X + o, Z - 7.4, 1.05, .7, 2); light(X + o, 1.6, Z - 6.9, [.6, .85, 1], .7, 0, 0); }
      prop('boothA', X + 15, Z - 6.4); solid(X + 15, Z - 6.4, 1.1, 1.1, 2.6); light(X + 15, 2.6, Z - 5.7, [1, .9, .7], 1, 3, 0); prop('roundA', X - 6, Z + 5.2); solid(X - 6, Z + 5.2, 7, 5, .65, .15); solid(X - 6, Z + 5.2, 5, 7, .65, .15); solid(X - 6, Z + 5.2, .5, .5, 6); light(X - 6, 5.3, Z + 5.2, [1, .9, .65], 1.6, 0, 0);
      for (const [k, x, z, r] of [['caseA', -2.2, -3.2, .3], ['caseB', -3, -2.9, -.5], ['caseB', 20.2, -7.2, 1], ['umbA', 21.4, -7.3, 0], ['caseA', -9.2, 20.2, .2]]) prop(k, X + x, Z + z, r, z > 15 ? 1.05 : .15); for (let i = 0; i < 6; i++) { prop('bikeA', X - 22 + i * .85, Z - 5.6, .15 + (i % 3) * .06); } prop('catB', X - 8.7, Z + 6.6, 1, .72);
      // Station portico. Sweep the raised corners back into the brick facade.
      {
        const slate=hex(0x30435b), ridge=hex(0x57758a), brass=hex(0xf4b958), red=hex(0xa53a27);
        const roof=(i,t)=>[X+i*.4,5.22+.98*t+.59*(i/18)**6*(1-t),Z-3.53-4.28*t];
        const uv=[[0,0],[0,1],[1,1],[1,0]];
        for(let i=-18;i<18;i++){
          const a=roof(i,0), b=roof(i+1,0);
          g.quad(a,roof(i,1),roof(i+1,1),b,[0,.975,.223],uv,slate,L.plain);
          for(const [drop,w,c] of [[.16,.34,red],[.035,.105,brass],[.36,.12,slate]]){
            const z=a[2]+(c===brass?.17:0);
            g.beam([a[0],a[1]-drop,z],[b[0],b[1]-drop,z],w,c);
          }
          g.box(a[0]+.20,a[1]-.49,a[2]-.44,.135,.14,.95,{c:red,ink:false});
        }
        for(let i=-18;i<=18;i++)g.beam(roof(i,0),roof(i,1),Math.abs(i)===18?.19:.085,ridge);
        for(const s of [-1,1]){
          for(const dx of [3.2,6.1]){
            const x=X+s*dx,z=Z-4.8;
            g.box(x,.2,z,.49,4.55,.49,{c:red});
            for(const [y,w,h,c] of [[.16,.67,.45,slate],[.61,.57,.1,brass],[4.12,.56,.1,brass],[4.22,.72,.22,slate],[4.44,1.12,.24,red]]){
              g.box(x,y,z,w,h,w,{c});
            }
            for(const t of [-1,1])g.beam([x,3.81,z],[x+t*.94,4.77,z],.16,red);
          }
          // Gold diamond inlay on the sign frame.
          const x=X+s*3.26,z=Z-7.34;
          for(const t of [-1,1])for(const v of [-1,1])
            g.beam([x+t*.46,8.15,z],[x,8.15+v*.46,z],.082,brass);
          for(let j=-1;j<=1;j++)g.box(x+j*.12,8.01,z,.065,.28,.085,{c:brass});
        }
      }
      // Nine hand-painted paper lights per span, attached to the existing supports.
      if (propGeo.festival) {
        prop('festival', X, Z - 4.48, 0, 4.66);
        for (let i = -4; i <= 4; ++i) {
          const x = i * 1.32;
          const tint = i % 2 ? [1, .71, .32] : [1, .19, .065];
          light(X + x, 4.19 + .016 * (x*x - 36), Z - 4.16, tint, 1.1, i % 2 ? 0 : 4, 0);
        }
        for (const dx of [-18, -6, 6, 18]) prop('festival', X + dx, Z + 20.3, 0, 4.98);
      }
      // Cloth strips use the same batch as the station, with a stitched, notched hem.
      function banner(x,z,y,s,front) {
        const pole={c:hex(0x453439)}, cap={c:hex(0xffbd52)};
        g.box(x+s*.63,y,z,1.62,.068,.075,pole);
        g.box(x+s*1.45,y-.02,z,.094,.11,.11,cap);
        const at=(u,v)=>[x+s*(.11+1.22*u), y-2.95*(1-v)+.18*(1-Math.abs(u*2-1))*(1-v)**6, z+front*(.065+.034*Math.sin(u*13))];
        for(let i=0;i<6;i++) for(let j=0;j<8;j++){
          const uv=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b])=>[a/6,b/8]);
          for(const side of [1,-1]){
            const tex=side*s>0?uv:[...uv].reverse();
            g.quad(...tex.map(p=>at(...p)),[0,0,side],tex,W,L.plain,6);
          }
        }
      }
      for(const s of [-1,1]){
        banner(X+s*6.1,Z-4.64,4.56,s,1);
        banner(X+s*12,Z+21.84,4.82,-s,-1);
      }
      // platform and train
      g.box(X, .15, Z + 22, 60, .9, 8, { l: L.pave, us: 4 }); solid(X, Z + 22, 60, 8, .9); for (const s of [-1, 1]) { g.box(X + s * 26, .15, Z + 17.2, 4, .45, 1.6, { l: L.concrete }); solid(X + s * 26, Z + 17.2, 4, 1.6, .45); } for (let i = -2; i <= 2; i++) { g.box(X + i * 12, 1.05, Z + 22, .4, 4, .4, { c: C.red }); solid(X + i * 12, Z + 22, .4, .4, 5); light(X + i * 12, 4.6, Z + 20.5, [1, .85, .6], 2.4, 5, 0); } g.box(X, 5, Z + 22, 56, .3, 7, { l: L.metal, c: hex(0xb05a48), us: 4 });
      // Safety strip and the raised tiles along the boarding edge.
      g.box(X,1.052,Z+25.34,59.85,.012,.36,{c:hex(0xe9aa37),faces:16});
      for(let i=-28;i<=28;i++) g.box(X+i,1.065,Z+25.34,.83,.008,.145,{c:hex(0xffde7a),faces:16});
props.add('trainA', X - 19.6, .32, Z + 28.2); props.add('trainB', X, .32, Z + 28.2); props.add('trainA', X + 19.6, .32, Z + 28.2, Math.PI); light(X - 29.6, 1.75, Z + 28.2, [1, .9, .65], 3.4, 0, 0); // the author's train, waiting
      solid(X, Z + 28.2, 59, 3, 3.42); spot('train', X + 4, Z + 23.5, 1.05); spot('start', X + 4, Z + 12);
      // A separate seed keeps the rest of the town identical for both players.
      const garden=rng(44891);
      function island(x,z,scale,kind,species){
        const r=1.36, stone=hex(0x958475);
        g.cyl(x,.15,z,r,.34,{seg:16,c:stone,l:L.stone,us:2.6});
        g.cyl(x,.49,z,r+.07,.105,{seg:16,c:hex(0xdcc8a0)});
        g.cyl(x,.595,z,r-.14,.025,{seg:16,c:hex(0x524331)});
        solid(x,z,2.39,2.39,.61); solid(x,z,.65,.65,6);
        grove.add(garden,x,.59,z,scale,kind,species);
        for(let i=0;i<7;i++){
          const a=i*TAU/7,dx=Math.cos(a),dz=Math.sin(a),q=.87+garden()*.15;
          lv.clump(garden,x+dx*q,.8,z+dz*q,.55,.29,.55,9,.32,C.deep[0],C.green[1],TL.leaf);
          lv.tuft(garden,x+dx,.67,z+dz,.62,.52,TL.flower);
          const d=1.75+garden()*1.55;
          lv.flat(garden,x+dx*d,.17+i*.001,z+dz*d,.55+garden()*.7,kind==='pink'?TL.petals:TL.fallen,kind==='pink'?[1,.86,.91]:[.7,.65,.32]);
        }
      }
      island(X-2.45,Z+10.4,1.29,'green',6);
      island(X+12.25,Z+13.1,1.19,'deep',5);
      island(X+13.35,Z+.05,1.05,'pink',8);
      // Lacquered posts, braided ropes and hooked lamps run along the plaza edges.
      function alley(x,z,side){
        const iron=hex(0x363243), gold=hex(0xe1ac5c);
        for(let j=0;j<4;j++){
          const t=z+j*1.42;
          g.cyl(x,.15,t,.094,.82,{c:C.post,seg:8,l:L.wood});
          g.cyl(x,.90,t,.108,.10,{c:iron});
          g.cyl(x,1,t,.09,.045,{c:gold});
          if(j)for(let k=0;k<5;k++){
            const end=u=>[x,.79-.115*4*u*(1-u),t-1.42+u*1.42];
            g.beam(end(k/5),end((k+1)/5),.041,hex(0xf1d8a7));
          }
        }
        solid(x,z+2.13,.19,4.42,1.04);
        g.cyl(x,.15,z,.062,4.59,{c:iron});
        g.cyl(x,.15,z,.155,.5,{c:iron,r2:.11});
        g.cyl(x,3.31,z,.09,.095,{c:gold});
        const arc=t=>[x+side*.57*(1-Math.cos(t)),4.74+.57*Math.sin(t),z];
        for(let i=0;i<10;i++)g.beam(arc(i*Math.PI/10),arc((i+1)*Math.PI/10),.073,iron);
        const a=x+side*1.14;
        g.cyl(a,4.48,z,.33,.26,{r2:.072,c:iron,seg:12});
        g.cyl(a,4.24,z,.155,.24,{r2:.23,c:hex(0xffdfa2),k:3});
        g.cyl(a,4.19,z,.161,.06,{c:gold});
        light(a,4.32,z,[1,.69,.34],2.25,0,0);
        light(a,4.2,z,[1,.75,.38],2.6,7,.65);
        banner(x,z,4.0,side,1);
      }
      alley(X-2.0,Z+.14,1); alley(X+10.45,Z+5.52,-1);
      // Ume's noodle shop, open towards the square
      { const r = -Math.PI / 2, rx = X + 21, rz = Z + 3; prop('ramenA', rx, rz, r, .15);
        // Noren, brass rail and timber screens around Ume's open counter.
        const cedar=hex(0x803f2b), gold=hex(0xf0b654);
        g.box(rx-4.71,3.065,rz,.085,.075,7.96,{c:gold});
        for(let i=0;i<8;i++){
          const red=(i%4===1||i%4===2)?0xd44028:0xa8252a;
          cloth(rx-4.72,rz+(i-3.5)*.94,3,3.08,.89,.83,hex(red),7);
        }
        for(const s of [-1,1]){
          const z=rz+s*3.85;
          for(const y of [.31,.56,2.83,3.18])g.box(rx-4.45,y,z,.48,.085,.49,{c:gold});
          for(const t of [-1,1])g.beam([rx-4.46,2.87,z],[rx-4.46,3.63,z+t*.69],.115,cedar);
          const mid=rz+s*3.24;
          solid(rx-4.30,mid,.23,.84,2.18);
          g.box(rx-4.25,.22,mid,.14,1.96,.84,{c:cedar});
          g.box(rx-4.34,.38,mid,.05,1.66,.72,{c:hex(0xffbd61),k:3});
          for(let i=-2;i<=2;i++)g.box(rx-4.38,.32,mid+i*.18,.046,1.78,.034,{c:cedar,ink:false});
          for(let i=0;i<=6;i++)g.box(rx-4.39,.35+i*.28,mid,.052,.045,.8,{c:cedar,ink:false});
        }
        for (const o of [-3.1, -1.05, 1.05, 3.1]) light(rx - 5.1, 3.1, rz + o, [1, .42, .22], 1.3, 3.4, .5); for (const o of [-2.4, 0, 2.4]) light(rx - 1.1, 2.9, rz + o, [1, .78, .45], 1.7, 3.6, 0); light(rx + 2, 2.6, rz - 1, [1, .72, .4], 2.4, 0, 0); wallSign(rx - 5.0, 4.35, rz, 3, 4.6, 1.15, SIGN.h[0]); prop('catA', rx - 1.0, rz + 3.0, 2.2, 1.46); spot('ume', rx + .1, rz + .2, .56, -1.57); spot('seat', rx - 1.98, rz - .66, .2, 1.57); spot('ramen', rx - 1.2, rz, 1.5); }
      spot('alley', X + 76, Z - 14);spot('shelter', X + 11, Z + 3); vending(X + 17.2, Z - 7.3, 0); vending(X + 18.5, Z - 7.3, 0); vending(X - 24, Z - 7.3, 0); crate(X + 24, Z + 10); crate(X - 20, Z + 21.5, 1.05); bin(X + 13.2, Z - 7); bench(X - 13, Z + 4); bench(X - 17, Z + 4); bench(X - 13, Z + 12); lamp(X + 12.5, Z + 9.5, 3); lamp(X - 14, Z + 8, 0); tree(X - 24, Z + 6, 1.2, 'pink'); tree(X - 24, Z + 14, 1, 'pink'); bush(X - 24, Z + 10, 1.2);
    },
    '1,1'(X, Z) { // the great temple: a hall, a five-storey pagoda, gates and a gallery round a yard of stone
      const st = { l: L.stone, us: 4 }, zo = Z - 17.4, xo = X - 1.5, S = 50, B = 1.65, at = (x0, x1, y0, y1, h, y = 0) => solid(xo + (x0 + x1) / 2 * S, zo - (y0 + y1) / 2 * S, (x1 - x0) * S, (y1 - y0) * S, h, y);
      props.add('templeA', xo, .0, zo); at(-.462, .522, -.176, .232, B);
      for (const [x, w] of [[.325, 7.2], [-.175, 4.2]]) { for (let k = 0; k < 5; k++) solid(xo + x * S, zo + 9 + .5 * (k + .5), w, .5, B * (5 - k) / 6); solid(xo + x * S, zo + 14, w, 5, .02); for (const s of [-1, 1]) solid(xo + x * S + s * (w / 2 + .28), zo + 10.2, .56, 2.8, B * .72 + .3); }
      at(.163, .474, -.137, .141, 2.17); solid(xo + 16, zo + 7.2, 5.2, .72, 1.92); at(.19, .448, -.107, .112, 15); at(-.269, -.079, -.107, .112, 2.85); for (let k = 0; k < 5; k++) solid(xo - 8.75, zo + 5.35 + .36 * (k + .5), 2.6, .36, B + 1.2 * (5 - k) / 6); at(-.224, -.123, -.067, .072, 22);
      for (const s of [-1, 1]) { at(-.394, -.339, s * .126 - .043, s * .126 + .043, 9); solid(xo + 13.5 + 2.5 + s * 2.4, zo + 7.9, .5, .5, 4, B); } solid(xo + 4.25, zo - 9.95, 42, .3, 3.2, B); // gates, porch posts, the wall of the gallery
      for (const [a, b] of [[-.458, -.23], [-.12, .24], [.41, .518]]) at(a, b, -.1755, -.1705, 1.05, B); at(.516, .521, -.173, .22, 1.05, B); for (const [a, b] of [[.163, .262], [.378, .474]]) at(a, b, -.139, -.135, 1, 2.17); for (const [x, y] of [[.02, -.135], [.125, -.135], [.02, .09], [.125, .09]]) { at(x - .009, x + .009, y - .009, y + .009, 3, B); light(xo + x * S, B + 1.95, zo - y * S, [1, .74, .42], 1.7, 0, 0); } at(.057, .093, -.073, -.037, 3, B);
      light(xo + 16, 3.9, zo + 7.5, [1, .38, .2], 4.6, 0, 0); for (const a of [-2.5, 2.5]) light(xo + 16 + a, 4.3, zo + 6.3, [1, .38, .2], 2.4, 0, 0); for (const a of [-2.6, 0, 2.6]) light(xo + 16 + a, 3.8, zo + 5.6, [1, .76, .44], 2.8, 0, 0); light(xo - 8.7, 4, zo + 3.6, [1, .76, .44], 2.6, 0, 0); for (const y of [9.5, 13.6, 17.2]) light(xo - 8.7, y, zo + 4, [1, .72, .4], 1.8, 0, 0); beacon('b2', X, Z + 1); spot('fane', xo + 16, zo + 6.1, 2.17, 0); SITES.push({ n: 'Храм Пяти ветров', x: X, z: Z - 10, ic: '社', c: '#a8412e', k: 'place', id: 'fane' });
      g.box(X, 0, Z + 1.2, 34, .17, 12.4, { l: L.plaza, us: 4, ink: false });
      const fox = (x, z, y) => { const c = hex(0xe8e0d0); g.box(x, y, z, 1.1, 1, 1.1, st); g.cyl(x, y + 1, z, .42, .9, { c, r2: .22, l: L.stone }); g.ball(x, y + 2.05, z + .12, .3, { c }); g.cyl(x - .15, y + 2.2, z + .1, .1, .36, { c, r2: .01, seg: 4 }); g.cyl(x + .15, y + 2.2, z + .1, .1, .36, { c, r2: .01, seg: 4 }); g.box(x, y + 1.9, z + .42, .16, .14, .3, { c }); g.box(x, y + 1.42, z, .74, .16, .74, { c: C.red }); g.cyl(x - .35, y + 1, z - .35, .14, 1.2, { c, r2: .3 }); solid(x, z, 1.1, 1.1, 2.2, y); };
      fox(X - 7, Z + 8, .15); fox(X + 7, Z + 8, .15); for (let i = 0; i < 6; i++) { const z = Z + 14 + i * 3, s = 1.05; for (const a of [-3.2, 3.2]) { g.cyl(X + a, .15, z, .24, 4.6, { c: C.post }); g.cyl(X + a, .15, z, .32, .5, { c: C.dark }); solid(X + a, z, .5, .5, 5); } g.box(X, 4.7, z, 8.6 * s, .42, .5, { c: C.post }); g.box(X, 5.12, z, 9.2, .2, .7, { c: C.dark }); g.box(X, 3.8, z, 7, .3, .3, { c: C.post }); } spot('yuki', X + 4, Z + 11.5, .15, 0); for (const a of [-12, 12]) { tree(X + a, Z + 14, 1.5, 'maple'); tree(X + a * 1.8, Z + 5, 1.6, 'green'); tree(X + a * 1.9, Z + 24, 1.5, 'pink'); bush(X + a, Z + 8, 1.3); } crate(X + 5, Z - 25.5, 1.65); crate(X - 15, Z - 24.6, 1.65);
    },
    '2,1'(X, Z) { // the shop street: four rows of the author's old houses with a lane between them
      const rows = [[-10.2, -14], [10.2, -14], [-10.2, 13], [10.2, 13]]; g.box(X, 0, Z - .5, 62, .19, 11.4, { l: L.plaza, us: 4, ink: false }); g.box(X, 0, Z + 25.2, 62, .18, 9, { l: L.plaza, us: 4, ink: false }); g.box(X, 0, Z - 26.2, 62, .18, 9, { l: L.plaza, us: 4, ink: false });
      for (const [a, b] of rows) { props.add('rowA', X + a, .19, Z + b); solid(X + a, Z + b, 19.9, 11.7, 8); for (const s of [-1, 1]) { solid(X + a - 4.4, Z + b + s * 6.6, 1.5, .8, .8); solid(X + a + 1.2, Z + b + s * 6.6, 1.4, 1, .8); light(X + a - 4.7, 2.75, Z + b + s * 6.3, [1, .36, .18], 1.7, 3.2, .3); light(X + a + .1, 2.75, Z + b + s * 6.3, [1, .36, .18], 1.7, 3.2, .3); light(X + a - 2.3, 1.9, Z + b + s * 5.6, [1, .74, .42], 2.6, 5, .4); light(X + a + 7.3, 2.0, Z + b + s * 6, [1, .78, .48], 1.5, 4, .3); } }
      for (let k = -4; k <= 4; k++) { const x = X + k * 5.1; wire(x, 6.3, Z - 7.6, x, 6.3, Z + 6.6, .8); for (let e = -2; e <= 2; e++) lantern(x, 5.25 + Math.abs(e) * .17, Z - .5 + e * 2.4, .27, [C.red, hex(0xf0e2c0), hex(0xf0a030)][(k + e + 20) % 3]); }
      for (const x of [-29, 29]) { prop('toriiA', X + x, Z - .5, Math.PI / 2, .19, 1.25); for (const s of [-1, 1]) solid(X + x, Z - .5 + s * 3.9, .6, .6, 6); } for (const [k, x, z, r] of [['benchA', -21.8, -5.2, 0], ['benchA', 21.8, 4.2, Math.PI], ['potTreeA', -23.6, -5.4, 0], ['potTreeA', 23.6, 4.4, 0], ['chalkA', -14.2, 2.4, .4], ['chalkA', 3.6, -3.6, -.3], ['bikeA', -.2, 3.9, 1.6], ['barrelA', 21.4, -4.9, 0], ['crateB', -21.3, 4.6, .3]]) { prop(k, X + x, Z + z, r, .19); solid(X + x, Z + z, k === 'benchA' ? 1.7 : .8, .7, .8, .19); }
      solid(X, Z - .5, 62, 10.2, .03); solid(X, Z + 24, 44, 4, .03); solid(X, Z - 25, 44, 4, .03); spot('home', X + 17.55, Z - 6.9, .19, 0); SITES.push({ n: 'Дом Демида и Давида', x: X + 17.55, z: Z - 6.9, ic: '家', c: '#2f7a8a', k: 'place', id: 'home' }); SITES.push({ n: 'Лавочный переулок', x: X - 8, z: Z, ic: '灯', c: '#b8563a', k: 'place' });
      for (const a of [-27, 27]) for (const b of [-13, 12]) tree(X + a, Z + b, 1.3, a * b > 0 ? 'pink' : 'green'); lamp(X - 24, Z + 27, 0); lamp(X + 24, Z + 27, 2); bush(X - 25.5, Z + 24, 1); bush(X + 25.5, Z - 24, 1);
    },
    '7,1'(X, Z) { // school
      put('school', X, Z - 18, 0, { c: TI[0] }); kit.school.list.pop(); props.add('schoolA', X, .15, Z - 17.5); light(X, 17.3, Z - 13.4, [1, .9, .7], 4.4, 0, 0); for (const a of [-2.4, 2.4]) light(X + a, 3.2, Z - 11.4, [1, .78, .46], 1.8, 5, .2); solid(X, Z - 10.9, 7.4, 2.2, .40, .15); for (const a of [-3.1, -1.05, 1.05, 3.1]) solid(X + a, Z - 9.7, .45, .45, 4, .15);
      for (const s of [-1, 1]) { props.add('goalA', X + s * 16.8, .16, Z + 13, s * Math.PI / -2); solid(X + s * 17.6, Z + 13, 1.7, 5.3, .3, .1); solid(X + s * 4.6, Z + 27, 1.1, 1.1, 3); light(X + s * 4.6, 3.1, Z + 27, [1, .85, .6], 2, 5); } props.add('gateSch', X, .15, Z + 27); const ln = (x, z, w, d) => g.box(X + x, .205, Z + z, w, .012, d, { c: hex(0xf6efe0), ink: false, faces: 16 }); ln(0, -3.5, 33, .12); ln(0, 19.5, 33, .12); ln(-16.5, 8, .12, 23); ln(16.5, 8, .12, 23); ln(0, 8, .12, 23); for (let a = 0; a < 20; a++) { const t = a / 20 * TAU; ln(Math.cos(t) * 4, 8 + Math.sin(t) * 4, .55, .12); }
      wall(X - 17, Z + 27, 22, .5); wall(X + 17, Z + 27, 22, .5); wall(X - 27.7, Z + 8, .5, 38); wall(X + 27.7, Z + 8, .5, 38); g.box(X, .16, Z + 8, 40, .05, 26, { l: L.dirt, us: 5, ink: false }); for (const [a, b] of [[-14, -3], [14, -3]]) { g.box(X + a, .15, Z + 8 + b, .16, 3, .16, { c: C.white }); g.box(X + a, 3, Z + 8 + b, .1, 1.3, 2, { c: C.white }); solid(X + a, Z + 8 + b, .3, .3, 3); } beacon('b4', X, Z + 8); for (const a of [-22, 22]) { tree(X + a, Z + 22, 1.3, 'pink'); tree(X + a, Z + 12, 1.2, 'pink'); tree(X + a, Z + 1, 1.2, 'pink'); }
      spot('r1', X - 20, Z - 9.5); spot('r2', X + 21, Z - 9.5); spot('r3', X - 18, Z + 24); spot('radio', X + 6.2, Z - 9.4); crate(X + 25, Z - 8); crate(X - 25, Z + 17); vending(X + 9, Z - 11, 0); bench(X + 8, Z + 24); lamp(X - 8, Z - 7, 0); lamp(X + 8, Z + 20, 2);
    },
  };
  const parkCell = (X, Z, i, j) => { const hut = (i + j) % 2 === 0; if (hut) { const k = R.pick(['med1', 'med2', 'med1b', 'towerA', 'towerA']); put(k, X + 17, Z - 17, 0); light(X + 17, 2.8, Z - 10, [1, .78, .48], 1.5, 5, .3); } for (let k = 0; k < 15; k++) { const a = R() * TAU, r = 10 + R() * 17; if (hut && Math.abs(Math.cos(a) * r - 17) < 10 && Math.abs(Math.sin(a) * r + 17) < 8.5) continue; tree(X + Math.cos(a) * r, Z + Math.sin(a) * r, 1 + R() * .7, R.pick(['pink', 'pink', 'pink', 'pink', 'green'])); } for (let k = 0; k < 10; k++) { bush(X + R.range(-27, 27), Z + R.range(-27, 27), .8 + R() * .6); flowers(X + R.range(-27, 27), Z + R.range(-27, 27)); flowers(X + R.range(-27, 27), Z + R.range(-27, 27)); } g.box(X, .15, Z, 5, .03, 64, { l: L.dirt, us: 5, ink: false, faces: 16 }); g.box(X, .15, Z, 64, .035, 5, { l: L.dirt, us: 5, ink: false, faces: 16 }); for (const [a, b] of [[4, 8], [-4, -9]]) bench(X + a, Z + b, 1); crate(X + R.range(6, 20), Z + R.range(6, 20)); bin(X - 4, Z + 4); lamp(X + 4, Z - 4, 3); lamp(X - 4, Z + 20, 1); lamp(X + 20, Z + 4, 2); if ((i + j) % 2) vending(X - 5, Z - 6, 1); };
  // a row of old houses shoulder to shoulder, fronts to the south
  const rowS = (X, z, list, x0 = -29) => { let x = x0; list.forEach((k, n) => { if (typeof k === 'number') { x += k; return; } const w = kit[k].fw; put(k, X + x + w / 2, z, 0, { c: HT[(n * 3 + 1) % HT.length] }); x += w + .15; }); };
  const hall = (x, z, w, d, c) => { const e = .7, y0 = 3.5, y1 = 5.6, h = d / 2 + e, x0 = x - w / 2 - e, x1 = x + w / 2 + e; for (let a = 0; a <= w; a += w / 5) for (const s of [-1, 1]) { g.box(x - w / 2 + a, .15, z + s * d / 2, .30, 3.5, .30, { c: C.wood || hex(0x7a5038), l: L.wood }); g.box(x - w / 2 + a, .15, z + s * d / 2, .5, .35, .5, { l: L.stone, us: 2 }); solid(x - w / 2 + a, z + s * d / 2, .45, .45, 3.4); }
    for (const s of [-1, 1]) { g.box(x, 3.35, z + s * d / 2, w + 1, .24, .26, { l: L.wood, c: hex(0x7a5038) }); const A = [x0, y0 - .12, z + s * h], B = [x1, y0 - .12, z + s * h], D = [x1, y1, z], E = [x0, y1, z], n = [0, .86, s * .5], uv = [[x0 / 3, 0], [x1 / 3, 0], [x1 / 3, h / 3], [x0 / 3, h / 3]]; g.quad(...(s > 0 ? [A, B, D, E] : [B, A, E, D]), n, s > 0 ? uv : [uv[1], uv[0], uv[3], uv[2]], c, L.tile); g.quad(...(s > 0 ? [B, A, E, D] : [A, B, D, E]), n.map(v => -v), s > 0 ? [uv[1], uv[0], uv[3], uv[2]] : uv, hex(0x8a6448), L.wood); g.box(x, y0 - .24, z + s * h, w + 2 * e, .16, .14, { c: hex(0x5a3a2c) }); }
    g.box(x, y1 - .1, z, w + 2 * e, .26, .34, { c: hex(0x4a4248) }); for (let a = 0; a <= w; a += w / 5) { g.box(x - w / 2 + a, 3.5, z, .2, 1.9, .2, { c: hex(0x6a4632) }); g.box(x - w / 2 + a, 3.46, z, .2, .2, d, { c: hex(0x6a4632) }); } for (let a = w / 10; a < w; a += w / 5) for (const s of [-1, 1]) lantern(x - w / 2 + a, 3.0, z + s * (d / 2 + .3), .30, (a / w * 5 | 0) % 2 ? C.red : hex(0xf0dcb0)); };
  const fishMarket = (X, Z) => { const q = rng(6767), P = (k, x, z, r = 0, y = .15, s) => props.add(k, X + x, y, Z + z, r, s); rowS(X, Z - 23, ['hsC', 'hsE', 'hsB', .8, 'hsH', 'hsF']); hall(X, Z + 1, 40, 8, hex(0x5a86a8));
    for (let a = -17; a <= 17; a += 4.25) for (const s of [-1, 1]) { if (Math.abs(a) < 1) continue; P('stallA', a, 1 + s * 1.5, s > 0 ? 0 : Math.PI); solid(X + a, Z + 1 + s * 1.7, 2.8, 1.5, 1); P('fishBx', a + 1.0, 1 + s * 3.0, q() * .5); P('fishBx', a + .1, 1 + s * 3.1, q() * .5); if (q() < .5) P('fishBx', a + .55, 1 + s * 3.05, q() * .4, .43); } for (const a of [-19, 19]) { P('iceBox', a, 1, Math.PI / 2); solid(X + a, Z + 1, .7, 1.4, 1); }
    for (const [k, x, z, r] of [['fishDr', -24, 12, 0], ['fishDr', -21, 12, .1], ['fishDr', -24, 15, 0], ['fishDr', -21, 15, -.1], ['netsA', -14, 14, .1], ['netsA', -11.5, 14.4, -.1], ['netsA', 13, 15, .2], ['crabP', 17, 13, 0], ['crabP', 18.6, 13.2, .1], ['crabP', 17.8, 13.1, 0, .85], ['crabP', 17, 15, .2], ['buoyA', 21, 13, 0], ['buoyA', 22, 14, 1], ['buoyA', 21.4, 15, 2], ['ropeC', 14.6, 12, 1], ['anchorA', 24, 11, .5], ['oarsA', -8, 14, 0], ['tableA', 3, 14, 0], ['stoolA', 2, 15, 0], ['stoolA', 4, 15, 0], ['stoolA', 3, 13, 0], ['tableA', -2, 16, .3], ['stoolA', -3, 17, 0], ['stoolA', -1, 15, 0]]) { P(k, x, z, r, typeof z === 'number' && k === 'crabP' && x === 17.8 ? .85 : .15); if (k === 'stoolA') { const T = x < 0.5 ? [-2, 16] : [3, 14]; stand(q() < .6 ? 'eat' : 'sit', X + x, .15, Z + z, Math.atan2(T[0] - x, T[1] - z), { a: [12, 8, 2, 6, 9][q() * 5 | 0] }); } if (/fishDr|nets|table/.test(k)) solid(X + x, Z + z, 1.9, .7, 1.2); }
    P('boatA', 8, 21, .25, .62, 1.7); for (const a of [-2, 2]) g.box(X + 8 + a, .15, Z + 21 - a * .25, .4, .55, 1.9, { l: L.wood, c: hex(0x7a5038) }); solid(X + 8, Z + 21, 7, 2.4, 1.6); P('boatA', -14, 22, -.2, .55, 1.4); for (const a of [-1.6, 1.6]) g.box(X - 14 + a, .15, Z + 22 + a * .2, .35, .48, 1.6, { l: L.wood, c: hex(0x7a5038) }); solid(X - 14, Z + 22, 6, 2.1, 1.4); for (const [x, z] of [[-27, -12], [27, -12], [-27, 7], [27, 7]]) P('umbO', x, z, q() * 6);
    for (let a = -24; a < 24; a += 12) wire(X + a, 5.2, Z - 17, X + a + 12, 5.2, Z - 3.6, .5); };
  const shipyard = (X, Z, cc) => { const q = rng(4242), P = (k, x, z, r = 0, y = .15, s) => props.add(k, X + x, y, Z + z, r, s), wood = { l: L.wood, c: hex(0x7a5038) }; rowS(X, Z - 23, ['hsA', 'hsK', 1.2], -29); for (const x of [2, 14.5]) { P('barnA', x, -22, Math.PI / 2, .15); solid(X + x, Z - 22, 8.2, 10, 6); }
    // the big boat on its cradle under the crane
    P('boatA', 2, 3, 0, 1.0, 3.1); solid(X + 2, Z + 3, 13.5, 4, 3.4); for (const a of [-4, -1.4, 1.4, 4]) { g.box(X + 2 + a, .15, Z + 3, .5, .95, 3.6, wood); for (const s of [-1, 1]) g.box(X + 2 + a, .15, Z + 3 + s * 2.2, .26, 2.1, .26, wood); } const red = hex(0xc8432e), dk = hex(0x3a3440); for (const s of [-1, 1]) { for (const a of [-3, 3]) { g.box(X + 2 + s * 9.5, .15, Z + 3 + a, .6, 9.4, .6, { c: red }); g.box(X + 2 + s * 9.5, .15, Z + 3 + a, 1.2, .5, 1.2, { c: dk }); solid(X + 2 + s * 9.5, Z + 3 + a, .9, .9, 9); } g.box(X + 2 + s * 9.5, 8.9, Z + 3, .7, .7, 7.2, { c: red }); g.box(X + 2 + s * 9.5, 5, Z + 3, .3, .3, 6, { c: red }); }
    g.box(X + 2, 9.5, Z + 3, 21.5, 1, 1.1, { c: red }); g.box(X + 4.5, 8.5, Z + 3, 1.6, 1, 1.5, { c: hex(0xe8b030) }); g.box(X + 4.5, 5.2, Z + 3, .08, 3.3, .08, { c: dk }); g.box(X + 4.5, 4.7, Z + 3, .4, .55, .2, { c: dk }); light(X + 2, 9.2, Z + 6.8, [1, .82, .5], 3, 10, .7);
    let n = 0; for (const [x, z, h] of [[-23, -8, 2], [-23, -4.6, 1], [-23, 12, 2], [-23, 15.4, 2], [-14, 22, 1], [23, 20, 2]]) for (let y = 0; y < h; y++) { P(['contR', 'contB', 'contY', 'contG', 'contW'][n++ % 5], x, z, y % 2 ? Math.PI : 0, .15 + y * 2.6); if (!y) solid(X + x, Z + z, 8, 2.5, 2.6 * h); }
    for (const [k, x, z, r, w] of [['forkA', -14, 4, .7, 1.8], ['palA', -13, 9, 0, 1.2], ['palB', -11, 9.2, .1, 1.2], ['palA', -12, 11, .2, 1.2], ['reelA', 14, 14, .3, 1.3], ['reelA', 15.8, 14.4, .9, 1.3], ['pipeS', 20, 8, 1.57, 2.6], ['planksA', 14, -8, 0, 2], ['planksA', 14.4, -9.4, .1, 2], ['sawH', 11.6, -8.6, .3, 1], ['sawH', 10, -8, .4, 1], ['toolBx', 9, 10, .6, 0], ['toolBx', 3, 10.4, 0, 0], ['ropeC', -2, 9.6, 1, 0], ['anchorA', -8, 11, .4, 0], ['buoyA', 22, -8, 0, .8], ['buoyA', 23, -7, 1, .8], ['netsA', 23, -11, 1.4, 1], ['tyresA', -15, 14, 1, 1], ['ladderA', 7, 6.4, 0, 0]]) { P(k, x, z, r); if (w) solid(X + x, Z + z, w, w * .8, 1.2); } };
  const portCell = (X, Z, i, j) => {
    const cc = [0xc8543a, 0x3a78a8, 0x4a9a68, 0xd8a838, 0x8a5a98, 0xc8c0b0]; let dry = 0; const cont = (x, z, y, ax) => { if (dry) { R.pick(cc); R(); return; } prop(['contR', 'contB', 'contG', 'contY', 'contW', 'contB'][cc.indexOf(R.pick(cc))], x, z, (ax ? Math.PI / 2 : 0) + (R() < .5 ? Math.PI : 0), y); solid(x, z, ax ? 2.5 : 8, ax ? 8 : 2.5, 2.6, y); };
    if (i === 7 && j === 7) { for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) cont(X + s * 22, Z - 20 + k * 12, .15, 1); cont(X + s * 22, Z - 14, 2.75, 1); } beacon('b3', X, Z); spot('oni', X, Z + 12); lamp(X - 14, Z - 14, 1); lamp(X + 14, Z + 14, 3); lamp(X + 14, Z - 14, 3); lamp(X - 14, Z + 14, 1); }
    else if (i === 6 && j === 6) { put('ware', X + 8, Z - 8, 0, { c: TI[0] }); put('ware', X - 16, Z - 10, 0, { c: TI[2] }); wallSign(X + 5, 5.4, Z + 1, 0, 8, 2, SIGN.h[21]); light(X + 12.8, 3, Z + 2.4, [1, .75, .45], 2.4, 8, .8); spot('rin', X + 9.5, Z + 3.4, .15, 0); parked.push({ x: X + 9, z: Z + 11, r: 1.57 }); parked.push({ x: X + 15, z: Z + 11, r: 1.57 }); crate(X - 14, Z + 3); crate(X - 15.2, Z + 3); crate(X - 14.6, Z + 3, .95); lamp(X - 12, Z + 12, 0); vending(X - 4.5, Z + 2.2, 0); }
    else { dry = i === 7 && j === 6 || i === 6 && j === 7; if (dry) (i === 7 ? fishMarket : shipyard)(X, Z, cc); for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) if (R() < .78) { const x = X - 21 + a * 14, z = Z - 18 + b * 18, ax = R() < .4; cont(x, z, .15, ax); const two = R() < .6, d0 = dry; if (two) cont(x, z, 2.75, ax); if (R() < .3) { dry = d0 || !two; cont(x, z, 5.35, ax); dry = d0; } } crate(X + 7, Z + 9); crate(X - 7, Z - 9); bin(X, Z); lamp(X + 7, Z - 9, 3); lamp(X - 7, Z + 9, 1); }
    if (i === 8) { for (const s of [-1, 1]) for (const a of [18, 27]) g.box(X + a, .15, Z + s * 7, 1.1, 22, 1.1, { c: C.red }); for (const s of [-1, 1]) solid(X + 22.5, Z + s * 7, 10, 1.2, 20); g.box(X + 22, 22, Z, 13, 1.6, 17, { c: C.red }); g.box(X + 26, 23.5, Z, 46, 1.6, 2.4, { c: C.red }); g.box(X + 12, 25, Z, 3.4, 2.6, 3, { l: L.glass, k: 1, win: 1 }); light(X + 46, 25, Z, [1, .2, .1], 4, 0, 0); }
  };

  const free = (x, z, r) => { let ok = true; near(x - r, z - r, x + r, z + r, s => { if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1) ok = false; }); if (ok) for (const k in POI) { const p = POI[k]; if (Math.hypot(p.x - x, p.z - z) < 3.2 + r) return false; } return ok; };
  const lawn = (x, z, rx, rz, n = 14, y = .15) => { const ph = R() * 9, P = i => { const a = i / 40 * TAU, k = 1 + .16 * Math.sin(a * 3 + ph) + .08 * Math.sin(a * 5 - ph); return [x + Math.cos(a) * rx * k, y + .02, z + Math.sin(a) * rz * k]; }; for (let i = 0; i < 40; i += 2) { const a = P(i), b = P(i + 1), c = P(i + 2), o = [x, y + .02, z], uv = p => [p[0] / 7, p[2] / 7]; g.quad(o, c, b, a, [0, 1, 0], [uv(o), uv(c), uv(b), uv(a)], [.60, .70, .56], L.grass); } { const Q = rng(Math.abs(x * 71 + z * 13) | 0), m = Math.round((rx + rz) * 2.4); for (let i = 0; i < m; i++) { const [a, , b] = P((i + Q() * .7) / m * 40), e = .93 + Q() * .07; lv.tuft(Q, x + (a - x) * e, y, z + (b - z) * e, .42 + Q() * .28, .15 + Q() * .16, TL.grass, Q() < .5 ? C.green[1] : C.deep[1]); } } /* blades hide the rim */ for (let i = 0; i < n * 3; i++) { const a = R() * TAU, d = Math.sqrt(R()) * .98; lv.tuft(R, x + Math.cos(a) * rx * d, y, z + Math.sin(a) * rz * d, .5 + R() * .35, .16 + R() * .26, TL.grass, R() < .5 ? C.green[1] : C.deep[1]); } };
  // street furniture: traffic lights on corners, hydrants, bicycles, market yards
  const street = (X, Z, D, key) => {
    const put2 = (k, x, z, r, w = .8, d = w, h = 1) => { if (!free(x, z, Math.max(w, d) / 2 + .15)) return false; prop(k, x, z, r, .15, k === 'potTreeA' ? .78 : 1); solid(x, z, w, d, h); return true; };
    if (D === 'neon' || D === 'station' || D === 'apart' || key === '4,4') { put2('traffic', X - 30.9, Z - 30.9, Math.PI, .6, .6, 5); put2('traffic', X + 30.9, Z + 30.9, 0, .6, .6, 5); for (const s of [-1, 1]) { put2('hydrant', X + s * 24.5, Z + s * 31.1, s > 0 ? 0 : Math.PI, .45); for (let k = 0; k < 4; k++) put2('bollard', X + s * 31.3, Z - s * (25 + k * 1.3), 0, .25, .25, .9); if (R() < .7) put2('bikeA', X - s * 13 + R() * 4, Z + s * 29.2, .1, 1.7, .5); if (R() < .6) put2('planterA', X + s * 2, Z + s * 28.7, s > 0 ? 0 : Math.PI, 1.3, .5, .7); if (R() < .6) put2('dumpA', X + s * 21, Z - s * 2.2, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1, 1.8, 1.1); } }
    if (D === 'old' || D === 'home' || D === 'apart') { const n = D === 'old' ? 1 : .55; if (R() < n) put2('laundryA', X + (R() < .5 ? -9 : 9), Z + (R() < .5 ? -2.4 : 2.4), R() < .5 ? 0 : Math.PI, 4.2, .8, 2.2); }
    if (D === 'old' || D === 'park' || key === '4,4') { // a small market
      const m = key === '4,4' ? 4 : D === 'old' ? 3 : 1; for (let k = 0; k < m; k++) for (let t = 0; t < 8; t++) { const s = R() < .5 ? 1 : -1, o = R.range(-24, 24), v = R() < .5, x = X + (v ? s * 28.9 : o), z = Z + (v ? o : s * 28.9), r = v ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : s > 0 ? 0 : Math.PI; if (!free(x, z, 1.7)) continue; prop('stallA', x, z, r); solid(x, z, v ? 1.8 : 2.8, v ? 2.8 : 1.8, 2.2); light(x + Math.sin(r) * .95, 2.0, z + Math.cos(r) * .95, [1, .7, .38], 1.8, 5, .5); const e = [Math.cos(r), -Math.sin(r)]; for (const [k2, o2, w] of [['barrelA', 1.95, .8], ['crateB', -1.95, .8], ['potsA', 2.7, .8]]) put2(k2, x + e[0] * o2, z + e[1] * o2, r + R(), w); break; }
      if (R() < .8) put2('cartA', X + R.range(-20, 20), Z + (R() < .5 ? 1 : -1), R() < .5 ? .1 : 3.2, 2.6, 1.6, 1); if (R() < .8) put2('barrelB', X + R.range(-22, 22), Z + (R() < .5 ? 2 : -2), R() * 6, 1.1, .9); if (R() < .8) put2('tableA', X + R.range(-20, 20), Z + (R() < .5 ? 1.6 : -1.6), 0, 2, .8, .7); }
    if (D !== 'port' && D !== 'park') for (let k = 0; k < 5; k++) { const s = R() < .5 ? 1 : -1, o = R.range(-24, 24); put2(R.pick(['potTreeA', 'planterA', 'potsA', 'potTreeA']), X + o, Z + s * 28.35, s > 0 ? 0 : Math.PI, .8, .6); }
    if (D === 'port') for (let k = 0; k < 6; k++) put2(R.pick(['barrelA', 'dumpA', 'barrelB', 'crateB']), X + R.range(-26, 26), Z + R.range(-26, 26), R() * 6, 1.3);
  };
  // everything that grows: courtyards become gardens, pavements get rows of trees, lawns get grass and flowers
  const green = (X, Z, D, key) => {
    const mix = { old: ['pink', 'green', 'deep', 'green', 'pink', 'green', 'maple', 'green'], park: ['green', 'deep', 'green', 'green', 'maple', 'green', 'pink', 'deep', 'green'], home: ['green', 'green', 'deep', 'green', 'pink', 'deep', 'green', 'maple', 'green', 'green'], neon: ['green', 'deep', 'green'], station: ['green', 'green', 'deep', 'green', 'pink', 'green'], apart: ['green', 'deep', 'green', 'deep', 'green', 'green', 'pink'], school: ['pink', 'green', 'green', 'green'], port: ['deep', 'green'] }[D], put1 = (x, z, s, r = 1.3) => free(x, z, r) && (tree(x, z, s, R.pick(mix)), true);
    if (D === 'port') { for (let k = 0; k < 14; k++) { const s = R() < .5 ? 1 : -1, a = R.range(-27, 27); if (R() < .5) put1(X + a, Z + s * 29.4, .9); else put1(X + s * 29.4, Z + a, .9); } for (let k = 0; k < 8; k++) { const x = X + R.range(-27, 27), z = Z + R.range(-27, 27); if (free(x, z, .4)) lv.tuft(R, x, .15, z, .8, .5, TL.grass, C.deep[1]); } return; }
    const yard = !WIND[key] && !key.match(/^(4,4|4,2|1,1|7,1|3,7|7,4|2,4)$/) && D !== 'park' && D !== 'home';
    if (yard) { // garden inside the block: lawns around a paved cross
      for (const [a, b] of [[-14.5, -6.6], [14.5, -6.6], [-14.5, 6.6], [14.5, 6.6]]) { lawn(X + a, Z + b, 10.6, 4.3, D === 'old' ? 34 : 24); let n = D === 'old' ? 4 : 3; for (let t = 0; t < 14 && n; t++) if (put1(X + a + R.range(-9, 9), Z + b + R.range(-3.4, 3.4), .8 + R() * .5, 1.7)) n--; for (let k = 0; k < 3; k++) { const x = X + a + R.range(-9.5, 9.5), z = Z + b + R.range(-3.6, 3.6); if (free(x, z, .7)) k === 1 ? bush(x, z, .8 + R() * .5) : flowers(x, z); } }
      for (const s of [-1, 1]) { if (free(X + s * 5.5, Z - 2.4, .9)) bench(X + s * 5.5, Z - 2.4); if (D === 'old') { const x = X + s * 3.4, z = Z + 2.6; if (free(x, z, .5)) { const c = hex(0xd8d0c4); g.cyl(x, .15, z, .34, .25, { l: L.stone, c, seg: 8 }); g.cyl(x, .4, z, .14, .8, { l: L.stone, c, seg: 8 }); g.box(x, 1.2, z, .62, .14, .62, { l: L.stone, c }); g.box(x, 1.34, z, .36, .36, .36, { k: 3, c: hex(0xffd890) }); g.cyl(x, 1.7, z, .52, .34, { l: L.stone, c, r2: .08, seg: 4 }); light(x, 1.5, z, [1, .7, .36], 1.6, 4.5, .4); solid(x, z, .6, .6, 1.9); } } }
    }
    // rows along the pavement
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const o = -24 + k * 8 + R.range(-1, 1), t = D === 'neon' || D === 'station' ? .66 : .82; if (R() < (D === 'neon' ? .6 : .8)) for (const [x, z] of [[X + o, Z + s * 30.5], [X + s * 30.5, Z + o]]) if (free(x, z, .75)) { if (D !== 'park' && D !== 'home') { g.box(x, .15, z, 1.5, .1, 1.5, { l: L.stone, us: 2 }); g.box(x, .25, z, 1.26, .015, 1.26, { l: L.grass, us: 3, ink: false, faces: 16 }); } if (R() < .72) tree(x, z, t + R() * .2, R.pick(mix), .25); else { bush(x, z, .62, 'green', .25); } flowers(x + .3, z + .2, .25, 2); } }
    if (D === 'home' || D === 'park' || D === 'school') { const n = D === 'park' ? 260 : 150; for (let k = 0; k < n; k++) { const x = X + R.range(-28, 28), z = Z + R.range(-28, 28); if ((D === 'park' && (Math.abs(x - X) < 2.8 || Math.abs(z - Z) < 2.8)) || !free(x, z, .25) || (key === '1,1' && Math.abs(x - X) < 6) || (D === 'school' && z - Z < 22)) continue; k % 9 === 0 ? flowers(x, z) : lv.tuft(R, x, .15, z, .6 + R() * .4, .26 + R() * .3, TL.grass, R() < .5 ? C.green[1] : C.deep[1]); } let m = D === 'park' ? 7 : 4; for (let t = 0; t < 30 && m; t++) { const x = R.range(-25, 25), z = R.range(-25, 25); if (Math.abs(x) < 4 || Math.abs(z) < 4 || D === 'school') continue; if (put1(X + x, Z + z, .9 + R() * .6, 2.1)) m--; } }
    if (key === '4,4') for (let k = 0; k < 40; k++) { const a = R() * TAU, d = 18 + R() * 9, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; if (k < 9 && free(x, z, 1.2)) { lawn(x, z, 2.4, 2, 9); tree(x, z, .8, 'pink'); flowers(x + 1.2, z); } }
    if (key === '4,2') for (const [a, b] of [[-20, 9], [26, 14], [-27, -2]]) if (free(X + a, Z + b, .6)) { lawn(X + a, Z + b, 2.6, 2.2, 12); flowers(X + a, Z + b); }
  };

  // each block starts from its own number, so rebuilding one never moves chests or trees in another
  const SEEDS = [20261,-1044594433,1298759608,-237986559,-1491078829,-393499410,-1150214704,-1546926422,1126454022,1317034880,31807998,1907588878,-1172237023,1312650627,-1599581968,-1194448619,-822951267,862835434,-566927827,-238472184,-2114322439,-2019817390,-835567874,15652469,-568637337,-1141105340,836498237,865560704,-117528884,746099941,-1217007090,-1973722384,-335222895,-647680607,1028700382,2042940501,-1962954037,169506337,-742980460,1788866375,-321521153,262112599,-1152498062,1554518379,625377597,-609231276,370458140,-770819042,557380174,-176606220,-440275335,375479599,-233955198,-1582795250,330867130,-81325215,661669489,-275375620,873995166,818475600,-582225194,-2072598855,-685618651,-1251425060,-1027208205,1954056421,655506351,-2069148156,-599743358,531472058,-288856406,-1229490964,1237241316,1394186177,1182636456,1072909432,1238345299,-481733453,-1769376426,193402578,-747231980,-871783577]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { R.at(SEEDS[j * N + i]);
    g = new Geo(); lv = new Leaves(); const X = cx(i), Z = cx(j), D = zone = district(i, j), old = D === 'old', key = i + ',' + j, T = { ink: false };
    const top = D === 'park' ? L.grass : old || key === '4,4' || D === 'station' ? L.plaza : D === 'port' && key !== '7,6' ? L.pave : D === 'port' ? L.plaza : L.pave;
    g.box(X, 0, Z, 64, .15, 64, { l: L.concrete, tl: top, us: old || D === 'station' ? 5 : 4, tk: D === 'park' ? 0 : 2, tc: top === L.plaza ? [.9, .87, .84] : top === L.grass ? [.68, .78, .62] : [.84, .85, .90] });
    // roads on the west and north side; the last column and row close the grid
    const road = (x, z, vert, mode = 0) => { const zeb = 5, hl = 32; if (mode) { const w = vert ? RW : hl, d = vert ? hl : RW; g.quad([x - w, 0, z + d], [x + w, 0, z + d], [x + w, 0, z - d], [x - w, 0, z - d], [0, 1, 0], [[0, 0], [w / 2.5, 0], [w / 2.5, d / 2.5], [0, d / 2.5]], mode === 2 ? hex(0xffc4d4) : W, L.plaza, mode === 2 ? 2 : 0); return; } const q = (o, len, l, u, k = 2) => { const a = vert ? [x - RW, z + o + len] : [x + o, z + RW], b = vert ? [x + RW, z + o + len] : [x + o + len, z + RW], c = vert ? [x + RW, z + o] : [x + o + len, z - RW], d = vert ? [x - RW, z + o] : [x + o, z - RW]; const uv = l === L.road ? (vert ? [[0, 0], [1, 0], [1, len / 16], [0, len / 16]] : [[0, 0], [0, len / 16], [1, len / 16], [1, 0]]) : (vert ? [[0, 0], [2, 0], [2, 1], [0, 1]] : [[0, 0], [0, 1], [2, 1], [2, 0]]); g.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [c[0], 0, c[1]], [d[0], 0, d[1]], [0, 1, 0], uv, W, l, k); }; q(-hl, zeb, L.zebra); q(-hl + zeb, 64 - 2 * zeb, L.road); q(hl - zeb, zeb, L.zebra); };
    const junction = (x, z) => g.quad([x - RW, 0, z + RW], [x + RW, 0, z + RW], [x + RW, 0, z - RW], [x - RW, 0, z - RW], [0, 1, 0], [[0, 0], [4, 0], [4, 4], [0, 4]], W, L.asphalt, 2);
    const wx = X - 40, nz = Z - 40;
    if (isCanal(i, j)) { // an old stone canal: big trees, shrubs hanging over the walls, rope posts, poles with wires, an arched red bridge
      canals.push([X, nz, 64, 11]); const far = D === 'port'; for (const s of [-1, 1]) {
        g.box(X, -3, nz + s * 6.75, 64, 3.15, 2.5, { l: L.stone, us: 4, tl: L.plaza }); for (const o of [-17.75, 17.75]) g.box(X + o, .15, nz + s * 5.66, 28.5, .16, .42, { l: L.stone, us: 3, c: hex(0xb4a48c) }); // low kerb
        rope(X - 31.5, nz + s * 5.95, X - 4, nz + s * 5.95); rope(X + 4, nz + s * 5.95, X + 31.5, nz + s * 5.95); solid(X - 17.8, nz + s * 5.7, 28, .7, 1.5); solid(X + 17.8, nz + s * 5.7, 28, .7, 1.5);
        for (let k = 0; k < 5; k++) { const x = X - 26 + k * 13 + (s > 0 ? 0 : 5), z = nz + s * 10.6, kd = D === 'old' ? ['pink', 'green', 'green', 'deep', 'green'][k] : ['green', 'deep', 'green', k % 2 ? 'pink' : 'deep', 'green'][k]; if (Math.abs(x - X) < 31) { tree(x, z, 1.0 + R() * .22, k === (s > 0 ? 1 : 2) ? 'green' : kd, .15, k === (s > 0 ? 1 : 2) ? 12 : 0); if (R() < .75) bush(x + 1.5, z + .3 * s, .9 + R() * .4, 'green'); if (R() < .5) bush(x - 1.6, z + .5 * s, .7 + R() * .3); } }
        for (let k = 0; k < 9; k++) { const x = X + R.range(-30, 30); if (Math.abs(x - X) < 4) continue; const w = .7 + R() * .9; lv.clump(R, x, -.75 + R() * .4, nz + s * 5.42, w, .85, .34, 13, .42, C.green[0], C.green[1]); lv.clump(R, x + (R() - .5), .22, nz + s * 5.5, w * .8, .26, .26, 6, .30, C.deep[0], C.deep[1]); } // ivy over the edge
        for (let k = 0; k < 2; k++) { const x = X + (k ? 13 : -20) + R() * 5; g.beam([x, -.55, nz + s * 5.7], [x, -.55, nz + s * 5.05], .72, hex(0x5a5048)); g.beam([x, -.55, nz + s * 5.08], [x, -.55, nz + s * 5.0], .52, hex(0x1c1a1c)); } // drains
        if (!far) pole(X - 30, nz + s * 8.7);
      }
      if (!far) { for (const s of [-1, 1]) for (const o of [-1, 1]) wire(X - 30, 8.3, nz + s * 8.7 + o * .9, X + 50, 8.3, nz + s * 8.7 + o * .9, 1.3); wire(X - 30, 7.6, nz - 8.7, X - 30, 7.6, nz + 8.7, .8);
        const fx = X - 17, pn = [hex(0xe0b04a), hex(0xe8dcc0), hex(0x5f8a5c), hex(0xd8754a)], fy = z => 4.6 - .8 * (1 - ((z - nz) / 6) ** 2); for (const s of [-1, 1]) { g.cyl(fx, .15, nz + s * 6.1, .08, 4.6, { l: L.wood, c: hex(0x8a5c3c), seg: 6 }); solid(fx, nz + s * 6.1, .3, .3, 4); } for (let k = -6; k <= 6; k++) { const z = nz + k, y = fy(z), c = pn[(k + 8) % 4]; for (const e of [-1, 1]) g.quad([fx, y, z - .36 * e], [fx, y, z + .36 * e], [fx, y - .62, z + .02 * e], [fx, y - .62, z - .02 * e], [-e, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c, L.plain); if (k < 6) wires.push(fx, y, z, fx, fy(z + 1), z + 1); }
        prop('boatA', X + 15 + R() * 8, WATER + .02, nz + (R() < .5 ? 3 : -3), Math.PI / 2 + (R() - .5) * .2); for (const [k, x] of [['barrelA', 9], ['crateB', 10.2]]) { prop(k, X + x, nz + 9.3, R()); solid(X + x, nz + 9.3, .8, .8, 1); } }
      const n = 12, H = t => 1.55 * Math.sin(Math.PI * t); for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, z0 = nz - 8 + 16 * t0, z1 = nz - 8 + 16 * t1, h = Math.max(H(t0), H(t1)) + .15; g.box(X, h - .3, (z0 + z1) / 2, 5, .3, z1 - z0 + .02, { l: L.wood, us: 3, c: hex(0xffc890) }); solid(X, (z0 + z1) / 2, 5, z1 - z0 + .04, h, 0); for (const s of [-1, 1]) { g.beam([X + s * 2.5, H(t0) + 1.05, z0], [X + s * 2.5, H(t1) + 1.05, z1], .16, C.red); g.beam([X + s * 2.5, H(t0) + .6, z0], [X + s * 2.5, H(t1) + .6, z1], .1, C.red); if (k % 2 === 0) g.box(X + s * 2.5, H(t0) + .1, z0, .2, 1.15, .2, { c: C.red }); solid(X + s * 2.5, (z0 + z1) / 2, .2, z1 - z0, h + 1.2, 0); } } for (const s of [-1, 1]) for (const e of [-1, 1]) { g.box(X + s * 2.5, .1, nz + e * 8, .34, 1.5, .34, { c: C.red }); g.ball(X + s * 2.5, 1.7, nz + e * 8, .2, { c: hex(0xe0a83c), seg: 6 }); lantern(X + s * 3.1, 1.6, nz + e * 8.4, .24); }
      for (const s of [-1, 1]) g.box(X + s * 32, -3, nz, .6, 2.95, 11.2, { l: L.stone, us: 4 }); for (const s of [-1, 1]) { solid(X + s * 31.9, nz, .6, 11, 1.2); solid(X + s * 32, nz, .6, 11.2, 2.95, -3); }
    }
    { const pk = D === 'park' && i > 0, sh = i === 6 && j >= 3 && j <= 5; road(wx, Z, true, pk ? 1 : sh ? 2 : 0); if (sh) { for (let k = 0; k < 5; k++) { const z = Z - 26 + k * 13; wire(wx - 9, 6.4, z, wx + 9, 6.4, z, .9); for (let e = -2; e <= 2; e++) lantern(wx + e * 3.4, 5.4 + Math.abs(e) * .18, z, .26, e % 2 ? hex(0xf080b0) : C.red); } } }
    if (!isCanal(i, j)) road(X, nz, false, D === 'park' && j > 0 ? 1 : 0); if (D === 'park' && i && j) g.quad([wx - RW, 0, nz + RW], [wx + RW, 0, nz + RW], [wx + RW, 0, nz - RW], [wx - RW, 0, nz - RW], [0, 1, 0], [[0, 0], [3, 0], [3, 3], [0, 3]], W, L.plaza, 0); else junction(wx, nz); if (i === N - 1) { road(X + 40, Z, true); junction(X + 40, nz); } if (j === N - 1) { road(X, Z + 40, false); junction(wx, Z + 40); if (i === N - 1) junction(X + 40, Z + 40); }

    if (j === 3) { const y = RAIL.y, z = nz, cc = hex(0xe4dccc); g.box(X - 8, y - 1, z, 80, 1, 9.4, { l: L.concrete, us: 6, c: cc }); solid(X - 8, z, 80.2, 9.4, 1, y - 1).air = 1; for (const s of [-1, 1]) { solid(X - 8, z + s * 4.5, 80, .35, 1, y).air = 1; g.box(X - 8, y, z + s * 4.5, 80, 1, .35, { l: L.concrete, us: 4, c: cc }); for (const e of [-.75, .75]) g.box(X - 8, y + .02, z + s * 2.1 + e, 80, .14, .1, { c: hex(0x8a8078), ink: false }); } g.box(X - 8, y, z, 80, .03, 8, { l: L.dirt, us: 3, c: hex(0xc8b0a0), ink: false, faces: 16 }); for (let k = 0; k < 40; k++) for (const s of [-1, 1]) g.box(X - 47 + k * 2, y + .02, z + s * 2.1, .3, .07, 2.4, { c: hex(0x7a5a44), ink: false, faces: 21 }); for (const o of [-48, -24, 0, 24]) { const px = X + o; if (o === -48) for (const s of [-1, 1]) { g.box(px, 0, z + s * 7, 1.3, y - 1, 1.3, { l: L.concrete, us: 3, c: cc }); solid(px, z + s * 7, 1.3, 1.3, y); } else { g.box(px, 0, z, 1.5, y - 1, 1.1, { l: L.concrete, us: 3, c: cc }); solid(px, z, 1.5, 1.1, y); } g.box(px, y - 1.7, z, 1.6, .7, o === -48 ? 15.5 : 7.5, { l: L.concrete, us: 3, c: cc }); g.box(px, y + 1, z + 4.5, .18, 4.6, .18, { c: hex(0x6a8a84) }); g.box(px, y + 1, z - 4.5, .18, 4.6, .18, { c: hex(0x6a8a84) }); g.box(px, y + 5.4, z, .2, .2, 9.2, { c: hex(0x6a8a84) }); } for (const s of [-1, 1]) wires.push(X - 48, y + 5.2, z + s * 2.1, X + 32, y + 5.2, z + s * 2.1); if (key === '4,3') { g.roof(X, y + 4.4, z, 60, 8, 1.8, { l: L.metal, c: hex(0x8ab0c4), lift: 0, over: 1.2 }); for (const s of [-1, 1]) { for (let k = -2; k <= 2; k++) g.box(X + k * 14, y, z + s * 5.4, .3, 4.4, .3, { c: C.red }); g.box(X, y, z + s * 5.6, 60, .9, 1.8, { l: L.pave, us: 4 }); solid(X, z + s * 5.6, 60, 1.8, .9, y).air = 1; wallSign(X, y + 1.4, z + s * 6.6, s > 0 ? 0 : 2, 9, 2.25, SIGN.h[23]); } } }
    if (special[key]) special[key](X, Z);
    else if (WIND[key]) wind(X, Z, D, WIND[key]);
    else if (D === 'neon' && j === 5) lots.dense(X, Z, ['hsA', 'hsM', 'brickA', 'hsC', 'hsR', 'old4', 'cafeA', 'hsG', 'hsO', 'terrace', 'hsJ', 'hsS', 'hsH', 'hsD', 'hsN', 'old5', 'hsI'], .18);
    else if (D === 'neon') lots.dense(X, Z, ['tall1', 'brickA', 'tall2', 'tall3', 'cafeA', 'dzC', 'mid4', 'brickA', 'dzB', 'mid2', 'mid1'], .85);
    else if (D === 'station') lots.dense(X, Z, ['dzA', 'dzB', 'dzC', 'dzD', 'mid1', 'cafeA', 'hsC', 'brickA', 'dzB', 'dzA', 'mid3', 'hsR', 'mid4', 'dzD', 'hsO', 'dzC', 'old4', 'hsS'], .5);
    else if (D === 'apart') lots.dense(X, Z, j === 5 || j === 6 ? ['hsA', 'hsK', 'brickA', 'hsC', 'hsF', 'hsR', 'cafeA', 'hsG', 'hsQ', 'terrace', 'hsJ', 'hsO', 'hsH', 'hsD', 'hsS', 'hsI', 'hsL', 'old4'] : ['mid1', 'dzD', 'hsM', 'dzB', 'mid2', 'cafeA', 'dzC', 'hsR', 'terrace', 'dzA', 'mid4', 'hsA', 'hsO', 'dzB', 'brickA', 'dzD', 'hsG', 'hsS'], .3);
    else if (old) { lots.dense(X, Z, ['old1', 'hsK', 'hsA', 'terrace', 'hsN', 'hsG', 'old4', 'hsC', 'hsQ', 'old5', 'hsJ', 'med1', 'hsT', 'hsD', 'med2b', 'hsF', 'cafeA', 'hsB', 'hsP', 'towerA', 'old2'], 0); }
    else if (D === 'park') parkCell(X, Z, i, j);
    else if (D === 'port') portCell(X, Z, i, j);
    else {
      g.box(X, .15, Z, 57, .02, 57, { l: L.grass, us: 7, c: [.66, .76, .60], ink: false, faces: 16 });
      for (const a of [-18.5, 0, 18.5]) for (const s of [-1, 1]) {
        const f = s > 0 ? 0 : 2; let wide = false; if (R() < .92) { const k = R() < .4 ? R.pick(['med1', 'med1b', 'med2', 'med2b', 'terrace']) : R.pick(['hsB', 'hsE', 'hsI', 'hsF', 'hsD', 'old1', 'old3', 'hsL', 'hsP', 'hsT', 'hsK', 'hsQ', 'hsN']); wide = kit[k].fw > 10.3; put(k, X + a - (wide ? .6 : 1.8), Z + s * 14, f); light(X + a - 1.8, 2.8, Z + s * 20, [1, .78, .48], 1.5, 4.5, .3); g.box(X + a - 1.8, .16, Z + s * 23.4, 1.9, .04, 9, { l: L.pave, us: 4, ink: false, faces: 16 }); } else { tree(X + a, Z + s * 15, 1.6, R.pick(['green', 'green', 'deep', 'pink'])); crate(X + a + 4, Z + s * 18); }
        if (!wide && R() < .5) garage(X + a + 6.8, Z + s * 13, f); else { tree(X + a + 7, Z + s * 22, .85 + R() * .4, R.pick(['green', 'green', 'maple', 'green', 'deep', 'pink'])); flowers(X + a + 5.5, Z + s * 20); } for (let k = 0; k < 4; k++) lv.clump(R, X + a - 7.6 + k * 1.35, .75, Z + s * 27.2, .85, .62, .6, 8, .72, C.green[0], C.green[1]); solid(X + a - 5.6, Z + s * 27.2, 5.4, .8, 1.1); flowers(X + a + 3.4, Z + s * 26.6);
      } crate(X + R.range(-20, 20), Z + 1); bin(X + R.range(-20, 20), Z - 1.5); if (R() < .6) vending(X + 28.5, Z + 3, 1);
    }
    if (key === '1,5') { spot('kenji', X + 6, Z + 29.6, .15, 0); spot('l1', X - 14, Z + 30); } if (key === '0,6') spot('l2', X + 16, Z - 30); if (key === '2,5') spot('l3', X - 14, Z + 30); if (key === '2,6') spot('l4', X + 14, Z - 30); if (key === '1,6') beacon('b1', X + 12, Z - 30);
    if (key === '0,0') spot('f1', X + 10, Z + 9); if (key === '2,0') spot('f2', X - 12, Z - 6); if (key === '2,2') spot('f3', X + 9, Z - 11); if (key === '0,2') spot('grove', X + 6, Z - 6);
    if (key === '8,6') spot('c1', X + 7, Z + 2); if (key === '6,8') spot('c2', X + 7, Z - 4); if (key === '8,8') spot('c3', X - 7, Z + 4); if (key === '3,3') spot('t1', X + 30, Z + 6); if (key === '5,4') spot('t2', X - 30, Z - 8); if (key === '4,5') spot('t3', X + 8, Z - 30);

    // street furniture on the pavement ring
    if (D !== 'port') for (const s of [-1, 1]) { for (const o of [-20, 6]) { lamp(X + o * s, Z + s * 31, s > 0 ? 0 : 2); lamp(X + s * 31, Z - o * s, s > 0 ? 1 : 3); if (old || D === 'station' || key === '4,4') { banner(X + o * s, Z + s * 31, s > 0 ? 0 : 2, hex(0x2c6ab8)); banner(X + s * 31, Z - o * s, s > 0 ? 1 : 3, old ? hex(0x2c6ab8) : hex(0xc23a3c)); } } }
    else for (const s of [-1, 1]) lamp(X + s * 31, Z + s * 12, s > 0 ? 1 : 3);
    if (D === 'neon' || D === 'station' || D === 'apart') for (const o of [-9, 17]) for (const s of [-1, 1]) if (key !== '4,2' && R() < .55) { g.box(X + o, .15, Z + s * 30.4, 1.7, .35, 1.7, { l: L.stone, us: 2 }); tree(X + o, Z + s * 30.4, .85, R.pick(D === 'neon' ? ['green', 'pink', 'green'] : ['green', 'pink', 'deep', 'green']), .3); }
    if (D === 'neon' && !special[key]) for (const s of [-1, 1]) { if (R() < .8) vending(X + s * 28.6, Z + R.range(-1.2, 1.2), s > 0 ? 1 : 3); }
    if (old) { for (const s of [-1, 1]) { for (let k = 0; k < 2; k++) if (R() < .7) bush(X + R.range(-26, 26), Z + s * 28.8, .9);
        const z=Z+s*31, ropeY=t=>5.-2*t*(1-t), dyer=[0x225897,0xc63729,0x187469];
        for(const u of [-20,8]){
          g.cyl(X+u,.15,z,.092,5.04,{c:hex(0x673832),seg:6});
          g.cyl(X+u,5.07,z,.125,.12,{c:hex(0xffb848),seg:6});
          solid(X+u,z,.22,.22,5.2);
        }
        for(let k=0;k<9;k++){
          const t=k/9, end=(k+1)/9;
          g.beam([X-20+28*t,ropeY(t),z],[X-20+28*end,ropeY(end),z],.045,hex(0x59342a));
          cloth(X-20+28*(t+end)/2,z,0,ropeY((t+end)/2),1.12,1.25,hex(dyer[k%3]),9);
        }
      } vending(X + 28.6, Z + 1, 1); }
    if (old || D === 'home' || D === 'apart') { for (const a of [-31.3]) { pole(X + a, Z + 28); pole(X + a, Z - 4); for (const h of [8.3, 7.6]) for (const o of [-.9, .9]) { wire(X + a + o, h, Z + 28, X + a + o, h, Z - 4, .7); if (j < N - 1 && ['old', 'home', 'apart'].includes(district(i, j + 1))) wire(X + a + o, h, Z + 28, X + a + o, h, Z + 76, 1); } wire(X + a, 8.2, Z - 4, X - 20, 7, Z - 12, .5); } }
    if (D !== 'park' && !(i === 6 && j >= 3 && j <= 5) && R() < .5) parked.push({ x: wx + 6.3, z: Z + R.range(-18, 18), r: Math.PI }); if (!isCanal(i, j) && D !== 'park' && R() < .5) parked.push({ x: X + R.range(-18, 18), z: nz - 6.3, r: Math.PI / 2 });

    street(X, Z, D, key); things(X, Z, D, key);
    green(X, Z, D, key);
    const m = g.mesh(wm, wc), sph = V3(X, 12, Z); m.renderOrder = -6; m.geometry.computeBoundingSphere(); G.add(m); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(g.ln, 3)); const lines = new THREE.LineSegments(lg, lm); lines.matrixAutoUpdate = false; lines.renderOrder = 2; G.add(lines); let fol = null, grass = []; if (lv.p.length) { const q = lv.mesh(fm, X, Z); fol = q.big; grass = q.small; for (const o of [fol, ...grass]) o && G.add(o); } chunks.push({ m, lines, fol, grass, x: X, z: Z, c: sph }); onStep && onStep((j * N + i) / (N * N));
  }
  R.at(SEEDS[N * N]);
  // land rim, sea and canal water
  g = new Geo(); lv = new Leaves(); const E = HALF + RW; // the railway goes on, west to its tunnel and east across the sea
  for (const [x, w] of [[-419, 102], [626, 548]]) { const y = RAIL.y, z = RAIL.z, cc = hex(0xe4dccc); g.box(x, y - 1, z, w, 1, 9.4, { l: L.concrete, us: 6, c: cc }); for (let p = x - w / 2; p < x + w / 2; p += 40) { const e = Math.min(40, x + w / 2 - p); solid(p + e / 2, z, e + .2, 9.4, 1, y - 1); for (const s of [-1, 1]) solid(p + e / 2, z + s * 4.5, e, .35, 1, y); } for (const s of [-1, 1]) { g.box(x, y, z + s * 4.5, w, 1, .35, { l: L.concrete, us: 4, c: cc }); for (const e of [-.75, .75]) g.box(x, y + .02, z + s * 2.1 + e, w, .14, .1, { c: hex(0x8a8078), ink: false }); } g.box(x, y, z, w, .03, 8, { l: L.dirt, us: 3, c: hex(0xc8b0a0), ink: false, faces: 16 }); for (let p = x > 0 ? 380 : x - w / 2 + 12; p < x + w / 2 - 4; p += 24) { if (cell(ROAD, p, z) < 2.4) continue; /* the road runs under it */ const f = p > 0 ? -7 : land(p, z) - 1; g.box(p, f, z, 1.6, y - 1 - f, 1.4, { l: L.concrete, us: 3, c: cc }); g.box(p, y - 1.7, z, 1.6, .7, 7.5, { l: L.concrete, us: 3, c: cc }); solid(p, z, 1.6, 1.4, y - f, f); } }
  // Reflective rails at the waterfront ends, clear of the piers and country exits.
  for (const alongX of [true,false]) for (let i=0;i<=N;i++) {
    if (i===6) continue;
    const a=i*P-HALF, edge=E-.64; if ((alongX ? shoreS(a) : shoreE(a)) > 12) continue; // the street runs down to the beach
    const rail=(u,y,w,h,d,c)=>{
      const x=alongX?a+u:edge, z=alongX?edge:a+u;
      g.box(x,y,z,alongX?w:d,h,alongX?d:w,{c:hex(c),ink:false});
    };
    for (const u of [-5,-2.5,0,2.5,5]) {
      rail(u,0,.14,1.05,.16,0x374154);
      rail(u,.94,.18,.095,.19,0xffc154);
    }
    rail(0,.46,10.3,.34,.12,0x555867);
    for(let u=-4.8;u<5;u+=1.2)rail(u,.51,.58,.24,.15,0xffb535);
    solid(alongX?a:edge,alongX?edge:a,alongX?10.3:.18,alongX?.18:10.3,1.05);
  }
  g.box(-E, -3, 120, .8, 2.95, 14, { l: L.stone, us: 4 });
  g.box(E + 1, -3, 0, 2, 3.2, 2 * E, { l: L.stone, us: 4 }); g.box(0, -3, E + 1, 2 * E, 3.2, 2, { l: L.stone, us: 4 }); const boat = (x, z, r, k) => { const c = Math.cos(r), sn = Math.sin(r), P = (a, y, b) => [x + a * c + b * sn, y - 1.4, z - a * sn + b * c], col = R.pick([hex(0xf4f0e8), hex(0x3a78b0), hex(0xd05a48)]), H = [[-3.4, .9, 0], [-3.2, 1.25, .2], [0, 1.45, .1], [2.4, 1.1, .3], [4.2, .05, .7]]; for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const a = H[i], b = H[i + 1], q = [P(b[0], .9 + b[2], e * b[1]), P(a[0], .9 + a[2], e * a[1]), P(a[0], -.2, e * a[1] * .6), P(b[0], -.2, e * b[1] * .6)]; if (e < 0) q.reverse(); g.quad(...q, [sn * e, .2, c * e], [[0, 0], [1, 0], [1, 1], [0, 1]], col, L.plain); const d = [P(a[0], .75 + a[2], e * a[1]), P(b[0], .75 + b[2], e * b[1]), P(b[0], .75 + b[2], 0), P(a[0], .75 + a[2], 0)]; if (e < 0) d.reverse(); g.quad(...d, [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], hex(0xd8a870), L.wood); } const [bx, by, bz] = P(-.8, .8, 0); g.box(bx, by, bz, 1.8, 1.3, 1.6, { c: hex(0xf8f4ec) }); g.box(bx, by + 1.3, bz, 2.2, .15, 2, { c: col }); if (k) g.cyl(...P(.8, .8, 0), .07, 5.5, { c: hex(0xb87848), seg: 5 }); };
  for (const [x0, z0, x1, z1] of JETTY) { const w = Math.abs(x1 - x0) || 7, d = Math.abs(z1 - z0) || 7, x = (x0 + x1) / 2, z = (z0 + z1) / 2, al = w > d, n = Math.ceil((al ? w : d) / 9); for (let i = 0; i < n; i++) { const o = ((i + .5) / n - .5) * (al ? w : d), a = (al ? w : d) / n; g.box(x + (al ? o : 0), -7, z + (al ? 0 : o), al ? a : w, 8.1, al ? d : a, { l: L.concrete, us: 5, c: hex(0xe6ddcc) }); } solid(x, z, w, d, 8.1, -7); }
  for (const z of [-230, -90, 10, 70]) { const E = HALF + RW + Math.max(0, shoreE(z) - 9); g.box(E + 13, -.35, z, 26, .3, 3.2, { l: L.wood, us: 3, c: hex(0xffd0a0) }); solid(E + 13, z, 26, 3.2, .25, -.3); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) g.cyl(E + 2 + k * 4.8, -3, z + s * 1.7, .16, 3.6, { l: L.wood, seg: 6 }); boat(E + 8, z + 5.2, .1, 1); boat(E + 19, z - 5, 3.2, 0); boat(E + 20, z + 5.4, .3, R() < .5); light(E + 2, 2.4, z, [1, .75, .45], 2, 6, 1); } for (let k = 0; k < 14; k++) boat(E + 118 + R() * 60, R.range(-300, 300), R() * 6, 1); const rim = g.mesh(wm); G.add(rim); 
  const LD = new Land(G, grove, props.mat, solid); ponds.length = 0; for (const o of parks) { LD.pond(...o); } furnish({ G, land: LD, put, prop: (k, x, z, r, y, s) => props.add(k, x, y, z, r, s), solid, props, glow, lamps, loot, kit, POI, wire }); townShops(kit, light, grove); ponds.push(...LD.ponds); LD.water(); shopSigns(G); for (let i = 0; i < EXTRA.length; i += 5) { const [x, z, w, d, y] = EXTRA.slice(i, i + 5); if (Object.values(POI).some(o => Math.hypot(o.x - x, o.z - z) < 1.7) || SHOPS.some(o => Math.hypot(o.x - x, o.z - z) < 1.5 || Math.hypot(o.kx - x, o.kz - z) < 1)) continue; solid(x, z, w, d, 2.4, y); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(signs.p, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(signs.n, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(signs.u, 2)); sg.setAttribute('color', new THREE.Float32BufferAttribute(signs.c, 3)); sg.setIndex(signs.i); const sm = new THREE.Mesh(sg, signMaterial(signTex)); sm.frustumCulled = false; G.add(sm);
  const wl = new THREE.BufferGeometry(); wl.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wm2 = lineMaterial(); const wmesh = new THREE.LineSegments(wl, wm2); wmesh.frustumCulled = false; wmesh.renderOrder = 2; G.add(wmesh);
  glow.end(); glow.nightOnly = true; for (let i = 0; i < glow.n; i++) if (glow.a[i * 9 + 7] >= 2.5) glow.nightOnly = false; G.add(glow.mesh); G.add(makeSky()); scene.add(G); { // one or two chests per block, always on open ground
    const Q = rng(777), ok = (x, z) => Math.abs(x) < HALF - 3 && Math.abs(z) < HALF - 3 && groundAt(x, z, .5) < .35 && groundAt(x, z, .5) > -.2 && !solids.some(s => x > s.x0 - .95 && x < s.x1 + .95 && z > s.z0 - .95 && z < s.z1 + .95);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let want = Q() < .45 ? 2 : 1; for (let t = 0; t < 40 && want; t++) { const s = Q() < .5 ? 1 : -1, yard = want === 1 && t < 30, a = Q.range(-26, 26), v = Q() < .5; const x = cx(i) + (yard ? a : v ? s * 29.2 : a), z = cx(j) + (yard ? Q.range(-11, 11) : v ? a : s * 29.2); if (!ok(x, z)) continue; want--; loot.push({ x, z, y: groundAt(x, z, .5), k: 'chest', r: yard ? Q() * TAU : v ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : s > 0 ? 0 : Math.PI, o: 0 }); solid(x, z, .8, .8, .7); } }
  }
  U.uAo.value = openness();
  for (const k in STAIRS) for (const o of kit['s_' + k].list) { const c = Math.cos(o.r), n = Math.sin(o.r); for (const [u, v, r] of STAIRS[k].foot) { const x = o.x + u * c + v * n, z = o.z - u * n + v * c, off = q => Math.hypot(q.x - x, q.z - z) < r; for (const p in props.by) if (!/^(minka|shopV|barn|train|gantry|rail|sign[RTD])/.test(p)) props.by[p] = props.by[p].filter(q => !off(q)); grove.list = grove.list.filter(q => !off(q)); for (const s of solids) if (s.x1 - s.x0 < 2 && s.z1 - s.z0 < 2 && off({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 }) && s.y1 < 3) { s.y1 = -9; s.y0 = -10; } } } /* nothing stands at the foot of the stairs */
  for (const k in HULL) for (const o of props.by[k] || []) { const e = o.m.elements, s = Math.hypot(e[0], e[2]), r = Math.atan2(e[8], e[10]); o.hull = HULL[k].map(b => { const q = turned(o.x, o.z, o.y, r, b.map(v => v * s)); q.hull = 1; return q; }); }
  grove.list = grove.list.filter(t => !STOPS.some(q => Math.hypot(q.x - t.x, q.z - t.z) < 3)); /* no tree in the way down to the metro */
  grove.list.push({ id: 'folk', dead: 1, x: -108, y: .15, z: 232.5, s: 1.3, m: 12, kind: 'pink', r: 1.2, c: [.96, .84, .88] }); /* the tree old Tetsuo may plant */
  grove.build(G); props.build(G); const chestList = loot.filter(l => l.k === 'chest'), chest = { list: chestList, max: 40 }, chm = buildingMaterial(chestKit.t, true); chest.m = chestKit.g.map(g2 => { const m = new THREE.InstancedMesh(g2, chm, 40); m.frustumCulled = false; for (let i = 0; i < 40; i++) m.setColorAt(i, new THREE.Color(1.12, 1.1, 1.05)); m.count = 0; G.add(m); return m; });
  loot.forEach((l, i) => l.id = i); lamps.sort((a, b) => a.x - b.x);
  for (const k in kit) if (hasVox(k)) for (const o of kit[k].list) addVox(k, o.x, o.y, o.z, o.r);
  for (const k in STAIRS) { const S = STAIRS[k]; if (S.tight) kit['s_' + k].list = kit['s_' + k].list.filter(o => { const c = Math.cos(o.r), n = Math.sin(o.r); if (![[-3.6, 3.47, 4.15], [-3.62, 4.1, 3], [-3.62, 5.1, 2.1], [-3.62, 6.1, 1.1], [-3.62, 6.76, 0]].some(([u, y, v]) => { const x = o.x + u * c + v * n, z = o.z - u * n + v * c, p = { x, z }; voxCollide(p, .3, o.y + y + .25, 1.5); return Math.hypot(p.x - x, p.z - z) > (y < 3.5 ? -1 : .17) && (p.x !== x || p.z !== z); })) return true; kit['s_' + S.tight].list.push(o); return false; }); }
  const kitMeshes = Object.entries(kit).filter(([, q]) => q.list.length).map(([k, q]) => { const mat = buildingMaterial(q.t, 0, !!q.n2), mk = g2 => { const m = new THREE.InstancedMesh(g2, mat, q.list.length); m.frustumCulled = false; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; G.add(m); return m; }; q.list.forEach(o => { o.m = new THREE.Matrix4().makeRotationY(o.r).setPosition(o.x, o.y, o.z); }); const lod = [mk(q.g), mk(farOf(k, q.g)), mk(farOf(k, q.g, 1))]; lod[0].renderOrder = -7; lod[1].renderOrder = -5; lod[2].renderOrder = -4.9; q.lod = lod; return { k, lod, list: q.list, r: Math.hypot(q.fw, q.fd) / 2 + 2, h: q.h, w: q.fw, d: q.fd, wood: /old|med|terrace|temple|pagoda/.test(k), nr: q.n2 ? 2.4 : 1, nf: k === 'tunP' }; }), far = new FarTown(G, kitMeshes.reduce((a, k) => a + k.list.length, 0));
  const cg = new THREE.BufferGeometry(); const cb = new THREE.InterleavedBuffer(new Float32Array(shade), 4); cg.setAttribute('position', new THREE.InterleavedBufferAttribute(cb, 3, 0)); cg.setAttribute('pwIn', new THREE.InterleavedBufferAttribute(cb, 1, 3)); const cm = new THREE.Mesh(cg, contactMaterial()); cm.frustumCulled = false; cm.renderOrder = 1; G.add(cm);
  // the train that crosses the city on the viaduct
const train = trainSet(6); for (const m of train.im) G.add(m);
  // hidden charms: one per listed corner of the city
  const OM = [[-300, -260], [-140, 300], [262, -300], [300, 40], [40, -262], [-262, 100], [100, 100], [-100, -20], [180, 180], [-20, 262], [262, 262], [-180, -180], [140, -60], [-60, 180], [20, -340]]; const charms = OM.map(([x, z], i) => { const p = { x, z }; collide(p, .8, .2); return { x: p.x, z: p.z, id: i }; });
  const tri = {}; for (const c of chunks) for (const n of ['m', 'fol']) if (c[n]) tri[n] = (tri[n] || 0) + c[n].geometry.index.count / 3;
  const cut = G.children.filter(o => o.isMesh && !o.isInstancedMesh && o.geometry.index?.count > 18000 && (o.geometry.attributes.aL || o.geometry.attributes.aR) && !chunks.some(c => c.m === o)).flatMap(o => tiles(o, 90));
  for (const k in STAIRS) for (const o of kit['s_' + k].list) addBoxes(STAIRS[k].b, o.x, o.y, o.z, o.r);
  const bm = buildingMaterial(kit.brickA.t, 0, false), spans = BRIDGES.map(q => { const o = bridge(q); addBoxes(o.b, o.x, o.y, o.z, 0); const m = new THREE.InstancedMesh(o.g, bm, 1); m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(o.x, o.y, o.z)); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.renderOrder = -5; G.add(m); o.g.computeBoundingSphere(); const b = o.g.boundingSphere; return { m, c: new THREE.Vector4(b.center.x + o.x, b.center.y + o.y, b.center.z + o.z, b.radius) }; });
  for (const k in props.by) if (hasVox(k)) for (const o of props.by[k]) { const e = o.m.elements, s = Math.hypot(e[0], e[2]); addVox(k, o.x, o.y, o.z, Math.atan2(e[8], e[10]), s); for (const q of solids) if (!q.hull && q.x1 - q.x0 > 3.5 && q.z1 - q.z0 > 3.5 && q.y1 - q.y0 > 2.5 && Math.hypot((q.x0 + q.x1) / 2 - o.x, (q.z0 + q.z1) / 2 - o.z) < 2) q.vx = 1; }
  { const keep = [...Object.values(POI), ...loot, ...SHOPS, ...STANDS, ...charms]; for (const [x, z, s, y] of bushes) if (!keep.some(q => Math.hypot(q.x - x, q.z - z) < 1.5)) { const w = .95 * s; solid(x, z, w, w, .82 * s, y).hull = 1; } } /* nobody walks through a bush */
  { const V = new THREE.Vector3(), cut = m => trunk[m] ??= (() => { const p = grove.woodG[m][0].attributes.position; let a = 9, b = -9, c = 9, d = -9; for (let i = 0; i < p.count; i++) if (p.getY(i) > .55 && p.getY(i) < 1.5) { a = Math.min(a, p.getX(i)); b = Math.max(b, p.getX(i)); c = Math.min(c, p.getZ(i)); d = Math.max(d, p.getZ(i)); } return [(a + b) / 2, (c + d) / 2, Math.min(b - a, d - c)]; })(), trunk = {};
    for (const t of grove.list) { const [u, v, w] = cut(t.m); V.set(u, 1, v).applyMatrix4(t.m4); const e = Math.max(.3, w * t.s * .85); if (Math.hypot(V.x - t.x, V.z - t.z) < 2 && (e > .43 * t.s + .15 || !collide({ x: V.x, z: V.z }, .1, t.y))) { const q = solid(V.x, V.z, e, e, 5, t.y); q.hull = 1; t.hull = [q]; if (t.dead) q.y0 = q.y1 = -9; } } } /* trunks that lost their box, or lean away from it */
  for (const k of ['potsA', 'potTreeA', 'crateB', 'barrelA', 'barrelB', 'pebbA', 'firewd', 'recyA', 'coneA', 'bookC', 'chairP', 'stoolA']) for (const o of props.by[k] || []) { const p = { x: o.x, z: o.z }; voxCollide(p, .08, o.y, 1.4); if (Math.hypot(p.x - o.x, p.z - o.z) < .05) continue; o.dead = 1; for (const q of o.hull || []) q.y1 = q.y0 = -9; } /* half in a wall */
  { const v = new THREE.Vector3(); for (const k of ['stallA', 'kiosk']) { const a = propGeo[k].attributes.position; for (const o of props.by[k] || []) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = -1e9; const l = []; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.m); l.push([v.x, v.y, v.z]); top = Math.max(top, v.y); } let y = 0, n = 0; for (const p of l) if (p[1] > o.y + (top - o.y) * .62) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); y += p[1]; n++; } y /= n; if (y - o.y > 1.5) solid((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 - .1, z1 - z0 - .1, .12, y - .12).air = 1; } } } // the awning of a stall holds whoever lands on it
  settle(); LIVE = true;
  return { spans, tiles: cut, far, land: LD, grove, props, chest, kit: kitMeshes, train, G, chunks, glow, charms, wm, stats: { tri, glows: glow.n, signs: signs.i.length / 6, solids: solids.length, loot: loot.length, trees: grove.list.length, props: props.n } };
}
// a train of the author's cars: cab, middle cars, cab the other way round. set(x, y, z, heading): where its middle is
export function trainSet(n) { const mat = propMat(), mk = (k, c) => { const m = new THREE.InstancedMesh(propGeo[k], mat, c); m.setColorAt(0, new THREE.Color(1, 1, 1)); for (let i = 0; i < c; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.renderOrder = -6.4; return m; }, a = mk('trainA', 2), b = mk('trainB', Math.max(1, n - 2)), M = new THREE.Matrix4(); return { im: [a, b], n, set(x, y, z, r, eye, far, hid) { this.x = x; this.y = y; this.z = z; const c = Math.cos(r), s = Math.sin(r); let ia = 0, ib = 0; for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 19.55, end = k === 0 || k === n - 1; const X = x + c * o, Z = z - s * o; if (X < -496 || eye && (Math.hypot(X - eye.x, Z - eye.z) > far || !sees(X - eye.x, Z - eye.z, 12) || hid?.(X - eye.x, Z - eye.z, 11, y, 5))) continue; /* inside the hill, far away or behind the houses */ M.makeRotationY(r + (k === n - 1 ? Math.PI : 0)).setPosition(X, y, Z); if (end) a.setMatrixAt(ia++, M); else b.setMatrixAt(ib++, M); } a.count = ia; b.count = ib; for (const m of [a, b]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } } }; }
export function moveTrain(w, t, cam) { if (w.train.hold) return; const q = (t * 17) % 1500, d = Math.floor(t * 17 / 1500) % 2; w.train.set(d ? 900 - q : q - 600, RAIL.y + .16, RAIL.z + (d ? -2.1 : 2.1), 0, cam, 420, w.hidden); }
const COL = new THREE.Color();
// long merged pieces are cut into squares, so that the ones behind the camera or behind the houses stay out of the picture
function tiles(m, size) {
  const g = m.geometry, P = g.attributes.position.array, I = g.index.array, by = new Map(), out = []; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, k = Math.floor((P[a] + P[b] + P[c]) / 3 / size) * 4096 + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / size); let l = by.get(k); if (!l) by.set(k, l = []); l.push(I[i], I[i + 1], I[i + 2]); }
  for (const l of by.values()) { const q = new THREE.BufferGeometry(), b = new THREE.Box3(), v = V3(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(l); for (const i of l) b.expandByPoint(v.fromArray(P, i * 3)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const o = new THREE.Mesh(q, m.material); o.matrixAutoUpdate = false; o.renderOrder = m.renderOrder; o.layers.mask = m.layers.mask; o.name = 'tile'; m.parent.add(o); out.push({ m: o, b }); }
  m.removeFromParent(); return out;
}
export function cullKit(w, cam, dist, near = 48) {
  w.glow.mesh.visible = !w.glow.nightOnly || U.uNight.value > .002; const hidden = w.hidden = window.__nohide ? null : hider(w.kit, cam, sees); (w.cullEye ??= V3()).copy(cam); for (const c of w.chunks) c.hid = covered(hidden, c.m, cam); const far3 = dist * 1.15 + 40; for (const t of w.tiles) t.m.visible = Math.hypot(Math.max(t.b.min.x - cam.x, 0, cam.x - t.b.max.x), Math.max(t.b.min.z - cam.z, 0, cam.z - t.b.max.z)) < far3 && !covered(hidden, t.m, cam); for (const { m, c } of w.spans) { const x = c.x - cam.x, z = c.z - cam.z; m.visible = x * x + z * z < far3 * far3 && sees(x, z, c.w) && !hidden?.(x, z, c.w, c.y - c.w, c.w * 2); }
  w.land.update(cam, dist, near, hidden);
  w.grove.cull(cam, dist, near * .66, hidden);
  w.props.cull(cam, dist, hidden);
  const open = quality.open > 0, far2 = (dist * 1.2 + 20) ** 2;
  for (const k of w.kit) {
    const n = [0, 0, 0], visible = k.visibleList ??= [];
    visible.length = 0;
    for (const o of k.list) {
      const dx = o.x - cam.x, dz = o.z - cam.z;
      if (!sees(dx, dz, k.r)) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 > far2 && !open) continue;
      if (hidden?.(dx,dz,k.r+2,o.y,k.h+2)) continue;
      if (d2 > far2) { if (!k.nf) w.far.put(o, k.w, k.d, k.h, k.wood); continue; }
      o.d = d2;
      visible.push(o);
    }
    visible.sort(byDistance);
    for (const o of visible) {
      const q = o.d > 14400 ? 2 : o.d > near * near * k.nr * k.nr ? 1 : 0, m = k.lod[q];
      m.setMatrixAt(n[q], o.m);
      m.setColorAt(n[q]++, COL.setRGB(...o.c));
    }
    k.lod.forEach((m, q) => sendInst(m, n[q]));
  }
  w.far.end(open);
}
const byDistance = (a,b) => a.d-b.d;
export function cullWorld(w, cam, dist, lines) { for (const c of w.chunks) { const d = Math.max(Math.abs(c.x - cam.x), Math.abs(c.z - cam.z)); const v = d < dist * 1.15 + 40; c.m.visible = v && !c.hid; c.lines.visible = v && lines && d < 130; if (c.fol) c.fol.visible = d < 210; for (const g of c.grass) { const s = g.geometry.boundingSphere; g.visible = d < 110 && Math.hypot(s.center.x - cam.x, s.center.z - cam.z) < 66 + s.radius; } } }
const lampBox = new Map(), lampKey = (x, z) => Math.floor(x / 14) * 4096 + Math.floor(z / 14); let lampN = 0; // lamps by squares of 14 m: only the nine around are looked at
// does a street lamp shine on this spot
export function lampLit(x, z) { nearestLamps(x, 1, z); for (let i = -14; i < 15; i += 14) for (let j = -14; j < 15; j += 14) for (const l of lampBox.get(lampKey(x + i, z + j)) || []) if (l.y > 1.5 && l.y < 9) { const a = l.x - x, b = l.z - z, r = (l.r || 5) * .8; if (a * a + b * b < r * r) return true; } return false; }
export function nearestLamps(x, y, z) { for (; lampN < lamps.length; lampN++) { const l = lamps[lampN], k = lampKey(l.x, l.z); if (lampBox.has(k)) lampBox.get(k).push(l); else lampBox.set(k, [l]); }
  let best = null, bs = 0; for (let i = -14; i < 15; i += 14) for (let j = -14; j < 15; j += 14) for (const l of lampBox.get(lampKey(x + i, z + j)) || []) { const dx = l.x - x; if (dx < -14 || dx > 14) continue; const dz = l.z - z; if (dz < -14 || dz > 14) continue; const dy = Math.min(l.y, 6) - y, d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = Math.max(0, 1 - d / 13); if (s > bs) { bs = s; best = [dx / d, dy / d, dz / d, l.c]; } } return best && { s: bs, d: best, c: best[3] }; }

// How much sky every spot of the city sees, how high the walls around it stand, and how close something touches the ground.
// Baked once at the start, so lanes, corners and the ground under things are shaded on any graphics setting.
function openness() {
  const S = 736, O2 = -368, n = S * S, H = new Float32Array(n), T = new Float32Array(n), out = new Uint8Array(n * 4); for (const s of solids) { if (s.y0 < -.5 || s.y1 < .3 || s.air) continue; const w = s.x1 - s.x0, d = s.z1 - s.z0, big = w > 1.4 && d > 1.4; const x0 = Math.max(0, s.x0 - O2), x1 = Math.min(S, s.x1 - O2), z0 = Math.max(0, s.z0 - O2), z1 = Math.min(S, s.z1 - O2); for (let j = Math.floor(z0); j < z1; j++) for (let i = Math.floor(x0); i < x1; i++) { const c = Math.max(0, Math.min(i + 1, x1) - Math.max(i, x0)) * Math.max(0, Math.min(j + 1, z1) - Math.max(j, z0)), k = j * S + i; T[k] = Math.min(1, T[k] + c * (big ? 1 : .8)); if (big && c > .45 && s.y1 > H[k]) H[k] = s.y1; } }
  const D = [], st = [1.6, 3.2, 5.5, 9, 15]; for (let a = 0; a < 8; a++) { const t = a / 8 * TAU + .2; D.push(st.map(r => [Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r), Math.hypot(Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r))])); } // eight ways to look, five steps each
  for (let j = 0; j < S; j++) {
    const row = j * S;
    for (let i = 0; i < S; i++) {
      const k = row + i, h0 = H[k] > 6 ? 6 : H[k];
      let v = 0, top = 0;
      for (let di = 0; di < 8; di++) {
        const d = D[di]; let m = 0;
        for (let si = 0; si < 5; si++) {
          const st = d[si], a = i + st[0], b = j + st[1];
          if (a >= 0 && b >= 0 && a < S && b < S) {
            const h = H[b * S + a];
            if (h > top) top = h;
            const e = (h - h0) / st[2];
            if (e > m) m = e;
          }
        }
        v += 1 / (1 + m * m);
      }
      out[k * 4] = v * 31.875; out[k * 4 + 1] = Math.min(1, top / 24) * 255;
    }
  }
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const k = j * S + i; out[k * 4 + 2] = Math.min(1, (T[k] * 4 + (T[k - 1] + T[k + 1] + T[k - S] + T[k + S]) * 2 + T[k - S - 1] + T[k - S + 1] + T[k + S - 1] + T[k + S + 1]) / 12) * 255; }
  const t = new THREE.DataTexture(out, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export const drawMap = size => drawWorld(size, (g, t, k, tree) => {
  const R=rng(740), rect=(x,z,w,h,c)=>{
    g.fillStyle=c;g.fillRect(t(x),t(z),w*k,h*k);
  };
  const tones={neon:'#877e8b',old:'#ba956f',park:'#85a351',port:'#899598',school:'#d6bd94',station:'#c6ac8c',apart:'#a7a397',home:'#acaf73'};
  // Shelves of shallow water along the two sea walls.
  for(const axis of [0,1]){
    const water=g.createLinearGradient(t(368),t(368),t(axis?368:470),t(axis?470:368));
    water.addColorStop(0,'#e4f7e8');water.addColorStop(.065,'#53b9b9');
    water.addColorStop(.3,'#198699aa');water.addColorStop(1,'#19799700');
    rect(axis?-368:368,axis?368:-368,axis?736:102,axis?102:736,water);
  }
  rect(-368,-368,736,736,'#585e65');
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=cx(i),z=cx(j),d=district(i,j);
    rect(x-34,z-34,68,68,'#ded1b2');
    const block=g.createLinearGradient(t(x-32),t(z-32),t(x+24),t(z+32));
    block.addColorStop(0,tones[d]);block.addColorStop(1,d==='port'?'#526271':d==='neon'?'#56446c':'#959861');
    rect(x-32,z-32,64,64,block);
    if(d==='old'||d==='home')for(let n=0;n<27;n++)tree(x+R.range(-27,27),z+R.range(-27,27),R.range(7,13),d==='old'?2:1);
    for(let a=-30;a<32;a+=8){
      rect(x+a,z-40,4,.82,'#cec4a7');rect(x-40,z+a,.82,4,'#cec4a7');
      if(R()<.76)tree(x+a,z+30,R.range(5,10),d==='old'?2:1);
      if(R()<.64)tree(x-30,z+a,R.range(6,11),d==='old'?2:1);
    }
    if(d==='park')for(let n=0;n<48;n++)tree(x+R.range(-29,29),z+R.range(-29,29),R.range(8,14),R()<.2?2:1);
  }
  rect(-368,113,736,14,'#e0bd8a');rect(-368,114.5,736,11,'#268290');
  for(let i=0;i<=N;i++)rect(cx(i)-40-7,112,14,16,'#646169');
  for(let i=0;i<N;i++)rect(cx(i)-2.5,112,5,16,'#b25036');
  for(const s of solids){
    const w=s.x1-s.x0,d=s.z1-s.z0;
    if((w===8 && d===2.5)||(w===2.5 && d===8)){
      rect(s.x0+1,s.z0+1,w,d,'#263344');
      rect(s.x0,s.z0,w,d,R.pick(['#ac5038','#d4ac62','#336383','#d8d2bc']));
    }
  }
  const buildings=solids.filter(s=>s.x1-s.x0>5 && s.z1-s.z0>5 && s.y1>3 && s.x1-s.x0<60 && s.z1-s.z0<65 && !s.land);
  buildings.sort((a,b)=>a.z1-b.z1);
  for(const s of buildings){
    const x=s.x0,z=s.z0,w=s.x1-x,d=s.z1-z;
    const zone=districtAt(x+w/2,z+d/2), h=clamp(s.y1*.48,2,26);
    const tall=zone==='neon'||h>9, color=tall?R.pick(['#90a8bb','#b6adb5','#75939f','#b0c5c9']):R.pick(['#ac5944','#6d8293','#976358','#c69a78','#655865']);
    rect(x+h*.5,z+2,w,d,'#20222c70');
    rect(x+1.5,z+1,w,d,'#18243452');
    rect(x,z+d-h,w,h,tall?'#364355':'#745748');
    rect(x,z+d-h,w*.19,h,'#dad5bd77');
    for(let y=2;y<h;y+=3)rect(x+.8,z+d-y,w-1.6,.75,zone==='neon'?R.pick(['#5ecadd','#f18abd','#dfb29b']):'#b4b7ac');
    rect(x-.5,z-h-.5,w+1,d+1,'#493d40');
    rect(x,z-h,w,d,color);rect(x,z-h,w,1.2,'#f8e4bd');
    rect(x,z-h,1,d,'#f5ebd8a0');
    if(tall){
      rect(x+w*.18,z-h+d*.22,w*.57,d*.45,'#37445799');
      rect(x+w*.16,z-h+d*.18,w*.53,d*.4,'#d0cebd');
    }else{
      rect(x,z-h+d*.5,w,d*.5,'#311c304a');
      rect(x,z-h+d*.5,w,.75,'#ffefb786');
    }
  }
  rect(-470,RAIL.z-4,END+470,8,'#433c42');
  for(let x=-470;x<END;x+=6)rect(x,RAIL.z-3,2,6,'#baa388');
  for(const z of [-230,-90,10,70])rect(368,z-1.6,26,3.2,'#c39060');
});
