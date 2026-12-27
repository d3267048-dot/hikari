// Bicycles: the parked street model comes apart into frame, fork, wheels and pedals, so that it can be ridden.
import * as THREE from 'three';
import { clamp, damp, lerp, dist2 } from './util.js';
import { carMaterial } from './gfx.js';
import { painted } from './props.js';
import { collide, groundAt } from './world.js';

const HEAD = [0, .7, .32], WY = .34, WZ = .52, CRANK = [0, .3, -.16], ARM = .16, MAX = 20;
function split() { // the model looks along +x; here everything is turned to look along +z
  const g = painted('p/bikeA'), P = g.attributes.position.array, ix = g.index.array, n = P.length / 3, root = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, at = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(j => Math.round(P[i * 3 + j] * 500)).join(), j = at.get(k); if (j === undefined) at.set(k, i); else root[find(i)] = find(j); } for (let i = 0; i < ix.length; i += 3) { root[find(ix[i])] = find(ix[i + 1]); root[find(ix[i + 1])] = find(ix[i + 2]); }
  const box = new Map(); for (let i = 0; i < n; i++) { const r = find(i), b = box.get(r) || [9, -9, 9, -9]; b[0] = Math.min(b[0], P[i * 3]); b[1] = Math.max(b[1], P[i * 3]); b[2] = Math.min(b[2], P[i * 3 + 1]); b[3] = Math.max(b[3], P[i * 3 + 1]); box.set(r, b); }
  const kind = r => { const [a, b, c, d] = box.get(r), x = (a + b) / 2, y = (c + d) / 2; if (Math.abs(y - WY) < .03 && Math.abs(Math.abs(x) - WZ) < .03) return x > 0 ? 'wheel' : 'skip'; return a > .19 ? 'fork' : 'frame'; }, parts = { frame: [], fork: [], wheel: [], skip: [] }; for (let t = 0; t < ix.length; t += 3) parts[kind(find(ix[t]))].push(ix[t], ix[t + 1], ix[t + 2]);
  const cut = (l, o) => { const m = new Map(), pick = [], out = l.map(i => { let v = m.get(i); if (v === undefined) { m.set(i, v = pick.length); pick.push(i); } return v; }), r = new THREE.BufferGeometry(), A = (k, s) => { const a = g.attributes[k]; r.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(pick.flatMap(i => Array.from({ length: s }, (_, j) => a.array[i * s + j] / (k === 'normal' && a.normalized ? 127 : 1)))), s)); }; A('position', 3); A('normal', 3); A('color', 3); A('aP', 1); r.setIndex(out); r.rotateY(-Math.PI / 2); return r.translate(-o[0], -o[1], -o[2]); };
  const crank = () => { const pos = [], nor = [], col = [], ix2 = []; for (const [x, y, w, h, d, c] of [[.075, ARM / 2, .02, ARM, .03, .62], [-.075, -ARM / 2, .02, ARM, .03, .62], [.135, ARM, .1, .025, .075, .1], [-.135, -ARM, .1, .025, .075, .1]]) { const b = new THREE.BoxGeometry(w, h, d).translate(x, y, 0), o = pos.length / 3; pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array); for (let i = 0; i < 24; i++) col.push(c, c, c); ix2.push(...[...b.index.array].map(i => i + o)); } const r = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aP', new Array(pos.length / 3).fill(0), 1]]) r.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); r.setIndex(ix2); return r; };
  return { frame: cut(parts.frame, [0, 0, 0]), fork: cut(parts.fork, [0, 0, 0]), wheel: cut(parts.wheel, [0, WY, WZ]), crank: crank() };
}
export class Bikes {
  constructor(scene, street) {
    this.street = street; this.on = new Map(); const g = split(), a = carMaterial(false), b = carMaterial(true); this.m = {}; for (const k in g) { const n = k === 'wheel' ? MAX * 2 : MAX, m = new THREE.InstancedMesh(g[k], a, n), o = new THREE.InstancedMesh(g[k], b, n); o.instanceMatrix = m.instanceMatrix; for (const q of [m, o]) { q.frustumCulled = false; q.count = 0; scene.add(q); } m.layers.enable(3); this.m[k] = [m, o]; }
    this.B = new THREE.Matrix4(); this.F = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.S = new THREE.Matrix4(); this.E = new THREE.Euler(0, 0, 0, 'YXZ');
  }
  // the bicycle becomes a thing of its own, wherever it stands or lies now
  take(i) { let b = this.on.get(i); if (b) return b; const s = this.street.all[i], f = this.street.f.find(q => q.b === s), e = s.o.m.elements; b = { i, x: f ? f.x : s.x, z: f ? f.z : s.z, y: e[13], r: Math.atan2(e[0], e[2]), v: 0, st: 0, w: 0, lean: 0, roll: 0, crank: 0, lie: f ? 1 : 0, vx: 0, vz: 0, user: null }; this.street.claim(i); this.on.set(i, b); if (this.on.size > MAX) for (const [k, q] of this.on) if (!q.user) { this.on.delete(k); this.street.raise(k); break; } return b; }
  drop(i) { this.on.delete(i); }
  // nearest one to get on: [index, distance]
  near(x, z) { let r = null, d = 1.9; for (const s of this.street.bikes) { const b = this.on.get(s.i); if (b ? b.user : false) continue; const f = !b && s.o.dead && this.street.f.find(q => q.b === s), q = dist2(b ? b.x : f ? f.x : s.x, b ? b.z : f ? f.z : s.z, x, z); if (q < d && (b || f || !s.o.dead)) { d = q; r = [s.i, q]; } } return r; }
  // one step under the rider; returns the speed of a crash, or 0
  ride(b, dt, go, turn, fast, brake) {
    const max = fast ? 14.5 : 9; if (go > 0) b.v += (b.v > max ? -2.5 : (fast ? 8 : 5.6) * (1 - b.v / (max * 1.12))) * go * dt; else if (go < 0) b.v = b.v > .2 ? Math.max(0, b.v - 11 * dt) : Math.max(-1.6, b.v - 2.2 * dt); if (brake) b.v *= Math.exp(-3 * dt); b.v *= Math.exp(-(go > 0 ? .05 : .32) * dt); if (b.pitch) b.v += 9 * Math.sin(b.pitch) * .55 * dt; if (!go && Math.abs(b.v) < .15) b.v = 0;
    b.st = damp(b.st, turn, 8, dt); const k = Math.abs(b.v); b.w = damp(b.w, b.st * clamp(k / 2.2) * lerp(2.7, 1.45, clamp(k / 11)) * Math.sign(b.v || 1), 10, dt); b.r += b.w * dt; b.lean = damp(b.lean, clamp(b.w * k * .052, -.55, .55), 9, dt); const vx = Math.sin(b.r) * b.v, vz = Math.cos(b.r) * b.v, p = { x: b.x + vx * dt, z: b.z + vz * dt }, ax = p.x, az = p.z; let hit = 0;
    if (collide(p, .42, b.y)) { const dx = p.x - ax, dz = p.z - az, l = Math.hypot(dx, dz); if (l > 1e-4) { const into = Math.max(0, -(dx * vx + dz * vz) / l); if (into > 5.2) hit = into; b.v -= Math.sign(b.v) * Math.min(k, into * 1.05); } } b.x = p.x; b.z = p.z; this.turn(b, dt, go > 0); return hit;
  }
  turn(b, dt, push) { b.roll = (b.roll + b.v / WY * dt) % 6.2832; if (push || b.v < 0) b.crank = (b.crank + clamp(b.v, -2, 15) * .8 * dt + (Math.abs(b.v) < .4 && push ? 1.5 * dt : 0)) % 6.2832; }
  knock(b, vx, vz) { b.user = null; b.vx = vx; b.vz = vz; b.v = 0; b.w = (Math.random() - .5) * 6; b.falling = 1; }
  update(dt, movers) { for (const b of this.on.values()) { if (b.user) continue; for (const [c, vx, vz] of movers) if (Math.hypot(vx, vz) > 3 && dist2(c.x + Math.sin(c.r), c.z + Math.cos(c.r), b.x, b.z) < 1.9 && !(b.kt > 0)) { b.kt = .5; this.knock(b, vx * .7, vz * .7); } b.kt = Math.max(0, (b.kt || 0) - dt); if (b.falling) { b.lie = Math.min(1, b.lie + dt * 3.6); const p = { x: b.x + b.vx * dt, z: b.z + b.vz * dt }; if (collide(p, .4, b.y)) { b.vx *= -.3; b.vz *= -.3; } b.x = p.x; b.z = p.z; const k = Math.exp(-2.6 * dt); b.vx *= k; b.vz *= k; b.w *= k; b.r += b.w * dt; if (Math.hypot(b.vx, b.vz) < .2 && b.lie >= 1) b.falling = 0; } b.y = damp(b.y, groundAt(b.x, b.z, b.y), 14, dt); b.st = damp(b.st, b.lie ? .5 : .35, 5, dt); b.lean = damp(b.lean, 0, 6, dt); } }
  draw(cam) {
    let n = 0, w = 0; const put = (k, i, M) => this.m[k][0].setMatrixAt(i, M), { B, F, T, S, E } = this; for (const b of this.on.values()) { if (n >= MAX || dist2(b.x, b.z, cam.x, cam.z) > 110) continue; const tip = b.user ? -b.lean : -(.13 + b.lie * 1.3); E.set(b.pitch || 0, b.r, tip); B.makeRotationFromEuler(E).setPosition(b.x, b.y + b.lie * .05, b.z); put('frame', n, B);
      F.copy(B).multiply(T.makeTranslation(...HEAD)).multiply(S.makeRotationY(b.st * lerp(.62, .2, clamp(b.v / 9)))).multiply(T.makeTranslation(-HEAD[0], -HEAD[1], -HEAD[2])); put('fork', n, F); put('wheel', w++, T.makeTranslation(0, WY, WZ).premultiply(F).multiply(S.makeRotationX(b.roll))); put('wheel', w++, T.makeTranslation(0, WY, -WZ).premultiply(B).multiply(S.makeRotationX(b.roll))); put('crank', n++, T.makeTranslation(...CRANK).premultiply(B).multiply(S.makeRotationX(b.crank))); }
    for (const k in this.m) for (const [j, q] of this.m[k].entries()) { q.count = k === 'wheel' ? w : n; q.visible = n > 0; if (!j && n) q.instanceMatrix.needsUpdate = true; }
  }
}
