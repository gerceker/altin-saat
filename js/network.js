/* Yol ağı: ana tur, tali yollar, kavşaklar, köprüler, sığ geçit ve seyir cepleri. Fizik, kamera, çevre ve harita buradaki tek sorguyu kullanır.
   Sahneyi bilmez; yükseklik ve bariyer bilgisi iki yolun kesiştiği yerde birleştirilir. */
import { abs, min, max, floor, clamp, lerp, smooth } from './utils.js';
import { track } from './track.js';
import { makeRoad } from './road.js';
import { river, riverAt, wild } from './land.js';
import { CITY, cityY } from './region.js';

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

/* --- Doğu: otoyol, şehir sokakları ve bağlantı yolları. ends: [baştaki, sondaki] yol; uç onun orta çizgisinde başlar ya da biter --- */
const at = (r, x, z) => { const i = r.query(x, z, -1, {}).i; return [r.px[i], r.py[i], r.pz[i]]; }, street = { hw: CITY.hw, narrow: CITY.hw, margin: CITY.walk, blurXZ: 0, blurY: 0, bank: [0, 0], curb: CITY.curb, style: 'city', color: '#4a4f57', lane: 1.75, lampEvery: 30 };
const highway = makeRoad({ id: 4, name: 'O-55 Otoyolu', note: 'Bölünmüş yol, uzun düzlükler', color: '#1f6b3a', style: 'highway', hw: 10.8, narrow: 10.6, margin: 1.7, blurXZ: 260, blurY: 700, bank: [7, .055], lane: 6.6, lampEvery: 0, ends: [coast, null], ctrl: [
  at(coast, 1092, 225), [1150, 15, 178], [1225, 15.5, 100], [1330, 16, 5], [1460, 16, -90], [1620, 15.5, -160], [1800, 15, -190], [2000, 15, -195], [2300, 14, -190], [2700, 14, -178], [3100, 15, -175], [3420, 17, -215], [3680, 21, -330], [3850, 27, -520], [3885, 34, -740], [3780, 41, -940], [3560, 47, -1075], [3260, 52, -1120], [2900, 55, -1090], [2550, 57, -1030], [2200, 58, -990], [1850, 58, -960], [1580, 57, -905], [1330, 55, -800]] });
const EW = ['Çevre Caddesi', 'İstasyon Caddesi', 'Çarşı Caddesi', 'Kordon'], NS = ['Liman Kapısı Caddesi', 'Zeytin Sokağı', 'Cumhuriyet Caddesi', 'Fener Sokağı', 'Batı Caddesi'].reverse(), X = CITY.x, Z = CITY.z, line = (a, b) => Array.from({ length: 5 }, (_, k) => { const x = lerp(a[0], b[0], k / 4), z = lerp(a[1], b[1], k / 4); return [x, cityY(x, z), z]; });
const streets = [...Z.map((z, k) => makeRoad({ ...street, id: 5 + k, name: EW[k], note: 'Şehir merkezi', ctrl: line([X[0], z], [X.at(-1), z]) })), ...X.map((x, k) => makeRoad({ ...street, id: 9 + k, name: NS[k], note: 'Şehir merkezi', ctrl: line([x, Z.at(-1)], [x, Z[0]]) }))];
const link = { ...side, lane: 1.8 }, soft = (a, w) => (s, L) => a * Math.sin(s / w) * smooth(70, 150, s) * smooth(L - 70, L - 150, s);
const town = makeRoad({ ...link, id: 14, name: 'Kasaba Yolu', note: 'Kıyıdan şehre', color: '#2a5d86', lampEvery: 44, ends: [coast, streets[4]], shape: soft(.10, 24), ctrl: [at(coast, 1060, 397), [1110, 6.5, 424], [1180, 6.8, 442], [1270, 6.8, 440], [1370, 6.6, 414], [1470, 6.4, 372], [1545, cityY(0, 325), 330], [X[0], cityY(0, 320), 320]] });
const spur = makeRoad({ ...link, id: 15, name: 'Şehir Kavşağı', note: 'Otoyoldan şehre', color: '#1f6b3a', lampEvery: 44, ends: [streets[0], highway], ctrl: [[X[0], cityY(0, 120), 120], [1600, 9.2, 70], [1597, 11, 0], [1590, 13.6, -80], at(highway, 1588, -148)] });
const ridge = makeRoad({ ...link, id: 16, name: 'Tepe Yolu', style: 'dusty', note: 'Otoyolun üstünden yaylaya', color: '#7a4a2a', lampEvery: 0, blurY: 60, ends: [streets[0], highway], shape: (s, L) => .22 * Math.sin(s / 21) * smooth(520, 600, s) * smooth(L - 60, L - 160, s), ctrl: [
  [1920, cityY(0, 120), 120], [1920, 9.6, 70], [1920, 14.4, -20], [1920, 20.2, -120], [1920, 22.8, -192], [1924, 23.4, -270], [1960, 27, -360], [2050, 35, -440], [2090, 45, -540], [2030, 54, -640], [1950, 62, -720], [1935, 63, -810], [1960, 60.5, -900], at(highway, 1965, -970)] });
