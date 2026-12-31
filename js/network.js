/* Yol ağı: ana tur, bağlantı yolları, kavşaklar, köprüler ve seyir cepleri. Fizik, kamera, çevre ve harita buradaki tek sorguyu kullanır.
   Güzergâhlar plan.js'tedir. Sahneyi bilmez; yükseklik ve bariyer bilgisi iki yolun kesiştiği yerde birleştirilir. */
import { abs, min, max, clamp, lerp, smooth } from './utils.js';
import { track } from './track.js';
import { makeRoad } from './road.js';
import { lay } from './lay.js';
import { buildCorners, cornerDepth } from './corners.js';
import { coastDist, wild, inTown, curbAt, HARBOR } from './land.js';
import { townStreets, STREET, LANE } from './streets.js';
import { ROADS, LINKS, OVAL, TOWNS, BRIDGE_NAMES, TUNNEL, BOULEVARD, RAMPS, INTERCHANGE, WX, WZ } from './plan.js';

/** Ev sahibi yolun, resim noktasına en yakın yerindeki yüksekliği. */
const at = (r, p) => r.query(WX(p[0]), WZ(p[1]), -1, {}).y;
const first = l => l[0], last = l => l.at(-1);
const highway = { style: 'highway', color: '#1f6b3a', hw: 10.8, narrow: 10.6, margin: 1.7, blurXZ: 130, blurY: 500, bank: [7, .055], lane: 6.6, lampEvery: 0 },
  side = { hw: 5.6, narrow: 5, margin: 2, blurXZ: 40, blurY: 220, bank: [3, .085], lane: 1.8, lampEvery: 0 };
/** Körfez Otoyolu ile Batı Sahil Yolu'nun uç uca geldiği yerin yüksekliği. */
const KNOT = max(7, wild(WX(last(ROADS.korfez)[0]), WZ(last(ROADS.korfez)[1])));

const korfez = makeRoad({ ...highway, id: 1, name: 'Körfez Otoyolu', note: 'Varol ve 1 Nisan köprüleri', ends: [track, null], ctrl: lay(ROADS.korfez, { grade: .045, cap: 45, start: at(track, first(ROADS.korfez)), end: KNOT }) });
const yenibag = makeRoad({ ...highway, id: 2, name: 'Yenişehir Girişi', note: 'Taşlı kavşağından şehre', ends: [track, korfez], ctrl: lay(ROADS.yenibag, { grade: .05, cap: 45, start: at(track, first(ROADS.yenibag)), end: at(korfez, last(ROADS.yenibag)) }) });
const CROSS = [527, 545];                                                  // batı yolunun Körfez Otoyolu'nu eş düzeyde kestiği yer
const batiyol = makeRoad({ ...side, id: 3, name: 'Gölcük – Yenişehir Yolu', note: 'Batı kıyısı', color: '#2a5d86', ends: [track, korfez], ctrl: lay(ROADS.batiyol, { start: at(track, first(ROADS.batiyol)), end: at(korfez, last(ROADS.batiyol)), pins: [{ at: CROSS, y: at(korfez, CROSS) }] }) });
const batisahil = makeRoad({ ...side, id: 4, name: 'Batı Sahil Yolu', note: 'Batı adasının doğu kıyısı', color: '#2f6f73', ends: [track, null], ctrl: lay(ROADS.batisahil, { start: at(track, first(ROADS.batisahil)), end: KNOT }) });
const salsa = makeRoad({ ...side, id: 5, name: 'Salsa Göl Yolu', note: 'Gölün çevresi', color: '#7a4a2a', ends: [track, batiyol], ctrl: lay(ROADS.salsa, { start: at(track, first(ROADS.salsa)), end: at(batiyol, last(ROADS.salsa)) }) });

/* --- Yerleşim yolları: kıyı yolları, sahil yolu ve oval pist --- */
const guney = makeRoad({ ...side, id: 6, name: 'Güney Kıyı Yolu', note: 'Batı adasının güneydoğusu', color: '#2f6f73', ends: [korfez, track], ctrl: lay(LINKS.guneykiyi, { start: KNOT, end: at(track, last(LINKS.guneykiyi)) }) });
const haci = makeRoad({ ...side, id: 7, name: 'Hacıyatmaz Yolu', note: 'Kasabanın ana caddesi', color: '#7a4a2a', ends: [track, null], ctrl: lay(LINKS.haci, { start: at(track, first(LINKS.haci)) }) });
const haciust = makeRoad({ ...side, id: 8, name: 'Kasaba Üst Yolu', note: 'Hacıyatmaz', color: '#7a4a2a', ends: [haci, haci], ctrl: lay(LINKS.haciust, { start: at(haci, first(LINKS.haciust)), end: at(haci, last(LINKS.haciust)) }) });
const sahil = makeRoad({ ...side, id: 9, name: 'Sahil Yolu', note: 'Doğu kıyısı', color: '#2a5d86', ends: [track, track], ctrl: lay(LINKS.sahil, { start: at(track, first(LINKS.sahil)), end: at(track, last(LINKS.sahil)) }) });
const oval = makeRoad({ ...side, id: 10, name: 'Sanayi Pisti', note: 'Oval pist', color: '#3a3d44', hw: 7, narrow: 7, margin: 5, blurXZ: 90, bank: [5, .09], kerbs: true, closed: true, ends: [null, null], ctrl: OVAL.map(([x, y]) => [WX(x), TOWNS.find(t => t.id === 'sanayi').h, WZ(y)]) });

