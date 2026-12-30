// Your own gang: men hired for a yard that was taken, their share every day, and the rivals who want the yard back.
import { dist2, damp, dampAng, angDiff } from './util.js';
import { TURF } from './places.js';
import { collide, groundAt } from './world.js';

const PRICE = 40, NAMES = ['у лапшичной', 'в Заречье', 'у порта', 'в Старом городе', 'у школы', 'на холме', 'у вокзала'], HI = ['Босс!', 'Двор чист, босс.', 'Всё спокойно.', 'Рады видеть!'];
export class Crew {
  constructor(scene, X) { this.X = X; this.scene = scene; this.m = []; this.t = 260; this.call = 0; }
  get own() { return this.X.who().G.more?.crew || {}; }
  holds(g) { return (this.own[g] || 0) > 0; }
  total() { return Object.values(this.own).reduce((a, b) => a + b, 0); }
  near(add) { const { X } = this, { P, G } = X.who(); if (G.fight) return; TURF.forEach((s, g) => { if (dist2(s.x, s.z, P.x, P.z) > 3.4 || Math.abs(P.y - s.y) > 2) return; const n = this.own[g] || 0; if (!n && (G.turf?.[g] || 0) < G.day) return; if (n < 3) add(1.2, `Нанять бойца: ${PRICE} монет (${n} из 3)`, () => G.coins < PRICE ? X.toast('Не хватает монет') : X.act({ a: 'crew', g }), .6); }); }
  act(m, who, back) { if (m.a !== 'crew') return; const { X } = this, { G } = X.who(), d = X.more.d, n = this.own[m.g] || 0; if (n > 2 || G.coins < PRICE || !TURF[m.g]) return true; G.coins -= PRICE; d.crew = { ...this.own, [m.g]: n + 1 }; back({ s: 'light', msg: n ? `Во дворе ${n + 1} бойца` : 'Первый боец твой. Двор больше не уйдёт сам' }); return true; }
  // a new day: every man brings his share
  day() { const n = this.total() * 6; if (n) { const { G } = this.X.who(); G.coins += n; this.X.toast(`Твоя банда принесла ${n} монет`, 3600); } }
  get raid() { return this.X.who().G.more?.raid || null; }
  summon() { const { X } = this, { G, P } = X.who(); if (!this.total()) return X.toast('Банды пока нет. Разгони чужую и найми бойцов в её дворе', 4200); if (this.call > 0) return X.toast('Бойцы уже с тобой', 1600); if (this.rest > G.t) return X.toast(`Бойцы отдыхают ещё ${Math.ceil((this.rest - G.t) / 60)} мин`, 2200); this.call = 150; this.rest = G.t + 420; X.toast('Двое бойцов идут с тобой на две с половиной минуты', 3400); X.sfx('gong', .4); this.fl = true; }
  body(i) { return this.m[i] ??= (() => { const a = new this.X.Actor('ped' + (18 + i % 3)); this.scene.add(a.g); return { a, x: 0, y: 0, z: 0, r: 0, act: '', p: 0, dur: 1, n: 0, cd: Math.random(), spd: 0, key: '' }; })(); }
  foes() { const { X } = this; return [...X.views.values()].filter(v => v.st !== 'die' && v.st !== 'rise'); }
  update(dt, dyn) {
    const { X } = this, { P, M, G } = X.who(); let n = 0; const seen = new Set(), man = (i, key, x, z, y, r, follow) => { const b = this.body(i); seen.add(i); if (b.key !== key) { Object.assign(b, { key, x, z, y, r, act: '' }); } this.step(b, i, x, z, r, follow, dt, dyn); };
    if (this.call > 0) { this.call -= dt; if (this.call <= 0) { X.toast('Бойцы вернулись во двор', 2600); for (const b of this.m.slice(0, 2)) if (b?.key === 'f') X.dust(b.x, b.y, b.z, .8, 10); } else if (!P.home && P.car < 0 && P.y < 150) for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, x = P.x - Math.sin(P.r) * 2.2 + Math.cos(P.r) * s * 1.6, z = P.z - Math.cos(P.r) * 2.2 - Math.sin(P.r) * s * 1.6; man(i, 'f', x, z, P.y, P.r, 1); } }
    TURF.forEach((s, g) => { const k = this.own[g] || 0; if (!k || dist2(s.x, s.z, P.x, P.z) > 55) return; for (let i = 0; i < k; i++) { const a = s.r + [-.9, 0, .9][i], R = [1.6, .8, 1.6][i]; man(2 + i, 'y' + g, s.x + Math.sin(a) * R, s.z + Math.cos(a) * R, s.y, s.r + [.4, 0, -.4][i], 0); } if (dist2(s.x, s.z, P.x, P.z) < 5 && !(this.hi > G.t) && !this.raid) { this.hi = G.t + 40; const b = this.m[2]; if (b) X.pop(b.x, b.y + 2.1, b.z, HI[Math.random() * HI.length | 0], '#ffd9a0', .85); } });
    this.m.forEach((b, i) => { if (b && !seen.has(i)) { b.a.g.visible = false; b.key = ''; } }); this.attack(dt, dyn);
  }
  step(b, i, hx, hz, hr, follow, dt, dyn) {
    const { X } = this, { P, G } = X.who(); let t = null, bd = follow ? 13 : 15; for (const v of this.foes()) { const d = dist2(v.x, v.z, b.x, b.z); if (d < bd && Math.abs(v.y - b.y) < 3) { bd = d; t = v; } } let v = 0; b.cd -= dt; if (dist2(b.x, b.z, P.x, P.z) > 40 && follow || Math.abs(b.y - P.y) > 4 && follow) { b.x = hx; b.z = hz; b.y = P.y; }
    if (b.act) { b.p += dt / b.dur; if (b.act === 'atk' && !b.hit && b.p > .42) { b.hit = 1; if (t && bd < 2.6) { X.act({ a: 'hit', p: 1, id: t.id, d: 13 + G.q * .6, x: b.x, z: b.z, k: 2 }); X.star(t.x, t.y + 1.1, t.z, .7); X.sfx('hit', .5); } } if (b.p >= 1) b.act = ''; } const tx = t ? t.x : hx, tz = t ? t.z : hz, d = dist2(tx, tz, b.x, b.z), stop = t ? 1.5 : follow ? .8 : .25;
    if (!b.act) { if (d > stop) { v = Math.min(t ? 6.6 : 7.6, Math.max(1.6, d * 2.2)); const a = Math.atan2(tx - b.x, tz - b.z); b.r = dampAng(b.r, a, 9, dt); const p = { x: b.x + Math.sin(b.r) * v * dt, z: b.z + Math.cos(b.r) * v * dt }; collide(p, .33, b.y); b.x = p.x; b.z = p.z; } else if (t) { b.r = dampAng(b.r, Math.atan2(tx - b.x, tz - b.z), 10, dt); if (b.cd < 0) { b.cd = .9 + Math.random() * .6; b.act = 'atk'; b.p = 0; b.hit = 0; b.dur = .62; b.n = 1 + Math.random() * 5 | 0; } } else b.r = dampAng(b.r, dist2(P.x, P.z, b.x, b.z) < 5 ? Math.atan2(P.x - b.x, P.z - b.z) : hr, 4, dt); }
    b.y = damp(b.y, groundAt(b.x, b.z, b.y + .5), 14, dt); b.spd = damp(b.spd, v, 10, dt); const g = b.a.g; g.visible = true; g.position.set(b.x, b.y, b.z); g.rotation.set(0, b.r, 0); b.a.detail(dist2(b.x, b.z, P.x, P.z)); b.a.animate(dt, { spd: b.spd, act: b.act, p: b.p, n: b.n, rdy: t ? 1 : 0, feel: t ? 'firm' : 'calm' }); dyn.add(b.x, b.y + .04, b.z, .45, 0, 0, .5, 5); dyn.add(b.x, b.y + 2.15 * (b.a.scale || 1), b.z, .3, 1, .45, .06, 3);
  }
  // ---------- the rivals ----------
  attack(dt, dyn) {
    const { X } = this, { P, M, G } = X.who(), d = X.more.d, r = d.raid, L = Object.keys(this.own).filter(g => this.own[g] > 0); if (r) { const s = TURF[r.g]; this.sign(s, r); }
    if (!X.host()) { if (!r) this.sign(null); return; } if (!r) { this.sign(null); if (!L.length || G.fight || G.duel || G.tw?.on || X.gigs()?.busy || P.home || G.q < 4 || ['def', 'boss', 'kill', 'night'].includes(X.step().k)) return; if ((this.t -= dt) > 0) return; this.t = 420 + Math.random() * 240; const g = +L[Math.random() * L.length | 0]; d.raid = { g, t: 110, w: 0 }; X.sync(); this.note(`Чужая банда идёт на твой двор ${NAMES[g]}. Успей за 110 секунд!`); X.net.send({ t: 'toast', s: 'Чужая банда идёт на ваш двор!' }); return; }
    const s = TURF[r.g], here = [P, M && !M.ai ? M : null].some(f => f && dist2(f.x, f.z, s.x, s.z) < 20 && f.y < 60); if (!r.w) { r.t -= dt; if (here) { r.w = 1; this.wave(s, 4 + Math.min(3, this.total() / 3 | 0)); X.sync(); this.note('Они уже здесь! Защити двор'); } else if (r.t <= 0) { const n = this.own[r.g] - 1; d.crew = { ...this.own, [r.g]: n }; d.raid = null; X.sync(); this.note(n > 0 ? 'Двор отбили, но один боец ушёл' : 'Двор потерян. Его снова держит чужая банда'); if (n < 1 && G.turf) G.turf[r.g] = 0; } return; }
    const live = G.en.some(e => e.th && e.st !== 'die'); if (live) return; if (r.w === 1) { r.w = 2; this.wave(s, 3 + Math.min(4, this.total() / 2 | 0), 1); X.sync(); return; } d.raid = null; const n = 45 + this.total() * 5; G.coins += n; X.sync(); X.chapter('Двор отстояли'); this.note(`Награда: ${n} монет`); X.skill.count('raid', 1, 35);
  }
  wave(s, n, boss) { const { X } = this, { G } = X.who(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + G.t, e = X.spawn(boss && !i ? 'thugB' : i % 5 === 3 ? 'thugB' : i % 3 === 1 ? 'thugK' : 'thug', s.x + Math.sin(a) * 9, s.z + Math.cos(a) * 9, boss && !i ? { n: 'Главарь чужой банды', hp: 420 } : {}); e.day = 1; e.th = 1; } }
  note(t) { this.X.toast(t, 4600); this.X.sfx('radio'); }
  sign(s, r) { const { X } = this; this.el ??= (() => { const e = X.EL('<i></i><span></span>', 'pinm'); e.style.setProperty('--c', '#ff5a3a'); e.hidden = true; X.$('#hud').append(e); return e; })(); const e = this.el; if (!s) { e.hidden = true; return; } const { P } = X.who(), d = dist2(s.x, s.z, P.x, P.z), q = X.project(s.x, s.y + 3, s.z), x = q.f ? q.x : innerWidth - q.x, y = q.f ? q.y : innerHeight * .8; e.hidden = d < 6 || P.home; e.style.transform = `translate(${Math.max(50, Math.min(innerWidth - 50, x))}px,${Math.max(X.touch ? 212 : 120, Math.min(innerHeight - 130, y))}px) translate(-50%,-100%)`; const t = `${Math.round(d)} м${r.w ? '' : `, ${Math.ceil(r.t)} с`}`; if (e.s !== t) e.lastChild.textContent = e.s = t; }
  reset() { this.call = 0; this.rest = 0; this.t = 260; this.sign(null); }
}
