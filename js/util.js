export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function rng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = a => a[Math.floor(r() * a.length)]; r.at = v => { if (v !== undefined) s = v | 0; return s; };
  return r;
}
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// a slow or shaky line: every model and picture is asked for again before the game gives up
export const pause = k => new Promise(r => setTimeout(r, 400 * 1.8 ** k));
const raw = window.fetch.bind(window);
window.fetch = async (u, o) => { if (o || !/^models\//.test(u)) return raw(u, o); for (let k = 0; ; k++) try { const r = await raw(u); if (r.status >= 500) throw new Error(r.status); if (!r.ok) return r; const b = await r.blob(); return new Response(b, { status: 200, headers: r.headers }); } catch (e) { if (k > 5) throw e; await pause(k); } };
// model geometry travels in one small binary file written by pack.py: differences in whole steps, byte planes apart, deflated
const PACK = 17433214; // bytes, for the progress bar
function unpack(q, len, seg) {
  const a = new Uint8Array(len), w = len >> 2; if (!seg) { for (let p = 0; p < 4; p++) for (let i = 0, o = p * w; i < w; i++) a[i * 4 + p] = q[o + i]; a.set(q.subarray(w * 4), w * 4); return a.buffer; }
  let o = 0, s = 0; for (const [t, v, c, k] of seg) {
    if (t === 0) { a.set(q.subarray(s, s + v), o); s += v; o += v; }
    else if (t === 1) { const F = new Float32Array(a.buffer, o, v * c); for (let e = 0; e < c; e++) { let x = 0; for (let i = 0; i < v; i++) { const z = q[s + i] | q[s + v + i] << 8 | q[s + v * 2 + i] << 16 | q[s + v * 3 + i] << 24; x += (z >>> 1) ^ -(z & 1); F[i * c + e] = x / k; } s += v * 4; } o += v * c * 4; }
    else if (t === 2) { const U = new Uint32Array(a.buffer, o, v); let x = 0; for (let i = 0; i < v; i++) { const z = q[s + i] | q[s + v + i] << 8 | q[s + v * 2 + i] << 16 | q[s + v * 3 + i] << 24; x += (z >>> 1) ^ -(z & 1); U[i] = x; } s += v * 4; o += v * 4; }
    else { for (let e = 0; e < c; e++) { let x = 0; for (let i = 0; i < v; i++) { x = x + q[s + i] & 255; a[o + i * c + e] = x; } s += v; } o += v * c; } }
  return a.buffer;
}
let pack; export const loadPack = onP => pack ??= (async () => {
  const all = new Uint8Array(PACK); let n = 0; for (let k = 0; n < PACK; k++) try { // a broken line goes on from where it stopped
    const res = await raw('models/pack.dat' + (window.VER || ''), n ? { headers: { Range: `bytes=${n}-` } } : {}); if (!res.ok) throw new Error('models ' + res.status); if (n && res.status !== 206) n = 0;
    const rd = res.body?.getReader(); if (rd) for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length <= PACK) all.set(value, n); n += value.length; k = 0; onP?.(Math.min(1, n / PACK)); } else { all.set(new Uint8Array(await res.arrayBuffer()).subarray(0, PACK - n), n); n = PACK; }
    if (n < PACK) throw new Error('short'); } catch (e) { if (k > 6) throw e; await pause(k); }
  const hl = new DataView(all.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + hl))), base = 4 + hl, out = {}; await Promise.all(Object.entries(head).map(async ([k, [len, off, z, seg]]) => { out[k] = unpack(new Uint8Array(await new Response(new Blob([all.subarray(base + off, base + off + z)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), len, seg); })); return k => out[k];
})();

// What the camera can see on the ground plane: things outside this wedge are not even sent to the graphics chip.
const eye = { x: 0, z: 0, s: 1, c: 0 };
export function setEye(cam, dir) { const l = Math.hypot(dir.x, dir.z) || 1e-3, t = Math.tan(cam.fov * Math.PI / 360), f = Math.max(.05, l - t * Math.abs(dir.y)), a = Math.min(1.57, Math.atan(t * cam.aspect / f) + .14); eye.x = dir.x / l; eye.z = dir.z / l; eye.s = Math.sin(a); eye.c = Math.cos(a); }
// small things further than a few steps: outside the picture (with room for their shadow) or behind the houses
export const unseen = (b, cam, w, r, h) => { const x = b.x - cam.x, z = b.z - cam.z; return x * x + z * z > 560 && (!sees(x, z, r + 4) || !!w?.hidden?.(b.x - w.cullEye.x, b.z - w.cullEye.z, r, (b.y || 0) - .2, h)); };
// after culling: an empty batch costs nothing, a full one sends only the rows in use
export function sendInst(m, n) { m.count = n; m.visible = n > 0; if (!n) return; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
export const sees = (dx, dz, r) => { const f = dx * eye.x + dz * eye.z; return f > -r && Math.abs(dx * eye.z - dz * eye.x) * eye.c - f * eye.s < r; };
// the same shape with fewer triangles: corners that share a small cell become one
export function coarse(g, cell, Geo) { const p = g.attributes.position.array, ix = g.index.array, at = new Map(), rep = i => { const k = Math.round(p[i * 3] / cell) + ',' + Math.round(p[i * 3 + 1] / cell) + ',' + Math.round(p[i * 3 + 2] / cell); let j = at.get(k); if (j === undefined) at.set(k, j = i); return j; }, out = [], seen = new Set(); for (let i = 0; i < ix.length; i += 3) { const a = rep(ix[i]), b = rep(ix[i + 1]), c = rep(ix[i + 2]); if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(k)) { seen.add(k); out.push(a, b, c); } } const f = new Geo(); for (const n in g.attributes) f.setAttribute(n, g.attributes[n]); f.setIndex(out); return f; }
// share equal corners: a mesh without an index makes the chip do every corner again
export function weld(g, names, Geo, Attr) { const A = names.map(n => g.attributes[n]), at = new Map(), pick = [], ix = [], src = g.index ? g.index.array : null, N = src ? src.length : A[0].count; for (let q = 0; q < N; q++) { const i = src ? src[q] : q; let k = ''; for (const a of A) for (let j = 0; j < a.itemSize; j++) k += Math.round(a.array[i * a.itemSize + j] * 2000) + ','; let v = at.get(k); if (v === undefined) { at.set(k, v = pick.length); pick.push(i); } ix.push(v); } const f = new Geo(); A.forEach((a, n) => { const o = new a.array.constructor(pick.length * a.itemSize); pick.forEach((i, v) => { for (let j = 0; j < a.itemSize; j++) o[v * a.itemSize + j] = a.array[i * a.itemSize + j]; }); f.setAttribute(names[n], new Attr(o, a.itemSize, a.normalized)); }); f.setIndex(ix); return f; }

// The same triangles in a better order (Sander, Nehab, Barczak 2007): neighbours follow each other, so the chip works out every corner once instead of two or three times. The picture does not change.
export function tidy(ix, n, K = 20) {
  const T = ix.length / 3, live = new Uint32Array(n), off = new Uint32Array(n + 1), at = new Int32Array(n), done = new Uint8Array(T), out = new Uint32Array(ix.length), dead = [], N = []; for (const v of ix) live[v]++; for (let i = 0; i < n; i++) off[i + 1] = off[i] + live[i];
  const adj = new Uint32Array(ix.length), p = off.slice(); for (let i = 0; i < ix.length; i++) adj[p[ix[i]]++] = i / 3 | 0;
  let s = K + 1, o = 0, f = 0, cur = 0; while (f >= 0) { N.length = 0;
    for (let k = off[f]; k < off[f + 1]; k++) { const t = adj[k]; if (done[t]) continue; done[t] = 1; for (let j = 0; j < 3; j++) { const v = ix[t * 3 + j]; out[o++] = v; dead.push(v); N.push(v); live[v]--; if (s - at[v] > K) at[v] = s++; } }
    let b = -1, m = -1; for (const v of N) if (live[v]) { const q = s - at[v] + 2 * live[v] <= K ? s - at[v] : 0; if (q > m) { m = q; b = v; } }
    while (b < 0 && dead.length) { const d = dead.pop(); if (live[d]) b = d; } if (b < 0) { while (cur < n && !live[cur]) cur++; if (cur < n) b = cur; } f = b; }
  ix.set(out);
}