const liman = makeRoad({ ...side, id: 11, name: 'Balıkçı Limanı Yolu', note: 'Hacıyatmaz barınağı', color: '#2a5d86', hw: 4.4, narrow: 4.4, ends: [haciust, haci],
  ctrl: lay(LINKS.liman, { start: at(haciust, first(LINKS.liman)), end: at(haci, last(LINKS.liman)), pins: [[96, 893], [87.5, 897], [86.5, 903], [89, 908], [98, 911]].map(at => ({ at, y: HARBOR.y })) }) });

/* --- Yenişehir rampaları: köprülerin karaya bastığı yerden şehrin çevre caddesine --- */
const ramp = { ...side, hw: 4.4, narrow: 4.4, margin: 1.6 };
const rampNisan = makeRoad({ ...ramp, id: 12, name: '1 Nisan Rampası', note: 'Yenişehir inişi', color: '#2a5d86', ramp: true, ends: [korfez, null], ctrl: lay(RAMPS.nisan, { start: at(korfez, first(RAMPS.nisan)), end: 9 }) });
const rampVarol = makeRoad({ ...ramp, id: 13, name: 'Varol Rampası', note: 'Yenişehir inişi', color: '#2a5d86', ramp: true, ends: [korfez, null], ctrl: lay(RAMPS.varol, { start: at(korfez, first(RAMPS.varol)), end: 9 }) });
export const roads = [track, korfez, yenibag, batiyol, batisahil, salsa, guney, haci, haciust, sahil, oval, liman, rampNisan, rampVarol];
/** Yerleşimlerin dışındaki (planda adı olan) yol sayısı; bundan sonrakiler şehir sokağıdır. */
export const NAMED = roads.length;
/* Kasaba sokağının ucu, yakınındaki yolun tam ortasına oturur: ne boşta biter ne de öbür yana taşar */
const snapped = s => { if (s.town.kind !== 'kasaba' || s.closed) return s.ctrl; const q = {}, c = s.ctrl.slice();
  for (const end of [0, c.length - 1]) { const [x, , z] = c[end]; let best = 14, p = null; for (const r of roads) { if (r.gap(x, z) > 20) continue; r.query(x, z, -1, q); const d = Math.hypot(q.lat, q.over); if (d < best) { best = d; p = [x + q.tz * q.lat, c[end][1], z - q.tx * q.lat]; } } if (p) c[end] = p; }
  return c; };
for (const s of townStreets(roads)) roads.push(makeRoad({ ...(s.town.kind === 'kasaba' ? LANE : STREET), id: roads.length, name: `${s.town.name} Sokağı`, note: s.town.name, closed: s.closed, ctrl: snapped(s), ends: [null, null], town: s.town }));
for (const r of roads) if (r.style === 'city' || r === liman) { r.rail[0].fill(0); r.rail[1].fill(0); }
track.ends = [null, null];
const BASE = []; { let n = 0; for (const r of roads) { BASE.push(n); r.base = n; n += r.N; } }
/** Ağ çapında örnek numarası: yolu ve örneği tek sayıda taşır (fiziğin ipucu). */
const roadOf = h => { let k = roads.length - 1; while (h < BASE[k]) k--; return roads[k]; };   // serbest tabliyelerin numaraları sondadır: net.query ayrıca bakar

/* --- Kavşaklar: 45 m içindeki komşu yolun en yakın örneği önceden bulunur --- */
{ const q = {}, grid = new Map(), cell = (x, z) => Math.floor(x / 52) * 4096 + Math.floor(z / 52);   // 52 m'lik karede ve komşularında örneği olan yollar: ötekiler hiç sorgulanmaz
  for (const b of roads) for (let i = 0; i < b.N; i += 4) for (const dx of [-52, 0, 52]) for (const dz of [-52, 0, 52]) { const k = cell(b.px[i] + dx, b.pz[i] + dz); let s = grid.get(k); if (!s) grid.set(k, s = new Set()); s.add(b); }
  for (const a of roads) { a.near = Array(a.N).fill(null);
  for (let i = 0; i < a.N; i++) for (const b of grid.get(cell(a.px[i], a.pz[i])) || []) if (b !== a) { b.query(a.px[i], a.pz[i], -1, q); if (abs(a.py[i] - b.py[q.i]) < 4.6 && (a.px[i] - b.px[q.i]) ** 2 + (a.pz[i] - b.pz[q.i]) ** 2 < 2025) (a.near[i] ||= []).push([b, q.i]); } } }

