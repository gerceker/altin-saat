/* El yapımı binaların parçaları: cephe düzlemi, boşluklu duvar, pencere, balkon, cumba, bitki ve malzemeler.
   Her şey "cephe koordinatı" ile çizilir: u sağa (dışarıdan bakınca), v yukarı, o duvardan dışarı. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, floor } from './utils.js';
import { Batch, rgb, mul } from './batch.js';
import { detailTex } from './textures.js';
import { keepDry } from './scene.js';

/* --- Birleştirici: çizim anahtarlarını az sayıda malzemeye indirir --- */
/* anahtar: [pürüzlülük, metallik, ışıma, desen (1 leke, 2 parke)]; FINE: yalnız yakında çizilenler */
const KINDS = { trim: [.8, 0, 0, 1], frame: [.42, 0, 0, 0], rail: [.5, .55, 0, 0], iron: [.5, .55, 0, 0], cloth: [.86, 0, 0, 0], leaf: [.8, 0, 0, 0], lamp: [.4, 0, 1, 0], paver: [.9, 0, 0, 2] }, FINE = new Set(['iron', 'cloth', 'leaf']);
const UNIT = new Map(), M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
/** Yarıçapı ve boyu 1 olan silindir; ratio: üst / alt yarıçap. Her çizimde yeniden kurulmaz. */
function cylinder(seg, ratio) { const k = seg + '|' + ratio.toFixed(2); let g = UNIT.get(k); if (!g) UNIT.set(k, g = new THREE.CylinderGeometry(ratio, 1, 1, seg).toNonIndexed()); return g; }
/* Köşe verisi hazır tamponlara yazılır: dizilere tek tek eklemek ve çöp toplama, yakın binaları kurarken takılma yapıyordu.
   pooled: tamponlar bir sonraki parçada yeniden kullanılır (ağlar kopyalarını alır). */
const PARTS = [['p', 3], ['n', 3], ['u', 2], ['c', 3], ['f', 4], ['g', 4]], POOL = new Map(), ZERO = [0, 0, 0, 0], W = new Float64Array(12), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix3();
const blankSet = (key, cap) => { const o = { key, nv: 0, ni: 0, cap, i: new Uint32Array(cap * 2) }; for (const [k, s] of PARTS) o[k] = new Float32Array(cap * s); return o; };
function room(o, verts, inds) {
  if (o.nv + verts > o.cap) { const cap = max(o.cap * 2, o.nv + verts); for (const [k, s] of PARTS) { const a = new Float32Array(cap * s); a.set(o[k]); o[k] = a; } o.cap = cap; }
  if (o.ni + inds > o.i.length) { const a = new Uint32Array(max(o.i.length * 2, o.ni + inds)); a.set(o.i); o.i = a; }
}
function vertex(o, x, y, z, nx, ny, nz, s, t, c, f, g) {
  const v = o.nv++, a = v * 3, b = v * 4;
  o.p[a] = x; o.p[a + 1] = y; o.p[a + 2] = z; o.n[a] = nx; o.n[a + 1] = ny; o.n[a + 2] = nz; o.u[v * 2] = s; o.u[v * 2 + 1] = t; o.c[a] = c[0]; o.c[a + 1] = c[1]; o.c[a + 2] = c[2];
  o.f[b] = f[0]; o.f[b + 1] = f[1]; o.f[b + 2] = f[2]; o.f[b + 3] = f[3]; o.g[b] = g[0]; o.g[b + 1] = g[1]; o.g[b + 2] = g[2]; o.g[b + 3] = g[3];
}
export class HouseBatch extends Batch {
  constructor(cell, pooled = false) { super(cell); this.fine = false; this.key = null; this.pooled = pooled; }
  /* key sabitlenmişse (bir bina tek öbekte kalsın) konuma bakılmaz */
  bucket(name, x, z) {
    const k = this.key === null ? `${name}|${floor(x / this.cell)}|${floor(z / this.cell)}` : `${name}|${this.key}`; let o = this.sets.get(k);
    if (!o) { if (this.pooled) { o = POOL.get(name); if (!o) POOL.set(name, o = blankSet(name, 16384)); o.nv = o.ni = 0; } else o = blankSet(name, 256); this.sets.set(k, o); }
    return o;
  }
  name(key) { return this.fine || FINE.has(key) ? 'fine' : 'solid'; }
  quad(key, p, uv, c, f = ZERO, g = ZERO) {
    const k = KINDS[key]; if (k) { key = this.name(key); f = k; }
    const e = this.m.elements;
    for (let i = 0; i < 4; i++) { const q = p[i], x = q[0], y = q[1], z = q[2]; W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    let nx, ny, nz, l = 0;
    for (let i = 1; i < 3 && l < 1e-6; i++) { const ax = W[i * 3] - W[0], ay = W[i * 3 + 1] - W[1], az = W[i * 3 + 2] - W[2], bx = W[i * 3 + 3] - W[0], by = W[i * 3 + 4] - W[1], bz = W[i * 3 + 5] - W[2]; nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx; l = Math.sqrt(nx * nx + ny * ny + nz * nz); }
    l = l || 1; nx /= l; ny /= l; nz /= l;
    const o = this.bucket(key, W[0], W[2]); room(o, 4, 6); const first = o.nv;
    for (let i = 0; i < 4; i++) vertex(o, W[i * 3], W[i * 3 + 1], W[i * 3 + 2], nx, ny, nz, uv[i][0], uv[i][1], c, f, g);
    const I = o.i, n = o.ni; I[n] = first; I[n + 1] = first + 1; I[n + 2] = first + 2; I[n + 3] = first; I[n + 4] = first + 2; I[n + 5] = first + 3; o.ni += 6;
  }
  put(key, g, T, c) {
    const k = KINDS[key], f = k || ZERO; if (k) key = this.name(key);
    const e = M2.multiplyMatrices(this.m, T).elements, r = M3.getNormalMatrix(M2).elements, P = g.attributes.position.array, N = g.attributes.normal.array, count = P.length / 3, o = this.bucket(key, e[12], e[14]); room(o, count, count);
    for (let a = 0; a < P.length; a += 3) {
      const x = P[a], y = P[a + 1], z = P[a + 2], u = N[a], v = N[a + 1], w = N[a + 2], nx = r[0] * u + r[3] * v + r[6] * w, ny = r[1] * u + r[4] * v + r[7] * w, nz = r[2] * u + r[5] * v + r[8] * w, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      o.i[o.ni++] = o.nv; vertex(o, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], nx / l, ny / l, nz / l, 0, 0, c, f, ZERO);
    }
  }
  geo(key, g, c = [1, 1, 1]) { this.put(key, g.index ? g.toNonIndexed() : g, M4.identity(), c); }
  cyl(key, x, y, z, r0, r1, h, c, seg = 14) { this.put(key, cylinder(seg, r1 / r0), M4.compose(V1.set(x, y + h / 2, z), QT.identity(), V2.set(r0, h, r0)), c); }
  tube(key, A, B, r, c, seg = 6) { V1.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const L = V1.length(); QT.setFromUnitVectors(UP, V1.divideScalar(L || 1)); this.put(key, cylinder(seg, 1), M4.compose(V1.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), QT, V2.set(r, L, r)), c); }
}

