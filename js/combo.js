// Strings of blows with a held last one, a counter of hits, and the finishing scenes.
import { clamp, lerp, smooth, dist2, angDiff } from './util.js';

// how many quick blows before the held one: what comes out
export const MOVES = { 2: ['pierce', 'Пробивной удар', 'Удар, потом держи: рывок сквозь врагов'], 3: ['launch', 'Подброс', 'Два удара, потом держи: враг летит вверх. Бей его в воздухе'], 4: ['storm', 'Ураган', 'Три удара, потом держи: бьёт всех вокруг'] };
const RANK = [[35, 'Легенда Хикари', '#ff4f9a'], [20, 'Безумие!', '#ff5a3a'], [10, 'Круто!', '#ffb52e'], [5, 'Неплохо', '#8fe8ff']];
const io = smooth, NAMES = ['Удар восхода', 'Сто ударов', 'Один вздох'];
export class Combo {
  constructor(X) { this.X = X; this.n = 0; this.lt = -9; this.hits = 0; this.ht = -9; this.j = 0; this.f = null; this.last = 0; const e = this.el = X.EL('<b></b><span>ударов</span><em></em>'); e.id = 'combo'; e.hidden = true; X.$('#hud').append(e); }
  // ---------- strings ----------
  tap() { const { G } = this.X.who(); this.n = G.t - this.lt < 1.5 ? this.n + 1 : 1; if (this.n > 4) this.n = 1; this.lt = G.t; }
  held() { const { G } = this.X.who(), m = G.t - this.lt < 2.3 && MOVES[this.n]; this.n = 0; if (!m) return false; this.go(m[0], m[1]); return true; }
  aim(R) { const { P } = this.X.who(); let b = null, bd = R; for (const v of this.X.views.values()) if (v.st !== 'die' && v.st !== 'rise') { const d = dist2(v.x, v.z, P.x, P.z); if (d < bd) { bd = d; b = v; } } if (b) P.r = Math.atan2(b.x - P.x, b.z - P.z); return b && { b, d: bd }; }
  go(k, name) {
    const { X } = this, { P, G } = X.who(), q = this.aim(k === 'pierce' ? 9 : 5); P.mv = k; P.heavy = 0; P.fist = !P.armed; P.queue = false; P.armT = G.t; P.n = { pierce: 39, launch: 23, storm: 27 }[k]; P.start('atk', { pierce: .6, launch: .52, storm: .85 }[k]); const v = k === 'pierce' ? 34 : k === 'launch' ? q ? clamp((q.d - 1) * 9, 0, 22) : 6 : 5; P.px = Math.sin(P.r) * v; P.pz = Math.cos(P.r) * v; if (k === 'pierce') { P.inv = Math.max(P.inv, .4); X.ghost(P, .3); X.sfx('dash'); } X.sfx('swing'); X.pop(P.x, P.y + 2.2, P.z, name, '#8fe8ff', 1);
  }
  land() { // the moment the held blow lands
    const { X } = this, { P } = X.who(), k = P.mv; P.mv = 0; let n = 0; const s = Math.sin(P.r), c = Math.cos(P.r); for (const v of X.views.values()) { if (v.st === 'die' || v.st === 'rise') continue; const dx = v.x - P.x, dz = v.z - P.z, f = dx * s + dz * c, w = Math.abs(dx * c - dz * s), d = Math.hypot(dx, dz) - v.a.scale * .4; if (Math.abs(v.y - P.y) > 2.4 || (k === 'pierce' ? f < -4.2 || f > 2.6 || w > 1.7 : k === 'launch' ? d > 2.6 || f < -.3 : d > 4.3)) continue; n++; X.strike(v.id, { pierce: 1.7, launch: 1.2, storm: 1.9 }[k], P.x, P.z, k === 'launch' ? 9 : 11); if (k === 'launch') X.act({ a: 'lift', id: v.id, v: 9.4 }); }
    X.ring(P.x, P.y, P.z, k === 'storm' ? 4.6 : 2.6); X.dust(P.x, P.y, P.z, .7, 8); X.shake(n ? .34 : .14); if (n) { X.sfx('boom', .5); X.stop(.09); X.flash(); X.gain(4 * n); X.cry(P); } if (k === 'launch') { P.air = true; P.vy = n ? 8 : 4; P.dj = 0; this.j = 0; } if (!n) X.brawl(26); return n;
  }
  // blows in the air at an enemy who hangs there
  air() {
    const { X } = this, { P } = X.who(); if (this.j > 3) return false; let b = null, bd = 3.8; for (const v of X.views.values()) if (v.st === 'hurt' && v.y > X.floor(v.x, v.z, v.y) + .5) { const d = dist2(v.x, v.z, P.x, P.z); if (d < bd && Math.abs(v.y - P.y) < 3) { bd = d; b = v; } } if (!b) return false;
    P.r = Math.atan2(b.x - P.x, b.z - P.z); P.n = this.j % 3; P.mv = 0; P.jug = 1; P.heavy = 0; P.fist = !P.armed; P.queue = false; P.start('atk', .34); P.vy = 3.1; const k = clamp((bd - 1) * 9, -4, 16); P.px = Math.sin(P.r) * k; P.pz = Math.cos(P.r) * k; X.act({ a: 'lift', id: b.id, v: 3.6 }); X.sfx('swing'); this.j++; return true;
  }
  // ---------- counter ----------
  bonus() { return 1 + Math.min(.2, this.hits * .01); }
  hit(n = 1) { const { X } = this, { G } = X.who(); if (!G.fight && !G.duel) return; this.hits = G.t - this.ht < 3 ? this.hits + n : n; this.ht = G.t; if (this.hits < 3) return; const e = this.el, r = RANK.find(q => this.hits >= q[0]); e.hidden = false; e.firstChild.textContent = this.hits; e.children[2].textContent = r ? r[1] : ''; e.style.setProperty('--c', r ? r[2] : '#fff6ea'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); X.best(this.hits); }
  lose() { if (this.hits > 9) this.X.toast(`Серия прервана: ${this.hits}`, 1500); this.hits = 0; this.el.hidden = true; }
  // ---------- finishing scenes ----------
  weak() { const { P, G } = this.X.who(); if (!G.fight || this.f || P.air || P.down || P.act && P.act !== 'atk') return null; let b = null, bd = 3; for (const v of this.X.views.values()) { if (v.st === 'die' || v.st === 'rise' || !(v.hp > 0) || Math.abs(v.y - P.y) > 1.2) continue; const big = v.a.scale > 1.7 || v.boss; if (v.hp / v.max > (big ? .09 : .36)) continue; const d = dist2(v.x, v.z, P.x, P.z) - (big ? 1.4 : 0); if (d < bd) { bd = d; b = v; } } return b; }
  finish(v) {
    const { X } = this, { P } = X.who(); if (this.f || !v || v.st === 'die') return; const big = v.a.scale > 1.7, k = P.armed && !X.bow() ? 2 : this.last = 1 - this.last, a = Math.atan2(P.x - v.x, P.z - v.z), fr = s => X.ray(v.x, v.y + 1.2, v.z, Math.sin(a + s * 1.57), .12, Math.cos(a + s * 1.57), 6); this.f = { v, k, big, t: 0, ev: 0, a, side: fr(1) >= fr(-1) ? 1 : -1, x: v.x, y: X.floor(v.x, v.z, v.y + .6), z: v.z, P0: [P.x, P.z], lift: 0, L: [1.75, 1.8, 1.7][k] };
    P.mv = P.jug = P.heavy = 0; P.queue = false; P.act = ''; P.ch = 0; P.wall = P.wr = P.climb = null; P.px = P.pz = 0; X.act({ a: 'hold', id: v.id }); X.act({ a: 'slow', s: this.f.L + .2 }); X.pop(v.x, v.y + 2.6, v.z, NAMES[k], '#8fe8ff', 1.5); X.count();
  }
  get on() { return !!this.f; }
  update(dt) {
    { const { G } = this.X.who(); if (this.hits && G.t - this.ht > 3) { if (this.hits > 9) this.X.gain(8 + Math.min(20, this.hits)); this.hits = 0; this.el.hidden = true; } }
    const q = this.f; if (!q) return false; const { X } = this, { P } = X.who(), { v, side } = q, S = Math.sin(q.a), C = Math.cos(q.a), sx = C * side, sz = -S * side, W = q.big ? 1.9 : 1; q.t += dt; const t = q.t, at = (n, w, f) => { if (q.ev === n && t >= w) { q.ev++; f(); } }; P.inv = Math.max(P.inv, .5); P.spd = 0; P.vy = 0; { const { M } = X.who(); if (M?.ai && M.car < 0 && !M.down && dist2(M.x, M.z, q.x, q.z) < 3.4) { const e = Math.min(1, dt * 12), k = { x: lerp(M.x, q.x - sx * 3.5 - S, e), z: lerp(M.z, q.z - sz * 3.5 - C, e) }; X.collide(k, .34, M.y); M.x = k.x; M.z = k.z; } } // the friend steps out of the picture
    const put = (f, y, r, air) => { P.x = q.x + S * f; P.z = q.z + C * f; P.y = q.y + y; P.r = r ?? q.a + Math.PI; P.air = !!air; }, hit = (y, w, s = 1.1, k = .3) => { X.star(q.x + S * .3, q.y + y, q.z + C * .3, s); X.spark(q.x, q.y + y, q.z); X.sfx('hit'); X.shake(k); if (w) X.pop(q.x, q.y + y + .8, q.z, w, '#ff5a3a', 1.5); this.hit(); }, blow = (n, d) => { P.n = n; P.fist = !P.armed; P.start('atk', d); P.hit = true; X.sfx('swing'); }, u = io(0, .16, t), from = Math.hypot(q.P0[0] - q.x, q.P0[1] - q.z);
    if (q.k === 0) { // thrown up, met above, driven into the ground
      const hop = q.big ? 1.2 : 3.2, up = t < .46 ? 0 : t < 1.16 ? hop * (1 - (1 - clamp((t - .46) / .45)) ** 2) : hop * (1 - clamp((t - 1.16) / .13)); q.lift = up; const j = t < .62 ? 0 : t < 1.1 ? (hop + 1.2) * Math.sin(clamp((t - .62) / .4) * 1.5708) : (hop + 1.2) * (1 - clamp((t - 1.13) / .15)); put(lerp(from, t < .62 ? W : W * .7, u), j, undefined, j > .05); P.vy = t < 1.1 ? 4 : -9; at(0, .20, () => blow(23, .55)); at(1, .44, () => { hit(1.4, 'ХРЯСЬ!', 1.4, .4); X.ring(q.x, q.y, q.z, 2.6); X.dust(q.x, q.y, q.z, .7, 8); X.stop(.09); }); at(2, .64, () => X.sfx('jump')); at(3, .98, () => blow(15, .5)); at(4, 1.17, () => hit(hop, '', 1.6)); at(5, 1.29, () => this.boom(q, 'ДДУУМ!'));
      this.cam(q, t < .5 ? [S * 1.5 + sx * 2.1, .95, C * 1.5 + sz * 2.1] : t < 1.17 ? [S * 2.6 + sx * 1.7, .5, C * 2.6 + sz * 1.7] : [S * 3.4 + sx * 2.6, 1.2, C * 3.4 + sz * 2.6], t < .5 ? 1.35 : t < 1.17 ? up * .7 + 1 : .8, t < .5 ? 42 : 60);
    } else if (q.k === 1) { // a rain of blows, then the last one
      put(lerp(from, W * .92, u), 0); const K = [.18, .32, .45, .57, .68, .78, .87, .96]; K.forEach((w, i) => at(i, w, () => { blow(i % 3, .26); setTimeout(() => { if (this.f === q) hit([1.5, 1.15, 1.35][i % 3], i % 3 === 2 ? ['БАЦ!', 'БАМ!', 'ТРАХ!'][i / 3 | 0] : '', .85, .16); }, 55); })); at(8, 1.12, () => blow(43, .62)); at(9, 1.36, () => { this.boom(q, 'ХРЯСЬ!'); });
      const shk = t < 1.1 ? Math.sin(t * 70) * .05 : 0; q.dx = shk; this.cam(q, t < 1.08 ? [S * (1.5 - t * .3) + sx * 2.0, 1.25, C * (1.5 - t * .3) + sz * 2.0] : [S * 1.0 + sx * 3.1, .7, C * 1.0 + sz * 3.1], 1.3, t < 1.08 ? 44 : 54);
    } else { // one cut on the way past; he falls when the blade goes home
      const g = clamp((t - .42) / .10), f = lerp(lerp(from, 3, io(0, .3, t)), -2.9, g * g * (3 - 2 * g)); put(f, 0, q.a + Math.PI); at(0, .02, () => { P.start('draw', .45); X.sfx('blade', .6); }); at(1, .40, () => { blow(1, .5); X.sfx('dash'); X.ghost(P, .4); }); at(2, .49, () => { hit(1.2, '', 1.7, .2); X.sfx('blade'); X.flash(); X.stop(.12); }); at(3, .92, () => P.start('sheath', .5)); at(4, 1.3, () => this.boom(q, 'РАЗ!'));
      this.cam(q, t < .42 ? [S * 4.1 + sx * .9, 1.15, C * 4.1 + sz * .9] : [-S * 4.6 + sx * 1.0, .95, -C * 4.6 + sz * 1.0], 1.15, t < .42 ? 44 : 40);
    }
    if (t >= q.L) { P.air = false; P.y = X.floor(P.x, P.z, q.y + .8); P.act = ''; const k = { x: P.x, z: P.z }; X.collide(k, .36, P.y); P.x = k.x; P.z = k.z; X.force(null); this.f = null; return false; } return true;
  }
  boom(q, w) { const { X } = this, { P } = X.who(); q.done = 1; X.cry(P, 1); X.ring(q.x, q.y, q.z, 4.4); X.dust(q.x, q.y, q.z, 1, 14); X.crack(q.x, q.y, q.z, 3); X.sfx('boom'); X.shake(.6); X.flash(); X.pop(q.x, q.y + 1.8, q.z, w, '#ffd03a', 1.9); X.star(q.x, q.y + .8, q.z, 1.8); X.stop(.08); for (const v of X.views.values()) if (v.st !== 'die' && v.st !== 'rise' && dist2(v.x, v.z, q.x, q.z) < (v === q.v ? 99 : 3.6)) X.strike(v.id, v === q.v ? 60 : 1.5, q.x + Math.sin(q.a), q.z + Math.cos(q.a), 12); X.gain(16); P.hp = Math.min(X.hp(), P.hp + 12); }
  pose() { const q = this.f; if (!q || q.done) return; const g = q.v.a.g; g.position.set(q.x + (q.dx || 0), q.y + q.lift, q.z + (q.dx || 0)); g.rotation.order = 'YXZ'; g.rotation.y = q.a; g.rotation.x = q.k === 0 && !q.big ? -clamp(q.lift / 2.4) * 1.2 : 0; }
  cam(q, o, ly, f) { const { X } = this, tx = q.x, ty = q.y + ly * (q.big ? 1.3 : 1), tz = q.z, K = q.big ? 1.7 : Math.max(1, q.v.a.scale * .95), dx = o[0] * K, dy = q.y + o[1] * K - ty, dz = o[2] * K, l = Math.hypot(dx, dy, dz), m = Math.max(1.2, Math.min(l, X.ray(tx, q.y + 1.3, tz, dx / l, Math.max(0, dy / l), dz / l, l + .3) - .3)) / l; X.force([[tx + dx * m, Math.max(q.y + .3, ty + dy * m), tz + dz * m], [tx, ty, tz], f]); }
}
