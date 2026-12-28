/* Hacıyatmaz Balıkçı Barınağı: beton rıhtım, iki taş mendirek, ahşap iskele, tekneler, balık hali, ağ sehpaları ve fener.
   Koordinat: a = kıyı çizgisinden denize doğru (m), z = dünya z'si. Hepsi tek seferde kurulur ve hep sahnededir. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, hypot, floor, rng } from './utils.js';
import { rgb, mul } from './batch.js';
import { HouseBatch, geometry, materials, signMaterial, face, ball, pane } from './facadekit.js';
import { signAtlas } from './signkit.js';
import { HARBOR } from './land.js';
import { obstacle, decks } from './obstacles.js';
import { scene } from './scene.js';
import { roads } from './network.js';
import { getGroundHeight } from './terrain.js';
import { chunked } from './chunks.js';
import { DETAIL_LAYER } from './reflections.js';

const Y = HARBOR.y, FRONT = 16;                                          // rıhtım yüksekliği; rıhtım yüzünün kıyı çizgisinden denize çıkıntısı (m)

export function buildFishport(textures) {
  const r = rng(6161), B = new HouseBatch(120), signs = signAtlas(4), { x: X0, z0, z1 } = HARBOR, zm = (z0 + z1) / 2;
  const X = a => X0 - a, WHITE = rgb('#eeeae0'), CONC = rgb('#a9a59a'), STONE = rgb('#8d877b'), WOOD = rgb('#7b5a3a'), DARK = rgb('#4a3524'), IRON = rgb('#3c4044');
  B.at(0, 0, 0);
  const quad = (key, p, col, uv) => B.quad(key, p, uv || p.map(v => [v[0] + v[2] * .37, v[1]]), col);
  const flat = (key, x0, x1, za, zb, y, col) => quad(key, [[x0, y, zb], [x1, y, zb], [x1, y, za], [x0, y, za]], col, [[x0, zb], [x1, zb], [x1, za], [x0, za]]);
  /** Eksenlere oturan kutu (dünya koordinatı). */
  const box = (key, x0, x1, y0, y1, za, zb, col) => { const F = face(B.at(0, 0, 0), x0, zb, 1, 0); F.box(key, 0, x1 - x0, y0, y1, -(zb - za), 0, col, ''); };
  const post = (x, z, y0, y1, rad, col, key = 'frame', seg = 8) => B.cyl(key, x, y0, z, rad, rad, y1 - y0, col, seg);

  /* --- Rıhtım: beton döşeme, denize bakan duvar, kenar taşı, babalar ve usturmaça lastikleri --- */
  const front = X(FRONT), back = X(-24);
  for (let x = front; x < back - .1; x += (back - front) / 8) for (let z = z0; z < z1 - .1; z += (z1 - z0) / 20) flat('paver', x, x + (back - front) / 8, z, z + (z1 - z0) / 20, Y - .05 - (x > X(-20) ? .01 : 0), mul(CONC, .9 + r() * .16));
  const skirt = (ax, az, bx, bz) => quad('wall', [[ax, -3.5, az], [bx, -3.5, bz], [bx, Y - .05, bz], [ax, Y - .05, az]], mul(CONC, .82), [[0, 0], [hypot(bx - ax, bz - az), 0], [hypot(bx - ax, bz - az), 5], [0, 5]]);
  skirt(front, z0, front, z1); skirt(back, z0, front, z0); skirt(front, z1, back, z1);
  box('trim', front - .15, front + .55, Y - .3, Y + .06, z0, z1, rgb('#c9c4b4'));
  for (let z = z0 + 5; z < z1 - 3; z += 11) { post(front + 1.0, z, Y - .05, Y + .38, .14, IRON, 'iron'); post(front + 1.0, z, Y + .38, Y + .5, .22, IRON, 'iron');
    B.cyl('iron', front - .12, Y - 1.25, z + 4, .42, .42, .28, rgb('#1d1e20'), 12); }
  decks.push({ x0: front - .2, x1: back, z0, z1, y: Y });

  /* --- Yoldan rıhtıma giriş --- */
  { const za = zm - 2.5, zb = zm + 6, x0 = back, road = roads.find(o => o.name === 'Balıkçı Limanı Yolu'), x1 = x0 + max(0, abs(road.query(x0, (za + zb) / 2, -1, {}).lat) - 4.1), N = max(1, Math.ceil((x1 - x0) / 2));
    const end = road.query(x1, (za + zb) / 2, -1, {}).y, hs = Array.from({ length: N + 1 }, (_, i) => { if (!i) return Y - .05; if (i === N) return end - .01; const x = x0 + (x1 - x0) * i / N; return max(Y - .05, ...[za, (za + zb) / 2, zb].map(z => getGroundHeight(x, z, 9) + .05)); });
    for (let i = 0; i < N; i++) { const a = x0 + (x1 - x0) * i / N, b = x0 + (x1 - x0) * (i + 1) / N, ya = hs[i], yb = hs[i + 1];
      quad('paver', [[a, ya, zb], [b, yb, zb], [b, yb, za], [a, ya, za]], mul(CONC, .78 + r() * .08), [[a, zb], [b, zb], [b, za], [a, za]]); decks.push({ x0: a, x1: b, z0: za, z1: zb, y: max(ya, yb) }); }
    for (const z of [za, zb]) for (let x = x0 + 2; x < x1 - 2; x += 4) { post(x, z, Y - .4, Y + .55, .09, WHITE, 'trim'); post(x, z, Y + .55, Y + .7, .1, rgb('#c2332b'), 'trim'); } }

  /* --- Mendirekler: taş yığını, üstünde yürüme yolu --- */
  const rocks = [], rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const mole = pts => { for (let k = 0; k + 1 < pts.length; k++) { const [a, za] = pts[k], [b, zb] = pts[k + 1], ax = X(a), bx = X(b), len = hypot(bx - ax, zb - za), tx = (bx - ax) / len, tz = (zb - za) / len, nx = -tz, nz = tx;
      for (let d = 0; d < len; d += .9) for (let n = 0; n < 7; n++) { const side = (n < 4 ? 1 : -1) * (1.6 + (n % 4) * .85 + r() * .5), s = .7 + r() * .75, high = 1.35 - (abs(side) - 1.6) * .75 + (r() - .5) * .35;
        rocks.push({ x: ax + tx * d + nx * side, y: high - s * .5, z: za + tz * d + nz * side, s: [s, s * (.7 + r() * .3), s * (.8 + r() * .4)], r: [r() * 3, r() * 6, r() * 3], c: .72 + r() * .42 }); }
      const N = Math.ceil(len / 4); for (let e = 0; e < N; e++) { const p = (d, w) => [ax + tx * d + nx * w, 1.75, za + tz * d + nz * w], d0 = e * len / N, d1 = (e + 1) * len / N;
        const q = [p(d0, 1.7), p(d1, 1.7), p(d1, -1.7), p(d0, -1.7)]; quad('paver', q, mul(CONC, .86 + r() * .18), [[d0, 0], [d1, 0], [d1, 3.4], [d0, 3.4]]);
        for (const w of [1.7, -1.7]) { const a0 = p(d0, w), a1 = p(d1, w); quad('wall', [[a0[0], -1, a0[2]], [a1[0], -1, a1[2]], a1, a0], mul(CONC, .7)); quad('wall', [a0, a1, [a1[0], -1, a1[2]], [a0[0], -1, a0[2]]], mul(CONC, .7)); }
        const mid = p((d0 + d1) / 2, 0); decks.push({ x0: mid[0] - 2, x1: mid[0] + 2, z0: mid[2] - 2.2, z1: mid[2] + 2.2, y: 1.75 }); } } };
  const north = [[FRONT, z0 + 4], [FRONT + 42, z0 + 6], [FRONT + 66, z0 + 32], [FRONT + 68, z0 + 60]], south = [[FRONT, z1 - 4], [FRONT + 40, z1 - 8], [FRONT + 56, z1 - 30]];
  mole(north); mole(south);
  { const im = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x8d877b, roughness: .95, flatShading: true }), rocks.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), col = new THREE.Color();
    rocks.forEach((t, i) => { im.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, t.y, t.z), Q.setFromEuler(E.set(...t.r)), new THREE.Vector3(...t.s))); im.setColorAt(i, col.setScalar(t.c)); });
    im.name = 'mendirek'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); }
  /* fenerler: kuzey mendireğinin ucunda kırmızı-beyaz, güneyde yeşil-beyaz */
  const light = ([a, z], col) => { const x = X(a); post(x, z, 0, 2.1, 2.2, CONC, 'trim', 14); for (let k = 0; k < 6; k++) { const y = 2.1 + k * 1.05, rad = 1.05 - k * .09; B.cyl('trim', x, y, z, rad, rad - .09, 1.05, k & 1 ? WHITE : col, 16); }
    B.cyl('iron', x, 8.4, z, .95, .95, .14, IRON, 16); for (let k = 0; k < 10; k++) { const t = k / 10 * 2 * PI; post(x + cos(t) * .86, z + sin(t) * .86, 8.54, 9.2, .025, IRON, 'iron', 5); } B.cyl('iron', x, 9.18, z, .9, .9, .05, IRON, 16);
    B.cyl('lamp', x, 8.54, z, .45, .45, .85, rgb('#ffe6a8'), 12); B.cyl('frame', x, 9.39, z, .7, .05, .7, col, 14); post(x, z, 10.05, 10.5, .03, IRON, 'iron', 5); obstacle(x, z, 1.4, 1.4, 0, 0, 10); };
  light(north.at(-1), rgb('#b8281e')); light(south.at(-1), rgb('#1f7a4a'));

  /* --- Ahşap iskele --- */
  { const za = zm - 1.8, zb = zm + 1.8, x1 = front, x0 = X(FRONT + 34);
    for (let x = x0; x < x1 - .05; x += .42) flat('frame', x, min(x1, x + .38), za, zb, Y - .02, mul(WOOD, .8 + r() * .42));
    for (const z of [za, zb]) box('frame', x0, x1, Y - .28, Y - .06, z - .12, z + .12, DARK);
    for (let x = x0 + .3; x < x1; x += 4.2) for (const z of [za - .05, zb + .05]) { post(x, z, -3, Y + .35, .16, DARK); post(x, z, Y + .35, Y + .42, .19, rgb('#d9d4c4')); }
    decks.push({ x0, x1: x1 + .3, z0: za - .2, z1: zb + .2, y: Y }); }

  /* --- Tekneler --- */
  const boat = (x, z, yaw, len, hull, trim) => {
    const beam = len * .17, c = cos(yaw), s = sin(yaw), P = (u, y, v) => [x + c * u + s * v, y, z - s * u + c * v];            // u: baş yönü
    const N = 9, st = Array.from({ length: N }, (_, i) => { const t = i / (N - 1), u = (t - .5) * len, w = beam * (t > .55 ? max(.02, 1 - ((t - .55) / .45) ** 2) : .8 + .2 * min(1, t / .3)), top = .85 + .45 * max(0, t - .6) ** 2 * 3 + .12 * max(0, .2 - t) * 3; return { u, w, top, keel: -.35 + .5 * max(0, t - .8) * 3 }; });
    for (let i = 0; i + 1 < N; i++) { const a = st[i], b = st[i + 1];
      for (const side of [1, -1]) { const ring = p => [P(p.u, p.keel, 0), P(p.u, p.keel + .18, side * p.w * .7), P(p.u, .34, side * p.w * .96), P(p.u, p.top - .2, side * p.w), P(p.u, p.top, side * p.w)], A = ring(a), C = ring(b), cols = [mul(hull, .45), mul(hull, .55), hull, trim];
        for (let k = 0; k < 4; k++) { const q = side > 0 ? [A[k], C[k], C[k + 1], A[k + 1]] : [C[k], A[k], A[k + 1], C[k + 1]]; quad('frame', q, cols[k]); } }
      quad('frame', [P(a.u, .62, a.w * .93), P(b.u, .62, b.w * .93), P(b.u, .62, -b.w * .93), P(a.u, .62, -a.w * .93)], mul(WOOD, i & 1 ? 1.15 : 1));
      for (const side of [1, -1]) B.tube('frame', P(a.u, a.top + .03, side * a.w), P(b.u, b.top + .03, side * b.w), .055, rgb('#e8e2d0'), 5); }
    const stern = st[0]; quad('frame', [P(stern.u, stern.keel, 0), P(stern.u, stern.top, stern.w), P(stern.u, stern.top, -stern.w), P(stern.u, stern.keel, 0)], hull);
    /* kaptan köşkü, direk, ağ yığını, can simidi */
    const F = face(B.at(x, 0, z, yaw + PI / 2), -len * .24, beam * .55, 1, 0), cw = len * .24, cd = beam * 1.1;
    F.box('frame', 0, cw, .62, 2.0, -cd, 0, WHITE, ''); F.box('frame', -.12, cw + .12, 2.0, 2.12, -cd - .12, .12, trim, '');
    for (const o of [.008, -cd - .008]) F.rect('glass', .12, 1.35, cw - .12, 1.85, o, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], [cw, .5, 3, 0], [1.3, 2, 0, 0]);
    B.at(0, 0, 0); const m = P(len * .06, 0, 0); post(m[0], m[2], .6, 3.9, .045, DARK); B.tube('iron', [m[0], 3.8, m[2]], P(len * .48, 1.3, 0), .008, IRON, 3); B.tube('iron', [m[0], 3.8, m[2]], P(-len * .45, 1.0, 0), .008, IRON, 3);
    quad('cloth', [[m[0], 3.9, m[2]], P(len * .06 - .6, 3.72, 0), P(len * .06 - .55, 3.45, 0), [m[0], 3.55, m[2]]], rgb('#d1121f'));
    for (let k = 0; k < 14; k++) { const p = P(len * (.16 + r() * .16), .66 + r() * .18, (r() - .5) * beam), q = P(len * (.16 + r() * .16), .66 + r() * .18, (r() - .5) * beam); B.tube('cloth', p, q, .06 + r() * .05, mul(rgb('#4f6a5a'), .7 + r() * .7), 5); }
    for (let k = 0; k < 4; k++) { const p = P(len * (.14 + k * .05), .86, (r() - .5) * beam); B.cyl('frame', p[0], p[1], p[2], .09, .09, .15, rgb('#e8701c'), 8); }
    obstacle(x, z, len / 2, beam + .1, yaw, -.5, 2.4);
  };
  const HULLS = ['#1f5a8a', '#b4392b', '#2f7a55', '#e8b32a', '#274a6a', '#7a2f5a', '#d9d4c6', '#1f7a80'].map(rgb), TRIMS = ['#f1ede2', '#e8b32a', '#b4392b', '#1f5a8a'].map(rgb);
  let n = 0; const moor = (a, z, yaw, len) => { boat(X(a), z, yaw, len, HULLS[n % HULLS.length], TRIMS[(n * 3 + 1) % TRIMS.length]); n++; };
  moor(FRONT + 8, zm - 5.2, PI, 7.5); moor(FRONT + 19, zm - 5.4, 0, 8.5); moor(FRONT + 11, zm + 5.2, 0, 7); moor(FRONT + 23, zm + 5.5, PI, 9);
  moor(FRONT + 3.6, z0 + 22, PI / 2, 8); moor(FRONT + 3.4, z0 + 34, -PI / 2, 6.5); moor(FRONT + 3.8, z1 - 24, PI / 2, 9.5); moor(FRONT + 30, z0 + 26, .7, 7);
  /* iki kayık karaya çekilmiş */
  for (const [a, z, yaw] of [[FRONT - 7, z0 + 9, .35], [FRONT - 8, z0 + 15, .2]]) { const x = X(a), c = cos(yaw), s = sin(yaw), col = HULLS[n++ % HULLS.length];
    for (let i = 0; i < 8; i++) { const at = k => { const t = k / 8, u = (t - .5) * 4.6, w = .85 * sin(PI * (.08 + t * .84)) ** .6; return [u, w]; }, [u0, w0] = at(i), [u1, w1] = at(i + 1), P = (u, y, v) => [x + c * u + s * v, y, z - s * u + c * v];
      for (const side of [1, -1]) { const q = [P(u0, Y + .1, side * w0 * .5), P(u1, Y + .1, side * w1 * .5), P(u1, Y + .75, side * w1), P(u0, Y + .75, side * w0)]; quad('frame', side > 0 ? q : [q[1], q[0], q[3], q[2]], col); B.tube('frame', q[3], q[2], .05, WHITE, 5); } }
    for (const u of [-1.4, 1.4]) box('frame', x + c * u - .2, x + c * u + .2, Y - .05, Y + .15, z - s * u - .8, z - s * u + .8, DARK); obstacle(x, z, 2.4, 1, yaw, Y - .5, 1.6); }

  /* --- Balık hali: açık tezgâhlı ön yüz, tabela, kiremit çatı --- */
  { const w = 16, dep = 7, H = 4.2, x = X(-12), z = zm - 32, F = face(B.at(x, Y - .05, z + w / 2, -PI / 2), -w / 2, 0, 1, 0), wall = rgb('#dfe6e4'), blue = rgb('#1f5a72');
    /* ön yüz denize (−x) bakar */
    const openings = [{ u0: 1.0, u1: 5.0, v0: 0, v1: 2.9 }, { u0: 6.0, u1: 10.0, v0: 0, v1: 2.9 }, { u0: 11.0, u1: 15.0, v0: 0, v1: 2.9 }];
    F.wall(0, w, -.1, H, openings, wall);
    for (const o of openings) { F.reveal(o.u0, o.u1, 0, o.v1, 2.2, mul(wall, .55)); F.rect('wall', o.u0, 0, o.u1, o.v1, -2.2, mul(wall, .35));
      F.box('frame', o.u0 + .15, o.u1 - .15, 0, .85, -.5, .35, rgb('#c9ced0'), ''); F.quad('frame', [o.u0 + .2, .87, .32], [o.u1 - .2, .87, .32], [o.u1 - .2, 1.08, -.45], [o.u0 + .2, 1.08, -.45], rgb('#e6f4f8'));
      for (let k = 0; k < 40; k++) { const t = r(), u = o.u0 + .35 + r() * (o.u1 - o.u0 - .7); ball(F, u, .9 + t * .2, .25 - t * .6, .07, rgb(['#9fb2bd', '#7d929e', '#c9a0a0', '#b8c4c8'][floor(r() * 4)]), r, .4); }
      for (let u = o.u0, k = 0; u < o.u1 - .01; u += .5, k++) F.quad('cloth', [u, 2.55, .95], [min(o.u1, u + .5), 2.55, .95], [min(o.u1, u + .5), 3.0, .03], [u, 3.0, .03], k & 1 ? WHITE : blue); }
    for (const G of [face(B, -w / 2, -dep, 0, 1), face(B, w / 2, 0, 0, -1)]) G.rect('wall', 0, -.1, dep, H, 0, mul(wall, .94));
    face(B, w / 2, -dep, -1, 0).rect('wall', 0, -.1, w, H, 0, mul(wall, .9));
    const o = .7, rise = 1.7, mid = -dep / 2, tile = rgb('#9a5438');
    F.quad('tile', [-o, H, o], [w + o, H, o], [w - 2.5, H + rise, mid], [2.5, H + rise, mid], tile, [[0, 0], [w, 0], [w, 5], [0, 5]]);
    F.quad('tile', [w + o, H, -dep - o], [-o, H, -dep - o], [2.5, H + rise, mid], [w - 2.5, H + rise, mid], tile, [[0, 0], [w, 0], [w, 5], [0, 5]]);
    F.quad('tile', [w + o, H, o], [w + o, H, -dep - o], [w - 2.5, H + rise, mid], [w - 2.5, H + rise, mid], tile, [[0, 0], [dep, 0], [dep / 2, 5], [dep / 2, 5]]);
    F.quad('tile', [-o, H, -dep - o], [-o, H, o], [2.5, H + rise, mid], [2.5, H + rise, mid], tile, [[0, 0], [dep, 0], [dep / 2, 5], [dep / 2, 5]]);
    const g = signs.shop(['Hacıyatmaz Balık Hali', 'günlük taze balık', 'balik', 'kutu', '#1d5a72', '#e9f4f6', 'kalin'], 9, .8, true); F.rect('sign', 3.5, 3.12, 12.5, 3.92, .06, [1, 1, 1], g.uv, [g.lit, 0, 0, 0]);
    obstacle(x + dep / 2 + .2, z, dep / 2, w / 2 + .1, 0, Y - .5, 6); }
  /* barınak tabelası: yoldan gelirken görünür */
  { const x = X(-31), z = zm - 6, F = face(B.at(x, Y - .05, z, PI / 2), -3, 0, 1, 0), g = signs.shop(['Hacıyatmaz Balıkçı Barınağı', 'hayırlı seferler', 'balik', 'ahsap', '#22384a', '#e9d9a8', 'serif'], 6, 1.1, true);
    for (const u of [.2, 5.66]) F.box('frame', u, u + .14, 0, 3.2, -.07, .07, DARK, ''); for (const o of [.06, -.06]) { const G = o > 0 ? F : face(B.at(x, Y - .05, z, -PI / 2), -3, 0, 1, 0); G.rect('sign', 0, 2.0, 6, 3.1, .08, [1, 1, 1], g.uv, [g.lit, 0, 0, 0]); } B.at(0, 0, 0); }

  /* --- Rıhtım üstü: ağ sehpaları, kasalar, fıçılar, halat, çapa, lambalar --- */
  for (const [a, z] of [[FRONT - 6, zm + 20], [FRONT - 6, zm + 30], [FRONT - 12, zm + 26]]) { const x = X(a);
    for (const d of [-3, 3]) { B.tube('frame', [x - .5, Y - .05, z + d], [x, Y + 2, z + d], .055, DARK, 5); B.tube('frame', [x + .5, Y - .05, z + d], [x, Y + 2, z + d], .055, DARK, 5); }
    B.tube('frame', [x, Y + 2, z - 3.2], [x, Y + 2, z + 3.2], .05, DARK, 5);
    const net = mul(rgb('#5a7a68'), .8 + r() * .5), drop = k => 1.45 - .35 * sin(k * 1.7) ** 2;
    for (let k = 0; k <= 26; k++) { const zz = z - 2.8 + k * .215; B.tube('cloth', [x, Y + 2, zz], [x + .35 + .12 * sin(k), Y + 2 - drop(k), zz + .08 * sin(k * 2.3)], .007, net, 3); }
    for (let row = 1; row <= 6; row++) for (let k = 0; k < 26; k++) { const t = row / 6, p = j => [x + (.35 + .12 * sin(j)) * t, Y + 2 - drop(j) * t, z - 2.8 + j * .215 + .08 * sin(j * 2.3) * t]; B.tube('cloth', p(k), p(k + 1), .007, net, 3); }
    for (let k = 0; k < 27; k += 3) B.cyl('frame', x + .35 + .12 * sin(k), Y + 2 - drop(k) - .1, z - 2.8 + k * .215, .07, .07, .14, rgb('#e8701c'), 8);
    obstacle(x, z, .5, 3.2, 0, Y - .5, 2.6); }
  for (let k = 0; k < 9; k++) { const x = X(FRONT - 3 - r() * 9), z = zm - 20 + (k % 5) * 1.1 + r() * .3, n2 = 1 + floor(r() * 3);
    for (let e = 0; e < n2; e++) { const y = Y - .05 + e * .32, col = rgb(['#2a6fb0', '#c2332b', '#2f8a5a', '#e0a020'][(k + e) % 4]); box('frame', x - .4, x + .4, y, y + .3, z - .27, z + .27, col); if (e === n2 - 1) for (let f = 0; f < 9; f++) B.cyl('frame', x - .28 + (f % 3) * .28, y + .3, z - .17 + floor(f / 3) * .17, .07, .02, .05, rgb('#aebfc8'), 6); } }
  for (let k = 0; k < 6; k++) { const x = X(FRONT - 4 - (k % 2) * .8), z = z1 - 16 - k * .75; B.cyl('frame', x, Y - .05, z, .34, .34, .95, rgb(k % 3 ? '#2a5a8a' : '#8a3a2a'), 12); }
  for (const [a, z] of [[FRONT - 2.4, zm - 9], [FRONT - 2.4, zm + 10], [FRONT - 2.6, z0 + 28]]) for (let e = 0; e < 4; e++) { const x = X(a), R = .48 - e * .05; for (let k = 0; k < 14; k++) { const t = k / 14 * 2 * PI, u = (k + 1) / 14 * 2 * PI; B.tube('cloth', [x + cos(t) * R, Y + .02 + e * .09, z + sin(t) * R], [x + cos(u) * R, Y + .02 + e * .09, z + sin(u) * R], .048, rgb('#c2aa7a'), 5); } }
  { const x = X(FRONT - 7), z = zm + 9, t = (a, b) => B.tube('iron', a, b, .09, IRON, 7); t([x, Y, z], [x, Y + 2, z]); t([x, Y + 1.7, z - .6], [x, Y + 1.7, z + .6]); t([x, Y + .1, z], [x, Y + .65, z - .8]); t([x, Y + .1, z], [x, Y + .65, z + .8]); obstacle(x, z, .2, .9, 0, Y - .5, 2.2); }
  for (let z = z0 + 12; z < z1; z += 26) { const x = X(FRONT - 5); post(x, z, Y - .05, Y + 4.2, .08, IRON, 'iron'); B.tube('iron', [x, Y + 4.2, z], [x - .8, Y + 4.45, z], .045, IRON, 5); box('lamp', x - 1.05, x - .7, Y + 4.3, Y + 4.46, z - .16, z + .16, rgb('#ffe2a4')); obstacle(x, z, .12, .12, 0, Y - .5, 5); }

  /* --- Ağ kulübeleri: rıhtımın arkasında renkli tahta barakalar --- */
  ['#2f6f8a', '#a8432f', '#e2b13c', '#4a7a52', '#d8d2c0', '#2c4a72'].forEach((hex, k) => { const w = 4.2, dep = 3.6, H = 2.6, x = X(-17), z = zm + 9 + k * 5.6, col = rgb(hex), F = face(B.at(x, Y - .05, z + w / 2, -PI / 2), -w / 2, 0, 1, 0), dark = mul(col, .5);
    const boards = (G, len) => { for (let u = 0, i = 0; u < len - .02; u += .3, i++) G.rect('frame', u, 0, min(len, u + .285), H, i & 1 ? .006 : 0, mul(col, .88 + ((i * 7 + k) % 5) * .055)); };
    boards(F, w); boards(face(B, -w / 2, -dep, 0, 1), dep); boards(face(B, w / 2, 0, 0, -1), dep); boards(face(B, w / 2, -dep, -1, 0), w);
    F.box('frame', .45, 1.65, 0, 2.05, .01, .05, dark, 'b'); F.box('iron', 1.45, 1.52, .95, 1.08, .05, .09, IRON, ''); F.box('frame', 2.35, 3.65, .9, 1.85, .01, .04, rgb('#e8e2d0'), 'b'); F.rect('glass', 2.45, 1.0, 3.55, 1.75, .045, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], [1.1, .75, 5 + k, 0], [1, 2, 0, 0]);
    const top = H + 1.0, roof = rgb('#7d4a36'), m = w / 2, uvr = [[0, 0], [dep, 0], [dep, 2.3], [0, 2.3]];
    F.quad('tile', [-.3, H - .08, .35], [m, top, .35], [m, top, -dep - .35], [-.3, H - .08, -dep - .35], roof, uvr); F.quad('tile', [m, top, .35], [w + .3, H - .08, .35], [w + .3, H - .08, -dep - .35], [m, top, -dep - .35], roof, uvr);
    for (const o of [.004, -dep - .004]) F.quad('frame', [0, H, o], [w, H, o], [m, top - .06, o], [m, top - .06, o], mul(col, .8));
    for (let e = 0; e < 3; e++) B.cyl('frame', x - .55, Y - .05 + e * .16, z - 1.4, .42 - e * .04, .42 - e * .04, .15, rgb('#e8701c'), 12);
    obstacle(x + dep / 2, z, dep / 2, w / 2, 0, Y - .5, 4); });
  /* --- Balık ekmek: ızgara tezgâhı, şemsiyeli masalar --- */
  { const zc = zm - 9; box('frame', X(-13), X(-16.4), Y - .05, Y + .95, zc - .7, zc + .7, rgb('#b8382a')); box('trim', X(-12.9), X(-16.5), Y + .95, Y + 1.02, zc - .8, zc + .8, WHITE); box('iron', X(-14.4), X(-15.9), Y + 1.02, Y + 1.16, zc - .45, zc + .45, IRON);
    for (let k = 0; k < 7; k++) box('frame', X(-14.55) + .0 + k * .18, X(-14.55) + .1 + k * .18, Y + 1.16, Y + 1.19, zc - .3, zc + .3, rgb('#a8764a'));
    obstacle(X(-14.7), zc, 1.8, .8, 0, Y - .5, 2);
    for (const [a, dz] of [[-8, -3], [-8, 2.5], [-3, -4.5], [-3, 0], [-3, 4.5]]) { const x = X(a), z = zc + dz;
      post(x, z, Y - .05, Y + .72, .035, IRON, 'iron'); B.cyl('frame', x, Y + .72, z, .55, .55, .04, rgb('#e8e4d8'), 16);
      post(x, z, Y + .72, Y + 2.35, .025, WHITE, 'frame', 6); B.cyl('cloth', x, Y + 2.15, z, 1.25, .04, .45, (a + dz) & 1 ? rgb('#1f5a82') : rgb('#b8382a'), 10);
      for (let k = 0; k < 4; k++) { const t = k * PI / 2 + .4, sx = x + cos(t) * .85, sz = z + sin(t) * .85; B.cyl('frame', sx, Y + .4, sz, .19, .19, .05, WOOD, 10); post(sx, sz, Y - .05, Y + .4, .03, DARK); } } }

  const spec = materials(textures), sign = signMaterial(signs.texture());
  for (const o of B.sets.values()) { const s = o.key === 'sign' ? { mat: sign, cast: false } : spec[o.key], m = new THREE.Mesh(geometry(o), s.mat); m.name = 'liman-' + o.key; m.castShadow = s.cast !== false; m.receiveShadow = true; if (o.key === 'fine') m.layers.set(DETAIL_LAYER); chunked(m, { far: o.key === 'fine' ? 500 : 3000 }); }
}
