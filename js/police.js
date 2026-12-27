// The law: crimes add stars, patrol cars drive over with a siren, officers get out, and whoever hides long enough is forgotten.
import { clamp, dist2, angDiff } from './util.js';
import { P as PITCH, rayHit, collide, groundAt, HALF } from './world.js';
import { POLICE } from './cars.js';

export const COPS = 8000000; const LINE = [0, 1, 2, 3, 4, 5, 7, 8, 9], at = i => (i - 4.5) * PITCH; // streets that carry traffic
const near = v => LINE.reduce((a, b) => Math.abs(at(b) - v) < Math.abs(at(a) - v) ? b : a);
export class Police {
  constructor(o) { Object.assign(this, { ...o, heat: 0, lost: 0, cars: [], bust: 0, pull: 0, wait: 0 }); Object.defineProperty(this, 'P', { get: o.hero }); }
  get stars() { return Math.floor(this.heat + 1e-6); }
  crime(n) { const a = this.stars; if (this.G.fight) n *= .3; this.heat = Math.min(3.4, this.heat + n); this.lost = 0; const b = this.stars; if (b > a) { this.snd.sfx('radio'); this.wait = a ? 1 : 3.5; this.toast(['', 'Кто-то вызвал полицию. Спрячься или убегай', 'Полиция едет по твоему следу', 'Тебя ищет вся полиция города'][Math.min(b, 3)]); } }
  sees(x, y, z, far) { const P = this.P, dx = P.x - x, dy = P.y + 1.2 - y, dz = P.z - z, l = Math.hypot(dx, dy, dz); return l < far && rayHit(x, y, z, dx / l, dy / l, dz / l, l, .12) > l - 1; }
  call() { // a patrol car starts at a crossing out of sight
    const P = this.P, eye = this.eye(), L = []; for (const i of LINE) for (const j of LINE) { const x = at(i), z = at(j), d = dist2(x, z, P.x, P.z); if (d < 70 || d > 150) continue; const f = (x - eye.x) * eye.fx + (z - eye.z) * eye.fz; if (f > 0 && d < 110) continue; L.push([d, i, j]); } if (!L.length) return; L.sort((a, b) => a[0] - b[0]); const [, i, j] = L[Math.random() * Math.min(4, L.length) | 0];
    const all = this.fleet, half = all.guest ? 1 : 0, c = all.list.find(c => c.off && c.half === half) || all.list.filter(c => c.half === half && !c.drv && !c.ai && dist2(c.x, c.z, P.x, P.z) > 70)[0]; if (!c) return; all.fix(c);
    Object.assign(c, { off: false, kind: POLICE, c: 0, x: at(i), z: at(j), r: Math.atan2(P.x - at(i), P.z - at(j)), y: 0, gp: 0, gr: 0, vy: 0, air: 0, wet: 0, vx: 0, vz: 0, w: 0, v: 0, awake: 1, moved: 1, last: 1, drv: null, tx: undefined, sm: 0, born: all.t, ai: 1 }); all.settle(c, 0); this.cars.push({ c, i, j, pi: i, pj: j, jam: 0, back: 0, far: 0, out: [], hail: 0 });
  }
  steer(q, dt) {
    const P = this.P, c = q.c, d = dist2(c.x, c.z, P.x, P.z), sight = d < 34 && this.sees(c.x, (c.y || 0) + 1.4, c.z, 34); let tx, tz;
    if (sight) { const k = P.car >= 0 ? .35 : 0, v = P.car >= 0 ? this.fleet.list[P.car] : null; tx = P.x + (v?.vx || 0) * k; tz = P.z + (v?.vz || 0) * k; q.i = near(c.x); q.j = near(c.z); q.pi = q.pj = -1; }
    else { tx = at(q.i); tz = at(q.j); if (dist2(c.x, c.z, tx, tz) < 9) { const n = LINE.indexOf(q.i), m = LINE.indexOf(q.j); let b = null, bd = 1e9; for (const [u, w] of [[n + 1, m], [n - 1, m], [n, m + 1], [n, m - 1]]) { const i = LINE[u], j = LINE[w]; if (i === undefined || j === undefined) continue; const e = Math.abs(at(i) - P.x) + Math.abs(at(j) - P.z) + (i === q.pi && j === q.pj ? 90 : 0); if (e < bd) { bd = e; b = [i, j]; } } q.pi = q.i; q.pj = q.j; [q.i, q.j] = b; tx = at(q.i); tz = at(q.j); } }
    const a = angDiff(c.r, Math.atan2(tx - c.x, tz - c.z)), foot = P.car < 0 && !(P.bike && Math.abs(P.bike.v) > 6), v = Math.abs(c.v || 0), turn = Math.abs(a); let thr = turn > 1 ? .45 : 1, brake = turn > .7 && v > 9 || foot && sight && d < 15 && v > 5;
    if (!sight) { const l = dist2(c.x, c.z, tx, tz); const cut = Math.abs(angDiff(Math.atan2(tx - c.x, tz - c.z), Math.atan2(P.x - tx, P.z - tz))) > .6; if (l < 28 && v > (cut ? 9 : 16)) thr = 0; if (l < 22 && v > (cut ? 10 : 18)) brake = true; } if (foot && sight && d < 9) { thr = 0; brake = true; }
    if (q.back > 0) { q.back -= dt; this.fleet.drive(c, dt, -1, -Math.sign(a) || 1, false, false); } else { q.jam = v < 1.2 && thr > .3 ? q.jam + dt : 0; if (q.jam > 1.3) { q.jam = 0; q.back = 1.3; q.stuck = (q.stuck || 0) + 1; } this.fleet.drive(c, dt, thr, clamp(a * 1.8, -1, 1), brake, turn < .25 && dist2(c.x, c.z, tx, tz) > 24 && (!foot || d > 40)); } if (v > 6) q.stuck = 0;
    c.last = 1; if (foot && (sight && d < 11 && v < 2.5 || d < 40 && (q.stuck || 0) > 1)) this.unload(q); if (c.hp <= 0) this.unload(q); return d;
  }
  unload(q) { const c = q.c; if (q.out.length || q.done) return; c.ai = 2; c.vx *= .3; c.vz *= .3; for (const s of [1, -1]) { const p = { x: c.x + Math.cos(c.r) * 1.9 * s, z: c.z - Math.sin(c.r) * 1.9 * s }; collide(p, .35, (c.y || 0) + .2); const h = COPS + this.cars.indexOf(q) * 2 + (s > 0 ? 0 : 1), o = { x: p.x, z: p.z, y: groundAt(p.x, p.z, (c.y || 0) + .5), r: c.r, hp: 110, mad: this.G.t + 30, scare: 0, far: 1 }; q.out.push({ h, x: p.x, z: p.z, y: o.y }); this.fallen.set(h, o); } this.snd.sfx('door'); this.pop(c.x, (c.y || 0) + 2.4, c.z, 'Полиция! Стоять!', '#8fc8ff', 1.1); }
  walk(step) { for (const q of this.cars) for (const o of q.out) { const f = this.fallen.get(o.h); if (o.gone) continue; if (f?.hp <= 0 && !(f.scare > this.G.t)) { o.gone = 1; continue; } step(o.h, o.x, o.z, q.c.r, 0, o.y, 'cop'); } }
  update(dt) {
    const P = this.P, G = this.G, list = this.fleet.list; if (P.car >= 0 && list[P.car]?.ai) { list[P.car].ai = 0; this.crime(1.2); this.cars = this.cars.filter(q => q.c.id !== P.car); }
    if (this.heat <= 0 && !this.cars.length) { this.siren(0); this.hud(); return; } let spot = false, loud = 0; const hunt = this.stars > 0 && !this.off(); this.idle = hunt ? 0 : (this.idle || 0) + dt;
    if (hunt && Math.max(Math.abs(P.x), Math.abs(P.z)) < HALF + 30 && this.cars.filter(q => !q.done).length < Math.min(2, this.stars - (this.stars < 3 ? 0 : 1)) && (this.wait -= dt) < 0) { this.wait = 9; this.call(); }
    for (const q of [...this.cars]) { const c = q.c, d = dist2(c.x, c.z, P.x, P.z); if (c.kind !== POLICE || c.off || c.drv) { this.cars.splice(this.cars.indexOf(q), 1); c.ai = 0; continue; }
      if (hunt && c.ai === 1 && c.hp > 0) this.steer(q, dt); else if (c.ai === 1) c.ai = 2; else if (hunt && c.ai === 2 && !q.out.length && !q.done && c.hp > 0) c.ai = 1;
      if (this.sees(c.x, (c.y || 0) + 1.4, c.z, 42) && c.hp > 0) spot = true; for (const o of q.out) { const f = this.fallen.get(o.h); if (!f || o.gone) continue; if (hunt && f.hp > 0 && !f.fly && !(f.scare > G.t) && dist2(f.x, f.z, P.x, P.z) < 30) { if (this.sees(f.x, f.y + 1.6, f.z, 28)) { spot = true; f.mad = Math.max(f.mad || 0, G.t + 5); } } else if (!hunt) f.mad = 0; }
      const alone = q.out.every(o => o.gone); q.far = d > 40 ? q.far + dt : 0; if (q.out.length && q.far > 1.5) { for (const o of q.out) this.fallen.delete(o.h); if (alone || c.hp <= 0) q.done = 1; q.out = []; if (hunt && !q.done) c.ai = 1; }
      if ((this.idle > (this.stars ? 12 : 2) || q.done || (q.stuck || 0) > 3) && d > 75) { c.off = true; c.ai = 0; this.away(c.id); this.cars.splice(this.cars.indexOf(q), 1); continue; }
      if (hunt && c.hp > 0 && !q.done) { loud = Math.max(loud, clamp(1.15 - d / 120)); const s = Math.sin(c.r), k = Math.cos(c.r), b = Math.floor(G.t * 5) % 2; for (const e of [-.42, .42]) { const on = (e > 0) === !!b, x = c.x + k * e - s * .1, z = c.z - s * e - k * .1; if (on) { const l = e > 0 ? [1, .12, .1] : [.15, .3, 1], n = .6 + this.night() * .8; this.glow().add(x, (c.y || 0) + 1.62, z, ...l.map(v => v * n), .9, 0); this.glow().add(x, (c.y || 0) + .05, z, ...l.map(v => v * this.night() * .7), 5, 1); } } } }
    if (hunt) for (const p of this.peds) if (!spot && p.a.kind === 'ped0' && p.a.g.visible && p.id >= 0 && p.id < COPS) { const u = p.a.g.position, f = this.fallen.get(p.id); if (f?.mad > G.t && this.sees(u.x, u.y + 1.6, u.z, 26)) spot = true; }
    this.siren(loud); this.lost = spot ? 0 : this.lost + dt * this.quiet(); const close = this.cars.some(q => !q.done && dist2(q.c.x, q.c.z, P.x, P.z) < 60); if (this.lost > (!this.stars ? 4 : close ? 14 : 26)) { const a = this.stars; this.heat = Math.max(0, this.heat - dt * (this.stars ? .11 : .2)); if (a && !this.stars) { this.heat = 0; this.fled(); this.toast('Полиция потеряла твой след'); this.snd.sfx('light'); } }
    // caught: knocked down beside an officer, or boxed in inside a car
    const by = hunt && (this.cars.some(q => q.out.some(o => { const f = this.fallen.get(o.h); return f && !o.gone && dist2(f.x, f.z, P.x, P.z) < 14; }) || q.c.hp > 0 && dist2(q.c.x, q.c.z, P.x, P.z) < 12) || this.peds.some(p => p.a.kind === 'ped0' && p.a.g.visible && dist2(p.a.g.position.x, p.a.g.position.z, P.x, P.z) < 12)); this.bust = P.down && by ? this.bust + dt : 0; if (this.bust > 2.6) this.jail('Тебя задержали');
    const v = P.car >= 0 ? list[P.car] : null; this.pull = hunt && v && Math.abs(v.v || 0) < 1.6 && this.cars.some(q => q.c.hp > 0 && dist2(q.c.x, q.c.z, v.x, v.z) < 7) ? this.pull + dt : 0; if (this.pull > 2.4) this.jail('Тебя вытащили из машины'); this.hud();
  }
  jail(t) { const n = 15 + this.stars * 15; this.clear(); this.arrest(t, n); }
  clear() { this.heat = this.lost = this.bust = this.pull = 0; for (const q of this.cars) { for (const o of q.out) this.fallen.delete(o.h); q.out = []; q.done = 1; q.c.ai = 2; } this.siren(0); this.hud(); }
  siren(v) { if (Math.abs(v - (this.sv || 0)) > .02 || !v && this.sv) { this.sv = v; this.snd.siren(v); } }
  hud() { const k = this.stars + (this.lost > 1.5 ? 'x' : ''); if (k === this.hk) return; this.hk = k; const e = this.el; e.hidden = !this.stars; e.textContent = '★'.repeat(this.stars) + '☆'.repeat(3 - this.stars); e.classList.toggle('lost', this.lost > 1.5); }
}