const port = makeRoad({ ...link, id: 17, name: 'Liman Yolu', note: 'Limana ve otoyola', color: '#8a5a1e', lampEvery: 46, blurXZ: 60, ends: [streets[8], highway], ctrl: [[X.at(-1), cityY(0, 320), 320], [2330, 5.6, 320], [2450, 4.6, 328], [2560, 3.6, 346], [2660, 3.2, 352], [2760, 3.2, 352], [2860, 3.2, 352], [2960, 3.2, 352], [3060, 3.6, 344], [3150, 5.4, 290], [3205, 8, 190], [3222, 11, 60], [3226, 14, -70], at(highway, 3226, -190)] });
const plateau = makeRoad({ ...link, id: 18, name: 'Yayla Yolu', style: 'dusty', note: 'Otoyoldan dağ geçidine', color: '#7a4a2a', lampEvery: 0, ends: [null, track], to: 1, shape: soft(.24, 21), ctrl: [[1330, 55, -800], [1268, 54.5, -769], [1190, 54, -735], [1105, 54, -705], [1010, 56, -660], [930, 58, -600], [880, 56, -530], [820, 52, -470], [740, 47, -425], [650, 43, -392], at(track, 562, -356)] });
plateau.to = plateau.ends[1].query(562, -356, -1, {}).s;

/* --- Uzak doğu: Mercan kıyısı. Kıyı yolu ile dağ geçidi uç uca eklenir ve otoyoldan otoyola 12 km'lik bir halka kurar; kanyon ve burun yolları bu halkaya bağlanır. Yüksekliği verilmeyen nokta araziye oturur --- */
/** Yüksekliği boş noktaları araziye oturtur, sonra komşularıyla yumuşatır ve eğimi sınırlar: yol tepeciklere tek tek tırmanmaz, yamacı keser. */
const lie = (pts, grade = .062) => { const y = pts.map(p => p[1] ?? max(7, ground(p[0], p[2]))), want = y.slice(), n = pts.length, D = pts.map((p, i) => i ? Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) * 1.04 : 0);
  for (let k = 0; k < 400; k++) for (let e = 1; e < n - 1; e++) { const i = k & 1 ? n - 1 - e : e; if (pts[i][1] !== null) continue; const a = D[i], b = D[i + 1], mid = (y[i - 1] * b + y[i + 1] * a) / (a + b), lo = max(y[i - 1] - grade * a, y[i + 1] - grade * b), hi = min(y[i - 1] + grade * a, y[i + 1] + grade * b); y[i] = lerp(want[i], mid, .62); y[i] = lo > hi ? (lo + hi) / 2 : clamp(y[i], lo, hi); }
  return pts.map((p, i) => [p[0], y[i], p[2]]); };