/* --- Bağlantı yolunun ucu ev sahibi yolun düzlemine oturur, sonra kendi yüksekliğine ayrılır --- */
{ const q = {}; for (const r of roads) { if (r === track || r.style === 'city') continue; const w = new Float32Array(r.N), y = Array.from(r.py);
  for (let i = 0; i < r.N; i++) { const e = min(i, r.N - 1 - i) * r.ds; if (e > 170) continue; const host = r.ends[i < r.N / 2 ? 0 : 1]; if (!host) continue; host.query(r.px[i], r.pz[i], -1, q); const d = abs(q.lat), k = smooth(58, 13, d) * smooth(165, 110, e), dot = r.tx[i] * q.tx + r.tz[i] * q.tz; w[i] = k;
    if (d < 14 && abs(dot) > .7) for (const [lat, near] of [[1, host.offR], [-1, host.offL]]) { const o = (lat > 0) === (dot > 0) ? r.offR : r.offL; if (q.lat * lat <= 0) o[i] = min(o[i], max(near[q.i] - .4 + d, 1)); }                      // çatalın karşı yanındaki bariyer kesilmez
     y[i] = lerp(y[i], q.y - host.bank[q.i] * (q.lat - clamp(q.lat, -13, 13)), k); }
  const keep = y.slice(); r.blur(y, 45, true); for (let i = 0; i < r.N; i++) { r.py[i] = lerp(y[i], keep[i], smooth(.9, 1, w[i])); r.bank[i] *= 1 - w[i]; } } }

/* Sokak, kestiği ana yolun kotuna yaklaşırken yumuşakça iner ya da çıkar: kavşakta basamak olmaz */
{ const q = {}; for (const r of roads) { if (r.style !== 'city') continue; const y = Array.from(r.py), w = new Float32Array(r.N);
  for (let i = 0; i < r.N; i++) for (const [b] of r.near[i] || []) { if (b.style === 'city') continue; b.query(r.px[i], r.pz[i], -1, q); if (q.over) continue; const k = smooth(34, 6, abs(q.lat) - q.off); if (k > w[i]) { w[i] = k; y[i] = lerp(r.py[i], q.y, k); } }
  if (!w.some(Boolean)) continue; const keep = y.slice(); r.blur(y, 40, true); for (let i = 0; i < r.N; i++) r.py[i] = lerp(y[i], keep[i], smooth(.85, 1, w[i])); } }

/* Körfez Otoyolu'nun batı ucu dar sahil yoluna incelir; bölünmüş yollarda ayırıcı, uçlarda ve kavşak ağızlarında açıktır */
{ const T = korfez, W = T.hw - side.hw; for (let i = 0; i < T.N; i++) { const k = smooth(190, 40, T.length - i * T.ds); T.padL[i] = T.padR[i] = -W * k; T.offL[i] -= W * k; T.offR[i] -= W * k; } }
for (const T of [track, korfez, yenibag]) { T.median.fill(1);
  const open = (x, z, n = 20) => { const i = T.query(x, z, -1, {}).i; for (let d = -n; d <= n; d++) T.median[T.at(i + d)] = 0; };
  if (!T.closed) { const n = Math.round(150 / T.ds); for (let i = 0; i < n; i++) T.median[i] = T.median[T.N - 1 - i] = 0; if (T === korfez) for (let i = T.N - Math.round(260 / T.ds); i < T.N; i++) T.median[i] = 0; }
  for (const r of roads) r.ends.forEach((host, end) => { if (host === T) { const i = end ? r.N - 1 : 0; open(r.px[i], r.pz[i]); } });
  /* şehir sokağının eş düzeyde karşıya geçtiği yerde de ayırıcı açılır */
  const q = {}; for (const r of roads) if (r.style === 'city') for (let i = 0; i < r.N; i++) { if (T.gap(r.px[i], r.pz[i]) > 2) continue; T.query(r.px[i], r.pz[i], -1, q); if (!q.over && abs(q.lat) < 1.5 && abs(q.y - r.py[i]) < .8) open(r.px[i], r.pz[i], Math.round(14 / T.ds)); } }
{ const x = WX(CROSS[0]), z = WZ(CROSS[1]), i = korfez.query(x, z, -1, {}).i; for (let d = -14; d <= 14; d++) korfez.median[korfez.at(i + d)] = 0; }
/* Varol inişi otoyola orta çizgiden bağlanıp karşı yöne geçer: kestiği yerde orta bariyer açılır (hemzemin kavşak) */
{ const q = {}; for (let s = 0; s < 150; s += 4) { const i = rampVarol.idx(s), w = korfez.query(rampVarol.px[i], rampVarol.pz[i], -1, q); if (Math.abs(w.lat) < 9) for (let d = -5; d <= 5; d++) korfez.median[korfez.at(w.i + d)] = 0; } }

/* --- Köprüler: yolun suyun üstünden geçtiği her uzun parça --- */
export const crossings = [];
for (const r of roads) { const runs = [];
  for (let i = 0; i < r.N; i++) { if (coastDist(r.px[i], r.pz[i]) >= 0) continue; const run = runs.at(-1); if (run && i - run[1] < 40) run[1] = i; else runs.push([i, i]); }
  for (const [a, b] of runs) { if ((b - a) * r.ds < 56) continue; const i0 = max(a - 8, 0), i1 = min(b + 8, r.N - 1), mid = (i0 + i1) >> 1;
    crossings.push({ road: r, sea: true, i0, i1, mid, type: 1, gap: r.py[mid], best: 0, name: 'Köprü', wy: 0, hw: 60, ri: 0 }); } }
