/* Matematik, tohumlu rastgelelik ve gürültü yardımcıları. */

export const $ = id => document.getElementById(id);
export const { PI, sin, cos, abs, min, max, hypot, sqrt, atan2, exp, sign, floor } = Math;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - exp(-rate * dt));          // kare hızından bağımsız yumuşatma
export const approach = (a, b, d) => a < b ? min(a + d, b) : max(a - d, b);
export const wrapPi = a => a - 2 * PI * Math.round(a / (2 * PI));
export const mod = (a, n) => a >= 0 && a < n ? a : ((a % n) + n) % n;
/** Tohumlu rastgele üreteç: dünya her açılışta aynıdır. */
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Değer gürültüsü (0..1); period verilirse döşenebilir. */
export function noise2(x, y, period = 0) {
  const xi = floor(x), yi = floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  let x0 = xi, x1 = xi + 1, y0 = yi, y1 = yi + 1; if (period) { x0 = mod(x0, period); x1 = mod(x1, period); y0 = mod(y0, period); y1 = mod(y1, period); }
  const a = hash2(x0, y0), b = hash2(x0, y1), p = a + (hash2(x1, y0) - a) * su, q = b + (hash2(x1, y1) - b) * su; return p + (q - p) * sv;
}
export function fbm(x, y, oct = 4, period = 0) {
  let s = 0, a = .5, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise2(x + (period ? 0 : o * 17.3), y, period); n += a; a *= .5; x *= 2; y *= 2; period *= 2; }
  return s / n;
}
/** (x,y) noktalarından geçen yumuşak eğri (Hermite). */
export function curve(pts) {
  const n = pts.length, m = pts.map((p, i) => { const a = pts[max(i - 1, 0)], b = pts[min(i + 1, n - 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return x => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
