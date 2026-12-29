/* Toprak eteği: her sert yüzeyin dış kenarından arazinin içine inen şerit. Arazi kenarın ne kadar altında kalırsa kalsın boşluk görünmez.
   Rengi ve dokusu arazininkidir; son sütun her zaman arazinin altına gömülür. */
import * as THREE from 'three';
import { roads, decks } from './network.js';
import { hardEdge, vergeDrop } from './edges.js';
import { curbed } from './sidewalks.js';
import { inTown } from './land.js';
import { smooth } from './utils.js';
import { TOWNS } from './plan.js';
import { landAt, groundColor } from './terrain.js';
import { chunked } from './chunks.js';

const OUT = [0, .45, 1, 2.2, 5], CELL = 340;                             // kenardan dışarı sütunlar (m)

export function buildVerges(mat) {
  const cells = new Map(), col = new THREE.Color(), e = {}, f = {}, p = {}, q = {};
  const cell = (x, z) => { const k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { p: [], c: [], u: [], g: [], i: [] }); return c; };
  /** Zemin köşesi; gravel: kenar dibindeki çakıl payı. */
  const vertex = (c, v, gravel) => { const [x, y, z] = v, t = inTown(x, z), kind = t && TOWNS[t - 1].kind;
    groundColor(col, Math.max(y, 5), .1, x, z, 9, undefined, 1e4); c.p.push(x, y, z); c.c.push(col.r, col.g, col.b); c.u.push(x / 9, z / 9);
    c.g.push(gravel && (!t || kind === 'kasaba') ? gravel : t ? -(kind === 'kasaba' || kind === 'sahil' ? .3 : 1) : 0); return c.p.length / 3 - 1; };
  /** (x, z) başka bir yolun sert yüzeyine giriyorsa o yüzeyin yüksekliği. */
  const other = (T, i, x, z, y, margin = .25) => { let low = null; for (const [b, j] of T.near[i] || []) { b.query(x, z, j, q); if (q.over || Math.abs(q.y - y) > 2.5) continue; const sd = q.lat > 0 ? 1 : -1, edge = hardEdge(b, q.i, sd, f) ? f.lat : b.paved[q.i] + (sd > 0 ? b.padR : b.padL)[q.i];
      if (Math.abs(q.lat) < edge + margin) low = low === null ? q.y : Math.min(low, q.y); } return low; };
  /** İki kesit arasını örer. */
  const add = (sd, a, b) => { const c = cell(a[1][0], a[1][2]), ia = a.map((v, k) => vertex(c, v, k < 2 ? .5 : 0)), ib = b.map((v, k) => vertex(c, v, k < 2 ? .5 : 0));
    for (let k = 0; k + 1 < a.length; k++) sd > 0 ? c.i.push(ia[k], ia[k + 1], ib[k], ia[k + 1], ib[k + 1], ib[k]) : c.i.push(ia[k], ib[k], ia[k + 1], ia[k + 1], ib[k], ib[k + 1]); };
  for (const T of roads) for (const sd of [-1, 1]) {
    /* Her örnekte kesit: sütunlar [x, y, z]; blocked: kenar başka yolun üstünde; need: arazi kenarın altında */
    const cuts = Array.from({ length: T.N }, (_, i) => {
      if (!hardEdge(T, i, sd, e)) return null;
      const lat = e.lat, top = e.top, kerb = curbed(T, i), inner = kerb ? lat - .08 : Math.min(lat - .08, T.paved[i] + (sd > 0 ? T.padR : T.padL)[i] - .15);
      T.world(i, sd * lat, 0, p); const edge = p.y + top, v = [], cut = { v, edge, blocked: false, need: false };
      T.world(i, sd * inner, top - .02, p); v.push([p.x, p.y, p.z]);
      for (let c = 0; c < OUT.length; c++) { T.world(i, sd * (lat + OUT[c]), 0, p); let y = edge - vergeDrop(OUT[c]); const ground = landAt(p.x, p.z);
        if (c < 2 && ground < y - .03) cut.need = true;
        if (c === OUT.length - 1) y = Math.min(y, ground - .15);
        const low = other(T, i, p.x, p.z, edge); if (low !== null) { y = Math.min(y, low - .06); if (c === 0) cut.blocked = true; }
        v.push([p.x, y, p.z]); }
      return cut; });
    const last = T.closed ? T.N : T.N - 1, ok = n => { const a = cuts[T.at(n)], b = cuts[T.at(n + 1)]; return a && b && !a.blocked && !b.blocked && (a.need || b.need); };
    /** n'den m örnek boyunca kesit, uçlar arasındaki doğrudan 2 cm'den az sapıyor mu? */
    const straight = (n, m) => { if (n + m > last) return false; for (let k = 0; k < m; k++) if (!ok(n + k)) return false; const a = cuts[T.at(n)].v, b = cuts[T.at(n + m)].v;
      for (let k = 1; k < m; k++) { const v = cuts[T.at(n + k)].v, t = k / m; for (let c = 0; c < v.length - 1; c++) for (let d = 0; d < 3; d++) if (Math.abs(a[c][d] + (b[c][d] - a[c][d]) * t - v[c][d]) > .02) return false; } return true; };
    /* Bir ucu başka yolun üstünde kalan dilim: etek o yolun kenarına kadar uzar, yoksa köşede kaldırımın arkası açık kalır */
    for (let n = 0; n < last; n++) { const a = cuts[T.at(n)], b = cuts[T.at(n + 1)]; if (!a || !b || a.blocked === b.blocked || !(a.need || b.need)) continue;
      const [open, shut] = a.blocked ? [b, a] : [a, b], i = T.at(n), mix = (c, t) => open.v[c].map((v, d) => v + (shut.v[c][d] - v) * t);
      let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const t = (lo + hi) / 2, m = mix(1, t); if (other(T, i, m[0], m[2], open.edge, 0) === null) lo = t; else hi = t; }
      if (lo < .04) continue; const edge = open.edge + (shut.edge - open.edge) * lo;
      const end = open.v.map((_, c) => { const m = mix(c, lo); if (!c) return m; let y = edge - vergeDrop(OUT[c - 1]); if (c === open.v.length - 1) y = Math.min(y, landAt(m[0], m[2]) - .15);
        const low = other(T, i, m[0], m[2], edge, 0); if (low !== null) y = Math.min(y, low - .06); return [m[0], y, m[2]]; });
      a.blocked ? add(sd, end, open.v) : add(sd, open.v, end); }
    for (let n = 0; n < last;) {
      if (!ok(n)) { n++; continue; }
      let m = 1; while (m < 8 && straight(n, m + 1)) m++;
      add(sd, cuts[T.at(n)].v, cuts[T.at(n + m)].v);
      n += m; }
    /* Kaldırımın bittiği uçta döşemenin altı da kapanır */
    for (let i = 0; i < T.N; i++) { if (!curbed(T, i) || curbed(T, T.at(i - 1)) && curbed(T, T.at(i + 1)) && i > 0 && i < T.N - 1) continue;
      const off = (sd > 0 ? T.offR : T.offL)[i], from = T.style === 'city' ? T.paved[i] : off, to = off + (T.style === 'city' ? .4 : 3.4);
      for (let k = 0; k < 4; k++) { const pts = [k, k + 1].map(n => { T.world(i, sd * (from + (to - from) * n / 4), 0, p); return [[p.x, p.y - .01, p.z], [p.x, Math.min(p.y - .03, landAt(p.x, p.z) - .05), p.z]]; });
        const c = cell(pts[0][0][0], pts[0][0][2]), [a0, a1] = pts[0].map(v => vertex(c, v, 1)), [b0, b1] = pts[1].map(v => vertex(c, v, 1));
        c.i.push(a0, a1, b0, b0, a1, b1, a0, b0, a1, b0, b1, a1); } }
  }
  /* Katlı kavşağın kolları: duvarın henüz yükselmediği yerde asfalt kenarı araziye aynı etekle bağlanır; duvar yükseldikçe etek toprağa gömülür */
  for (const D of decks) for (const sd of [-1, 1]) {
    const cuts = Array.from({ length: D.N }, (_, i) => {
      const sink = 1.7 * smooth(.15, 1, D.rise[i]); if (D.rise[i] >= 1) return null;
      const lat = sd * D.hw, edge = D.py[i] + D.bank[i] * lat, at = (l, y) => [D.px[i] - D.tz[i] * l, y, D.pz[i] + D.tx[i] * l];
      /** (x, z) yerdeki bir yolun sert yüzeyine giriyorsa o yüzeyin yüksekliği. */
      const under = (x, z) => { let low = null; for (const r of roads) { if (r.gap(x, z) > 30) continue; r.query(x, z, -1, q); if (q.over || Math.abs(q.y - edge) > 2.5) continue; const s = q.lat > 0 ? 1 : -1, w = hardEdge(r, q.i, s, f) ? f.lat : r.paved[q.i] + (s > 0 ? r.padR : r.padL)[q.i]; if (Math.abs(q.lat) < w + .25) low = low === null ? q.y : Math.min(low, q.y); } return low; };
      const cut = { v: [at(lat - sd * .12, edge - .03 - sink)], blocked: false, need: false };
      for (let c = 0; c < OUT.length; c++) { const p = at(lat + sd * OUT[c], edge - vergeDrop(OUT[c]) - sink), ground = landAt(p[0], p[2]);
        if (c < 2 && ground < p[1] - .03) cut.need = true;
        if (c === OUT.length - 1) p[1] = Math.min(p[1], ground - .15);
        const low = under(p[0], p[2]); if (low !== null) { p[1] = Math.min(p[1], low - .06); if (c === 0) cut.blocked = true; }
        cut.v.push(p); }
      return cut; });
    /** Eteğin açıkta kalan alnı kapanır. */
    const cap = cut => { for (let k = 1; k + 1 < cut.v.length; k++) { const top = [cut.v[k], cut.v[k + 1]], c = cell(top[0][0], top[0][2]), [a0, b0] = top.map(p => vertex(c, p, 0)), [a1, b1] = top.map(p => vertex(c, [p[0], Math.min(p[1], landAt(p[0], p[2]) - .1), p[2]], 0)); c.i.push(a0, a1, b0, b0, a1, b1, a0, b0, a1, b0, b1, a1); } };
    const ok = n => { const a = cuts[n], b = cuts[n + 1]; return !!(a && b && !a.blocked && !b.blocked && (a.need || b.need)); };
    for (let n = 0; n + 1 < D.N; n++) { if (!ok(n)) continue; add(sd, cuts[n].v, cuts[n + 1].v); if (n === 0 || !ok(n - 1)) cap(cuts[n]); if (n + 2 >= D.N || !ok(n + 1)) cap(cuts[n + 1]); }
  }
  for (const c of cells.values()) { if (!c.i.length) continue; const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', c.p, 3], ['color', c.c, 3], ['uv', c.u, 2], ['aGravel', c.g, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    g.setIndex(c.i); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'yol'; m.userData.etek = 1; chunked(m, { far: 900 }); }
}
