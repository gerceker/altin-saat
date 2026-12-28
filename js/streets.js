/* Yerleşim sokakları: plandaki çevre caddesi, ızgara ve tek tek sokaklardan yol kontrol noktaları. Sahneyi bilmez.
   Izgara çizgileri çevre caddesinde biter; denize, iç alana ve koşut giden ana yola yaklaşan parçalar atılır. */
import { abs, max, min, hypot } from './utils.js';
import { TOWNS, MEND, WX, WZ } from './plan.js';
import { coastDist } from './land.js';

const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Yönü (dx, dy) olan çizgiye neredeyse koşut bir çevre kenarı 6 pikselden yakın mı? */
const hugs = (poly, x, y, dx, dy) => { for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], ex = b[0] - a[0], ey = b[1] - a[1], L = hypot(ex, ey) || 1; if (abs(ex * dx + ey * dy) / L < .86) continue;
  const t = max(0, min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (L * L))); if (hypot(x - a[0] - ex * t, y - a[1] - ey * t) < 6) return true; } return false; };

/** @param mains ana ve bağlantı yolları. @returns [{ town, ctrl: [[x, y, z]], closed, ring }] */
export function townStreets(mains) {
  const q = {}, out = [];
  /** Nokta sokak olabilir mi? (x, y) resim pikseli, (dx, dy) sokağın yönü, keep: koşut ana yoldan uzaklık (m). */
  const free = (t, x, y, dx, dy, keep) => { const X = WX(x), Z = WZ(y); if (coastDist(X, Z) < 30) return false;
    for (const r of mains) { if (r.gap(X, Z) > keep) continue; r.query(X, Z, -1, q); if (q.over > 12) continue; const d = abs(q.lat);
      if (d < keep && abs(q.tx * dx + q.tz * dy) > .72) return false;                          // koşut: ikinci bir yol olmasın
      if (d < 40 && abs(r.py[q.i] - t.h) > 1.6) return false; }                                  // köprü yaklaşımı: yol havada
    return true; };
  const add = (t, pts, closed = false, ring = false) => { const ctrl = []; for (let k = 0; k < pts.length - (closed ? 0 : 1); k++) { const a = pts[k], b = pts[(k + 1) % pts.length], n = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 5));
      for (let e = 0; e < n; e++) ctrl.push([WX(a[0] + (b[0] - a[0]) * e / n), t.h, WZ(a[1] + (b[1] - a[1]) * e / n)]); }
    if (!closed) ctrl.push([WX(pts.at(-1)[0]), t.h, WZ(pts.at(-1)[1])]); out.push({ town: t, ctrl, closed, ring }); };
  /** Bir çoklu çizgiyi sık örnekler, uygun kalan kesintisiz parçaları ekler. */
  const trace = (t, poly, closed, keep, ring) => { const l = []; for (let k = 0; k < poly.length - (closed ? 0 : 1); k++) { const a = poly[k], b = poly[(k + 1) % poly.length], L = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.ceil(L));
      for (let e = 0; e < n; e++) { const x = a[0] + (b[0] - a[0]) * e / n, y = a[1] + (b[1] - a[1]) * e / n; l.push({ p: [x, y], corner: e === 0, ok: free(t, x, y, (b[0] - a[0]) / L, (b[1] - a[1]) / L, keep) }); } }
    if (!closed) l.push({ p: poly.at(-1), corner: true, ok: true });
    if (closed && l.every(s => s.ok)) return add(t, poly, true, ring);
    const from = closed ? l.findIndex(s => !s.ok) : 0; let run = [];
    const flush = () => { if (run.length > 5) add(t, run.filter((s, k) => s.corner || k === 0 || k === run.length - 1).map(s => s.p), false, ring); run = []; };
    for (let k = 0; k <= l.length - (closed ? 0 : 1); k++) { const s = l[(from + k) % l.length]; if (s.ok) run.push(s); else flush(); } flush(); };

  for (const t of TOWNS) {
    if (t.ring) trace(t, t.ring, true, 46, true);
    for (const h of t.holes) trace(t, h, true, 40, true);
    for (const s of t.streets || []) trace(t, s, false, 22, false);
    if (!t.grid) continue;
    const { angle, at, u, v } = t.grid, c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180), within = (x, y) => inside(t.ring, x, y) && !t.holes.some(h => inside(h, x, y));
    for (const [dx, dy, nx, ny, gap] of [[c, s, -s, c, v], [-s, c, c, s, u]]) for (let k = -24; k <= 24; k++) { const ox = at[0] + nx * gap * k, oy = at[1] + ny * gap * k;
      const P = a => [ox + dx * a, oy + dy * a], ok = a => { const [x, y] = P(a); return within(x, y) && !hugs(t.ring, x, y, dx, dy) && !t.holes.some(h => hugs(h, x, y, dx, dy)) && free(t, x, y, dx, dy, 46); };
      /* Uç, çevre yüzünden kesildiyse çizgiyi çevre caddesinin ortasına kadar uzat */
      const reach = (a, step) => { let lo = a; for (let e = 1; e <= 14; e++) { const b = a + step * e * .5; if (!within(...P(b))) { let hi = b; for (let n = 0; n < 8; n++) { const m = (lo + hi) / 2; within(...P(m)) ? lo = m : hi = m; } return lo; } if (!free(t, ...P(b), dx, dy, 14)) break; lo = b; } return a; };
      let start = null, last = 0;
      for (let a = -170; a <= 170; a += .5) { const good = abs(a) < 170 && ok(a); if (good) { start ??= a; last = a; } else if (start !== null) { const a0 = reach(start, -1), a1 = reach(last, 1); if (a1 - a0 > 7) { add(t, [P(a0), P(a1)]); out.at(-1).grid = true; } start = null; } } }
  }
  return mend(tidy(trim(out, mains), mains), mains);
}

