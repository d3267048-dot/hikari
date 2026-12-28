// The author's wall of weapons stands beside the door of every weapon shop.
import * as THREE from 'three';
import { painted } from './props.js';
import { collide, solid } from './world.js';
import { carMaterial } from './gfx.js';
export class Racks {
  constructor(scene, shops, groundAt) {
    this.l = []; const g = painted('w/rack'), A = carMaterial(false), B = carMaterial(true);
    for (const s of shops) if (s.t === 'arms') {
      const S = Math.sin(s.r), C = Math.cos(s.r), at = (u, f) => ({ x: s.x + C * u + S * f, z: s.z - S * u + C * f }), y0 = s.y, free = (u, f) => [-1.15, 0, 1.15].every(e => { const q = at(u + e, f), x = q.x, z = q.z; return !collide(q, .6, y0 - .3, 2) || Math.hypot(q.x - x, q.z - z) < .02; });
      let best = null; for (const u of [-3.6, -4.2, -4.8, -5.4, 4.6, 5.2, 5.8, -3.1]) { if (!free(u, .2)) continue; let f = .2; while (f > -4 && free(u, f - .1)) f -= .1; if (f > -4 && (!best || f < best[1] - .4)) best = [u, f]; } if (!best) continue;
      const p = at(...best), y = groundAt(p.x, p.z, y0 + .5), o = new THREE.Group(), side = Math.abs(S) > .5; o.add(new THREE.Mesh(g, A), new THREE.Mesh(g, B)); const sh = new THREE.Mesh(g, A); sh.layers.set(3); o.add(sh); o.position.set(p.x, y, p.z); o.rotation.y = s.r; scene.add(o); solid(p.x, p.z, side ? 1.2 : 2.9, side ? 2.9 : 1.2, 1.9, y); this.l.push(o); s.rack = p;
    }
  }
  draw(c, w) { for (const o of this.l) { const x = o.position.x - c.x, z = o.position.z - c.z, d = Math.hypot(x, z); o.visible = d < 95 && !(d > 14 && w.hidden?.(x, z, 1.6, o.position.y, 2)); } }
}