const ground = (x, z) => { let h = 0; for (let k = 0; k < 9; k++) h += wild(x + (k % 3 - 1) * 60, z + (floor(k / 3) - 1) * 60); return h / 9; }, far = { ...link, hw: 6, narrow: 5.5, lampEvery: 0 }, KNOT = [8716, 27, -96], _ = null;
const mercan = makeRoad({ ...far, id: 19, name: 'Mercan Sahil Yolu', note: 'Yalıyarlar, koylar ve uzun düzlükler', color: '#1d5f7a', blurXZ: 60, blurY: 520, ends: [highway, null], shape: soft(.12, 31), ctrl: lie([
  at(highway, 3562, -262), [3630, 19, -205], [3730, 20, -120], [3850, _, -20], [3990, _, 80], [4150, _, 160], [4330, _, 232], [4480, _, 318], [4610, _, 372], [4740, _, 376], [4850, _, 330], [4950, _, 284], [5060, _, 296], [5160, 34, 340], [5270, 36, 352], [5390, 38, 330], [5500, 38, 318], [5660, 38, 318], [5790, 37, 322], [5900, 33, 352],
  [6000, 29, 388], [6110, 26, 384], [6210, _, 336], [6330, _, 300], [6470, _, 292], [6610, _, 306], [6730, _, 350], [6850, 10, 396], [7000, 7.4, 420], [7300, 7, 424], [7600, 7, 416], [7850, 7.4, 398], [8000, 9, 352], [8120, 11, 262], [8230, 13, 186], [8370, 14, 150], [8520, 16, 138], [8630, 19, 88], [8694, 23, 0], KNOT]) });
const eagle = makeRoad({ ...far, id: 20, name: 'Kartal Geçidi', note: 'Dağdan dönüş, Mercan seyri', color: '#7a4a2a', blurXZ: 34, blurY: 460, ends: [null, highway], shape: soft(.24, 23), ctrl: lie([
  KNOT, [8736, 31, -186], [8712, _, -276], [8620, _, -322], [8500, _, -310], [8390, _, -316], [8338, _, -372], [8372, _, -436], [8480, _, -470], [8580, _, -520], [8586, _, -596], [8510, _, -640], [8390, _, -646], [8260, _, -690], [8130, _, -790], [7990, _, -838], [7820, _, -836], [7640, _, -806], [7480, _, -838], [7330, _, -876], [7180, _, -858], [7060, _, -780],
  [6950, _, -742], [6830, _, -772], [6750, _, -860], [6660, _, -930], [6540, _, -930], [6430, _, -862], [6310, _, -830], [6170, _, -850], [5990, _, -890], [5800, _, -900], [5610, _, -872], [5490, _, -800], [5380, _, -742], [5260, _, -760], [5180, _, -846], [5080, _, -916], [4950, _, -912], [4800, _, -860], [4620, _, -820], [4440, _, -822], [4270, _, -846], [4110, _, -826], [3990, _, -792], at(highway, 3880, -775)]) });
const canyon = makeRoad({ ...far, id: 21, hw: 5.4, narrow: 4.9, name: 'Kanyon Yolu', style: 'dusty', note: 'Kıyıdan geçide dar vadi', color: '#7a4a2a', blurXZ: 26, blurY: 260, ends: [mercan, eagle], shape: soft(.22, 19), ctrl: lie([
  at(mercan, 6078, 388), [6082, 27, 322], [6050, _, 230], [5984, _, 150], [5980, _, 56], [6060, _, 0], [6150, _, -50], [6160, _, -140], [6080, _, -200], [6010, _, -270], [6030, _, -370], [6120, _, -430], [6170, _, -520], [6130, _, -610], [6080, _, -690], [6086, _, -780], at(eagle, 6100, -868)]) });
const cape = makeRoad({ ...far, id: 22, hw: 5.4, narrow: 4.9, name: 'Fener Burnu Yolu', note: 'Burnu dolaşır', color: '#1d5f7a', blurXZ: 26, blurY: 200, ends: [mercan, mercan], shape: soft(.14, 21), ctrl: lie([
  at(mercan, 6300, 306), [6316, _, 380], [6352, _, 460], [6362, _, 550], [6398, _, 636], [6450, _, 700], [6515, 21, 720], [6574, _, 676], [6590, _, 590], [6620, _, 500], [6656, _, 420], at(mercan, 6684, 330)]) });

