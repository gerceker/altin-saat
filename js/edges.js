/* Sert yüzeyin (asfalt ya da kaldırım) dış kenarı. Toprak eteği (verge.js) ve yerin yüksekliği (terrain.js) aynı tanımı kullanır. */
import { curbed } from './sidewalks.js';

/** Kenardan dışarı d metrede eteğin, kenarın üstüne göre alçalması. */
export const vergeDrop = d => .02 + Math.max(0, d) * .45;
/** i örneğinde sd yanındaki kenar: out.lat orta çizgiden uzaklık, out.top yol yüzeyinden yükseklik.
    null: burada etek yok (yerleşim dışında banket vardır; köprü, tünel, rıhtım ve köy yolu kendi kenarını kurar). */
export function hardEdge(T, i, sd, out) {
  if (T.village || T.span[i] || T.tunnel?.[i] || sd > 0 && T.dock?.[i] > .9) return null;
  const off = (sd > 0 ? T.offR : T.offL)[i];
  if (curbed(T, i)) { out.lat = off + (T.style === 'city' ? .4 : 3.4); out.top = .13; return out; }
  if (!T.flat?.[i]) return null;
  out.lat = Math.max(off, T.paved[i] + (sd > 0 ? T.padR : T.padL)[i]); out.top = 0; return out;       // kaldırımsız yerleşim yolu: aracın girebildiği yere kadar düz banket
}
