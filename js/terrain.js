// The country outside the city: heights, rivers, lake, roads, places. Pure numbers, no drawing. Everyone computes the same land.
import { clamp, lerp, smooth, rng } from './util.js';

export const O = -1168, C = 4, N = 449, END = O + C * (N - 1), CITY = 368, WATER = -1.4; // corner of the grid, metres per cell, corners per side
export const H = new Float32Array(N * N), ROAD = new Float32Array(N * N).fill(99), WET = new Float32Array(N * N).fill(99), WOOD = new Float32Array(N * N), PINK = new Float32Array(N * N);
export const inCity = (x, z) => x >= -CITY && x <= CITY && z >= -CITY && z <= CITY;
const P = new Uint16Array(512); { const R = rng(4127), a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const GX = [1, .7071, 0, -.7071, -1, -.7071, 0, .7071, .9239, .3827, -.3827, -.9239, -.9239, -.3827, .3827, .9239], GZ = [0, .7071, 1, .7071, 0, -.7071, -1, -.7071, .3827, .9239, .9239, .3827, -.3827, -.9239, -.9239, -.3827];
export const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), g = (p, q, dx, dz) => { const h = P[P[p & 255] + (q & 255)] & 15; return GX[h] * dx + GZ[h] * dz; }; return clamp(.5 + .78 * lerp(lerp(g(i, j, u, v), g(i + 1, j, u - 1, v), a), lerp(g(i, j + 1, u, v - 1), g(i + 1, j + 1, u - 1, v - 1), a), b)); };
export const fbm = (x, z, n = 4) => { let s = 0, a = .5, t = 0; for (let k = 0; k < n; k++) { s += a * noise(x, z); t += a; a *= .5; [x, z] = [x * 1.62 - z * 1.22 + 17.1, x * 1.22 + z * 1.62 + 5.3]; } return s / t; };
const ridge = (x, z) => { let s = 0, a = .55, t = 0; for (let k = 0; k < 4; k++) { const n = 1 - Math.abs(noise(x, z) * 2 - 1); s += a * n * n; t += a; a *= .48; [x, z] = [x * 1.68 - z * 1.26 + 31.7, x * 1.26 + z * 1.68 + 11.9]; } return s / t; };

// ---------- places: x, z, radius that is levelled, height, soft edge ----------
export const PLACE = {
  village: { n: 'Деревня Мидори', x: -566, z: 212, r: 62, y: 1.6, f: 44, see: 95, ic: '🏘️' },
  lake: { n: 'Лунное озеро', x: -690, z: -330, r: 0, see: 125, ic: '🌊' },
  camp: { n: 'Лагерь у озера', x: -770, z: -205, r: 17, y: 1.2, f: 26, see: 34, ic: '🏕️' },
  falls: { n: 'Водопад Дракона', x: -884, z: -640, r: 0, see: 60, ic: '💧' },
  bamboo: { n: 'Бамбуковый лес', x: -655, z: -640, r: 0, see: 62, ic: '🎋' },
  sakura: { n: 'Поляна тысячи сакур', x: -418, z: -575, r: 26, y: 7, f: 70, see: 96, ic: '🌸' },
  shrine: { n: 'Горный храм', x: -150, z: -790, r: 23, y: 44, f: 50, see: 48, ic: '⛩️' },
  onsen: { n: 'Горячие источники', x: 96, z: -640, r: 24, y: 9, f: 36, see: 44, ic: '♨️' },
  light: { n: 'Мыс с маяком', x: 508, z: -585, r: 15, y: 11, f: 36, see: 60, ic: '🗼' },
  beach: { n: 'Пляж', x: 428, z: -452, r: 0, see: 42, ic: '🏖️' },
  peak: { n: 'Орлиная скала', x: -985, z: -120, r: 12, y: 78, f: 44, see: 50, ic: '⛰️' },
  bloom: { n: 'Цветочная поляна', x: -500, z: -430, r: 0, see: 60, ic: '🌼' },
  dusk: { n: 'Закатная улица', x: 316, z: -460, r: 0, see: 74, ic: '🌇' },
  ozero: { n: 'Посёлок Озёрный', x: -520, z: -356, r: 30, y: 4, f: 30, see: 50, ic: '🏡', ham: 1 },
  chai: { n: 'Чайный посёлок', x: -748, z: 34, r: 31, y: 7.4, f: 34, see: 52, ic: '🍵', ham: 1 },
  yama: { n: 'Посёлок Ямамото', x: -300, z: -603, r: 30, y: 5, f: 30, see: 50, ic: '🏡', ham: 1 },
  sever: { n: 'Северный хутор', x: -22, z: -540, r: 28, y: 2.2, f: 30, see: 48, ic: '🚜', ham: 1 },
  fuel: { n: 'Заправка «Кицунэ»', x: 178, z: -432, r: 17, y: 1.2, f: 26, see: 34, ic: '⛽', ham: 1 },
  farm: { n: 'Рисовые поля', x: -720, z: 300, r: 46, y: 1.1, f: 40, see: 66, ic: '🌾' },
  crane: { n: 'Деревня Журавля', x: -915, z: 120, r: 64, y: 20, f: 46, see: 92, ic: '🏯', ham: 1 },
  yukik: { n: 'Юкикагэ', x: -430, z: -890, r: 66, y: 33, f: 58, see: 96, ic: '❄️' },
};
const L = PLACE.lake, F = PLACE.falls; export const FALL = { x: -884, z: -666, y: 33, w: 7, nx: 0, nz: 1 }; // lip of the waterfall and the way the water leaves it

