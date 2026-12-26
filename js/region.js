/* Doğu bölgesinin düzeni: şehir ızgarası, düzlemi ve kıyı girintisi. Saf veri; arazi, yol ağı, binalar ve harita buradan okur. */
import { max, hypot, smooth } from './utils.js';

/** Sokakların orta çizgileri. Şehir hafif eğimli tek bir düzlemdedir, kavşaklarda yükseklik farkı olmaz. */
export const CITY = { x: [1600, 1760, 1920, 2080, 2240], z: [120, 220, 320, 420], hw: 5, walk: 3.2, curb: .13, ground: { x0: 1591, x1: 2249, z0: 111, z1: 450 } };
export const cityY = (x, z) => 5 + (420 - z) * .012;
/** Şehir zemininin dışına uzaklık (m); içeride 0. */
export const cityGap = (x, z) => { const g = CITY.ground; return hypot(max(g.x0 - x, x - g.x1, 0), max(g.z0 - z, z - g.z1, 0)); };
/** Liman: rıhtımın önünde denizin karaya sokulduğu girinti (m). */
export const inlet = x => x < 2500 ? 0 : 112 * smooth(2590, 2680, x) * smooth(3080, 2990, x);
/** 0 eski bölge, 1 doğu ovası: doğuda dağlar kıyıdan uzaklaşır, önünde yayvan tepeler kalır. */
export const eastness = x => smooth(1230, 1560, x);
