/* Arazi yükseklikleri, karolar hâlinde kurulan arazi ağı ve deniz. Dünya büyük olduğundan yalnız yakın çevre ayrıntılı kurulur:
   yakında 8 m, ortada 16 m aralıklı karolar; uzakta 64 m aralıklı, birkaç karoyu tek çağrıda çizen öbekler. */
import * as THREE from 'three';
import { PI, abs, min, max, hypot, floor, clamp, lerp, smooth, fbm } from './utils.js';
import { net, roads, crossings, tunnels, decks as ramps } from './network.js';
import { T_CELL, T_NX, T_NZ, X0, Z0, X1, Z1, gridAt, natural, forest, town, inTown } from './land.js';
import { TOWNS } from './plan.js';
import { view } from './chunks.js';
import { decks, slopeAt } from './obstacles.js';
import { hardEdge, vergeDrop } from './edges.js';
import { uTime, scene, addMesh, keepDry } from './scene.js';
import { TRI } from './surfaces.js';

export { T_CELL, T_NX, T_NZ, X0, Z0, X1, Z1, gridAt };
const N1 = T_NX + 1, SIZE = N1 * (T_NZ + 1);
const bored = new Uint8Array(SIZE);   // altından tünel geçen düğümler
export const heights = new Float32Array(SIZE), roadDist = new Float32Array(SIZE).fill(300), streamDist = new Float32Array(SIZE).fill(1e4), woods = new Float32Array(SIZE);

