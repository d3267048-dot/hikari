// The map of the whole country: drawn once from the real heights, roads and houses; opened full screen, with pins.
import { clamp, dist2, rng } from './util.js';
import { H, N as GN, O, END, WATER, ROAD, WOOD, PINK, inCity, land, ROADS, DECK, FALL, PLACE } from './terrain.js';
import { SITES } from './places.js';

export const PINS = ['#ff4f9a', '#ffd03a', '#35c6c0', '#7ed957', '#ff8a3a'];
export function drawWorld(size, city) { // size in pixels; city(g, t, k) paints the streets over the land
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), k = size / (END - O), t = v => (v - O) * k, S = Math.min(size, 1536), st = (END - O) / S, o = document.createElement('canvas'); o.width = o.height = S; const q = o.getContext('2d'), im = q.createImageData(S, S), D = im.data;
  const random = rng(615);
  for (let j = 0, i4 = 0; j < S; j++) for (let i = 0; i < S; i++, i4 += 4) { const x = O + (i + .5) * st, z = O + (j + .5) * st; let r = 92, G = 138, b = 168; const h = land(x, z), a = clamp(Math.round((z - O) / 4), 0, GN - 1) * GN + clamp(Math.round((x - O) / 4), 0, GN - 1);
    const grain = random() - .5;
    if (h > WATER) {
      const slope = land(x-3,z-3)-land(x+3,z+3);
      const ridge = land(x-14,z-14)-land(x+14,z+14);
      const sh = clamp(.97 + slope*.073 + ridge*.014 + grain*.094,.47,1.31);
      const w = WOOD[a], hi = clamp((h+grain*6-18)/44);
      const sn = clamp((h+grain*8+slope-59)/22), pink = PINK[a];
      r=172-105*w; G=183-73*w; b=94-30*w;
      r+=(128-r)*hi; G+=(134-G)*hi; b+=(129-b)*hi;
      r+=(249-r)*sn; G+=(248-G)*sn; b+=(255-b)*sn;
      r+=(232-r)*pink; G+=(161-G)*pink; b+=(181-b)*pink;
      if(h<WATER+1+grain*.36){r=234;G=212;b=163;}
      r*=sh; G*=sh; b=b*sh+Math.max(0,1-sh)*49;
    } else {
      const deep=clamp((WATER-h)/5), waves=grain*7+Math.sin(z*.75+x*.11)*2;
      const foam=clamp(1-(WATER-h)*3+grain*.8)*145;
      r=53-34*deep+foam+waves; G=177-113*deep+foam+waves; b=181-85*deep+foam+waves;
    }
    D[i4] = r; D[i4 + 1] = G; D[i4 + 2] = b; D[i4 + 3] = 255; }
  q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(o, 0, 0, size, size); g.lineCap = g.lineJoin = 'round';
  // Reuse small painted crowns while baking the atlas. No per-frame terrain work.
  const crowns = Array.from({length:24},(_,i)=>{
    const sprite=document.createElement('canvas'); sprite.width=32; sprite.height=40;
    const ctx=sprite.getContext('2d'), pine=i<8;
    const palette=i<8?['#193939','#416744','#829546']:i<16?['#284637','#64803e','#b1b853']:['#823d58','#cf6383','#ffd2d7'];
    ctx.fillStyle='#18323466'; ctx.beginPath(); ctx.ellipse(19,32,12,5,0,0,7); ctx.fill();
    for(let n=0;n<33;n++){
      const v=1-n/33, u=(random()-.5)*2, x=14+u*(pine?8*v:9*Math.sin(v*3.14)), y=6+v*(pine?25:20);
      ctx.fillStyle=palette[clamp(Math.floor(1.8-v-u*.6+random()*.6),0,2)];
      ctx.beginPath();ctx.arc(x,y,(pine?2:3)+random()*2,0,7);ctx.fill();
    }
    return sprite;
  });
  const tree=(x,z,w,type)=>{
    const a=w*k;
    g.drawImage(crowns[type*8+Math.floor(random()*8)],t(x)-a*.5,t(z)-a,a,a*1.25);
  };
  for(let j=0;j<GN-1;j++)for(let i=0;i<GN-1;i++){
    const a=j*GN+i, x=O+i*4+random()*4, z=O+j*4+random()*4;
    if(inCity(x,z)||ROAD[a]<3||H[a]<WATER+1||H[a]>72)continue;
    if(random()<(WOOD[a]*.55+PINK[a]*.45))tree(x,z,6+random()*7,PINK[a]>.38?2:H[a]>22||random()<.4?0:1);
  }
  for (const [w, col] of [[4.5, '#454732'], [3, '#dbc795'],[0,'#777274']]) for (const r of ROADS) { g.strokeStyle = col; g.lineWidth = Math.max(1.2, (r.w * 2 + w) * k); g.beginPath(); r.p.forEach((p, i) => i ? g.lineTo(t(p.x), t(p.z)) : g.moveTo(t(p.x), t(p.z))); g.stroke(); }
  for (const d of DECK) { g.strokeStyle = d.k === 'pier' ? '#8a5a3a' : '#c23a2c'; g.lineWidth = Math.max(2, d.w * 2 * k); g.beginPath(); g.moveTo(t(d.x - d.ux * d.l), t(d.z - d.uz * d.l)); g.lineTo(t(d.x + d.ux * d.l), t(d.z + d.uz * d.l)); g.stroke(); }
  g.strokeStyle = '#eef8ff'; g.lineWidth = 5 * k; g.beginPath(); g.moveTo(t(FALL.x - 8), t(FALL.z + 4)); g.lineTo(t(FALL.x + 8), t(FALL.z + 4)); g.stroke(); city(g, t, k, tree); return { c, k, t };
}
export function icon(g, x, y, s, r) { g.fillStyle = s.c; g.strokeStyle = '#fff8ea'; g.lineWidth = r * .18; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff8ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${r * 1.15}px Dela, sans-serif`; g.fillText(s.ic, x, y + r * .06); g.textBaseline = 'alphabetic'; } // a seal: one sign on its own colour
export function pin(g, x, y, col, r = 9) { g.fillStyle = col; g.strokeStyle = '#2a1424'; g.lineWidth = r * .28; g.beginPath(); g.arc(x, y - r * 1.5, r, Math.PI * .82, Math.PI * .18); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff8ea'; g.beginPath(); g.arc(x, y - r * 1.5, r * .36, 0, 7); g.fill(); }

// the painted map: the real world photographed from above at a slant (bake.py), so high things lean north by F metres per metre
export const F = .62; export async function loadMap(size, plain, lo = '') { try { const r = await fetch(`models/${lo}atlas.webp` + (lo ? '' : window.VER || '')); if (!r.ok) throw 0; const b = await createImageBitmap(await r.blob(), size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : undefined), k = b.width / (END - O); return { c: b, k, t: v => (v - O) * k, F }; } catch { return plain(); } }
// full-screen sheet; d: { map, state(), toggle(x, z, r, colour), clear() }
export class Atlas {
  constructor(d) {
    this.d = d; this.e = document.querySelector('#map'); this.c = this.e.querySelector('canvas'); this.g = this.c.getContext('2d'); this.x = 0; this.z = 0; this.s = 1; this.col = PINS[0]; const P = new Map(); let moved = 0, gap = 0; const c = this.c, at = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.addEventListener('pointerdown', e => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* synthetic */ } P.set(e.pointerId, at(e)); if (P.size === 1) moved = 0; gap = 0; }); c.addEventListener('pointermove', e => { this.hover = at(e); const p = P.get(e.pointerId); if (!p) return this.schedule(); const q = at(e); moved += Math.hypot(q[0] - p[0], q[1] - p[1]); P.set(e.pointerId, q); if (P.size === 2) { const [a, b] = [...P.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom(l / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = l; moved = 99; } else if (moved > 5) { this.x -= (q[0] - p[0]) / this.s; this.z -= (q[1] - p[1]) / this.s; } this.schedule(); });
    const up = e => { const p = P.get(e.pointerId); P.delete(e.pointerId); if (!p || e.type !== 'pointerup' || moved > 5 || P.size) return; const [x, z] = this.world(...p); d.toggle(x, z, 15 / this.s, this.col); this.draw(); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { this.hover = null; this.draw(); }); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * .0022), ...at(e)); this.draw(); }, { passive: false });
    const cols = this.e.querySelector('.cols5'); PINS.forEach((k, i) => { const b = document.createElement('button'); b.style.background = k; b.setAttribute('aria-label', 'Цвет отметки ' + (i + 1)); b.className = i ? '' : 'on'; b.onclick = () => { this.col = k; cols.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); }; cols.append(b); });
    this.e.querySelector('[data-in]').onclick = () => { this.zoom(1.5); this.draw(); }; this.e.querySelector('[data-out]').onclick = () => { this.zoom(1 / 1.5); this.draw(); }; this.e.querySelector('[data-me]').onclick = () => { const { P: p } = d.state(); this.hideSites(); this.select(null); this.x = p.x; this.z = p.z-this.rise(p.x,p.z); this.s = Math.max(this.s, 1.1); this.draw(); }; this.wipe=this.e.querySelector('[data-wipe]');
    this.wipe.onclick=()=>{
      if (this.wipeTimer) {
        d.clear();this.resetWipe();this.draw();if(!this.panel.hidden)this.listSites();
      } else {
        this.wipe.textContent='Удалить все?';
        this.wipeTimer=setTimeout(()=>this.resetWipe(),3000);
      }
    };
    this.panel = this.e.querySelector('#sitesPanel');
    this.query = this.e.querySelector('#siteQuery');
    this.selection = this.e.querySelector('#selectedSite');
    this.search = this.e.querySelector('[data-search]');
    this.type = 'all';
    this.search.onclick=()=>{
      if (!this.panel.hidden) return this.hideSites();
      this.select(null);
      this.panel.hidden=false;
      this.search.setAttribute('aria-expanded','true');
      this.listSites();
      if (!matchMedia('(pointer:coarse)').matches) this.query.focus();
    };
    this.e.querySelector('[data-hide-sites]').onclick=()=>this.hideSites();
    this.e.querySelector('[data-goal]').onclick=()=>this.centerGoal();
    this.query.oninput=()=>this.listSites();
    this.query.onkeydown=e=>{
      if(e.key==='Enter') this.panel.querySelector('#siteRows button')?.click();
    };
    this.panel.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{
      this.type=b.dataset.type;this.listSites();
    });
    this.e.querySelector('[data-deselect]').onclick=()=>this.select(null);
    this.e.querySelector('[data-pin-site]').onclick=()=>{
      const o=this.selected;
      if(!o)return;
      d.toggle(o.x,o.z,2,this.col);this.draw();
    };
     new ResizeObserver(() => this.draw()).observe(c);
  }
  schedule() {
    if(this.pending)return;
    this.pending=requestAnimationFrame(()=>{this.pending=0;this.draw();});
  }
  resetWipe(){
    clearTimeout(this.wipeTimer);this.wipeTimer=0;this.wipe.textContent='Очистить';
  }
  hideSites() {
    this.panel.hidden=true;
    this.search.setAttribute('aria-expanded','false');
    this.query.blur();
  }
  centerGoal() {
    const {goal,P}=this.d.state();
    if(!goal)return;
    this.hideSites();this.select(null);
    this.x=(goal.x+P.x)/2;
    this.z=(goal.z-this.rise(goal.x,goal.z)+P.z-this.rise(P.x,P.z))/2;
    const dx=Math.abs(goal.x-P.x),dz=Math.abs(goal.z-P.z);
    this.s=clamp(Math.min(this.w*.7/(dx+1),this.h*.55/(dz+1)),Math.min(this.w,this.h)/(END-O)*.95,1.9);
    this.draw();
  }
  select(site) {
    this.selected=site;
    this.selection.hidden=!site;
    if(site){
      this.hideSites();this.x=site.x;this.z=site.z-this.rise(site.x,site.z);
      this.s=clamp(this.s,1.3,2);
    }
    this.draw();
  }
  listSites() {
    const {P,pins,early}=this.d.state(),type=this.type;
    const clean=t=>t.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
    const q=clean(this.query.value);
    for(const b of this.panel.querySelectorAll('[data-type]')) b.setAttribute('aria-pressed',String(b.dataset.type===type));
    const list=this.panel.querySelector('#siteRows');
    const all=[...SITES.filter(o=>!(early&&o.k==='job')),...pins.map(([x,z,c],i)=>({x,z,c,k:'pin',n:'Метка '+(i+1)}))];
    const rows=all.filter(o=>(type==='all'||type===o.k) && clean(o.n).includes(q))
      .map(o=>({o,d:Math.round(dist2(o.x,o.z,P.x,P.z))})).sort((a,b)=>a.d-b.d);
    const f=document.createDocumentFragment();
    for(const {o,d} of rows) {
      const b=document.createElement('button'),n=document.createElement('span'),m=document.createElement('small');
      n.textContent=o.n;m.textContent=d+' м';b.style.setProperty('--site',o.c||'#c0472d');
      b.append(n,m);b.onclick=()=>this.select(o);f.append(b);
    }
    list.replaceChildren(f);list.scrollTop=0;
    if(!rows.length)list.textContent=type==='pin' && !pins.length ? 'Поставь первую метку нажатием на карту.' : 'Совпадений нет';
  }
  world(px, py, flat) { const x = this.x + (px - this.w / 2) / this.s, z0 = this.z + (py - this.h / 2) / this.s; let z = z0; if (!flat) for (let i = 0; i < 6; i++) z = z0 + this.rise(x, z); return [x, z]; }
  rise(x, z) { return this.d.map()?.F && !inCity(x, z) ? Math.max(0, land(x, z)) * F : 0; } // metres a point of the ground is shifted up on the slanted picture
  zoom(f, px = this.w / 2, py = this.h / 2) { const [a, b] = this.world(px, py, 1); this.s = clamp(this.s * f, Math.min(this.w, this.h) / (END - O) * .95, 4); const [u, v] = this.world(px, py, 1); this.x += a - u; this.z += b - v; }
  open() {
    this.hideSites();this.selected=null;this.selection.hidden=true;this.query.value='';this.type='all';this.hover=null;this.resetWipe();
    this.e.hidden = false; const { P } = this.d.state(); this.s = Math.max(innerWidth/(END-O),Math.min(innerWidth/1280,innerHeight/1000));
    this.x = clamp(-225,P.x-innerWidth*.32/this.s,P.x+innerWidth*.32/this.s);
    this.z = clamp(-140,P.z-innerHeight*.32/this.s,P.z+innerHeight*.32/this.s); this.draw(); }
  draw() {
    if (this.e.hidden) return; const c = this.c, D = Math.min(devicePixelRatio, 2.5), w = this.w = c.clientWidth, h = this.h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * D)) c.width = Math.round(w * D); if (c.height !== Math.round(h * D)) c.height = Math.round(h * D); const g = this.g, s = this.s, st = this.d.state(), M = this.d.map(), half = [w / 2 / s, h / 2 / s]; for (const [a, i] of [['x', 0], ['z', 1]]) this[a] = (END - O) / 2 < half[i] ? (O + END) / 2 : clamp(this[a], O + half[i], END - half[i]);
    const X = v => (v - this.x) * s + w / 2, Y = v => (v - this.z) * s + h / 2, Q = (x, z) => Y(z - this.rise(x, z)); g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = '#134060'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(M.c, X(O), Y(O), (END - O) * s, (END - O) * s);
    const measure=o=>Math.round(dist2(o.x,o.z,st.P.x,st.P.z))+' м';
    this.wipe.disabled=!st.pins.length;
    const goalButton=this.e.querySelector('[data-goal]');
    goalButton.disabled=!st.goal;
    const dist=st.goal?measure(st.goal):'';
    const distance=this.e.querySelector('#mapDistance');
    if(distance.textContent!==dist)distance.textContent=dist;
    const taken=[];
    if(this.selected) {
      const a=this.selected, x=X(a.x),y=Q(a.x,a.z);
      const already=st.pins.some(([px,pz])=>dist2(a.x,a.z,px,pz)<2);
      const name=this.selection.querySelector('b');
      if(name.textContent!==a.n)name.textContent=a.n;
      const hint=measure(a)+' по прямой', sub=this.selection.querySelector('small');
      if(sub.textContent!==hint)sub.textContent=hint;
      const pinBtn=this.selection.querySelector('[data-pin-site]');
      const txt=already?'Снять метку':'Отметить';
      if(pinBtn.textContent!==txt)pinBtn.textContent=txt;
      g.save();g.beginPath();g.moveTo(X(st.P.x),Q(st.P.x,st.P.z));g.lineTo(x,y);
      g.strokeStyle='#182338';g.lineWidth=5;g.stroke();g.setLineDash([8,6]);g.strokeStyle='#ffd26b';g.lineWidth=3;g.stroke();g.restore();
    }
    const label=(n,x,y,f=14,col='#fff',optional=false)=>{
      g.font='700 '+f+'px Maru, sans-serif';
      const a=g.measureText(n).width/2+6;
      if(optional && (y<62 || y>h-65 || taken.some(([u,v,b])=>Math.abs(x-u)<a+b && Math.abs(y-v)<f+7)))return;
      taken.push([x,y,a]);
      g.save();g.textAlign='center';g.lineJoin='round';g.lineWidth=4;
      g.shadowColor='#06121e';g.shadowBlur=6;g.shadowOffsetY=2;g.strokeStyle='#142126ae';g.strokeText(n,x,y);
      g.fillStyle=col;g.fillText(n,x,y);g.restore();
    };
    let near=null,nd=20;
    const r=clamp(6+s*3,7,13), dots=[], labels=[];
    if(st.goal)taken.push([X(st.goal.x),Q(st.goal.x,st.goal.z)-22,55]);
    if(this.siteCount!==SITES.length){
      this.siteCount=SITES.length;this.ordered=[...SITES].sort((a,b)=>(a.k==='shop')-(b.k==='shop'));
    }
    for(const o of this.ordered){
      if(st.early&&o.k==='job')continue;
      const x=X(o.x),y=Q(o.x,o.z);
      if(x<-20||y<-20||x>w+20||y>h+20)continue;
      if(dots.some(([u,v])=>Math.hypot(x-u,y-v)<2*r+4))continue;
      if(s<1.2 && o.k==='shop' && dots.some(([u,v])=>Math.hypot(x-u,y-v)<44))continue;
      dots.push([x,y]);icon(g,x,y,o,r);
      if(this.hover){const d=Math.hypot(this.hover[0]-x,this.hover[1]-y);if(d<nd){nd=d;near=o;}}
      if(s>(o.k==='place'?1.05:1.65))labels.push([o.n,x,y+r+16]);
    }
    if(s<1.65)for(const [n,x,z] of st.zones)label(n,X(x),Q(x,z),clamp(12+s*5,13,19),'#fff',true);
    for(const [n,x,y] of labels)label(n,x,y,13,'#fff8e9',true);
    for (const [x, z, on] of st.beacons) { g.save(); g.translate(X(x), Q(x, z)); g.rotate(Math.PI / 4); g.fillStyle = on ? '#ffd03a' : '#5a3a58'; g.strokeStyle = '#fff8ea'; g.lineWidth = 2; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore(); }
    for (const [x, z, c2] of st.pins) { pin(g, X(x), Q(x, z), c2, 9); if (s > .5) label(Math.round(dist2(x, z, st.P.x, st.P.z)) + ' м', X(x), Q(x, z) + 15, 12); } if (st.goal) { const x = X(st.goal.x), y = Q(st.goal.x, st.goal.z); const glow=g.createRadialGradient(x,y,0,x,y,50);
      glow.addColorStop(0,'#ff3d97bf');glow.addColorStop(1,'#ff3d9700');
      g.fillStyle=glow;g.fillRect(x-50,y-50,100,100);g.strokeStyle = '#ff4f9a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); g.fillStyle = '#ff4f9a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); label('Задание', x, y - 23, 17, '#ffabd5'); }
    if(this.selected){
      const o=this.selected,x=X(o.x),y=Q(o.x,o.z);
      g.save();g.beginPath();g.arc(x,y,r+6,0,Math.PI*2);g.strokeStyle='#141c30';g.lineWidth=6;g.stroke();
      g.strokeStyle='#ffca50';g.lineWidth=3;g.stroke();g.restore();
    }
    if (st.M) { g.fillStyle = st.M.c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(st.M.x), Q(st.M.x, st.M.z), 6.5, 0, 7); g.fill(); g.stroke(); } g.save(); g.translate(X(st.P.x), Q(st.P.x, st.P.z)); g.rotate(-st.P.r + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = '#2a1424'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke(); g.restore(); if (near) label(near.n, X(near.x), Q(near.x, near.z) - r - 8, 16, '#ffd03a');
  }
}