/* Planda adı olan köprüler: ada en yakın açıklık */
for (const [name, px, py] of BRIDGE_NAMES) { let best = null, bd = 1500; for (const c of crossings) { if (c.name !== 'Köprü') continue; const d = Math.hypot(c.road.px[c.mid] - WX(px), c.road.pz[c.mid] - WZ(py)); if (d < bd) { bd = d; best = c; } } if (best) best.name = name; }
for (const c of crossings) { const r = c.road;
  for (let i = c.i0; i <= c.i1; i++) { r.span[i] = c.type; r.deck[i] = (i - c.i0) * r.ds; }
  for (let i = c.i0 - 16; i <= c.i1 + 16; i++) { const j = r.at(i), k = smooth(16, 3, max(c.i0 - i, i - c.i1, 0)); for (const o of [r.offL, r.offR]) o[j] = lerp(o[j], r.hw + 1.15, k); r.paved[j] = lerp(r.paved[j], min(r.paved[j], r.hw - .5), k); } }   // korkuluk yola yaklaşır

/* --- Dağ tüneli: ana yolun plandaki parçası --- */
export const tunnels = [];
{ const [i0, i1] = TUNNEL.map(([px, py]) => track.query(WX(px), WZ(py), -1, {}).i); track.tunnel = new Uint8Array(track.N).fill(1, i0, i1 + 1); tunnels.push({ road: track, i0, i1 });
  /* İçeride banket yoktur: asfalt kaldırıma dayanır, duvar (bordür) biraz yaklaşır */
  for (let i = i0 - 16; i <= i1 + 16; i++) { const k = smooth(16, 3, max(i0 - i, i - i1, 0)); for (const o of [track.offL, track.offR]) o[i] = lerp(o[i], track.hw + .9, k); track.paved[i] = lerp(track.paved[i], track.hw + .88, k); } }

/* --- Yenişehir bulvarı: batı yolu şehirde çok şeritli olur, iki yerde ortası adalı döner kavşak açılır --- */
export const boulevard = { road: batiyol, median: .9, rounds: [], R: 21, island: 7.5, i0: 0, i1: 0 };
{ const T = batiyol, q = {}, s = p => T.query(WX(p[0]), WZ(p[1]), -1, q).s, a = s(BOULEVARD.from), b = s(BOULEVARD.to), HALF = 12, RAMP = 70;
  boulevard.rounds = BOULEVARD.rounds.map(p => { const i = T.query(WX(p[0]), WZ(p[1]), -1, q).i; return { i, s: i * T.ds, x: T.px[i], z: T.pz[i], y: T.py[i] }; });
  T.boulevard = new Uint8Array(T.N);
  for (let i = 0; i < T.N; i++) { const d = i * T.ds, k = smooth(a - RAMP, a, d) * smooth(b + RAMP, b, d); if (k <= 0) continue;
    let half = lerp(T.offR[i], HALF, k); const V = BOULEVARD.viaduct; for (const r of boulevard.rounds) half = max(half, lerp(half, V.spread, k * smooth(V.half + 55, V.half + 17, abs(d - r.s))));   // viyadüğün iki yanında da ikişer şerit kalsın
    for (const r of boulevard.rounds) { const e = abs(d - r.s); if (e < boulevard.R) half = max(half, Math.sqrt(boulevard.R ** 2 - e * e)); }
    T.offR[i] = T.offL[i] = half; T.paved[i] = lerp(T.paved[i], T.hw, k); T.padL[i] = T.padR[i] = (half - T.paved[i]) * smooth(0, .35, k); T.boulevard[i] = k > .5 ? 1 : 0; T.rail[0][i] = T.rail[1][i] = 0; T.kerb[i] = false; }
  boulevard.i0 = T.boulevard.indexOf(1); boulevard.i1 = T.boulevard.lastIndexOf(1);
  T.cross = Float32Array.from({ length: T.N }, (_, i) => { let d = 99; for (const [o] of T.near[i] || []) if (o.style === 'city') { o.query(T.px[i], T.pz[i], -1, q); if (q.over < 8 && abs(q.tx * T.tx[i] + q.tz * T.tz[i]) < .8) d = min(d, abs(q.lat) - 1.25); } return d; }); }

/* --- Viyadükler: bulvarın ortasında, döner kavşağın üstünden geçen ikinci kat. Ayrı bir yol değildir: aynı yolun orta şeridinde,
   yüksekliği zaten orada olan araca (y) görünen bir tabliye katmanıdır; alttan geçen araç onu görmez. --- */
export const viaducts = boulevard.rounds.map(r => ({ ...BOULEVARD.viaduct, s: r.s, i: r.i, x: r.x, z: r.z, y: r.y }));
/** s konumunda tabliyenin bulvardan yüksekliği: uçlarda yumuşak, arada sabit eğim (en çok %9). */
export function viaductRise(v, s) { const d = abs(s - v.s); if (d >= v.half) return 0; if (d <= v.flat) return v.rise;
  const e = .2, t = (v.half - d) / (v.half - v.flat); return v.rise * (t < e ? t * t / (2 * e * (1 - e)) : t < 1 - e ? (t - e / 2) / (1 - e) : 1 - (1 - t) ** 2 / (2 * e * (1 - e))); }
