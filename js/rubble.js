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
  // a hole in the wall of a house: found by looking round from the blow
  scar(x, y, z, r, D) {
    const { X } = this; let b = null; for (const a of [r, r + .5, r - .5, r + 1, r - 1]) { const d = X.wall(x, y + 1.9, z, Math.sin(a), 0, Math.cos(a), D); if (d < D - .05 && (!b || d < b[0])) b = [d, a]; } if (!b) return false;
    { const [d, a] = b, q = (o, h) => X.wall(x + Math.cos(a) * o, y + h, z - Math.sin(a) * o, Math.sin(a), 0, Math.cos(a), D + 3), t = (q(1.3, 1.9) - q(-1.3, 1.9)) / 2.6; for (const o of [-1.5, 0, 1.5]) for (const h of [.6, 1.9, 3.4]) if (Math.abs(q(o, h) - d - t * o) > .45) return false; } // only a real wall, whole behind the entire hole: never a fence, a goal or the open air
    const [d, a] = b, side = [-.35, .35].map(o => X.wall(x + Math.cos(a) * o, y + 1.9, z - Math.sin(a) * o, Math.sin(a), 0, Math.cos(a), D + 1)), f = a + Math.atan2(side[0] - side[1], .7) * (Math.abs(side[0] - side[1]) < 1.2 ? 1 : 0), g = new THREE.Group(), R = Math.random, pt = Array.from({ length: 13 }, (_, i) => { const q = i / 13 * 6.2832, k = .75 + R() * .5; return new THREE.Vector2(Math.cos(q) * 1.15 * k, Math.sin(q) * 1.3 * k); }), box = new THREE.BoxGeometry(.34, .16, .16);
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pt)), X.flat(null, [.09, .07, .11], { face: 1 }))); for (const q of pt) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(box, this.brick ??= [[.70, .42, .32], [.80, .74, .66], [.52, .46, .44]].map(c => X.flat(null, c, { face: 1 }))); m.material = this.brick[R() * 3 | 0]; m.position.set(q.x * (1 + i * .13) + (R() - .5) * .2, q.y * (1 + i * .13) + (R() - .5) * .16, .04 + R() * .07); m.rotation.set(R() - .5, R() - .5, R() * 3); g.add(m); }
    g.position.set(x + Math.sin(a) * (d - .05), y + 1.9, z + Math.cos(a) * (d - .05)); g.rotation.y = f + Math.PI; this.scene.add(g); (this.holes ??= []).push(g); if (this.holes.length > 12) this.scene.remove(this.holes.shift());
    for (let i = 0; i < 16; i++) { const q = a + Math.PI + (R() - .5) * 1.7, v = 3 + R() * 7; this.p.push({ x: g.position.x, y: y + 1 + R() * 2, z: g.position.z, vx: Math.sin(q) * v, vy: 1 + R() * 5, vz: Math.cos(q) * v, s: .16 + R() * .34, a: R() * 6, w: (R() - .5) * 14, t: 0, c: [[.70, .42, .32], [.80, .74, .66]][R() * 2 | 0] }); } while (this.p.length > CHIP) this.p.shift(); X.dust(g.position.x, y + 1.4, g.position.z, 1.4, 14); return true;
  }
  // host: big enemies knock over the street round them
  street(x, z, r, f = 13) { const { X } = this; let n = 0; for (const b of X.street().all) { if (n > 5) break; if (b.o.dead || Math.abs(b.x - x) > r || Math.abs(b.z - z) > r || b.kind === 'bikeA' || b.need > 30) continue; const d = dist2(b.x, b.z, x, z); if (d > r) continue; n++; X.topple(b, (b.x - x) / (d || 1) * f, (b.z - z) / (d || 1) * f); } }
  hit(h) { // a red circle has gone off here
    this.smash(h.x, h.z, h.r); if (h.r > 4) this.scar(h.x, this.X.who().P.y, h.z, Math.random() * 6.28, h.r + 1.4); if (this.X.host() && h.big) this.street(h.x, h.z, h.r + .6); }
  update(dt) {
    { const { G } = this.X.who(), s = this.X.step(), p = s.k === 'boss' && G.qs.begun && this.X.POI[s.at]; if (p && !G.tw?.on && (!this.at || this.at[0] !== p.x || this.at[1] !== p.z)) this.build(p.x, p.y || 0, p.z, 11, 11, 1.25); }
    if (this.at) { const { P } = this.X.who(); if (dist2(P.x, P.z, ...this.at) > 160) this.clear(); }
    let n = 0; for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.t += dt; if (p.t > 7) { this.p.splice(i, 1); continue; } if (!p.rest) { p.vy -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; const g = groundAt(p.x, p.z, p.y + .5) + p.s * .3; if (p.y < g) { p.y = g; if (p.vy > -1.6) p.rest = 1; p.vy *= -.3; p.vx *= .55; p.vz *= .55; p.w *= .4; } } }
    for (const p of this.p) { const k = p.s * clamp((7 - p.t) / 1.2); this.M.compose(this.V.set(p.x, p.y, p.z), this.Q.setFromEuler(this.E.set(p.a, p.a * .7, 0)), this.S.set(k, k * .8, k * 1.1)); this.m.setMatrixAt(n, this.M); this.m.setColorAt(n++, this.C.setRGB(...p.c)); } this.m.count = n; if (n) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }
  reset() { for (const g of this.holes || []) this.scene.remove(g); this.holes = []; this.clear(); this.p = []; }
}
