// The first minutes: the partner shows the moves one by one, on a small card, while the game goes on.
import { dist2 } from './util.js';

// id, title, keys, touch, pad, lit button, what the partner says; new: also for those who have played before
const L = [
  { k: 'walk', t: 'Осмотрись', pc: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> идти, мышь смотреть', tc: 'Левый круг: идти. Веди пальцем справа: смотреть', pad: 'Левый стик: идти. Правый: смотреть', b: '#stick', s: 'Разомнёмся? Пройдись немного.', need: 7 },
  { k: 'run', t: 'Беги', pc: 'Держи <kbd>Shift</kbd> и беги', tc: 'Тяни круг до самого края', pad: 'Держи <kbd>RT</kbd> и беги', b: '#stick', s: 'Быстрее! Догоняй.', need: 11 },
  { k: 'jump', t: 'Двойной прыжок', pc: '<kbd>Пробел</kbd>, и в воздухе ещё раз <kbd>Пробел</kbd>', tc: '«Прыжок», и в воздухе ещё раз «Прыжок»', pad: '<kbd>A</kbd>, и в воздухе ещё раз <kbd>A</kbd>', b: '#tJ', s: 'Здесь воздух держит. Прыгни дважды.', need: 1 },
  { k: 'roll', t: 'Кувырок', pc: 'Правая кнопка мыши или <kbd>C</kbd>', tc: 'Кнопка «Кувырок»', pad: 'Кнопка <kbd>B</kbd>', b: '#tR', s: 'В кувырке тебя не достать.', need: 1 },
  { k: 'wall', t: 'По стене', pc: 'Беги прямо в стену дома, потом держи <kbd>W</kbd>', tc: 'Беги прямо в стену дома и держи круг вверх', pad: 'Беги прямо в стену дома и держи стик вперёд', b: '#stick', s: 'Стены тут тоже дорога. Лезь!', need: 1.1 },
  { k: 'hook', n: 1, t: 'Крюк', pc: 'Посмотри на край крыши и нажми <kbd>Z</kbd>', tc: 'Поверни камеру на край крыши и нажми «Крюк»', pad: 'Посмотри на край крыши и нажми <kbd>LB</kbd>', b: '#tH', s: 'Видишь значок на крыше? Кидай туда крюк.', need: 1 },
  { k: 'hit', t: 'Удары', pc: 'Левая кнопка мыши четыре раза подряд', tc: '«Удар» четыре раза подряд', pad: '<kbd>X</kbd> четыре раза подряд', b: '#tA', s: 'Теперь кулаки. Бей по воздуху.', need: 4 },
  { k: 'str', n: 1, t: 'Приём', pc: 'Левая кнопка: удар, удар и сразу держи', tc: '«Удар», «Удар» и сразу держи', pad: '<kbd>X</kbd>, <kbd>X</kbd> и сразу держи', b: '#tA', s: 'Последний удар придержи. Увидишь.', need: 1 },
  { k: 'bag', t: 'Рюкзак', pc: 'Открой рюкзак: <kbd>Tab</kbd>. Карта: <kbd>M</kbd>', tc: 'Нажми «Рюкзак» вверху', pad: 'Нажми на правый стик', b: '#tI', s: 'Проверь, что у нас с собой.', need: 1 },
];
export class Tutor {
  constructor(X) {
    this.X = X; this.i = -1; this.v = 0; this.wait = 0; this.was = {}; const e = this.el = X.EL('<img alt=""><div><b></b><p></p><small></small><i><u></u></i></div><button type="button">Пропустить</button>'); e.id = 'tut'; e.hidden = true; X.$('#hud').append(e);
    e.querySelector('button').addEventListener('pointerdown', q => { q.preventDefault(); q.stopPropagation(); this.end(); }); this.btn = null;
  }
  get on() { return this.i >= 0; }
  // begins for whoever has not been through it on this device
  start() { const { X } = this, { G } = X.who(), d = X.store.get('tut'); this.i = -1; this.el.hidden = true; this.light(null); if (d === 'ok' || window.__manual && !window.__tut) return; this.l = L.filter(l => G.q < 3 || l.n); if (typeof d === 'string') { const j = this.l.findIndex(l => l.k === d); if (j > 0) this.l = this.l.slice(j); } this.wait = 1.2; this.go(0); }
  light(id) { if (this.btn) document.querySelector(this.btn)?.classList.remove('lit'); this.btn = id; if (id) document.querySelector(id)?.classList.add('lit'); }
  go(i) { const { X } = this, l = this.l[i]; if (!l) return this.end(true); this.i = i; this.v = 0; this.was = {}; this.ok = 0; X.store.set('tut', l.k); this.word(); }
  word() { const { X } = this, l = this.l[this.i], pad = document.body.classList.contains('pad'), e = this.el, { M } = X.who(); this.pad = pad; e.querySelector('img').src = X.face(M?.kind || 'david'); e.querySelector('b').textContent = `${l.t}  ${this.i + 1}/${this.l.length}`; e.querySelector('p').innerHTML = pad ? l.pad : X.touch ? l.tc : l.pc; e.querySelector('small').textContent = l.s; this.light(X.touch && !pad ? l.b : null); }
  end(all) { const { X } = this; if (this.i < 0) return; this.i = -1; this.el.hidden = true; this.light(null); X.store.set('tut', 'ok'); X.toast(all ? 'Всё, ты готов. Остальное есть в паузе, «Управление»' : 'Обучение пропущено. Кнопки есть в паузе, «Управление»', 3600); if (all) X.sfx('quest'); }
  // how far he has got with the lesson in hand
  see(l, P, dt) {
    const w = this.was, act = P.act, fresh = act === 'atk' && (w.act !== 'atk' || P.p < w.p - .05); let v = this.v;
    if (l.k === 'walk' || l.k === 'run') { if (w.x !== undefined) { const d = dist2(P.x, P.z, w.x, w.z); if (d < 1 && (l.k === 'walk' || P.spd > 7.4)) v += d; } }
    else if (l.k === 'jump') { if (P.air && P.dj) v = 1; } else if (l.k === 'roll') { if (act === 'roll' || act === 'flip') v = 1; } else if (l.k === 'wall') { if (P.wall || P.wr) v += dt; }
    else if (l.k === 'hook') { if (w.hk && !this.X.hooked()) v = 1; } else if (l.k === 'hit') { if (fresh) v++; } else if (l.k === 'str') { if (P.mv) v = 1; } else if (l.k === 'bag') { if (!this.X.$('#bag').hidden) v = 1; }
    this.was = { act, p: P.p, x: P.x, z: P.z, hk: this.X.hooked() }; return v;
  }
  update(dt) {
    if (this.i < 0) return; const { X } = this, { P, G } = X.who(), l = this.l[this.i]; if (this.v < l.need) this.v = Math.min(l.need, this.see(l, P, dt)); const off = X.quiet() && l.k !== 'bag' || G.fight || G.duel || P.home || P.car >= 0 || P.down; if (this.wait > 0 && !off) this.wait -= dt;
    const hide = !!off || this.wait > 0; if (this.el.hidden !== hide) this.el.hidden = hide; if (hide) return; if (this.pad !== document.body.classList.contains('pad')) this.word(); this.el.querySelector('u').style.transform = `scaleX(${this.v / l.need})`;
    if (this.v >= l.need && !this.ok) { this.ok = .9; this.el.classList.add('ok'); X.sfx('light'); } if (this.ok && (this.ok -= dt) <= 0) { this.el.classList.remove('ok'); this.go(this.i + 1); }
  }
}
