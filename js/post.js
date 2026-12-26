// Post-processing: HDR scene with 4x MSAA, contact shading, bloom, sun shafts, colour grade.
import * as THREE from 'three';
import { U } from './gfx.js';

const VS = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const tx = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });

export class Post {
  constructor(r) {
    this.r = r; const gl = r.getContext(); const ef = gl.getExtension('EXT_color_buffer_float'), eh = gl.getExtension('EXT_color_buffer_half_float'); // 11-11-10 bits: HDR at half the memory traffic, a big win on laptop graphics
    this.fmt = ef && THREE.UnsignedInt101111Type ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: ef || eh ? THREE.HalfFloatType : THREE.UnsignedByteType }; this.half = ef || eh ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.on = false; this.w = this.h = 0; this.sun = new THREE.Vector3();
    this.bright = pass(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec3 s=texture(t,u+px*vec2(i%2==0?-1.:1.,i<2?-1.:1.)*1.5).rgb; s=clamp(s,vec3(0.),vec3(6.)); if(!(s.r+s.g+s.b<20.))s=vec3(0.); float k=1./(1.+max(s.r,max(s.g,s.b))); c+=s*k; w+=k; } c/=w; float m=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(th,th+.45,m),1.); }`, { t: tx(), px: v2(), th: { value: 1 } });
    this.down = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture(t,u).rgb*4.; for(int i=0;i<4;i++)c+=texture(t,u+px*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: tx(), px: v2() });
    this.up = pass(`uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)c+=texture(t,u+px*vec2(x,y)).rgb*float((2-abs(x))*(2-abs(y))); gl_FragColor=vec4(texture(b,u).rgb+c/16.*k,1.); }`, { t: tx(), b: tx(), px: v2(), k: { value: .9 } });
    this.aoM = pass(`uniform sampler2D d; uniform vec2 px,nf,pr; float Z(vec2 p){ float z=texture(d,p).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); } vec3 P(vec2 p){ float z=Z(p); return vec3((p*2.-1.)*pr*z,z); }
      void main(){ vec3 p=P(u); if(p.z>90.){ gl_FragColor=vec4(1.,p.z,0.,1.); return; } vec2 e=px; vec3 a=P(u+vec2(e.x,0.))-p,b=p-P(u-vec2(e.x,0.)),c=P(u+vec2(0.,e.y))-p,f=p-P(u-vec2(0.,e.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(f.z)?c:f)); if(n.z>0.)n=-n;
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),o=0.,R=clamp(p.z*.06,.45,1.1); vec2 rs=R/(pr*p.z)*.5; for(int i=0;i<7;i++){ float k=(float(i)+j)/7.,t=(float(i)+j)*2.399963; vec2 q=u+vec2(cos(t),sin(t))*sqrt(k)*rs; vec3 v=P(q)-p; float l=length(v)+1e-4; o+=max(dot(v/l,n)-.12-.0015*p.z,0.)*smoothstep(R*1.8,R*.4,l); }
        gl_FragColor=vec4(mix(clamp(1.-o*.385,0.,1.),1.,smoothstep(55.,90.,p.z)),p.z,0.,1.); }`, { d: tx(), px: v2(), nf: v2(), pr: v2() });
    this.aoB = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec2 c=texture(t,u).rg; float s=0.,w=0.; for(int x=-1;x<3;x++)for(int y=-1;y<3;y++){ vec2 q=texture(t,u+px*(vec2(x,y)-.5)).rg; float k=1./(.02+abs(q.g-c.g)/c.g*12.); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`, { t: tx(), px: v2() });
    this.ray = pass(`uniform sampler2D t; uniform vec2 s; uniform float k; void main(){ vec2 d=(s-u)*.042; vec2 p=u+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec3 c=vec3(0.); float w=1.; for(int i=0;i<20;i++){ c+=texture(t,p).rgb*w; p+=d; w*=.93; } gl_FragColor=vec4(c/20.*k,1.); }`, { t: tx(), s: v2(), k: { value: 0 } });
    this.fin = pass(`uniform sampler2D t,b,a,r; uniform vec2 px; uniform float bk,ak,uNight,sh,la; uniform vec3 uGlow; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 S(vec3 c){ float m=max(c.r,max(c.g,c.b)); vec3 x=max(c-.78,0.),a=min(c,vec3(.78))+.22*(1.-exp(-x/.22)); if(m<=.78)return c; float y=.78+.2*(1.-exp(-(m-.78)/.45)); return mix(a,c*y/m,.72); }
      void main(){ vec3 c=texture(t,u).rgb; if(sh>0.){ vec3 n=texture(t,u+vec2(px.x,0.)).rgb+texture(t,u-vec2(px.x,0.)).rgb+texture(t,u+vec2(0.,px.y)).rgb+texture(t,u-vec2(0.,px.y)).rgb; c=max(c+clamp((c-n*.25)*sh,-.12,.12),0.); }
        if(ak>0.){ float o=texture(a,u).r; c*=mix(vec3(1.),mix(vec3(.42,.34,.5),vec3(1.),o),ak); }
        c+=texture(b,u).rgb*bk+texture(r,u).rgb; c=S(c); float l=dot(c,vec3(.3,.55,.15)),m=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); c=mix(vec3(l),c,1.+.2*(1.-m)); c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.2);
        c+=(1.-l)*(1.-l)*mix(vec3(.004,.0,.016),vec3(-.004,.0,.022),uNight); c*=mix(vec3(1.),vec3(1.02,1.,.975),l*(1.-uNight)); vec2 q=u-.5; c*=1.-dot(q,q)*mix(.32,.5,uNight); c=clamp(c+(h(gl_FragCoord.xy)-.5)/255.,0.,1.); gl_FragColor=vec4(c,la>.5?sqrt(dot(c,vec3(.299,.587,.114))):1.); }`, { t: tx(), b: tx(), a: tx(), r: tx(), px: v2(), bk: { value: .5 }, ak: { value: 0 }, sh: { value: 0 }, la: { value: 0 }, uNight: U.uNight, uGlow: U.uGlow });
    // edge smoothing on the finished picture: about a twentieth of the price of 4x MSAA on laptop graphics
    this.fx = pass(`uniform sampler2D t; uniform vec2 px; float L(vec2 p){ return textureLod(t,p,0.).a; }
      void main(){ vec4 c=textureLod(t,u,0.); float m=c.a,n=L(u+vec2(0.,px.y)),s=L(u-vec2(0.,px.y)),e=L(u+vec2(px.x,0.)),w=L(u-vec2(px.x,0.)); float hi=max(m,max(max(n,s),max(e,w))),lo=min(m,min(min(n,s),min(e,w))),r=hi-lo; if(r<max(.035,hi*.11)){ gl_FragColor=vec4(c.rgb,1.); return; }
        float ne=L(u+px),sw=L(u-px),nw=L(u+vec2(-px.x,px.y)),se=L(u+vec2(px.x,-px.y)); float sub=clamp(abs((2.*(n+s+e+w)+ne+nw+se+sw)/12.-m)/r,0.,1.); sub=smoothstep(0.,1.,sub); sub=sub*sub*.72;
        float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m)+abs(ne+se-2.*e),ev=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m)+abs(sw+se-2.*s); bool h=eh>=ev; float a=h?n:e,b=h?s:w,ga=abs(a-m),gb=abs(b-m); float st=h?px.y:px.x; float la=.5*(a+m),g=ga; if(gb>ga){ st=-st; la=.5*(b+m); g=gb; } g*.25; g*=.25;
        vec2 q=u,o=h?vec2(px.x,0.):vec2(0.,px.y); if(h)q.y+=st*.5; else q.x+=st*.5; vec2 A=q-o,B=q+o; float da=L(A)-la,db=L(B)-la; bool ea=abs(da)>=g,eb=abs(db)>=g; float k=1.5; for(int i=0;i<7;i++){ if(ea&&eb)break; if(!ea){ A-=o*k; da=L(A)-la; ea=abs(da)>=g; } if(!eb){ B+=o*k; db=L(B)-la; eb=abs(db)>=g; } k=i<3?2.:i<5?4.:8.; }
        float x=h?u.x-A.x:u.y-A.y,y=h?B.x-u.x:B.y-u.y; bool nr=x<y; float f=.5-min(x,y)/(x+y); bool good=((nr?da:db)<0.)!=(m<la); f=max(good?f:0.,sub); vec2 z=u; if(h)z.y+=f*st; else z.x+=f*st; gl_FragColor=vec4(textureLod(t,z,0.).rgb,1.); }`.replace('g*.25; g*=.25;', 'g*=.25;'), { t: tx(), px: v2() });
  }
  set(o) { this.o = o; this.on = !!o; this.w = 0; }
  free() { this.ld?.dispose(); this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.bl?.forEach(t => t.dispose()); this.ul?.forEach(t => t.dispose()); this.a0?.dispose(); this.a1?.dispose(); this.rr?.dispose(); this.a0 = this.a1 = null; }
  size(w, h) {
    if (w === this.w && h === this.h) return; this.free(); this.w = w; this.h = h; const T = (a, b, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { ...this.fmt, depthBuffer: false, generateMipmaps: false, ...o }); return t; };
    this.ld = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); this.rt = T(w, h, { depthBuffer: true, samples: this.o.samples || 0 }); if (this.o.ao) { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); const ao = { type: this.half, format: THREE.RGBAFormat }; this.a0 = T(w / 2, h / 2, ao); this.a1 = T(w / 2, h / 2, ao); for (const t of [this.a0, this.a1]) t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; }
    this.bl = []; this.ul = []; for (let i = 2; i <= 6; i++) { if (Math.min(w, h) >> i < 6) break; this.bl.push(T(w >> i, h >> i)); if (i > 2) this.ul.push(T(w >> (i - 1), h >> (i - 1))); } this.rr = T(w >> 2, h >> 2);
  }
  go(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.q, this.cam); }
  render(scene, cam) {
    const r = this.r; if (!this.on) return r.render(scene, cam); const s = r.getDrawingBufferSize(V), n = U.uNight.value; this.size(s.x, s.y);
    r.setRenderTarget(this.rt); r.render(scene, cam); const F = this.fin.uniforms, B = this.bright.uniforms, au = r.autoClear; r.autoClear = false;
    B.t.value = this.rt.texture; B.px.value.set(1 / this.w, 1 / this.h); B.th.value = .98 - .12 * n; this.go(this.bright, this.bl[0]);
    for (let i = 1; i < this.bl.length; i++) { const D = this.down.uniforms, p = this.bl[i - 1]; D.t.value = p.texture; D.px.value.set(1 / p.width, 1 / p.height); this.go(this.down, this.bl[i]); }
    let last = this.bl[this.bl.length - 1]; for (let i = this.bl.length - 2; i >= 0; i--) { const D = this.up.uniforms; D.t.value = last.texture; D.b.value = this.bl[i].texture; D.px.value.set(1 / last.width, 1 / last.height); this.go(this.up, this.ul[i]); last = this.ul[i]; }
    if (this.a0) { const A = this.aoM.uniforms, t = Math.tan(cam.fov * Math.PI / 360); A.d.value = this.rt.depthTexture; A.px.value.set(1 / this.w, 1 / this.h); A.nf.value.set(cam.near, cam.far); A.pr.value.set(t * cam.aspect, t); this.go(this.aoM, this.a0); this.aoB.uniforms.t.value = this.a0.texture; this.aoB.uniforms.px.value.set(1 / this.a0.width, 1 / this.a0.height); this.go(this.aoB, this.a1); }
    const v = this.sun.copy(U.uSun.value).multiplyScalar(500).add(cam.position).project(cam), k = v.z < 1 && n < .9 ? Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) / 1.7) * (1 - n) : 0; if (k > .01) { const X = this.ray.uniforms; X.t.value = this.bl[0].texture; X.s.value.set(v.x * .5 + .5, v.y * .5 + .5); X.k.value = k * .75; this.go(this.ray, this.rr); } else { r.setRenderTarget(this.rr); r.setClearColor(0, 1); r.clear(); }
    F.t.value = this.rt.texture; F.b.value = last.texture; F.r.value = this.rr.texture; F.a.value = this.a1?.texture || null; F.ak.value = this.a1 ? .85 : 0; F.bk.value = .16 + .12 * n; F.px.value.set(1 / this.w, 1 / this.h); F.sh.value = this.o.sharp || 0; F.la.value = this.o.samples ? 0 : 1; if (this.o.samples) this.go(this.fin, null); else { this.go(this.fin, this.ld); this.fx.uniforms.t.value = this.ld.texture; this.fx.uniforms.px.value.set(1 / this.w, 1 / this.h); this.go(this.fx, null); } r.autoClear = au;
  }
}
const V = new THREE.Vector2();