/** Yükseklik ızgarası: doğal arazi → yolların yarmaları → yolların dolgusu. Yalnız yolların çevresindeki düğümler gezilir. */
export function fillHeights() {
  const num = new Float32Array(SIZE), den = new Float32Array(SIZE), rest = new Float32Array(SIZE).fill(1), cap = new Float32Array(SIZE).fill(1e9), best = new Float32Array(SIZE).fill(1e9), from = new Int32Array(SIZE), R = 96;
  const lvl = new Float32Array(SIZE), lvlD = new Float32Array(SIZE).fill(1e9);   // yerleşim zemininde: en yakın yolun yüzeyi ve koridoruna uzaklık
  /* Yarma: dağın içinden geçen yol dar bir yarıkla değil, yayvan bir vadiyle geçsin. 32 m'lik seyrek ızgarada tutulur. */
  const C = 32, CW = (X1 - X0) / C + 1, cut = new Float32Array(CW * CW).fill(1e5);
  /** Merkeze R'den yakın ızgara düğümleri. */
  const around = (px, pz, r, step, n, f) => { for (let j = max(0, Math.ceil((pz - r - Z0) / step)), J = min(n, floor((pz + r - Z0) / step)); j <= J; j++) for (let i = max(0, Math.ceil((px - r - X0) / step)), I = min(n, floor((px + r - X0) / step)); i <= I; i++) f(i, j, X0 + i * step - px, Z0 + j * step - pz); };
  for (const r of roads) {
    /* Köprünün altında dolgu yoktur: uçlardan suya doğru biter */
    const lift = new Float32Array(r.N); for (const c of crossings) if (c.road === r) for (let i = c.i0; i <= c.i1; i++) lift[i] = 62 * min(1, min(i - c.i0, c.i1 - i) * r.ds / 16);
    const touched = [];
    for (let s = 0; s < r.N; s = s + 3 < r.N || s === r.N - 1 ? s + 3 : r.N - 1) around(r.px[s], r.pz[s], R, T_CELL, T_NX, (i, j, dx, dz) => { const d2 = dx * dx + dz * dz, k = j * N1 + i; if (d2 > R * R || d2 >= best[k]) return; if (best[k] === 1e9) touched.push(k); best[k] = d2; from[k] = s; });
    for (const k of touched) { const i = k % N1, x = X0 + i * T_CELL, z = Z0 + (k - i) / N1 * T_CELL; let s = from[k], near = best[k]; best[k] = 1e9;
      for (let o = -2; o <= 2; o++) { const q = r.at(from[k] + o), d2 = (x - r.px[q]) ** 2 + (z - r.pz[q]) ** 2; if (d2 < near) { near = d2; s = q; } }
      const lat = (x - r.px[s]) * -r.tz[s] + (z - r.pz[s]) * r.tx[s]; let d = Math.sqrt(near) - (lat > 0 ? r.offR[s] : r.offL[s]); if (d < roadDist[k]) roadDist[k] = d; if (r.tunnel && r.tunnel[r.at(s - 4)] && r.tunnel[r.at(s + 4)]) continue;
      if (town[k] && !r.span[s] && d < lvlD[k]) { const y = r.near[s] ? r.join(x, z, s) : r.py[s] + r.bank[s] * clamp(lat, -13, 13);          /* kavşakta asfaltın yüksekliği: zemin yolun üstüne çıkmaz */ if (y < TOWNS[town[k] - 1].h + 2.5) { lvlD[k] = d; lvl[k] = y; } }
      d += lift[s]; const w = 1 - smooth(4, 62, d); if (w <= 0) continue;
      const base = r.py[s] + r.bank[s] * clamp(lat, -13, 13) - 1.1, m = w * w * w / (max(d, 0) + 1) ** 2; num[k] += m * base; den[k] += m; rest[k] *= 1 - w; if (d < 5 && base < cap[k]) cap[k] = base; }
    if (r.style !== 'city') for (let s = 0; s < r.N; s += 12) { if (r.span[s] || r.tunnel?.[s]) continue; const y = r.py[s] - .6, off = r.offR[s];
      around(r.px[s], r.pz[s], 420, C, CW - 1, (i, j, dx, dz) => { const d = Math.sqrt(dx * dx + dz * dz) - off, v = y + max(0, d - 7) * lerp(.40, .62, smooth(20, 160, d)), k = j * CW + i; if (v < cut[k]) cut[k] = v; }); } }
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) {
    let h = natural[k]; const u = min(i * T_CELL / C, CW - 1.001), v = min(j * T_CELL / C, CW - 1.001), a = floor(u), b = floor(v), c = b * CW + a, top = lerp(lerp(cut[c], cut[c + 1], u - a), lerp(cut[c + CW], cut[c + CW + 1], u - a), v - b);
    if (h > top) h = lerp(top, h, .10);
    if (den[k] > 0) h = min(lerp(num[k] / den[k], h, rest[k]), cap[k]);
    /* Yerleşimde zemin asfaltın hemen altında düzdür: sokaklar hendek açmaz, yamaç kesmez */
    if (town[k]) { const H = TOWNS[town[k] - 1].h, d = lvlD[k]; h = (d < 24 ? lerp(lvl[k], H, smooth(4, 24, d)) : H) - .14; }
    heights[k] = h; }
  /* Serbest tabliyeler (katlı kavşak): zemin tabliyenin içine girmez, altında ağaç bitmez */
  for (const r of ramps) for (let s = 0; s < r.N; s += 2) around(r.px[s], r.pz[s], r.hw + 28, T_CELL, T_NX, (i, j, dx, dz) => { const d = Math.hypot(dx, dz) - r.hw, k = j * N1 + i; if (d < roadDist[k]) roadDist[k] = d; const top = r.py[s] - 1.1 + max(0, d - 10) * .5; if (heights[k] > top) heights[k] = top; });
  coverTunnels();
  for (let j = 1; j < T_NZ; j++) for (let i = 1; i < T_NX; i++) { const k = j * N1 + i, h = heights[k]; if (h < 3.4 || town[k]) continue;
    woods[k] = forest(X0 + i * T_CELL, Z0 + j * T_CELL, h, hypot(heights[k + 1] - heights[k - 1], heights[k + N1] - heights[k - N1]) / (2 * T_CELL)); }
}
/** Tünelin üstü dağ kalır: yolun çevresi en az tavanı örtecek, içeride sırt oluşturacak kadar yükseltilir. Ağızlarda yamaç dik başlar. */
function coverTunnels() {
  for (const { road: r, i0, i1 } of tunnels) {
    const a = i0 + 5, b = i1 - 5, R = 270, near = new Map();
    for (let s = a; s <= b; s += 4) for (let j = max(0, Math.ceil((r.pz[s] - R - Z0) / T_CELL)), J = min(T_NZ, floor((r.pz[s] + R - Z0) / T_CELL)); j <= J; j++) for (let i = max(0, Math.ceil((r.px[s] - R - X0) / T_CELL)), I = min(T_NX, floor((r.px[s] + R - X0) / T_CELL)); i <= I; i++) {
      const d2 = (X0 + i * T_CELL - r.px[s]) ** 2 + (Z0 + j * T_CELL - r.pz[s]) ** 2; if (d2 > R * R) continue; const k = j * N1 + i, o = near.get(k); if (!o || d2 < o[0]) near.set(k, [d2, s]); }
    for (const [k, [d2, s]] of near) { const x = X0 + (k % N1) * T_CELL, z = Z0 + floor(k / N1) * T_CELL, along = (x - r.px[s]) * r.tx[s] + (z - r.pz[s]) * r.tz[s];
      if (s < a + 4 && along < -2 || s > b - 4 && along > 2) continue;                                        // ağzın önü açık kalır
      const inward = min(s - i0, i1 - s) * r.ds, ramp = smooth(0, 240, inward), d = Math.sqrt(d2), fall = 1 - smooth(24, 58 + 200 * ramp, d); if (fall <= 0) continue;
      const top = r.py[s] + (27 + 20 * ramp) * (d < 24 ? max(.9, .55 + .9 * fbm(x * .009 + 3, z * .009, 4)) : .55 + .9 * fbm(x * .009 + 3, z * .009, 4));
      if (heights[k] < top) heights[k] += (top - heights[k]) * fall; if (d < 40) bored[k] = 1; } }
}
/** Banketin bariyer dışındaki alçalması. */
export const skirt = d => d < .7 ? 0 : d < 3 ? (d - .7) * .22 : .5 + (d - 3) * .5;
export const landAt = (x, z) => gridAt(heights, x, z);
/** Görünen zemin yüksekliği (banket + arazi). */
const eg = {};
export const visibleGround = (x, z, q) => { const d = q.over > 0 || q.road?.span[q.i] === 1 ? 99 : abs(q.lat) - q.off, h = landAt(x, z); if (d > 9) return h;
  if (!q.road || !hardEdge(q.road, q.i, q.lat > 0 ? 1 : -1, eg)) return max(q.y - skirt(d), h);                                    // banket
  const out = abs(q.lat) - eg.lat;                                                                                               // sert yüzey ve toprak eteği
  if (out <= 0) return max(h, q.lift === undefined && d > 0 ? q.y + eg.top : q.y);
  return out > 5 ? h : max(h, q.y - (q.lift || 0) + eg.top - vergeDrop(out)); };
