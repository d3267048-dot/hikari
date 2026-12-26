// Living greenery: trees grown in Blender (trunks, branches, twig ends), leaf and blossom cards, grass, flowers, fallen petals, birds.
import * as THREE from 'three';
import { rng, clamp, hex, TAU, sees, coarse } from './util.js';
import { buildingMaterial, foliageMaterial, leafShadow, V3, U } from './gfx.js';

// ---------- leaf atlas, 4 x 2 tiles: 0 leaves, 1 blossom, 2 grass, 3 field flowers, 4 fallen petals, 5 maple, 6 shrub, 7 fallen leaves ----------
export const T = { leaf: 0, bloom: 1, grass: 2, flower: 3, petals: 4, maple: 5, shrub: 6, fallen: 7 };
export const tileUV = (t, u, v) => [(t % 4 + .012 + u * .976) / 4, 1 - ((t >> 2) + 1 - .012 - v * .976) / 2];
export function greenTexture(r) {
  const S = matchMedia('(pointer: coarse)').matches ? 256 : 512, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d'), R = rng(5);
  const tile = (t, f) => { g.save(); g.beginPath(); g.rect((t % 4) * S, (t >> 2) * S, S, S); g.clip(); g.translate((t % 4) * S, (t >> 2) * S); g.scale(S / 512, S / 512); f(); g.restore(); }, grey = v => `rgb(${v | 0},${v | 0},${v * .96 | 0})`;
  const leafAt = (x, y, a, s, v, w = .5) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * .1, -s * w * 1.3, s, 0); g.quadraticCurveTo(-s * .1, s * w * 1.3, -s, 0); g.fill(); g.strokeStyle = grey(v * .72); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-s * .9, 0); g.lineTo(s * .7, 0); g.stroke(); g.restore(); };
  const flower = (x, y, s, v, a, cIn, sq = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1, sq); for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * TAU / 5); g.fillStyle = v; g.strokeStyle = 'rgba(176,70,110,.30)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * .55, -s * .15, s * .62, -s * .85, s * .16, -s); g.lineTo(0, -s * .84); g.lineTo(-s * .16, -s); g.bezierCurveTo(-s * .62, -s * .85, -s * .55, -s * .15, 0, 0); g.fill(); g.stroke(); g.restore(); } g.fillStyle = cIn; g.beginPath(); g.arc(0, 0, s * .2, 0, 7); g.fill(); g.restore(); };
  tile(T.leaf, () => { for (let i = 0; i < 330; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 216, q = i / 330; leafAt(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (R() - .5) * 1.7, 20 + R() * 16, 150 + q * 92 + R() * 12); } });
  tile(T.bloom, () => { g.strokeStyle = 'rgb(96,52,50)'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = R() * TAU; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + .4) * 90, 256 + Math.sin(a + .4) * 90, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); g.stroke(); } for (let i = 0; i < 300; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 222 * (.86 + .14 * Math.sin(a * 7)), q = i / 300, v = 188 + q * 67; flower(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 15 + R() * 9, `rgb(${Math.min(255, v + 12) | 0},${v | 0},${Math.min(255, v + 6) | 0})`, R() * TAU, 'rgb(236,132,160)', .7 + R() * .3); } });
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
export async function loadTrees() { kinds = await fetch('models/trees.json').then(r => r.json()); }
function woodGeometry(o) {
  const g = new THREE.BufferGeometry(), n = o.v.length / 3, ix = []; for (let i = 0; i < o.f.length; i += 4) { const [a, b, c, d] = o.f.slice(i, i + 4); ix.push(a, b, c, a, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.v, 3)); g.setIndex(ix); g.computeVertexNormals(); const s = new Float32Array(n * 2), N = g.attributes.normal.array; for (let i = 0; i < n; i++) { s[i * 2] = Math.atan2(N[i * 3], N[i * 3 + 2]) * .35; s[i * 2 + 1] = o.v[i * 3 + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(.5), 2)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); for (const [k, v] of [['aK', 0], ['aI', 0], ['aM', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(n).fill(v), 1));
  const far = g.clone(); far.setIndex(ix.slice(0, 40 * 6)); return [g, far, coarse(far, .45, THREE.BufferGeometry)];
}
function crownGeometry(o, tile, seed) {
  const R = rng(seed), P = [], seen = {}; for (let i = 0; i < o.t.length; i += 3) { const p = [o.t[i], o.t[i + 1], o.t[i + 2]], k = p.map(v => Math.round(v / .62)).join(); if (!seen[k] && p[1] > 2.05) { seen[k] = 1; P.push(p); } }
  const lo = Math.min(...P.map(p => p[1])), hi = Math.max(...P.map(p => p[1])), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[2], 0) / P.length, cy = lo + (hi - lo) * .35, rad = Math.max(...P.map(p => Math.hypot(p[0] - cx, p[2] - cz)));
  const mk = (pts, per, size) => { const p = [], n = [], u = [], c = [], ix = []; for (const q of pts) for (let k = 0; k < per; k++) {
    const x = q[0] + (R() - .5) * size * 1.1, y = q[1] + (R() - .35) * size * .8, z = q[2] + (R() - .5) * size * 1.1; const o2 = V3((x - cx) / rad, (y - cy) / (hi - cy + .4), (z - cz) / rad), out = clamp(o2.length()), nn = o2.clone().normalize(); nn.y += .15; nn.normalize();
    const f = nn.clone().add(V3((R() - .5) * 1.3, (R() - .5) * .9, (R() - .5) * 1.3)).normalize(), t = V3(0, 1, 0).cross(f).normalize(), b = f.clone().cross(t), ro = R() * TAU, s = size * (.8 + R() * .45), co = Math.cos(ro) * s, si = Math.sin(ro) * s; const sh = clamp(.12 + out * .42 + clamp((y - lo) / (hi - lo)) * .42 + (R() - .5) * .22);
    const i0 = p.length / 3; for (const [e, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + (t.x * co + b.x * si) * e + (b.x * co - t.x * si) * g, y + (t.y * co + b.y * si) * e + (b.y * co - t.y * si) * g, z + (t.z * co + b.z * si) * e + (b.z * co - t.z * si) * g); n.push(nn.x, nn.y, nn.z); u.push(...tileUV(tile, e * .5 + .5, g * .5 + .5)); c.push(sh, sh, sh); } ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(ix); return g; };
  return [mk(P, 3, .66), mk(P.filter((_, i) => i % 2 === 0), 1, 1.25)];
}
const LOOKS = { pink: [T.bloom, [[1, .76, .86], [1, .83, .90], [1, .90, .94], [1, .72, .83]]], green: [T.leaf, [[.62, .92, .30], [.52, .86, .30], [.72, .94, .34]]], deep: [T.leaf, [[.40, .76, .36], [.34, .70, .40]]], maple: [T.maple, [[1, .56, .20], [1, .40, .22], [1, .72, .26]]] };
const BARK = { pink: [.42, .27, .25], green: [.50, .36, .25], deep: [.42, .32, .25], maple: [.44, .30, .24] };
export class Grove {
  constructor(tex) {
    const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); w.needsUpdate = true; this.wood = buildingMaterial(w); this.list = []; this.mat = { pink: foliageMaterial(tex, [.88, .55, .72]), leaf: foliageMaterial(tex, [.36, .56, .50]), maple: foliageMaterial(tex, [.74, .38, .34]) }; this.sh = leafShadow(tex); this.im = []; this.woodG = kinds.map(woodGeometry); this.crownG = {}; this.tex = tex;
  }
  crown(m, kind) { return crownGeometry(kinds[m], LOOKS[kind][0], 7 + m); }
  add(R, x, y, z, s, kind) { const m = kind === 'pink' ? R.pick([0, 1, 4, 0, 1]) : kind === 'maple' ? R.pick([1, 4]) : R.pick([3, 0, 3, 4]); const [, cs] = LOOKS[kind]; this.list.push({ x, y, z, s, m, kind, r: R() * TAU, c: R.pick(cs) }); }
  build(G) {
    const by = {}; for (const t of this.list) { t.m4 = new THREE.Matrix4().makeRotationY(t.r).scale(V3(t.s, t.s * (.94 + (t.r % .12)), t.s)).setPosition(t.x, t.y, t.z); (by['w' + t.m] ??= []).push(t); (by[t.kind + t.m] ??= []).push(t); }
    for (const [k, l] of Object.entries(by)) { const wood = k[0] === 'w' && k.length === 2, m = l[0].m, kind = l[0].kind, geo = wood ? this.woodG[m] : this.crownG[k] ??= crownGeometry(kinds[m], LOOKS[kind][0], 7 + m), mat = wood ? this.wood : this.mat[kind === 'pink' || kind === 'maple' ? kind : 'leaf'];
      const lod = geo.map(g => { const o = new THREE.InstancedMesh(g, mat, l.length); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.count = 0; o.renderOrder = wood ? -4 : -3; G.add(o); return o; }); this.im.push({ l, lod, wood }); }
  }
  cull(cam, dist, near = 42) { for (const k of this.im) { const n = [0, 0, 0]; for (const t of k.l) { if (t.dead) continue; const dx = t.x - cam.x, dz = t.z - cam.z, d = Math.hypot(dx, dz); if (d > dist + 20 || !sees(dx, dz, 5 * t.s)) continue; const q = k.wood && d > 80 ? 2 : d > near ? 1 : 0, m = k.lod[q]; m.setMatrixAt(n[q], t.m4); m.setColorAt(n[q]++, COL.setRGB(...(k.wood ? BARK[t.kind] : t.c))); } k.lod.forEach((m, q) => { m.count = n[q]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }); } }
}
const COL = new THREE.Color();