export const POOL = { x: 96, z: -647, rx: 7.4, rz: 5.4, y: 8.85 };

// ---------- lines ----------
const spline = (p, step = 4) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); o.push({ x: f(0), z: f(1), h: 0 }); } } const e = p.at(-1); o.push({ x: e[0], z: e[1], h: 0 }); return o; };
const RIVER = [ // from the pool under the falls through the lake to the sea, and an arm that feeds the city canal
  { w: 8, p: spline([[-884, -640], [-868, -596], [-832, -540], [-796, -478], [-742, -426], [-700, -380]]) }, { w: 11, p: spline([[-676, -250], [-660, -196], [-652, -130], [-628, -60], [-590, 0], [-540, 52], [-480, 92], [-428, 116], [-364, 120]]) }, { w: 9, p: spline([[-452, 106], [-440, 160], [-446, 230], [-440, 300], [-450, 372], [-440, 470]]) }];
export const ROADS = [ // w: half width. The first ones are done first, later ones join them
  { w: 4.4, main: 1, p: [[-362, -40], [-396, -44], [-412, -84], [-414, -150], [-440, -232], [-520, -290], [-556, -352], [-560, -430], [-540, -505], [-500, -560], [-470, -640], [-400, -668], [-300, -640], [-190, -622], [-90, -600], [10, -560], [90, -580], [170, -560], [214, -480], [200, -410], [200, -362]] },
  { w: 4.4, main: 1, p: [[-362, 200], [-420, 206], [-480, 204], [-566, 206], [-640, 196], [-712, 150], [-770, 78], [-806, -20], [-838, -130], [-850, -240], [-842, -350], [-836, -430], [-812, -486], [-770, -530], [-725, -562], [-655, -590], [-580, -596], [-516, -588]] },
  { w: 4.4, main: 1, p: [[-396, -44], [-420, -10], [-446, 40], [-478, 84], [-500, 130], [-496, 172], [-480, 204]] }, { w: 3.8, main: 1, p: [[170, -560], [240, -590], [330, -604], [420, -592], [486, -585]] }, { w: 3, p: [[330, -604], [372, -540], [402, -482]] },
  { w: 2, p: [[-160, -616], [-158, -650], [-172, -684], [-152, -716], [-150, -764]] }, { w: 2, p: [[-770, -530], [-800, -566], [-830, -606], [-850, -634]] }, { w: 2, p: [[-838, -130], [-872, -150], [-900, -100], [-930, -150], [-956, -108], [-972, -122]] }, { w: 2, p: [[-850, -240], [-810, -226], [-784, -210]] }, { w: 2.4, p: [[90, -580], [94, -604], [96, -622]] }, { w: 2.4, p: [[-470, -640], [-440, -612], [-424, -590]] }, { w: 2.6, p: [[-640, 196], [-668, 236], [-700, 268]] }, { w: 2, p: [[-556, -352], [-575, -345], [-592, -340]] },
  { w: 3.8, p: [[205, -446], [228, -456], [262, -460], [300, -460], [340, -460], [374, -461], [394, -470], [402, -482]] },
  // more ways out of town
  { w: 4.4, main: 1, p: [[-40, -362], [-40, -400], [-40, -450], [-50, -500], [-68, -550], [-90, -600]] }, { w: 4.4, main: 1, p: [[-200, -362], [-200, -420], [-204, -500], [-200, -560], [-190, -622]] }, { w: 4.4, main: 1, p: [[-362, -200], [-396, -200], [-424, -212], [-440, -232]] }, { w: 4.4, main: 1, p: [[-362, 40], [-400, 40], [-446, 40]] },
  { w: 4.4, main: 1, tun: 1, p: [[-446, 40], [-472, 22], [-502, -6], [-528, -34], [-539, -62], [-540, -80], [-540, -122], [-540, -164], [-540, -186], [-538, -222], [-528, -260], [-520, -290]] },
  { w: 3.8, p: [[-400, -668], [-410, -700], [-436, -738], [-424, -776], [-430, -812], [-430, -850], [-430, -882]] }, // up to Yukikage
  { w: 2.8, p: [[-770, 78], [-796, 97], [-826, 112], [-861, 120], [-884, 118], [-900, 120]] }, { w: 10.5, p: [[-908, 120], [-918, 120]] }]; // and to the village of the Crane