/** Izgara sokakları boşta bitmez: iki uç da son kavşağa kadar kırpılır; iki kavşağı olmayan sokak atılır. */
function trim(list, mains) {
  const lines = mains.map(r => ({ r, x: r.px, y: r.py, z: r.pz }));
  for (let pass = 0; pass < 5; pass++) { let changed = false;
    const all = lines.concat(list.map(s => { const c = s.closed ? [...s.ctrl, s.ctrl[0]] : s.ctrl; return { s, x: c.map(p => p[0]), y: c.map(p => p[1]), z: c.map(p => p[2]) }; }));
    list = list.filter(s => { if (!s.grid) return true; const A = s.ctrl[0], B = s.ctrl.at(-1), dx = B[0] - A[0], dz = B[2] - A[2], L = hypot(dx, dz), e = 1.5 / L; let lo = 2, hi = -1;
      for (const o of all) { if (o.s === s || o.r?.gap((A[0] + B[0]) / 2, (A[2] + B[2]) / 2) > L) continue;
        for (let k = 0; k + 1 < o.x.length; k++) { const ex = o.x[k + 1] - o.x[k], ez = o.z[k + 1] - o.z[k], D = dx * ez - dz * ex; if (abs(D) < .3 * L * hypot(ex, ez)) continue;       // neredeyse koşut olan kavşak sayılmaz
          const t = ((o.x[k] - A[0]) * ez - (o.z[k] - A[2]) * ex) / D, u = ((o.x[k] - A[0]) * dz - (o.z[k] - A[2]) * dx) / D; if (t < -e || t > 1 + e || u < -.02 || u > 1.02 || abs(o.y[k] - A[1]) > 2.5) continue;
          const c = max(0, min(1, t)); lo = min(lo, c); hi = max(hi, c); } }
      if ((hi - lo) * L < 40) { changed = true; return false; }
      if (lo * L > 1 || (1 - hi) * L > 1) { changed = true; const P = t => [A[0] + dx * t, A[1], A[2] + dz * t], n = max(1, Math.round((hi - lo) * L / 44)); s.ctrl = Array.from({ length: n + 1 }, (_, k) => P(lo + (hi - lo) * k / n)); }
      return true; });
    if (!changed) break; }
  return list;
}
/** Kıyı ya da köprü yüzünden bölünen sokak parçası son kavşağı geçip boşta bitmez: artan uç kavşakta kesilir. */
function tidy(list, mains) {
  const lines = lineList(list, mains);
  const near = (o, x, z, d) => o.p.some((a, k) => { const b = o.p[k + 1] || a, ex = b[0] - a[0], ez = b[2] - a[2], t = max(0, min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / (ex * ex + ez * ez || 1))); return hypot(x - a[0] - ex * t, z - a[2] - ez * t) < d; });
  const cut = (s, a, b) => crossing(lines, s, a, b);
  for (const { s } of lines) { if (!s || s.closed || s.grid || s.town.kind === 'kasaba') continue;
    for (let end = 0; end < 2; end++) { const p = end ? s.ctrl.slice().reverse() : s.ctrl, [x, , z] = p[0];
      if (lines.some(o => o.s !== s && near(o, x, z, o.main ? 13 : 7))) continue;                     // uç bir yola bağlanıyor
      let k = 0, far = 0, done = false; for (; k + 1 < p.length && far < 90; k++) { const a = p[k], b = p[k + 1], t = cut(s, a, b); far += hypot(b[0] - a[0], b[2] - a[2]); if (t === null) continue;
        const q = [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t], rest = [q, ...p.slice(k + 1)]; if (rest.length > 1) { s.ctrl.splice(0, s.ctrl.length, ...(end ? rest.reverse() : rest)); } done = true; break; }
      if (!done && k + 1 >= p.length) s.dead = true; } }                                      // baştan sona hiçbir yolu kesmeden boşta biten parça: çıkmaz sokak
  /* çıkmaz parçalar ve kesildikten sonra geriye bir şey kalmayanlar atılır */
  for (const s of list) if (!s.closed && s.ctrl.reduce((t, p, k) => k ? t + hypot(p[0] - s.ctrl[k - 1][0], p[2] - s.ctrl[k - 1][2]) : 0, 0) <= 20) s.dead = true;
  const gone = lines.filter(o => o.s?.dead);
  /* yalnız atılan parçaya bağlanan uç boşta kalmasın: aynı doğrultuda ilk yola kadar uzatılır */
  for (const { s } of lines) { if (!s || s.dead || s.closed) continue;
    for (const end of [0, 1]) { const n = s.ctrl.length, a = s.ctrl[end ? n - 1 : 0], b = s.ctrl[end ? n - 2 : 1], [x, , z] = a;
      if (!gone.some(o => near(o, x, z, 7)) || lines.some(o => o.s !== s && !o.s?.dead && near(o, x, z, o.main ? 13 : 7))) continue;
      const L = hypot(x - b[0], z - b[2]) || 1, far = [x + (x - b[0]) / L * 160, a[1], z + (z - b[2]) / L * 160], t = cut(s, a, far); if (t === null) continue;
      const m = max(1, Math.round(160 * t / 44)), more = Array.from({ length: m }, (_, k) => [x + (far[0] - x) * t * (k + 1) / m, a[1], z + (far[2] - z) * t * (k + 1) / m]);
      end ? s.ctrl.push(...more) : s.ctrl.unshift(...more.reverse()); } }
  return list.filter(s => !s.dead);
}
const lineList = (list, mains) => [...mains.map(r => ({ main: true, p: Array.from(r.px, (x, i) => [x, r.py[i], r.pz[i]]) })), ...list.map(s => ({ s, p: s.closed ? [...s.ctrl, s.ctrl[0]] : s.ctrl }))];
/** a–b parçasının s dışındaki bir yolu kestiği ilk yer (a'dan b'ye oran), yoksa null. */
function crossing(lines, s, a, b) {
  let best = null; const dx = b[0] - a[0], dz = b[2] - a[2];
  for (const o of lines) { if (o.s === s || o.s?.dead) continue; for (let k = 0; k + 1 < o.p.length; k++) { const c = o.p[k], d = o.p[k + 1], ex = d[0] - c[0], ez = d[2] - c[2], D = dx * ez - dz * ex; if (abs(D) < .3 * hypot(dx, dz) * hypot(ex, ez) || abs(c[1] - a[1]) > 2.5) continue;
    const t = ((c[0] - a[0]) * ez - (c[2] - a[2]) * ex) / D, u = ((c[0] - a[0]) * dz - (c[2] - a[2]) * dx) / D; if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (best === null || t < best)) best = t; } }
  return best;
}
/** plan.js MEND: boşta kalan uçlar birbirine bağlanır ya da ilk yola kadar uzatılır. */
function mend(list, mains) {
  const span = (a, b) => hypot(b[0] - a[0], b[2] - a[2]), dir = (a, b) => { const l = span(a, b) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
  /** Resim noktasındaki uç: parça ve ucun hangisi olduğu. */
  const find = p => { for (const s of list) if (!s.closed) for (const end of [0, 1]) { const e = s.ctrl[end ? s.ctrl.length - 1 : 0]; if (hypot(e[0] - WX(p[0]), e[2] - WZ(p[1])) < 18) return { s, end }; } return null; };
  /** İki nokta dizisi arasındaki köşe 45°'yi aşıyorsa 11 m yarıçapla yuvarlanır. */
  const fillet = (head, tail) => { const p = head.at(-1), rest = tail.slice(), R = 11; if (head.length < 2 || !rest.length) return [...head, ...rest];
    const u = dir(head.at(-2), p), v = dir(p, rest[0]); if (u[0] * v[0] + u[1] * v[1] > .7) return [...head, ...rest];
    const h = head.slice(0, -1); while (h.length > 1 && span(h.at(-1), p) < R * 1.6) h.pop(); while (rest.length > 1 && span(p, rest[0]) < R * 1.6) rest.shift();
    const at = (a, b) => [p[0] + u[0] * a + v[0] * b, p[1], p[2] + u[1] * a + v[1] * b];
    return [...h, at(-R, 0), at(-R * .29, R * .29), at(0, R), ...rest]; };
  for (const { a, b, via, split } of MEND.join) {
    const A = find(a), B = find(b); if (!A || !B) continue;
    const ca = A.end ? A.s.ctrl.slice() : A.s.ctrl.slice().reverse(), cb = B.s === A.s ? ca : B.end ? B.s.ctrl.slice().reverse() : B.s.ctrl.slice(), pa = ca.at(-1), pb = cb[0], y = pa[1];
    let mid;
    if (via) mid = via.map(([x, z]) => [WX(x), y, WZ(z)]);
    else { const ta = dir(ca.at(-2), pa), tb = dir(cb[1], pb), L = span(pa, pb), D = ta[1] * tb[0] - ta[0] * tb[1]; let h = L * .35, g = L * .35;
      if (abs(D) > .35) { const dx = pb[0] - pa[0], dz = pb[2] - pa[2], t = (dz * tb[0] - dx * tb[1]) / D, v = (ta[0] * dz - ta[1] * dx) / D; if (t > 0 && v > 0) { h = t * .55; g = v * .55; } }   // doğrultular ileride kesişiyor: köşe kavisi
      const P = [pa, [pa[0] + ta[0] * h, y, pa[2] + ta[1] * h], [pb[0] + tb[0] * g, y, pb[2] + tb[1] * g], pb], n = max(3, Math.round(L / 22));
      mid = Array.from({ length: n - 1 }, (_, k) => { const t = (k + 1) / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1, 2].map(c => w.reduce((sum, f, i) => sum + f * P[i][c], 0)); }); }
    if (A.s === B.s) { A.s.ctrl = [...ca, ...mid]; A.s.closed = true; continue; }
    const all = via ? fillet(fillet(ca, mid), cb) : [...ca, ...mid, ...cb];
    if (split) { const k = all.findIndex(q => hypot(q[0] - WX(split[0]), q[2] - WZ(split[1])) < 1); if (k > 0) { A.s.ctrl = all.slice(0, k + 1); B.s.ctrl = all.slice(k); A.s.grid = B.s.grid = false; continue; } }
    A.s.ctrl = all; A.s.grid = false; list = list.filter(s => s !== B.s);
  }
  for (const p of MEND.reach) {
    const E = find(p); if (!E) continue; const c = E.s.ctrl, n = c.length, a = c[E.end ? n - 1 : 0], u = dir(c[E.end ? n - 2 : 1], a), far = [a[0] + u[0] * 170, a[1], a[2] + u[1] * 170], t = crossing(lineList(list, mains), E.s, a, far); if (t === null) continue;
    const m = max(1, Math.round(170 * t / 44)), more = Array.from({ length: m }, (_, k) => [a[0] + u[0] * 170 * t * (k + 1) / m, a[1], a[2] + u[1] * 170 * t * (k + 1) / m]);
    E.end ? c.push(...more) : c.unshift(...more.reverse());
  }
  return list;
}
/** Sokağın şehir kesiti: 10 m asfalt, iki yanda 3,2 m kaldırım. */
export const STREET = { style: 'city', color: '#4a4f57', hw: 5, narrow: 5, margin: 3.2, blurXZ: 12, blurY: 0, bank: [0, 0], curb: .13, lane: 1.75, lampEvery: 42 };
/** Kasaba sokağı: dar, parke taşı, kaldırımsız. */
export const LANE = { ...STREET, hw: 3.6, narrow: 3.6, margin: 1.8, curb: 0, village: true, color: '#7a7268' };
