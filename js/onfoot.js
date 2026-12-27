/* Arabadan inme ve binme: geçiş kamerası, birinci şahıs bakış (fare kilidi), adım ve kapı sesleri. Yayanın hareketi walker.js'tedir. */
import * as THREE from 'three';
import { sin, cos, min, max, hypot, clamp, damp, reducedMotion } from './utils.js';
import { Walker, REACH } from './walker.js';

const SLOW = 5 / 3.6, FOV = 60, IDLE = { f: 0, r: 0, run: 0, jump: 0 };
/** Park hâlindeki arabanın girdisi: el freni çekili, pedallar boş. */
export const PARKED = { up: 0, down: 0, steer: 0, hb: 1, park: true };

export function createOnFoot({ camera, car, rig, audio, input, canvas, say }) {
  const me = new Walker(), from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, to = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'), ear = { d: 0, pan: 0 }; let trip = null, still = 0, idle = false;
  const locked = () => document.pointerLockElement === canvas, onStep = (surf, force) => audio.step(surf, force);
  const start = (way, time) => { from.p.copy(camera.position); from.q.copy(camera.quaternion); trip = { way, t: 0, time: reducedMotion ? .25 : time }; input.clear(); };
  /** Kapının yanındaki boş yer: önce sürücü kapısı (sol), sonra sağ, arka, ön. */
  function beside() { const sn = sin(car.yaw), cs = cos(car.yaw), at = (a, f) => [car.x + cs * a - sn * f, car.z - sn * a - cs * f]; const { door: [da, df], box: [, nose, tail] } = car.spec; for (const [a, f] of [[-da, df], [da, df], [0, -tail - .8], [0, nose + .9], [-da, df]]) { const [x, z] = at(a, f); if (me.fits(x, z, car.y)) break; }
    me.halt(); me.yaw = car.yaw + (cos(car.yaw) * (me.x - car.x) - sin(car.yaw) * (me.z - car.z) < 0 ? -.55 : .55); me.pitch = -.20; }                          // bakış arabanın burnuna doğru

  const api = { on: false, me, ear,
    /** Geçiş dışında, serbest yürüyor mu? */
    get free() { return this.on && !trip; },
    get distance() { return hypot(me.x - car.x, me.z - car.z, me.y - car.y); },
    get near() { return this.free && this.distance < REACH; },
    lock() { if (this.free && !locked()) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* izin yoksa sürükleyerek bakılır */ } },
    unlock() { if (locked()) { idle = true; document.exitPointerLock(); } },
    /** İner; indiyse true. */
    out() { if (this.on || trip) return false; if (car.speed > SLOW) { say('İnmek için dur', '', '', 1.4); return false; }
      start('out', 1.15); beside(); this.on = true; rig.set(rig.mode, 'foot'); audio.door(false); try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* aynı */ } return true; },
    in() { if (!this.near) return false; this.unlock(); start('in', 1.0); rig.snap(); audio.door(true); return true; },
    /** Araba ışınlanınca ya da R ile: kapının yanına. */
    recall() { trip = null; beside(); input.clear(); },
    /** Geçişsiz olarak arabaya döner (yarış başlarken). */
    leave() { if (!this.on) return false; trip = null; this.on = false; this.unlock(); return true; },
    /** Girdi ve hareket; bindirme bitince true döner. */
    update(dt) {
      still = car.speed < SLOW ? still + dt : 0; if (!this.on) return false;
      if (trip) { trip.t += dt / trip.time; if (trip.t >= 1) { const done = trip.way === 'in'; trip = null; if (done) { this.on = false; rig.set(rig.mode); return true; } } }
      me.step(dt, trip ? IDLE : input.walk(), car, onStep); return false; },
    /** Kamera: göz hizası ya da geçiş. */
    view(dt, clock) {
      const near = trip?.way === 'in'; if (near) rig.update(dt, clock, 'drive');
      else { me.eye(camera.position); camera.quaternion.setFromEuler(e.set(me.pitch, me.yaw, reducedMotion ? 0 : -sin(me.phase * Math.PI) * me.amp * .06)); camera.fov = damp(camera.fov, FOV, 5, dt); camera.updateProjectionMatrix(); }
      if (trip) { const t = min(trip.t, 1), k = t * t * t * (t * (t * 6 - 15) + 10); to.copy(camera.position); camera.position.lerpVectors(from.p, to, k); camera.position.y += .22 * sin(k * Math.PI); camera.quaternion.slerpQuaternions(from.q, camera.quaternion.clone(), k); }
      const x = car.x - camera.position.x, z = car.z - camera.position.z, l = max(hypot(x, z), .01); ear.d = max(0, hypot(l, car.y + .6 - camera.position.y) - 2.2); e.setFromQuaternion(camera.quaternion); ear.pan = clamp((x * cos(e.y) - z * sin(e.y)) / l, -1, 1) * min(1, ear.d / 4) * .75; if (trip) { const k = min(trip.t, 1), w = trip.way === 'in' ? 1 - k : k; ear.d *= w; ear.pan *= w; } },
    /** Ekrandaki tek satırlık ipucu. */
    prompt() { if (this.near) return 'Arabaya Bin [F]'; if (this.free) return me.rail && input.walk().f > 0 ? 'Bariyeri Aş [Space]' : ''; return !this.on && still > .7 ? 'Arabadan İn [F]' : ''; } };

  const turn = (dx, dy) => { if (!api.free || Math.abs(dx) > 400 || Math.abs(dy) > 400) return; const s = .0021 * camera.fov / FOV; me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s, -1.45, 1.45); };                                           // 400: tarayıcının kilit anındaki sıçramaları
  api.lookBy = turn;
  document.addEventListener('mousemove', m => { if (locked()) turn(m.movementX, m.movementY); });
  document.addEventListener('pointerlockchange', () => { if (!locked() && api.on && !idle) say('Fare serbest', 'Bakmak için ekrana tıkla', '', 2); idle = false; });
  /* Kilit yoksa (izin verilmeyen çerçeve, dokunmatik ekran) sürükleyerek bakılır */
  const drag = new Map(); canvas.addEventListener('pointerdown', p => { if (!api.free) return; if (p.pointerType === 'mouse') api.lock(); drag.set(p.pointerId, [p.clientX, p.clientY]); try { canvas.setPointerCapture(p.pointerId); } catch { /* kilitliyken gerekmez */ } });
  canvas.addEventListener('pointermove', p => { const d = drag.get(p.pointerId); if (!d || locked()) return; turn((p.clientX - d[0]) * 1.4, (p.clientY - d[1]) * 1.4); d[0] = p.clientX; d[1] = p.clientY; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, p => drag.delete(p.pointerId));
  return api;
}
