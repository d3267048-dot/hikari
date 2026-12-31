// Painted cloth of the Crane village: banners on the gate and the wall, curtains, archery targets. One draw call.
import * as THREE from 'three';
import { U, std, COMMON } from './gfx.js';

export const FLAGS = []; // x, y of the top, z, turn, width, height, picture, how much it waves
export function cloth(scene) {
  if (!FLAGS.length) return; const P = [], T = [], N = [], I = [], w = 4, h = 5;
  for (const [x, y, z, r, W, H, k, m = 1] of FLAGS) { const o = P.length / 3, c = Math.cos(r), s = Math.sin(r); for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = (i / w - .5) * W; P.push(x + c * a, y - j / h * H, z - s * a); T.push((k + .004 + i / w * .992) / 3, 1 - j / h, m * (j / h) ** 1.5); N.push(s, 0, c); } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = o + j * (w + 1) + i; I.push(q, q + w + 1, q + 1, q + 1, q + w + 1, q + w + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere();
  const t = new THREE.TextureLoader().load('models/tex/cloth.webp' + (window.VER || '')); t.anisotropy = 4;
  const m = new THREE.Mesh(g, std({ uniforms: { ...U, uMap: { value: t } }, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; attribute vec3 aT; varying vec2 vU; varying vec3 vW,vN; void main(){ vU=aT.xy; float a=uTime*2.1+position.x*.7+position.z*.9+aT.x*9.; vec3 p=position+normal*(sin(a)*.13+.10)*aT.z; vN=normalize(normal+vec3(normal.z,0.,-normal.x)*cos(a)*.35*aT.z); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: COMMON + `uniform sampler2D uMap; varying vec2 vU; varying vec3 vW,vN; void main(){ if(VEIL(vW))discard; vec3 n=normalize(vN); if(dot(n,cameraPosition-vW)<0.)n=-n; vec3 c=texture(uMap,vU).rgb; float l=smoothstep(-.02,.24,dot(n,uSun))*shadow(vW,n); c*=mix(uGnd,uSky,n.y*.5+.5)+uSunCol*l*.85; gl_FragColor=vec4(fog(c,vW),1.); }` }));
  m.matrixAutoUpdate = false; scene.add(m);
}
