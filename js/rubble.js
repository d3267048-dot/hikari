// Things that break in a fight with somebody big: stone pillars, walls and carts round the ground, and whatever of the street stands in the way.
import * as THREE from 'three';
import { bunch } from './more.js';
import { dist2, clamp, rng } from './util.js';
import { solid, collide, groundAt } from './world.js';
import { boxOf } from './props.js';

const KIND = { pillar: ['plinthA', 1.1, 2.6, 1.1, [.80, .76, .72]], wall: ['plinthA', 3.2, 1.5, .55, [.74, .70, .68]], cart: ['stallA', 1, 1, 1, [1, 1, 1]], jar: ['potBig', 1.5, 1.5, 1.5, [1, 1, 1]] }, CHIP = 90;
export class Rubble {
  constructor(scene, X) {
    this.X = X; this.scene = scene; this.l = []; this.at = null; this.p = []; const g = new THREE.DodecahedronGeometry(.5, 0), m = new THREE.MeshLambertMaterial({ flatShading: true }); this.m = new THREE.InstancedMesh(g, X.stone(), CHIP); this.m.count = 0; this.m.frustumCulled = false; scene.add(this.m); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); this.C = new THREE.Color(); m.dispose(); g.dispose;
  }
  // the same set on both screens: it depends only on the place
  build(x, y, z, R = 9, n = 9, tall = 1) {
    this.clear(); this.at = [x, z]; const r = rng(Math.abs(x * 31 + z * 17 + n * 7) | 0);
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + r() * .4, d = R * (.72 + r() * .5), k = i % 3 === 0 ? 'wall' : i % 4 === 1 ? 'cart' : i % 5 === 3 ? 'jar' : 'pillar', o = { k, x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, r: k === 'wall' ? a : r() * 6 }; o.y = groundAt(o.x, o.z, y + 1.2); if (Math.abs(o.y - y) > 1.4 || collide({ x: o.x, z: o.z }, 1.3, o.y + .1)) continue; const K = KIND[k], bx = boxOf(K[0]), h = (bx[4] - bx[1]) * K[2], w = Math.max((bx[3] - bx[0]) * K[1], (bx[5] - bx[2]) * K[3]); o.h = h * (k === 'pillar' ? tall : 1); o.g = bunch([[K[0], o.x, o.y, o.z, o.r, k === 'pillar' ? [K[1], K[2] * tall, K[3]] : [K[1], K[2], K[3]], K[4]]], this.scene); o.w = w; o.s = k === 'wall' ? Math.abs(Math.cos(o.r)) > .7 ? [solid(o.x, o.z, w, .6, h, o.y)] : Math.abs(Math.sin(o.r)) > .7 ? [solid(o.x, o.z, .6, w, h, o.y)] : [solid(o.x, o.z, w * .7, w * .7, h, o.y)] : [solid(o.x, o.z, w * .8, w * .8, o.h, o.y)]; this.l.push(o); }
  }
  clear() { for (const o of this.l) this.drop(o); this.l = []; this.at = null; }
  drop(o) { if (!o.g) return; this.scene.remove(o.g); o.g.children.forEach(m => m.dispose()); o.g = null; for (const s of o.s) s.y1 = s.y0 - 9; }
  // a blow on the ground
  smash(x, z, r, f = 9) {
    const { X } = this, { P } = X.who(); let n = 0; for (const o of this.l) { if (!o.g || dist2(o.x, o.z, x, z) > r + o.w * .35) continue; this.drop(o); n++; const c = KIND[o.k][4], wood = o.k === 'cart'; for (let i = 0; i < 9; i++) { const a = Math.atan2(o.x - x, o.z - z) + (Math.random() - .5) * 1.9, v = f * (.35 + Math.random() * .7); this.p.push({ x: o.x + (Math.random() - .5) * o.w * .7, y: o.y + Math.random() * o.h, z: o.z + (Math.random() - .5) * o.w * .7, vx: Math.sin(a) * v, vy: 2 + Math.random() * 6, vz: Math.cos(a) * v, s: .22 + Math.random() * .4, a: Math.random() * 6, w: (Math.random() - .5) * 14, t: 0, c: wood ? [.62, .40, .24] : c }); } X.dust(o.x, o.y + .4, o.z, 1.1, 10); if (dist2(o.x, o.z, P.x, P.z) < 26) { if (n === 1) { X.pop(o.x, o.y + 2.4, o.z, wood ? 'ТРЕСЬ!' : 'ГРОХОТ!', '#fff0b0', 1.1); X.sfx('crash', .7); } X.shake(.24); } }
    while (this.p.length > CHIP) this.p.shift(); return n;
  }
  // host: big enemies knock over the street round them
  street(x, z, r, f = 13) { const { X } = this; let n = 0; for (const b of X.street().all) { if (n > 5) break; if (b.o.dead || Math.abs(b.x - x) > r || Math.abs(b.z - z) > r || b.kind === 'bikeA' || b.need > 30) continue; const d = dist2(b.x, b.z, x, z); if (d > r) continue; n++; X.topple(b, (b.x - x) / (d || 1) * f, (b.z - z) / (d || 1) * f); } }
  hit(h) { // a red circle has gone off here
    this.smash(h.x, h.z, h.r); if (this.X.host() && h.big) this.street(h.x, h.z, h.r + .6); }
  update(dt) {
    { const { G } = this.X.who(), s = this.X.step(), p = s.k === 'boss' && G.qs.begun && this.X.POI[s.at]; if (p && !G.tw?.on && (!this.at || this.at[0] !== p.x || this.at[1] !== p.z)) this.build(p.x, p.y || 0, p.z, 11, 11, 1.25); }
    if (this.at) { const { P } = this.X.who(); if (dist2(P.x, P.z, ...this.at) > 160) this.clear(); }
    let n = 0; for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.t += dt; if (p.t > 7) { this.p.splice(i, 1); continue; } if (!p.rest) { p.vy -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; const g = groundAt(p.x, p.z, p.y + .5) + p.s * .3; if (p.y < g) { p.y = g; if (p.vy > -1.6) p.rest = 1; p.vy *= -.3; p.vx *= .55; p.vz *= .55; p.w *= .4; } } }
    for (const p of this.p) { const k = p.s * clamp((7 - p.t) / 1.2); this.M.compose(this.V.set(p.x, p.y, p.z), this.Q.setFromEuler(this.E.set(p.a, p.a * .7, 0)), this.S.set(k, k * .8, k * 1.1)); this.m.setMatrixAt(n, this.M); this.m.setColorAt(n++, this.C.setRGB(...p.c)); } this.m.count = n; if (n) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }
  reset() { this.clear(); this.p = []; }
}
