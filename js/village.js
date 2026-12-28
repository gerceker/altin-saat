/* Hacıyatmaz Kasabası: bahçe duvarlı ayrık köy evleri, cami, kahvehane, muhtarlık, bakkal ve toprak sokaklar.
   Planı towns.js kurar; her yapının draw(B, h, tabelalar, uzak) çizimi cityview.js'in yakın/uzak düzeniyle çalışır.
   Cephe koordinatı: u sağa, v yukarı, o ön duvardan dışarı (eve doğru eksi). uzak: yalnız duvar ve cam, az köşeyle. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, hypot, floor, rng } from './utils.js';
import { rgb, mul, Batch } from './batch.js';
import { face, pane, window_, pot, flowers, blob, planterBox } from './facadekit.js';
import { roads, net } from './network.js';
import { inTown, coastDist } from './land.js';
import { TOWNS, WX, WZ } from './plan.js';
import { landAt } from './terrain.js';
import { obstacle } from './obstacles.js';
import { gardens } from './gardens.js';
import { hash, noise, ramp, rutAt, dirtHeight } from './dirt.js';
import { makeCanvas, asTexture, rnd, grain, weather } from './textures.js';
import { keepDry, addMesh } from './scene.js';

const TOWN = TOWNS.findIndex(t => t.id === 'haci') + 1, pick = (r, l) => l[floor(r() * l.length)];
const WALL = ['#f1ece0', '#efe6cf', '#e3c99a', '#d7e0e0', '#e8c6a6', '#f4f1e8', '#dcae86'], STONES = ['#a99c86', '#998d7b', '#b6a68a', '#8f8778'], WOOD = ['#6b4528', '#573821', '#7c5431'];
const SHUTTER = ['#35614a', '#2e5878', '#7d3b2a', '#5a4a36', '#3f6f74'], TILE = '#9a5438', LEAD = '#8d9290', TRIM = '#f1ede2';

/* --- Ortak parçalar --- */
/** Uzak hâlde her şey duvar malzemesiyle çizilir. */
const kit = (F, lite) => ({ k: n => lite ? 'wall' : n, box: (key, u0, u1, v0, v1, o0, o1, c, skip) => F.box(lite ? 'wall' : key, u0, u1, v0, v1, o0, o1, c, skip) });
/** Düşey eksen çevresinde kuşak: [yarıçap, yükseklik] çiftleri arasında n dilim. Silindir, koni ve kubbe. */
function lathe(F, key, u, o, profile, n, col) {
  const p = (r, v, k) => { const a = k / n * 2 * PI; return [u + r * sin(a), v, o + r * cos(a)]; };
  for (let e = 0; e + 1 < profile.length; e++) { const [r0, v0] = profile[e], [r1, v1] = profile[e + 1];
    for (let k = 0; k < n; k++) F.quad(key, p(r0, v0, k), p(r0, v0, k + 1), p(r1, v1, k + 1), p(r1, v1, k), col, [[k, v0], [k + 1, v0], [k + 1, v1], [k, v1]]); }
}
const dome = (F, key, u, v, o, r, n, col, tall = 1) => lathe(F, key, u, o, Array.from({ length: 5 }, (_, k) => [r * cos(k / 4 * PI / 2) + (k === 4 ? .02 : 0), v + r * tall * sin(k / 4 * PI / 2)]), n, col);
/** Kemerli pencere: cam, yarım daire alınlık ve taş söve. */
function arched(F, K, u, v0, w, h, o, col, seed, lite) {
  const R = w / 2, v1 = v0 + h - R, n = lite ? 4 : 8, dark = rgb('#2b3d46');
  pane(F, u - R, v0, u + R, v1, o + .02, 0, seed, v0);
  for (let k = 0; k < n; k++) { const a = k / n * PI, b = (k + 1) / n * PI, at = (t, r) => [u + r * cos(t), v1 + r * sin(t), o + .025];
    F.quad(K.k('frame'), [u, v1, o + .022], at(a, R), at(b, R), at(b, R), dark);
    F.quad(K.k('trim'), at(a, R), at(a, R + .16), at(b, R + .16), at(b, R), col); }
  for (const s of [-1, 1]) K.box('trim', s < 0 ? u - R - .16 : u + R, s < 0 ? u - R : u + R + .16, v0, v1, o, o + .05, col);
  K.box('trim', u - R - .2, u + R + .2, v0 - .12, v0, o, o + .1, col);
  if (!lite) { K.box('iron', u - .012, u + .012, v0, v1, o + .03, o + .045, rgb('#24262a'), 'btd'); for (const v of [v0 + (v1 - v0) / 2, v1]) K.box('iron', u - R, u + R, v, v + .022, o + .03, o + .045, rgb('#24262a'), 'blr'); }
}
/** Kırma kiremit çatı: saçak her yandan taşar. */
function hipRoof(F, K, u0, u1, o0, o1, y, pitch, col, lite) {
  const w = u1 - u0, d = o1 - o0, rise = min(w, d) / 2 * pitch, run = min(w, d) / 2 - .02, um = (u0 + u1) / 2, om = (o0 + o1) / 2, S = hypot(run, rise);
  const L = w >= d ? [u0 + run, y + rise, om] : [um, y + rise, o0 + run], R = w >= d ? [u1 - run, y + rise, om] : [um, y + rise, o1 - run];
  const A = [u0, y, o1], B = [u1, y, o1], C = [u1, y, o0], D = [u0, y, o0], key = K.k('tile');
  const q = (a, b, c, dd, len) => F.quad(key, a, b, c, dd, col, [[0, 0], [len, 0], [len * .7, S], [len * .3, S]]);
  if (w >= d) { q(A, B, R, L, w); q(C, D, L, R, w); q(B, C, R, R, d); q(D, A, L, L, d); }
  else { q(B, C, L, R, d); q(D, A, R, L, d); q(A, B, R, R, w); q(C, D, L, L, w); }
  F.quad(K.k('trim'), [u0, y - .02, o0], [u1, y - .02, o0], [u1, y - .02, o1], [u0, y - .02, o1], rgb('#6b4a32'));             // saçak altı
  K.box('frame', u0, u1, y - .09, y + .02, o1 - .04, o1 + .03, rgb('#5a3b26'));
}
/** Taş duvar parçası ve üstündeki kapak taşı. */
function stoneWall(K, u0, u1, o0, o1, h, col) { K.box('wall', u0, u1, -.4, h, o0, o1, col, 'd'); K.box('trim', u0 - .03, u1 + .03, h, h + .08, o0 - .03, o1 + .03, mul(col, 1.18), 'd'); }
function woodpile(F, K, u, o, r, lite) {
  const c = rgb('#8a5f3a');
  if (lite) { K.box('wall', u, u + 1.5, 0, .8, o, o + .5, mul(c, .8), 'd'); return; }
  for (let row = 0; row < 4; row++) for (let k = 0; k < 7 - (row > 2 ? 2 : 0); k++) { const x = u + .1 + k * .2 + (row & 1) * .09, y = .1 + row * .17; F.B.tube('frame', F.p(x, y, o), F.p(x, y, o + .55), .085, mul(c, .75 + r() * .5), 7); }
}
function stool(F, u, o, col) { const [x, y, z] = F.p(u, 0, o); F.B.cyl('frame', x, y + .4, z, .17, .17, .05, col, 10); for (const [a, b] of [[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]]) F.box('frame', u + a - .018, u + a + .018, 0, .4, o + b - .018, o + b + .018, col, 'td'); }
function teaTable(F, u, o, r) {
  const [x, , z] = F.p(u, 0, o), wood = rgb('#7a5232');
  F.B.cyl('iron', x, 0, z, .18, .03, .05, rgb('#2e2a28'), 10); F.B.cyl('iron', x, .05, z, .025, .025, .64, rgb('#2e2a28'), 6); F.B.cyl('frame', x, .69, z, .36, .36, .04, rgb('#d9d2c0'), 16);
  for (let k = 0, n = 1 + floor(r() * 3); k < n; k++) { const a = r() * 6.3, [gx, , gz] = F.p(u + cos(a) * .2, 0, o + sin(a) * .2); F.B.cyl('trim', gx, .73, gz, .05, .05, .008, rgb('#f2efe6'), 8); F.B.cyl('frame', gx, .738, gz, .022, .03, .075, rgb('#a83818'), 8); }
  for (let k = 0, a = r() * 6.3; k < 3; k++, a += 2.1) stool(F, u + cos(a) * .62, o + sin(a) * .62, wood);
}
function turkishFlag(F, u, v, o) {
  const [x, , z] = F.p(u, 0, o); F.B.cyl('iron', x, 0, z, .045, .035, v + .9, rgb('#cfd2d4'), 8);
  F.rect('cloth', u + .04, v, u + 1.54, v + .9, o, rgb('#d1121f'));
  const disc = (cu, r, col, dz) => { for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * PI, b = (k + 1) / 14 * 2 * PI; F.quad('cloth', [cu, v + .45, o + dz], [cu + r * cos(a), v + .45 + r * sin(a), o + dz], [cu + r * cos(b), v + .45 + r * sin(b), o + dz], [cu + r * cos(b), v + .45 + r * sin(b), o + dz], col); } };
  disc(u + .5, .22, rgb('#ffffff'), .004); disc(u + .57, .175, rgb('#d1121f'), .006);
  for (let k = 0; k < 5; k++) { const a = PI + k * 2 * PI / 5, c = [u + .86, v + .45, o + .008], p = (t, r) => [c[0] + r * cos(t), c[1] + r * sin(t), c[2]]; F.quad('cloth', c, p(a - .63, .045), p(a, .115), p(a + .63, .045), rgb('#ffffff')); }
}
/** Tahta kapı: kasa, dikey tahtalar, lento ve eşik. */
function woodDoor(F, K, u, o, w, h, col, lite) {
  K.box('wall', u - w / 2, u + w / 2, 0, h, o - .02, o + .02, col, 'b');
  K.box('frame', u - w / 2 - .14, u + w / 2 + .14, h, h + .18, o, o + .1, rgb('#5a3b26'));
  for (const s of [-1, 1]) K.box('frame', u + s * (w / 2) - .06, u + s * (w / 2) + .06, 0, h, o, o + .07, rgb('#5a3b26'));
  if (lite) return;
  for (let x = u - w / 2 + .09; x < u + w / 2 - .06; x += .18) F.box('frame', x, x + .012, .05, h - .05, o + .02, o + .032, mul(col, .6), 'btd');
  F.box('iron', u + w * .28, u + w * .28 + .04, 1.0, 1.14, o + .03, o + .08, rgb('#2a2c30'), '');
  F.box('trim', u - w / 2 - .2, u + w / 2 + .2, -.3, .06, o, o + .45, rgb('#9a9284'), 'b');
}