export const roads = [track, valley, summit, coast, highway, ...streets, town, spur, ridge, port, plateau, mercan, eagle, canyon, cape];
for (const r of roads) r.ends ||= r === track ? [null, null] : [track, track];
/** Yalnız doğudaki yeni yollar; çevre üreticileri iki bölgeyi ayrı işler, eski bölgenin görünüşü değişmez. */
export const OLD = roads.slice(0, 4), EAST = roads.slice(4), FAR = roads.slice(19);
const BASE = []; { let n = 0; for (const r of roads) { BASE.push(n); r.base = n; n += r.N; } }
/** Ağ çapında örnek numarası: yolu ve örneği tek sayıda taşır (fiziğin ipucu). */
const roadOf = h => { let k = roads.length - 1; while (h < BASE[k]) k--; return roads[k]; };

/* --- Kavşaklar: 45 m içindeki komşu yolun en yakın örneği önceden bulunur --- */
{ const q = {}; for (const a of roads) { a.near = Array(a.N).fill(null);
  for (let i = 0; i < a.N; i++) for (const b of roads) if (b !== a && b.gap(a.px[i], a.pz[i]) < 45) { b.query(a.px[i], a.pz[i], -1, q); if ((b.id < 4 && a.id < 4 || abs(a.py[i] - b.py[q.i]) < 4.6) && (a.px[i] - b.px[q.i]) ** 2 + (a.pz[i] - b.pz[q.i]) ** 2 < 2025) (a.near[i] ||= []).push([b, q.i]); } } }

/* --- Tali yolun ucu ana yolun düzlemine oturur, sonra kendi yüksekliğine ayrılır --- */
{ const q = {}; for (const r of roads) { if (r === track || r.style === 'city') continue; const w = new Float32Array(r.N), y = Array.from(r.py);
  for (let i = 0; i < r.N; i++) { const e = min(i, r.N - 1 - i) * r.ds; if (e > 170) continue; const host = r.ends[i < r.N / 2 ? 0 : 1]; if (!host) continue; host.query(r.px[i], r.pz[i], -1, q); const d = abs(q.lat), k = smooth(58, 13, d) * smooth(165, 110, e), dot = r.tx[i] * q.tx + r.tz[i] * q.tz; w[i] = k;
    if (d < 9 && abs(dot) > .7) for (const [lat, near] of [[1, host.offR], [-1, host.offL]]) { const o = (lat > 0) === (dot > 0) ? r.offR : r.offL; if (q.lat * lat <= 0) o[i] = min(o[i], max(near[q.i] - .4 + d, 1)); }                      // çatalın karşı yanındaki bariyer kesilmez
     y[i] = lerp(y[i], q.y - host.bank[q.i] * (q.lat - clamp(q.lat, -13, 13)), k); }
  const keep = y.slice(); r.blur(y, 45, true); for (let i = 0; i < r.N; i++) { r.py[i] = lerp(y[i], keep[i], smooth(.9, 1, w[i])); r.bank[i] *= 1 - w[i]; } } }

/* Otoyolun batı ucu dar kıyı yoluna, doğu ucu Yayla Yolu'na incelir; ayırıcı uçlarda ve kavşak ağızlarında açıktır */
{ const T = highway, W = T.hw - 5.6; for (let i = 0; i < T.N; i++) { const s = i * T.ds, k = max(smooth(120, 20, s), smooth(T.length - 150, T.length - 30, s)); T.padL[i] = T.padR[i] = -W * k; T.offL[i] -= W * k; T.offR[i] -= W * k; T.median[i] = s > 170 && s < T.length - 200 ? 1 : 0; }
  for (const [r, i] of [[spur, spur.N - 1], [ridge, ridge.N - 1], [port, port.N - 1], [mercan, 0], [eagle, eagle.N - 1]]) { const s = T.query(r.px[i], r.pz[i], -1, {}).s; for (let d = -17; d <= 17; d++) T.median[T.at(T.idx(s) + d)] = 0; } }
for (const r of streets) for (const l of r.rail) l.fill(0);

