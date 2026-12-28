// Outside stairs people can really use: side-by-side flights, landings, railings. Local metres of the house they belong to.
import * as THREE from 'three';
const RAIL = 0, STEP = 79, DECK = 16, CONC = 22, BAR = .05, FLAG = [34, 41, 52, 60];
// k: what it looks like (palette colour), solid boxes and pictures are written down together
export class Kit {
  constructor() { this.b = []; this.v = []; this.bars = []; }
  box(x0, x1, y0, y1, z0, z1, c = DECK, hit = 1) { this.v.push([x0, x1, y0, y1, z0, z1, c]); if (hit) this.b.push([x0, x1, y0, y1, z0, z1]); }
  bar(p, q, w = BAR) { this.bars.push([p, q, w]); }
  // along: 'x' or 'z'; from a (height y0) to b (height y1), between c0 and c1 across. sides: which edges have a railing
  flight(along, a, b, c0, c1, y0, y1, sides = [1, 1]) {
    const n = Math.max(4, Math.round((y1 - y0) / .232)), r = (y1 - y0) / n, t = (b - a) / n, P = (u, y, c) => along === 'x' ? [u, y, c] : [c, y, u], B = (u0, u1, y, Y, d0, d1, c, h) => { const [s, e] = u0 < u1 ? [u0, u1] : [u1, u0]; along === 'x' ? this.box(s, e, y, Y, d0, d1, c, h) : this.box(d0, d1, y, Y, s, e, c, h); };
    for (let i = 0; i < n; i++) { const u = a + t * i, y = y0 + r * (i + 1); B(u, u + t * 1.12, y - .06, y, c0, c1, STEP, 1); sides.forEach((s, k) => { if (s) { const c = k ? c1 : c0; this.hitOnly(B, u, u + t, y, y + .95, c - .03, c + .03); } }); }
    for (const c of [c0 + .03, c1 - .03]) this.bar(P(a, y0 + .02, c), P(b, y1 - .10, c), .13);
    sides.forEach((s, k) => { if (!s) return; const c = k ? c1 : c0; this.bar(P(a, y0 + 1.0, c), P(b, y1 + .95, c), .06); this.bar(P(a, y0 + .55, c), P(b, y1 + .5, c), .035); for (let i = 0; i <= n; i += 2) this.bar(P(a + t * i, y0 + r * i, c), P(a + t * i, y0 + r * i + .97, c), .035); });
  }
  hitOnly(B, ...q) { const n = this.v.length; B(...q, 0, 1); this.v.length = n; }
  deck(x0, x1, y, z0, z1, c = DECK) { this.box(x0, x1, y - .12, y, z0, z1, c); }
  rail(x0, z0, x1, z1, y) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / .32)); this.b.push([Math.min(x0, x1) - .03, Math.max(x0, x1) + .03, y, y + 1, Math.min(z0, z1) - .03, Math.max(z0, z1) + .03]); this.bar([x0, y + .98, z0], [x1, y + .98, z1], .06); this.bar([x0, y + .12, z0], [x1, y + .12, z1], .035); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; this.bar([x, y, z], [x, y + .97, z], i % 4 && i !== n ? .025 : .05); } }
  ladder(x0, x1, y0, y1, z) { this.b.push([x0, x1, y0, y1, z - .04, z + .04]); for (const x of [x0, x1]) this.bar([x, y0, z], [x, y1 + .9, z], .05); for (let y = y0 + .2; y < y1; y += .3) this.bar([x0, y, z], [x1, y, z], .035); }
  geometry(min = 0) {
    const p = [], n = [], u = [], ix = [], face = (q, m, c, s) => { const k = p.length / 3; for (const v of q) { p.push(...v); n.push(...m); u.push((c + .5) / 128, .03 + .94 * s); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const solid = (o, X, Y, Z, c) => { const at = (a, b, d) => o.map((v, i) => v + X[i] * a + Y[i] * b + Z[i] * d), unit = v => { const l = Math.hypot(...v) || 1; return v.map(e => e / l); }, neg = v => v.map(e => -e); face([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], unit(Y), c, .82); face([at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1)], neg(unit(Y)), c, .35); face([at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], unit(Z), c, .62); face([at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1)], neg(unit(Z)), c, .55); face([at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1)], unit(X), c, .58); face([at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1)], neg(unit(X)), c, .5); };
    for (const [a, b, c, d, e, f, k] of this.v) solid([(a + b) / 2, (c + d) / 2, (e + f) / 2], [(b - a) / 2, 0, 0], [0, (d - c) / 2, 0], [0, 0, (f - e) / 2], k);
    for (const [a, b, w] of this.bars) { if (w < min) continue; const d = b.map((v, i) => (v - a[i]) / 2), l = Math.hypot(...d), t = d.map(v => v / l), up = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0], s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], sl = Math.hypot(...s), S = s.map(v => v / sl * w / 2), Q = [S[1] * t[2] - S[2] * t[1], S[2] * t[0] - S[0] * t[2], S[0] * t[1] - S[1] * t[0]]; solid(a.map((v, i) => v + d[i]), d, Q, S.map(v => -v), RAIL); }
    const g = new THREE.BufferGeometry(), v = p.length / 3, A = (k, a, m, z) => g.setAttribute(k, new THREE.BufferAttribute(a, m, z)); A('position', new Float32Array(p), 3); A('normal', new Float32Array(n), 3); A('uv', new Float32Array(u), 2); for (const k of ['aK', 'aI', 'aM']) A(k, new Uint8Array(v), 1); A('aS', new Float32Array(v * 2), 2); g.setIndex(ix); return g;
  }
}
const PLAN = {
  dzB(k) { // two storeys, turning on a landing at the corner; each time out onto the balcony
    for (const [y0, y1, top, bot, zc] of [[.1, 3.66, 4.66, 3.2, 4.35], [3.66, 6.86, 7.9, 6.46, 4.26]]) {
      const m = (y0 + y1) / 2; k.flight('x', -1.45, -3.2, 2.56, 3.6, y0, m, [0, 1]); k.deck(-4.15, -3.2, m, 2.56, 4.3); k.flight('x', -3.2, -1.5, 3.66, 4.3, m, y1, [1, 1]); k.rail(-4.15, 2.56, -4.15, 4.3, m); k.rail(-4.15, 4.3, -3.2, 4.3, m); k.rail(-4.15, 2.56, -3.68, 2.56, m);
      for (const z of [2.7, 4.2]) k.bar([-4.05, m - .1, z], [-3.6, m - .75, z > 3 ? 3.4 : z], .06);
      k.box(-1.5, -1.06, bot, y1, 3.0, zc + .04, CONC); k.box(-1.46, -.66, bot, top, zc, zc + .45, CONC); }
  },
  dzDt(k) { // the same house where the neighbour stands close: one flight to the lower platform, further up it is a climb
    k.flight('z', .3, 3.62, -3.12, -2.3, .05, 3.47, [1, 0]); k.rail(-3.17, 3.62, -3.17, 5.15, 3.47); k.deck(-3.14, -2.25, 6.76, .95, 1.95); k.rail(-3.17, -5.05, -3.17, 5.05, 6.76);
  },
  dzD(k) { // along the side wall: to the lower platform, back over the outside to the long walkway
    k.flight('z', .3, 3.62, -3.12, -2.3, .05, 3.47, [1, 0]); k.deck(-3.98, -3.2, 3.47, 3.62, 4.7); k.rail(-3.98, 3.62, -3.98, 4.7, 3.47); k.rail(-3.98, 4.7, -3.2, 4.7, 3.47); k.rail(-3.2, 4.7, -3.2, 5.15, 3.47);
    k.flight('z', 3.62, .45, -3.98, -3.26, 3.47, 6.76, [1, 1]); k.deck(-3.98, -3.14, 6.76, -.5, .45); k.rail(-3.98, -.5, -3.98, .45, 6.76); k.rail(-3.98, -.5, -3.2, -.5, 6.76); k.deck(-3.14, -2.25, 6.76, .95, 1.95); k.rail(-3.17, -5.05, -3.17, -.5, 6.76); k.rail(-3.17, .5, -3.17, 5.05, 6.76);
    for (const z of [3.9, 4.6]) k.bar([-3.9, 3.38, z], [-3.2, 2.6, z], .06); for (const z of [-.4, .3]) k.bar([-3.9, 6.66, z], [-3.2, 5.9, z], .06);
  },
  brickA(k) { // a fire escape on the front: a ladder from the street, then four flights up to the roof
    const Y = [4.85, 8.05, 11.25, 14.93]; for (let i = 0; i < 4; i++) { const y = Y[i], last = i === 3; if (last) { k.deck(-1.9, -1.2, y, 5.3, 6.85); k.rail(-1.9, 5.9, -1.9, 6.85, y); k.rail(-1.9, 6.85, -1.2, 6.85, y); k.rail(-1.2, 5.9, -1.2, 6.12, y); continue; }
      k.deck(-1.9, 1.9, y, 5.42, 6.12); k.deck(1.2, 1.9, y, 6.12, 6.85); if (i) k.deck(-1.9, -1.2, y, 6.12, 6.85); k.rail(1.9, 5.45, 1.9, 6.85, y); k.rail(-1.9, 5.45, -1.9, i ? 6.85 : 6.12, y); if (i) { k.rail(-1.9, 6.85, -1.2, 6.85, y); k.rail(1.2, 6.85, 1.9, 6.85, y); k.rail(-1.2, 6.15, 1.2, 6.15, y); } else { k.rail(-.6, 6.15, 1.2, 6.15, y); k.deck(-1.9, -.6, y, 6.12, 6.85); k.rail(-1.9, 6.12, -1.9, 6.85, y); k.rail(-1.9, 6.85, -1.35, 6.85, y); k.rail(-.6, 6.15, -.6, 6.85, y); k.rail(1.2, 6.85, 1.9, 6.85, y); }
      k.flight('x', 1.2, -1.2, 6.2, 6.85, y, Y[i + 1], [0, 1]); for (const x of [-1.8, 1.8]) k.bar([x, y - .1, 6.6], [x, y - .9, 5.45], .07); }
    k.ladder(-1.3, -.7, .2, 4.85, 6.92);
  }
};
const FOOT = { dzB: [[-.9, 3.3, 1.2], [-1.6, 4.9, 1]], dzD: [[-2.7, -.5, 1.4]], dzDt: [], brickA: [[-1, 7.6, 1.5]] }; // must stay free: x, z, radius
export const STAIRS = {}; // name of the house -> { b: solid boxes, g, far }
for (const n in PLAN) { const k = new Kit(); PLAN[n](k); STAIRS[n] = { b: k.b, tight: PLAN[n + 't'] ? n + 't' : null, only: n === 'dzDt', foot: FOOT[n], get g() { return this._g ??= k.geometry(); }, get far() { return this._f ??= k.geometry(.05); } }; }