/** Yontulmamış taş: köşeleri rastgele kaçık altı yüzlü (tabanı yok). */
function rock(F, q, u0, u1, v0, v1, o0, o1, col) {
  const k = min(u1 - u0, v1 - v0, o1 - o0) * .42, j = () => (q() - .5) * k * 1.7, P = (u, v, o, du, dv, d) => [u + du * k * q() + j() * .4, v + dv * k * q() + j() * .4, o + d * k * q() + j() * .4];
  const a = P(u0, v0, o1, 0, 0, 0), b = P(u1, v0, o1, 0, 0, 0), c = P(u1, v1, o1, -1, -1, -1), d = P(u0, v1, o1, 1, -1, -1), e = P(u0, v0, o0, 0, 0, 0), f = P(u1, v0, o0, 0, 0, 0), g = P(u1, v1, o0, -1, -1, 1), h = P(u0, v1, o0, 1, -1, 1);
  for (const [w, x, y, z] of [[a, b, c, d], [f, e, h, g], [e, a, d, h], [b, f, g, c], [d, c, g, h]]) F.quad('wall', w, x, y, z, col, [[0, 0], [.4, 0], [.4, .4], [0, .4]]);
}
/** Bahçe sınırı parçası, u0..u1 boyunca, o derinliğinde: hiçbir taş ya da kazık ötekine eş değil. flank: yan duvar (F.flank koordinatında). */
function fence(F, K, q, type, u0, u1, o, lite, flank = false) {
  if (u1 - u0 < .5) return;
  const G = flank ? { box: (key, a, b, c, d, e, f, col) => F.box(lite ? 'wall' : key, a, b, c, d, e, f, col, '') } : { box: (key, a, b, c, d, e, f, col) => K.box(key, a, b, c, d, e, f, col, '') };
  if (type === 'tas') {                                                      // kuru taş: yığma, yer yer çökük
    const tone = rgb(pick(q, ['#8c806c', '#7f7666', '#96866c', '#857c6e'])), top = .5 + q() * .3;
    for (let u = u0; u < u1 - .15;) { const len = lite ? 1.6 + q() * 1.4 : .24 + q() * .4, fall = q(), H = fall < .1 ? .1 + q() * .14 : top * (.6 + q() * .7), end = min(u1, u + len), j = (q() - .5) * .16;
      if (lite) G.box('wall', u, end, -.4, H, o - .16 + j, o + .16 + j, mul(tone, .8 + q() * .35));
      else { const mid = H * (.4 + q() * .25); rock(F, q, u - .03, end + .04, -.2, mid, o - .2 + j, o + .2 + j, mul(tone, .72 + q() * .45));
        if (H > .34) rock(F, q, u + q() * .12, end - q() * .1, mid - .05, H, o - .15 + j, o + .15 + j, mul(tone, .8 + q() * .5));
        if (q() < .18) rock(F, q, u, u + .2 + q() * .15, -.1, .08 + q() * .12, o + .18 + j, o + .4 + j, mul(tone, .7 + q() * .4)); }          // dibe yuvarlanmış taş
      u = end; }
  } else if (type === 'briket') {                                            // sıvasız briket/kerpiç: parça parça, boyu değişken
    const tone = rgb(pick(q, ['#9b978d', '#a8825f', '#b5a488']));
    for (let u = u0; u < u1 - .2;) { const end = min(u1, u + .8 + q() * 1.6), H = .6 + q() * .55, j = (q() - .5) * .08;
      G.box('wall', u, end, -.4, H, o - .09 + j, o + .09 + j, mul(tone, .86 + q() * .26)); if (!lite) for (let v = u; v < end - .3; v += .42 + q() * .3) if (q() < .45) G.box('wall', v, v + .36, H, H + .18, o - .09 + j, o + .09 + j, mul(tone, .8 + q() * .3)); u = end; }
  } else {                                                                   // eğri kazıklar; tahta çit ya da tel
    const wire = type === 'tel', wood = rgb(pick(q, ['#6b4a30', '#7d6248', '#57432f'])), H = .8 + q() * .35;
    let prev = null;
    for (let u = u0; u <= u1 + .01; u += wire ? 1.5 + q() * .7 : .9 + q() * .7) { const h = H * (.75 + q() * .4), lean = (q() - .5) * .22, j = (q() - .5) * .14, top = F.p(u + lean, h, o + j + (q() - .5) * .16);
      if (lite) G.box('wall', u - .06, u + .06, 0, h, o - .06, o + .06, wood); else F.B.tube('frame', F.p(u, -.3, o + j), top, .045 + q() * .025, mul(wood, .8 + q() * .4), 5);
      if (prev) for (const k of wire ? [.45, .7, .92] : [.42, .8]) { if (!wire && q() < .18) continue; const at = (p, v) => [p[0] + (v.x - p[0]) * k, p[1] + (v.y - p[1]) * k, p[2] + (v.z - p[2]) * k];
          if (!lite) F.B.tube(wire ? 'iron' : 'frame', at(prev.base, { x: prev.top[0], y: prev.top[1], z: prev.top[2] }), at(F.p(u, 0, o + j), { x: top[0], y: top[1], z: top[2] }), wire ? .008 : .035, wire ? rgb('#6d665c') : mul(wood, .8 + q() * .4), wire ? 3 : 4); }
      prev = { base: F.p(u, 0, o + j), top }; }
  }
}

