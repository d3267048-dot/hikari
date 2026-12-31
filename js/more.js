// The second helping: everything added on top of the finished game hangs on the hooks below, so that game.js only calls them.
import * as THREE from 'three';
import { NewYear } from './newyear.js';
import { geo, propMat } from './props.js';
import { Torch } from './torch.js';
import { Rubble } from './rubble.js';
import { Elements } from './element.js';
import { Tower } from './tower.js';
import { Emotes } from './emote.js';
import { cloth } from './cloth.js';
import { Decor } from './decor.js';
import { Sheet } from './sheet.js';
import { Crew } from './crew.js';
import { Mount } from './mount.js';
import { Metro, Rope } from './metro.js';
import { Cook } from './cook.js';
import { Cuts } from './cuts.js';
import { Flip } from './flip.js';
import { Jutsu } from './jutsu.js';
import { Arena } from './arena.js';
import { Folk } from './folk.js';
import { Dojo } from './dojo.js';

// a handful of models from the kit that belong to one feature: [[name, x, y, z, turn, size, colour], ...]
export function bunch(l, scene, own) { const by = {}, g = new THREE.Group(), M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(); for (const q of l) (by[q[0]] ??= []).push(q); for (const k in by) { const m = new THREE.InstancedMesh(geo[k], own || propMat(), by[k].length); by[k].forEach(([, x, y, z, r = 0, s = 1, c = [1, 1, 1]], i) => { M.makeRotationY(r).scale(Array.isArray(s) ? S.set(...s) : S.setScalar(s)).setPosition(x, y, z); m.setMatrixAt(i, M); m.setColorAt(i, C.setRGB(...c)); }); m.frustumCulled = false; m.renderOrder = -6.5; m.layers.enable(3); m.userData.k = k; g.add(m); } scene?.add(g); return g; }
export class More {
  constructor(scene, X) { this.X = X; X.more = this; this.bunch = bunch; cloth(scene); this.flip = new Flip(scene); this.l = [this.jutsu = new Jutsu(scene, X, this.flip), this.arena = new Arena(scene, X, this.flip, this.jutsu), this.rubble = new Rubble(scene, X), this.elem = new Elements(X), this.tower = new Tower(scene, X), this.emote = new Emotes(X), this.sheet = new Sheet(X), this.decor = new Decor(scene, X), this.crew = new Crew(scene, X), this.mount = new Mount(X), this.metro = new Metro(scene, X), this.rope = new Rope(scene, X), this.cook = new Cook(X), this.cuts = new Cuts(scene, X), this.folk = new Folk(scene, X), this.dojo = new Dojo(X), this.ny = new NewYear(scene, X, bunch), this.torch = new Torch(scene, X)]; }
  get d() { return this.X.who().G.more ??= {}; } // kept in the save, shared with the friend
  get hard() { return !!this.d.hard; }
  // ---------- hooks ----------
  act(m, who, back) { return this.l.some(f => f.act?.(m, who, back)); } // on the host
  near(add) { for (const f of this.l) f.near?.(add); }
  update(dt, dyn) { if (this.hk !== this.hard) document.body.classList.toggle('hard', this.hk = this.hard); { const { P } = this.X.who(); if (P) { if (P.hp > (this.lh ?? 999) + 14 && !P.down) this.flip.art('heal', P.x, P.y + .95, P.z, 2.3, 1, { face: 0, gr: .12, vy: .15 }); this.lh = P.hp; } } this.flip.update(dt); for (const f of this.l) f.update?.(dt, dyn); this.flip.end(); }
  net(m) { if (this.X.gigs()?.net(m)) return; for (const f of this.l) if (f.net?.(m)) return; }
  key(c) { return this.l.some(f => f.key?.(c)); }
  tell(m) { this.X.net.send({ t: 'x', m }); }
  both(m) { this.net(m); this.tell(m); }
  ctl(dt) { return this.jutsu.ctl(dt) || this.cuts.ctl() || this.metro.ctl(dt) || this.rope.ctl(dt); } // somebody else moves the hero
  seat(f) { return this.metro.seat(f) || this.rope.seat(f); }
  power() { return this.tower.power(); }
  reset() { for (const f of this.l) f.reset?.(); }
  quiet() { return this.l.some(f => f.busy); }
}