const vq = {};
/* --- Katlı kavşak: serbest tabliyeler. Yol ağına (roads) girmezler; kavşak, kaldırım, arazi hesabı yapmazlar, yalnız kendi yüksekliğindeki araca görünürler --- */
/* Bulvarın bitiminden doğu kavşağına kadar batı yolu da her yönde iki şerittir: katlı kavşağın kolları geniş yola iner */
{ const T = batiyol, e = boulevard.i1 * T.ds; T.wide = new Uint8Array(T.N);
  for (let i = 0; i < T.N; i++) { const k = smooth(e - 34, e + 26, i * T.ds); if (!k) continue; T.paved[i] = max(T.paved[i], lerp(T.paved[i], korfez.hw, k)); T.offL[i] = T.offR[i] = max(T.offR[i], T.paved[i] + 1.9); T.padL[i] *= 1 - k; T.padR[i] *= 1 - k; T.wide[i] = i * T.ds > e ? 1 : 0; if (i * T.ds > e + 55 && i * T.ds < T.length - 85) T.median[i] = 1; } }   /* kavşağın ve şehrin ağzı açık kalır */
export const decks = [];
{ const W = INTERCHANGE.width, N0 = [WX(INTERCHANGE.at[0]), WZ(INTERCHANGE.at[1])];
  /* kol: [ev sahibi yol, düğümden dışarı gidişin s yönü] */
  const LEGS = { kuzey: [korfez, 1], guney: [korfez, -1], bati: [batiyol, -1], dogu: [yenibag, -1] };
  /** Kolun düğümden d metre ötesinde, gidiş yönünün sağında duran nokta; extra: asfalttan daha da dışarı. out: düğümden uzaklaşan akım */
  const beside = (name, d, extra, out) => { const [r, way] = LEGS[name], s0 = r.query(N0[0], N0[1], -1, {}).s, i = r.idx(clamp(s0 + way * d, 2, r.length - 2)), k = out ? way : -way, tx = r.tx[i] * k, tz = r.tz[i] * k, lat = r.paved[i] + W - 2.4 + extra; return [r.px[i] - tz * lat, r.pz[i] + tx * lat]; };
  const smoothly = t => t <= 0 ? 0 : t >= 1 ? 1 : t < .2 ? t * t / .32 : t > .8 ? 1 - (1 - t) ** 2 / .32 : (t - .1) / .8;
  INTERCHANGE.decks.forEach((D, n) => {
    /* uçlar: önce yola yaslanan katılma şeridi, sonra yanına ayrılır; yükselme ayrıldıktan sonra başlar */
    /* uç: yolun sağ şeritlerinin içinde başlar (-6.6), yana kayarak ayrılır. Batıda şehrin ilk sokağına değmemek için daha kısadır */
    const END = leg => { const d0 = leg === 'bati' ? 142 : D.level ? 232 : 180; return [[d0 + 140, -6.6], [d0 + 96, -4], [d0 + 48, 1.8], [d0, 6.5]]; };
    const pts = [...END(D.from).map(([d, e]) => beside(D.from, d, e, false)), ...D.via.map(([x, z]) => [N0[0] + x, N0[1] + z]), ...END(D.to).reverse().map(([d, e]) => beside(D.to, d, e, true))];
    const R = makeRoad({ name: INTERCHANGE.name, note: 'Katlı kavşak', style: 'deck', color: '#1f6b3a', hw: W, narrow: W, margin: 0, ctrl: pts.map(([x, z]) => [x, 0, z]), blurXZ: 50, blurY: 1, bank: [0, 0], lane: 1.75 });
    const hosts = [LEGS[D.from][0], LEGS[D.to][0]], under = (h, i) => { const q = h.query(R.px[i], R.pz[i], -1, {}); return { q, y: q.y }; };
    const level = INTERCHANGE.levels[D.level], L0 = 126 /* taralı üçgen bitmeden kol yükselmez: yoksa üçgen havada kalır */, climb = min(level / .064, R.length / 2 - L0), i0 = R.idx(L0), i1 = R.idx(R.length - L0);
    /* taban: katılma şeridinde ev sahibi yolun yüzeyi, ayrıldıktan sonra iki uç arasında düz; kırıklar yumuşatılır */
    const a = under(hosts[0], i0).y, b = under(hosts[1], i1).y, base = Float32Array.from({ length: R.N }, (_, i) => i < i0 ? under(hosts[0], i).y + .04 : i > i1 ? under(hosts[1], i).y + .04 : lerp(a, b, (i - i0) / (i1 - i0)) + .04);
    R.blur(base, 70, true); R.rise = new Float32Array(R.N);
    /* ağız bölümünde taban yumuşatılmaz: yolun yüzeyine ve yatıklığına birebir oturur */
    for (let i = 0; i < R.N; i++) { const s = i * R.ds, e = min(s, R.length - s), h = hosts[s < R.length / 2 ? 0 : 1], u = under(h, i), k = smooth(L0 + 24, L0 + 170, e); R.rise[i] = level * smoothly((e - L0) / climb); R.py[i] = lerp(u.y + .006, base[i], k) + R.rise[i];   /* yolla aynı kot: fark tekerde basamak olur (görüntüde üstte kalması roadside.js'te) */
      R.bank[i] = h.bank[u.q.i] * Math.sign(h.tx[u.q.i] * R.tx[i] + h.tz[u.q.i] * R.tz[i]) * (1 - smooth(L0, L0 + 60, e)); }
    R.offL.fill(W); R.offR.fill(W); R.paved.fill(W); R.kerb.fill(false); R.median.fill(0); R.rail[0].fill(0); R.rail[1].fill(0); R.walks = R.flat = null;
    R.id = 100 + n; R.hosts = hosts; R.free = true;
    decks.push(R);
  });
  /* Katılma şeridinde ev sahibi yolun bariyeri açılır */
  for (const R of decks) for (let i = 0; i < R.N; i++) { if (R.rise[i] > 4.5) continue; for (const h of R.hosts) { const q = h.query(R.px[i], R.pz[i], -1, {}); if (q.over || abs(q.lat) > q.off + W + 1.5 || R.rise[i] > 1.6 && abs(abs(q.lat) - q.off) > W + 1.2) continue; const rail = h.rail[q.lat > 0 ? 1 : 0]; for (let d = -3; d <= 3; d++) rail[h.at(q.i + d)] = 0; } }
  /* Ayrılma ve katılma ağzı: kolun yola bakan kenarı (side) yolun asfalt kenarında biter; yolun içinde kalan kısım çizilmez, aradaki üçgen asfaltla dolar. reach: eksenden yola doğru uzanma (m) */
  for (const R of decks) { R.reach = new Float32Array(R.N).fill(W - .2); R.side = -1; for (let i = 0; i < R.N; i++) { if (R.rise[i] > .12) continue; const h = R.hosts[i < R.N / 2 ? 0 : 1], q = h.query(R.px[i], R.pz[i], -1, {}); if (q.over) continue; const e = abs(q.lat) - h.paved[q.i]; if (e > W + 2.6) continue;
      R.side = Math.sign((h.px[q.i] - R.px[i]) * -R.tz[i] + (h.pz[q.i] - R.pz[i]) * R.tx[i]) || R.side; R.reach[i] = max(.2 - W, e + .25);
      /* yolun o kenarında banket çakılı yoktur, kenar çizgisi kesiklidir */
      if (e < W + 1.5) { h.merge ||= [new Uint8Array(h.N), new Uint8Array(h.N)]; const m = h.merge[q.lat > 0 ? 1 : 0]; for (let d = -2; d <= 2; d++) m[h.at(q.i + d)] = 1; } } }
}
const dq = {};
/** (x, z) bir serbest tabliyenin (pad payıyla) üstünde ya da altında mı? Direk, ağaç ve bina koymayanlar sorar. */
export const nearDeck = (x, z, pad = 0) => decks.some(R => R.gap(x, z) <= R.hw + 7 + pad && (R.query(x, z, -1, dq), !dq.over && abs(dq.lat) < (R.reach && dq.lat * R.side > 0 ? max(R.hw, R.reach[dq.i]) : R.hw) + pad));
const hits = [];
/** Yüksekliği y olan aracın bastığı serbest tabliye: erişebildiği en üstteki. */
function deckAt(x, z, y) { let best = null; decks.forEach((R, n) => { if (R.gap(x, z) > R.hw + 7) return; const q = R.query(x, z, -1, hits[n] ||= {}); const g = q.lat * R.side > 0 ? max(R.hw, R.reach[q.i]) : R.hw; if (q.over || y <= q.y - 1.6 || abs(q.lat) > g) return; if (!best || q.y > best.y) best = q; }); return best; }
/** (x, z) bir viyadüğün ayak izindeyse bulvar sorgusu (y: tabliyenin yüksekliği), değilse null. */
export function viaductAt(x, z) {
  for (const v of viaducts) { if ((x - v.x) ** 2 + (z - v.z) ** 2 > (v.half + 8) ** 2) continue; batiyol.query(x, z, v.i, vq); if (abs(vq.lat) > v.width || abs(vq.s - v.s) >= v.half) continue; vq.y += viaductRise(v, vq.s); return vq; }
  return null;
}