/** Birleştiricinin bir öbeğinden ağ geometrisi: yalnız o malzemenin okuduğu veriler, sıkıştırılmış. */
export function geometry(o) {
  const g = new THREE.BufferGeometry(), v = o.nv, n3 = v * 3, set = (name, a, size, normalized) => g.setAttribute(name, new THREE.BufferAttribute(a, size, normalized));
  set('position', o.p.slice(0, n3), 3);
  const N = new Int16Array(n3); for (let i = 0; i < n3; i++) N[i] = o.n[i] * 32767; set('normal', N, 3, true);
  set('uv', o.u.slice(0, v * 2), 2);
  const C = new Uint16Array(n3); for (let i = 0; i < n3; i++) { const x = o.c[i]; C[i] = x < 1 ? x * 65535 : 65535; } set('color', C, 3, true);
  if (o.key === 'glass' || o.key === 'sign') set('aF', o.f.slice(0, v * 4), 4);
  if (o.key === 'glass') set('aG', o.g.slice(0, v * 4), 4);
  if (o.key === 'solid' || o.key === 'fine') { const a = new Uint8Array(v * 4), f = o.f; for (let i = 0; i < a.length; i += 4) { a[i] = f[i] * 255; a[i + 1] = f[i + 1] * 255; a[i + 2] = f[i + 2] * 255; a[i + 3] = f[i + 3] * 127.5; } set('aF', a, 4, true); }        // desen numarası yarıya ölçekli
  const I = v < 65536 ? new Uint16Array(o.ni) : new Uint32Array(o.ni); I.set(o.i.subarray(0, o.ni)); g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}

export function face(B, ox, oz, tx, tz) {
  const nx = -tz, nz = tx;
  const F = {
    B,
    p: (u, v, o = 0) => [ox + tx * u + nx * o, v, oz + tz * u + nz * o],
    shift: o => face(B, ox + nx * o, oz + nz * o, tx, tz),
    /** u noktasından dışarı uzanan yan yüz: -1 sola bakar, +1 sağa bakar (derinlik d). */
    flank: (u, side, d) => side < 0 ? face(B, ox + tx * u, oz + tz * u, nx, nz) : face(B, ox + tx * u + nx * d, oz + tz * u + nz * d, -nx, -nz),
    quad(key, a, b, c, d, col, uv, f, g) { B.quad(key, [F.p(...a), F.p(...b), F.p(...c), F.p(...d)], uv || [[a[0], a[1]], [b[0], b[1]], [c[0], c[1]], [d[0], d[1]]], col, f, g); },
    rect(key, u0, v0, u1, v1, o, col, uv, f, g) { F.quad(key, [u0, v0, o], [u1, v0, o], [u1, v1, o], [u0, v1, o], col, uv, f, g); },
    /** skip: çizilmeyen yüzler (f ön, b arka, l sol, r sağ, t üst, d alt). */
    box(key, u0, u1, v0, v1, o0, o1, col, skip = 'b') {
      if (!skip.includes('f')) F.rect(key, u0, v0, u1, v1, o1, col);
      if (!skip.includes('b')) F.quad(key, [u1, v0, o0], [u0, v0, o0], [u0, v1, o0], [u1, v1, o0], col);
      if (!skip.includes('r')) F.quad(key, [u1, v0, o1], [u1, v0, o0], [u1, v1, o0], [u1, v1, o1], col, [[o1, v0], [o0, v0], [o0, v1], [o1, v1]]);
      if (!skip.includes('l')) F.quad(key, [u0, v0, o0], [u0, v0, o1], [u0, v1, o1], [u0, v1, o0], col, [[o0, v0], [o1, v0], [o1, v1], [o0, v1]]);
      if (!skip.includes('t')) F.quad(key, [u0, v1, o1], [u1, v1, o1], [u1, v1, o0], [u0, v1, o0], col, [[u0, o1], [u1, o1], [u1, o0], [u0, o0]]);
      if (!skip.includes('d')) F.quad(key, [u0, v0, o0], [u1, v0, o0], [u1, v0, o1], [u0, v0, o1], col, [[u0, o0], [u1, o0], [u1, o1], [u0, o1]]);
    },
    /** Boşluğun iç yanakları. */
    reveal(u0, u1, v0, v1, D, col, key = 'wall') {
      F.quad(key, [u0, v0, 0], [u0, v0, -D], [u0, v1, -D], [u0, v1, 0], col, [[0, v0], [D, v0], [D, v1], [0, v1]]);
      F.quad(key, [u1, v0, -D], [u1, v0, 0], [u1, v1, 0], [u1, v1, -D], col, [[0, v0], [D, v0], [D, v1], [0, v1]]);
      F.quad(key, [u0, v1, -D], [u1, v1, -D], [u1, v1, 0], [u0, v1, 0], col, [[u0, v1], [u1, v1], [u1, v1 + D], [u0, v1 + D]]);
      if (v0 > .01) F.quad(key, [u0, v0, 0], [u1, v0, 0], [u1, v0, -D], [u0, v0, -D], col, [[u0, v0], [u1, v0], [u1, v0 + D], [u0, v0 + D]]);
    },
    /** Dikdörtgen boşlukları olan duvar; boşluklar birbirine binmez. */
    wall(u0, u1, v0, v1, holes, col, key = 'wall') {
      const cuts = [...new Set([v0, v1, ...holes.flatMap(h => [h.v0, h.v1]).filter(v => v > v0 && v < v1)])].sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k++) { const a = cuts[k], b = cuts[k + 1], row = holes.filter(h => h.v0 < b - 1e-4 && h.v1 > a + 1e-4 && h.u1 > u0 && h.u0 < u1).sort((p, q) => p.u0 - q.u0); let u = u0;
        for (const h of row) { if (h.u0 > u + 1e-4) F.rect(key, u, a, h.u0, b, 0, col); u = max(u, h.u1); } if (u1 > u + 1e-4) F.rect(key, u, a, u1, b, 0, col); }
    },
  };
  return F;
}

/** Camın arkası: oda, perde, dükkânda raflar. kind: 0 pencere, 1 balkon kapısı, 2 vitrin. */
export function pane(F, u0, v0, u1, v1, o, kind, seed, sill, depth = kind === 2 ? 4.2 : 3.6, inside = 0, offset = 0) {
  const w = u1 - u0, h = v1 - v0;
  F.rect('glass', u0, v0, u1, v1, o, [1, 1, 1], [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], [w, h, Math.floor(seed * 37) % 3581, kind], [sill, depth, inside, offset]);
}