/* --- Eskime: güneşte solan boya, dökülen sıva, rutubet, su izi, çatlak --- */
/** Boyayı soldurur (k: 0–1 griye ve açığa), kirletir (d: koyulaştırma). */
const worn = (c, fade, dirty = 0) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map((v, e) => (v + (l * 1.12 + .03 - v) * fade) * (1 - dirty * (e === 2 ? 1.25 : 1))); };
/** Kenarı girintili çıkıntılı leke, duvar düzleminde. */
function blotch(F, q, u, v, ru, rv, o, col, floor_ = -9) {
  const N = 11, P = Array.from({ length: N }, (_, k) => { const a = k / N * 2 * PI, s = .55 + q() * .75; return [u + cos(a) * ru * s, max(floor_, v + sin(a) * rv * s), o]; });
  for (let k = 0; k < N; k++) F.quad('wall', [u, v, o], P[k], P[(k + 1) % N], P[(k + 1) % N], col, [[0, 0], [.3, 0], [.3, .3], [.3, .3]]);
}
/** Tek renk bir duvar kuşağı (u 0..len, v y0..H): holes pencere ve kapılar; lekeler onların üstüne binmez, kuşağın dışına taşmaz. */
function ageWall(F, q, len, y0, H, holes, wall, age) {
  const free = (u, v, ru, rv) => u - ru > .05 && u + ru < len - .05 && v + rv < H - .05 && v - rv > y0 - (y0 ? -.03 : 9) && !holes.some(o => u + ru > o.u0 - .16 && u - ru < o.u1 + .16 && v + rv > o.v0 - .2 && v - rv < o.v1 + .16);
  /* dipte rutubet */
  if (!y0) for (let u = .25; u < len - .2; u += .35 + q() * .35) if (free(u, .2, .22, .18)) blotch(F, q, u, .08 + q() * .12, .3 + q() * .25, .14 + q() * (age > 1 ? .4 : .2), .004 + q() * .003, mul(wall, .66 + q() * .12), -.02);
  /* pencere altından akan su izi */
  for (const o of holes) if (o.v0 > y0 + .5 && o.v0 < H) for (let k = 0, n = floor(q() * (age > 1 ? 5 : 3)); k < n; k++) { const u = o.u0 + q() * (o.u1 - o.u0), w = .012 + q() * .035, L = min(o.v0 - y0 - .2, .25 + q() * .9), c = mul(wall, .8 + q() * .1);
    F.quad('wall', [u - w * .3, o.v0 - .14 - L, .006], [u + w * .3, o.v0 - .14 - L, .006], [u + w, o.v0 - .14, .006], [u - w, o.v0 - .14, .006], c, [[0, 0], [w, 0], [w, L], [0, L]]); }
  if (age < 2) return;
  /* sıvası dökülmüş yerler: altından kerpiç ya da tuğla görünür */
  for (let k = 0, n = 0; k < 36 && n < 3; k++) { const ru = .24 + q() * .45, rv = .18 + q() * .36, u = q() < .5 ? (q() < .5 ? .1 + ru * 1.4 : len - .1 - ru * 1.4) : q() * len, v = y0 + (q() < .6 ? .3 + q() * 1.1 : q() * (H - y0)); if (!free(u, v, ru * 1.3, rv * 1.3)) continue; n++;
    const brick = q() < .6, under = rgb(brick ? '#8c5a42' : '#8a7458');
    blotch(F, q, u, v, ru * 1.22, rv * 1.22, .008, mul(wall, .8)); blotch(F, q, u, v, ru, rv, .011, mul(under, brick ? 1 : 1.05));
    for (let y = -rv * .6, row = 0; y < rv * .6; y += .095, row++) { const half = ru * .72 * sqrt_(1 - (y / rv) ** 2); for (let x = -half + (row & 1) * .08; x < half - .08; x += .2) { const a = u + x, b = v + y, w = brick ? .17 : .12 + q() * .08;
      F.quad('wall', [a, b, .015], [a + w, b + (brick ? 0 : q() * .03), .015], [a + w, b + .072, .015], [a, b + .072 - (brick ? 0 : q() * .03), .015], mul(under, brick ? 1.2 + q() * .6 : .75 + q() * .4), [[0, 0], [.2, 0], [.2, .1], [0, .1]]); } } }
  /* çatlaklar */
  for (let k = 0, n = 1 + floor(q() * 3); k < n; k++) { let u = .2 + q() * (len - .4), v = H - .1 - q() * .4; for (let e = 0; e < 9; e++) { const u1 = u + (q() - .5) * .28, v1 = v - .1 - q() * .2; if (v1 < y0 + .1 || !free((u + u1) / 2, (v + v1) / 2, .03, .05)) break;
      F.quad('wall', [u1 - .006, v1, .017], [u1 + .006, v1, .017], [u + .009, v, .017], [u - .009, v, .017], mul(wall, .38), [[0, 0], [.02, 0], [.02, .2], [0, .2]]); u = u1; v = v1; } }
}
const sqrt_ = x => Math.sqrt(max(0, x));
/** Ön çatı yüzeyinde yamalar: yosun, sonradan değiştirilen kiremit, paslı sac. */
function roofPatches(F, q, u0, u1, o0, o1, y, pitch, age) {
  const w = u1 - u0, d = o1 - o0, rise = min(w, d) / 2 * pitch, run = min(w, d) / 2 - .02, ridgeO = w >= d ? (o0 + o1) / 2 : o1 - run, a = w >= d ? u0 + run : (u0 + u1) / 2, b = w >= d ? u1 - run : (u0 + u1) / 2;
  /* (s, t): saçak boyunca ve mahyaya doğru 0–1 */
  const at = (s, t, up) => { const l = u0 + (a - u0) * t, r = u1 + (b - u1) * t; return [l + (r - l) * s, y + rise * t + up, o1 + (ridgeO - o1) * t]; };
  for (let k = 0, n = age > 1 ? 9 : 3; k < n; k++) { const s = .06 + q() * .78, t = .02 + q() * .7, ds = (.25 + q() * .9) / w, dt = .07 + q() * .2, kind = q(), col = rgb(kind < .4 ? '#6b7048' : kind < .7 ? '#c96a3e' : kind < .9 ? '#b58770' : '#6e5a50'), up = .016 + k * .001;
    F.quad(kind < .4 || kind >= .9 ? 'wall' : 'tile', at(s, t, up), at(min(.96, s + ds), t + (q() - .5) * .04, up), at(min(.94, s + ds * (.4 + q() * .7)), min(.92, t + dt), up), at(s + ds * q() * .3, min(.92, t + dt * (.6 + q() * .6)), up), col, [[0, 0], [ds * w, 0], [ds * w, 1], [0, 1]]); }
  if (age > 1 && q() < .45) { const s = .1 + q() * .6, t = .05 + q() * .4, ds = 1.1 / w, col = mul(rgb(q() < .5 ? '#8a4f30' : '#8d9092'), .8 + q() * .3);
    for (let k = 0; k < 7; k++) F.quad('frame', at(s + ds * k / 7, t, .045 + (k & 1) * .025), at(s + ds * (k + 1) / 7, t, .045 + (~k & 1) * .025), at(s + ds * (k + 1) / 7, t + .34, .045 + (~k & 1) * .025), at(s + ds * k / 7, t + .34, .045 + (k & 1) * .025), mul(col, k & 1 ? 1 : .85));
    for (const e of [.2, .75]) { const p = F.p(...at(s + ds * e, t + .1 + q() * .18, .09)); F.B.cyl('frame', p[0], p[1], p[2], .09, .07, .08, rgb('#8d877b'), 6); } }
}

/* --- Köy evi --- */
function* house(B, h, signs, lite) {
  const s = h.d, r = rng(h.seed), w = s.w, dep = s.dep, GH = 2.95, FH = 2.75, H = GH + (s.floors - 1) * FH + .15, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0), K = kit(F, lite);
  /* yaş: 0 bakımlı, 1 güneşte solmuş, 2 eski */
  const q = rng(h.seed * 13 + 5), years = q(), age = years < .4 ? 0 : years < .66 ? 1 : 2, fade = [0, .45 + q() * .25, .3 + q() * .3][age], grime = [0, .03, .16 + q() * .12][age];
  const paint = rgb(s.wall), wall = worn(paint, fade, grime), base = s.floors > 1 || r() < .35 ? worn(rgb(s.stone), fade * .5, grime) : wall, wood = worn(rgb(s.wood), fade * .8, grime), shut = worn(rgb(s.shutter), fade, grime), trim = worn(rgb(TRIM), fade * .4, grime * 1.3);
  const win = { frame: worn(rgb(r() < .6 ? '#e9e4d6' : s.wood), fade * .6, grime), reveal: trim, stone: rgb('#c9c0ae'), D: .16, grid: true, leaves: 2 };
  const over = s.floors > 1 && r() < .45 ? .5 : 0;                                                          // üst kat sokağa taşar (ahşap kirişli)
  let seed = h.seed % 83;
  const opening = (G, u0, v0, u1, v1, shutters) => {
    if (!lite) { window_(G, u0, v0, u1, v1, { ...win, shutter: shutters && !(age > 1 && q() < .3) ? shut : null }, r); return; }
    G.rect('wall', u0 - .07, v0 - .07, u1 + .07, v1 + .07, .03, win.frame); pane(G, u0, v0, u1, v1, .05, 0, seed += 7.3, .9);
    if (shutters) for (const [a, b] of [[u0 - .1 - (u1 - u0) / 2, u0 - .1], [u1 + .1, u1 + .1 + (u1 - u0) / 2]]) G.rect('wall', a, v0, b, v1, .06, shut);
  };
  const plate = (G, u0, u1, v0, v1, holes, col) => { if (lite) G.rect('wall', u0, v0, u1, v1, 0, col); else G.wall(u0, u1, v0, v1, holes, col); };
  /* --- ön cephe: kapı ve pencereler --- */
  const doorU = s.floors > 1 ? (r() < .5 ? 1.25 : w - 1.25) : w * (.35 + r() * .3), gw = [], uw = [];
  for (const u of doorU < w / 2 ? [w * .5, w * .78] : [w * .22, w * .5]) if (abs(u - doorU) > 1.6) gw.push({ u0: u - .48, u1: u + .48, v0: 1.0, v1: 2.25 });
  if (s.floors > 1) for (let k = 0, n = w > 8.6 ? 3 : 2; k < n; k++) { const c = (k + .5) * w / n; uw.push({ u0: c - .5, u1: c + .5, v0: GH + .7, v1: GH + 2.25 }); }
  plate(F, 0, w, -.4, GH, gw, base);
  for (const o of gw) { opening(F, o.u0, o.v0, o.u1, o.v1, false); if (!lite) { for (let u = o.u0 + .1; u < o.u1 - .05; u += .19) F.box('iron', u - .008, u + .008, o.v0, o.v1, .03, .045, rgb('#2a2d31'), 'b'); if (r() < .6) { F.B.fine = true; planterBox(F, o.u0 + .03, o.u1 - .03, o.v0 - .12, .06, r); F.B.fine = false; } } }
  woodDoor(F, K, doorU, 0, 1.05, 2.25, mul(rgb(pick(r, ['#6b4528', '#35614a', '#2e5878', '#7d3b2a'])), 1), lite);
  const U = over ? F.shift(over) : F;
  if (s.floors > 1) {
    plate(U, 0, w, GH, H, uw, wall); for (const o of uw) opening(U, o.u0, o.v0, o.u1, o.v1, r() < .8);
    K.box('frame', -.04, w + .04, GH - .05, GH + .14, over - .06, over + .05, wood);
    if (over) { F.quad(K.k('trim'), [0, GH, 0], [w, GH, 0], [w, GH, over], [0, GH, over], mul(wall, .78));
      for (let u = .12; u < w; u += (w - .24) / 5) { K.box('frame', u - .07, u + .07, GH - .17, GH - .02, 0, over, wood); if (!lite) F.B.tube('frame', F.p(u, GH - .72, .03), F.p(u, GH - .14, over - .08), .045, wood, 5); }
      for (const [u, side] of [[0, -1], [w, 1]]) F.flank(u, side, over).rect('wall', 0, GH, over, H, 0, wall); }
    if (!lite) for (const u of [.06, w - .06]) U.box('frame', u - .06, u + .06, GH + .14, H - .1, 0, .03, wood, 'b');                      // köşe dikmeleri
  }
  yield;
  /* --- yan ve arka --- */
  for (const [G, len] of [[face(B, -w / 2, -dep, 0, 1), dep], [face(B, w / 2, 0, 0, -1), dep], [face(B, w / 2, -dep, -1, 0), w]]) {
    const holes = []; for (let f = 0; f < s.floors; f++) for (const c of [len * .3, len * .72]) if (r() < .75) holes.push({ u0: c - .42, u1: c + .42, v0: f ? GH + .8 : 1.05, v1: f ? GH + 2.2 : 2.2 });
    plate(G, 0, len, -.4, GH, holes.filter(o => o.v0 < GH), base); if (s.floors > 1) plate(G, 0, len, GH, H, holes.filter(o => o.v0 > GH), wall);
    for (const o of holes) opening(G, o.u0, o.v0, o.u1, o.v1, false);
    if (!lite && age) { ageWall(G, q, len, 0, s.floors > 1 ? GH : H, holes, base, age); if (s.floors > 1) ageWall(G, q, len, GH, H, holes, wall, age); }
  }
  if (!lite && age) { const door = { u0: doorU - .7, u1: doorU + .7, v0: 0, v1: 2.45 };
    ageWall(F, q, w, 0, s.floors > 1 ? GH - .2 : H, [...gw, door], base, age); if (s.floors > 1) ageWall(U, q, w, GH + .16, H, uw, wall, age); }
  yield;
  /* --- çatı ve baca --- */
  hipRoof(F, K, -.55, w + .55, -dep - .55, over + .55, H, .52, worn(mul(rgb(TILE), s.tint), fade * .6, grime), lite);
  if (!lite && age) roofPatches(F, q, -.55, w + .55, -dep - .55, over + .55, H, .52, age);
  { const u = w * (r() < .5 ? .22 : .74), o = -dep * .62; K.box('wall', u, u + .46, H + .2, H + 2.15, o, o + .46, rgb('#c3b39a'), 'd'); K.box('trim', u - .07, u + .53, H + 2.15, H + 2.26, o - .07, o + .53, rgb('#8a6a55'), ''); if (!lite) { const [x, , z] = F.p(u + .23, 0, o + .23); F.B.cyl('frame', x, H + 2.26, z, .11, .09, .3, rgb('#9a5438'), 8); } }
  /* --- tek katlı evde sundurma, iki katlıda asma çardağı --- */
  if (s.floors === 1 && r() < .65) { const a = .2, b = w - .2, d = min(1.7, s.yard - .5), y = 2.5;
    F.quad(K.k('tile'), [a - .2, y, d + .2], [b + .2, y, d + .2], [b, y + .48, .02], [a, y + .48, .02], mul(rgb(TILE), s.tint * .95), [[0, 0], [b - a, 0], [b - a, d], [0, d]]);
    if (!lite) F.quad('frame', [a, y + .46, .02], [b, y + .46, .02], [b + .2, y - .03, d + .2], [a - .2, y - .03, d + .2], wood);
    for (const u of [a, (a + b) / 2, b - .1]) if (abs(u - doorU) > .8) K.box('frame', u, u + .11, 0, y, d, d + .11, wood); }
  /* --- bahçe sınırı: her evde başka (kuru taş, sıvasız briket, eğri tahta çit, tel; bazısında hiç yok) --- */
  const Y = s.yard, m = .9, gate = min(w - .9, max(.9, doorU));
  { const q = rng(h.seed * 7 + 3), type = s.fence, side = q() < .35 ? -1 : q() < .5 ? 1 : 0, back = .2 - min(dep, 2 + q() * 3);
    if (type) { fence(F, K, q, type, -m, gate - .65 - q() * .5, Y - .12, lite); fence(F, K, q, type, gate + .65 + q() * .4, w + m, Y - .12 - q() * .3, lite);
      /* yanlar: biri eksik ya da başka malzemeden olabilir */
      for (const [u, sd] of [[-m, -1], [w + m, 1]]) if (side !== sd) fence(F.flank(u, sd, Y - .2), K, q, q() < .3 ? pick(q, ['tas', 'tahta', 'tel']) : type, sd < 0 ? back : 0, sd < 0 ? Y - .2 : Y - .2 - back, 0, lite, true);
      if (!lite && q() < .45) { const open = q() < .5 ? .5 + q() * .5 : 0; for (let u = gate - .55; u < gate + .5; u += .19) F.box('frame', u, u + .12, .1, .75 + q() * .35, Y - .15 - open * (u - gate + .55), Y - .11 - open * (u - gate + .55), mul(wood, .8 + q() * .45), ''); } }
    if (!lite) for (let o = .5; o < Y - .2; o += .5 + q() * .25) { const u = doorU + (gate - doorU) * o / Y + (q() - .5) * .25, a = .16 + q() * .14, b = .12 + q() * .1; F.quad('wall', [u - a, .045, o + b], [u + a, .045, o + b * q()], [u + a * .7, .045, o - b], [u - a * .9, .045, o - b * .6], mul(rgb('#a09684'), .8 + q() * .35)); } }
  yield;
  /* --- avlu: yakacak odun, sedir, saksılar, çamaşır --- */
  if (s.pile) woodpile(F, K, w - .2, .12, r, lite);
  if (!lite) {
    const free = doorU < w / 2 ? [w * .55, w - 1.9] : [.3, w * .3];
    if (r() < .5 && Y > 2.4) { const u = free[0]; F.box('frame', u, u + 1.6, .36, .46, .25, .75, wood, ''); F.box('cloth', u + .03, u + 1.57, .46, .56, .28, .72, rgb(pick(r, ['#9a2f24', '#2f5878', '#7a5a2a'])), 'd'); for (const x of [u + .05, u + 1.45]) F.box('frame', x, x + .1, 0, .36, .3, .7, wood, 'td'); }
    F.B.fine = true;
    for (let k = 0, n = 2 + floor(r() * 4); k < n; k++) pot(F, r() * w, 0, Y - .6 - r() * .35, r, .8 + r() * .9);
    for (let k = 0, n = floor(r() * 4); k < n; k++) { const u = -m + .4 + r() * (w + m), o = Y - .55; if (abs(u - gate) < 1) continue; blob(F, u, .42, o, .34, rgb('#3f6a2e'), r, .85); flowers(F, u, .66, o, .5, .4, 14, r); }
    if (r() < .28) { const y = 1.75, o = Y * .55; for (const u of [-.5, w * .5]) F.box('iron', u, u + .05, 0, y, o, o + .05, rgb('#6b6e70'), ''); F.B.tube('iron', F.p(-.5, y, o + .02), F.p(w * .5, y, o + .02), .007, rgb('#cfcfcf'), 3);
      for (let u = -.3; u < w * .5 - .6; u += .55) F.rect('cloth', u, y - .35 - r() * .4, u + .4, y, o + .03, rgb(pick(r, ['#e8e4da', '#7d9cc4', '#c9605a', '#e5c25c', '#5f8f78']))); }
    F.B.fine = false;
  }
}

