// The body of a car: which triangle belongs to which part, and how every blow is remembered and drawn.
import * as THREE from 'three';
import { clamp } from './util.js';
// what the garage can put on: name, colour
export const RIMS = [['Свои', null], ['Золото', [1.0, .70, .18]], ['Чёрные', [.10, .09, .12]], ['Белые', [.96, .95, .92]], ['Алые', [.86, .12, .14]], ['Синие', [.12, .38, .92]], ['Мятные', [.30, .86, .66]], ['Розовые', [.98, .42, .68]]];
export const NEON = [['Без неона', null], ['Голубой', [.15, .75, 1]], ['Розовый', [1, .18, .62]], ['Фиолетовый', [.55, .20, 1]], ['Зелёный', [.20, 1, .35]], ['Огненный', [1, .42, .08]], ['Белый', [.85, .9, 1]]];

export const PART = { hood: 1, bumperF: 2, bumperR: 3, doorL: 4, doorR: 5 }, HITS = 10, ROWS = 40, WIDE = 6 + HITS * 2; // the last number is the colour of the rims
const SPEC = { sedan: { hs: 1.1 }, taxi: { hs: 1.1 }, kei: { hs: 1.14, d1: .75 }, van: { hs: 1.72, d0: .55, d1: 1.5 }, coupe: { hs: 1.0 }, super: { hs: 1.12, d0: -.55, d1: .78 }, superF: { hs: 1.12, d0: -.55, d1: .78 } };
// Tags every corner with its part (aP + 8 × part) and cuts out copies of the parts that can fly off.
export function dissect(g, kind) {
  const S = { d0: -.62, d1: .62, ...SPEC[kind] }, P = g.attributes.position.array, ix = [...g.index.array], nv = P.length / 3, root = new Int32Array(nv).map((_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, at = new Map();
  for (let i = 0; i < nv; i++) { const k = Math.round(P[i * 3] * 500) + ',' + Math.round(P[i * 3 + 1] * 500) + ',' + Math.round(P[i * 3 + 2] * 500), j = at.get(k); if (j === undefined) at.set(k, i); else root[find(i)] = find(j); } for (let i = 0; i < ix.length; i += 3) { root[find(ix[i])] = find(ix[i + 1]); root[find(ix[i + 1])] = find(ix[i + 2]); }
  const box = new Map(); for (let i = 0; i < nv; i++) { const r = find(i), b = box.get(r) || [9, 9, 9, -9, -9, -9]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[i * 3 + k]); } box.set(r, b); }
  const big = []; for (const b of box.values()) { const cx = (b[0] + b[3]) / 2, h = b[4] - b[1], d = b[5] - b[2]; if (Math.abs(cx) > .55 && h > .48 && h < .82 && d > .48 && d < .82 && b[1] < .12) big.push(b); } const wheelOf = b => { for (const w of big) if (b[0] > w[0] - .06 && b[3] < w[3] + .06 && b[1] > w[1] - .02 && b[4] < w[4] + .02 && b[2] > w[2] - .02 && b[5] < w[5] + .02) return (w[2] + w[5] > 0 ? 8 : 10) + (w[0] + w[3] > 0 ? 0 : 1); return 0; };
  const wheel = new Map(); for (const [r, b] of box) wheel.set(r, wheelOf(b)); let zF = -9, zR = 9; for (const [r, b] of box) if (!wheel.get(r)) { zF = Math.max(zF, b[5]); zR = Math.min(zR, b[2]); }
  const f = big.find(b => b[2] + b[5] > 0) || [.7, 0, 1, .9, .66, 1.7], q = big.find(b => b[2] + b[5] < 0) || [.7, 0, -1.7, .9, .66, -1], info = { zF, zR, hs: S.hs, d1: S.d1, wF: (f[2] + f[5]) / 2, wR: (q[2] + q[5]) / 2, wy: (f[1] + f[4]) / 2, wx: Math.abs(f[0] + f[3]) / 2, hy: 0, dx: 0 };
  const parts = [[], [], [], [], [], []], tag = new Uint8Array(ix.length / 3), V = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < ix.length; t += 3) { const w = wheel.get(find(ix[t])); if (w) { tag[t / 3] = w; continue; } const [a, b, c] = [V(ix[t]), V(ix[t + 1]), V(ix[t + 2])], x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3; const u = b.map((v, i) => v - a[i]), v = c.map((e, i) => e - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; let p = 0;
    if (y < .6 && z > zF - .34) p = 2; else if (y < .6 && z < zR + .34) p = 3; else if (z > S.hs && z < zF - .16 && n[1] / l > .5 && y > .5 && Math.abs(x) < .8) { p = 1; info.hy = Math.max(info.hy, y); } else if (z > S.d0 && z < S.d1 && Math.abs(n[0] / l) > .5 && y > .3 && y < .99 && Math.abs(x) > .55) { p = x > 0 ? 4 : 5; info.dx = Math.max(info.dx, Math.abs(x)); } tag[t / 3] = p; if (p) parts[p].push(ix[t], ix[t + 1], ix[t + 2]); }
  const names = Object.keys(g.attributes), src = names.map(n => g.attributes[n]), cut = (list, tagOf, shift) => { const m = new Map(), pick = [], out = []; list.forEach((i, k) => { const p = tagOf(k), key = i * 16 + p; let v = m.get(key); if (v === undefined) { m.set(key, v = pick.length); pick.push([i, p]); } out.push(v); }); const r = new THREE.BufferGeometry(); src.forEach((a, s) => { const T = names[s] === 'aP' ? Uint8Array : a.array.constructor, o = new T(pick.length * a.itemSize); pick.forEach(([i, p], v) => { for (let j = 0; j < a.itemSize; j++) o[v * a.itemSize + j] = a.array[i * a.itemSize + j] + (names[s] === 'aP' ? p * 8 : 0) - (shift && names[s] === 'position' ? shift[j] : 0); }); r.setAttribute(names[s], new THREE.BufferAttribute(o, a.itemSize, a.normalized)); }); r.setIndex(out); return r; };
  info.piece = {}; for (const n in PART) { const l = parts[PART[n]]; if (l.length < 6) continue; const c = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k] / l.length; info.piece[n] = { g: cut(l, () => 0, c), c }; }
  const wl = []; for (let t = 0; t < ix.length; t += 3) if (tag[t / 3] === 8) wl.push(ix[t], ix[t + 1], ix[t + 2]); if (wl.length) info.piece.wheel = { g: cut(wl, () => 0, [info.wx, info.wy, info.wF]), c: [info.wx, info.wy, info.wF] };
  info.g = cut(ix, k => tag[k / 3 | 0]); return info;
}