/** Pencere ya da balkon kapısı: yanak, cam, doğrama, denizlik, söve, panjur, ahşap kepenk. */
export function window_(F, u0, v0, u1, v1, s, r) {
  const D = s.D ?? .2, w = u1 - u0, h = v1 - v0, t = .065, c = s.frame, o0 = -D, o1 = -D + .055, seed = r() * 97;
  F.reveal(u0, u1, v0, v1, D, s.reveal);
  pane(F, u0, v0, u1, v1, -D + .004, s.door ? 1 : 0, seed, s.door ? 0 : .9);
  F.box('frame', u0, u0 + t, v0, v1, o0, o1, c, 'bltd'); F.box('frame', u1 - t, u1, v0, v1, o0, o1, c, 'brtd'); F.box('frame', u0 + t, u1 - t, v1 - t, v1, o0, o1, c, 'blrt'); F.box('frame', u0 + t, u1 - t, v0, v0 + t, o0, o1, c, 'blrd');
  const n = s.leaves || (w > 1.75 ? 3 : w > .9 ? 2 : 1);
  for (let k = 1; k < n; k++) { const u = u0 + k * w / n; F.box('frame', u - .034, u + .034, v0 + t, v1 - t, o0, o1, c, 'btd'); }
  if (s.transom) F.box('frame', u0 + t, u1 - t, v1 - h * .27 - .025, v1 - h * .27 + .025, o0, o1, c, 'blr');
  if (s.grid) for (const k of [.34, .66]) F.box('frame', u0 + t, u1 - t, v0 + h * k - .016, v0 + h * k + .016, o0, o1 - .015, c, 'blr');
  if (s.door) { F.box('frame', u0 + t, u1 - t, v0 + .78, v0 + .86, o0, o1, c, 'blr'); F.box('frame', u0 + t, u1 - t, v0 + t, v0 + .78, o0, o0 + .03, mul(c, .9), 'blrtd'); }
  if (s.door || n > 1) { const u = u0 + floor(n / 2) * w / n + .055; F.box('frame', u, u + .025, v0 + h * .45, v0 + h * .45 + .12, o1, o1 + .035, rgb('#8d8f91')); }
  if (!s.door) F.box('trim', u0 - .09, u1 + .09, v0 - .075, v0, -D, .11, s.stone);
  if (s.surround) { F.box('trim', u0 - .11, u0, v0, v1, 0, .04, s.surround); F.box('trim', u1, u1 + .11, v0, v1, 0, .04, s.surround); F.box('trim', u0 - .11, u1 + .11, v1, v1 + .14, 0, .06, s.surround); }
  if (s.cap) { F.box('trim', u0 - .2, u1 + .2, v1 + (s.surround ? .14 : .05), v1 + (s.surround ? .21 : .12), 0, .13, s.stone); }
  if (s.roller) {                                                     // dış panjur kutusu ve yarı inik lameller
    const drop = s.roller === true ? (r() < .42 ? r() * .65 : .04) : s.roller, top = v1 - .17;
    F.box('frame', u0, u1, top, v1, -D, -.015, s.rollerColor, 'blrt');
    for (let y = top, k = 0; y > top - drop * (h - .17) + .01; y -= .062, k++) F.rect('frame', u0 + .015, max(y - .06, v0), u1 - .015, y, -D + .08 + (k & 1) * .006, mul(s.rollerColor, k & 1 ? .8 : .97));
  }
  if (s.shutter) for (const side of [-1, 1]) { const sw = w / 2, a = side < 0 ? u0 - .13 - sw : u1 + .13, b = a + sw;
    F.box('frame', a, b, v0, v1, .02, .065, s.shutter); for (let y = v0 + .09; y < v1 - .09; y += .085) if (abs(y - (v0 + v1) / 2) > .08) F.rect('frame', a + .06, y, b - .06, y + .038, .072, mul(s.shutter, 1.35)); }
}

/* --- Bitkiler --- */
const lumpy = detail => [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 17.3) * 43758.5453, j = .85 + (n - floor(n)) * .3, l = Math.hypot(x, y, z); nr.setXYZ(i, x / l, y / l, z / l); p.setXYZ(i, x * j, y * j, z * j); }
  return g; });
const SMALL = lumpy(0), ROUND = lumpy(1), BUD = new THREE.TetrahedronGeometry(1, 0);
const T = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), AT = new THREE.Vector3(), SC = new THREE.Vector3();
/** Küçük geometriyi yerine koyar: ölçek, z ve y dönüşü, cephe koordinatı. */
function put(F, g, u, v, o, sx, sy, sz, ry, rz, col) { F.B.put('leaf', g, T.compose(AT.set(...F.p(u, v, o)), Q.setFromEuler(EU.set(0, ry, rz)), SC.set(sx, sy, sz)), col); }
/** Meyve, somun, balık gibi yuvarlak şeyler; küçükler az üçgenli. */
export function ball(F, u, v, o, rad, col, r, squash = 1) { put(F, (rad < .1 ? SMALL : ROUND)[floor(r() * 3)], u, v, o, rad, rad * squash, rad, r() * 6.3, 0, col); }
/** Yapraklı çalı: koyu bir öz ve çevresinde tek tek yapraklar. */
export function blob(F, u, v, o, rad, col, r, squash = 1) {
  put(F, SMALL[floor(r() * 3)], u, v, o, rad * .55, rad * .55 * squash, rad * .55, r() * 6.3, 0, mul(col, .6));
  for (let k = 0, n = floor(7 + rad * 75); k < n; k++) { const a = r() * 6.28, h = r() * 2 - 1, q = Math.sqrt(1 - h * h), d = rad * (.6 + r() * .75);
    put(F, BUD, u + cos(a) * q * d, v + h * d * squash, o + sin(a) * q * d, rad * .58, rad * .09, rad * .26, r() * 6.3, (r() - .5) * 1.6, mul(col, .75 + r() * .75)); }
}
const BLOOM = ['#c8263a', '#e0567a', '#e8e2d8', '#d9772b', '#b02a55', '#e3bd2f'].map(rgb), LEAF = ['#3c5e2b', '#4d6e33', '#2f5234', '#5c7a3a'].map(rgb);
export function flowers(F, u, v, o, spread, depth, count, r, col = BLOOM[floor(r() * BLOOM.length)]) {
  for (let k = 0; k < count; k++) put(F, BUD, u + (r() - .5) * spread, v + r() * .08, o + (r() - .5) * depth, .042, .042, .042, 0, 0, col);
}
export function pot(F, u, v, o, r, size = 1) {
  const [x, y, z] = F.p(u, v, o), h = .22 * size;
  F.B.cyl('trim', x, y, z, .085 * size, .125 * size, h, rgb(r() < .7 ? '#a5522f' : '#d9d3c5'), 9);
  blob(F, u, v + h + .09 * size, o, .15 * size, LEAF[floor(r() * 4)], r);
  if (r() < .7) flowers(F, u, v + h + .15 * size, o, .22 * size, .2 * size, 7, r);
}
/** Korkuluğa asılı sardunya saksısı. */
export function planterBox(F, u0, u1, v, o, r) {
  F.box('trim', u0, u1, v, v + .15, o, o + .17, rgb(r() < .5 ? '#8a4b32' : '#4a4d50'), '');
  for (let u = u0 + .1; u < u1 - .06; u += .17) blob(F, u, v + .2, o + .085, .1, LEAF[floor(r() * 4)], r, .8);
  flowers(F, (u0 + u1) / 2, v + .23, o + .1, u1 - u0 - .1, .16, floor((u1 - u0) * 16), r);
}

export function airCon(F, u, v, r) {
  const c = rgb('#d9dad6'); F.box('frame', u - .41, u + .41, v, v + .56, .06, .34, c, '');
  for (let k = 0; k < 6; k++) F.rect('frame', u - .33, v + .07 + k * .075, u + .13, v + .1 + k * .075, .344, rgb('#44474b'));
  for (const d of [-.3, .3]) F.box('iron', u + d - .02, u + d + .02, v - .07, v, 0, .32, rgb('#55585c'));
  F.B.tube('frame', F.p(u + .41, v + .12, .12), F.p(u + .5, v - .25 - r() * .4, .02), .018, rgb('#c9c6bd'), 5);
}
export function dish(F, u, v, o, r) {
  const [x, y, z] = F.p(u, v, o), [ax, , az] = F.p(u, v, o + 1), yaw = Math.atan2(ax - x, az - z) + (r() - .5) * .9;
  F.B.geo('trim', new THREE.CylinderGeometry(.33, .31, .035, 14).rotateX(PI / 2 - .35).rotateY(yaw).translate(x, y, z), rgb('#cfd0cc'));
  F.B.tube('iron', [x, y - .28, z], [x + sin(yaw) * .32, y - .02, z + cos(yaw) * .32], .012, rgb('#3c3f43'), 4);
  F.B.tube('iron', [x, y - .45, z], [x, y - .06, z], .02, rgb('#55585c'), 5);
}

