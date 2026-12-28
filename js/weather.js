/* Hava ve saat denetimi: hedefleri yumuşakça izler, atmosferi bir kez hesaplayıp ışık, yol, lamba, araç ışığı, yağmur, ses ve bloom'a dağıtır. */
import { damp, max, min, mod, smooth } from './utils.js';
import { reactive } from './scene.js';
import { atmosphere } from './atmosphere.js';
import { inTunnel } from './tunnel.js';

export function createWeather({ env, post, road, lamps, carLights, carView, rainFx, audio }) {
  const w = { hold: false, lamp: 'auto', hour: 17.5, rain: 0, wet: 0, sky: null }, goal = { hour: 17.5, rain: 0 }; let auto = false, stale = true, wait = 0, laps = 0, sweep = 0;
  const amb = reactive.unlit;
  function apply() { const o = w.sky = atmosphere(w.hour, w.rain, w.wet); env.apply(o); road.wet = w.wet; post.mood(smooth(.35, 1, o.dark), w.rain, w.wet);
    for (const [m, c] of amb) m.color.copy(c).multiplyScalar(min(o.amb, 1)); for (const m of reactive.decals) m.opacity = (m.userData.o ??= m.opacity) * (1 - .86 * w.wet);
    for (const [m, e] of reactive.reflectors) m.emissiveIntensity = e * min(o.amb, 1) + (carView.lights ? .75 * o.dark : 0); }
  return Object.assign(w, {
    /** Far düğmesi: otomatikten önce karşıt duruma, sonra diğerine, sonra yeniden otomatiğe geçer. */
    nextLamp() { const lit = carView.lights; w.lamp = w.lamp === 'auto' || lit !== auto ? lit ? 'off' : 'on' : 'auto'; carView.lights = w.lamp === 'auto' ? auto : w.lamp === 'on'; stale = true; return w.lamp; },
    /** Geçiş süreli hedef; now ise hemen uygulanır (açılış ve test). */
    set(hour, rain, now = false) { goal.hour = mod(hour, 24); goal.rain = +rain; sweep = 0; if (now) { w.hour = goal.hour; w.rain = w.wet = goal.rain; apply(); env.clouds.bake(); env.refresh(); stale = false; } },
    /** Sürgü: ışık parmağı neredeyse anında izler. */
    drag(hour) { goal.hour = mod(hour, 24); sweep = 1; },
    update(car, camera, dt, live, showCar) {
      const gap = mod(goal.hour - w.hour + 12, 24) - 12, moving = Math.abs(gap) > .0008 || Math.abs(goal.rain - w.rain) > .0005 || Math.abs(goal.rain - w.wet) > .0005;
      if (moving) { w.hour = Math.abs(gap) <= .0008 ? goal.hour : mod(w.hour + gap * (1 - Math.exp(-dt * (sweep ? 14 : 2.6))), 24); w.rain = Math.abs(goal.rain - w.rain) < .003 ? goal.rain : damp(w.rain, goal.rain, 1.1, dt); w.wet = goal.rain > w.wet ? min(1, w.wet + dt / 5) : max(goal.rain, w.wet - dt / 16); stale = true; }          // yol 5 sn'de ıslanır, 16 sn'de kurur
      const dark = max(w.sky.dark, w.sky.gold * .42), want = dark > (auto ? .34 : .39); if (!w.hold || w.lamp !== 'auto') { auto = want; const lit = w.lamp === 'auto' ? want : w.lamp === 'on'; if (lit !== carView.lights) { carView.lights = lit; stale = true; } }                                       // farlar kararınca kendiliğinden yanar; L ile elle seçilince (lamp: on, off) öyle kalır; park hâlinde (hold) olduğu gibi kalır
      const fresh = env.clouds.update(dt, moving); if (fresh && ++laps >= (moving ? 1 : 6)) { laps = 0; stale = true; }                       // bulutlar yürüdükçe ortam yansıması da tazelenir
      apply(); if (stale && ++wait >= 4) { wait = 0; env.refresh(); if (!moving) stale = false; }
      lamps.update(camera, w.sky.lamp); carLights.update(car, dt, max(w.sky.dark, w.sky.gold * .50), w.rain, w.wet, rainFx, showCar); const under = inTunnel(camera.position); rainFx.update(car, camera, dt, under ? 0 : w.rain, under ? 0 : w.wet, live); audio.rain = under ? w.rain * .25 : w.rain; audio.wet = w.wet;
    } });
}
