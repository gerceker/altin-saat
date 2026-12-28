/* Binaların çizimi. drawNear: tam ayrıntı (yaklaşınca kurulur). drawFar: aynı planın hafif hâli (şehrin her yerinde durur). */
import * as THREE from 'three';
import { min, max, abs, hypot, floor, rng } from './utils.js';
import { rgb, mul } from './batch.js';
import { face, pane, window_, balcony, pot, flowers, ball, blob, airCon, dish, planterBox } from './facadekit.js';
import { GF, FH, DEPTH, SET, TRIM, STONE } from './houses.js';

const pick = (r, list) => list[floor(r() * list.length)];
const luminance = c => .21 * c[0] + .72 * c[1] + .07 * c[2];
/** Dükkânın camdan görünen içi (facadekit INTERIOR). */
const INSIDE = { kitap: 0, kirtasiye: 0, firin: 1, pastane: 2, cay: 2, kahve: 2, borek: 2, ciborek: 2, lokanta: 2, doner: 2, kofte: 2, dondurma: 2, terzi: 3, giyim: 3, gelinlik: 3, temizleme: 3, berber: 4, kuafor: 4,
  tuhafiye: 5, tursu: 5, seker: 5, luletasi: 5, seramik: 5, zuccaciye: 5, baharat: 5, kuruyemis: 5, sarkuteri: 5, eczane: 6, kasap: 13, balik: 6, optik: 6, telefon: 6, elektrik: 7, hali: 8, yorgan: 8,
  saat: 9, foto: 9, emlak: 9, sigorta: 9, cilingir: 9, bisiklet: 9, manav: 10, bakkal: 10, kundura: 10, nalbur: 10, oyuncak: 10, pet: 10, antika: 10, muzik: 11, cicek: 12 };