/* --- Bakkal ve muhtarlık: tek katlı, geniş camlı, tabelalı --- */
function* shopHouse(B, h, signs, lite) {
  const s = h.d, r = rng(h.seed), w = s.w, dep = s.dep, H = 3.5, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0), K = kit(F, lite), wall = rgb(s.wall), wood = rgb('#5a3b26'), trim = rgb(TRIM);
  const glass = [{ u0: .55, u1: w / 2 - .9, v0: .8, v1: 2.55 }, { u0: w / 2 + .9, u1: w - .55, v0: .8, v1: 2.55 }];
  if (lite) F.rect('wall', 0, -.4, w, H, 0, wall); else F.wall(0, w, -.4, H, glass, wall);
  let seed = h.seed % 71;
  for (const g of glass) if (lite) { F.rect('wall', g.u0 - .07, g.v0 - .07, g.u1 + .07, g.v1 + .07, .03, wood); pane(F, g.u0, g.v0, g.u1, g.v1, .05, 0, seed += 7.3, .9); }
    else window_(F, g.u0, g.v0, g.u1, g.v1, { frame: wood, reveal: trim, stone: rgb('#c9c0ae'), D: .16, grid: true, leaves: 2 }, r);
  woodDoor(F, K, w / 2, 0, 1.1, 2.4, rgb('#35614a'), lite);
  for (const G of [face(B, -w / 2, -dep, 0, 1), face(B, w / 2, 0, 0, -1)]) { G.rect('wall', 0, -.4, dep, H, 0, mul(wall, .96)); if (!lite) window_(G, dep * .4, 1.0, dep * .4 + .9, 2.3, { frame: wood, reveal: trim, stone: rgb('#c9c0ae'), D: .06, leaves: 2 }, r); }
  face(B, w / 2, -dep, -1, 0).rect('wall', 0, -.4, w, H, 0, mul(wall, .92));
  hipRoof(F, K, -.55, w + .55, -dep - .55, .65, H, .48, rgb(TILE), lite);
  if (signs) { const g = signs.shop(s.sign, w * .7, .6, true); K.box('frame', w * .15 - .05, w * .85 + .05, 2.72, 3.4, 0, .08, wood); F.rect('sign', w * .15, 2.76, w * .85, 3.36, .085, [1, 1, 1], g.uv, [g.lit, 0, 0, 0]); }
  else F.rect('wall', w * .15, 2.76, w * .85, 3.36, .05, rgb(s.sign[4]));
  yield;
  if (s.kind === 'muhtarlik') { if (!lite) turkishFlag(F, -.7, 3.6, .9); else K.box('wall', -.66, .84, 3.6, 4.5, .9, .92, rgb('#d1121f'), ''); }
  if (lite) return;
  F.B.fine = true;
  if (s.kind === 'bakkal') { const cols = ['#e8821e', '#c2231c', '#5c8a2a', '#e8c22a'];
    for (let k = 0; k < 4; k++) { const u = .45 + k * .66; F.box('frame', u, u + .56, .0, .42, .28, .78, rgb('#a9804d'), 'd'); for (let i = 0; i < 16; i++) blob(F, u + .1 + (i % 4) * .12, .45, .36 + floor(i / 4) * .11, .055, rgb(cols[k]), r, 1); }
    F.box('frame', w - 1.6, w - .5, 0, .85, .2, .8, rgb('#eef0ee'), ''); F.box('frame', w - 1.62, w - .48, .85, .91, .19, .81, rgb('#3b6fb0'), ''); }
  else { F.box('frame', w - 2.0, w - .5, .4, .47, .25, .65, wood, ''); F.box('frame', w - 2.0, w - .5, .7, 1.0, .25, .3, wood, ''); for (const u of [w - 1.95, w - .62]) F.box('iron', u, u + .06, 0, .4, .3, .6, rgb('#2a2c30'), 'td'); pot(F, .25, 0, .35, r, 2); }
  F.B.fine = false;
  F.quad('paver', [-.3, .05, 2.2], [w + .3, .05, 2.2], [w + .3, .05, 0], [-.3, .05, 0], rgb('#9b9486'), [[0, 0], [w, 0], [w, 2.2], [0, 2.2]]);
}

