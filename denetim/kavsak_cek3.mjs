/* düzeltme sonrası: kuşbakışı, ağızlar, batı ucu; sonra her kol yoldan yola sürülür (ağızda bariyere çarpma var mı) */
import { ac, wait } from './ortak.mjs';
const { p, son } = await ac({ sure: 115, w: 1600, h: 900, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(400);
await p.evaluate(async () => { const g = __game; document.getElementById('sky').style.display = 'none'; window.N = await import('/js/network.js');
  const u = g.rig.update.bind(g.rig); g.rig.update = (...a) => { u(...a); const c = window.__cam; if (c) { g.camera.fov = c.fov; g.camera.far = 6000; g.camera.updateProjectionMatrix(); g.camera.position.set(...c.pos); g.camera.lookAt(...c.at); g.camera.updateMatrixWorld(); if (c.sis === 0) g.scene.fog.density = 0; } };
  g.weather.set(13, 0, true); });
const kare = async (ad, cam, ms = 1700) => { await p.evaluate(c => { const g = __game, at = { x: c.at[0], z: c.at[2] }; document.getElementById('hud').style.display = 'none'; window.__cam = c; g.view.k = 1.6; g.primeTerrain(at); g.primeScenery(at); g.primeTowns(at); }, cam); await wait(ms); await p.screenshot({ path: 'gez/' + ad + '.jpg', type: 'jpeg', quality: 88 }); console.log(ad); };
/* kol boyunca bir noktaya geriden ve yukarıdan bakan kamera */
const bak = (n, f, back, up) => p.evaluate(([n, f, back, up]) => { const D = N.decks[n], i = D.idx(D.length * f); return { pos: [D.px[i] - D.tx[i] * back, D.py[i] + up, D.pz[i] - D.tz[i] * back], at: [D.px[i] + D.tx[i] * 10, D.py[i], D.pz[i] + D.tz[i] * 10], fov: 55 }; }, [n, f, back, up]);
await kare('k3_tepe', { pos: [1699, 640, 815], at: [1699, 10, 775], fov: 52, sis: 0 }, 2600);
await kare('k3_egik', { pos: [1890, 115, 1010], at: [1670, 14, 770], fov: 52 });
await kare('k3_agiz', await bak(3, .14, 45, 42));
await kare('k3_agiz2', await bak(1, .9, 45, 42));
await kare('k3_batiuc', { pos: [1300, 55, 778], at: [1500, 8, 776], fov: 55 });
await kare('k3_batiuc_ust', { pos: [1440, 190, 795], at: [1440, 8, 775], fov: 50 });
await kare('k3_bas', await bak(0, .1, 14, 5));
await p.evaluate(() => { window.__cam = null; document.getElementById('hud').style.display = ''; });
const sonuc = await p.evaluate(async () => { const g = __game, P = await import('/js/physics.js'), out = [], q = {};
  for (const [n, D] of N.decks.entries()) { const car = g.car, A = D.hosts[0], B = D.hosts[1];
    /* başlangıç: kolun ağzından 70 m önce, ev sahibi yolun aynı şeridinde */
    const a0 = A.query(D.px[0], D.pz[0], -1, {}), wa = Math.sign(A.tx[a0.i] * D.tx[0] + A.tz[a0.i] * D.tz[0]);
    car.reset(a0.s - wa * 70, A, wa, a0.lat); let t = 0, onDeck = false, hit = [], prevY = car.y, jump = 0, past = 0, last = null, v0 = null;
    while (t < 45) { const own = D.query(car.x, car.z, -1, q); if (!onDeck && own.s > 2 && own.s < 60) onDeck = true; const done = onDeck && own.s > D.length - 3; let inp;
      if (!done) inp = P.autopilot(car, D); else { const b = B.query(car.x, car.z, -1, {}), wb = Math.sign(car.vx * B.tx[b.i] + car.vz * B.tz[b.i]) || 1; inp = P.autopilot(car, B, wb); past += car.speed / 120; if (past > 90) break; }
      car.step(1 / 120, inp); t += 1 / 120; const dy = Math.abs(car.y - prevY); if (dy > jump) jump = dy; prevY = car.y; if ((car.thump || 0) > .15 && (!last || t - last > .5)) { hit.push(`${Math.round(own.s)}m:${car.thump.toFixed(2)}`); last = t; } car.thump = 0; }
    out.push(`kol ${n}: kola girdi ${onDeck}, sonu geçti ${past.toFixed(0)} m, ${t.toFixed(0)} sn, adım sıçraması ${jump.toFixed(2)}, darbeler ${hit.join(' ') || 'yok'}, hız ${(car.speed * 3.6).toFixed(0)}`); }
  return out; });
console.log(sonuc.join('\n'));
await son(0);
