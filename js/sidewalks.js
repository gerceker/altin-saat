/* Kaldırımlar: şehir sokaklarının iki yanı ve yerleşim içinden geçen ana yolların kenarı.
   Kural: her noktada tek yüzey vardır. Asfalt her şeyden önce gelir; bordür taşı asfaltın hemen kenarındadır; kaldırım döşemesi
   kalan yerdir ve iki yolunki çakışırsa numarası küçük olanındır. Her yolun dilimleri öbürlerinin alanı GEOMETRİK olarak
   çıkarılarak çizilir; kavşakta üst üste binme, taşma ya da boşluk kalmaz. Yükseklik asfaltla aynı işlevden gelir. */
import * as THREE from 'three';
import { abs, max, min, floor, hypot, lerp, wrapPi } from './utils.js';
import { roads } from './network.js';
import { curbAt } from './land.js';
import { corners } from './corners.js';
import { Batch, rgb } from './batch.js';
import { keepDry } from './scene.js';
import { makeCanvas, asTexture, rnd, grain, weather } from './textures.js';

const CELL = 16, EPS = 1e-4;                                            // arama karesi (m)
const STONE = rgb('#d8d4c8'), PAVE = rgb('#b4aa9c');

/* --- Dışbükey çokgen işlemleri (x, z düzleminde; alan pozitif yönde) --- */
const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** p, a→b kenarının iç yanında kaç metre (negatif: dışında). */
const side = (a, b, p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (hypot(b[0] - a[0], b[1] - a[1]) || 1);
/** Kesicinin kenar doğruları [nx, nz, d]: nx·x + nz·z − d, noktanın iç yanda kaç metre olduğudur. */
const edges = poly => poly.map((a, k) => { const b = poly[(k + 1) % poly.length], x = b[0] - a[0], z = b[1] - a[1], l = hypot(x, z) || 1; return [-z / l, x / l, (x * a[1] - z * a[0]) / l]; });
const inward = (e, p) => e[0] * p[0] + e[1] * p[1] - e[2];
function half(P, e, s) {                                                 // s = 1 iç yanı, -1 dış yanı bırakır
  const out = [];
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = s * inward(e, p), v = s * inward(e, q);
    if (u >= 0) out.push(p); if (u * v < 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
  return out;
}
const bounds = P => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = min(x0, x); x1 = max(x1, x); z0 = min(z0, z); z1 = max(z1, z); } return [x0, x1, z0, z1]; };
/** P'den C çıkarılır: kalan dışbükey parçalar listeye eklenir. */
function subtract(P, C, out) {
  for (const e of C.lines) if (P.every(p => inward(e, p) <= EPS)) { out.push(P); return; }                                                        // ayrık: parçalama
  for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if (C.poly.every(p => side(a, b, p) <= EPS)) { out.push(P); return; } }
  let rest = P;
  for (const e of C.lines) { if (rest.length < 3) break; const o = half(rest, e, -1); if (o.length > 2 && area(o) > 4e-4) out.push(o); rest = half(rest, e, 1); }
}
/** [0, 1] aralığındaki p→q doğru parçasının C içinde kalan kısmı; yoksa null. */
function span(p, q, C) {
  let t0 = 0, t1 = 1;
  for (const e of C.lines) { const u = inward(e, p) - 2e-3, v = inward(e, q) - 2e-3; if (u <= 0 && v <= 0) return null; if (u < 0) t0 = max(t0, u / (u - v)); else if (v < 0) t1 = min(t1, u / (u - v)); }
  return t1 > t0 ? [t0, t1] : null;
}