/* --- Dükkân önü eşyaları (o: 0,08 … 0,9) --- */
function crates(F, u, r, kinds = ['#e8821e', '#c2231c', '#5c8a2a', '#e8c22a', '#7a2440', '#d9a441']) {
  const wood = rgb('#a9804d');
  for (let k = 0; k < 3; k++) { const a = u + k * .62, c = rgb(kinds[floor(r() * kinds.length)]);
    for (const du of [0, .52]) F.box('frame', a + du, a + du + .03, 0, .5, .12, .66, wood, ''); F.box('frame', a, a + .55, .34, .5, .63, .66, wood, ''); F.box('frame', a, a + .55, .34, .42, .12, .15, wood, ''); F.box('frame', a + .03, a + .52, .34, .38, .15, .63, wood, 'b');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) ball(F, a + .08 + i * .098 + (r() - .5) * .02, .44 + (4 - j) * .012 + (r() - .5) * .02, .19 + j * .098, .056, mul(c, .8 + r() * .45), r); }
}
function table(F, u, o, r, col, cloth) {
  const [x, , z] = F.p(u, 0, o), B = F.B; B.cyl('iron', x, 0, z, .17, .03, .05, col, 10); B.cyl('iron', x, .05, z, .025, .025, .66, col, 6); B.cyl('frame', x, .71, z, .3, .3, .035, cloth, 14);
  if (r() < .7) { const [a, , b] = F.p(u + .08, 0, o - .05); B.cyl('trim', a, .745, b, .028, .036, .09, rgb('#b8452a'), 7); }
  for (const side of [-1, 1]) { const a = u + side * .48; F.box('frame', a - .17, a + .17, .43, .48, o - .17, o + .17, col, ''); F.box('frame', a + side * .14, a + side * .17, .48, .9, o - .17, o + .17, col, '');
    for (const du of [-.14, .14]) for (const dz of [-.14, .14]) F.box('iron', a + du - .013, a + du + .013, 0, .43, o + dz - .013, o + dz + .013, col, 'td'); }
}
function buckets(F, u, r) {
  for (let k = 0; k < 6; k++) { const a = u + k * .3, o = k % 2 ? .62 : .3, h = k % 2 ? .2 : .42; if (k % 2 === 0) F.box('frame', a - .14, a + .14, .0, .22, o - .14, o + .14, rgb('#8a6a48'), '');
    const [x, , z] = F.p(a, 0, o), y = h - .2 + (k % 2 ? 0 : 0); F.B.cyl('trim', x, max(0, y), z, .09, .125, .28, rgb(pick(r, ['#8d9499', '#3c5a4a', '#7a7f84'])), 9);
    blob(F, a, max(0, y) + .36, o, .14, rgb('#3f6230'), r, .8); flowers(F, a, max(0, y) + .4, o, .26, .24, 16, r); }
}
function aboard(F, u, col, r) {                                          // kaldırımda ayaklı yazı tahtası
  const o = .55; F.quad('frame', [u - .28, .06, o + .22], [u + .28, .06, o + .22], [u + .28, .86, o + .02], [u - .28, .86, o + .02], col);
  F.quad('frame', [u + .28, .06, o - .18], [u - .28, .06, o - .18], [u - .28, .86, o + .02], [u + .28, .86, o + .02], col);
  for (let k = 0; k < 4; k++) { const y = .66 - k * .13, z = o + .235 - y * .25; F.quad('frame', [u - .2, y, z], [u - .2 + .16 + r() * .24, y, z], [u - .2 + .16 + r() * .24, y + .04, z - .01], [u - .2, y + .04, z - .01], rgb('#efeade')); }
}
function freezer(F, u) {
  F.box('frame', u, u + .95, 0, .86, .1, .72, rgb('#eef0ee'), ''); F.box('frame', u - .01, u + .96, .86, .92, .09, .73, rgb('#3b6fb0'), ''); F.box('frame', u + .06, u + .89, .42, .7, .722, .73, rgb('#c2332b'), 'b');
  F.rect('clear', u + .05, .93, u + .9, .95, .7, [1, 1, 1]);
}
const PROPS = {
  manav: (F, a, b, r) => { crates(F, a + .1, r); if (b - a > 3.6) crates(F, b - 2.0, r); },
  bakkal: (F, a, b, r) => { freezer(F, a + .15); for (let k = 0; k < 3; k++) { const [x, , z] = F.p(b - .35 - k * .34, 0, .4); F.B.cyl('trim', x, 0, z, .14, .14, .42, rgb('#4f93c9'), 10); F.B.cyl('trim', x, .42, z, .14, .045, .09, rgb('#4f93c9'), 10); F.B.cyl('trim', x, .51, z, .045, .045, .05, rgb('#e8e8e8'), 8); } },
  firin: (F, a, b, r) => { const u = a + .2; F.box('frame', u, u + 1.1, .0, .06, .15, .65, rgb('#6b4526'), ''); for (const [y, d] of [[.34, 0], [.68, .08]]) { F.box('frame', u, u + 1.1, y, y + .04, .15 + d, .6 - d, rgb('#8a5a30'), ''); for (let k = 0; k < 9; k++) ball(F, u + .1 + k * .112, y + .1, .34 + (r() - .5) * .12, .085, mul(rgb('#d99a48'), .75 + r() * .5), r, .62); } for (const du of [0, 1.06]) F.box('frame', u + du, u + du + .04, 0, .74, .2, .24, rgb('#6b4526'), ''); },
  cicek: (F, a, b, r) => { buckets(F, a + .2, r); if (b - a > 4) buckets(F, b - 1.9, r); pot(F, b - .2, 0, .3, r, 2); },
  cay: (F, a, b, r) => { const c = rgb('#5a3d24'); table(F, a + .85, .48, r, c, rgb('#c9b08a')); if (b - a > 3.4) table(F, b - .85, .46, r, c, rgb('#c9b08a')); },
  kahve: (F, a, b, r) => { table(F, a + .85, .48, r, rgb('#2e2a28'), rgb('#e8e2d4')); if (b - a > 4) table(F, b - .85, .46, r, rgb('#2e2a28'), rgb('#e8e2d4')); pot(F, a + .12, 0, .2, r, 1.8); },
  pastane: (F, a, b, r) => { table(F, a + .85, .48, r, rgb('#e9e4da'), rgb('#e8a8b8')); pot(F, b - .2, 0, .25, r, 2); pot(F, b - .55, 0, .2, r, 1.3); },
  lokanta: (F, a, b, r) => { const c = rgb('#6a3a22'); table(F, a + .85, .48, r, c, rgb('#b8382a')); aboard(F, b - .45, rgb('#2c3b30'), r); },
  borek: (F, a, b, r) => { table(F, a + .85, .48, r, rgb('#7a5a36'), rgb('#efe7d0')); },
  ciborek: (F, a, b, r) => { const c = rgb('#7a4a2a'); table(F, a + .85, .46, r, c, rgb('#c2452e')); if (b - a > 3.4) table(F, b - .85, .5, r, c, rgb('#c2452e')); },
  doner: (F, a, b, r) => { table(F, b - .85, .48, r, rgb('#2a2a2c'), rgb('#d0a040')); aboard(F, a + .4, rgb('#3a1c14'), r); },
  kofte: (F, a, b, r) => { table(F, a + .85, .48, r, rgb('#4a3020'), rgb('#efe4d0')); pot(F, b - .2, 0, .3, r, 1.7); },
  dondurma: (F, a, b, r) => { freezer(F, a + .2); table(F, b - .85, .48, r, rgb('#e8f0f4'), rgb('#4aa8d0')); },
  kitap: (F, a, b, r) => { const u = a + .15; F.box('frame', u, u + 1.3, .7, .74, .15, .7, rgb('#6b4a30'), ''); for (const du of [.04, 1.22]) F.box('frame', u + du, u + du + .05, 0, .7, .2, .65, rgb('#6b4a30'), ''); for (let k = 0; k < 8; k++) for (let j = 0, h = .74, n = 1 + floor(r() * 4); j < n; j++, h += .045) F.box('frame', u + .06 + k * .15, u + .19 + k * .15, h, h + .04, .24 + r() * .06, .56 + r() * .08, rgb(pick(r, ['#7a2a22', '#24466a', '#2f5a3a', '#c9a44a', '#e6dcc4', '#4a3a5a'])), 'd'); },
  kirtasiye: (F, a, b, r) => { aboard(F, a + .45, rgb('#1c4f9c'), r); for (let k = 0; k < 5; k++) { const [x, , z] = F.p(b - .5 + (r() - .5) * .14, 0, .35 + (r() - .5) * .14); F.B.cyl('frame', x, 0, z, .028, .028, .95 + r() * .2, rgb(pick(r, ['#c2332b', '#2c6fb0', '#2f8a4a', '#e0a020'])), 6); } },
  hali: (F, a, b, r) => { const n = floor((b - a - .5) / 1.05), u0 = a + .1; F.box('frame', u0 - .08, u0 + n * 1.05, 1.86, 1.93, .1, .17, rgb('#6b4526'), ''); for (const u of [u0 - .06, u0 + n * 1.05 - .08]) F.box('frame', u, u + .05, 0, 1.86, .11, .16, rgb('#6b4526'), '');
    for (let k = 0; k < n; k++) { const u = u0 + k * 1.05, c = rgb(pick(r, ['#8a2a22', '#24466a', '#a8682a', '#4a5a34', '#6a2a4a'])), c2 = rgb('#e6d3a8'), top = 1.88, low = .2 + r() * .3, o = .18 + (k & 1) * .02, m = u + .45, mid = (top + low) / 2, hh = (top - low) / 2;
      const band = (i, col, dz) => F.rect('cloth', u + i, low + i, u + .9 - i, top - i, o + dz, col), diamond = (x, y, col, dz) => F.quad('cloth', [m - x, mid, o + dz], [m, mid - y, o + dz], [m + x, mid, o + dz], [m, mid + y, o + dz], col);
      band(0, c2, 0); band(.05, mul(c, .6), .002); band(.09, c2, .004); band(.12, c, .006); diamond(.28, hh * .62, c2, .008); diamond(.23, hh * .50, mul(c, .5), .01); diamond(.13, hh * .30, c2, .012); diamond(.07, hh * .17, c, .014);
      for (const [x, y] of [[.21, low + .21], [.69, low + .21], [.21, top - .21], [.69, top - .21]]) F.quad('cloth', [u + x - .06, y, o + .01], [u + x, y - .07, o + .01], [u + x + .06, y, o + .01], [u + x, y + .07, o + .01], c2);
      for (let x = u + .02; x < u + .89; x += .045) F.rect('cloth', x, low - .09, x + .018, low, o, c2); }
    for (let k = 0; k < 3; k++) { const [x, , z] = F.p(b - .18 - (k % 2) * .26, 0, .34 + k * .17); F.B.cyl('cloth', x, 0, z, .12, .12, .95 + r() * .4, rgb(pick(r, ['#7a2c24', '#2c4a6a', '#b07a3a'])), 12); } },
  tursu: (F, a, b, r) => jars(F, a, b, r, ['#8aa53a', '#d9662a', '#b9c24a', '#a8332c', '#6a8a2a']),
  baharat: (F, a, b, r) => sacks(F, a, r, ['#b8341c', '#d99a1c', '#6a7a2a', '#8a5a2a', '#c9b070']),
  kuruyemis: (F, a, b, r) => sacks(F, a, r, ['#b98a4a', '#8a5a30', '#d9c08a', '#6a3a1c', '#c9a050']),
  seker: (F, a, b, r) => jars(F, a, b, r, ['#e8a8b8', '#f2d27a', '#e88a4a', '#c9e0a0', '#e85a6a']),
  zuccaciye: (F, a, b, r) => pottery(F, a, r, ['#e8eef2', '#3d6c8c', '#d9a441', '#c2452e']),
  seramik: (F, a, b, r) => pottery(F, a, r, ['#b0673c', '#c98a5a', '#3f6a78', '#d9c6a4', '#8a4a2a']),
  luletasi: (F, a, b, r) => { aboard(F, a + .45, rgb('#d9d2c0'), r); pot(F, b - .2, 0, .3, r, 1.6); },
  nalbur: (F, a, b, r) => { for (let k = 0; k < 4; k++) { const u = a + .2 + k * .2; F.B.tube('frame', F.p(u, .28, .42), F.p(u + .03, 1.45, .06), .016, rgb('#b08a58'), 6); F.box('frame', u - .09, u + .09, 0, .3, .34, .52, rgb(k % 2 ? '#c9a24a' : '#7a2c24'), ''); }
    for (let k = 0; k < 4; k++) { const [x, , z] = F.p(b - .3 - (k % 2) * .34, 0, .3 + floor(k / 2) * .34); F.B.cyl('frame', x, 0, z, .12, .15, .3, rgb(pick(r, ['#c2332b', '#2c6fb0', '#2f8a4a', '#d9d9d6'])), 10); } },
  bisiklet: (F, a, b, r) => bicycle(F, a + .8, .45, rgb(pick(r, ['#c2332b', '#2c6fb0', '#2f8a4a']))),
  giyim: (F, a, b, r) => { mannequin(F, a + .35, .4, r, rgb(pick(r, ['#8a2a3a', '#24466a', '#3a5a3a']))); mannequin(F, b - .35, .4, r, rgb(pick(r, ['#d9a441', '#4a4a55', '#b0673c']))); },
  gelinlik: (F, a, b, r) => { mannequin(F, a + .4, .42, r, rgb('#f4f1ea'), .34); pot(F, b - .2, 0, .3, r, 1.8); },
  terzi: (F, a, b, r) => { mannequin(F, a + .35, .4, r, rgb('#a58a6a')); pot(F, b - .2, 0, .25, r, 1.2); },
  berber: (F, a, b, r) => { const u = a - .08, [x, , z] = F.p(u, 0, .14); for (let k = 0; k < 12; k++) F.B.cyl('lamp', x, 1.35 + k * .065, z, .075, .075, .065, rgb(['#c2231c', '#e8e8e8', '#2350a8', '#e8e8e8'][k % 4]), 12); F.B.cyl('iron', x, 1.29, z, .09, .09, .06, rgb('#b8bcc0'), 12); F.B.cyl('iron', x, 2.13, z, .09, .04, .09, rgb('#b8bcc0'), 12); },
  eczane: (F, a, b, r) => { const c = rgb('#16b04a'), u = b + .02; F.box('iron', u - .02, u + .02, 2.62, 2.66, 0, .2, rgb('#55585c'), 'b'); for (const s of [-.028, .028]) { F.box('lamp', u + s - .022, u + s + .022, 2.36, 2.94, .35, .53, c, ''); F.box('lamp', u + s - .022, u + s + .022, 2.56, 2.74, .17, .71, c, ''); } },
  kasap: (F, a, b, r) => { aboard(F, a + .45, rgb('#6a1a18'), r); },
  balik: (F, a, b, r) => { const u = a + .15; F.box('frame', u, u + 1.6, 0, .7, .1, .7, rgb('#d9dde0'), ''); F.quad('frame', [u + .04, .74, .66], [u + 1.56, .74, .66], [u + 1.56, .92, .12], [u + .04, .92, .12], rgb('#e8f4f8')); for (let k = 0; k < 22; k++) { const x = u + .14 + (k % 11) * .132, t = k < 11 ? .25 : .7; ball(F, x + (r() - .5) * .03, .93 - t * .18, .12 + t * .54, .06, rgb(pick(r, ['#9fb2bd', '#7d929e', '#c9a0a0'])), r, .45); } },
};
function jars(F, a, b, r, cols) { const u = a + .15; F.box('frame', u, u + 1.5, .5, .55, .1, .56, rgb('#8a6238'), ''); for (const du of [.03, 1.42]) F.box('frame', u + du, u + du + .05, 0, .5, .14, .52, rgb('#8a6238'), '');
  for (let k = 0; k < 8; k++) for (const o of [.22, .44]) { const [x, , z] = F.p(u + .12 + k * .18, 0, o), h = .2 + (o < .3 ? .09 : 0); F.B.cyl('frame', x, .55, z, .068, .068, h, rgb(pick(r, cols)), 9); F.B.cyl('frame', x, .55 + h, z, .048, .048, .035, rgb('#d9d4c6'), 8); } }