// ---------- birds: a flock sits on the ground and bursts into the air when somebody runs at it ----------
export class Birds {
  constructor(scene, n = 60) {
    const p = [], w = [], c = [], tri = (a, b, d, k, col) => { for (const v of [a, b, d]) { p.push(...v); w.push(k * (Math.abs(v[0]) > .06 ? 1 : 0)); c.push(...col); } }, B = [.93, .95, .98], D = [.40, .42, .52];
    for (const s of [-1, 1]) { tri([0, .07, .17], [s * .05, .05, 0], [0, .1, -.02], 0, B); tri([0, 0, .1], [s * .05, .05, 0], [0, .07, .17], 0, B); tri([0, 0, .1], [0, .02, -.12], [s * .05, .05, 0], 0, B); tri([s * .05, .05, 0], [0, .02, -.12], [0, .1, -.02], 0, D); tri([0, .05, -.1], [s * .06, .04, -.24], [0, .04, -.22], 0, D); tri([s * .03, .07, .09], [s * .34, .07, .02], [s * .03, .07, -.09], 1, D); tri([s * .34, .07, .02], [s * .24, .07, -.1], [s * .03, .07, -.09], 1, D); } tri([.02, .06, .16], [-.02, .06, .16], [0, .05, .22], 0, [1, .66, .2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.f = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aFl', this.f);
    const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: `attribute vec3 color; attribute float aW,aFl; varying vec3 vC; void main(){ vC=color; vec3 p=position; float a=aFl<0.?1.25:sin(aFl)*.95; if(aW>.5){ float s=sign(p.x),x=abs(p.x)-.03; p.x=s*(.03+x*cos(a)*(aFl<0.?.25:1.)); p.y+=x*sin(a)*(aFl<0.?-.12:1.); } gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.); }`, fragmentShader: `uniform vec3 uSky,uSunCol; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*(uSky*1.05+uSunCol*.75),1.); }` });
    this.m = new THREE.InstancedMesh(g, mat, n); this.m.frustumCulled = false; scene.add(this.m); this.b = Array.from({ length: n }, (_, i) => ({ i, on: false, ph: i * 1.7 })); this.t = 0; this.R = rng(99);
  }
  flock(px, pz, ground, free) { const R = this.R; for (let k = 0; k < 14; k++) { const a = R() * TAU, d = 14 + R() * 16, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (!free(x, z)) continue; const l = this.b.filter(b => !b.on).slice(0, 5 + R() * 5 | 0); for (const b of l) { const u = x + (R() - .5) * 3.4, v = z + (R() - .5) * 3.4; if (!free(u, v)) continue; Object.assign(b, { on: true, fly: 0, x: u, y: ground(u, v, 1) + .02, z: v, r: R() * TAU, s: .9 + R() * .35, hop: R() * 2 }); } return; } }
  update(dt, players, ground, free, night) {
    const R = this.R; this.t -= dt; if (this.t <= 0 && players.length) { this.t = 2.5; if (night < .5 && this.b.filter(b => b.on && !b.fly).length < 16) this.flock(players[0].x, players[0].z, ground, free); }
    let n = 0; for (const b of this.b) { if (!b.on) continue; if (!b.fly) { for (const p of players) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < 4.6 + R() * .8) { b.fly = .001; const a = Math.atan2(dx, dz) + (R() - .5) * 1.1; b.vx = Math.sin(a) * (5 + R() * 3); b.vz = Math.cos(a) * (5 + R() * 3); b.vy = 3.4 + R() * 2; } else if (d > 60) b.on = false; } b.hop -= dt; if (b.hop < 0) { b.hop = .5 + R() * 2.5; b.r += (R() - .5) * 2; if (R() < .6) { const u = b.x + Math.sin(b.r) * .22, v = b.z + Math.cos(b.r) * .22; if (free(u, v)) { b.x = u; b.z = v; } } } }
      else { b.fly += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt * Math.min(1, b.fly * 3); b.vy = Math.max(.7, b.vy - dt * .8); b.r = Math.atan2(b.vx, b.vz); if (b.fly > 7) b.on = false; }
      const hopY = b.fly ? 0 : Math.max(0, Math.sin(b.hop * 9)) * .03 * (b.hop < .35 ? 1 : 0); M4.makeRotationY(b.r).scale(SC.setScalar(b.s * 1.15)).setPosition(b.x, b.y + hopY, b.z); this.m.setMatrixAt(n, M4); this.f.array[n++] = b.fly ? 100 + b.fly * 26 + b.ph : -1; }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.f.needsUpdate = true;
  }
}
const M4 = new THREE.Matrix4(), SC = V3();
export { hex };
