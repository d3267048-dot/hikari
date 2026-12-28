// Things to do in the city: chases and races over the roofs, street races, hot deliveries, the arena. One at a time; the friend runs the same one.
import * as THREE from 'three';
import { clamp, lerp, damp, dist2, angDiff, dampAng, rng } from './util.js';
import { ROUTES, STATION_RUN } from './routes.js';
import { P as PITCH } from './world.js';
import { SITES } from './places.js';

const at = i => (i - 4.5) * PITCH, LAPS = [[[5, 7], [7, 7], [7, 5], [5, 5], [5, 4], [3, 4], [3, 7], [5, 7]], [[7, 4], [9, 4], [9, 2], [7, 2], [5, 2], [5, 0], [8, 0], [8, 4], [7, 4]]];
const ICON = { thief: ['🦝', '#6a4a9a'], roof: ['🏃', '#2f8a7a'], drive: ['🏁', '#c2402f'], food: ['🍜', '#d9822b'], arena: ['⚔️', '#8a2f4a'] };
export const JOBS = [
  { k: 'thief', n: 'Погоня: вор с рынка', way: 0, pay: 45 }, { k: 'roof', n: 'Гонка: крыши над каналом', way: 1, pay: 30, gold: 20 }, { k: 'thief', n: 'Погоня: вор в капюшоне', way: 2, pay: 55 },
  { k: 'roof', n: 'Гонка: через железную дорогу', way: 3, pay: 25, gold: 18 }, { k: 'thief', n: 'Погоня: последний прыжок', way: 4, pay: 50 }, { k: 'roof', n: 'Гонка: лестница в небо', way: 5, pay: 25, gold: 13 },
  { k: 'drive', n: 'Гонка: кольцо Гаража 88', lap: 0, x: 48, z: 191, pay: 60 }, { k: 'drive', n: 'Гонка: восточный круг', lap: 1, x: 209, z: -49, pay: 70 },
  { k: 'food', n: 'Доставка: лапша Умэ', x: 13, z: -151, pay: 9 }, { k: 'food', n: 'Доставка: чай и лёд', x: -308, z: 47, pay: 9 }, { k: 'arena', n: 'Арена старого парка', x: -80, z: 232, pay: 40 },
  // Append only: saved records, rewards and network messages use numeric job IDs.
  { k: 'roof', n: 'Над часами вокзала', course: STATION_RUN, pay: 36, gold: 22 }
];
JOBS.forEach((j, i) => { j.id = i; const w = j.course || ROUTES[j.way]; if (w) [j.x, j.y, j.z] = w[0]; });
export const markJobs = () => { for (const j of JOBS) SITES.push({ n: j.n, x: j.x, z: j.z, ic: ICON[j.k][0], c: ICON[j.k][1], k: 'job', y: j.y }); };
const WAVES = [['kage', 'kage', 'kage'], ['runner', 'runner', 'kage', 'kage'], ['guard', 'kage', 'spit', 'kage'], ['mirror', 'runner', 'runner', 'spit'], ['brute', 'guard', 'kage', 'runner']];
const TAUNTS = ['Не догонишь!', 'Крыши — мой дом!', 'Отстань!', 'Ого, быстрый…'], leap = d => .34 + d * .085;

