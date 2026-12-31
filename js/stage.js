// Staged conversations: heroes turn to each other, the camera cuts between speakers, the rest of the screen steps back.
import { clamp, lerp, dist2, dampAng } from './util.js';

// what the face says while a line is spoken; a third item in the line wins over the guess
export function moodOf(w, s, m) { if (m) return m; if (/\?!|!\?|А\?/.test(s)) return 'shock'; if (/нет лица|на свет|серьёзно\?|ГРУЗОВИК|навсегда|стемнело/i.test(s)) return 'shock'; if (/Бей|Держи|закончен|должны|способ|Готов/i.test(s)) return 'firm'; if (/спасибо|домой|запомню|обожаю|быстрые|вкусн|ещё одну|достижение|отпуск|Дома|красиво|поведу/i.test(s)) return w === 'david' ? 'happy' : 'smile'; if (/простить|боится|растаяли|устал|застря/i.test(s)) return 'sad'; if (/!$/.test(s)) return w === 'david' ? 'happy' : 'firm'; if (/…|\?$/.test(s)) return 'doubt'; return w === 'david' ? 'smile' : 'calm'; }
const HEAR = { shock: 'doubt', sad: 'sad', happy: 'smile', smile: 'smile', angry: 'firm', firm: 'firm' }, NEAR = { shock: 1.02, angry: 1.08, rage: 1.02, sad: 1.15, happy: 1.25, firm: 1.25 };
export class Stage {
  constructor(X) { this.X = X; this.on = false; this.n = 0; this.t = 0; this.force = null; this.who = null; this.lv = X.vec; this.fz = 2; }
  // may a scene start here? company: whoever takes part
  can() { const { P, G } = this.X; return G.on && !G.fight && P.car < 0 && !P.bike && !P.swim && !P.climb && !P.air && !P.down && !P.fly; }
  actor(w) { const { P, M, npcs } = this.X; return w === P.kind ? P : M && w === M.kind ? M : npcs[w] || null; }
  near(a) { const { P } = this.X; return a && a.car !== undefined && a !== P ? !a.down && !a.fly && dist2(a.x, a.z, P.x, P.z) < 9 : a && dist2(a.x, a.z, P.x, P.z) < 5.5; }
  // lines: [[who, text], ...]; begins only when at least two of the speakers stand close
  open(lines) {
    if (this.on || !this.can()) return; const { P, M, npcs } = this.X, l = [...new Set(lines.map(q => q[0]))].map(w => this.actor(w)).filter(a => a && this.near(a)); if (!l.includes(P)) l.push(P); let npc = l.find(a => Object.values(npcs).includes(a)); if (l.length < 2) return;
    this.on = true; this.n = 0; this.npc = npc; this.c = { x: 0, z: 0 }; for (const a of l) { this.c.x += a.x / l.length; this.c.z += a.z / l.length; } P.act = ''; P.px = P.pz = 0; document.body.classList.add('talking');
    const o = npc || l.find(a => a !== P), a = Math.atan2(P.x - o.x, P.z - o.z); this.a = a; this.spot = null; if (M?.ai && this.near(M)) { const side = Math.sin(a) * (M.z - P.z) - Math.cos(a) * (M.x - P.x) > 0 ? -1 : 1; this.spot = npc ? { x: P.x + Math.cos(a) * 1.15 * side, z: P.z - Math.sin(a) * 1.15 * side } : { x: P.x - Math.sin(a) * 1.7, z: P.z - Math.cos(a) * 1.7 }; }
  }
  // a scene with places chosen by hand: cams[0] is the wide view, by[who] the view of a speaker
  fix(cams, by) { this.on = true; this.n = 0; this.npc = null; this.spot = null; this.cams = cams; this.by = by; document.body.classList.add('talking'); }
  line(w, s = '', m) { const md = moodOf(w, s, m); this.md = md; for (const f of [this.X.P, this.X.M]) if (f) f.a.mood = f.kind === w ? md : HEAR[md] || (/\?/.test(s) && f.kind === 'david' ? 'doubt' : 'calm'); /* whoever listens feels something too */ if (!this.on) return; this.key = w; this.who = this.actor(w) || this.who; this.n++; this.t = 0; this.shot(); }
  close() { for (const a of this.lights || []) a.key = null; if (this.on && this.cp) this.bk = { t: 0, p: this.cp, q: this.cq }; for (const f of [this.X.P, this.X.M]) if (f) f.a.mood = 'calm'; if (!this.on) return; this.on = false; this.cams = null; this.p = null; this.who = null; document.body.classList.remove('talking'); }
  look(f, dt) { if (this.cams) return; const { P } = this.X, o = f === P ? this.who && this.who !== P ? this.who : this.npc || this.X.M : this.who && this.who !== f ? this.who : P; if (o) f.r = dampAng(f.r, Math.atan2(o.x - f.x, o.z - f.z), 9, dt); }
  shot() { // first a wide view, then close views of whoever speaks
    if (this.cams) { const c = this.cams[this.n % 5 === 1 ? 0 : this.by[this.key] ?? 0]; [this.p, this.l, this.f] = c; return; }
    const { P, rayHit } = this.X, s = this.who || P, h = a => (a.a?.scale || 1) * (a.a?.o.hy || 1.52); let ox, oz, k, tx, ty, tz;
    const free = (x, y, z, dx, dy, dz, d) => Math.min(d, Math.max(.5, rayHit(x, y, z, dx, dy, dz, d + .3) - .3));
    const listener = s === P ? this.npc || this.X.M || P : P, a = Math.atan2(listener.x - s.x, listener.z - s.z);
    if ((this.n === 1 && s !== this.npc) || this.n % 6 === 0) { tx = this.c.x; tz = this.c.z; ty = P.y + 1.25; let best = -1; for (const e of [1.57, -1.57, 1.1, -1.1, .6, -.6, 2.2, -2.2]) { const q = this.a + e, d = free(tx, ty, tz, Math.sin(q), .16, Math.cos(q), 4.4); if (d > best + .4) { best = d; ox = Math.sin(q); oz = Math.cos(q); } } k = best; this.f = 46; this.p = [tx + ox * k, ty + .16 * k, tz + oz * k]; this.l = [tx, ty, tz]; }
    else { const e = (this.n % 2 ? .5 : -.5) * (s === P ? -1 : 1), y = s.y + h(s); let best = null; for (const q of [e, -e, e * .3, e * 1.9, -e * 1.9]) { const d = free(s.x, y, s.z, Math.sin(a + q), .02, Math.cos(a + q), this.n % 3 === 2 ? 1.75 : NEAR[this.md] || 1.45); if (!best || d > best[1] + .25) best = [q, d]; } const d = Math.max(.85, best[1]); this.f = 38; this.p = [s.x + Math.sin(a + best[0]) * d, y + .04, s.z + Math.cos(a + best[0]) * d]; this.l = [s.x - Math.cos(a) * .16 * Math.sign(e), y - .10, s.z + Math.sin(a) * .16 * Math.sign(e)]; }
  }
  camera(cam, dt) { // true: this scene owns the camera
    const F = this.force; if (F) { cam.position.set(...F[0]); cam.lookAt(...F[1]); cam.rotation.order = 'YXZ'; cam.fov = F[2] || 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return true; }
    if (!this.on && this.bk) { const b = this.bk; b.t += dt / .75; if (b.t >= 1) this.bk = this.cp = null; else { const e = b.t * b.t * (3 - 2 * b.t); cam.position.lerpVectors(b.p, cam.position.clone(), e); cam.quaternion.slerpQuaternions(b.q, cam.quaternion.clone(), e); cam.updateMatrixWorld(); } return false; }
    if (!this.on || !this.p) return false; this.t += dt; { const l = this.lights ??= new Set(), k = { s: .5, c: [1, .90, .78], d: [this.p[0] - this.l[0] + .6, 1.1, this.p[2] - this.l[2]] }; for (const a of [this.X.P, this.X.M, this.npc]) if (a?.a) { a.a.key = k; l.add(a.a); } } /* a soft light beside the lens, so that faces read in the dark */ const k = Math.min(.13, this.t * .02), j = this.md === 'shock' || this.md === 'rage' ? Math.exp(-this.t * 7) * .035 * Math.sin(this.t * 60) : 0; cam.position.set(lerp(this.p[0], this.l[0], k), lerp(this.p[1], this.l[1], k) + j, lerp(this.p[2], this.l[2], k)); cam.lookAt(...this.l); cam.rotation.order = 'YXZ'; if (Math.abs(cam.fov - this.f) > .01) { cam.fov = this.f + (innerWidth < innerHeight ? 16 : 0); cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); this.cp = cam.position.clone(); this.cq = cam.quaternion.clone(); this.fz = cam.position.distanceTo(this.lv.set(...this.l)); return true;
  }
}
