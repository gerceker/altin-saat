/* Doğal arazi: tasarım planından (plan.js) kıyı çizgisi, dağlar ve imar düzlükleri. Sahneyi bilmeyen saf işlevler; yol ağı, arazi ağı ve harita aynı veriyi okur.
   Kıyıya uzaklık bir kez hesaplanır: karada artı, suda eksi. Deniz düzlemi y = 0'dır; göl ve körfez yalnızca karadaki deliklerdir. */
import { abs, min, max, hypot, floor, clamp, lerp, smooth, fbm, sin, atan2, hash2 } from './utils.js';
import { LAND, WATER, PEAKS, FLATS, TOWNS, SCALE, WX, WZ } from './plan.js';

/** Izgara: 8 m hücre, 9,2 × 9,2 km. */
export const T_CELL = 8, T_NX = 1152, T_NZ = 1152, X0 = -4608, Z0 = -4608, X1 = X0 + T_NX * T_CELL, Z1 = Z0 + T_NZ * T_CELL;
const N1 = T_NX + 1, SIZE = N1 * (T_NZ + 1);

/** Seyrek ızgarada tutulan gürültü: düğüm ilk istendiğinde hesaplanır, arası çift doğrusal okunur. */
function field(step, f) {
  const n = (X1 - X0) / step, w = n + 1, A = new Float32Array(w * w).fill(NaN);
  const node = (i, j) => { const k = j * w + i; let v = A[k]; if (v !== v) v = A[k] = f(X0 + i * step, Z0 + j * step); return v; };
  return (x, z) => { const u = clamp((x - X0) / step, 0, n - .001), v = clamp((z - Z0) / step, 0, n - .001), i = floor(u), j = floor(v), a = u - i;
    return lerp(lerp(node(i, j), node(i + 1, j), a), lerp(node(i, j + 1), node(i + 1, j + 1), a), v - j); };
}
/** Izgaradan çift doğrusal okuma. */
export function gridAt(A, x, z) {
  const u = clamp((x - X0) / T_CELL, 0, T_NX - .001), v = clamp((z - Z0) / T_CELL, 0, T_NZ - .001), i = floor(u), j = floor(v), k = j * N1 + i, a = u - i;
  return lerp(lerp(A[k], A[k + 1], a), lerp(A[k + N1], A[k + N1 + 1], a), v - j);
}

/* --- Kara maskesi: çokgenler satır satır boyanır --- */
const mask = new Uint8Array(SIZE);
function paint(poly, value, grid = mask) {
  const P = poly.map(([px, py]) => [(WX(px) - X0) / T_CELL, (WZ(py) - Z0) / T_CELL]), ys = P.map(p => p[1]);
  for (let j = max(0, Math.ceil(min(...ys))), top = min(T_NZ, floor(max(...ys))); j <= top; j++) {
    const xs = []; for (let e = 0; e < P.length; e++) { const a = P[e], b = P[(e + 1) % P.length]; if ((a[1] <= j) !== (b[1] <= j)) xs.push(a[0] + (j - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) grid.fill(value, j * N1 + max(0, Math.ceil(xs[k])), j * N1 + min(T_NX, floor(xs[k + 1])) + 1);
  }
}
for (const p of Object.values(LAND)) paint(p, 1);
for (const p of Object.values(WATER)) paint(p, 0);

/** Her düğümden, maskesi `target` olan en yakın düğüme uzaklığın karesi (Felzenszwalb; önce sütunlar, sonra satırlar). */
function distance(target) {
  const D = new Float32Array(SIZE), n = N1, f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (base, step) => { for (let q = 0; q < n; q++) f[q] = D[base + q * step]; let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) { let s; for (;;) { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); if (s > z[k]) break; k--; } v[++k] = q; z[k] = s; z[k + 1] = Infinity; }
    for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; const p = v[i]; d[q] = (q - p) * (q - p) + f[p]; }
    for (let q = 0; q < n; q++) D[base + q * step] = d[q]; };
  for (let k = 0; k < SIZE; k++) D[k] = mask[k] === target ? 0 : 1e9;
  for (let i = 0; i < n; i++) pass(i, n);
  for (let j = 0; j < n; j++) pass(j * n, 1);
  return D;
}
const coast = new Float32Array(SIZE);
{ const toSea = distance(0), toLand = distance(1), raw = new Float32Array(SIZE);
  for (let k = 0; k < SIZE; k++) raw[k] = mask[k] ? (Math.sqrt(toSea[k]) - .5) * T_CELL : -(Math.sqrt(toLand[k]) - .5) * T_CELL;
  /* Kıyı çizgisi düz çizilmiş çokgen gibi durmasın: okuma noktası iki ölçekli gürültüyle kaydırılır */
  const bx = field(32, (x, z) => (fbm(x * .0062, z * .0062, 3) - .5) * 70), bz = field(32, (x, z) => (fbm(x * .0062 + 31, z * .0062 + 7, 3) - .5) * 70),
    sx = field(16, (x, z) => (fbm(x * .024 + 3, z * .024, 2) - .5) * 18), sz = field(16, (x, z) => (fbm(x * .024 + 57, z * .024 + 19, 2) - .5) * 18);
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) { const r = raw[k]; if (abs(r) > 150) { coast[k] = r; continue; } const x = X0 + i * T_CELL, z = Z0 + j * T_CELL;
    coast[k] = gridAt(raw, x + bx(x, z) + sx(x, z), z + bz(x, z) + sz(x, z)); } }