/* --- Köprüler ve sığ geçit: yolun dereyi kestiği yerler --- */
export const crossings = [];
{ const q = {}; for (const r of OLD) { let open = null; for (let i = 0; i < r.N; i++) { riverAt(r.px[i], r.pz[i], -1, q); const gap = r.py[i] - q.y, tall = gap > 1.6, reach = tall ? q.hw + 4.5 + gap * 1.4 : q.hw + 1.5;
      if (q.d < reach && q.over < 1) { if (!open) crossings.push(open = { road: r, i0: i, i1: i, type: tall ? 1 : 2, gap, best: 1e9, name: '' }); open.i1 = i; if (q.d < open.best) { open.best = q.d; open.mid = i; open.gap = gap; open.wy = q.y; open.hw = q.hw; open.ri = q.i; } } else open = null; } }
  /* Tepe Yolu otoyolun üstünden geçer: ayaklar orta ayırıcıya basar */
  { const T = ridge, i = T.idx(T.query(1920, highway.pz[highway.query(1920, -192, -1, {}).i], -1, {}).s), j = highway.query(T.px[i], T.pz[i], -1, {}).i, gap = T.py[i] - highway.py[j], n = Math.round((highway.hw + 5 + gap * 1.4) / T.ds); T.levels = highway.levels = true; crossings.push({ road: T, over: highway, i0: i - n, i1: i + n, mid: i, type: 1, gap, best: 0, name: 'Otoyol Üst Geçidi', wy: highway.py[j], hw: highway.hw + 1.7, ri: 0 }); }
  /* Derin Koy Köprüsü: kıyı yolu dar koyun ağzını yüksekten, ayaksız bir kemerle geçer */
  { const T = mercan, a = T.query(5478, 318, -1, {}).i, b = T.query(5778, 322, -1, {}).i, mid = (a + b) >> 1; crossings.push({ road: T, sea: true, i0: a, i1: b, mid, type: 1, gap: T.py[mid], best: 0, name: 'Derin Koy Köprüsü', wy: 0, hw: 60, ri: 0 }); }
  const NAMES = { '0:0': 'Sahil Köprüsü', '0:1': 'Geçit Viyadüğü', '1:0': 'Sığ Geçit', '1:1': 'Taşlık Köprüsü' }, seen = {};
  for (const c of crossings) { const r = c.road, k = seen[r.id] = (seen[r.id] ?? -1) + 1; c.name ||= NAMES[r.id + ':' + k] || 'Köprü';
    for (let i = c.i0; i <= c.i1; i++) { r.span[i] = c.type; r.deck[i] = (i - c.i0) * r.ds; }
    if (c.type === 2) { r.waterY = c.wy; for (let i = c.i0 - 26; i <= c.i1 + 26; i++) { const d = max(c.i0 - i, i - c.i1, 0); r.py[i] = lerp(c.wy - .15, r.py[i], smooth(0, 26, d)); r.bank[i] *= smooth(0, 26, d); } }                                                            // yol suyun 15 cm altına iner
    else for (let i = c.i0 - 16; i <= c.i1 + 16; i++) { const j = r.at(i), k2 = smooth(16, 3, max(c.i0 - i, i - c.i1, 0)); for (const o of [r.offL, r.offR]) o[j] = lerp(o[j], r.hw + 1.15, k2); r.paved[j] = lerp(r.paved[j], min(r.paved[j], r.hw - .5), k2); if (k2 > .4) r.kerb[j] = false; } } }                  // korkuluk yola yaklaşır

/* --- Seyir cepleri: asfalt ve bariyer bir yanda genişler --- */
export const viewpoints = [
  { road: summit, name: 'Zirve Seyir Terası', s: 0, side: -1, len: 46, depth: 11 },
  { road: track, name: 'Geçit Seyir Cebi', s: 2655, side: -1, len: 38, depth: 8 },
  { road: coast, name: 'Fener Seyir Cebi', s: 268, side: 1, len: 40, depth: 9 },
  { road: valley, name: 'Vadi Seyir Cebi', s: 742, side: -1, len: 28, depth: 7 },
  { road: ridge, name: 'Tepe Seyir Terası', s: 1010, side: -1, len: 36, depth: 10 },
  { road: highway, name: 'Yayla Seyir Cebi', s: 4760, side: -1, len: 60, depth: 11 },
  { road: mercan, name: 'Derin Koy Seyir Cebi', near: [5300, 320], side: 1, len: 52, depth: 11 },
  { road: cape, name: 'Fener Burnu', near: [6515, 716], side: 1, len: 44, depth: 12 },
  { road: mercan, name: 'Mercan Koyu Seyri', near: [8400, 156], side: 1, len: 56, depth: 11 },
  { road: eagle, name: 'Kartal Seyir Terası', near: [7330, -876], side: -1, len: 46, depth: 11 }];
