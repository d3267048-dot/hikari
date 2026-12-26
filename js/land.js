// The country outside the city as it is drawn: hills, water, grass, woods, places.
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, TAU, sees, hex } from './util.js';
import { COMMON, SWAY, std, U, V3, L, quality } from './gfx.js';
import { T as TL } from './green.js';
import { geo, farCopy } from './props.js';
import { shape, H, ROAD, WET, WOOD, PINK, N, O, C, WATER, inCity, land, slope, at, noise, PLACE, FALL, DECK } from './terrain.js';

const HG = `uniform highp sampler2D uHt; float ht(vec2 p){ vec2 f=clamp((p-(${O.toFixed(1)}))/${C.toFixed(1)},0.,${(N - 1.01).toFixed(2)}); ivec2 i=ivec2(f); f-=vec2(i); float a=texelFetch(uHt,i,0).r,d=texelFetch(uHt,i+1,0).r,b=texelFetch(uHt,i+ivec2(1,0),0).r,c=texelFetch(uHt,i+ivec2(0,1),0).r; if(abs(b-c)<abs(a-d))return f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y); return f.x>f.y?a+(b-a)*f.x+(d-b)*f.y:a+(d-c)*f.x+(c-a)*f.y; }`;
const TINT = `vec3 meadow(vec3 g,float big,float wood){ g=mix(vec3(dot(g,vec3(.3,.5,.2))),g,.80); g*=mix(vec3(.74,.92,.70),vec3(1.06,.98,.76),smoothstep(.36,.62,big)); return g*mix(vec3(1.),vec3(.62,.78,.62),wood*.75); }`;
// far hills keep a trace of their own colour, so the ridges stay visible as blue silhouettes
const FAR = `vec3 haze(vec3 c,vec3 w){ vec3 d=w-cameraPosition; float l=length(d); d/=l; float f=min(1.-exp(-pow(l*uFogD,1.6)),mix(1.,.80,smoothstep(6.,46.,w.y))-.22*smoothstep(20.,70.,cameraPosition.y)); float g=pow(max(dot(d,uSun),0.),5.); return mix(c,mix(mix(uFog,uTop*.7+uFog*.25,.42*smoothstep(10.,90.,w.y)),uGlow,g*.6),f); }`;

