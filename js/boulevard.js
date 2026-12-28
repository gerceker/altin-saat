/* Yenişehir bulvarının donatısı: ağaçlı orta refüj, döner kavşak adaları, refüj ortasında çift kollu LED direkler ve okul önü yaya geçidi.
   Yolun genişlemesi ve kavşakların yeri network.js'te; asfalt çizgileri roadside.js'te. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, max, min, atan2 } from './utils.js';
import { boulevard, viaducts, net } from './network.js';
import { obstacle } from './obstacles.js';
import { scatter } from './scenery.js';
import { weather } from './textures.js';
import { rgb, disc, drum } from './modern.js';
import { schoolZones } from './yenisehir.js';
import { BOULEVARD, WX, WZ } from './plan.js';

const STONE = rgb('#d8d4c8'), SOIL = rgb('#5f8a3c'), PAINT = rgb('#d8d6cc'), YELLOW = rgb('#e2b21c'), BLACK = rgb('#1c1d20'), METAL = rgb('#aab0b6');

export function buildBoulevard(C, extraLamps, G) {
  const { B } = C, T = boulevard.road, W = boulevard.median, poles = [], up = .18;
  B.at(0, 0, 0, 0);
  const P = (i, lat, h) => [T.px[i] - T.tz[i] * lat, T.py[i] + h, T.pz[i] + T.tx[i] * lat];
  const quad = (key, p, c) => B.quad(key, p, p.map(v => [v[0], -v[2]]), c);

  /* --- Kaldırımın gerisinde, arsalara ya da sokağa kadar kalan boş şerit: çim ve bank (ağaçlar kaldırım ceplerinde, sokak.js) --- */
  { const step = Math.max(1, Math.round(6 / T.ds)), Q = {};
    const taken = (x, z) => C.lots.some(L => { const dx = x - L.x, dz = z - L.z, c = L.f.c, s = L.f.s; return abs(c * dx - s * dz) < L.w / 2 + .3 && abs(s * dx + c * dz) < L.d / 2 + .3; })
      || (net.query(x, z, -1, Q), Q.road !== T && abs(Q.lat) < Q.road.offR[Q.i] + 3.6);
    for (const sd of [-1, 1]) for (let i = boulevard.i0, k = 0; i + step <= boulevard.i1; i += step, k++) { const j = i + step, m = i + (step >> 1), l0 = T.offR[m] + 3.5;
      if (T.cross[m] < 8) continue;
      const reach = a => { let l = l0; while (l < l0 + 18) { const p = P(a, sd * (l + 1), 0); if (taken(p[0], p[2])) break; l += 1; } return l; };
      const ei = reach(i), ej = reach(j); if (min(ei, ej) - l0 < 1) continue;
      const at = (a, lat) => [T.px[a] - T.tz[a] * sd * lat, G + .045, T.pz[a] + T.tx[a] * sd * lat], q = [at(i, l0), at(i, ei), at(j, ej), at(j, l0)];
      quad('lawn', sd > 0 ? q : q.reverse(), SOIL);
      const room = min(ei, reach(m), ej) - l0; if (room < 2.6) continue;
      if (room > 4.5 && k % 5 === 2) { const u = at(j, l0 + 1.5); C.benches.push({ x: u[0], y: G + .06, z: u[2], r: T.yaw[j] + sd * PI / 2, s: 1 }); } } }

  /* --- Orta refüj: kavşak ve döner kavşaklarda açılır --- */
  const spans = s => viaducts.some(v => abs(s - v.s) < v.half + 19) || BOULEVARD.foot.some(([x, y]) => abs(s - T.query(WX(x), WZ(y), -1, {}).s) < 3);
  const solid = i => T.boulevard[i] && T.cross[i] > 7 && !spans(i * T.ds) && !boulevard.rounds.some(r => abs(i * T.ds - r.s) < boulevard.R + 9);
  for (let a = boulevard.i0; a <= boulevard.i1; a++) { if (!solid(a)) continue; let b = a; while (b < boulevard.i1 && solid(b + 1)) b++;
    if ((b - a) * T.ds >= 9) {
      for (let i = a; i < b; i++) {
        quad('solid', [P(i, W, -.02), P(i + 1, W, -.02), P(i + 1, W, up), P(i, W, up)], STONE); quad('solid', [P(i + 1, -W, -.02), P(i, -W, -.02), P(i, -W, up), P(i + 1, -W, up)], STONE);
        for (const s of [-1, 1]) { const o = s * W, n = s * (W - .2); quad('solid', [P(i, min(o, n), up), P(i, max(o, n), up), P(i + 1, max(o, n), up), P(i + 1, min(o, n), up)], STONE); }
        quad('lawn', [P(i, .2 - W, up - .015), P(i, W - .2, up - .015), P(i + 1, W - .2, up - .015), P(i + 1, .2 - W, up - .015)], SOIL); }
      for (const [i, s] of [[a, -1], [b, 1]]) { quad('solid', s < 0 ? [P(i, -W, -.02), P(i, W, -.02), P(i, W, up), P(i, -W, up)] : [P(i, W, -.02), P(i, -W, -.02), P(i, -W, up), P(i, W, up)], YELLOW); }
      for (let i = a; i < b; i += 2) { const j = min(i + 2, b), x = (T.px[i] + T.px[j]) / 2, z = (T.pz[i] + T.pz[j]) / 2; obstacle(x, z, W, (j - i) * T.ds / 2, T.yaw[i], T.py[i] - .5, 1.1); }
      /* çalılar, küçük ağaçlar, direkler */
      for (let i = a + 2, k = 0; i < b - 1; i += 2, k++) { const p = P(i, 0, up + .18); if (k % 7 === 3) C.trees.push({ x: p[0], y: p[1] - .2, z: p[2], s: .5 }); else if (k % 7 !== 0) C.hedges.push({ x: p[0], y: p[1] - .18, z: p[2], r: atan2(T.tx[i], T.tz[i]), s: 1, red: k % 9 >= 6 }); }
      for (let i = a + 4; i < b - 3; i += Math.round(30 / T.ds)) poles.push({ x: T.px[i], y: T.py[i] + up, z: T.pz[i], r: T.yaw[i], s: 1, road: T.py[i] });
    }
    a = b; }

  /* --- Döner kavşak adaları --- */
  for (const r of boulevard.rounds) { const R = boulevard.island, { x, y, z } = r;
    B.at(0, 0, 0, 0); drum(B, 'solid', x, z, R, y - .05, .33, STONE, 36); disc(B, 'lawn', x, z, 0, R - .45, y + .29, SOIL, 36);
    for (let k = 0; k < 40; k++) disc(B, 'solid', x, z, R - .45, R, y + .285, k & 1 ? YELLOW : BLACK, 2, k / 40 * 2 * PI, (k + 1) / 40 * 2 * PI);
    disc(B, 'paint', x, z, R + .7, R + .86, y + .012, PAINT, 40);
    for (let k = 0; k < 22; k++) disc(B, 'paint', x, z, 14, 14.16, y + .012, PAINT, 3, k / 22 * 2 * PI, (k + .55) / 22 * 2 * PI);
    for (let k = 0; k < 17; k++) { const a = k / 17 * 2 * PI; C.hedges.push({ x: x + cos(a) * 5.2, y: y + .42, z: z + sin(a) * 5.2, r: -a, s: 1.05, red: k % 3 === 0 }); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI; B.box('glow', x + cos(a) * 3.2, y + .36, z + sin(a) * 3.2, .3, .14, .3, [1, .9, .66]); }
    for (let k = 0; k < 4; k++) obstacle(x, z, 6.85, 3.1, k * PI / 4, y - .5, 1.4); }

  /* --- Refüj direkleri: iki yana kol, düz LED armatür --- */
  const steel = weather(new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: .4, metalness: .7 }), { amp: .18 });
  const parts = [new THREE.CylinderGeometry(.09, .16, 9, 12).translate(0, 4.5, 0), new THREE.BoxGeometry(5, .09, .12).translate(0, 8.95, 0), ...[-1, 1].map(s => new THREE.BoxGeometry(.85, .11, .36).translate(s * 2.6, 8.93, 0))];
  if (poles.length) scatter(mergeGeometries(parts), steel, poles, { cell: 420, far: 900 });
  for (const p of poles) { B.at(p.x, p.y, p.z, p.r); for (const s of [-1, 1]) B.box('glow', s * 2.6, 8.86, 0, .74, .03, .28, [1, .93, .82]); obstacle(p.x, p.z, .2, .2, 0, p.road, 8);
    for (const s of [-1, 1]) { const x = p.x + cos(p.r) * s * 2.7, z = p.z - sin(p.r) * s * 2.7; extraLamps.push({ x, y: p.y + 8.82, z, power: .8, white: 1, reach: 11, floor: () => p.road + .01 }); } }

  /* --- Okul önü: yaya geçidi ve iki yanında kasis --- */
  B.at(0, 0, 0, 0);
  for (const zone of schoolZones) { const q = net.query(zone.x, zone.z, -1, {}), R = q.road; if (R.style !== 'city' || abs(q.lat) > 16) continue;
    const at = (s, lat, h) => { const i = R.idx(s); return [R.px[i] - R.tz[i] * lat + R.tx[i] * (s - i * R.ds), R.py[i] + h, R.pz[i] + R.tx[i] * lat + R.tz[i] * (s - i * R.ds)]; };
    const strip = (s0, s1, l0, l1, c, h = .013) => quad('paint', [at(s0, l0, h), at(s0, l1, h), at(s1, l1, h), at(s1, l0, h)], c);
    for (let lat = -4.5; lat < 4.4; lat += 1) strip(q.s - 2, q.s + 2, lat, lat + .5, PAINT);
    for (const s of [q.s - 9, q.s + 9]) for (let k = 0, lat = -5; lat < 4.9; lat += .625, k++) strip(s - .35, s + .35, lat, lat + .625, k & 1 ? BLACK : YELLOW, .03);
    zone.road = R; zone.s = q.s; }
}
