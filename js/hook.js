// The grapple: throw the hook at the edge of a roof and fly there; in a fight it drags a shadow to you.
import * as THREE from 'three';
import { clamp, lerp, dist2, angDiff, dampAng } from './util.js';

const REACH = 42;
export class Hook {
  constructor(scene, X) {
    this.X = X; this.h = null; this.cd = 0; this.at = null; this.scan = 0; this.v = new THREE.Vector3(); this.q = new THREE.Vector3();
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(.95, .80, .45), toneMapped: false }), g = new THREE.CylinderGeometry(.022, .022, 1, 5, 1, true).translate(0, .5, 0), c = new THREE.OctahedronGeometry(.13);
    this.ropes = [0, 1].map(() => { const r = new THREE.Mesh(g, m), t = new THREE.Mesh(c, m); r.frustumCulled = t.frustumCulled = false; r.visible = t.visible = false; scene.add(r, t); return [r, t]; });
    this.mark = X.EL('<kbd></kbd>', ''); this.mark.id = 'hookm'; this.mark.hidden = true; this.mark.firstChild.textContent = X.touch ? '' : 'Z'; X.$('#hud').append(this.mark);
  }
  get on() { return !!this.h; }
  can() { const { P } = this.X.who(); return !this.h && !P.down && P.car < 0 && !P.bike && !P.rack && !P.climb && !P.fly && !P.sit && !P.fish && !P.home && !P.out && !P.dash; }
  // the edge of a roof closest to where he looks, or a shadow in front of him
  find(wide) {
    const { X } = this, { P, G } = X.who(), yaw = X.yaw(), look = -X.pitch() * .92 + .17, ey = P.y + 1.4; let best = null, bs = .62;
    if (G.fight) for (const v of X.views.values()) if (v.st !== 'die' && v.st !== 'rise' && v.a.scale < 1.7) { const d = dist2(v.x, v.z, P.x, P.z), a = Math.abs(angDiff(yaw + Math.PI, Math.atan2(v.x - P.x, v.z - P.z))); if (d > 3.2 && d < 17 && a < .34 && Math.abs(v.y - P.y) < 5 && (!best || d < best.d)) best = { foe: v, d, x: v.x, y: v.y + 1.1, z: v.z }; }
    if (best) return best;
    for (const o of wide ? [0, .07, -.07, .15, -.15] : [0, .09, -.09]) {
      const s = Math.sin(yaw + Math.PI + o), c = Math.cos(yaw + Math.PI + o); let last = P.y;
      for (let d = 2.2; d < REACH; d += 1.1) {
        const x = P.x + s * d, z = P.z + c * d, g = X.ground(x, z, P.y + 30), was = last; last = g; if (g < was + 1.7 || g < P.y - 9 || g < P.y + 2.4 && d < 7) continue; if (g > P.y + 29) continue;
        const el = Math.atan2(g + .3 - ey, d), w = Math.abs(el - look) + Math.abs(o) * 1.3 + d * .003; if (w > bs) continue;
        let e = d; while (e > d - 1.1 && X.ground(P.x + s * (e - .2), P.z + c * (e - .2), P.y + 30) > g - .5) e -= .2; // the very edge
        let l = null; for (const k of [.75, 1.1, 1.6]) { const q = { x: P.x + s * (e + k), z: P.z + c * (e + k) }, y = X.ground(q.x, q.z, g + 1.2); if (Math.abs(y - g) > 1.3) continue; const f = { ...q }; if (X.collide(f, .34, y + .04) && dist2(f.x, f.z, q.x, q.z) > .3) continue; if (X.water(f.x, f.z) > y + .2) continue; l = [f.x, X.ground(f.x, f.z, y + .4), f.z]; break; } if (!l) continue;
        const X0 = P.x + s * e, Z0 = P.z + c * e, tx = X0 - s * .35 - P.x, ty = g + .45 - ey, tz = Z0 - c * .35 - P.z, L = Math.hypot(tx, ty, tz); if (X.wall(P.x, ey, P.z, tx / L, ty / L, tz / L, L) < L - .7) continue;
        bs = w; best = { x: X0, y: g + .1, z: Z0, l, d: Math.hypot(d, g - P.y) };
      }
    } return best;
  }
  fire() {
    const { X } = this, { P, G } = X.who(); if (this.h) return this.leave(); if (!this.can() || G.t < this.cd) return; if (P.st < 8) return X.toast('Сил не хватает. Отдышись', 1200); const t = this.find(1); if (!t) { this.cd = G.t + .5; X.sfx('swing', .5); if (!(this.no > G.t)) { this.no = G.t + 4; X.toast('Крюку не за что зацепиться. Посмотри на край крыши', 1900); } return; }
    P.wall = P.wr = null; P.ch = 0; P.r = Math.atan2(t.x - P.x, t.z - P.z); P.start('throw', .3); P.st = Math.max(0, P.st - 8); this.cd = G.t + (t.foe ? 1.4 : .35); X.sfx('swing'); X.sfx('dash', .4); this.mark.hidden = true;
    const T = clamp(t.d / 23, .4, 1.5); this.h = { ...t, t: -.17, T, x0: P.x, y0: P.y, z0: P.z, vx: 0, vz: 0, air: P.air }; if (t.foe) this.h.T = .34; X.count();
  }
  leave() { // let go in the middle: fly on by yourself
    const { X } = this, { P } = X.who(), h = this.h; if (!h || h.t < .08 || h.foe) return; this.h = null; P.air = true; P.vy = 6.2; P.dj = 0; P.wj = 0; P.high = undefined; const l = Math.hypot(h.vx, h.vz) || 1, k = Math.min(16, l); P.px = h.vx / l * k; P.pz = h.vz / l * k; X.sfx('jump');
  }
  move(dt) { // carries the hero; true while it holds him
    const { X } = this, { P } = X.who(), h = this.h; if (!h) return false; if (P.down || P.fly || P.car >= 0) { this.h = null; return false; } h.t += dt; P.spd = 0; P.px = P.pz = 0;
    if (h.foe) { const v = h.foe; h.x = v.x; h.y = v.y + 1.1; h.z = v.z; P.r = dampAng(P.r, Math.atan2(v.x - P.x, v.z - P.z), 14, dt); if (h.t >= 0 && !h.hit) { h.hit = 1; const d = dist2(v.x, v.z, P.x, P.z); X.act({ a: 'yank', id: v.id, x: P.x, z: P.z, v: Math.max(0, d - 1.5) / .5 }); X.strike(v.id, .35, P.x, P.z); X.star(v.x, v.y + 1.2, v.z, .9); X.sfx('hit'); P.start('atk', .3); P.n = 0; P.hit = true; } if (h.t > h.T) { this.h = null; } if (h.air) return false; return true; }
    if (h.t < 0) { if (h.air) { P.y += P.vy * dt * .4; h.y0 = P.y; } return true; }
    if (!h.go) { h.go = 1; P.act = ''; P.air = true; X.sfx('blade', .4); X.dust(P.x, P.y, P.z, .5, 5); h.x0 = P.x; h.z0 = P.z; h.y0 = P.y; }
    const u = clamp(h.t / h.T), s = u * u * (3 - 2 * u) * .6 + u * .4, [x1, y1, z1] = h.l, H = y1 - h.y0, y = H > 0 ? h.y0 + H * (1 - Math.pow(1 - s, 2.3)) + .95 * Math.sin(Math.PI * Math.pow(s, 1.6)) : h.y0 + H * Math.pow(s, 1.7) + 1.5 * Math.sin(Math.PI * s), x = lerp(h.x0, x1, s), z = lerp(h.z0, z1, s);
    h.vx = (x - P.x) / Math.max(dt, .004); h.vz = (z - P.z) / Math.max(dt, .004); P.vy = clamp((y - P.y) / Math.max(dt, .004), -8, 8); P.x = x; P.y = y; P.z = z; P.air = true; P.high = undefined; P.r = dampAng(P.r, Math.atan2(x1 - h.x0, z1 - h.z0), 12, dt);
    if (u >= 1) { this.h = null; P.y = y1; P.vy = 0; P.air = false; P.dj = P.wj = P.wrn = 0; P.high = undefined; X.dust(P.x, P.y, P.z, .5, 7); X.sfx('step', 1.7); const { inp } = X; if (inp.mx || inp.mz) { P.rk = ''; P.start('roll', .46); P.inv = Math.max(P.inv, .3); } else P.start('landH', .4); }
    return true;
  }
  // rope of one hero: from his hand to the hook
  rope(i, f, to) {
    const [r, t] = this.ropes[i]; r.visible = t.visible = !!to; if (!to) return; const b = f.a.b[6]; if (b) { b.updateWorldMatrix(true, false); this.v.setFromMatrixPosition(b.matrixWorld); } else this.v.set(f.x, f.y + 1.4, f.z); this.q.set(...to); t.position.copy(this.q); r.position.copy(this.v); this.q.sub(this.v); const l = this.q.length() || 1; r.scale.set(1, l, 1); r.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.q.divideScalar(l)); t.rotation.set(l, l * 2, 0); r.updateMatrixWorld(); t.updateMatrixWorld();
  }
  net() { const h = this.h; return h ? [h.x, h.y, h.z].map(v => Math.round(v * 100) / 100) : undefined; }
  update(dt) {
    const { X } = this, { P, M, G } = X.who(), h = this.h; let to = null; if (h) { const k = h.t < 0 ? clamp(1 + h.t / .17) : 1; this.v.set(P.x, P.y + 1.4, P.z); to = [lerp(P.x, h.x, k), lerp(P.y + 1.4, h.y, k), lerp(P.z, h.z, k)]; } this.rope(0, P, to); this.rope(1, M || P, M && !M.ai && M.hk ? M.hk : null);
    if ((this.scan -= dt) < 0) { this.scan = .22; this.at = this.can() && !X.busy() && !G.photo && G.t > this.cd && !P.act ? this.find(0) : null; } const a = this.at, e = this.mark; if (!a || h) { if (!e.hidden) e.hidden = true; return; } if (X.pad() !== this.pd) { this.pd = X.pad(); if (!X.touch || this.pd) e.firstChild.textContent = this.pd ? 'LB' : 'Z'; } const x = a.foe ? a.foe.x : a.x, y = a.foe ? a.foe.y + 1.2 : a.y, z = a.foe ? a.foe.z : a.z, q = X.project(x, y, z); e.hidden = !q.f; if (q.f) e.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-50%)`;
  }
}
