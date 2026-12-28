// Riding a wolf or a fox: the fed animal grows into a spirit, carries the hero and shrinks back when he gets off.
import { dist2 } from './util.js';

export const BST = 30000000, KIND = ['wolf', 'fox'], MO = { wolf: { n: 'волка', max: 11.5, boost: 18.5, acc: 15, grip: 1.45, back: 0, head: [0, 1, 0] }, fox: { n: 'лису', max: 12.5, boost: 20, acc: 17, grip: 1.7, back: 0, head: [0, 1, 0] } }, SIZE = { wolf: 1.95, fox: 2.7 };
const all = new Map();
export function beast(i) { let b = all.get(i); if (!b) { const q = i - BST, k = KIND[q % 10]; all.set(i, b = { i, beast: 1, k, c: Math.floor(q / 10) % 10, mo: MO[k], x: 0, z: 0, y: 0, r: 0, v: 0, st: 0, w: 0, lean: 0, roll: 0, crank: 0, lie: 0, vx: 0, vz: 0, user: null, saddle: 1 }); } return b; }
export class Mount {
  constructor(X) { this.X = X; }
  get mine() { const { P } = this.X.who(); return P?.bike?.beast ? P.bike : null; }
  near(add) { const { X } = this, { P, G } = X.who(), p = G.pet; if (!p || !MO[p.k] || G.fight && P.hp <= 0) return; const a = X.zoo().l.find(o => o.pet && !o.gone); if (a && dist2(a.x, a.z, P.x, P.z) < 2.2 && Math.abs(a.y - P.y) < 1.5) add(.35, `Сесть верхом: ${p.n}`, () => this.up(), .45); }
  call() { const { X } = this, { G, P } = X.who(), p = G.pet; if (this.mine) return X.offBike(); if (!p || !MO[p.k]) return X.toast('Угости лису или волка онигири: зверь подружится, и на нём можно будет ездить', 4600); if (P.car >= 0 || P.bike || P.rack || P.home || P.swim || P.down || P.fish || P.air) return; this.up(); }
  up() { const { X } = this, { G, P } = X.who(), p = G.pet, b = beast(BST + KIND.indexOf(p.k) + p.c * 10 + (P.kind === 'demid' ? 0 : 100)); if (b.user) return; Object.assign(b, { x: P.x, z: P.z, y: P.y, r: P.r, v: 0, lean: 0, lie: 0, falling: 0 }); X.onBike(b.i); X.ring(P.x, P.y + .1, P.z, 3); X.dust(P.x, P.y + .3, P.z, 1.2, 16); X.sfx(p.k === 'wolf' ? 'howl' : 'yip', .8); if (!G.tipW) { G.tipW = 1; X.toast(X.touch ? 'Джойстик до упора: галоп. Прыжок: высоко. «Слезть»: отпустить зверя' : 'Shift: галоп. Пробел: высокий прыжок. E: слезть', 4600); } }
  update() { // the body: an animal in the zoo that follows the saddle
    const { X } = this, { P, M } = X.who(), Z = X.zoo(); for (const f of [P, M]) { const b = f?.bike; if (!b?.beast) continue; b.saddle = Z.back(b.k) * SIZE[b.k]; if (!Z.l.some(a => a.rid === b && !a.gone)) Z.add({ k: b.k, c: b.c, x: b.x, z: b.z, y: b.y, r: b.r, s: SIZE[b.k], rid: b, wild: 1, boss: 1, pet: 0, sit: 0 }); }
    const b = this.mine; if (b && Math.abs(b.v) > 10 && Math.random() < .5) X.dust(b.x - Math.sin(b.r) * .8, b.y, b.z - Math.cos(b.r) * .8, .4, 1); }
}
