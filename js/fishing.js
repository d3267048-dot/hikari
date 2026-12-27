// Fishing: cast, wait for the float to go under, hook, then wind the reel without tearing the line.
import * as THREE from 'three';
import { clamp, damp, dampAng, lerp, smooth } from './util.js';
import { carMaterial, bendPoint, V3 } from './gfx.js';
import { painted } from './props.js';

// where the float falls: model, name, weight from and to, strength, how often
const SEA = [['fishS', 'Сардина', .1, .4, .25, 34], ['fishO', 'Красный окунь', .8, 2.4, .5, 26], ['fishK', 'Лаврак', 1.5, 4, .62, 24], ['fishK', 'Тунец', 7, 14, .95, 9]], LAKE = [['fishS', 'Уклейка', .1, .3, .2, 30], ['fishO', 'Карп кои', 1, 4, .5, 34], ['fishK', 'Форель', 1, 3.5, .62, 24], ['fishG', 'Золотой карп', 3, 6, .9, 7]];
const pick = l => { let n = Math.random() * l.reduce((a, q) => a + q[5], 0); return l.find(q => (n -= q[5]) < 0) || l[0]; };
export class Fishing {
  constructor(X) {
    this.X = X; const line = this.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: .75 })); const f = this.float = new THREE.Group(), a = carMaterial(false), b = carMaterial(true), q = painted('p/buoyA'); f.add(new THREE.Mesh(q, a), new THREE.Mesh(q, b)); f.scale.setScalar(.22); this.fish = {}; for (const k of ['fishS', 'fishO', 'fishK', 'fishG']) { const g = new THREE.Group(), m = painted('p/' + k); g.add(new THREE.Mesh(m, a), new THREE.Mesh(m, b)); this.fish[k] = g; }
    for (const m of [line, f, ...Object.values(this.fish)]) { m.visible = false; m.traverse(o => o.frustumCulled = false); X.scene.add(m); }
    const e = this.bar = document.createElement('div'); e.id = 'reel'; e.hidden = true; e.innerHTML = '<span></span><div><i></i></div><div><i></i></div>'; document.querySelector('#hud').append(e); this.T = V3();
  }
  near(P) { return this.X.spots.find(o => Math.hypot(o.x - P.x, o.z - P.z) < 1.7 && Math.abs(P.y - o.y) < 1); }
  start(P, o) { P.fish = { st: 'cast', t: 0, o }; P.x = o.x; P.z = o.z; P.r = o.r; P.act = ''; P.spd = 0; P.px = P.pz = 0; this.X.snd.sfx('swing'); }
  stop(P) { P.fish = null; this.bar.hidden = true; }
  // the button: hook when the float is under, otherwise wind the line in
  button(P) { const f = P.fish; if (!f) return; if (f.st === 'bite') { f.st = 'reel'; f.t = 0; f.p = .28; f.ten = .35; f.pull = 0; f.n = 0; this.X.snd.sfx('splash', .7); } else if (f.st === 'wait') { this.X.toast(f.nib > 0 ? 'Рано! Рыба испугалась' : 'Удочка смотана'); this.stop(P); } else if (f.st === 'show') this.stop(P); }
  label(P) { const f = P.fish; return f.st === 'bite' ? 'Подсечь!' : f.st === 'reel' ? 'Держать: тянуть' : f.st === 'show' ? 'Убрать улов' : f.st === 'wait' ? 'Смотать удочку' : null; }
  update(dt, P, held, moved) {
    const f = P.fish, { snd, toast, ripple, splash, act, pop } = this.X, o = f.o; f.t += dt; P.spd = 0; P.r = dampAng(P.r, f.st === 'show' ? this.X.yaw() : o.r, 7, dt); const s = Math.sin(o.r), c = Math.cos(o.r); f.x = o.x + s * 6.4; f.z = o.z + c * 6.4; const w = this.X.water(f.x, f.z);
    if (f.st === 'cast') { if (f.t > 1.25) { f.st = 'wait'; f.t = 0; f.bite = 2.4 + Math.random() * 5; f.nib = 0; f.kind = pick(o.lake ? LAKE : SEA); ripple(f.x, w, f.z); splash(f.x, f.z, w, .25); } return; }
    if (f.st === 'wait') { if (moved && f.t > .5) return this.stop(P); f.nib = Math.max(0, f.nib - dt); f.dip = f.nib > 0 ? .10 * Math.sin(f.nib * 22) ** 2 : 0; if (f.t > 1.2 && f.t < f.bite - .9 && Math.random() < dt * .35) { f.nib = .35; ripple(f.x, w, f.z); } if (f.t > f.bite) { f.st = 'bite'; f.t = 0; f.dip = .5; splash(f.x, f.z, w, .5); pop(P.x, P.y + 2.1, P.z, '!', '#ff5a3a', 1.7); snd.sfx('ui'); navigator.vibrate?.(60); } return; }
    if (f.st === 'bite') { f.dip = .45 + Math.sin(f.t * 30) * .08; if (f.t > 1.25) { toast('Сорвалась!'); f.st = 'wait'; f.t = 0; f.bite = 2 + Math.random() * 5; f.dip = 0; } return; }
    if (f.st === 'reel') {
      const k = f.kind[4]; f.n -= dt; if (f.n < 0) { f.pull = f.pull ? 0 : 1; f.n = f.pull ? .5 + Math.random() * (.5 + k) : .7 + Math.random() * 1.1; if (f.pull) splash(f.x, f.z, w, .5); } f.side = damp(f.side || 0, f.pull ? Math.sin(f.t * 5) * 1.6 : 0, 4, dt); f.ten += (held ? .34 + (f.pull ? .55 + k * .65 : 0) : -.95 + (f.pull ? k * .35 : 0)) * dt; f.ten = Math.max(0, f.ten); f.p += (held ? f.pull ? .03 : .30 - k * .13 : f.pull ? -.05 - k * .10 : -.03) * dt; if (held && (f.tk = (f.tk || 0) - dt) < 0) { f.tk = .11; snd.sfx('ui', .15); } if (Math.random() < dt * (f.pull ? 9 : 3)) ripple(f.x + c * f.side, w, f.z - s * f.side); f.dip = .3;
      const b = this.bar; b.hidden = false; b.children[0].textContent = f.pull ? 'Рыба рвётся: отпусти!' : 'Тяни!'; b.children[1].firstChild.style.width = clamp(f.p) * 100 + '%'; const t = b.children[2].firstChild; t.style.width = clamp(f.ten) * 100 + '%'; t.style.background = f.ten > .75 ? '#ff4a3a' : f.ten > .5 ? '#ffb03a' : '#7ed957';
      if (f.ten >= 1 || f.p <= 0) { toast(f.ten >= 1 ? 'Леска лопнула!' : 'Ушла…'); snd.sfx('hit', .6); return this.stop(P); }
      if (f.p >= 1) { const q = f.kind, kg = Math.round((q[2] + (q[3] - q[2]) * Math.random() ** 1.6) * 10) / 10; f.st = 'show'; f.t = 0; f.kg = kg; b.hidden = true; splash(f.x, f.z, w, 1); snd.sfx('loot'); const best = this.X.store.get('fishBest') || 0; if (kg > best) this.X.store.set('fishBest', kg); toast(`${q[1]}, ${String(kg).replace('.', ',')} кг${kg > best && best ? '. Новый рекорд!' : ''}`, 3200); act({ a: 'catch', kg: Math.max(1, Math.round(kg)), gold: q[0] === 'fishG' ? 1 : 0 }); P.win = this.X.time() + 2.2; } return;
    }
    if (f.st === 'show' && (f.t > 3 || moved && f.t > .6)) this.stop(P);
  }
  // after the bodies have moved: line, float and the catch
  draw(P) {
    const f = P?.fish, L = this.line, F = this.float; for (const k in this.fish) this.fish[k].visible = f?.st === 'show' && f.kind[0] === k; if (!f || f.st === 'show' || !P.a.wo) { L.visible = F.visible = false; if (f?.st === 'show') { const g = this.fish[f.kind[0]], s = Math.sin(P.r), c = Math.cos(P.r), z = .75 + Math.min(.5, f.kg * .05), q = smooth(0, .35, f.t); g.scale.setScalar(z * q + .01); g.position.set(P.x + s * .52, P.y + lerp(.5, 1.18, q), P.z + c * .52); g.rotation.set(-Math.PI / 2 + Math.sin(f.t * 13) * .16 * Math.exp(-f.t * .7), P.r + Math.PI / 2, 0, 'YXZ'); } return; }
    P.a.g.updateMatrixWorld(true); const tip = this.T.set(0, .03, 2.58).applyMatrix4(P.a.wo.matrixWorld), tx = tip.x, ty = tip.y, tz = tip.z; const s = Math.sin(P.r), c = Math.cos(P.r), w = this.X.water(f.x ?? P.x + s * 6.4, f.z ?? P.z + c * 6.4), u = f.st === 'cast' ? smooth(.58, 1.15, f.t) : 1, r = f.st === 'reel' ? 1 - clamp(f.p) * .62 : 1; let x = P.x + s * 6.4 * r + c * (f.side || 0) * r, z = P.z + c * 6.4 * r - s * (f.side || 0) * r, y = w - (f.dip || 0) + Math.sin(f.t * 2.4) * .03; if (u < 1) { x = lerp(tx, x, u); z = lerp(tz, z, u); y = lerp(ty - .5, y, u) + Math.sin(u * Math.PI) * 1.6; }
    F.visible = true; F.position.set(x, y, z); F.rotation.set(Math.sin(f.t * 1.7) * .12 + (f.dip || 0) * 1.4, P.r, 0); L.visible = true; const p = L.geometry.attributes.position, sag = f.st === 'reel' ? .05 : f.st === 'bite' ? .15 : .9; for (let i = 0; i < 14; i++) { const t = i / 13; bendPoint(this.T.set(lerp(tx, x, t), lerp(ty, y + .1, t) - Math.sin(t * Math.PI) * sag * u, lerp(tz, z, t))); p.setXYZ(i, this.T.x, this.T.y, this.T.z); } p.needsUpdate = true;
  }
}