/** Kıyıya uzaklık (m): karada artı, suda eksi. */
export const coastDist = (x, z) => gridAt(coast, x, z);

/* --- Yükseklik --- */
export const natural = new Float32Array(SIZE);
{ const hills = field(32, (x, z) => fbm(x * .0021 + 3, z * .0021 + 8, 4)), lumps = field(16, (x, z) => fbm(x * .03, z * .03, 3) - .5);
  /* Kıyı, düzlükler ve yayvan tepeler */
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) { const d = coast[k]; if (d <= 0) { natural[k] = max(-30, d * .09); continue; }
    const x = X0 + i * T_CELL, z = Z0 + j * T_CELL;
    natural[k] = min(d * .07, 5) + smooth(80, 450, d) * (2 + 24 * hills(x, z)) + smooth(60, 120, d) * lumps(x, z) * 5; }
  /** Dikdörtgen içindeki düğümler. */
  const each = (cx, cz, rx, rz, f) => { for (let j = max(0, Math.ceil((cz - rz - Z0) / T_CELL)); j <= min(T_NZ, floor((cz + rz - Z0) / T_CELL)); j++) for (let i = max(0, Math.ceil((cx - rx - X0) / T_CELL)); i <= min(T_NX, floor((cx + rx - X0) / T_CELL)); i++) f(j * N1 + i, X0 + i * T_CELL, Z0 + j * T_CELL); };
  /* İmar düzlükleri (şehirler, kasaba, sanayi): deniz kıyısında kumsala iner */
  for (const [px, py, rx, ry, H] of FLATS) { const cx = WX(px), cz = WZ(py), ax = rx * SCALE, az = ry * SCALE;
    each(cx, cz, ax * 1.4, az * 1.4, (k, x, z) => { const d = coast[k]; if (d <= 0) return; const w = smooth(1.38, .95, hypot((x - cx) / ax, (z - cz) / az)); if (w <= 0) return; natural[k] = lerp(natural[k], min(H + (hills(x, z) - .5) * 1.5, .4 + d * .09), w); }); }
  /* Dağlar: komşu doruklar tek bir sırt olur (4. derece birleşim), sırt ve kaya gürültüsü eklenir */
  const bend = field(32, (x, z) => (fbm(x * .0045 + 11, z * .0045 + 5, 3) - .5) * 150), bend2 = field(32, (x, z) => (fbm(x * .0045 + 71, z * .0045 + 43, 3) - .5) * 150),
    ridge = field(32, (x, z) => 1 - abs(2 * fbm(x * .0052 + 40, z * .0052, 4) - 1)), rock = field(16, (x, z) => fbm(x * .019 + 8, z * .019 + 2, 3) - .5);
  const S = new Float32Array(SIZE);
  for (const [px, py, r, H] of PEAKS) { const cx = WX(px), cz = WZ(py), R = r * SCALE * 1.22, a1 = hash2(px, py) * 6.28, a2 = hash2(py, px) * 6.28;
    /* Taban daire değildir: merkezden yayılan sırtlar ve dereler yöne ve uzaklığa göre değişir */
    each(cx, cz, R * 1.5 + 90, R * 1.5 + 90, (k, x, z) => { if (coast[k] <= 0) return; const dx = x + bend(x, z) - cx, dz = z + bend2(x, z) - cz, d = hypot(dx, dz); if (d > R * 1.5) return;
      const a = atan2(dz, dx), t = 1 - d / (R * (1 + .30 * sin(3 * a + a1 + d * .006) + .17 * sin(5 * a + a2 - d * .011))); if (t <= 0) return; const v = H * t ** 1.22; S[k] += v * v * v; }); }
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) { if (S[k] < 1) continue; const x = X0 + i * T_CELL, z = Z0 + j * T_CELL; let m = Math.cbrt(S[k]);
    m *= .56 + .74 * ridge(x, z); m += rock(x, z) * min(m * .42, 46); natural[k] += max(0, m) * smooth(10, 170, coast[k]); }
}
/* --- Yerleşim zemini: sokakların ve binaların oturduğu düz alan --- */
/** 0: şehir dışı, k + 1: TOWNS[k]. Sınır 16 m taşırılır: çevre caddesi de düzlüktedir. */
export const town = new Uint8Array(SIZE);
TOWNS.forEach((t, k) => { paint(t.ring || t.area, k + 1, town); for (const h of t.holes) paint(h, 0, town); });
for (let pass = 0; pass < 2; pass++) { const s = town.slice(); for (let j = 1; j < T_NZ; j++) for (let i = 1; i < T_NX; i++) { const k = j * N1 + i; if (s[k]) continue; town[k] = s[k - 1] || s[k + 1] || s[k - N1] || s[k + N1]; } }
{ /* Çevresiyle 40 m'de kaynaşır; kıyıda kumsala iner */
  const w = new Float32Array(SIZE), h = new Float32Array(SIZE);
  for (let k = 0; k < SIZE; k++) if (town[k]) { w[k] = 1; h[k] = TOWNS[town[k] - 1].h; }
  const blur = (A, R) => { const line = new Float32Array(N1); for (const [step, other] of [[1, N1], [N1, 1]]) for (let a = 0; a < N1; a++) { const base = a * other; let sum = 0; for (let i = 0; i < N1; i++) line[i] = A[base + i * step];
    for (let i = -R; i < N1; i++) { if (i + R < N1) sum += line[i + R]; if (i - R - 1 >= 0) sum -= line[i - R - 1]; if (i >= 0) A[base + i * step] = sum / (2 * R + 1); } } };
  blur(w, 4); blur(h, 4);
  for (let k = 0; k < SIZE; k++) { const d = coast[k], f = town[k] ? 1 : smooth(0, .55, w[k]); if (f <= 0 || d <= 0) continue; const H = town[k] ? TOWNS[town[k] - 1].h : h[k] / w[k];
    natural[k] = lerp(natural[k], lerp(min(natural[k], .4 + d * .09), H, smooth(6, 32, d)), f); } }