function sacks(F, a, r, cols) { for (let k = 0; k < 6; k++) { const u = a + .3 + (k % 3) * .48 + (k > 2 ? .22 : 0), o = k > 2 ? .68 : .28, [x, , z] = F.p(u, 0, o), h = k > 2 ? .34 : .52; F.B.cyl('trim', x, 0, z, .19, .21, h, rgb('#b59a70'), 11); F.B.cyl('trim', x, h, z, .23, .2, .05, rgb('#c9b088'), 11); ball(F, u, h + .03, o, .17, rgb(pick(r, cols)), r, .45); } }
function pottery(F, a, r, cols) { for (let k = 0; k < 7; k++) { const u = a + .25 + k * .26, o = k % 2 ? .55 : .25, [x, , z] = F.p(u, 0, o), h = .2 + r() * .3, c = rgb(pick(r, cols)); F.B.cyl('frame', x, 0, z, .07, .13, h * .55, c, 11); F.B.cyl('frame', x, h * .55, z, .13, .05, h * .35, c, 11); F.B.cyl('frame', x, h * .9, z, .05, .08, h * .18, c, 11); } }
function mannequin(F, u, o, r, dress, flare = .24) { const [x, , z] = F.p(u, 0, o), B = F.B; B.cyl('iron', x, 0, z, .16, .14, .04, rgb('#3a3c40'), 10); B.cyl('iron', x, .04, z, .018, .018, .5, rgb('#3a3c40'), 5); B.cyl('cloth', x, .5, z, flare, .11, .55, dress, 12); B.cyl('cloth', x, 1.05, z, .11, .17, .35, dress, 12); B.cyl('cloth', x, 1.4, z, .17, .05, .1, dress, 12); B.cyl('frame', x, 1.49, z, .045, .045, .08, rgb('#d9c0a4'), 8); ball(F, u, 1.66, o, .1, rgb('#d9c0a4'), r, 1.15); }
const WHEEL = new THREE.TorusGeometry(.3, .024, 6, 20).toNonIndexed();
function bicycle(F, u, o, col) {
  for (const du of [-.52, .52]) { F.B.geo('iron', WHEEL.clone().translate(...F.p(u + du, .325, o)), rgb('#1c1d1f')); }
  const P = (du, v) => F.p(u + du, v, o), t = (a, b) => F.B.tube('frame', a, b, .018, col, 6);
  t(P(-.52, .32), P(-.06, .3)); t(P(-.06, .3), P(-.2, .72)); t(P(-.2, .72), P(-.52, .32)); t(P(-.06, .3), P(.34, .7)); t(P(-.2, .7), P(.34, .7)); t(P(.34, .72), P(.52, .32)); t(P(.34, .72), P(.3, .88));
  F.box('frame', u - .3, u - .1, .73, .78, o - .05, o + .05, rgb('#22201e'), ''); F.B.tube('iron', F.p(u + .3, .88, o - .2), F.p(u + .3, .88, o + .2), .015, rgb('#222326'), 5);
}

