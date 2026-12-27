// The home of Demid and David: the author's room, hung high above the city; the way in is a door in the shop street.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { U, V3 } from './gfx.js';
import { geo, propMat } from './props.js';
import { solid, POI } from './world.js';

const HY = 300, B = { x0: -3.42, x1: 3.05, z0: -2.0, z1: 4.0 }; // the free floor, in the room's own metres
export class Home {
  constructor(scene, world) {
    const d = POI.home; this.x = d.x; this.z = d.z + 3; this.y = HY; this.world = world; this.scene = scene; this.on = false; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g);
    const m = new THREE.InstancedMesh(geo.homeA, propMat(), 1); m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(this.x, HY, this.z)); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false;
    const t = new THREE.Mesh(new THREE.BoxGeometry(60, 60, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(.030, .022, .050), side: THREE.BackSide, toneMapped: false })); t.position.set(this.x, HY, this.z); t.frustumCulled = false; t.renderOrder = -20; this.g.add(m, t);
    const s = (x, z, w, d2, h) => solid(this.x + x, this.z + z, w, d2, h, HY); solid(this.x, this.z + 1, 9, 9, 1, HY - 1);
    s(-2.1, 2.9, 2.6, 2.4, .46); s(1.05, -.72, 2.3, 1.0, .5); s(1.05, -1.2, 2.3, .28, .95); s(1.0, 1.08, 1.32, 1.45, .40); s(-.1, -2.25, 4.0, .72, 1.45); s(2.25, -2.3, .8, .7, 1.95); s(3.0, -2.2, .8, .6, 1.6); s(-3.28, -.02, .72, 1.3, 2.3); s(3.35, .72, .55, 3.1, .6); s(3.4, -.85, .7, .7, .6); s(-1.95, -1.05, .2, .2, 2.6);
  }
  at(x, z) { return [this.x + x, this.z + z]; }
  // keeps a person on the floor of the room
  keep(p) { p.x = clamp(p.x, this.x + B.x0, this.x + B.x1); p.z = clamp(p.z, this.z + B.z0, this.z + B.z1); if (p.y < HY - .2) p.y = HY; }
  // the camera stays between the walls and looks a little wider
  cam(c, p) { const z = clamp(c.position.z, this.z - 2.0, this.z + 4.15), lz = z - this.z, x = clamp(c.position.x, this.x - (lz < -.5 ? 1.75 : lz < .8 ? 2.7 : 3.5), this.x + 3.45), y = Math.min(c.position.y, HY + 3.2), k = Math.hypot(x - c.position.x, z - c.position.z); c.position.set(x, y + Math.min(.9, k * .28), z); c.lookAt(p.x + (p.x - x) * .25, HY + 1.15, p.z + (p.z - z) * .25); if (c.fov !== 68) { c.fov = 68; c.updateProjectionMatrix(); } }
  show(on) { this.on = on; this.g.visible = on; this.world.G.visible = !on; }
  // light of the lamps: the sun does not come in; mornings are fresh, evenings golden
  light(h) { const n = h < 6 || h > 19 ? 1 : 0, c = n ? [.98, .80, .58] : [1.0, .95, .86], k = n ? .92 : 1.0; U.uSky.value.set(...c).multiplyScalar(k); U.uGnd.value.set(c[0] * .72, c[1] * .60, c[2] * .52).multiplyScalar(k); U.uSunCol.value.set(.10, .08, .05); U.uShOn.value = 0; U.uNight.value = n ? .42 : .12; U.uFogD.value = .0005; U.uGlow.value.set(0, 0, 0); }
}
export const NEWS = ['«В Хикари снова видели рогатого стража. Полиция просит не звонить ему в гонг».', '«Рыбаки жалуются: лунный карп съел удочку, крючок и бутерброд».', '«Поезд 23:47 опять пришёл без машиниста. Пассажиры поставили пять звёзд».', '«Баба Умэ открыла второй котёл рамена. Очередь видна с маяка».', '«Прогноз: днём солнце, ночью тени. Возьмите фонарь».', '«Хозяин озера Мидзути выплюнул чужой велосипед. Владелец не нашёлся».', '«Рин продаёт скутер. Состояние: ездил один раз, в канал».'];
