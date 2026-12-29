// Everything modelled in Blender with the shared palette: street furniture, weapons, the coupe, four houses.
import * as THREE from 'three';
import { loadPack, hex, TAU, sees, sendInst } from './util.js';
import { buildingMaterial, V3 } from './gfx.js';

let J, get, tex; export const geo = {};
const read = (key, o, b = get(key)) => { // same layout as the baked buildings
  const v = o.nv, g = new THREE.BufferGeometry(), A = (n, a, k, m) => g.setAttribute(n, new THREE.BufferAttribute(a, k, m)); A('position', new Float32Array(b, 0, v * 3), 3); const uv = new Float32Array(b, v * 12, v * 2).slice(); for (let i = 0; i < uv.length; i += 2) uv[i] *= .5; /* palette is 128 wide */ A('uv', uv, 2); A('normal', new Int8Array(b, v * 20, v * 3), 3, true); A('aK', new Uint8Array(b, v * 23, v), 1); A('aI', new Uint8Array(b, v * 24, v), 1); A('aM', new Uint8Array(b, v * 25, v), 1); const o1 = v * 26 + (-(v * 26) & 3); A('aS', new Float32Array(b, o1, v * 2), 2); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, o1 + v * 8, o.n), 1)); return g;
};
export function farCopy(g, min) { const a = g.attributes.position.array, ix = g.index.array, far = []; for (let i = 0; i < ix.length; i += 3) { const [p, q, r] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], ux = a[q] - a[p], uy = a[q + 1] - a[p + 1], uz = a[q + 2] - a[p + 2], vx = a[r] - a[p], vy = a[r + 1] - a[p + 1], vz = a[r + 2] - a[p + 2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > min) far.push(ix[i], ix[i + 1], ix[i + 2]); } const f = new THREE.BufferGeometry(); for (const n in g.attributes) f.setAttribute(n, g.attributes[n]); f.setIndex(new THREE.BufferAttribute(new Uint32Array(far), 1)); return f; }
// the far copy of a model: only the triangles somebody can see from the street, picked beforehand (models/far.bin), so the walls stay whole
let FJ, FB; export const loadFar = async () => { [FJ, FB] = await Promise.all([fetch('models/far.json' + (window.VER || '')).then(r => r.json()), loadPack().then(f => new Uint8Array(f('far')))]); };
export function farOf(k, g, level = 0) { const q = FJ[k], ix = g.index.array, n = ix.length / 3; if (!q || q[0] !== n) { console.warn('no far copy', k, n); return g; } const o = q[1] + Math.min(level, q[2] - 1) * Math.ceil(n / 8), far = []; for (let i = 0; i < n; i++) if (FB[o + (i >> 3)] >> (i & 7) & 1) far.push(ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]); const f = new THREE.BufferGeometry(); for (const a in g.attributes) f.setAttribute(a, g.attributes[a]); f.setIndex(new THREE.BufferAttribute(new Uint32Array(far), 1)); return f; }
const shadeOf = (c, v) => { const k = .42 + .72 * v, w = 1 - v; return [c[0] * k * (1 - .10 * w), c[1] * k * (1 - .16 * w), c[2] * k * (1 + .10 * w)]; };
export async function loadProps() {
  const lights = fetch('models/stationLights.bin' + (window.VER || ''))
    .then(r => { if (!r.ok) throw new Error(r.statusText); return r.arrayBuffer(); })
    .then(buf => {
      const [nv, n] = new Uint32Array(buf, 0, 2);
      return read(null, { nv, n }, buf.slice(8));
    }).catch(err => { console.warn('Station lights unavailable', err); return null; });
  [J, get] = await Promise.all([fetch('models/props.json' + (window.VER || '')).then(r => r.json()), loadPack()]); for (const k in J.p) geo[k] = read('p/' + k, J.p[k]);
  geo.festival = await lights;
  const H = 16, d = new Uint8Array(128 * H * 4); J.pal.forEach(([h, gl], x) => { const c = hex(parseInt(h.slice(1), 16)); for (let y = 0; y < H; y++) { const q = gl === 4 ? c : shadeOf(c, y / (H - 1)), i = (y * 128 + x) * 4; for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, q[k] * 255); d[i + 3] = 255; } }); tex = new THREE.DataTexture(d, 128, H); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
}
// houses join the building kit
export function addHouses(kit) { for (const [k, fw, fd] of [['brickA', 13.6, 10.7], ['cafeA', 8.8, 8.2], ['terrace', 13.4, 8.8], ['towerA', 8.4, 8.4], ['hsA', 9.2, 9.0], ['hsB', 11.4, 10.6], ['hsC', 10.2, 9.0], ['hsD', 7.2, 9.0], ['hsE', 11.0, 8.7], ['hsF', 12.4, 8.7], ['hsG', 10.6, 8.7], ['hsH', 7.4, 8.4], ['hsI', 13.0, 10.8], ['hsJ', 8.6, 9.4], ['hsK', 10.4, 9.2], ['hsL', 11.4, 8.9], ['hsM', 9.9, 8.9], ['hsN', 9.4, 9.0], ['hsO', 7.6, 8.6], ['hsP', 10.4, 9.2], ['hsQ', 10.8, 9.0], ['hsR', 10.9, 9.0], ['hsS', 9.2, 9.0], ['hsT', 12.6, 9.6]]) { const o = J.p[k], g = geo[k]; kit[k] = { ...o, fw, fd, g, t: tex, list: [], pal: 1 }; } }
// painted copies with vertex colours for things that move: weapons and the car
// a car saved whole: corner and index counts, places, indices, normals, colours, kind of surface
export function solidCar(key) { const b = get(key), [v, n] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry(); let o = 8; const A = (name, T, k, norm) => { g.setAttribute(name, new THREE.BufferAttribute(new T(b.slice(o, o += v * k * T.BYTES_PER_ELEMENT)), k, norm)); }; A('position', Float32Array, 3); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o += n * 2)), 1)); A('normal', Int8Array, 3, true); A('color', Uint8Array, 3, true); A('aP', Uint8Array, 1); return g; }
const G2 = {};
export function painted(key) { // key: 'w/ember'
  if (G2[key]) return G2[key]; if (key[0] === 'w' && J.a[key.slice(2)]) { // from the author's armoury: a colour for every corner
    const n = key.slice(2), { nv: v, n: m } = J.a[n], b = get('arm_' + n), r = new THREE.BufferGeometry(), o = v * 18, c = new Float32Array(v * 3), u = new Uint8Array(b, v * 15, v * 3); for (let i = 0; i < c.length; i++) c[i] = u[i] / 255; r.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, 0, v * 3), 3)); r.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, v * 12, v * 3), 3, true)); r.setAttribute('color', new THREE.BufferAttribute(c, 3)); r.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(v), 1)); r.setIndex(new THREE.BufferAttribute(new Uint32Array(b, o + (-o & 3), m), 1)); return G2[key] = r;
  }
  const [t, n] = key.split('/'), o = J[t][n], g = t === 'p' ? geo[n] : read(key, o), v = o.nv, uv = g.attributes.uv.array, aK = g.attributes.aK.array, c = new Float32Array(v * 3), p = new Float32Array(v), names = J.pal, white = J.white;
  for (let i = 0; i < v; i++) { const x = Math.floor(uv[i * 2] * 128), sh = (uv[i * 2 + 1] - .03) / .94, col = hex(parseInt(names[x][0].slice(1), 16)), q = aK[i] === 4 ? col : shadeOf(col, sh); c.set(x === white ? [q[0] / 1.05, q[1] / 1.05, q[2] / 1.05] : q, i * 3); p[i] = aK[i] === 4 ? 2 : aK[i] === 1 ? 3 : x === white ? 1 : 0; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', g.attributes.position); r.setAttribute('normal', g.attributes.normal); r.setAttribute('color', new THREE.BufferAttribute(c, 3)); r.setAttribute('aP', new THREE.BufferAttribute(p, 1)); r.setIndex(g.index); return G2[key] = r;
}
// where the townsfolk stand and sit: a seller behind every stall, somebody on a good part of the benches
export const STANDS = []; export function stand(k, x, y, z, r, o = {}) { const h = Math.abs(Math.round(x * 13.7 + z * 7.3)), c = Math.sin(r), e = Math.cos(r), at = (dx, dz, q, p, w) => STANDS.push({ x: x + e * dx + c * dz, y, z: z - c * dx + e * dz, r: r + q, p, w, h: 702000 + STANDS.length * 18 + w });
  if (k === 'stallA' || k === 'kiosk') { if (h % 5) at(0, -1.25, 0, 'sell', [8, 13, 9][h % 3]); } else if (k === 'benchA') { if (h % 7 < 4) { at(-.42, .05, 0, h % 3 ? 'sit' : 'eat', [9, 12, 3, 10, 4][h % 5]); if (h % 2) at(.42, .05, 0, 'sit', [10, 2, 11, 5][h % 4]); } } else if (k === 'chat') { at(-.5, 0, Math.PI / 2, 'chat', o.a); at(.5, 0, -Math.PI / 2, 'chat', o.b); } else at(0, 0, 0, k, o.a); }
