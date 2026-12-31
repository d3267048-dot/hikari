// Rendering: painted textures, cel shaders, sky, glow, sun shadows, time of day.
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, hex, pause } from './util.js';

import { packs, packed, layers } from './bc.js';
{ const P = THREE.TextureLoader.prototype, f = P.loadAsync; P.loadAsync = async function (u, p) { for (let k = 0; ; k++) try { return await f.call(this, u, p); } catch (e) { if (k > 5) throw e; await pause(k); } }; }
export const jobs = []; // pictures still being packed; the game waits for them before the first frame
export const L = {}; // texture-array layer ids, filled by makeTextures
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const S = 512, TAU2 = Math.PI * 2, AGED = 25; // the layer of wear on the walls; the one after it is for the ground

export const U = {
  uCurve: { value: new THREE.Vector4() }, uElevation: { value: 0 },
  uTime: { value: 0 }, uSun: { value: V3(0, 1, 0) }, uSunL: { value: V3(0, 0, 1) }, uAo: { value: null }, uSunCol: { value: V3(1, 1, 1) }, uSky: { value: V3() }, uGnd: { value: V3() },
  uFog: { value: V3() }, uGlow: { value: V3() }, uFogD: { value: .005 }, uNight: { value: 0 }, uTop: { value: V3() }, uHor: { value: V3() },
  uShMap: { value: null }, uShMat: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uTex: { value: null }, uNoise: { value: null }, uCloud: { value: null }, uCl: { value: 0 }, uWet: { value: 1 }, uRain: { value: 0 }, uSnow: { value: 0 }, uCold: { value: V3(-430, -890, 150) }, uPw: { value: 1 }, uGust: { value: 0 }, uMoon: { value: 0 }, uStar: { value: new THREE.Vector4(0, 0, 0, -1) }, uWarm: { value: new THREE.Vector4(0, -99, 0, 1) }, uTor: { value: new THREE.Vector4(0, -99, 0, 1) }, uTorD: { value: new THREE.Vector4(0, 0, 1, 0) }, uHt: { value: null }, uMk: { value: null }, uShS: { value: 1024 }, uMe: { value: V3(0, -99, 0) }, uBd: { value: new THREE.Vector4(0, 0, 0, 0) }, uRf: { value: null }, uRm: { value: new THREE.Matrix4() }, uRo: { value: 0 },
};

export const COMMON = /* glsl */`
float lum0(vec3 c){ return dot(c,vec3(.33)); }
uniform vec3 uSun,uSunL,uSunCol,uSky,uGnd,uFog,uGlow; uniform float uTime,uFogD,uNight,uShOn,uWet,uShS,uRain,uPw,uSnow; uniform vec3 uCold; uniform vec4 uWarm,uTor,uTorD; uniform highp sampler2DShadow uShMap; uniform sampler2D uNoise,uAo; uniform mat4 uShMat;
uniform vec3 uMe; float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
#define VEIL(w) (h12(floor(gl_FragCoord.xy))<veil(w)*1.02) // cloth and signs step aside when they hang between the lens and the hero
float veil(vec3 w){ vec3 e=uMe+vec3(0.,1.1,0.)-cameraPosition,q=w-cameraPosition; float L=length(e); e/=L; float al=dot(q,e); return step(L,14.)*max((1.-smoothstep(.8,1.5,length(q-e*al)))*step(al,L-.4),1.-smoothstep(1.2,2.4,length(q))); }
float cloudy(vec3 w){ float q=textureLod(uNoise,(w.xz-uSun.xz*w.y/max(uSun.y,.2))*.0019+uTime*vec2(.0035,.0016),1.).r; return 1.-.62*uShOn*smoothstep(.545,.585,q); }
float inTun(vec3 w){ return step(abs(w.x+540.),5.4)*step(w.z,-78.5)*step(-164.5,w.z)*step(w.y,11.5); } // inside the road tunnel
float shadow(vec3 w,vec3 n){ if(inTun(w)>.5)return smoothstep(-90.,-78.5,w.z)*.25; if(uShOn<.01)return 1.;
  vec4 s=uShMat*vec4(w+n*(.10+.22*(1.-max(dot(n,uSun),0.))),1.); vec3 p=s.xyz*.5+.5; if(p.x<.01||p.y<.01||p.x>.99||p.y>.99||p.z>1.)return cloudy(w);
  // Hardware 2x2 depth comparisons, preserving the eased sub-texel weights.
  vec2 f0=fract(p.xy*uShS-.5);
  vec2 at=p.xy+(smoothstep(0.,1.,f0)-f0)/uShS;
  float r=texture(uShMap,vec3(at,p.z-.0009));
  vec2 c=abs(p.xy-.5)*2.; float f=smoothstep(.8,1.,max(c.x,c.y)); return mix(1.,mix(r,1.,f),uShOn)*cloudy(w);}
vec3 calm(vec3 b){ float m=max(b.r,max(b.g,b.b)),s=(m-min(b.r,min(b.g,b.b)))/(m+.001); float gr=step(b.r,b.g)*step(b.b,b.g)*s; b=mix(vec3(dot(b,vec3(.34,.52,.14))),b,1.-(.42+.16*gr)*smoothstep(.38,.95,s)); return b*mix(vec3(1.),vec3(1.12,.94,.86),gr); } // paint of the world is quieter than the heroes
// baked daylight of the city: x = open sky, y = things touching the ground here
vec2 sky(vec3 w){ vec2 u=(w.xz+368.)/736.; if(u.x<.002||u.y<.002||u.x>.998||u.y>.998)return vec2(1.,0.); vec3 t=textureLod(uAo,u,0.).rgb; return vec2(mix(t.r,1.,clamp(w.y/(t.g*24.+2.),0.,1.)),t.b*exp(-max(w.y-.1,0.)*1.6)); }
// the lantern of the two heroes: a drawn beam with a firm edge that wakes the colours it falls on
float torch(vec3 w){ vec3 d=w-uTor.xyz; float l=length(d); if(uTorD.w<.01||l>uTor.w)return 0.; float a=dot(d/l,uTorD.xyz); return uTorD.w*max(smoothstep(.835,.858,a)*(.66+.34*smoothstep(.86,.97,a))*smoothstep(uTor.w,uTor.w*.5,l)*smoothstep(.35,1.3,l),.30*smoothstep(2.4,.8,l)); }
vec3 fog(vec3 c,vec3 w){ float tl=torch(w); if(tl>.001){ vec3 q=c*(1.+tl*vec3(2.15,1.62,.80))+tl*vec3(.050,.032,.010); c=mix(q,q/(.72+.42*max(q.r,q.g)),step(.67,max(q.r,q.g))); } vec3 d=w-cameraPosition; float l=length(d); d/=l; float dy=1.-uNight,lf=l*uFogD,f=1.-exp(-lf*sqrt(lf));
  float g=max(dot(d,uSunL),0.); g*=g*g; float lw=.76*l/(l+50.)*dy; // thin haze first drains colour, then covers
  c=mix(c,mix(vec3(dot(c,vec3(.33))),uFog,.55),lw*.62); vec3 fc=mix(uFog,uGlow,g*.8); float sunAir=dy*uShOn*(1.-.75*uRain)*l/(l+19.);
  float scatter=smoothstep(.3,.92,dot(d,uSunL))*sunAir;
  c+=scatter*vec3(.17,.105,.036)*(1.-clamp(c,0.,1.));
  c=mix(c,uGlow*1.06,g*sunAir*.38);
  c+=vec3(.20,.10,.028)*g*g*g*sunAir; return mix(c,fc,f);}
// winter: c = lit colour, n = where the surface looks, lit = sun on it, k = how much may stay here
vec3 snow(vec3 c,vec3 n,vec3 w,float lit,float k){ float S=max(uSnow,1.-smoothstep(uCold.z*.62,uCold.z,distance(w.xz,uCold.xy))); if(S<.01||w.y>120.)return c; float q=texture(uNoise,w.xz*.055).r*.65+texture(uNoise,w.xz*.33+w.y*.1).r*.35; float a=smoothstep(.40,.66,n.y+(q-.5)*.55)*smoothstep(.0,.22,q+k*.9-1.75+S*1.15)*smoothstep(.02,.30,k); float dr=texture(uNoise,w.xz*vec2(.021,.043)).r; vec3 s=mix(vec3(.74,.83,1.02),vec3(.90,.94,1.01),smoothstep(.40,.58,dr*.6+q*.4))*(mix(uGnd,uSky,.92)*1.10+uSunCol*lit*.60); return mix(c,s,a*min(1.,S*1.4)); }
vec3 warm(vec3 w){ if(uNight<.002)return vec3(0.); float d=length((w-uWarm.xyz)*vec3(1.,1.25,1.)); return vec3(1.,.60,.27)*uNight*uPw*.66*smoothstep(uWarm.w,uWarm.w*.25,d); }
vec3 cityTint(vec3 w){ if(uNight<.002)return vec3(0.); /* by day nobody uses it */ vec3 a=vec3(1.,.55,.25),b=vec3(1.,.42,.32),c=vec3(.28,.62,1.); float x=sin(w.x*.031+w.z*.017)*.5+.5,y=sin(w.z*.037-w.x*.011+2.)*.5+.5; return mix(mix(a,b,x*.7),c,y*.55);}
`;

// Streets that bend and climb. The city is laid out on straight lines for the game itself; only the picture is curved:
// nothing changes next to the camera, and the further a street runs, the more it turns and rises.
const BA = 0, BK = .0182, HA = 0, HX = .0236, HZ = .0205, REACH = 230;
const BEND = `uniform vec4 uBd,uCurve; uniform float uElevation; float hill(vec2 p){ float e=max(abs(p.x),abs(p.y)); return uBd.w*${HA.toFixed(2)}*sin(p.x*${HX}+.7)*sin(p.y*${HZ}+1.1)*smoothstep(10.,52.,abs(p.y-120.))*smoothstep(48.,105.,length(p-vec2(0.,-165.)))*(1.-smoothstep(296.,362.,e)); }
  vec2 bow(vec2 p){ return ${BA.toFixed(2)}*vec2(sin(p.y*${BK}+1.3),sin(p.x*${BK}*.9+.5)); } vec2 bowd(vec2 p){ return ${BA.toFixed(2)}*${BK}*vec2(cos(p.y*${BK}+1.3),.9*cos(p.x*${BK}*.9+.5)); }
  vec2 far(vec2 q){ return q*min(1.,${REACH.toFixed(1)}/max(length(q),1.)); }
  vec4 bend(vec4 w){ if(uBd.z<.001)return w; vec2 c=uBd.xy,q=far(w.xz-c),p=c+q; w.y+=hill(p)-uElevation; w.xz+=uBd.z*(bow(p)-uCurve.xy-uCurve.zw*q.yx); return w; }
  vec4 bendAt(vec4 w,vec2 o){ if(uBd.z<.001)return w; vec2 c=uBd.xy,q=far(o-c),p=c+q,g=uBd.z*(bowd(p)-uCurve.zw),d=uBd.z*(bow(p)-uCurve.xy-uCurve.zw*q.yx); w.y+=hill(c+far(w.xz-c))-uElevation; float a=(g.x-g.y)*.5,s=sin(a),k=cos(a); vec2 l=w.xz-o; w.xz=o+d+vec2(k*l.x+s*l.y,k*l.y-s*l.x); return w; }
  #ifdef USE_INSTANCING
  #define BW(w) bendAt(w,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz)
  #else
  #define BW(w) bend(w)
  #endif
  `;
export const curved = s => !BA && !HA ? /=bend\(vec4/.test(s) ? 'vec4 bend(vec4 w){ return w; }\n' + s : s : /cameraPosition,1\.\)/.test(s) || !/viewMatrix\*/.test(s) ? s : BEND + s.replace(/projectionMatrix\*viewMatrix\*([^;]+);/g, 'projectionMatrix*viewMatrix*BW($1);').replace('viewMatrix*vec4(instanceMatrix[3].xyz,1.)', 'viewMatrix*bend(vec4(instanceMatrix[3].xyz,1.))');
export const std = (o) => {
  o.vertexShader = curved(o.vertexShader);
  if (o.uniforms?.uBd && !o.uniforms.uCurve) {
    o.uniforms.uCurve = U.uCurve;
    o.uniforms.uElevation = U.uElevation;
  }
  return new THREE.ShaderMaterial(o);
};
const bow = (x, z) => [BA * Math.sin(z * BK + 1.3), BA * Math.sin(x * BK * .9 + .5)], bowd = (x, z) => [BA * BK * Math.cos(z * BK + 1.3), BA * BK * .9 * Math.cos(x * BK * .9 + .5)], hill = (x, z) => HA * Math.sin(x * HX + .7) * Math.sin(z * HZ + 1.1) * smooth(10, 52, Math.abs(z - 120)) * smooth(48, 105, Math.hypot(x, z + 165)) * (1 - smooth(296, 362, Math.max(Math.abs(x), Math.abs(z))));
// The centre and derivative are identical for every vertex in this frame.
export function setBend(x, z) {
  U.uBd.value.set(x,z,1,1);
  U.uCurve.value.set(...bow(x,z), ...bowd(x,z));
  U.uElevation.value = hill(x,z);
}
export function bendPoint(v) { const { x: X, y: Z, z: s, w: h } = U.uBd.value; if (!s) return v; let q = v.x - X, r = v.z - Z; const k = Math.min(1, REACH / Math.max(1, Math.hypot(q, r))); q *= k; r *= k; const a = bow(X + q, Z + r), b = U.uCurve.value; v.y += (hill(X + q, Z + r) - U.uElevation.value) * h; v.x += s * (a[0] - b.x - b.z * r); v.z += s * (a[1] - b.y - b.w * q); return v; }

