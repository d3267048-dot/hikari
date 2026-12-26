// Anime characters built in code: lofted body, painted face, real hair strands, 14-bone skeleton, procedural animation.
import * as THREE from 'three';
import { rng, clamp, hex, mul, TAU, lerp, damp, smooth, loadPack, coarse } from './util.js';
import { painted } from './props.js';
import { charMaterial, charOutline, carMaterial, V3 } from './gfx.js';

export const B = { hips: 0, chest: 1, head: 2, aL: 3, fL: 4, aR: 5, fR: 6, tL: 7, sL: 8, oL: 9, tR: 10, sR: 11, oR: 12, w: 13 };
const REST = [[0, .93, 0, -1], [0, 1.08, 0, 0], [0, 1.43, -.005, 1], [.185, 1.365, 0, 1], [.2, 1.1, 0, 3], [-.185, 1.365, 0, 1], [-.2, 1.1, 0, 5], [.085, .9, 0, 0], [.09, .5, 0, 7], [.09, .1, 0, 8], [-.085, .9, 0, 0], [-.09, .5, 0, 10], [-.09, .1, 0, 11], [-.2, .815, .02, 6]];

class Body {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.f = []; this.si = []; this.sw = []; }
  vert(p, n, c, w, uv, f) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.u.push(uv ? uv[0] : 0, uv ? uv[1] : 0); this.f.push(f || 0); for (let i = 0; i < 4; i++) { this.si.push(w[i] ? w[i][0] : 0); this.sw.push(w[i] ? w[i][1] : 0); } }
  // grid of points -> smooth normals, per-quad colours. rows[r][s] = position, wt[r] = weights, col(r, s) = colour | null
  skin(rows, wt, col, uvf, open) {
    const nr = rows.length, ns = rows[0].length, N = []; const at = (r, s) => rows[r][open ? clamp(s, 0, ns - 1) : (s + ns) % ns];
    for (let r = 0; r < nr; r++) { N.push([]); for (let s = 0; s < ns; s++) { const a = at(r, s + 1), b = at(r, s - 1), c = rows[Math.min(r + 1, nr - 1)][s], d = rows[Math.max(r - 1, 0)][s]; const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-9) { const q = r === 0 ? [rows[0][s][0] - rows[1][s][0], rows[0][s][1] - rows[1][s][1], rows[0][s][2] - rows[1][s][2]] : [rows[r][s][0] - rows[r - 1][s][0], rows[r][s][1] - rows[r - 1][s][1], rows[r][s][2] - rows[r - 1][s][2]]; n = q; l = Math.hypot(...n) || 1; } N[r].push([n[0] / l, n[1] / l, n[2] / l]); } }
    for (let r = 0; r < nr - 1; r++) for (let s = 0; s < (open ? ns - 1 : ns); s++) { const c = col(r, s); if (!c) continue; const t = (s + 1) % ns, q = [[r, s], [r, t], [r + 1, t], [r + 1, s]]; for (const k of [0, 1, 2, 0, 2, 3]) { const [i, j] = q[k], uv = uvf && uvf(rows[i][j], r, s); this.vert(rows[i][j], N[i][j], c, wt[i], uv, uv ? uv[2] : 0); } }
  }
  // vertical loft, rings go bottom to top: [y, rx, rz, cx, cz, colour, weights]
  loft(rings, seg = 12, o = {}) { const rows = rings.map(r => Array.from({ length: seg }, (_, s) => { const a = (s + .5) / seg * TAU, k = o.rf ? o.rf(a, r) : 1; return [r[3] + Math.sin(a) * r[1] * k, r[0], r[4] + Math.cos(a) * r[2] * k]; })); this.skin(rows, rings.map(r => r[6]), (r, s) => o.col ? o.col((s + 1) / seg * TAU, r, rings[r]) : rings[r][5], o.uv); }
  tube(pts, rad, c, w, seg = 6, flat = 1) { // pts: positions, rad: radii
    const n = pts.length, up = V3(0, 1, 0); const rows = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const x = V3().crossVectors(Math.abs(d.y) > .95 ? V3(0, 0, 1) : up, d).normalize(), y = V3().crossVectors(d, x); return Array.from({ length: seg }, (_, s) => { const t = s / seg * TAU, q = Math.cos(t) * rad[i], e = Math.sin(t) * rad[i] * flat; return [p[0] + x.x * q + y.x * e, p[1] + x.y * q + y.y * e, p[2] + x.z * q + y.z * e]; }); }); this.skin(rows, pts.map((_, i) => Array.isArray(w[0][0]) ? w[i] : w), (r) => Array.isArray(c[0]) ? c[Math.min(r, c.length - 1)] : c);
  }
  ball(x, y, z, rx, ry, rz, c, w, seg = 8) { const rows = []; for (let j = 0; j <= 5; j++) { const a = Math.PI * (1 - j / 5); rows.push(Array.from({ length: seg }, (_, s) => { const t = s / seg * TAU; return [x + Math.sin(a) * Math.sin(t) * rx, y + Math.cos(a) * ry, z + Math.sin(a) * Math.cos(t) * rz]; })); } this.skin(rows, rows.map(() => w), () => c); }
  box(x, y, z, w, h, d, c, wt, r = .22) { const e = r; const rows = [[-1, 1 - e], [-1 + e, 1], [1 - e, 1], [1, 1 - e]].map(([v, k]) => Array.from({ length: 8 }, (_, s) => { const q = [[-1 + e, 1], [1 - e, 1], [1, 1 - e], [1, -1 + e], [1 - e, -1], [-1 + e, -1], [-1, -1 + e], [-1, 1 - e]][s]; return [x + q[0] * w / 2 * k, y + v * h / 2, z + q[1] * d / 2 * k]; })); const cap = (row, yy) => row.map(() => [x, yy, z]); this.skin([cap(rows[0], y - h / 2), ...rows, cap(rows[3], y + h / 2)], Array(6).fill(wt), () => c); }
  geometry() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2); f('aF', this.f, 1); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); f('skinWeight', this.sw, 4); return g; }
}