/** Yol kenarındaki öteki cepler: benzin istasyonu, dinlenme tesisi, liman sahası, otobüs durağı ve acil durum cebi. */
export const bays = [
  { kind: 'fuel', road: town, name: 'Altın Petrol, Kasaba', near: [1330, 425], side: -1, len: 74, depth: 33 },
  { kind: 'fuel', road: highway, name: 'Altın Petrol, Otoyol', near: [2480, -186], side: 1, len: 96, depth: 38 },
  { kind: 'fuel', road: plateau, name: 'Altın Petrol, Yayla', near: [1150, -720], side: -1, len: 74, depth: 33 },
  { kind: 'rest', road: highway, name: 'Yörük Dinlenme Tesisi', near: [2900, -1090], side: 1, len: 110, depth: 40 },
  { kind: 'lot', road: port, name: 'Liman Sahası', near: [2810, 352], side: -1, len: 280, depth: 78 }, { kind: 'quay', road: port, name: 'Rıhtım', near: [2810, 352], side: 1, len: 280, depth: 34 },
  { kind: 'fuel', road: mercan, name: 'Altın Petrol, Zeytinli', near: [7420, 422], side: -1, len: 74, depth: 33 },
  { kind: 'bus', road: mercan, name: 'Zeytinli Durağı', near: [7180, 422], side: 1, len: 22, depth: 3.4 },
  { kind: 'bus', road: town, name: 'Sahil Durağı', near: [1210, 442], side: 1, len: 22, depth: 3.4 }, { kind: 'bus', road: town, name: 'Kasaba Durağı', near: [1470, 372], side: 1, len: 22, depth: 3.4 }, { kind: 'bus', road: port, name: 'Liman Durağı', near: [2420, 326], side: -1, len: 22, depth: 3.4 },
  ...[900, 1650, 2650, 3700, 5080, 5640].map((s, k) => ({ kind: 'sos', road: highway, name: 'Acil durum cebi', s, side: k & 1 ? -1 : 1, len: 34, depth: 3.6 }))];
for (const b of [...viewpoints, ...bays]) if (b.near) b.s = b.road.query(...b.near, -1, {}).s;
{ let top = 0; for (let i = 0; i < summit.N; i++) if (summit.py[i] > summit.py[top]) top = i; viewpoints[0].s = top * summit.ds; }
for (const v of [...viewpoints, ...bays]) { const r = v.road, i = v.i = r.idx(v.s), n = Math.round((v.len / 2 + 20) / r.ds), pad = v.side > 0 ? r.padR : r.padL, off = v.side > 0 ? r.offR : r.offL;
  for (let k = -n; k <= n; k++) { const j = r.at(i + k), w = v.depth * smooth(v.len / 2 + 18, v.len / 2, abs(k * r.ds)); pad[j] = max(pad[j], w); off[j] = r.hw + 1.4 + w > off[j] ? r.hw + 1.4 + w : off[j]; r.kerb[j] = r.kerb[j] && w < .1; }
  if (v.kind && v.kind !== 'sos') for (let k = -n; k <= n; k++) if (abs(k * r.ds) < v.len / 2 + 15) r.rail[v.side > 0 ? 1 : 0][r.at(i + k)] = 0;                       // istasyon ve sahanın kendi sınırı vardır
  const p = r.world(i, v.side * (r.hw + v.depth * .5), 0, {}); v.x = p.x; v.y = p.y; v.z = p.z; }
