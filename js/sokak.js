/* Yenişehir'in sokak dokusu: kaldırım içi ağaç cepleri ve budanmış ağaçlar, rampalı bordürler, duraklar, trafolar, konteynerler,
   parkmetreler, yol okları, taralı alanlar ve köprü inişlerindeki ayırıcı adalar. Kutular Batch ile bölge başına birleştirilir
   (uzakta "mikro" katmanı kapanır), ağaçlar yakın / uzak iki ayrıntıda örneklidir. */
import * as THREE from 'three';
import { PI, sin, cos, abs, max, min, rng, atan2, hypot } from './utils.js';
import { net, roads, boulevard, viaducts } from './network.js';
import { BOULEVARD, TOWNS, WX, WZ } from './plan.js';
import { inTown, curbAt } from './land.js';
import { cornerDepth } from './corners.js';
import { obstacle } from './obstacles.js';
import { scatter, broad } from './scenery.js';
import { DETAIL_LAYER } from './reflections.js';
import { rgb, board } from './modern.js';
import { makeCanvas, asTexture } from './textures.js';

const FRAME = rgb('#3a3d42'), SOIL = rgb('#3d3026'), PAINT = rgb('#d8d6cc'), YELLOW = rgb('#e2b21c'), BLACK = rgb('#1c1d20'), STONE = rgb('#d8d4c8'), CONC = rgb('#b3afa6'), METAL = rgb('#9aa1a8'), GREEN = rgb('#2f5b45'), GREY = rgb('#8b9096'), WOOD = rgb('#8a6440'), GLASS = [.66, .82, .9], TACTILE = rgb('#c9a227'), RAMP = rgb('#948e83');
const HOME = ['yenisehir', 'yenidogu'];
const home = (x, z) => HOME.includes(TOWNS[inTown(x, z) - 1]?.id);
/** Kaldırım ağaçlarının gövdeleri [x, z]: levhalar (trafik.js) bunların dibine dikilmez. */
export const trunks = []; export const signs = [];

/* Budanmış şehir ağacı: düz gövde, ayrılan dallar ve oval taç oluşturan yaprak öbekleri (kır ağaçlarıyla aynı yaprak dili).
   İki taç biçimi: dar oval ve geniş. [x, y, z, yarıçap] */
const CROWNS = [
  [[0, 4.55, 0, .95], [.62, 3.85, .25, .78], [-.6, 3.95, -.3, .8], [.12, 3.45, -.66, .66], [-.22, 3.55, .7, .66], [.08, 5.25, .1, .68]],
  [[0, 4.3, 0, 1.0], [1.05, 3.9, .2, .82], [-1.0, 4.05, -.3, .84], [.2, 3.85, -1.05, .76], [-.25, 3.8, 1.05, .76], [.35, 4.95, .2, .72], [-.4, 4.85, -.2, .68]]];
const cityTree = (k, lo) => { const g = broad(61 + k, { trunk: [[0, -.3, 0], [.02, 1.5, 0], [0, 2.9, .02]], clumps: CROWNS[k], n: k ? 190 : 170, size: .27, flat: .92, r0: .13, dry: .05, lo }), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 1.12, c.getY(i) * 1.2, c.getZ(i) * .98); return g; };
/** Kesme çit: koyu iç kütle ve yüzeyini kaplayan yaprak kartları (1,9 m boy, +z boyunca). */
function hedge(seed, tint) {
  const r = rng(seed), p = [], nr = [], u = [], c = [], idx = [], W = .3, H = .5, L = .95, quad = (v, uv, col, n) => { const b = p.length / 3; for (let k = 0; k < 4; k++) { p.push(...v[k]); u.push(...uv[k]); nr.push(...n); c.push(...col); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const core = [.045 * tint[0], .08 * tint[1], .035], B = [[.05, .05], [.06, .05], [.06, .06], [.05, .06]], w = W * .66, h = H * .74, l = L * .80;
  quad([[-w, h, -l], [-w, h, l], [w, h, l], [w, h, -l]], B, core, [0, 1, 0]);
  for (const s of [-1, 1]) { quad([[s * w, 0, l * s], [s * w, 0, -l * s], [s * w, h, -l * s], [s * w, h, l * s]], B, core, [s, 0, 0]); quad([[-w * s, 0, l * s], [w * s, 0, l * s], [w * s, h, l * s], [-w * s, h, l * s]], B, core, [0, 0, s]); }
  const face = (n, at, count) => { for (let i = 0; i < count; i++) { const o = at(r() * 2 - 1, r()), a = new THREE.Vector3(r() - .5, r() - .5, r() - .5).cross(new THREE.Vector3(...n)).normalize(), b = new THREE.Vector3().crossVectors(new THREE.Vector3(...n), a), s = .15 + r() * .08, pt = (x, y) => [o[0] + (a.x * x + b.x * y) * s, o[1] + (a.y * x + b.y * y) * s, o[2] + (a.z * x + b.z * y) * s], sh = (.55 + .75 * o[1] / H) * (.85 + r() * .3);
    quad([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], [[.135, .135], [.995, .135], [.995, .995], [.135, .995]], [sh * tint[0], sh * tint[1], sh * tint[2]], [n[0] * .7, .7 + n[1] * .3, n[2] * .7]); } };
  face([0, 1, 0], (s, t) => [(t * 2 - 1) * W * .82, H - .07 + r() * .08, s * L * .94], 70);
  for (const d of [-1, 1]) { face([d, 0, 0], (s, t) => [d * (W - .09 + r() * .09), .12 + t * (H - .2), s * L * .92], 46); face([0, 0, d], (s, t) => [s * W * .7, .12 + t * (H - .2), d * (L - .17 + r() * .08)], 34); }
  const g = new THREE.BufferGeometry(), f = (name, a, s) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, s)); f('position', p, 3); f('normal', nr, 3); f('uv', u, 2); f('color', c, 3); g.setIndex(idx); return g;
}