// ---------- painted faces: 4 columns = open, blink, shout, spare ----------
function faceTexture(o) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); const iris = o.iris || '#7a4a28', iris2 = o.iris2 || '#c08a50', ln = o.line || '#1c1218';
  for (let f = 0; f < 3; f++) {
    g.save(); g.translate(f * 256, 0); g.beginPath(); g.rect(2, 0, 252, 256); g.clip();
    if (o.ghost) { g.fillStyle = o.eye || '#f4e8ff'; for (const s of [-1, 1]) { g.save(); g.translate(128 + s * 44, 122); g.scale(s, 1); g.beginPath(); g.moveTo(-26, 2); g.quadraticCurveTo(4, f === 1 ? 2 : -20, 34, -18); g.quadraticCurveTo(20, 16, -26, 2); g.fill(); g.restore(); } if (f === 2 || o.grin) { g.beginPath(); g.moveTo(70, 178); g.quadraticCurveTo(128, 236, 186, 178); g.quadraticCurveTo(128, 206, 70, 178); g.fill(); } g.restore(); continue; }
    if (o.blank) { g.restore(); continue; }
    g.fillStyle = 'rgba(236,110,90,.16)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 62, 168, 24, 11, 0, 0, 7); g.fill(); }
    for (const s of [-1, 1]) {
      g.save(); g.translate(128 + s * 47, 134); g.scale(s * 1.14, 1.16); const H = o.eh || 22;
      if (f !== 1) {
        g.beginPath(); g.moveTo(-27, 6); g.quadraticCurveTo(-18, -H, 6, -H); g.quadraticCurveTo(27, -H + 4, 29, 0); g.quadraticCurveTo(24, 21, 2, 21); g.quadraticCurveTo(-18, 21, -27, 6); g.closePath(); g.fillStyle = '#fffaf4'; g.fill(); g.save(); g.clip();
        g.fillStyle = 'rgba(70,50,80,.28)'; g.fillRect(-40, -H - 2, 80, 11); const gr = g.createLinearGradient(0, -20, 0, 20); gr.addColorStop(0, ln); gr.addColorStop(.45, iris); gr.addColorStop(1, iris2); g.fillStyle = gr; g.beginPath(); g.ellipse(-1, 0, 15.5, 21, 0, 0, 7); g.fill(); g.lineWidth = 2.5; g.strokeStyle = ln; g.stroke(); g.fillStyle = ln; g.beginPath(); g.ellipse(-1, -1, 6.5, 9.5, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-1 - 6 * s, -9, 5, 6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-1 + 6 * s, 9, 2.5, 3, 0, 0, 7); g.fill(); g.restore();
        g.strokeStyle = ln; g.lineCap = 'round'; g.lineWidth = 6.5; g.beginPath(); g.moveTo(-27, 5); g.quadraticCurveTo(-18, -H - 1, 6, -H - 1); g.quadraticCurveTo(25, -H + 2, 32, 1); g.stroke(); g.lineWidth = 2; g.globalAlpha = .7; g.beginPath(); g.moveTo(-8, 22); g.quadraticCurveTo(12, 23, 24, 12); g.stroke(); g.globalAlpha = .45; g.beginPath(); g.moveTo(-14, -H - 9); g.quadraticCurveTo(6, -H - 13, 24, -H - 3); g.stroke(); g.globalAlpha = 1; if (o.fem) { g.lineWidth = 3; g.beginPath(); g.moveTo(28, -4); g.lineTo(38, -11); g.moveTo(24, -11); g.lineTo(32, -19); g.stroke(); }
      } else { g.strokeStyle = ln; g.lineCap = 'round'; g.lineWidth = 5.5; g.beginPath(); g.moveTo(-26, 6); g.quadraticCurveTo(2, 20, 30, 4); g.stroke(); }
      g.strokeStyle = o.brow || ln; g.lineWidth = o.fem ? 4 : 7; const a = f === 2 ? 7 : (o.angry ?? 4); g.beginPath(); g.moveTo(-25, -H - 17 + a); g.quadraticCurveTo(6, -H - 25, 32, -H - 14 - a * .3); g.stroke(); g.restore();
    }
    g.strokeStyle = 'rgba(150,80,60,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(130, 166); g.lineTo(125, 174); g.lineTo(130, 176); g.stroke(); g.strokeStyle = 'rgba(110,45,40,.9)'; g.lineWidth = 3.5;
    if (f === 2) { g.fillStyle = '#7a2a2a'; g.beginPath(); g.moveTo(108, 196); g.quadraticCurveTo(128, 190, 148, 196); g.quadraticCurveTo(144, 222, 128, 222); g.quadraticCurveTo(112, 222, 108, 196); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(114, 196, 28, 5); } else { g.beginPath(); g.moveTo(112, 203); g.quadraticCurveTo(128, 209, 146, o.smile ? 199 : 203); g.stroke(); }
    if (o.old) { g.strokeStyle = 'rgba(130,70,50,.5)'; g.lineWidth = 2.5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 26, 176); g.quadraticCurveTo(128 + s * 36, 190, 128 + s * 32, 206); g.stroke(); g.beginPath(); g.moveTo(128 + s * 28, 162); g.lineTo(128 + s * 64, 160); g.stroke(); } }
    if (o.beard) { g.fillStyle = o.beard; g.beginPath(); g.moveTo(72, 196); g.quadraticCurveTo(128, 178, 184, 196); g.quadraticCurveTo(150, 200, 128, 196); g.quadraticCurveTo(106, 200, 72, 196); g.fill(); g.fillRect(112, 222, 32, 34); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// Heroes' faces are drawn as vectors at high resolution and laid over the sculpt, so they stay sharp up close and can blink, talk and shout.
// Units are pixels of the author's character sheet, measured from the centre of the eye; x grows towards the temple.
const LOOK = {
  demid: { low: .055, sep: 357, iris: ['#2a1a14', '#5b3f33', '#a98468'], line: '#1b1114', brow: [[-102, -80], [-20, -112], [78, -127], 13], nose: 1, noseY: 186, mouth: 100, skin: 'rgba(205,120,88,' },
  david: { sep: 313, iris: ['#2c0a10', '#7c1e2a', '#d4565a'], line: '#19121a', brow: [[-56, -98], [2, -132], [70, -102], 9], nose: 0, noseY: 132, mouth: 66, skin: 'rgba(214,140,120,' } };
function heroFace(n, f) {
  const big = matchMedia('(pointer: coarse)').matches ? 512 : 1024, c = document.createElement('canvas'); c.width = big * 4; c.height = big; const g = c.getContext('2d'), L = LOOK[n], k = (f.e[1][0] - f.e[0][0]) / L.sep, mid = (f.e[0][0] + f.e[1][0]) / 2, P = (a) => { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 6) g.bezierCurveTo(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]); };
  const at = (u, v, sx, fn) => { g.save(); g.translate(u, 1 - v); g.scale(k * sx, k); fn(); g.restore(); }; g.lineCap = g.lineJoin = 'round';
  for (let fr = 0; fr < 4; fr++) {
    g.setTransform(big, 0, 0, big, fr * big, 0); g.save(); g.beginPath(); g.rect(.01, .01, .98, .98); g.clip();
    f.e.forEach(([u, v], i) => at(u, v - (L.low || 0), i ? 1 : -1, () => {
      const ang = fr === 2;
      if (fr !== 1) {
        const top = ang ? -44 : -60, W = [-74, -4, -58, top + 8, 38, top - 10, 102, -12, 96, 36, 42, 62, 0, 62, -46, 62, -70, 30, -74, -4];
        P(W); g.fillStyle = '#fdfaf8'; g.fill(); g.save(); P(W); g.clip();
        const gr = g.createLinearGradient(0, -58, 0, 58); gr.addColorStop(0, L.iris[0]); gr.addColorStop(.5, L.iris[1]); gr.addColorStop(1, L.iris[2]); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 46, 60, 0, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = L.iris[0]; g.stroke();
        g.fillStyle = L.iris[0]; g.beginPath(); g.ellipse(0, -2, 19, 27, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,225,205,.35)'; g.lineWidth = 7; g.beginPath(); g.ellipse(0, 2, 32, 43, 0, .5, 2.64); g.stroke();
        g.fillStyle = 'rgba(40,24,50,.42)'; P([-90, top - 30, -58, top + 26, 38, top + 12, 112, 6, 112, -90, 0, -120, -90, top - 30]); g.fill();
        g.fillStyle = '#fff'; const h = i ? 1 : -1; g.beginPath(); g.ellipse(-17 * h, -24, 13, 16, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(17 * h, 26, 6, 8, 0, 0, 7); g.fill(); g.restore();
        g.fillStyle = L.line; P([-84, 4, -62, top - 4, 34, top - 28, 124, 4, 116, 4, 112, 0, 101, -5, 40, top + 6, -54, top + 14, -84, 4]); g.fill();
        g.strokeStyle = L.line; g.lineWidth = 4.5; P([26, 63, 60, 60, 88, 38, 97, 12]); g.stroke(); g.globalAlpha = .45; g.lineWidth = 4; P([-50, top - 20, -10, top - 38, 50, top - 34, 92, -34]); g.stroke(); g.globalAlpha = 1;
      } else { g.fillStyle = L.line; P([-78, 14, -40, 46, 50, 48, 112, 8, 60, 34, -30, 34, -78, 14]); g.fill(); }
      const b = L.brow, dy = ang ? 14 : fr === 1 ? 6 : 0, w = b[3]; g.fillStyle = L.line; P([b[0][0], b[0][1] + dy * 1.6, b[1][0], b[1][1] - w * .7 + dy, b[1][0] + 30, b[1][1] - w * .9 + dy, b[2][0], b[2][1] + dy * .4, b[1][0] + 30, b[1][1] + w * .6 + dy, b[1][0], b[1][1] + w * .8 + dy, b[0][0], b[0][1] + dy * 1.6]); g.fill(); g.lineWidth = 3; g.strokeStyle = L.line; g.stroke();
    }));
    at(mid, f.e[0][1], 1, () => { g.fillStyle = L.skin + '.55)'; g.strokeStyle = 'rgba(120,60,45,.85)'; if (L.nose) { P([-6, L.noseY - 46, -14, L.noseY - 14, -20, L.noseY, -6, L.noseY + 4, 2, L.noseY - 4, 0, L.noseY - 26, -6, L.noseY - 46]); g.fill(); g.lineWidth = 5; P([-22, L.noseY, -18, L.noseY + 7, -12, L.noseY + 7, -9, L.noseY + 3]); g.stroke(); P([9, L.noseY + 3, 12, L.noseY + 7, 18, L.noseY + 7, 22, L.noseY]); g.stroke(); } else { g.lineWidth = 6; P([0, L.noseY - 16, 1, L.noseY - 6, 1, L.noseY + 6, 0, L.noseY + 14]); g.stroke(); } });
    at(f.m[0], f.m[1], 1, () => { const m = L.mouth; g.strokeStyle = '#5c2620'; if (fr === 2 || fr === 3) { const h = fr === 2 ? 62 : 26, w = m * (fr === 2 ? .74 : .5); g.save(); P([-w, -14, -w * .5, -24, w * .5, -24, w, -14, w * .9, h, -w * .9, h, -w, -14]); g.fillStyle = '#6e1f24'; g.fill(); g.clip(); g.fillStyle = '#fff6f0'; g.fillRect(-w, -26, w * 2, fr === 2 ? 20 : 11); g.fillStyle = '#d8696a'; g.beginPath(); g.ellipse(0, h, w * .6, h * .55, 0, 0, 7); g.fill(); g.restore(); g.lineWidth = 6; P([-w, -14, -w * .5, -24, w * .5, -24, w, -14, w * .9, h, -w * .9, h, -w, -14]); g.stroke(); } else { g.lineWidth = 6; P([-m, 0, -m * .4, 5, m * .4, 5, m, -1]); g.stroke(); g.lineWidth = 4; g.globalAlpha = .4; P([-26, 44, -8, 49, 8, 49, 26, 44]); g.stroke(); g.globalAlpha = 1; } });
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

const w1 = b => [[b, 1]], w2 = (a, b, t = .5) => [[a, 1 - t], [b, t]];
function buildBody(o) {
  const b = new Body(), R = rng(o.seed || 1), h = v => typeof v === 'number' ? hex(v) : v, skin = h(o.skin || 0xf7d5bd), top = h(o.top || 0x2a2a30), in_ = h(o.inner || o.top || 0xf4f2ee), pants = h(o.pants || 0x333844), hair = h(o.hair || 0x1c1b22), hi = h(o.hairHi || 0x4a4c5e), seg = o.lod ? 10 : 18, st = o.stout || 1;
  const dark = mul(top, .72);
  // torso
  const open = o.open ? .36 : 0; const T = (y, rx, rz, cz, w) => [y, rx * st, rz * st, 0, cz, top, w];
  b.loft([T(.845, .02, .02, 0, w1(0)), T(.85, .14, .105, 0, w1(0)), T(.9, .152, .115, 0, w1(0)), T(.94, .158, .12, 0, w1(0)), T(1.0, .158, .118, .002, w2(0, 1, .4)), T(1.1, .158, .116, .004, w1(1)), T(1.2, .17, .122, .004, w1(1)), T(1.3, .176, .118, 0, w1(1)), T(1.37, .158, .098, -.006, w1(1)), T(1.415, .1, .075, -.01, w1(1)), T(1.44, .052, .052, -.01, w1(1)), T(1.445, .01, .01, -.01, w1(1))], seg, {
    col: (a, r) => { const f = Math.min(a, TAU - a); if (f < open) return r === 1 ? mul(in_, .9) : in_; if (o.shirtBand && r === 5) return h(o.shirtBand); return r <= 2 ? dark : top; }, rf: (a, r) => { const f = Math.min(a, TAU - a); return open && f < open * .82 ? .93 : 1; },
  });
  if (o.open) for (const s of [-1, 1]) { b.tube([[s * .062, .86, .112], [s * .06, 1.0, .121], [s * .062, 1.2, .124], [s * .056, 1.36, .094]], [.007, .007, .007, .006], h(o.zip || 0x70727c), w1(1), 5); }
  if (o.hood) { const c = h(o.hood), hd = h(o.hoodOut || o.top); const A = Array.from({ length: 11 }, (_, i) => { const a = -2.5 + 5 * i / 10, t = Math.abs(a) / 2.5; return [Math.sin(a) * (.088 + .012 * (1 - t)), 1.435 - .1 * t ** 3, -Math.cos(a) * .088 - .012 + .03 * t * t]; }); b.tube(A, A.map((_, i) => .02 + .026 * Math.sin(i / 10 * Math.PI)), c, w1(1), 8); b.ball(0, 1.345, -.128, .112, .1, .052, c, w1(1), 12); b.ball(0, 1.325, -.142, .1, .085, .048, hd, w1(1), 12); }
  if (o.strings) for (const s of [-1, 1]) { b.tube([[s * .066, 1.372, .098], [s * .072, 1.29, .131], [s * .07, 1.19, .134]], [.0065, .0065, .0065], h(o.strings), w1(1), 5); b.ball(s * .07, 1.18, .134, .009, .018, .009, h(o.strings), w1(1), 6); }
  if (o.pack) { const c = h(o.pack); b.box(0, 1.17, -.18, .27, .4, .14, c, w1(1), .3); b.box(0, 1.08, -.262, .2, .19, .05, mul(c, 1.35), w1(1), .3); b.tube([[-.07, 1.4, -.19], [0, 1.43, -.2], [.07, 1.4, -.19]], [.012, .012, .012], mul(c, .8), w1(1), 5); for (const s of [-1, 1]) b.tube([[s * .1, 1.37, -.12], [s * .108, 1.415, -.02], [s * .115, 1.36, .092], [s * .128, 1.22, .118], [s * .14, 1.06, .1], [s * .145, .99, -.06]], [.024, .024, .024, .023, .02, .012], mul(c, 1.25), w1(1), 6, .4); }
  if (o.apron) b.loft([[.62, .1, .05, 0, .09, h(o.apron), w1(0)], [.9, .13, .05, 0, .085, h(o.apron), w1(0)], [1.2, .12, .05, 0, .09, h(o.apron), w1(1)], [1.27, .07, .03, 0, .095, h(o.apron), w1(1)]], 10, { col: a => { const f = Math.min(a, TAU - a); return f < 1.5 ? h(o.apron) : null; } });
  // legs
  const lw = o.legs || 1, LP = (s) => { const x = s * .087, t = s > 0 ? 7 : 10, k = t + 1, ft = t + 2, bag = o.baggy ? 1 : 0; const sk = o.skirt || o.shorts; const pc = pants, lc = sk ? (o.socks ? h(o.socks) : skin) : pants, kn = sk ? skin : pants;
    b.loft([[.095, .04 + .008 * bag, .044 + .008 * bag, s * .092, -.008, bag ? mul(pc, .8) : lc, w2(k, ft, .5)], [.15, .044 + .016 * bag, .05 + .016 * bag, s * .092, -.008, bag ? mul(pc, .86) : lc, w1(k)], [.19, .052 * lw + .022 * bag, .06 * lw + .02 * bag, s * .092, -.01, lc, w1(k)], [.32, .058 * lw + .018 * bag, .068 * lw + .014 * bag, s * .092, -.012, lc, w1(k)], [.45, .058 * lw + .02 * bag, .064 * lw + .018 * bag, s * .09, 0, kn, w2(k, t, .25)], [.52, .063 * lw + .02 * bag, .069 * lw + .018 * bag, s * .09, .004, kn, w2(k, t, .75)], [.62, .07 * lw + .018 * bag, .078 * lw + .014 * bag, s * .09, 0, pc, w1(t)], [.78, .08 * lw + .01 * bag, .092 * lw + .008 * bag, x, 0, pc, w1(t)], [.88, .082 * lw, .1 * lw, x * .9, 0, pc, w2(t, 0, .5)], [.93, .07, .09, x * .8, 0, pc, w1(0)]], o.lod ? 8 : 12); };
  LP(1); LP(-1); b.ball(0, .885, 0, .13 * st, .07, .1 * st, pants, w1(0), 12);
  if (o.cargo) for (const s of [-1, 1]) { const t = s > 0 ? 7 : 10, c = mul(pants, .93); b.box(s * .185, .63, 0, .035, .17, .13, c, w1(t), .25); b.box(s * .19, .7, 0, .04, .045, .142, mul(pants, .8), w1(t), .3); }
  if (o.skirt) { const c = h(o.skirt), sw = r => r < 1 ? [[0, .55], [7, .225], [10, .225]] : w1(0); b.loft([[o.skirtY || .56, .2, .19, 0, 0, mul(c, .9), sw(0)], [.72, .18, .16, 0, 0, c, sw(0)], [.88, .145, .118, 0, 0, c, sw(1)], [.95, .135, .105, 0, 0, c, sw(1)]], 16, { col: (a, r) => Math.floor(a * 16 / TAU + .01) % 2 ? c : mul(c, .86) }); }
  if (o.coat) { const c = h(o.coat), sw = [[0, .6], [7, .2], [10, .2]]; b.loft([[.34, .24, .2, 0, -.02, c, sw], [.6, .2, .17, 0, -.01, c, sw], [.88, .17, .13, 0, 0, c, w1(0)], [1.0, .165, .125, 0, 0, c, w1(0)]], 16, { col: a => { const f = Math.min(a, TAU - a); return f < .3 ? null : c; } }); }
  // shoes, lofted front to back
  for (const s of [-1, 1]) {
    const f = s > 0 ? 9 : 12, x = s * .092, up = h(o.shoe || 0x22222a), sole = h(o.sole || 0xf2f2f2), toe = h(o.toe || o.shoe || 0x22222a), wt = w1(f); const prof = [[-.085, .012, .05], [-.08, .036, .085], [-.04, .042, .112], [.01, .044, .108], [.06, .049, .078], [.11, .05, .062], [.15, .04, .052], [.168, .012, .03]];
    const sec = (z, w, hh, y0) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [x + Math.cos(a) * w, y0 + (Math.sin(a) * .5 + .5) * hh, z]; }); b.skin(prof.map(([z, w, hh]) => sec(z, w, hh, .02)), prof.map(() => wt), (r, i) => r >= 4 ? toe : (o.panel && (i < 1 || i === 4 || i === 9 || i === 5) && r >= 1 && r < 4 ? h(o.panel) : up)); b.skin(prof.map(([z, w]) => sec(z * 1.05, w + .006, .034, 0)), prof.map(() => wt), () => sole); if (o.panel) for (let k = 0; k < 3; k++) b.box(x, .096 - k * .013, .035 + k * .02, .05, .008, .012, h(o.panel), wt, .3);
  }
  // arms
  for (const s of [-1, 1]) {
    const a = s > 0 ? 3 : 5, f = a + 1, x = s * .2, sl = o.sleeve || 0, ac = sl ? skin : top, ub = o.band ? h(o.band) : ac, lng = o.arm || 1, Y = y => 1.365 - (1.365 - y) * lng; const fat = o.baggyArm ? .012 : 0;
    b.loft([[Y(.845), .024, .028, x, .0, ac, w1(f)], [Y(.85), .036 + fat * .3, .04 + fat * .3, x, 0, sl ? ac : dark, w1(f)], [Y(.895), .036 + fat * .5, .04 + fat * .5, x, 0, ac, w1(f)], [Y(.93), .042 + fat, .046 + fat, x, 0, ac, w1(f)], [Y(1.05), .046 + fat, .049 + fat, x, 0, ac, w2(f, a, .2)], [Y(1.12), .047 + fat, .051 + fat, x, 0, sl ? ac : top, w2(f, a, .8)], [Y(1.2), .05 + fat, .055 + fat, s * .197, 0, ub, w1(a)], [Y(1.265), .053 + fat, .058 + fat, s * .194, 0, top, w1(a)], [1.33, .056 + fat * .6, .062 + fat * .6, s * .184, 0, top, w1(a)], [1.385, .04, .05, s * .165, 0, top, w2(a, 1, .3)], [1.41, .012, .02, s * .15, 0, top, w1(1)]], o.lod ? 8 : 12);
    const hy = Y(.8); b.ball(x, hy, .004, .02, .047, .036, skin, w1(f), 8); if (!o.lod) { for (let k = 0; k < 4; k++) b.tube([[x, hy - .02, -.021 + k * .0165], [x + s * -.004, hy - .06, -.02 + k * .0165], [x + s * -.016, hy - .085 + Math.abs(k - 1.6) * .006, -.018 + k * .0155]], [.0105, .0098, .006], skin, w1(f), 5); b.tube([[x, hy + .01, .026], [x - s * .008, hy - .025, .048], [x - s * .014, hy - .05, .046]], [.012, .011, .006], skin, w1(f), 5); }
    if (o.claw) for (let k = 0; k < 4; k++) b.tube([[x, hy - .04, -.03 + k * .02], [x, hy - .13, -.036 + k * .026], [x, hy - .22, -.02 + k * .03]], [.014, .01, .001], hex(0x2a1c3a), w1(f), 4);
  }
  // neck, head
  const HS = o.headS || 1.1, Hy = 1.43, hp = (x, y, z) => [x * HS, Hy + y * HS, z * HS], wh = w1(2); b.loft([[1.4, .046, .046, 0, -.012, skin, w1(1)], [1.43, .042, .043, 0, -.008, mul(skin, .9), w2(1, 2)], [1.5, .042, .044, 0, 0, mul(skin, .86), wh]], 10);
  const HR = [[.036, .006, .006, .06], [.04, .026, .024, .056], [.056, .046, .047, .043], [.082, .066, .072, .026], [.115, .083, .092, .011], [.15, .0925, .102, .003], [.19, .098, .107, -.002], [.23, .095, .104, -.006], [.268, .079, .087, -.008], [.296, .05, .055, -.008], [.31, .004, .004, -.008]];
  b.loft(HR.map(([y, rx, rz, cz]) => [Hy + y * HS, rx * HS * (o.fem ? .97 : 1), rz * HS, 0, cz * HS, skin, wh]), o.lod ? 14 : 22, { uv: (p, r, s) => { const n = o.lod ? 14 : 22, a = (s + 1) / n * TAU; return Math.cos(a) > .05 && r >= 1 && r < 8 ? [(p[0] / HS + .108) / .216, ((p[1] - Hy) / HS - .036) / .222, 1] : null; } });
  if (!o.ghost) { for (const s of [-1, 1]) b.ball(s * .1 * HS, Hy + .142 * HS, -.008, .013, .032, .021, mul(skin, .96), wh, 6); b.tube([hp(0, .152, .102), hp(0, .125, .117), hp(0, .118, .1)], [.004, .0085, .004], skin, wh, 5); }
  // hair strands
  if (o.style !== 'none') {
    const C0 = [0, .19, -.006], Sf = (ph, el, r) => hp(C0[0] + Math.sin(ph) * Math.cos(el) * .1 * r, C0[1] + Math.sin(el) * .118 * r, C0[2] + Math.cos(ph) * Math.cos(el) * .11 * r); const strand = (ph, e0, e1, e2, r1, r2, wd, sk = 0, fl = .5) => { const A = Sf(ph, e0, .96), M = Sf(ph + sk * .4, e1, r1), E = Sf(ph + sk, e2, r2), n = 5, pts = [], rad = []; for (let i = 0; i <= n; i++) { const t = i / n, q = 1 - t; pts.push([0, 1, 2].map(j => A[j] * q * q + 2 * M[j] * q * t + E[j] * t * t)); rad.push(wd * HS * (t < .4 ? .75 + t * .6 : Math.pow((1 - t) / .6, .95)) + .0006); } const s1 = .86 + R() * .24; b.tube(pts, rad, [mul(hair, s1), mul(hair, s1), hi, mul(hair, s1), mul(hair, s1 * .9)], wh, 5, fl); };
    const cap = [[.16, 1.05], [.19, 1.07], [.23, 1.08], [.268, 1.1], [.3, 1.1], [.325, .1]]; b.loft(cap.map(([y, k], i) => [Hy + y * HS, [.096, .1, .098, .083, .052, .004][i] * k * HS, [.106, .109, .106, .092, .058, .004][i] * k * HS, 0, -.01 * HS, hair, wh]), 16, { col: (a, r) => { const f = Math.min(a, TAU - a); return f < 1.15 && r < 2 ? null : hair; } });
    const ring = (n, f, from = -Math.PI, to = Math.PI) => { for (let i = 0; i < n; i++) f(from + (to - from) * (i + .5 + (R() - .5) * .5) / n, i); };
    const s = o.style || 'spiky', back = 1.25;
    if (s === 'spiky' || s === 'messy') { const m = s === 'messy' ? .8 : 1;
      ring(9, p => strand(p, 1.22, .98, (s === 'messy' ? .55 : .74) + R() * .3, 1.3, (1.5 + R() * .3) * m, .05, (R() - .5) * .6, .42)); ring(10, p => strand(p, 1.15, .55, .1 + R() * .3, 1.24, (1.42 + R() * .22) * m, .05, (R() - .5) * .5, .42)); ring(8, p => strand(p, .75, .1, -.42 - R() * .2, 1.2, (1.34 + R() * .16) * m, .044, (R() - .5) * .4, .42), back, TAU - back); ring(6, p => strand(p, .2, -.4, -.98 - R() * .2, 1.12, 1.2 + R() * .12, .036, (R() - .5) * .3, .42), 1.75, TAU - 1.75);
      ring(8, (p, i) => strand(p * .52, 1.3, .52, -.0 - R() * .2 - Math.abs(p) * .16, 1.2, 1.12, .036, (i % 2 ? .3 : -.16) + (R() - .5) * .2, .4), -2.3, 2.3); for (const q of [-1, 1]) { strand(q * 1.22, .9, .1, -.55, 1.14, 1.1, .028, -q * .14, .5); strand(q * 1.5, .7, 0, -.42, 1.17, 1.2, .036, 0, .45); } }
    else if (s === 'short') { ring(11, p => strand(p, 1.3, .8, .42, 1.14, 1.17, .034, .2)); ring(11, p => strand(p, .8, .2, -.3, 1.1, 1.08, .028, .1), back, TAU - back); ring(7, p => strand(p, 1.2, .6, .2, 1.13, 1.08, .026, .3), -1, 1); }
    else { ring(9, p => strand(p, 1.45, .8, .1, 1.16, 1.14, .036)); const ln = s === 'long' ? 2.6 : s === 'bun' ? .1 : 0; ring(13, p => { const x = Math.sin(p), z = Math.cos(p); if (ln > 1) { const pts = [0, 1, 2, 3, 4].map(i => { const t = i / 4; return hp(x * (.1 + .012 * i), .26 - t * .5, z * (.108 + .004 * i) - .012 * i); }); b.tube(pts, [.024, .032, .032, .028, .004], [hair, hi, hair, hair], [wh, wh, w2(2, 1, .3), w2(2, 1, .7), w1(1)], 5, .5); } else strand(p, .8, .05, -.62 - (s === 'bob' ? .2 : 0), 1.2, 1.12, .034, 0, .5); }, 1.2, TAU - 1.2); ring(8, p => strand(p, 1.3, .55, .06, 1.17, 1.09, .027, .05, .4), -.95, .95); for (const q of [-1, 1]) strand(q * 1.12, 1, .1, -.7, 1.12, 1.08, .024, 0, .5); if (s === 'bun') { const q = hp(0, .3, -.09); b.ball(...q, .062, .055, .058, hair, wh, 9); b.tube([hp(-.11, .33, -.09), hp(.11, .29, -.09)], [.006, .006], hex(0xc23a2c), wh, 5); } }
  }
  if (o.hat === 'cap') { const c = h(o.hatC || 0x30508a), y = Hy + .235 * HS; b.loft([[y, .12, .13, 0, -.008, c, wh], [y + .03, .122, .132, 0, -.008, c, wh], [y + .1, .1, .108, 0, -.012, c, wh], [y + .125, .01, .01, 0, -.012, c, wh]], 14); b.skin([0, 1].map(k => Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - .5) * 2.2; return [Math.sin(a) * (.118 + k * .012), y + .006 - k * .022, Math.cos(a) * (.128 + k * .075) - .008]; })), [wh, wh], () => mul(c, .7), null, true); }
  if (o.hat === 'conductor') { const c = h(0x16121e), y = Hy + .2 * HS; b.loft([[y, .118, .128, 0, 0, hex(0x5a1c2c), wh], [y + .045, .12, .13, 0, 0, c, wh], [y + .085, .165, .17, 0, 0, c, wh], [y + .115, .16, .165, 0, 0, c, wh], [y + .125, .01, .01, 0, 0, c, wh]], 16); b.ball(0, y + .07, .14, .02, .026, .012, hex(0xf0c040), wh, 6); }
  if (o.hat === 'band') { const y = Hy + .235 * HS; b.loft([[y, .11, .12, 0, 0, h(o.hatC || 0xf0ece0), wh], [y + .035, .109, .118, 0, 0, h(o.hatC || 0xf0ece0), wh]], 16); }
  if (o.horns) for (const s of [-1, 1]) b.tube([hp(s * .06, .27, .05), hp(s * .1, .36, .08), hp(s * .095, .46, .06)], [.03, .021, .002], hex(0xe8d8b0), wh, 7);
  return b.geometry();
}

