// Cars: toy-like models drawn as instances. Traffic is a pure function of world time, so both players see the same cars.
import * as THREE from 'three';
import { rng, clamp, hex, mul, TAU, lerp, damp, dampAng, dist2, sees, weld } from './util.js';
import { carMaterial, U } from './gfx.js';
import { painted, solidCar } from './props.js';
import { ROADS, land, deckAt, inCity } from './terrain.js';
import { collide, parked, P, HALF, breakAt, thinHit, floorAt, waterAt } from './world.js';
import { dissect, Rows, BEND, fresh, wound, NEON } from './carbody.js';

const PAINT = 1, LIGHT = 2, GLASS = 3, OFF = 1.25, RAD = .95, INER = 1.8;
// ---------- loops through the country: closed lines, both ways; some also pass through the city streets ----------
function loops() {
  const pts = (i, a, b) => { const p = ROADS[i].p, N = ([x, z]) => p.reduce((m, q, k) => { const d = Math.hypot(q.x - x, q.z - z); return d < m[0] ? [d, k] : m; }, [1e9, 0])[1], s = N(a), e = N(b), o = []; for (let k = s; s < e ? k <= e : k >= e; k += s < e ? 1 : -1) o.push([p[k].x, p[k].z, Math.min(2.1, ROADS[i].w * .52)]); return o; };
  const street = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 4), o = []; for (let i = 0; i <= n; i++) o.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n), LANE]); return o; };
  const A = [...pts(2, [-396, -44], [-480, 204]), ...pts(1, [-480, 204], [-516, -588]), ...pts(0, [-516, -588 + 10], [-396, -44])];
  const B = [...pts(0, [-372, -41], [200, -372]), ...street(200, -364, 200, -48), ...street(192, -40, -362, -40)];
  const D = [...pts(0, [170, -560], [205, -446]), ...pts(13, [205, -446], [402, -482]), ...pts(4, [402, -482], [330, -604]), ...pts(3, [330, -604], [170, -560])];
  const out = []; for (const [i, raw, gap] of [[0, A, 78], [1, B, 72], [2, D, 80]]) for (const back of [0, 1]) {
    let q = back ? raw.slice().reverse() : raw; for (let it = 0; it < 3; it++) q = q.map((p, k) => { const a = q[(k + q.length - 1) % q.length], b = q[(k + 1) % q.length]; return [0, 1, 2].map(j => (a[j] + p[j] * 2 + b[j]) / 4); });
    const n = q.length, S = [0]; for (let k = 0; k < n; k++) S.push(S[k] + Math.hypot(q[(k + 1) % n][0] - q[k][0], q[(k + 1) % n][1] - q[k][1])); const L = S[n], M = Math.floor(L / 2), T = new Float32Array(M * 6); let k = 0;
    for (let m = 0; m < M; m++) { const s = m / M * L; while (S[k + 1] < s) k++; const a = q[k], b = q[(k + 1) % n], c = q[(k + n - 1) % n], d = q[(k + 2) % n], t = (s - S[k]) / (S[k + 1] - S[k] || 1), hx = d[0] - c[0], hz = d[1] - c[1], l = Math.hypot(hx, hz) || 1, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), w = lerp(a[2], b[2], t), px = x + hz / l * w, pz = z - hx / l * w; T.set([px, pz, inCity(px, pz) ? 0 : Math.max(land(px, pz), deckAt(px, pz, 99)) + .05, Math.atan2(hx, hz), hz / l, -hx / l], m * 6); }
    for (let it = 0; it < 6; it++) for (let m = 0; m < M; m++) T[m * 6 + 2] = (T[(m + M - 1) % M * 6 + 2] + T[m * 6 + 2] * 2 + T[(m + 1) % M * 6 + 2]) / 4;
    out.push({ i: i * 2 + back, T, M, L, gap }); }
  return out;
}
export const COLS = [0xe8e4dc, 0xc83a34, 0x3a6ab0, 0x2c2c34, 0x8ab0a8, 0xe0b048, 0x7a7e88, 0x4a7a58, 0xd8885c, 0x5a2a9a, 0xe0508e, 0x14141a, 0x1fa2a8, 0xff7a1a, 0xb8e03a, 0xd9b04a].map(h => new THREE.Color(...hex(h))); const TAXI = new THREE.Color(...hex(0xf0b820)), V = 9, CAP = 110, KINDS = ['sedan', 'kei', 'taxi', 'coupe', 'super', 'superF', 'van', 'police'], SUPER = 4, POLICE_ = 7, HOT = [1, 5, 2, 8, 0, 3]; // super: Demid's own model, superF: its light copy for the distance
// Straight + semicircle = nine blocks. Keep the two axes half a block apart.
const STEP = .56; // as high as a foot goes without a jump
const LANE = 2.8, LEG = 2 * HALF, STRAIGHT = LEG - Math.PI * LANE;
const posMod = (x, length) => ((x % length) + length) % length;
export const POLICE = POLICE_;
// black below, white above, and a bar of lights on the roof
function patrol(g) {
  const P = g.attributes.position.array, C = g.attributes.color.array, A = g.attributes.aP.array, n = P.length / 3; let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
  const p = [], q = [], c = [], a = [], ix = [...g.index.array], box = (x0, x1, y0, y1, z0, z1, col, k) => { for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [2, 1], [2, -1]]) { const b = n + p.length / 3, u = [1, 2, 0][ax], w = [2, 0, 1][ax], lo = [x0, y0, z0], hi = [x1, y1, z1]; for (const [e, f] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const v = [0, 0, 0]; v[ax] = s > 0 ? hi[ax] : lo[ax]; v[u] = e ? hi[u] : lo[u]; v[w] = f ? hi[w] : lo[w]; p.push(...v); const m = [0, 0, 0]; m[ax] = s; q.push(...m); c.push(...col); a.push(k); } ix.push(...(s > 0 ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2])); } };
  box(-.56, .56, top - .01, top + .05, -.20, .06, [.08, .08, .10], 0); box(-.54, -.10, top + .05, top + .17, -.18, .04, [.20, .32, .95], 0); box(.10, .54, top + .05, top + .17, -.18, .04, [.95, .14, .12], 0); box(-.10, .10, top + .05, top + .15, -.17, .03, [.86, .87, .90], 0);
  const r = new THREE.BufferGeometry(), J = (n2, x, T) => { const o = g.attributes[n2], s = o.itemSize, y = new o.array.constructor(o.array.length + x.length); y.set(o.array); const f = o.normalized && n2 === 'normal' ? 127 : 1; y.set(x.map(v => v * f), o.array.length); r.setAttribute(n2, new THREE.BufferAttribute(y, s, o.normalized)); }; J('position', p); J('normal', q); J('color', c); J('aP', a); r.setIndex(ix); return r;
}
export class Cars {
  constructor(scene) {
    const R = rng(31), rows = this.rows = new Rows(), bd = { glsl: BEND, tex: rows.t }, a = carMaterial(false, bd), b = carMaterial(true, bd), ac = carMaterial(false, bd, 1); this.im = KINDS.map(k => { const g0 = k.startsWith('super') ? solidCar('c/' + k) : k === 'police' ? patrol(weld(painted('p/sedan'), ['position', 'normal', 'color', 'aP'], THREE.BufferGeometry, THREE.BufferAttribute)) : weld(painted('p/' + k), ['position', 'normal', 'color', 'aP'], THREE.BufferGeometry, THREE.BufferAttribute), info = dissect(g0, k === 'police' ? 'sedan' : k), g = info.g, dent = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1), m = new THREE.InstancedMesh(g.setAttribute('aD', dent), k === 'police' ? ac : a, CAP), o = new THREE.InstancedMesh(g, b, CAP); m.setColorAt(0, COLS[0]); o.instanceMatrix = m.instanceMatrix; m.frustumCulled = o.frustumCulled = false; o.layers.enable(3) /* the near ones cast shadows */; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m, o); return { m, o, dent, info, n: 0 }; });
    this.list = parked.map((p, i) => ({ id: i, x: p.x, z: p.z, r: p.r, v: 0, kind: (q => q < .16 ? SUPER : q < .42 ? 3 : q < .72 ? 0 : 1)(R()), c: R.int(0, 8), drv: null, hp: 100, dm: null, tilt: 0, hx: p.x, hz: p.z, hr: p.r })); for (let i = 0; i < 16; i++) this.list.push({ id: parked.length + i, off: true, half: i % 2, born: 0, x: 0, z: 0, r: 0, v: 0, kind: 0, c: 0, drv: null, hp: 100, dm: null, tilt: 0 }); // spare bodies for cars taken out of the traffic
    this.slots = []; for (const vert of [1, 0]) for (let line = 0; line < 10; line++) { if ((vert && line === 6) || (!vert && line === 6)) continue; for (const d of [-1, 1]) for (let k = 0; k < 9; k++) for (const o of [0, -11.5, 11.5]) if (R() < (o ? .36 : .85)) this.slots.push({ vert, a: (line - 4.5) * P, d, k: k + o / 80, kind: R() < .3 ? 2 : R() < .2 ? SUPER : R() < .3 ? 3 : (q => q < .52 ? 0 : q < .70 ? 6 : 1)(R()), c: R.int(0, 8), x: 0, z: 0, r: 0, lag: 0, sp: 1, gone: 0 }); }
    const city = this.slots.length; for (const w of loops()) { const n = Math.floor(w.L / w.gap); for (let k = 0; k < n; k++) { const kind = (q => q < .34 ? 6 : q < .60 ? 1 : q < .82 ? 0 : q < .92 ? 3 : 2)(R()); this.slots.push({ way: w, at0: (k + R() * .55) / n * w.L, kind, c: R.int(0, 8), x: 0, z: 0, y: 0, gp: 0, gr: 0, r: 0, lag: 0, sp: 1, gone: 0, vert: 2, a: w.i, dir: 0, k: 0, d: 1 }); } } this.city = city;
    this.slots.forEach((s,i) => {
      s.index = i;
      s.careful = i % 4 !== 0;
      s.phase = s.k * P + (s.vert ? P / 2 : 0) + (s.d < 0 ? LEG : 0);
      s.shift = s.steer = s.wait = s.cut = s.blocked = 0;
    });
    for (const o of [...this.list, ...this.slots]) if (o.kind === SUPER) o.c = HOT[o.c % HOT.length]; this.M = new THREE.Matrix4(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.Q = new THREE.Quaternion(); this.one = new THREE.Vector3(1, 1, 1); this.p = new THREE.Vector3(); this.near = [];
  }
  // traffic follows world time minus the seconds each car has spent waiting, so both players see the same street
  traffic(t) {
    this.t = t;
    for (const s of this.slots) {
      const travel = V * (t - s.lag); if (s.way) { this.ride(s, travel); continue; }
      let phase = posMod(travel + s.phase + (STRAIGHT - LEG) / 2, 2 * LEG);
      // A blocked street shortens this lap. Rejoin the return lane at the same point.
      if (s.cut && phase % LEG >= STRAIGHT - s.cut + Math.PI * LANE) {
        phase = posMod(phase + 2*s.cut,2*LEG);
        s.lag -= 2*s.cut/V;
        s.cut = 0;
        s.chg = 1;
      }
      s.route = phase;
      const dir = s.dir = phase < LEG ? 1 : -1, u = phase % LEG;
      const end = STRAIGHT - (s.cut || 0), turn = Math.max(0,u-end)/LANE;
      const q = dir * (Math.min(u, end) - STRAIGHT / 2 + LANE * Math.sin(turn));
      const offset = dir * (LANE * Math.cos(turn) + s.shift);
      s.x = s.vert ? s.a + offset : q;
      s.z = s.vert ? q : s.a - offset;
      s.r = (s.vert ? 0 : Math.PI / 2) + (dir < 0 ? Math.PI : 0) - turn + s.steer;
      s.on = !s.gone;
      s.spin = (travel / .34) % TAU;
    }
  }
  // a car on a country loop: its place comes from world time, like in the city
  ride(s, travel) {
    const w = s.way, q = s.q = posMod(travel + s.at0, w.L), f = q / w.L * w.M, i = Math.floor(f) % w.M, j = (i + 1) % w.M, t = f - Math.floor(f), T = w.T, a = i * 6, b = j * 6, sh = s.shift || 0; let dr = T[b + 3] - T[a + 3]; if (dr > Math.PI) dr -= TAU; else if (dr < -Math.PI) dr += TAU;
    s.x = lerp(T[a], T[b], t) + T[a + 4] * sh; s.z = lerp(T[a + 1], T[b + 1], t) + T[a + 5] * sh; s.y = lerp(T[a + 2], T[b + 2], t); s.gp = Math.atan2(T[b + 2] - T[a + 2], w.L / w.M); s.r = T[a + 3] + dr * t + (s.steer || 0); s.on = !s.gone; s.spin = travel / .34 % TAU;
    // inside the city it counts as one of the street's own cars, so they keep their distance
    if (inCity(s.x, s.z) && Math.abs(dr) < .004) { const sn = Math.round(Math.sin(s.r)), cs = Math.round(Math.cos(s.r)); s.vert = cs ? 1 : 0; s.dir = cs || sn; s.a = cs ? Math.round((s.x - LANE * s.dir) / 40) * 40 : Math.round((s.z + LANE * s.dir) / 40) * 40; const u = s.dir * (cs ? s.z : s.x) + STRAIGHT / 2; s.route = posMod(s.dir > 0 ? u : u + LEG, 2 * LEG); } else { s.vert = 2; s.a = w.i; s.dir = 0; s.route = -1; }
  }
  // host only: brakes for people, wrecks and the car ahead; passes a wreck when the other lane is free
  watch(s, ps, dt) {
    const sn = Math.sin(s.r), cs = Math.cos(s.r); let speed = 1, side = 0; const see = (o, reach, half) => { const dx = o.x - s.x, dz = o.z - s.z, f = dx * sn + dz * cs; return f > .5 && f < reach && Math.abs((o.y || 0) - s.y) < 3.5 && Math.abs(dx * cs - dz * sn) < half ? f : 0; };
    for (const p of ps) if (p.car < 0 && !p.fly && !p.down && s.careful) { const f = see(p, 15, 1.6); if (f) { speed = Math.min(speed, clamp((f - 2.9) / 10)); if (f < 3.6) s.wait = 2.2; } }
    for (const o of this.slots) if (o !== s && o.on && Math.abs(o.x - s.x) < 14 && Math.abs(o.z - s.z) < 14 && Math.cos(o.r - s.r) > .3) { const f = see(o, 12, 1.9); if (f) speed = Math.min(speed, clamp((f - 5.6) / 6)); }
    let wreck = 0; for (const c of this.list) if (!c.off && Math.abs(c.v || 0) < 5) { const f = see(c, 17, 2.6 + (s.shift ? 1.8 : 0)); if (f && (!wreck || f < wreck)) wreck = f; }
    if (wreck) { const free = !this.slots.some(o => o !== s && o.on && Math.cos(o.r - s.r) < 0 && see(o, 46, 5.6)) && !ps.some(p => see(p, 24, 5.6)); if (free || s.shift < -2) side = -4.1; if (s.shift > -2.4) speed = Math.min(speed, clamp((wreck - 6.5) / 8, side ? .16 : 0, 1)); else speed = Math.min(speed, .6); }
    s.wait = Math.max(0, s.wait - dt); if (s.wait) speed = 0; const old = s.shift, prev = s.sp; s.shift = damp(old, side, side ? 1.9 : 1.1, dt); if (Math.abs(s.shift) < .02 && !side) s.shift = 0; s.steer = damp(s.steer, clamp((s.shift - old) / Math.max(.001, dt * 9), -.32, .32), 6, dt); if (Math.abs(s.steer) < .002) s.steer = 0; s.sp = damp(prev, speed, speed < prev ? 7 : 1.5, dt); if (Math.abs(s.sp - speed) < .004) s.sp = speed; if (s.sp < 1) s.lag += (1 - s.sp) * dt; if (s.sp < 1 || s.sp !== prev || old !== s.shift) s.chg = 1;
  }
  canTake(s, p) {
    return s?.on && s.sp < .12 && p.car < 0 && !p.bike && !p.down && !p.fly &&
      Math.abs(p.y - (s.y || 0)) < 1.6 && dist2(s.x,s.z,p.x,p.z) < 3.25;
  }
  // Host only. Keep following distances along the route even through the hairpin.
  flow(dt, ps) {
    for (const s of this.slots) {
      let d = Infinity;
      for (const p of ps) d = Math.min(d,dist2(s.x,s.z,p.x,p.z));
      if (s.gone) {
        if (this.t > s.gone && d > 180) {
          s.gone = s.shift = s.steer = s.wait = s.cut = s.blocked = 0;
          s.sp = s.chg = 1;
        }
        continue;
      }
      if (d > 125 && !s.cut) {
        if (s.shift || s.sp!==1 || s.steer) {
          s.shift=s.steer=s.wait=s.blocked=0;
          s.sp=s.chg=1;
        }
        continue;
      }
      if (s.way) { this.watch(s, ps, dt); continue; }
      const sn = s.vert ? 0 : s.dir, cs = s.vert ? s.dir : 0;
      const u = s.route % LEG, straight = !s.cut && u < STRAIGHT && u > 1;
      let speed = straight ? 1 : .56, target = 0, obstacle = Infinity, lateral = 0, width = 0;
      if (straight) {
        for (const c of this.list) {
          if (c.off || Math.abs(c.y || 0) > 1.5 || Math.abs(c.v) > 5) continue;
          const dx = c.x-s.x, dz = c.z-s.z, f = dx*sn+dz*cs;
          if (f < -5.6 || f > 18 || f >= obstacle) continue;
          const side = dx*cs-dz*sn+s.shift;
          const clearance = 2.32 + OFF*Math.abs(Math.sin(c.r)*cs-Math.cos(c.r)*sn);
          if (Math.abs(side) < clearance) {
            obstacle = f; lateral = side; width = clearance;
          }
        }
        if (obstacle < Infinity) {
          // Pass inside the road boundary, then return once the rear bumper is clear.
          const choices = [lateral-width-.18, lateral+width+.18];
          if (s.shift > .2 || (!s.shift && lateral < 0)) choices.reverse();
          const clear = offset => {
            if (offset < -3.65 || offset > 3.95 || u > STRAIGHT-9) return false;
            for (const c of this.list) {
              if (c.off || Math.abs(c.y || 0) > 1.5) continue;
              const dx = c.x-s.x, dz = c.z-s.z, f = dx*sn+dz*cs;
              if (f < -5 || f > Math.max(9,obstacle+4)) continue;
              const w = 2.16 + OFF*Math.abs(Math.sin(c.r)*cs-Math.cos(c.r)*sn);
              if (Math.abs(dx*cs-dz*sn+s.shift-offset) < w) return false;
            }
            return true;
          };
          target = choices.find(clear) ?? s.shift;
          speed = Math.abs(target-lateral) < width ? 0 : .62;
          if (obstacle < 6 && obstacle > -4 && Math.abs(s.shift-lateral) < width-.15) speed = 0;
        }
      }
      s.blocked = obstacle > 8 && speed === 0 && s.sp < .08 ? (s.blocked || 0)+dt : 0;
      if (s.blocked > 1.6 && u < STRAIGHT-9 && Math.abs(s.shift)<.1) {
        const busy = o => {
          const dx=o.x-s.x, dz=o.z-s.z, f=dx*sn+dz*cs, side=dx*cs-dz*sn;
          return f>-5 && f<(o.on?24:7) && side>-8 && side<-1;
        };
        if (!this.slots.some(o=>o!==s && o.on && busy(o)) &&
            !this.list.some(o=>!o.off && busy(o)) && !ps.some(busy)) {
          s.cut=STRAIGHT-u;
          s.chg=1;
        }
      }
      s.wait = Math.max(0,s.wait-dt);
      if (s.careful) for (const p of ps) {
        if (p.car >= 0 || p.fly || p.down || Math.abs(p.y) > 1.3) continue;
        const dx=p.x-s.x, dz=p.z-s.z, a=Math.sin(s.r), b=Math.cos(s.r);
        const f=dx*a+dz*b;
        if (f > 0 && f < 15 && Math.abs(dx*b-dz*a) < 1.55) {
          speed = Math.min(speed,Math.max(0,(f-2.69)/10));
          if (f < 3.09) s.wait = 2.8;
        }
      }
      if (s.wait) speed = 0;
      for (const o of this.slots) {
        if (!o.on || o === s) continue;
        if (o.vert === s.vert) {
          if (o.a !== s.a) continue;
          const gap = posMod(o.route-s.route,2*LEG);
          if (gap < 12) speed = Math.min(speed,Math.max(0,(gap-5.6)/6));
        } else if (straight) {
          const dx=o.x-s.x, dz=o.z-s.z, f=dx*sn+dz*cs, side=dx*cs-dz*sn;
          if (f>3 && f<11 && Math.abs(side)<10 && side*o.dir*s.dir*(s.vert?1:-1)<=0 &&
              (Math.abs(side)<3 || (!s.vert && o.sp>.25 && Math.abs(f-Math.abs(side)/o.sp)<5))) speed=0;
        }
      }
      const old=s.shift, prev=s.sp, heading=s.steer;
      s.shift=damp(old,target,2.6,dt);
      if (Math.abs(s.shift-target)<.012) s.shift=target;
      s.steer=damp(heading,clamp((s.shift-old)/Math.max(.001,dt*8),-.38,.38),7,dt);
      if (Math.abs(s.steer)<.002) s.steer=0;
      s.sp=damp(prev,speed,speed<prev?7:1.65,dt);
      if (Math.abs(s.sp-speed)<.004) s.sp=speed;
      if (s.sp<1) s.lag+=(1-s.sp)*dt;
      if (s.sp<1 || s.sp!==prev || old!==s.shift || heading!==s.steer) s.chg=1;
    }
  }
  // a car from the traffic becomes a real one the moment something touches it
  free(s, mine) { if (!s.on) return null; const sp = this.list.filter(c => c.id >= parked.length && c.half === (this.guest ? 1 : 0)), o = sp.find(c => c.off) || sp.filter(c => !c.drv && !c.ai && dist2(c.x,c.z,s.x,s.z)>55).sort((a, b) => a.born - b.born)[0]; if (!o) return null; Object.assign(o, { y: s.y || 0, gp: s.gp || 0, gr: 0, vy: 0, air: 0, wet: 0, off: false, born: this.t, x: s.x, z: s.z, r: s.r, kind: s.kind, c: s.c, vx: Math.sin(s.r) * V * s.sp, vz: Math.cos(s.r) * V * s.sp, w: 0, v: V * s.sp, hp: 100, dm: null, dead: 0, drv: null, awake: 1, tx: undefined, sm: 0, tn: undefined }); s.gone = this.t + 45; s.on = false; this.onFree?.(s.index,o); return o; }
  // lies the car onto the ground under its four wheels; dt 0 puts it there at once
  settle(c, dt, own) {
    const s = Math.sin(c.r), k = Math.cos(c.r), y = (c.y ||= 0) + .9, F = (o, e) => floorAt(c.x + s * o + k * e, c.z + k * o - s * e, y), f = F(1.35, 0), b = F(-1.35, 0), l = F(0, -.8), r = F(0, .8); let h = (f + b) / 2; const pt = clamp(Math.atan2(f - b, 2.7), -.7, .7), rt = clamp(Math.atan2(r - l, 1.6), -.6, .6), q = dt ? 1 - Math.exp(-12 * dt) : 1; c.gp = (c.gp || 0) + (pt - (c.gp || 0)) * q; c.gr = (c.gr || 0) + (rt - (c.gr || 0)) * q;
    const lv = waterAt(c.x, c.z); c.wet = lv > -90 ? Math.max(0, lv - c.y) : 0; if (!own || !dt) { c.y = dt ? damp(c.y, h, 14, dt) : h; c.air = 0; return; }
    if (c.air) { c.vy = Math.max(c.vy - 17 * dt, c.wet > .8 ? -2.2 : -40); c.y += c.vy * dt; if (c.y <= h) { c.y = h; c.air = 0; if (c.vy < -3) { c.hv = (c.hv || 0) + clamp(c.vy * .16, -1.6, 0); this.onLand?.(c, -c.vy); if (c.vy < -13) this.blow(c, -c.vy * .7, OFF, -s, -k); } c.vy = 0; } return; }
    const vy = (h - c.y) / dt; if (vy < (c.vy || 0) - 17 * dt - .4 && c.y - h > .06) { c.air = 1; c.vy = clamp(c.vy || 0, -9, 9); c.y += c.vy * dt; return; } c.vy = lerp(c.vy || 0, clamp(vy, -14, 14), .35); c.y = h;
  }
  // ---------- physics: a flat body on four wheels, touched at two circles, front and back ----------
  wake(c) { if (c.vx === undefined) { c.vx = Math.sin(c.r) * (c.v || 0); c.vz = Math.cos(c.r) * (c.v || 0); c.w = 0; } c.awake = 1; c.tx = undefined; c.rest = 0; }
  // o: which of the two circles touched, n: push direction, thin: a post or a trunk bites deeper than a wall
  blow(c, s, o, nx, nz, thin) {
    if (s < (c.ai ? 7 : 2.5)) return; if (this.t < c.ht && s < c.hs * 1.25) return; const more = this.t < c.ht ? s - c.hs : s; c.ht = this.t + .25; c.hs = s; c.moved = 1; const sn = Math.sin(c.r), cs = Math.cos(c.r), f = nx * sn + nz * cs, l = nx * cs - nz * sn, I = this.im[c.kind].info, z = clamp(o - f * RAD, I.zR + .05, I.zF - .05), x = clamp(-l * RAD, -.92, .92); c.pv = (c.pv || 0) - f * more * .09; c.rv = (c.rv || 0) + l * more * .10; c.hv = (c.hv || 0) + more * .05;
    let h = null, was = c.hp; if (s > 3.5) { c.hp = Math.max(0, c.hp - Math.max(0, more - 2.5) * (c.ai ? .7 : c.kind === SUPER ? 2.4 : 2.9) * (c.drv === 'me' ? this.tough?.() || 1 : 1)); h = [x, thin ? .62 : .55, z, l, f, Math.min(.5, more * (thin ? .024 : .017)), thin ? .62 : .75 + Math.min(.45, s * .02)].map(v => Math.round(v * 100) / 100); }
    this.hurt(c, h, s, was > 0 && c.hp <= 0); this.onBlow?.(c, h, s); }
  hurt(c, h, s, dead) { const off = h ? wound(c.dm ||= fresh(), h, s, dead) : []; if (dead) c.dead = 1; const sn = Math.sin(c.r), cs = Math.cos(c.r), x = h ? h[0] : 0, z = h ? h[2] : 1; this.onHit?.(c, s, c.x + cs * x + sn * z, c.z - sn * x + cs * z, off); }
  drive(c, dt, thr, st, brake, boost) { c.boost = boost && thr > 0 && c.hp > 0; const n = Math.min(6, Math.ceil(Math.hypot(c.vx || 0, c.vz || 0) * dt / .55) || 1); for (let i = 0; i < n; i++) this.step(c, dt / n, thr, st, brake, true); }
  loose(dt) { for (const c of this.list) if (c.ai === 1) continue; else if (c.awake && !c.drv && !c.off) { this.step(c, dt, 0, 0, false, false); if (Math.hypot(c.vx, c.vz) < .2 && Math.abs(c.w) < .1) { if ((c.rest += dt) > .3) { c.awake = 0; c.vx = c.vz = c.w = c.v = 0; c.last = 1; } } else c.rest = 0; } else if (!c.awake && c.tx !== undefined && !c.off && c.drv !== 'mate') { c.x = damp(c.x, c.tx, 11, dt); c.z = damp(c.z, c.tz, 11, dt); c.r = dampAng(c.r, c.tr, 11, dt); this.settle(c, dt); } }
  step(c, dt, thr, st, brake, driven) {
    if (c.vx === undefined || !c.awake) this.wake(c); let sn = Math.sin(c.r), cs = Math.cos(c.r), vf = c.vx * sn + c.vz * cs, vs = c.vx * cs - c.vz * sn; const ok = driven && c.hp > 0, sick = (c.hp < 40 ? .72 : 1) * (c.dm?.wheels ? .55 : 1), full = (c.kind === 1 ? 22 : c.kind === SUPER ? 43 : c.kind === 3 ? 36 : 28) * sick * (1 + (c.tn?.e || 0) * .07), max = c.boost ? full : full * .5; if (!ok) thr = 0; const v0 = vf; // calm by default, everything the engine has on Shift
    if (thr > 0) vf += (vf < 0 ? 22 : vf > max ? -5 : (c.kind === SUPER ? 12 : 9) * (1 + (c.tn?.e || 0) * .16) * (c.boost ? 1.5 : 1) * Math.max(0, 1 - vf / max)) * thr * dt; else if (thr < 0) vf += (vf > 0 ? 24 : 7 * Math.max(0, 1 + vf / 8)) * thr * dt; vf *= Math.exp(-(brake ? 2.6 : ok ? (thr > 0 && vf > 0 ? .06 : .3) : driven ? .9 : 1.25) * dt); if (!thr && Math.abs(vf) < .3) vf = 0;
    const hurt = this.t < c.ht; vs *= Math.exp(-(brake ? 2.2 : hurt ? 2 : driven ? (Math.abs(vf) > 20 ? 5.5 : 9) : 2.4) * dt); c.st = damp(c.st || 0, driven ? st + (c.hp < 40 && ok ? Math.sin(this.t * 1.7) * .14 : 0) + (c.dm?.wheels ? (c.dm.wheels & 5 ? .22 : -.22) : 0) : 0, 7, dt); const g = clamp(Math.abs(vf) / 6) * Math.sign(vf) * lerp(2.1, 1.15, clamp(Math.abs(vf) / 24)) * (brake ? 1.45 : 1); c.w = driven ? damp(c.w, c.st * g, hurt ? 2.5 : 12, dt) : c.w * Math.exp(-2.2 * dt); c.w = clamp(c.w, -2.4, 2.4);
    c.vx = sn * vf + cs * vs; c.vz = cs * vf - sn * vs; { // the body leans on its springs: squats, dives, rolls out of the turn
      const ax = clamp((vf - v0) / dt, -30, 22), la = clamp(c.w * vf, -22, 22), K = 95, D = 8; c.pv = (c.pv || 0) + ((-ax * .0042 - (c.pit || 0)) * K - c.pv * D) * dt; c.rv = (c.rv || 0) + ((la * .0062 + (c.dm?.wheels ? (c.dm.wheels & 5 ? -.07 : .07) : 0) - (c.rol || 0)) * K - c.rv * D) * dt; c.hv = (c.hv || 0) + ((Math.sin(c.x * 3.1 + c.z * 2.3) * .0006 * Math.min(20, Math.abs(vf)) - (c.dm?.wheels ? .05 : 0) - (c.hev || 0)) * 130 - c.hv * 9) * dt; c.pit = clamp((c.pit || 0) + c.pv * dt, -.2, .2); c.rol = clamp((c.rol || 0) + c.rv * dt, -.24, .24); c.hev = clamp((c.hev || 0) + c.hv * dt, -.1, .14); c.spin = ((c.spin || 0) + (brake && Math.abs(vf) > 4 ? 0 : vf) / .34 * dt) % 6.2832; c.flap = c.dm && (c.dm.hood || c.dm.dL || c.dm.dR) ? Math.sin(this.t * 19) * .12 * clamp(Math.abs(vf) / 18) + clamp(Math.abs(vf) / 40) * .35 : 0; c.slip = Math.abs(vs) > 3.4 || (brake && Math.abs(vf) > 7) ? 1 : 0; }
    if (c.air) c.w *= Math.exp(-1.5 * dt); else if (c.gp) { const a = 9 * Math.sin(c.gp) * dt; c.vx -= sn * a; c.vz -= cs * a; } if (c.wet > .45) { const q = Math.exp(-(c.wet > 1 ? 2.6 : .9) * dt); c.vx *= q; c.vz *= q; if (c.wet > 1.25 && c.hp > 0) { c.hp = 0; c.dead = 2; this.onSink?.(c); } }
    c.r += c.w * dt; c.x += c.vx * dt; c.z += c.vz * dt; sn = Math.sin(c.r); cs = Math.cos(c.r); this.settle(c, dt, 1);
    for (const o of [OFF, -OFF]) { // trees, lamps, benches: a hard enough blow takes them down and costs speed
      const v = Math.hypot(c.vx, c.vz), b = v > 2 && breakAt(c.x + sn * o, c.z + cs * o, RAD, v, c.y || 0); if (!b) continue; const ux = c.vx / v, uz = c.vz / v; this.onBreak?.(b, c.vx, c.vz); c.vx *= 1 - b.loss; c.vz *= 1 - b.loss; const sd = (b.x - c.x) * cs - (b.z - c.z) * sn; c.w = clamp(c.w - sd * b.loss * v * .05, -2.4, 2.4); this.blow(c, v * b.loss * 1.5, o, -ux, -uz, true); }
    for (const o of [OFF, -OFF]) { const p = { x: c.x + sn * o, z: c.z + cs * o }, a = p.x, b = p.z; if (!collide(p, RAD, (c.y || 0) + .2)) continue; const dx = p.x - a, dz = p.z - b, l = Math.hypot(dx, dz); if (l < 1e-4) continue; c.x += dx; c.z += dz; const nx = dx / l, nz = dz / l, rx = sn * o, rz = cs * o, vn = (c.vx + c.w * rz) * nx + (c.vz - c.w * rx) * nz; if (vn >= 0) continue; const t = rz * nx - rx * nz, j = -1.22 * vn / (1 + t * t / INER); c.vx += j * nx; c.vz += j * nz; c.w = clamp(c.w + t * j / INER, -2.4, 2.4); const tx = -nz, tz = nx, vt = c.vx * tx + c.vz * tz, fr = Math.min(Math.abs(vt), .25 * j) * Math.sign(vt); c.vx -= tx * fr; c.vz -= tz * fr; this.blow(c, -vn, o, nx, nz, thinHit()); }
    const near = q => Math.abs(q.x - c.x) < 5 && Math.abs(q.z - c.z) < 5 && Math.abs((q.y || 0) - (c.y || 0)) < 1.6; for (const q of this.list) if (q !== c && !q.off && near(q)) this.bang(c, q, dt); for (const s of this.slots) if (s.on && near(s) && this.touch(c, s)) { const q = this.free(s); if (q) this.bang(c, q, dt); }
    c.v = c.vx * Math.sin(c.r) + c.vz * Math.cos(c.r);
  }
  // the real outline of a body, measured on its model: half width, back, front, height
  shape(k) { const S = this.shapes ||= []; if (S[k]) return S[k]; const g = this.im[k].m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, v = k === 1 || k === 6; return S[k] = [Math.max(-b.min.x, b.max.x) - .06, b.min.z, b.max.z, b.max.y, v ? 1 : .66]; }
  lid(c, f) { const [, b, e, h, low] = this.shape(c.kind); return (c.y || 0) + (f > b * .72 && f < e * .34 ? h : h * low); }
  // puts a walking body out of every car it touches; one that stands on the bonnet or the roof stays there
  keep(p, r, y, tall = 1.6) { let hit = false; for (const c of this.near) { const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 11 || c.off) continue; const [w, b, e] = this.shape(c.kind), s = Math.sin(c.r), k = Math.cos(c.r), f = dx * s + dz * k, l = dx * k - dz * s; if (y > this.lid(c, clamp(f, b, e)) - STEP || y + tall < (c.y || 0) + .15) continue;
    const u = clamp(l, -w, w), v = clamp(f, b, e), d = Math.hypot(l - u, f - v); if (d >= r) continue; let L = l, F = f; if (d > 1e-4) { L = u + (l - u) / d * r; F = v + (f - v) / d * r; } else { const a = w - Math.abs(l), q = Math.min(f - b, e - f); if (a < q) L = (Math.sign(l) || 1) * (w + r); else F = f - b < e - f ? b - r : e + r; } p.x = c.x + L * k + F * s; p.z = c.z - L * s + F * k; hit = true; } return hit; }
  // the car under these feet: its top and its speed
  top(x, z, y) { for (const c of this.near) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 9 || c.off) continue; const [w, b, e] = this.shape(c.kind), s = Math.sin(c.r), k = Math.cos(c.r), f = dx * s + dz * k, l = dx * k - dz * s; if (Math.abs(l) > w + .1 || f < b - .1 || f > e + .1) continue; const h = this.lid(c, f); if (y < h - STEP) continue; const v = c.id === undefined ? V * c.sp : c.v || 0; return { c, y: h, vx: s * v, vz: k * v }; } return null; }
  touch(c, q) { for (const o of [OFF, -OFF]) for (const u of [OFF, -OFF]) if (dist2(c.x + Math.sin(c.r) * o, c.z + Math.cos(c.r) * o, q.x + Math.sin(q.r) * u, q.z + Math.cos(q.r) * u) < RAD * 2) return true; return false; }
  bang(c, q) { // two cars; one steered by the friend's computer is met as a wall that moves
    const far = q.drv === 'mate', s1 = Math.sin(c.r), k1 = Math.cos(c.r), s2 = Math.sin(q.r), k2 = Math.cos(q.r); let bx = 0, bz = 0, best = RAD * 2, O = 0, W = 0; for (const o of [OFF, -OFF]) for (const u of [OFF, -OFF]) { const dx = c.x + s1 * o - q.x - s2 * u, dz = c.z + k1 * o - q.z - k2 * u, d = Math.hypot(dx, dz); if (d < best && d > 1e-3) { best = d; bx = dx / d; bz = dz / d; O = o; W = u; } } if (best >= RAD * 2) return;
    if (far) { q.vx = s2 * q.v; q.vz = k2 * q.v; q.w = 0; } else if (!q.awake) { q.vx = q.vz = q.w = 0; this.wake(q); } const pen = RAD * 2 - best, h = far ? 1 : .5; c.x += bx * pen * h; c.z += bz * pen * h; if (!far) { q.x -= bx * pen * h; q.z -= bz * pen * h; }
    const r1x = s1 * O, r1z = k1 * O, r2x = s2 * W, r2z = k2 * W, vn = (c.vx + c.w * r1z - q.vx - q.w * r2z) * bx + (c.vz - c.w * r1x - q.vz + q.w * r2x) * bz; if (vn >= 0) return; const t1 = r1z * bx - r1x * bz, t2 = r2z * bx - r2x * bz, j = -1.25 * vn / (1 + t1 * t1 / INER + (far ? 0 : 1 + t2 * t2 / INER)); c.vx += j * bx; c.vz += j * bz; c.w = clamp(c.w + t1 * j / INER, -2.4, 2.4); if (!far) { q.vx -= j * bx; q.vz -= j * bz; q.w = clamp(q.w - t2 * j / INER, -2.4, 2.4); q.rest = 0; this.blow(q, -vn * .8, W, -bx, -bz); } this.blow(c, -vn * .8, O, bx, bz);
  }
  // everything on wheels that is moving near the camera: [car, vx, vz]
  movers() { const l = []; for (const c of this.near) { const s = Math.sin(c.r), k = Math.cos(c.r); if (c.id === undefined) { if (c.on) l.push([c, s * V * c.sp, k * V * c.sp]); } else if (c.drv === 'mate') { if (Math.abs(c.v) > 3) l.push([c, s * c.v, k * c.v]); } else if (c.awake && Math.hypot(c.vx, c.vz) > 3) l.push([c, c.vx, c.vz]); } return l; }
  fix(c) { c.hp = 100; c.dm = null; c.dead = 0; c.last = 1; c.pit = c.rol = c.hev = c.flap = 0; }
  morning(ps) { for (const c of this.list) if (!c.drv && !c.off && c.hp < 60 && !ps.some(p => dist2(c.x, c.z, p.x, p.z) < 80)) { this.fix(c); if (c.id >= parked.length) c.off = true; else { c.x = c.hx; c.z = c.hz; c.r = c.hr; c.y = c.gp = c.gr = c.wet = 0; c.awake = 0; c.tx = undefined; } } }
  render(cam, dist, glow, night, world) {
    // Never cull a nearby car, a shadow caster or a vehicle used by the damage system.
    const eye = world?.cullEye;
    const hidden = eye && eye.distanceToSquared(cam)<1 ? world.hidden : null;
    for (const i of this.im) i.n = 0; this.near.length = 0; this.rows.begin(); const put = (o, tr) => { const d = dist2(o.x, o.z, cam.x, cam.z); if (d > Math.min(dist, 170) || (d > 22 && !sees(o.x - cam.x, o.z - cam.z, 7))) return; if (d > 24 && hidden?.(o.x-eye.x,o.z-eye.z,3,(o.y||0)-.1,2.3)) { if (d < 60) this.near.push(o); return; }
      const g = this.im[o.kind === SUPER && d > 26 ? 5 : o.kind === 3 && d > 60 ? 0 : o.kind]; if (g.n >= CAP) return; const y = o.y || 0; this.E.set(-(o.gp || 0), o.r, o.gr || 0); this.Q.setFromEuler(this.E); this.M.compose(this.p.set(o.x, y, o.z), this.Q, this.one); g.m.setMatrixAt(g.n, this.M); g.m.setColorAt(g.n, o.kind === 2 ? TAXI : COLS[o.c]); g.dent.setX(g.n, d < 60 ? this.rows.put(o, g.info) : 0); g.n++; if (d < 60) this.near.push(o);
      if (night > .1 && (tr || ((o.drv || o.ai === 1) && o.hp > 0)) && d < 150) { const s = Math.sin(o.r), c = Math.cos(o.r), f = o.kind === 1 ? 1.7 : 2.2; for (const e of [-.55, .55]) { const x = o.x + s * f + c * e, z = o.z + c * f - s * e; glow.add(x, y + .68, z, 1, .93, .75, 1.1, 0); glow.add(x, y + .05, z, 1, .9, .7, .35, 2, .68); const rx = o.x - s * f + c * e, rz = o.z - c * f - s * e; glow.add(rx, y + .74, rz, 1, .1, .06, .65, 0); glow.add(rx, y + .05, rz, 1, .1, .06, .3, 2, .74); } glow.add(o.x + s * (f + 4.5), y + .06, o.z + c * (f + 4.5), 1, .9, .65, 4.4, 1); } glow.add(o.x, y + .04, o.z, .34, 0, 0, 2.3, 5); if (o.tn?.n && d < 90) { const q = NEON[o.tn.n][1], k = .42 + night * .75, s = Math.sin(o.r), e = Math.cos(o.r); for (const u of [-1.35, 0, 1.35]) glow.add(o.x + s * u, y + .07, o.z + e * u, q[0] * k, q[1] * k, q[2] * k, 2.1, 1); for (const v of [-1, 1]) for (const u of [-1, 0, 1]) glow.add(o.x + s * u + e * v * .92, y + .16, o.z + e * u - s * v * .92, q[0] * k, q[1] * k, q[2] * k, .55, 0); } };
    const near = o => dist2(o.x, o.z, cam.x, cam.z) < 45; for (const f of [1, 0]) { for (const c of this.list) if (!c.off && +near(c) === f) put(c, 0); for (const s of this.slots) if (s.on && +near(s) === f) put(s, 1); if (f) for (const i of this.im) i.o.count = i.n; } for (const i of this.im) { i.m.count = i.n;
      i.m.visible = i.n > 0;
      i.o.visible = i.o.count > 0;
      if (i.n) {
        for (const a of [i.m.instanceMatrix, i.dent, i.m.instanceColor]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, a.itemSize * i.n);
          a.needsUpdate = true;
        }
      } } this.rows.end();
  }
}
