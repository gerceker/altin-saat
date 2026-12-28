/* Eskişehir'in binaları, veri olarak: nerede duracakları, boyları, renkleri, pencere ve balkon düzeni, dükkânları.
   Yollar ve birbirleriyle çakışmadan sokakların iki yanı bitişik nizam dolar. Çizim housedraw.js'te; uzak ve yakın hâl aynı planı okur. */
import { min, max, hypot, floor, rng } from './utils.js';
import { rgb } from './batch.js';
import { roads } from './network.js';
import { inTown } from './land.js';
import { TOWNS, WX, WZ } from './plan.js';
import { obstacle } from './obstacles.js';
import { shopMaker, aptMaker } from './signkit.js';

export const GF = 3.8, FH = 3.0, DEPTH = 10.5, SET = 1.35;              // zemin kat, normal kat, bina derinliği, yol koridorundan geri çekilme (m)
export const TRIM = '#f1ede2', STONE = '#cfc8ba';
const pick = (r, list) => list[floor(r() * list.length)];
const WALLS = ['#e9dcbf', '#dfa57f', '#e7c873', '#b3c8cd', '#c2cfb4', '#d9c6b0', '#c98466', '#eee9dd', '#b8c0cc', '#e4bcae', '#a9bda6', '#d8b98f', '#c9bac9', '#f0d9a8'];
const BRIGHT = ['#dca53e', '#b0493b', '#5a87ac', '#6e9268', '#eee6d2', '#d67f5f', '#94607e'];
const ACCENT = ['#f2eee4', '#8c5a44', '#5d6a72', '#a9533f', '#d8d0bd', '#44625c', '#b98a4a'];
const GROUND = ['#9a9186', '#b5ab9b', '#77716a', '#cfc6b4', '#8b6f5c', '#a8a29a', '#bfae96'];
const IRON = ['#2a2d31', '#4a382c', '#e8e6e0', '#34433f', '#25282c'];
const WHITE = '#eceae4';
const PATTERNS = {
  3: [['B', 'W', 'B'], ['W', 'BB', '_'], ['BB', '_', 'W'], ['W', 'W', 'B'], ['B', 'N', 'W']],
  4: [['B', 'W', 'W', 'B'], ['W', 'BB', '_', 'W'], ['BB', '_', 'W', 'W'], ['W', 'B', 'B', 'W'], ['BB', '_', 'BB', '_']],
  5: [['B', 'W', 'N', 'W', 'B'], ['W', 'BB', '_', 'N', 'B'], ['BB', '_', 'W', 'BB', '_'], ['W', 'B', 'N', 'B', 'W']],
};
const BAYS = { 3: ['W', 'C', 'W'], 4: ['W', 'CC', '_', 'W'], 5: ['B', 'W', 'C', 'W', 'B'] };

/** Binanın özellikleri: biçem, boy, renkler, pencere ve balkon alışkanlığı. */
function design(r, w, style, last) {
  let wall; do wall = pick(r, style === 'odun' ? BRIGHT : WALLS); while (wall === last);
  let accent; do accent = pick(r, ACCENT); while (accent === wall);
  const floors = style === 'odun' ? (r() < .65 ? 2 : 1) : style === 'modern' ? 4 + floor(r() * 2) : 3 + floor(r() * 3);
  const n = max(3, min(5, Math.round(w / (style === 'modern' ? 3.5 : 3.05))));
  const woodFrame = rgb(pick(r, ['#5a3a25', '#6d4a2c', '#3f2a1c'])), frame = style === 'odun' ? (wall === '#eee6d2' ? woodFrame : rgb(r() < .5 ? WHITE : '#5a3a25')) : style === 'modern' ? rgb(pick(r, ['#3b4046', '#2b2e33', WHITE])) : rgb(pick(r, [WHITE, WHITE, WHITE, '#5a3a25', '#3b4046']));
  const tiled = style === 'odun' || style === 'cumba' && r() < .75 || style === 'balkon' && r() < .3;
  return {
    style, w, floors, n, wall: rgb(wall), wallHex: wall, accent: rgb(accent), ground: rgb(pick(r, GROUND)), frame, tiled,
    H: GF + floors * FH + .2,
    pattern: style === 'balkon' || style === 'modern' ? pick(r, PATTERNS[n]) : BAYS[n],
    win: {
      frame, reveal: rgb(style === 'modern' ? '#d9d6cf' : TRIM), stone: rgb(STONE),
      surround: style === 'odun' ? rgb('#f4f0e6') : style === 'cumba' && r() < .7 ? rgb(TRIM) : style === 'balkon' && r() < .3 ? rgb(TRIM) : null,
      cap: style === 'odun' && r() < .7 || style === 'cumba' && r() < .35,
      grid: style === 'odun', transom: style === 'cumba' && r() < .6,
      roller: (style === 'balkon' && r() < .75) || style === 'modern' && r() < .35, rollerColor: rgb(pick(r, ['#e4e1d8', '#e4e1d8', '#7a5a40', '#9aa0a6'])),
      shutter: style === 'odun' && r() < .5 || style === 'cumba' && r() < .25 ? rgb(pick(r, ['#2f5a4a', '#7a3b28', '#35506e', '#5a3d24', '#e8e2d2'])) : null,
    },
    bal: { rail: style === 'modern' ? 'glass' : pick(r, ['bars', 'bars', 'bars', 'solid', 'pipes', 'glass']), iron: rgb(pick(r, IRON)), slab: rgb(r() < .5 ? '#d8d3c6' : TRIM), accent: rgb(accent), stone: rgb(STONE), body: rgb(wall), ornament: r() < .3, depth: 1.05 + r() * .22, closedRate: style === 'modern' ? .06 : .17 },
  };
}