/** Korkuluk: demir çubuklu, yatay borulu, camlı ya da dolu. Balkonun ön ve iki yanına. */
const RING = new THREE.TorusGeometry(.085, .011, 3, 8).toNonIndexed();
function railing(F, u0, u1, v, d, s) {
  const c = s.iron, H = 1.02;
  if (s.rail === 'solid') {
    F.box('wall', u0, u1, v, v + .9, d - .11, d, s.accent, ''); F.box('wall', u0, u0 + .11, v, v + .9, 0, d - .11, s.accent, 'bf'); F.box('wall', u1 - .11, u1, v, v + .9, 0, d - .11, s.accent, 'bf');
    F.box('trim', u0 - .03, u1 + .03, v + .9, v + .96, d - .14, d + .03, s.stone, ''); F.box('trim', u0 - .03, u0 + .14, v + .9, v + .96, 0, d - .14, s.stone, 'bf'); F.box('trim', u1 - .14, u1 + .03, v + .9, v + .96, 0, d - .14, s.stone, 'bf');
    F.box('rail', u0 + .02, u1 - .02, v + 1.08, v + 1.12, d - .08, d - .04, c, 'b'); for (let u = u0 + .06; u <= u1 - .05; u += max(.6, (u1 - u0 - .14) / 3)) F.box('iron', u, u + .03, v + .96, v + 1.09, d - .075, d - .045, c, 'btd');
    return;
  }
  F.box('rail', u0, u1, v + H - .05, v + H, d - .065, d, c, ''); F.box('rail', u0, u0 + .06, v + H - .05, v + H, 0, d - .065, c, 'bf'); F.box('rail', u1 - .06, u1, v + H - .05, v + H, 0, d - .065, c, 'bf');
  for (const u of [u0 + .005, u1 - .045]) F.box('rail', u, u + .04, v, v + H - .05, d - .048, d - .008, c, 'td');
  if (s.rail === 'glass') {
    for (let k = 1, n = max(1, Math.round((u1 - u0) / 1.25)); k < n; k++) { const u = u0 + k * (u1 - u0) / n; F.box('iron', u - .018, u + .018, v, v + H - .05, d - .048, d - .012, c, 'td'); }
    F.rect('clear', u0 + .045, v + .09, u1 - .045, v + H - .09, d - .03, [1, 1, 1]);
    F.flank(u0 + .03, -1, d).rect('clear', .02, v + .09, d - .04, v + H - .09, 0, [1, 1, 1]); F.flank(u1 - .03, 1, d).rect('clear', .02, v + .09, d - .04, v + H - .09, 0, [1, 1, 1]);
  } else if (s.rail === 'pipes') {
    for (const y of [.24, .47, .7]) { F.box('rail', u0, u1, v + y, v + y + .028, d - .042, d - .014, c, 'b'); F.box('iron', u0 + .012, u0 + .04, v + y, v + y + .028, 0, d - .04, c, 'bf'); F.box('iron', u1 - .04, u1 - .012, v + y, v + y + .028, 0, d - .04, c, 'bf'); }
    for (let k = 1, n = max(1, Math.round((u1 - u0) / 1.1)); k < n; k++) { const u = u0 + k * (u1 - u0) / n; F.box('iron', u - .016, u + .016, v, v + H - .05, d - .046, d - .014, c, 'td'); }
  } else {
    F.box('iron', u0, u1, v + .1, v + .13, d - .042, d - .018, c, 'b'); F.box('iron', u0 + .015, u0 + .04, v + .1, v + .13, 0, d - .042, c, 'bf'); F.box('iron', u1 - .04, u1 - .015, v + .1, v + .13, 0, d - .042, c, 'bf');
    const n = max(2, Math.round((u1 - u0 - .1) / .125)), m = max(2, Math.round(d / .14));
    for (let k = 1; k < n; k++) { const u = u0 + .05 + k * (u1 - u0 - .1) / n; F.box('iron', u - .009, u + .009, v + .13, v + H - .05, d - .039, d - .021, c, 'td'); }
    for (let k = 1; k < m; k++) { const o = k * (d - .05) / m; F.box('iron', u0 + .018, u0 + .036, v + .13, v + H - .05, o - .009, o + .009, c, 'td'); F.box('iron', u1 - .036, u1 - .018, v + .13, v + H - .05, o - .009, o + .009, c, 'td'); }
    if (s.ornament) for (let k = 0, q = max(2, Math.round((u1 - u0) / .5)); k < q; k++) { const u = u0 + (k + .5) * (u1 - u0) / q; F.B.put('iron', RING, M4.makeTranslation(...F.p(u, v + .57, d - .03)), c); }
  }
}