const HEROES = {
  demid: { seed: 11, skin: 0xfbdcc8, hair: 0x202129, hairHi: 0x565a70, style: 'spiky', top: 0x2c2d33, inner: 0xf6f5f2, open: 1, zip: 0xb0b2b8, hood: 0xe9e9ea, hoodOut: 0xd8d8dc, strings: 0xffffff, band: 0xf2f2f2, baggyArm: 1, pants: 0xc6a675, cargo: 1, baggy: 1, legs: 1.05, shoe: 0x26262c, toe: 0xf4f4f2, panel: 0xf4f4f2, sole: 0xffffff, iris: '#5a3a22', iris2: '#a8743c', angry: 4, smile: 1 },
  david: { seed: 23, skin: 0xfae0d6, hair: 0x1b1a22, hairHi: 0x4c4658, style: 'messy', top: 0x25252d, inner: 0x111116, open: 1, zip: 0x55555f, hood: 0x2e2e38, hoodOut: 0x25252d, strings: 0x3c3c46, baggyArm: 1, pants: 0x272a34, legs: .96, pack: 0x1a1a21, shoe: 0x1e1e24, sole: 0xe4e4e8, iris: '#8c1422', iris2: '#e8505a', angry: 7, eh: 20 },
};
export const CAST = {
  ...HEROES,
  ume: { seed: 5, skin: 0xf0cdb0, hair: 0xc8c4c8, hairHi: 0xf0eef0, style: 'bun', fem: 1, top: 0x7a4a6a, inner: 0xf0e4d0, pants: 0x5a3a52, skirt: 0x6a4260, skirtY: .3, apron: 0xf4ecd8, stout: 1.12, shoe: 0x5a4030, iris: '#4a3a30', old: 1, smile: 1, eh: 15, scale: .86 },
  kenji: { seed: 6, skin: 0xe0b48e, hair: 0x8a868c, hairHi: 0xb8b4bc, style: 'short', top: 0x2c4a6c, inner: 0xe8dcc0, open: 1, pants: 0x3a3430, sleeve: 1, stout: 1.1, hat: 'band', shoe: 0x6a4a30, sole: 0x3a2a20, iris: '#3a2c20', beard: '#8a868c', old: 1, eh: 15 },
  yuki: { seed: 7, skin: 0xfde4da, hair: 0x2a1c2c, hairHi: 0x6a4a6c, style: 'long', fem: 1, top: 0xf6f2ee, inner: 0xf6f2ee, pants: 0xc8322c, skirt: 0xd23a30, skirtY: .2, baggyArm: 1, shoe: 0xf0ece4, iris: '#a85a20', iris2: '#f0b850', smile: 1, eh: 25, scale: .95 },
  rin: { seed: 8, skin: 0xf2c8a8, hair: 0xb8482c, hairHi: 0xf08a58, style: 'bob', fem: 1, top: 0xf0b030, inner: 0x3a3a44, open: 1, pants: 0x4a6078, cargo: 1, baggy: 1, hat: 'cap', hatC: 0x3a4a58, shoe: 0x5a3a28, iris: '#2a7a5a', iris2: '#70d8a0', angry: 6, eh: 23, scale: .94 },
  kage: { seed: 9, ghost: 1, skin: 0x100c18, hair: 0x100c18, hairHi: 0x2a1c40, style: 'messy', top: 0x100c18, pants: 0x100c18, shoe: 0x100c18, sole: 0x100c18, arm: 1.28, claw: 1, stout: .84, legs: .8, lod: 1, eye: '#fff4ff' },
  runner: { seed: 10, ghost: 1, skin: 0x100c18, hair: 0x100c18, hairHi: 0x2a1c40, style: 'spiky', top: 0x100c18, pants: 0x100c18, shoe: 0x100c18, sole: 0x100c18, arm: 1.12, claw: 1, stout: .74, legs: .74, lod: 1, eye: '#ff9ac0', scale: .84, grin: 1 },
  // the user's zombie sculpt in four sets of clothes
  z0: { zomb: 1, blank: 1, tex: 'a' }, z1: { zomb: 1, blank: 1, tex: 'b', scale: 1.04 }, z2: { zomb: 1, blank: 1, tex: 'c', scale: .97 }, z3: { zomb: 1, blank: 1, tex: 'd', scale: .93 },
  brute: { zomb: 1, blank: 1, tex: 'e', scale: 1.5, wide: 1.22 },
  oni: { seed: 12, ghost: 1, skin: 0x100c18, hair: 0x2a0c18, hairHi: 0x6a1c30, style: 'long', top: 0x100c18, pants: 0x100c18, shoe: 0x100c18, sole: 0x100c18, arm: 1.2, claw: 1, stout: 1.45, legs: 1.35, lod: 1, horns: 1, eye: '#ffc040', grin: 1, scale: 1.75, headS: 1.05 },
  boss: { seed: 13, ghost: 1, skin: 0x100c18, hair: 0x100c18, hairHi: 0x2a1c40, style: 'none', top: 0x181020, inner: 0x501828, open: 1, pants: 0x100c18, coat: 0x140e1c, shoe: 0x100c18, sole: 0x100c18, arm: 1.2, claw: 1, stout: 1.05, hat: 'conductor', eye: '#ff3a4a', scale: 2.7 },
};
const PR = rng(404); // eight reusable passers-by
for (let i = 0; i < 8; i++) { const f = i % 2; CAST['ped' + i] = { seed: 50 + i, lod: 1, skin: PR.pick([0xf7d5bd, 0xf0c8a8, 0xfbe0d0]), hair: PR.pick([0x2a2024, 0x4a3024, 0x7a5030, 0x1c1c24, 0xc89a58]), hairHi: 0x8a7468, style: f ? PR.pick(['bob', 'long', 'long']) : PR.pick(['short', 'messy', 'spiky']), fem: f, top: PR.pick([0xd85a4a, 0x3a7a9a, 0xe8c060, 0x5a8a5a, 0xf0e8dc, 0x8a5a9a, 0x3a4468]), inner: PR.pick([0xf4f0e8, 0x2a2c38]), open: PR() < .5 ? 1 : 0, pants: PR.pick([0x3a4258, 0x5a4a40, 0x2c2c34, 0x8a8070]), skirt: f && PR() < .7 ? PR.pick([0x3a4468, 0xa84858, 0x4a6a5a]) : 0, socks: 0x2a2a34, shoe: PR.pick([0x4a3428, 0x2a2a30, 0xe8e4dc]), iris: PR.pick(['#4a3020', '#2a5a7a', '#3a6a3a']), smile: 1, eh: f ? 24 : 20, scale: f ? .94 : 1, pack: PR() < .4 ? PR.pick([0x8a4a3a, 0x3a5a7a]) : 0 }; }