// the road tunnel under the hill: x of its middle, ends, floor at both ends. The ground is cut open there and CAP keeps the hill above it
export const TUN = { x: -540, z0: -165, z1: -78, y0: 3.4, y1: 5.4, w: 5 }, CAP = { i0: 0, i1: 0, j0: 0, j1: 0, h: null };
export const capAt = (x, z) => { const fx = (x - O) / C, fz = (z - O) / C, i = Math.floor(fx), j = Math.floor(fz); if (!CAP.h || i < CAP.i0 || j < CAP.j0 || i >= CAP.i1 || j >= CAP.j1) return -99; const W = CAP.i1 - CAP.i0 + 1, k = (j - CAP.j0) * W + i - CAP.i0, u = fx - i, v = fz - j, h = CAP.h; return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + W], h[k + W + 1], u), v); };
export const inTunnel = (x, z, y) => Math.abs(x - TUN.x) < 6 && z > TUN.z0 - 1 && z < TUN.z1 + 1 && y < 11;
export const DECK = []; // bridges and piers: middle, direction, half length, half width, height, rise of the middle
export const deckAt = (x, z, y) => { let g = capAt(x, z); if (g > y + .8) g = -99; for (const d of DECK) { const dx = x - d.x, dz = z - d.z, a = dx * d.ux + dz * d.uz, b = dx * d.uz - dz * d.ux; if (Math.abs(a) > d.l || Math.abs(b) > d.w) continue; const t = a / d.l, h = lerp(d.y0, d.y1, t * .5 + .5) + d.up * (1 - t * t); if (h <= y + .8 && h > g) g = h; } return g; };

// the sea shore along the city: how many metres of beach lie outside its edge. The port keeps its deep quays.
export const shoreE = z => (46 + 52 * (fbm(z / 92, 5.1, 2) - .5) * 2 + 20 * Math.exp(-(((z + 70) / 64) ** 2))) * (1 - smooth(62, 112, z)), shoreS = x => (40 + 46 * (fbm(x / 88, 9.4, 2) - .5) * 2) * (1 - smooth(58, 116, x));
export const FARM = new Uint8Array(N * N), FIELDS = []; // worked land: 1 + number of the field; x, z, along the road (ux, uz), half sizes, height, crop