/* --- Kahvehane: çardak altında masalar, çeşme --- */
function* coffeeHouse(B, h, signs, lite) {
  const r = rng(h.seed), w = h.d.w, dep = h.d.dep, H = 3.7, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0), K = kit(F, lite), wall = rgb('#efe3c4'), wood = rgb('#5a3b26'), green = rgb('#2f5a45');
  const glass = [0, 1, 2, 3].map(k => { const c = [.13, .34, .66, .87][k] * w; return { u0: c - w * .085, u1: c + w * .085, v0: .75, v1: 2.6 }; });
  F.quad(K.k('paver'), [-.6, .06, 6.6], [w + .6, .06, 6.6], [w + .6, .06, 0], [-.6, .06, 0], rgb('#a29a8a'), [[0, 0], [w, 0], [w, 6.6], [0, 6.6]]);        // meydan döşemesi
  if (lite) F.rect('wall', 0, -.4, w, H, 0, wall); else F.wall(0, w, -.4, H, glass, wall);
  let seed = h.seed % 67;
  for (const g of glass) if (lite) { F.rect('wall', g.u0 - .08, g.v0 - .08, g.u1 + .08, g.v1 + .08, .03, green); pane(F, g.u0, g.v0, g.u1, g.v1, .05, 0, seed += 7.3, .9); }
    else window_(F, g.u0, g.v0, g.u1, g.v1, { frame: green, reveal: rgb(TRIM), stone: rgb('#c9c0ae'), D: .16, grid: true, transom: true, leaves: 3 }, r);
  woodDoor(F, K, w / 2, 0, 1.3, 2.55, green, lite);
  for (const G of [face(B, -w / 2, -dep, 0, 1), face(B, w / 2, 0, 0, -1)]) { G.rect('wall', 0, -.4, dep, H, 0, mul(wall, .96)); if (!lite) for (const c of [dep * .3, dep * .7]) window_(G, c - .5, .9, c + .5, 2.5, { frame: green, reveal: rgb(TRIM), stone: rgb('#c9c0ae'), D: .06, grid: true, leaves: 2 }, r); }
  face(B, w / 2, -dep, -1, 0).rect('wall', 0, -.4, w, H, 0, mul(wall, .92));
  hipRoof(F, K, -.6, w + .6, -dep - .6, .6, H, .45, rgb(TILE), lite);
  if (signs) { const g = signs.shop(h.d.sign, w * .6, .62, true); F.box('frame', w * .2 - .06, w * .8 + .06, 2.9, 3.6, 0, .08, wood); F.rect('sign', w * .2, 2.94, w * .8, 3.56, .085, [1, 1, 1], g.uv, [g.lit, 0, 0, 0]); }
  else F.rect('wall', w * .2, 2.94, w * .8, 3.56, .05, wood);
  yield;
  /* çardak: direkler, kirişler, asma */
  for (const u of [.1, w * .33, w * .67, w - .22]) K.box('frame', u, u + .12, 0, 2.75, 3.1, 3.22, wood);
  K.box('frame', 0, w, 2.75, 2.87, 3.08, 3.24, wood); for (let u = .2; u < w; u += .8) K.box('frame', u, u + .07, 2.82, 2.92, 0, 3.4, wood);
  if (lite) { F.quad('wall', [0, 2.96, 3.4], [w, 2.96, 3.4], [w, 2.96, 0], [0, 2.96, 0], rgb('#4a6a2c')); return; }
  F.B.fine = true;
  for (let k = 0; k < w * 9; k++) blob(F, r() * w, 2.98 + r() * .14, .2 + r() * 3.2, .17 + r() * .12, rgb(pick(r, ['#4a7a2a', '#3f6a26', '#5c8a30'])), r, .45);
  for (let k = 0; k < 14; k++) { const u = r() * w, o = .4 + r() * 2.8; for (let j = 0; j < 7; j++) blob(F, u + (r() - .5) * .08, 2.78 - j * .03, o + (r() - .5) * .08, .03, rgb('#5a2a5a'), r, 1); }        // salkımlar
  F.B.fine = false;
  for (const [u, o] of [[1.3, 1.6], [3.5, 2.4], [w - 3.5, 1.5], [w - 1.3, 2.5], [2.2, 4.6], [w - 2.4, 4.9]]) teaTable(F, u, o, r);
  for (const u of [.3, w - .3]) pot(F, u, 0, .35, r, 2.4);
  /* meydan çeşmesi: taş ayna, lüle ve yalak */
  { const u = w + 2.6, o = 1.0, stone = rgb('#c4b8a0');
    F.box('wall', u - 1.1, u + 1.1, -.3, 2.5, o - .45, o, stone, 'd'); F.box('trim', u - 1.25, u + 1.25, 2.5, 2.68, o - .55, o + .12, mul(stone, 1.15), '');
    arched(F, K, u, .95, 1.1, 1.35, o, rgb('#d9cfba'), 5, false); F.rect('wall', u - .55, .95, u + .55, 1.75, o + .03, mul(stone, .9));
    F.B.tube('iron', F.p(u, 1.15, o), F.p(u, 1.12, o + .28), .025, rgb('#b08a4a'), 7); F.box('wall', u - .9, u + .9, 0, .55, o, o + .75, stone, 'bd'); F.rect('glass', u - .78, .5, u + .78, .52, o + .7, [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], [1.5, .1, 3, 0], [0, 1, 0, 0]);
    F.quad('frame', [u - .8, .552, o + .66], [u + .8, .552, o + .66], [u + .8, .552, o + .08], [u - .8, .552, o + .08], rgb('#3f6f80')); }
}

