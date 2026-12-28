/* Birleştirici: çok sayıda duvar, kutu, boru ve hazır geometriyi malzeme ve bölge başına tek ağda toplar. Bina, istasyon ve liman gibi tekrar etmeyen yapılar bununla çizilir. */
import * as THREE from 'three';
import { PI, sin, cos, floor } from './utils.js';
import { DETAIL_LAYER } from './reflections.js';
import { chunked } from './chunks.js';

export const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const v = [0, 1, 2, 3].map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix3(), NONE = [0, 0, 0, 0];
export class Batch {
  constructor(cell = 340) { this.cell = cell; this.sets = new Map(); this.m = new THREE.Matrix4(); }
  /** Yerel eksenleri dünyaya taşır: yerel +z = yaw yönünün arkası. */
  at(x, y, z, yaw = 0) { this.m.makeRotationY(yaw).setPosition(x, y, z); return this; }
  bucket(key, x, z) { const k = `${key}|${floor(x / this.cell)}|${floor(z / this.cell)}`; let o = this.sets.get(k); if (!o) this.sets.set(k, o = { key, p: [], n: [], u: [], c: [], f: [], g: [], i: [] }); return o; }
  /** c: tek renk ya da köşe başına dört renk. p: saat yönünün tersine dört köşe; f, g: gölgelendiriciye giden ek dörtlüler. */
  quad(key, p, uv, c, f = NONE, g = NONE) { p.forEach((q, k) => v[k].set(q[0], q[1], q[2]).applyMatrix4(this.m)); n.crossVectors(a.subVectors(v[1], v[0]), b.subVectors(v[2], v[0])); if (n.lengthSq() < 1e-12) n.crossVectors(a.subVectors(v[2], v[0]), b.subVectors(v[3], v[0])); n.normalize(); const o = this.bucket(key, v[0].x, v[0].z), k = o.p.length / 3;
    for (let e = 0; e < 4; e++) { o.p.push(v[e].x, v[e].y, v[e].z); o.n.push(n.x, n.y, n.z); o.u.push(uv[e][0], uv[e][1]); const t = c[0].length ? c[e] : c; o.c.push(t[0], t[1], t[2]); o.f.push(...f); o.g.push(...g); } o.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  /** Merkezi (x, y, z) olan kutu; uv metre cinsinden. skip: çizilmeyen yüzler (x X y Y z Z; küçük harf artı yön). */
  box(key, x, y, z, w, h, d, c, skip = '') { const X = w / 2, Y = h / 2, Z = d / 2, f = (s, A, B, C, D, U, V) => skip.includes(s) || this.quad(key, [A, B, C, D].map(o => [x + o[0], y + o[1], z + o[2]]), [[0, 0], [U, 0], [U, V], [0, V]], c);
    f('z', [-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z], w, h); f('Z', [X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], w, h); f('x', [X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z], d, h); f('X', [-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z], d, h); f('y', [-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z], w, d); f('Y', [-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z], w, d); }
  /** Hazır geometri (yerel konumda). */
  geo(key, g, c = [1, 1, 1]) { const o = g.index ? g.toNonIndexed() : g, P = o.attributes.position, N = o.attributes.normal, U = o.attributes.uv, first = a.fromBufferAttribute(P, 0).applyMatrix4(this.m), s = this.bucket(key, first.x, first.z), k = s.p.length / 3; for (let e = 0; e < P.count; e++) { a.fromBufferAttribute(P, e).applyMatrix4(this.m); b.fromBufferAttribute(N, e).transformDirection(this.m); s.p.push(a.x, a.y, a.z); s.n.push(b.x, b.y, b.z); s.u.push(U ? U.getX(e) : 0, U ? U.getY(e) : 0); s.c.push(...c); s.f.push(0, 0, 0, 0); s.g.push(0, 0, 0, 0); s.i.push(k + e); } }
  /** İndekssiz küçük geometriyi (yaprak, meyve) kopyalamadan ekler; T: yerel dönüşüm. */
  put(key, g, T, c, f = NONE) { const P = g.attributes.position.array, N = g.attributes.normal.array, M = M2.multiplyMatrices(this.m, T), R = M3.getNormalMatrix(M), o = this.bucket(key, M.elements[12], M.elements[14]), k = o.p.length / 3;
    for (let e = 0; e < P.length; e += 3) { a.set(P[e], P[e + 1], P[e + 2]).applyMatrix4(M); b.set(N[e], N[e + 1], N[e + 2]).applyMatrix3(R).normalize(); o.p.push(a.x, a.y, a.z); o.n.push(b.x, b.y, b.z); o.u.push(0, 0); o.c.push(c[0], c[1], c[2]); o.f.push(f[0], f[1], f[2], f[3]); o.g.push(0, 0, 0, 0); o.i.push(k + e / 3); } }
  cyl(key, x, y, z, r0, r1, h, c, seg = 14) { this.geo(key, new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y + h / 2, z), c); }
  /** Eğik boru: A'dan B'ye. */
  tube(key, A, B, r, c, seg = 6) { const p = new THREE.Vector3(...A), q = new THREE.Vector3(...B), d = q.clone().sub(p), L = d.length(), m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)); this.geo(key, new THREE.CylinderGeometry(r, r, L, seg).applyMatrix4(m), c); }
  /** @param specs { anahtar: { mat, far, cast, detail } } */
  flush(specs) { for (const o of this.sets.values()) { const s = specs[o.key], g = new THREE.BufferGeometry(), f = (k, l, e) => g.setAttribute(k, new THREE.Float32BufferAttribute(l, e)); f('position', o.p, 3); f('normal', o.n, 3); f('uv', o.u, 2); f('color', o.c, 3); if (s.extra) { f('aF', o.f, 4); f('aG', o.g, 4); } g.setIndex(o.i);
      const m = new THREE.Mesh(g, s.mat); m.name = o.key; m.castShadow = s.cast !== false; m.receiveShadow = true; if (s.detail) m.layers.set(DETAIL_LAYER); s.each?.(m); chunked(m, { far: s.far || 2200 }); } this.sets.clear(); }
}
/** Yuvarlatılmış dikdörtgenin çevresi, yukarıdan bakınca saat yönünün tersine: [x, z]. */
export function roundRect(x0, z0, x1, z1, r, seg = 6) { const l = []; for (const [cx, cz, s] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]) for (let k = 0; k <= seg; k++) { const t = (s + k / seg) * PI / 2; l.push([cx + cos(t) * r, cz + sin(t) * r]); } return l; }
