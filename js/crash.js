// What a crash leaves behind: bodies that tumble and get up again, parts that fly off, smoke.
import * as THREE from 'three';
import { clamp, TAU } from './util.js';
import { carMaterial, U } from './gfx.js';
import { collide, groundAt } from './world.js';

// ---------- a person knocked off their feet; o has x, y, z, r ----------
export const launch = (o, vx, vz, rest = 1.1) => { const v = Math.hypot(vx, vz); o.r = Math.atan2(-vx, -vz); o.fly = { vx, vz, vy: clamp(2.6 + v * .16, 3, 7.5), a: 0, s: -clamp(v * .42, 2.5, 9), t: 0, lie: 0, rest, up: 0 }; };
// one step; true while the person is still flying or lying
let solid = collide; export const setSolid = f => { solid = f; };
export function tumble(o, dt) {
  const f = o.fly; f.t += dt; const p = { x: o.x + f.vx * dt, z: o.z + f.vz * dt }, ax = p.x, az = p.z; if (solid(p, .32, o.y, .8)) { const nx = p.x - ax, nz = p.z - az, l = Math.hypot(nx, nz); if (l > 1e-4) { const d = (f.vx * nx + f.vz * nz) / l; if (d < 0) { f.vx -= 1.35 * d * nx / l; f.vz -= 1.35 * d * nz / l; } } } o.x = p.x; o.z = p.z;
  const g = groundAt(o.x, o.z, o.y + .1); f.vy -= 17 * dt; o.y += f.vy * dt; let land = 0;
  if (o.y <= g) { o.y = g; land = -f.vy; f.vy = land > 3.5 ? land * .3 : 0; const k = Math.exp(-4.2 * dt); f.vx *= k; f.vz *= k; const full = Math.round(f.a / TAU) * TAU; f.a += (full - f.a) * (1 - Math.exp(-14 * dt)); if (Math.hypot(f.vx, f.vz) < .6 && !f.vy) f.lie += dt; } else f.a += f.s * dt;
  f.land = land > 3.5 ? land : 0; if (f.lie > f.rest || f.t > 7) { o.fly = null; return false; } return true;
}
// was this person hit by one of the moving cars? movers: [car, vx, vz]
export function runOver(movers, x, z, y) {
  for (const [c, vx, vz] of movers) { if (Math.abs(y - (c.y || 0)) > 1.3) continue; const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 9) continue; const s = Math.sin(c.r), k = Math.cos(c.r), f = dx * s + dz * k, l = dx * k - dz * s; if (Math.abs(f) > (c.mo ? 1.5 : 2.45) || Math.abs(l) > (c.mo ? .7 : 1.15)) continue; const v = Math.hypot(vx, vz); if (v < 4 || dx * vx + dz * vz < -.4 * v) continue; const e = Math.sign(l) * 1.8; return { c, v, vx: vx * .82 + k * e, vz: vz * .82 - s * e }; } return null;
}