const CLOTH = ['#e8e4da', '#7d9cc4', '#c9605a', '#e5c25c', '#5f8f78', '#d9a3b8', '#4a5a75', '#efeae0'].map(rgb);
/** Balkon: döşeme, korkuluk ve üstündeki yaşam. floorV: döşeme üstü. */
export function balcony(F, u0, u1, v, d, s, r) {
  F.box('trim', u0, u1, v - .19, v + .02, 0, d, s.slab);
  F.box('trim', u0 - .02, u1 + .02, v - .13, v - .045, d - .02, d + .022, s.accent, 'b');
  if (s.closed) {                                                                                      // camla kapatılmış balkon
    F.box('wall', u0, u1, v, v + .92, d - .1, d, s.accent, ''); F.box('wall', u0, u0 + .1, v, v + 2.72, 0, d - .1, s.body, 'bf'); F.box('wall', u1 - .1, u1, v, v + .92, 0, d - .1, s.accent, 'bf');
    F.box('trim', u0 - .03, u1 + .03, v + .92, v + .97, d - .13, d + .04, s.stone, '');
    const n = max(2, Math.round((u1 - u0) / .75)), c = rgb('#eceae4'), a = v + .97, b = v + 2.6;
    pane(F, u0 + .1, a, u1 - .03, b, d - .06, 0, r() * 97, .97, d + 2.8);
    for (let k = 0; k <= n; k++) { const u = u0 + .1 + k * (u1 - u0 - .16) / n; F.box('frame', u - .025, u + .03, a, b, d - .06, d - .015, c, 'btd'); }
    F.box('frame', u0 + .08, u1, a, a + .05, d - .06, d - .01, c, 'b'); F.box('frame', u0 + .08, u1, b - .45, b - .4, d - .06, d - .012, c, 'b'); F.box('frame', u0, u1, b, b + .12, d - .09, d, c, '');
    const side = F.flank(u1 - .02, 1, d); pane(side, .05, a, d - .07, b, 0, 0, r() * 97, .97, 2);
    for (const u of [.04, d / 2, d - .07]) side.box('frame', u, u + .05, a, b, 0, .03, c);
    return;
  }
  railing(F, u0, u1, v + .02, d, s);
  F.B.fine = true;                                                                                     // balkondaki eşyalar ince ayrıntı
  belongings(F, u0, u1, v, d, s, r);
  F.B.fine = false;
}
function belongings(F, u0, u1, v, d, s, r) {
  if (r() < .45) planterBox(F, u0 + .15, min(u1 - .15, u0 + .55 + r() * 1.3), v + (s.rail === 'solid' ? .97 : .86), d - (s.rail === 'solid' ? .14 : .0), r);
  for (let k = 0, n = floor(r() * 3.2); k < n; k++) pot(F, k % 2 ? u1 - .22 - r() * .2 : u0 + .22 + r() * .2, v + .02, d - .24 - r() * .15, r, .9 + r() * .8);
  const t = r();
  if (t < .13) {                                                                                       // ipte çamaşır: gömlek, pantolon, havlu, çarşaf
    const top = v + 1.62, o = d - .2; F.B.tube('iron', F.p(u0 + .05, top, o), F.p(u1 - .05, top, o), .006, rgb('#bfbfbf'), 3);
    for (let u = u0 + .15; u < u1 - .55;) { const c = CLOTH[floor(r() * CLOTH.length)], kind = floor(r() * 4), dz = o + (r() - .5) * .04, R = (a, b, e, f) => F.rect('cloth', u + a, top - f, u + e, top - b, dz, c);
      let w; if (kind === 0) { w = .66; R(.14, 0, .52, .62); R(0, 0, .14, .24); R(.52, 0, .66, .24); }
      else if (kind === 1) { w = .4; R(0, 0, .4, .2); R(0, .2, .18, .86); R(.22, .2, .4, .86); }
      else if (kind === 2) { w = .38; R(0, 0, .38, .62); F.rect('cloth', u, top - .5, u + w, top - .45, dz + .004, mul(c, .65)); }
      else { w = min(1.05, u1 - .1 - u); F.quad('cloth', [u, top - .72, dz + .03], [u + w * .5, top - .84, dz - .02], [u + w * .5, top, dz], [u, top, dz], c); F.quad('cloth', [u + w * .5, top - .84, dz - .02], [u + w, top - .7, dz + .04], [u + w, top, dz], [u + w * .5, top, dz], mul(c, .93)); }
      u += w + .08 + r() * .14; }
  } else if (t < .26) {                                                                                // korkuluktan sarkan kilim
    const w = .7 + r() * .5, u = u0 + .2 + r() * max(0, u1 - u0 - w - .4), y = v + 1.06, c = CLOTH[2 + floor(r() * 4)];
    F.rect('cloth', u, y - .78, u + w, y, d + .03, c); F.quad('cloth', [u, y, d + .03], [u + w, y, d + .03], [u + w, y, d - .12], [u, y, d - .12], c);
    for (const k of [.12, .66]) F.rect('cloth', u, y - .78 + k - .03, u + w, y - .78 + k + .03, d + .033, mul(c, 1.8));
  } else if (t < .4 && u1 - u0 > 2.4) {                                                                // küçük masa ve sandalye
    const u = (u0 + u1) / 2, [x, y, z] = F.p(u, v + .02, d * .48), col = rgb(r() < .5 ? '#e6e3dc' : '#5a3d28');
    F.B.cyl('frame', x, y, z, .03, .03, .68, col, 6); F.B.cyl('frame', x, y + .68, z, .28, .28, .035, col, 12);
    for (const k of [-1, 1]) { const a = u + k * .52; F.box('frame', a - .2, a + .2, v + .42, v + .47, d * .48 - .2, d * .48 + .2, col, ''); F.box('frame', a + k * .16, a + k * .2, v + .47, v + .92, d * .48 - .2, d * .48 + .2, col, ''); for (const [du, dz] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) F.box('iron', a + du - .015, a + du + .015, v + .02, v + .42, d * .48 + dz - .015, d * .48 + dz + .015, rgb('#55585c'), 'td'); }
  }
  if (r() < .14) dish(F, r() < .5 ? u0 + .25 : u1 - .25, v + 1.45, d - .12, r);
}

/* --- Malzemeler --- */
const VARY = '#include <common>\nattribute vec4 aF, aG; varying vec4 vF, vG; varying vec3 vWp, vWn; varying vec2 vM;', PASS = '#include <begin_vertex>\nvF = aF; vG = aG; vM = uv; vWp = (modelMatrix * vec4(position, 1.)).xyz; vWn = normal;';
const HEAD = `#include <common>\nvarying vec4 vF, vG; varying vec3 vWp, vWn; varying vec2 vM; uniform sampler2D uDetail; float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
function hook(m, key, edit) {
  m.onBeforeCompile = s => { s.uniforms.uDetail = { value: detailTex }; s.vertexShader = s.vertexShader.replace('#include <common>', VARY).replace('#include <begin_vertex>', PASS); s.fragmentShader = edit(s.fragmentShader.replace('#include <common>', HEAD)); };
  m.customProgramCacheKey = () => key; return m;
}
const copy = (t, k) => { const c = t.clone(); c.repeat.setScalar(k); c.needsUpdate = true; return c; };

function wallMaterial({ plaster }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: copy(plaster.map, 1 / plaster.tile), normalMap: copy(plaster.normal, 1 / plaster.tile), normalScale: new THREE.Vector2(.55, .55), roughness: .93 });
  return hook(m, 'ev-duvar', f => f.replace('#include <color_fragment>', `#include <color_fragment>
    { float n1 = texture2D(uDetail, vM * .047 + vWp.xz * .011).r, n2 = texture2D(uDetail, vM * .29 + vWp.xz * .07).g, run = texture2D(uDetail, vec2((vM.x + vWp.x + vWp.z) * .41, vM.y * .022)).g;
      diffuseColor.rgb *= 1.92 * (.90 + .20 * n1);                                                                   /* boya tonu yer yer değişir */
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .57, .50), smoothstep(.95, 0., vM.y + (n2 - .5) * .9) * .6);       /* zeminden sıçrayan toz */
      diffuseColor.rgb *= 1. - .16 * smoothstep(.54, .74, run) * smoothstep(.45, .75, n1);                                        /* akıntı izi */ }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .78, .52) * .16 * smoothstep(5.2, .4, vM.y) * smoothstep(.12, .8, aLamp);'));                /* gece vitrin ve sokak ışığı alt katlara vurur */
}
/* Dükkân içleri, türüne göre: 0 kitap, 1 fırın, 2 lokanta/kahve, 3 giyim, 4 kuaför, 5 kavanoz, 6 ak raflar, 7 avizeci, 8 halı, 9 büro, 10 karışık mal, 11 müzik, 12 çiçek.
   duvar(): yan ve arka duvardaki desen (p: duvar üstünde metre). on(): odanın ortasında duran tezgâh, masa, koltuk (x, y metre). */
