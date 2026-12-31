import { ac, wait } from './ortak.mjs';
const { p, son } = await ac({ sure: 118, w: 640, h: 400, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const out = await p.evaluate(async () => { const g = __game, N = await import('/js/network.js'), U = await import('/js/utils.js'), out = [], q = {};
  const T = N.boulevard.road, car = g.car, v = N.viaducts[1], toe = v.s + v.half;
  /* viyadük ucunun iki yanında iz */
  for (const [lat, dir] of [[6.5, -1], [-6.5, -1], [6.5, 1], [-6.5, 1], [7.6, -1], [8.3, -1], [8.3, 1]]) { car.reset(toe - dir * 45, T, dir, lat); let t = 0, iz = [], s0 = -1, prev = car.y, maxJ = 0;
    while (t < 6) { const own = T.query(car.x, car.z, -1, q); if (dir * (own.s - (toe + dir * 45)) > 0) break; const i = T.idx(own.s + dir * 18), tx = T.px[i] - T.tz[i] * lat - car.x, tz = T.pz[i] + T.tx[i] * lat - car.z, err = U.wrapPi(Math.atan2(-tx, -tz) - car.yaw);
      car.step(1 / 120, { up: car.speed < 25 ? .6 : 0, down: 0, steer: Math.max(-1, Math.min(1, err * 3.4 - car.yawRate * .12)), hb: 0 }); t += 1 / 120; const d = own.s - v.s;
      if (Math.abs(own.s - s0) > 6) { iz.push(`d${d.toFixed(0)}:lat${own.lat.toFixed(1)},y${car.y.toFixed(2)},v${car.speed.toFixed(0)}${car.q.via ? ',üst' : ''}${car.thump > .12 ? ',darbe' : ''}`); s0 = own.s; } car.thump = 0; }
    out.push(`uç lat${lat} yön${dir}: ${iz.join(' ')}`); }
  /* döner kavşakta adanın çevresinde tur: viyadüğün altından iki kez geçer */
  for (const vi of N.viaducts) for (const R of [10.5, 13, 17]) { const i = T.idx(vi.s), cx = T.px[i], cz = T.pz[i]; car.reset(vi.s - 30, T, 1, R); let t = 0, ys = [], kotu = [], via0 = 0, son = 0;
    while (t < 14) { const a = Math.atan2(car.z - cz, car.x - cx), r = Math.hypot(car.x - cx, car.z - cz), an = a - 12 / R, tx = cx + Math.cos(an) * R - car.x, tz = cz + Math.sin(an) * R - car.z, err = U.wrapPi(Math.atan2(-tx, -tz) - car.yaw);
      car.step(1 / 120, { up: car.speed < 9 ? .5 : 0, down: car.speed > 11 ? .3 : 0, steer: Math.max(-1, Math.min(1, err * 2.5 - car.yawRate * .1)), hb: 0 }); t += 1 / 120; ys.push(car.y); const n = ys.length, acc = n > 2 ? Math.abs(ys[n - 1] - 2 * ys[n - 2] + ys[n - 3]) : 0, via = car.q.via || 0;
      if (t > 3 && (acc > .008 || car.thump > .12 || via !== via0) && t - son > .5) { kotu.push(`t${t.toFixed(1)} d${(T.query(car.x, car.z, -1, q).s - vi.s).toFixed(0)} lat${q.lat.toFixed(1)} r${r.toFixed(0)}${acc > .008 ? ' sıçrama' + acc.toFixed(3) : ''}${car.thump > .12 ? ' darbe' + car.thump.toFixed(2) : ''}${via !== via0 ? ' kat' + via : ''}`); son = t; } via0 = via; car.thump = 0; }
    out.push(`kavşak v${Math.round(vi.s)} R${R}: ${kotu.slice(0, 5).join(' | ') || 'temiz'}`); }
  return out; });
console.log(out.join('\n'));
await son(0);
