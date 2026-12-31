/* Yol koridorunun içindeki katı nesneler (direk, pompa, konteyner, kolon, duvar): yönlü kutular, 16 m'lik hücrelerde. Araba fiziği ve yaya aynı listeyi okur; sahneyi bilmez. */
import { sin, cos, abs, floor, hypot, sign } from './utils.js';

/** Üstünde yürünen yapılar (rıhtım, iskele, mendirek): { x0, x1, z0, z1, y } */
export const decks = [];
/** Eğimli ve dönük yürüme yüzeyleri (üst geçit, merdiven): merkez, yaw, yarı en (hx), yarı boy (hz), yerel −z ucunda y0, +z ucunda y1. */
export const slopes = [];
/** (x, z) bir yüzeyin üstündeyse ve from yüksekliğinden ona adım atılabiliyorsa yüksekliği, değilse null. */
export function slopeAt(x, z, from) { let best = null; for (const d of slopes) { const dx = x - d.x, dz = z - d.z; if (abs(dx) > d.hx + d.hz || abs(dz) > d.hx + d.hz) continue; const c = cos(d.yaw), s = sin(d.yaw), u = dx * c - dz * s, v = dx * s + dz * c; if (abs(u) > d.hx || abs(v) > d.hz) continue; const y = d.y0 + (d.y1 - d.y0) * (v + d.hz) / (2 * d.hz); if (from > y - .7 && (best === null || y > best)) best = y; } return best; }
const CELL = 16, cells = new Map(), key = (i, j) => i * 4096 + j, NONE = [];
/** @param hx, hz yarı ölçüler (m), yaw dünya açısı; y taban yüksekliği, h boy: üst geçitteki araç alttaki ayağa çarpmaz */
export function obstacle(x, z, hx, hz, yaw = 0, y = 0, h = 4) {
  const o = { x, z, hx, hz, c: cos(yaw), s: sin(yaw), y, top: y + h, r: hypot(hx, hz) }, R = o.r + 3.2;
  for (let i = floor((x - R) / CELL); i <= floor((x + R) / CELL); i++) for (let j = floor((z - R) / CELL); j <= floor((z + R) / CELL); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
  return o; }
/** Geçici engel (yarış barikatı) kaldırılır. */
export function removeObstacle(o) { for (const [k, l] of cells) { const i = l.indexOf(o); if (i >= 0) { l.splice(i, 1); if (!l.length) cells.delete(k); } } }
export const obstaclesAt = (x, z) => cells.get(key(floor(x / CELL), floor(z / CELL))) || NONE;

const hit = { nx: 0, nz: 0, pen: 0, px: 0, pz: 0 };
/** Araç kutusu (merkez, yön, yarı en, ön, arka) ile engel: ayıran eksen testi. Değiyorsa engelden araca bakan normal, derinlik ve temas noktası. */
export function overlap(o, x, z, yaw, half, nose, tail) {
  const s = sin(yaw), c = cos(yaw), L = (nose + tail) / 2, m = (nose - tail) / 2, cx = x - s * m, cz = z - c * m, dx = cx - o.x, dz = cz - o.z; if (dx * dx + dz * dz > (o.r + hypot(half, L)) ** 2) return null;
  let best = 1e9; for (const [ax, az] of [[c, -s], [-s, -c], [o.c, -o.s], [o.s, o.c]]) { const d = dx * ax + dz * az, ra = half * abs(c * ax - s * az) + L * abs(-s * ax - c * az), rb = o.hx * abs(o.c * ax - o.s * az) + o.hz * abs(o.s * ax + o.c * az), p = ra + rb - abs(d); if (p <= 0) return null; if (p < best) { best = p; const k = sign(d) || 1; hit.nx = ax * k; hit.nz = az * k; } }
  /* Temas: aracın engele en çok giren köşesi ya da engelin araca en çok giren köşesi */
  const { nx, nz } = hit, a = [c * nx - s * nz, -s * nx - c * nz], ex = abs(a[0]) < .08 ? 0 : -sign(a[0]) * half, ef = abs(a[1]) < .08 ? 0 : -sign(a[1]) * L, b = [o.c * nx - o.s * nz, o.s * nx + o.c * nz], ox = abs(b[0]) < .08 ? 0 : sign(b[0]) * o.hx, oz = abs(b[1]) < .08 ? 0 : sign(b[1]) * o.hz;
  if (o.r < 1.2 && o.r < half) { hit.px = o.x; hit.pz = o.z; } else if (ex && ef) { hit.px = cx + c * ex - s * ef; hit.pz = cz - s * ex - c * ef; } else { const qx = o.x + o.c * ox + o.s * oz, qz = o.z - o.s * ox + o.c * oz, u = (qx - cx) * c - (qz - cz) * s, f = -(qx - cx) * s - (qz - cz) * c; hit.px = cx + c * Math.max(-half, Math.min(half, u)) - s * Math.max(-L, Math.min(L, f)); hit.pz = cz - s * Math.max(-half, Math.min(half, u)) - c * Math.max(-L, Math.min(L, f)); }
  /* korkuluk (o.yan): ucuna sürtünce karşıdan çarpmış gibi durdurmaz, yana kaydırır */
  if (o.yan) { const d = dx * o.c - dz * o.s, k = sign(d) || 1; best = Math.min(.05, half * abs(c * o.c + s * o.s) + L * abs(-s * o.c + c * o.s) + o.hx - abs(d)); hit.nx = o.c * k; hit.nz = -o.s * k; if (best <= 0) return null; }
  hit.pen = best; return hit; }

/** Dairesel gövdeyi (yaya) engellerden dışarı iter. */
export function pushOut(p, r, y) { for (const o of obstaclesAt(p.x, p.z)) { if (y > o.top - .25 || y + 1.7 < o.y) continue; const dx = p.x - o.x, dz = p.z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c, X = o.hx + r, Z = o.hz + r; if (abs(u) >= X || abs(v) >= Z) continue;
    let a = u, b = v; if (X - abs(u) < Z - abs(v)) a = (sign(u) || 1) * X; else b = (sign(v) || 1) * Z; p.x = o.x + a * o.c + b * o.s; p.z = o.z - a * o.s + b * o.c; } }