export const fresh = () => ({ hits: [], f: 0, b: 0, l: 0, r: 0, lost: 0, wheels: 0, hood: 0, dL: 0, dR: 0, glass: 0, wear: 0 });
// One blow, in the car's own space: h = [x, y, z, dx, dz, depth, radius], s = strength. No chance in here: both players get the same wreck.
export function wound(d, h, s, dead) {
  const off = [], lose = (p, n) => { if (!(d.lost >> PART[n] & 1)) { d.lost |= 1 << PART[n]; off.push(n); } }; let near = null; for (const q of d.hits) if (Math.hypot(q[0] - h[0], q[2] - h[2]) < .45) near = q;
  if (near) { near[5] = Math.min(.62, near[5] + h[5] * .55); near[6] = Math.min(1.3, Math.max(near[6], h[6]) + .05); } else { if (d.hits.length >= HITS) d.hits.splice(d.hits.reduce((m, q, i, a) => q[5] < a[m][5] ? i : m, 0), 1); d.hits.push(h.slice()); }
  d.glass = Math.min(1, d.glass + s / 50); d.wear = Math.min(1, d.wear + s / 75); const z = h[2], x = h[0];
  if (z > .95) { d.f += s; if (d.f > 9) d.hood = Math.min(1, .16 + (d.f - 9) / 26); if (d.f > 14) lose(2, 'bumperF'); if (d.f > 34) lose(1, 'hood'); } else if (z < -.95) { d.b += s; if (d.b > 12) lose(3, 'bumperR'); } else if (x > 0) { d.l += s; if (d.l > 8) d.dL = Math.min(1, .15 + (d.l - 8) / 18); if (d.l > 24) lose(4, 'doorL'); } else { d.r += s; if (d.r > 8) d.dR = Math.min(1, .15 + (d.r - 8) / 18); if (d.r > 24) lose(5, 'doorR'); }
  if ((s > 21 && Math.abs(z) > .8 && Math.abs(x) > .3) || dead) { const w = (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1); if (!(d.wheels >> w & 1) && (dead || !d.wheels)) { d.wheels |= 1 << w; off.push('wheel' + w); } } return off;
}
// ---------- one row of numbers per nearby car, read by the shader ----------
export class Rows {
  constructor() { this.a = new Float32Array(WIDE * ROWS * 4); this.t = new THREE.DataTexture(this.a, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); this.t.minFilter = this.t.magFilter = THREE.NearestFilter; this.n = 0; }
  begin() { this.n = 0; } end() { if (this.n) this.t.needsUpdate = true; }
  put(c, i) { // returns the row number, from 1
    if (this.n >= ROWS) return 0; const a = this.a, d = c.dm; let o = this.n * WIDE * 4; const w = (x, y, z, q) => { a[o++] = x; a[o++] = y; a[o++] = z; a[o++] = q; }, r = c.tn?.r ? RIMS[c.tn.r][1] : null; if (r) { const k = (this.n * WIDE + WIDE - 1) * 4; a[k] = r[0]; a[k + 1] = r[1]; a[k + 2] = r[2]; a[k + 3] = 1; } else a[(this.n * WIDE + WIDE) * 4 - 1] = 0;
    w(c.pit || 0, c.rol || 0, c.hev || 0, (c.st || 0) * .5); w(c.spin || 0, d ? d.hood * (.75 + (c.flap || 0)) : 0, d ? d.lost : 0, d ? d.hits.length : 0); w(d ? d.wear : 0, d ? d.wheels : 0, d ? d.dL * (.8 + (c.flap || 0)) : 0, d ? d.dR * (.8 + (c.flap || 0)) : 0); w(i.wF, i.wR, i.wy, i.wx); w(i.hs, i.hy, i.d1, i.dx + (d ? Math.floor(clamp(d.glass) * 50) * 10 : 0)); if (d) for (const h of d.hits) { w(h[0], h[1], h[2], h[6]); w(h[3], -.12, h[4], h[5]); } return ++this.n;
  }
}
// GLSL: bends q, the corner in the car's own space, and its normal m
export const BEND = /* glsl */`
uniform highp sampler2D uCar; attribute float aD; varying float vD,vG,vE; varying vec3 vQ; varying vec4 vRim;
#define F(i) texelFetch(uCar,ivec2(i,row),0)
void bend(inout vec3 q,inout vec3 m){ vQ=q; vD=vG=vE=0.; vRim=vec4(0.); int row=int(aD+.5)-1; if(row<0)return; float pt=floor(aP/8.+.01); vec4 a=F(0),b=F(1),c=F(2),w=F(3),k=F(4); float gl=floor(k.w/10.); k.w-=gl*10.; vG=gl/50.; vE=c.x;
  if(pt>7.5){ vRim=F(${WIDE - 1}); bool fr=pt<9.5; float sd=mod(pt,2.)<.5?1.:-1.; vec3 o=vec3(sd*w.w,w.z,fr?w.x:w.y),e=q-o; if(((int(c.y)>>(int(pt)-8))&1)==1){ q=o; return; } float s=sin(b.x),t=cos(b.x); e.yz=vec2(e.y*t-e.z*s,e.y*s+e.z*t); m.yz=vec2(m.y*t-m.z*s,m.y*s+m.z*t); e.x+=e.y*c.x*.22*sin(b.x*.5+pt*2.); if(fr){ s=sin(a.w); t=cos(a.w); e.xz=vec2(e.x*t+e.z*s,e.z*t-e.x*s); m.xz=vec2(m.x*t+m.z*s,m.z*t-m.x*s); } q=o+e; return; }
  int n=int(b.w); for(int i=0;i<${HITS};i++){ if(i>=n)break; vec4 h=F(5+i*2),d=F(6+i*2); vec3 e=q-h.xyz; e.y*=.8; float l=dot(e,e)/(h.w*h.w); if(l<1.){ float f=1.-l; f*=f; float u=sin(vQ.x*9.+vQ.y*7.+d.w*9.)*sin(vQ.y*11.+vQ.z*8.); q+=d.xyz*d.w*f*(1.+.5*u); q.y+=u*d.w*f*.4*step(.35,vQ.y); vD+=d.w*f*2.4; } }
  int p=int(pt); if(p>0&&((int(b.z)>>p)&1)==1){ q-=m*.11; vD=-9.; } else if(p==1&&b.y>0.){ vec2 e=vec2(q.y-k.y,q.z-k.x); float s=sin(b.y),t=cos(b.y); q.y=k.y+e.x*t+e.y*s; q.z=k.x+e.y*t-e.x*s; vD=max(vD,.1); } else if(p>3){ float g=p==4?c.z:c.w,sd=p==4?1.:-1.; if(g>0.){ vec2 e=vec2((q.x)*sd-k.w,q.z-k.z); float s=sin(g),t=cos(g); q.x=sd*(k.w+e.x*t-e.y*s); q.z=k.z+e.x*s+e.y*t; vD=max(vD,.1); } }
  q.y-=.4; float s=sin(a.x),t=cos(a.x); q.yz=vec2(q.y*t-q.z*s,q.y*s+q.z*t); s=sin(a.y); t=cos(a.y); q.xy=vec2(q.x*t-q.y*s,q.x*s+q.y*t); q.y+=.4+a.z; }
`;
