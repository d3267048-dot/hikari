// Short films between the chapters: the place where the story goes next, faces close up, one good frame. Any key goes on.
import { clamp, lerp, smooth } from './util.js';
import { groundAt } from './world.js';
import { gesture } from './emote.js';

const D = 'demid', V = 'david';
// one shot: s seconds; at: a place of the story (or [x, z]); a, b: where the lens starts and ends, l: what it looks at (all from that place); f: angle of view; h: hour
// cast: [who, dx, dz, turn, {v: walks, act, em, mood, y}]; say: [who, words]; fx: lines, dark, flash; k: big signs on the screen
export const FILMS = {
  4: [{ s: 3.4, at: 'kenji', h: 9, a: [16, 9, 26], b: [6, 5.5, 17], l: [0, 1.4, 0], f: 44, say: [D, 'Старый город. Здесь даже воздух другой.'] },
    { s: 3, at: 'l1', h: 9, a: [2.6, 1.0, 7.5], b: [2.2, 1.1, 4.4], l: [0, 1.25, 0], f: 40, cast: [[D, .1, 1.4, 0, { v: 1.5 }], [V, 1.05, .9, 0, { v: 1.5 }]] },
    { s: 2.6, at: 'kenji', h: 9, rel: 1, a: [1.2, 1.5, 2.7], b: [.7, 1.52, 1.9], l: [0, 1.42, 0], f: 34, fx: 'lines', k: '匠', cast: [['kenji', 0, 0, .15]], say: ['kenji', 'Ещё двое. Посмотрим, на что годитесь.'] }],
  7: [{ s: 3.4, at: 'yuki', h: 9, a: [-4, 17, 44], b: [-1, 11, 31], l: [0, 3.4, -6], f: 46, say: [V, 'Сколько тут ворот? Я сбился на сотом.'] },
    { s: 2.6, at: 'yuki', h: 9, a: [2.6, .5, 6], b: [2.2, .7, 5.0], l: [.2, 1.0, 1.4], f: 38, cast: [[D, .8, 2.2, 3.1], [V, -.5, 2.6, 3.1]] },
    { s: 2.8, at: 'yuki', h: 9, rel: 1, a: [-1.2, 1.4, 2.6], b: [-.6, 1.42, 1.8], l: [0, 1.36, 0], f: 34, fx: 'lines', k: '狐', cast: [['yuki', 0, 0, -.15]], say: ['yuki', 'Лисы ждали вас. Не наступите им на хвост.'] }],
  11: [{ s: 3.2, at: 'rin', h: 9, a: [26, 12, 30], b: [15, 8, 22], l: [0, 1.5, 0], f: 46, say: [D, 'Ржавчина, туман и ни одной живой души.'] },
    { s: 3, at: 'oni', h: 20.6, a: [5, .6, 11], b: [4, .5, 8.5], l: [0, 2.6, 0], f: 48, fx: 'dark', k: '鬼', cast: [['sho', 0, 0, .3, { big: 1.36 }]] },
    { s: 2.6, at: 'rin', h: 9, rel: 1, a: [1.2, 1.45, 2.6], b: [.7, 1.48, 1.8], l: [0, 1.4, 0], f: 34, fx: 'lines', cast: [['rin', 0, 0, .15]], say: ['rin', 'Эй! Руки на виду. Это мой гараж.'] }],
  15: [{ s: 3.4, at: 'radio', h: 14, a: [-10, 14, 52], b: [-6, 8, 38], l: [0, 5, 0], f: 48, say: [V, 'Пустая школа. Прямо как в страшном кино.'] },
    { s: 2.4, at: 'radio', h: 14, a: [-1.6, 1.4, 16.6], b: [-1.3, 1.45, 15.6], l: [0, 1.42, 13], f: 32, fx: 'lines', cast: [[V, 0, 13, -.4, { mood: 'shock' }]], say: [V, 'Ты слышал? Там кто-то говорит!'] },
    { s: 2.8, at: 'radio', h: 14, a: [3.4, .5, 17], b: [3, .7, 15.4], l: [0, 1.1, 11.5], f: 40, k: '声', cast: [[D, .6, 11.6, .2, { v: 1.6 }], [V, -.6, 11, .2, { v: 1.6 }]] }],
  19: [{ s: 3.4, at: 'b5', h: 20.5, a: [30, 5, 44], b: [16, 9, 34], l: [0, 17, 0], f: 58, say: [D, 'Башня. Последний маяк там.'] },
    { s: 2.8, at: 'arena', h: 20.5, a: [-1.8, .4, 8.5], b: [-1.4, .5, 7.0], l: [0, 1.5, 0], f: 44, cast: [[D, -.6, 1, 0, { v: 1.8 }], [V, .7, .6, 0, { v: 1.8 }]] },
    { s: 2.4, at: 'arena', h: 20.5, a: [1.3, 1.45, 2.5], b: [.8, 1.46, 1.9], l: [.05, 1.42, 0], f: 30, fx: 'lines', k: '光', cast: [[D, 0, 0, .3, { mood: 'firm' }]], say: [D, 'Держись рядом. И не выходи из света.'] }],
  21: [{ s: 3, at: 'arena', h: 22, a: [0, 14, 30], b: [0, 7, 20], l: [0, 2.5, 0], f: 48, fx: 'dark', say: [V, 'Тихо. Слишком тихо.'] },
    { s: 3, at: 'arena', h: 22, a: [3, .3, 9], b: [2, .35, 7], l: [0, 3.0, 0], f: 52, fx: 'dark', k: '終', cast: [['boss', 0, 0, .2, { big: 1 }]] },
    { s: 2.2, at: 'arena', h: 22, a: [-1.3, 1.45, 4.5], b: [-.8, 1.46, 3.9], l: [0, 1.42, 2], f: 30, fx: 'lines', cast: [[D, 0, 2, -.3, { mood: 'firm' }]] },
    { s: 2.2, at: 'arena', h: 22, a: [1.3, 1.45, 4.5], b: [.8, 1.46, 3.9], l: [0, 1.42, 2], f: 30, fx: 'lines', cast: [[V, 0, 2, .3, { mood: 'firm' }]], say: [V, 'Ну что, вдвоём?'] }],
  24: [{ s: 3.6, at: 'start', h: 10, a: [4, 21, 5], b: [2, 13, 3], l: [0, 3, -18], f: 54, k: '雪', say: [D, 'Снег. Посреди весны.'] },
    { s: 2.6, at: 'start', h: 10, a: [1.4, 1.35, 3.2], b: [1.0, 1.4, 2.6], l: [.05, 1.4, .4], f: 32, cast: [[V, 0, .4, .35, { mood: 'shock' }]], say: [V, 'Мне это не нравится. Совсем.'] }],
  29: [{ s: 3.8, at: 'yukiG', h: 11, a: [14, 16, 44], b: [7, 9, 28], l: [0, 5, -26], f: 50, k: '雪影', say: ['sora', 'Вот мой дом. Все спят уже десять лет.'] },
    { s: 3, at: 'yukiG', h: 11, a: [2.6, .7, -2.5], b: [2.2, .8, -4.2], l: [0, 1.15, -8.5], f: 40, cast: [[D, .6, -9.6, 0, { v: 1.5 }], [V, -.6, -10, 0, { v: 1.5 }], ['sora', 0, -8.9, 0, { v: 1.5 }]] }],
  33: [{ s: 2.8, at: [-884, -600], h: 13, a: [2, 11, 30], b: [0, 8, 16], l: [0, 13, -62], f: 54, k: '封', say: ['hana', 'Три печати. Сломаете все, и замок откроется.'] },
    { s: 2.4, at: 'k2', h: 13, a: [-15, 9, 24], b: [-10, 7, 17], l: [2, 3, -12], f: 52 }, { s: 2.4, at: 'pray', h: 13, a: [2, 16, 40], b: [1, 11, 30], l: [0, 4, 0], f: 50 }],
  36: [{ s: 3, at: 'ykeep', h: 22, a: [0, 7, 23], b: [0, 4.6, 16], l: [0, 8, -20], f: 54, fx: 'dark', say: ['sora', 'Папа… Он там.'] },
    { s: 3, at: 'ykeep', h: 22, a: [3, .4, 8.4], b: [2.2, .4, 6.2], l: [0, 2.7, 0], f: 54, fx: 'dark', k: '冬', cast: [['snow', 0, 0, .2, { big: 1 }]] },
    { s: 2.4, at: 'ykeep', h: 22, a: [0, 1.0, 9.6], b: [0, 1.15, 8.6], l: [0, 1.35, 5.6], f: 36, fx: 'lines', cast: [[D, -.55, 5.6, .1, { mood: 'firm' }], [V, .55, 5.6, -.1, { mood: 'firm' }]], say: [D, 'Мы не дадим ему замёрзнуть одному.'] }],
};
export class Cuts {
  constructor(scene, X) { this.X = X; this.scene = scene; this.on = false; const e = this.el = X.EL('<i class="b"></i><i class="b lo"></i><div class="ln"></div><div class="dk"></div><strong></strong><p><b></b><span></span></p><button type="button">Пропустить</button>', ''); e.id = 'cine'; e.hidden = true; document.body.append(e); e.addEventListener('pointerdown', q => { q.preventDefault(); if (q.target.tagName === 'BUTTON') this.stop(); else this.skip(); }); }
  get busy() { return this.on; }
  can(q) { const { P, G } = this.X.who(); return !!FILMS[q] && (!window.__manual || window.__cuts) && G.on && !G.fight && !G.duel && !P.home && !this.X.gigs()?.busy && !G.tw?.on; }
  play(q, done) { if (this.on || !this.can(q)) return done?.(); this.on = true; this.L = FILMS[q]; this.i = -1; this.done = done; this.el.hidden = false; document.body.classList.add('cine'); this.X.off(); this.X.fade(); this.next(); }
  clean() { for (const a of this.cast || []) { this.scene.remove(a.a.g); a.a.dispose(); } this.cast = []; }
  next() {
    this.clean(); this.i++; const q = this.L[this.i], { X } = this, e = this.el; if (!q) return this.stop(); this.t = 0; this.q = q; const p = Array.isArray(q.at) ? { x: q.at[0], z: q.at[1], y: 0 } : X.POI[q.at], y = this.y = groundAt(p.x, p.z, (p.y || 0) + 1.6); this.o = p; this.hour = q.h; this.w = q.rel ? p.f || 0 : 0; const S = Math.sin(this.w), C = Math.cos(this.w); this.rot = (x, z) => [x * C + z * S, z * C - x * S];
    for (const [k, dx, dz, r, o = {}] of q.cast || []) { const a = new X.Actor(k); if (k === 'demid' || k === 'david') X.dress(a, k); if (o.mood) a.mood = o.mood; if (k === 'snow') { a.u.uIce.value = .72; a.hold('frost'); } if (o.big > 1) { a.scale *= o.big; a.g.scale.setScalar(a.scale); } if (k === 'sho') a.hold('magma'); this.scene.add(a.g); const [rx, rz] = this.rot(dx, dz); this.cast.push({ a, k, x: p.x + rx, z: p.z + rz, r: r + this.w, o }); }
    e.classList.toggle('lines', q.fx === 'lines'); e.classList.toggle('dark', q.fx === 'dark'); e.classList.remove('hit'); void e.offsetWidth; if (this.i) e.classList.add('hit'); const s = e.querySelector('strong'); s.textContent = q.k || ''; s.hidden = !q.k; const w = e.querySelector('p'); w.hidden = !q.say; if (q.say) { w.firstChild.textContent = X.NAME[q.say[0]]; w.firstChild.style.color = X.COLOR[q.say[0]]; w.lastChild.textContent = q.say[1]; const v = X.speak?.(q.say[0], q.say[1]); this.len = Math.max(q.s, 1 + q.say[1].length * .062, (v || 0) + .5); } else this.len = q.s; X.sfx(q.fx === 'lines' ? 'dash' : q.fx === 'dark' ? 'boom' : 'swing', .5);
  }
  skip() { if (this.t > .35) this.next(); }
  stop() { if (!this.on) return; this.on = false; this.clean(); this.el.hidden = true; this.hour = undefined; document.body.classList.remove('cine'); const { X } = this; X.force(null); X.hush?.(); X.fade(); X.lock(); const d = this.done; this.done = null; d?.(); }
  key(c) { if (!this.on) return false; if (['Escape', 'KeyX'].includes(c)) this.stop(); else if (['Space', 'Enter', 'KeyE'].includes(c)) this.skip(); return true; }
  ctl() { if (!this.on) return false; const { P } = this.X.who(); P.spd = 0; P.inv = 1; return true; }
  update(dt, dyn) {
    if (!this.on) return; const { X, q, o, y } = this, k = smooth(0, 1, clamp((this.t += dt) / this.len)); if (this.t >= this.len) return this.next(); const u = this.t / this.len, m = (a, b) => a.map((v, i) => lerp(v, b[i], lerp(u, k, .5))), c = m(q.a, q.b), [cx, cz] = this.rot(c[0], c[2]), [lx, lz] = this.rot(q.l[0], q.l[2]); X.force([[o.x + cx, y + c[1], o.z + cz], [o.x + lx, y + q.l[1], o.z + lz], q.f + (innerWidth < innerHeight ? 22 : 0)]);
    for (const b of this.cast) { const v = b.o.v || 0; b.x += Math.sin(b.r) * v * dt; b.z += Math.cos(b.r) * v * dt; const g = b.a.g; g.position.set(b.x, groundAt(b.x, b.z, y + 1), b.z); g.rotation.set(0, b.r, 0); b.a.animate(dt, { spd: v, act: b.o.act || '', p: clamp(u), em: b.o.em, feel: b.o.mood === 'firm' ? 'firm' : b.o.mood === 'shock' ? 'shock' : 'calm', talk: q.say?.[0] === b.k && u < .7, win: 0 }); dyn.add(b.x, g.position.y + .04, b.z, .5, 0, 0, .6 * b.a.scale, 5); }
  }
  reset() { if (this.on) { this.done = null; this.stop(); } }
}
