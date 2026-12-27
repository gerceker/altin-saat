/* Tam ekran harita (M): arazi gölgelemesi, orman ve bozkır, eş yükselti eğrileri, yollar, dere, köprüler, seyir yerleri ve aracın yeri.
   Sürükleyerek kaydırılır, tekerlek ya da +/− ile yakınlaşır. Bir noktaya tıklanınca en yakın yola ışınlanılır ya da hedef işaretlenir. */
import { $, PI, abs, min, max, hypot, floor, clamp, lerp, smooth, damp } from './utils.js';
import { track, checkpoints, START_S } from './track.js';
import { net, roads, river, crossings, viewpoints, bays, junctions, mouths } from './network.js';
import { CITY } from './region.js';
import { KINDS, badge } from './icons.js';
import { ROUTES, getRoute } from './routes.js';
import { heights, woods, T_NX, T_NZ, X0, Z0, X1, Z1, T_CELL, coastZ } from './terrain.js';

const N1 = T_NX + 1, FONT = '"Saira Semi Condensed", "Arial Narrow", system-ui, sans-serif';
let mouth = river.N - 1; while (river.pz[mouth] > coastZ(river.px[mouth]) + 4) mouth--;                    // derenin denize kavuştuğu örnek
const COLORS = { highway: '#f0a03c', city: '#f4f1e8', dusty: '#d9a066' }, colorOf = T => T.id ? COLORS[T.style] || '#ffd9a0' : '#fff6dd';
/** Haritadaki yerler: seyir yerleri, tesisler, durak ve cepler, şehir meydanı. lat: yola göre duruş yeri (m). min: göründüğü en küçük ölçek. */
export const PLACES = [...viewpoints.map(v => ({ kind: 'view', name: v.name, road: v.road, i: v.i, x: v.x, y: v.y, z: v.z, lat: v.side * (v.road.hw + v.depth * .4), min: 0 })),
  ...bays.filter(b => b.kind !== 'quay').map(b => ({ kind: b.kind === 'lot' ? 'harbor' : b.kind, name: b.name, road: b.road, i: b.i, x: b.x, y: b.y, z: b.z, lat: b.side * (b.road.hw + (b.kind === 'fuel' ? 6.2 : b.kind === 'rest' ? 5.6 : b.kind === 'lot' ? 13 : 1.4)), min: b.kind === 'bus' || b.kind === 'sos' ? .5 : 0 })),
  (() => { const T = roads[7], i = T.query(1970, 320, -1, {}).i; return { kind: 'city', name: 'Şehir Merkezi', road: T, i, x: T.px[i], y: T.py[i], z: T.pz[i] - 46, lat: 1.75, min: 0 }; })()];
export const kmText = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';

let who_ = { short: 'Araba', icon: { w: .46 } };
/** Haritadaki ve radardaki araç işaretini seçilen araca uydurur. */
export const setCarIcon = spec => { who_ = spec; };
/** Kuşbakışı araba: burnu yukarı. Harita ve radar aynı işareti kullanır. F40 ve RX-7 köşeli, SF90 XX sivri burunlu ve koyu tavanlıdır; Charger uzun ve dardır. */
export function carIcon(g, h, rim = false) { const w = h * who_.icon.w; g.fillStyle = '#ff5b45'; g.beginPath();
  if (who_.icon.sharp) { const a = w / 2, b = h / 2; g.moveTo(0, -b); g.bezierCurveTo(a * .75, -b, a * 1.02, -b * .72, a * .98, -b * .40); g.bezierCurveTo(a * .82, -b * .05, a * .86, b * .10, a, b * .42); g.quadraticCurveTo(a, b, a * .72, b); g.lineTo(-a * .72, b); g.quadraticCurveTo(-a, b, -a, b * .42); g.bezierCurveTo(-a * .86, b * .10, -a * .82, -b * .05, -a * .98, -b * .40); g.bezierCurveTo(-a * 1.02, -b * .72, -a * .75, -b, 0, -b); if (rim) g.stroke(); g.fill();
    g.fillStyle = 'rgba(20,24,34,.92)'; g.beginPath(); g.moveTo(0, -b * .44); g.quadraticCurveTo(a * .62, -b * .40, a * .66, -b * .08); g.lineTo(a * .58, b * .24); g.lineTo(a * .20, b * .30); g.lineTo(a * .15, b * .72); g.lineTo(-a * .15, b * .72); g.lineTo(-a * .20, b * .30); g.lineTo(-a * .58, b * .24); g.lineTo(-a * .66, -b * .08); g.quadraticCurveTo(-a * .62, -b * .40, 0, -b * .44); g.fill(); g.fillRect(-a * .9, b * .80, a * 1.8, b * .14); return; }
  g.roundRect(-w / 2, -h / 2, w, h, w * .34); if (rim) g.stroke(); g.fill(); g.fillStyle = 'rgba(20,24,34,.9)'; g.beginPath(); g.moveTo(-w * .36, -h * .10); g.lineTo(w * .36, -h * .10); g.lineTo(w * .28, h * .02); g.lineTo(-w * .28, h * .02); g.closePath(); g.fill(); g.fillRect(-w * .28, h * .20, w * .56, h * .09); }