const INTERIOR = /* glsl */`
  vec3 pal(float h){ return h < .2 ? vec3(.55, .09, .06) : h < .4 ? vec3(.70, .44, .08) : h < .55 ? vec3(.14, .32, .13) : h < .7 ? vec3(.09, .20, .42) : h < .87 ? vec3(.68, .60, .46) : vec3(.30, .16, .09); }
  float el(vec2 p, vec2 r){ return step(length(p / r), 1.); }
  float bx(vec2 p, vec2 h){ return step(abs(p.x), h.x) * step(abs(p.y), h.y); }
  vec3 duvar(float ty, vec2 p, float sd, vec3 wl){
    if (ty < .5) { float row = floor(p.y / .36), sh = fract(p.y / .36), k = floor(p.x / .06), id = h1(vec2(k, row) + sd); if (p.y > 2.2) return wl;
      return sh < .09 ? vec3(.34, .20, .10) : sh < .6 + .32 * id ? pal(fract(id * 3.7 + h1(vec2(floor(k / 7.), row)))) * (.7 + .3 * step(.2, fract(p.x / .06))) : vec3(.07, .05, .04); }
    if (ty < 1.5) { float sh = fract(p.y / .42), id = h1(vec2(floor(p.x / .34), floor(p.y / .42)) + sd); vec2 q = vec2(fract(p.x / .34) - .5, sh - .34); if (p.y > 2.1) return vec3(.62, .44, .26);
      vec3 c = sh < .1 ? vec3(.40, .24, .11) : vec3(.22, .13, .06); return mix(c, mix(vec3(.74, .42, .12), vec3(.90, .66, .30), id) * (.8 + .7 * q.y + .25 * step(.72, fract((q.x + q.y) * 6.))), el(q, vec2(.40 + .06 * id, .25)) * step(.1, sh)); }
    if (ty < 2.5) { if (p.y < 1.05) return vec3(.24, .13, .06) * (.8 + .4 * step(.08, fract(p.x / .22))); if (p.y < 1.12) return vec3(.42, .26, .12);
      vec3 warm = wl * mix(vec3(1.15, .90, .66), vec3(.80, .98, .86), step(.66, h1(vec2(sd, 2.)))); float look = h1(vec2(sd, 5.));
      if (look < .33) { vec2 q = vec2(mod(p.x, 2.4) - 1.2, p.y - 1.72); if (bx(q, vec2(.72, .40)) > 0.) return bx(q, vec2(.68, .36)) > 0. ? vec3(.05, .09, .07) + step(.55, h1(floor(vec2(q.x * 16., q.y * 9.)) + sd)) * step(.6, fract(q.y * 9.)) * .45 : vec3(.36, .22, .10); return warm; }
      if (look < .66) { if (abs(p.y - 1.62) < .025 || abs(p.y - 2.08) < .025) return vec3(.34, .20, .09); float k = floor(p.x / .2), id = h1(vec2(k, floor(p.y / .46)) + sd), fx = fract(p.x / .2) - .5, y = p.y - (p.y < 2.08 ? 1.645 : 2.105);
        return p.y > 1.62 && p.y < 2.45 && y > 0. && y < .14 + .22 * id && abs(fx) < .2 + .12 * step(y, .12) && id > .25 ? pal(fract(id * 4.1)) * (.7 + .5 * cos(fx * 5.)) : warm; }
      vec2 q = vec2(fract(p.x / .9) - .5, p.y - 1.72); float id = h1(vec2(floor(p.x / .9), sd)); vec2 h = vec2(.15 + .14 * id, .14 + .16 * fract(id * 7.)); q = vec2(q.x * .9, q.y - (fract(id * 3.) - .5) * .22);
      return bx(q, h) > 0. ? (bx(q, h - .035) > 0. ? mix(pal(fract(id * 6.)) * .8 + .12, pal(fract(id * 2.3)) * .6, step(q.y, .06 * sin(q.x * 14. + id * 6.))) : vec3(.10, .07, .03)) : warm; }
    if (ty < 3.5) { float k = floor(p.x / .17), id = h1(vec2(k, sd)), fx = fract(p.x / .17) - .5; if (abs(p.y - 1.78) < .022) return vec3(.55);
      if (p.y < 1.76 && p.y > .62 + .42 * h1(vec2(k * 3., sd)) && abs(fx) < .46 - max(0., p.y - 1.60) * 2.2) return pal(fract(id * 5.3)) * (.6 + .5 * cos(fx * 3.)) + .05;
      if (p.y > 2.05 && p.y < 2.3 && fract(p.x / .5) < .8) return pal(fract(h1(vec2(floor(p.x / .5), 3.)) + sd)); return vec3(.66, .62, .55); }
    if (ty < 4.5) { float fx = fract(p.x / 1.25) - .5; vec2 q = vec2(fx * 1.25, p.y - 1.55); if (bx(q, vec2(.40, .55)) > 0.) return bx(q, vec2(.36, .51)) > 0. ? mix(vec3(.30, .38, .44), vec3(.72, .80, .84), smoothstep(-.3, .5, q.x + q.y * .5)) : vec3(.16, .10, .06);
      if (bx(vec2(q.x, p.y - .92), vec2(.46, .035)) > 0.) return vec3(.22, .14, .08); if (p.y < .9 && p.y > .8) return pal(h1(floor(vec2(p.x / .09, 1.)) + sd)); return wl; }
    if (ty < 5.5) { float row = floor(p.y / .34), sh = fract(p.y / .34), id = h1(vec2(floor(p.x / .19), row) + sd); vec2 q = vec2(fract(p.x / .19) - .5, sh); if (p.y > 2.2) return wl;
      if (sh < .1) return vec3(.36, .22, .11); vec3 ic = mix(pal(fract(h1(vec2(floor(p.x / .76), row)) + id * .18)), vec3(.9, .8, .6), .18);
      if (abs(q.x) < .38 && sh < .68) return ic * (.65 + .6 * cos(q.x * 3.4)) + step(.27, q.x) * step(q.x, .32) * .25; if (abs(q.x) < .27 && sh < .8) return vec3(.62, .55, .42); return vec3(.16, .11, .07); }
    if (ty < 6.5) { float row = floor(p.y / .3), sh = fract(p.y / .3), id = h1(vec2(floor(p.x / .13), row) + sd); if (p.y > 2.25) return vec3(.82, .86, .86); if (sh < .09) return vec3(.55, .60, .62);
      if (sh < .5 + .3 * id && fract(p.x / .13) > .1) return mix(vec3(.90, .91, .90), pal(fract(id * 7.)), step(abs(sh - .3), .07) * .9 + step(.86, id) * .8); return vec3(.74, .80, .80); }
    if (ty < 7.5) { vec2 c = floor(p / .42), q = fract(p / .42) - .5; float id = h1(c + sd); if (abs(q.x) < .012 && q.y > 0.) return vec3(.3);
      float d = length(q - vec2(0., -.05)); return d < .14 + .16 * id ? mix(vec3(1.5, 1.25, .8), vec3(1.0, 1.15, 1.35), step(.7, fract(id * 9.))) * (1. - d * 1.6) : vec3(.10, .085, .08) + .25 * smoothstep(.45, .1, d); }
    if (ty < 8.5) { float id = h1(vec2(floor(p.x / 1.05), sd)); vec2 q = vec2(fract(p.x / 1.05) * 1.05 - .525, p.y - 1.25); vec3 a = id < .25 ? vec3(.46, .08, .06) : id < .5 ? vec3(.08, .14, .34) : id < .75 ? vec3(.55, .30, .08) : vec3(.12, .26, .16), b = vec3(.78, .66, .44);
      if (bx(q, vec2(.47, .85)) < .5) return wl * .8; float e = max(abs(q.x) - .47, abs(q.y) - .85), dm = abs(q.x) / .30 + abs(q.y) / .55; vec3 c = e > -.06 ? b : e > -.11 ? a * .6 : e > -.14 ? b : a;
      if (dm < 1.) c = dm > .84 ? b : dm > .55 ? a * .55 : dm > .40 ? b : a; return c * (.82 + .36 * step(.5, fract(q.y * 26.))); }
    if (ty < 9.5) { vec2 c = floor(p / vec2(.62, .48)), q = fract(p / vec2(.62, .48)) - .5; float id = h1(c + sd); if (p.y < .95 || p.y > 2.35 || id < .2) return wl;
      return bx(q, vec2(.40, .39)) > 0. ? (q.y > -.02 && abs(q.x) < .34 && q.y < .32 ? pal(fract(id * 5.)) * .9 + .08 : vec3(.86, .84, .78) - .4 * step(.5, fract(q.y * 11.)) * step(abs(q.x), .3) * step(q.y, -.05)) : wl; }
    if (ty < 10.5) { float row = floor(p.y / .44), sh = fract(p.y / .44), pw = .13 + .12 * h1(vec2(row, sd)), x = p.x / pw, id = h1(vec2(floor(x), row) + sd), gr = h1(vec2(floor(x / 3.), row * 3.1) + sd); if (p.y > 2.2) return wl;
      if (sh < .09) return vec3(.42, .29, .16); vec3 ic = pal(fract(gr + id * .13)); if (sh < .34 + gr * .48 && fract(x) > .1 && id > .1) return ic * (.6 + .5 * sin(3.1416 * fract(x))) + step(abs(sh - .26), .05) * .2; return vec3(.10, .08, .06); }
    if (ty < 11.5) { vec2 q = vec2(fract(p.x / .55) * .55 - .275, p.y - 1.25); float id = h1(vec2(floor(p.x / .55), sd)); vec3 body = id < .33 ? vec3(.62, .34, .10) : id < .66 ? vec3(.30, .10, .04) : vec3(.10, .09, .09);
      if (el(q - vec2(0., -.16), vec2(.20, .19)) > 0. || el(q - vec2(0., .12), vec2(.15, .14)) > 0.) return el(q - vec2(0., -.06), vec2(.055, .055)) > 0. ? vec3(.03) : body; if (bx(q - vec2(0., .48), vec2(.028, .30)) > 0.) return vec3(.24, .14, .07); if (bx(q - vec2(0., .82), vec2(.055, .07)) > 0.) return body * .6; return wl * vec3(1., .85, .7); }
    if (ty > 12.5) {                                                                    /* kasap: fayans, askıda sucuk */
      vec3 tile = vec3(.80, .83, .82) * (1. - .16 * max(step(.93, fract(p.x / .2)), step(.93, fract(p.y / .2)))); if (p.y < 1.05) return tile * vec3(.62, .30, .26);
      if (abs(p.y - 2.02) < .022) return vec3(.45, .46, .48); float k = floor(p.x / .17), id = h1(vec2(k, sd)), fx = (fract(p.x / .17) - .5) * .17;
      if (id > .3 && p.y < 2.0 && p.y > 1.42 + .25 * id && abs(fx - .012 * sin(p.y * 17. + k)) < .032) return mix(vec3(.34, .06, .04), vec3(.50, .16, .08), fract(id * 6.)) * (.75 + 9. * max(0., .032 - abs(fx))); return tile; }
    /* çiçekçi: sıra sıra yuvarlak yaprak ve çiçek öbekleri */
    vec3 c = wl * .7; if (p.y < .3 || p.y > 2.2) return c;
    for (int k = 0; k < 2; k++) { vec2 g = p / (k == 0 ? .26 : .13) + float(k) * 7.3, id = floor(g), f = fract(g) - .5 - (vec2(h1(id + sd), h1(id + sd + 3.)) - .5) * .4; float d = length(f), m = h1(id + sd * 2.);
      if (d < .42) c = k == 0 ? vec3(.05, .17, .05) * (.7 + 1.6 * m) * (1.25 - d * 1.4) : m > .62 ? pal(fract(m * 5.7)) * (1.35 - d) + .12 : c; }
    return c;
  }
  vec4 on(float ty, vec2 p, float sd){
    float x = p.x, y = p.y, hr = h1(vec2(sd, 9.)), ox = (hr - .5) * 1.2;
    if (ty < .5 || ty > 9.5 && ty < 10.5) { if (y < .72 && abs(x - ox) < .9) return vec4(duvar(ty, vec2(x * 1.3, y + .36), sd + 4., vec3(.3)) * .9, 1.); }
    else if (ty < 1.5 || ty > 4.5 && ty < 6.5) { if (y < .98 && abs(x - ox) < 1.15) return vec4(y > .90 ? vec3(.80, .76, .68) : y > .42 ? mix(duvar(ty, vec2(x, y + .3), sd + 4., vec3(.6)), vec3(.5, .62, .66), .3) : (ty > 5.5 ? vec3(.62, .66, .66) : vec3(.34, .20, .10)) * (.8 + .3 * step(.06, fract(x / .3))), 1.); }
    else if (ty < 2.5) { float fx = fract((x + sd) / 1.15) * 1.15 - .575; if (abs(y - .74) < .035 && abs(fx) < .34) return vec4(.42, .24, .12, 1.); if (abs(fx) < .03 && y < .74) return vec4(.12, .08, .05, 1.);
      float cx = abs(fx) - .43; if (abs(cx) < .11 && y < .46 && (y > .40 || abs(abs(cx) - .09) < .02) || abs(cx - .09) < .022 && y < .92) return vec4(.20, .10, .05, 1.);
      if (abs(y - 2.12) < .09 + .03 * step(y, 2.12) && abs(fx) < .17 - (y - 2.12) * .7) return vec4(1.6, 1.15, .55, 1.); if (abs(fx) < .006 && y > 2.2) return vec4(.08, .08, .08, 1.); }
    else if (ty < 3.5) { float fx = x - ox * 1.4; if (el(vec2(fx, y - 1.68), vec2(.11, .13)) > 0.) return vec4(.72, .56, .44, 1.); if (y > .62 && y < 1.52 && abs(fx) < .17 + max(0., 1.0 - y) * .45 - max(0., y - 1.38) * .8) return vec4(pal(fract(hr * 3.1)) + .06, 1.); if (y < .62 && abs(fx) < .025) return vec4(.15, .15, .16, 1.); }
    else if (ty < 4.5) { float fx = fract((x + sd) / 1.5) * 1.5 - .75; if (el(vec2(fx, y - .98), vec2(.24, .34)) > 0. && y > .72 || bx(vec2(fx, y - .60), vec2(.30, .12)) > 0.) return vec4(.30, .06, .06, 1.); if (abs(fx) < .045 && y < .5 || abs(y - .03) < .03 && abs(fx) < .26) return vec4(.55, .57, .60, 1.); }
    else if (ty > 12.5) { if (y < 1.12 && abs(x - ox) < 1.2) { if (y > 1.06) return vec4(.62, .64, .66, 1.); if (y > .62) { vec2 q = vec2(fract(x / .24) - .5, (y - .74) / .24); return vec4(el(q, vec2(.42, .34 + .2 * h1(vec2(floor(x / .24), sd)))) > 0. ? vec3(.58, .08, .08) + .28 * step(.3, q.x + q.y) : vec3(.72, .80, .82), 1.); } return vec4(.80, .82, .82, 1.); } }
    else if (ty > 11.5) { float fx = fract((x + sd) / .5) * .5 - .25; if (y < .42 && abs(fx) < .13 + y * .12) return vec4(.34, .38, .40, 1.); if (el(vec2(fx, y - .62), vec2(.22, .24)) > 0.) return vec4(h1(floor(vec2(x, y) * 17.) + sd) > .7 ? pal(fract(floor((x + sd) / .5) * .37)) + .2 : vec3(.07, .2, .06), 1.); }
    else if (ty > 8.5) { if (y < .78 && abs(x - ox) < .75) return vec4(y > .72 ? vec3(.45, .28, .14) : vec3(.24, .15, .09), 1.); if (bx(vec2(x - ox, y - 1.02), vec2(.27, .19)) > 0.) return vec4(.05, .07, .10, 1.); }
    return vec4(0.);
  }`;
