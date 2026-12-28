/* Kameralar: takip (yaylı), kaput, kokpit; menüde aracı izleyen, garajda çevresinde dönen kamera.
   Sürüşte farenin sağ tuşuyla sürükleyince takip kamerası aracın çevresinde döner, iç kameralarda baş çevrilir. */
import * as THREE from 'three';
import { sin, cos, min, max, exp, atan2, clamp, damp, smooth, wrapPi, reducedMotion } from './utils.js';
import { net } from './network.js';
import { getGroundHeight } from './terrain.js';
import { obstaclesAt } from './obstacles.js';
import { ATMO } from './scene.js';

export const CAMERAS = ['Takip', 'Kaput', 'Kokpit'];
const HOLD = 1.2, TURN = [Math.PI, 1.2, 1.9], LOW = [-.18, -.35, -.5], HIGH = [1.15, .3, .45];   // bırakınca bekleme (sn); kameraya göre en çok yana, yukarı ve aşağı bakış (rad)

/** Menü kadrajları: aracın çevresindeki uzaklık (m), kameranın sağa ve aşağı kayması (rad); araç panellerin arasında kalır. */
const FRAMES = { car: [5.9, -.10, -.085], mode: [8.6, 0, -.165], setup: [7.0, 0, -.03], pause: [6.2, .14, 0], result: [5.4, -.16, 0] };

/** Kamera ile araç arasında duvar ya da konteyner varsa kamerayı önüne çeker: açık kalan uzaklık. */
function clearance(x, z, y, sx, sz, d) {
  for (let l = 2.6; l < d; l += .3) { const px = x + sx * l, pz = z + sz * l; for (const o of obstaclesAt(px, pz)) { if (o.r < .8 || o.top - o.y < 2 || y > o.top + .2 || y < o.y) continue; const dx = px - o.x, dz = pz - o.z; if (Math.abs(dx * o.c - dz * o.s) < o.hx + .3 && Math.abs(dx * o.s + dz * o.c) < o.hz + .3) return max(l - .3, 2.6); } }
  return d;
}
/** Tünelde kamera duvarın ve tavanın içinde kalır. */
function indoors(eye, q) { if (!q.tunnel) return; const lim = q.off - .5, over = q.lat - clamp(q.lat, -lim, lim); eye.x += q.tz * over; eye.z -= q.tx * over; eye.y = min(eye.y, q.y + 6.4); }

/** Alçak engelin (park etmiş araba, bank) üstünden geçmek için gereken yükseklik; yaklaşırken yumuşakça artar. */
function hop(x, z, y) {
  let h = y; for (const o of obstaclesAt(x, z)) { if (o.r < .8 || o.top - o.y >= 2 || y < o.y - .5) continue; const dx = x - o.x, dz = z - o.z, out = Math.hypot(max(Math.abs(dx * o.c - dz * o.s) - o.hx, 0), max(Math.abs(dx * o.s + dz * o.c) - o.hz, 0)); h = max(h, y + (o.top + .3 - y) * (1 - smooth(.25, 1.3, out))); }
  return h;
}

/** Showroom kamerası ile araç arasına alçak bir engel (park etmiş araba) giriyor mu? */
function crowded(x, z, y, sx, sz, d) {
  for (let l = 2.4; l < d + .9; l += .6) { const px = x + sx * l, pz = z + sz * l; for (const o of obstaclesAt(px, pz)) { if (o.r < .8 || o.top - o.y >= 2 || o.top < y + .9) continue; const dx = px - o.x, dz = pz - o.z; if (Math.abs(dx * o.c - dz * o.s) < o.hx + .7 && Math.abs(dx * o.s + dz * o.c) < o.hz + .7) return true; } }
  return false;
}

