// Reiko: the energy of light, and what the heroes do with it. The caster counts his own hits; the friend only sees the picture.
import * as THREE from 'three';
import { clamp, lerp, damp, dist2, angDiff, smooth, TAU } from './util.js';
import { U, V3, std } from './gfx.js';
import { Actor } from './chars.js';

// q: story step after which the ability opens
const I = d => `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`;
export const POW = [
  { k: 'dash', n: ['Вспышка рассвета', 'Рывок кометы'], d: 'Рывок светом сквозь теней', key: 'V', code: 'KeyV', e: 15, cd: .9, q: 0, i: I('M3 10h12l-3-6 17 12-17 12 3-6H3l5-6z') },
  { k: 'blade', n: ['Световой клинок', 'Огненный клинок'], d: 'Волна света летит вперёд', key: '2', code: 'Digit2', e: 20, cd: 1, q: 0, i: I('M6 28C4 14 14 4 28 4 20 9 14 17 13 26l-3-4z') },
  { k: 'seal', n: ['Печать света', 'Печать пламени'], d: 'Круг жжёт и держит теней', key: '3', code: 'Digit3', e: 30, cd: 8, q: 3, i: I('M16 3a13 13 0 1 0 .01 0zM16 6l8.7 15H7.3zM16 26L7.3 11h17.4z') },
  { k: 'rays', n: ['Тысяча лучей', 'Тысяча искр'], d: 'Лучи бьют по всем вокруг', key: '4', code: 'Digit4', e: 45, cd: 9, q: 7, i: I('M15 2h3v18h-3zM7 8h3v14H7zM23 8h3v14h-3zM3 26h27v3H3z') },
  { k: 'slow', n: ['Абсолютный контроль', 'Огненный кураж'], d: 'Время замирает, ты нет', key: '5', code: 'Digit5', e: 50, cd: 16, q: 11, i: I('M6 3h20v4l-7 9 7 9v4H6v-4l7-9-7-9z') },
  { k: 'duo', n: ['Приём вдвоём', 'Приём вдвоём'], d: 'Вы с напарником бьёте врага вместе', key: 'T', code: 'KeyT', e: 40, cd: 12, q: 0, i: I('M9 4a4 4 0 1 0 .01 0zM23 4a4 4 0 1 0 .01 0zM3 28l3-14h6l4 6 4-6h6l3 14h-5l-2-7-3 6h-6l-3-6-2 7z') },
  { k: 'wake', n: ['Пробуждение Хикари', 'Пробуждение пламени'], d: 'Полная энергия: ты и есть свет', key: '6', code: 'Digit6', e: 100, cd: 30, q: 15, i: I('M16 1l4 9 9-4-4 9 6 3-8 3 3 9-8-5-6 6-2-8-9 1 6-7-5-6 8 1z') },
  { k: 'dragon', n: ['Дракон Хикари', 'Огненный дракон'], d: 'Тайна пятидесяти свитков: дракон кружит над врагами', key: '7', code: 'Digit7', e: 70, cd: 26, q: 0, scr: 50, i: I('M4 27c7 1 9-3 7-7-2-5 1-9 6-9l-2-5 5 3 2-4 2 5 5 1-3 3 2 4-6-1c-4-1-6 1-5 4 2 6-3 10-13 6z') }
];
const INK = { demid: { a: [1, .84, .36], b: [.36, .72, 1] }, david: { a: [1, .46, .16], b: [1, .20, .24] } };
const FX = `uniform sampler2D uNoise; uniform float uTime,uT,uS; uniform vec3 uA,uB; varying vec2 vU;`;