/* --- Yerleşim zemininde giden yol parçaları (flat) ve bunlardan kaldırımlı olanları (walks) ---
   Yerleşim sınırı ızgarada zikzaklıdır: kısa kesikler doldurulur, kısa parçalar atılır. Zeminden yüksekte, dolguda giden yol şehir içi sayılmaz. */
for (const r of roads) { if (r.village) continue;
  const low = i => !r.span[i] && !r.tunnel?.[i], near = (i, t) => r.py[i] - TOWNS[t - 1].h < 2.2;
  const flat = r.flat = Uint8Array.from({ length: r.N }, (_, i) => { const t = inTown(r.px[i], r.pz[i]); return t && low(i) && near(i, t) ? t : 0; });
  if (r.style !== 'city') {
    const runs = (on, f) => { for (let a = 0; a < r.N;) { let b = a; while (b < r.N && !!flat[b] === on) b++; if (b > a) f(a, b); a = b > a ? b : a + 1; } };
    runs(false, (a, b) => { const t = a && b < r.N && flat[a - 1]; if (!t || b - a >= 12) return; for (let i = a; i < b; i++) if (!low(i) || !near(i, t)) return; flat.fill(t, a, b); });
    runs(true, (a, b) => { if (b - a < 20 && a && b < r.N) flat.fill(0, a, b); });
  }
  r.walks = Uint8Array.from(flat, t => t && r.name !== 'Sanayi Pisti' && TOWNS[t - 1].kind !== 'kasaba' ? 1 : 0); }

