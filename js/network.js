/* Yol ağı: ana tur, tali yollar, kavşaklar, köprüler, sığ geçit ve seyir cepleri. Fizik, kamera, çevre ve harita buradaki tek sorguyu kullanır.
   Sahneyi bilmez; yükseklik ve bariyer bilgisi iki yolun kesiştiği yerde birleştirilir. */
import { abs, min, max, clamp, lerp, smooth } from './utils.js';
import { track } from './track.js';
import { makeRoad } from './road.js';
import { river, riverAt } from './land.js';

/** Ana turun s konumundaki bir nokta: tali yolların uçları tam orta çizgide başlar ve biter. */
const on = s => { const i = track.idx(s); return [track.px[i], track.py[i], track.pz[i]]; };
const side = { hw: 5.6, narrow: 5, margin: 2, blurXZ: 34, blurY: 150, bank: [3, .085] };
const bump = (a, w, f = 26) => (s, L) => a * Math.sin(s / w) * smooth(60, 130, s) * smooth(L - 40, L - 120, s) + .22 * Math.sin(s / f + 2) * smooth(60, 130, s) * smooth(L - 40, L - 120, s);

const valley = makeRoad({ ...side, id: 1, name: 'Dere Yolu', note: 'Vadi içinden geçide kestirme', color: '#2f6f73', from: 520, to: 2268, lampEvery: 60, shape: (s, L) => .24 * Math.sin(s / 17) * smooth(330, 390, s) * smooth(L - 40, L - 120, s), ctrl: [
  on(520), [176, 6, 375], [212, 6.6, 352], [214, 7.2, 312], [172, 8, 272], [104, 9, 240], [46, 8.6, 196], [-6, 8.2, 160], [-58, 8.8, 142], [-112, 13, 112], [-136, 18, 58], [-126, 22, 4], [-150, 27, -52], [-176, 31, -104], [-146, 34, -158], [-84, 36.5, -168], [-16, 40, -138], [44, 44, -98], [112, 48.5, -84], [172, 51.6, -98], on(2268)] });
const summit = makeRoad({ ...side, id: 2, name: 'Zirve Yolu', note: 'Tırmanış ve seyir tepesi', color: '#7a4a2a', from: 2836, to: 3072, lampEvery: 0, blurY: 220, shape: bump(.32, 21), ctrl: [
  on(2836), [-268, 53.5, -486], [-306, 57, -532], [-296, 63, -592], [-226, 70, -628], [-158, 77, -672], [-146, 84, -734], [-196, 91, -776], [-268, 98, -764], [-334, 106, -782], [-388, 114, -836], [-448, 121, -878], [-520, 125, -884], [-586, 124, -846], [-622, 118, -780],
  [-606, 110, -716], [-548, 102, -684], [-506, 94, -640], [-526, 85, -580], [-584, 76, -538], [-598, 67, -478], [-560, 58, -424], [-498, 49, -398], on(3072)] });
const coast = makeRoad({ ...side, id: 3, name: 'Kıyı Yolu', note: 'Fener ve kıyı düzlüğü', color: '#2a5d86', from: 800, to: 1452, lampEvery: 44, shape: bump(.20, 24, 33), ctrl: [
  on(800), [470, 6.9, 366], [530, 6.2, 380], [610, 5.6, 392], [700, 5.4, 396], [800, 5.4, 404], [900, 5.5, 418], [1000, 5.8, 420], [1078, 6.8, 384], [1112, 9.5, 312], [1096, 14, 236], [1034, 19.5, 180], [962, 25, 140], [906, 30.5, 84], [884, 34, 14], [858, 34.5, -46], [806, 31.5, -84], on(1452)] });

export const roads = [track, valley, summit, coast];
const BASE = []; { let n = 0; for (const r of roads) { BASE.push(n); r.base = n; n += r.N; } }
/** Ağ çapında örnek numarası: yolu ve örneği tek sayıda taşır (fiziğin ipucu). */
const roadOf = h => { let k = roads.length - 1; while (h < BASE[k]) k--; return roads[k]; };

/* --- Kavşaklar: 45 m içindeki komşu yolun en yakın örneği önceden bulunur --- */
{ const q = {}; for (const a of roads) { a.near = Array(a.N).fill(null);
  for (let i = 0; i < a.N; i++) for (const b of roads) if (b !== a) { b.query(a.px[i], a.pz[i], -1, q); if ((a.px[i] - b.px[q.i]) ** 2 + (a.pz[i] - b.pz[q.i]) ** 2 < 2025) (a.near[i] ||= []).push([b, q.i]); } } }

