// Street things that give way to a car: trunks and lamp posts fall over, benches and bins fly.
import * as THREE from 'three';
import { clamp, sees } from './util.js';
import { LIGHT } from './hulls.js';
import { smallSolids, groundAt, lamps, loot } from './world.js';

// need: speed in m/s, loss: how much of the speed it takes, tall: falls like a post
const KIND = { tree: { need: 8.5, loss: .5, tall: 1, h: 5 }, lampA: { need: 5.5, loss: .26, tall: 1, h: 3.8, lamp: 1 }, lampB: { need: 5, loss: .22, tall: 1, h: 3.4, lamp: 1 }, traffic: { need: 6, loss: .3, tall: 1, h: 5 }, benchA: { need: 4, loss: .14 }, hydrant: { need: 4.5, loss: .15, water: 1 }, binA: { need: 2.4, loss: .05 }, bollard: { need: 5, loss: .14 }, barrelA: { need: 2.4, loss: .06 }, barrelB: { need: 2.4, loss: .06 }, crateB: { need: 2.4, loss: .07 }, potsA: { need: 2, loss: .04 }, planterA: { need: 5, loss: .18 }, cartA: { need: 3.5, loss: .16 }, stallA: { need: 4.5, loss: .22 }, bikeA: { need: 1.8, loss: .03 }, tableA: { need: 2.4, loss: .08 }, dumpA: { need: 7, loss: .32 }, laundryA: { need: 2.4, loss: .05 }, potTreeA: { need: 2.4, loss: .06 } };
export class Street {
  constructor(w) {
    this.w = w; this.all = []; this.f = []; this.jets = []; this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.V = new THREE.Vector3(); this.C = new THREE.Color(); const small = new Map(), used = new Set(); for (const q of smallSolids()) { const k = Math.floor((q.x0 + q.x1) / 4) * 4000 + Math.floor((q.z0 + q.z1) / 4); let l = small.get(k); if (!l) small.set(k, l = []); l.push(q); }
    const link = (o, kind, parts) => { let s = null, bd = .55; const I = Math.floor(o.x / 2), J = Math.floor(o.z / 2); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const q of small.get((I + a) * 4000 + J + c) || []) { if (used.has(q)) continue; const d = Math.hypot((q.x0 + q.x1) / 2 - o.x, (q.z0 + q.z1) / 2 - o.z); if (d < bd && q.y1 > .3 && q.y0 < 1) { bd = d; s = q; } } s ??= o.hull?.[0]; if (!s) return; used.add(s); const K = KIND[kind] || { need: 2.4, loss: .05 }, b = { i: this.all.length, o, s, kind, ...K, ...(o.m > 4 ? { need: 99 } : null) /* an old tree stops any car */, x: o.x, z: o.z, parts, y1: s.y1 }; s.brk = b; for (const q of o.hull || []) { q.brk = b; q.top = q.y1; } this.all.push(b); };
    for (const k of w.grove.im) if (k.wood) for (const t of k.l) link(t, 'tree', [k, w.grove.im.find(q => !q.wood && q.l.includes(t))]); for (const k of w.props.im) if (KIND[k.k]) for (const o of k.l) link(o, k.k, [k]);
    { const W = w.land.woods, pk = {}, parts = id => pk[id] ??= W.set[id].parts.map((k, i) => ({ lod: [W.pool[k].o], wood: i === 0 && !!W.set[id].bark })); for (const t of W.all) if (t.brk && t.b) { const b = { i: this.all.length, o: t, s: t.b, kind: 'tree', ...KIND.tree, need: t.s > 2.6 ? 99 : t.id === 'cedar' ? 11 : 9, h: t.id === 'cedar' ? 9 : 5, x: t.x, z: t.z, parts: parts(t.id), y1: t.b.y1 }; t.b.brk = b; this.all.push(b); } }
    for (const k of w.props.im) if (LIGHT.has(k.k)) for (const o of k.l) link(o, k.k, [k]);
  }
  // the thing stops being in the way, or stands again
  gone(b, v) { b.s.y1 = v ? -9 : b.y1; for (const q of b.o.hull || []) q.y1 = v ? -9 : q.top; }
  // v: speed of the blow. quiet: it fell before this player joined
  down(i, vx, vz, quiet) {
    const b = this.all[i]; if (!b || b.o.dead) return null; b.o.dead = 1; this.gone(b, 1); const v = Math.hypot(vx, vz) || 1, w = this.w; if (this.f.length > 44) this.drop(this.f.shift());
    const ms = b.parts.map((k, n) => { const m = new THREE.InstancedMesh(k.lod[0].geometry, k.lod[0].material, 1), c = k.wood ? [.46, .32, .24] : b.o.c.length ? b.o.c : [b.o.c, b.o.c, b.o.c]; m.setColorAt(0, this.C.setRGB(...c)); m.frustumCulled = false; if (n === 0) m.layers.enable(3); w.G.add(m); return m; }), m4 = b.o.m4 || b.o.m, y = m4.elements[13];
    const f = { b, ms, m4, x: b.x, y, z: b.z, ux: vx / v, uz: vz / v, a: 0, w: .5 + v * .055, t: 0, vx: vx * (b.tall ? .1 : .75), vz: vz * (b.tall ? .1 : .75), vy: b.tall ? 0 : 1.6 + v * .16, s: (Math.random() < .5 ? -1 : 1) * (2 + v * .25), n: 0, rest: 0 }; if (quiet) { f.a = b.tall ? 1.5 : Math.PI / 2; f.x += f.ux * 3 * (b.tall ? .1 : 1); f.z += f.uz * 3 * (b.tall ? .1 : 1); f.rest = 1; f.y = y; } this.f.push(f); this.place(f);
    if (b.lamp) { b.dark = []; const a = w.glow.a; for (let k = 0; k < w.glow.n; k++) { const o = k * 9; if (Math.hypot(a[o] - b.x, a[o + 2] - b.z) < 1.3) { b.dark.push([o + 3, a[o + 3], a[o + 4], a[o + 5]]); a[o + 3] = a[o + 4] = a[o + 5] = 0; } } w.glow.buf.needsUpdate = true; b.off = lamps.filter(l => Math.hypot(l.x - b.x, l.z - b.z) < 1.3).map(l => { const z = l.z; l.z = 1e6; return [l, z]; }); }
    if (b.water && !quiet) this.jets.push({ x: b.x, z: b.z, t: 26 }); if (b.kind === 'binA') f.loot = loot.find(l => l.k === 'bin' && Math.hypot(l.x - b.x, l.z - b.z) < .4); this.changed?.(); return f;
  }
  get bikes() { return this.bk ??= this.all.filter(b => b.kind === 'bikeA'); }
  claim(i) { const b = this.all[i], k = this.f.findIndex(f => f.b === b); if (k >= 0) { this.drop(this.f[k]); this.f.splice(k, 1); } b.o.dead = 1; this.gone(b, 1); this.changed?.(); } // somebody rides it: nothing stands here any more
  drop(f) { for (const m of f.ms) { this.w.G.remove(m); m.dispose(); } }
  raise(i) { const b = this.all[i]; if (!b?.o.dead) return; b.o.dead = 0; this.gone(b, 0); const k = this.f.findIndex(f => f.b === b); if (k >= 0) { const f = this.f[k]; if (f.loot) { f.loot.x = b.x; f.loot.z = b.z; } this.drop(f); this.f.splice(k, 1); } if (b.dark) { const a = this.w.glow.a; for (const [o, r, g, l] of b.dark) { a[o] = r; a[o + 1] = g; a[o + 2] = l; } this.w.glow.buf.needsUpdate = true; for (const [l, z] of b.off) l.z = z; b.dark = null; } this.changed?.(); }
  fallen() { return this.all.filter(b => b.o.dead); }
  place(f) { // turns the thing about its foot (posts) or its middle (the rest)
    const q = f.b.tall ? 0 : .4; this.M.makeRotationAxis(this.V.set(f.uz, 0, -f.ux), f.a); this.R.copy(f.m4).setPosition(0, -q, 0); this.M.multiply(this.R).premultiply(this.R.makeTranslation(f.x, f.y + q, f.z)); for (const m of f.ms) { m.setMatrixAt(0, this.M); m.instanceMatrix.needsUpdate = true; } }
  update(dt, cam, land) {
    for (const f of this.f) { const dx = f.x - cam.x, dz = f.z - cam.z, on = dx * dx + dz * dz < 26000 && sees(dx, dz, 7); for (const m of f.ms) m.visible = on; if (f.rest) continue; f.t += dt;
      if (f.b.tall) { f.w += 9.8 / f.b.h * Math.sin(Math.max(f.a, .06)) * 1.25 * dt; f.a += f.w * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= Math.exp(-3 * dt); f.vz *= Math.exp(-3 * dt); const end = f.b.kind === 'tree' ? 1.44 : 1.55; if (f.a > end) { f.a = end; if (f.w > .7) { land?.(f, f.w); f.w *= -.2; } else f.rest = 1; } }
      else { f.vy -= 15 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.s * dt; const g = groundAt(f.x, f.z, f.y + .3); if (f.y < g) { f.y = g; if (f.vy < -2) land?.(f, -f.vy * .3); f.vy *= -.32; f.vx *= .6; f.vz *= .6; f.s *= .5; if (++f.n > 3 || Math.abs(f.vy) < .7) { f.rest = 1; f.a = Math.round(f.a / (Math.PI / 2)) * Math.PI / 2; if (f.loot) { f.loot.x = f.x; f.loot.z = f.z; } } } }
      this.place(f); } for (let i = this.jets.length - 1; i >= 0; i--) if ((this.jets[i].t -= dt) < 0) this.jets.splice(i, 1);
  }
}

