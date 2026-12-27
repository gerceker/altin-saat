/* Doğu bölgesinin düzeni: şehir ızgarası, düzlemi ve kıyı girintisi. Saf veri; arazi, yol ağı, binalar ve harita buradan okur. */
import { max, hypot, smooth } from './utils.js';

/** Sokakların orta çizgileri. Şehir hafif eğimli tek bir düzlemdedir, kavşaklarda yükseklik farkı olmaz. */
export const CITY = { x: [1600, 1760, 1920, 2080, 2240], z: [120, 220, 320, 420], hw: 5, walk: 3.2, curb: .13, ground: { x0: 1591, x1: 2249, z0: 111, z1: 450 } };
export const cityY = (x, z) => 5 + (420 - z) * .012;
/** Şehir zemininin dışına uzaklık (m); içeride 0. */
export const cityGap = (x, z) => { const g = CITY.ground; return hypot(max(g.x0 - x, x - g.x1, 0), max(g.z0 - z, z - g.z1, 0)); };
/** Liman: rıhtımın önünde denizin karaya sokulduğu girinti (m). */
export const inlet = x => x < 2500 ? 0 : 112 * smooth(2590, 2680, x) * smooth(3080, 2990, x);
/** Uzak doğu (Mercan kıyısı): 4,3 km'den sonra başlar. Kıyı burun ve koylarla girintilidir, dağ denize iner. */
export const FAR_X = 4380;
export const farness = x => smooth(4180, 4760, x);
const hump = (x, a, b, c, d) => smooth(a, b, x) * smooth(d, c, x);
/** Kıyı çizgisine eklenen (+ denize doğru): Derin Koy, Fener Burnu ve Mercan Koyu. */
export const bend = x => x < 4300 ? 0 : -345 * hump(x, 5470, 5590, 5650, 5790) + 330 * hump(x, 6180, 6440, 6560, 6820) - 210 * hump(x, 8020, 8330, 8560, 8860) + (26 * Math.sin(x / 91) + 13 * Math.sin(x / 37 + 1.3) + 9 * Math.sin(x / 17.3) + 5 * Math.sin(x / 8.9 + .6)) * smooth(4400, 4800, x);
/** Yalıyar (0–1): denize dik inen kıyı. Köy düzlüğünde ve koyda yoktur. */
export const cliff = x => max(hump(x, 4420, 4700, 5900, 6120), .75 * hump(x, 6180, 6400, 6600, 6800));
/** Zeytinli düzlüğü. */
export const plain = x => hump(x, 6780, 7050, 7860, 8150);
/** 0 eski bölge, 1 doğu ovası: doğuda dağlar kıyıdan uzaklaşır, önünde yayvan tepeler kalır. */
export const eastness = x => smooth(1230, 1560, x);