export function buildSokak(C, textures) {
  const { B } = C, r = rng(3307), city = [], grid = new Map(), key = (x, z) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
  /** Donatıların birbirine ve yapılara girmemesi için ayrılan daireler. */
  const reserve = (x, z, rad) => { const k = key(x, z); (grid.get(k) || grid.set(k, []).get(k)).push({ x, z, rad }); };
  const free = (x, z, rad) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get(key(x + i * 16, z + j * 16)) || []) if (hypot(x - o.x, z - o.z) < rad + o.rad) return false; return true; };
  const q = {};
  /** (x, z) başka bir yolun asfaltında mı? */
  const onRoad = (x, z, pad) => { net.query(x, z, -1, q); return !q.over && abs(q.lat) < (q.road === boulevard.road ? q.road.offR[q.i] : q.road.hw) + pad; };
  /* s: yol boyunca (m), lat: gidiş yönünün sağı */
  const frame = (T, s) => { const i = T.idx(s), e = s - i * T.ds; return { i, x: T.px[i] + T.tx[i] * e, y: T.py[i], z: T.pz[i] + T.tz[i] * e, tx: T.tx[i], tz: T.tz[i] }; };
  const at = (T, s, lat, h = 0) => { const f = frame(T, s); return [f.x - f.tz * lat, f.y + h, f.z + f.tx * lat]; };
  /** Kaldırımdaki donatının çerçevesi: yerel +z yola bakar, x yol boyunca. */
  const place = (T, s, lat) => { const f = frame(T, s), sd = Math.sign(lat), x = f.x - f.tz * lat, z = f.z + f.tx * lat, y = f.y + curbAt(x, z), yaw = atan2(sd * f.tz, -sd * f.tx); B.at(x, y, z, yaw); return { x, y, z, yaw, wx: (lx, lz) => x + cos(yaw) * lx + sin(yaw) * lz, wz: (lx, lz) => z - sin(yaw) * lx + cos(yaw) * lz }; };
  const solid = (P, lx, lz, w, d, h) => obstacle(P.wx(lx, lz), P.wz(lx, lz), w / 2, d / 2, P.yaw, P.y - .5, h + .5);
  const lay = (key, p, c) => { B.at(0, 0, 0, 0); const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) >= 0, v = up ? p : [p[3], p[2], p[1], p[0]]; B.quad(key, v, v.map(a => [a[0], -a[2]]), c); };
  const flat = (key, T, s0, s1, l0, l1, h, c) => lay(key, [at(T, s0, l0, h), at(T, s0, l1, h), at(T, s1, l1, h), at(T, s1, l0, h)], c);

  const bv = boulevard.road, streets = roads.filter(T => T.style === 'city' && !T.village && HOME.includes(T.town?.id));
  /* --- Ayrılmış yerler: viyadük yan direkleri, yaya üst geçitleri, sokak lambaları --- */
  for (const v of viaducts) for (let d = -105; d <= 105; d += 30) for (const sd of [-1, 1]) { const p = at(bv, v.s + d, sd * (bv.offR[bv.idx(v.s + d)] + .6)); reserve(p[0], p[2], .9); }
  const feet = BOULEVARD.foot.map(([px, py]) => bv.query(WX(px), WZ(py), -1, {}).s);
  for (const s of feet) for (let d = -15; d <= 15; d += 2.5) for (const sd of [-1, 1]) { const off = bv.offR[bv.idx(s + d)]; for (const l of [off + 1, off + 2.4]) { const p = at(bv, s + d, sd * l); reserve(p[0], p[2], 1.3); } }
  for (const T of streets) for (let s = 21, n = T.id; s < T.length - 10; s += T.lampEvery, n++) { const p = at(T, s, (n & 1 ? -1 : 1) * (T.hw + .75)); reserve(p[0], p[2], 1.2); }
  /* levhalı duraklar (trafik.js ile aynı seçim): kabin levhanın yanında */
  const stops = [];
  for (const id of HOME) streets.filter(T => T.town.id === id && T.length > 140).sort((a, b) => b.length - a.length).slice(0, 2).forEach(T => { const s = T.length * .3; if (T.cross[T.idx(s)] > 18) stops.push([T, s + 5, T.hw + 2.1]); });
  for (let s = boulevard.i0 * bv.ds + 45, n = 0; s < boulevard.i1 * bv.ds - 20; s += 165, n++) { const sd = n & 1 ? -1 : 1; if (bv.cross[bv.idx(s)] > 16 && !feet.some(f => abs(f - s) < 22)) stops.push([bv, s, sd * (bv.offR[bv.idx(s)] + 1.9)]); }

  /* --- Otobüs durakları: camlı kabin, oturma sırası, levha --- */
  for (const [T, s, lat] of stops) { const P = place(T, s, lat);
    if (!free(P.x, P.z, 2) || onRoad(P.x, P.z, .4)) continue; reserve(P.x, P.z, 2.6);
    B.box('rail', 0, 1.35, -.75, 4, 2.1, .04, GLASS); for (const e of [-2, 2]) B.box('rail', e, 1.35, -.2, .04, 2.1, 1.1, GLASS);
    for (const e of [-2, 0, 2]) for (const z of e ? [-.76, .36] : [-.76]) B.box('mikro', e, 1.25, z, .08, 2.5, .08, FRAME);
    B.box('solid', 0, 2.55, -.15, 4.4, .12, 1.65, FRAME); B.box('glow', 0, 2.47, -.15, 3.4, .03, .12, [1, .93, .82]);
    B.box('mikro', 0, .46, -.45, 2.6, .07, .42, WOOD); B.box('mikro', 0, .82, -.68, 2.6, .26, .05, WOOD); for (const e of [-1.1, 1.1]) B.box('mikro', e, .22, -.45, .07, .44, .34, FRAME);
    board(B, C.atlas.text('DURAK', '#0f4c81', '#ffffff'), 0, 2.78, .66, 2, .25); solid(P, 0, -.75, 4.1, .16, 2.3); solid(P, -2, -.2, .14, 1.1, 2.3); solid(P, 2, -.2, .14, 1.1, 2.3); }

  /* --- Bulvarda yön tabelaları: oklar yapının gerçek yönünü gösterir --- */
  const TARGETS = [['mall', 'AVM MEYDANI'], ['hospital', 'DEVLET HASTANESİ'], ['school', 'OKUL KAMPÜSÜ'], ['park', 'ŞEHİR PARKI'], ['mosque', 'MERKEZ CAMİİ']].map(([type, name]) => [name, C.lots.find(L => L.type === type)]).filter(t => t[1]);
  for (let s = boulevard.i0 * bv.ds + 90, n = 0; s < boulevard.i1 * bv.ds - 60; s += 205, n++) for (const sd of [1, -1]) {
    let at0 = s + sd * 30; for (let k = 0; k < 16; k++, at0 += 6) { const p = at(bv, at0, sd * (bv.offR[bv.idx(at0)] + 2.1)); const hidden = viaducts.some(v => { for (let d = -105; d <= 105; d += 30) { const gap = (at0 - v.s - d) * sd; if (gap > -2 && gap < 16) return true; } return false; });      // sürücüyle tabela arasına direk girmesin
      if (bv.cross[bv.idx(at0)] >= 14 && !hidden && !viaducts.some(v => abs(at0 - v.s) < 8) && free(p[0], p[2], 1.6) && !onRoad(p[0], p[2], .6)) break; }      // dolu yere denk gelirse biraz ileri kayar
    const f = frame(bv, at0), lat = sd * (bv.offR[f.i] + 2.1), x = f.x - f.tz * lat, z = f.z + f.tx * lat, dx = f.tx * sd, dz = f.tz * sd;
    if (!free(x, z, 1.6) || onRoad(x, z, .6)) continue;
    const rows = TARGETS.map(([name, L]) => { const vx = L.x - x, vz = L.z - z, fwd = vx * dx + vz * dz, rt = -vx * dz + vz * dx; return { name, fwd, e: hypot(vx, vz), arrow: abs(rt) < fwd * .3 ? '↑' : rt > 0 ? '→' : '←' }; }).filter(t => t.fwd > 25).sort((a, b) => a.e - b.e).slice(0, 3);
    if (!rows.length) continue; reserve(x, z, 2.2); signs.push({ x, z, s: at0, sd });
    const y = f.y + curbAt(x, z); B.at(x, y, z, atan2(-dx, -dz));
    for (const e of [-1.35, 1.35]) B.box('mikro', e, 1.6, -.06, .1, 3.2, .1, METAL, 'Y');
    const H = rows.length * .44 + .14; B.box('solid', 0, 2.35 + H / 2, -.03, 3.5, H, .05, rgb('#1d4f8c'));
    rows.forEach((t, k) => board(B, C.atlas.text(t.arrow + '   ' + t.name, '#1d4f8c', '#ffffff'), 0, 2.35 + H - .07 - .22 - k * .44, .012, 3.36, .42));
    for (const e of [-1.35, 1.35]) obstacle(x + cos(atan2(-dx, -dz)) * e, z - sin(atan2(-dx, -dz)) * e, .1, .1, 0, y - .5, 3.4); }

  /* --- Ağaç cepleri: ızgara çerçeveli toprak kare --- */
  const pit = (x, y, z, yaw) => { B.at(x, y, z, yaw); B.box('mikro', 0, .006, 0, 1.2, .008, 1.2, SOIL, 'Y');
    for (const e of [-.66, .66]) { B.box('mikro', e, .016, 0, .12, .03, 1.44, FRAME, 'Y'); B.box('mikro', 0, .016, e, 1.2, .03, .12, FRAME, 'Y'); }
    for (const e of [-.4, -.24, .24, .4]) B.box('mikro', e, .016, 0, .045, .016, 1.2, FRAME, 'Y'); };
  const trunk = (x, y, z) => { trunks.push([x, z]); obstacle(x, z, .15, .15, 0, y - .5, 3.5); };
  /* arsaların döşeli ön bahçelerindeki ağaçlar (yenisehir.js toplar) */
  for (const t of C.pits) { if (!free(t.x, t.z, .7)) continue; reserve(t.x, t.z, 1.4); pit(t.x, t.y, t.z, t.yaw); city.push({ x: t.x, y: t.y, z: t.z, r: r() * 6.3, s: t.s }); trunk(t.x, t.y, t.z); }
  const shady = lot => lot && ['site', 'school', 'hospital', 'mosque', 'park'].includes(lot.type);
  const nearLot = (x, z) => { let best = null, bd = 30; for (const L of C.lots) { const dx = x - L.x, dz = z - L.z, c = L.f.c, s = L.f.s, e = hypot(max(0, abs(c * dx - s * dz) - L.w / 2), max(0, abs(s * dx + c * dz) - L.d / 2)); if (e < bd) { bd = e; best = L; } } return best; };
  const row = (T, from, to, step, latAt) => { for (const sd of [-1, 1]) for (let s = from; s < to; s += step) { const i = T.idx(s); if (T.cross[i] < 11) continue; const lat = sd * latAt(i), p = at(T, s, lat), [x, , z] = p;
      if (!home(x, z) || !free(x, z, .9) || onRoad(x, z, .5) && q.road !== T) continue; if (cornerDepth(x, z, 1) < 1e3 || T === bv && signs.some(g => g.sd === sd && (g.s - s) * sd > -3 && (g.s - s) * sd < 18)) continue;                                        // köşe yayının kamasında ağaç olmaz
      const f = frame(T, s), y = f.y + curbAt(x, z), far = at(T, s, lat + sd * 6), shade = shady(nearLot(far[0], far[2])); if (!shade && (s / step | 0) % 7 === 3) continue;
      reserve(x, z, 1.2); pit(x, y, z, atan2(-f.tz, f.tx)); trunk(x, y, z);
      city.push({ x, y, z, r: r() * 6.3, s: (shade ? 1.14 : .95) + r() * .1 }); } };

  /* --- Kaldırım üstü kutular: trafo, dağıtım kutusu, konteyner, parkmetre --- */
  for (const T of streets) { let n = T.id;
    for (let s = 33; s < T.length - 20; s += 57, n++) { const i = T.idx(s); if (T.cross[i] < 12) continue; const sd = n & 2 ? 1 : -1, kind = n % 4, lat = sd * (T.hw + (kind === 3 ? .55 : 2.6)), P = place(T, s, lat);
      if (!home(P.x, P.z) || !free(P.x, P.z, 1.2) || onRoad(P.x, P.z, .4) && q.road !== T) continue; reserve(P.x, P.z, 1.4);
      if (kind === 0) { B.box('solid', 0, .08, 0, 2, .16, 1.3, CONC, 'Y'); B.box('solid', 0, .95, 0, 1.8, 1.6, 1.1, GREEN, 'Y'); B.box('mikro', 0, 1.8, 0, 1.9, .1, 1.2, FRAME); for (let k = 0; k < 6; k++) for (const e of [-.45, .45]) B.box('mikro', e, .55 + k * .16, .56, .6, .05, .02, BLACK); B.box('mikro', 0, 1.45, .57, .26, .24, .012, YELLOW); solid(P, 0, 0, 2, 1.3, 1.8); }
      else if (kind === 1) { for (const [e, h] of [[-.45, 1.25], [.4, .95]]) { B.box('solid', e, h / 2, 0, .72, h, .4, GREY, 'Y'); B.box('mikro', e, h + .03, 0, .78, .06, .46, FRAME); B.box('mikro', e, h / 2, .21, .02, h - .1, .012, FRAME); } solid(P, 0, 0, 1.7, .45, 1.25); }
      else if (kind === 2) { for (const e of [-.95, .95]) { B.box('solid', e, .75, 0, 1.6, 1.05, 1.0, e < 0 ? GREEN : rgb('#2b4a6b'), 'Y'); B.box('mikro', e, 1.32, -.04, 1.68, .09, 1.1, FRAME); for (const x of [-.6, .6]) for (const z of [-.35, .35]) B.box('mikro', e + x, .11, z, .14, .22, .14, BLACK); } solid(P, 0, 0, 3.5, 1.05, 1.4); }
      else { B.box('mikro', 0, .55, 0, .09, 1.1, .09, FRAME, 'Y'); B.box('mikro', 0, 1.3, 0, .28, .42, .2, GREY); B.box('glow', 0, 1.38, .105, .18, .12, .01, [.4, .9, .6]); solid(P, 0, 0, .28, .2, 1.5); } } }

  row(bv, boulevard.i0 * bv.ds + 8, boulevard.i1 * bv.ds - 8, 10, i => bv.offR[i] + .95);
  for (const T of streets) row(T, 12, T.length - 12, 11.5, () => T.hw + 1);

  /* --- Yaya geçitlerinde rampalı bordür ve sarı kılavuz şeridi; kavşak öncesi yön okları --- */
  const crossings = T => { const out = []; for (let i = 1; i < T.N - 1; i++) if (T.cross[i] < 0 && T.cross[i] <= T.cross[i - 1] && T.cross[i] < T.cross[i + 1]) out.push(i * T.ds); return out; };
  /** Bu noktanın yakınında T'den başka bir yolun asfaltı (ya da köşe yayı) var mı? Verev kavşakta geçidin ucu öteki yola taşar. */
  const oq = {}, others = [...streets, ...roads.filter(S => S.style !== 'city' && !S.village)],       // inen rampalar ve ana yollar da asfalttır
    crossed = (T, x, z) => others.some(S => { if (S === T || S.gap(x, z) > 20) return false; S.query(x, z, -1, oq); return !oq.over && abs(oq.lat) < (S.style === 'city' ? S.hw : S === bv || S.walks?.[oq.i] ? (oq.lat > 0 ? S.offR : S.offL)[oq.i] : S.paved[oq.i] + (oq.lat > 0 ? S.padR : S.padL)[oq.i]) + 2.4; });
  const ramp = (T, s, sd, curb) => { const a = at(T, s, sd * (curb + .5)), H = curbAt(a[0], a[2]); if (!home(a[0], a[2]) || crossed(T, a[0], a[2])) return;
    for (const e of [-1.3, 0, 1.3]) { const p = at(T, s + e, sd * (curb + .2)); if (cornerDepth(p[0], p[2]) < .9) return; }
    /* iki parça: bordür taşının yüzünü eğik bir dil örter, üstü döşemeyle düz gider; taş hiçbir yerden delip çıkmaz */
    for (const [l0, h0, l1, h1] of [[-.16, .006, 0, H + .008], [0, H + .008, .5, H + .012]]) lay('solid', [at(T, s - 1.3, sd * (curb + l0), h0), at(T, s + 1.3, sd * (curb + l0), h0), at(T, s + 1.3, sd * (curb + l1), h1), at(T, s - 1.3, sd * (curb + l1), h1)], RAMP);
    lay('paint', [at(T, s - 1.3, sd * (curb + .5), H + .016), at(T, s + 1.3, sd * (curb + .5), H + .016), at(T, s + 1.3, sd * (curb + .85), H + .016), at(T, s - 1.3, sd * (curb + .85), H + .016)], TACTILE); };
  /** Yol oku: (s, lat)'ta, way yönünde; turn: 0 düz, 1 sağa. */
  const arrow = (T, s, lat, way, turn) => { const tri = (a, b, c) => lay('paint', [a, b, c, c], PAINT), P = (u, v, h = .016) => at(T, s + way * u, lat + way * v, h);
    lay('paint', [P(-2, -.09), P(-2, .09), P(turn ? .5 : .7, .09), P(turn ? .5 : .7, -.09)], PAINT);
    if (turn) { lay('paint', [P(.32, .09), P(.32, .55), P(.5, .55), P(.5, .09)], PAINT); tri(P(-.05, .5), P(.41, 1.05), P(.87, .5)); } else tri(P(.6, -.4), P(.6, .4), P(2.1, 0)); };
  for (const T of streets) for (const s of crossings(T)) { for (const e of [-8.1, 8.1]) { const x = s + e; if (x < 3 || x > T.length - 3) continue; for (const sd of [-1, 1]) ramp(T, x, sd, T.hw); }
    for (const way of [1, -1]) { const x = s - way * 19; if (x < 6 || x > T.length - 6 || T.cross[T.idx(x)] < 12) continue; const a = at(T, x, 0); if (home(a[0], a[2])) arrow(T, x, way * T.lane, way, 0); } }
  const under = s => viaducts.some(v => abs(s - v.s) < v.half + 14), near = s => viaducts.some(v => abs(s - v.s) < v.half + 52);
  for (const s of crossings(bv)) { if (s < boulevard.i0 * bv.ds || s > boulevard.i1 * bv.ds) continue; const round = boulevard.rounds.some(v => abs(v.s - s) < 12);
    if (!round) for (const e of [-8.1, 8.1]) for (const sd of [-1, 1]) ramp(bv, s + e, sd, bv.offR[bv.idx(s + e)]);
    for (const way of [1, -1]) { const x = s - way * (round ? 30 : 21); if (bv.cross[bv.idx(x)] < 12) continue;
      if (under(x)) { arrow(bv, x, way * 9.95, way, 0); arrow(bv, x, way * 13.15, way, 1); } else { arrow(bv, x, way * 2.9, way, 0); arrow(bv, x, way * 6.3, way, 0); arrow(bv, x, way * 9.7, way, near(x) ? 0 : 1); if (near(x)) arrow(bv, x, way * 13.1, way, 1); } } }

  /* --- Döner kavşağa giren sokaklarda taralı ayırıcı ada --- */
  for (const v of boulevard.rounds) for (const T of streets) { const w = T.query(v.x, v.z, -1, {}); if (abs(w.lat) > 6 || w.over > 4) continue;
    for (const e of [-1, 1]) { const tip = w.s + e * 30; if (tip < 4 || tip > T.length - 4) continue;
      for (const l of [-1, 1]) lay('paint', [at(T, w.s + e * 17, l * 1.15, .015), at(T, tip, 0, .015), at(T, tip, 0, .015), at(T, w.s + e * 17, l * .99, .015)], PAINT);
      for (let d = 18; d < 28; d += 1.6) { const h = 1.05 * (30 - d) / 13; lay('paint', [at(T, w.s + e * d, -h, .015), at(T, w.s + e * (d + .9), h, .015), at(T, w.s + e * (d + 1.35), h, .015), at(T, w.s + e * (d + .45), -h, .015)], PAINT); }
      const a = at(T, w.s + e * 16.6, 0); if (!onRoad(a[0], a[2], -10)) { B.at(a[0], a[1], a[2], atan2(e * T.tx[w.i], e * T.tz[w.i])); B.box('mikro', 0, .5, 0, .1, 1, .1, METAL, 'Y'); for (let k = 0; k < 4; k++) B.box('mikro', -.36 + k * .24, 1.1, 0, .24, .42, .05, k & 1 ? BLACK : YELLOW); } } }

  /* --- 1 Nisan ve Varol inişleri: ayrılma noktasında taralı ada, kavisli burun, ok levhaları ve yansıtıcı dubalar --- */
  for (const R of roads.filter(T => T.ramp)) { const host = R.ends[0], h = {}, pts = [];
    for (let s = 0; s < R.length * .7; s += 3) { const f = frame(R, s), w = host.query(f.x, f.z, -1, h), side = Math.sign(w.lat) || 1, edge = (side > 0 ? host.offR : host.offL)[w.i] - .5, inner = abs(w.lat) - R.hw; if (inner - edge > 7) break;
      if (inner - edge > .15) { const n = at(R, s, 0), hp = at(host, w.s, 0), dx = hp[0] - n[0], dz = hp[2] - n[2], lat = -dx * f.tz + dz * f.tx, sr = Math.sign(lat) || 1; pts.push({ a: at(host, w.s, side * edge, .02), b: at(R, s, sr * (R.hw - .15), .02), gap: inner - edge }); } }
    for (let k = 0; k + 1 < pts.length; k++) { const p = pts[k], n = pts[k + 1], mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      lay('asph', [p.a, p.b, n.b, n.a], [.035, .037, .042]);
      /* u: yanlamasına (0 ana yol, 1 rampa), t: boyuna; kenar çizgileri 18 cm, taramalar eğik ve aralıklı */
      const P = (u, t, h = .012) => { const c = mid(mid(p.a, n.a, t), mid(p.b, n.b, t), u); return [c[0], c[1] + h, c[2]]; }, e = min(.3, .18 / max(p.gap, .2));
      for (const [u, v] of [[0, e], [1 - e, 1]]) lay('paint', [P(u, 0), P(v, 0), P(v, 1), P(u, 1)], PAINT);
      /* trafiği iki yana yönlendiren V biçimli taramalar */
      if (p.gap > 2) for (const [u, v] of [[e, .5], [1 - e, .5]]) lay('paint', [P(u, 0, .016), P(v, .6, .016), P(v, .9, .016), P(u, .3, .016)], PAINT);
      else if (p.gap > .7) lay('paint', [P(e, 0, .016), P(1 - e, .7, .016), P(1 - e, 1, .016), P(e, .3, .016)], PAINT);
      const m = mid(mid(p.a, p.b, .5), mid(n.a, n.b, .5), .5);
      if (p.gap > .8 && p.gap < 5.5) { B.at(m[0], m[1], m[2], 0); B.cyl('mikro', 0, 0, 0, .09, .07, .8, FRAME, 8); B.box('glow', 0, .72, 0, .16, .12, .16, [1, .72, .1]); } }                        // plastik duba: araca engel olmaz
    const nose = pts.find(p => p.gap > 4) || pts.at(-1);
    if (nose) { const x = (nose.a[0] + nose.b[0]) / 2, y = (nose.a[1] + nose.b[1]) / 2, z = (nose.a[2] + nose.b[2]) / 2, w = host.query(x, z, -1, h), yaw = atan2(-w.tx, -w.tz);
      B.at(x, y, z, yaw); B.cyl('solid', 0, 0, 0, 1.25, 1.1, .22, STONE, 20); B.cyl('solid', 0, .22, 0, .08, .08, 1, METAL, 8);
      for (let k = 0; k < 6; k++) for (const [dy, o] of [[0, 0], [.14, .14], [.28, .28]]) if (k % 2 === 0) B.box('mikro', -.75 + k * .3 + o - .14, 1.3 + dy * 1.4, 0, .16, .2, .08, YELLOW);
      B.box('solid', 0, 1.5, -.05, 1.9, .9, .05, BLACK); obstacle(x, z, 1.1, 1.1, yaw, y - .5, 2.2); } }

  /* --- Asfaltta döküm rögar kapakları ve bordür dibinde yağmur mazgalları --- */
  const iron = (draw, w, h) => new THREE.MeshStandardMaterial({ map: asTexture(makeCanvas(w, h, draw)), transparent: false, alphaTest: .5, metalness: .65, roughness: .42, envMapIntensity: 1.2, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const lid = iron((g, w, h) => { g.clearRect(0, 0, w, h); const c = w / 2, ring = (rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, rad, 0, 7); g.fill(); }; ring(c, '#57544f'); ring(c - 9, '#1d1e20'); ring(c - 13, '#45433f'); g.strokeStyle = '#26272a'; g.lineWidth = 6; for (let y = 22; y < h - 18; y += 17) for (let x = 18 + (y % 34 ? 8 : 0); x < w - 18; x += 17) if (hypot(x - c, y - c) < c - 24) { g.beginPath(); g.moveTo(x - 5, y - 4); g.lineTo(x + 5, y + 4); g.stroke(); } ring(9, '#232427'); }, 128, 128);
  const grate = iron((g, w, h) => { g.fillStyle = '#4a4844'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b0c0d'; for (let y = 12; y < h - 14; y += 18) g.fillRect(12, y, w - 24, 9); }, 64, 128);
  const lids = [], grates = [];
  const iz = (T, from, to, hw) => { for (let s = from, n = T.id | 0; s < to; s += 27, n++) { const i = T.idx(s); if (T.cross[i] < 7) continue; const sd = n & 1 ? 1 : -1;
      const a = at(T, s, sd * (T === bv ? under(s) ? 10 : 6.6 : n % 3 ? T.lane * .55 : .5), .004); if (home(a[0], a[2]) && !(onRoad(a[0], a[2], 0) && q.road !== T)) lids.push({ x: a[0], y: a[1], z: a[2], r: r() * 6.3, s: 1 });
      const j = T.idx(s + 11); if (T.cross[j] < 7) continue; const l = -sd * (hw(j) - .3), b = at(T, s + 11, l, .004), f = frame(T, s + 11); if (home(b[0], b[2])) grates.push({ x: b[0], y: b[1], z: b[2], r: atan2(f.tx, f.tz), s: 1 }); } };
  for (const T of streets) iz(T, 17, T.length - 12, () => T.hw);
  iz(bv, boulevard.i0 * bv.ds + 20, boulevard.i1 * bv.ds - 20, i => bv.offR[i]);
  scatter(new THREE.CircleGeometry(.36, 20).rotateX(-PI / 2), lid, lids, { cell: 120, far: 110, cast: false, layer: DETAIL_LAYER, name: 'rogar' });
  scatter(new THREE.PlaneGeometry(.42, .8).rotateX(-PI / 2), grate, grates, { cell: 120, far: 110, cast: false, layer: DETAIL_LAYER, name: 'mazgal' });

  /* --- Ağaçlar ve çitler: yakında sık yapraklı, uzakta sade --- */
  for (const t of C.trees) { const y = t.y ?? 0; city.push({ x: t.x, y, z: t.z, r: r() * 6.3, s: t.s * 1.12 }); obstacle(t.x, t.z, .18 * t.s, .18 * t.s, 0, y - .5, 3); }
  const mat = new THREE.MeshStandardMaterial({ map: textures.leafTex, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: .92 });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .9, .7) * (.08 + aLamp * .09);'); };      // sokak ışığı yaprağa vurur
  mat.customProgramCacheKey = () => 'budama';
  CROWNS.forEach((_, k) => { const list = city.filter((t, i) => i % 3 === 0 ? k === 1 : k === 0); if (!list.length) return;
    scatter(cityTree(k, false), mat, list, { cell: 120, far: 150, fade: false, name: 'agac' }); scatter(cityTree(k, true), mat, list, { cell: 120, near: 150, far: 900, cast: false, name: 'agacUzak' }); });
  for (const [red, tint] of [[false, [.9, 1.55, .9]], [true, [1.4, 1.3, .8]]]) { const list = C.hedges.filter(h => !!h.red === red); if (list.length) scatter(hedge(red ? 8 : 7, tint), mat, list, { cell: 120, far: 320, cast: false, name: 'cit' }); }
  return { trees: city.length, stops: stops.length };
}
