// The way into the game: the last train, the empty car, the city from above, the name.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp } from './util.js';
import { U, V3, setTime, quality } from './gfx.js';
import { Actor } from './chars.js';
import { painted } from './props.js';

const Y = -70, FL = [ // from, to, look from, look to, hour, seconds
  { a: [248, 21.5, -461.5], b: [312, 14.8, -460], l: [330, 15, -459], m: [450, 9, -470], h: 18.45, s: 5 },
  { a: [-60, 40, 120], b: [60, 30, 92], l: [0, 24, 10], m: [0, 30, 0], h: 21.2, s: 4.6 },
  { a: [15, 14, -141], b: [3, 3.4, -145], l: [0, 6, -168], m: [0, 8.6, -168], h: 16.4, s: 5.4 }];
export class Intro {
  constructor(scene, X, done) {
    this.X = X; this.scene = scene; this.done = done; this.t = 0; this.i = 0; this.on = true; this.p = V3(); this.l = V3(); this.e = document.querySelector('#intro'); this.e.hidden = false; this.g = new THREE.Group(); scene.add(this.g); this.g.position.y = Y;
    this.car = new THREE.InstancedMesh(X.geo.wagonIn, X.mat, 1); this.car.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, Y, 0)); this.car.setColorAt(0, new THREE.Color(1, 1, 1)); this.car.frustumCulled = false; scene.add(this.car);
    this.tube = new THREE.Mesh(new THREE.BoxGeometry(46, 5.4, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(.018, .014, .03), side: THREE.BackSide, toneMapped: false })); this.tube.position.set(0, Y + 1.6, 0); this.tube.frustumCulled = false; this.tube.renderOrder = -20; scene.add(this.tube);
    const seat = (k, x, s, o = {}) => { const a = new Actor(k); a.g.position.set(x, Y + (o.st ? 0 : .06), s * (o.st ? .5 : 1.02)); a.g.rotation.y = o.st ? s * 1.4 : s > 0 ? Math.PI : 0; a.o2 = o; scene.add(a.g); return a; };
    this.d = seat('demid', .35, 1); this.v = seat('david', -.35, 1); this.crowd = [seat('ped0', -.7, -1), seat('ped3', .6, -1), seat('ped1', 4.4, 1), seat('ped5', 5.4, -1), seat('ped2', 3.3, .8, { st: 1 }), seat('ped6', -4.5, -1), seat('ped4', -5.2, 1)];
    this.S = [ // time, what happens
      [0, () => { this.text('', 'Последний поезд. 23:47'); X.snd.train(1); }], [2.6, () => this.shot([-1.2, 1.5, -.75], [.1, 1.02, 1.0], 48)], [3.0, () => this.text('david', 'Разбуди на нашей станции. Я только на минутку…')], [6.6, () => { this.shot([.9, 1.32, -.25], [.36, 1.16, 1.0], 40); this.text('demid', 'Ты уже час «на минутку». Ладно, спи.'); }], [10.2, () => { this.shot([-5.6, 1.7, .25], [2, 1.0, -.1], 58); this.text(); this.fl = 2.4; X.snd.sfx('crash', .3); }], [11.4, () => { this.dark = .5; }], [11.7, () => { for (const a of this.crowd) a.g.visible = false; X.snd.sfx('slow', .5); }], [12.6, () => { this.shot([5.4, 1.6, -.2], [0, 1.0, .3], 52); this.red = 1; }], [14.4, () => { this.shot([.05, 1.3, -.2], [.42, 1.18, 1.0], 36); this.text('demid', 'Давид. Проснись. Куда делись все люди?'); }], [18, () => { this.shot([-1.05, 1.22, -.1], [-.36, 1.14, 1.0], 38); this.wake = 1; this.text('david', 'А? Мы приехали?..'); }], [20.6, () => { this.shot([-5.9, 2.05, 0], [6, .7, 0], 50); X.snd.sfx('radio'); this.text('radio', 'Конечная станция. Хикари. Просьба освободить вагоны.'); }], [24.6, () => { this.dark = 9; this.text(); X.snd.train(0); X.snd.sfx('gong', .7); }],
      [25.6, () => this.fly(0)], [25.6 + 4.9, () => this.fly(1)], [25.6 + 9.4, () => { this.fly(2); }], [25.6 + 10.6, () => { this.e.classList.add('name'); X.snd.sfx('quest'); }], [25.6 + 14.8, () => this.end()]];
    this.k = e => { if (['Escape', 'Enter', 'Space', 'KeyX'].includes(e.code)) { e.preventDefault(); this.end(); } }; addEventListener('keydown', this.k); this.b = this.e.querySelector('button'); this.b.onclick = () => this.end(); this.dark = .1;
  }
  text(w, s = '') { const { NAME, COLOR } = this.X, p = this.e.querySelector('p'); p.hidden = !s; p.classList.toggle('big', w === ''); p.innerHTML = ''; if (w) { const b = document.createElement('b'); b.textContent = NAME[w]; b.style.color = COLOR[w]; p.append(b); } p.append(s); this.who = w; if (s && w) this.X.snd.sfx('talk'); }
  shot(p, l, f) { this.p.set(p[0], p[1] + Y, p[2]); this.l.set(l[0], l[1] + Y, l[2]); this.f = f; this.st = 0; this.air = null; }
  fly(i) { this.air = FL[i]; this.st = 0; this.dark = .25; this.red = 0; for (const a of [this.d, this.v, this.car, this.tube]) (a.g || a).visible = false; }
  update(dt, cam, dyn) {
    this.t += dt; this.st = (this.st || 0) + dt; while (this.on && this.S[this.i] && this.t >= this.S[this.i][0]) this.S[this.i++][1](); if (!this.on) return; const T = this.t, u = this.air; this.dark = Math.max(0, this.dark - dt); this.fl = Math.max(0, (this.fl || 0) - dt);
    if (u) { const k = clamp(this.st / u.s), q = k * k * (3 - 2 * k) * .5 + k * .5, m = (a, b) => a.map((v, i) => lerp(v, b[i], q)); setTime(u.h); U.uWarm.value.set(0, -999, 0, 1); cam.position.set(...m(u.a, u.b)); cam.lookAt(...m(u.l, u.m)); cam.fov = 58; if (u === FL[0]) this.X.snd.water(.4); }
    else { setTime(0); const on = this.red ? .42 + Math.sin(T * 2.1) * .08 : this.fl > 0 ? (Math.sin(T * 47) + Math.sin(T * 31) > .1 ? 1 : .12) : 1; for (const n of ['uSky', 'uGnd']) U[n].value.set(this.red ? .60 : .92, this.red ? .30 : .86, this.red ? .34 : .80).multiplyScalar(on); U.uNight.value = .0; U.uShOn.value = 0; U.uSunCol.value.set(0, 0, 0); U.uGlow.value.set(0, 0, 0); U.uFog.value.set(.02, .015, .04); U.uTop.value.set(.01, .01, .03); U.uHor.value.set(.02, .015, .04); U.uFogD.value = .012;
      const sh = Math.sin(T * 9.1) * .004 + Math.sin(T * 23) * .0025; cam.position.set(this.p.x, this.p.y + sh, this.p.z); cam.lookAt(lerp(this.l.x, this.p.x, Math.min(.08, this.st * .014)), this.l.y + sh * .4, this.l.z); cam.fov = this.f || 50;
      if (T < 24) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = ((T * 26 + i * 9) % 45) - 22; dyn.add(-x, Y + 1.7, s * 2.6, 1.1 * on, .8 * on, .45 * on, .16, 3); dyn.add(-x - .5, Y + 1.7, s * 2.6, .7 * on, .5 * on, .3 * on, .12, 3); }
      for (const [a, talk] of [[this.d, this.who === 'demid'], [this.v, this.who === 'david' && this.wake]]) { a.mood = a === this.v ? this.wake ? 'shock' : 'calm' : this.red ? 'firm' : 'doubt'; a.animate(dt, { spd: 0, sit: 1, lap: 1, talk, sleep: a === this.v && !this.wake, look: a === this.d && T > 14 && T < 18 ? .5 : 0 }); if (a === this.v && !this.wake) { a.b[2].rotation.x += .38; a.b[2].rotation.z += .2; } a.u.uLamp.value.set(.0, .0, .0); } for (const a of this.crowd) if (a.g.visible) a.animate(dt, { spd: 0, sit: !a.o2.st, lap: !a.o2.st }); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const b = this.t < 2.6 ? 1 : clamp(this.dark * 4); this.e.style.setProperty('--dark', b);
  }
  end() { if (!this.on) return; this.on = false; removeEventListener('keydown', this.k); this.X.snd.train(0); this.X.snd.water(0); this.e.hidden = true; this.e.classList.remove('name'); this.scene.remove(this.g, this.car, this.tube); for (const a of [this.d, this.v, ...this.crowd]) { this.scene.remove(a.g); a.dispose(); } this.done(); }
}
