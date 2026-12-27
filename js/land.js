/* Doğal arazi, dere ve biyom maskesi: sahneyi bilmeyen saf işlevler. Arazi ağı, bitki örtüsü, zemin rengi ve harita aynı veriyi okur. */
import { abs, min, max, hypot, exp, clamp, lerp, smooth, fbm } from './utils.js';
import { makeRoad } from './road.js';
import { inlet, eastness, cityGap, cityY, bend, farness, cliff, plain } from './region.js';

export const coastZ = x => 448 + (fbm(x * .004 + 9, 2.2, 3) - .5) * 70 + 60 * smooth(700, 1300, abs(x)) - inlet(x) + bend(x);
export const ISLANDS = [[-260, 1250, 210, 95], [620, 1480, 260, 120], [150, 1330, 90, 42], [2350, 1700, 270, 105], [3300, 1420, 170, 70], [5150, 1170, 190, 80], [7750, 1085, 240, 90]];
/** Dere vadisi açılmadan önceki arazi. */
export function wild(x, z) {
  const d = coastZ(x) - z, n = fbm(x * .0021 + 3, z * .0021 + 8, 5), ridge = 1 - abs(2 * fbm(x * .0032 + 40, z * .0032, 4) - 1);
  let h = d < 0 ? max(d * .085, -16) : min(d * .09, 4.2);
  h += smooth(45, 560, d) * (12 + 95 * n * ridge) + smooth(780, 1500, d) * 290 * n * ridge + smooth(60, 120, d) * (fbm(x * .03, z * .03, 3) - .5) * 7;
  { const D = hypot(x + 455, z + 745), top = 112 + max(0, D - 215) * .62 + (n - .5) * 22; if (h > top - 14) { const t = clamp((h - top + 14) / 28, 0, 1); h = lerp(h, top, t * t * (3 - 2 * t)); } }           // seyir tepesi: güneye açık yayvan sırt, arkasında kayalık yükselir
  const east = eastness(x); if (east > 0) { let e = d < 0 ? max(d * .085, -16) : min(d * .09, 4.2); e += smooth(60, 620, d) * (7 + 34 * n * ridge) + smooth(640, 1150, d) * (16 + 60 * n) * (.6 + .8 * ridge) + smooth(1500, 2050, d) * 330 * n * ridge + smooth(60, 120, d) * (fbm(x * .03, z * .03, 3) - .5) * 5;
    h = lerp(h, e, east); const g = cityGap(x, z); if (g < 110) h = lerp(cityY(x, z) - 1.1, h, smooth(4, 110, g)); }
  const fk = farness(x); if (fk > 0) { const c = cliff(x), pl = plain(x), d0 = d - bend(x), dm = min(d, d0), D = lerp(dm, d0, smooth(60, 420, dm)); let e = d < 0 ? max(d * lerp(.085, .16, c), -16) : min(d * .09, 4.2);
    e += c * smooth(8, 95, d) * (19 + 26 * n) + smooth(60, 620, D) * (8 + 58 * n * ridge) * (1 - .72 * pl) + smooth(460, 1150, D) * (24 + 44 * n + 78 * n * ridge) * (1 - .3 * pl) + smooth(1400, 2050, D) * 330 * n * ridge + smooth(40, 120, d) * (fbm(x * .03, z * .03, 3) - .5) * (5 + 5 * c); h = lerp(h, e, fk); }
  for (const [ix, iz, r, ih] of ISLANDS) h += ih * exp(-(((x - ix) ** 2 + (z - iz) ** 2) / (r * r))) * (.7 + .6 * n) * 1.2;
  return h;
}

/** Dere: dağ eteğindeki kaynaktan denize. py su yüzeyinin yüksekliğidir ve akış yönünde hep azalır. */
export const river = makeRoad({ name: 'Kestane Deresi', hw: 5, blurXZ: 40, blurY: 260, bank: [0, 0], ctrl: [
  [330, 56, -905], [345, 53, -820], [285, 50, -740], [300, 47.5, -655], [225, 44, -590], [215, 41, -510], [140, 38, -450], [120, 35.5, -385], [42, 32.5, -305], [-38, 29.5, -250], [-62, 27, -190],
  [-108, 23.6, -120], [-78, 20, -50], [-18, 16.4, 10], [-40, 13, 70], [-14, 10.2, 120], [-44, 7.6, 180], [-12, 5.2, 235], [-32, 3.1, 300], [-14, 1.5, 372], [-34, .35, 432], [-30, -.5, 520]] });
river.hwAt = s => lerp(4.2, 7.4, smooth(0, river.length * .85, s)) + 5 * smooth(river.length - 190, river.length - 60, s) + (fbm(s * .021, 7.7, 3) - .5) * 2.6;
river.half = Float32Array.from({ length: river.N }, (_, i) => river.hwAt(i * river.ds));
const rq = {};
/** Dere → { d: merkeze uzaklık, y: su yüzeyi, hw: yarı genişlik, i, s }. */
export function riverAt(x, z, hint = -1, out = rq) { if (x > 900 && hint < 0) { out.d = 1e4; out.hw = 5; out.y = 999; out.i = 0; out.s = 0; return out; } river.query(x, z, hint, out); out.d = hypot(out.lat, out.over); out.hw = river.half[out.i]; return out; }

/** Yol ve dere yatağı kazılmadan önceki arazi: dere boyunca yayvan bir vadi açılmıştır. */
export function naturalHeight(x, z, r = riverAt(x, z)) {
  const h = wild(x, z), floor = r.y + 1.3 + max(0, r.d - r.hw) * .045, blend = clamp(44 + abs(h - r.y) * 3.1, 44, 175); if (r.d > r.hw + 6 + blend) return h;
  return lerp(h, lerp(min(floor, max(h, r.y + 1)), h, smooth(r.hw + 6, r.hw + 6 + blend, r.d)), smooth(12, 60, coastZ(x) - z));           // ağızda kumsal doğal hâlinde kalır
}

/** Orman yoğunluğu (0 açık bozkır, 1 sık orman). Dere kıyısı ve eğimli yamaç ormana, kıyı düzlüğü ve tepe üstü bozkıra kayar.
    @param slope yerel eğim (m/m); @param rd dereye uzaklık (m) */
export function forest(x, z, h, slope, rd) {
  const n = fbm(x * .0046 + 50, z * .0046 + 12, 4), edge = fbm(x * .021 + 3, z * .021, 3) - .5, coast = smooth(175, 70, coastZ(x) - z);
  return smooth(.50, .585, n + edge * .13 + smooth(150, 25, rd) * .17 + smooth(.10, .42, slope) * .11 + smooth(20, 70, h) * .025 - coast * .22 - smooth(135, 175, h) * .10) * smooth(3.4, 5, h) * smooth(1.05, .8, slope);
}