/** Nokta yerleşim zemininde mi? (k + 1: TOWNS[k], 0: değil) */
export const inTown = (x, z) => town[clamp(Math.round((z - Z0) / T_CELL), 0, T_NZ) * N1 + clamp(Math.round((x - X0) / T_CELL), 0, T_NX)];
/** Kaldırımlı yerleşim: kasabada (Hacıyatmaz) yolların kaldırımı yoktur. */
export const kerbTown = (x, z) => { const t = inTown(x, z); return t && TOWNS[t - 1].kind !== 'kasaba' ? t : 0; };
/** Kaldırımın yoldan yüksekliği (m): Yenişehir'de biraz daha yüksektir. */
export const curbAt = (x, z) => { const t = inTown(x, z); return t && TOWNS[t - 1].kind === 'yenisehir' ? .17 : .13; };
/** Yol kazılmadan önceki arazi. */
export const wild = (x, z) => gridAt(natural, x, z);

/* --- Balıkçı barınağı: rıhtımın arkasındaki kara düzdür (deniz tarafındaki duvarı fishport.js kurar) --- */
export const HARBOR = { y: 2.3, x: WX(80.4), z0: WZ(896), z1: WZ(908.6) };
{ const { y, x, z0, z1 } = HARBOR;
  for (let j = 0, k = 0; j <= T_NZ; j++) { const z = Z0 + j * T_CELL; for (let i = 0; i <= T_NX; i++, k++) { const px = X0 + i * T_CELL; if (coast[k] <= -12) continue;
    const w = smooth(58, 26, max(z0 - z, 0, z - z1)) * smooth(120, 60, px - x); if (w > 0) natural[k] = lerp(natural[k], y - .14, w * smooth(-12, -2, coast[k])); } } }

/* --- Orman --- */
const woodsN = field(32, (x, z) => fbm(x * .0046 + 50, z * .0046 + 12, 4)), woodsE = field(16, (x, z) => fbm(x * .021 + 3, z * .021, 3) - .5);
const towns = FLATS.map(([px, py, rx, ry]) => [WX(px), WZ(py), rx * SCALE, ry * SCALE]);
/** Orman yoğunluğu (0 açık bozkır, 1 sık orman). Eğimli yamaç ormana, kıyı düzlüğü, yerleşim ve doruk bozkıra kayar. @param slope yerel eğim (m/m) */
export function forest(x, z, h, slope) {
  if (h < 3.4 || slope > 1.45) return 0;
  let town = 0; for (const [cx, cz, ax, az] of towns) town = max(town, smooth(1.35, .9, hypot((x - cx) / ax, (z - cz) / az)));
  const n = woodsN(x, z) + woodsE(x, z) * .13 + smooth(.10, .42, slope) * .11 + smooth(20, 70, h) * .06 - smooth(175, 70, coastDist(x, z)) * .20 - smooth(185, 280, h) * .14;
  return smooth(.465, .55, n) * smooth(3.4, 5, h) * smooth(1.45, 1.0, slope) * (1 - .85 * town);
}
