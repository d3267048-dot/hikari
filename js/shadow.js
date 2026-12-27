// Sun shadows. The city is drawn into a map only when the sun or the player has moved, one part per frame;
// each frame starts from a copy of that map and adds only what moves: people, cars, the train, swaying crowns nearby.
import * as THREE from 'three';
import { U } from './gfx.js';

const PARTS = 5, SWAY = 26, STEP = Math.cos(.25 * Math.PI / 180), V = () => new THREE.Vector3();
function upload(mesh, count) {
  mesh.count = count;
  if (!count) return;
  const a = mesh.instanceMatrix;
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * 16);
  a.needsUpdate = true;
}
export class SunShadow {
  constructor(w) {
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.sc = new THREE.Scene(); this.sc.matrixWorldAutoUpdate = false; // identity transforms, positions are in instance buffers
     this.set = []; this.part = -1; this.ok = false; this.sun = V(); this.ax = V(); this.ay = V(); this.f = V();
    this.cams = [0, 1].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420)); let n = 0;
    const add = (geo, l, r, h, leaf, cap) => { const mk = () => { const m = new THREE.InstancedMesh(geo, leaf ? w.grove.sh : this.mat, cap || l.length); m.frustumCulled = false; m.count = 0; m.visible = false; this.sc.add(m); return m; }; this.set.push({ m: mk(), sway: leaf && mk(), next: [], l, r, h, cap, part: leaf ? 4 : n++ % 4 }); };
    for (const k of w.kit) add(k.lod[1].geometry, k.list, k.r, k.h + 2); for (const k of w.grove.im) add(k.lod[1].geometry, k.l, k.l[0].m > 4 ? 9 : 6, k.l[0].m > 4 ? 16 : 12, !k.wood); for (const k of w.props.im) if (k.cast) add(k.lod[1].geometry, k.l, 3, 8);
    { const W = this.woods = w.land.woods, seen = {}; for (const id in W.set) for (const k of W.set[id].parts) { if (seen[k]) continue; seen[k] = 1; W.near[k] = []; add(W.pool[k[0] === 'c' ? k.slice(0, -1) + '1' : W.pool[k.slice(0, -1) + '1'] ? k.slice(0, -1) + '1' : k].o.geometry, W.near[k], 6, 14, k[0] === 'c', 260); } }
    w.G.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.material.uniforms?.uLy && !o.geometry.isInstancedBufferGeometry && !o.geometry.attributes.aD && o !== w.train && o !== w.land.fall && o !== w.far.floor && o.layers.mask & 2) { const m = new THREE.Mesh(o.geometry, this.mat); m.matrixAutoUpdate = false; m.visible = false; this.sc.add(m); this.set.push({ m, part: n++ % 4 }); } });
    for (const m of [w.train, ...w.chest.m]) m.layers.enable(3); this.size(1024, 38);
  }
  size(n, half) {
    if (this.n !== n) { for (const t of this.rt || []) { t.depthTexture.dispose(); t.dispose(); } this.n = n; this.rt = [0, 1, 2].map(() => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, format: THREE.RedFormat }); t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter; return t; }); U.uShS.value = n; } // [shown, ready, being built]
    this.half = half; for (const c of this.cams) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); } this.ok = false; this.part = -1;
  }
  begin(focus) {
    const c = this.cams[1], s = this.sun.copy(U.uSun.value), f = this.f.copy(focus), H = this.half, { ax, ay } = this; c.position.set(f.x + s.x * 200, f.y + s.y * 200, f.z + s.z * 200); c.lookAt(f.x, f.y, f.z); c.updateMatrixWorld(); ax.setFromMatrixColumn(c.matrixWorld, 0); ay.setFromMatrixColumn(c.matrixWorld, 1); this.part = 0; this.stale = false; this.woods.around(f.x, f.z, H + 10);
    for (const q of this.set) { if (!q.l) continue; let n = 0; q.next.length = 0; for (const o of q.l) { if (o.dead) continue; const x = o.x - f.x, z = o.z - f.z, u = x * ax.x + z * ax.z, v = x * ay.x + z * ay.z + ((o.y || 0) - f.y) * ay.y; if (Math.abs(u) > H + q.r || v > H + q.r || v + q.h * ay.y < -H - q.r) continue; const m = o.m4 || o.m; if (q.sway && x * x + z * z < SWAY * SWAY) { if (!q.cap || q.next.length < q.cap) q.next.push(m); } else if (!q.cap || n < q.cap) q.m.setMatrixAt(n++, m); } upload(q.m, n); }
  }
  render(r, scene, focus, reuse = false) {
    if (U.uShOn.value < .01) { this.ok = false; this.part = -1; return; } // Retain the last complete depth map between updates on shared-memory GPUs.
    // The matching sun matrix stays unchanged. Always refresh during combat or a rebuild.
    if (reuse && this.ok && !this.stale && this.part < 0 && this.f.distanceToSquared(focus)<9 &&
        U.uTime.value-this.lastUpdate < .038 && U.uTime.value>=this.lastUpdate) return;
    this.lastUpdate=U.uTime.value;
    const f = this.f, ac = r.autoClear; U.uShMap.value = null; r.autoClear = false;
    if (this.part < 0 && (!this.ok || this.stale || this.sun.dot(U.uSun.value) < STEP || Math.abs(f.x - focus.x) > 4 || Math.abs(f.z - focus.z) > 4 || Math.abs(f.y - focus.y) > 4)) this.begin(focus);
    if (this.part >= 0) { r.setRenderTarget(this.rt[2]); if (!this.part) r.clear(); do { for (const q of this.set) q.m.visible = q.part === this.part && q.m.count !== 0; r.render(this.sc, this.cams[1]); } while (++this.part < PARTS && !this.ok); for (const q of this.set) q.m.visible = false;
      if (this.part === PARTS) { this.part = -1; this.ok = true; this.cams.reverse(); [this.rt[1], this.rt[2]] = [this.rt[2], this.rt[1]]; for (const q of this.set) if (q.sway) { q.next.forEach((m, i) => q.sway.setMatrixAt(i, m)); upload(q.sway, q.next.length); } } }
    const c = this.cams[0], gl = r.getContext(), p = r.properties, n = this.n; r.setRenderTarget(this.rt[0]); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, p.get(this.rt[1]).__webglFramebuffer); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    U.uShMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); for (const q of this.set) if (q.sway) q.sway.visible = q.sway.count > 0; r.render(this.sc, c); for (const q of this.set) if (q.sway) q.sway.visible = false;
    c.layers.set(3); scene.overrideMaterial = this.mat; r.render(scene, c); scene.overrideMaterial = null; c.layers.set(0); r.setRenderTarget(null); r.autoClear = ac; U.uShMap.value = this.rt[0].depthTexture;
  }
}