// ---------- weapons ----------
const wmat = {};
export function weapon(kind) {
  if (kind !== 'bat' && kind !== 'katana') { const g = painted('w/' + kind), o = new THREE.Group(); wmat.a ??= carMaterial(false); wmat.b ??= carMaterial(true); const bow = kind === 'prism' || kind === 'plume'; o.add(new THREE.Mesh(g, wmat.a), new THREE.Mesh(g, wmat.b)); o.scale.setScalar(bow ? 1.05 : .98); return o; }
  const b = new Body(), w = w1(0), T = (pts, r, c, s = 7, f = 1) => b.tube(pts, r, c, w, s, f), wood = hex(0xc8935a);
  if (kind === 'bat') { T([[0, 0, -.1], [0, 0, -.08], [0, 0, .08], [0, .02, .3], [0, .04, .62], [0, .042, .68], [0, .042, .7]], [.005, .024, .017, .024, .036, .034, .005], [hex(0x2a2428), hex(0x2a2428), wood, wood, wood, wood]); }
  else if (kind === 'katana') { T([[0, 0, -.14], [0, 0, -.13], [0, 0, .08], [0, 0, .09]], [.004, .017, .016, .012], [hex(0xc23a2c), hex(0x2a2a3a), hex(0x2a2a3a)]); T([[0, 0, .085], [0, 0, .09], [0, 0, .1], [0, 0, .105]], [.005, .042, .042, .005], hex(0xe0b040), 10); T([[0, 0, .1], [0, .012, .4], [0, .045, .75], [0, .07, .9]], [.017, .016, .013, .001], [hex(0xdfe8f0), hex(0xf4faff), hex(0xffffff)], 6, .35); }
  const g = b.geometry(); g.setAttribute('aP', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); const o = new THREE.Group(); wmat.a ??= carMaterial(false); wmat.b ??= carMaterial(true); o.add(new THREE.Mesh(g, wmat.a), new THREE.Mesh(g, wmat.b)); return o;
}

