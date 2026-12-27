// The city, the trees and the sky seen upside down in the water: a small second picture from under the surface.
import * as THREE from 'three';
import { U, quality } from './gfx.js';
import { WATER } from './terrain.js';

const LAYER = 5, SIZE = { med: [288, 162, 5], high: [400, 225, 4], max: [560, 315, 2], cine: [720, 405, 1] }; // width, height, one picture every n frames
export class Mirror {
  constructor(r, scene, w) {
    this.r = r; this.scene = scene; this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(LAYER); this.n = 0; this.t = new THREE.Vector3(); this.m = U.uRm.value; this.d = new THREE.Vector3(); this.pl = new THREE.Plane(); this.v = new THREE.Vector4(); this.q = new THREE.Vector4();
    const on = o => o.layers.enable(LAYER); w.G.children.forEach(o => { if (o.renderOrder === 60) on(o); }); for (const c of w.chunks) on(c.m); for (const k of w.kit) k.lod.forEach(on); for (const k of w.grove.im) k.lod.forEach(on); for (const k of w.props.im) if (k.r > 4 || /lamp|boat|pole|stall|pier|cart|tree/i.test(k.k)) k.lod.forEach(on); on(w.land.m); for (const k in w.land.woods.pool) on(w.land.woods.pool[k].o); on(w.far.m); w.train.im.forEach(on);
    this.swap = [...w.kit, ...w.grove.im, ...w.props.im].filter(k => k.lod.length > 1).map(k => [k.lod[0], k.lod[0].geometry, k.lod[1].geometry]); // in the water the simple shapes are enough
  }
  see(o) { o.traverse(m => m.isMesh && m.layers.enable(LAYER)); }
  // water worth a mirror: the canal next to the camera, or open water ahead
  near(cam, waterAt, rayHit) { const p = cam.position; if (p.y < WATER + .15) return false; cam.getWorldDirection(this.d); const l = Math.hypot(this.d.x, this.d.z) || 1, x = this.d.x / l, z = this.d.z / l; for (const f of [2, 6, 12, 20, 32, 50, 80]) for (const s of [-.62, -.3, 0, .3, .62]) { const a = p.x + (x - z * s) * f, b = p.z + (z + x * s) * f; if (waterAt(a, b) !== WATER) continue; const u = a - p.x, v = WATER + .1 - p.y, q = b - p.z, l2 = Math.hypot(u, v, q) || 1; if (rayHit(p.x, p.y, p.z, u / l2, v / l2, q / l2, l2) > l2 * .86 - .6) return true; } return false; }
  render(cam, waterAt, rayHit) {
    const S = SIZE[quality.name]; if (!S) { U.uRo.value = 0; return; } this.n++; cam.getWorldDirection(this.d); const jump = !this.lp || this.lp.distanceToSquared(cam.position) > 1.2 || this.ld.dot(this.d) < .985; if (jump) { (this.lp ??= new THREE.Vector3()).copy(cam.position); (this.ld ??= new THREE.Vector3()).copy(this.d); } if (jump || this.n % 12 === 1) this.on = this.near(cam, waterAt, rayHit); if (!this.on) { U.uRo.value = Math.max(0, U.uRo.value - .1); if (this.rt && this.n - (this.last || 0) > 900) { this.rt.dispose(); this.rt = null; U.uRf.value = null; } return; } if (!jump && this.n % S[2] && U.uRo.value) return; this.last = this.n;
    const r = this.r, c = this.cam, gl = r.getContext(); if (!this.rt || this.rt.width !== S[0]) { this.rt?.dispose(); const f = gl.getExtension('EXT_color_buffer_float'); this.rt = new THREE.WebGLRenderTarget(S[0], S[1], { type: f ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: f ? THREE.RGBFormat : THREE.RGBAFormat, generateMipmaps: false }); U.uRf.value = this.rt.texture; }
    const Y = WATER; c.position.copy(cam.position); c.position.y = 2 * Y - c.position.y; cam.getWorldDirection(this.d); this.d.y *= -1; c.up.set(0, 1, 0).applyQuaternion(cam.quaternion); c.up.y *= -1; c.up.negate(); c.lookAt(this.t.copy(c.position).add(this.d)); c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    // where a point of the water lies in this picture
    this.m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // everything under the surface is cut off: the near plane lies on the water
    const p = this.pl.set(this.d.set(0, 1, 0), -Y + .03).applyMatrix4(c.matrixWorldInverse), k = this.v.set(p.normal.x, p.normal.y, p.normal.z, p.constant), M = c.projectionMatrix, e = M.elements, q = this.q; q.set((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q)); e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w; c.projectionMatrixInverse.copy(M).invert();
    const rf = U.uRf.value; U.uRf.value = null; for (const s of this.swap) s[0].geometry = s[2]; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); r.setRenderTarget(null); for (const s of this.swap) s[0].geometry = s[1]; U.uRf.value = rf; U.uRo.value = 1;
  }
}
