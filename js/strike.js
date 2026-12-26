// Hand-drawn looking fight effects: sword arcs, impact stars, dust. All cut out with hard edges, no soft glow.
import * as THREE from 'three';
import { U, V3 } from './gfx.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = V3(), P = V3(), E = new THREE.Euler();
const mesh = (scene, g, n, vs, fs) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('iA', a); g.setAttribute('iC', c); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: fs }), n); m.frustumCulled = false; m.count = 0; m.renderOrder = 5; scene.add(m); return { m, a, c, n, l: [] }; };
const HEAD = `varying vec2 vU; varying vec4 vA; varying vec3 vC; uniform sampler2D uNoise;`;
export class Strikes {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), p = [], u = [], ix = [], N = 28; for (let i = 0; i <= N; i++) { const t = i / N, a = (t - .5) * 3.3; for (const r of [.62, 1.95]) { p.push(Math.sin(a) * r, 0, Math.cos(a) * r); u.push(t, r > 1 ? 1 : 0); } if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    this.s = mesh(scene, g, 8, `attribute vec4 iA; attribute vec3 iC; ${HEAD} void main(){ vU=uv; vA=iA; vC=iC; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`,
      `${HEAD} void main(){ float t=vA.x,h=min(1.,t*2.4),u=vU.x,tail=smoothstep(.25,1.,t)*1.05; float q=(u-tail)/max(h-tail,.001); if(q<0.||q>1.)discard; float w=pow(q,.75)*pow(1.-q,.22)*1.18; float v=1.-vU.y; float n=texture(uNoise,vec2(vU.y*1.7+vA.y,u*.16+vA.y)).r; float e=v/max(w,.001); float cut=1.-smoothstep(.0,.03,e-1.+(n-.5)*.9*(1.-q*.5)); if(cut<.5)discard; vec3 c=e<.16?vC*.35:e<.52+(n-.5)*.5?vec3(1.):mix(vec3(1.),vC,.85); float al=e<.52?.96:.78; gl_FragColor=vec4(c*1.25,al*step(n*.9,1.15-t*.5)); }`);
    const bb = `attribute vec4 iA; attribute vec3 iC; ${HEAD} void main(){ vU=position.xy; vA=iA; vC=iC; vec4 v=viewMatrix*vec4(instanceMatrix[3].xyz,1.); float s=instanceMatrix[0][0],a=iA.y; v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*s; v.z+=iA.w; gl_Position=projectionMatrix*v; }`;
    this.b = mesh(scene, new THREE.PlaneGeometry(2, 2), 10, bb, `${HEAD} float h(float x){return fract(sin(x*91.7)*4371.3);} void main(){ float t=vA.x; vec2 p=vU; float r=length(p),a=atan(p.y,p.x); float k=11.,id=floor(a/6.2832*k+.5),f=abs(fract(a/6.2832*k+.5)-.5)*2.; id=mod(id+k,k); float L=mix(.45,1.,h(id+vA.y*7.)); float grow=smoothstep(0.,.22,t)*(1.-.15*t); float spike=mix(.24,L,pow(1.-f,2.2))*grow; float hole=smoothstep(.35,1.,t)*1.02; float d=spike-r; if(d<0.||r<hole*spike)discard; vec3 c=d<.035?vec3(.16,.05,.06):d<.13?vC:d<.24?mix(vC,vec3(1.,.93,.5),.75):vec3(1.); gl_FragColor=vec4(c*1.2,1.); }`);
    this.d = mesh(scene, new THREE.PlaneGeometry(2, 2), 40, bb, `${HEAD} uniform vec3 uSky,uSunCol; void main(){ float t=vA.x; vec2 p=vU; float r=length(p); float n=texture(uNoise,p*.21+vA.z).r-.5; float e=.72+n*.75-r; float er=texture(uNoise,p*.33+vA.z*1.7).r; if(e<0.||er<t*1.15-.28)discard; float lit=step(.0,p.y*.8+p.x*.25+n*.9); vec3 c=vC*(uSky*.75+.25+uSunCol*(.25+.5*lit)); if(e<.05)c*=.62; gl_FragColor=vec4(c,.92); }`);
  }
  push(k, o) { const l = this[k].l; if (l.length >= this[k].n) l.shift(); l.push({ t: 0, ...o }); }
  // n: 0 and 1 are flat swings from either side, 2 comes down from above
  slash(f, n, c, big = 1) { this.push('s', { f, n: n % 3, c, L: n % 3 === 2 ? .34 : .27, big, q: Math.random() }); }
  star(x, y, z, s, c = [1, .35, .12]) { this.push('b', { x, y, z, s, c, L: .24, q: Math.random() * 6 }); }
  dust(x, y, z, s = .5, n = 1, c = [.93, .88, .80]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = n > 1 ? 1.6 : .3; this.push('d', { x: x + Math.cos(a) * .15, y: y + s * .35, z: z + Math.sin(a) * .15, vx: Math.cos(a) * v, vz: Math.sin(a) * v, s: s * (.7 + Math.random() * .6), c, L: .5 + Math.random() * .25, q: Math.random() * 6 }); } }
  update(dt) {
    for (const k of ['s', 'b', 'd']) { const o = this[k]; let n = 0; o.l = o.l.filter(e => (e.t += dt / e.L) < 1); for (const e of o.l) {
      if (k === 's') { const f = e.f; E.set(e.n === 2 ? 0 : -.12, f.r, 0, 'YXZ'); Q.setFromEuler(E); E.set(0, 0, e.n === 2 ? 1.45 : e.n ? -.42 : .38); Q2.setFromEuler(E); Q.multiply(Q2); S.setScalar(.95 * e.big); if (e.n === 1) S.x *= -1; P.set(f.x + Math.sin(f.r) * .15, f.y + 1.08 * (f.a?.scale || 1), f.z + Math.cos(f.r) * .15); M.compose(P, Q, S); o.a.setXYZW(n, e.t, e.q, 0, 0); }
      else if (k === 'b') { M.makeScale(e.s, e.s, e.s).setPosition(e.x, e.y, e.z); o.a.setXYZW(n, e.t, e.q, 0, .6); }
      else { e.x += e.vx * dt * (1 - e.t); e.z += e.vz * dt * (1 - e.t); e.y += dt * .35; const s = e.s * (.55 + .75 * Math.sqrt(e.t)); M.makeScale(s, s, s).setPosition(e.x, e.y, e.z); o.a.setXYZW(n, e.t, e.q, e.q * .37, 0); }
      o.m.setMatrixAt(n, M); o.c.setXYZ(n++, ...e.c); } o.m.count = n; if (n) { o.m.instanceMatrix.needsUpdate = o.a.needsUpdate = o.c.needsUpdate = true; } }
  }
}