/** Cephenin planı. nl, nr: soldaki ve sağdaki komşunun yüksekliği (yoksa 0). Dükkânlar sonradan dağıtılır: shop: null. */
function facade(r, s, nl, nr) {
  const w = s.w, H = s.H, d = DEPTH, bw = w / s.n, low = [], up = [], sides = [];
  /* --- zemin kat: giriş, dükkânlar, garaj ya da parmaklıklı pencereler --- */
  const EW = 1.9, where = w > 11.5 && r() < .25 ? 'mid' : r() < .5 ? 'left' : 'right', eu = where === 'left' ? .2 : where === 'right' ? w - EW - .2 : w / 2 - EW / 2;
  low.push({ t: 'door', u: eu, u0: eu + .22, u1: eu + 1.68, v0: 0, v1: 2.75, door: rgb(pick(r, ['#4a2c1a', '#2e3338', '#6b4428', '#1f3a34', '#5a1f1a', '#d9d6ce'])), stone: rgb(pick(r, ['#d8d1c0', '#8d877c', '#bca98c'])) });
  let garage = false;
  for (const [a, b] of [[0, eu], [eu + EW, w]].filter(([a, b]) => b - a > 1.5)) {
    const parts = b - a > 7.4 ? 2 : 1, len = (b - a) / parts;
    for (let k = 0; k < parts; k++) { const p = a + k * len + .34, q = a + (k + 1) * len - .34;
      if (q - p >= 2.6 && r() < (s.style === 'odun' ? .7 : .84)) { const m = max(0, q - p - 6) / 2; low.push({ t: 'shop', u0: p + m, u1: q - m, v0: 0, v1: 2.86, shop: null }); }
      else if (!garage && q - p >= 3.3 && r() < .45) { garage = true; const c = (p + q) / 2; low.push({ t: 'garage', u0: c - 1.4, u1: c + 1.4, v0: 0, v1: 2.55, color: rgb(pick(r, ['#6a7076', '#4a5a50', '#8a6a4a', '#9a3a2c', '#c2bfb6', '#38506a'])) }); }
      else for (let i = 0, n = max(1, floor((q - p + .5) / 2.3)); i < n; i++) { const c = p + (i + .5) * (q - p) / n, ww = min(1.25, q - p - .1); if (ww >= .7) low.push({ t: 'gwin', u0: c - ww / 2, u1: c + ww / 2, v0: 1.0, v1: 2.55 }); }
    }
  }
  /* --- üst katlar --- */
  for (let i = 0; i < s.n; i++) {
    const kind = s.pattern[i], c = (i + .5) * bw;
    if (kind === '_') continue;
    if (kind === 'C' || kind === 'CC') { const span = kind.length * bw, m = kind === 'C' ? .12 : .35; up.push({ t: 'cumba', u0: i * bw + m, u1: i * bw + span - m, color: s.style === 'odun' ? s.wall : r() < .5 ? s.accent : s.wall }); continue; }
    for (let f = 0; f < s.floors; f++) {
      const y0 = GF + f * FH;
      if (kind === 'W' || kind === 'N') {
        const ww = kind === 'N' ? .72 : s.style === 'modern' ? min(2.1, bw - .8) : s.style === 'odun' ? 1.0 : min(1.45, bw - .9), v0 = y0 + (kind === 'N' ? 1.25 : s.style === 'modern' ? .55 : s.style === 'odun' ? .72 : .9);
        up.push({ t: 'win', f, narrow: kind === 'N', u0: c - ww / 2, u1: c + ww / 2, v0, v1: y0 + 2.48 });
      } else {
        const span = kind === 'BB' ? 2 : 1, left = i * bw + .22, right = (i + span) * bw - .22, shut = r() < s.bal.closedRate, door = 1.02, du = span === 2 ? left + .45 : right - left > 2.5 ? left + .2 : (left + right - door) / 2;
        const dh = { u0: du, u1: du + door, v0: y0 + .03, v1: y0 + 2.42 }, extra = [];
        if (span === 2) { const ww = min(1.7, right - du - door - .7); extra.push({ u0: du + door + .4, u1: du + door + .4 + ww, v0: y0 + .9, v1: y0 + 2.42 }); }
        else if (right - left > 2.5) { const ww = min(.9, right - du - door - .4); extra.push({ u0: right - .25 - ww, u1: right - .25, v0: y0 + .9, v1: y0 + 2.42 }); }
        up.push({ t: 'balc', f, left, right, y0, shut, dh, extra });
      }
    }
  }
  /* --- yan duvarlar: komşunun üstünde kalan katlar pencereli --- */
  for (const side of [-1, 1]) {
    const nh = side < 0 ? nl : nr, ground = [], upper = [];
    if (nh < H - .5) for (let f = -1; f < s.floors; f++) { const y0 = f < 0 ? 0 : GF + f * FH; if (y0 + 1 < nh || f < 0 && nh) continue; for (const c of [d * .24, d * .52, d * .8]) (f < 0 ? ground : upper).push({ u0: c - .525, u1: c + .525, v0: y0 + .95, v1: y0 + 2.42 }); }
    sides.push({ side, nh, ground, upper });
  }
  return { low, up, sides, stair: s.w * (.2 + r() * .4), roofTint: .85 + r() * .25, eaveL: !(nl > H - 3.5 && nl > 0), eaveR: !(nr > H - 3.5 && nr > 0) };
}