// ---------- reading the grid: exactly the triangles that are drawn ----------
export function land(x, z) { const fx = clamp((x - O) / C, 0, N - 1.001), fz = clamp((z - O) / C, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1]; if (Math.abs(b - c) < Math.abs(a - d)) return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); /* the flatter diagonal */ return u > v ? a + (H[k + 1] - a) * u + (d - H[k + 1]) * v : a + (d - H[k + N]) * u + (H[k + N] - a) * v; }
export const slope = (x, z) => { const e = 1.6; return [(land(x + e, z) - land(x - e, z)) / (2 * e), (land(x, z + e) - land(x, z - e)) / (2 * e)]; };
export const at = (A, x, z) => A[clamp(Math.round((z - O) / C), 0, N - 1) * N + clamp(Math.round((x - O) / C), 0, N - 1)];
export function region(x, z) { // name of the country around this point
  let b = null, bd = 1; for (const k in PLACE) { const p = PLACE[k], d = Math.hypot(x - p.x, z - p.z) / p.see; if (d < bd) { bd = d; b = p; } } if (b) return b.n; const h = land(x, z); if (h < WATER - .2 && (x > CITY || z > CITY)) return 'Море'; if (x > CITY && z > -CITY || z > CITY && x > -CITY) return 'Пляж Хикари'; if (at(WET, x, z) < 14) return x > CITY || z > CITY ? 'Берег' : 'Река Мидзу'; return h > 34 ? 'Горы Хикари' : at(WOOD, x, z) > .5 ? 'Лес' : 'Зелёные поляны'; }