function shopFront(F, a, b, shop, sign, st, r) {
  const [, , kind, , bg, , , awn, awnColor] = shop, inside = INSIDE[kind] ?? 10, mid = (a + b) / 2, frame = rgb(pick(r, ['#2f3236', '#e9e7e0', '#4e3220', '#23443c', '#5a2420', '#c9ccd0'])), base = rgb(pick(r, ['#5c5750', '#8a8378', '#3a3c40', '#a89a86', '#6d4a34', '#b9b4aa'])), D = .22, seed = r() * 97, stone = rgb(pick(r, ['#ded8ca', '#bdb5a6', '#8f8a82']));
  const left = r() < .5, da = left ? a : b - 1.08, db = da + 1.08, wa = left ? db : a, wb = left ? b : da;
  F.reveal(a, b, 0, 2.86, .36, stone);
  const glass = (u0, v0, u1, v1, o, key) => pane(F, u0, v0, u1, v1, o, 2, seed, v0, 4.2, inside, (u0 + u1) / 2 - mid);       // tek oda: bütün camlar aynı içeriyi gösterir
  /* vitrin */
  F.box('trim', wa, wb, 0, .46, -.3, -.07, base, 'b'); F.box('trim', wa - .02, wb + .02, .46, .52, -.3, -.02, rgb(STONE), 'b');
  glass(wa, .52, wb, 2.34, -D); glass(a, 2.4, b, 2.86, -D);
  F.box('frame', a, b, 2.33, 2.41, -D - .02, -D + .07, frame, 'blr');
  const m = max(1, Math.round((wb - wa) / 1.15));
  for (let k = 0; k <= m; k++) { const u = wa + k * (wb - wa - .06) / m; F.box('frame', u, u + .06, .52, 2.33, -D, -D + .06, frame, 'btd'); }
  F.box('frame', wa, wb, .52, .58, -D, -D + .06, frame, 'blr'); F.box('frame', wa, wb, 2.27, 2.33, -D, -D + .06, frame, 'blr');
  for (let k = 0, q = max(2, Math.round((b - a) / .9)); k <= q; k++) { const u = a + k * (b - a - .05) / q; F.box('frame', u, u + .05, 2.41, 2.86, -D, -D + .05, frame, 'btd'); }
  /* içeri çekik kapı */
  F.reveal(da, db, 0, 2.33, .34, mul(stone, .85), 'trim'); glass(da + .09, .3, db - .09, 2.24, -.33);
  F.box('frame', da, da + .09, 0, 2.33, -.34, -.27, frame, 'blrtd'); F.box('frame', db - .09, db, 0, 2.33, -.34, -.27, frame, 'blrtd'); F.box('frame', da + .09, db - .09, 2.24, 2.33, -.34, -.27, frame, 'blr'); F.box('frame', da + .09, db - .09, 0, .3, -.34, -.28, frame, 'blrd'); F.box('frame', da + .09, db - .09, 1.0, 1.07, -.34, -.27, frame, 'blr');
  const hu = left ? db - .2 : da + .17; F.box('iron', hu, hu + .028, .92, 1.34, -.25, -.22, rgb('#c9b27a'), '');
  F.box('trim', a - .05, b + .05, -.3, .012, -.36, .03, rgb('#8d877e'), 'b');                             // eşik taşı
  /* tabela */
  if (sign.style !== 'harf') { F.box('frame', a - .12, b + .12, 2.94, 3.55, 0, .09, mul(rgb(bg), .45)); F.rect('sign', a - .09, 2.97, b + .09, 3.52, .094, [1, 1, 1], sign.uv, [sign.lit, 0, 0, 0]);
    if (r() < .5) for (let u = a + .4; u < b - .2; u += max(1, (b - a - .8) / 2)) { F.box('iron', u - .012, u + .012, 3.59, 3.61, .09, .34, rgb('#2a2d31'), 'b'); F.box('lamp', u - .07, u + .07, 3.555, 3.595, .3, .4, rgb('#f4e2b8'), ''); } }
  else F.rect('sign', a - .09, 2.93, b + .09, 3.56, .035, [1, 1, 1], sign.uv, [.35, 0, 0, 0]);
  /* tente */
  const c = awn !== 'yok' && rgb(awnColor), top = 2.91;
  if (awn === 'cizgili' || awn === 'duz') { const out = .82 + r() * .12, low = 2.46, x0 = a - .1, x1 = b + .1, step = awn === 'duz' ? x1 - x0 : (x1 - x0) / Math.round((x1 - x0) / .3), alt = rgb('#efe9da');
    for (let u = x0, k = 0; u < x1 - .01; u += step, k++) { const e = min(x1, u + step), col = awn === 'cizgili' && k % 2 ? alt : c; F.quad('cloth', [u, low, out], [e, low, out], [e, top, .03], [u, top, .03], col); F.rect('cloth', u, low - .13, e, low, out, col);
      for (let v = u, q = awn === 'duz' ? Math.round(step / .3) : 1, ww = (e - u) / q; v < e - .01; v += ww) F.quad('cloth', [v + ww / 2, low - .2, out], [v + ww / 2, low - .2, out], [v + ww, low - .13, out], [v, low - .13, out], col); }
    for (const u of [x0, x1]) F.quad('cloth', [u, low, out], [u, top, .03], [u, low, .03], [u, low, .03], c); }
  else if (awn === 'sacak') { F.box('frame', a - .18, b + .18, 2.83, 2.92, 0, .85, c); F.box('trim', a - .2, b + .2, 2.915, 2.935, 0, .87, rgb('#d9d6cf'), 'bd'); for (const u of [a - .16, b + .16]) F.B.tube('iron', F.p(u, 3.48, .02), F.p(u, 2.92, .78), .012, rgb('#2a2d31'), 5); for (let u = a + .5; u < b - .2; u += 1.3) F.box('lamp', u - .06, u + .06, 2.805, 2.83, .45, .57, rgb('#f6e6c0'), 't'); }
  F.B.fine = true; PROPS[kind]?.(F, wa + .05, wb - .05, r);
  if (!['berber', 'eczane', 'manav', 'cicek', 'hali', 'balik'].includes(kind) && r() < .35) pot(F, left ? da - .18 : db + .18, 0, .2, r, 1.5);
  F.B.fine = false;
}

/** Sarmal garaj kapısı. */
function garageDoor(F, a, b, col) {
  F.reveal(a, b, 0, 2.55, .2, rgb('#b9b2a4'), 'trim');
  for (let y = 0, k = 0; y < 2.3; y += .115, k++) F.rect('frame', a, y, b, min(2.3, y + .108), -.16 + (k & 1) * .012, mul(col, k & 1 ? .84 : 1));
  F.rect('frame', a, 0, b, 2.3, -.19, mul(col, .5)); F.box('frame', a, b, 2.3, 2.55, -.2, -.03, mul(col, .8), 'blr');
  F.box('iron', (a + b) / 2 - .12, (a + b) / 2 + .12, .85, .9, -.15, -.11, rgb('#d0d2d4'), 'b');
  F.box('trim', a - .1, a, 0, 2.62, 0, .045, rgb('#d9d3c6')); F.box('trim', b, b + .1, 0, 2.62, 0, .045, rgb('#d9d3c6')); F.box('trim', a - .1, b + .1, 2.55, 2.66, 0, .07, rgb('#d9d3c6'));
}