/** Yerleşimin bütün binaları. vacant/claim/corridor towns.js'in doluluk ızgarası; first: dükkân adlarının dağıtımına başlanacak yol. */
export function planTown(id, { vacant, claim, corridor, first }) {
  const town = TOWNS.findIndex(t => t.id === id) + 1, h0 = TOWNS[town - 1].h, r = rng(4113), houses = [];
  /* Önce ana yol (cephesi kesintisiz olsun), sonra merkez sokak, sonra uzundan kısaya sokaklar */
  const order = [...roads.filter(t => t.style !== 'city' && t.name !== 'Sanayi Pisti'), first, ...roads.filter(t => t.town?.id === id && t !== first).sort((a, b) => b.length - a.length)];
  /* Ayak izleri: viraj içinde iki bina birbirine girmesin, köşede yola taşmasın */
  const GRID = 24, taken = new Map(), box = (cx, cz, w, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { cx, cz, ax: c, az: -s, hw: w / 2, hd: DEPTH / 2 }; };
  const corner = (b, u, v) => [b.cx + b.ax * u * b.hw - b.az * v * b.hd, b.cz + b.az * u * b.hw + b.ax * v * b.hd];
  /* ayrık eksen testi: en az .6 m iç içe girme */
  const clash = (a, b) => [[a.ax, a.az], [-a.az, a.ax], [b.ax, b.az], [-b.az, b.ax]].every(([x, z]) => { const span = k => { let lo = 1e9, hi = -1e9; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = corner(k, u, v), d = px * x + pz * z; lo = min(lo, d); hi = max(hi, d); } return [lo, hi]; }, A = span(a), B = span(b); return min(A[1], B[1]) - max(A[0], B[0]) > .6; });
  const overlaps = b => { const i = floor(b.cx / GRID), j = floor(b.cz / GRID); for (let x = i - 1; x <= i + 1; x++) for (let z = j - 1; z <= j + 1; z++) if (taken.get(`${x},${z}`)?.some(o => hypot(o.cx - b.cx, o.cz - b.cz) < 22 && clash(o, b))) return true; return false; };
  const onRoad = (b, y) => { for (let u = -1; u <= 1; u += .25) for (let v = -1; v <= 1; v += .5) { const [x, z] = corner(b, u, v); for (const t of roads) { if (t.gap(x, z) > 20) continue; const q = t.query(x, z, -1, {}); if (q.over <= 0 && Math.abs(q.y - y) < 6 && Math.abs(q.lat) < t.hw + (t.style === 'city' ? 3 : 1.5)) return true;       /* şehir sokağında kaldırım boş kalır */ } } return false; };
  for (const T of order) {
    const at = s => { const f = s / T.ds, i = T.at(floor(f)), j = T.at(floor(f) + 1), k = f - floor(f); return { i, x: T.px[i] + (T.px[j] - T.px[i]) * k, y: T.py[i] + (T.py[j] - T.py[i]) * k, z: T.pz[i] + (T.pz[j] - T.pz[i]) * k, rx: -T.tz[i], rz: T.tx[i] }; };
    /** s noktasında, sd yanında ön cephe merkezi ve yönü. */
    const spot = (s, sd) => { const a = at(s), nx = a.rx * sd, nz = a.rz * sd, lat = corridor(T, a.i, sd) + SET; return { x: a.x + nx * lat, y: a.y, z: a.z + nz * lat, nx, nz, yaw: Math.atan2(-nx, -nz) }; };
    for (const sd of [1, -1]) {
      /* Doluluk ızgarası 2 m: yolun kendi asfaltı cephe hattına taşmasın diye yoklama koridordan 3 m geride başlar */
      const free = s => { const a = at(s); if (Math.abs(a.y - h0) > 1.6 || T.style !== 'city' && inTown(a.x, a.z) !== town) return false; const p = spot(s, sd), near = 3, far = SET + DEPTH - .5, mid = (near + far) / 2 - SET; return vacant(town, p.x + p.nx * mid, p.z + p.nz * mid, .5, (far - near) / 2 + .9, p.yaw); };
      const blocks = []; for (let s = 1, from = null; s <= T.length - 1; s += .5) { const ok = free(s); if (ok && from === null) from = s; if (from !== null && (!ok || s + .5 > T.length - 1)) { if (s - from > 10) blocks.push([from + .6, s - .6]); from = null; } }
      let last = null, lastStyle = null;
      for (const [a, b] of blocks) {
        const n = max(1, Math.round((b - a) / 12.4)), weights = Array.from({ length: n }, () => .8 + r() * .45), sum = weights.reduce((x, y) => x + y, 0), row = []; let s = a;
        for (let k = 0; k < n; k++) { const w = (b - a) * weights[k] / sum; let style; do { const t = r(); style = t < .36 ? 'balkon' : t < .57 ? 'cumba' : t < .75 ? 'modern' : 'odun'; } while (style === lastStyle && r() < .8);
          const d = design(r, w, style, last); last = d.wallHex; lastStyle = style; row.push({ d, at: s + w / 2 }); s += w; }
        const placed = [];
        row.forEach((h, k) => {
          const p = spot(h.at, sd), y = p.y + .13, { d } = h, cx = p.x + p.nx * DEPTH / 2, cz = p.z + p.nz * DEPTH / 2;
          const b = box(cx, cz, d.w, p.yaw), cell = `${floor(cx / GRID)},${floor(cz / GRID)}`;
          if (overlaps(b) || onRoad(b, y)) { h.skip = true; return; }
          (taken.get(cell) || taken.set(cell, []).get(cell)).push(b);
          claim(cx, cz, d.w / 2, DEPTH / 2, p.yaw); obstacle(cx, cz, d.w / 2, DEPTH / 2, p.yaw, y - .6, d.H + 1);
          placed.push({ k, house: { x: p.x, y, z: p.z, yaw: p.yaw, cx, cz, d, road: T } });
        });
        for (const { k, house } of placed) { const near = j => row[j] && !row[j].skip ? row[j].d.H : 0, prev = near(k - 1), next = near(k + 1);
          houses.push(Object.assign(house, { seed: 1000 + houses.length * 7, plan: facade(r, house.d, sd > 0 ? next : prev, sd > 0 ? prev : next) })); }
      }
    }
  }
  /* Dükkân ve apartman adları: merkez sokaktan başlayıp dışa doğru, her biri bir kez */
  const mid = first.N >> 1, ox = first.px[mid], oz = first.pz[mid], nextShop = shopMaker(r), nextName = aptMaker(r);
  for (const h of houses.slice().sort((a, b) => (a.road === first ? 0 : 1) - (b.road === first ? 0 : 1) || hypot(a.cx - ox, a.cz - oz) - hypot(b.cx - ox, b.cz - oz))) {
    for (const e of h.plan.low) if (e.t === 'shop') e.shop = nextShop(); else if (e.t === 'door') { e.name = nextName(); e.no = 1 + floor(r() * 60); }
  }
  return houses;
}
/** Eskişehir'in merkez sokağı: menüdeki başlangıç noktası ve ad dağıtımı buradan. */
export const centerStreet = () => { let best = null, bd = 1e9; for (const T of roads) { if (T.town?.id !== 'eskisehir') continue; const m = T.N >> 1, d = hypot(T.px[m] - WX(775), T.pz[m] - WZ(810)); if (d < bd) { bd = d; best = T; } } return best; };