// moves along a way over the roofs; s = metres done
class Way {
  constructor(p) { this.p = p; this.l = [0]; for (let i = 1; i < p.length; i++) this.l.push(this.l[i - 1] + Math.max(.4, Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]))); this.len = this.l.at(-1); }
  at(s) { const { p, l } = this; let i = 1; while (i < p.length - 1 && l[i] < s) i++; const a = p[i - 1], b = p[i], t = clamp((s - l[i - 1]) / (l[i] - l[i - 1])), air = b[3] === 1; const d = Math.hypot(b[0] - a[0], b[2] - a[2]), h = air ? Math.max(.8, b[1] - a[1] + .7) : 0, arc = air ? h * 4 * t * (1 - t) * (b[1] > a[1] ? 1 - t * .35 : 1) : 0; return { x: lerp(a[0], b[0], t), z: lerp(a[2], b[2], t), y: (air && b[1] > a[1] ? lerp(a[1], b[1], Math.min(1, t * 1.5)) : air ? lerp(a[1], b[1], t * t) : lerp(a[1], b[1], t)) + arc, r: d > .05 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : null, air: air && t > .02 && t < .98, i }; }
}
export class Jobs {
  constructor(scene, X) {
    this.X = X; this.scene = scene; this.j = null; this.best = X.store.get('best') || {}; const col = new THREE.Color(1, .56, .06);
    const mk = (g, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, })); m.visible = false; m.renderOrder = 40; scene.add(m); return m; };
    this.ring = [mk(new THREE.TorusGeometry(1, .085, 8, 44), .96), mk(new THREE.TorusGeometry(1, .05, 6, 40), .5)]; const c = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); c.translate(0, .5, 0); this.beam = mk(c, .3); this.post = mk(c, .3); { const d = new THREE.Mesh(new THREE.CircleGeometry(.92, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .82, .3), transparent: true, opacity: .2, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); d.renderOrder = 39; this.ring[0].add(d); }
    this.el = X.EL('<b></b><span></span><button type="button">Бросить</button>'); this.el.id = 'job'; this.el.hidden = true; X.$('#hud').append(this.el); this.el.lastChild.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); this.end('Ты бросил дело'); };
    this.track = X.EL('', 'splits');
    this.split = document.createElement('small');
    this.track.hidden = this.split.hidden = true;
    this.el.append(this.track,this.split);
    this.mark = X.EL('<i></i><span></span>', 'pinm'); this.mark.style.setProperty('--c', '#ffb52e'); this.mark.hidden = true; X.$('#hud').append(this.mark); this.thief = null;
  }
  get busy() { return !!this.j; }
  // the job whose sign stands here
  near(P) { if (this.j || this.X.G.fight) return null; for (const j of JOBS) { const y = j.y ?? P.y; if (Math.abs(j.x - P.x) < 3 && Math.abs(j.z - P.z) < 3 && Math.abs(y - P.y) < 2) return j; } return null; }
  ask(j) { const b = this.best[j.id]; return j.n + (b ? `. Рекорд ${b.toFixed(1)} с` : ''); }
  start(id, far) { // far: the friend started it
    const { X } = this, { P, M, G } = X.who(), j = JOBS[id]; if (this.j || !j) return; if (j.k === 'arena' && !X.host()) return X.toast('Арену открывает тот, кто создал комнату'); if (far && dist2(P.x, P.z, j.x, j.z) > 45) { X.toast('Друг начал: ' + j.n); return; }
    if (!far) X.net.send({ t: 'job', id }); this.j = j; this.t = -3; this.i = 0; this.n = 0; this.cry = 0; this.said = 0; this.foe = null; this.mate = null; X.snd.sfx('gong', .5); X.chapter(j.n); const m = M?.ai && !M.down && dist2(M.x, M.z, P.x, P.z) < 30;
    if (j.way !== undefined) { this.way = new Way(ROUTES[j.way]); this.pts = this.way.p.filter((q, i, a) => i && (i === a.length - 1 || q[3] || i % 2 === 0)); this.s = 0; }
    if (j.k === 'thief') { this.s = Math.min(9, this.way.len * .15); this.thief = this.foe = new X.Actor('ped18'); this.scene.add(this.foe.g); this.act = ''; X.say([[P.kind, 'Эй! Сумку на место!'], ['radio', 'Вор: Сначала догони!']]); }
    if (j.course) this.pts = j.course.slice(1);
    if (j.k === 'roof') this.startPace(j);
    if (j.k === 'roof' && !j.course && m) { this.mate = M; this.ms = 0; X.say([['david', 'Кто последний, тот платит за рамен!'], ['demid', 'Готовь монеты.']].map(([w, s]) => [w === 'david' ? M.kind : P.kind, s])); }
    if (j.k === 'drive') this.grid(far);
    if (j.k === 'food') { const r = rng(G.day * 31 + id * 7 + (G.looted['job' + id] || 0)), L = X.SHOPS.filter(s => { const d = dist2(s.x, s.z, j.x, j.z); return d > 45 && d < 330 && Math.abs(s.x) < 360 && Math.abs(s.z) < 360; }); this.pts = []; let q = j; while (this.pts.length < 4 && L.length) { L.sort((a, b) => dist2(a.x, a.z, q.x, q.z) - dist2(b.x, b.z, q.x, q.z)); q = L.splice(Math.min(L.length - 1, r.int(0, 2)), 1)[0]; const f = [Math.sin(q.r || 0) * 1.6, Math.cos(q.r || 0) * 1.6]; this.pts.push([q.x + f[0], q.y, q.z + f[1], 0, q.n]); } this.left = this.time(j, this.pts[0]); X.say([['ume', 'Всё горячее! Неси, пока не остыло.']]); }
    if (j.k === 'arena') { this.wave = -1; this.rest = 3; X.say([['radio', 'Старый парк. Пять волн. Победитель забирает всё.']]); }
  }
  time(a, b) { return 14 + (Math.abs(a.x - b[0]) + Math.abs(a.z - b[2])) / 7.2; }
  grid(far) { // two cars on the line: yours and the rival's
    const { X } = this, { P } = X.who(), L = LAPS[this.j.lap], a = L[0], b = L[1], x = at(a[0]), z = at(a[1]), r = Math.atan2(at(b[0]) - x, at(b[1]) - z), s = Math.sin(r), c = Math.cos(r), F = X.cars; this.pts = L.slice(1).map(q => [at(q[0]), 0, at(q[1])]);
    const get = (side, kind, col) => { const half = F.guest ? 1 : 0, q = F.list.find(q => q.off && q.half === half) || F.list.filter(q => q.half === half && !q.drv && !q.ai && q !== this.car && dist2(q.x, q.z, P.x, P.z) > 60)[0]; if (!q) return null; F.fix(q); Object.assign(q, { off: false, kind, c: col, x: x + c * side + s * 8, z: z - s * side + c * 8, r, y: 0, gp: 0, gr: 0, vy: 0, air: 0, wet: 0, vx: 0, vz: 0, w: 0, v: 0, awake: 1, moved: 1, last: 1, used: 1, drv: null, tx: undefined, sm: 0, born: F.t }); F.settle(q, 0); return q; };
    this.car = null; this.car = get(far ? -5.4 : -1.8, 3, 1); if (!this.car) return this.end('Нет свободной машины. Попробуй позже'); X.seat(this.car); this.riv = far ? null : get(1.8, 3, 4); if (this.riv) { this.riv.ai = 1; this.ri = 0; this.rj = 0; this.rb = 0; } X.say([['rin', 'Правило одно: через все ворота. Поехали!']]);
  }
  end(msg, win) {
    const { X } = this, { G } = X.who(), j = this.j; if (!j) return; this.j = null; this.el.hidden = this.mark.hidden = true; for (const m of [...this.ring, this.beam]) m.visible = false; if (this.foe) { const a = this.foe; setTimeout(() => { this.scene.remove(a.g); a.dispose(); if (this.thief === a) this.thief = null; }, win ? 2600 : 0); this.foe = null; } if (this.riv) { this.riv.ai = 0; this.riv = null; } if (this.mate) { this.mate.way = 0; this.mate = null; }
    if (j.k === 'roof') this.clearPace();
    if (win) { const k = 'job' + j.id, again = G.looted[k] || 0, n = Math.max(4, Math.round(win / (1 + again * .8))); X.act({ a: 'pay', k, n, msg: msg + `: +${n} монет` }); X.skill.count('job', 1, 30); X.snd.sfx('quest'); X.cheer(); } else X.toast(msg, 3400);
  }
  // Cumulative splits belong to one complete best run, never a mix of attempts.
  startPace(j) {
    this.splits = [];
    const previous = this.X.store.get('roofSplits.' + j.id);
    this.reference = Array.isArray(previous) && previous.length === this.pts.length &&
      previous.every((v,i) => Number.isFinite(v) && v >= 0 && (!i || v >= previous[i-1])) &&
      previous.at(-1) === this.best[j.id] ? previous : null;
    this.el.classList.add('rooftop');
    this.X.$('#hud').classList.add('roofRace');
    this.track.hidden = false;
    this.track.replaceChildren(...this.pts.map(() => document.createElement('i')));
    this.split.hidden = false;
    this.split.textContent = '';
    this.showUntil = 0;
    this.split.dataset.pace = '';
    this.ring[1].material.color.setRGB(.15,.87,1);
  }
  passGate(t) {
    const value = +t.toFixed(1), i = this.splits.length;
    this.splits.push(value);
    this.track.children[i].classList.add('passed');
    if (this.reference) {
      const delta = Math.round((value - this.reference[i])*10)/10;
      this.split.dataset.pace = delta < 0 ? 'ahead' : delta > 0 ? 'behind' : '';
      this.split.textContent = delta === 0 ? 'В темпе рекорда' :
        (delta < 0 ? 'Быстрее на ' : 'Медленнее на ') + Math.abs(delta).toFixed(1) + ' с';
    } else this.split.textContent = 'Отметка ' + (i+1) + ' · ' + value.toFixed(1) + ' с';
    this.showUntil = t + 1.65;
    // The first descent starts close to the hoop. Teach the safe approach immediately.
    if (this.j.course && (this.i === 4 || this.i === 5)) {
      const [x,y,z] = this.pts[this.i];
      this.X.pop(x,y+2.45,z,this.split.textContent,'#fff6d3',.95);
      this.showUntil = t;
    }
  }
  faceRunner(p) {
    // Orient the front hoop along the incoming leg, including at right-angle turns.
    const prev = this.i ? this.pts[this.i-1] : [this.j.x,this.j.y,this.j.z];
    return [p[0]*2-prev[0],0,p[2]*2-prev[2]];
  }
  showPace(p,t,go) {
    const {P} = this.X.who(), height = p[1] - P.y;
    const last = this.i === this.pts.length-1;
    if (last) this.ring[0].material.color.setRGB(.23,1,.55);
    const title = !go ? 'Старт через ' + Math.max(1,Math.ceil(-this.t)) : last ? 'Финиш' : 'Кольцо ' + (this.i+1) + ' из ' + this.pts.length;
    this.hud(title,t.toFixed(1) + ' с  ·  золото ' + this.j.gold + ' с');
    if (!go || !this.splits.length || t >= this.showUntil) {
      if (this.split.dataset.pace) this.split.dataset.pace = '';
      const best = this.best[this.j.id];
      const label = !go ? (best ? 'Рекорд ' + best.toFixed(1) + ' с' : 'Пройди кольца по порядку')
        : this.j.course && (this.i === 5 || this.i === 6) && height < -1 ? '↓ Шагом по навесам'
        : this.j.course && this.i === 2 && height > 2 ? '↑ Беги прямо в стену'
        : height > 2 ? '↑ Выше на ' + Math.ceil(height) + ' м'
        : height < -4 ? '↓ Ниже на ' + Math.ceil(-height) + ' м'
        : last ? 'В зелёное кольцо!' : 'До кольца ' + Math.ceil(Math.hypot(P.x-p[0],P.z-p[2])) + ' м';
      if (this.split.textContent !== label) this.split.textContent = label;
    }
  }
  clearPace() {
    this.X.$('#hud').classList.remove('roofRace');
    this.el.classList.remove('rooftop');
    this.track.hidden = this.split.hidden = true;
    for (const ring of this.ring) ring.material.color.setRGB(1,.56,.06);
  }
  record(t) {
    const j = this.j, b = this.best[j.id], value = +t.toFixed(1);
    if (b && b <= value) return '';
    if (j.k === 'roof') this.X.store.set('roofSplits.' + j.id, this.splits);
    this.best[j.id] = value; this.X.store.set('best', this.best); return b ? '. Новый рекорд!' : ''; }
  hud(a, b) { if (this.el.hidden) this.el.hidden = false; const e = this.el; if (e.a !== a) e.firstChild.textContent = e.a = a; if (e.b !== b) e.children[1].textContent = e.b = b; }
  gate(m, p, nx, R, o) { m.visible = true; m.position.set(p[0], p[1] + R * (R > 3 ? .7 : 1.05), p[2]); m.rotation.set(0, nx ? Math.atan2(nx[0] - p[0], nx[2] - p[2]) : 0, 0); m.scale.setScalar(R * (1 + Math.sin(this.X.who().G.t * 5) * .03)); }
  update(dt) {
    const { X } = this, { P, M, G } = X.who(), j = this.j; { let b = null, bd = 26; if (!j && !G.fight) for (const q of JOBS) { const d = dist2(q.x, q.z, P.x, P.z); if (d < bd) { bd = d; b = q; } } this.post.visible = !!b; if (b) { b.y0 ??= b.y ?? X.groundAt(b.x, b.z, P.y + 1); this.post.position.set(b.x, b.y0, b.z); this.post.scale.set(.9, 2.6 + Math.sin(G.t * 3) * .2, .9); } }
    if (!j) return; const T0 = this.t; this.t += dt; if (P.down) return this.end(j.k === 'arena' ? 'Арена осталась за тенями' : 'Не вышло. Попробуй ещё раз'); if (P.home || dist2(P.x, P.z, j.x, j.z) > (j.k === 'food' || j.k === 'drive' ? 700 : 190)) return this.end('Ты ушёл слишком далеко');
    if (this.t < 0) { const k = Math.ceil(-this.t); if (Math.ceil(-T0) !== k && k < 4) { X.pop(P.x, P.y + 2.3, P.z, String(k), '#ffd03a', 1.6); X.snd.sfx('ui'); } if (this.car && j.k === 'drive') { for (const c of [this.car, this.riv]) if (c) c.vx = c.vz = c.v = 0; } } else if (T0 < 0) { X.pop(P.x, P.y + 2.3, P.z, 'Вперёд!', '#ff5a3a', 1.7); X.snd.sfx('gong', .4); }
    const t = Math.max(0, this.t), go = this.t > 0; let goal = null;
    if (j.k === 'thief') {
      const f = this.foe, q0 = this.way.at(this.s), d = dist2(q0.x, q0.z, P.x, P.z), left = this.way.len - this.s; let v = 0; if (go && left > .1) { v = d < 5 ? 7.7 : d < 11 ? 6.9 : d < 20 ? 5.7 : 3.6; if (this.s > this.way.len * .72) v *= .74; this.s = Math.min(this.way.len, this.s + v * dt); } const q = this.way.at(this.s); if (q.r !== null) f.g.rotation.y = dampAng(f.g.rotation.y, left > .1 ? q.r : Math.atan2(P.x - q.x, P.z - q.z), 10, dt); f.g.position.set(q.x, q.y, q.z); f.animate(dt, { spd: v, air: q.air, vy: q.air ? 1 : 0, act: left <= .1 ? 'terr' : '', p: 0, feel: left <= .1 ? 'shock' : 'firm' }); X.dyn().add(q.x, q.y + .04, q.z, .45, 0, 0, .5, 5);
      if (go && (this.cry -= dt) < 0 && d < 24) { this.cry = 4.5; X.pop(q.x, q.y + 2, q.z, TAUNTS[this.n++ % TAUNTS.length], '#fff6ea', .8); } if (left <= .1) this.over = (this.over || 0) + dt; else this.over = 0; if (this.over > 12 || d > 60) return this.end('Вор ушёл. В следующий раз повезёт');
      const near = [P, M && !M.ai ? M : null].some(b => b && dist2(b.x, b.z, q.x, q.z) < 1.5 && Math.abs(b.y - q.y) < 1.7); if (go && near) { f.animate(.3, { spd: 0, act: 'vict', p: .4, feel: 'hurt' }); X.hit(q.x, q.y + 1.1, q.z); if (!P.act) P.start('atk', .5); X.pop(q.x, q.y + 2, q.z, 'Сдаюсь, сдаюсь!', '#fff6ea', 1); return this.end(`Вор пойман за ${t.toFixed(0)} с`, j.pay); }
      goal = [q.x, q.y, q.z]; this.hud('Догони вора', `${Math.round(d)} м`);
    } else if (j.k === 'roof' || j.k === 'drive') {
      if (j.k === 'roof' && (P.car >= 0 || P.bike || P.rack)) return this.end('По крышам только пешком');
      const big = j.k === 'drive', R = big ? 6.5 : 1.35, p = this.pts[this.i], who = P.car >= 0 ? X.cars.list[P.car] : P; if (go && dist2(who.x, who.z, p[0], p[2]) < (big ? 9 : 1.7) && (big || P.y > p[1] - 2.2 && P.y < p[1] + (j.course ? 2.2 : 5))) { if (!big) this.passGate(t); this.i++; X.snd.sfx('coin'); X.ring(p[0], p[1] + .1, p[2]); if (!big) P.st = Math.min(100, P.st + 14); if (this.i >= this.pts.length) { const place = big ? this.riv && this.ri >= this.pts.length ? 2 : 1 : this.mate && this.ms >= this.way.len ? 2 : 1, rec = this.record(t); return big ? this.end(place === 1 ? `Первый! ${t.toFixed(1)} с${rec}` : `Второе место, ${t.toFixed(1)} с${rec}`, place === 1 ? j.pay : j.pay * .3) : this.end(`${t <= j.gold ? 'Золото' : t < j.gold * 1.5 ? 'Серебро' : 'Бронза'}: ${t.toFixed(1)} с${rec}`, j.pay * (t <= j.gold ? 1 : t < j.gold * 1.5 ? .65 : .35) * (place === 1 ? 1 : .8)); } }
      const c = this.pts[this.i], n = this.pts[this.i + 1];
      const direction = big ? n || (this.i ? c.map((v,i) => v*2-this.pts[this.i-1][i]) : [who.x,0,who.z]) : this.faceRunner(c);
      this.gate(this.ring[0], c, direction, R);
      if (n) {
        const next = (big && this.pts[this.i+2]) || [n[0]*2-c[0],0,n[2]*2-c[2]];
        this.gate(this.ring[1], n, next, R);
      } else this.ring[1].visible = false;
      goal = [c[0], c[1] + (big ? 4 : 1.4), c[2]];
      if (big && this.car.hp <= 0) return this.end('Машина разбита. Гонка окончена');
      if (big && P.car < 0 && go && (this.out = (this.out || 0) + dt) > 20) return this.end('Без машины гонку не выиграть'); if (big && P.car >= 0) this.out = 0; if (this.mate) { const m = this.mate; m.way = 1; if (go) this.ms = Math.min(this.way.len, this.ms + dt * (this.i / this.pts.length * this.way.len > this.ms ? 6.6 : 5.1)); const q = this.way.at(this.ms); m.x = damp(m.x, q.x, 14, dt); m.z = damp(m.z, q.z, 14, dt); m.y = q.y; if (q.r !== null) m.r = dampAng(m.r, q.r, 10, dt); m.air = q.air; m.spd = go && this.ms < this.way.len ? 7 : 0; if (this.ms >= this.way.len && !this.said) { this.said = 1; X.pop(m.x, m.y + 2, m.z, 'Я первый!', '#fff6ea', 1); } }
      if (this.riv) this.rival(dt, go); const pl = big ? this.riv && (this.ri > this.i || this.ri === this.i && this.riv && this.ri < this.pts.length && dist2(this.riv.x, this.riv.z, c[0], c[2]) < dist2(who.x, who.z, c[0], c[2])) ? 2 : 1 : 0; if (big) this.hud(`Ворота ${this.i} из ${this.pts.length}`, `${t.toFixed(1)} с, ты ${pl === 1 ? 'первый' : 'второй'}`);
      else this.showPace(c,t,go);
    } else if (j.k === 'food') {
      if (go) this.left -= dt; const p = this.pts[this.i]; if (this.left < 0) return this.end('Всё остыло. Клиент ушёл'); const v = P.car >= 0 ? Math.abs(X.cars.list[P.car].v || 0) : P.bike ? Math.abs(P.bike.v) : 0; if (dist2(P.x, P.z, p[0], p[2]) < (P.car >= 0 ? 5 : 2.8) && v < 4) { const tip = Math.round(clamp(this.left / 6, 0, 8)); this.n += j.pay + tip; this.i++; X.snd.sfx('coin'); X.pop(p[0], p[1] + 2, p[2], tip > 3 ? `Горячее! Чаевые +${tip}` : 'Спасибо!', '#ffd03a', 1.1); if (this.i >= this.pts.length) return this.end('Все заказы доставлены', this.n); this.left = this.left * .5 + this.time({ x: p[0], z: p[2] }, this.pts[this.i]); return; }
      this.beam.visible = true; this.beam.position.set(p[0], p[1] - .2, p[2]); this.beam.scale.set(1.5, 9, 1.5); goal = [p[0], p[1] + 2, p[2]]; this.hud(`Заказ ${this.i + 1} из ${this.pts.length}: ${p[4]}`, `Остынет через ${Math.ceil(this.left)} с`);
    } else { // the arena: five waves
      const live = X.foes().filter(e => e.st !== 'die').length; if (go && !live && (this.rest -= dt) < 0) { this.wave++; if (this.wave >= WAVES.length) return this.end('Арена твоя', j.pay * 2.5); this.rest = 3.5; X.chapter(`Волна ${this.wave + 1} из 5`); X.act({ a: 'wave', x: j.x, z: j.z, l: WAVES[this.wave] }); P.hp = Math.min(P.hp + 25, 200); } this.hud(`Волна ${Math.max(1, this.wave + 1)} из 5`, live ? `Осталось врагов: ${live}` : 'Приготовься');
    }
    const e = this.mark; if (goal) { const d = dist2(goal[0], goal[2], P.x, P.z), q = X.project(...goal); let x = q.f ? q.x : innerWidth - q.x, y = q.f ? q.y : innerHeight * .8; e.hidden = d < 3 && (j.k !== 'roof' || Math.abs(goal[1]-P.y) < 4); e.style.transform = `translate(${clamp(x, 50, innerWidth - 50)}px,${clamp(y, 90, innerHeight - 130)}px) translate(-50%,-100%)`; const s = Math.round(d) + ' м'; if (e.s !== s) e.lastChild.textContent = e.s = s; } else e.hidden = true;
  }
  rival(dt, go) { // drives gate to gate; a little faster when you lead, a little slower when you fall behind
    const c = this.riv, F = this.X.cars; if (!go || this.ri >= this.pts.length) { c.vx *= .9; c.vz *= .9; F.drive(c, dt, 0, 0, true, false); return; } if (c.hp <= 0) return; const p = this.pts[this.ri], d = dist2(c.x, c.z, p[0], p[2]); if (d < 10) { this.ri++; return; } const n = this.pts[this.ri + 1], cut = n ? Math.abs(angDiff(Math.atan2(p[0] - c.x, p[2] - c.z), Math.atan2(n[0] - p[0], n[2] - p[2]))) : 0, a = angDiff(c.r, Math.atan2(p[0] - c.x, p[2] - c.z)), v = Math.abs(c.v || 0), lead = this.ri - this.i, top = lead > 0 ? 19 : lead < 0 ? 31 : 25;
    let thr = v > top ? 0 : 1, br = false; if (d < 34 && cut > .5 && v > 11 + (d - 10) * .45) { thr = -.4; br = v > 17; } if (Math.abs(a) > .7 && v > 9) { thr = 0; br = true; } if (this.rb > 0) { this.rb -= dt; F.drive(c, dt, -1, -Math.sign(a) || 1, false, false); } else { this.rj = v < 1.2 ? this.rj + dt : 0; if (this.rj > 1.4) { this.rj = 0; this.rb = 1.2; } F.drive(c, dt, thr, clamp(a * 2.4, -1, 1), br, lead < 0 && Math.abs(a) < .2); } c.last = 1;
  }
}