/* --- Tali yolun ucu ana yolun düzlemine oturur, sonra kendi yüksekliğine ayrılır --- */
{ const q = {}; for (const r of roads) { if (r === track) continue; const w = new Float32Array(r.N), y = Array.from(r.py);
  for (let i = 0; i < r.N; i++) { const e = min(i, r.N - 1 - i) * r.ds; if (e > 170) continue; track.query(r.px[i], r.pz[i], -1, q); const d = abs(q.lat), k = smooth(58, 13, d) * smooth(165, 110, e), dot = r.tx[i] * q.tx + r.tz[i] * q.tz; w[i] = k;
    if (d < 9 && abs(dot) > .7) for (const [lat, near] of [[1, track.offR], [-1, track.offL]]) { const o = (lat > 0) === (dot > 0) ? r.offR : r.offL; if (q.lat * lat <= 0) o[i] = min(o[i], max(near[q.i] - .4 + d, 1)); }                      // çatalın karşı yanındaki bariyer kesilmez
     y[i] = lerp(y[i], q.y - track.bank[q.i] * (q.lat - clamp(q.lat, -13, 13)), k); }
  const keep = y.slice(); r.blur(y, 45, true); for (let i = 0; i < r.N; i++) { r.py[i] = lerp(y[i], keep[i], smooth(.9, 1, w[i])); r.bank[i] *= 1 - w[i]; } } }

/* --- Köprüler ve sığ geçit: yolun dereyi kestiği yerler --- */
export const crossings = [];
{ const q = {}; for (const r of roads) { let open = null; for (let i = 0; i < r.N; i++) { riverAt(r.px[i], r.pz[i], -1, q); const gap = r.py[i] - q.y, tall = gap > 1.6, reach = tall ? q.hw + 4.5 + gap * 1.4 : q.hw + 1.5;
      if (q.d < reach && q.over < 1) { if (!open) crossings.push(open = { road: r, i0: i, i1: i, type: tall ? 1 : 2, gap, best: 1e9, name: '' }); open.i1 = i; if (q.d < open.best) { open.best = q.d; open.mid = i; open.gap = gap; open.wy = q.y; open.hw = q.hw; open.ri = q.i; } } else open = null; } }
  const NAMES = { '0:0': 'Sahil Köprüsü', '0:1': 'Geçit Viyadüğü', '1:0': 'Sığ Geçit', '1:1': 'Taşlık Köprüsü' }, seen = {};
  for (const c of crossings) { const r = c.road, k = seen[r.id] = (seen[r.id] ?? -1) + 1; c.name = NAMES[r.id + ':' + k] || 'Köprü';
    for (let i = c.i0; i <= c.i1; i++) { r.span[i] = c.type; r.deck[i] = (i - c.i0) * r.ds; }
    if (c.type === 2) { r.waterY = c.wy; for (let i = c.i0 - 26; i <= c.i1 + 26; i++) { const d = max(c.i0 - i, i - c.i1, 0); r.py[i] = lerp(c.wy - .15, r.py[i], smooth(0, 26, d)); r.bank[i] *= smooth(0, 26, d); } }                                                            // yol suyun 15 cm altına iner
    else for (let i = c.i0 - 16; i <= c.i1 + 16; i++) { const j = r.at(i), k2 = smooth(16, 3, max(c.i0 - i, i - c.i1, 0)); for (const o of [r.offL, r.offR]) o[j] = lerp(o[j], r.hw + 1.15, k2); r.paved[j] = lerp(r.paved[j], min(r.paved[j], r.hw - .5), k2); if (k2 > .4) r.kerb[j] = false; } } }                  // korkuluk yola yaklaşır