const gq = {};
/** Ayağın basacağı yükseklik: yol, köprü tabliyesi, banket ya da arazi. from: ayağın şimdiki yüksekliği; tabliyenin altındaki yaya köprünün üstüne sıçramaz.
    out: net.query alanları ve deck (köprünün üstünde mi). */
export function getGroundHeight(x, z, from = Infinity, out = gq) {
  const q = net.query(x, z, -1, out, from), kind = q.over > 0 ? -1 : q.road.span[q.i]; q.deck = kind === 1 && abs(q.lat) < q.off + .44 && from > q.y - 1;
  if (from < Infinity) { const st = slopeAt(x, z, from); if (st !== null) { q.deck = true; return st; } }          // yaya üst geçidi ve merdiveni
  if (q.tunnel && from < Infinity && from > q.y + 7) { q.tunnel = 0; return landAt(x, z); }          // tünelin üstündeki dağda
  if (q.deck || q.kerbed || kind === 0 && abs(q.lat) < q.off) return q.y;
  const h = visibleGround(x, z, q);
  for (const d of decks) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && from > d.y - 1 && d.y > h) return d.y;          // rıhtım, iskele, mendirek
  return h;
}
export const col = h => new THREE.Color(h), PAL = { grass: col('#586a39'), dry: col('#83825a'), dark: col('#3c4c2e'), rock: col('#7d766c'), sand: col('#b5a88f'), dirt: col('#7c7060'), bare: col('#776a59'), gravel: col('#77726a'), litter: col('#494a2e'), moss: col('#3f552c'), straw: col('#9a8c66'), wet: col('#5c5546'), paving: col('#8b8981'), yard: col('#7a7266') };
/** @param road 9: yoldan uzak, 0: çakıl banket, 1: toprak; @param f orman yoğunluğu; @param sd su kenarına uzaklık */
export function groundColor(out, h, slope, x, z, road, f = gridAt(woods, x, z), sd = gridAt(streamDist, x, z)) {
  const n = fbm(x * .013, z * .013, 4), m = fbm(x * .06 + 5, z * .06, 3), b = fbm(x * .031 + 70, z * .031 + 20, 4);
  out.copy(PAL.grass).lerp(PAL.dry, smooth(.40, .66, n)).lerp(PAL.dark, smooth(.52, .75, m) * .6).lerp(PAL.bare, smooth(.55, .72, b) * .5);   // yer yer çıplak toprak
  out.lerp(PAL.straw, (1 - f) * smooth(.40, .66, n + (m - .5) * .4) * .4).lerp(PAL.moss, f * .62).lerp(PAL.litter, f * smooth(.42, .62, b) * .8);                                 // orman tabanı koyu ve yapraklı, bozkır saman sarısı
  out.lerp(PAL.rock, (1 - f) * smooth(.60, .74, b + slope * .3) * .5);
  out.lerp(PAL.rock, smooth(.62, 1.15, slope + (m - .5) * .5)).lerp(PAL.sand, smooth(4.2, 1.6, h + (m - .5) * 2)).lerp(PAL.rock, smooth(105, 215, h + (b - .5) * 70) * .75);   // yüksekte kaya açığa çıkar
  if (sd < 9) out.lerp(PAL.wet, smooth(9, 1, sd + (m - .5) * 5) * .8);
  const t = inTown(x, z); if (t) { const k = TOWNS[t - 1].kind; out.lerp(k === 'sanayi' ? PAL.yard : PAL.paving, k === 'kasaba' || k === 'sahil' ? .28 : .9); }
  if (road < 1.2) out.lerp(PAL.dirt, smooth(1.2, .5, road) * .9).lerp(PAL.gravel, smooth(.5, .1, road));
  return out.multiplyScalar(.85 + .3 * m);
}

