/* Elle kurulan küçük parçaların ortak yüzey aracı: düz dörtgen ve akıcı levhalar, sola yansıtma, çamurluk içi. */
import * as THREE from 'three';
import { PI, sin, cos, abs, hypot, clamp } from './utils.js';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Malzeme kovaları: konum, normal, doku koordinatı. Her üçgen sola da yansıtılır. */
export class Shell {
  b = {};
  tri(key, A, B, C, both = true) { const g = cross(sub(B.p, A.p), sub(C.p, A.p)); if (hypot(...g) < 1e-10) return; if (dot(g, A.n) + dot(g, B.n) + dot(g, C.n) < 0) [B, C] = [C, B];
    const o = this.b[key] ||= { p: [], n: [], t: [] }, put = (v, s) => { o.p.push(v.p[0] * s, v.p[1], v.p[2]); o.n.push(v.n[0] * s, v.n[1], v.n[2]); abs(v.n[0]) > .75 ? o.t.push(v.p[2], v.p[1]) : o.t.push(v.p[0] * s, v.p[1]); };
    put(A, 1); put(B, 1); put(C, 1); if (both) { put(A, -1); put(C, -1); put(B, -1); } }
  /** Düz gölgeli dörtgen; hint: dışa bakan yön. */
  quad(key, a, b, c, d, hint, both = true) { let n = unit(cross(sub(c, a), sub(d, b))); if (hint && dot(n, hint) < 0) n = n.map(v => -v); const V = p => ({ p, n }); this.tri(key, V(a), V(b), V(c), both); this.tri(key, V(a), V(c), V(d), both); }
  /** Noktalar ızgarası; normaller komşulardan, yüzey akıcı görünür. */
  sheet(key, rows, both = true, flip = false) { const R = rows.length, C = rows[0].length, at = (i, j) => rows[clamp(i, 0, R - 1)][clamp(j, 0, C - 1)], N = (i, j) => { const n = unit(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)))); return flip ? n.map(v => -v) : n; };
    for (let i = 1; i < R; i++) for (let j = 1; j < C; j++) { const v = (a, b) => ({ p: at(a, b), n: N(a, b) }), a = v(i - 1, j - 1), b = v(i - 1, j), c = v(i, j), d = v(i, j - 1); this.tri(key, a, b, c, both); this.tri(key, a, c, d, both); } }
  geo(key) { const g = new THREE.BufferGeometry(), o = this.b[key] || { p: [], n: [], t: [] }; g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.t, 2)); return g; }
}

/** Kapalı çamurluk içi: ağzın iki dik kenarı ile üst yayı izler, dış kenarı gövde yüzeyine (edge(f, y)) oturur; a = {f, R, arch}. */
export function archLiner(edge, a, y0 = .13, x0 = .56) {
  const R = a.arch + .003, path = [[a.f - R, y0], [a.f - R, (y0 + a.R) / 2]], S = new Shell(); for (let k = 0; k <= 40; k++) { const t = PI * (1 - k / 40); path.push([a.f + R * cos(t), a.R + R * sin(t)]); } path.push([a.f + R, (y0 + a.R) / 2], [a.f + R, y0]);
  const out = path.map(([f, y]) => [edge(f, y) - .0025, y, -f]), inn = path.map(([f, y]) => [x0, y, -f]), mid = [x0, a.R, -a.f];
  for (let i = 1; i < path.length; i++) { const c = [0, a.R - path[i][1], -a.f + path[i][0]]; S.quad('well', inn[i - 1], out[i - 1], out[i], inn[i], c); S.quad('well', mid, inn[i - 1], inn[i], mid, [1, 0, 0]); }
  S.quad('well', mid, inn[0], inn.at(-1), mid, [1, 0, 0]);
  return S.geo('well');
}