export function worldMaterial(cloth) { // cloth alone may step aside for the hero: a discard in the shader of the whole town would slow every wall
  return std({
    uniforms: U, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: `attribute vec3 color; attribute vec2 aL; uniform float uTime; varying vec3 vC,vN,vW; varying vec2 vU; varying float vL,vK;
      void main(){ vC=color; vN=normal; vU=uv; vL=aL.x; vK=aL.y; vW=position;
        if(aL.y>=7. && aL.y<=9.){
          float swing=sin(uTime*2.1+dot(position.xz,vec2(1.6,1.3))-uv.y*3.);
          vW+=abs(normal)*(aL.y==7.?.04:.1)*swing*(1.-uv.y);
        }
        if(aL.y==6.) {
          float t=uTime*2.4+position.x*1.73-uv.y*4.;
          vW.z+=.075*(1.-uv.y)*sin(t);
          vW.x+=.12*(1.-uv.y)*(1.-uv.y)*sin(t*.7);
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: COMMON + `uniform sampler2DArray uTex; varying vec3 vC,vN,vW; varying vec2 vU; varying float vL,vK;
      void main(){ float l=floor(vL+.5),k=floor(vK+.5); ${cloth ? 'if(VEIL(vW))discard;' : ''} vec4 t=texture(uTex,vec3(vU,l)); vec3 n=normalize(vN); bool st=k==2.&&l>.5&&l<3.5; vec4 cob=texture(uTex,vec3(vW.xz*.2,1.)); cob.rgb*=vec3(.86,.88,.92); if(st)t.rgb=l>1.5?mix(cob.rgb,t.rgb*1.02,t.a*.93):cob.rgb; // paint lies on the stones of the street
        vec2 aq=n.y>.8?vW.xz*.111:vec2(abs(n.x)>abs(n.z)?vW.z:vW.x,vW.y)*.167; vec3 ag=texture(uTex,vec3(aq,n.y>.8?${AGED+1}.:${AGED}.)).rgb*2.; float hard=l<5.5||l>7.5&&l<8.5?1.:l>9.5?.75:.35; vec3 b=k>2.5?t.rgb*vC:calm(t.rgb*vC); if(n.y>.8){ float mv=textureLod(uNoise,vW.xz*.013,0.).r,mw=textureLod(uNoise,vW.xz*.047+.3,0.).r; b*=mix(vec3(.86,.85,.84),vec3(1.09,1.07,1.03),smoothstep(.34,.66,mv*.6+mw*.4)); } else { b*=1.-.22*exp(-max(vW.y,0.)*1.1); { b*=mix(vec3(.92,.93,1.),vec3(1.05,1.02,.95),smoothstep(.0,8.,vW.y)); } } if(k<2.5)b*=mix(vec3(1.),ag,hard); if(hard>.9&&n.y>.8)b=mix(vec3(dot(b,vec3(.34,.52,.14)))*vec3(1.06,1.,.88),b,.66); vec2 gx=dFdx(vW.xz),gy=dFdy(vW.xz);
        if(vW.y<-.02&&abs(n.y)<.6){ float q=(vW.x+vW.z),ny=textureLod(uNoise,vec2(q*.09,.37),0.).r,h=vW.y+1.4; float line=.30+ny*.55+.05*sin(uTime*.9+q*.7); b=mix(b,b*vec3(.46,.50,.50),1.-smoothstep(line-.10,line+.06,h)); b=mix(b,vec3(.30,.40,.20)*(.7+ny*.6),.55*smoothstep(.50,.62,textureLod(uNoise,vec2(q*.31,h*.5),0.).r)*(1.-smoothstep(.0,.55,h))); b+=smoothstep(line+.05,line+.02,h)*smoothstep(line-.02,line+.01,h)*.07; } // the canal wall stays wet above the water, with a green edge
        vec3 vd=normalize(cameraPosition-vW);
        float ls=shadow(vW,n),lit=smoothstep(.03,.10,dot(n,uSun))*ls;
        vec3 amb=mix(uGnd,uSky,n.y*.5+.5);
        vec2 op=sky(vW+n*.7); float opn=mix(1.,smoothstep(.08,.85,op.x),.30*(1.-.3*uNight)); amb*=opn; b*=1.-.42*smoothstep(.10,.75,n.y>.8?op.y:0.); amb+=uSunCol*vec3(.24,.17,.10)*(1.-uNight)*mix(.45,1.,op.x)*(1.-max(n.y,0.))*exp(-max(vW.y,0.)*.22); // light thrown up by the warm pavement
        // Cool shade on the pavement, leaving the orange hour to the key light.
        vec3 shade=mix(vec3(1.,1.,1.10),vec3(1.),max(lit,uNight));
        vec3 c=b*(amb*shade+uSunCol*lit*mix(.97,1.02,step(.8,n.y))); c+=b*vec3(.34,.13,.02)*4.*lit*(1.-lit)*uShOn*(1.-uNight)*step(0.,dot(n,uSun)); // a warm brush line where light meets shade
        // Sun-bleached stone catches a broad highlight on the top of each slab.
        if(k==2. && n.y>.8){
          float day=(1.-uNight)*(1.-uRain);
          c*=1.-day*lit*.095;
          c+=b*day*lit*(.035+.055*smoothstep(.44,.74,t.r));
          c+=day*lit*vec3(.12,.092,.049)*smoothstep(.65,.92,dot(reflect(-vd,n),uSun));
        }
        float low=exp(-max(vW.y,0.)*.13); vec3 ct=cityTint(vW);
        c+=b*ct*uNight*(.55*low+.04)*(k==2.?.32:n.y>.8?.6:1.);
        if(k>=7. && k<=9.){
          vec2 p=(vU-.5)*vec2(1.,k==7.?.93:(k==9.?1.12:2.83));
          float ink,aa=clamp(fwidth(p.x)+fwidth(p.y),.006,.05)*.54;
          if(k==7.){
            // Shallow bowl, foot and three curls of steam.
            float bowl=max(length(p*vec2(1.,1.3))-.269,p.y+.038);
            float foot=max(abs(p.x)-.115,abs(p.y+.239)-.018);
            float curl=p.x+.021*sin(p.y*30.);
            float steam=max(abs(p.y-.145)-.091,min(abs(curl),abs(abs(curl)-.104))-.018);
            ink=min(min(bowl,foot),min(steam,max(abs(p.y-.006)-.016,abs(p.x)-.304)));
          }else{
            p.y-=k==9.?.043:.39;
            float r=length(p), petal=cos(5.*atan(p.x,p.y+.0001));
            ink=min(max(r-.255-.069*petal,.083-r),r-.046);
            ink=min(ink,abs(r-.367)-.014);
            ink=min(ink,max(abs(p.x)-.32,abs(abs(p.x)*.56+p.y+.92)-.044));
          }
          float hem=min(abs(vU.y-.092),abs(vU.y-.952))-.014;
          float printMask=1.-smoothstep(-aa,aa,min(ink,hem));
          vec3 dye=mix(vC,vec3(1.,.89,.64),printMask);
          c=dye*(.92+.08*cos(12.*vU.x+vU.y))*(vec3(.94,.89,.92)*(1.-uNight*.54)+uSunCol*lit*.43);
        }
        if(k==6.){
          // Hikari station mark: a sunrise above two folded ridges.
          vec2 p=(vU-vec2(.5,.62))*vec2(1.,2.42);
          float disk=1.-smoothstep(.232,.25,length(p));
          float ridge=abs(p.x)*.83+p.y;
          float peak=1.-smoothstep(.036,.052,min(abs(ridge+.05),abs(ridge+.19)));
          float trim=step(.471,abs(p.x))+step(.485,abs(vU.y-.5));
          float fold=.89+.11*cos(13.*vU.x+sin(5.*vU.y+uTime*1.9)*.55);
          vec3 dye=mix(vec3(.025,.155,.38),vec3(.045,.53,.77),vU.y);
          dye=mix(dye,vec3(1.,.67,.22),disk*smoothstep(-.025,.015,ridge));
          dye=mix(dye,vec3(1.,.94,.76),min(1.,trim+peak*(1.-smoothstep(.31,.35,abs(p.x)))));
          c=dye*fold*(vec3(.86,.92,1.)*(1.-.52*uNight)+uSunCol*lit*.52);
        }
        if(k==1.){ vec2 id=floor(vU*4.); float h=h12(id+7.); vec3 w=h12(id+3.)<.62?vec3(1.,.78,.45):(h12(id+9.)<.6?vec3(.72,.9,1.):vec3(1.,.55,.75));
          c=mix(c,mix(uHor2(),b,.45)*1.05,t.a*.35*(1.-uNight)); float on=step(.42,h)*smoothstep(h*.7,h*.7+.1,uNight)*uPw; c+=t.a*w*on*(.65+.6*h)*(t.g*.6+.5); }
        else if(k==4.){ c+=t.a*t.rgb*(uNight*.62*uPw+.1); }
        else if(k==3.){ c=mix(c,t.rgb*vC*1.55,max(uNight,.25)); }
        else if(k==2.&&max(uNight,uRain)>.01){ float W=max(uNight,uRain*.9); float p=textureGrad(uNoise,vW.xz*.021,gx*.021,gy*.021).r; float pud=smoothstep(.45-.22*uRain,.62-.12*uRain,p)*uWet; float fr=pow(1.-max(vd.y,0.),3.);
          float rp=textureGrad(uNoise,vW.xz*.23+uTime*.004,gx*.23,gy*.23).r-.5; vec3 rc=mix(uFog*1.1,mix(uSky*1.15,ct*.85,uNight),.55+rp*.6); c*=1.-.35*uNight-.30*uRain*(1.-uNight); c=mix(c,rc,W*(pud*(.42+.34*uRain)+.06+.10*uRain)*(.2+fr));
          // Reflected station lights. Intersect the mirrored sight line with the lantern row.
          if(vW.z>-165. && vW.z<-132. && abs(vW.x)<23. && vd.z>.15 && uRain>.01){
            float path=(vW.z+164.48)/vd.z;
            vec2 st=vW.xy-vd.xy*path+vec2(rp*2.,rp*4.);
            float dx=abs(fract(st.x/1.32+.5)-.5);
            float row=(1.-smoothstep(5.,6.,abs(st.x)))*(1.-smoothstep(.12,.34,dx))*(1.-smoothstep(.6,2.7,abs(st.y+4.2)));
            float signLight=(1.-smoothstep(3.,5.,abs(st.x)))*(1.-smoothstep(.4,2.6,abs(st.y+6.4)));
            c+=(vec3(.97,.38,.12)*row+vec3(.12,.51,.81)*signLight)*pud*uNight*uRain*uPw*(.25+fr);
          } }
        c=snow(c,n,vW,lit,smoothstep(.10,.5,op.x)*(vW.y<.09?.30:1.)*(k==6.||k==7.||k==9.?0.:1.)); gl_FragColor=vec4(fog(c,vW),1.); }`.replace('uHor2()', 'uSky*1.3'),
  });
}
// Blender buildings: light and paint are already in the texture, here only sun, night windows and haze are added
const INK = /* glsl */`
float hh(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
float ln(float x,float w,float f){ return 1.-smoothstep(w,w+f,abs(x)); } // anti-aliased line of half width w
// Direct3D runs every branch that takes a derivative, so all derivatives are taken once, outside: only one wall pattern is paid for.
float N(vec2 p,vec2 g){ return textureLod(uNoise,p,log2(max(max(g.x,g.y)*230.,1e-4))).r; }
#define FN(g) (dot(g,vec2(1.4)))
// returns multiplier for the baked colour; s = metres along the wall and up the wall
vec3 drawn(float m,vec2 s,vec2 f){
  float fw=max(f.x,f.y); vec3 k=vec3(1.); float ink=0.,hi=0.;
  vec2 g1=f*vec2(.31,.13),g2=f*vec2(.09,.21); float br=N(s*vec2(.31,.13),g1), br2=N(s*vec2(.09,.21)+.4,g2);
  if(m<1.5){ float c=.27,id=floor(s.x/c),x=(fract(s.x/c)-.5)*c; float o=hh(vec2(id,3.)); k*=.86+.28*o; ink=ln(abs(x)-c*.5,.007,f.x); hi=ln(x+c*.36,.006,f.x)*.6;
    vec2 g3=f*vec2(2.7,.11); float g=N(vec2(s.x*2.7+o*9.,s.y*.11+o),g3); float e=FN(g3)+.004; ink=max(ink,(1.-smoothstep(.006,.006+e,abs(g-.47)))*.42*(1.-smoothstep(.02,.06,f.x))); float jy=fract((s.y+o*7.)/2.3)*2.3; ink=max(ink,ln(jy-.02,.006,f.y)*.8); }
  else if(m<2.5){ float g=N(s*.8,f*.8); float e=FN(f*.8)+.004; ink=(1.-smoothstep(.005,.005+e,abs(g-.5)))*.35*(1.-smoothstep(.02,.05,fw)); k*=.93+.14*step(.5,br); }
  else if(m<3.5){ vec2 c=vec2(.34,.26); float r=floor(s.y/c.y); float x=s.x/c.x+mod(r,2.)*.5; float id=floor(x); vec2 q=vec2((fract(x)-.5)*c.x,fract(s.y/c.y)*c.y); float o=hh(vec2(id,r)); k*=.80+.40*o; float cu=.05-q.x*q.x*1.7; ink=max(ln(q.y-cu,.011,f.y),ln(abs(q.x)-c.x*.5,.007,f.x)*step(cu,q.y)); k*=mix(1.,.72,(1.-smoothstep(0.,.05,q.y-cu))*step(cu,q.y)); if(q.y<cu)k*=.62; hi=ln(q.y-cu-.17,.012,f.y)*step(abs(q.x),c.x*.3)*.8; }
  else if(m<4.5||m<5.5){ vec2 c=m<4.5?vec2(.50,.20):vec2(.86,.40); float r=floor(s.y/c.y),sh=m<4.5?mod(r,2.)*.5:hh(vec2(r,1.)); float x=s.x/c.x+sh,id=floor(x); vec2 q=(vec2(fract(x),fract(s.y/c.y))-.5)*c; float o=hh(vec2(id,r)); if(m>4.5&&o>.72){ q.x=(fract(x*2.)-.5)*c.x*.5; o=hh(vec2(floor(x*2.),r+5.)); c.x*=.5; } k*=.84+.30*o; float cr=.03; vec2 d=abs(q)-c*.5+cr; float e=length(max(d,0.))-cr; ink=1.-smoothstep(.008,.008+fw,abs(e)); ink=max(ink,smoothstep(0.,fw,e)); hi=ln(q.y-c.y*.5+.045,.007,f.y)*step(abs(q.x),c.x*.32)*.7; if(m<4.5)ink*=.6; }
  else if(m<6.5){ float e=FN(g1)+.004; k*=mix(1.,.93,smoothstep(.54,.54+e,br)); float e2=FN(g2)+.004; k*=mix(1.,1.05,smoothstep(.60,.60+e2,br2)); float g=N(s*.34+.2,f*.34),ms=N(s*.05,f*.05); float e3=FN(f*.34)+.003; ink=(1.-smoothstep(.004,.004+e3,abs(g-.5)))*smoothstep(.56,.62,ms)*.5*(1.-smoothstep(.03,.08,fw)); }
  else if(m<7.5){ float e=FN(g1)+.004; k*=mix(1.,.94,smoothstep(.52,.52+e,br)); }
  else if(m<8.5){ vec2 c=vec2(1.8,1.45); vec2 q=(fract(s/c)-.5)*c; ink=max(ln(abs(q.x)-c.x*.5,.006,f.x),ln(abs(q.y)-c.y*.5,.006,f.y))*.45; vec2 p=abs(q)-c*.5+.16; ink=max(ink,1.-smoothstep(.022,.022+fw,length(p))); float e=FN(g1)+.004; k*=mix(1.,.93,smoothstep(.53,.53+e,br)); }
  else if(m<9.5){ float c=.32,x=(fract(s.x/c)-.5)*c; ink=ln(abs(x)-c*.5,.008,f.x)*.8; hi=ln(x+c*.32,.012,f.x)*.8; k*=mix(1.,.86,smoothstep(0.,f.x+.01,x)); float e=FN(g1)+.004; k*=mix(vec3(1.),vec3(1.02,.82,.70),smoothstep(.62,.62+e,br)*.7); }
  else if(m<10.5){ float a=fract(s.x*.42+s.y*.30+hh(floor(s*.5))*0.); float e=(f.x*.42+f.y*.30)*1.1; hi=(smoothstep(.10,.10+e,a)-smoothstep(.26,.26+e,a))*.9+(smoothstep(.31,.31+e,a)-smoothstep(.35,.35+e,a))*.7; }
  else if(m<11.5){ k*=.98+.05*step(.5,br); }
  else if(m<12.5){ float x=fract(s.x*2.2); k*=mix(1.,.82,smoothstep(.5,.5+f.x*3.,x)); }
  else if(m<13.5){ vec2 q=abs(fract(vec2(s.x+s.y,s.x-s.y)*4.2)-.5); float e=f.x*5.5; ink=(1.-smoothstep(.06,.06+e,min(q.x,q.y))); } // leaded window
  else { float c=.16,r=floor(s.y/c); float o=hh(vec2(floor(s.x*9.),r)); k*=.8+.35*o; ink=ln(fract(s.y/c)*c-.02,.008,f.y)*.7; ink=max(ink,ln(fract(s.x*9.)-.5,.03,f.x*9.)*.4); } // thatch
  float fade=1.-smoothstep(.10,.34,fw); k=mix(vec3(1.),k,1.-smoothstep(.16,.5,fw)); return k*mix(vec3(1.),vec3(.36,.27,.30),ink*fade*.85)*(1.+hi*fade*.22);
}
`;
export function buildingMaterial(tex, plain, art, thing, thin = thing) { // thing: street furniture, kept cleaner than the walls
  return std({ side: THREE.DoubleSide, uniforms: { ...U, uMap: { value: tex } }, defines: { ...(plain ? { PLAIN: 1 } : {}), PAINTED: art ? 'true' : 'false', THING: thing ? 'true' : 'false', ...(thin ? { THIN: 1 } : {}) },
    vertexShader: `attribute float aK,aI,aM; attribute vec2 aS; varying vec3 vN,vW,vT; varying vec2 vU,vP; varying float vK,vI,vS; varying float vM; void main(){ vU=uv; vK=aK; vI=aI;
      #ifndef PLAIN
      vM=aM; vP=aS;
      #endif
      vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(instanceMatrix)*normal; vT=instanceColor; vS=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + (plain ? '' : INK) + `uniform sampler2D uMap; uniform sampler2DArray uTex; varying vec3 vN,vW,vT; varying vec2 vU,vP; varying float vK,vI,vS; varying float vM; void main(){
      #ifdef THIN
      { float dn=distance(vW,cameraPosition); if(dn<1.7&&h12(floor(gl_FragCoord.xy))>smoothstep(.75,1.7,dn))discard; } // a post or a trunk right at the lens melts away
      #endif
      vec3 t=texture(uMap,vU).rgb;
      #ifndef PLAIN
      vec2 f=fwidth(vP)*1.1; float pm=floor(vM+.5); if(pm>.5&&abs(vM-pm)<.02){ // painted planks, roof tiles, masonry and plaster; the picture is divided by its own mean, so the house keeps its colour
        vec4 pa=pm<1.5?vec4(152.,104.,68.,9.):pm>2.5&&pm<3.5?vec4(196.,200.,212.,22.):pm>4.5&&pm<5.5?vec4(168.,154.,134.,8.):pm>5.5&&pm<7.5?vec4(206.,198.,184.,29.):vec4(0.); if(pa.w>0.){ float sc=pm<1.5?2.2:pm<3.5?2.7:pm<5.5?2.8:5.2; vec2 pu=vP/sc+(pm<3.5?0.:vS*3.); vec3 p=textureGrad(uTex,vec3(pu,pa.w),dFdx(vP)/sc,dFdy(vP)/sc).rgb*255./pa.rgb; t*=pm<3.5&&pm>1.5?p*mix(1.,.94+.12*N(vP*.3,f*.3),1.):p; }
        else if(max(f.x,f.y)<.5) t*=drawn(pm,vP,f); }
      #endif
      { float L=dot(t,vec3(.30,.59,.11))*9.+.2,w=fwidth(L)*.8+.02; vec2 px=fwidth(vU)*2048.; if(vK>4.5||vM>.5&&vK<.5&&PAINTED){ float mg=1.-smoothstep(.35,1.1,max(px.x,px.y)),fl=floor(L),q=fl+smoothstep(.5-w,.5+w,L-fl); t*=mix(1.,clamp((q+.35)/(L+.15),.6,1.5),mg*.85); } } // close up the paint breaks into clean flat strokes instead of blur
      vec3 n=normalize(gl_FrontFacing?vN:-vN),b=vK>.5&&vK<4.5?t*vT:calm(t*vT); float du=dot(n,uSun),lit=(smoothstep(.0,.035,du)*.84+smoothstep(.50,.535,du)*.22)*shadow(vW,n); /* three flat tones: shade, light, full sun */
      #ifndef PLAIN
      float dz=distance(vW,cameraPosition),fd=1.-smoothstep(62.,88.,dz); if((vK<.5||vK>4.5)&&abs(n.y)<.5){ if(fd>0.){ float st=N(vec2(vP.x*.55+vS*7.,vP.y*.035),f*vec2(.55,.035)),bl=N(vP*.05+vS*3.,f*.05); b*=1.-.13*fd*smoothstep(.50,.62,st)*(1.-smoothstep(.1,.4,max(f.x,f.y))); b*=mix(vec3(.98,.955,.92),mix(vec3(.88,.86,.84),vec3(1.08,1.05,1.),smoothstep(.36,.62,bl)),fd); } else b*=vec3(.98,.955,.92); /* streaks nobody can see from afar are not worked out */ b*=mix(vec3(1.),vec3(.62,.60,.54),exp(-max(vW.y,0.)*1.5)); }
      #endif
      #ifndef PLAIN
      { bool up=abs(n.y)>.5; vec3 ag=texture(uTex,vec3(up?vW.xz*.167:vec2(vW.x+vW.z,vW.y)*.167+vS*3.7,${AGED}.)).rgb*2.; float w=vK>4.5?.6:vK>.5?0.:pm>5.5&&pm<7.5?1.:pm>2.5&&pm<5.5?.65:pm>.5&&pm<2.5?.45:pm>9.5&&pm<10.5?0.:.6;
        if(THING)w*=.30; if(!THING&&vK<.5&&pm>5.5&&pm<7.5){ float g=dot(b,vec3(.34,.52,.14)),mx=max(b.r,max(b.g,b.b)),s=1.-smoothstep(.24,.36,(mx-min(b.r,min(b.g,b.b)))/(mx+.01)); vec3 sand=mix(vec3(1.17,1.,.76),vec3(1.22,.97,.66),fract(vS*7.3)); b=mix(b,g*sand*1.04,s*.8); } // old plaster: cream, sand, ochre
        b*=mix(vec3(1.),ag,w); }
      #endif
      if(vK<.5&&abs(n.y)<.5){ b*=mix(vec3(.92,.93,1.),vec3(1.05,1.02,.95),smoothstep(.0,8.,vW.y)); } // brush marks: cool and dark at the foot, warm under the eaves
      vec2 op=sky(vW+n*.9); float opn=mix(1.,smoothstep(.06,.80,op.x),.27*(1.-.3*uNight)); vec3 c=b*(mix(uGnd,uSky,n.y*.35+.65)*mix(1.30,1.12,uNight)*opn+uSunCol*vec3(.28,.20,.12)*max(.55-n.y*.6,0.)*mix(.45,1.,op.x)*(1.-uNight)*exp(-max(vW.y,0.)*.16)+uSunCol*lit*1.02); vec3 ct=cityTint(vW); c+=b*(ct*uNight*(.6*exp(-max(vW.y,0.)*.12)+.05)+warm(vW));
      if(vK>4.5){ float tl=dot(t,vec3(.34)),gk=smoothstep(.0,.035,t.b-t.r)*smoothstep(.24,.31,tl)*(1.-smoothstep(.60,.70,tl))*step(abs(n.y),.4); if(gk>.01){ vec2 id=floor(vP/vec2(1.7,3.1)+vS*5.); float h=h12(id+vS*31.); vec3 w=h12(id+9.)<.75?vec3(1.,.74,.4):vec3(.72,.88,1.); c+=gk*step(.45,h)*smoothstep(h*.7,h*.7+.1,uNight)*uPw*w*(.34+.75*tl)*(.8+.5*h); vec3 vd=normalize(cameraPosition-vW); c=mix(c,uSky*1.25,gk*(1.-uNight)*.22*smoothstep(.02,.05,abs(fract((vP.x+vP.y)*.22+dot(reflect(-vd,n),vec3(.6,.3,.5)))-.5)-.36)); } } // painted houses: the glass is told by its colour
      else if(vK>3.5) c+=t*vec3(1.25,1.02,.78)*uNight*1.05*uPw; else if(vK>.5){ float h=h12(vec2(floor(vI+.5),floor(vS*97.))); vec3 w=h12(vec2(vI,vS*31.))<.72?vec3(1.,.74,.4):vec3(.72,.88,1.); c+=step(.42,h)*smoothstep(h*.7,h*.7+.1,uNight)*uPw*w*(.22+.5*dot(t,vec3(.34)))*(.7+.5*h); vec3 vd=normalize(cameraPosition-vW); { vec3 rf=reflect(-vd,n); float gl=smoothstep(.955,.975,dot(rf,uSun)+.018*(h-.5)); c+=gl*(1.-uNight)*uShOn*vec3(1.1,1.,.78)*(.55+.45*h); c=mix(c,uSky*1.25,(1.-uNight)*.20*smoothstep(.02,.05,abs(fract((vP.x+vP.y)*.22+dot(rf,vec3(.6,.3,.5)))-.5)-.36)); } c+=(1.-uNight)*uSky*.10*pow(1.-max(dot(n,vd),0.),2.); }
      c=snow(c,n,vW,lit,smoothstep(.10,.5,op.x)); gl_FragColor=vec4(fog(c,vW),1.); }` });
}
export function contactMaterial() {
  return std({ uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `varying float a; void main(){ a=position.w; gl_Position=projectionMatrix*viewMatrix*vec4(position.xyz,1.); }`.replace('position.w', 'pw').replace('position.xyz', 'pp').replace('void main(){', 'void main(){ vec3 pp=position; float pw=pwIn;').replace('varying float a;', 'attribute float pwIn; varying float a;'), fragmentShader: `varying float a; void main(){ gl_FragColor=vec4(.10,.05,.06,a*a*.55); }` });
}
export function lineMaterial() {
  return std({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: COMMON + `varying vec3 vW; void main(){ float l=distance(vW,cameraPosition); float a=(1.-smoothstep(50.,150.,l))*mix(.62,.5,uNight); if(a<.02)discard; gl_FragColor=vec4(fog(vec3(.21,.12,.13),vW),a); }`,
  });
}
export const SWAY = `uniform float uGust; vec3 sway(vec3 p,float h){ float g=sin(uTime*.9-p.x*.10-p.z*.07)*.5+.5; g=g*g; float a=sin(uTime*1.7+p.x*.6+p.z*.5)*.05+sin(uTime*4.1+p.x*2.3+p.y*1.7)*.018*(1.+g*2.)+g*.13; a=a*(1.+uGust*1.5)+uGust*(.10+.10*sin(uTime*2.6+p.x*.21)); p.x+=a*h; p.z+=a*h*.55; return p; }`;
// cards of leaves, blossom, grass; dk = colour of the shaded inside of a crown
export function foliageMaterial(tex, dk) {
  return std({
    uniforms: { ...U, uLeaf: { value: tex }, uDk: { value: V3(...(dk || [1, 1, 1])) } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; varying vec3 vC,vN,vW; varying vec2 vU; varying float vG; uniform float uTime; uniform vec3 uDk,uMe; ${SWAY}
      void main(){ vU=uv; vG=0.;
      #ifdef USE_INSTANCING
        vC=instanceColor*mix(uDk,vec3(1.),smoothstep(.22,.8,color.r)); vN=normalize(mat3(instanceMatrix)*normal); vec3 p=(instanceMatrix*vec4(position,1.)).xyz; p=sway(p,clamp(position.y*.28,0.,1.6));
      #else
        vC=color; vN=normal; vec3 p=position; float h=uv.y>.5&&uv.x>.5?step(.02,fract(uv.y*2.))*.9*fract(uv.y*2.):clamp(p.y*.3,0.,1.2); if(uv.y>.5&&uv.x>.5){ vG=1.; p.y-=h*.8*smoothstep(48.,66.,distance(p.xz,cameraPosition.xz)); vec2 d=p.xz-uMe.xz; float l=length(d); p.xz+=d/(l+.01)*smoothstep(1.1,.2,l)*h*.55; p.y-=smoothstep(1.,.1,l)*h*.22; } p=sway(p,h);
      #endif
      vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: COMMON + `uniform sampler2D uLeaf; varying vec3 vC,vN,vW; varying vec2 vU; varying float vG;
      void main(){ vec4 t=texture(uLeaf,vU); float ds=distance(vW,cameraPosition); if(t.a<mix(.5,.2,smoothstep(12.,70.,ds)))discard; if(ds<16.){ vec3 e=uMe+vec3(0.,1.1,0.)-cameraPosition; float L=length(e); e/=L; vec3 q=vW-cameraPosition; float al=dot(q,e); float rr=length(q-e*al); float cut=max(1.-smoothstep(.7,1.9,rr+max(al-L+.6,0.)*4.),1.-smoothstep(1.2,2.6,ds))*step(L,14.)*(1.-vG); if(cut>.02&&smoothstep(.30,.70,textureLod(uNoise,vW.xz*.21+vW.y*vec2(.17,-.13),0.).r)<cut*1.05)discard; } vec3 n=normalize(vN); vec3 b=vC*t.rgb*1.1;
        float d=dot(n,uSun),sh=shadow(vW+n*.25,n); float planes=d+(t.g-.72)*.50;
        float lit=(.17+.51*smoothstep(-.08,.05,planes)+.32*smoothstep(.50,.63,planes))*mix(.36,1.,sh);
        vec3 c=b*(mix(uGnd,uSky,n.y*.5+.5)*(1.16+.20*n.y)+uSunCol*lit*1.16); c+=b*vec3(.025,.13,.12)*(1.-lit)*(1.-uNight);
        vec3 vd=normalize(vW-cameraPosition);
        // Sunlit edges of leaf clusters above cool, jade-coloured undersides.
        float green=smoothstep(.01,.12,vC.g-vC.r);
        float back=max(dot(vd,uSun),0.);
        float sunward=smoothstep(.18,.85,back);
        float thin=smoothstep(.52,.78,t.g)*(1.-smoothstep(.83,.99,t.a));
        float day=(1.-uNight)*(1.-uRain);
        c*=mix(vec3(1.),vec3(.76,.98,1.12),green*(1.-lit)*day);
        c+=b*uGlow*back*back*back*mix(.22,.48,green)*day*(.4+.6*sh);
        c+=vec3(.38,.31,.073)*green*day*sh*(.35+.65*sunward)*smoothstep(.25,.55,planes)*(.3+thin);
        c+=vec3(.11,.042,.035)*(1.-green)*day*sh*smoothstep(.55,.78,planes);
        c+=b*vec3(.16,.13,.16)*(1.-lit)*(1.-uNight)*step(vC.g*1.02,vC.b)*step(vC.b,vC.r); c+=b*cityTint(vW)*uNight*.38*exp(-max(vW.y,0.)*.12); c=mix(c,vec3(dot(c,vec3(.34,.5,.16)))*vec3(.92,.94,1.12),.38*uNight); c=snow(c,normalize(n+vec3(0.,t.g*.9-.25,0.)),vW,sh,.95);
        gl_FragColor=vec4(fog(c,vW),1.); }`,
  });
}
export function leafShadow(tex) { return std({ uniforms: { ...U, uLeaf: { value: tex } }, side: THREE.DoubleSide, vertexShader: `varying vec2 vU; uniform float uTime; ${SWAY} void main(){ vU=uv; vec3 p=position;
      #ifdef USE_INSTANCING
      float h=clamp(p.y*.28,0.,1.6); p=sway((instanceMatrix*vec4(p,1.)).xyz,h);
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `uniform sampler2D uLeaf; varying vec2 vU; void main(){ if(texture(uLeaf,vU).a<.45)discard; gl_FragColor=vec4(1.); }` }); }
export function waterMaterial() {
  return std({
    uniforms: U,
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: COMMON + `uniform vec3 uTop,uHor; varying vec3 vW; void main(){ vec3 d=normalize(cameraPosition-vW); vec2 p=vW.xz;
      float n=texture(uNoise,p*.035+vec2(uTime*.008,0.)).r*.6+texture(uNoise,p*vec2(.12,.05)-uTime*.012).r*.4; float fr=pow(1.-max(d.y,0.),2.);
      float sea=smoothstep(330.,372.,max(abs(vW.x),abs(vW.z))); vec3 lt=uSky+uSunCol*.6; float w2=texture(uNoise,p*vec2(.05,.42)+vec2(uTime*.010,uTime*.02)).r-.5; float ry=d.y+w2*.34+(n-.5)*.22;
      vec3 deep=mix(vec3(.105,.135,.110),vec3(.07,.17,.19),sea)*lt*1.15,sk=mix(uHor*.80,uTop*.9+.06,clamp(d.y*1.6,0.,1.));
      vec3 bank=mix(vec3(.16,.20,.12),vec3(.36,.30,.21),smoothstep(.42,.60,texture(uNoise,vec2(p.x*.021+w2*.03,.3)).r))*lt*.85; vec3 rf=mix(bank,sk,mix(smoothstep(.20,.34,ry),1.,sea));
      vec3 c=mix(deep,rf,clamp(.20+fr*.75,0.,.9)); float gl=smoothstep(.60,.64,n+w2*.25); c+=gl*(sk*.16+uSunCol*.10)*(1.-uNight*.6); vec3 hv=normalize(d+uSun); c+=uGlow*pow(max(dot(normalize(vec3(w2*.5,1.,(n-.5)*.5)),hv),0.),220.)*1.3*(1.-uNight)*uShOn;
      c+=cityTint(vW*3.)*uNight*smoothstep(.5,.66,n)*.5; gl_FragColor=vec4(fog(c,vW),1.); }`,
  });
}
export function signMaterial(tex) {
  return std({
    uniforms: { ...U, uSign: tex.isTexture ? { value: tex } : tex },
    vertexShader: `attribute vec3 color; varying vec3 vC,vN,vW; varying vec2 vU; void main(){ vC=color; vN=normal; vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: COMMON + `uniform sampler2D uSign; varying vec3 vC,vN,vW; varying vec2 vU; void main(){ if(VEIL(vW))discard; vec3 t=texture(uSign,vU).rgb; vec3 n=normalize(vN);
      vec3 c=t*(mix(uGnd,uSky,n.y*.5+.5)+uSunCol*smoothstep(-.1,.4,dot(n,uSun))); float fl=vC.x<.06?step(.25,fract(sin(floor(uTime*9.)+vC.y*50.)*43758.5)):1.;
      c=mix(c,t*1.45*fl*mix(.12,1.,uPw)+.02,uNight); gl_FragColor=vec4(fog(c,vW*1.),1.); }`,
  });
}
// Skinned cel material. Every character owns a small uniform set, the rest is shared.
const CHV = `attribute vec3 color; attribute float aF; varying vec3 vC,vN,vW; varying vec2 vU; varying float vF; varying vec3 vL;
#include <common>
#include <skinning_pars_vertex>
uniform vec3 uSw; uniform float uArt; uniform sampler2D uBody; varying vec3 vS;
attribute float aCv; varying float vCv; vec3 loose(vec3 p){ vCv=aCv; vS=p-vec3(0.,1.545,.004); if(uArt<.5)return p; float w=0.; if(skinIndex.x>1.5&&skinIndex.x<2.5){ vec3 q=p-vec3(0.,1.55,-.01); float r=length(q); if(r>.10&&aF<3.5){ vec3 c=textureLod(uBody,uv,3.).rgb; w=smoothstep(.105,.185,r+max(-q.y,0.)*.35)*(1.-smoothstep(.16,.30,dot(c,vec3(.34)))); } } else if(skinIndex.x<1.5&&p.y>.88) w=(1.-smoothstep(.90,1.04,p.y))*.75+smoothstep(-.09,-.17,p.z)*smoothstep(1.24,1.34,p.y)*.5; else if(skinIndex.x<.5) w=(1.-smoothstep(.76,.90,p.y))*smoothstep(.12,.17,abs(p.x))*.4;
  return p+uSw*w+vec3(sin(p.x*31.+p.y*17.+uSw.x*90.),0.,cos(p.x*23.+p.y*29.))*length(uSw)*.22*w; }
`;
export function charMaterial(own) {
  return std({
    uniforms: { ...U, ...own },
    vertexShader: CHV + `uniform vec3 uSun; varying vec3 vSh; void main(){ vC=color; vU=uv; vF=aF; vL=position;
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      transformed=loose(transformed);
      #include <skinning_vertex>
      vSh=transpose(mat3(getBoneMatrix(skinIndex.x)))*uSun; vS=mat3(getBoneMatrix(skinIndex.x))*vS; vN=normalize(mat3(modelMatrix)*objectNormal); vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + `varying vec3 vSh; uniform vec3 uJt[6]; uniform vec4 uDy[3]; uniform float uHero,uArt,uFm,uWt,uIce; uniform vec3 uRim; varying float vCv; varying vec3 vS; uniform sampler2D uFace,uBody; uniform float uFr,uFlash,uGhost,uDis; uniform vec3 uFlC; uniform vec3 uLamp,uLampD,uFc; varying vec3 vC,vN,vW,vL; varying vec2 vU; varying float vF;
      void main(){ vec3 n=normalize(vN); vec3 vd=normalize(cameraPosition-vW); vec3 b=vC; float e=0.;
        if(uDis>0.){ float q=texture(uNoise,vL.xy*.9+vL.z*.4).r; if(q<uDis*.9)discard; e+=smoothstep(uDis*.9+.09,uDis*.9,q)*2.; }
        if(vF>2.5){ b=texture(uBody,vU,uArt<.5&&uGhost<.05?-1.1:0.).rgb; if(vF>3.5&&uFc.z>0.){ vec2 q=(vL.xy-uFc.xy)/uFc.z; vec2 k=vec2(q.x*.25,q.y*.5); vec2 gx=dFdx(k),gy=dFdy(k); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float fi=q.y>.405?uFr:uFm; vec4 t=textureGrad(uFace,vec2(k.x+mod(fi,4.)*.25,k.y+(fi<3.5?.5:0.)),gx,gy); b=mix(b,t.rgb/max(t.a,.001),t.a); } } if(uGhost>.2&&uGhost<.5)e+=smoothstep(.30,.42,min(b.r,b.g)-b.b); } else if(vF>.5&&vU.x>0.&&vU.x<1.&&vU.y>0.&&vU.y<1.){ vec4 t=texture(uFace,vec2((vU.x+(vF>1.5?3.:uFr))*.25,vU.y)); b=mix(b,t.rgb,t.a); if(uGhost>.5)e+=t.a*1.4; else if(uGhost>.2)e+=t.a*smoothstep(.62,.8,max(t.r,t.g))*smoothstep(.12,.3,max(t.r,t.g)-t.b); }
        float d=dot(n,uSun),sw0=shadow(vW,n); float lit=(smoothstep(.0,.035,d)*.84+smoothstep(.55,.585,d)*.22)*sw0; vec3 amb=mix(uGnd,uSky,n.y*.35+.65);
        amb=mix(amb,vec3(dot(amb,vec3(.34)))*vec3(1.08,1.,.98),.5)*1.06; vec3 c=b*(amb+uSunCol*lit*.62);
        if(uArt>.5){ // two clean tones with a hard edge, as in a drawn film
          float mn=step(2.5,vF),hd=step(1.405,vL.y)*mn,lum=dot(b,vec3(.3,.55,.15)),skin=step(1.24,vL.y)*smoothstep(.08,.16,b.r-b.b)*step(.30,lum)*mn,hair=hd*(1.-smoothstep(.17,.25,lum))*step(vF,3.5); b=mix(b,vec3(.94,.76,.62)*mix(.92,1.,b.r),skin*smoothstep(.17,.34,b.r-b.g)*step(vF,3.5)*.8); vec3 s=normalize(vS); float sl=sw0;
          // Dye and embroidery in bind space, so the design follows the skinned cloth.
          if(uHero>.5 && vF>2.5){
            bool lead=uHero<1.5;
            vec3 thread=lead?vec3(1.,.62,.16):vec3(1.,.24,.22);
            float cloth=smoothstep(.86,.94,vL.y)*(1.-smoothstep(1.36,1.41,vL.y))*(1.-smoothstep(.22,.43,lum));
            b+=cloth*(lead?vec3(.016,.059,.139):vec3(.086,.022,.053));
            b+=hair*vec3(.038,.046,.094)*smoothstep(.18,.42,s.y);
            // dyes from the wardrobe: the painted folds stay, the colour changes
            float leg=smoothstep(.115,.135,vL.y)*(1.-smoothstep(lead?.95:.845,lead?1.:.865,vL.y))*(1.-smoothstep(.21,.25,abs(vL.x)))*(lead?smoothstep(.05,.10,b.r-b.b)*smoothstep(.10,.2,lum):1.-smoothstep(.3,.42,lum));
            b=mix(b,uDy[1].rgb*clamp(lum/(lead?.56:.15),.35,1.3),leg*uDy[1].a);
            b=mix(b,uDy[0].rgb*clamp(.52+lum*3.2,.45,1.4),smoothstep(lead?.79:.845,lead?.81:.865,vL.y)*(1.-smoothstep(1.36,1.41,vL.y))*(1.-smoothstep(.22,.43,lum))*(1.-leg)*uDy[0].a);
            b=mix(b,uDy[2].rgb*clamp(.5+lum*3.4+smoothstep(.18,.42,s.y)*.35,.4,1.6),hair*uDy[2].a);
            vec2 p=(vL.xy-vec2(0.,lead?1.145:1.12))/(lead?.088:.065);
            float r=length(p),aa=clamp(fwidth(r)*.58,.012,.23);
            float sun=length(p-vec2(0.,.32))-.39;
            float peak=p.y+abs(p.x)*.85;
            float stitch=min(abs(r-.94)-.042,min(abs(peak)-.086,abs(peak+.29)-.048));
            float mark=min(stitch,max(sun,.15-peak));
            float mask=(1.-smoothstep(-aa,aa,mark))*(1.-smoothstep(1.-aa,1.+aa,r));
            b=mix(b,peak>.14?thread:vec3(.99,.91,.72),mask*step(vL.z,lead?-.05:-.165)*cloth);
          }
          float df=dot(normalize(vec3(s.x,s.y*.30,s.z)),normalize(vec3(uSun.x,uSun.y*.30,uSun.z))); float fon=smoothstep(-.20,-.155,df); { // the shade of a face is one drawn curve: it moves from ear to ear as the light goes round the head
            float an=atan(abs(vSh.x),vSh.z),fu=vL.x/.078*sign(vSh.x+1e-4),fv=(vL.y-1.525)/.10,th=mix(-1.5,1.55,smoothstep(.55,2.45,an))+.30*fv*fv-.10*step(fv,-.55)-.34*exp(-(fv+.18)*(fv+.18)*14.)*smoothstep(.9,1.6,an),wd=fwidth(fu)*1.2+.015; fon=mix(fon,smoothstep(th-wd,th+wd,fu),smoothstep(-.005,.03,vL.z)*step(1.42,vL.y)); }
          float on=mix(smoothstep(-.02,.035,d),fon,skin)*mix(1.,sl,.85);
          float fr0=smoothstep(1.578,1.584,vL.y+textureLod(uNoise,vec2(vL.x*6.,.37),0.).r*.022-.011)*skin*step(.02,vL.z); on*=1.-fr0*.85; float nk=skin*(1.-smoothstep(1.428,1.434,vL.y-abs(vL.x)*.12))*step(vL.z,.085); on*=1.-nk*.7;
          float pk=max(uSunCol.r,max(uSunCol.g,uSunCol.b))+.001; vec3 wm=mix(vec3(1.),uSunCol/pk,.34)*1.07,cs=mix(vec3(.64,.60,.80),vec3(.87,.70,.73),skin); { float cl=1.-skin,fw=fwidth(vCv)*.9+.02,nr=1.-smoothstep(5.,13.,length(cameraPosition-vW)); // folds: a dark pen line in the hollow, a lighter ridge beside it; hair gets grooves between the locks
            float th=hair>.5?.07:.20; float fd=smoothstep(th-fw,th+fw,vCv),fs=smoothstep(th-.13-fw,th-.13+fw,vCv),rg2=smoothstep(.34-fw,.34+fw,-vCv);
            if(vF>2.5){ float oc=1.-smoothstep(mix(.30,.40,skin),mix(.37,.47,skin),vC.r); on*=1.-oc*mix(.9,.7,skin); fs=max(fs,(1.-smoothstep(.24,.30,vC.r))*.9); } /* baked shade: under the hood, the chin, the pocket flaps, between the locks */ vec3 deep=hair>.5?vec3(.42,.44,.62):mix(vec3(.70,.68,.78),vec3(.56,.46,.50),smoothstep(.06,.25,lum)),soft=hair>.5?vec3(.74,.76,.90):vec3(.80,.76,.84); float on2=cl*mix(.35,1.,nr); b*=mix(vec3(1.),soft,fs*on2*.85); b*=mix(vec3(1.),deep,fd*on2); b+=b*rg2*on2*(hair>.5?.55:.16)*(1.-fd)+rg2*on2*lum0(b)*.05; }
          vec3 day=b*mix(cs,wm,on); day*=mix(1.,mix(.80,.92,skin),(1.-on)*smoothstep(-.42,-.50,d+(texture(uBody,vU).g-.5)*.12)*(1.-hair)); day*=1.+.10*on*smoothstep(.70,.74,d)*(1.-hair);
          vec3 l0=amb+uSunCol*lit*.62; float m=dot(l0,vec3(.333)); l0=mix(vec3(m),l0,.45); vec3 nt=b*mix(l0,vec3(1.),.22+.16*skin); c=mix(day*mix(1.,.80,uRain),nt,smoothstep(.25,.95,uNight));
          float an=atan(vL.x,vL.z+.02),jg=textureLod(uNoise,vec2(an*1.7,.21),0.).r*.62+textureLod(uNoise,vec2(an*5.3,.63),0.).r*.38; float hh=s.y+(jg-.5)*.62; float ring=smoothstep(.40,.42,hh)*(1.-smoothstep(.50+(jg-.4)*.16,.525+(jg-.4)*.16,hh)); vec3 rc=mix(vec3(.30,.33,.44),uGlow*.62,(1.-smoothstep(.12,.42,uSun.y))*.75); c=mix(c,rc*mix(1.,.55,uNight)*mix(.55,1.,on),ring*hair*.78);
          float wk=uWt*(1.-step(3.5,vF)*.6); c=mix(c,c*mix(vec3(.58,.60,.68),vec3(.92,.93,.97),skin),wk); float wsp=smoothstep(.66,.70,textureLod(uNoise,vec2(vL.x*7.+vL.z*5.,vL.y*.55+uTime*.035),0.).r); float wed=smoothstep(.50,.62,1.-max(dot(n,vd),0.)); c+=wk*mix(vec3(.10,.13,.18),uLamp*.5+.08,.35)*(wsp*.55*(1.-skin*.7)+wed*.8)*mix(1.,.6,uNight); }
        else if(uGhost<.05){ float lum=dot(b,vec3(.3,.55,.15)),skin=smoothstep(.10,.18,b.r-b.b)*step(.42,lum)*step(.9,vL.y); float on=smoothstep(-.02,.03,d)*mix(1.,sw0,.85),pk=max(uSunCol.r,max(uSunCol.g,uSunCol.b))+.001;
          vec3 wm=mix(vec3(1.),uSunCol/pk,.34)*1.07,day=b*mix(mix(vec3(.63,.60,.80),vec3(.87,.70,.73),skin),wm,on); vec3 l0=amb+uSunCol*lit*.62; float m=dot(l0,vec3(.333)); l0=mix(vec3(m),l0,.55); c=mix(day*mix(1.,.80,uRain),b*mix(l0,vec3(1.),.16),smoothstep(.25,.95,uNight)); }
        float ll=smoothstep(.0,.12,dot(n,uLampD)); c+=b*uLamp*(.35+.65*ll);
        float rim=smoothstep(.64,.70,1.-max(dot(n,vd),0.))*(1.-uArt*.32);
        if(uArt>.5 && uGhost<.05){
          float edge=smoothstep(.62,.72,1.-max(dot(n,vd),0.));
          float key=smoothstep(.10,.38,d)*mix(.42,1.,sw0);
          float he=step(.5,uHero); c+=edge*mix(uRim*max(key,he*.40)*(1.-uRain*.6),mix(vec3(.085,.13,.24)*smoothstep(.0,.5,n.y),uRim*.62*smoothstep(-.5,.4,n.y),he),uNight); // each hero has a colour of his own along the edge
          c+=vec3(.052,.067,.105)*smoothstep(.25,.4,n.y)*(1.-smoothstep(.11,.38,lum0(c)));
        } c+=rim*(uGlow*.22*(1.-uNight)*smoothstep(-.2,.6,d)+uLamp*.28*ll);
        { float dl=(1.-smoothstep(.12,.42,uSun.y))*(1.-smoothstep(.6,1.,uNight)); if(dl>.01){ vec3 sd=normalize(vec3(uSun.x,.18,uSun.z)); c+=uGlow*vec3(1.1,.78,.60)*dl*smoothstep(.54,.62,1.-max(dot(n,vd),0.))*smoothstep(.05,.35,dot(n,sd))*(.35+.65*smoothstep(-.2,.7,dot(-vd,sd))); } }
        if(uGhost>.5){ float w=textureLod(uNoise,vW.xy*.35+vec2(0.,-uTime*.12),0.).r; c=mix(vec3(.018,.012,.035),vec3(.13,.05,.24),smoothstep(.45,.7,w)); c+=rim*vec3(.62,.22,1.)*(.7+.5*w); if(e>0.)c=mix(c,b*1.3+vec3(.5,.2,.9)*.25,min(e,1.)); }
        else if(uGhost>.2){ c+=rim*vec3(.25,.5,.18)*uNight; if(e>0.)c=mix(c,uDis>0.?vec3(.6,1.1,.35):b*1.7,min(e,1.)); }
        if(vF>1.5&&vF<2.5&&vU.x<-.5)c=b*1.35; if(uIce>.01){ float l=dot(c,vec3(.34,.5,.16)),w=textureLod(uNoise,vL.xy*.8+vL.z*.5,0.).r; vec3 ic=mix(vec3(.07,.17,.40),vec3(.82,.95,1.08),smoothstep(.02,.60,l*(.8+.5*w)))*(1.-.35*uNight)+rim*vec3(.35,.75,1.15)+vec3(.10,.28,.46)*smoothstep(.52,.60,w)*.8; c=mix(c,ic,uIce*.86); } if(uArt>.5&&uGhost<.05){ float lm=dot(c,vec3(.299,.587,.114)),st=lm*7.,q=(floor(st)+smoothstep(.36,.64,fract(st)))/7.; c*=mix(1.,(q+.05)/(lm+.05),.75); } /* light on people lies in flat steps, as bright as before */ c=mix(c,uFlC,uFlash); gl_FragColor=vec4(fog(c,vW),1.); }`,
  });
}
export function charOutline(own) {
  return std({
    uniforms: { ...U, ...own }, side: THREE.BackSide,
    vertexShader: CHV + `float pen(vec3 p){ return .84+.32*fract(sin(dot(floor(p*21.),vec3(12.9,78.2,37.7)))*43758.5); } void main(){ vC=color; vL=position; vU=uv; vF=aF;
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      transformed=loose(transformed);
      #include <skinning_vertex>
      vec4 w=modelMatrix*vec4(transformed,1.); vec3 n=normalize(mat3(modelMatrix)*objectNormal); float d=distance(cameraPosition,w.xyz); w.xyz+=n*clamp(.0010+d*.00155,.0026,.030)*pen(position)*mix(1.,.72,step(3.5,aF)); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + `uniform float uGhost,uDis; uniform sampler2D uBody; varying vec3 vC,vW,vL; varying vec2 vU; varying float vF; void main(){ if(vF>3.5)discard; /* the face has its own drawn lines */ vec3 ic=vF>2.5?texture(uBody,vU).rgb*.8:vC; if(uDis>0.&&texture(uNoise,vL.xy*.9+vL.z*.4).r<uDis*.9)discard; gl_FragColor=vec4(fog(uGhost>.5?vec3(.42,.12,.75):(dot(ic,vec3(.33))>.55?ic*vec3(.33,.29,.38):ic.r-ic.b>.12?ic*vec3(.30,.20,.17):ic*vec3(.15,.14,.19)),vW),1.); }`,
  });
}
export function carMaterial(outline, body, cop) { // body = { glsl, tex }: a car that can be bent
  return std({
    uniforms: body ? { ...U, uCar: { value: body.tex } } : U, side: outline ? THREE.BackSide : THREE.FrontSide, defines: body ? cop ? { BODY: 1, COP: 1 } : { BODY: 1 } : {},
    vertexShader: `attribute vec3 color; attribute float aP; varying vec3 vC,vN,vW; varying float vP;
      ${body ? body.glsl : ''}
      void main(){ vP=mod(aP,8.); vC=color; vec3 q=position,l=normal;
      #ifdef USE_INSTANCING_COLOR
      if(vP>.5&&vP<1.5) vC*=instanceColor;
      #endif
      #ifdef BODY
      bend(q,l);
      #endif
      mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
      m=m*instanceMatrix;
      #endif
      vN=normalize(mat3(m)*l); vec4 w=m*vec4(q,1.); ${outline ? 'w.xyz+=vN*clamp(.006+distance(cameraPosition,w.xyz)*.0012,.01,.04);' : ''} vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + `varying vec3 vC,vN,vW; varying float vP;
      #ifdef BODY
      varying float vD,vG,vE; varying vec3 vQ; varying vec4 vRim;
      #endif
      void main(){ ${outline ? 'if(vP>1.5)discard; gl_FragColor=vec4(fog(vec3(.05,.03,.04),vW),1.);' : `
      vec3 n=normalize(vN),vd=normalize(cameraPosition-vW),b=vC; float lamp=1.,hole=0.,crack=0.;
      #ifdef COP
      if(vP>.5&&vP<1.5){ float fw=fwidth(vQ.y)+.001; b=mix(vec3(.085,.085,.11),b,smoothstep(.70-fw,.70+fw,vQ.y)); vec2 e=vec2(vQ.z-.05,vQ.y-.50)/.12; float a=atan(e.x,e.y),r=length(e)*(1.+.34*cos(a*5.+3.1416)*.6); if(abs(vQ.x)>.5&&r<1.)b=vec3(.95,.70,.20); }
      #endif
      #ifdef BODY
      if(vRim.w>.5){ float l=dot(vC,vec3(.333)); b=mix(b,vRim.rgb*(.62+l*.55),smoothstep(.16,.30,l)); }
      vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,vd)<0.)fn=-fn; n=normalize(mix(n,fn,smoothstep(.05,.22,abs(vD)))); // bent metal shows its folds
      float s1=textureLod(uNoise,vQ.zy*vec2(.35,.9)+vQ.x*.21,0.).r,s2=textureLod(uNoise,vQ.zx*.9+vQ.y,0.).r;
      if(vD<-1.){ b=vec3(.055,.05,.06)*(.7+s2); hole=1.; } else { float sc=smoothstep(.12,.7,vD)*step(.54,s1); b=mix(b,vec3(.42,.42,.44),sc*.75*step(vP,1.5)); b*=1.-clamp(vE*.55*smoothstep(.40,.62,s2)+smoothstep(.3,1.1,vD)*.35,0.,.75); }
      if(vP>1.5&&vP<2.5)lamp=1.-.92*step(.16,vD); if(vP>2.5){ float g=vD*1.4+vG; vec2 k=vQ.zy*1.7+vQ.x*.6; float r=textureLod(uNoise,k,0.).r,t=textureLod(uNoise,k*2.3+.3,0.).r; crack=smoothstep(.12,.3,g)*(1.-smoothstep(.0,.022,min(abs(fract(r*5.)-.5),abs(fract(t*4.)-.5)))); hole=max(hole,step(.75,g)*step(.5-.14*(g-.75),r)); }
      #endif
      float sw0=shadow(vW,n),lit=(smoothstep(0.,.035,dot(n,uSun))*.84+smoothstep(.5,.535,dot(n,uSun))*.2)*sw0; vec3 c=b*(mix(uGnd,uSky,n.y*.4+.6)+uSunCol*lit*.9);
      c+=b*cityTint(vW)*uNight*.7; vec3 r=reflect(-vd,n); float g=smoothstep(.1,.5,r.y); if(vP>.5&&vP<1.5&&hole<.5)c+=(uSky*.35+cityTint(vW+r*20.)*uNight*.3)*smoothstep(.55,.62,texture(uNoise,r.xz*.3+vW.xz*.02).r)*g*.7;
      if(vP>.5&&vP<1.5&&hole<.5){ float wv=textureLod(uNoise,vW.xz*.11+n.xz*.2,0.).r*.10-.05,sk=smoothstep(.0,.03,r.y+wv),fr=pow(1.-max(dot(n,vd),0.),3.); c=mix(c*mix(vec3(.80,.80,.90),vec3(1.),sk),uSky*1.05+.04,sk*(.10+.5*fr)*(1.-.6*uNight)); c+=vec3(1.1,1.04,.9)*smoothstep(.972,.980,dot(r,uSun))*sw0*(1.-uNight)*uShOn; }
      if(vP>2.5){ if(hole>.5)c=vec3(.03,.03,.04)*(uSky+.3); else c=mix(c,mix(uSky*.9,vec3(.05,.06,.09)+cityTint(vW+r*30.)*.25,uNight),.55+.3*smoothstep(.3,.34,abs(fract(r.x*1.5+.2)-.5))); c=mix(c,uSky*1.1+.12,crack*.8*(1.-hole)); } else if(vP>1.5)c=b*mix(.9,1.9,uNight)*lamp;
      #ifdef BODY
      c=snow(c,n,vW,lit,vP>2.5?0.:.30);
      #else
      c=snow(c,n,vW,lit,.95);
      #endif
      gl_FragColor=vec4(fog(c,vW),1.);`} }`,
  });
}

// One instanced quad batch draws halos(0), ground pools(1), wet streaks(2), particles(3), warning rings(4), soft blob shadow(5)
const quad = new THREE.PlaneGeometry(2, 2);
export class GlowBatch {
  constructor(max, dynamic) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.a = new Float32Array(max * 9); this.max = max; this.n = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, 9); if (dynamic) this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); g.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.buf, 3, 3)); g.setAttribute('iP', new THREE.InterleavedBufferAttribute(this.buf, 3, 6));
    const m = std({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 iPos,iCol,iP; uniform float uNight,uFogD,uTime,uRain,uPw; uniform vec3 uSun; varying vec2 q; varying vec4 c; varying float ty; varying vec2 sd;
      void main(){ q=position.xy; ty=iP.y; vec3 w; vec3 dc=cameraPosition-iPos; float d=length(dc),s=iP.x; c=vec4(iCol,0.); sd=iPos.xz;
        float k=ty<2.5?uNight*mix(1.,uPw,step(iCol.g,.98)):1.; if(ty<2.5&&uRain>.4){ float hs=fract(sin(dot(floor(iPos.xz*.5),vec2(12.9,78.2)))*43758.5); k*=1.-step(.86,hs)*step(.55,fract(sin(floor(uTime*13.)+hs*90.)*4375.5))*.85*uRain; } vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        if(ty<.5){ w=iPos+(rt*q.x+up*q.y)*s+dc/d*min(.5,d*.2); }
        else if(ty<1.5){ w=iPos+vec3(q.x,0.,-q.y)*s; }
        else if(ty<2.5){ vec2 a=dc.xz; float D=max(length(a),.01); a/=D; float R=D*iP.z/(iP.z+max(dc.y,.3)); vec2 p=iPos.xz+a*R*(1.+q.y*.6)+vec2(-a.y,a.x)*q.x*s*(.35+R*.02); w=vec3(p.x,iPos.y,p.y); k*=smoothstep(90.,18.,D)*min(1.,4./iP.z)*.85; }
        else if(ty<3.5){ w=iPos+(rt*q.x+up*q.y)*min(s,d*.10); } // a spark at the lens stays a spark
        else if(ty>5.5){ float a=uTime*(1.3+fract(iP.z)*1.4)+iP.z,b2=uTime*.9+iP.z*2.3; vec3 e1=vec3(cos(a),sin(a)*.5,sin(a)*.86),e2=normalize(cross(e1,vec3(sin(b2),cos(b2),.4))); w=iPos+(e1*q.x*.62+e2*q.y)*s; float lt=abs(dot(cross(e1,e2),uSun)); float bk=pow(max(dot(-dc/d,uSun),0.),4.); c.rgb*=.72+.28*smoothstep(.2,.6,lt)+bk*.5*(1.-uNight); }
        else { w=iPos+vec3(q.x,0.,-q.y)*s; }
        float f=exp(-pow(d*uFogD,1.6)); c.rgb*=k*f; if(ty>4.5&&ty<5.5)c=vec4(0.,0.,0.,iCol.x*f);
        gl_Position=(k*f<.02||d>300.)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 q; varying vec4 c; varying float ty; varying vec2 sd; void main(){ float r=length(q),a; if(ty>5.5){ float y=q.y*.5+.5,wd=.95*sqrt(max(y*(1.02-y*.93),0.))*1.35*y+.10*(1.-y); if(abs(q.x)>wd||q.y>.92-max(0.,.26-abs(q.x)*1.4))discard; gl_FragColor=vec4(c.rgb*mix(vec3(.93,.62,.74),vec3(1.,.97,1.),smoothstep(.0,.75,y))*(1.-.10*step(abs(q.x),.05)),1.); return; }
        if(ty<.5){ a=max(0.,1.-r); a=a*a*a*.55+smoothstep(.16,.02,r)*.7; }
        else if(ty<1.5){ a=max(0.,1.-r*r); a=a*a*.26; }
        else if(ty<2.5){ float n=texture(uNoise,vec2(q.x*.12,q.y*.9)+sd*.13+uTime*.006).r; a=pow(1.-q.x*q.x,2.)*(1.-q.y*q.y)*smoothstep(.36,.62,n)*.75; }
        else if(ty<3.5){ a=smoothstep(1.,.55,r); }
        else if(ty<4.5){ a=smoothstep(1.,.97,r)*(smoothstep(.86,.9,r)*.9+.22); }
        else { a=smoothstep(1.,.2,r); gl_FragColor=vec4(0.,0.,0.,a*c.a); return; }
        if(a<.004)discard; gl_FragColor=vec4(c.rgb*a,ty>2.5&&ty<3.1?a*.85:0.); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; g.instanceCount = 0;
  }
  add(x, y, z, r, g, b, size, type = 0, h = 0) { if (this.n >= this.max) return; const a = this.a, i = this.n++ * 9; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r; a[i + 4] = g; a[i + 5] = b; a[i + 6] = size; a[i + 7] = type; a[i + 8] = h; }
  begin() { this.n = 0; }
  end() { this.geo.instanceCount = this.n; this.buf.needsUpdate = true; }
}

// the user's Blender clouds, rendered to a panorama
export async function loadSky() { try { const t = await new THREE.TextureLoader().loadAsync('models/clouds.webp'); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return () => { U.uCloud.value?.dispose(); U.uCloud.value = t; U.uCl.value = 1; }; } catch { return () => {}; } }
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), std({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z=gl_Position.w*.99999; }`,
    fragmentShader: COMMON + `uniform vec3 uTop,uHor; uniform sampler2D uCloud; uniform float uCl,uMoon; uniform vec4 uStar; varying vec3 d;
      float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h12(vec2(i,1.)),h12(vec2(i+1.,1.)),f); }
      void main(){ vec3 v=normalize(d); float h=v.y; vec3 c=mix(uHor,uTop,pow(clamp(h*1.9,0.,1.),.62)); float s=clamp(dot(v,uSun),0.,1.);
        c+=uGlow*(pow(s,6.)*.38+pow(s,60.)*.5)*(1.-uNight*.9);
        if(uNight>.05){ vec2 g=vec2(atan(v.z,v.x)*70.,v.y*90.); float st=h12(floor(g)); vec2 f=fract(g)-.5; c+=step(.972,st)*smoothstep(.13,.03,length(f))*uNight*smoothstep(.08,.4,h)*(.4+.6*sin(uTime*2.+st*900.)*.5+.3);
          vec3 mo=normalize(vec3(-.45,.42,-.6)); float md=dot(v,mo); vec3 mr=normalize(cross(mo,vec3(0.,1.,0.))),mu=cross(mr,mo); vec2 mp=vec2(dot(v,mr),dot(v,mu)); float cr=texture(uNoise,mp*2.2+.3).r; float disc=smoothstep(.99640,.99675,md); vec3 mc=mix(vec3(.80,.80,.92),vec3(1.06,1.02,.90),smoothstep(.40,.56,cr)); float ph=smoothstep(.0770,.0850,length(mp-vec2(uMoon*.168,uMoon*.03))); mc=mix(mc,c+vec3(.04,.04,.08),step(.02,abs(uMoon))*(1.-ph)); c=mix(c,mc,disc*uNight); if(uStar.w>=0.){ vec3 s0=normalize(uStar.xyz),dr=normalize(cross(s0,vec3(.2,1.,.3))); vec3 hp=normalize(s0+dr*uStar.w*.55-vec3(0.,uStar.w*.16,0.)); vec3 q=v-hp; float al=dot(q,-dr); float ac=length(q+dr*al); c+=vec3(.9,.95,1.)*smoothstep(.0035*(1.-al*4.),.0,ac)*step(0.,al)*smoothstep(.22,.0,al)*(1.-smoothstep(.7,1.,uStar.w))*1.4; } c+=uNight*(1.-disc)*(pow(max(md,0.),60.)*vec3(.30,.32,.55)*.8+pow(max(md,0.),700.)*vec3(.5,.5,.6)*.5); float mw=texture(uNoise,vec2(v.x*1.3+v.y*.8,v.z*1.1-v.y)).r*exp(-pow((v.x*.62+v.z*.42-v.y*.35)*3.2,2.)); c+=uNight*smoothstep(.12,.5,h)*mw*vec3(.16,.15,.32); }
        if(h>.04){ vec2 q=v.xz/(h+.16); float w=texture(uNoise,q*.05+uTime*.0004).r; float a=texture(uNoise,q*vec2(.030,.115)+vec2(w*.16+uTime*.0011,w*.10)).r,b=texture(uNoise,q*vec2(.09,.30)+uTime*.0016).r; float ci=smoothstep(.50,.66,a*.72+b*.28)*smoothstep(.04,.22,h)*(1.-uRain); c=mix(c,mix(uHor*1.06+uSunCol*.10,uTop*1.6+.02,uNight*.8),ci*mix(.72,.22,uNight)); } // high thin clouds move on their own
        if(h>.015&&h<.86){ float az0=atan(v.z,v.x)/6.28318+uTime*.00022; vec4 k=textureLod(uCloud,vec2(az0,asin(h)/1.05),0.); if(uCl>.5)k.a=k.g; vec3 lt=vec3(1.02)*min(uSky*.62+uSunCol*.9+.12*(1.-uNight),vec3(1.)); vec3 sd=mix(uHor*.93,uTop+vec3(.35),.35)*mix(1.,.55,uNight); float low=1.-smoothstep(.12,.42,uSun.y); low*=1.-smoothstep(.55,1.,uNight); sd=mix(sd,mix(uTop*.8+vec3(.20,.04,.12),vec3(.84,.27,.26),smoothstep(.55,.0,h)),low*.85); lt=mix(lt,mix(vec3(1.02,.50,.44),vec3(1.25,.66,.22),smoothstep(-.1,.85,s)),low*.95); vec2 sv=vec2(atan(uSun.z,uSun.x)/6.28318,asin(uSun.y)/1.05)-vec2(az0,asin(h)/1.05); sv.x=fract(sv.x+.5)-.5; sv=normalize(sv*vec2(4.,1.)+vec2(0.,.35))*vec2(.25,1.); vec4 k2=textureLod(uCloud,vec2(az0,asin(h)/1.05)+sv*.035,0.),k3=textureLod(uCloud,vec2(az0,asin(h)/1.05)+sv*.012,0.); float a2=uCl>.5?k2.g:k2.a,a3=uCl>.5?k3.g:k3.a; float vol=clamp(.06+k.r*.86+(k.a-a2)*.30+(k.a-a3)*.35,0.,1.); vec3 cc=mix(sd,lt*1.03,smoothstep(.30,.92,vol)); cc=mix(cc,lt*1.12,smoothstep(.82,.98,vol)*.6); cc=mix(cc,cc+uGlow*.25,pow(s,4.)); float ca=smoothstep(.10,.80,k.a); c=mix(c,mix(cc,uTop*1.5+uHor*.35,uNight*.82),ca*mix(.94,.5,uNight)); }
        float dl=1.-smoothstep(.12,.42,uSun.y); c=mix(c,mix(vec3(1.3,1.2,.95),vec3(1.5,.70,.26),dl),smoothstep(.9984-.0014*dl,.9988-.0014*dl,s)*(1.-smoothstep(.6,1.,uNight)));
        float az=atan(v.z,v.x); vec3 far=mix(uFog,uTop*.7,.38); float mh=.02+.055*n1(az*5.)+.018*n1(az*19.); float fj=abs(az+1.57); float fh=.215-.52*pow(fj,.72)*.72;
        if(h<fh&&fh>0.){ float sn=smoothstep(0.,.006,h-.135-.02*n1(az*90.)); c=mix(mix(uFog,uTop*.75,.42),vec3(1.)*(uSky+uSunCol*.45),sn*.75); }
        if(h<mh)c=mix(c,far,.85);
        float cl=floor(az*95.); float bh=.012+.06*h12(vec2(cl,4.))*h12(vec2(floor(az*13.),2.)); if(h<bh){ c=mix(uFog,uTop*.55,.22); vec2 g=vec2(az*620.,h*520.); float w=step(.62,h12(floor(g)+cl)); vec2 f=step(.3,fract(g)); c+=w*f.x*f.y*uNight*vec3(1.,.72,.42)*.55*smoothstep(0.,.02,h); }
        c=mix(uFog,c,smoothstep(-.01,.03,h)); gl_FragColor=vec4(c,1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 60; return m;
}

// ---------- time of day ----------
const K = [ // hour, top, horizon, sun, ambientSky, ambientGround, fog, sunGlow, night
  [0, 0x0a1c42, 0x3c6290, 0x294468, 0x40608c, 0x303c56, 0x2a466c, 0x4c6694, 1],
  [4.6, 0x0e1c40, 0x4c4c74, 0x283e60, 0x425882, 0x343a54, 0x343c5c, 0x6a5c84, 1],
  [5.6, 0x4a6eac, 0xf8b890, 0xa87048, 0x8084a4, 0x786a70, 0xdcac98, 0xffbc7c, .45],
  [6.8, 0x4a8cc4, 0xf6dcb0, 0xd2a062, 0x98a0b4, 0x9c8c7e, 0xdad0b8, 0xffda90, 0],
  [10, 0x2a8ad2, 0xdcf2f6, 0xecc68e, 0xa4b2cc, 0xb8a28e, 0xb6dae8, 0xffe2a0, 0],
  [15, 0x3482c8, 0xe8f0ee, 0xefc084, 0xa2aeca, 0xba9c86, 0xc2d8de, 0xffd888, 0],
  [17.3, 0x5a86c4, 0xffe0a0, 0xfaae52, 0xa29ebc, 0xb08670, 0xf8c894, 0xffc456, 0],
  [18.1, 0x5a5cae, 0xff9440, 0xf08a40, 0x9088be, 0x94707a, 0xf2a468, 0xff8a2c, .08],
  [18.7, 0x43408e, 0xff7436, 0xd06a3a, 0x7a78b0, 0x74586e, 0xe08658, 0xff6a24, .42],
  [19.8, 0x122048, 0x5e4c70, 0x2c3a5c, 0x465a84, 0x383c52, 0x3a3e5e, 0x785c74, 1],
  [24, 0x0a1c42, 0x3c6290, 0x294468, 0x40608c, 0x303c56, 0x2a466c, 0x4c6694, 1]];
const KN = ['uTop', 'uHor', 'uSunCol', 'uSky', 'uGnd', 'uFog', 'uGlow'];
export let quality = { open: 0, shadows: true, dist: 260, lines: true, name: 'med' };
export function setTime(h) {
  let i = 0; while (i < K.length - 2 && K[i + 1][0] <= h) i++;
  const a = K[i], b = K[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  KN.forEach((n, j) => { const x = hex(a[j + 1]), y = hex(b[j + 1]); U[n].value.set(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)); });
  U.uNight.value = lerp(a[8], b[8], t);
  // sun runs east to west and stays fairly low for long painted light; by night the moon takes the slot
  const day = clamp((h - 5.4) / 13.8); let ang = lerp(.14, Math.PI - .14, day); const el = Math.sin(ang) * .82;
  if (h > 5.4 && h < 19.2) U.uSun.value.set(-Math.cos(ang), Math.max(el, .12), lerp(-.55, -.10, smooth(15.5, 18, h))).normalize(); else U.uSun.value.set(-.45, .62, -.6).normalize();
  U.uSunL.value.set(U.uSun.value.x, Math.min(U.uSun.value.y, .34), U.uSun.value.z).normalize(); // the sun as seen by the haze: always near the horizon
  U.uShOn.value = quality.shadows ? smooth(5.7, 6.5, h) * (1 - smooth(18, 18.9, h)) : 0;
  U.uFogD.value = lerp(1.25, 1.6, U.uNight.value) / quality.dist * lerp(1, .5, quality.open) * (quality.high || 1); // clear air out in the country
}

// ---------- painted textures ----------
// pictures painted by hand; a layer whose picture did not arrive keeps the drawn one
const ART = {}; export const loadArt = () => Promise.all(['grass', 'dirt', 'asphalt', 'stone', 'wood', 'tile', 'rock', 'needles', 'plaster'].map(n => fetch('models/tex/' + n + '.webp' + (window.VER || '')).then(r => r.blob()).then(b => createImageBitmap(b)).then(b => { ART[n] = b; }).catch(() => {})));
export function makeTextures(renderer, onStep) {
  const Z = quality.compact ? 1 : 2, SZ = S * Z; // drawn on a 512 grid, painted at 512 or 1024
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = SZ; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(Z, Z); return x; };
  const g = mk(), m = mk(), S0 = rng(77); let R = S0; // the order of the draws below is what the land was planted with: new paint takes numbers of its own
  // 10 ground layers, 8 facades, 4 storefronts, 3 construction materials, 2 of wear.
  // Pack each canvas immediately instead of retaining two full RGBA copies per layer.
  const n = 10 + 8 + 4 + 3 + 2 + 3, LY = packs(renderer) && layers(SZ, SZ, { alpha: 1, repeat: 1, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); let data = LY ? null : new Uint8Array(SZ * SZ * 4 * n);
  let idx = 0;
  const css = (c, a = 1) => `rgba(${c >> 16 & 255},${c >> 8 & 255},${c & 255},${a})`;
  const wrapDo = f => { for (const ox of [0, -S]) for (const oy of [0, -S]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
  const strokes = (n, w, h, a, dark = 0x2a1a18, light = 0xfff2d0) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, c = R() < .5 ? dark : light, al = a * .85 * (.4 + R()), ww = w * (.4 + R()), hh = h * (.5 + R()), an = (R() - .5) * .35; wrapDo(() => { g.fillStyle = css(c, al); g.translate(x, y); g.rotate(an); g.beginPath(); g.ellipse(ww / 2, 0, ww / 2, hh / 2, 0, 0, 7); g.fill(); }); } };
  const base = (c, n = 130, a = .05) => { g.globalAlpha = 1; g.fillStyle = css(c); g.fillRect(0, 0, S, S); m.fillStyle = '#000'; m.fillRect(0, 0, S, S); strokes(n, 150, 34, a); strokes(n, 30, 5, a * 1.3); };
  const rect = (x, y, w, h, c, a = 1) => { g.fillStyle = css(c, a); g.fillRect(x, y, w, h); };
  const ink = (x, y, w, h, t = 3, c = 0x4a3034, a = .75) => { g.strokeStyle = css(c, a); g.lineWidth = t * .8; g.strokeRect(x, y, w, h); };
  const line = (x0, y0, x1, y1, t = 2, c = 0x4a3034, a = .6) => { g.strokeStyle = css(c, a); g.lineWidth = t * .8; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (R() - .5) * 3, (y0 + y1) / 2 + (R() - .5) * 3, x1, y1); g.stroke(); };
  const mask = (x, y, w, h, v = 255) => { m.fillStyle = `rgb(${v},${v},${v})`; m.fillRect(x, y, w, h); };
  const push = name => { if (ART[name]) { g.globalAlpha = 1; g.drawImage(ART[name], 0, 0, S, S); ART[name].close(); delete ART[name]; }
    const a = g.getImageData(0, 0, SZ, SZ).data;
    const b = m.getImageData(0, 0, SZ, SZ).data;
    let layer = L[name] = idx++; if (LY) { data = new Uint8Array(SZ * SZ * 4); layer = 0; }
    for (let y = 0; y < SZ; y++) {
      const src = y * SZ * 4, dst = ((layer + 1) * SZ - 1 - y) * SZ * 4;
      data.set(a.subarray(src, src + SZ * 4), dst);
      for (let x = 0; x < SZ * 4; x += 4) data[dst + x + 3] = b[src + x];
    }
    if (LY) { LY.add(data); data = null; }
    onStep?.(name);
  };

  base(0xffffff, 160, .035); push('plain');
  base(0x5d606e, 200, .06); for (let i = 0; i < 120; i++) rect(R() * S, R() * S, 3, 2, R() < .5 ? 0x4c4f5c : 0x757888, .5); for (let i = 0; i < 1; i++) { let x = R() * S, y = R() * S; for (let j = 0; j < 6; j++) { const a = x + (R() - .5) * 90, b = y + (R() - .5) * 90; line(x, y, a, b, 2, 0x3a3640, .6); x = a; y = b; } } 
  { const road = g.getImageData(0, 0, SZ, SZ); rect(0, 0, 0, 0, 0); g.globalAlpha = 1; for (const x of [18, 486]) { rect(x, 0, 8, S, 0xe8e4d8, .85); } rect(252, 40, 8, 180, 0xf0d070, .95); rect(252, 296, 8, 180, 0xf0d070, .95);  g.putImageData(road, 0, 0); for (let i = 0; i < 8; i++) { rect(i * 64 + 14, 0, 36, S, 0xf0ece0, .9); } strokes(60, 40, 10, .14, 0x55525a, 0x6a6670);  }
  // a slab of stone with an uneven outline, chipped corners, its own tone, a lit upper edge and a dark lower one
  const slab = (x, y, w, h, tones, o = {}) => { const gap = o.gap ?? 3, c = R.pick(tones), j = () => (R() - .5) * (o.wob ?? 5), P = [], add = (a, b) => P.push([a, b]), ch = () => R() < (o.chip ?? .3) ? 5 + R() * 13 : 2.5; const X0 = x + gap, Y0 = y + gap, X1 = x + w - gap, Y1 = y + h - gap, k = [ch(), ch(), ch(), ch()];
    add(X0 + k[0], Y0 + j() * .4); add((X0 + X1) / 2 + j() * 3, Y0 + j() * .5); add(X1 - k[1], Y0 + j() * .4); add(X1 + j() * .4, Y0 + k[1]); add(X1 + j() * .5, (Y0 + Y1) / 2 + j() * 2); add(X1 + j() * .4, Y1 - k[2]); add(X1 - k[2], Y1 + j() * .4); add((X0 + X1) / 2 + j() * 3, Y1 + j() * .5); add(X0 + k[3], Y1 + j() * .4); add(X0 + j() * .4, Y1 - k[3]); add(X0 + j() * .5, (Y0 + Y1) / 2 + j() * 2); add(X0 + j() * .4, Y0 + k[0]);
    const seed = P.map(() => R()), t = R(), marks = Array.from({ length: Math.round(w * h / 900) }, () => [X0 + R() * (X1 - X0), Y0 + R() * (Y1 - Y0), 8 + R() * 34, 2 + R() * 5, (R() - .5) * .5, R()]), crack = R() < (o.crack ?? .22) ? [X0 + R() * w * .7, Y0, X0 + R() * w * .9, Y1, R()] : null;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox > S || x + w + ox < 0 || y + oy > S || y + h + oy < 0) continue; g.save(); g.translate(ox, oy); const path = () => { g.beginPath(); P.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); }; path(); g.fillStyle = css(c); g.fill(); g.save(); g.clip(); const gr = g.createLinearGradient(x, y, x + w * .4, y + h); gr.addColorStop(0, `rgba(255,244,214,${.10 + t * .16})`); gr.addColorStop(.5, 'rgba(255,240,210,0)'); gr.addColorStop(1, `rgba(58,40,34,${.10 + t * .14})`); g.fillStyle = gr; g.fillRect(x, y, w, h);
      for (const [a, b, l, q, r, v] of marks) { g.save(); g.translate(a, b); g.rotate(r); g.fillStyle = v < .5 ? `rgba(70,48,38,${.05 + v * .16})` : `rgba(255,246,220,${(v - .5) * .30})`; g.beginPath(); g.ellipse(0, 0, l, q, 0, 0, 7); g.fill(); g.restore(); } if (crack) { g.strokeStyle = 'rgba(70,46,38,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(crack[0], crack[1]); g.lineTo((crack[0] + crack[2]) / 2 + (crack[4] - .5) * 40, (crack[1] + crack[3]) / 2 - 8); g.lineTo(crack[2], crack[3]); g.stroke(); } g.restore();
      g.lineWidth = 2.6; g.strokeStyle = 'rgba(255,248,224,.55)'; g.beginPath(); g.moveTo(P[11][0] + 1.5, P[11][1]); g.lineTo(P[0][0], P[0][1] + 1.5); g.lineTo(P[1][0], P[1][1] + 1.5); g.lineTo(P[2][0], P[2][1] + 1.5); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(66,44,38,.42)'; g.beginPath(); P.slice(4, 9).forEach(([a, b], i) => i ? g.lineTo(a - .8, b - 1.2) : g.moveTo(a - .8, b - 1.2)); g.stroke(); g.restore(); } };
  const grit = (n, c, a, s = 2.4) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, r = s * (.5 + R()); wrapDo(() => { g.fillStyle = css(R.pick(c), a * (.5 + R() * .5)); g.beginPath(); g.ellipse(x, y, r * 1.3, r, R() * 3, 0, 7); g.fill(); }); } };
  const moss = (n, c = [0x6c7a3c, 0x82904a]) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S; for (let k = 0; k < 7; k++) { const a = x + (R() - .5) * 34, b = y + (R() - .5) * 16, r = 2 + R() * 6; wrapDo(() => { g.fillStyle = css(R.pick(c), .30); g.beginPath(); g.ellipse(a, b, r * 1.5, r, 0, 0, 7); g.fill(); }); } } };
  const rows = (n, wide, tones, o) => { const h = S / n; for (let y = 0; y < n; y++) { let x = o.shift ? -R() * wide[0] : 0; const x0 = x; const W = []; let sum = 0; while (sum < S - wide[0] * .6) { const w = wide[0] + R() * (wide[1] - wide[0]); W.push(w); sum += w; } const k = S / sum; for (const w of W) { slab(x, y * h, w * k, h, tones, o); x += w * k; } } };
  // streets: small worn paving stones, sand in the joints. The road and zebra layers hold only the paint of the lines, how much is left of it is in the mask
  R = rng(501); base(0x84705a, 90, .07); rows(6, [54, 128], [0xaf9a80, 0xa28c72, 0xbaa68c, 0xa9947c, 0x97836c, 0xb6a48c, 0xa3917c], { gap: 2.6, wob: 8, chip: .7, crack: .20, shift: 1 }); for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, w = 20 + R() * 70, c = R.pick([0xdcc294, 0xcfb283, 0x8a7156]); wrapDo(() => { g.fillStyle = css(c, .10 + R() * .16); g.beginPath(); g.ellipse(x, y, w, w * (.2 + R() * .3), R() * 3, 0, 7); g.fill(); }); } grit(220, [0x6e5840, 0xecd8b0, 0x9c8260], .4, 1.7); push('asphalt');
  const worn = (n) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, r = 1 + R() * R() * 9; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { m.fillStyle = `rgba(0,0,0,${.35 + R() * .5})`; m.beginPath(); m.ellipse(x + ox, y + oy, r * (1 + R()), r * .6, R() * 3, 0, 7); m.fill(); } } };
  base(0xf6ecd6, 0, 0); for (const x of [18, 486]) mask(x, 0, 9, S, 255); rect(200, 0, 120, S, 0xe89a1c); mask(251, 40, 10, 180, 255); mask(251, 296, 10, 180, 255); worn(620); push('road');
  base(0xf6ecd6, 0, 0); for (let i = 0; i < 8; i++) mask(i * 64 + 14, 0, 36, S, 255); worn(900); push('zebra'); R = S0;
  base(0x7d6c5c, 60, .05); rows(7, [58, 104], [0xc9b79c, 0xbdaa90, 0xd4c4aa, 0xc2b2a0, 0xb8a78e], { gap: 2, wob: 3, chip: .22, crack: .12, shift: 1 }); grit(90, [0x6a5a4c, 0xe8dcc4], .4, 1.6); push('pave');
  base(0x998368, 60, .06); rows(4, [104, 190], [0xe5d6ae, 0xdecba6, 0xf3e5c7, 0xddd1b7, 0xf2d7a4, 0xd9c3a3], { gap: 2.2, wob: 9, chip: .59, crack: .26, shift: 1 }); grit(120, [0x7a6448, 0xf0e2c0], .45, 2); moss(5); push('plaza');
  base(0x7c8a48, 90, .08, 0x46602c); for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, w = 30 + R() * 70, c = R.pick([0x6d7f3e, 0x8d9850, 0x627a3a, 0x98a058]); wrapDo(() => { g.fillStyle = css(c, .34); g.beginPath(); g.ellipse(x, y, w, w * .5, 0, 0, 7); g.fill(); }); } for (let i = 0; i < 420; i++) { const x = R() * S, y = R() * S, c = R.pick([0x55702f, 0xa2ac60, 0x4c662c, 0x8c9a4c, 0xb0b46c]), l = 8 + R() * 12, b = (R() - .5) * 8; wrapDo(() => { g.strokeStyle = css(c, .62); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b * .3, y - l * .6, x + b, y - l); g.stroke(); }); } push('grass');
  base(0xc2a478, 160, .08); for (let i = 0; i < 24; i++) { const x = R() * S, y = R() * S, w = 40 + R() * 80; wrapDo(() => { g.fillStyle = css(R() < .5 ? 0xae8e64 : 0xd4ba90, .30); g.beginPath(); g.ellipse(x, y, w, w * .4, 0, 0, 7); g.fill(); }); } grit(260, [0x8e7250, 0xe4d0a8, 0xa88c64, 0x75604a], .8, 3); push('dirt');
  base(0x685646, 60, .06); rows(5, [62, 150], [0xc6b498, 0xb2a28a, 0xd4c2a2, 0xa6967e, 0xccb68e, 0xbaae9a], { gap: 3.4, wob: 9, chip: .8, crack: .3, shift: 1 }); moss(16); grit(60, [0x5a4c40, 0xd0c4ac], .4, 2); push('stone');
  base(0x8f5f3c, 80, .06); for (let x = 0; x < 8; x++) { const X = x * 64, c = R.pick([0x9a6640, 0x85573a, 0xa87448, 0x925f3e, 0xb07e50]); rect(X + 1, 0, 62, S, c); for (let i = 0; i < 15; i++) { const px = X + 5 + R() * 54, w = (R() - .5) * 9, v = R(); g.strokeStyle = v < .6 ? `rgba(66,36,22,${.16 + v * .4})` : `rgba(236,190,136,${(v - .5) * .6})`; g.lineWidth = 1 + R() * 2; g.beginPath(); for (let y = -16; y <= S + 16; y += 32) g.lineTo(px + Math.sin(y * TAU2 * (1 + (i % 3)) / S + i) * w, y); g.stroke(); } if (R() < .6) { const kx = X + 18 + R() * 28, ky = 40 + R() * (S - 80); for (let r = 11; r > 1; r -= 3) { g.strokeStyle = 'rgba(62,32,20,.55)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(kx, ky, r * .7, r * 1.4, 0, 0, 7); g.stroke(); } g.fillStyle = 'rgba(58,30,20,.8)'; g.beginPath(); g.ellipse(kx, ky, 3, 5, 0, 0, 7); g.fill(); } rect(X, 0, 2.6, S, 0x3c2216, .9); rect(X + 3, 0, 2.4, S, 0xe0ae78, .40); const jy = R() * S; rect(X, jy, 64, 2.4, 0x3c2216, .8); for (const q of [-8, 9]) for (const e of [12, 50]) { g.fillStyle = 'rgba(44,26,20,.85)'; g.beginPath(); g.arc(X + e, (jy + q + S) % S, 2.3, 0, 7); g.fill(); } } push('wood');
  // ---- facades: 4 x 4 windows per tile, windows live in the mask
  const facade = (name, wall, o) => {
    base(wall, 170, .06);
    if (o.brick) for (let y = 0; y < 32; y++) { line(0, y * 16, S, y * 16, 1, 0x2b1c1c, .22); for (let x = 0; x < 16; x++) line(x * 32 + (y % 2) * 16, y * 16, x * 32 + (y % 2) * 16, y * 16 + 16, 1, 0x2b1c1c, .2); }
    if (o.siding) for (let x = 0; x < 32; x++) line(x * 16, 0, x * 16, S, 1.5, 0x2b1c1c, .25);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const X = c * 128, Y = r * 128, w = o.w, h = o.h, x = X + (128 - w) / 2, y = Y + (o.y ?? 22);
      if (o.band) { rect(X, Y + 116, 128, 12, o.band); line(X, Y + 116, X + 128, Y + 116, 3); line(X, Y + 127, X + 128, Y + 127, 2); }
      if (o.pillar) { rect(X - 7, Y, 14, 128, o.pillar); rect(X + 121, Y, 14, 128, o.pillar); line(X + 7, Y, X + 7, Y + 128, 2.5); line(X + 121, Y, X + 121, Y + 128, 2.5); }
      rect(x - 6, y - 6, w + 12, h + 12, o.frame ?? 0x4a3a34); rect(x - 6, y - 6, w + 12, 3, 0xffffff, .25);
      const gl = R.pick(o.glass || [0x9ad8f2, 0x86c8ea, 0xb2e6f6]); rect(x, y, w, h, gl);
      g.fillStyle = css(0xffffff, .28); g.beginPath(); g.moveTo(x + w * .1, y + h); g.lineTo(x + w * .45, y); g.lineTo(x + w * .68, y); g.lineTo(x + w * .33, y + h); g.fill();
      mask(x, y, w, h);
      const q = R(); if (o.shoji) { for (let i = 1; i < 6; i++) { line(x + w * i / 6, y, x + w * i / 6, y + h, 3, 0x3c2517, .9); } for (let i = 1; i < 3; i++) line(x, y + h * i / 3, x + w, y + h * i / 3, 3, 0x3c2517, .9); }
      else { if (q < .35) { rect(x, y, w * .28, h, 0xe8d8b8, .8); mask(x, y, w * .28, h, 150); } else if (q < .5) { for (let i = 0; i < 7; i++) { rect(x, y + i * h / 7, w, h / 14, 0xe8e0d0, .75); mask(x, y + i * h / 7, w, h / 14, 120); } } const n = o.div ?? 2; for (let i = 1; i < n; i++) { rect(x + w * i / n - 2, y, 5, h, o.frame ?? 0x4a3a34); mask(x + w * i / n - 2, y, 5, h, 0); } }
      ink(x - 6, y - 6, w + 12, h + 12, 2.5); ink(x, y, w, h, 2); rect(x - 10, y + h + 6, w + 20, 6, 0xd8ccb8); line(x - 10, y + h + 12, x + w + 10, y + h + 12, 3);
      if (o.ac && R() < .4) { const ax = x + w * .55, ay = y + h - 20; rect(ax, ay, 38, 28, 0xd9d6ca); ink(ax, ay, 38, 28, 2); g.beginPath(); g.arc(ax + 14, ay + 14, 9, 0, 7); g.strokeStyle = css(0x2b1c1c, .6); g.stroke(); mask(ax, ay, 38, 28, 0); }
      if (o.rail) { mask(X, Y + 84, 128, 32, 0); rect(X, Y + 84, 128, 32, o.rail); for (let i = 0; i < 9; i++) line(X + i * 16, Y + 86, X + i * 16, Y + 116, 2, 0x2b1c1c, .35); line(X, Y + 84, X + 128, Y + 84, 4); }
    }
    for (let i = 0; i < 0; i++) { const x = R() * S; const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, 'rgba(40,25,20,.0)'); gr.addColorStop(.1, 'rgba(40,25,20,.16)'); gr.addColorStop(1, 'rgba(40,25,20,0)'); g.fillStyle = gr; g.fillRect(x, R() * 100, 8 + R() * 16, 200); }
    push(name);
  };
  facade('beige', 0xf8e2b4, { w: 74, h: 64, frame: 0x9c5c3c, band: 0xe0b47c, ac: 1 });
  facade('apart', 0xf4ecdc, { w: 92, h: 70, frame: 0x7c706c, band: 0xd4c4b0, rail: 0xe8d8c0, ac: 1, y: 14 });
  facade('brick', 0xdc7a5c, { w: 62, h: 74, frame: 0xfff0d4, band: 0xf8e0b8, brick: 1, ac: 1, y: 18 });
  facade('glass', 0x4e78a4, { w: 114, h: 100, frame: 0x34506c, glass: [0x84ccf0, 0x6cbce8, 0xa0dcf4], div: 3, y: 12 });
  facade('teal', 0x86d0bc, { w: 84, h: 60, frame: 0xfff4dc, band: 0xf8e8c8, pillar: 0xaae4d0, ac: 1 });
  facade('old', 0xfdecc4, { w: 96, h: 62, frame: 0x8a5030, band: 0xa8663c, pillar: 0xa8663c, shoji: 1, glass: [0xf2e6c6, 0xeaddb8], y: 28 });
  facade('woodwin', 0xc08050, { w: 84, h: 50, frame: 0x6a3a20, band: 0x7a4628, siding: 1, shoji: 1, glass: [0xefe0ba], y: 34 });
  facade('school', 0xfff4dc, { w: 112, h: 72, frame: 0x9aa7a8, band: 0xf0b070, div: 4, y: 20 });
  // ---- shop fronts: 2 shops per tile (8 m x 4 m)
  const shop = (name, cols) => {
    base(0x8d7b6a, 90, .06);
    cols.forEach((c, i) => {
      const X = i * 256; rect(X, 0, 256, S, c.wall); rect(X + 10, 10, 236, 96, c.sign); ink(X + 10, 10, 236, 96, 5); rect(X + 18, 18, 220, 8, 0xffffff, .3); mask(X + 10, 10, 236, 96, 230);
      g.fillStyle = css(c.txt); g.font = '64px Dela, Han, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.t, X + 128, 62);
      if (c.shut) { rect(X + 16, 122, 224, 376, 0xaaa69c); for (let y = 0; y < 24; y++) line(X + 16, 122 + y * 16, X + 240, 122 + y * 16, 3, 0x2b1c1c, .35); rect(X + 60, 250, 120, 90, 0xe8486a, .55); rect(X + 90, 220, 90, 60, 0x3ab0c8, .5); ink(X + 16, 122, 224, 376, 5); }
      else {
        const gr = g.createLinearGradient(0, 122, 0, 498); gr.addColorStop(0, css(c.in1)); gr.addColorStop(1, css(c.in2)); g.fillStyle = gr; g.fillRect(X + 16, 122, 224, 376); mask(X + 16, 122, 224, 376, 235);
        for (let s = 0; s < 3; s++) { rect(X + 22, 210 + s * 78, 118, 6, 0x4a3022); for (let k = 0; k < 9; k++) rect(X + 25 + k * 13, 210 + s * 78 - 22 - R() * 22, 10, 40, R.pick([0xe85a4a, 0xf0b840, 0x58a868, 0x4a88c8, 0xf0ead8, 0xc868a0]), .92); rect(X + 22, 216 + s * 78, 118, 32, c.in2, 1); }
        rect(X + 152, 160, 82, 338, 0xffffff, .16); ink(X + 152, 160, 82, 338, 5); line(X + 193, 160, X + 193, 498, 4); ink(X + 16, 122, 224, 376, 6);
        if (c.noren) { for (let k = 0; k < 3; k++) { rect(X + 150 + k * 30, 150, 27, 84, c.noren); ink(X + 150 + k * 30, 150, 27, 84, 2.5); } mask(X + 150, 150, 90, 84, 90); }
      }
      rect(X, 498, 256, 14, 0x5a5048); rect(X, 108, 256, 12, 0x3c302c); mask(X, 108, 256, 12, 0);
    }); push(name);
  };
  shop('shopA', [{ wall: 0x6d4a38, sign: 0xc8342c, txt: 0xfff2d8, t: 'ラーメン', in1: 0xffd890, in2: 0xd88a48, noren: 0xb8302a }, { wall: 0x5f7078, sign: 0x2a9a6a, txt: 0xffffff, t: '薬', in1: 0xf4fff4, in2: 0xb8d8c8 }]);
  shop('shopB', [{ wall: 0x3e3a4c, sign: 0x2a3c8c, txt: 0xffe070, t: '本屋', in1: 0xffecc0, in2: 0xc89a60 }, { wall: 0x7a5a48, sign: 0xe8a030, txt: 0x402018, t: '食堂', in1: 0xffe0a0, in2: 0xc87840, noren: 0x2c4a80 }]);
  shop('shopC', [{ wall: 0x4a4048, sign: 0xd84888, txt: 0xffffff, t: '카페', in1: 0xffdce8, in2: 0xc88098 }, { wall: 0x8a8478, sign: 0x7a7468, txt: 0xd8d0c0, t: '古着', shut: 1, in1: 0, in2: 0 }]);
  shop('shopD', [{ wall: 0x384858, sign: 0x1c78b8, txt: 0xffffff, t: 'ゲーム', in1: 0xb8d8ff, in2: 0x6878d8 }, { wall: 0x5a3430, sign: 0xe85a2a, txt: 0xfff0c0, t: '치킨', in1: 0xffd080, in2: 0xd86030 }]);
  base(0xd8dce4, 60, .05); for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) { const X = x * 64 - (y % 2) * 32, Y = y * 64, q = R(); g.fillStyle = css(q < .3 ? 0xc0c6d2 : q > .75 ? 0xf0f2f6 : 0xd8dce4); g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y + 42); g.quadraticCurveTo(X + 32, Y + 76, X + 64, Y + 42); g.lineTo(X + 64, Y); g.fill(); g.strokeStyle = css(0x5c5a70, .7); g.lineWidth = 3.4; g.stroke(); } push('tile');
  base(0xffffff, 100, .05); for (let x = 0; x < 16; x++) { const gr = g.createLinearGradient(x * 32, 0, x * 32 + 32, 0); gr.addColorStop(0, 'rgba(60,40,70,.30)'); gr.addColorStop(.25, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(30,20,30,0)'); g.fillStyle = gr; g.fillRect(x * 32, 0, 32, S); }  push('metal');
base(0xbcae98, 160, .07); for (let i = 0; i < 26; i++) { const x = R() * S, w = 5 + R() * 22, y = R() * S, l = 90 + R() * 240; wrapDo(() => { const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(74,56,44,.20)'); gr.addColorStop(1, 'rgba(74,56,44,0)'); g.fillStyle = gr; g.fillRect(x, y, w, l); }); } for (let i = 0; i < 4; i++) { line(0, i * 128, S, i * 128, 2.5, 0x7c6c5c, .5); line(i * 128, 0, i * 128, S, 2.5, 0x7c6c5c, .4); } for (let i = 0; i < 5; i++) { let x = R() * S, y = R() * S; for (let k = 0; k < 5; k++) { const p = x + (R() - .5) * 50, q = y + 14 + R() * 26; line(x, y, p, q, 1.8, 0x5a4a40, .6); x = p; y = q; } } grit(80, [0x8c7c68, 0xe0d4bc], .4, 2); push('concrete');

  // years of weather, painted once and laid over everything: grey means no change. Walls 6 m a tile, ground 9 m
  const blot = (n, cs, a, r, q = .5) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, w = r * (.4 + R()), c = R.pick(cs), t = (R() - .5) * .9, al = a * (.4 + R() * .8); wrapDo(() => { g.fillStyle = css(c, al); g.beginPath(); g.ellipse(x, y, w, w * q, t, 0, 7); g.fill(); }); } };
  const crackle = (x, y, a, l, w, dark = 0x3a2a24) => { const P = [[x, y]]; for (let i = 0; i < l; i++) { a += (R() - .5) * 1.1; const d = 7 + R() * 13; x += Math.cos(a) * d; y += Math.sin(a) * d; P.push([x, y]); if (w > .8 && R() < .28) crackle(x, y, a + (R() < .5 ? -1 : 1) * (.6 + R() * .6), 2 + R() * 4 | 0, w * .6, dark); } for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); g.lineCap = g.lineJoin = 'round'; for (const [c, al, o, k] of [[0xfff0d4, .42, 1.5, .9], [dark, .72, 0, 1]]) { for (let i = 1; i < P.length; i++) { g.strokeStyle = css(c, al); g.lineWidth = Math.max(.7, w * k * (1.25 - i / P.length)); g.beginPath(); g.moveTo(P[i - 1][0] + o, P[i - 1][1] + o); g.lineTo(P[i][0] + o, P[i][1] + o); g.stroke(); } } g.restore(); } };
  const flake = (x, y, r, fill) => { const n = 13 + R() * 9 | 0, e = .7 + R() * 1.1, P = Array.from({ length: n }, (_, i) => { const t = (i + R() * .6) / n * 6.283, q = r * (.42 + R() * .75); return [x + Math.cos(t) * q * e, y + Math.sin(t) * q / e]; }); for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); const p = d => { g.beginPath(); P.forEach(([a, b], i) => i ? g.lineTo(a + d, b + d) : g.moveTo(a + d, b + d)); g.closePath(); }; p(1.6); g.fillStyle = css(0xfff0d2, .55); g.fill(); p(0); g.fillStyle = css(fill, .85); g.fill(); g.save(); p(0); g.clip(); g.lineWidth = 5; g.strokeStyle = css(0x3a2820, .5); p(1.5); g.stroke(); g.restore(); g.lineWidth = 1.3; g.strokeStyle = css(0x33241e, .7); p(0); g.stroke(); g.restore(); } };
  const even = () => { const im = g.getImageData(0, 0, SZ, SZ), d = im.data, s = [0, 0, 0]; let q = 0; for (let i = 0; i < d.length; i += 4) q += d[i] * .34 + d[i + 1] * .52 + d[i + 2] * .14; q = 130 - q / (d.length / 4); s[0] = q + 1; s[1] = q; s[2] = q - 1; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = clamp(d[i + k] + s[k], 0, 255); g.putImageData(im, 0, 0); };
  R = rng(502); base(0x808080, 0, 0); blot(26, [0xa08c68, 0x6e6660, 0x9a8868, 0x746a5c], .20, 120, .6); blot(70, [0xa89470, 0x6a625c, 0x988a74], .16, 44, .45); strokes(150, 60, 7, .13, 0x4a3a34, 0xe8d4a8); strokes(110, 5, 70, .10, 0x4a3a34, 0xe0cca4);
  for (let i = 0; i < 34; i++) { const x = R() * S, y = R() * S, w = 2 + R() * 11, l = 40 + R() * 190, a = .10 + R() * .22; wrapDo(() => { const q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(58,44,38,${a})`); q.addColorStop(.25, `rgba(58,44,38,${a * .8})`); q.addColorStop(1, 'rgba(58,44,38,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - w * .5, y); g.lineTo(x + w * .5, y); g.lineTo(x + w * .2, y + l); g.lineTo(x - w * .3, y + l); g.fill(); }); }
  for (let i = 0; i < 11; i++) flake(R() * S, R() * S, 4 + R() * R() * 24, R.pick([0x6e5c48, 0x7a6650, 0x665a50])); for (let i = 0; i < 9; i++) crackle(R() * S, R() * S, 1.2 + R() * .9, 5 + R() * 8 | 0, 1.7); grit(150, [0x55483e, 0xb8a680], .4, 1.5); even(); push('agedW');
  base(0x808080, 0, 0); blot(22, [0x9c8c66, 0x6c665e, 0xa49268], .20, 130, .55); blot(60, [0xaa9668, 0x686058, 0xa08c62], .17, 40, .5); for (let i = 0; i < 10; i++) { const x = R() * S, y = R() * S; for (let k = 0; k < 9; k++) { const a = x + (R() - .5) * 60, b = y + (R() - .5) * 34, r = 3 + R() * 12, c = R.pick([0x5e7038, 0x6c7c40, 0x52642f]); wrapDo(() => { g.fillStyle = css(c, .20 + R() * .22); g.beginPath(); g.ellipse(a, b, r * 1.4, r * .8, R() * 3, 0, 7); g.fill(); }); } }
  for (let i = 0; i < 14; i++) crackle(R() * S, R() * S, R() * 6.28, 4 + R() * 7 | 0, 1.3); for (let i = 0; i < 5; i++) flake(R() * S, R() * S, 2 + R() * 4, 0x75675a); grit(200, [0x584a3c, 0xc4b080], .4, 1.4); even(); push('agedG'); R = S0; base(0xaa9278, 90, .1); push('rock'); base(0x766442, 90, .1); push('needles'); base(0xcec6b8, 90, .06); push('plaster');

  if (idx !== n) throw new Error('Texture layer count mismatch: ' + idx);
  g.canvas.width = m.canvas.width = 0;
  if (LY) { U.uTex.value = null; jobs.push(LY.done().then(t => { U.uTex.value = t; })); }
  else {
  const t = new THREE.DataArrayTexture(data, SZ, SZ, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; U.uTex.value = t; }

  { // cloud panorama: flat bottoms, puffy tops, hard edges
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const k = c.getContext('2d'); const cloud = (X, Y, w, h) => { const n = Math.max(4, Math.round(w / 34)), pf = Array.from({ length: n }, (_, i) => { const t = (i + .5) / n, e = Math.sin(t * Math.PI) ** .8; return [X - w / 2 + t * w, (.45 + R() * .6) * h * e + 5, e]; }); for (const ox of [-2048, 0, 2048]) { k.save(); k.beginPath(); k.rect(X + ox - w, Y - h * 3, w * 2, h * 3); k.clip(); for (const [col, dy, m] of [['#000', 0, 1], ['#fff', -h * .2, .93]]) { k.fillStyle = col; k.beginPath(); for (const [x, r] of pf) { k.moveTo(x + ox + r * m, Y - r * .45 + dy); k.ellipse(x + ox, Y - r * .45 + dy, r * m, r * m, 0, 0, 7); } k.fill(); if (col === '#000') { k.beginPath(); k.ellipse(X + ox, Y, w * .62, h * .3, 0, 0, 7); k.fill(); } } k.restore(); } };
    for (let i = 0; i < 30; i++) { const y = 512 - 34 - R() ** 1.3 * 400, big = 1 - (512 - y) / 900; cloud(i / 30 * 2048 + R() * 60, y, (70 + R() * 190) * big, (22 + R() * 34) * big); } const t = U.uCloud.value = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = false; }
  // tileable noise
  const N = 256, nd = new Uint8Array(N * N * 4), oct = [4, 8, 16, 32, 64].map(p => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = R(); return [p, a]; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, am = .5; for (const [p, a] of oct) { const fx = x / N * p, fy = y / N * p, ix = fx | 0, iy = fy | 0, tx = smooth(0, 1, fx - ix), ty = smooth(0, 1, fy - iy); const q = (i, j) => a[(j % p) * p + i % p]; v += am * lerp(lerp(q(ix, iy), q(ix + 1, iy), tx), lerp(q(ix, iy + 1), q(ix + 1, iy + 1), tx), ty); am *= .5; } const o = (y * N + x) * 4; nd[o] = nd[o + 1] = nd[o + 2] = clamp(v * 1.04) * 255; nd[o + 3] = 255; }
  const nt = new THREE.DataTexture(nd, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true; U.uNoise.value = nt;
}

const canvasTex = (c, r) => { const t = new THREE.CanvasTexture(c); t.anisotropy = Math.min(4, r.capabilities.getMaxAnisotropy()); return t; };
// sign atlas: 2048², [vertical 128x512 x32][horizontal 512x128 x24][boards 512x256 x4]
export const SIGN = { v: [], h: [], b: [] };
export function signTexture(r) {
  const c = document.createElement('canvas'); const big = !quality.compact && r.capabilities.maxTextureSize >= 8192 && !matchMedia('(pointer: coarse)').matches ? 2 : 1; c.width = c.height = 2048 * big; const g = c.getContext('2d'), R = rng(9); g.scale(big, big); g.textAlign = 'center'; g.textBaseline = 'middle';
  const pal = [['#c81e2e', '#fff3dc', '#ffd23c'], ['#101428', '#ff4f8b', '#ff8fb4'], ['#0f1c3c', '#4fd8ff', '#b8f0ff'], ['#f4ead2', '#c22a22', '#2c1c18'], ['#0c2c24', '#5cffb0', '#d0ffe8'], ['#2a1038', '#ff70f0', '#ffd0ff'], ['#ffc02c', '#2a1410', '#c8281e'], ['#14141c', '#ffb030', '#ffe8a0'], ['#1c50b8', '#ffffff', '#ffe04c']];
  const vt = ['ラーメン', '居酒屋', 'カラオケ', '寿司', 'ホテル', '喫茶', '麻雀', '焼肉', '銭湯', '花屋', 'ゲーム', '光', '夜市', '電気', '写真', '旅館', '노래방', '치킨', '약국', '猫カフェ', '酒場', '古着', '歯科', '新宿', 'パチスロ', '楽器', '時計店', '天ぷら', '団子', '牛丼', '温泉', '食堂'];
  const box = (x, y, w, h, p) => { g.fillStyle = p[0]; g.fillRect(x, y, w, h); g.strokeStyle = p[2]; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, w - 18, h - 18); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 6; g.strokeRect(x + 2, y + 2, w - 4, h - 4); };
  const txt = (s, x, y, f, p) => { g.font = `${f}px Dela, Han, sans-serif`; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.3)'; g.strokeText(s, x, y); g.fillStyle = p[1]; g.fillText(s, x, y); };
  const col = p => { const a = parseInt(p[1].slice(1), 16), b = parseInt(p[0].slice(1), 16), q = hex(a), w = hex(b); return (q[0] + q[1] + q[2] > 2.3 || q[0] + q[1] + q[2] < .7) ? w : q; };
  const uv = (x, y, w, h) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];
  vt.forEach((s, i) => { const x = (i % 16) * 128, y = (i / 16 | 0) * 512, p = pal[i % pal.length]; box(x, y, 128, 512, p); const n = s.length, f = Math.min(92, 440 / n); [...s].forEach((ch, k) => { if (ch === 'ー') { g.save(); g.translate(x + 64, y + 256 + (k - (n - 1) / 2) * f * 1.05); g.rotate(Math.PI / 2); txt(ch, 0, 0, f, p); g.restore(); } else txt(ch, x + 64, y + 256 + (k - (n - 1) / 2) * f * 1.05, f, p); }); SIGN.v.push({ uv: uv(x, y, 128, 512), c: col(p) }); });
  const ht = ['ラーメン 光', 'HIKARI 24H', 'カラオケ', 'NEON BAR', '居酒屋 夜市', 'ドラッグ'.replace('ラッグ', 'ンバ'), 'GAME CENTER', '焼肉 食堂', '노래방', 'コンビニ', '寿司 天ぷら', 'CLUB 88', '猫カフェ', 'ホテル 光', 'PACHINKO', '電気 大売出', '카페 별빛'.replace('별', ''), 'TOKYO SOUL', '温泉 旅館', 'バー 狐', '古着 新宿', 'TAXI', '交番', '光 駅'];
  ht.forEach((s, i) => { const x = (i % 4) * 512, y = 1024 + (i / 4 | 0) * 128, p = pal[(i * 2 + 1) % pal.length]; box(x, y, 512, 128, p); txt(s, x + 256, y + 66, Math.min(74, 460 / (s.length * .78)), p); SIGN.h.push({ uv: uv(x, y, 512, 128), c: col(p) }); });
  const bt = [['HIKARI COLA', '#e8283c', '#ffffff'], ['光 FM 88.8', '#2838c8', '#ffe860'], ['夜は長い', '#f060a8', '#ffffff'], ['NIGHT TRAIN', '#10a0a8', '#fff4d0']];
  bt.forEach((b, i) => { const x = i * 512, y = 1792; const gr = g.createLinearGradient(x, y, x + 512, y + 256); gr.addColorStop(0, b[1]); gr.addColorStop(1, '#1a1030'); g.fillStyle = gr; g.fillRect(x, y, 512, 256); g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); for (let k = 0; k < 12; k++) { g.fillStyle = `rgba(255,255,255,${.05 + R() * .1})`; g.beginPath(); g.moveTo(x + 256, y + 300); const a = -Math.PI * (k / 12); g.lineTo(x + 256 + Math.cos(a) * 500, y + 300 + Math.sin(a) * 500); g.lineTo(x + 256 + Math.cos(a - .12) * 500, y + 300 + Math.sin(a - .12) * 500); g.fill(); } g.restore(); txt(b[0], x + 256, y + 128, b[0].length > 6 ? 62 : 100, [0, b[2]]); g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(x + 5, y + 5, 502, 246); SIGN.b.push({ uv: uv(x, y, 512, 256), c: hex(parseInt(b[1].slice(1), 16)) }); });
  if (packs(r)) { const w = c.width, d = new Uint8Array(g.getImageData(0, 0, w, w).data.buffer), q = w * 4, row = new Uint8Array(q); for (let a = 0, b = w - 1; a < b; a++, b--) { row.set(d.subarray(a * q, a * q + q)); d.copyWithin(a * q, b * q, b * q + q); d.set(row, b * q); } c.width = c.height = 1; const u = { value: null }; jobs.push(packed(d, w, w, { aniso: 4 }).then(t => { u.value = t; })); return u; }
  return canvasTex(c, r);
}
// a plain painted surface for the things made here: tex or a colour, instanced or not, lit like the rest of the world
const FLATV = `varying vec3 vN,vW,vC; varying vec2 vU; void main(){ vU=uv; vC=vec3(1.); vec4 w=vec4(position,1.); vec3 n=normal;
#ifdef USE_INSTANCING
  w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
#endif
#ifdef USE_INSTANCING_COLOR
  vC=instanceColor;
#endif
  w=modelMatrix*w; vN=normalize(mat3(modelMatrix)*n); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export function flatMaterial(tex, col = [1, 1, 1], o = {}) { // o.glow: 0..1 lights itself, o.face: shaded by facets, o.alpha: see-through
  return std({ uniforms: { ...U, uT: { value: tex }, uCl2: { value: V3(...col) }, uGl: { value: o.glow || 0 }, uAl: { value: o.alpha ?? 1 } }, side: o.both ? THREE.DoubleSide : THREE.FrontSide, transparent: (o.alpha ?? 1) < 1 || !!o.cut, depthWrite: (o.alpha ?? 1) === 1, vertexShader: FLATV, fragmentShader: COMMON + `uniform sampler2D uT; uniform vec3 uCl2; uniform float uGl,uAl; varying vec3 vN,vW,vC; varying vec2 vU; void main(){ vec3 b=uCl2*vC; float al=uAl; ${tex ? 'vec4 t=texture(uT,vU); if(t.a<.35)discard; b*=t.rgb;' : ''} vec3 n=normalize(${o.face ? 'cross(dFdx(vW),dFdy(vW))' : 'vN'}); if(!gl_FrontFacing)n=-n; float d=dot(n,uSun),sw=shadow(vW,n),on=smoothstep(-.02,.05,d)*sw,pk=max(uSunCol.r,max(uSunCol.g,uSunCol.b))+.001; vec3 amb=mix(uGnd,uSky,n.y*.35+.65); vec3 day=b*mix(vec3(.66,.62,.80),mix(vec3(1.),uSunCol/pk,.34)*1.06,on); vec3 c=mix(day*mix(1.,.82,uRain),b*mix(amb+uSunCol*on*.6,vec3(1.),.16),smoothstep(.25,.95,uNight)); c+=b*warm(vW)*.8; ${o.dry ? '' : 'c=snow(c,n,vW,on,.6);'} c=mix(c,b*1.08,uGl); gl_FragColor=vec4(fog(c,vW),al); }` });
}