function groundMaterial() {
  return std({ uniforms: { ...U, uLy: { value: V3(L.grass, L.dirt, 0) } }, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: `attribute vec4 aA; varying vec3 vW,vN; varying vec4 vA; void main(){ vW=position; vN=normal; vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: COMMON + FAR.replace('vec3 haze', 'uniform vec3 uTop; vec3 haze') + TINT + `uniform sampler2DArray uTex; uniform vec3 uLy; varying vec3 vW,vN; varying vec4 vA;
      void main(){ if(vW.x<-460.&&vW.x>-500.&&abs(vW.z+120.)<4.9&&vW.y>4.6&&vW.y<14.6)discard; /* railway tunnel */ vec3 n=normalize(vN); float big=texture(uNoise,vW.xz*.0063).r,mid=texture(uNoise,vW.xz*.041).r; float st=1.-n.y;
        vec3 c=meadow(texture(uTex,vec3(vW.xz/8.,uLy.x)).rgb,big,vA.y); float pet=texture(uNoise,vW.xz*.11).r+texture(uNoise,vW.xz*.47).r*.6; c=mix(c,vec3(1.,.74,.84)*(.80+.2*mid),vA.z*smoothstep(.76,.82,pet)*.9);
        vec2 q=abs(n.x)>abs(n.z)?vW.zy:vW.xy; float s1=texture(uNoise,q*vec2(.016,.052)+.31).r,s2=texture(uNoise,q*vec2(.05,.021)).r; vec3 rock=mix(vec3(.46,.42,.45),vec3(.80,.74,.67),smoothstep(.40,.44,s1)*.55+smoothstep(.52,.55,s2)*.45); float fw=fwidth(s1)+fwidth(s2); rock*=1.-.42*(1.-smoothstep(.004,.010+fw*.5,abs(s1-.47)))*(1.-smoothstep(.01,.05,fw)); rock=mix(rock,vec3(.52,.68,.32),smoothstep(.56,.62,mid)*(1.-smoothstep(.5,.7,st))*.7);
        float rk=smoothstep(.20,.27,st+(mid-.5)*.22+smoothstep(56.,96.,vW.y)*.10); c=mix(c,rock,rk);
        c=mix(c,vec3(.95,.97,1.02),smoothstep(88.,92.,vW.y+(mid-.5)*34.-st*26.));
        float wet=vA.w*20.-4.; float sand=1.-smoothstep(-.35,-.05,vW.y+(mid-.5)*.5-.10*step(4.,wet)); c=mix(c,mix(vec3(.93,.84,.62),vec3(.60,.55,.44),smoothstep(-1.1,-1.7,vW.y)),sand*(1.-rk*.6));
        float rd=vA.x*16.-4.+(mid-.5)*2.6; vec3 dirt=texture(uTex,vec3(vW.xz/6.,uLy.y)).rgb*vec3(1.02,.95,.86); float on=1.-smoothstep(-.12,.12,rd); c=mix(c,c*.72,(1.-smoothstep(.1,.75,rd))*(1.-on)); c=mix(c,dirt*(.90+.16*smoothstep(-.4,-2.,rd)),on);
        float lit=smoothstep(-.02,.24,dot(n,uSun))*shadow(vW,n); c*=mix(uGnd,uSky,n.y*.5+.5)+uSunCol*lit; c+=c*uNight*.12; gl_FragColor=vec4(haze(c,vW),1.); }` });
}
function waterMaterial() {
  return std({ uniforms: U, vertexShader: `attribute float aD; varying vec3 vW; varying float vD; void main(){ vW=position; vD=aD; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: COMMON + HG + `uniform vec3 uTop; varying vec3 vW; varying float vD; void main(){ vec3 d=normalize(cameraPosition-vW); vec2 p=vW.xz; float dp=vD>0.?vD:(p.x>-367.9&&p.y>-367.9&&p.x<368.&&p.y<368.?3.:vW.y-ht(p)); if(dp<0.)discard;
      float n1=texture(uNoise,p*.034+vec2(uTime*.009,uTime*.004)).r,n2=texture(uNoise,p*.081-vec2(uTime*.011,-uTime*.006)).r; float n=n1*.55+n2*.45; float fr=pow(1.-max(d.y,0.),3.);
      vec3 lt=uSky+uSunCol*.62; vec3 c=mix(vec3(.30,.66,.62),vec3(.07,.30,.42),smoothstep(.2,2.6,dp))*lt; c=mix(c,vec3(.80,.74,.54)*lt,(1.-smoothstep(.0,.75,dp))*.55);
      c=mix(c,mix(uFog,uTop,.45),.10+fr*.62); float dist=length(cameraPosition-vW),aa=clamp(dist*.0011,.004,.05); float w=smoothstep(.545-aa,.55+aa,n)-smoothstep(.572-aa,.577+aa,n); c+=w*.34*(1.-smoothstep(60.,240.,dist))*(uSunCol*.7+uSky*.35)*(1.-uNight*.6);
      vec3 r=reflect(-d,normalize(vec3((n1-.5)*.55,1.,(n2-.5)*.55))); c+=uSunCol*smoothstep(.985,.993,dot(r,uSun))*.9*uShOn;
      float e=dp+(n2-.5)*.7,wv=fract(e*1.15-uTime*.16); float fo=(1.-smoothstep(.16,.24,e))+(1.-smoothstep(1.0,1.8,dp))*smoothstep(.80,.84,wv)*(1.-smoothstep(.93,.96,wv))*.75; c=mix(c,vec3(.97,.99,1.)*lt*.98,clamp(fo,0.,1.)*(1.-smoothstep(120.,260.,dist)*.6));
      c+=cityTint(vW*3.)*uNight*smoothstep(.52,.68,n)*.4*step(-520.,p.x)*step(-520.,p.y); gl_FragColor=vec4(fog(c,vW),1.); }` });
}
function fallMaterial() { return std({ uniforms: U, side: THREE.DoubleSide, vertexShader: `varying vec3 vW; varying vec2 vU; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: COMMON + `varying vec3 vW; varying vec2 vU; void main(){ float s=texture(uNoise,vec2(vU.x*.34,vU.y*.016-uTime*.17)).r,t=texture(uNoise,vec2(vU.x*.9+.3,vU.y*.03-uTime*.26)).r; float e=min(vU.x,1.-vU.x)+(t-.5)*.16; if(e<.03)discard; vec3 c=mix(vec3(.42,.74,.84),vec3(.80,.94,.98),smoothstep(.44,.48,s)); c=mix(c,vec3(1.),smoothstep(.54,.57,t)); c=mix(vec3(1.),c,smoothstep(.05,.14,e)); gl_FragColor=vec4(fog(c*(uSky*.85+uSunCol*.55),vW),1.); }` }); }

// ---------- grass and flowers: patches that live on the graphics chip and always surround the camera ----------
class Meadow {
  constructor(tex) {
    this.S = 1.35; const p = [], u = [], ix = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + .3, c = Math.cos(a), s = Math.sin(a), ox = (k - 1) * .42, oz = (k % 2 - .5) * .5, b = p.length / 3; for (const [e, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(ox + c * e * .62, h, oz + s * e * .62); u.push(e * .5 + .5, h); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); const l = []; for (let j = -36; j <= 36; j++) for (let i = -36; i <= 36; i++) l.push([i, j, i * i + j * j]); l.sort((a, b) => a[2] - b[2]); this.l = l; g.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap(v => [v[0], v[1]])), 2)); g.instanceCount = 0;
    this.u = { ...U, uLeaf: { value: tex }, uR: { value: 30 } };
    this.m = new THREE.Mesh(g, std({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `attribute vec2 aO; uniform float uTime,uR; uniform vec3 uMe; uniform sampler2D uNoise; uniform sampler2D uMk; varying vec3 vW,vC; varying vec2 vU; varying float vH; ${HG} ${SWAY} ${TINT}
      float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec2 c=aO+floor(cameraPosition.xz/1.35); float a=hs(c),b=hs(c+17.3),r=hs(c+41.9),k=hs(c+63.1); vec2 w=(c+.5+(vec2(a,b)-.5)*.9)*1.35; vec4 m=texelFetch(uMk,ivec2((w-(${O.toFixed(1)}))/${C.toFixed(1)}+.5),0); float d=distance(w,cameraPosition.xz); float s=smoothstep(uR,uR-9.,d);
        if(m.r<=r||s<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; } bool fl=k<m.g*.5; float g=k*6.283,co=cos(g),si=sin(g); vec3 p=vec3(position.x*co-position.z*si,0.,position.x*si+position.z*co)*(.95+a*.5); p.xz+=w; float gy=ht(p.xz); float h=position.y*(fl?.62+b*.2:.34+b*.34)*s*mix(.6,1.,smoothstep(0.,.6,m.r)); vH=position.y;
        p.y=gy+h; vec2 dm=p.xz-uMe.xz; float l=length(dm); p.xz+=dm/(l+.01)*smoothstep(1.1,.2,l)*h*.7; p.y-=smoothstep(1.,.1,l)*h*.4; p=sway(p,h*1.5);
        vec2 t=fl?vec2(3.,0.):vec2(2.,0.); vU=vec2((t.x+.012+uv.x*.976)/4.,1.-(1.-.012-uv.y*.976)/2.); float big=textureLod(uNoise,w*.0063,0.).r; vC=fl?vec3(1.06):meadow(mix(vec3(.60,.88,.34),vec3(.76,1.,.42),b),big,m.b)*1.02; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + `uniform sampler2D uLeaf; varying vec3 vW,vC; varying vec2 vU; varying float vH; void main(){ vec4 t=texture(uLeaf,vU); if(t.a<.42)discard; vec3 b=vC*t.rgb*mix(.90,1.14,vH); float sh=shadow(vW,vec3(0.,1.,0.)); vec3 c=b*(uSky*1.02+uSunCol*mix(.30,1.,sh)*.92); vec3 d=normalize(vW-cameraPosition); c+=b*uGlow*pow(max(dot(d,uSun),0.),3.)*.5*(1.-uNight)*vH*sh; gl_FragColor=vec4(fog(c,vW),1.); }` })); this.m.frustumCulled = false; this.m.renderOrder = -2.5;
  }
  update(on, r) { this.m.visible = on; if (!on) return; r = Math.min(r, 36 * this.S); if (r !== this.r) { this.r = r; this.u.uR.value = r; const q = (r / this.S) ** 2; let n = this.l.findIndex(v => v[2] > q); this.g.instanceCount = n < 0 ? this.l.length : n; } }
}