/* --- Cami: taş beden duvarları, son cemaat yeri, merkez kubbe, tek şerefeli minare --- */
function* mosque(B, h, signs, lite) {
  const r = rng(h.seed), w = 13, dep = 13, H = 7.2, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0), K = kit(F, lite), stone = rgb('#ddd2b8'), light = rgb('#f0e9d6'), lead = rgb(LEAD), n = lite ? 10 : 20;
  F.quad(K.k('paver'), [-3.5, .06, 9], [w + 4.5, .06, 9], [w + 4.5, .06, -dep - 1], [-3.5, .06, -dep - 1], rgb('#aaa394'), [[0, 0], [w + 8, 0], [w + 8, dep + 10], [0, dep + 10]]);          // avlu
  K.box('wall', -.25, w + .25, -.4, .45, -dep - .25, .25, rgb('#a89c86'), 'd');
  const faces = [[F, w], [face(B, -w / 2, -dep, 0, 1), dep], [face(B, w / 2, 0, 0, -1), dep], [face(B, w / 2, -dep, -1, 0), w]];
  let seed = 3;
  for (const [G, len] of faces) { const L = kit(G, lite);
    G.rect('wall', 0, .45, len, H, 0, stone); L.box('trim', -.08, len + .08, H - .28, H, 0, .2, light, 'b'); L.box('trim', 0, len, 3.55, 3.72, 0, .08, light, 'b');
    for (const u of [0, len - .35]) L.box('trim', u, u + .35, .45, H - .28, 0, .06, light, 'btd');
    for (const c of [len * .2, len * .5, len * .8]) { const front = G === F; if (!(front && c === len * .5)) arched(G, L, c, 1.15, 1.05, 2.0, 0, light, seed += 11, lite); arched(G, L, c, 4.3, .85, 1.55, 0, light, seed += 11, lite); } }
  yield;
  /* taç kapı */
  F.box(K.k('trim'), w / 2 - 1.35, w / 2 + 1.35, .45, 3.9, 0, .16, light); woodDoor(F, K, w / 2, .17, 1.6, 2.75, rgb('#5a3218'), lite);
  /* son cemaat yeri: sütunlar, kemerler, sakıf ve küçük kubbeler */
  const D = 3.4, cols = [.45, w * .36, w * .64, w - .45];
  F.box(K.k('trim'), -.1, w + .1, -.4, .45, 0, D + .35, rgb('#bfb4a0'), 'b');
  for (const u of cols) { lathe(F, K.k('trim'), u, D, [[.3, .45], [.21, .75], [.19, 3.0], [.32, 3.3]], lite ? 6 : 10, light); }
  for (let k = 0; k < 3; k++) { const a = cols[k], b = cols[k + 1], c = (a + b) / 2, R = (b - a) / 2 - .2, m = lite ? 4 : 10;
    for (let e = 0; e < m; e++) { const t = e / m * PI, s = (e + 1) / m * PI, top = 4.55, pt = q => [c - R * cos(q), 3.3 + min(1.05, R) * sin(q)];
      const [x0, y0] = pt(t), [x1, y1] = pt(s); F.quad(K.k('trim'), [x0, y0, D + .12], [x1, y1, D + .12], [x1, top, D + .12], [x0, top, D + .12], stone); F.quad(K.k('trim'), [x1, y1, D - .12], [x0, y0, D - .12], [x0, top, D - .12], [x1, top, D - .12], stone); }
    for (const [x0, x1] of [[a, c - R], [c + R, b]]) F.box(K.k('trim'), x0, x1, 3.3, 4.55, D - .12, D + .12, stone, 'td'); }
  F.box(K.k('trim'), -.15, w + .15, 4.55, 4.85, 0, D + .3, light, 'b');
  for (let k = 0; k < 3; k++) { const c = (cols[k] + cols[k + 1]) / 2; dome(F, K.k('trim'), c, 4.85, D / 2 + .1, 1.45, n >> 1, lead, .72); }
  yield;
  /* merkez kubbe: sekizgen kasnak, kurşun örtü, alem */
  F.quad(K.k('trim'), [0, H, 0], [w, H, 0], [w, H, -dep], [0, H, -dep], rgb('#9aa0a4'));
  const cu = w / 2, co = -dep / 2;
  lathe(F, 'wall', cu, co, [[5.3, H], [5.3, H + 1.7]], 8, stone); lathe(F, K.k('trim'), cu, co, [[5.55, H + 1.7], [5.55, H + 1.95], [4.9, H + 1.95]], 8, light);
  if (!lite) for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * 2 * PI, G = face(B, -w / 2 + cu + 4.9 * sin(a) - .45 * cos(a), co + 4.9 * cos(a) + .45 * sin(a), cos(a), -sin(a)); arched(G, kit(G, lite), .45, H + .45, .6, 1.05, .0, light, seed += 5, false); }
  dome(F, K.k('trim'), cu, H + 1.95, co, 4.85, n, lead, .9);
  const finial = (u, v, o) => { lathe(F, K.k('frame'), u, o, [[.09, v], [.07, v + .5], [.2, v + .72], [.07, v + .92], [.05, v + 1.2], [.13, v + 1.36], [.02, v + 1.55]], 8, rgb('#d9a92e')); };
  finial(cu, H + 6.25, co);
  for (const [u, o] of [[1.6, -1.6], [w - 1.6, -1.6], [1.6, -dep + 1.6], [w - 1.6, -dep + 1.6]]) dome(F, K.k('trim'), u, H, o, 1.25, n >> 1, lead, .8);
  yield;
  /* minare: kaide, gövde, şerefe, petek, külah */
  const mu = w + 1.45, mo = -1.2;
  K.box('wall', mu - 1.45, mu + 1.45, -.4, 4.4, mo - 1.45, mo + 1.45, stone, 'd'); K.box('trim', mu - 1.6, mu + 1.6, 4.4, 4.65, mo - 1.6, mo + 1.6, light, '');
  lathe(F, 'wall', mu, mo, [[1.35, 4.65], [.95, 6.0], [.88, 17.2]], lite ? 8 : 16, stone);
  lathe(F, K.k('trim'), mu, mo, [[.88, 17.2], [1.0, 17.6], [1.2, 17.95], [1.55, 18.35], [1.55, 18.5]], lite ? 8 : 16, light);
  lathe(F, K.k('trim'), mu, mo, [[1.55, 18.5], [1.55, 19.45], [1.4, 19.45], [1.4, 18.5], [.7, 18.5]], lite ? 8 : 16, stone);
  lathe(F, 'wall', mu, mo, [[.72, 18.5], [.68, 22.4]], lite ? 8 : 14, stone);
  lathe(F, K.k('trim'), mu, mo, [[.68, 22.4], [.92, 22.65], [.92, 22.9]], lite ? 8 : 14, light);
  lathe(F, K.k('frame'), mu, mo, [[.92, 22.9], [.55, 24.6], [.04, 27.4]], lite ? 8 : 14, lead);
  finial(mu, 27.3, mo);
  if (signs) { const g = signs.shop(h.d.sign, 3.4, .55, true); F.rect('sign', w / 2 - 1.7, 3.92, w / 2 + 1.7, 4.47, D + .14, [1, 1, 1], g.uv, [g.lit, 0, 0, 0]); }
  if (lite) return;
  F.box('frame', mu - .42, mu + .42, 0, 1.95, mo + 1.45, mo + 1.5, rgb('#5a3218'), 'b');
  /* avlu duvarı ve şadırvan */
  stoneWall(K, -3.5, w / 2 - 1.8, 8.7, 9.0, .9, rgb('#b6a68a')); stoneWall(K, w / 2 + 1.8, w + 4.5, 8.7, 9.0, .9, rgb('#b6a68a'));
  { const u = -1.6, o = 5.6; lathe(F, 'trim', u, o, [[1.05, 0], [1.05, .75], [.92, .75], [.92, .55], [.05, .55]], 8, light); lathe(F, 'trim', u, o, [[.16, .55], [.12, 1.25], [.34, 1.35], [.05, 1.5]], 8, light);
    for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * 2 * PI, x = u + 1.55 * sin(a), z = o + 1.55 * cos(a); F.box('frame', x - .06, x + .06, 0, 2.5, z - .06, z + .06, rgb('#5a3b26'), 'd'); F.B.tube('iron', F.p(u + 1.02 * sin(a), .42, o + 1.02 * cos(a)), F.p(u + 1.22 * sin(a), .4, o + 1.22 * cos(a)), .022, rgb('#b08a4a'), 6); }
    lathe(F, 'frame', u, o, [[2.05, 2.45], [.9, 3.0], [.06, 3.6]], 8, lead); lathe(F, 'trim', u, o, [[.05, 2.45], [2.05, 2.45]], 8, rgb('#6b4a32')); }
}