const cache = {}, rigs = {}, DOWN = V3(0, -1, 0);
// Heroes are the author's own sculpts, painted and rigged in Blender.
export async function loadHeroes(base = 'models/') {
  await Promise.all(['demid', 'david', 'zombie'].map(async n => {
    const zs = n === 'zombie' ? ['z0', 'z1', 'z2', 'z3', 'brute'] : null, tl = new THREE.TextureLoader(), [j, buf, c] = await Promise.all([fetch(base + n + '.json').then(r => r.json()), loadPack().then(f => f(n)), zs ? Promise.all(zs.map(z => tl.loadAsync(`${base}zombie_${CAST[z].tex}.webp`))) : tl.loadAsync(base + n + '.webp')]); for (const t of zs ? c : [c]) t.anisotropy = 4;
    const v = j.nv, pos = new Float32Array(buf, 0, v * 3), uv = new Float32Array(buf, v * 12, v * 2); let o = v * 20; const take = (T, k) => { const r = new T(buf, o, v * k); o += v * k; return r; }; const nr = take(Int8Array, 3), cl = take(Uint8Array, 3), fl = take(Uint8Array, 1), si = take(Uint8Array, 4), sw = take(Uint8Array, 4); o += -o & 3; const ix = new Uint32Array(buf, o, j.n);
    const g = new THREE.BufferGeometry(), A = (k, r, m, nm) => g.setAttribute(k, new THREE.BufferAttribute(r, m, nm)); A('position', pos, 3); A('uv', uv, 2); A('normal', nr, 3, true); A('color', cl, 3, true); A('aF', Float32Array.from(fl), 1); A('skinIndex', si, 4); A('skinWeight', sw, 4, true); g.setIndex(new THREE.BufferAttribute(ix, 1)); const lite = new THREE.BufferGeometry(); for (const k in g.attributes) lite.setAttribute(k, g.attributes[k]); lite.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o + j.n * 4, j.n2), 1)); g.lite = lite;
    const q = (a, c2) => new THREE.Quaternion().setFromUnitVectors(V3(...j.J[c2]).sub(V3(...j.J[a])).normalize(), DOWN), off = {}; for (const a of [3, 5]) { const o2 = new THREE.Quaternion().setFromUnitVectors(V3(...(a === 3 ? j.dirL : j.dirR)), DOWN); off[a] = [null, o2]; off[a + 1] = [o2.clone().invert(), o2]; if (a === 5) off[13] = [o2.clone().invert(), null]; } for (const a of [7, 10]) { const t = q(a, a + 1), s2 = q(a + 1, a + 2); off[a] = [null, t]; off[a + 1] = [t.clone().invert(), s2]; off[a + 2] = [s2.clone().invert(), null]; }
    if (zs) { const t = faceTexture(CAST.z0), U2 = j.U.map(m => new THREE.Matrix4().fromArray(m)); zs.forEach((z, i) => { cache[z] = { g, t }; rigs[z] = { J: j.J, off, c: c[i], U: U2 }; }); return; }
    cache[n] = { g, t: heroFace(n, j.face) }; rigs[n] = { J: j.J, off, c, fc: [...j.face.o, j.face.w] };
  }));
}