// ---------- woods: thousands of trees in squares of 64 m, each frame only the visible ones are listed ----------
const SQ = 64, NS = 28, COL = { green: [[.62, .92, .30], [.52, .86, .30], [.72, .94, .34]], deep: [[.40, .76, .36], [.34, .70, .40]], pink: [[1, .76, .86], [1, .83, .90], [1, .90, .94], [1, .72, .83]], maple: [[1, .56, .20], [1, .40, .22], [1, .72, .26]] }, BK = { pink: [.42, .27, .25], green: [.50, .36, .25], deep: [.42, .32, .25], maple: [.44, .30, .24] };
class Woods {
  constructor(G, grove, mat, solid) {
    this.sq = Array.from({ length: NS * NS }, () => []); this.all = []; this.pool = {}; this.set = {}; this.solid = solid; this.near = {};
    const far = c => { const g = geo[c]; return g; }, P = (k, g, m, cap) => { const o = new THREE.InstancedMesh(g, m, cap); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.count = 0; o.renderOrder = k[0] === 'c' ? -3 : -4; G.add(o); return this.pool[k] = { o, n: 0, cap }; };
    // species: what to draw near, further away and far off; w: trunk colour, c: crown colour
    const leafy = (kind, m) => { const id = kind + m; const crown = grove.crownG[(kind === 'deep' ? 'green' : kind) + m] ??= grove.crown(m, kind), gm = grove.mat[kind === 'pink' || kind === 'maple' ? kind : 'leaf'], W = ['w' + m + '0', 'w' + m + '1'], K = (kind === 'deep' ? 'green' : kind) + m; W.forEach((k, i) => this.pool[k] ?? P(k, grove.woodG[m][i], grove.wood, 420)); ['c' + K + '0', 'c' + K + '1'].forEach((k, i) => this.pool[k] ?? P(k, crown[i], gm, 420)); this.pool.far ?? P('far', far('treeF'), mat, 2200); this.set[id] = { l: [[W[0], 'c' + K + '0'], [W[1], 'c' + K + '1'], ['far']], d: [30, 78], r: 5, bark: BK[kind], parts: [W[0], 'c' + K + '0'] }; };
    for (const [k, m] of [['green', 3], ['green', 0], ['deep', 3], ['pink', 0], ['pink', 1], ['maple', 1]]) leafy(k, m);
    const model = (id, a, b, d, capA, capB, r) => { P('m' + id, geo[a], mat, capA); P('f' + id, typeof b === 'string' ? geo[b] : b, mat, capB); this.set[id] = { l: [['m' + id], ['f' + id], ['f' + id]], d: [d, d], r, bark: null, parts: ['m' + id] }; };
    model('cedar', 'cedarA', 'cedarF', 62, 500, 2600, 4); model('pine', 'pineA', 'pineF', 44, 300, 900, 4); model('bamboo', 'bambooA', 'bambooF', 24, 120, 700, 2.5); model('bush', 'bushA', farCopy(geo.bushA, .02), 26, 300, 500, 1.5); model('rock', 'rockA', 'rockA', 60, 300, 500, 2.5); model('slab', 'rockB', 'rockB', 60, 300, 500, 2.5); model('spire', 'spireA', 'spireA', 60, 60, 160, 6);
  }
  add(id, x, z, s, o = {}) {
    const S = this.set[id], y = o.y ?? land(x, z) - .05, R = this.R, r = o.r ?? R() * TAU, c = o.c || (COL[id.replace(/\d/, '')] ? R.pick(COL[id.replace(/\d/, '')]) : [1, 1, 1].map(() => .93 + R() * .14)), t = { id, x, y, z, s, r, c, kind: id.replace(/\d/, ''), m4: new THREE.Matrix4().makeRotationY(r).scale(V3(s, s * (.92 + R() * .18), s)).setPosition(x, y, z) }; const sq = this.sq[clamp(Math.floor((z - O) / SQ), 0, NS - 1) * NS + clamp(Math.floor((x - O) / SQ), 0, NS - 1)]; sq.push(t); this.all.push(t);
    if (o.w !== 0) { const w = o.w ?? (id === 'bamboo' ? 1.1 : .42) * s; t.b = this.solid(x, z, w, w, o.h ?? 6, y - .5); t.b.land = 1; if (o.brk) t.brk = 1; } return t;
  }
  busy(x, z, r) { const i = clamp(Math.floor((x - O) / SQ), 0, NS - 1), j = clamp(Math.floor((z - O) / SQ), 0, NS - 1); for (const t of this.sq[j * NS + i]) if (Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r) return true; return false; }
  // the ones around a point, sorted by kind; the sun shadows ask for them
  around(x, z, r) { for (const k in this.near) this.near[k].length = 0; const i0 = clamp(Math.floor((x - r - O) / SQ), 0, NS - 1), i1 = clamp(Math.floor((x + r - O) / SQ), 0, NS - 1), j0 = clamp(Math.floor((z - r - O) / SQ), 0, NS - 1), j1 = clamp(Math.floor((z + r - O) / SQ), 0, NS - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const t of this.sq[j * NS + i]) if (!t.dead && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r) { const p = this.set[t.id].parts; for (const k of p) this.near[k]?.push(t); } }
  update(cam, far) {
    const P = this.pool; for (const k in P) P[k].n = 0; const put = (k, t, c, q) => { const p = P[k]; if (p.n >= p.cap) return; const a = p.o.instanceMatrix.array, e = t.m4.elements, o = p.n * 16; for (let i = 0; i < 16; i++) a[o + i] = e[i]; if (q < 1) for (let i = 0; i < 11; i++) a[o + i] *= q; const b = p.o.instanceColor.array, u = p.n * 3; b[u] = c[0]; b[u + 1] = c[1]; b[u + 2] = c[2]; p.n++; }, W1 = [1, 1, 1];
    const ci = Math.floor((cam.x - O) / SQ), cj = Math.floor((cam.z - O) / SQ), n = Math.ceil(far / SQ); for (let j = Math.max(0, cj - n); j <= Math.min(NS - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(NS - 1, ci + n); i++) { const l = this.sq[j * NS + i]; if (!l.length) continue; const x = O + (i + .5) * SQ - cam.x, z = O + (j + .5) * SQ - cam.z; if (Math.hypot(x, z) > far + 46 || !sees(x, z, 50)) continue;
      for (const t of l) { if (t.dead) continue; const dx = t.x - cam.x, dz = t.z - cam.z, d = Math.sqrt(dx * dx + dz * dz), S = this.set[t.id]; if (d > far || !sees(dx, dz, S.r * t.s)) continue; const near = d / Math.max(1, t.s * .8), q = near < S.d[0] ? 0 : near < S.d[1] ? 1 : 2, g = d > far - 45 ? (far - d) / 45 : 1, k = S.l[q]; if (q === 2 || !S.bark) put(k[0], t, t.c, g); else { put(k[0], t, S.bark, g); put(k[1], t, t.c, g); } } }
    for (const k in P) { const { o, n } = P[k]; o.count = n; o.visible = n > 0; if (!n) continue; for (const [a, w] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
  }
}

export class Land {
  constructor(G, grove, mat, solid) {
    shape(); this.G = G; const pos = new Float32Array(N * N * 3), nor = new Int8Array(N * N * 4), aA = new Uint8Array(N * N * 4), mk = new Uint8Array(N * N * 4), b = v => clamp(v) * 255 | 0;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = O + i * C, z = O + j * C, h = H[k]; pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; const a = H[j * N + Math.max(0, i - 1)], d = H[j * N + Math.min(N - 1, i + 1)], e = H[Math.max(0, j - 1) * N + i], f = H[Math.min(N - 1, j + 1) * N + i], gx = (a - d) / (2 * C), gz = (e - f) / (2 * C), l = Math.hypot(gx, 1, gz), up = 1 / l; nor[k * 4] = gx / l * 127; nor[k * 4 + 1] = up * 127; nor[k * 4 + 2] = gz / l * 127; aA[k * 4] = b((ROAD[k] + 4) / 16); aA[k * 4 + 1] = b(WOOD[k]); aA[k * 4 + 2] = b(PINK[k]); aA[k * 4 + 3] = b((WET[k] + 4) / 20);
      const wet = WET[k], g = inCity(x, z) || h > 70 || h < WATER + .5 ? 0 : (1 - smooth(.16, .24, 1 - up)) * smooth(.4, 1.6, ROAD[k]) * smooth(2, 5, wet) * (1 - WOOD[k] * .45), F = Math.hypot(x - PLACE.bloom.x, z - PLACE.bloom.z) / 58; mk[k * 4] = b(g * .96); mk[k * 4 + 1] = b(Math.max(smooth(.63, .74, noise(x / 34 + 7, z / 34)) * .55, 1.15 - F * 1.1) * (1 - WOOD[k] * .7)); mk[k * 4 + 2] = b(WOOD[k]); mk[k * 4 + 3] = b(PINK[k]); }
    const ht = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); ht.needsUpdate = true; U.uHt.value = ht; const mt = new THREE.DataTexture(mk, N, N); mt.needsUpdate = true; U.uMk.value = mt; this.mk = mk;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 4, true)); this.ix = new Uint32Array(260000); g.setIndex(new THREE.BufferAttribute(this.ix, 1)); g.index.setUsage(THREE.DynamicDrawUsage); this.m = new THREE.Mesh(g, groundMaterial()); this.m.frustumCulled = false; this.m.renderOrder = -2; this.m.matrixAutoUpdate = false; G.add(this.m);
    // water: one flat sheet for sea, river and lake, small ones for the hot spring and the rice fields
    this.ponds = []; this.woods = new Woods(G, grove, mat, solid); this.meadow = new Meadow(grove.tex); G.add(this.meadow.m); this.key = '';
  }
  pond(x, z, rx, rz, y, d = .7, round = true) { this.ponds.push({ x, z, rx, rz, y, d, round }); }
  water() {
    const p = [], d = [], tri = (a, b, c, k) => { for (const v of [a, b, c]) { p.push(...v); d.push(k); } }, y = WATER, q = (x0, z0, x1, z1) => { tri([x0, y, z0], [x0, y, z1], [x1, y, z1], -1); tri([x0, y, z0], [x1, y, z1], [x1, y, z0], -1); }, M = -368; q(O, O, 624, M); q(O, M, M, 624); q(M, 114, 368, 126); q(M, 368, 368, 624); q(368, M, 624, 624); for (const [a, b, c, e] of [[624, -1500, 2200, 2200], [O, 624, 624, 2200]]) { tri([a, y, b], [a, y, e], [c, y, e], 7); tri([a, y, b], [c, y, e], [c, y, b], 7); }
    for (const o of this.ponds) if (o.round) for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, b = (i + 1) / 18 * TAU, f = t => [o.x + Math.cos(t) * o.rx, o.y, o.z + Math.sin(t) * o.rz]; tri([o.x, o.y, o.z], f(b), f(a), o.d); } else { const { x, z, rx, rz } = o; tri([x - rx, o.y, z - rz], [x - rx, o.y, z + rz], [x + rx, o.y, z + rz], o.d); tri([x - rx, o.y, z - rz], [x + rx, o.y, z + rz], [x + rx, o.y, z - rz], o.d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 1)); const m = new THREE.Mesh(g, waterMaterial()); m.frustumCulled = false; m.renderOrder = -1.5; this.G.add(m);
    { // the falls: the stream on the plateau, the lip, the sheet
      const { x, z, y: fy, w, nx, nz } = FALL, P = [], u = [], ix = [], S = []; for (let k = 13; k >= 1; k--) { const a = k * 8, h = land(x - nx * a, z - nz * a) + .45; S.push([-a, h]); } const top = S.at(-1)[1]; S.push([0, Math.min(top, fy) - .1], [1.6, fy - 1.4], [2.7, fy - 5], [3.4, fy - 12], [3.9, fy - 22], [4.5, WATER - .3]); let v = 0; S.forEach(([a, h], i) => { if (i) v += Math.hypot(a - S[i - 1][0], h - S[i - 1][1]); const k = w * (a < -20 ? .55 : a < 0 ? .7 + a * .0075 : .74 + (fy - h) * .010); for (const e of [-1, 1]) { P.push(x + nx * a + nz * e * k, h, z + nz * a - nx * e * k); u.push(e * .5 + .5, v); } if (i) { const b = i * 2; ix.push(b - 2, b, b - 1, b - 1, b, b + 1); } });
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); f.setIndex(ix); const o = new THREE.Mesh(f, fallMaterial()); o.frustumCulled = false; o.renderOrder = -1.4; this.G.add(o); this.fall = o; }
  }
  update(cam, dist, near) {
    const out = Math.max(-368 - cam.x, -368 - cam.z, cam.x - 368, cam.z - 368), far = dist * lerp(1, 1.55, quality.open), key = [Math.floor(cam.x / 16), Math.floor(cam.z / 16)].join(); if (key !== this.key) { this.key = key; this.mesh(cam); }
    this.meadow.update(out > -near, clamp(near * .72, 26, 44)); this.woods.update(cam, out > -dist * .8 ? far : 1); this.fall.visible = Math.hypot(cam.x - FALL.x, cam.z - FALL.z) < 620;
  }
  mesh(cam) { // coarser squares further away; the finer side of a seam bends to the coarser one, so no gaps show
    const Q = 16, M = (N - 1) / Q, st = (a, b) => { if (a < 0 || b < 0 || a >= M || b >= M) return 1; const x = O + (a + .5) * Q * C - cam.x, z = O + (b + .5) * Q * C - cam.z, d = Math.hypot(x, z); return d < 110 ? 1 : d < 250 ? 2 : 4; }, ix = this.ix; let n = 0; const c0 = (-368 - O) / C, c1 = (368 - O) / C;
    for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) { const s = st(a, b), l = st(a - 1, b), r = st(a + 1, b), u = st(a, b - 1), d = st(a, b + 1), i0 = a * Q, j0 = b * Q, V = (i, j) => { let p = i, q = j; if (i === i0 && l > s) q = j - j % l; else if (i === i0 + Q && r > s) q = j - j % r; if (j === j0 && u > s) p = i - i % u; else if (j === j0 + Q && d > s) p = i - i % d; return q * N + p; };
      for (let j = j0; j < j0 + Q; j += s) for (let i = i0; i < i0 + Q; i += s) { if (i >= c0 && j >= c0 && i < c1 && j < c1) continue; const p = V(i, j), q = V(i, j + s), t = V(i + s, j + s), w = V(i + s, j); const flip = Math.abs(H[w] - H[q]) < Math.abs(H[p] - H[t]); ix[n++] = p; ix[n++] = q; ix[n++] = flip ? w : t; ix[n++] = flip ? w : p; ix[n++] = flip ? q : t; ix[n++] = flip ? t : w; } }
    const g = this.m.geometry; g.index.clearUpdateRanges(); g.index.addUpdateRange(0, n); g.index.needsUpdate = true; g.setDrawRange(0, n);
  }
}