/** Apartman girişi: geniş kanat, dar kanat, saçak, zil paneli, levha. */
function entrance(F, e, plate, s, r) {
  const a = e.u + .22, b = e.u + 1.68, { door, stone } = e, D = .34, seed = r() * 97;
  F.reveal(a, b, 0, 2.75, D, mul(stone, .9), 'trim');
  F.box('frame', a, b, 2.24, 2.32, -D, -D + .08, door, 'blr'); pane(F, a + .06, 2.32, b - .06, 2.69, -D + .01, 0, seed, 2.32, 2.5);
  F.box('frame', a, b, 2.69, 2.75, -D, -D + .08, door, 'blr');
  for (const x of [a, a + .5, b - .06]) F.box('frame', x, x + .06, 0, 2.69, -D, -D + .08, door, 'btd');
  for (const [p, q] of [[a + .06, a + .5], [a + .56, b - .06]]) { F.box('frame', p, q, 0, .85, -D, -D + .045, door, 'blr'); F.box('frame', p + .07, q - .07, .14, .72, -D + .045, -D + .062, mul(door, 1.25), 'b'); pane(F, p, .85, q, 2.24, -D + .012, 0, seed + p, .85, 2.5);
    for (let x = p + .1; x < q - .06; x += .13) F.box('iron', x, x + .014, .9, 2.2, -D + .03, -D + .045, rgb('#23252a'), 'btd'); for (const y of [1.3, 1.86]) F.box('iron', p, q, y, y + .016, -D + .03, -D + .048, rgb('#23252a'), 'blr'); }
  F.box('iron', a + .62, a + .65, .9, 1.35, -D + .08, -D + .12, rgb('#c9b27a'), '');
  F.box('trim', a - .14, a, 0, 2.75, 0, .05, stone); F.box('trim', b, b + .14, 0, 2.75, 0, .05, stone); F.box('trim', a - .14, b + .14, 2.75, 2.87, 0, .08, stone);
  F.box('frame', b + .015, b + .125, 1.2, 1.55, .05, .075, rgb('#b8bcc0'), 'b'); for (let k = 0; k < 8; k++) F.box('frame', b + .035 + (k % 2) * .045, b + .065 + (k % 2) * .045, 1.24 + floor(k / 2) * .07, 1.27 + floor(k / 2) * .07, .075, .082, rgb('#2a2c30'), 'b');
  if (r() < .5) { F.box('trim', a - .24, b + .24, 2.9, 3.0, 0, .75, rgb('#e4dfd2')); F.box('lamp', (a + b) / 2 - .12, (a + b) / 2 + .12, 2.86, 2.9, .28, .52, rgb('#f6e2b4'), 't'); }
  else { F.rect('clear', a - .2, 2.93, b + .2, 2.945, .62, [1, 1, 1]); F.quad('clear', [a - .2, 2.94, .62], [b + .2, 2.94, .62], [b + .2, 3.0, .02], [a - .2, 3.0, .02], [1, 1, 1]); for (const x of [a - .16, b + .16]) F.B.tube('iron', F.p(x, 2.75, .03), F.p(x, 2.95, .56), .016, s.iron, 5); F.box('lamp', b + .2, b + .32, 2.2, 2.44, 0, .11, rgb('#f6e2b4'), 'b'); }
  F.rect('sign', (a + b) / 2 - .72, 3.14, (a + b) / 2 + .72, 3.46, .03, [1, 1, 1], plate.uv, [plate.lit, 0, 0, 0]);
  if (r() < .75) { F.B.fine = true; pot(F, r() < .5 ? a - .3 : b + .34, 0, .22, r, 1.7); F.B.fine = false; }
}

/* --- Cumba: öne taşan kapalı çıkma, altında ahşap payandalar --- */
function cumba(F, { u0, u1, color: col }, s, r) {
  const cd = .72, v0 = GF - .1, v1 = GF + s.floors * FH, C = F.shift(cd), w = u1 - u0, holes = [], list = [];
  const wood = rgb('#4a2f1d');
  for (let f = 0; f < s.floors; f++) { const y = GF + f * FH; for (const c of w > 3.3 ? [u0 + w * .28, u0 + w * .72] : [u0 + w / 2]) { const ww = w > 3.3 ? min(1.05, w * .27) : min(1.6, w - .7); const h = { u0: c - ww / 2, u1: c + ww / 2, v0: y + .8, v1: y + 2.45 }; holes.push(h); list.push(h); } }
  C.wall(u0, u1, v0, v1, holes, col); for (const h of list) window_(C, h.u0, h.v0, h.u1, h.v1, { ...s.win, D: .14, shutter: w > 3.3 ? null : s.win.shutter }, r);
  for (const side of [-1, 1]) { const S = F.flank(side < 0 ? u0 : u1, side, cd), hs = []; for (let f = 0; f < s.floors; f++) hs.push({ u0: .16, u1: cd - .12, v0: GF + f * FH + .8, v1: GF + f * FH + 2.45 });
    S.wall(0, cd, v0, v1, hs, col); for (const h of hs) window_(S, h.u0, h.v0, h.u1, h.v1, { frame: s.win.frame, reveal: s.win.reveal, stone: s.win.stone, D: .07, grid: s.win.grid, leaves: 1 }, r); }
  F.quad('trim', [u0, v0, 0], [u1, v0, 0], [u1, v0, cd], [u0, v0, cd], mul(col, .8));
  const trim = rgb(s.style === 'odun' ? '#f4f0e6' : TRIM);
  F.box('trim', u0 - .06, u1 + .06, v0 - .02, v0 + .14, 0, cd + .07, trim);
  for (let f = 1; f < s.floors; f++) F.box('trim', u0 - .04, u1 + .04, GF + f * FH - .06, GF + f * FH + .08, 0, cd + .05, trim);
  for (const x of [u0, u1 - .09]) F.box('trim', x - .015, x + .105, v0 + .14, v1, cd - .09, cd + .02, trim, 'bt');
  for (const x of [u0 + .14, u0 + w / 2, u1 - .14]) { F.box('frame', x - .065, x + .065, v0 - .1, v0 - .02, 0, cd - .1, wood); F.box('frame', x - .05, x + .05, v0 - .145, v0 - .1, 0, cd * .45, mul(wood, .8)); }        // alt yüzü tabelanın üstünde kalır
  if (!s.tiled) F.box('trim', u0 - .12, u1 + .12, v1, v1 + .16, 0, cd + .14, trim);
}

