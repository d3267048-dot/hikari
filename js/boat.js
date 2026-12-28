// Motor boats: afloat at the quays and the lake, one steers, the other stands on the deck.
import * as THREE from 'three';
import { clamp, damp, lerp, dist2, unseen } from './util.js';
import { carMaterial, std, U } from './gfx.js';
import { painted } from './props.js';
import { collide, groundAt, waterAt } from './world.js';

export const BOAT = 200000; const KEEL = .85; // water a hull needs
const PARK = [[0, 170, 370.2, -1.57], [1, 370.2, 120, 0], [2, 451.8, -466, .05], [1, -629.3, -352, 0], [3, -96, 421, 1.7], [2, -690, -259, 1.5]], PAINT = [0x2f7fc4, 0xe2543a, 0x2fa58e, 0xf0b63a];
const SPOT = [[.05, .47, -1.78], [-.42, .52, -2.75]]; // who steers, who rides
const HULL = [[0, 3.7], [-.95, 2.4], [.95, 2.4], [-1.2, 0], [1.2, 0], [-1, -3.4], [1, -3.4]], TRAIL = 44;
export class Boats {
  constructor(scene) {
    const g = painted('p/boatM'), n = PARK.length; this.m = [carMaterial(false), carMaterial(true)].map(mt => { const m = new THREE.InstancedMesh(g, mt, n); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.count = 0; scene.add(m); return m; }); this.m[1].instanceMatrix = this.m[0].instanceMatrix; this.m[1].instanceColor = this.m[0].instanceColor; this.m[0].layers.enable(3);
    this.list = PARK.map(([c, x, z, r], i) => ({ i: BOAT + i, boat: 1, mo: { n: 'катер', top: 120 }, col: new THREE.Color(PAINT[c]), x, z, y: waterAt(x, z), r, v: 0, st: 0, w: 0, lean: 0, pitch: 0, sx: 0, sz: 0, lie: 0, user: null, tr: [] }));
    const G = this.G = new THREE.BufferGeometry(), N = 2 * TRAIL * 2; this.wp = new Float32Array(N * 3); this.wa = new Float32Array(N * 2); G.setAttribute('position', new THREE.BufferAttribute(this.wp, 3)); G.setAttribute('aW', new THREE.BufferAttribute(this.wa, 2)); const ix = []; for (let b = 0; b < 2; b++) for (let i = 0; i < TRAIL - 1; i++) { const k = (b * TRAIL + i) * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } G.setIndex(ix);
    this.wake = new THREE.Mesh(G, std({ uniforms: { uBd: U.uBd, uNight: U.uNight }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'uniform vec4 uBdX; attribute vec2 aW; varying vec2 vW; varying vec3 vP; void main(){ vW=aW; vP=position; vec4 w=modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*w; }'.replace('uniform vec4 uBdX; ', ''),
      fragmentShader: 'uniform float uNight; varying vec2 vW; varying vec3 vP; float n(vec2 p){ return sin(p.x*2.1+sin(p.y*1.7))*sin(p.y*2.3+sin(p.x*1.3)); } void main(){ float s=abs(vW.x), a=vW.y, e=smoothstep(.62,.86,s)*(1.-smoothstep(.93,1.,s)), c=(1.-smoothstep(.0,.42,s))*smoothstep(.35,.9,a); float q=n(vP.xz*2.6)*.5+n(vP.xz*1.1+7.)*.5; float f=max(e*.9,c)*(a*1.25+q*.75); f=smoothstep(.52,.58,f)*.78*smoothstep(0.,.3,a); if(f<.02) discard; gl_FragColor=vec4(mix(vec3(.93,.98,1.),vec3(.20,.27,.42),uNight),f); }' })); this.wake.frustumCulled = false; this.wake.renderOrder = 3; scene.add(this.wake);
    this.B = new THREE.Matrix4(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.V = new THREE.Vector3();
  }
  mat(b) { this.E.set(b.pitch, b.r, b.lean); return this.B.makeRotationFromEuler(this.E).setPosition(b.x, b.y, b.z); }
  at(b, who) { return this.V.set(...SPOT[who]).applyMatrix4(this.mat(b)); }
  // the boat whose side is within a jump, seen from a quay or from the water: [boat, distance]
  near(x, z) { let r = null, d = 2.6; for (const b of this.list) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) + Math.abs(dz) > 14) continue; const s = Math.sin(b.r), c = Math.cos(b.r), f = Math.abs(dx * s + dz * c), l = Math.abs(dx * c - dz * s), q = Math.hypot(Math.max(0, f - 3.7), Math.max(0, l - 1.2)); if (q < d) { d = q; r = [b, q]; } } return r; }
  // where to step off: dry ground beside the hull, or null
  shore(b) { const s = Math.sin(b.r), c = Math.cos(b.r), l = waterAt(b.x, b.z); let r = null, bd = 9; for (const f of [-2, -3.6, -.5, 1, 2.6, 4.6]) for (const o of [2, -2, 2.8, -2.8, 3.8, -3.8]) { const x = b.x + s * f + c * o, z = b.z + c * f - s * o, g = groundAt(x, z, l + 2.1), p = { x, z }, d = Math.abs(o) + Math.abs(f + 1.8) * .5; if (d > bd || g < l - .7 || g > l + 2.3 || waterAt(x, z) > g + .8) continue; if (collide(p, .3, g + .05) && dist2(p.x, p.z, x, z) > .4) continue; bd = d; r = { x: p.x, y: g, z: p.z }; } return r; }
  sail(b, dt, go, turn, fast) { // returns the speed of a blow against something
    const max = fast ? 21 : 12; if (go > 0) b.v += (b.v > max ? -4 : (fast ? 8.5 : 5.5) * (1 - b.v / (max * 1.1))) * go * dt; else if (go < 0) b.v = Math.max(-3.2, b.v - (b.v > 0 ? 8 : 2.6) * dt); b.st = damp(b.st, turn, 5, dt); const k = Math.abs(b.v); b.w = damp(b.w, b.st * clamp(k / 3) * lerp(1.15, .62, clamp(k / 20)) * Math.sign(b.v || 1), 3.2, dt); return this.move(b, dt, go > 0 ? .05 : .28);
  }
  move(b, dt, drag = .28) {
    b.v *= Math.exp(-drag * dt); if (Math.abs(b.v) < .03) b.v = 0; const s = Math.sin(b.r), c = Math.cos(b.r), q = 1 - Math.exp(-2.4 * dt); b.sx += (s * b.v - b.sx) * q; b.sz += (c * b.v - b.sz) * q; // it slides on in a turn
    const l = waterAt(b.x, b.z), y = l - .35, r1 = b.r + b.w * dt, x0 = b.x, z0 = b.z; let x1 = x0 + b.sx * dt, z1 = z0 + b.sz * dt, hit = 0; const s1 = Math.sin(r1), c1 = Math.cos(r1); let px = 0, pz = 0, dry = 0;
    for (const [o, f] of HULL) { const X = x1 + s1 * f + c1 * o, Z = z1 + c1 * f - s1 * o, p = { x: X, z: Z }; if (collide(p, .35, y, 3)) { px = Math.abs(p.x - X) > Math.abs(px) ? p.x - X : px; pz = Math.abs(p.z - Z) > Math.abs(pz) ? p.z - Z : pz; } const g = groundAt(X, Z, l + .4), w = waterAt(X, Z); if (g > l - KEEL || w < -90) { const g0 = groundAt(x0 + s * f + c * o, z0 + c * f - s * o, l + .4); if (g > g0 + 1e-3 || w < -90 || g > l + .2) { dry = 1; } } }
    if (dry) { const k = Math.hypot(b.sx, b.sz); hit = k > 4 ? k : 0; b.v *= -.22; b.sx *= -.22; b.sz *= -.22; b.w *= -.3; x1 = x0 + b.sx * dt; z1 = z0 + b.sz * dt; }
    else { b.r = r1; if (px || pz) { const n = Math.hypot(px, pz), into = Math.max(0, -(b.sx * px + b.sz * pz) / n); if (into > 4) hit = into; b.sx += px / n * into * 1.2; b.sz += pz / n * into * 1.2; b.v *= Math.exp(-into * .12); x1 += px; z1 += pz; } }
    b.x = x1; b.z = z1; return hit;
  }
  update(dt, t, P) { for (const b of this.list) { if (!b.user) { b.w *= Math.exp(-1.5 * dt); if (b.v || Math.hypot(b.sx, b.sz) > .05) this.move(b, dt); } const k = Math.abs(b.v), l = waterAt(b.x, b.z), q = clamp(k / 16), e = b.i * 1.7; if (l < -90) continue; b.y = l + Math.sin(t * 1.3 + e) * .05 + Math.sin(t * 6.1 + e) * .035 * q + q * .16; b.pitch = damp(b.pitch, Math.sin(t * 1.1 + e) * .012 - clamp(b.v * .009, -.03, .13) + Math.sin(t * 5.3 + e) * .016 * q, 4, dt); if (!b.user || b.user === P) b.lean = damp(b.lean, Math.sin(t * .9 + e) * .022 + clamp(b.w * k * .016, -.24, .24) * -1, 4, dt);
    const T = b.tr, s = Math.sin(b.r), c = Math.cos(b.r), x = b.x + s * -1.5, z = b.z + c * -1.5; for (const p of T) p.a -= dt / 3.4; while (T.length && T[T.length - 1].a <= 0) T.pop(); if (k > 1.5 && (!T.length || dist2(T[0].x, T[0].z, x, z) > .9)) { T.unshift({ x, z, y: l, c, s, a: clamp(k / 9, .25, 1) }); if (T.length > TRAIL - 1) T.pop(); } } }
  draw(cam, W) {
    let n = 0; const l = []; for (const b of this.list) { const d = dist2(b.x, b.z, cam.x, cam.z); if (b.tr.length > 1) l.push([d, b]); if (d > 330 || unseen(b, cam, W, 4.5, 4)) continue; this.m[0].setMatrixAt(n, this.mat(b)); this.m[0].setColorAt(n++, b.col); } for (const m of this.m) { m.count = n; m.visible = n > 0; } if (n) { this.m[0].instanceMatrix.needsUpdate = true; this.m[0].instanceColor.needsUpdate = true; }
    l.sort((a, b) => a[0] - b[0]); this.wake.visible = l.length > 0; if (!l.length) return; const { wp, wa } = this; for (let k = 0; k < 2; k++) { const b = l[k]?.[1], T = b?.tr; for (let i = 0; i < TRAIL; i++) { const o = (k * TRAIL + i) * 2, h = !i && T ? { ...T[0], x: b.x - Math.sin(b.r) * 1.2, z: b.z - Math.cos(b.r) * 1.2, s: Math.sin(b.r), c: Math.cos(b.r) } : T?.[Math.min(i - 1, T.length - 1)], w = !h ? 0 : !i ? 1.1 : 1.15 + (1 - h.a) * 4.2 + Math.min(i, 5) * .12; for (const e of [0, 1]) { const q = e ? 1 : -1, j = (o + e) * 3; wp[j] = h ? h.x + h.c * w * q : 0; wp[j + 1] = h ? h.y + .05 : 0; wp[j + 2] = h ? h.z - h.s * w * q : 0; wa[(o + e) * 2] = q; wa[(o + e) * 2 + 1] = h && (!i || i <= T.length) ? h.a : 0; } } }
    this.G.attributes.position.needsUpdate = this.G.attributes.aW.needsUpdate = true;
  }
}
