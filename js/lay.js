/* Plan çizgisinden yol kontrol noktaları: resim pikselleri dünyaya taşınır, yükseklik araziye oturtulur, eğim sınırlanır. Suyun üstünden geçen parçalar köprü kotuna çıkar. */
import * as THREE from 'three';
import { abs, min, max, floor, clamp, lerp, mod } from './utils.js';
import { WX, WZ } from './plan.js';
import { wild, coastDist } from './land.js';

const STEP = 60;                                                       // kontrol noktalarının aralığı (m)
/** @param pts resim pikselleri; grade: en büyük eğim; cap: bunun üstündeki arazi yarılır; start, end: ucun yüksekliği; pins: [{ at: [px, py], y }] eş düzey kavşaklar
    @returns makeRoad'un ctrl dizisi: [x, y, z] */
export function lay(pts, { closed = false, grade = .07, cap = 80, start = null, end = null, pins = [] } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py))), closed, 'centripetal'); curve.arcLengthDivisions = pts.length * 60;
  const len = curve.getLength(), M = max(4, Math.round(len / STEP)), n = closed ? M : M + 1, ds = len / M, P = curve.getSpacedPoints(M).slice(0, n), at = i => closed ? mod(i, n) : clamp(i, 0, n - 1);
  const ground = P.map(p => { let h = 0; for (let k = 0; k < 9; k++) h += wild(p.x + (k % 3 - 1) * 40, p.z + (floor(k / 3) - 1) * 40); return h / 9; });
  /* Köprü kotu: suyun üstünde kalan yeterince uzun her parça; uzun açıklık daha yüksekten geçer */
  const wet = P.map(p => coastDist(p.x, p.z) < -6), deck = new Float32Array(n), from = closed ? wet.indexOf(false) : 0;
  for (let k = 0; k < n; k++) { if (!wet[at(from + k)]) continue; let e = k; while (e + 1 < n && wet[at(from + e + 1)]) e++; const l = (e - k + 1) * ds; if (l >= 100) { const y = clamp(7 + l * .008, 11, 17); for (let i = k; i <= e; i++) deck[at(from + i)] = y; } k = e; }
  let want = P.map((_, i) => deck[i] || (ground[i] > cap ? cap + (ground[i] - cap) * .12 : max(6, ground[i])));
  for (let k = 0; k < 6; k++) want = want.map((v, i) => deck[i] ? v : (want[at(i - 1)] + 2 * v + want[at(i + 1)]) / 4);
  const floorY = i => deck[i] ? deck[i] - 1 : 4.6, fixed = new Map();
  if (start !== null) fixed.set(0, start); if (end !== null) fixed.set(n - 1, end);
  for (const p of pins) { const x = WX(p.at[0]), z = WZ(p.at[1]); let best = 1e18, j = 0; P.forEach((q, i) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; j = i; } }); for (let d = -1; d <= 1; d++) fixed.set(at(j + d), p.y); }
  const y = want.map((v, i) => fixed.get(i) ?? v);
  for (let k = 0; k < 900; k++) for (let e = 0; e < n; e++) { const i = k & 1 ? n - 1 - e : e; if (fixed.has(i)) continue;
    const a = y[at(i - 1)], b = y[at(i + 1)], lo = max(a, b) - grade * ds, hi = min(a, b) + grade * ds; let v = lerp(want[i], (a + b) / 2, .62); v = lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi); y[i] = max(v, floorY(i)); }
  return P.map((p, i) => [p.x, y[i], p.z]);
}