/* --- Seyir cepleri: asfalt ve bariyer bir yanda genişler --- */
export const viewpoints = [
  { road: summit, name: 'Zirve Seyir Terası', s: 0, side: -1, len: 46, depth: 11 },
  { road: track, name: 'Geçit Seyir Cebi', s: 2655, side: -1, len: 38, depth: 8 },
  { road: coast, name: 'Fener Seyir Cebi', s: 268, side: 1, len: 40, depth: 9 },
  { road: valley, name: 'Vadi Seyir Cebi', s: 742, side: -1, len: 28, depth: 7 }];
{ let top = 0; for (let i = 0; i < summit.N; i++) if (summit.py[i] > summit.py[top]) top = i; viewpoints[0].s = top * summit.ds; }
for (const v of viewpoints) { const r = v.road, i = v.i = r.idx(v.s), n = Math.round((v.len / 2 + 20) / r.ds), pad = v.side > 0 ? r.padR : r.padL, off = v.side > 0 ? r.offR : r.offL;
  for (let k = -n; k <= n; k++) { const j = r.at(i + k), w = v.depth * smooth(v.len / 2 + 18, v.len / 2, abs(k * r.ds)); pad[j] = max(pad[j], w); off[j] = r.hw + 1.4 + w > off[j] ? r.hw + 1.4 + w : off[j]; r.kerb[j] = r.kerb[j] && w < .1; }
  const p = r.world(i, v.side * (r.hw + v.depth * .5), 0, {}); v.x = p.x; v.y = p.y; v.z = p.z; }
/** Kavşaklar: levhalar, harita ve lambalar için. */
export const junctions = roads.filter(r => r !== track).flatMap(r => [{ s: r.from, i: track.idx(r.from), road: r, end: 0 }, { s: r.to, i: track.idx(r.to), road: r, end: 1 }]);

/* --- Birleşik sorgu --- */
const pool = roads.map(() => ({})), list = [];
const depth = q => q.over > 0 ? 1e6 + q.over : abs(q.lat) - q.off;
/** Noktayı yakın komşu yollarla birlikte sorgular; list: yol sırasına dizilmiş sonuçlar. */
function gather(x, z, road, i) {
  list.length = 0; const me = road.query(x, z, i, pool[road.id]); list.push(me); const n = road.near[me.i];
  if (n) { for (const [b, j] of n) list.push(b.query(x, z, j, pool[b.id])); list.sort((a, b) => a.road.id - b.road.id); } return me;
}
/** Ana yolun asfaltı önceliklidir; dışına çıktıkça tali yolun düzlemi devralır. */
function joinY(own) { let sum = 0, w = 0, rest = 1; for (const q of list) { const l = abs(q.lat), k = (q.over > 0 ? smooth(6, 0, q.over) : 1) * smooth(min(q.edge, q.off) + 10, min(q.edge, q.off), l); sum += rest * k * q.y; w += rest * k; rest *= 1 - k; } return w > 1e-4 ? sum / w : own; }
for (const r of roads) r.join = (x, z, i) => { const me = gather(x, z, r, i); return joinY(me.y); };

export const net = {
  /** Dünya (x,z) → içinde bulunulan yol. hint: önceki out.h (yoksa −1). Ek alanlar: road, h, over, edge (asfalt sınırı). */
  query(x, z, hint, out = {}) {
    let road = track, i = -1;
    if (hint >= 0) { road = roadOf(hint); i = hint - road.base; }
    else { let best = 1e9; for (const r of roads) { const q = r.query(x, z, -1, pool[r.id]), d = Math.hypot(x - r.px[q.i], z - r.pz[q.i]); if (d < best) { best = d; road = r; i = q.i; } } }
    let own = gather(x, z, road, i);
    if (list.length > 1) { const y = joinY(own.y), m = list[0]; if (m.road === track && abs(m.lat) < m.edge) own = m; else for (const q of list) if (depth(q) < depth(own)) own = q; Object.assign(out, own); out.y = y; } else Object.assign(out, own);
    out.h = out.road.base + out.i; return out;
  },
  /** Nokta, except dışındaki bir yolun koridoruna (bariyer + pad) giriyor mu? */
  taken(x, z, except, i, pad = 0) { const n = except.near[i]; if (!n) return false; for (const [b, j] of n) { const q = b.query(x, z, j, pool[b.id]); if (depth(q) < pad) return true; } return false; },
  /** Komşu yolun asfaltının içine ne kadar girilmiş (m, dışarıdaysa negatif)? */
  inside(x, z, except, i) { const n = except.near[i]; let best = -99; if (n) for (const [b, j] of n) { const q = b.query(x, z, j, pool[b.id]); if (!q.over) best = max(best, b.paved[q.i] + (q.lat > 0 ? b.padR : b.padL)[q.i] - abs(q.lat)); } return best; },
};
/** Akarsu verisi haritada ve çevre kurulumunda da gerekir. */
export { river, riverAt };