/* --- Karolar --- */
const TC = 64, TS = TC * T_CELL, NT = T_NX / TC, BT = 4, FINE = 420, MID = 1500, KEEP = 120, STEPS = [1, 2], COARSE = 8;
const tiles = [], blocks = [], terrain = new THREE.Group(); let groundMat = null, built = 0;
/** Kare ızgaranın ve kenar eteğinin üçgenleri; aynı sıklıktaki bütün karolar bunu paylaşır. */
function topology(n) {
  const w = n + 1, l = [], ring = [];
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = b * w + a; l.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  for (let a = 0; a < n; a++) ring.push(a); for (let b = 0; b < n; b++) ring.push(b * w + n); for (let a = n; a > 0; a--) ring.push(n * w + a); for (let b = n; b > 0; b--) ring.push(b * w);
  for (let e = 0; e < ring.length; e++) { const f = (e + 1) % ring.length, a = ring[e], b = ring[f], c = w * w + e, d = w * w + f; l.push(a, b, c, b, d, c); }
  return { l, ring, count: w * w + ring.length };
}
const TOPO = {}, topo = step => TOPO[step] ||= topology(TC / step), INDEX = {};
const col3 = new THREE.Color();
/** Karonun köşe verisini dizilere, `at` köşesinden başlayarak yazar. low: uzak hâl yolu örtmesin diye yol çevresi alçaltılır. */
function vertices(t, step, drop, A, at, low = false) {
  const n = TC / step, w = n + 1, s = step * T_CELL, { ring } = topo(step);
  for (let b = 0, v = at; b < w; b++) for (let a = 0; a < w; a++, v++) { const i = t.I * TC + a * step, j = t.J * TC + b * step, k = j * N1 + i, x = X0 + i * T_CELL, z = Z0 + j * T_CELL;
    let h = heights[k]; const hx = heights[j * N1 + min(i + step, T_NX)] - heights[j * N1 + max(i - step, 0)], hz = heights[min(j + step, T_NZ) * N1 + i] - heights[max(j - step, 0) * N1 + i], l = 1 / hypot(hx / (2 * s), 1, hz / (2 * s));
    groundColor(col3, h, hypot(hx, hz) / (2 * s), x, z, 9, woods[k], 1e4);
    if (low && roadDist[k] < 48 && !bored[k]) { for (let dj = -4; dj <= 4; dj += 2) for (let di = -4; di <= 4; di += 2) h = min(h, heights[clamp(j + dj, 0, T_NZ) * N1 + clamp(i + di, 0, T_NX)]); h -= .6; }
    const tn = town[k]; if (tn) { const kind = TOWNS[tn - 1].kind; A.aGravel[v] = -(kind === 'kasaba' || kind === 'sahil' ? .3 : 1); }     // eksi değer: döşeli zemin
    A.position.set([x, h, z], v * 3); A.normal.set([-hx / (2 * s) * l, l, -hz / (2 * s) * l], v * 3); A.uv.set([x / 9, z / 9], v * 2); A.color.set([col3.r, col3.g, col3.b], v * 3); }
  ring.forEach((from, e) => { const src = at + from, v = at + w * w + e; for (const name in A) { const m = name === 'uv' ? 2 : name === 'aGravel' ? 1 : 3; for (let c = 0; c < m; c++) A[name][v * m + c] = A[name][src * m + c]; } A.position[v * 3 + 1] -= drop; });
}
const arrays = n => ({ position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), color: new Float32Array(n * 3), aGravel: new Float32Array(n) });
function geometry(A, index) { const g = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aGravel', 1]]) g.setAttribute(name, new THREE.BufferAttribute(A[name], size)); g.setIndex(index); g.computeBoundingSphere(); return g; }
function mesh(g, shadow) { const m = new THREE.Mesh(g, groundMat); m.name = 'arazi'; m.receiveShadow = shadow; m.matrixAutoUpdate = false; terrain.add(m); return m; }
function buildTile(t, lod) {
  const step = STEPS[lod], T = topo(step), A = arrays(T.count); vertices(t, step, 14, A, 0);
  t.mesh[lod] = mesh(geometry(A, INDEX[step] ||= new THREE.BufferAttribute(new Uint16Array(T.l), 1)), true); t.mesh[lod].visible = false; built++;
}
/** Uzak hâl: BT × BT karo tek ağdadır; ayrıntılısı açık olan karo dizinden çıkarılır. */
function buildCoarse() {
  const T = topo(COARSE);
  for (let J = 0; J < NT; J += BT) for (let I = 0; I < NT; I += BT) { const list = tiles.filter(t => t.I >= I && t.I < I + BT && t.J >= J && t.J < J + BT); if (!list.length) continue;
    const A = arrays(T.count * list.length); list.forEach((t, n) => vertices(t, COARSE, 45, A, n * T.count, true));
    const full = new Uint16Array(T.l.length * list.length); list.forEach((t, n) => T.l.forEach((v, i) => full[n * T.l.length + i] = v + n * T.count));
    const index = new THREE.BufferAttribute(full.slice(), 1), g = geometry(A, index), block = { list, g, full, index, size: T.l.length, dirty: false };
    mesh(g, false); for (const t of list) t.block = block; blocks.push(block); }
}
function refill(b) { let at = 0; b.list.forEach((t, n) => { if (t.cur !== 2) return; b.index.array.set(b.full.subarray(n * b.size, (n + 1) * b.size), at); at += b.size; }); b.g.setDrawRange(0, at); b.index.needsUpdate = true; b.dirty = false; }
function show(t, lod) { if (t.cur === lod) return; if (t.cur < 2) t.mesh[t.cur].visible = false; if (lod < 2) t.mesh[lod].visible = true; if (t.cur === 2 || lod === 2) t.block.dirty = true; t.cur = lod; }
const waiting = [];
/** Kameraya göre karoların ayrıntısını seçer; eksik karolardan en yakın `budget` tanesini kurar. */
export function updateTerrain(p, budget = 1) {
  const k = view.k; waiting.length = 0;
  for (const t of tiles) { const d = t.d = hypot(max(t.x0 - p.x, p.x - t.x0 - TS, 0), max(t.z0 - p.z, p.z - t.z0 - TS, 0));
    const want = d < FINE * k * (t.cur === 0 ? 1.15 : 1) ? 0 : d < MID * k * (t.cur < 2 ? 1.1 : 1) ? 1 : 2; t.want = want;
    if (want === 2 || t.mesh[want]) show(t, want); else waiting.push(t); }
  if (waiting.length) { waiting.sort((a, b) => a.d - b.d); for (const t of waiting.slice(0, budget)) { buildTile(t, t.want); show(t, t.want); } }
  for (const b of blocks) if (b.dirty) refill(b);
  if (built > KEEP) { let far = null, lod = 0; for (const t of tiles) for (let l = 0; l < 2; l++) if (t.mesh[l] && t.cur !== l && (!far || t.d > far.d)) { far = t; lod = l; }
    if (far) { terrain.remove(far.mesh[lod]); far.mesh[lod].geometry.dispose(); far.mesh[lod] = null; built--; } }
}
/** Yükleme ve ışınlanma: gereken karoların hepsi hemen kurulur. */
export const primeTerrain = p => updateTerrain(p, Infinity);

export function buildTerrain({ groundTex, groundNrm, waveNrm, soil, gravel }) {
  fillHeights();
  /* Zemin: uzakta iri leke (macro), yakında 3,8 m'lik toprak takımı, yol kenarında (aGravel) çakıl. Renk, normal ve pürüzlülük aynı taşları gösterir. */
  soil.rough.repeat.setScalar(9 / soil.tile);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, normalMap: groundNrm, normalScale: new THREE.Vector2(.7, .7), roughnessMap: soil.rough, roughness: 1 });
  mat.onBeforeCompile = s => { // üç eksenli örnekleme dik yamaçta esnemeyi, farklı ölçekler döşeme tekrarını önler
    Object.assign(s.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal }, uGrav: { value: gravel.map }, uGravN: { value: gravel.normal } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGravel; varying float vGr; varying vec3 vW, vN;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = transformed; vN = objectNormal; vGr = aGravel;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGr; varying vec3 vW, vN; uniform sampler2D uSoil, uSoilN, uGrav, uGravN; ${TRI}`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `if (tubeK(vW, -1.6).x > .5 && dot(vW.xz - uTube[1].xy, uTube[1].zw) > -1. && dot(vW.xz - uTube[2].xy, uTube[2].zw) > -1.) discard;   // tüpün içine taşan yamaç; altı tünelin tabanıyla kapalı
      vec3 wN = normalize(vN), gw = triW(wN), gp = vW / 9., sp = vW / ${soil.tile.toFixed(2)};
      vec3 g1 = triC(map, gp, gw), g2 = texture2D(map, vMapUv * .137 + .3).rgb, d1 = triC(uSoil, sp, gw), d2 = texture2D(uSoil, vW.zx * .057 + .3).rgb;
      float soilK = smoothstep(.62, .86, texture2D(map, gp.xz * .43 + .7).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.150, .128, .102), soilK * .38);
      float paved = clamp(-vGr, 0., 1.); diffuseColor.rgb *= mix(g1 * g2 * (d1 * 1.7 + .15) * (.28 + d2 * 1.44) * 1.52, vec3(.82 + d2.g * .5 + (texture2D(uGrav, vW.xz / 2.3).g - .2) * .25), paved);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 gc = texture2D(uGrav, vW.xz / ${gravel.tile.toFixed(2)}).rgb; float gn = texture2D(map, gp.xz * 1.9).r;                                                     // çakıl: kenarı düz çizgi değil, taş taş seyrelir
      float gk = smoothstep(.36, .62, vGr + (gn - .56) * 1.3 + (gc.g - .12) * 1.6) * step(.004, vGr); diffuseColor.rgb = mix(diffuseColor.rgb, gc * (.52 + g2 * .62), gk);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dn = triN(uSoilN, sp, gw) * .85 * (1. - clamp(-vGr, 0., 1.) * .9); vec2 cn = texture2D(uGravN, vW.xz / ${gravel.tile.toFixed(2)}).xy * 2. - 1.; normal = normalize(normal + mat3(viewMatrix) * mix(dn, vec3(cn.x, 0., cn.y), gk)); }`); };
  groundMat = mat;
  for (let J = 0; J < NT; J++) for (let I = 0; I < NT; I++) { let top = -1e9; for (let b = 0; b <= TC; b += 2) for (let a = 0; a <= TC; a += 2) top = max(top, heights[(J * TC + b) * N1 + I * TC + a]);
    if (top > -.6) tiles.push({ I, J, x0: X0 + I * TS, z0: Z0 + J * TS, cur: 2, want: 2, d: 0, mesh: [null, null], block: null }); }      // tümü su altında kalan karo hiç kurulmaz
  terrain.name = 'arazi'; terrain.matrixAutoUpdate = false; scene.add(terrain); buildCoarse();

  /* --- Deniz: iki kayan dalga katmanı, sığlıkta turkuaz, kıyıda köpük --- */
  { const depth = new Uint8Array(SIZE); for (let k = 0; k < SIZE; k++) depth[k] = clamp((heights[k] + 12) / 14, 0, 1) * 255;
    const dTex = new THREE.DataTexture(depth, N1, T_NZ + 1, THREE.RedFormat); dTex.minFilter = dTex.magFilter = THREE.LinearFilter; dTex.needsUpdate = true;
    const m = keepDry(new THREE.MeshStandardMaterial({ color: 0x16303a, roughness: .17, metalness: 0 }));
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime, uWave: { value: waveNrm }, uDepth: { value: dTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime; uniform sampler2D uWave, uDepth;')
        .replace('#include <map_fragment>', /* glsl */`
          vec2 dUv = (vW.xz - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${(X1 - X0).toFixed(1)}, ${(Z1 - Z0).toFixed(1)});
          float land = texture2D(uDepth, clamp(dUv, 0., 1.)).r * 14. - 12.; float inside = step(abs(dUv.x - .5), .5) * step(abs(dUv.y - .5), .5); land = mix(-12., land, inside);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .27, .27), smoothstep(-5., -.2, land));
          float fn = texture2D(uWave, vW.xz * .035 + uTime * .01).x + texture2D(uWave, vW.xz * .11 - uTime * .02).y * .6;
          float foam = smoothstep(.80, 1.02, fn + smoothstep(-1.5, .1, land + sin(uTime * .7 + vW.x * .05) * .25) * .55 - .28) * smoothstep(-2.2, -.4, land);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .70, .67), foam);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + smoothstep(100., 1600., length(vViewPosition)) * .16, .8, foam);')
        .replace('#include <normal_fragment_maps>', /* glsl */`
          vec2 w1 = texture2D(uWave, vW.xz * .023 + uTime * vec2(.011, .007)).xy + texture2D(uWave, vW.xz * .0071 - uTime * vec2(.004, .006)).xy + texture2D(uWave, vW.zx * .083 + uTime * vec2(-.02, .024)).xy - 1.5;
          normal = normalize(mat3(viewMatrix) * normalize(vec3(w1.x * .34, 1., w1.y * .34)));`); };
    const g = new THREE.PlaneGeometry(30000, 30000); g.rotateX(-PI / 2); addMesh(g, m); }
  return groundMat;
}