export class Actor {
  constructor(kind) {
    const o = CAST[kind], k = cache[kind] ??= { g: buildBody(o), t: faceTexture(o) }; this.kind = kind; this.o = o; this.g = new THREE.Group(); this.scale = o.scale || 1; this.g.scale.set(this.scale * (o.wide || 1), this.scale, this.scale * (o.wide || 1));
    this.u = { uFace: { value: k.t }, uFr: { value: 0 }, uFlash: { value: 0 }, uFlC: { value: V3(1, .95, .9) }, uGhost: { value: o.ghost ? 1 : o.zomb ? .3 : 0 }, uDis: { value: 0 }, uLamp: { value: V3() }, uLampD: { value: V3(0, 1, 0) }, uArt: { value: 0 }, uFc: { value: V3(0, 0, 0) } };
    const rg = this.rig = rigs[kind], RJ = rg ? REST.map((r, i) => [...rg.J[i], r[3]]) : REST; this.y0 = RJ[0][1]; if (rg) { this.u.uBody = { value: rg.c }; this.u.uArt.value = 1; if (rg.fc) this.u.uFc.value.set(...rg.fc); } this.b = RJ.map(([x, y, z, p], i) => { const b = new THREE.Bone(); const q = p < 0 ? [0, 0, 0] : RJ[p]; b.position.set(x - q[0], y - q[1], z - q[2]); return b; }); if (o.arm && !rg) for (const i of [4, 6]) b_len(this.b[i], o.arm); REST.forEach(([, , , p], i) => { if (p >= 0) this.b[p].add(this.b[i]); }); this.g.add(this.b[0]);
    const m = new THREE.SkinnedMesh(k.g, charMaterial(this.u)), l = new THREE.SkinnedMesh(k.g.lite || k.g, charOutline(this.u)); this.full = k.g; this.lite = k.g.lite; this.g.add(m, l); this.g.updateMatrixWorld(true); const sk = new THREE.Skeleton(this.b); if (rg?.U) sk.boneInverses.forEach((q, i) => q.multiply(rg.U[i])); /* the sculpt is posed mid-step; U stands it upright */ m.bind(sk); l.bind(sk, m.bindMatrix); m.boundingSphere = l.boundingSphere = new THREE.Sphere(V3(0, 1, 0), 2.2); if (this.lite) this.tiny = k.g.tiny ??= coarse(k.g.lite, .09, THREE.BufferGeometry); if (!o.ghost) { const s = new THREE.SkinnedMesh(this.tiny || k.g, m.material); s.bind(sk, m.bindMatrix); s.boundingSphere = m.boundingSphere; s.layers.set(3); this.g.add(s); } this.m = m; this.l = l; m.renderOrder = -9; l.renderOrder = -8.5;
    this.r = new Float32Array(42); this.t = new Float32Array(42); this.ph = Math.random() * 6; this.hy = 0; this.hyT = 0; this.tm = Math.random() * 9; this.lean = 0; this.lampT = 0;
  }
  hold(kind) { if (this.wk === kind) return; if (this.wo) this.b[13].remove(this.wo); this.wk = kind; if (kind) this.b[13].add(this.wo = weapon(kind)); else this.wo = null; }
  // a weapon that is not in use hangs across the back
  stow(v) { const w = this.wo; if (!w || (w.v === v && w.parent)) return; w.v = v; if (v) { this.b[1].add(w); w.position.set(-.17, .60, -.19); w.rotation.set(Math.PI / 2, 0, 0); w.rotateY(-.42); } else { this.b[13].add(w); w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); } }
  umbrella(k) { if (this.uk === k) return; this.uk = k; if (this.um) { this.g.remove(this.um); this.um = null; } if (k) { const g = painted('p/' + k); wmat.a ??= carMaterial(false); this.um = new THREE.Mesh(g, wmat.a); this.um.position.set(-.27, 1.06, .22); this.um.rotation.set(-.06, 0, .05); this.g.add(this.um); } }
  // s: {spd, air, act, p, n, sit, down, talk, guard}
  animate(dt, s) {
    const t = this.t, S = (b, x, y = 0, z = 0) => { t[b * 3] = x; t[b * 3 + 1] = y; t[b * 3 + 2] = z; }; this.tm += dt; const tm = this.tm, v = s.spd || 0; let k = 14, hy = 0; const br = Math.sin(tm * 1.9);
    if (v > .35 && !s.air) { this.ph += dt * (v < 3 ? 3.2 + v * 1.9 : 6.2 + v * .82); }
    const c = Math.cos(this.ph), n = Math.sin(this.ph), run = clamp((v - 2.2) / 2.5), wk = clamp(v / 1.4);
    S(0, 0); S(1, .03 + br * .012); S(2, (this.kind === 'demid' ? -.17 : -.05) - br * .01, Math.sin(tm * .5) * .12); S(3, .04, 0, .1 + br * .012); S(4, -.18); S(5, .04, 0, -.1 - br * .012); S(6, -.18); S(7, 0, .06, .02); S(8, .03); S(9, 0); S(10, 0, -.06, -.02); S(11, .03); S(12, 0);
    if (v > .35) {
      const A = lerp(.46, 1.02, run) * wk; S(7, -n * A - .12 * run, 0, 0); S(8, .1 + Math.max(0, c) * lerp(.75, 1.75, run) * wk + .12 * run); S(9, -.15 * Math.max(0, -c)); S(10, n * A - .12 * run, 0, 0); S(11, .1 + Math.max(0, -c) * lerp(.75, 1.75, run) * wk + .12 * run); S(12, -.15 * Math.max(0, c));
      const AA = lerp(.42, .95, run) * wk; S(3, n * AA + .1 * run, 0, lerp(.1, .24, run)); S(4, lerp(-.3, -1.5, run)); S(5, -n * AA + .1 * run, 0, -lerp(.1, .24, run)); S(6, lerp(-.3, -1.5, run)); S(0, .06 * run, n * .1 * wk, 0); S(1, lerp(.04, .24, run), -n * .24 * wk, 0); S(2, -.18 * run, n * .12 * wk, 0); hy = Math.abs(c) * .045 * wk * (1 + run) - .03 * run; k = 24;
    }
    if (this.wk && v < 3) { S(5, -.35 + (v > .3 ? -n * .2 : 0), .1, -.2); S(6, -.6); }
    if (this.o.ghost && !s.act) { S(1, .42 + Math.sin(tm * 1.7) * .06, t[4] * .6, Math.sin(tm * 1.1) * .06); S(2, -.35, 0, Math.sin(tm * 2.3) * .16); S(3, -.75 + Math.sin(tm * 2) * .15 + n * .2 * wk, 0, .22); S(4, -.5); S(5, -.75 + Math.sin(tm * 2 + 1) * .15 - n * .2 * wk, 0, -.22); S(6, -.5); }
    if (this.o.zomb && !s.act) { const lz = Math.sin(this.ph) * .5 + .5; S(1, .3 + Math.sin(tm * 1.3) * .07, t[4] * .5, .1 + Math.sin(this.ph) * .1 * wk); S(2, -.12, Math.sin(tm * .9) * .2, .22 + Math.sin(tm * 1.9) * .1); S(3, -1.25 + Math.sin(tm * 1.6) * .12 + n * .1 * wk, 0, .12); S(4, -.35 - .2 * lz); S(5, -.95 + Math.sin(tm * 1.6 + 2) * .16 - n * .1 * wk, 0, -.2); S(6, -.55); if (v > .35 && v < 5) { S(11, .1 + Math.max(0, -c) * .35 * wk); S(10, n * .42, -.25, -.06); hy -= .02 + .03 * lz; } }
    if (s.talk) { S(3, -.5 + Math.sin(tm * 2.6) * .18, 0, .25); S(4, -1.1 + Math.sin(tm * 3.1) * .25); S(2, Math.sin(tm * 3) * .07, Math.sin(tm * 1.3) * .1); }
    if (s.air) { S(7, -.75); S(8, 1.15); S(10, .22); S(11, .75); S(3, -.5, 0, .75); S(4, -.6); S(5, .25, 0, -.8); S(6, -.6); S(1, .12); k = 16; }
    if (s.sit) { S(0, -.12); S(1, .1); S(7, -1.35, .12); S(8, 1.25); S(10, -1.35, -.12); S(11, 1.25); S(3, -1.15, 0, .02); S(4, -.45); S(5, -1.15, 0, -.02); S(6, -.45); hy = -.42; if (s.lap) { S(3, -.42, 0, -.02); S(4, -.92); S(5, -.40, 0, .02); S(6, -.98); } }
    if (this.wo) { this.stow(!!s.put && !s.act); this.wo.visible = !s.swim && s.put !== 2; } if (this.um) { S(5, -.95, 0, -.12); S(6, -1.35); }
    if (s.eat) { const q = Math.sin(tm * 2.6) * .5 + .5; S(5, lerp(-.62, -.98, q), .32, .02); S(6, lerp(-1.15, -1.72, q)); S(3, -.72, 0, .05); S(4, -1.05); S(1, .16 + (1 - q) * .1); S(2, .16 + (1 - q) * .12); }
    if (s.swim) { // lying: a wide breast stroke; upright: treading water
      const q = tm * (s.swim > 1 ? 6.4 : 4.4), w = Math.sin(q), f = clamp(v / 1.6), u = w * .5 + .5; k = 12; S(0, lerp(.12, 1.28, f), 0, Math.sin(q * .5) * .06); S(1, lerp(.05, -.18, f)); S(2, lerp(-.1, -.85, f)); for (const [a, e] of [[3, 1], [5, -1]]) { S(a, lerp(-.75 + w * .25, lerp(-2.95, -1.5, u), f), 0, e * lerp(.85 + w * .35, lerp(.15, 1.35, u), f)); S(a + 1, lerp(-.55, -.15 - Math.max(0, Math.cos(q)) * .9, f)); } for (const [a, e] of [[7, 1], [10, -1]]) { const p = Math.sin(q + e * lerp(1.57, .25, f)); S(a, lerp(-.5 + p * .5, -.15 - Math.max(0, -p) * .8, f), 0, e * lerp(.1, .12 + Math.max(0, -p) * .4, f)); S(a + 1, lerp(.7 - p * .4, .15 + Math.max(0, -p) * 1.3, f)); S(a + 2, .5); } }
    if (s.ride) { // on a bicycle: legs follow the pedals, hands stay on the bars; every joint is solved, so any body size fits
      k = 45; const R = s.ride, z = this.scale, B = this.b, len = i => Math.hypot(B[i].position.x, B[i].position.y, B[i].position.z), Y = R.rack ? .90 : .99; hy = Y / z - this.y0;
      const bend = (dz, dy, a, b) => { const d = clamp(Math.hypot(dz, dy), .08, (a + b) * .995); return [Math.atan2(dz, -dy), Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))]; };
      if (R.rack) { const w = Math.sin(tm * 3) * .05; S(0, 0); S(1, .16); S(2, -.1, Math.sin(tm * .7) * .35); S(3, -1.05, 0, .1); S(4, -.45); S(5, -1.05, 0, -.1); S(6, -.45); S(7, -1.0 + w, 0, .3); S(8, .95 - w); S(9, .1); S(10, -1.0 - w, 0, -.3); S(11, .95 + w); S(12, .1); }
      else { const T = .40 + (R.fast ? .16 : 0); S(0, 0); S(1, T, 0, 0); S(2, -T * .85, R.st * .25); for (const [h, sd] of [[7, 0], [10, Math.PI]]) { const a = R.a + sd, [f, u, n] = bend((.06 + Math.sin(a) * .16 - .04) / z, (.30 + Math.cos(a) * .16 + .10 - Y) / z, len(h + 1), len(h + 2)); S(h, -(f + u), 0, 0); S(h + 1, n); S(h + 2, f + u - n + .12); }
        for (const [h, e] of [[3, 1], [5, -1]]) { const up = B[h].position.y, sy = Y / z + B[1].position.y + Math.cos(T) * up, sz = Math.sin(T) * up, [f, u, n] = bend((.47 - e * R.st * .13) / z - sz, 1.0 / z - sy, len(h + 1), .27); S(h, -(f - u) - T, 0, e * .16); S(h + 1, -n); } } }
    if (s.down) { S(0, -1.45); S(1, .1); S(3, .2, 0, 1.1); S(5, .1, 0, -1.3); S(7, -.3); S(8, .7); S(10, .05); S(11, .2); hy = -.76; k = 9; }
    const p = s.p || 0, e = (a, b) => smooth(a, b, p);
    if (s.act === 'atk') { k = 40; const nn = s.n % 3; if (nn < 2) { const d = nn ? -1 : 1, sw = lerp(-1.05, 1.15, e(.22, .52)) * d * (1 - e(.72, 1) * .7); S(1, .16, sw, 0); S(0, .05, sw * .35, 0); S(5, -1.42 + .1 * d, 0, -.25 - .5 * d * (1 - e(.2, .5))); S(6, -.28 - .8 * (1 - e(.2, .45))); S(3, -.5, 0, .5); S(4, -1.2); S(7, -.42 * d); S(8, .35); S(10, .42 * d); S(11, .35); S(2, 0, -sw * .5); } else { const q = e(.3, .52), up = e(0, .28); S(5, lerp(-.4, -3.0, up) + q * 2.35, 0, .12); S(6, -.9 * up * (1 - q) - .15); S(3, lerp(-.4, -2.7, up) + q * 2.0, 0, -.1); S(4, -.9 * (1 - q) - .3); S(1, -.32 * up + q * .95, 0, 0); S(0, q * .15); S(7, -.75 * q - .2); S(8, .7 * q + .2); S(10, .45); S(11, .35); hy = -.12 * q; } }
    if (s.act === 'shoot') { k = 30; const q = e(.0, .35), l = e(.45, .55); S(1, 0, .45, 0); S(0, 0, .3, 0); S(2, 0, -.7, 0); S(5, -1.52, -.45, 0); S(6, -.03); S(3, -1.45, 0, .35 + .25 * q); S(4, -1.5 - .75 * q + .9 * l); S(7, -.25, .2); S(8, .2); S(10, .3); S(11, .15); }
    if (s.block && !s.act) { k = 32; S(5, -1.35, 0, .35); S(6, -1.25); S(3, -1.25, 0, -.35); S(4, -1.35); S(1, .14); S(7, -.35, .15); S(8, .5); S(10, .3); S(11, .3); hy = -.06; }
    if (s.act === 'claw') { k = 26; const up = e(0, .5), q = e(.55, .72); S(5, lerp(-.7, -2.7, up) + q * 2.0, 0, -.3); S(6, -.5 * (1 - q)); S(3, lerp(-.7, -2.4, up) + q * 1.7, 0, .3); S(4, -.5 * (1 - q)); S(1, -.25 * up + q * .95, 0, 0); S(2, -.3); S(7, -.5 * q); S(8, .5 * q); S(10, .4 * q); }
    if (s.act === 'slam') { k = 22; const up = e(0, .6), q = e(.68, .8); for (const a of [3, 5]) { S(a, -3.0 * up + q * 2.2, 0, a === 3 ? .2 : -.2); S(a + 1, -.4 * (1 - q)); } S(1, -.45 * up + q * 1.25); S(7, -.9 * q); S(8, .9 * q); S(10, -.4 * q); S(11, .9 * q); hy = -.22 * q; }
    if (s.act === 'cast') { k = 14; S(3, -2.7, 0, .5); S(4, -.2); S(5, -2.7, 0, -.5); S(6, -.2); S(1, -.25); S(2, -.4); hy = .12 + Math.sin(tm * 5) * .04; }
    if (s.act === 'throw') { k = 34; const q = e(.3, .55); S(5, lerp(-2.6, -.6, q), 0, -.3); S(6, lerp(-1.5, -.1, q)); S(1, lerp(-.2, .3, q), lerp(-.6, .5, q)); S(3, -.8, 0, .4); S(7, -.4); S(10, .4); }
    if (s.act === 'hit') { k = 30; S(1, -.5 * (1 - p), .3); S(2, .3); S(3, -.3, 0, .8); S(5, -.3, 0, -.8); S(4, -.7); S(6, -.7); S(7, -.2); S(8, .4); S(10, .2); S(11, .3); }
    if (s.act === 'use') { S(1, .55); S(5, -1.1); S(6, -.5 + Math.sin(tm * 14) * .2); S(3, -1.1); S(4, -.5 + Math.cos(tm * 14) * .2); S(7, -.7); S(8, 1.3); S(10, .3); S(11, 1.1); hy = -.22; }
    let rx = 0; if (s.act === 'roll') { k = 34; rx = p * TAU; S(0, 0); S(1, .9); S(2, .5); for (const a of [7, 10]) S(a, -1.7); for (const a of [8, 11]) S(a, 2); for (const a of [3, 5]) S(a, -1.1); for (const a of [4, 6]) S(a, -1.5); hy = -.38; }
    const q = 1 - Math.exp(-k * dt), r = this.r; for (let i = 0; i < 42; i++) r[i] += (t[i] - r[i]) * q; this.hy = damp(this.hy, hy, k, dt);
    for (let i = 0; i < 14; i++) { const b = this.b[i]; b.rotation.set(r[i * 3] + (i === 0 ? rx : 0), r[i * 3 + 1], r[i * 3 + 2]); const f = this.rig?.off[i]; if (f) { if (f[0]) b.quaternion.premultiply(f[0]); if (f[1]) b.quaternion.multiply(f[1]); } } this.b[0].position.y = this.y0 + this.hy + (this.o.ghost ? Math.sin(tm * 2.1) * .03 : 0);
    // blink, shout
    this.u.uFr.value = s.act === 'atk' || s.act === 'throw' || s.act === 'claw' || s.act === 'slam' || s.act === 'hit' ? 2 : s.down ? 1 : (tm % 3.7) < .13 || (s.talk && Math.sin(tm * 11) > .2 && Math.sin(tm * 2.3) > -.4) ? ((tm % 3.7) < .13 ? 1 : this.rig ? 3 : 2) : 0;
    this.u.uFlash.value = Math.max(0, this.u.uFlash.value - dt * 7);
  }
  // far figures use the light mesh
  detail(d) { if (!this.lite) return; const g = d > 32 ? this.tiny : d > 14 ? this.lite : this.full; if (this.m.geometry !== g) this.m.geometry = g; this.l.visible = d < 32; }
  lamp(near, night) { const u = this.u, L = u.uLamp.value; const s = near ? near.s * night * 1.05 : 0; L.lerp(near ? V3(near.c[0] * s, near.c[1] * s, near.c[2] * s) : V3(), .2); if (near) u.uLampD.value.lerp(V3(...near.d.slice(0, 3)), .2).normalize(); }
  dispose() { this.m.material.dispose(); this.l.material.dispose(); this.m.skeleton.dispose(); }
}
function b_len(b, k) { b.position.y *= k; b.children.forEach(c => c.position.y *= k); }
export { Body, w1 };