/* --- Çatı --- */
function roof(F, s, p, r) {
  const d = DEPTH, nl = !p.eaveL, nr = !p.eaveR;
  const w = s.w, H = s.H, X = w;
  if (s.tiled) {
    const e = s.style === 'odun' ? .78 : .52, el = nl ? 0 : e, er = nr ? 0 : e, rise = d * .5 * .46, eave = rgb(s.style === 'odun' ? '#6a4a32' : '#d9d3c4'), tint = mul([1, 1, 1], p.roofTint);
    const hl = nl ? 0 : min(d / 2, X / 2 - .5), hr = nr ? 0 : min(d / 2, X / 2 - .5), L = [hl, H + rise, -d / 2], R = [X - hr, H + rise, -d / 2], S = hypot(d / 2 + e, rise), y = H + .02;
    F.quad('tile', [-el, y, e], [X + er, y, e], R, L, tint, [[-el, 0], [X + er, 0], [X - hr, S], [hl, S]]);
    F.quad('tile', [X + er, y, -d - e], [-el, y, -d - e], L, R, tint, [[-er, 0], [X + el, 0], [X - hl, S], [hr, S]]);
    if (!nr) F.quad('tile', [X + er, y, e], [X + er, y, -d - e], R, R, tint, [[0, 0], [d + 2 * e, 0], [d / 2 + e, S], [d / 2 + e, S]]); else F.quad('wall', [X, H, 0], [X, H, -d], R, R, s.wall, [[0, H], [d, H], [d / 2, H + rise], [d / 2, H + rise]]);
    if (!nl) F.quad('tile', [-el, y, -d - e], [-el, y, e], L, L, tint, [[0, 0], [d + 2 * e, 0], [d / 2 + e, S], [d / 2 + e, S]]); else F.quad('wall', [0, H, -d], [0, H, 0], L, L, s.wall, [[0, H], [d, H], [d / 2, H + rise], [d / 2, H + rise]]);
    F.box('trim', -el, X + er, H - .11, H, 0, e, eave, 'b'); F.box('trim', -el, X + er, H - .11, H, -d - e, -d, eave, 'f');
    if (el) F.box('trim', -el, 0, H - .11, H, -d, 0, eave, 'bf'); if (er) F.box('trim', X, X + er, H - .11, H, -d, 0, eave, 'bf');
    F.box('frame', -el, X + er, H - .06, H + .025, e - .02, e + .09, rgb('#6f6258'));                       // yağmur oluğu
    if (s.style === 'odun') for (let x = .3; x < X; x += max(1.2, X / 8)) { const wood = rgb('#5a3b26'); F.box('frame', x - .045, x + .045, H - .62, H - .11, 0, .05, wood); F.B.tube('frame', F.p(x, H - .55, .03), F.p(x, H - .13, e - .2), .038, wood, 5); }
    for (let k = 0, n = 1 + floor(r() * 2); k < n; k++) { const x = 1.2 + r() * (X - 2.4), o = -d * (.25 + r() * .2), yy = H + rise * (-o) / (d / 2) * .9; F.box('wall', x - .22, x + .22, yy - .2, yy + .95, o - .22, o + .22, rgb('#c9b8a0'), ''); F.box('trim', x - .28, x + .28, yy + .95, yy + 1.04, o - .28, o + .28, rgb('#7a6a5c'), ''); }
    return;
  }
  F.quad('trim', [0, H, 0], [X, H, 0], [X, H, -d], [0, H, -d], rgb('#6e6a64'));
  F.box('wall', 0, X, H, H + .62, -.18, 0, s.wall, 'd'); F.box('wall', 0, X, H, H + .62, -d, -d + .18, s.wall, 'd'); F.box('wall', 0, .18, H, H + .62, -d + .18, -.18, s.wall, 'bfd'); F.box('wall', X - .18, X, H, H + .62, -d + .18, -.18, s.wall, 'bfd');
  const cap = rgb('#d9d4c7'); F.box('trim', -.04, X + .04, H + .62, H + .7, -.23, .06, cap, ''); F.box('trim', -.04, X + .04, H + .62, H + .7, -d - .05, -d + .23, cap, ''); F.box('trim', -.04, .23, H + .62, H + .7, -d + .23, -.23, cap, 'bf'); F.box('trim', X - .23, X + .04, H + .62, H + .7, -d + .23, -.23, cap, 'bf');
  const su = p.stair; F.box('wall', su, su + 2.3, H, H + 2.25, -d + 1.2, -d + 3.6, s.wall, 'd'); F.box('trim', su - .12, su + 2.42, H + 2.25, H + 2.38, -d + 1.08, -d + 3.72, cap, ''); F.box('frame', su + .65, su + 1.55, H, H + 1.95, -d + 3.6, -d + 3.63, rgb('#6a5240'), 'b');
  for (let k = 0, n = 1 + floor(r() * 2.6), x = .5; k < n && x < X - 2; k++, x += 2.1 + r() * 1.2) { const o = -1.6 - r() * 2.4, steel = rgb('#c8ccd0');   // güneş enerjisi: depo ve eğik panel
    F.B.tube('frame', F.p(x, H + 1.28, o - .5), F.p(x + 1.35, H + 1.28, o - .5), .27, steel, 12);
    F.quad('frame', [x, H + .22, o + .72], [x + 1.35, H + .22, o + .72], [x + 1.35, H + 1.0, o - .24], [x, H + 1.0, o - .24], rgb('#1d2c4c'));
    for (const a of [x + .45, x + .9]) F.quad('frame', [a, H + .235, o + .725], [a + .025, H + .235, o + .725], [a + .025, H + 1.015, o - .235], [a, H + 1.015, o - .235], rgb('#8a93a4'));
    for (const a of [x + .08, x + 1.24]) { F.box('iron', a, a + .04, H, H + 1.05, o - .42, o - .38, rgb('#55585c'), ''); F.box('iron', a, a + .04, H, H + .26, o + .68, o + .72, rgb('#55585c'), ''); } }
  for (let k = 0, n = floor(r() * 3); k < n; k++) dish(F, .7 + r() * (X - 1.4), H + 1.15, -.35, r);
  for (let k = 0, n = floor(r() * 3); k < n; k++) { const x = .6 + r() * (X - 1.2), o = -d * (.55 + r() * .3); F.box('wall', x - .2, x + .2, H, H + .8 + r() * .4, o - .2, o + .2, rgb('#c2b4a0'), 'd'); }
  if (r() < .6) { const x = su + 1.1, o = -d + 2.4; F.B.tube('iron', F.p(x, H + 2.38, o), F.p(x, H + 4.1, o), .018, rgb('#55585c'), 5); for (const y of [3.6, 3.85, 4.05]) F.B.tube('iron', F.p(x - .3, H + y, o), F.p(x + .3, H + y, o), .009, rgb('#55585c'), 4); }
}


