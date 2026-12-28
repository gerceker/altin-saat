/* Kavşak köşeleri: iki yolun asfalt kenarının kesiştiği her noktada bordür bir yayla döner.
   Aynı yay asfalt dolgusunu (roadside.js), bordür taşını (sidewalks.js) ve aracın bastığı yüksekliği (network.js) belirler. */
const { abs, min, max, hypot, floor, round, acos, sin, tan, atan2, cos, PI } = Math;

export const STONE_W = .22;                                              // yay boyunca bordür taşının eni
export const corners = [];
const CELL = 8, hash = new Map(), key = (x, z) => floor(x / CELL) * 8192 + floor(z / CELL);

export function buildCorners(roads) {
  const padded = (r, i, sd) => r.paved[i] + (sd > 0 ? r.padR : r.padL)[i];
  /** Asfaltın o yandaki yarı genişliği: kaldırımlı ana yolda asfalt bordüre kadar gider. */
  const half = (r, i, sd) => r.style !== 'city' && r.walks?.[i] ? (sd > 0 ? r.offR : r.offL)[i] : padded(r, i, sd);
  const edge = (r, i, sd) => { const lat = sd * half(r, i, sd); return [r.px[i] - r.tz[i] * lat, r.pz[i] + r.tx[i] * lat]; };
  const q = {}, onRoad = (r, j, x, z) => { r.query(x, z, j, q); return !q.over && abs(q.lat) < half(r, q.i, q.lat > 0 ? 1 : -1) - .02; };
  const flat = (r, i) => !r.village && (r.style === 'city' || !!r.flat?.[i]), seen = new Set();
  for (const a of roads) { if (a.village || a.style !== 'city') continue;           // her köşede en az bir sokak vardır
    for (let i = 0; i < (a.closed ? a.N : a.N - 1); i++) for (const [b, near] of a.near[i] || []) {
      if (b.village || b.style === 'city' && b.id < a.id || !flat(b, near)) continue;
      const n = a.at(i + 1); if (hypot(a.px[i] - b.px[near], a.pz[i] - b.pz[near]) > 34) continue;
      for (const sa of [-1, 1]) { const p0 = edge(a, i, sa), p1 = edge(a, n, sa);
        for (let j = b.at(near - 9), k = 0; k < 18; k++, j = b.at(j + 1)) { const m = b.at(j + 1); if (m === j) break;
          for (const sb of [-1, 1]) { const r0 = edge(b, j, sb), r1 = edge(b, m, sb), ex = p1[0] - p0[0], ez = p1[1] - p0[1], fx = r1[0] - r0[0], fz = r1[1] - r0[1], det = ex * fz - ez * fx; if (abs(det) < 1e-6) continue;
            const s = ((r0[0] - p0[0]) * fz - (r0[1] - p0[1]) * fx) / det, t = ((r0[0] - p0[0]) * ez - (r0[1] - p0[1]) * ex) / det; if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
            add(a, i, b, j, [p0[0] + ex * s, p0[1] + ez * s], [ex, ez], [fx, fz]); } } } } }

  function add(a, i, b, j, P, ea, eb) {
    const k = round(P[0]) * 100003 + round(P[1]); if (seen.has(k)) return;
    const unit = v => { const l = hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
    /* kenar boyunca, öbür yolun asfaltından uzaklaşan yön */
    const away = (d, r, h) => { for (const s of [1, -1]) if (!onRoad(r, h, P[0] + d[0] * s * 1.2, P[1] + d[1] * s * 1.2)) return [d[0] * s, d[1] * s]; return null; };
    const u = away(unit(ea), b, j), v = away(unit(eb), a, i); if (!u || !v) return;
    const phi = acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1]))); if (phi < PI * .18 || phi > PI * .84) return;
    const R = min(b.style === 'city' ? 2.5 : 3.2, 5 * tan(phi / 2)), t = R / tan(phi / 2);                  // dar açılı köşede yay küçülür
    /* köşenin içi ve yayın uçları hiçbir asfaltta olmamalı (yoksa orası köşe değil) */
    const A = [P[0] + u[0] * t, P[1] + u[1] * t], B = [P[0] + v[0] * t, P[1] + v[1] * t], M = [P[0] + (u[0] + v[0]) * .8, P[1] + (u[1] + v[1]) * .8];
    for (const [x, z] of [M, [A[0] + v[0] * .3, A[1] + v[1] * .3], [B[0] + u[0] * .3, B[1] + u[1] * .3]]) { if (onRoad(a, i, x, z) || onRoad(b, j, x, z)) return; for (const [c, h] of a.near[i] || []) if (c !== b && !c.village && onRoad(c, h, x, z)) return; }
    seen.add(k);
    const bis = unit([u[0] + v[0], u[1] + v[1]]), C = [P[0] + bis[0] * R / sin(phi / 2), P[1] + bis[1] * R / sin(phi / 2)];
    const from = atan2(A[1] - C[1], A[0] - C[0]); let turn = atan2(B[1] - C[1], B[0] - C[0]) - from; while (turn > PI) turn -= 2 * PI; while (turn < -PI) turn += 2 * PI;
    const arc = r => Array.from({ length: 9 }, (_, n) => [C[0] + cos(from + turn * n / 8) * r, C[1] + sin(from + turn * n / 8) * r]);
    const c = { P, u, v, t, R, C, road: a, i, arc: arc(R), inner: arc(R - STONE_W) }; corners.push(c);
    const done = new Set(); for (const [x, z] of [P, A, B, M]) for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) { const h = key(x + dx, z + dz); if (done.has(h)) continue; done.add(h); (hash.get(h) || hash.set(h, []).get(h)).push(c); }
  }
}
/** (x, z) bir köşenin kamasında mı? Yaya geçen metre cinsinden yayın asfalt yanına uzaklığı döner (artı: kaldırım yanı); değilse Infinity. */
export function cornerDepth(x, z, margin = 0) {
  for (const c of hash.get(key(x, z)) || []) { const dx = x - c.P[0], dz = z - c.P[1], det = c.u[0] * c.v[1] - c.u[1] * c.v[0], s = (dx * c.v[1] - dz * c.v[0]) / det, r = (c.u[0] * dz - c.u[1] * dx) / det;
    if (s < -.3 || r < -.3 || s > c.t + margin || r > c.t + margin) continue;
    return c.R - hypot(x - c.C[0], z - c.C[1]); }
  return Infinity;
}