export function createCameraRig(camera, car, carView) {
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), q = {};
  const rig = { mode: 0, yaw: car.yaw, y: car.y, lag: 0, shake: 0, orbit: 0, frame: 'car', push: 0, lift: 0, rivals: [], side: -.8, dist: 5.9, sx: 0, sy: 0, held: false, idle: 0, turn: 0, tilt: 0, toTurn: 0, toTilt: 0,
    /** Kameranın baktığı yön (dünya açısı). */
    get heading() { return this.yaw + this.turn; },
    /** Sürüklemeyle bakış; a sola, b yukarıdan bakışa doğru (rad). */
    lookBy(a, b) { const m = this.mode, T = TURN[m]; this.toTurn = m ? clamp(this.toTurn + a, -T, T) : this.toTurn + a; this.toTilt = clamp(this.toTilt + b, LOW[m], HIGH[m]); this.idle = 0; },
    straighten() { this.turn = this.tilt = this.toTurn = this.toTilt = 0; },
    /** Tuş bırakılınca duran araçta açı kalır, giderken kısa süre sonra arkaya döner. */
    easeLook(dt) {
      this.idle = this.held || car.speed < 2 ? 0 : this.idle + dt;
      if (this.idle > HOLD) { const n = wrapPi(this.toTurn); this.turn += n - this.toTurn; this.toTurn = damp(n, 0, 3.5, dt); this.toTilt = damp(this.toTilt, 0, 3.5, dt); if (Math.abs(this.toTurn) + Math.abs(this.toTilt) < .002) this.toTurn = this.toTilt = 0; }
      this.turn = damp(this.turn, this.toTurn, 20, dt); this.tilt = damp(this.tilt, this.toTilt, 20, dt); if (!this.toTurn && !this.toTilt && Math.abs(this.turn) + Math.abs(this.tilt) < .002) this.turn = this.tilt = 0;
    },
    /** İç kamerada kabin gizlenir, kokpit görünür. */
    set(n, view = 'drive') { if (n !== this.mode) this.straighten(); this.mode = n; const cockpit = n === 2 && view === 'drive'; carView.inside.visible = cockpit; carView.cabinGrp.visible = carView.deck.visible = !cockpit; camera.near = view === 'foot' ? .1 : n && view === 'drive' ? .06 : .3; },
    /** Yeni araç seçilince kamera geriden yumuşakça yaklaşır. */
    focus() { this.push = reducedMotion ? 0 : 1; },
    snap() { this.yaw = car.yaw; this.y = car.y; this.lag = 0; this.straighten(); },
    update(dt, t, view) {
      const v = car.speed, r = carView.root, yaw = r.rotation.y; let fov;
      this.shake = damp(this.shake, reducedMotion || view === 'garage' ? 0 : car.rough * .6 + smooth(35, 85, v) * .35 + min(car.hit, 8) * .4, 9, dt);
      const jx = (sin(t * 31) + sin(t * 47.3)) * .5 * this.shake, jy = (sin(t * 37.7) + sin(t * 53.1)) * .5 * this.shake;

      if (view === 'drive') this.easeLook(dt); const { turn, tilt } = this;
      if (view !== 'drive') {
        /* Showroom: aracın güneş gören ön çaprazında ağır ağır süzülür */
        this.orbit += reducedMotion ? 0 : dt * .16; this.push = damp(this.push, 0, 2.2, dt); const [D, X, Y] = FRAMES[this.frame], wide = camera.aspect > 1.2, far = clamp(1.72 / camera.aspect, 1, 1.5), high = Y + min(0, -.17 - Y) * min(1, (far - 1) / .35), lit = s => -sin(yaw + s) * ATMO[0] - cos(yaw + s) * ATMO[2], want = lit(.8) > lit(-.8) + .1 ? .8 : lit(-.8) > lit(.8) + .1 ? -.8 : Math.sign(this.side) * .8; this.side = damp(this.side, want, 1.2, dt);
        this.dist = damp(this.dist, wide ? D * far : 12.6, 2.6, dt); this.sx = damp(this.sx, wide ? X : 0, 2.6, dt); this.sy = damp(this.sy, wide ? high : -.21, 2.6, dt); const a = yaw + this.side + sin(this.orbit) * .62 + this.push * .5, near = crowded(r.position.x, r.position.z, r.position.y, -sin(a), -cos(a), this.dist) || this.rivals.some(o => { const x = o.x - r.position.x, z = o.z - r.position.z, t = clamp(-x * sin(a) - z * cos(a), 0, this.dist); return t > 1.5 && Math.hypot(x + sin(a) * t, z + cos(a) * t) < 3; }), h = 1.15 + .25 * sin(this.orbit * 1.7) + (this.lift = damp(this.lift, near ? 2.2 : 0, 3, dt)), d = clearance(r.position.x, r.position.z, r.position.y + h, -sin(a), -cos(a), this.dist + this.push * 1.8);
        eye.set(r.position.x - sin(a) * d, r.position.y + h, r.position.z - cos(a) * d); net.query(eye.x, eye.z, car.hint, q); eye.y = hop(eye.x, eye.z, max(eye.y, q.y + .7)); indoors(eye, q); camera.position.copy(eye); fov = 42;
        camera.lookAt(look.set(r.position.x, r.position.y + .5, r.position.z)); camera.rotateX(this.sy); camera.rotateY(this.sx);
      } else if (this.mode === 0) {
        // Gövde ile hız vektörü arasında bir yöne gecikmeli yönelir: driftte aracın yanı görünür
        const slip = v > 5 && car.vf > 0 ? clamp(atan2(-car.vr, car.vf), -.7, .7) * .6 : 0; this.yaw += wrapPi(yaw + slip - this.yaw) * (1 - exp(-6.5 * dt));
        this.lag = damp(this.lag, clamp(car.sf * .055, -.55, .6), 5, dt); this.y = damp(this.y, r.position.y, 11, dt);
        const sx = sin(this.heading), sz = cos(this.heading), high = 1.66 + 6 * sin(tilt); let d = (6.0 + smooth(0, 75, v) * .7 + this.lag) * cos(tilt); if (turn || tilt) d = clearance(r.position.x, r.position.z, this.y + high, sx, sz, d);
        eye.set(r.position.x + sx * d + jx * .02, 0, r.position.z + sz * d);
        net.query(eye.x, eye.z, car.hint, q); eye.y = max(this.y + high, q.y + .8);
        if (turn || tilt) { const roof = getGroundHeight(eye.x, eye.z); if (roof > this.y + 4 && getGroundHeight(eye.x, eye.z, this.y + 1) < roof - 3) eye.y = min(eye.y, roof - 2.3); eye.y = hop(eye.x, eye.z, max(eye.y, getGroundHeight(eye.x, eye.z, this.y + 1) + .45)); }   // üst geçidin altında tabliyeye, yamaçta toprağa girmesin
        indoors(eye, q); eye.y += jy * .025; camera.position.copy(eye);
        const far = 5 * (1 - smooth(0, .5, Math.abs(tilt)));   // yukarıdan bakarken hedef aracın kendisi
        camera.lookAt(look.set(r.position.x - sx * far, this.y + .72 + sin(r.rotation.x) * far * .8 * cos(turn), r.position.z - sz * far)); fov = 46 + 6 * smooth(0, 80, v);   // 46-52°: dar açı ölçeği gerçekçi gösterir
      } else {
        const hood = this.mode === 1; eye.set(...(hood ? car.spec.hood : car.spec.eye)); eye.y += jy * .004;
        carView.body.updateWorldMatrix(true, false); camera.position.copy(carView.body.localToWorld(eye)); carView.body.getWorldQuaternion(camera.quaternion);
        camera.rotateY(turn); camera.rotateX((hood ? -.045 : -.03) - tilt); camera.rotateY(car.steer * (hood ? .08 : .22)); fov = 48 + 4 * smooth(0, 80, v);
      }
      camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix();
    } };
  return rig;
}

/** Farenin sağ tuşuyla sürükleme. @param active sürüş görünümünde mi */
export function dragToLook(rig, canvas, active) {
  let id = null, x = 0, y = 0, left = -1e9; const end = () => { if (id === null) return; id = null; left = performance.now(); rig.held = false; canvas.style.cursor = ''; };
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 2 || !active()) return; id = e.pointerId; x = e.clientX; y = e.clientY; rig.held = true; canvas.style.cursor = 'grabbing'; try { canvas.setPointerCapture(id); } catch { /* yakalama olmadan da sürüklenir */ } });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (!(e.buttons & 2) || !active()) return end(); const s = rig.mode ? .003 : .005; rig.lookBy((x - e.clientX) * s, (e.clientY - y) * s); x = e.clientX; y = e.clientY; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, e => { if (n !== 'pointerup' || !(e.buttons & 2)) end(); }); addEventListener('blur', end);
  addEventListener('contextmenu', e => { if (e.target === canvas || id !== null || performance.now() - left < 400) e.preventDefault(); });   // sürükleme panelin üstünde bitse de menü açılmaz
}
