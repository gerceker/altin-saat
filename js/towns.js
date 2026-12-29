/* Yerleşimlerin binaları: Eskişehir'in el yapımı evleri (houses.js planlar, cityview.js çizer) ve sanayi depoları.
   Binalar yol koridorlarıyla ve birbirleriyle çakışmaz. */
import * as THREE from 'three';
import { PI, min, max, hypot, floor, rng } from './utils.js';
import { roads, decks } from './network.js';
import { inTown, coastDist } from './land.js';
import { TOWNS } from './plan.js';
import { obstacle } from './obstacles.js';
import { Batch, rgb, mul } from './batch.js';
import { makeCanvas, asTexture, textCanvas, grain, weather } from './textures.js';
import { planTown, centerStreet } from './houses.js';
import { planVillage, buildLanes } from './village.js';
import { buildFishport } from './fishport.js';
import { createCity } from './cityview.js';
import { buildYenisehir } from './yenisehir.js';
export { extraLamps } from './yenisehir.js';

/* --- Doluluk ızgarası (2 m): 1 yol koridoru, 2 bina --- */
const CELL = 2, HALF = 4608, SIDE = 2 * HALF / CELL, occ = new Uint8Array(SIDE * SIDE);
const slot = (x, z) => floor((z + HALF) / CELL) * SIDE + floor((x + HALF) / CELL);
/** Noktada bina var mı? (bitki dağılımı sorar) */
export const blocked = (x, z) => occ[slot(x, z)] === 2;
export const stats = { buildings: 0, shops: 0, near: 0, depots: 0 };
let city = null;
/** Her karede: kameranın çevresindeki binaları tam ayrıntıya getirir. */
export const updateTowns = p => { if (city) { city.update(p); stats.near = city.stats.near; } };
export const primeTowns = p => { if (city) { city.prime(p); stats.near = city.stats.near; } };

/** Yolun bir yandaki kapalı koridoru: sokakta kaldırım sonu, bulvarda bariyer yerine kaldırım payı. */
const corridor = (r, i, sd) => (sd > 0 ? r.offR : r.offL)[i] + (r.style === 'city' ? 0 : 3);
function paveRoads() {
  for (const r of roads) for (let i = 0; i < r.N; i++) { if (r.style !== 'city' && !inTown(r.px[i], r.pz[i]) && i % 4) continue; const tx = r.tx[i], tz = r.tz[i], x = r.px[i], z = r.pz[i];
    for (let lat = -corridor(r, i, -1), R = corridor(r, i, 1); lat <= R; lat += 1.2) occ[slot(x - tz * lat, z + tx * lat)] = 1; }
  for (const r of decks) for (let i = 0; i < r.N; i++) for (let lat = -r.hw - 1.5; lat <= r.hw + 1.5; lat += 1.2) occ[slot(r.px[i] - r.tz[i] * lat, r.pz[i] + r.tx[i] * lat)] = 1;
}
/** Merkezi (x, z), yarı ölçüleri (hw, hd), eksenleri yaw olan dikdörtgen boş ve yerleşimin içinde mi? */
function vacant(town, x, z, hw, hd, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), W = max(hw - .9, .5), D = max(hd - .9, .5);
  for (let a = -W; ; a = min(a + 2, W)) { for (let b = -D; ; b = min(b + 2, D)) { const px = x + c * a + s * b, pz = z - s * a + c * b; if (occ[slot(px, pz)]) return false; if ((b === -D || b === D || a === -W || a === W) && (inTown(px, pz) !== town || coastDist(px, pz) < 14)) return false; if (b === D) break; } if (a === W) return true; }
}
function claim(x, z, hw, hd, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let a = -hw; a <= hw; a += 1.4) for (let b = -hd; b <= hd; b += 1.4) occ[slot(x + c * a + s * b, z - s * a + c * b)] = 2; }