// ---------- flying parts and smoke ----------
const N = 44, H = 10;
export class Wreckage {
  constructor(scene) {
    const mk = (g, n) => { const v = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(v * 3).fill(1), 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(new Float32Array(v).fill(1), 1)); const m = new THREE.InstancedMesh(g, carMaterial(false), n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color()); scene.add(m); return m; };
    this.mk = (g, n, mat) => { const m = new THREE.InstancedMesh(g, mat || carMaterial(false), n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color()); m.layers.enable(3); scene.add(m); return m; }; this.pc = new Map(); this.box = mk(new THREE.BoxGeometry(1, 1, 1), N); const w = new THREE.CylinderGeometry(.34, .34, .22, 14); w.rotateZ(Math.PI / 2); this.wheel = mk(w, H); this.l = []; this.w = []; this.s = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3();
  }
  part(x, y, z, vx, vz, c, sx, sy, sz, wheel) { const l = wheel ? this.w : this.l; if (l.length >= (wheel ? H : N)) l.shift(); const R = () => Math.random() - .5; l.push({ x, y, z, vx: vx + R() * 5, vy: 2.5 + Math.random() * 4, vz: vz + R() * 5, a: R() * 6, b: R() * 6, wa: R() * 16, wb: R() * 16, c, sx, sy, sz, t: 0, h: wheel ? .34 : sy / 2 + .02 }); }
  // a real piece of the car: hood, door, bumper, wheel. at = where it was, in the car's own space
  piece({ g, c: at }, name, c, col, v = 1) { let q = this.pc.get(g); if (!q) { g.computeBoundingBox(); const b = g.boundingBox; this.pc.set(g, q = { l: [], m: this.mk(g, 5), hx: (b.max.x - b.min.x) / 2, hy: (b.max.y - b.min.y) / 2 }); } if (q.l.length > 4) q.l.shift(); const s = Math.sin(c.r), k = Math.cos(c.r), door = name[0] === 'd' || name[0] === 'w', side = Math.sign(at[0]) || 0, R = () => Math.random() - .5, out = door ? 3 * side : 0; const hood = name === 'hood';
    q.l.push({ x: c.x + k * at[0] + s * at[2], y: at[1] + .1, z: c.z - s * at[0] + k * at[2], vx: (c.vx || 0) * .75 + k * out + R() * 2, vz: (c.vz || 0) * .75 - s * out + R() * 2, vy: (hood ? 6 : 2.6) * v + Math.random() * 1.5, a: 0, yaw: c.r, b: 0, wa: hood ? -7 : R() * 6, wy: R() * 5, wb: door ? -side * 5 : R() * 5, c: col, sx: 1, sy: 1, sz: 1, t: -26, flat: door ? -side * Math.PI / 2 : 0, h: door ? q.hx + .02 : q.hy * .8 + .02 }); }
  // s: strength of the blow, col: paint
  burst(x, y, z, vx, vz, s, col) { const n = Math.min(14, 2 + s * .5 | 0), R = Math.random; for (let i = 0; i < n; i++) { const k = i % 4; this.part(x, y + R() * .4, z, vx * .4, vz * .4, k === 0 ? [.62, .74, .80] : k === 1 ? [.10, .10, .12] : col, .08 + R() * .28, .03 + R() * .05, .07 + R() * .2); } }
  puff(x, y, z, dark, fire) { if (this.s.length > 70) this.s.shift(); this.s.push({ x: x + (Math.random() - .5) * .5, y, z: z + (Math.random() - .5) * .5, t: 0, L: fire ? .45 : 1.7, dark, fire, q: Math.random() }); }
  update(dt, glow) {
    for (const [l, m] of [[this.l, this.box], [this.w, this.wheel], ...[...this.pc.values()].map(q => [q.l, q.m])]) { let n = 0; for (let i = l.length - 1; i >= 0; i--) if ((l[i].t += dt) > 14) l.splice(i, 1); for (const p of l) { if (!p.rest) { p.vy -= 15 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.wa * dt; p.b += p.wb * dt; if (p.yaw !== undefined) p.yaw += p.wy * dt; const g = groundAt(p.x, p.z, p.y + .3) + p.h; if (p.y < g) { p.y = g; p.vy *= -.35; p.vx *= .62; p.vz *= .62; p.wa *= .5; p.wb *= .5; if (p.wy) p.wy *= .5; if (Math.abs(p.vy) < .5) { p.rest = 1; if (p.yaw !== undefined) { p.a = 0; p.b = p.flat; } else { p.a = m === this.wheel ? 0 : 0; p.b = m === this.wheel ? Math.PI / 2 : 0; if (m === this.wheel) p.y = g - .22; } } } } const k = Math.min(1, (14 - p.t) / 1.5); if (p.yaw !== undefined) this.E.set(p.a, p.yaw, p.b, 'YXZ'); else this.E.set(p.a, p.wa, p.b, 'XYZ'); m.setMatrixAt(n, this.M.compose(this.P.set(p.x, p.y, p.z), this.Q.setFromEuler(this.E), this.S.set(p.sx * k, p.sy * k, p.sz * k))); m.setColorAt(n++, C.setRGB(...p.c)); } m.count = n; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    const nt = 1 - .72 * U.uNight.value; for (let i = this.s.length - 1; i >= 0; i--) { const p = this.s[i]; p.t += dt; if (p.t > p.L) { this.s.splice(i, 1); continue; } const k = p.t / p.L; p.y += (p.fire ? 1.6 : 1.15) * dt; p.x += .25 * dt; if (p.fire) glow.add(p.x, p.y, p.z, 1.4, .75 - k * .5, .12, .26 * (1 - k * .8), 3); else { const v = (p.dark ? .13 : .62) * nt; glow.add(p.x, p.y, p.z, v, v, v * 1.05, (.16 + k * .62) * (1 - Math.max(0, k - .7) / .3), 3); } }
  }
}
const C = new THREE.Color();