// ---------- the town from afar: plain boxes with rows of windows where the real houses are no longer drawn ----------
export class FarTown {
  constructor(G, n) {
    const p = [], b = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), F = FAR.replace('vec3 haze', 'uniform vec3 uTop; vec3 haze'); this.m = new THREE.InstancedMesh(b, std({ uniforms: U, vertexShader: `varying vec3 vW,vN,vC,vP; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vC=instanceColor; vP=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: COMMON + F + `varying vec3 vW,vN,vC,vP; void main(){ vec3 n=normalize(vN); vec2 q=vec2(abs(n.x)>.5?vP.z:vP.x,vP.y); vec2 f=abs(fract(q/vec2(2.7,3.2))-.5); float w=step(f.x,.27)*step(f.y,.24)*step(abs(n.y),.5); vec3 c=n.y>.5?vC*vec3(.62,.55,.60):mix(vC,vec3(.36,.46,.56),w*.7); c*=mix(uGnd,uSky,n.y*.5+.5)+uSunCol*smoothstep(-.02,.1,dot(n,uSun)); c+=w*uNight*step(.45,h12(floor(q/vec2(2.7,3.2))+floor(vW.xz*.05)))*vec3(1.,.72,.38)*.8; gl_FragColor=vec4(haze(c,vW),1.); }` }), n); this.m.setColorAt(0, new THREE.Color()); this.m.frustumCulled = false; this.m.count = 0; this.m.renderOrder = -1.8; G.add(this.m); this.n = 0; this.M = new THREE.Matrix4();
    for (const [z0, z1] of [[-368, 114], [126, 368]]) p.push(-368, -.3, z0, -368, -.3, z1, 368, -.3, z1, -368, -.3, z0, 368, -.3, z1, 368, -.3, z0); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.floor = new THREE.Mesh(g, std({ uniforms: U, vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: COMMON + F + `varying vec3 vW; void main(){ vec2 q=abs(mod(vW.xz+40.,80.)-40.); float r=step(min(q.x,q.y),8.); r=step(32.,max(q.x,q.y)); vec3 c=mix(vec3(.72,.66,.58),vec3(.40,.40,.46),r)*(uSky+uSunCol*.7); gl_FragColor=vec4(haze(c,vW),1.); }` })); this.floor.frustumCulled = false; this.floor.renderOrder = -1.7; G.add(this.floor);
  }
  put(o, w, d, h, wood) { if (this.n >= this.m.instanceMatrix.count) return; o.fm ??= new THREE.Matrix4().copy(o.m).scale(V3(w, h * (wood ? .72 : .96), d)); this.m.setMatrixAt(this.n, o.fm); const c = wood ? [.60, .42, .34] : [.88, .82, .74]; this.m.setColorAt(this.n++, CC.setRGB(c[0] * o.c[0], c[1] * o.c[1], c[2] * o.c[2])); }
  end(on) { this.floor.visible = on; this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true; this.n = 0; }
}
const CC = new THREE.Color();
