// Fire, ice and lightning on a blade: bought at the armoury, up to three steps. The host counts what they do to a shadow.
import { dist2 } from './util.js';
import * as THREE from 'three';

export const EL = { f: ['Огонь', '#ff6a2a', [1.3, .52, .12], 'Враг горит ещё 3 секунды'], i: ['Лёд', '#5ac8ff', [.45, .85, 1.3], 'Враг медленнее, с четвёртого удара замерзает'], z: ['Молния', '#c89aff', [.85, .62, 1.4], 'Разряд бьёт ещё двоих рядом'] }, COST = [45, 80, 130];
export class Elements {
  constructor(X) { this.X = X; this.arcs = []; this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); }
  axis(b) { // both ends of the weapon, the far one last
    const box = new THREE.Box3(), q = new THREE.Box3(), I = new THREE.Matrix4().copy(b.matrixWorld).invert(), m = new THREE.Matrix4(); b.traverse(o => { if (!o.geometry) return; o.updateWorldMatrix(true, false); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(q.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(I, o.matrixWorld))); }); const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), k = s.x > s.y && s.x > s.z ? 'x' : s.y > s.z ? 'y' : 'z', a = c.clone(), e = c.clone(); a[k] = box.min[k]; e[k] = box.max[k]; return a.length() < e.length() ? [a, e] : [e, a];
  }
  of(f) { const { G } = this.X.who(); if (!f?.armed) return null; return G.more?.el?.[f.w ?? G.weapon] || null; }
  act(m, who, back) {
    if (m.a !== 'elem') return; const { X } = this, { G } = X.who(), d = X.more.d, L = d.el ??= {}, h = L[m.w], n = h && h[0] === m.k ? h[1] : 0, c = COST[n]; if (!EL[m.k] || c === undefined || G.coins < c) return true; G.coins -= c; d.el = { ...L, [m.w]: [m.k, n + 1] }; back({ s: 'craft', msg: `${X.WEAPON[m.w][0]}: ${EL[m.k][0].toLowerCase()}, ступень ${n + 1} из 3` }); return true;
  }
  // host: e was hit by who for d
  touch(e, who, d) {
    const q = this.of(who); if (!q || e.st === 'die') return; const { X } = this, { G } = X.who(), [k, l] = q, big = X.ET[e.type].big; e.ek = k;
    if (k === 'f') { e.burn = 3; e.bd = (3 + l * 3.5) * (1 + (who.w || 0) * .03); } else if (k === 'i') { e.chill = 2.4 + l * .4; e.frz = (e.frz || 0) + 1; if (e.frz >= (big ? 9 : 5 - Math.min(2, l - 1))) { e.frz = 0; if (!big) { e.st = 'stun'; e.t = -l * .5; } else e.cd = Math.max(e.cd, 1.4); this.fx({ k: 'fr', p: [e.x, e.y, e.z] }); } }
    else { const near = G.en.filter(o => o !== e && o.st !== 'die' && o.st !== 'rise' && dist2(o.x, o.z, e.x, e.z) < 5.5).slice(0, 2); for (const o of near) { X.hitEnemy(o.id, Math.round(d * (.25 + l * .12)), e.x, e.z, 0); this.fx({ k: 'arc', p: [e.x, e.y + 1.1, e.z, o.x, o.y + 1.1, o.z] }); } if (!near.length) { X.hurtFoe(e, Math.round(d * .1 * l)); this.fx({ k: 'arc', p: [e.x, e.y + 3.4, e.z, e.x, e.y + .9, e.z] }); } }
  }
  fx(m) { m.p = m.p.map(v => Math.round(v * 100) / 100); this.X.more.both({ f: 'el', ...m }); }
  net(m) { if (m.f !== 'el') return; const { X } = this, p = m.p; if (m.k === 'arc') { this.arcs.push({ p, t: .22 }); X.sfx('ray', .35); } else { X.pop(p[0], p[1] + 2, p[2], 'ЗАМЁРЗ!', '#8fe0ff', 1); X.sfx('perfect', .5); } return true; }
  // host, every frame for every enemy: true when it burned out
  tick(e, dt) { if (e.burn > 0) { e.burn -= dt; e.hp -= e.bd * dt; if (e.hp <= 0) return true; } if (e.chill > 0) e.chill -= dt; return false; }
  bits(e) { return (e.burn > 0 ? 1 : 0) | (e.chill > 0 ? 2 : 0); }
  mark(v, b, dyn) { // both sides: how it looks
    const { G } = this.X.who(); if (b & 1) for (let i = 0; i < 5; i++) { const q = (G.t * 1.3 + i / 5 + v.id * .3) % 1, a = i * 2.4 + v.id; dyn.add(v.x + Math.sin(a) * .3 * (1 - q), v.y + .4 + q * 1.5 * v.a.scale, v.z + Math.cos(a) * .3 * (1 - q), 1.3, .6 - q * .35, .12, .24 * (1 - q) + .03, 3); } const u = v.a.u.uIce; if (u && !v.ice0) v.ice0 = [u.value]; if (u) u.value = Math.max(v.ice0[0], b & 2 ? .8 : 0);
  }
  update(dt, dyn) {
    const { X } = this, { P, M, G } = X.who(); for (const f of [P, M]) { const q = this.of(f); if (!q || f.a.put || !f.a.g.visible || !f.a.wo?.visible || f.car >= 0) continue; const b = f.a.wo, c = EL[q[0]][2], n = 4 + q[1]; b.updateWorldMatrix(true, false); const ax = b.userData.ax ??= this.axis(b); for (let i = 0; i < n; i++) { const u = (i + (G.t * 2.2) % 1) / n; this.v.lerpVectors(ax[0], ax[1], .3 + u * .7).applyMatrix4(b.matrixWorld); const j = Math.sin(G.t * 9 + i * 2.7) * .035, s = .055 + .02 * q[1]; dyn.add(this.v.x + j, this.v.y + (q[0] === 'f' ? u * .05 : 0), this.v.z - j, c[0], c[1], c[2], s, 3); } dyn.add(this.v.x, this.v.y, this.v.z, c[0] * .3, c[1] * .3, c[2] * .3, .8, 0); }
    for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i], [x, y, z, X1, Y1, Z1] = a.p; if ((a.t -= dt) < 0) { this.arcs.splice(i, 1); continue; } const k = a.t / .22; for (let j = 0; j <= 14; j++) { const u = j / 14, w = Math.sin(u * 3.14) * .3; dyn.add(x + (X1 - x) * u + (Math.random() - .5) * w, y + (Y1 - y) * u + (Math.random() - .5) * w, z + (Z1 - z) * u + (Math.random() - .5) * w, 1.1 * k, .85 * k, 1.5 * k, .10, 3); } }
  }
  // a page of the armoury
  shop(l) {
    const { X } = this, { P, G } = X.who(), box = X.EL('', 'tune'), own = X.arms().filter(i => !X.WEAPON[i][5]); box.append(X.EL('<b>火</b><span>Стихии мастера Кэндзи<small>Огонь, лёд или молния на твоём клинке. Три ступени</small></span>', 'it wide'));
    for (const w of own) { const h = G.more?.el?.[w], r = X.EL('<h3></h3><div></div>', ''); r.firstChild.textContent = X.WEAPON[w][0]; for (const k in EL) { const n = h && h[0] === k ? h[1] : 0, c = COST[n], b = document.createElement('button'); b.type = 'button'; b.className = n ? 'on' : ''; b.title = EL[k][3]; b.innerHTML = `<i style="background:${EL[k][1]}"></i><span></span><small></small>`; b.children[1].textContent = EL[k][0] + (n ? ` ${n}` : ''); b.lastChild.textContent = n > 2 ? 'предел' : `${c} мон.`; b.disabled = n > 2 || G.coins < c; b.onclick = () => X.act({ a: 'elem', w, k }); r.lastChild.append(b); } box.append(r); } l.append(box);
  }
}