/** Bir binanın tam ayrıntılı hâli. signs: parçanın tabela atlası. Adım adım çizilir (yield), tek karede takılma olmasın. */
export function* drawNear(B, h, signs) {
  const s = h.d, p = h.plan, r = rng(h.seed), w = s.w, d = DEPTH, H = s.H, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0), holes = [], low = [], bw = w / s.n;
  for (const e of p.low) {
    low.push(e);
    if (e.t === 'door') entrance(F, e, signs.plate(e.name, e.no), s.bal, r);
    else if (e.t === 'garage') garageDoor(F, e.u0, e.u1, e.color);
    else if (e.t === 'shop') shopFront(F, e.u0, e.u1, e.shop, signs.shop(e.shop, e.u1 - e.u0 + .18, e.shop[3] === 'harf' ? .63 : .55, luminance(s.ground) > .22), s, r);
    else { window_(F, e.u0, e.v0, e.u1, e.v1, { ...s.win, roller: false, shutter: null, surround: s.win.surround || rgb(TRIM), transom: false }, r); const iron = s.bal.iron;
      for (let u = e.u0 + .07; u < e.u1 - .03; u += .135) F.box('iron', u - .008, u + .008, e.v0 - .02, e.v1 + .02, .045, .062, iron, 'b'); for (const v of [e.v0 + .12, (e.v0 + e.v1) / 2, e.v1 - .12]) F.box('iron', e.u0 - .02, e.u1 + .02, v, v + .018, .045, .066, iron, 'b');
      if (r() < .55) { F.B.fine = true; planterBox(F, e.u0 + .05, e.u1 - .05, e.v0 - .06, .1, r); F.B.fine = false; } }
    yield;
  }
  const acAt = floor(r() * s.floors), open = s.win;
  for (const e of p.up) {
    if (e.t === 'cumba') cumba(F, e, s, r);
    else if (e.t === 'win') { holes.push(e); window_(F, e.u0, e.v0, e.u1, e.v1, open, r); const c = (e.u0 + e.u1) / 2;
      if (!open.shutter && e.f === acAt && r() < .5) airCon(F, c + (r() < .5 ? -1 : 1) * min(.2, (e.u1 - e.u0) / 4), GF + e.f * FH + .06, r);
      if (r() < .12 && !e.narrow) { F.B.fine = true; planterBox(F, e.u0 + .06, e.u1 - .06, e.v0 - .25, .11, r); F.B.fine = false; } }
    else { const { dh, extra, left, right, y0, shut } = e;
      if (!shut) { holes.push(dh, ...extra); window_(F, dh.u0, dh.v0, dh.u1, dh.v1, { ...open, door: true, surround: null, cap: false, shutter: null, grid: false, transom: false, leaves: 1 }, r); for (const x of extra) window_(F, x.u0, x.v0, x.u1, x.v1, { ...open, shutter: null }, r); if (r() < .22) airCon(F, extra[0] ? (extra[0].u0 + extra[0].u1) / 2 : right - .5, y0 + .16, r); }
      balcony(F, left, right, y0, s.bal.depth, { ...s.bal, closed: shut }, r); }
    yield;
  }
  /* --- ön duvar --- */
  F.wall(0, w, 0, GF, low, s.ground);
  F.wall(0, w, GF, H, holes, s.wall);
  if (s.style === 'modern') { const k = s.pattern.indexOf('W'), o = holes.find(o => o.u0 > k * bw && o.u1 < (k + 1) * bw);       // pencereli bir aksta boydan boya ahşap kaplama
    if (k >= 0 && o) { const x0 = o.u0 - .16, x1 = o.u1 + .16, sill = (o.v0 - GF) % FH, top = (o.v1 - GF) % FH, wood = rgb(pick(r, ['#9a6a42', '#6e4a30', '#4a4e54', '#b98a58']));
      const board = (p, q, a, b) => { if (b - a < .05) return; for (let x = p, i = 0; x < q - .02; x += .15, i++) F.box('frame', x, min(q, x + .138), a, b, 0, .03 + (i & 1) * .006, mul(wood, .88 + ((i * 37) % 5) * .06), 'b'); };
      board(x0, x1, GF + .1, GF + sill - .08); for (let f = 0; f < s.floors; f++) { const y = GF + f * FH; board(x0, x1, y + top + .02, f === s.floors - 1 ? H - .28 : y + FH + sill - .08); board(x0, o.u0, y + sill, y + top); board(o.u1, x1, y + sill, y + top); } } }
  /* taban taşı: dükkân ve kapı boşluklarının arasında */
  { let u = 0; for (const o of [...low].sort((a, b) => a.u0 - b.u0).filter(o => o.v0 < .3).concat({ u0: w, u1: w })) { if (o.u0 - u > .12) F.box('trim', u, o.u0, -.35, .34, 0, .045, mul(s.ground, .55)); u = o.u1; } }
  /* silmeler, köşe taşları, yağmur borusu */
  const band = rgb(s.style === 'odun' ? '#f4f0e6' : TRIM);
  F.box('trim', -.01, w + .01, GF - .06, GF + .07, 0, .1, band);
  if (s.style !== 'balkon' || r() < .4) for (let f = 1; f < s.floors; f++) { if (s.style === 'modern') continue; F.box('trim', 0, w, GF + f * FH - .03, GF + f * FH + .05, 0, .04, band); }
  F.box('trim', -.02, w + .02, H - .26, H - .1, 0, .12, band); F.box('trim', -.03, w + .03, H - .1, H, 0, .19, band);
  if (s.style === 'odun' || s.style === 'cumba') for (const [a, b] of [[0, .2], [w - .2, w]]) F.box('trim', a, b, GF + .07, H - .26, 0, .05, band, 'btd');
  else F.box('trim', w - .09, w, 0, H - .26, 0, .02, mul(s.wall, .8), 'btd');
  const pipe = r() < .5 ? .2 : w - .2; F.B.tube('frame', F.p(pipe, .1, .12), F.p(pipe, H - .2, .12), .045, rgb('#8c8a84'), 7); for (let v = 1.2; v < H - 1; v += 2.4) F.box('iron', pipe - .06, pipe + .06, v, v + .03, .06, .18, rgb('#55585c'), '');
  yield;
  /* --- yan ve arka duvarlar --- */
  for (const q of p.sides) {
    const S = q.side < 0 ? face(B, -w / 2, -d, 0, 1) : face(B, w / 2, 0, 0, -1), col = mul(s.wall, .96);
    S.wall(0, d, -.35, GF, q.ground, q.nh ? col : s.ground); S.wall(0, d, GF, H, q.upper, col);
    for (const o of q.ground.concat(q.upper)) window_(S, o.u0, o.v0, o.u1, o.v1, { ...s.win, D: .16, shutter: null, cap: false }, r);
    if (!q.nh) { S.box('trim', 0, d, GF - .06, GF + .07, 0, .07, band); S.box('trim', 0, d, H - .14, H, 0, .12, band); if (r() < .6) for (let f = 0; f < s.floors; f += 2) airCon(S, d * .38, GF + f * FH + .5, r); }
  }
  { const S = face(B, w / 2, -d, -1, 0); S.rect('wall', 0, -.35, w, H, 0, mul(s.wall, .9)); for (let f = 0; f < s.floors; f++) for (let k = 0; k < 3; k++) { const c = (k + .5) * w / 3; pane(S, c - .55, GF + f * FH + .95, c + .55, GF + f * FH + 2.4, .012, 0, r() * 97, .95); S.box('trim', c - .62, c + .62, GF + f * FH + .88, GF + f * FH + .95, 0, .08, rgb(STONE)); } }
  yield;
  roof(F, s, p, r);
  /* dükkân önü döşemesi: kaldırımdan cepheye */
  F.quad('paver', [0, .004, SET - .9], [w, .004, SET - .9], [w, .004, 0], [0, .004, 0], mul(rgb(pick(r, ['#c4beb2', '#b0aba2', '#cbbfae', '#a8a6a2'])), .74), [[0, 0], [w, 0], [w, SET - .9], [0, SET - .9]]);
}