// a plank bridge from roof to roof with rope rails and paper flags; everything measured from its middle
export function bridge([x0, y0, z0, x1, y1, z1]) {
  const k = new Kit(), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dz), X = Math.abs(dx) > Math.abs(dz), W = .62, at = t => [x0 + dx * t - cx, y0 + dy * t - cy + .04, z0 + dz * t - cz], n = Math.round(l / .46);
  for (let i = 0; i < n; i++) { const p = at((i + .5) / n), h = l / n / 2 * .93, w = W + (i * 7 % 3) * .05; X ? k.box(p[0] - h, p[0] + h, p[1] - .07, p[1], p[2] - w, p[2] + w, STEP, 0) : k.box(p[0] - w, p[0] + w, p[1] - .07, p[1], p[2] - h, p[2] + h, STEP, 0); const H = h * 1.12; k.b.push(X ? [p[0] - H, p[0] + H, p[1] - .12, p[1], p[2] - W, p[2] + W] : [p[0] - W, p[0] + W, p[1] - .12, p[1], p[2] - H, p[2] + H]); if (Math.min(i, n - 1 - i) * l / n > 1.05) for (const s of [-1, 1]) { const o = s * (W + .05); k.b.push(X ? [p[0] - H, p[0] + H, p[1], p[1] + .85, p[2] + o - .03, p[2] + o + .03] : [p[0] + o - .03, p[0] + o + .03, p[1], p[1] + .85, p[2] - H, p[2] + H]); } }
  const m = Math.max(3, Math.round(l / 2.4)), e = 1.15 / l; for (const s of [-1, 1]) { const side = t => { const p = at(e + (1 - 2 * e) * t), o = s * (W + .06); p[X ? 2 : 0] += o; return p; }, up = (p, h) => [p[0], p[1] + h, p[2]]; for (const h of [-.1]) k.bar(up(side(0), h), up(side(1), h), .12); for (let i = 0; i <= m; i++) { const p = side(i / m); k.bar(up(p, -.12), up(p, 1.08), .07); if (!i) continue; const a = side((i - 1) / m), c = side((i - .5) / m); for (const h of [1, .52]) { k.bar(up(a, h), up(c, h - .09), .035); k.bar(up(c, h - .09), up(p, h), .035); } for (let j = 1; j < 5; j++) { const q = side((i - 1 + j / 5) / m), y = q[1] + .93 - .3 * (j / 5) * (1 - j / 5); k.box(q[0] - (X ? .1 : .01), q[0] + (X ? .1 : .01), y - .24, y, q[2] - (X ? .01 : .1), q[2] + (X ? .01 : .1), FLAG[(i + j) % 4], 0); } } }
  return { b: k.b, g: k.geometry(), x: cx, y: cy, z: cz };
}