/** Rıhtım: yolun deniz yanında, kenarın ötesinde dolgu yoktur; 0 dışında, 1 rıhtım kenarı boyunca. */
port.dock = Float32Array.from(port.padR, w => w > 3.5 ? smooth(4, 26, w) : 0);
/** Uzak yolların aydınlatılan parçaları: yalnızca köy içi ve kavşak ağızları; uzun yolun gerisi karanlıktır. */
{ const s = (T, x, z) => T.query(x, z, -1, {}).s; mercan.lit = [[s(mercan, 7060, 420), s(mercan, 7860, 396)], ...[[6078, 388], [6300, 306], [6684, 330]].map(p => [s(mercan, ...p) - 60, s(mercan, ...p) + 60])]; eagle.lit = [[s(eagle, 6100, -868) - 60, s(eagle, 6100, -868) + 60]]; }
/** Kavşaklar: levhalar, harita ve lambalar için. */
export const junctions = [{ s: plateau.to, i: track.idx(plateau.to), road: plateau, end: 1 }, ...OLD.slice(1).flatMap(r => [{ s: r.from, i: track.idx(r.from), road: r, end: 0 }, { s: r.to, i: track.idx(r.to), road: r, end: 1 }])];
/** Doğudaki kavşak ağızları: { x, y, z, road, end, host }. */
export const mouths = EAST.flatMap(r => r.style === 'city' ? [] : r.ends.flatMap((host, end) => { const i = end ? r.N - 1 : 0; return host && host !== track ? [{ x: r.px[i], y: r.py[i], z: r.pz[i], road: r, end, host, i: host.query(r.px[i], r.pz[i], -1, {}).i }] : []; }));
/** Şehirde her sokak örneğinin en yakın kavşağa uzaklığı (yaya geçidi, dur çizgisi ve trafik ışığı buna göre yerleşir). */
for (const r of streets) r.cross = Float32Array.from({ length: r.N }, (_, i) => { let d = 1e9; for (const o of streets) if (o !== r) { const q = o.query(r.px[i], r.pz[i], -1, {}); if (q.over < 8) d = min(d, abs(q.lat)); } return d; });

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
  query(x, z, hint, out = {}, y = Infinity) {
    let road = track, i = -1;
    if (hint >= 0) { road = roadOf(hint); i = hint - road.base; }
    else { let best = 1e9; for (const r of roads) { if (r.gap(x, z) >= best) continue; const q = r.query(x, z, -1, pool[r.id]), d = Math.hypot(x - r.px[q.i], z - r.pz[q.i]); if (d < best) { best = d; road = r; i = q.i; } }
      if (road.levels && y < 1e9) for (const r of [highway, ridge]) { if (r === road || abs(road.py[i] - y) < 4) continue; const q = r.query(x, z, -1, pool[r.id]); if (abs(r.py[q.i] - y) < abs(road.py[i] - y) && Math.hypot(x - r.px[q.i], z - r.pz[q.i]) < 40) { road = r; i = q.i; break; } } }                // üst geçitte altta mı üstte mi olunduğunu yükseklik belirler
    let own = gather(x, z, road, i);
    if (list.length > 1) { const y = joinY(own.y), m = list[0]; if (m.road === track && abs(m.lat) < m.edge) own = m; else for (const q of list) if (depth(q) < depth(own)) own = q; Object.assign(out, own); out.y = y; } else Object.assign(out, own);
    if (out.road.curb && !out.over) { const e = abs(out.lat) - out.road.hw; if (e > -.05) { let k = smooth(-.05, .12, e); for (const q of list) if (q.road !== out.road && !q.over) k *= smooth(-.05, .12, abs(q.lat) - q.road.hw); out.y += out.road.curb * k; } }                              // kaldırım; kavşakta öbür sokağın asfaltında yok
    out.h = out.road.base + out.i; return out;
  },
  /** Nokta, except dışındaki bir yolun koridoruna (bariyer + pad) giriyor mu? */
  taken(x, z, except, i, pad = 0) { const n = except.near[i]; if (!n) return false; for (const [b, j] of n) { const q = b.query(x, z, j, pool[b.id]); if (depth(q) < pad) return true; } return false; },
  /** Komşu yolun asfaltının içine ne kadar girilmiş (m, dışarıdaysa negatif)? */
  inside(x, z, except, i, first = false) { const n = except.near[i]; let best = -99; if (n) for (const [b, j] of n) { if (first && b.id > except.id) continue; const q = b.query(x, z, j, pool[b.id]); if (!q.over) best = max(best, b.paved[q.i] + (q.lat > 0 ? b.padR : b.padL)[q.i] - abs(q.lat)); } return best; },
};
/** Akarsu verisi haritada ve çevre kurulumunda da gerekir. */
export { river, riverAt };