/* --- Şehir içinde ana yol bulvardır: orta ayırıcı ve bariyer yoktur --- */
for (const r of roads.slice(0, NAMED)) for (let i = 0; i < r.N; i++) if (r.flat?.[i]) r.median[i] = r.rail[0][i] = r.rail[1][i] = 0;
/* --- Sokakta en yakın kesişmeye uzaklık (m), geniş yolda onun kenarından: yaya geçidi ve dur çizgisi buradan çizilir --- */
/* İnen rampalar şehirde sokak gibi boyanır: onlar için de aynı uzaklık (yalnız sokaklara ve bulvara karşı; otoyoldan ayrıldıkları yer sayılmaz) */
{ const q = {}, measure = (r, counts) => Float32Array.from({ length: r.N }, (_, i) => { let d = 99; for (const [b] of r.near[i] || []) { if (!counts(b)) continue; b.query(r.px[i], r.pz[i], -1, q); if (q.over < 8 && abs(q.tx * r.tx[i] + q.tz * r.tz[i]) < .8) d = min(d, abs(q.lat) - max(0, (b.style !== 'city' && b.walks?.[q.i] ? (q.lat > 0 ? b.offR : b.offL)[q.i] : b.paved[q.i]) - 3.75)); } return d; });
  for (const r of roads) { if (r.style === 'city') r.cross = measure(r, () => true); else if (r.ramp) r.paintCross = measure(r, b => b.style === 'city' || b === boulevard.road); } }

/* --- Seyir cepleri: asfalt ve bariyer bir yanda genişler --- */
export const viewpoints = [
  { road: track, name: 'Kuzey Kıyısı Seyir Cebi', near: [712, 68], side: -1, len: 60, depth: 11 },
  { road: track, name: 'Batı Kıyısı Seyir Cebi', near: [90, 500], side: -1, len: 60, depth: 11 },
  { road: salsa, name: 'Salsa Gölü Seyri', near: [722, 205], side: 1, len: 44, depth: 10 }];
/** Yol kenarındaki öteki cepler (istasyon, tesis, durak): yerleşimlerle birlikte gelecek. */
export const bays = [];
for (const b of [...viewpoints, ...bays]) if (b.near) b.s = b.road.query(WX(b.near[0]), WZ(b.near[1]), -1, {}).s;
for (const v of [...viewpoints, ...bays]) { const r = v.road, i = v.i = r.idx(v.s), n = Math.round((v.len / 2 + 20) / r.ds), pad = v.side > 0 ? r.padR : r.padL, off = v.side > 0 ? r.offR : r.offL;
  for (let k = -n; k <= n; k++) { const j = r.at(i + k), w = v.depth * smooth(v.len / 2 + 18, v.len / 2, abs(k * r.ds)); pad[j] = max(pad[j], w); off[j] = r.hw + 1.4 + w > off[j] ? r.hw + 1.4 + w : off[j]; r.kerb[j] = r.kerb[j] && w < .1; }
  const p = r.world(i, v.side * (r.hw + v.depth * .5), 0, {}); v.x = p.x; v.y = p.y; v.z = p.z; }
buildCorners(roads);                                                       // bordür köşeleri yayla döner
/** Kavşaklar: levhalar, harita ve lambalar için. */
export const junctions = roads.slice(1).flatMap(r => r.ends.flatMap((host, end) => { if (host !== track) return []; const i = end ? r.N - 1 : 0, q = track.query(r.px[i], r.pz[i], -1, {}); return [{ s: q.s, i: q.i, road: r, end }]; }));
/** Bütün kavşak ağızları: { x, y, z, road, end, host }. */
export const mouths = roads.slice(1).flatMap(r => r.ends.flatMap((host, end) => { const i = end ? r.N - 1 : 0; return host ? [{ x: r.px[i], y: r.py[i], z: r.pz[i], road: r, end, host, i: host.query(r.px[i], r.pz[i], -1, {}).i }] : []; }));

/* --- Birleşik sorgu --- */
const pool = roads.map(() => ({})), list = [];
const depth = q => q.over > 0 ? q.over + max(0, abs(q.lat) - q.off) : abs(q.lat) - q.off;             // uçtan taşma: gerçek uzaklığı kadar dışarıda
/** Noktayı yakın komşu yollarla birlikte sorgular; list: yol sırasına dizilmiş sonuçlar. */
function gather(x, z, road, i) {
  list.length = 0; const me = road.query(x, z, i, pool[road.id]); list.push(me); const n = road.near[me.i];
  if (n) { for (const [b, j] of n) list.push(b.query(x, z, j, pool[b.id])); list.sort((a, b) => a.road.id - b.road.id); } return me;
}
/** Ana yolun asfaltı önceliklidir; dışına çıktıkça tali yolun düzlemi devralır. */
function joinY(own) { let sum = 0, w = 0, rest = 1; for (const q of list) { const l = abs(q.lat), k = (q.over > 0 ? smooth(6, 0, q.over) : 1) * smooth(min(q.edge, q.off) + 10, min(q.edge, q.off), l); sum += rest * k * q.y; w += rest * k; rest *= 1 - k; } return w > 1e-4 ? sum / w : own; }
for (const r of roads) r.join = (x, z, i) => { const me = gather(x, z, r, i); return joinY(me.y); };
{ let n = BASE.at(-1) + roads.at(-1).N; for (const R of decks) { R.base = n; n += R.N; } }

