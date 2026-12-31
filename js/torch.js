// One lantern for two. A shadow in the dark is only a shadow: blows go through it. Lit, it becomes flesh.
import * as THREE from 'three';
import { clamp, damp, dampAng, dist2, angDiff } from './util.js';
import { U, V3 } from './gfx.js';
import { lampLit } from './world.js';

const FAR = 12, WIDE = .56, SHADE = new Set(['kage', 'runner', 'spit', 'brute', 'guard']), O = { demid: 'david', david: 'demid' };
export class Torch {
  constructor(scene, X) {
    this.X = X; this.p = V3(0, -50, 0); this.d = V3(0, 0, 1); this.on = 0; this.fl = []; this.no = 0;
    const g = this.g = new THREE.Group(), iron = new THREE.MeshBasicMaterial({ color: 0x1c1a22 }), brass = new THREE.MeshBasicMaterial({ color: 0x8a6a2c }), add = (q, m, y = 0) => { const o = new THREE.Mesh(q, m); o.position.y = y; g.add(o); return o; };
    this.glass = add(new THREE.CylinderGeometry(.052, .062, .13, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.12, .55), toneMapped: false }), -.17); add(new THREE.CylinderGeometry(.078, .084, .035, 10), iron, -.255); add(new THREE.CylinderGeometry(.03, .08, .055, 10), brass, -.075); add(new THREE.TorusGeometry(.055, .008, 5, 14), iron, -.01); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832 + .78, o = add(new THREE.BoxGeometry(.010, .15, .010), iron, -.17); o.position.x = Math.sin(a) * .068; o.position.z = Math.cos(a) * .068; }
    g.visible = false; g.traverse(o => { o.frustumCulled = false; }); scene.add(g);
    // the beam in the air: soft at the rim and at the far end
    const c = new THREE.ConeGeometry(Math.tan(WIDE * .86) * 7.5, 7.5, 28, 1, true).translate(0, -3.75, 0).rotateX(-Math.PI / 2); this.beam = new THREE.Mesh(c, new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float z; varying vec3 n,v; void main(){ z=position.z/7.5; vec4 p=modelViewMatrix*vec4(position,1.); v=-normalize(p.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*p; }', fragmentShader: 'uniform float uA; varying float z; varying vec3 n,v; void main(){ float e=pow(abs(dot(n,v)),1.6); gl_FragColor=vec4(vec3(1.,.72,.34)*uA*e*(1.-z)*(1.-z)*smoothstep(.0,.05,z),1.); }' })); this.beam.frustumCulled = false; this.beam.visible = false; scene.add(this.beam);
  }
  // who carries it: 'demid', 'david' or nobody yet
  get kind() { const { G } = this.X.who(), k = this.X.more.d.tor; return k || (G.q > 0 ? 'david' : null); }
  get f() { const { P, M } = this.X.who(), k = this.kind; return !k ? null : P?.kind === k ? P : M?.kind === k ? M : null; }
  has(f) { return !!f && this.f === f; }
  get lit() { const f = this.f; return this.night && f && !this.late && !f.down && !f.swim && f.car < 0 && !f.rack && !f.fly; }
  get night() { return U.uNight.value > .32; }
  give(k) { this.X.more.d.tor = k; this.X.sync(); }
  pass() { const { P, M, G } = this.X.who(), f = this.f, X = this.X; if (!this.kind) return; if (!M || P.down) return; if (f === P && M.down) return X.toast('Он не удержит. Сначала подними его', 1800); if (this.pt > G.t) return; this.pt = G.t + .5; X.act({ a: 'tor' }); }
  act(m) { if (m.a !== 'tor') return; if (!this.kind) return true; this.give(O[this.kind]); this.X.more.both({ k: 'tor', to: this.kind }); return true; }
  net(m) { if (m.k !== 'tor') return; const { P, G } = this.X.who(); if (!this.X.isHost?.()) this.X.more.d.tor = m.to; this.fly = G.t + .4; this.from = this.p.clone(); this.X.sfx('swing', .5); this.X.toast(m.to === P.kind ? 'Фонарь у тебя. Свети на теней' : 'Фонарь у напарника. Бей!', 1700); this.pt = G.t + .5; return true; }
  // a flash in the dark: a bomb, a strong technique
  flash(x, z, r = 7, t = 1.6) { const { G } = this.X.who(); this.fl.push([x, z, r, G.t + t]); }
  covers(x, y, z) { if (!this.on) return false; const { p, d } = this, a = x - p.x, b = z - p.z, l = Math.hypot(a, b); if (l < 1.7) return true; if (l > FAR || Math.abs(y + 1 - p.y) > 4) return false; if ((a * d.x + b * d.z) / (l * Math.hypot(d.x, d.z) + 1e-4) < Math.cos(WIDE)) return false; return this.X.wall(p.x, p.y, p.z, a / l, 0, b / l, l) > l - .7; }
  shines(v) { // is any light on this spot
    const { G, POI, step, cars } = this.X.who(), { x, z } = v, y = v.y; if (!this.night) return true; if (v.fire || this.covers(x, y, z)) return true; if (y < 6 && lampLit(x, z)) return true;
    for (const id in G.lit) if (POI[id] && dist2(x, z, POI[id].x, POI[id].z) < 17) return true; const s = step(); if (s.k === 'def' && G.qs.begun && dist2(x, z, POI[s.at].x, POI[s.at].z) < 12) return true; if (dist2(x, z, POI.shelter.x, POI.shelter.z) < 9) return true;
    for (const f of this.fl) if (dist2(x, z, f[0], f[1]) < f[2]) return true; for (const f of cars) { const a = x - f.x, b = z - f.z, l = Math.hypot(a, b); if (l < 3 || l < 20 && (a * Math.sin(f.r) + b * Math.cos(f.r)) / l > .86) return true; } return false;
  }
  dark(v) { return !!v && SHADE.has(v.type) && (v.lt ?? 1) < .5; }
  miss(v) { const { G } = this.X.who(), X = this.X; if (this.mt > G.t) return; this.mt = G.t + .28; X.pop(v.x, v.y + 1.6, v.z, 'МИМО', '#b48cff', .95); X.sfx('dash', .35); if (++this.no % 9 === 1 && !this.late && this.no < 30) X.toast(this.has(X.who().P) ? 'Тень в темноте не взять. Свети на неё, пусть бьёт напарник' : 'Тень в темноте не взять. Замани её под фонарь или в луч напарника', 3000); }
  update(dt, dyn) {
    const { P, M, G, views, yaw, pitch } = this.X.who(); if (!P) return; const f = this.f; this.fl = this.fl.filter(q => q[3] > G.t);
    for (const h of [P, M]) if (h) h.a.ln = h === f && this.lit && (h.act !== 'atk' || 1) ? 1 : 0;
    { const f0 = f && f !== P && f.ai && G.q === 1 && !this.lamped, foe = f0 && [...views.values()].find(v => v.st !== 'die' && v.st !== 'rise' && dist2(v.x, v.z, P.x, P.z) < 9); // the very first time he cannot find the switch: long enough to see a fist go through
      if (f0 && !this.late) { this.late = { t: 0, n: this.no, s: 0 }; } if (this.late) { const l = this.late; if (foe) { l.t += dt; if (!l.s) { l.s = 1; this.X.toast('Давид: Погоди, где тут кнопка…', 2600); } else if (l.s === 1 && l.t > 3.2) { l.s = 2; this.X.toast('Давид: А, вот!', 1500); } } if (!f0 || l.t > 3.9 && (this.no >= l.n + 2 || l.t > 8)) { this.late = null; this.lamped = 1; if (f0) this.X.sfx('light'); } } }
    this.on = damp(this.on, this.lit ? 1 : 0, this.lit ? 10 : 18, dt); if (this.on < .02) this.on = 0;
    if (f) { const r = f === P ? yaw + Math.PI : f.ai ? f.r + (f.aimE ? clamp(angDiff(f.r, Math.atan2(f.aimE.x - f.x, f.aimE.z - f.z)), -1.2, 1.2) : 0) : f.ld ?? f.r; this.r = this.r === undefined ? r : dampAng(this.r, r, f === P ? 22 : 9, dt); const t = f === P ? clamp(-pitch * .5 - .10, -.5, .3) : -.13; this.d.set(Math.sin(this.r) * Math.cos(t), Math.sin(t), Math.cos(this.r) * Math.cos(t)); if (f === P) P.ld = this.r; }
    this.tk = (this.tk || 0) - dt; const look = this.tk < 0; if (look) this.tk = .08;
    for (const v of views.values()) { if (!SHADE.has(v.type)) continue; if (look || v.li === undefined) v.li = this.shines(v); const w = v.lt ?? (v.li ? 1 : 0), n = v.lt = clamp(w + (v.li ? dt * 5 : -dt * 1.6)); if (w < .5 && n >= .5) { v.a.u.uFlash.value = 1; if (this.on && this.covers(v.x, v.y, v.z) && !(v.hiss > G.t)) { v.hiss = G.t + 3; this.X.sparks(v.x, v.y + 1.1, v.z, [1, .75, .3], 7, 4); this.X.sfx('light', .35); } } v.g0 ??= v.a.u.uGhost.value; v.a.u.uGhost.value = n < .5 ? 1 : v.g0; }
  }
  // after everybody has moved: the lantern hangs from the raised hand
  place(dyn) {
    const f = this.f, { G } = this.X.who(), show = !!(f && this.on && f.a.g.visible), T = U.uTorD.value; this.g.visible = show; this.beam.visible = show; if (!f) { T.w = 0; return; }
    const b = f.a.b[4]; b.updateWorldMatrix(true, false); const h = V3(0, -.285, .02).applyMatrix4(b.matrixWorld); if (this.fly > G.t) { const q = clamp(1 - (this.fly - G.t) / .4); h.lerpVectors(this.from, h, q); h.y += Math.sin(q * Math.PI) * 1.1; }
    this.p.copy(h); this.p.y -= .17; this.g.position.copy(h); this.g.rotation.set(Math.sin(G.t * 2.3) * .05, this.r || 0, Math.sin(G.t * 3.1) * .06 + (f.spd || 0) * .012 * Math.sin(G.t * 11)); const k = this.on * (.95 + Math.sin(G.t * 23) * .025 + Math.sin(G.t * 9.1) * .025);
    U.uTor.value.set(this.p.x, this.p.y, this.p.z, FAR + 3); T.set(this.d.x, this.d.y, this.d.z, k); this.beam.position.copy(this.p); this.beam.lookAt(this.p.x + this.d.x, this.p.y + this.d.y, this.p.z + this.d.z); this.beam.material.uniforms.uA.value = .16 * k; if (show) dyn.add(this.p.x, this.p.y, this.p.z, .9 * k, .62 * k, .28 * k, .85, 0);
  }
  reset() { this.on = 0; this.late = null; this.lamped = 0; this.fly = 0; this.no = 0; this.g.visible = this.beam.visible = false; U.uTorD.value.w = 0; }
}
