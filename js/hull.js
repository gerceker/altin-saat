/* Akıcı gövde yüzeyi: kontrol ağından düzgün kübik B-spline (her yerde sürekli eğrilik), üzerine çizilen kapalı şekillerle temiz kesim.
   u: arka ortadan yan boyunca ön ortaya, v: etekten orta çizgiye. Eksen f = öne metre (z = −f). Sağ yarı kurulur, sola yansıtılır. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, hypot, sqrt, floor, clamp, lerp } from './utils.js';

const basis = t => { const s = 1 - t; return [s * s * s / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], along = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];

/** Çokgene işaretli uzaklık (içi eksi); r: köşe yuvarlaması. */
export function shape(pts, r = 0) {
  return (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), qx = wx - ex * t, qy = wy - ey * t; d = min(d, qx * qx + qy * qy);
    const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if (a && b && c || !a && !b && !c) s = -s; } return s * sqrt(d) - r; };
}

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

export class Hull {
  /** rows: her satır [x, y, f] kontrol noktaları. capA / capB: ilk ve son sütun orta düzlemde mi (yansıtılarak kapanır). warp: yüzeye eklenen ince biçim. */
  constructor(rows, { capA = true, capB = true, warp = null } = {}) { this.R = rows; this.K = rows.length; this.M = rows[0].length; this.capA = capA; this.capB = capB; this.warp = warp; this.cloud = null; }
  ctrl(i, j) {
    if (i < 0) { const a = this.ctrl(0, j), b = this.ctrl(1, j); return [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]]; } if (i >= this.K) { const q = this.ctrl(2 * (this.K - 1) - i, j); return [-q[0], q[1], q[2]]; }
    const M = this.M, r = this.R[i]; if (j < 0) { if (this.capA) { const q = r[-j]; return [-q[0], q[1], q[2]]; } return [0, 1, 2].map(k => 2 * r[0][k] - r[1][k]); } if (j >= M) { if (this.capB) { const q = r[2 * (M - 1) - j]; return [-q[0], q[1], q[2]]; } return [0, 1, 2].map(k => 2 * r[M - 1][k] - r[M - 2][k]); } return r[j]; }
  base(u, v) { u = clamp(u, 0, this.M - 1); v = clamp(v, 0, this.K - 1); const j = min(floor(u), this.M - 2), i = min(floor(v), this.K - 2), a = basis(u - j), b = basis(v - i); let x = 0, y = 0, f = 0;
    for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) { const w = b[m] * a[n], c = this.ctrl(i + m - 1, j + n - 1); x += w * c[0]; y += w * c[1]; f += w * c[2]; } return [x, y, -f]; }
  point(u, v) { const p = this.base(u, v); return this.warp ? this.warp(p, u, v) : p; }
  /** Nokta ve birim normal. push: çukurlaştıran işlev (p → derinlik) ve yönü. */
  at(u, v, push = null) { const E = .012, P = (a, b) => { const p = this.point(a, b); if (!push) return p; const d = push.depth(p); return [p[0] + push.dir[0] * d, p[1] + push.dir[1] * d, p[2] + push.dir[2] * d]; }, u0 = clamp(u, E, this.M - 1 - E), v0 = clamp(v, E, this.K - 1 - E), p = P(u, v); let n = cross(sub(P(u0 + E, v0), P(u0 - E, v0)), sub(P(u0, v0 + E), P(u0, v0 - E))); n = unit(n); if (!Number.isFinite(n[0]) || hypot(...n) < .5) n = [0, 1, 0]; return { u, v, p, n }; }

  /** Yüzeyi örer ve bölgelere ayırır. regions sırayla uygulanır: { key, sdf(p, n, u, v), drop, dir, depth(p), wall, open(p), cover, fine }. Kalan yüzey rest'e gider. */
  mesh(S, us, vs, regions, rest) {
    const G = vs.map(v => us.map(u => this.at(u, v))); this.cloud = G.flat(); let T = [];
    for (let i = 1; i < vs.length; i++) for (let j = 1; j < us.length; j++) { const a = G[i - 1][j - 1], b = G[i - 1][j], c = G[i][j], d = G[i][j - 1]; if ((i + j) & 1) T.push([a, b, c], [a, c, d]); else T.push([a, b, d], [b, c, d]); }
    const L = (a, b) => hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    regions.forEach((g, id) => { g.id = id; }); for (const g of regions) { const out = [], ins = [], cuts = [], D = q => q[g.key + g.id] ??= g.sdf(q.p, q.n, q.u, q.v), mid = (a, b, t = .5) => this.at(lerp(a.u, b.u, t), lerp(a.v, b.v, t)), fine = g.fine ?? .014;
      const cut = (a, b) => { let t0 = 0, t1 = 1, d0 = D(a), d1 = D(b), t = .5, q; for (let k = 0; k < 5; k++) { t = clamp(t0 + (t1 - t0) * d0 / (d0 - d1), .001, .999); q = mid(a, b, t); const d = D(q); if (abs(d) < 1e-5) break; if (d < 0 === d0 < 0) { t0 = t; d0 = d; } else { t1 = t; d1 = d; } } return q; };
      const go = (a, b, c, depth) => { const da = D(a), db = D(b), dc = D(c), l = max(L(a, b), L(b, c), L(c, a)), lo = min(da, db, dc), hi = max(da, db, dc);
        if (depth < 5 && l > fine && lo < l * .75 && hi > -l * .75) { if (L(a, b) >= l * .999) { const m = mid(a, b); go(a, m, c, depth + .5); go(m, b, c, depth + .5); } else if (L(b, c) >= l * .999) { const m = mid(b, c); go(a, b, m, depth + .5); go(a, m, c, depth + .5); } else { const m = mid(c, a); go(a, b, m, depth + .5); go(m, b, c, depth + .5); } return; }
        if (hi <= 0) { ins.push([a, b, c]); return; } if (lo >= 0) { out.push([a, b, c]); return; }
        const V = [a, b, c], I = [], O = [], X = []; for (let k = 0; k < 3; k++) { const p = V[k], q = V[(k + 1) % 3], dp = D(p), dq = D(q); (dp < 0 ? I : O).push(p); if (dp < 0 !== dq < 0) { const x = cut(p, q); X.push(x); I.push(x); O.push(x); } }
        const fan = (P, L_) => { for (let k = 2; k < P.length; k++) L_.push([P[0], P[k - 1], P[k]]); }; fan(I, ins); fan(O, out); cuts.push(X); };
      for (const t of T) go(...t, 0); T = out;
      const push = g.depth ? { dir: g.dir, depth: g.depth } : null, inner = q => push ? q[g.key + g.id + 'i'] ??= this.at(q.u, q.v, push) : q;
      if (!g.drop) for (const [a, b, c] of ins) { S.tri(g.key, inner(a), inner(b), inner(c)); if (g.cover) S.tri(g.cover, a, b, c); }
      if (g.wall) for (const [a, b] of cuts) { const A = inner(a), B = inner(b); if (L(a, A) + L(b, B) < 4e-4) continue; const m = [0, 1, 2].map(k => (a.p[k] + b.p[k]) / 2), e = .004; if (g.open?.(m)) continue; const o = [1, -1].map(s => { const t = unit(cross(sub(b.p, a.p), a.n)), q = along(m, t, s * e); return [t.map(v => v * s), g.sdf(q, a.n, a.u, a.v)]; }); const nrm = (o[0][1] < o[1][1] ? o[0] : o[1])[0]; S.quad(g.wall, a.p, b.p, B.p, A.p, nrm); } }
    for (const [a, b, c] of T) S.tri(rest, a, b, c);
  }

  /** İzdüşümdeki (a, b) noktasının yüzeydeki yeri. view: side (f, y), front / rear (x, y), top (x, f), uv: yüzeyin kendi koordinatı. */
  find(view, a, b) { if (view === 'uv') return this.at(a, b); const c = { side: p => [-p[2], p[1]], front: p => [p[0], p[1]], rear: p => [p[0], p[1]], top: p => [p[0], -p[2]] }[view], ok = { side: q => q.n[0] > .25, front: q => q.n[2] < -.12 && q.p[2] < 0, rear: q => q.n[2] > .12 && q.p[2] > 0, top: q => q.n[1] > .2 }[view]; let best = null, bd = 1e9;
    for (const q of this.cloud) { if (!ok(q)) continue; const [x, y] = c(q.p), d = (x - a) ** 2 + (y - b) ** 2; if (d < bd) { bd = d; best = q; } } let { u, v } = best;
    for (let k = 0; k < 7; k++) { const h = 1e-3, [x, y] = c(this.point(u, v)), [xu, yu] = c(this.point(u + h, v)), [xv, yv] = c(this.point(u, v + h)), A = (xu - x) / h, B = (xv - x) / h, C = (yu - y) / h, D = (yv - y) / h, det = A * D - B * C; if (abs(det) < 1e-9) break; const ex = a - x, ey = b - y; u = clamp(u + clamp((D * ex - B * ey) / det, -.4, .4), 0, this.M - 1); v = clamp(v + clamp((A * ey - C * ex) / det, -.4, .4), 0, this.K - 1); }
    return this.at(u, v); }
  /** Yüzeyi izleyen şerit. path: izdüşüm noktaları; half: yarı genişlik (sayı ya da t → sayı); lift: yüzeyden yükseklik. thick verilirse kenarları kapalı, dolgun olur. */
  stroke(S, key, view, path, half, { lift = .0015, thick = 0, closed = false, step = .03, both = true } = {}) {
    const pts = []; const n = path.length; for (let k = 0; k < (closed ? n : n - 1); k++) { const a = path[k], b = path[(k + 1) % n], m = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let i = 0; i < m; i++) pts.push([lerp(a[0], b[0], i / m), lerp(a[1], b[1], i / m)]); } if (!closed) pts.push(path[n - 1]);
    const Q = pts.map(p => this.find(view, ...p)), N = Q.length, wrap = i => closed ? (i + N) % N : clamp(i, 0, N - 1), out = Q.map((q, i) => { const t = unit(sub(Q[wrap(i + 1)].p, Q[wrap(i - 1)].p)), s = unit(cross(t, q.n)), h = typeof half === 'function' ? half(i / (N - 1)) : half, o = along(q.p, q.n, lift); return { a: along(o, s, -h), b: along(o, s, h), n: q.n, s }; });
    for (let i = 0; i < (closed ? N : N - 1); i++) { const p = out[i], q = out[(i + 1) % N], up = (o, k, e) => ({ p: along(o[k], o.n, e), n: o.n }); S.tri(key, up(p, 'a', thick), up(p, 'b', thick), up(q, 'b', thick), both); S.tri(key, up(p, 'a', thick), up(q, 'b', thick), up(q, 'a', thick), both);
      if (thick) for (const [k, sg] of [['a', -1], ['b', 1]]) S.quad(key, p[k], q[k], along(q[k], q.n, thick), along(p[k], p.n, thick), p.s.map(v => v * sg), both); }
    return Q; }
}
export { along, unit, mixv, sub, cross };

/** Kapalı çamurluk içi: ağzın iki dik kenarı ile üst yayı izler, dış kenarı gövde yüzeyine (edge(f, y)) oturur; a = {f, R, arch}. */
export function archLiner(edge, a, y0 = .13, x0 = .56) {
  const R = a.arch + .003, path = [[a.f - R, y0], [a.f - R, (y0 + a.R) / 2]], S = new Shell(); for (let k = 0; k <= 40; k++) { const t = PI * (1 - k / 40); path.push([a.f + R * cos(t), a.R + R * sin(t)]); } path.push([a.f + R, (y0 + a.R) / 2], [a.f + R, y0]);
  const out = path.map(([f, y]) => [edge(f, y) - .0025, y, -f]), inn = path.map(([f, y]) => [x0, y, -f]), mid = [x0, a.R, -a.f];
  for (let i = 1; i < path.length; i++) { const c = [0, a.R - path[i][1], -a.f + path[i][0]]; S.quad('well', inn[i - 1], out[i - 1], out[i], inn[i], c); S.quad('well', mid, inn[i - 1], inn[i], mid, [1, 0, 0]); }
  S.quad('well', mid, inn[0], inn.at(-1), mid, [1, 0, 0]);
  return S.geo('well');
}