// ---------- making it ----------
const near = (line, reach, f) => { for (let s = 0; s < line.length - 1; s++) { const a = line[s], b = line[s + 1], x0 = Math.min(a.x, b.x) - reach, x1 = Math.max(a.x, b.x) + reach, z0 = Math.min(a.z, b.z) - reach, z1 = Math.max(a.z, b.z) + reach, dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1; for (let j = Math.max(0, Math.ceil((z0 - O) / C)); j <= Math.min(N - 1, (z1 - O) / C); j++) for (let i = Math.max(0, Math.ceil((x0 - O) / C)); i <= Math.min(N - 1, (x1 - O) / C); i++) { const x = O + i * C, z = O + j * C, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (d < reach) f(j * N + i, d, lerp(a.h, b.h, t)); } } };
const wetness = (x, z) => { let d = Math.hypot(x - L.x, (z - L.z) * 1.12) - 84 - 62 * (fbm(x / 74, z / 74, 2) - .5) * 2; d = Math.min(d, Math.hypot(x - F.x, z - F.z) - 19); return d; };
// worked land along the ring road: beds and terraces, two or three deep, wherever the slope allows it
function fields() {
  const R = rng(5150), KINDS = ['rice', 'rice', 'tea', 'cabb', 'soil', 'gold', 'sun', 'paddy'], pads = Object.values(PLACE).filter(p => p.r), hit = (x, z) => inCity(x, z) || at(WET, x, z) < 9 || at(FARM, x, z) || (x < -455 && x > -520 && Math.abs(z + 120) < 26) || pads.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 5) || Math.hypot(x - PLACE.sakura.x, z - PLACE.sakura.z) < 74 || Math.hypot(x - PLACE.bamboo.x, z - PLACE.bamboo.z) < 60 || Math.hypot(x - PLACE.bloom.x, z - PLACE.bloom.z) < 34 || (x > 236 && Math.abs(z + 460) < 60);
  for (const r of ROADS) { if (!r.main) continue; for (const s of [-1, 1]) for (let i = 6; i < r.p.length - 8;) {
    const hw = 9 + R() * 7, a = r.p[i], b = r.p[Math.min(r.p.length - 1, i + Math.round(hw / 2))], c = r.p[Math.min(r.p.length - 1, i + Math.round(hw))], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, ux = (c.x - a.x) / l, uz = (c.z - a.z) / l; i += Math.round(hw / 2) + 2; if (fbm(b.x / 150 + 3.7, b.z / 150 + s, 2) < .455) continue;
    let off = r.w + 6.5; for (let n = 0; n < 3; n++) { const hd = 6 + R() * 5, x = b.x + uz * s * (off + hd), z = b.z - ux * s * (off + hd), y = land(x, z); off += hd * 2 + 3.6; let bad = false, lo = 1e9, hi = -1e9; for (let u = -1; u <= 1 && !bad; u += .25) for (let v = -1; v <= 1; v += .5) { const px = x + ux * hw * u + uz * hd * v, pz = z + uz * hw * u - ux * hd * v, h = land(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); if (hit(px, pz) || at(ROAD, px, pz) < 3.4) { bad = true; break; } }
      if (bad || hi - lo > 5.2 || y > 30 || y < .3) break; const k = KINDS[R() * (n ? 5 : 8) | 0], f = { x, z, ux, uz, hw, hd, y: Math.max(.5, y), k, id: FIELDS.length }; FIELDS.push(f); const m = Math.hypot(hw, hd) + 6; for (let j = Math.floor((z - m - O) / C); j <= (z + m - O) / C; j++) for (let q = Math.floor((x - m - O) / C); q <= (x + m - O) / C; q++) { if (j < 0 || q < 0 || j >= N || q >= N) continue; const g = j * N + q, dx = O + q * C - x, dz = O + j * C - z, du = Math.abs(dx * ux + dz * uz) - hw, dv = Math.abs(dx * uz - dz * ux) - hd, d = Math.max(du, dv); if (d > 6) continue; if (!FARM[g] || d < 1) H[g] = lerp(f.y, H[g], Math.max(smooth(2.4, 6, d), 1 - smooth(1.5, 5, ROAD[g]))); if (d < 1.2) FARM[g] = 1; }
      if (R() < .3) break; } } }
}
let done = false;
export function shape() { // about half a second
  if (done) return; done = true; const each = f => { for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) f(k, O + i * C, O + j * C); };
  for (const p of Object.values(PLACE)) if (p.y === undefined) p.y = 0;
  each((k, x, z) => {
    if (x > -CITY && x < CITY && z > -CITY && z < CITY) return; const dx = Math.max(0, -CITY - x), dz = Math.max(0, -CITY - z), s = Math.hypot(dx, dz); if (!s) { // the beach along the city
      const we = z <= CITY ? shoreE(z) : 0, ws = x <= CITY ? shoreS(x) : 0, e = Math.max(we > 1 ? CITY + we - x : -99, ws > 1 ? CITY + ws - z : -99, -99), w = Math.max(we > 1 && CITY + we - x > -90 ? we : 0, ws > 1 && CITY + ws - z > -90 ? ws : 0);
      if (e <= -60) { H[k] = -7; WET[k] = -40; return; } WET[k] = e < 0 ? e : 99; H[k] = e < 0 ? Math.max(-7, WATER + e * .12) : x === CITY && z <= CITY && we > 3 || z === CITY && x <= CITY && ws > 3 ? 0 : WATER + 1.25 * smooth(0, Math.max(9, Math.min(w * .82, 34)), e) + (fbm(x / 15, z / 15, 2) - .5) * .9 * smooth(8, 24, e); return; }
    let h = smooth(8, 70, s) * ((fbm(x / 170, z / 170) - .34) * 22 * smooth(20, 240, s) + (fbm(x / 50 + 9, z / 50, 3) - .5) * 4 + 1.1);
    const rim = smooth(330, 690, s + (fbm(x / 240 + 3, z / 240, 3) - .5) * 330); if (rim > 0) h += rim * (16 + 118 * ridge(x / 300 + 1.3, z / 300) ** 1.7 + 20 * (fbm(x / 70, z / 70) - .4)); h += smooth(720, 800, Math.max(dx, dz)) * 46;
    { const d = Math.hypot((x + 556) / 86, (z + 120) / 62); h = Math.max(h, 27 * (1 - smooth(.35, 1, d)) * smooth(-466, -478, x)); } // the hill with the railway tunnel
    { const d = Math.hypot((x - 262) / 128, (z + 460) / 66); if (d < 1) h = Math.max(h, 17.5 * (1 - smooth(.12, 1, d))); } // the hill with the street above the bay
    for (const p of Object.values(PLACE)) if (p.r) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r + p.f) h = lerp(p.y, h, smooth(p.r, p.r + p.f, d)); }
    let e = 1e9; if (z < -CITY) e = CITY + shoreE(-CITY) * (1 - smooth(0, 70, dz)) + smooth(0, 70, dz) * (54 + 34 * (fbm(z / 90, 3.3, 2) - .5) * 2 + 116 * Math.exp(-(((z + 590) / 95) ** 2))) - x; if (x < -CITY) e = Math.min(e, CITY + shoreS(-CITY) * (1 - smooth(0, 60, dx)) + smooth(0, 60, dx) * (46 + 60 * (fbm(x / 110, 7.7, 2) - .5)) - z); // metres from the sea shore
    if (e < 170) { const cap = e < 0 ? Math.max(-7, WATER + e * .16) : WATER + e * .085 + Math.max(0, e - 16) ** 1.4 * .1; h = e < 0 ? cap : Math.min(Math.max(h, Math.min(cap * .5, .5)), cap); if (x === -CITY || z === -CITY) h = Math.max(h, e > 4 ? 0 : h); } H[k] = h; WET[k] = Math.min(WET[k], e < 0 ? e : e * .34);
  });
  each((k, x, z) => { if (!inCity(x, z)) WET[k] = Math.min(WET[k], wetness(x, z)); }); for (const r of RIVER) near(r.p, r.w + 100, (k, d) => { WET[k] = Math.min(WET[k], d - r.w); }); each((k, x, z) => { if (WET[k] > 0 && WET[k] < 98 && x < CITY && z < CITY && !inCity(x, z)) H[k] = Math.min(H[k], WATER + Math.min(WET[k], 5) * .32 + Math.max(0, WET[k] - 5) * .34 + Math.max(0, WET[k] - 50) * .5); });
  const fit = r => { // the road finds its own even height along the land, then the land is laid to the road
    const l = r.p = spline(r.p), n = l.length; for (const q of l) q.h = inCity(q.x, q.z) ? 0 : Math.max(.5, land(q.x, q.z)); if (r.tun) { for (const q of l) if (q.z > TUN.z0 - 8 && q.z < TUN.z1 + 8) q.h = lerp(TUN.y0, TUN.y1, clamp((q.z - TUN.z0) / (TUN.z1 - TUN.z0))); Object.assign(CAP, { i0: (TUN.x - 24 - O) / C, i1: (TUN.x + 24 - O) / C, j0: (-164 - O) / C, j1: (-80 - O) / C }); CAP.h = new Float32Array((CAP.i1 - CAP.i0 + 1) * (CAP.j1 - CAP.j0 + 1)); for (let j = CAP.j0, k = 0; j <= CAP.j1; j++) for (let i = CAP.i0; i <= CAP.i1; i++) CAP.h[k++] = H[j * N + i]; } const a = l[0].h, b = l[n - 1].h; if (r.w < 3) l.forEach((q, i) => q.h = lerp(q.h, lerp(a, b, i / (n - 1)), .85)); const low = l.map(q => { const d = Math.min(wetness(q.x, q.z), ...RIVER.map(v => Math.min(...v.p.map(o => Math.hypot(o.x - q.x, o.z - q.z))) - v.w)); q.wet = d; return d < 16 ? 1.5 : .5; });
    for (let it = 0; it < 90; it++) { let p = l[0].h; for (let i = 1; i < n - 1; i++) { const h = l[i].h; if (Math.hypot(l[i].x - PLACE.crane.x, l[i].z - PLACE.crane.z) < 62) { p = l[i].h = PLACE.crane.y; continue; } if (r.tun && l[i].z > TUN.z0 - 2 && l[i].z < TUN.z1 + 2) { p = h; continue; } l[i].h = Math.max(low[i], (p + h * 2 + l[i + 1].h) / 4); p = h; } l[0].h = a; l[n - 1].h = b; }
    near(l, r.w + 15, (k, d, h) => { const x = O + (k % N) * C, z = O + (k / N | 0) * C; if (inCity(x, z)) return; const t = r.tun && z > TUN.z0 && z < TUN.z1 && Math.abs(x - TUN.x) < 24 ? smooth(r.w + 1.7, r.w + 7, d) : smooth(r.w + 1.5, r.w + 15, d); if (d - r.w < ROAD[k] || t < .02) H[k] = lerp(h, H[k], t); ROAD[k] = Math.min(ROAD[k], d - r.w); });
  }; ROADS.forEach(fit); fields();
  // water cuts its valley
  each((k, x, z) => { if (inCity(x, z) && !(x === -CITY && Math.abs(z - 120) < 8)) return; const d = WET[k]; if (d > 98) return; if (d > 0) { const cap = WATER + Math.min(d, 5) * .32 + Math.max(0, d - 5) * .34 + Math.max(0, d - 50) * .5; H[k] = Math.min(H[k], cap); H[k] = Math.max(H[k], Math.min(cap, .15)); } else if (H[k] > WATER - 4) H[k] = Math.min(H[k], WATER - 3.6 * smooth(0, 9, -d) - .12); });
  // the cliff of the falls
  each((k, x, z) => { const dx = x - FALL.x, dz = z - FALL.z, a = -(dx * FALL.nx + dz * FALL.nz), b = Math.abs(dx * FALL.nz - dz * FALL.nx); if (a < -8 || a > 150 || b > 84) return; const c = 1 - smooth(34, 84, b + (fbm(x / 22, z / 22, 2) - .5) * 26), top = FALL.y + 2.4 - 3.4 * (1 - smooth(4, 9, b)) + a * .05; H[k] = lerp(H[k], Math.max(H[k] * smooth(10, 60, b), top), c * smooth(-2.1, 1.9, a) * (1 - smooth(90, 150, a))); if (a > 0 && b < 9) WET[k] = Math.min(WET[k], b - 5); });
  each((k, x, z) => { const e = Math.hypot((x - POOL.x) / (POOL.rx + .6), (z - POOL.z) / (POOL.rz + .6)); if (e < 1.05) H[k] = Math.min(H[k], POOL.y - 1.0); });
  // edges that touch the city stay level with its streets
  for (let i = 0; i < N; i++) { const v = O + i * C; if (v > CITY || v < -CITY) continue; const a = i * N + (-CITY - O) / C, b = (-CITY - O) / C * N + i; if (Math.abs(v - 120) > 9) H[a] = 0; H[b] = 0; }
  // bridges where a road meets water
  for (const r of ROADS) { let s = -1; const l = r.p; l.forEach((q, i) => { const on = q.wet < 5 && !inCity(q.x, q.z); if (on && s < 0) s = i; if (s >= 0 && (!on || i === l.length - 1)) { const a = l[Math.max(0, s - 1)], b = l[i], len = Math.hypot(b.x - a.x, b.z - a.z) / 2; if (len > 5) DECK.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ux: (b.x - a.x) / 2 / len, uz: (b.z - a.z) / 2 / len, l: len + 1, w: r.w + .6, y0: land(a.x, a.z) + .06, y1: land(b.x, b.z) + .06, /* rests on the bank as the water left it */ up: Math.min(1.3, len * .035), k: 'bridge' }); s = -1; } }); }
  DECK.push({ x: -607, z: -334, ux: -1, uz: -.08, l: 17, w: 1.7, y0: .35, y1: .35, up: 0, k: 'pier' }); DECK.push({ x: 452, z: -470, ux: 1, uz: 0, l: 24, w: 2, y0: .1, y1: .1, up: 0, k: 'pier' });
  each((k, x, z) => { if ((x >= CITY || z >= CITY) && x >= -CITY && z >= -CITY && WET[k] === 99) WET[k] = 6; });
  // where woods, blossom and grass grow
  each((k, x, z) => { if (inCity(x, z)) return; const i = k % N, j = k / N | 0, h = H[k], sl = i && j && i < N - 1 && j < N - 1 ? Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) / (2 * C) : 0; let w = smooth(.47, .56, fbm(x / 130 + 40, z / 130 + 12, 3) + smooth(8, 60, h) * .16); const d = p => Math.hypot(x - PLACE[p].x, z - PLACE[p].z) / PLACE[p].see;
    w *= smooth(.75, 1.1, d('village')) * smooth(.8, 1.2, d('sakura')) * smooth(.7, 1.1, d('bloom')) * smooth(.75, 1, d('farm')) * smooth(.6, 1.1, d('onsen')) * smooth(.6, 1.1, d('camp')) * smooth(.5, 1, d('light')) * smooth(.5, 1, d('peak')); w = Math.max(w, 1 - smooth(.8, 1, d('bamboo'))); for (const p of Object.values(PLACE)) if (p.ham) w *= smooth(.62, 1.05, Math.hypot(x - p.x, z - p.z) / p.see); if (FARM[k]) w = 0; w *= smooth(2, 7, ROAD[k]) * smooth(4, 12, WET[k]) * (1 - smooth(.75, 1.05, sl)) * (1 - smooth(74, 92, h)); w *= smooth(5, 24, Math.hypot(Math.max(0, -CITY - x), Math.max(0, -CITY - z)));
    WOOD[k] = w; PINK[k] = Math.max(1 - smooth(.7, 1.05, d('sakura')), (1 - smooth(.3, .9, Math.abs(d('onsen') - .6))) * .5 * (d('onsen') < 1.4 ? 1 : 0)); });
}
export const lines = () => ({ RIVER, ROADS });