// ---------- black marks of sliding tyres ----------
export class Skids {
  constructor(scene, n = 320) { const g = new THREE.PlaneGeometry(.24, 1); g.rotateX(-Math.PI / 2); this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x0a090c, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), n); this.m.frustumCulled = false; this.m.count = 0; this.m.renderOrder = 1; this.n = n; this.i = 0; this.M = new THREE.Matrix4(); this.S = new THREE.Matrix4(); scene.add(this.m); }
  add(c) { if (!c.slip) { c.sk = null; return; } const s = Math.sin(c.r), k = Math.cos(c.r); for (const e of [0, 1]) { const o = e ? .78 : -.78, x = c.x - s * 1.3 + k * o, z = c.z - k * 1.3 - s * o, p = (c.sk ||= [])[e]; if (p) { const dx = x - p[0], dz = z - p[1], l = Math.hypot(dx, dz); if (l < .3) continue; if (l < 3) { this.M.makeRotationY(Math.atan2(dx, dz)).multiply(this.S.makeScale(1, 1, l + .04)).setPosition(x - dx / 2, groundAt(x, z, .3) + .025, z - dz / 2); this.m.setMatrixAt(this.i % this.n, this.M); this.i++; this.m.count = Math.min(this.n, this.i); this.m.instanceMatrix.needsUpdate = true; } } c.sk[e] = [x, z]; } }
}
