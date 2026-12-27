// Weather and the coming of the night. Both players see the same sky: everything follows from the day and the hour.
import * as THREE from 'three';
import { clamp, lerp, damp, dist2, smooth } from './util.js';
import { U, V3 } from './gfx.js';

const TOUCH = matchMedia('(pointer: coarse)').matches, h1 = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export function forecast(day, hour) { // clear, rain, storm, fog; changes every three hours
  if (day === 1) return hour >= 20.6 || hour < 1.5 ? 'storm' : 'clear'; const s = Math.floor(hour / 3), v = h1(day * 8 + s), p = h1(day * 8 + s - 1); if (v < .60) return 'clear'; if (v < .80) return 'rain'; if (v < .90) return 'storm'; return hour < 9 || hour > 18 || p > .5 ? 'fog' : 'clear';
}
export class Weather {
  constructor(scene, X) {
    this.X = X; this.r = 0; this.f = 0; this.bell = 0; this.fl = 0; this.next = 6; this.h = null; this.rings = []; this.k = 'clear'; const n = TOUCH ? 420 : 950, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 3); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uRain: U.uRain, uSky: U.uSky, uCov: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 sd; uniform float uTime,uRain,uCov; varying float a,v; void main(){ vec3 B=vec3(24.,16.,24.); float q=.85+.35*fract(sd.x*7.3+sd.z*3.1); vec3 w=vec3(2.2,-19.,1.1)*q; vec3 p=mod(sd*B+mod(w*uTime,B*64.)-cameraPosition,B)-B*.5; float l=length(p.xz); vec3 d=normalize(w), s=normalize(cross(d,p)); a=(1.-smoothstep(9.,12.,l))*step(uCov,l)*step(fract(sd.y*13.7+sd.x*5.1),uRain)*smoothstep(.4,1.4,l); v=position.y; p+=d*position.y*(.55+.5*q)+s*position.x*.0065*max(1.,l*.42); gl_Position=a<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.); }`,
      fragmentShader: `uniform vec3 uSky; varying float a,v; void main(){ gl_FragColor=vec4(uSky*.9+vec3(.38,.44,.52),a*.42*(.35+.65*(1.-v))); }` })); this.m.frustumCulled = false; this.m.renderOrder = 65; scene.add(this.m);
    const b = new THREE.BufferGeometry(); this.bp = new Float32Array(15 * 2 * 3); b.setAttribute('position', new THREE.BufferAttribute(this.bp, 3)); const ix = []; for (let i = 0; i < 14; i++) { const k = i * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } b.setIndex(ix); this.b = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 2.2), side: THREE.DoubleSide, depthWrite: false, transparent: true, fog: false, toneMapped: false })); this.b.frustumCulled = false; this.b.renderOrder = 61; scene.add(this.b);
  }
  hide() { this.m.visible = this.b.visible = false; }
  bolt(cam) { const a = Math.random() * 6.28, D = 330, s = V3(Math.cos(a), 0, -Math.sin(a)); let x = cam.position.x + Math.sin(a) * D, z = cam.position.z + Math.cos(a) * D, y = 210; for (let i = 0; i < 15; i++) { const w = (1.6 - i * .09) * (i === 14 ? 0 : 1); this.bp.set([x - s.x * w, y, z - s.z * w, x + s.x * w, y, z + s.z * w], i * 6); const j = (Math.random() - .5) * 30; x += s.x * j; z += s.z * j; y -= 15; } this.b.geometry.attributes.position.needsUpdate = true; }
  update(dt, cam, dyn) {
    const { G, P, snd, rayHit, groundAt, waterAt } = this.X, k = this.k = this.force || forecast(G.day, G.hour), t = { clear: 0, rain: .72, storm: 1, fog: 0 }[k]; this.r = Math.abs(this.r - t) < .004 ? t : damp(this.r, t, .5, dt); this.f = damp(this.f, k === 'fog' ? 1 : 0, .4, dt); this.bell = Math.max(0, this.bell - dt / 14); this.fl = Math.max(0, this.fl - dt * 3.2);
    U.uRain.value = this.r; const up = rayHit(P.x, P.y + 1.4, P.z, 0, 1, 0, 9) < 8.9 && P.car < 0; this.dry = up; this.m.material.uniforms.uCov.value = damp(this.m.material.uniforms.uCov.value, up ? 5.5 : 0, 6, dt); this.m.visible = this.r > .02; snd.rain(this.r * (up ? .55 : 1));
    if (k === 'storm' && this.r > .5 && (this.next -= dt) < 0) { this.next = 7 + Math.random() * 13; this.fl = 1; this.bolt(cam); const d = .4 + Math.random() * 1.8; setTimeout(() => snd.sfx('thunder', 1.1 - d * .25), d * 1000); this.X.thunder?.(); } this.b.visible = this.fl > .35; if (this.fl > .97 && Math.random() < .5) this.out = 1.6 + Math.random() * 1.6; this.out = Math.max(0, (this.out || 0) - dt); U.uPw.value = this.out > 0 ? (this.out < .5 && Math.sin(G.t * 60) > 0 ? .9 : .06) : 1; U.uGust.value = damp(U.uGust.value, this.r * (k === 'storm' ? 1 : .45), .6, dt);
    U.uMoon.value = [0, 1.45, 1.1, .75, .42, 0, -.42, -.75, -1.1, -1.45][G.day % 10] * (G.day % 10 === 0 ? 0 : 1); { const s = U.uStar.value; if (s.w >= 0) { s.w += dt / 1.1; if (s.w > 1) s.w = -1; } else if (U.uNight.value > .8 && this.r < .1 && Math.random() < dt / 22) { const a = Math.random() * 6.28; s.set(Math.sin(a), .55 + Math.random() * .5, Math.cos(a), 0); } }
    for (const f of [P, this.X.M]) if (f) { const w = this.r > .1 && f.car < 0 && !(f === P && up) ? this.r : 0, u = f.a.u.uWt; u.value = f.swim ? 1 : damp(u.value, w, w > u.value ? .35 : .09, dt); }
    if (this.r > .05) { for (let i = 0; i < 3; i++) if (Math.random() < this.r * dt * 34) { const a = Math.random() * 6.28, d = 1 + Math.random() * 8, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, w = waterAt(x, z); if (up && d < 5) continue; this.rings.push({ x, z, y: Math.max(w, groundAt(x, z, P.y + 1.2)) + .035, t: 0 }); } } const b = lerp(.5, .3, U.uNight.value); this.rings = this.rings.filter(q => { q.t += dt / .38; if (q.t > 1) return false; dyn.add(q.x, q.y, q.z, b * (1 - q.t), b * 1.08 * (1 - q.t), b * 1.2 * (1 - q.t), .05 + q.t * .2, 4); return true; });
    this.clock();
  }
  tone() { // after setTime: a grey, close sky
    const g = Math.min(1, this.r * 1.15), f = Math.max(this.f, this.bell * .8, .30 * smooth(5.4, 6.3, this.X.G.hour) * (1 - smooth(7.4, 8.8, this.X.G.hour))), n = U.uNight.value, mute = (u, k, c) => { const v = u.value, l = (v.x * .3 + v.y * .5 + v.z * .2) * k; v.set(lerp(v.x, l * c[0], g), lerp(v.y, l * c[1], g), lerp(v.z, l * c[2], g)); }; if (g > .01) { mute(U.uTop, .74, [.86, .97, 1.16]); mute(U.uHor, .78, [.92, 1, 1.1]); mute(U.uFog, .80, [.90, .99, 1.12]); mute(U.uSky, .80, [.90, 1, 1.14]); mute(U.uGnd, .78, [.95, 1, 1.05]); U.uSunCol.value.multiplyScalar(1 - .72 * g * (1 - n)); U.uGlow.value.multiplyScalar(1 - .8 * g); U.uShOn.value *= 1 - .75 * g; }
    U.uFogD.value *= 1 + this.r * .55 + f * 4.4; if (f > .01) { const c = U.uFog.value; c.lerp(V3(.74, .78, .84).multiplyScalar(lerp(1, .30, n)), f * .85); U.uTop.value.lerp(c, f * .55); U.uHor.value.lerp(c, f * .8); U.uShOn.value *= 1 - f * .6; } if (this.fl > 0) { const q = this.fl * this.fl; U.uSky.value.addScalar(q * .55); U.uTop.value.add(V3(.28 * q, .3 * q, .45 * q)); U.uHor.value.addScalar(q * .3); }
  }
  clock() { // the evening goes step by step
    const { G } = this.X, h = G.hour, o = this.h; this.h = h; if (o === null || h < o || h - o > .12 || G.hourTo !== undefined) return; const at = q => o < q && h >= q; for (const q of [18, 18.5, 19, 19.5, 19.83, 20, 5.6]) if (at(q)) this.X.evening(q);
    this.hush = h > 19.8 && h < 20 ? 1 : 0;
  }
}