/* --- Uzak hâl: boşluksuz duvar, düz pencere, balkon ve çatı siluetleri --- */
export function drawFar(B, h) {
  const s = h.d, p = h.plan, w = s.w, d = DEPTH, H = s.H, F = face(B.at(h.x, h.y, h.z, h.yaw), -w / 2, 0, 1, 0);
  let seed = h.seed % 89;
  const win = (G, o, frame = s.frame, out = .04) => { G.rect('wall', o.u0 - .08, o.v0 - .08, o.u1 + .08, o.v1 + .08, out, frame); pane(G, o.u0, o.v0, o.u1, o.v1, out + .03, 0, seed += 7.3, .9); };
  const band = rgb(s.style === 'odun' ? '#f4f0e6' : TRIM);
  F.rect('wall', 0, 0, w, GF, 0, s.ground); F.rect('wall', 0, GF, w, H, 0, s.wall);
  F.box('wall', 0, w, GF - .06, GF + .08, 0, .1, band, 'blr'); F.box('wall', -.02, w + .02, H - .24, H, 0, .16, band, 'b');
  for (const e of p.low) {
    if (e.t === 'door') { F.rect('wall', e.u0 - .14, 0, e.u1 + .14, e.v1 + .12, .03, e.stone); F.rect('wall', e.u0, 0, e.u1, e.v1, .06, e.door); }
    else if (e.t === 'garage') F.rect('wall', e.u0, 0, e.u1, e.v1, .03, e.color);
    else if (e.t === 'gwin') win(F, e);
    else { const [, , , style, bg, fg, , awn, awnColor] = e.shop;
      F.rect('wall', e.u0, 0, e.u1, 2.86, .03, rgb('#4a4640')); pane(F, e.u0 + .12, .5, e.u1 - .12, 2.74, .07, 2, seed += 7.3, .5, 4.2, 10);
      F.rect('wall', e.u0 - .09, 2.97, e.u1 + .09, 3.52, .08, style === 'harf' ? mul(rgb(fg), 1) : rgb(bg));
      if (awn !== 'yok') { const c = rgb(awnColor); if (awn === 'sacak') F.box('wall', e.u0 - .18, e.u1 + .18, 2.83, 2.93, 0, .85, c, 'b'); else { F.quad('wall', [e.u0 - .1, 2.46, .85], [e.u1 + .1, 2.46, .85], [e.u1 + .1, 2.91, .04], [e.u0 - .1, 2.91, .04], c); F.rect('wall', e.u0 - .1, 2.33, e.u1 + .1, 2.46, .85, c); } } }
  }
  for (const e of p.up) {
    if (e.t === 'win') { win(F, e); if (s.win.shutter) for (const [a, b] of [[e.u0 - .13 - (e.u1 - e.u0) / 2, e.u0 - .13], [e.u1 + .13, e.u1 + .13 + (e.u1 - e.u0) / 2]]) F.rect('wall', a, e.v0, b, e.v1, .06, s.win.shutter); }
    else if (e.t === 'cumba') { const cd = .72, v0 = GF - .1, v1 = GF + s.floors * FH, cw = e.u1 - e.u0, C = F.shift(cd);
      F.box('wall', e.u0, e.u1, v0, v1, 0, cd, e.color, 'b'); C.box('wall', e.u0 - .06, e.u1 + .06, v0 - .02, v0 + .14, -cd, .07, band, 'b');
      for (let f = 0; f < s.floors; f++) for (const c of cw > 3.3 ? [e.u0 + cw * .28, e.u0 + cw * .72] : [e.u0 + cw / 2]) { const ww = cw > 3.3 ? min(1.05, cw * .27) : min(1.6, cw - .7); win(C, { u0: c - ww / 2, u1: c + ww / 2, v0: GF + f * FH + .8, v1: GF + f * FH + 2.45 }); }
      if (!s.tiled) F.box('wall', e.u0 - .12, e.u1 + .12, v1, v1 + .16, 0, cd + .14, band, 'b'); }
    else { const { left: a, right: b, y0: v, shut } = e, dp = s.bal.depth, rail = s.bal.rail;
      F.box('wall', a, b, v - .19, v + .02, 0, dp, s.bal.slab, 'b');
      const around = (v0, v1, col) => { F.rect('wall', a, v0, b, v1, dp, col); F.flank(a, -1, dp).rect('wall', 0, v0, dp, v1, 0, col); F.flank(b, 1, dp).rect('wall', 0, v0, dp, v1, 0, col); };
      if (shut) { around(v + .02, v + .94, s.accent); pane(F, a + .08, v + .97, b - .06, v + 2.6, dp - .05, 0, seed += 7.3, .97, dp + 2.8); for (let k = 0, n = max(2, Math.round((b - a) / .75)); k <= n; k++) F.rect('wall', a + .06 + k * (b - a - .14) / n, v + .97, a + .11 + k * (b - a - .14) / n, v + 2.6, dp - .02, rgb('#eceae4')); F.box('wall', a, b, v + 2.6, v + 2.72, 0, dp, rgb('#eceae4'), 'b'); }
      else { win(F, e.dh); for (const x of e.extra) win(F, x);
        if (rail === 'solid') around(v + .02, v + .94, s.accent);
        else if (rail === 'glass') { around(v + .12, v + .92, rgb('#8fa6ae')); around(v + .98, v + 1.05, s.bal.iron); }
        else { around(v + .96, v + 1.05, s.bal.iron); around(v + .1, v + .15, s.bal.iron); const n = max(2, Math.round((b - a) / .42)); for (let k = 0; k <= n; k++) { const u = a + k * (b - a - .04) / n; F.rect('wall', u, v + .02, u + .04, v + 1.0, dp - .01, s.bal.iron); } } } }
  }
  for (const q of p.sides) {
    const S = q.side < 0 ? face(B, -w / 2, -d, 0, 1) : face(B, w / 2, 0, 0, -1), col = mul(s.wall, .96);
    S.rect('wall', 0, -.35, d, GF, 0, q.nh ? col : s.ground); S.rect('wall', 0, GF, d, H, 0, col);
    for (const o of q.ground) win(S, o); for (const o of q.upper) win(S, o);
  }
  { const S = face(B, w / 2, -d, -1, 0); S.rect('wall', 0, -.35, w, H, 0, mul(s.wall, .9)); for (let f = 0; f < s.floors; f++) for (let k = 0; k < 3; k++) { const c = (k + .5) * w / 3; win(S, { u0: c - .55, u1: c + .55, v0: GF + f * FH + .95, v1: GF + f * FH + 2.4 }); } }
  /* çatı */
  if (s.tiled) {
    const e = s.style === 'odun' ? .78 : .52, el = p.eaveL ? e : 0, er = p.eaveR ? e : 0, rise = d * .5 * .46, tile = mul(rgb('#8d5138'), p.roofTint), hl = p.eaveL ? min(d / 2, w / 2 - .5) : 0, hr = p.eaveR ? min(d / 2, w / 2 - .5) : 0, L = [hl, H + rise, -d / 2], R = [w - hr, H + rise, -d / 2], y = H + .02;
    F.quad('wall', [-el, y, e], [w + er, y, e], R, L, tile); F.quad('wall', [w + er, y, -d - e], [-el, y, -d - e], L, R, tile);
    if (p.eaveR) F.quad('wall', [w + er, y, e], [w + er, y, -d - e], R, R, tile); else F.quad('wall', [w, H, 0], [w, H, -d], R, R, s.wall);
    if (p.eaveL) F.quad('wall', [-el, y, -d - e], [-el, y, e], L, L, tile); else F.quad('wall', [0, H, -d], [0, H, 0], L, L, s.wall);
    F.box('wall', -el, w + er, H - .11, H, 0, e, rgb(s.style === 'odun' ? '#6a4a32' : '#d9d3c4'), 'b');
  } else {
    F.quad('wall', [0, H, 0], [w, H, 0], [w, H, -d], [0, H, -d], rgb('#6e6a64'));
    F.box('wall', 0, w, H, H + .68, -.18, 0, s.wall, 'd'); F.box('wall', 0, .18, H, H + .68, -d, -.18, s.wall, 'd'); F.box('wall', w - .18, w, H, H + .68, -d, -.18, s.wall, 'd');
    F.box('wall', p.stair, p.stair + 2.3, H, H + 2.3, -d + 1.2, -d + 3.6, s.wall, 'd');
  }
}
