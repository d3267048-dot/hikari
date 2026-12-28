// Hand-drawn effects: eight pictures in a row, turned to the eye, one draw call for all of them.
import * as THREE from 'three';
import { U, std } from './gfx.js';

export const FL = { fire: 0, torch: 1, smoke: 2, slash: 3, jet: 4, swirl: 5, poof: 6, bolt: 7, art: 8 }, ART = { star: 0, water: 1, heal: 2, spark: 3, wind: 4 };
const MAX = 220, K = 13;
export class Flip {
  constructor(scene) {
    const q = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); this.a = new Float32Array(MAX * K); this.n = 0; const b = this.b = new THREE.InstancedInterleavedBuffer(this.a, K); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iF', new THREE.InterleavedBufferAttribute(b, 4, 8)); g.setAttribute('iH', new THREE.InterleavedBufferAttribute(b, 1, 12));
    const t = this.t = new THREE.TextureLoader().load('models/flip.webp' + (window.VER || '')); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = true;
    this.m = new THREE.Mesh(g, std({ uniforms: { ...U, uTex: { value: t } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iP,iC,iF; attribute float iH; uniform float uFogD; varying vec2 vU; varying vec4 vC; varying float vA; void main(){ vec2 p=position.xy; vU=(vec2(p.x+.5,.5-p.y)*.97+.015+vec2(iF.x,iF.y))/vec2(8.,9.); vU.y=1.-vU.y; float c=cos(iF.z),s=sin(iF.z); p=vec2(p.x*c-p.y*s,p.x*s+p.y*c)*iP.w; p.y*=iH; vec3 d=cameraPosition-iP.xyz; float l=length(d); vec3 r=normalize(vec3(d.z,0.,-d.x)),u=mix(vec3(0.,1.,0.),normalize(cross(d,r)),step(.5,iF.w)); vC=iC*exp(-pow(l*uFogD,1.6)); vA=iF.w<0.||iF.w>1.5?1.:0.; gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+r*p.x+u*p.y+d/l*.15,1.); }`,
      fragmentShader: `uniform sampler2D uTex; varying vec2 vU; varying vec4 vC; varying float vA; void main(){ vec4 t=texture(uTex,vU); if(t.a<.01)discard; gl_FragColor=vec4(t.rgb*vC.rgb,t.a*(1.-vA*.85))*vC.a; }` })); this.m.frustumCulled = false; this.m.renderOrder = 6; g.instanceCount = 0; scene.add(this.m); this.l = [];
  }
  // one picture for this frame. o: c colour, a opacity, r turn, h height, face: turn up to the eye too, add: glows
  put(x, y, z, s, row, f, o = {}) { if (this.n >= MAX) return; const c = o.c || W; this.a.set([x, y, z, s, c[0], c[1], c[2], o.a ?? 1, Math.max(0, Math.min(7, Math.floor(f))), row, o.r || 0, o.add ? 2 : o.face ? 1 : 0, o.h || 1], this.n++ * K); }
  // plays by itself: seconds, drift, growth
  play(row, x, y, z, s, L = .5, o = {}) { if (this.l.length < 140) this.l.push({ row, x, y, z, s, L, t: 0, ...o }); }
  art(k, x, y, z, s, L = .4, o) { this.play(FL.art, x, y, z, s, L, { still: ART[k], face: 1, fade: 1, gr: .35, ...o }); } // a single painted picture
  update(dt) { this.l = this.l.filter(q => { q.t += dt; if (q.t < 0) return true; const u = q.t / q.L; if (u >= 1) return false; q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt; q.z += (q.vz || 0) * dt; this.put(q.x, q.y, q.z, q.s * (1 + (q.gr || 0) * u), q.row, q.still !== undefined ? q.still : q.loop ? (q.t * 14 + (q.f0 || 0)) % 8 : u * 8, { ...q, a: (q.a ?? 1) * (q.fade ? Math.min(1, (1 - u) * 2.2) : 1), r: (q.r || 0) + (q.w || 0) * q.t }); return true; }); }
  end() { this.g.instanceCount = this.n; this.b.needsUpdate = this.n > 0; this.m.visible = this.n > 0; this.n = 0; }
}
const W = [1, 1, 1];