export class Powers {
  constructor(scene, X) {
    this.X = X; this.scene = scene; this.cd = {}; this.fl = []; this.seals = []; this.beams = []; this.gh = []; this.wait = []; this.imp = 0; this.tone = 0; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mat = (vs, fs, add) => std({ uniforms: { uBd: U.uBd, uTime: U.uTime, uNoise: U.uNoise, uT: { value: 0 }, uS: { value: 0 }, uA: { value: V3(1, 1, 1) }, uB: { value: V3(1, 1, 1) }, uW: { value: 1 }, uH: { value: 1 } }, vertexShader: vs, fragmentShader: FX + fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const mesh = (g, vs, fs, add, o = 6) => { const m = new THREE.Mesh(g, mat(vs, fs, add)); m.frustumCulled = false; m.renderOrder = o; scene.add(m); return m; };
    const flat = `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`, plane = new THREE.PlaneGeometry(2, 2);
    // a flying crescent, standing on its edge a little tilted
    const g = new THREE.BufferGeometry(), p = [], u = [], ix = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = (t - .5) * 2.5, w = Math.sin(t * Math.PI) ** .7; for (const r of [1, 0]) { const q = 1.75 - (1 - r) * .62 * w; p.push(Math.sin(a) * q, 0, Math.cos(a) * q - 1.1); u.push(t, r); } if (i < 24) { const k = i * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    this.bl = [0, 1, 2, 3].map(() => mesh(g, flat, `void main(){ float n=texture(uNoise,vec2(vU.x*.8+uS,vU.y*.4-uTime*1.4)).r; float e=vU.y; if(e<.45*(n-.25)+uT*uT*.9)discard; vec3 c=e>.62?vec3(1.):e>.34+(n-.5)*.3?uA*1.25:uB*1.1; gl_FragColor=vec4(c*1.3,.96); }`));
    // the seal on the ground
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d'); c.translate(256, 256); c.strokeStyle = c.fillStyle = '#fff'; for (const [r, w] of [[250, 7], [214, 3], [150, 4], [60, 5]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } for (const s of [0, Math.PI]) { c.lineWidth = 5; c.beginPath(); for (let i = 0; i < 4; i++) { const a = s + i * TAU / 3 - Math.PI / 2; c.lineTo(Math.cos(a) * 212, Math.sin(a) * 212); } c.stroke(); } c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '30px Han, Dela, sans-serif'; [...'光勇憶信望志光勇憶信望志光勇憶信望志'].forEach((q, i, l) => { c.save(); c.rotate(i / l.length * TAU); c.fillText(q, 0, -232); c.restore(); }); c.font = '92px Han, Dela, sans-serif'; c.fillText('光', 0, 6);
    const st = new THREE.CanvasTexture(cv); st.anisotropy = 8; this.se = [0, 1, 2].map(() => { const m = mesh(plane, flat, `uniform sampler2D uTex; void main(){ vec2 q=vU*2.-1.; float r=length(q); if(r>1.)discard; float a=texture(uTex,vU).a; float open=smoothstep(uT*1.1,uT*1.1-.06,r); float n=texture(uNoise,q*.5+uTime*.05).r; vec3 c=mix(uB,uA,smoothstep(.2,.8,n)); float g=(.10+.16*n)*(1.-r*.4); gl_FragColor=vec4((c*a*1.05+vec3(1.)*a*.10+c*g)*open*uS,1.); }`, true, 4); m.material.uniforms.uTex = { value: st }; m.rotation.x = -Math.PI / 2; return m; });
    // beams: upright cards that turn to the eye
    this.be = [...Array(10)].map(() => mesh(new THREE.PlaneGeometry(2, 1).translate(0, .5, 0), `varying vec2 vU; uniform float uW,uH; void main(){ vU=uv; vec3 o=modelMatrix[3].xyz, d=normalize(vec3(cameraPosition.x-o.x,0.,cameraPosition.z-o.z)), s=vec3(d.z,0.,-d.x); gl_Position=projectionMatrix*viewMatrix*vec4(o+s*position.x*uW+vec3(0.,position.y*uH,0.),1.); }`, `void main(){ float x=abs(vU.x*2.-1.); float n=texture(uNoise,vec2(vU.x*.7+uS,vU.y*1.4-uTime*2.2)).r; float w=(1.-smoothstep(.12,1.,uT))*(1.+.5*(n-.5))*smoothstep(-.02,.03,vU.y); if(x>w)discard; vec3 c=x<w*.42?vec3(1.):x<w*.72?uA*1.2:uB; gl_FragColor=vec4(c*1.35,(x<w*.42?.86:x<w*.72?.8:.42)*(1.-smoothstep(.45,1.,vU.y))); }`));
    // the flame around an awakened hero, drawn behind him
    this.au = [0, 1].map(() => mesh(new THREE.PlaneGeometry(2, 1).translate(0, .5, 0), `varying vec2 vU; uniform float uW,uH; void main(){ vU=uv; vec3 o=modelMatrix[3].xyz, d=normalize(vec3(cameraPosition.x-o.x,0.,cameraPosition.z-o.z)), s=vec3(d.z,0.,-d.x); gl_Position=projectionMatrix*viewMatrix*vec4(o-d*.42+s*position.x*uW+vec3(0.,position.y*uH-.12,0.),1.); }`, `void main(){ float x=vU.x*2.-1.,y=vU.y; float n=texture(uNoise,vec2(x*.34,y*.42-uTime*.85)).r,m=texture(uNoise,vec2(x*.7+.3,y*.8-uTime*1.5)).r; float w=(.92-.30*y)*sqrt(max(1.-y*y,0.))*mix(.62,1.,smoothstep(0.,.3,y))*uT; float e=w-abs(x)-((n-.46)*1.15*(.25+y)+(m-.5)*.35)*(1.-smoothstep(.55,.98,y)*.9); if(e<0.)discard; vec3 c=e<.10?uB*1.15:e<.24?uA*1.25:mix(uA,vec3(1.,.98,.9),.6); gl_FragColor=vec4(c*1.15,e<.24?.92:.34*(1.-y*.6)); }`, false, 3));
    this.gA = { demid: [], david: [] };
  }
  hide() { for (const l of [this.bl, this.se, this.be, this.au]) for (const m of l) m.visible = false; }
  open(p) { return this.X.G.q >= p.q && (!p.scr || Object.keys(this.X.G.scr || {}).length >= p.scr); }
  name(p, kind) { return p.n[kind === 'david' ? 1 : 0]; }
  get awake() { const { P, G } = this.X; return P.wake > G.t; }
  power() { return this.awake ? 1.6 : 1; }
  gain(n) { const { P } = this.X; P.rei = Math.min(100, (P.rei ?? 50) + n * (this.awake ? 1.6 : 1) * (this.X.more?.() || 1)); }
  // a silhouette of light left behind in the same pose
  ghost(f, life = .42) { const l = this.gA[f.kind] ??= [], G = this.X.G; let o = l.find(q => q.t >= q.L); if (!o) { if (l.length >= 4) return; o = { a: new Actor(f.kind), t: 1, L: 1 }; l.push(o); this.scene.add(o.a.g); } const a = o.a; o.t = 0; o.L = life; a.g.position.copy(f.a.g.position); a.g.rotation.copy(f.a.g.rotation); a.b.forEach((b, i) => { b.quaternion.copy(f.a.b[i].quaternion); b.position.copy(f.a.b[i].position); }); a.u.uFlC.value.set(...f.kind === 'david' ? [.55, .30, 1] : [1, .56, .16]); a.g.visible = false; }
  cast(k) {
    const { P, G, toast, act, net, yaw, views, snd } = this.X, p = POW.find(q => q.k === k); if (!p || P.down || this.X.held?.() || P.car >= 0 || P.bike || P.swim || P.climb || P.fly) return; const kind = P.kind; P.rei ??= 50;
    if (k === 'duo') return this.X.duo();
    if (!this.open(p)) return p.scr ? 0 : toast(`«${this.name(p, kind)}» откроется по сюжету`); if ((this.cd[k] || 0) > G.t) return; if (P.rei < p.e) { if (!(this.low > G.t)) { this.low = G.t + 1.5; toast(k === 'wake' ? 'Нужна полная энергия Рэйко' : 'Мало энергии Рэйко. Бей теней, она растёт'); snd.sfx('ui'); } return; }
    P.rei -= p.e; this.cd[k] = G.t + p.cd; if (k !== 'dash') this.X.flash(P.x, P.z); if (!this.awake || k !== 'dash') P.act = ''; const m = { k, x: P.x, y: P.y, z: P.z, r: P.r };
    if (k === 'dash') { const { inp } = this.X; P.r = inp.mx || inp.mz ? yaw() + Math.atan2(-inp.mx, -inp.mz) + Math.PI : P.r; m.r = P.r; this.X.dodge(); P.dash = { t: 0, r: P.r, hit: new Set(), g: 0 }; P.inv = Math.max(P.inv, .45); P.vy = 0; snd.sfx('dash'); this.X.dust(P.x, P.y, P.z, .5, 5); }
    else { let b = null, bd = 16; for (const v of views.values()) if (v.st !== 'die') { const d = dist2(v.x, v.z, P.x, P.z), a = Math.abs(angDiff(yaw() + Math.PI, Math.atan2(v.x - P.x, v.z - P.z))); if (d < bd && a < .7) { bd = d; b = v; } } P.r = m.r = b ? Math.atan2(b.x - P.x, b.z - P.z) : yaw() + Math.PI; }
    if (k === 'blade') { P.start('atk', .36); P.n = 1; P.hit = true; } else if (k === 'seal') { P.start('use', .4); act(P, { a: 'seal', x: P.x, y: P.y, z: P.z }); } else if (k === 'dragon') { P.start('cast', .9); P.inv = Math.max(P.inv, .8); } else if (k === 'rays' || k === 'wake') { P.start('cast', k === 'wake' ? 1.15 : .8); P.inv = Math.max(P.inv, k === 'wake' ? 1.4 : .6); } else if (k === 'slow') act(P, { a: 'slow' });
    if (['rays', 'slow', 'wake', 'dragon'].includes(k)) this.X.cutin(this.name(p, kind), kind, k === 'wake' || k === 'dragon'); if (k === 'wake') { P.wake = G.t + 20; P.rei = 40; this.X.pull(1.1); act(P, { a: 'wake' }); }
    if (k === 'rays') { const l = [...views.values()].filter(v => v.st !== 'die' && v.st !== 'rise' && dist2(v.x, v.z, P.x, P.z) < 15).sort((a, b) => dist2(a.x, a.z, P.x, P.z) - dist2(b.x, b.z, P.x, P.z)); m.at = [...Array(9)].map((_, i) => { const v = l[i % Math.max(1, l.length)]; if (v && i < Math.max(l.length, 5)) return [v.x, v.z, v.id]; const a = m.r + (Math.random() - .5) * 2.4, d = 3 + Math.random() * 8; return [P.x + Math.sin(a) * d, P.z + Math.cos(a) * d, 0]; }); }
    this.show(P, m, true); net.send({ t: 'pow', m: { ...m, x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2), r: +m.r.toFixed(2) } });
  }
  // the picture of an ability; mine: counts hits too
  show(f, m, mine) {
    const { G, snd, shakeIt, groundAt } = this.X, C = INK[f.kind], k = m.k; if (k === 'blade') { this.fl.push({ x: m.x + Math.sin(m.r) * .8, y: m.y + 1.05, z: m.z + Math.cos(m.r) * .8, r: m.r, t: 0, C, mine, hit: new Set(), tilt: (Math.random() - .5) * .9, s: Math.random() }); snd.sfx('blade'); }
    else if (k === 'seal') { this.seals.push({ x: m.x, y: m.y + .09, z: m.z, t: 0, C }); if (this.seals.length > 3) this.seals.shift(); snd.sfx('light'); }
    else if (k === 'rays') { m.at.forEach(([x, z, id], i) => this.wait.push({ t: .32 + i * .085, f: () => { const y = groundAt(x, z, m.y + 2); this.beam(x, y, z, .62, 16, .42, C); this.X.sparks(x, y + .3, z, C.a, 9, 6); this.X.dust(x, y, z, .4, 3); snd.sfx('ray', .7); shakeIt(.1); if (mine && id) this.X.strike(id, 1.9, x, z, 6); } })); }
    else if (k === 'dragon') this.dragon?.call(m, mine);
    else if (k === 'slow') { snd.sfx('slow'); this.X.ring(m.x, m.y, m.z, C.b, 12); }
    else if (k === 'wake') { f.wake = G.t + 20; snd.sfx('wake'); this.wait.push({ t: .62, f: () => { this.beam(m.x, m.y - .2, m.z, 1.05, 34, .8, C); this.X.ring(m.x, m.y, m.z, C.a, 9); this.X.sparks(m.x, m.y + 1, m.z, C.a, 34, 11); this.X.dust(m.x, m.y, m.z, .8, 10); this.flash(); shakeIt(.6); snd.sfx('boom'); if (mine) for (const v of this.X.views.values()) if (v.st !== 'die' && dist2(v.x, v.z, m.x, m.z) < 8) this.X.strike(v.id, 1.5, m.x, m.z, 14); } }); }
  }
  beam(x, y, z, w, h, L, C) { this.beams.push({ x, y, z, w, h, L, C, t: 0, s: Math.random() }); if (this.beams.length > 10) this.beams.shift(); }
  flash() { if (!this.still) this.imp = .085; }
  // the dash moves the hero; true while it lasts
  move(dt) {
    const { P, views, collide, groundAt } = this.X, d = P.dash; if (!d) return false; const T = .2; d.t += dt; if (d.t > d.g) { d.g += .055; this.ghost(P); } const n = 3, v = 42 * (1 - d.t / T * .55); for (let i = 0; i < n; i++) { const p = { x: P.x + Math.sin(d.r) * v * dt / n, z: P.z + Math.cos(d.r) * v * dt / n }; collide(p, .36, P.y); P.x = p.x; P.z = p.z; } P.y = P.air ? P.y : damp(P.y, groundAt(P.x, P.z, P.y), 20, dt); P.spd = 8; P.r = d.r;
    for (const v2 of views.values()) if (v2.st !== 'die' && v2.st !== 'rise' && !d.hit.has(v2.id) && dist2(v2.x, v2.z, P.x, P.z) < 1.7 + v2.a.scale * .3) { d.hit.add(v2.id); this.X.strike(v2.id, 1.2, P.x - Math.sin(d.r), P.z - Math.cos(d.r), 5); } if (d.t >= T) { P.dash = null; P.px = Math.sin(d.r) * 5; P.pz = Math.cos(d.r) * 5; if (d.hit.size) this.gain(4 * d.hit.size); } return true;
  }
  update(dt, dyn) {
    this.dragon?.update(dt, dyn); const { G, P, M, collide, views, groundAt } = this.X; P.rei = Math.min(100, (P.rei ?? 50) + dt * (this.awake ? 7 : G.fight ? 2.4 : 4)); this.tone = damp(this.tone, G.slow > G.t && !this.X.pair?.() ? 1 : 0, 9, dt); this.imp = Math.max(0, this.imp - dt);
    for (let i = this.wait.length - 1; i >= 0; i--) if ((this.wait[i].t -= dt) <= 0) this.wait.splice(i, 1)[0].f();
    for (const m of this.bl) m.visible = false; this.fl = this.fl.filter(b => { b.t += dt; const v = 23; b.x += Math.sin(b.r) * v * dt; b.z += Math.cos(b.r) * v * dt; const g = groundAt(b.x, b.z, b.y); b.y = Math.max(b.y, g + .75); if (b.mine) for (const e of views.values()) if (e.st !== 'die' && e.st !== 'rise' && !b.hit.has(e.id) && dist2(e.x, e.z, b.x, b.z) < 1.6 + e.a.scale * .35 && Math.abs(e.y - b.y) < 3) { b.hit.add(e.id); this.X.strike(e.id, 1.5, b.x - Math.sin(b.r) * 2, b.z - Math.cos(b.r) * 2, 5); } return b.t < .85 && !collide({ x: b.x, z: b.z }, .1, b.y - .3); });
    this.fl.slice(-4).forEach((b, i) => { const m = this.bl[i], u = m.material.uniforms, s = 1 + b.t * .5; m.visible = true; m.position.set(b.x, b.y, b.z); m.rotation.set(0, b.r, b.tilt + .25, 'YXZ'); m.scale.setScalar(s); u.uT.value = clamp((b.t - .5) / .35); u.uS.value = b.s; u.uA.value.set(...b.C.a); u.uB.value.set(...b.C.b); dyn.add(b.x, groundAt(b.x, b.z, b.y) + .07, b.z, b.C.a[0] * .7, b.C.a[1] * .7, b.C.a[2] * .7, 2.6, 1); });
    this.seals = this.seals.filter(s => (s.t += dt) < 8); this.se.forEach((m, i) => { const s = this.seals[i]; m.visible = !!s; if (!s) return; const u = m.material.uniforms; m.position.set(s.x, s.y, s.z); m.rotation.z = s.t * .35; m.scale.setScalar(5.5); u.uT.value = smooth(0, .5, s.t); u.uS.value = clamp((8 - s.t) / .8) * lerp(.7, 1, U.uNight.value); u.uA.value.set(...s.C.a); u.uB.value.set(...s.C.b); if (Math.random() < dt * 26) this.X.rise(s.x, s.y, s.z, 5, s.C.a); });
    this.beams = this.beams.filter(b => (b.t += dt / b.L) < 1); this.be.forEach((m, i) => { const b = this.beams[i]; m.visible = !!b; if (!b) return; const u = m.material.uniforms; m.position.set(b.x, b.y, b.z); u.uT.value = b.t; u.uS.value = b.s; u.uW.value = b.w; u.uH.value = b.h * smooth(0, .12, b.t + .04); u.uA.value.set(...b.C.a); u.uB.value.set(...b.C.b); dyn.add(b.x, b.y + .08, b.z, b.C.a[0], b.C.a[1], b.C.a[2], b.w * 5 * (1 - b.t), 1); });
    [P, M].forEach((f, i) => { const m = this.au[i], on = f && f.wake > G.t && f.car < 0 && !f.down; m.visible = !!on; if (!on) return; const C = INK[f.kind], u = m.material.uniforms, L = f.wake - G.t; m.position.set(f.x, f.y, f.z); u.uT.value = clamp((20 - L - .6) / .5) * clamp(L / 1.2); u.uW.value = 1.05; u.uH.value = 2.75; u.uA.value.set(...C.a); u.uB.value.set(...C.b); dyn.add(f.x, groundAt(f.x, f.z, f.y) + .08, f.z, C.a[0], C.a[1], C.a[2], 4.5, 1); if (Math.random() < dt * 16) this.X.rise(f.x, f.y, f.z, .8, C.a); if (f.spd > 7 && (f.gt = (f.gt || 0) - dt) < 0) { f.gt = .13; this.ghost(f, .3); } });
    for (const k in this.gA) for (const o of this.gA[k]) if (o.t < o.L) { o.t += dt; const u = o.a.u; u.uFlash.value = .74; u.uDis.value = clamp(.34 + o.t / o.L * .62); const q = o.a.g.position, c = this.X.cam?.position; o.a.g.visible = o.t < o.L && !(c && Math.hypot(q.x - c.x, q.z - c.z) < 3.2); } /* thin, in his own colour, never right at the lens */
  }
}