function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .05, metalness: .32 });
  return hook(m, 'ev-cam', f => f.replace('void main() {', INTERIOR + '\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
    vec3 roomC = vec3(0.); float glow = 0.;
    { vec3 N = normalize(vWn), T = vec3(N.z, 0., -N.x), V = normalize(vWp - cameraPosition); vec3 rd = vec3(dot(V, T), V.y, max(-dot(V, N), .06));
      float W = vF.x, seed = floor(vF.z + .5) * .0271, kind = floor(vF.w + .5), shop = step(1.5, kind), Rw = W * .5 + mix(.7, .25, shop), Rh = mix(2.7, 3.0, shop), D = vG.y, ty0 = floor(vG.z + .5); vec2 q = vM; vec3 p = vec3(q.x + vG.w, q.y + vG.x, 0.);
      float tx = abs(((rd.x > 0. ? Rw : -Rw) - p.x) / (abs(rd.x) < 1e-4 ? 1e-4 : rd.x)), ty = abs(((rd.y > 0. ? Rh : 0.) - p.y) / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y)), tz = D / rd.z, t = min(tx, min(ty, tz)); vec3 hp = p + rd * t;
      float hr = h1(vec2(seed, seed * 1.7)), hb = h1(vec2(seed * 3.1, 5.)), hc = h1(vec2(7., seed * .9)), far = smoothstep(34., 90., length(vViewPosition));
      vec3 wl = shop > .5 ? mix(vec3(.60, .50, .36), vec3(.42, .50, .52), step(.62, hb)) : (hb < .25 ? vec3(.62, .50, .34) : hb < .5 ? vec3(.40, .48, .52) : hb < .75 ? vec3(.58, .38, .30) : vec3(.66, .63, .56));
      vec3 rc;
      if (t == ty) rc = rd.y > 0. ? vec3(.74) + shop * 1.2 * step(abs(fract(hp.z / 1.5) - .5), .07) * step(abs(abs(hp.x) - Rw * .45), .5) : shop > .5 ? vec3(.34, .28, .22) * (.8 + .4 * step(.5, fract(floor(hp.x / .4) * .5 + floor(hp.z / .4) * .5))) : vec3(.24, .15, .09) * (.85 + .3 * step(.5, fract(hp.x * 3.5)));
      else {
        rc = wl * (t == tx ? .72 : 1.);
        if (shop > .5) rc = mix(duvar(ty0, vec2(t == tx ? hp.z + seed : hp.x + seed, hp.y), seed, wl) * (t == tx ? .8 : 1.), wl * .5, far);
        else if (t == tz) { float ox = (hc - .5) * Rw;                                                                  /* duvar dibinde dolap ya da koltuk, üstünde tablo */
          if (abs(hp.x - ox) < .75 && hp.y < (hr > .5 ? .85 : 1.75) && hr > .2) rc = mix(vec3(.16, .09, .05), vec3(.12, .18, .24), step(.6, hc)); if (abs(hp.x + ox) < .36 && abs(hp.y - 1.65) < .26) rc = abs(hp.x + ox) < .30 && abs(hp.y - 1.65) < .20 ? vec3(.20, .34, .38) : vec3(.12, .08, .04); }
      }
      rc *= mix(1., .55, clamp(hp.z / D, 0., 1.));
      if (shop > .5 && far < .99) { float zf = D * .42, tf = zf / rd.z; if (tf < t) { vec3 h = p + rd * tf; vec4 c = on(ty0, h.xy, seed); rc = mix(rc, c.rgb * .82, c.a * (1. - far)); } }
      /* Perdeler camın hemen arkasında: tül ve yanlarda kalın perde */
      float tul = 0., drape = 0.; vec3 dc = vec3(0.);
      if (shop < .5) { float hw = W * .5, open = hr < .5 ? hw * .55 : -hw;                                                  /* açık, yarı açık ya da kapalı tül */
        tul = hr < .22 ? 0. : smoothstep(open - .02, open + .02, hc < .5 ? q.x : -q.x);
        float dw = .12 + .2 * hc; drape = step(hb, .72) * smoothstep(hw - dw - .015, hw - dw + .015, abs(q.x));
        dc = hc < .2 ? vec3(.42, .12, .10) : hc < .4 ? vec3(.62, .46, .18) : hc < .6 ? vec3(.16, .28, .34) : hc < .8 ? vec3(.55, .47, .38) : vec3(.20, .30, .18); }
      float fold = .78 + .22 * sin(q.x * 26. + sin(q.x * 9.) * 2.);
      vec3 col = mix(rc * mix(.20, .40, shop), vec3(.74, .72, .66) * fold * .48, tul * .82); col = mix(col, dc * (.55 + .45 * sin(q.x * 31. + 1.)) * .55, drape);
      float lit = shop > .5 ? step(.08, hr) : step(.56, fract(hr * 7.31));
      vec3 night = mix(rc, vec3(.80, .66, .48) * fold, tul * .7); night = mix(night, dc * .75, drape);
      roomC = night * (shop > .5 ? mix(vec3(1., .88, .68), vec3(.86, .94, 1.), step(.72, hb)) : mix(vec3(1., .66, .34), vec3(1., .84, .60), hb)); glow = lit * (shop > .5 ? 1. : .8);
      diffuseColor.rgb = mix(col, vec3(.62, .72, .82), .05 + .11 * smoothstep(.0, 1.6, q.y + q.x * .5 - 1.) * (1. - shop * .6)); }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomC * (glow * smoothstep(.12, .8, aLamp) * 1.2 + step(1.5, vF.w) * .13);'));                    /* dükkânların ışığı gündüz de açık */
}
export function signMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, alphaTest: .45, roughness: .55 });
  return keepDry(hook(m, 'ev-tabela', f => f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vF.x * 1.25 + .02) * smoothstep(.12, .8, aLamp);')));
}
/** Doğrama, demir, silme, kumaş, lamba ve parke tek malzemede: köşe verisi pürüzlülük, metallik, ışıma ve deseni taşır. */
function solidMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return hook(m, 'ev-parca', f => f.replace('#include <color_fragment>', `#include <color_fragment>
    if (vF.w > .75) { vec2 g = vM / .4, q = abs(fract(g) - .5); diffuseColor.rgb *= (.84 + .2 * h1(floor(g))) * (1. - .35 * step(.485, max(q.x, q.y)) * step(length(vViewPosition), 45.)) * (.9 + .2 * texture2D(uDetail, vM * .3).g); }
    else if (vF.w > .25) diffuseColor.rgb *= .84 + .32 * texture2D(uDetail, vec2(vWp.x + vWp.z, vWp.y * 2.) * .37).g;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vF.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.y;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vF.z * smoothstep(.12, .8, aLamp) * 2.6;'));
}

/** Binaların ortak malzemeleri (tabela hariç: o mahalle parçasına özeldir). */
export function materials(textures) {
  const tiles = textures.tiles, solid = solidMaterial();
  const spec = {
    wall: { mat: wallMaterial(textures) },
    glass: { mat: glassMaterial(), cast: false },
    tile: { mat: new THREE.MeshStandardMaterial({ vertexColors: true, map: copy(tiles.map, 1 / tiles.tile), normalMap: copy(tiles.normal, 1 / tiles.tile), roughness: .86, side: THREE.DoubleSide }) },
    solid: { mat: solid, detail: true },
    fine: { mat: solid, cast: false, detail: true },
    clear: { mat: new THREE.MeshStandardMaterial({ color: '#9fc0c8', transparent: true, opacity: .3, roughness: .04, metalness: .3, depthWrite: false, side: THREE.DoubleSide }), cast: false, detail: true },
  };
  for (const s of Object.values(spec)) keepDry(s.mat);
  return spec;
}
