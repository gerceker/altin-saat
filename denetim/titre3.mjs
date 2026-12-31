import { ac, wait } from './ortak.mjs';
const { p, son } = await ac({ sure: 118, w: 640, h: 400, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const out = await p.evaluate(async () => { const g = __game, N = await import('/js/network.js'), U = await import('/js/utils.js'), out = [], q = {};
  const B = N.roads.find(r => r.name === 'Gölcük – Yenişehir Yolu'), car = g.car;
  for (const [lat, V] of [[-6.5, 30], [6.5, 30]]) { car.reset(B.length - 20, B, -1, lat); let t = 0, iz = [], last = 0;
    while (t < 20) { const own = B.query(car.x, car.z, -1, q); if (own.s < 5440) break; const i = B.idx(own.s - 18), tx = B.px[i] - B.tz[i] * lat - car.x, tz = B.pz[i] + B.tx[i] * lat - car.z, err = U.wrapPi(Math.atan2(-tx, -tz) - car.yaw);
      car.step(1 / 120, { up: car.speed < V ? .6 : 0, down: car.speed > V + 2 ? .3 : 0, steer: Math.max(-1, Math.min(1, err * 3.4 - car.yawRate * .12)), hb: 0 }); t += 1 / 120;
      if (own.s < 5540 && t - last > .15) { iz.push(`s${own.s.toFixed(0)} l${own.lat.toFixed(1)} y${car.y.toFixed(2)} v${car.speed.toFixed(0)}${car.q.via ? ' ÜST' : ''}${car.thump > .1 ? ' D' + car.thump.toFixed(2) : ''}`); last = t; car.thump = 0; } if (iz.length > 30) break; }
    out.push(`V${V}: ${iz.join(' | ')}`); }
  return out; });
console.log(out.join('\n'));
await son(0);