// ---------- placed props: instanced, small ones vanish early ----------
export const boxOf = k => J.p[k].bx; // extent of a model
export const propMat = () => propMat.m ??= buildingMaterial(tex, 0, 0, 1);
const SEE = { vHouA: 330, vHouB: 360, vHouC: 330, vRound: 560, vTank: 330, vWatch: 460, vShop: 240, vHall: 330, vShrS: 170, vPav: 330, vGate: 460, vMonk: 520, vFrog: 170, vWallA: 230, vWallB: 230, vTerr: 420, vRing: 260, gTree: 460, vArch: 190, vGong: 150, vBell: 150, vDrum: 150, vWheel: 210, vPil: 170, vLamp: 130, vStand: 120, vCart: 110, vFire: 120, vDummy: 110, vPostA: 110, vPostB: 110, vWell: 110, tunI: 260, schoolA: 460, templeA: 620, trainA: 420, trainB: 420, rowA: 420, gantry: 260, boatF: 360, dockA: 200, goalA: 150, gateSch: 210, minkaA: 330, minkaB: 330, minkaC: 330, barnA: 330, ghouseA: 300, fuelA: 330, beachA: 300, busA: 170, tractorA: 160, scareA: 120, jizoA: 90, vegA: 120, sunA: 210, sunB: 210, chairA: 170, tetraA: 190, postR: 95, mileA: 60, contR: 230, contB: 230, contG: 230, contY: 230, contW: 230, forkA: 120, pipeS: 110, festival: 210, lampA: 190, lampB: 190, traffic: 190, stallA: 130, cartA: 110, laundryA: 120, tankA: 200, pipes: 90, dumpA: 90, lightH: 640, shrineB: 380, toriiA: 260, bridgeS: 330, pierS: 230, portalA: 420, shopV1: 260, shopV2: 260, shopV3: 260, islet: 330, boatA: 160, tentA: 170, teaA: 140, hayA: 170, lampS: 110, fenceB: 120, signP: 110, campA: 90, logA: 90, ramenA: 260, stationA: 420, ticketM: 80, boardA: 170, boothA: 120, roundA: 130, caseA: 50, caseB: 50, catA: 40, catB: 45, umbA: 40, poleA: 210, railA: 130, hydraA: 60, hydraB: 90, lampR: 110, plinthA: 260, bellA: 190, gateS: 160, wellA: 130, carpF: 190, hoopA: 140, slideA: 150, swingA: 140, kiosk: 140, spkA: 130, netsA: 90, parasT: 110, sakeB: 90, trellA: 90, firewd: 90, foxA: 90, fenceC: 110, fenceD: 100, mapB: 90, busSt: 90, signRd: 100, signTri: 100, signDir: 90, boxE: 90, manhA: 45, grateA: 35, pebbA: 35, stepsS: 40, broomA: 40, milkB: 40, ballA: 40, toolBx: 40, shoesA: 40 }, CAST = /^v[A-Z]|gTree|school|temple|train|rowA|goalA|gateSch|minka|barn|ghouse|fuel|beach|busA|tractor|scare|jizo|vegA|sun[AB]|chairA|bell|gate|well|carp|hoop|slide|swing|kiosk|paras|sake|trell|firew|boxE|scoot|lamp|traffic|stall|cart|laundry|bench|dump|tree|table|barrel|bike|planter|torii|shrine|shopV|lightH|tent|tea|hay|fence|bridge|sign|boat|ramen|station|board|booth|round|pole|plinth/, BIG = { gTree: 13, vTerr: 32, vRing: 12, vRound: 16, vHouA: 8, vHouB: 10, vHouC: 8, vHall: 8, vWatch: 13, vPav: 8, vGate: 12, vMonk: 18, vShop: 6, vTank: 8, vWheel: 6, tunI: 50, schoolA: 26, templeA: 34, trainA: 11, trainB: 11, rowA: 14, gateSch: 6, minkaA: 9, minkaB: 9, minkaC: 9, barnA: 8, ghouseA: 8, fuelA: 12, beachA: 8, festival: 7, lightH: 12, portalA: 20, shrineB: 10, bridgeS: 6, shopV1: 6, shopV2: 6, shopV3: 6, islet: 9, toriiA: 6, ramenA: 8, stationA: 27, roundA: 5, plinthA: 8 };
export class Props {
  constructor() { this.by = {}; this.n = 0; this.mat = buildingMaterial(tex, 0, 0, 1); this.house = buildingMaterial(tex); }
  add(k, x, y, z, r = 0, s = 1) { if (/^(stallA|benchA|kiosk)$/.test(k)) stand(k, x, y, z, r); (this.by[k] ??= []).push({ x, y, z, m: new THREE.Matrix4().makeRotationY(r).scale(V3(s, s, s)).setPosition(x, y, z), c: .94 + ((x * 7.3 + z * 3.1) % 1 + 1) % 1 * .12 }); this.n++; }
  addM(k, x, z, m) { (this.by[k] ??= []).push({ x, y: m.elements[13], z, m, c: 1 }); }
  build(G) { this.im = Object.entries(this.by).map(([k, l]) => { const mat = /^(vHou|vRound|vShop|vHall|vWatch|minka|shopV|barnA|ramenA|teaA|beachA|fuelA|schoolA|templeA|shrineB|rowA)/.test(k) ? this.house : this.mat, lod = [geo[k], farOf('p/' + k, geo[k])].map(g => { const m = new THREE.InstancedMesh(g, mat, l.length); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.renderOrder = -6.5; G.add(m); return m; }); return { l, lod, d: SEE[k] || 70, r: BIG[k] || 3, cast: CAST.test(k), k }; }); }
  cull(cam, dist, hidden) { const q = Math.min(1, dist / 340); for (const k of this.im) { const n = [0, 0], far = k.d * q; for (const o of k.l) { if (o.dead) continue; const dx = o.x - cam.x, dz = o.z - cam.z, d2 = dx*dx+dz*dz; if (d2 > far*far || !sees(dx,dz,k.r)) continue;
    if (hidden && d2>900) {
      if (!o.bounds) {
        const g=k.lod[0].geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const {min,max}=g.boundingBox.clone().applyMatrix4(o.m);
        o.bounds={r:Math.max(o.x-min.x,max.x-o.x,o.z-min.z,max.z-o.z)+1,y:min.y,h:max.y-min.y+1};
      }
      const b=o.bounds;
      if (hidden(dx,dz,b.r,b.y,b.h)) continue;
    }
    const i = d2 > (30 + k.r * 2)**2 ? 1 : 0, m = k.lod[i]; m.setMatrixAt(n[i], o.m); m.setColorAt(n[i]++, COL.setRGB(o.c, o.c, o.c)); } k.lod.forEach((m, i) => sendInst(m, n[i])); } }
}
const COL = new THREE.Color();
export { TAU };