/* --- Sanayi depoları: oluklu sac duvar, beşik çatı, sürgülü kapı ve tabela --- */
const DEPOTS = ['KAYA OTO SERVİS', 'ADA METAL SANAYİ', 'ÇINAR KERESTE', 'YILDIZ TORNA - FREZE', 'DEMİRCİ DOĞRAMA', 'ÖZ LASTİK', 'BOYA - KAPORTA', 'SAHİL LOJİSTİK', 'GÜVEN ELEKTRİK', 'USTA MOTOR', 'KARDEŞLER PLASTİK', 'MARMARA DEPOCULUK'];
const WALLS = ['#8e9aa3', '#a7a08c', '#7f8f84', '#9c7f6e', '#b4b2aa', '#6f8296'];
function depotKit() {
  const rib = asTexture(makeCanvas(256, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const k = .5 + .5 * Math.sin(x / w * PI * 2 * 14); g.fillStyle = `rgb(${170 + k * 70},${170 + k * 70},${170 + k * 70})`; g.fillRect(x, 0, 1, h); } grain(g, w, h, 30); }));
  const door = asTexture(makeCanvas(256, 256, (g, w, h) => { g.fillStyle = '#c9c9c4'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 18) { g.fillStyle = '#8f908c'; g.fillRect(0, y, w, 4); } grain(g, w, h, 36); }));
  const sign = asTexture(makeCanvas(1024, 1536, g => DEPOTS.forEach((n, k) => { const c = textCanvas(1024, 128, ['#1d3f6e', '#7a2320', '#24512f', '#2c2d30'][k % 4], '#e8e4d8', n, '700 78px "Saira Semi Condensed", "Arial Narrow", Arial'); g.drawImage(c, 0, k * 128); })));
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
  return { wall: { mat: weather(std({ map: rib, roughness: .7, metalness: .25 }), { amp: .34, freq: .3 }), far: 2200 }, door: { mat: weather(std({ map: door, roughness: .6, metalness: .3 }), { amp: .3 }), far: 700, cast: false }, sign: { mat: std({ map: sign, roughness: .7 }), far: 700, cast: false } };
}
function depot(B, x, y, z, yaw, w, d, h, r) {
  const c = rgb(WALLS[floor(r() * WALLS.length)]), roof = mul(rgb('#6d6f70'), .8 + r() * .3), X = w / 2, rise = d * .12; B.at(x, y, z, yaw);
  const q = (key, p, uv, col) => B.quad(key, p, uv, col), U = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];
  q('wall', [[-X, 0, 0], [X, 0, 0], [X, h, 0], [-X, h, 0]], U(w / 5, h / 5), c); q('wall', [[X, 0, -d], [-X, 0, -d], [-X, h, -d], [X, h, -d]], U(w / 5, h / 5), c);
  for (const s of [-1, 1]) { q('wall', [[s * X, 0, 0], [s * X, 0, -d], [s * X, h, -d], [s * X, h, 0]], U(d / 5, h / 5), c); q('wall', [[s * X, h, 0], [s * X, h, -d], [s * X, h + rise, -d / 2], [s * X, h + rise, -d / 2]], [[0, 0], [d / 5, 0], [d / 10, rise / 5], [d / 10, rise / 5]], c); }
  q('wall', [[-X - .3, h, .4], [X + .3, h, .4], [X + .3, h + rise, -d / 2], [-X - .3, h + rise, -d / 2]], U(w / 3, d / 6), roof); q('wall', [[X + .3, h, -d - .4], [-X - .3, h, -d - .4], [-X - .3, h + rise, -d / 2], [X + .3, h + rise, -d / 2]], U(w / 3, d / 6), roof);
  const n = max(1, floor(w / 9)), dw = 4.4; for (let k = 0; k < n; k++) { const cx = -X + (k + .5) * w / n; q('door', [[cx - dw / 2, 0, .06], [cx + dw / 2, 0, .06], [cx + dw / 2, 3.9, .06], [cx - dw / 2, 3.9, .06]], U(1, 1), rgb(['#c8c4b8', '#56616b', '#8a4b36'][floor(r() * 3)])); }
  const i = floor(r() * DEPOTS.length), v0 = 1 - (i + 1) / 12, v1 = 1 - i / 12, sw = min(w - 2, 12), sy = min(h - 1.6, 4.3); q('sign', [[-sw / 2, sy, .12], [sw / 2, sy, .12], [sw / 2, sy + sw / 8, .12], [-sw / 2, sy + sw / 8, .12]], [[0, v0], [1, v0], [1, v1], [0, v1]], [1, 1, 1]);
}

