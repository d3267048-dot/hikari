// A tree on the station square from 31 December to 7 January, by the clock of the player's own device.
import * as THREE from 'three';
import { dist2, clamp, rng } from './util.js';
import { solid } from './world.js';

const AT = [4.6, -159.6], K = .62, TOP = 13.39 * K, D = 'demid', V = 'david';
const HUE = [[1.35, .30, .20], [1.35, 1.0, .30], [.35, .85, 1.4], [1.3, .45, .85], [.45, 1.25, .5]];
export const festive = (d = new Date()) => d.getMonth() === 11 && d.getDate() === 31 || d.getMonth() === 0 && d.getDate() < 8;
const yearOf = (d = new Date()) => d.getMonth() ? d.getFullYear() + 1 : d.getFullYear();
export class NewYear {
  constructor(scene, X, bunch) {
    this.X = X; this.on = festive(); this.t = 0; if (!this.on) return;
    const [x, z] = AT, y = .15, g = this.g = bunch([['cedarA', x, y + .25, z, .4, K, [.80, 1.0, .92]]], scene), r = rng(31), at = [];
    { // baubles and lamps hang on the tips of the branches of the model itself
      const p = g.children[0].geometry.attributes.position, l = []; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), R = Math.hypot(a, c); if (b > 1.6 && b < 12.6) l.push([R / (2.95 * (13.6 - b) / 12), a, b, c]); }
      l.sort((a, b) => b[0] - a[0]); const s = Math.sin(.4), c = Math.cos(.4); for (const [, a, b, q] of l) { const P = [x + (a * c + q * s) * K * 1.02, y + .25 + b * K - .07, z + (q * c - a * s) * K * 1.02]; if (at.length < 74 && at.every(o => Math.hypot(o[0] - P[0], o[1] - P[1], o[2] - P[2]) > .46)) at.push(P); } }
    this.lamps = at; const M = new THREE.Matrix4(), C = new THREE.Color(), add = m => { m.frustumCulled = false; scene.add(m); return m; };
    this.b = add(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), at.length)); at.forEach((p, i) => { this.b.setMatrixAt(i, M.makeScale(...(i % 3 ? [.065, .075, .065] : [.13, .13, .13])).setPosition(...p)); this.b.setColorAt(i, C.setRGB(...HUE[i % 5])); });
    { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, R = i % 2 ? .20 : .48; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * R, Math.cos(a) * R); } this.star = add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .10, bevelEnabled: false }).translate(0, 0, -.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.08, .34), toneMapped: false }))); this.star.position.set(x, y + .25 + TOP + .28, z); }
    // parcels under it, tied with a ribbon
    const box = [], put = (w, h, d, px, py, pz, a, c) => box.push([M.clone().makeRotationY(a).scale(new THREE.Vector3(w, h, d)).setPosition(px, py, pz), c]); for (let i = 0; i < 9; i++) { const a = i * .7 + r() * .3, R = 1.25 + r() * .55, w = .34 + r() * .30, h = .24 + r() * .30, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R, t = r() * 3, c = [[.80, .18, .16], [.16, .42, .30], [.92, .84, .68], [.20, .30, .58]][i % 4], q = i % 4 === 2 ? [.80, .18, .16] : [.96, .80, .40]; put(w, h, w * .8, px, y + h / 2, pz, t, c); put(w * .18, h * 1.03, w * .83, px, y + h / 2, pz, t, q); put(w * 1.03, h * 1.03, w * .15, px, y + h / 2, pz, t, q); }
    const m = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), X.stone(), box.length)); box.forEach(([a, c], i) => { m.setMatrixAt(i, a); m.setColorAt(i, C.setRGB(...c)); }); this.box = m; solid(x, z, 1.5, 1.5, 6, y);
  }
  get open() { return this.on && this.X.more.d.ny !== yearOf(); }
  near(add) { if (!this.open) return; const { P, G } = this.X.who(), d = dist2(P.x, P.z, ...AT); if (d < 3.7 && P.y < 2 && !G.fight) add(d - 3, 'Открыть подарок', () => this.X.act({ a: 'ny' }), .7); }
  act(m, who, back) { if (m.a !== 'ny') return; if (!this.open) return true; const { X } = this, { G } = X.who(); X.more.d.ny = yearOf(); G.coins += 31; G.inv.food += 2; G.inv.med++; X.more.both({ k: 'ny' }); X.sync(); return true; }
  net(m) { if (m.k !== 'ny') return; const { X } = this; X.sfx('quest'); X.toast('Подарок: 31 монета, 2 онигири и аптечка', 5200); X.say([[V, 'Тут записка. «Тем, кто опоздал на последний поезд».', 'doubt'], [D, 'Это нам.'], [V, 'С Новым годом, Демид!', 'happy'], [D, 'С Новым годом. Доешь онигири и пошли.', 'smile']]); for (let i = 0; i < 5; i++) setTimeout(() => this.sky(), 600 + i * 900); return true; }
  sky() { this.X.fw()?.shoot(AT[0] + (Math.random() - .5) * 40, 14, AT[1] - 30 - Math.random() * 25, 34 + Math.random() * 16); }
  // how thick the snow falls round the tree
  snow(P) { return this.on ? .9 * clamp((62 - dist2(P.x, P.z, ...AT)) / 24) : 0; }
  update(dt, dyn) {
    if (!this.on) return; const { P } = this.X.who(), d = dist2(P.x, P.z, ...AT), see = d < 170; this.b.visible = this.star.visible = this.box.visible = this.g.visible = see; if (!see) return; this.t += dt; this.star.rotation.y = this.t * .7;
    if ((this.k = (this.k || 0) - dt) < 0) { this.k = .28; const C = this.C ??= new THREE.Color(), n = this.t * 2 | 0; this.lamps.forEach((p, i) => { const on = i % 3 ? (i + n) % 4 ? 1 : .34 : 1, h = HUE[i % 5]; this.b.setColorAt(i, C.setRGB(h[0] * on, h[1] * on, h[2] * on)); }); this.b.instanceColor.needsUpdate = true; }
    if (d < 70) { this.lamps.forEach(([x, y, z], i) => { if (i % 4 === 0) { const h = HUE[i % 5]; dyn.add(x, y, z, h[0] * .7, h[1] * .7, h[2] * .7, .55, 0); } }); dyn.add(AT[0], this.star.position.y, AT[1], 1, .8, .3, 1.7, 0); dyn.add(AT[0], .22, AT[1], 1, .66, .36, 5.2, 1); }
  }
}