/** Bu örnekte yolun kenarında kaldırım var mı? (Ana yolda yerleşim içinde; köprü ve tünelde yok.) */
export const curbed = (T, i) => !T.village && (T.style === 'city' || !!T.walks?.[i]);
export function buildSidewalks() {
  const info = roads.map(T => {
    const city = T.style === 'city', has = Uint8Array.from({ length: T.N }, (_, i) => curbed(T, i) ? 1 : 0), stone = city ? .22 : .3, face = city ? .03 : .06;
    const paved = (i, sd) => T.paved[i] + (sd > 0 ? T.padR : T.padL)[i], off = (i, sd) => (sd > 0 ? T.offR : T.offL)[i];
    /* yanal sınırlar: 0 asfalt (bordür çizgisi), 1 bordür taşının dışı, 2 kaldırımın dışı; h: o dilimde kaldırım var mı */
    const limit = [(i, sd, h = has[i]) => city || !h ? paved(i, sd) : off(i, sd), (i, sd, h = has[i]) => limit[0](i, sd, h) + (h ? stone : 0), (i, sd, h = has[i]) => h ? off(i, sd) + (city ? .4 : 3.4) : paved(i, sd)];
    return { T, city, has, stone, face, paved, off, limit };
  });
  /** i örneğinde yanal uzaklığı lat (sağ artı) olan nokta. */
  const at = (T, i, lat) => [T.px[i] - T.tz[i] * lat, T.pz[i] + T.tx[i] * lat];

  /* --- Kesiciler: her yolun üç alanı, düz giden yerde uzun dörtgenler hâlinde, arama karelerine dağıtılmış --- */
  const hash = new Map();
  const put = (poly, o) => { if (area(poly) < 0) poly.reverse(); if (area(poly) < 1e-3) return; const [x0, x1, z0, z1] = bounds(poly), c = { ...o, poly, lines: edges(poly), mark: 0, x0, x1, z0, z1 };
    for (let i = floor(x0 / CELL); i <= floor(x1 / CELL); i++) for (let j = floor(z0 / CELL); j <= floor(z1 / CELL); j++) { const k = i * 8192 + j; let l = hash.get(k); if (!l) hash.set(k, l = []); l.push(c); } };
  const convex = P => { let s = 0; for (let i = 0; i < 4; i++) { const t = side(P[i], P[(i + 1) % 4], P[(i + 2) % 4]); if (abs(t) < 1e-6) continue; if (s && t * s < 0) return false; s = t; } return true; };
  for (const R of info) { const { T, has, limit } = R, last = T.closed ? T.N : T.N - 1;
    /* taş ve döşeme kesicileri 1 cm dar: komşu parçalar kıl payı binsin, arada kılcal aralık kalmasın */
    const edge = (i, k, sd, h) => at(T, T.at(i), sd * (limit[k](T.at(i), sd, h) - (k ? .01 : 0)));
    const pts = [0, 1, 2].flatMap(k => [-1, 1].map(sd => Array.from({ length: T.N }, (_, i) => edge(i, k, sd))));
    const straight = (a, b) => { for (let i = a + 1; i <= b; i++) if (has[T.at(i)] !== has[T.at(a)]) return false;
      for (const l of pts) { const p = l[T.at(a)], q = l[T.at(b)]; for (let i = a + 1; i < b; i++) if (abs(side(p, q, l[T.at(i)])) > .006) return false; } return true; };
    for (let a = 0; a < last;) { let b = a + 1; while (b < last && b - a < 16 && straight(a, b + 1)) b++;
      const h = has[T.at(a)] && has[T.at(b)];
      for (let k = 0; k < 3; k++) { const ha = k ? h : has[T.at(a)], hb = k ? h : has[T.at(b)], Q = [edge(a, k, -1, ha), edge(a, k, 1, ha), edge(b, k, 1, hb), edge(b, k, -1, hb)]   /* asfalt, kaldırımın bittiği dilimde roadside.js'teki gibi eğik daralır */, o = { kind: k, id: T.id, y: T.py[T.at(a)], y1: T.py[T.at(b)] };
        if (convex(Q)) put(Q, o); else { put([Q[0], Q[1], Q[2]], o); put([Q[0], Q[2], Q[3]], o); } }
      a = b; } }
  /* Yuvarlatılan köşeler de asfalttır (yay boyunca taşıyla): bütün yolların kaldırımı oradan kesilir */
  for (const c of corners) { const { P, u, v, arc, inner } = c, shift = (p, d, k) => [p[0] - d[0] * k, p[1] - d[1] * k], tip = shift(shift(P, u, .8), v, .8), rim = [shift(arc[0], v, .05), ...inner, shift(arc.at(-1), u, .05)], y = c.road.py[c.i];
    for (let k = 0; k + 1 < rim.length; k++) { const a = rim[k], b = rim[k + 1], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];   // komşu dilimler birbirine biner: arada bordür kırıntısı kalmaz
      put([tip, shift(a, d, k + 2 < rim.length ? .08 : 0), shift(b, d, k ? -.08 : 0)], { kind: 0, id: -1, y, y1: y }); } }   /* yayın iki ucunda kesici bordürün arkasına taşmaz: köşede çentik kalıyordu */
  /** Çokgenin çevresindeki kesicilerden, koşula uyanlar (başka kottaki köprü ayakları sayılmaz). */
  let stamp = 0;
  const near = (P, y, test) => { const [x0, x1, z0, z1] = bounds(P), out = []; stamp++;
    for (let i = floor(x0 / CELL); i <= floor(x1 / CELL); i++) for (let j = floor(z0 / CELL); j <= floor(z1 / CELL); j++) for (const c of hash.get(i * 8192 + j) || []) if (c.mark !== stamp) { c.mark = stamp;
      if (c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1 && min(abs(c.y - y), abs(c.y1 - y)) < 4.6 && test(c)) out.push(c); }
    return out; };

  const B = new Batch();
  /** Dört köşe [x, y, z]; uv zemin düzleminden. Batch.quad'ın yalın ve hızlı hâli. */
  const turn = (a, b, c) => (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
  const quad = (a, b, c, d, color) => {
    if (turn(a, b, c) * turn(a, c, d) < -1e-6) { quad(a, b, c, c, color); quad(a, c, d, d, color); return; }       // viraj içinde katlanan dilim: her üçgen kendi yönüyle
    const o = B.bucket('walk', a[0], a[2]), k = o.p.length / 3;
    /* yön iki köşegenden: dörtgenin bütün alanını tartar, kesmeden kalan kıl gibi bir köşe yönü saptıramaz */
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hypot(x, y, z) || 1, nx = x / l, ny = y / l, nz = z / l;
    for (const v of [a, b, c, d]) { o.p.push(v[0], v[1], v[2]); o.n.push(nx, ny, nz); o.u.push(v[0] / 2.4, v[2] / 2.4); o.c.push(color[0], color[1], color[2]); }
    o.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const R of info) { const { T, has, face, limit } = R; if (T.name === 'Sanayi Pisti') continue;
    const last = T.closed ? T.N : T.N - 1;
    /* yükseklik asfaltınkiyle aynı işlevden; komşu dilimler aynı köşeyi paylaştığı için bir kez hesaplanır */
    const seen = new Map(), height = (x, z, i) => { const k = Math.round(x * 50) * 1e7 + Math.round(z * 50); let y = seen.get(k); if (y === undefined) seen.set(k, y = T.join(x, z, i)); return y; };
    /** Yatay parça: köşeler asfaltın yüksekliğine oturur. */
    const flat = (polys, i, up, color) => { for (const P of polys) { if (area(P) < 4e-4) continue; const v = P.map(([x, z]) => [x, height(x, z, i) + up, z]);
      for (let k = 1; k + 1 < v.length; k += 2) quad(v[0], v[k], v[k + 1], v[min(k + 2, v.length - 1)], color); } };
    /** Dilimin [la, lb] yanal bandı (la, lb: iki uçta [i'deki, j'deki]), verilen alanlar çıkarılmış. */
    const band = (i, j, sd, la, lb, y, test, up, color) => { const a = at(T, i, sd * la[0]), b = at(T, i, sd * lb[0]), c = at(T, j, sd * lb[1]), d = at(T, j, sd * la[1]);
      const whole = [[a, b, c], [a, c, d]].map(P => area(P) < 0 ? P.reverse() : P).filter(P => area(P) > 4e-4); if (!whole.length) return;
      let polys = whole;
      for (const C of near([a, b, c, d], y, test)) { const next = []; for (const P of polys) subtract(P, C, next); polys = next; if (!polys.length) return; }
      if (polys.length === 2 && whole.length === 2 && polys[0] === whole[0] && polys[1] === whole[1]) { const q = [a, b, c, d].map(([x, z], k) => [x, height(x, z, k < 2 ? i : j) + up, z]); quad(q[0], q[1], q[2], q[3], color); }              // kesilmedi: tek dörtgen
      else flat(polys, i, up, color); };
    /** Bordür ya da dış etek yüzü: alt ve üst çizgi; kesicilerin içinde kalan kısımları çizilmez. */
    const wall = (i, j, sd, low, high, y, test, ylow, yhigh, color) => { const a = at(T, i, sd * low[0]), b = at(T, j, sd * low[1]), c = at(T, i, sd * high[0]), d = at(T, j, sd * high[1]);
      let free = [[0, 1]]; const top = [c, d];
      for (const C of near([a, b, top[1], top[0]], y, test)) { const cut = span(a, b, C); if (!cut) continue; free = free.flatMap(([s, e]) => [[s, min(e, cut[0])], [max(s, cut[1]), e]].filter(([p, q]) => q - p > .005)); if (!free.length) return; }
      const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], lift = (p, up) => [p[0], height(p[0], p[1], i) + up, p[1]];
      for (const [s, e] of free) { quad(lift(mix(a, b, s), ylow), lift(mix(a, b, e), ylow), lift(mix(c, d, e), yhigh), lift(mix(c, d, s), yhigh), color); } };
    /* Yanında başka yol olmayan ve yolun kendine de dönmediği yerde kesecek bir şey yoktur: şeritler doğrudan çizilir;
       dümdüz ve eğimi değişmiyorsa 16 m'ye kadar tek parça olur */
    const reach = max(1, Math.round(70 / T.ds)), back = new Map(); for (let i = 0; i < T.N; i += 4) { const k = floor(T.px[i] / 48) * 8192 + floor(T.pz[i] / 48); let l = back.get(k); if (!l) back.set(k, l = []); l.push(i); }
    const returns = i => { const x = floor(T.px[i] / 48), z = floor(T.pz[i] / 48); for (let a = x - 1; a <= x + 1; a++) for (let b = z - 1; b <= z + 1; b++) for (const k of back.get(a * 8192 + b) || []) { let d = abs(k - i); if (T.closed) d = min(d, T.N - d); if (d > reach && (T.px[k] - T.px[i]) ** 2 + (T.pz[k] - T.pz[i]) ** 2 < 1600) return true; } return false; };
    /* open[i]: i→i+1 dilimine başka yolun hiçbir alanı değmiyor */
    const other = c => c.id !== T.id;
    const open = Uint8Array.from({ length: T.N }, (_, i) => { const j = T.at(i + 1); if (!has[i] || !has[j] || returns(i)) return 0;
      const P = [at(T, i, -limit[2](i, -1) - .2), at(T, i, limit[2](i, 1) + .2), at(T, j, limit[2](j, 1) + .2), at(T, j, -limit[2](j, -1) - .2)];
      return near(P, T.py[i], other).length ? 0 : 1; });
    /* yanında yol varsa asfalt yüksekliği karışır: uzun parça ancak bu karışım hissedilmiyorsa */
    const even = e => !T.near[e] || [-1, 0, 1].every(sd => { const lat = sd && sd * limit[2](e, sd), p = at(T, e, lat); return abs(height(p[0], p[1], e) - T.py[e] - T.bank[e] * lat) < .006; });
    const quiet = (n, m) => { if (n + m > last) return false; const a = T.at(n), b = T.at(n + m);
      for (let k = 0; k < m; k++) if (!open[T.at(n + k)]) return false;
      for (let k = 0; k <= m; k++) if (!even(T.at(n + k))) return false;
      if (abs(wrapPi(T.yaw[b] - T.yaw[a])) > .02) return false;
      for (let k = 1; k < m; k++) { const e = T.at(n + k); if (abs(T.py[e] - lerp(T.py[a], T.py[b], k / m)) > .008 || abs(T.bank[e] - lerp(T.bank[a], T.bank[b], k / m)) > .001) return false;
        for (const sd of [-1, 1]) for (const c of [0, 2]) if (abs(side(at(T, a, sd * limit[c](a, sd)), at(T, b, sd * limit[c](b, sd)), at(T, e, sd * limit[c](e, sd)))) > .012) return false; }
      return true; };
    const point = (e, lat, up) => { const p = at(T, e, lat); return [p[0], (T.near[e] ? height(p[0], p[1], e) : T.py[e] + T.bank[e] * lat) + up, p[1]]; };
    for (let n = 0; n < last;) { let step = 1; while (step < 8 && quiet(n, step + 1)) step++;
      const i = T.at(n), j = T.at(n + step), plain = open[i]; n += step; if (!has[i] || !has[j]) continue;
      const y = T.py[i], H = curbAt(T.px[i], T.pz[i]), lower = k => c => c.kind === k && c.id < T.id;
      for (const sd of [-1, 1]) { const L = k => [limit[k](i, sd), limit[k](j, sd)], add = (l, d) => [l[0] + d, l[1] + d], curb = L(0), out = L(2);
        if (plain) { const strip = (a, b, ya, yb, color) => { quad(point(i, sd * a[0], ya), point(i, sd * b[0], yb), point(j, sd * b[1], yb), point(j, sd * a[1], ya), color); };
          strip(add(curb, -.02), add(curb, face), -.03, H, STONE); strip(add(curb, face), L(1), H, H, STONE); strip(L(1), out, H, H, PAVE); strip(out, add(out, .06), H, -.2, PAVE); }
        else {
          wall(i, j, sd, add(curb, -.02), add(curb, face), y, c => c.kind === 0 && c.id !== T.id, -.03, H, STONE);              // bordür yüzü (asfalt ana yolda da buraya kadar gelir)
          band(i, j, sd, add(curb, face), L(1), y, c => c.kind === 0 || lower(1)(c), H, STONE);                                 // bordür taşı
          band(i, j, sd, L(1), out, y, c => c.kind === 0 || c.kind === 1 && c.id !== T.id || lower(2)(c), H, PAVE);           // döşeme
          wall(i, j, sd, add(out, .06), out, y, c => c.id !== T.id && c.kind === 2, -.2, H, PAVE);                            // dış etek
        }
        /* kaldırımın bittiği yerde (yerleşim sınırı, sokak ucu) açık kalan yan kapatılır */
        for (const [e, nb] of [[i, T.at(i - 1)], [j, T.at(j + 1)]]) if (nb === e || !has[nb]) { const a = at(T, e, sd * limit[0](e, sd)), b = at(T, e, sd * limit[2](e, sd)), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          if (near([a, b, mid], y, c => c.id !== T.id && c.kind === 2).some(c => c.poly.every((p, k) => side(p, c.poly[(k + 1) % c.poly.length], mid) > 0))) continue;          // başka yolun alanında biten uç görünmez
          const ya = T.join(a[0], a[1], e), yb = T.join(b[0], b[1], e), q = [[a[0], ya - .02, a[1]], [b[0], yb - .02, b[1]], [b[0], yb + H, b[1]], [a[0], ya + H, a[1]]]; quad(q[0], q[1], q[2], q[3], PAVE); }
      } } }
  /* Köşe yayının bordür taşı ve yola bakan yüzü */
  for (const c of corners) { const H = curbAt(c.road.px[c.i], c.road.pz[c.i]), lift = (p, up) => [p[0], c.road.join(p[0], p[1], c.i) + up, p[1]];
    for (let k = 0; k + 1 < c.arc.length; k++) { const a = c.arc[k], b = c.arc[k + 1]; quad(lift(a, H + .002), lift(b, H + .002), lift(c.inner[k + 1], H + .002), lift(c.inner[k], H + .002), STONE); quad(lift(a, -.03), lift(b, -.03), lift(b, H + .002), lift(a, H + .002), STONE); } }
  const tex = asTexture(makeCanvas(256, 256, (g, w, h) => { g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const k = 172 + rnd() * 30; g.fillStyle = `rgb(${k},${k - 3},${k - 10})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); } grain(g, w, h, 34); }));
  const mat = weather(keepDry(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: .9, side: THREE.DoubleSide })), { amp: .24, freq: .5 });
  B.flush({ walk: { mat, far: 900, cast: false } });
}