/* --- Yerleştirme --- */
export async function buildTowns(textures) {
  const r = rng(2027), B = new Batch(), kit = depotKit();
  paveRoads();
  await document.fonts?.load('700 60px "Saira Semi Condensed"').catch(() => {});
  const village = planVillage({ claim }); buildLanes(); buildFishport(textures); buildYenisehir(textures, { vacant, claim });
  city = createCity(textures, [...planTown('eskisehir', { vacant, claim, corridor, first: centerStreet() }), ...village]); stats.buildings = city.stats.buildings; stats.shops = city.stats.shops;

  /** Yol örneği boyunca kesirli konum: nokta ve sağa bakan birim vektör. */
  const at = (T, s) => { const f = s / T.ds, i = T.at(floor(f)), j = T.at(floor(f) + 1), k = f - floor(f); return { i, x: T.px[i] + (T.px[j] - T.px[i]) * k, y: T.py[i] + (T.py[j] - T.py[i]) * k, z: T.pz[i] + (T.pz[j] - T.pz[i]) * k, rx: -T.tz[i], rz: T.tx[i] }; };
  /** s'den başlayan w genişliğinde cephe: oturuyorsa yerleştirir. */
  const fit = (T, s, sd, w, d, set) => { if (s + w > T.length + (T.closed ? 0 : 2)) return null; const a = at(T, s), b = at(T, s + w), m = at(T, s + w / 2); if (hypot(b.x - a.x, b.z - a.z) < w * .9) return null;
    const out = e => corridor(T, e.i, sd) + .35 + set, ax = a.x + a.rx * sd * out(a), az = a.z + a.rz * sd * out(a), bx = b.x + b.rx * sd * out(b), bz = b.z + b.rz * sd * out(b); let tx = bx - ax, tz = bz - az; const L = hypot(tx, tz); tx /= L; tz /= L;
    let nx = -tz, nz = tx; if (nx * m.rx * sd + nz * m.rz * sd < 0) { nx = -nx; nz = -nz; }                     // yoldan dışarı bakan dik
    const x = (ax + bx) / 2, z = (az + bz) / 2, yaw = Math.atan2(-nx, -nz), cx = x + nx * d / 2, cz = z + nz * d / 2, town = inTown(cx, cz);
    if (!town || Math.abs(m.y - TOWNS[town - 1].h) > 2 || !vacant(town, cx, cz, w / 2, d / 2, yaw)) return null; claim(cx, cz, w / 2, d / 2, yaw); return { x, y: m.y - .14, z, yaw, town }; };

  /* Sanayi depoları */
  for (const T of roads) { if (T.name === 'Sanayi Pisti') continue;
    for (const sd of [-1, 1]) for (let s = r() * 6; s < T.length - 12;) {
      const here = at(T, s), town = T.style === 'city' ? TOWNS.indexOf(T.town) + 1 : inTown(here.x, here.z); if (!town || TOWNS[town - 1].kind !== 'sanayi') { s += 16; continue; }
      const gap = 5 + r() * 9; if (r() < .1) { s += 14 + r() * 14; continue; }
      const w = 16 + floor(r() * 18), d = 14 + floor(r() * 10), h = 6 + r() * 3, p = fit(T, s, sd, w, d, 3 + r() * 4);
      if (p) { depot(B, p.x, p.y, p.z, p.yaw, w, d, h, r); obstacle(p.x - Math.sin(p.yaw) * d / 2, p.z - Math.cos(p.yaw) * d / 2, w / 2, d / 2, p.yaw, p.y - .5, h + 2); stats.depots++; s += w + gap; } else s += 6;
    } }
  B.flush(kit);
  return stats;
}