/** Yaya: mavi nokta ve baktığı yönü gösteren koni (yukarı). */
export function walkerIcon(g, r) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 3.1, -PI / 2 - .5, -PI / 2 + .5); g.closePath(); g.fillStyle = 'rgba(120,190,255,.55)'; g.fill(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#2b7de0'; g.strokeStyle = '#fff'; g.lineWidth = r * .36; g.fill(); g.stroke(); }

/** Arazi resmi: ızgara başına 3 piksel; renk bitki örtüsünden, ışık kuzeybatıdan. */
function paintLand() {
  const K = 3, W = T_NX * K, H = T_NZ * K, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  const at = (A, u, v) => { const i = min(floor(u), T_NX - 1), j = min(floor(v), T_NZ - 1), k = j * N1 + i, a = u - i, b = v - j; return lerp(lerp(A[k], A[k + 1], a), lerp(A[k + N1], A[k + N1 + 1], a), b); };
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { const u = (x + .5) / K, v = (y + .5) / K, h = at(heights, u, v); let r, q, b;
    if (h < 0) { const t = smooth(0, -14, h); r = lerp(112, 44, t); q = lerp(158, 92, t); b = lerp(170, 122, t); }
    else { const f = at(woods, u, v), t = smooth(0, 150, h), sand = smooth(3.4, 1.2, h); r = lerp(lerp(188, 206, t), 92, f); q = lerp(lerp(178, 190, t), 124, f); b = lerp(lerp(132, 158, t), 78, f); r = lerp(r, 214, sand); q = lerp(q, 200, sand); b = lerp(b, 158, sand);
      const e = 1.2, dx = at(heights, min(u + e, T_NX), v) - at(heights, max(u - e, 0), v), dz = at(heights, u, min(v + e, T_NZ)) - at(heights, u, max(v - e, 0)), l = 1 + clamp((dx + dz) / (2.4 * T_CELL) * .85, -.38, .30), sp = 1 + (((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 9 & 255) / 255 - .5) * .13 * f; r *= l * sp; q *= l * sp; b *= l * sp; }
    d[k] = r; d[k + 1] = q; d[k + 2] = b; d[k + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
/** Eş yükselti eğrileri (yürüyen kareler), TILE hücrelik karolar hâlinde: yalnız ekrandaki karolar çizilir. step: iki eğri arasındaki yükseklik. */
const TILE = 63;
function contours(step, skip = 0) { const l = []; for (let j = 0; j < T_NZ; j += TILE) for (let i = 0; i < T_NX; i += TILE) l.push({ x: X0 + i * T_CELL, z: Z0 + j * T_CELL, p: contourTile(step, skip, i, j) }); return l; }
function contourTile(step, skip, I, J) {
  const p = new Path2D(), X = i => X0 + i * T_CELL, Z = j => Z0 + j * T_CELL;
  for (let j = J; j < min(J + TILE, T_NZ); j++) for (let i = I; i < min(I + TILE, T_NX); i++) { const k = j * N1 + i, a = heights[k], b = heights[k + 1], c = heights[k + N1 + 1], d = heights[k + N1], lo = min(a, b, c, d), hi = max(a, b, c, d); if (hi < 2) continue;
    for (let L = Math.ceil(max(lo, 2) / step) * step; L < hi; L += step) { if (skip && L % skip === 0) continue; const e = [], cut = (p, q, x0, z0, x1, z1) => { if (p < L !== q < L) { const t = (L - p) / (q - p); e.push(lerp(x0, x1, t), lerp(z0, z1, t)); } };
      cut(a, b, X(i), Z(j), X(i + 1), Z(j)); cut(b, c, X(i + 1), Z(j), X(i + 1), Z(j + 1)); cut(c, d, X(i + 1), Z(j + 1), X(i), Z(j + 1)); cut(d, a, X(i), Z(j + 1), X(i), Z(j)); for (let n = 0; n + 3 < e.length; n += 4) { p.moveTo(e[n], e[n + 1]); p.lineTo(e[n + 2], e[n + 3]); } } }
  return p;
}
/** Parkurun haritadaki verisi: çizgi, kontrol noktaları ve yön okları. */
const routePaths = {}; export function routeShape(id) { return routePaths[id] ||= (() => { const T = getRoute(id), path = new Path2D(); for (let i = 0; i < T.N; i += 2) path.lineTo(T.px[i], T.pz[i]); path.closePath(); return { T, path, gates: T.gates.map(i => ({ x: T.px[i], z: T.pz[i], nx: -T.tz[i], nz: T.tx[i] })) }; })(); }
export const pathOf = T => { const p = new Path2D(); for (let i = 0; i < T.N; i += 2) p.lineTo(T.px[i], T.pz[i]); if (T.closed) p.closePath(); else p.lineTo(T.px[T.N - 1], T.pz[T.N - 1]); return p; };

/** @param on { teleport(road, s), target(point|null), close(), walker(), race() } — walker: yaya modunda yaya, yoksa null; race: { route, locked, rivals, next } */
export function createMap(car, on) {
  const root = $('atlas'), cv = $('atlasView'), g = cv.getContext('2d'), pop = $('atlasPick'), paths = roads.map(pathOf); let base = null, thin, bold, shown = null, picked = null, target = null, raf = 0, W = 1, H = 1, R = 1;
  const who = () => on.walker() || car, view = { x: 1290, z: -270, k: .4 }, goal = { ...view }, bounds = { x0: -1300, x1: 8850, z0: -1350, z1: 1300 };
  const fit = () => min(W / 10350, (H - bar()) / 2150), home = () => { goal.k = fit(); goal.x = 3790; goal.z = -270 + bar() / 2 / goal.k; }, toX = x => (x - view.x) * view.k + W / 2, toY = z => (z - view.z) * view.k + H / 2, bar = () => { const e = $('atlasBar').getBoundingClientRect(); return e.height; };
  const limit = () => { goal.k = clamp(goal.k, fit() * .8, 5); goal.x = clamp(goal.x, bounds.x0, bounds.x1); goal.z = clamp(goal.z, bounds.z0, bounds.z1); };
  const zoom = (f, px = W / 2, py = H / 2) => { const k = goal.k, x = goal.x + (px - W / 2) / k, z = goal.z + (py - H / 2) / k; goal.k = k * f; limit(); goal.x = x - (px - W / 2) / goal.k; goal.z = z - (py - H / 2) / goal.k; limit(); };
  function resize() { R = min(devicePixelRatio || 1, 2); W = root.clientWidth; H = root.clientHeight; cv.width = W * R; cv.height = H * R; }

  const label = (t, x, y, px, { weight = 600, fill = '#fff', halo = 'rgba(18,24,30,.82)', align = 'left', italic = false } = {}) => { g.font = `${italic ? 'italic ' : ''}${weight} ${px}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineWidth = px * .26; g.lineJoin = 'round'; g.strokeStyle = halo; g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y); };
  /** Yolun ortasına, yol yönünde yazılan ad. */
  function along(T, s, text, px, o, off = 13) { const i = T.idx(s), a = Math.atan2(T.tz[i], T.tx[i]); g.save(); g.translate(toX(T.px[i]), toY(T.pz[i])); g.rotate(abs(a) > PI / 2 ? a + PI : a); label(text, 0, -off, px, { align: 'center', ...o }); g.restore(); }
  function pin(x, y, s, color, core) { g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - s * .2, y - s * .6, x - s * .75, y - s * .85, x - s * .75, y - s * 1.45); g.arc(x, y - s * 1.45, s * .75, PI, 0); g.bezierCurveTo(x + s * .75, y - s * .85, x + s * .2, y - s * .6, x, y); g.closePath(); g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fill(); g.beginPath(); g.arc(x, y - s * 1.45, s * .28, 0, 7); g.fillStyle = core; g.fill(); }

  function draw(now) {
    const k = view.k, small = clamp(k / .42, .82, 1.5), mid = k > .34; g.setTransform(R, 0, 0, R, 0, 0); g.fillStyle = '#2f5f7e'; g.fillRect(0, 0, W, H);
    g.save(); g.setTransform(R * k, 0, 0, R * k, R * (W / 2 - view.x * k), R * (H / 2 - view.z * k)); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(base, X0, Z0, X1 - X0, Z1 - Z0);
    const span = TILE * T_CELL, lines = l => { for (const c of l) if (c.x < view.x + W / 2 / k && c.x + span > view.x - W / 2 / k && c.z < view.z + H / 2 / k && c.z + span > view.z - H / 2 / k) g.stroke(c.p); }; g.lineCap = 'butt'; g.lineJoin = 'bevel'; if (k > .5) { g.strokeStyle = `rgba(74,58,34,${smooth(.5, 1.1, k) * .32})`; g.lineWidth = .8 / k; lines(thin); } g.strokeStyle = `rgba(74,58,34,${lerp(.22, .5, smooth(.25, .7, k))})`; g.lineWidth = 1.1 / k; lines(bold); g.lineCap = g.lineJoin = 'round';
    /* Dere: genişliği gerçek ölçüde, uzaktan bakınca en az 2,5 piksel */
    for (const [w, c] of [[5, 'rgba(22,58,84,.55)'], [0, '#4f9cc4']]) { g.strokeStyle = c; for (let i = 0; i < mouth; i += 5) { const e = min(i + 5, mouth); g.lineWidth = max(river.half[i] * 2, 2.6 / k) + w / k * .45; g.beginPath(); g.moveTo(river.px[i], river.pz[i]); g.lineTo(river.px[(i + e) >> 1], river.pz[(i + e) >> 1]); g.lineTo(river.px[e], river.pz[e]); g.stroke(); } }
    { const c = CITY.ground; g.fillStyle = '#a9a294'; g.beginPath(); g.roundRect(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0, 14); g.fill(); if (k > .3) { g.fillStyle = '#c9b9a0'; g.strokeStyle = 'rgba(80,66,50,.6)'; g.lineWidth = .7 / k; g.beginPath(); for (const b of CITY.blocks || []) g.rect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d); g.fill(); g.stroke(); } if (CITY.park) { const p = CITY.park; g.fillStyle = '#7d9a5c'; g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0); }
      for (const b of bays) { const T = b.road, n = Math.round(b.len / 2 / T.ds); g.fillStyle = b.kind === 'lot' || b.kind === 'quay' ? '#8f8b84' : '#a9a294'; g.beginPath(); for (let i = -n; i <= n; i++) { const j = T.at(b.i + i); g.lineTo(T.px[j], T.pz[j]); } for (let i = n; i >= -n; i--) { const j = T.at(b.i + i), l = b.side * (T.hw + b.depth); g.lineTo(T.px[j] - T.tz[j] * l, T.pz[j] + T.tx[j] * l); } g.fill(); } }
    const w = T => max(T.hw * 2, (T.id ? T.style === 'highway' ? 6 : T.style === 'city' ? 2.2 : 3.6 : 5) / k); for (const T of roads.slice().reverse()) { g.lineWidth = w(T) + 3.4 / k; g.strokeStyle = '#3b3227'; g.stroke(paths[T.id]); } for (const T of roads.slice().reverse()) { g.lineWidth = w(T); g.strokeStyle = colorOf(T); g.stroke(paths[T.id]); if (T.style === 'highway') { g.strokeStyle = '#3b3227'; g.lineWidth = max(1, 1.2 / k); g.stroke(paths[T.id]); } }
    for (const c of crossings) { const T = c.road, a = c.i0, b = c.i1, h = w(T) / 2 + 3.2 / k; g.lineCap = 'butt'; if (c.type === 1) { g.strokeStyle = '#20242c'; g.lineWidth = 2.2 / k; for (const sd of [-1, 1]) { g.beginPath(); for (let i = a; i <= b; i += 2) g.lineTo(T.px[i] - T.tz[i] * sd * h, T.pz[i] + T.tx[i] * sd * h); g.stroke(); } } else { g.strokeStyle = '#4f9cc4'; g.lineWidth = w(T); g.setLineDash([3 / k, 3 / k]); g.beginPath(); for (let i = a; i <= b; i++) g.lineTo(T.px[i], T.pz[i]); g.stroke(); g.setLineDash([]); } }
    { const i = track.idx(START_S), h = w(track) / 2 + 3 / k; g.strokeStyle = '#d2452f'; g.lineWidth = 4 / k; g.lineCap = 'butt'; g.beginPath(); g.moveTo(track.px[i] - track.tz[i] * h, track.pz[i] + track.tx[i] * h); g.lineTo(track.px[i] + track.tz[i] * h, track.pz[i] - track.tx[i] * h); g.stroke(); }
    const race = on.race(), shape = shown ? routeShape(shown) : null; if (shape) { const w0 = max(9, 5.5 / k); g.lineJoin = 'round'; g.lineWidth = w0 + 4.5 / k; g.strokeStyle = '#fff'; g.stroke(shape.path); g.lineWidth = w0; g.strokeStyle = '#1f7fe0'; g.stroke(shape.path);
      const { T } = shape, every = max(8, Math.round(70 / k / T.ds)), a = 4.2 / k; g.strokeStyle = '#fff'; g.lineWidth = 2 / k; g.lineCap = 'round'; for (let i = every >> 1; i < T.N; i += every) { const x = T.px[i], z = T.pz[i], u = T.tx[i], v = T.tz[i]; g.beginPath(); g.moveTo(x - u * a * .5 - v * a, z - v * a * .5 + u * a); g.lineTo(x + u * a * .6, z + v * a * .6); g.lineTo(x - u * a * .5 + v * a, z - v * a * .5 - u * a); g.stroke(); } }
    if (target) { g.strokeStyle = 'rgba(232,74,48,.9)'; g.lineWidth = 2 / k; g.setLineDash([7 / k, 7 / k]); g.beginPath(); g.moveTo(who().x, who().z); g.lineTo(target.x, target.z); g.stroke(); g.setLineDash([]); }
    g.restore();

    /* Yazılar ekran ölçüsünde */
    along(track, mid ? 640 : 1500, 'Sahil Geçidi', 15 * small, {}); if (mid) along(track, 2330, 'Sahil Geçidi', 15 * small, {}); for (const T of roads.slice(1)) { if (T.style === 'city' ? k < 1.1 : !mid && T.id !== 4 && T.id !== 19 && T.id !== 20) continue; along(T, T.length * (T.style === 'city' ? T.id > 8 ? .84 : .37 : T.id === 4 ? .36 : T.id === 2 ? .30 : T.id === 1 ? .24 : T.id === 16 ? .55 : T.id === 14 ? .36 : T.id === 19 ? .17 : T.id === 20 ? .38 : T.id === 21 ? .5 : T.id === 22 ? .22 : .66), T.name, (T.style === 'city' ? 12 : 14) * small, { fill: '#ffe6bd' }, T.id === 1 ? 14 : T.id === 4 ? 16 : 13); } if (k > .8) along(roads[4], roads[4].length * .72, roads[4].name, 14 * small, { fill: '#ffe6bd' }, 16);
    if (mid) along(river, river.length * .27, river.name, 13.5 * small, { fill: '#cfeaf8', halo: 'rgba(20,52,76,.85)', italic: true, weight: 500 }, 12); for (const [x, z] of [[-560, 620], [1450, 780], [3150, 640], [5400, 760], [8500, 640]]) label('Deniz', toX(x), toY(z), 19 * small, { fill: '#cfe3ee', halo: 'rgba(24,58,80,.6)', italic: true, weight: 500, align: 'center' });
    if (mid) label('Zeytinli', toX(7560), toY(330), 16 * small, { weight: 700, align: 'center' });
    if (k > .55) for (const c of crossings) { const T = c.road, i = c.mid, s = c.road.id ? -1 : 1; label(c.name, toX(T.px[i]) + 16 * s, toY(T.pz[i]) + 18, 12.5 * small, { weight: 500, align: s > 0 ? 'left' : 'right' }); }
    if (k > .9) for (const j of [...junctions.map(j => ({ x: track.px[j.i], z: track.pz[j.i] })), ...mouths]) { const y = toY(j.z), x = toX(j.x); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#fff'; g.strokeStyle = '#20242c'; g.lineWidth = 2; g.fill(); g.stroke(); }
    { const i = track.idx(START_S); if (!shape) label('Başlangıç', toX(track.px[i]), toY(track.pz[i]) + 17 * small, 12.5 * small, { align: 'center' }); if (k > .55 && !shape) checkpoints.forEach((s, n) => { if (!n) return; const i = track.idx(s), x = toX(track.px[i]), y = toY(track.pz[i]); g.beginPath(); g.arc(x, y, 8 * small, 0, 7); g.fillStyle = '#20242c'; g.fill(); g.font = `700 ${11 * small}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(n, x, y + .5); }); }
    for (const v of PLACES) { if (k < v.min) continue; const r = (v.min ? 8 : 10.5) * small, x = toX(v.x), y = toY(v.z); if (x < -200 || x > W + 200 || y < -60 || y > H + 60) continue; badge(g, v.kind, x, y, r); const t = v.kind === 'view' || v.kind === 'rest' ? .40 : v.kind === 'city' || v.kind === 'harbor' ? .24 : v.min ? 1.3 : .48; if (k < t) continue; const left = v.road.id === 1 || v.road.id === 2; label(v.kind === 'view' && k > .7 ? `${v.name}, ${Math.round(v.y)} m` : v.name, x + (left ? -1 : 1) * r * 1.5, y, (v.kind === 'city' ? 15 : 12.5) * small, { weight: v.kind === 'city' ? 700 : 500, align: left ? 'right' : 'left' }); }
    if (shape) shape.gates.forEach((c, n) => { const x = toX(c.x), y = toY(c.z), r = (n ? 9 : 11) * small, hot = race.live && race.route === shown && n === race.next; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = hot ? '#1f7fe0' : n ? '#10131c' : '#d2452f'; g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.fill(); g.stroke(); if (n) { g.font = `700 ${11.5 * small}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(n, x, y + .5); } else { g.fillStyle = '#fff'; const u = r * .30; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if ((a + b) & 1) g.fillRect(x + a * u - u / 2, y + b * u - u / 2, u, u); label('Başlangıç / bitiş', x + r * 1.6, y - r * .9, 13 * small, { weight: 700 }); } });
    for (const r of race.rivals) { g.beginPath(); g.arc(toX(r.x), toY(r.z), 7, 0, 7); g.fillStyle = r.color; g.strokeStyle = '#10131c'; g.lineWidth = 2.5; g.fill(); g.stroke(); if (k > .5) label(r.name, toX(r.x) + 12, toY(r.z), 12); }
    if (target) { pin(toX(target.x), toY(target.z), 13, '#e84a30', '#fff'); label(kmText(hypot(target.x - who().x, target.z - who().z)), toX(target.x) + 16, toY(target.z) - 19, 14); }
    if (picked) { const t = .5 + .5 * Math.sin(now / 180), x = toX(picked.x), y = toY(picked.z); g.beginPath(); g.arc(x, y, 8 + t * 3, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = '#2b6fd6'; g.fill(); pop.style.transform = `translate(${clamp(x + 18, 8, W - pop.offsetWidth - 8)}px, ${clamp(y - pop.offsetHeight / 2, 8, H - pop.offsetHeight - bar() - 8)}px)`; }
    /* Yaya modu: araba yerini gösteren bir iğnenin içinde, yaya kendi yerinde ayrı işaretle; yan yanayken de ikisi seçilir */
    const me = on.walker(); if (me) { const cx = toX(car.x), cy = toY(car.z), x = toX(me.x), y = toY(me.z), p = (now / 1600) % 1, d = hypot(me.x - car.x, me.z - car.z);
      if (d * k > 40) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.setLineDash([2, 7]); g.beginPath(); g.moveTo(x, y); g.lineTo(cx, cy); g.stroke(); g.setLineDash([]); }
      pin(cx, cy, 19, '#20242c', '#20242c'); g.save(); g.translate(cx, cy - 27.5); carIcon(g, 21); g.restore(); label(d < 12 ? who_.short : `${who_.short}, ${kmText(d)}`, cx + 20, cy - 29, 14);
      g.beginPath(); g.arc(x, y, 10 + p * 18, 0, 7); g.strokeStyle = `rgba(120,190,255,${(1 - p) * .9})`; g.lineWidth = 2.5; g.stroke(); g.save(); g.translate(x, y); g.rotate(-me.yaw); walkerIcon(g, 8); g.restore(); label('Sen', x + 15, y + 1, 14); }
    else { const x = toX(car.x), y = toY(car.z), p = (now / 1600) % 1; g.beginPath(); g.arc(x, y, 12 + p * 18, 0, 7); g.strokeStyle = `rgba(255,91,69,${(1 - p) * .8})`; g.lineWidth = 2.5; g.stroke(); g.save(); g.translate(x, y); g.rotate(-car.yaw); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineJoin = 'round'; carIcon(g, 34, true); g.beginPath(); g.moveTo(0, -32); g.lineTo(7, -23); g.lineTo(-7, -23); g.closePath(); g.fillStyle = '#ff5b45'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore(); }
    /* Ölçek ve kuzey (−z) */
    { const m = [50, 100, 200, 500, 1000, 2000].find(m => m * k > 70) || 2000, x = W - 26 - m * k, y = H - bar() - 22; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x, y); g.lineTo(x + m * k, y); g.lineTo(x + m * k, y - 7); g.stroke(); label(kmText(m), x + m * k / 2, y - 14, 13, { align: 'center' }); const nx = W - 38, ny = 104; g.beginPath(); g.moveTo(nx, ny - 20); g.lineTo(nx + 9, ny + 6); g.lineTo(nx, ny); g.lineTo(nx - 9, ny + 6); g.closePath(); g.fillStyle = '#fff'; g.fill(); label('K', nx, ny + 19, 15, { align: 'center', weight: 700 }); }
  }
  /* Açıklama satırındaki yer ikonları haritadakiyle aynı çizimdir */
  for (const [kind, { label: t }] of Object.entries(KINDS)) { const li = document.createElement('li'), c = document.createElement('canvas'); c.width = c.height = 48; badge(c.getContext('2d'), kind, 24, 24, 20); li.append(c, t); $('atlasKey').append(li); }
  let last = 0; function loop(now) { if (!api.open) return; raf = requestAnimationFrame(loop); const dt = min((now - last) / 1000, .1); last = now; for (const n of ['x', 'z', 'k']) view[n] = damp(view[n], goal[n], 14, dt); draw(now); }

  /* --- Etkileşim --- */
  const q = {}; function pick(px, py) { const x = view.x + (px - W / 2) / view.k, z = view.z + (py - H / 2) / view.k; net.query(x, z, -1, q); const T = q.road, i = q.i, v = PLACES.filter(v => view.k >= v.min).map(v => [hypot(v.x - x, v.z - z) * view.k, v]).filter(e => e[0] < 17).sort((a, b) => a[0] - b[0])[0]?.[1], c = v || { road: T, i };
    const l = v ? v.lat : 0; picked = { road: c.road, s: c.i * c.road.ds, lat: v ? v.lat : null, name: v?.name, x: c.road.px[c.i] - c.road.tz[c.i] * l, z: c.road.pz[c.i] + c.road.tx[c.i] * l, y: c.road.py[c.i] }; $('atlasPlace').textContent = v ? v.name : c.road.name; $('atlasNote').textContent = `${v ? KINDS[v.kind].label + ', r' : 'R'}akım ${Math.round(picked.y)} m, ${on.walker() ? 'sana' : 'araca'} ${kmText(hypot(picked.x - who().x, picked.z - who().z))}`; $('atlasGo').hidden = $('atlasMark').hidden = on.race().locked; pop.hidden = false; $('atlasGo').focus({ preventScroll: true }); }
  const drop = () => { picked = null; pop.hidden = true; }, fingers = new Map(); let moved = 0, gap = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); moved = fingers.size > 1 ? 99 : 0; gap = 0; });
  cv.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const dx = e.offsetX - f[0], dy = e.offsetY - f[1]; moved += abs(dx) + abs(dy); f[0] = e.offsetX; f[1] = e.offsetY;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; } else if (moved > 5) { goal.x -= dx / view.k; goal.z -= dy / view.k; limit(); view.x = goal.x; view.z = goal.z; cv.classList.add('drag'); } });
  const up = e => { const tap = fingers.size === 1 && moved <= 5 && e.type === 'pointerup'; fingers.delete(e.pointerId); gap = 0; cv.classList.remove('drag'); if (tap) pick(e.offsetX, e.offsetY); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -240, 240) * .0016), e.offsetX, e.offsetY); }, { passive: false });
  addEventListener('resize', () => { if (api.open) { resize(); limit(); } });
  $('atlasIn').addEventListener('click', () => zoom(1.5)); $('atlasOut').addEventListener('click', () => zoom(1 / 1.5)); $('atlasMe').addEventListener('click', () => { goal.x = who().x; goal.z = who().z; goal.k = max(goal.k, 1.1); limit(); }); $('atlasAll').addEventListener('click', home);
  $('atlasClose').addEventListener('click', () => on.close()); $('atlasGo').addEventListener('click', () => { const p = picked; drop(); on.teleport(p.road, p.s, p.lat, p.name); });
  $('atlasMark').addEventListener('click', () => { api.setTarget(picked); drop(); on.target(target); }); $('atlasUnmark').addEventListener('click', () => { api.setTarget(null); on.target(null); });

  /* Parkur önizlemesi: serbest sürüşte de seçilebilir; yarış sürerken yalnız yarışılan parkur görünür */
  $('atlasRoutes').innerHTML = `<button type="button" data-r="">Parkursuz</button>` + ROUTES.map(r => `<button type="button" data-r="${r.id}">${r.name}</button>`).join(''); for (const b of $('atlasRoutes').children) b.addEventListener('click', () => { api.route(b.dataset.r || null, true); b.blur(); });
  const api = { open: false,
    /** Gösterilecek parkur; fit: görünüm parkura yaklaşır. */
    route(id, fit = false) { shown = id; for (const b of $('atlasRoutes').children) b.setAttribute('aria-pressed', String((b.dataset.r || null) === id)); if (!id || !fit) return; const { T } = routeShape(id), x0 = min(...T.px), x1 = max(...T.px), z0 = min(...T.pz), z1 = max(...T.pz); goal.k = clamp(min((W - 140) / (x1 - x0), (H - bar() - 190) / (z1 - z0)), .2, 1.6); goal.x = (x0 + x1) / 2; goal.z = (z0 + z1) / 2 + (bar() - 60) / 2 / goal.k; limit(); }, get target() { return target; },
    setTarget(p) { target = p ? { x: p.x, z: p.z, y: p.y, road: p.road, s: p.s, name: p.name } : null; $('atlasUnmark').hidden = !target; },
    /** Resim ve eğriler ilk açılışta hazırlanır (yaklaşık 0,2 sn). */
    prepare() { if (base) return; base = paintLand(); thin = contours(10, 50); bold = contours(50); },
    /** Yükleme ekranının arkasında haritayı birkaç kare gerçekten gösterir: tarayıcı 2B çizimin ekran kartı programlarını ilk çizimde derler ve bu, oyun içinde ~0,6 sn donma yapardı. */
    async prime() {
      this.prepare(); const old = { ...view }, was = shown, frame = () => Promise.race([new Promise(requestAnimationFrame), new Promise(f => setTimeout(f, 250))]); root.style.transition = 'none'; root.hidden = false; root.classList.add('on'); resize();
      for (const [k, id] of [[fit(), null], [.8, ROUTES[0].id], [2, null]]) { view.k = k; shown = id; draw(performance.now()); await frame(); await frame(); }
      Object.assign(view, old); shown = was; root.classList.remove('on'); root.hidden = true; root.style.transition = ''; },
    show() { this.prepare(); this.open = true; root.hidden = false; $('atlasMe').textContent = on.walker() ? 'Bana git' : 'Araca git'; resize(); goal.k = view.k = max(view.k, fit()); { const p = who(); goal.k = clamp(view.k, .42, 1.4); goal.x = p.x; goal.z = clamp(p.z, -520, 180); limit(); Object.assign(view, goal); } const r = on.race(); $('atlasRoutes').hidden = r.live; if (r.live || r.want) { this.route(r.route, true); Object.assign(view, goal); } last = performance.now(); raf = requestAnimationFrame(loop); requestAnimationFrame(() => root.classList.add('on')); },
    hide() { this.open = false; cancelAnimationFrame(raf); root.classList.remove('on'); root.hidden = true; drop(); fingers.clear(); },
    places: PLACES,
    /** Görünümü bir noktaya getirir. */
    look(x, z, k, now = false) { goal.x = x; goal.z = z; goal.k = k; limit(); if (now) Object.assign(view, goal); },
    /** Oyun kolu: saniyelik kaydırma (ekran payı) ve yakınlık; ortadaki yeri seçer. */
    pan(x, y, z) { goal.x += x * W * .8 / view.k; goal.z += y * W * .8 / view.k; if (z) goal.k = clamp(goal.k * Math.exp(z * 1.8), fit(), 4); limit(); }, pickCenter() { pick(W / 2, H / 2); },
    /** Klavye: oklar ve WASD kaydırır, + − yakınlaştırır. Tuş kullanıldıysa true. */
    key(code) { const d = 90 / view.k, m = { ArrowLeft: [-d, 0], KeyA: [-d, 0], ArrowRight: [d, 0], KeyD: [d, 0], ArrowUp: [0, -d], KeyW: [0, -d], ArrowDown: [0, d], KeyS: [0, d] }[code]; if (m) { goal.x += m[0]; goal.z += m[1]; limit(); return true; } if (code === 'NumpadAdd' || code === 'Equal') { zoom(1.4); return true; } if (code === 'NumpadSubtract' || code === 'Minus') { zoom(1 / 1.4); return true; } if (code === 'Escape' && picked) { drop(); return true; } return false; } };
  return api;
}
