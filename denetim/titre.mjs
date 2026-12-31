/* titreme taraması: viyadüklerin ve kolların altından/üstünden geçen her şeritte fizik adımlarıyla sürüş; sıçrama, darbe ve yanlış kata atlama kaydı */
import { ac, wait } from './ortak.mjs';
const { p, son } = await ac({ sure: 118, w: 640, h: 400, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const out = await p.evaluate(async () => { const g = __game, N = await import('/js/network.js'), U = await import('/js/utils.js'), out = [], q = {};
  const T = N.boulevard.road, [K, Y, B] = ['Körfez Otoyolu', 'Yenişehir Girişi', 'Gölcük – Yenişehir Yolu'].map(n => N.roads.find(r => r.name === n));
  const node = K.query(1699, 779, -1, {}).s, yol = [];
  for (const v of N.viaducts) for (const lat of [8.8, 9.95, 11.55, 13.15, 14.5]) for (const dir of [1, -1]) yol.push({ ad: `bulvar alt v${Math.round(v.s)} lat${lat * dir}`, R: T, a: v.s - dir * 135, b: v.s + dir * 135, lat: lat * dir, dir });
  for (const v of N.viaducts) for (const lat of [1.8, 5.2]) for (const dir of [1, -1]) yol.push({ ad: `viyadük üstü v${Math.round(v.s)} lat${lat * dir}`, R: T, a: v.s - dir * 150, b: v.s + dir * 150, lat: lat * dir, dir });
  for (const lat of [2.9, 6.5, 9.2]) for (const dir of [1, -1]) { yol.push({ ad: `körfez lat${lat * dir}`, R: K, a: node - dir * 370, b: node + dir * 370, lat: lat * dir, dir }); yol.push({ ad: `yenibağ lat${lat * dir}`, R: Y, a: dir > 0 ? Y.length - 420 : Y.length - 20, b: dir > 0 ? Y.length - 20 : Y.length - 420, lat: lat * dir, dir }); yol.push({ ad: `batıyol lat${lat * dir}`, R: B, a: dir > 0 ? B.length - 380 : B.length - 20, b: dir > 0 ? B.length - 20 : B.length - 380, lat: lat * dir, dir }); }
  const car = g.car;
  for (const Z of yol) { car.reset(Z.a, Z.R, Z.dir, Z.lat); const V = 30; let t = 0, ys = [], kotu = [], via0 = car.q.via || 0, name0 = car.q.road.name, son = 0;
    while (t < 30) { const own = Z.R.query(car.x, car.z, -1, q); if (Z.dir * (own.s - Z.b) > 0) break;
      const i = Z.R.idx(own.s + Z.dir * 18), tx = Z.R.px[i] - Z.R.tz[i] * Z.lat - car.x, tz = Z.R.pz[i] + Z.R.tx[i] * Z.lat - car.z, err = U.wrapPi(Math.atan2(-tx, -tz) - car.yaw);
      car.step(1 / 120, { up: car.speed < V ? .6 : 0, down: car.speed > V + 2 ? .3 : 0, steer: Math.max(-1, Math.min(1, err * 3.4 - car.yawRate * .12)), hb: 0 }); t += 1 / 120;
      ys.push(car.y); const n = ys.length, acc = n > 2 ? Math.abs(ys[n - 1] - 2 * ys[n - 2] + ys[n - 3]) : 0, via = car.q.via || 0, th = car.thump || 0, lost = Math.abs(own.lat - Z.lat);
      if (t > .3 && (acc > .012 || th > .12 || lost > 2.5 || via !== via0 && Z.ad.indexOf('üstü') < 0) && t - son > .6) { kotu.push(`s${Math.round(own.s)}${acc > .012 ? ' sıçrama' + acc.toFixed(3) : ''}${th > .12 ? ' darbe' + th.toFixed(2) : ''}${lost > 2.5 ? ' şeritten ' + lost.toFixed(1) : ''}${via !== via0 ? ` kat ${via0}>${via} ${car.q.road.name}` : ''} y${car.y.toFixed(1)}`); son = t; } via0 = via; car.thump = 0; }
    if (kotu.length) out.push(Z.ad + ': ' + kotu.slice(0, 4).join(' | ')); }
  out.unshift(yol.length + ' sürüş, sorunlu ' + out.length); return out; });
console.log(out.join('\n'));
await son(0);