/** Bordür çizgisinin orta çizgiden uzaklığı: sokakta asfaltın kenarı, yerleşimdeki ana yolda kenar şeridinin dışı. */
const curbLine = q => q.road.curb || !q.road.walks?.[q.i] ? q.road.hw : q.off;
export const net = {
  /** Dünya (x,z) → içinde bulunulan yol. hint: önceki out.h (yoksa −1). Ek alanlar: road, h, over, edge (asfalt sınırı). */
  query(x, z, hint, out = {}, y = Infinity) {
    let road = track, i = -1;
    const free = hint >= 0 && decks.length && hint >= decks[0].base ? decks.findLast(R => hint >= R.base) : null;
    if (free) { const j = min(hint - free.base, free.N - 1); road = free.hosts[j < free.N / 2 ? 0 : 1]; i = road.query(free.px[j], free.pz[j], -1, pool[road.id]).i; }   // tabliyeden gelen ipucu: altındaki yola çevrilir
    else if (hint >= 0) { road = roadOf(hint); i = hint - road.base; }
    else { let best = 1e9; for (const r of roads) { if (r.gap(x, z) >= best) continue; const q = r.query(x, z, -1, pool[r.id]), d = Math.hypot(x - r.px[q.i], z - r.pz[q.i]); if (d < best) { best = d; road = r; i = q.i; } }
    }
    let own = gather(x, z, road, i);
    if (list.length > 1) { const y = joinY(own.y), m = list[0]; if (m.road === track && abs(m.lat) < m.edge) own = m; else for (const q of list) if (depth(q) < depth(own)) own = q; Object.assign(out, own); out.y = y; } else Object.assign(out, own);
    /* Kaldırım: şehir sokağında asfaltın, yerleşimdeki ana yolda bordür çizgisinin dışı yükselir; kavşakta öbür yolun asfaltında yok */
    const kerbed = out.road.curb || !out.over && out.road.walks?.[out.i] && abs(out.lat) < out.off + 3.45;
    out.kerbed = 0;                                                        // 1: döşemenin üstü
    out.lift = 0;                                                          // y'nin kaldırımdan gelen payı: araç bunu süspansiyonla yumuşatır
    if (kerbed && !out.over) { const e = abs(out.lat) - curbLine(out); if (e > -.05) { let k = smooth(-.05, .12, e); for (const q of list) if (q.road !== out.road && !q.over) k *= smooth(-.05, .12, abs(q.lat) - curbLine(q)); k *= smooth(-.05, .12, cornerDepth(x, z)); out.lift = curbAt(x, z) * k; out.y += out.lift; out.kerbed = k > .5 && abs(out.lat) < out.off + (out.road.curb ? .45 : 3.45) ? 1 : 0; } }
    out.h = out.road.base + out.i; out.tunnel = out.road.tunnel?.[out.i] || 0; out.via = 0;
    if (y < Infinity) { const d = viaductAt(x, z); if (d && y > d.y - 1.6) Object.assign(out, d, { off: 99, edge: 99, road: batiyol, h: batiyol.base + d.i, kerbed: 0, lift: 0, tunnel: 0, over: 0, via: 1 });
      const f = deckAt(x, z, y); if (f && f.y > out.y - 1 && !(f.road.rise[f.i] < .3 && !out.over && abs(out.lat) < out.road.paved[out.i] - .2)) /* ayrılma ağzında yolun kendi asfaltı yoldur */ Object.assign(out, f, { off: 99, edge: 99, h: f.road.base + f.i, kerbed: 0, lift: 0, tunnel: 0, over: 0, via: 1 }); }
    else if (free) { const j = min(hint - free.base, free.N - 1), f = free.query(x, z, j, {}); if (!f.over && abs(f.lat) <= free.hw + 1) Object.assign(out, f, { off: 99, edge: 99, h: free.base + f.i, kerbed: 0, lift: 0, tunnel: 0, over: 0, via: 1 }); }   // araç tabliyeye konurken
    return out;
  },
  /** Nokta, except dışındaki bir yolun koridoruna (bariyer + pad) giriyor mu? */
  taken(x, z, except, i, pad = 0) { const n = except.near?.[i]; if (!n) return false; for (const [b, j] of n) { const q = b.query(x, z, j, pool[b.id]); if (depth(q) < pad) return true; } return false; },
  /** Komşu yolun asfaltının içine ne kadar girilmiş (m, dışarıdaysa negatif)? */
  inside(x, z, except, i, first = false) { const n = except.near?.[i]; let best = -99; if (n) for (const [b, j] of n) { if (first && b.id > except.id) continue; const q = b.query(x, z, j, pool[b.id]); if (!q.over) best = max(best, b.paved[q.i] + (q.lat > 0 ? b.padR : b.padL)[q.i] - abs(q.lat)); } return best; },
};
