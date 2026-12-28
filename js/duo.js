// Moves for two: Demid and David take one enemy between them. The one who called it counts the blows; the friend plays the same scene.
import { clamp, lerp, smooth, angDiff } from './util.js';

const io = (a, b, t) => smooth(a, b, t), out = t => 1 - (1 - t) * (1 - t);
export const DUO = [ // n: name, L: seconds, need: enemies around
  { n: 'Удар восхода', L: 2.35 }, { n: 'Крест рассвета', L: 2.2 }, { n: 'Вихрь двоих', L: 2.1, need: 3 }];
export class Duo {
  constructor(X) { this.X = X; this.d = null; this.cd = 0; this.last = 1; }
  get on() { return !!this.d; }
  call() {
    const { X } = this, { P, M, G } = X.who(); if (this.d || G.t < this.cd) return; if (!M || M.down || M.car >= 0 || M.swim || M.fly || Math.hypot(M.x - P.x, M.z - P.z) > 14 || Math.abs(M.y - P.y) > 2.5) return X.toast('Напарник слишком далеко', 1500); if ((P.rei ?? 50) < 40) return X.toast('Не хватает Рэйко. Бей теней, чтобы набрать', 1600);
    let b = null, bd = 8, n = 0; for (const v of X.views.values()) if (v.st !== 'die' && v.st !== 'rise') { const d = Math.hypot(v.x - P.x, v.z - P.z); if (Math.abs(v.y - P.y) > 2) continue; if (d < 5.5) n++; if (d < bd) { bd = d; b = v; } } if (!b) return X.toast('Рядом нет врага', 1200); if (P.act && P.act !== 'atk' && P.act !== 'hit') return;
    const k = n >= 3 ? 2 : this.last = 1 - this.last; P.rei -= 40; this.cd = G.t + 12; X.net.send({ t: 'duo', id: b.id, k }); this.begin(b.id, k, true);
  }
  begin(id, k, mine) {
    const { X } = this, { P, M, G } = X.who(), v = X.views.get(id); if (!v || !M || P.down || P.car >= 0 || P.bike || P.rack || this.d) return; const A = P.kind === 'demid' ? P : M, B = A === P ? M : P, big = v.a.scale > 1.7, a = Math.atan2(P.x - v.x, P.z - v.z);
    let side = 1; { const f = s => X.ray(v.x, v.y + 1.2, v.z, Math.sin(a + s * 1.57), .15, Math.cos(a + s * 1.57), 7); if (f(-1) > f(1)) side = -1; }
    this.d = { v, k, mine, t: -.42, a, side, big, x: v.x, z: v.z, y: X.floor(v.x, v.z, v.y + .6), lift: 0, A, B, A0: [A.x, A.z], B0: [B.x, B.z], ev: 0 }; for (const f of [P, M]) { f.climb = f.wall = f.wr = f.dash = null; f.act = ''; f.px = f.pz = 0; f.armed0 = f.armed; f.fist = true; } if (mine) X.act({ a: 'slow', s: DUO[k].L + .5 }); X.cutin(DUO[k].n, P.kind, 0);
  }
  // one step of the scene; true while it holds the heroes
  update(dt) {
    const q = this.d; if (!q) return false; const { X } = this, { P } = X.who(), { A, B, v, side } = q, L = DUO[q.k].L, S = Math.sin(q.a), C = Math.cos(q.a), sx = C * side, sz = -S * side; q.t += dt; const t = q.t, at = (n, w, f) => { if (q.ev === n && t >= w) { q.ev++; f(); } }; P.inv = Math.max(P.inv, .4); B.inv = A.inv = .4;
    const put = (f, x, y, z, r, air) => { f.x = x; f.y = y; f.z = z; if (r !== undefined) f.r = r; f.air = !!air; f.vy = 0; f.spd = 0; f.ghT = (f.ghT || 0) - dt; if (f.ghT < 0 && t > .1) { f.ghT = .07; X.ghost(f, .22); } }, hop = q.big ? 1.6 : 4.1, W = q.big ? 1.9 : 1.05;
    const hit = (y, w, k, s = 1.1) => { X.star(q.x, y, q.z, s); X.sfx('hit'); X.shake(k); if (w) X.pop(q.x, y + .9, q.z, w, '#ff5a3a', 1.5); };
    if (q.k === 0) { // up into the air, then down like a hammer
      const u = io(0, .2, t); put(A, lerp(q.A0[0], q.x + S * W, u), q.y, lerp(q.A0[1], q.z + C * W, u), q.a + Math.PI); at(0, .06, () => { A.n = 3; A.start('atk', .62); X.sfx('swing'); }); at(1, .3, () => { hit(q.y + 1.2, 'БАМ!', .4); X.dust(q.x, q.y, q.z, .8, 9); X.ring(q.x, q.y, q.z, 2.4); B.n = 15; X.sfx('jump'); });
      q.lift = t < .3 ? 0 : t < 1.18 ? hop * out(clamp((t - .3) / .5)) : hop * (1 - clamp((t - 1.18) / .16)) ** 1.5; const j = clamp((t - .34) / .74), f = clamp((t - 1.14) / .24); const h = t < .34 ? 0 : t < 1.14 ? (hop + 1.6) * out(j) : (hop + 1.6) * (1 - f); const bx = q.x + sx * lerp(3, .35, j) * (1 - f * .2), bz = q.z + sz * lerp(3, .35, j) * (1 - f * .2), w = io(0, .3, t); put(B, lerp(q.B0[0], bx, w), q.y + h, lerp(q.B0[1], bz, w), Math.atan2(q.x - bx, q.z - bz), h > .1); at(2, .98, () => { B.start('atk', .5); X.sfx('swing'); }); at(3, 1.2, () => hit(q.y + hop, '', .3, 1.4)); at(4, 1.34, () => { this.boom(q, 5.2, 'ДДУУМ!'); });
      const lo = t < .62, hi = t < 1.24; this.cam(q, lo ? [S * 1.9 + sx * 3.4, .7, C * 1.9 + sz * 3.4] : hi ? [S * 3.0 - sx * 1.4, .45, C * 3.0 - sz * 1.4] : [S * 4.6 + sx * 2.6, 1.7, C * 4.6 + sz * 2.6], lo ? 1.3 : hi ? q.lift + .8 : 1, lo ? 52 : hi ? 66 : 54);
    } else if (q.k === 1) { // they cross through him, three times
      const K = [[.12, .34], [.52, .74], [.92, 1.14]], R = 4.2; let n = 0, u = 0; K.forEach(([a, b], i) => { if (t >= a) { n = i; u = clamp((t - a) / (b - a)); } }); const e = u * u * (3 - 2 * u), g = n % 2 ? 1 - e : e, go = t < .12 ? io(-.02, .12, t) : 1, l = lerp(-R, R, g), w = .55 + n * .1, ax = q.x + sx * l + S * w, az = q.z + sz * l + C * w, bx = q.x - sx * l - S * w, bz = q.z - sz * l - C * w, dir = n % 2 ? -1 : 1, r = Math.atan2(sx * dir, sz * dir), end = io(1.14, 1.34, t);
      put(A, lerp(q.A0[0], ax, go), q.y, lerp(q.A0[1], az, go), r + end * Math.PI); put(B, lerp(q.B0[0], bx, go), q.y, lerp(q.B0[1], bz, go), r + Math.PI - end * Math.PI); K.forEach(([a, b], i) => { at(i * 2, a, () => { A.n = i; B.n = i; A.start('atk', .34); B.start('atk', .34); X.sfx('dash'); }); at(i * 2 + 1, (a + b) / 2, () => { hit(q.y + 1.2, ['БАМ!', 'ХРЯСЬ!', ''][i], .32, 1.3); X.sfx('blade'); X.spark(q.x, q.y + 1.2, q.z); }); });
      at(6, 1.42, () => this.boom(q, 4.4, 'КРЕСТ!')); q.lift = t > .2 && t < 1.42 ? .25 + Math.sin(t * 30) * .06 : 0; this.cam(q, t < 1.2 ? [S * 5.4, 2.1 - t * .7, C * 5.4] : [S * 3.6 + sx * 1.8, .8, C * 3.6 + sz * 1.8], 1.15, t < 1.2 ? 62 : 48);
    } else { // back to back, a whirl that takes everyone around
      const u = io(0, .22, t), w = clamp((t - .22) / 1.2), th = q.a + w * w * 19, r = lerp(.5, 2.4, io(.22, 1.3, t)); const pos = s => [q.x + Math.sin(th + s) * r, q.z + Math.cos(th + s) * r], [ax, az] = pos(0), [bx, bz] = pos(Math.PI); put(A, lerp(q.A0[0], ax, u), q.y + Math.sin(w * Math.PI) * .7, lerp(q.A0[1], az, u), th + 1.4, w > 0 && w < 1); put(B, lerp(q.B0[0], bx, u), q.y + Math.sin(w * Math.PI) * .7, lerp(q.B0[1], bz, u), th + 1.4 + Math.PI, w > 0 && w < 1);
      [.22, .5, .78, 1.06].forEach((a, i) => at(i, a, () => { A.n = B.n = i % 2 ? 11 : 3; A.start('atk', .4); B.start('atk', .4); X.sfx('swing'); X.ring(q.x, q.y + .2 + i * .35, q.z, 2 + i * .9); X.shake(.2); X.dust(ax, q.y, az, .5, 4); if (i) hit(q.y + 1.1, ['', 'БАМ!', 'БУМ!', 'ТРАХ!'][i], .25); })); at(4, 1.42, () => this.boom(q, 6.6, 'ВИХРЬ!')); this.cam(q, [Math.sin(q.a + t * .5 * side) * 6.6, 3.1 - t * .8, Math.cos(q.a + t * .5 * side) * 6.6], 1, 60);
    }
    if (t >= L) { for (const f of [A, B]) { f.air = false; f.y = X.floor(f.x, f.z, q.y + .8); f.act = ''; } X.force(null); this.d = null; return false; } return true;
  }
  boom(q, R, w) { const { X } = this; X.shout('demid'); X.shout('david'); X.ring(q.x, q.y, q.z, R); X.dust(q.x, q.y, q.z, 1.2, 18); X.crack(q.x, q.y, q.z, 3.6); X.sfx('boom'); X.shake(.75); X.flash(); X.pop(q.x, q.y + 1.7, q.z, w, '#ffd03a', 2); X.star(q.x, q.y + .7, q.z, 1.9); if (!q.mine) return; for (const v of X.views.values()) if (v.st !== 'die' && v.st !== 'rise' && Math.hypot(v.x - q.x, v.z - q.z) < (v === q.v ? 99 : R)) X.strike(v.id, v === q.v ? 9 : 4.5, q.x + Math.sin(q.a), q.z + Math.cos(q.a), 11); }
  // the enemy hangs where the scene wants him
  pose() { const q = this.d; if (!q) return; const { v } = q; if (q.t > (q.k === 0 ? 1.34 : 1.42)) return; const g = v.a.g; g.position.x = q.x; g.position.z = q.z; g.position.y = q.y + q.lift; if (q.k === 0 && !q.big) { g.rotation.order = 'YXZ'; g.rotation.x = -clamp(q.lift / 2.4) * 1.25; } v.a.u.uFlash.value = Math.max(v.a.u.uFlash.value, Math.sin(q.t * 40) > .7 ? .5 : 0); }
  cam(q, o, ly, f) { const { X } = this, tx = q.x, ty = q.y + ly, tz = q.z, dx = o[0], dy = q.y + o[1] - ty, dz = o[2], l = Math.hypot(dx, dy, dz), m = Math.max(1.4, Math.min(l, X.ray(tx, q.y + 1.3, tz, dx / l, Math.max(0, dy / l), dz / l, l + .3) - .3)) / l; X.force([[tx + dx * m, Math.max(q.y + .3, ty + dy * m), tz + dz * m], [tx, ty, tz], f]); }
}