/* --- Yerleştirme --- */
const fields = [];
const inside = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/** @returns kasabanın yapıları (cityview.js biçiminde). claim: towns.js'in doluluk ızgarası (bitkiler oraya girmez). */
export function planVillage({ claim }) {
  const town = TOWNS[TOWN - 1], area = town.area.map(([x, y]) => [WX(x), WZ(y)]), r = rng(1907), houses = [], boxes = [], q = {};
  /* köyden geçen her yol: ortadaki kısa sokaklar köşelere uzak olduğu için yalnız köşe uzaklığına bakılamaz */
  const near = roads.filter(t => t.village || area.some(([x, z]) => t.gap(x, z) < 500) || t.px.some((x, i) => !(i % 8) && inside(area, x, t.pz[i])));
  /* yerel dikdörtgen: ön cephe merkezi (x, z), yaw; u yana, o öne doğru */
  const frame = (x, z, yaw) => (u, o) => [x + cos(yaw) * u + sin(yaw) * o, z - sin(yaw) * u + cos(yaw) * o];
  const rect = (x, z, yaw, u0, u1, o0, o1) => { const P = frame(x, z, yaw), [cx, cz] = P((u0 + u1) / 2, (o0 + o1) / 2); return { cx, cz, ax: cos(yaw), az: -sin(yaw), hw: (u1 - u0) / 2, hd: (o1 - o0) / 2, yaw }; };
  const corner = (b, u, v) => [b.cx + b.ax * u * b.hw - b.az * v * b.hd, b.cz + b.az * u * b.hw + b.ax * v * b.hd];
  const clash = (a, b) => [[a.ax, a.az], [-a.az, a.ax], [b.ax, b.az], [-b.az, b.ax]].every(([x, z]) => { const span = k => { let lo = 1e9, hi = -1e9; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = corner(k, u, v), d = px * x + pz * z; lo = min(lo, d); hi = max(hi, d); } return [lo, hi]; }, A = span(a), B = span(b); return min(A[1], B[1]) - max(A[0], B[0]) > -.3; });
  const clear = b => { for (let u = -1; u <= 1.001; u += 2 / max(2, Math.ceil(b.hw))) for (let v = -1; v <= 1.001; v += 2 / max(2, Math.ceil(b.hd))) { const [x, z] = corner(b, u, v); if (!inside(area, x, z) || coastDist(x, z) < 20) return false;
        for (const t of near) { if (t.gap(x, z) > 16) continue; t.query(x, z, -1, q); if (q.over <= 0 && abs(q.lat) < t.hw + (t.village ? .7 : 1.8)) return false; } }
    return !boxes.some(o => hypot(o.cx - b.cx, o.cz - b.cz) < 45 && clash(o, b)); };
  const add = (b, x, z, yaw, draw, d, sign) => { boxes.push(b); const y = landAt(b.cx, b.cz) - .02; const h = { x, y, z, yaw, cx: b.cx, cz: b.cz, d, draw, seed: 4000 + houses.length * 13, plan: { low: sign ? [{ t: 'shop' }] : [] } }; houses.push(h); return h; };
  const solidRect = (x, z, yaw, u0, u1, o0, o1, y, h) => { const b = rect(x, z, yaw, u0, u1, o0, o1); obstacle(b.cx, b.cz, b.hw, b.hd, yaw, y - .5, h); };
  const tree = (x, z, s) => { for (const t of near) { if (t.gap(x, z) > 8) continue; t.query(x, z, -1, q); if (q.over <= 0 && abs(q.lat) < t.hw + 2.6) return; } gardens.push({ x, z, s }); };
  /** Yolun bir yanında, koridordan setback kadar geride duran yapı yeri. */
  const beside = (T, s, sd, setback) => { const i = T.idx(s), nx = -T.tz[i] * sd, nz = T.tx[i] * sd, lat = (T.village ? T.hw + 1 : T.hw + 2) + setback; return { x: T.px[i] + nx * lat, z: T.pz[i] + nz * lat, yaw: Math.atan2(-nx, -nz) }; };

  /* --- Önce meydan: cami, kahvehane, muhtarlık, bakkal (resim noktasına en yakın uygun yere) --- */
  const special = (px, py, u0, u1, o0, o1, make) => {
    const X = WX(px), Z = WZ(py), spots = [];
    for (const T of near) for (let s = 6; s < T.length - 6; s += 4) for (const sd of [-1, 1]) for (const set of [0, 3, 8, 14]) { const p = beside(T, s, sd, set + o1), d = hypot(p.x - X, p.z - Z); if (d < 240) spots.push([d + set * 2, p]); }
    spots.sort((a, b) => a[0] - b[0]);
    for (const [, p] of spots) { const b = rect(p.x, p.z, p.yaw, u0, u1, o0, o1); if (!clear(b)) continue; make(b, p); return p; }
    console.warn('kasaba: yer bulunamadı', px, py); return null; };
  special(225, 928, -11, 12.5, -15, 10, (b, p) => { const h = add(b, p.x, p.z, p.yaw, mosque, { w: 13, dep: 13, sign: ['Hacıyatmaz Camii', 'merkez', 'cami', 'ahsap', '#1f3a2a', '#ecd9a0', 'serif'] }, true); claim(b.cx, b.cz, b.hw, b.hd, p.yaw);
    solidRect(p.x, p.z, p.yaw, -6.6, 6.6, -13.2, .2, h.y, 8); solidRect(p.x, p.z, p.yaw, 6.5, 9.4, -2.7, .3, h.y, 20); });
  special(219, 932, -7.5, 11.5, -8, 7, (b, p) => { const h = add(b, p.x, p.z, p.yaw, coffeeHouse, { w: 13, dep: 7.5, sign: ['Çınaraltı Kıraathanesi', 'çay · tavla · okey', 'cay', 'ahsap', '#35452c', '#ecd9a4', 'serif'] }, true); claim(b.cx, b.cz, b.hw, b.hd, p.yaw);
    solidRect(p.x, p.z, p.yaw, -6.5, 6.5, -7.7, .1, h.y, 5); solidRect(p.x, p.z, p.yaw, 8, 10.2, .3, 1.8, h.y, 2.7); const P = frame(p.x, p.z, p.yaw); gardens.push({ x: P(-9.5, 3)[0], z: P(-9.5, 3)[1], s: 1.35, v: 2 }); });
  for (const [px, py, kind, w, sign] of [[222, 937, 'muhtarlik', 8, ['Hacıyatmaz Muhtarlığı', 'köy işleri', 'muhtar', 'kutu', '#1f3a5f', '#f3ead2', 'serif']], [204, 938, 'bakkal', 8.5, ['Bakkal Hüsnü', 'ekmek · süt · gazete', 'bakkal', 'kutu', '#8a2d22', '#fbe6ae', 'kalin']]])
    special(px, py, -w / 2 - 1.2, w / 2 + 1.2, -7, 2.4, (b, p) => { const h = add(b, p.x, p.z, p.yaw, shopHouse, { w, dep: 6.5, wall: kind === 'bakkal' ? '#e8c99a' : '#f1ece0', kind, sign }, true); claim(b.cx, b.cz, b.hw, b.hd, p.yaw); solidRect(p.x, p.z, p.yaw, -w / 2, w / 2, -6.6, .1, h.y, 5); });

  const heart = [WX(226), WZ(928)];
  /* --- Evler: önce yol boyu, sonra arkalarında ikinci sıra --- */
  for (const [row, keep] of [[0, .62], [1, .2]]) for (const T of near) for (const sd of [1, -1]) {
    for (let s = 6 + r() * 6; s < T.length - 6;) {
      const w = 7 + r() * 3, dep = 6 + r() * 2.4, floors = r() < .62 ? 2 : 1, yard = 2.6 + r() * 2.2, setback = yard + row * (17 + r() * 4) + r() * 1.5;
      const q0 = beside(T, s + w / 2, sd, setback), busy = hypot(q0.x - heart[0], q0.z - heart[1]) < 330;                 // meydanın çevresi daha sık
      if (r() > (busy ? keep + .28 : keep)) { s += busy ? 9 : 17; continue; }
      const p = q0, yaw = p.yaw + (r() - .5) * (row ? .3 : .09), b = rect(p.x, p.z, yaw, -w / 2 - 1.1, w / 2 + 1.1, -dep - .6, yard + .1);
      if (!clear(b)) { s += 3; continue; }
      const d = { w, dep, floors, yard, wall: pick(r, WALL), stone: pick(r, STONES), wood: pick(r, WOOD), shutter: pick(r, SHUTTER), tint: .82 + r() * .32, pile: r() < .4 }, h = add(b, p.x, p.z, yaw, house, d, false);
      claim(b.cx, b.cz, b.hw, b.hd, yaw);
      solidRect(p.x, p.z, yaw, -w / 2, w / 2, -dep, .1, h.y, 7);
      d.fence = pick(rng(9001 + houses.length * 17), ['tas', 'tas', 'tas', 'briket', 'tahta', 'tahta', 'tel', '', '']);
      if (d.fence) { solidRect(p.x, p.z, yaw, -w / 2 - .9, -1.6, yard - .3, yard, h.y, 1.1); solidRect(p.x, p.z, yaw, 1.6, w / 2 + .9, yard - .3, yard, h.y, 1.1); }
      const P = frame(p.x, p.z, yaw); for (let k = 0, n = floor(r() * 3); k < n; k++) { const [x, z] = P((r() - .5) * (w + 6), -dep - 3 - r() * 5); if (!boxes.some(o => hypot(o.cx - x, o.cz - z) < max(o.hw, o.hd) + 2)) tree(x, z, .5 + r() * .35); }
      s += w + (busy ? 4 + r() * 7 : 9 + r() * 15);
    }
  }
  /* --- Boş arsalar: tarla, sebze bahçesi, sıra sıra meyve ağacı --- */
  const xs = area.map(a => a[0]), zs = area.map(a => a[1]), lean = -.06; fields.length = 0;
  for (let x = min(...xs); x < max(...xs); x += 33) for (let z = min(...zs); z < max(...zs); z += 27) {
    const w = 22 + r() * 9, d = 17 + r() * 8, b = rect(x + (r() - .5) * 19, z + (r() - .5) * 15, lean + (r() - .5) * .34, -w / 2, w / 2, -d / 2, d / 2), kind = pick(r, ['sebze', 'bugday', 'nadas', 'meyve', 'meyve', 'bugday']);
    if (r() > .72 || !clear(b)) continue; boxes.push(b);
    const P = frame(b.cx, b.cz, b.yaw);
    if (kind === 'meyve') { for (let u = -w / 2 + 3; u < w / 2 - 2; u += 6.5) for (let o = -d / 2 + 3; o < d / 2 - 2; o += 6.5) { const [tx, tz] = P(u + (r() - .5), o + (r() - .5)); tree(tx, tz, .42 + r() * .16); } }
    else fields.push({ P, w, d, kind, seed: fields.length * 31 + 5 });
  }
  return houses;
}

/* --- Toprak köy yolu: çukurlu yüzey, kıvrılan derin tekerlek izleri, çamur lekeleri, su birikintileri, taş ve ot --- */
const lq = {}, PEBBLE = new THREE.IcosahedronGeometry(1, 0), M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
const LATS = [-1.14, -1, -.72, -.48, -.26, 0, .26, .48, .72, 1, 1.14];
/** Yolun T.ds uzunluğundaki bir dilimi. Yüzey yalnız görüntüde engebelidir ve yol kotunun altında kalır (araba içine gömülmez, üstünde de yüzmez). */
function dirtLane(B, T, n, i, j, at, uv) {
  const K = max(1, Math.ceil(T.ds / .85)), r = rng(T.id * 10007 + n), low = net.inside(T.px[i], T.pz[i], T, i) > -T.hw - .3;
  /* yalnız asfaltın altında kalan köşeler iner; dışarıda kalanlar inerse düz zemin yolun üstüne çıkar */
  const under = (x, z) => { let d = -99; for (const [b, k] of T.near[i] || []) { if (b.village) continue; b.query(x, z, k, lq); if (!lq.over) d = max(d, b.paved[lq.i] - abs(lq.lat)); } return d; };
  /* yol kotu dilimin iki ucunda üçer noktada bir kez sorulur (kavşakta komşu yolları aramak pahalı), arası doğrusal */
  const W = T.hw * 1.3, ys = [i, j].map(k => [-W, 0, W].map(l => at(T, k, l)[1])), height = (e, lat) => ys[e][1] + (ys[e][lat < 0 ? 0 : 2] - ys[e][1]) * abs(lat) / W;
  const point = (t, f) => { const s = (n + t) * T.ds, edge = abs(f) >= .99, lat = f * T.hw * (edge ? 1 + (noise(s * .45, f * 9) - .42) * .34 : 1);
    const ax = T.px[i] - T.tz[i] * lat, az = T.pz[i] + T.tx[i] * lat, cx = T.px[j] - T.tz[j] * lat, cz = T.pz[j] + T.tx[j] * lat, x = ax + (cx - ax) * t, z = az + (cz - az) * t, ya = height(0, lat), sd = f < 0 ? 1 : 2;
    /* yükseklik aracın bastığıyla aynı fonksiyondan (dirt.js); kenar, yolun dışına doğru toprağa iner */
    const rut = rutAt(s, f), sink = low ? .06 * ramp(-.45, .1, under(x, z)) : 0, h = (edge ? -.045 + (noise(x * 1.15, z * 1.15) - .5) * .05 : dirtHeight(x, z, s, f, T.length)) - sink;
    const mud = ramp(.42, .64, noise(x * .19, z * .19)), wet = max(mud, rut * ramp(.35, .7, noise(s * .12, sd * 3))), grass = max(ramp(.2, .02, abs(f)) * ramp(.42, .68, noise(x * .3, z * .3)), ramp(.82, 1.12, abs(f)) * .8);
    let c = [.62, .54, .43]; const mix = (to, k) => c = c.map((v, e) => v + (to[e] - v) * k);
    mix([.34, .27, .2], rut * .85); mix([.19, .135, .085], wet * .92); mix([.45, .55, .25], grass * .85); const g = (.74 + noise(x * 2.3, z * 2.3) * .34 + noise(x * .8, z * .8) * .2) * min(1.3, max(.55, 1 + (h + .015) * 5.5));
    return { p: [x, ya + (height(1, lat) - ya) * t + h, z], c: mul(c, g), wet }; };
  let prev = LATS.map(f => point(0, f));
  for (let k = 1; k <= K; k++) { const cur = LATS.map(f => point(k / K, f));
    for (let e = 0; e + 1 < LATS.length; e++) { const q = [prev[e], prev[e + 1], cur[e + 1], cur[e]], p = q.map(o => o.p); B.at(0, 0, 0).quad('lane', p, p.map(uv), q.map(o => o.c)); }
    prev = cur; }
  if (low) return;
  /* su birikintisi: tekerlek izinde, yola koşut uzar; çevresi koyu çamur */
  for (let m = 0; m < 2; m++) { if (r() > .2) continue; const sd = m ? 1 : -1, o = Array.from({ length: 6 }, () => { const t = r(); return point(t, sd * (.47 + (noise((n + t) * T.ds * .09, sd < 0 ? 7 : 14) - .5) * .34)); }).reduce((a, b) => b.p[1] < a.p[1] ? b : a),   // su en derin yerde birikir
      len = .6 + r() * 1.9, wid = .26 + r() * .45, tx = T.tx[i], tz = T.tz[i];
    const ring = (grow, up) => Array.from({ length: 11 }, (_, a) => { const t = a / 11 * 2 * PI, k = grow * (.65 + hash(n + a, m * 5 + 1) * .7), u = cos(t) * len * k, v = sin(t) * wid * k; return [o.p[0] + tx * u - tz * v, o.p[1] + up, o.p[2] + tz * u + tx * v]; });
    const inner = ring(1, .03), outer = ring(1.4, .018), mid = [o.p[0], o.p[1] + .03, o.p[2]];
    for (let a = 0; a < 11; a++) { const b = (a + 1) % 11; B.at(0, 0, 0).quad('puddle', [mid, inner[b], inner[a], mid], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1]);
      const q = [inner[a], inner[b], outer[b], outer[a]]; B.quad('verge', q, q.map(uv), rgb('#2e2115')); } }
  /* taşlar ve çamur topakları: yarı gömülü, kenarlarda ve ortadaki sırtta sık */
  for (let m = 0, N = Math.round(T.ds * 2.4); m < N; m++) { const w = r(), f = w < .4 ? (r() < .5 ? -1 : 1) * (.8 + r() * .4) : w < .65 ? (r() - .5) * .35 : (r() - .5) * 2, o = point(r(), f), size = r() < .03 ? .1 + r() * .08 : .025 + r() * .05;
    M.compose(V.set(o.p[0], o.p[1] + size * .12, o.p[2]), Q.setFromEuler(E.set(r() * 6.3, r() * 6.3, r() * 6.3)), S.set(size * (.8 + r() * .7), size * (.5 + r() * .3), size * (.8 + r() * .5)));
    B.at(0, 0, 0).put('grit', PEBBLE, M, r() < .55 ? mul(o.c, .5 + r() * .3) : mul(rgb(pick(r, ['#8d8272', '#a39785', '#6f6354', '#7d6a52'])), .7 + r() * .45)); }
  /* ot öbekleri */
  for (let m = 0, N = Math.round(T.ds * 1.1); m < N; m++) { const side = r() < .65, f = side ? (r() < .5 ? -1 : 1) * (.93 + r() * .32) : (r() - .5) * .28, o = point(r(), f); if (o.wet > .35) continue;
    const col = mul(rgb(pick(r, ['#6d7a32', '#8a8a3c', '#59702c', '#a59550'])), .8 + r() * .4), H = side ? .12 + r() * .2 : .05 + r() * .09; B.at(0, 0, 0);
    for (let k = 0; k < 6; k++) { const a = r() * 6.3, d = r() * .12, x = o.p[0] + cos(a) * d, z = o.p[2] + sin(a) * d, wx = -sin(a) * .018, wz = cos(a) * .018, tip = [x + cos(a) * H * .5, o.p[1] + H * (.7 + r() * .6), z + sin(a) * H * .5];
      B.quad('grit', [[x - wx, o.p[1] - .02, z - wz], [x + wx, o.p[1] - .02, z + wz], tip, tip], [[0, 0], [1, 0], [1, 1], [0, 1]], col); } }
}

