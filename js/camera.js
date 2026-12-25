/* Kameralar: takip (yaylı), kaput, kokpit; menüde aracı izleyen, garajda çevresinde dönen kamera. */
import * as THREE from 'three';
import { sin, cos, min, max, exp, atan2, clamp, damp, smooth, wrapPi, reducedMotion } from './utils.js';
import { net } from './network.js';

export const CAMERAS = ['Takip', 'Kaput', 'Kokpit'];

export function createCameraRig(camera, car, carView) {
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), q = {};
  const rig = { mode: 0, yaw: car.yaw, y: car.y, lag: 0, shake: 0, orbit: 0,
    /** İç kamerada kabin gizlenir, kokpit görünür. */
    set(n, view = 'drive') { this.mode = n; const cockpit = n === 2 && view === 'drive'; carView.inside.visible = cockpit; carView.cabinGrp.visible = carView.deck.visible = !cockpit; camera.near = view === 'foot' ? .1 : n && view === 'drive' ? .06 : .3; },
    snap() { this.yaw = car.yaw; this.y = car.y; this.lag = 0; },
    update(dt, t, view) {
      const v = car.speed, r = carView.root, yaw = r.rotation.y; let fov;
      this.shake = damp(this.shake, reducedMotion || view === 'garage' ? 0 : car.rough * .6 + smooth(35, 85, v) * .35 + min(car.hit, 8) * .4, 9, dt);
      const jx = (sin(t * 31) + sin(t * 47.3)) * .5 * this.shake, jy = (sin(t * 37.7) + sin(t * 53.1)) * .5 * this.shake;

      if (view !== 'drive') {
        this.orbit += dt * (reducedMotion ? 0 : view === 'garage' ? .16 : .1);
        const a = view === 'garage' ? yaw + 2.5 + this.orbit : yaw + 2.55 + sin(this.orbit * 1.3) * .75, d = view === 'garage' ? 5.4 : 6.0;
        eye.set(r.position.x - sin(a) * d, r.position.y + 1.25 + .3 * sin(this.orbit * 2), r.position.z - cos(a) * d); net.query(eye.x, eye.z, car.hint, q); eye.y = max(eye.y, q.y + .7); camera.position.copy(eye); fov = 45;
        // Aracı panelin solunda tut
        look.set(r.position.x, r.position.y + .35, r.position.z); camera.lookAt(look); if (camera.aspect > 1.2) camera.rotateY(-.16);
      } else if (this.mode === 0) {
        // Gövde ile hız vektörü arasında bir yöne gecikmeli yönelir: driftte aracın yanı görünür
        const slip = v > 5 && car.vf > 0 ? clamp(atan2(-car.vr, car.vf), -.7, .7) * .6 : 0; this.yaw += wrapPi(yaw + slip - this.yaw) * (1 - exp(-6.5 * dt));
        this.lag = damp(this.lag, clamp(car.sf * .055, -.55, .6), 5, dt); this.y = damp(this.y, r.position.y, 11, dt);
        const d = 6.0 + smooth(0, 75, v) * .7 + this.lag, sx = sin(this.yaw), sz = cos(this.yaw); eye.set(r.position.x + sx * d + jx * .02, 0, r.position.z + sz * d);
        net.query(eye.x, eye.z, car.hint, q); eye.y = max(this.y + 1.66, q.y + .8) + jy * .025; camera.position.copy(eye);
        camera.lookAt(look.set(r.position.x - sx * 5, this.y + .72 + sin(r.rotation.x) * 4, r.position.z - sz * 5)); fov = 46 + 6 * smooth(0, 80, v);   // 46-52°: dar açı ölçeği gerçekçi gösterir
      } else {
        const hood = this.mode === 1; eye.set(...(hood ? car.spec.hood : car.spec.eye)); eye.y += jy * .004;
        carView.body.updateWorldMatrix(true, false); camera.position.copy(carView.body.localToWorld(eye)); carView.body.getWorldQuaternion(camera.quaternion);
        camera.rotateX(hood ? -.045 : -.03); camera.rotateY(car.steer * (hood ? .08 : .22)); fov = 48 + 4 * smooth(0, 80, v);
      }
      camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix();
    } };
  return rig;
}