/* --- Toprak sokaklar, kasaba içindeki ana yolun toprak kenarı ve tarlalar --- */
export function buildLanes() {
  const earth = asTexture(makeCanvas(512, 512, (g, w, h) => { g.fillStyle = '#9a8262'; g.fillRect(0, 0, w, h);
    const dab = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0); g.fillStyle = col(); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (.6 + rnd() * .1), i, 0, PI * 2); g.fill(); } } };
    dab(160, 10, 46, () => rnd() < .5 ? 'rgba(86,66,44,.07)' : 'rgba(196,172,134,.07)');
    dab(900, 1, 4, () => { const k = 105 + rnd() * 85; return `rgb(${k + 12},${k},${k - 20})`; }); grain(g, w, h, 46); }));
  earth.anisotropy = 8;
  const mat = weather(keepDry(new THREE.MeshStandardMaterial({ map: earth, bumpMap: earth, bumpScale: 5, vertexColors: true, roughness: .93, side: THREE.DoubleSide })), { amp: .34, freq: .35 }), dirt = weather(keepDry(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, side: THREE.DoubleSide })), { amp: .3, freq: .9 });
  const B = new Batch(), WHITE = [1, 1, 1], SOIL = rgb('#7d715c'), at = (T, i, lat) => { const x = T.px[i] - T.tz[i] * lat, z = T.pz[i] + T.tx[i] * lat; return [x, T.near[i] ? T.join(x, z, i) : T.py[i] + T.bank[i] * lat, z]; };
  const uv = v => [(v[0] + v[2] * .21) / 6.5, (v[2] - v[0] * .17) / 6.5];
  for (const T of roads) { const last = T.closed ? T.N : T.N - 1;
    for (let n = 0; n < last; n++) { const i = T.at(n), j = T.at(n + 1); if (!T.village && (inTown(T.px[i], T.pz[i]) !== TOWN || T.span[i])) continue;
      const half = k => T.paved[k];
      if (T.village) { dirtLane(B, T, n, i, j, at, uv); continue; }
      if (!T.village) for (const sd of [-1, 1]) { const mid = at(T, i, sd * (half(i) + .35)); if (net.inside(mid[0], mid[2], T, i) > -.5) continue;          // kavşak ağzında kenar yok
        const q = [[i, half(i) - .02, -.03], [i, half(i) + .8, -.19], [j, half(j) + .8, -.19], [j, half(j) - .02, -.03]].map(([k, l, up]) => { const p = at(T, k, sd * l); p[1] += up; return p; }); B.quad('verge', q, q.map(uv), SOIL); } } }
  /* tarlalar: toprak, ekin sıraları, saman yığını ve ahşap çit */
  const SOILS = { sebze: ['#6a5138', '#4f7a2c'], bugday: ['#a08a4e', '#cfae52'], nadas: ['#7a5c40', '#5e452f'] };
  for (const f of fields) { const r = rng(f.seed), [soil, crop] = SOILS[f.kind].map(c => rgb(c)), X = f.w / 2, Z = f.d / 2;
    const pt = (u, o, up) => { const [x, z] = f.P(u, o); return [x, landAt(x, z) + up, z]; };
    const flat = (u0, u1, o0, o1, up, col) => { const p = [pt(u0, o1, up), pt(u1, o1, up), pt(u1, o0, up), pt(u0, o0, up)]; B.quad('verge', p, p.map(uv), col); };
    for (let u = -X; u < X - .1; u += f.w / 3) for (let o = -Z; o < Z - .1; o += f.d / 3) flat(u, u + f.w / 3, o, o + f.d / 3, .035, mul(soil, .93 + r() * .14));
    for (let o = -Z + .8; o < Z - .6; o += f.kind === 'nadas' ? 1.1 : 1.5) for (let u = -X + .6; u < X - .6; u += 4) { const u1 = min(u + 4, X - .6), c = mul(crop, .85 + r() * .3), h = f.kind === 'sebze' ? .22 : f.kind === 'bugday' ? .42 : .08;
      const a = pt(u, o - .28, .02), b = pt(u1, o - .28, .02), m = pt(u, o, h), n = pt(u1, o, h), d = pt(u, o + .28, .02), e = pt(u1, o + .28, .02);
      B.quad('verge', [d, e, n, m], [d, e, n, m].map(uv), c); B.quad('verge', [m, n, b, a], [m, n, b, a].map(uv), mul(c, .8)); }
    const wood = rgb('#6b4a30'), q2 = rng(f.seed + 11);
    for (const [u0, o0, u1, o1] of [[-X, -Z, X, -Z], [X, -Z, X, Z], [X, Z, -X, Z], [-X, Z, -X, -Z]]) { const len = hypot(u1 - u0, o1 - o0), n = Math.ceil(len / 2.6);
      for (let k = 0; k < n; k++) { const a = pt(u0 + (u1 - u0) * k / n, o0 + (o1 - o0) * k / n, 0), b = pt(u0 + (u1 - u0) * (k + 1) / n, o0 + (o1 - o0) * (k + 1) / n, 0);
        const tall = .7 + q2() * .45; B.at(0, 0, 0).box('verge', a[0], a[1] + tall / 2 - .02, a[2], .1 + q2() * .05, tall, .1 + q2() * .05, mul(wood, .75 + q2() * .5));
        for (const h of [.35, .65]) { if (q2() < .22) continue; const ya = h + (q2() - .5) * .22, yb = h + (q2() - .5) * .22, q = [[a[0], a[1] + ya, a[2]], [b[0], b[1] + yb, b[2]], [b[0], b[1] + yb + .07, b[2]], [a[0], a[1] + ya + .07, a[2]]]; B.quad('verge', q, q.map(uv), mul(wood, .75 + q2() * .5)); } } }
    if (f.kind === 'bugday') for (let k = 0, n = 1 + floor(r() * 3); k < n; k++) { const [x, y, z] = pt(X - 2.5 - k * 3.2, -Z + 2.4, 0), col = rgb('#d3b35c'); B.at(0, 0, 0).cyl('verge', x, y, z, 1.2, 1.05, 1.1, col, 9); B.cyl('verge', x, y + 1.1, z, 1.05, .08, 1.2, mul(col, .9), 9); } }
  const water = keepDry(new THREE.MeshStandardMaterial({ color: 0x3c2e1e, roughness: .2, metalness: .12, envMapIntensity: .55, side: THREE.DoubleSide }));
  B.flush({ lane: { mat, far: 1400, cast: false }, verge: { mat: dirt, far: 700, cast: false }, puddle: { mat: water, far: 500, cast: false }, grit: { mat: dirt, far: 230, cast: false } });
}
