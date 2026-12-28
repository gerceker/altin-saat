/* Yenişehir: modern şehir. Adalar yol ağından ölçülür (her ızgara gözünde sığan en büyük dikdörtgen), sonra her adaya bir yapı düşer:
   bulvar boyunca cam plazalar, AVM ve meydanı, hastane, okul, cami, park, istasyon, duvarlı rezidans siteleri ve apartmanlar.
   Bütün yapılar kendi arsasının çerçevesinde çizilir: +z yola bakan yüz. */
import * as THREE from 'three';
import { PI, sin, cos, abs, max, min, floor, hypot, rng } from './utils.js';
import { TOWNS, WX, WZ, SCALE } from './plan.js';
import { inTown } from './land.js';
import { roofs } from './scene.js';
import { buildViaducts } from './viaduct.js';
import { buildSokak } from './sokak.js';
import { benches, bins, parkedCars } from './city.js';
import { scatter } from './scenery.js';
import { weather } from './textures.js';
import { DETAIL_LAYER } from './reflections.js';
import { modernKit, Frame, rgb, mul, ground, disc, drum, block, curtain, crown, board, flagIcon, CURTAIN, BANDS, GRID, FINS, LOBBY } from './modern.js';
import { buildBoulevard } from './boulevard.js';

/** Harita ekranındaki alt bölge adları: { name, x, z }. */
export const districts = [];
/** Okul önü: levhalar (trafik.js) { x, z }. */
export const schoolZones = [];
/** Direksiz ışıklar (kanopi, refüj lambası): streetlights.js'e gider. */
export const extraLamps = [];
export const stats = { lots: 0, towers: 0, sites: 0 };

const G = 9 - .11;                                                                  // zemin döşemesinin kotu (kaldırımın biraz altında)
const STONE = rgb('#cfc8ba'), CONC = rgb('#a9a6a0'), DARK = rgb('#2b2d31'), WHITE = rgb('#e6e4de'), PAVE = rgb('#c3bfb6'), GRANITE = rgb('#8f8b86'), LAWN = rgb('#6d8f45'), ASPH = rgb('#3d3f43'), PAINT = rgb('#d8d6cc'), WOOD = rgb('#8a6440'), METAL = rgb('#9aa0a6');
const TINTS = ['#5b7f9c', '#3f6a84', '#6d8f8e', '#8f7658', '#515c70', '#7c97ae', '#355566', '#93a3ad'].map(rgb);
const PLAZAS = ['MAVİ KULE', 'LODOS PLAZA', 'YAKAMOZ İŞ MERKEZİ', 'ARMONİ KULE', 'MERİDYEN PLAZA', 'PUSULA KULE', 'İMBAT İŞ MERKEZİ', 'KEHRİBAR PLAZA', 'ÇINAR KULE', 'DENİZATI PLAZA', 'POYRAZ İŞ MERKEZİ', 'SEDEF KULE', 'ATLAS PLAZA', 'ZEYTİN KULE', 'MARTI İŞ MERKEZİ', 'NİLÜFER PLAZA', 'KARANFİL KULE', 'YUNUS PLAZA', 'SAFİR İŞ MERKEZİ', 'TOPAZ KULE', 'ERGUVAN PLAZA', 'LAVİNYA KULE', 'AKARSU PLAZA', 'ŞAFAK İŞ MERKEZİ'];
const SITES = ['GÜNEŞ PARK REZİDANS', 'MAVİ BAHÇE EVLERİ', 'KÖRFEZ KONAKLARI', 'LALE VADİSİ SİTESİ', 'YEŞİL KORU REZİDANS', 'DENİZ YILDIZI SİTESİ', 'PALMİYE PARK EVLERİ', 'ÇINARALTI KONUTLARI', 'YAKUT REZİDANS', 'ADA MANZARA SİTESİ', 'GÖKKUŞAĞI EVLERİ', 'ZERAFET KONAKLARI', 'BADEMLİ BAHÇE SİTESİ', 'SEDİR EVLERİ'];

const SHOPS = ['ECZANE', 'PASTANE', 'MARKET', 'KUAFÖR', 'OPTİK', 'KAHVE', 'ÇİÇEKÇİ', 'FIRIN', 'KIRTASİYE', 'BANKA', 'EMLAK', 'RESTORAN'];

/* --- Arsalar --- */
function findLots(id, { angle, at, u, v }, kr, mr, vacant) {
  const th = angle * PI / 180, c = cos(th), s = sin(th), town = TOWNS.findIndex(t => t.id === id) + 1, out = [], STEP = 2;
  const NX = floor(u * SCALE / STEP), NZ = floor(v * SCALE / STEP), H = new Int16Array(NX);
  for (let m = mr[0]; m <= mr[1]; m++) for (let k = kr[0]; k <= kr[1]; k++) {
    const uc = u * (k + .5), vc = v * (m + .5), px = at[0] + c * uc - s * vc, py = at[1] + s * uc + c * vc, X = WX(px), Z = WZ(py);
    let best = null, area = 0; H.fill(0);
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) { const lx = (i + .5 - NX / 2) * STEP, lz = (j + .5 - NZ / 2) * STEP, x = X + c * lx - s * lz, z = Z + s * lx + c * lz;
        H[i] = inTown(x, z) === town && vacant(town, x, z, 1, 1, 0) ? H[i] + 1 : 0; }
      /* satır altı en büyük dikdörtgen (yığınla) */
      const st = []; for (let i = 0; i <= NX; i++) { const h = i < NX ? H[i] : 0; let from = i; while (st.length && st.at(-1)[1] >= h) { const [i0, hh] = st.pop(), a = (i - i0) * hh; if (a > area) { area = a; best = [i0, i, j - hh + 1, j + 1]; } from = i0; } st.push([from, h]); }
    }
    if (!best) continue;
    const [i0, i1, j0, j1] = best, w = (i1 - i0) * STEP - 2.4, d = (j1 - j0) * STEP - 2.4; if (w < 9 || d < 9) continue;
    const lx = ((i0 + i1) / 2 - NX / 2) * STEP, lz = ((j0 + j1) / 2 - NZ / 2) * STEP, x = X + c * lx - s * lz, z = Z + s * lx + c * lz, south = m >= 0;
    out.push({ id, k, m, w, d, x, z, px: x / SCALE + 512, py: z / SCALE + 512, f: new Frame(x, G, z, -th + (south ? PI : 0)), type: null });
  }
  return out;
}

/** Arsanın içinde küçük bir arsa: (lx, lz) merkezli, turn kadar dönük. build çağrısından sonra çizim çerçevesi geri döner. */
function within(C, L, lx, lz, w, d, turn, build) {
  const f = new Frame(L.f.wx(lx, lz), L.f.y, L.f.wz(lx, lz), L.f.yaw + turn);
  C.B.at(f.x, f.y, f.z, f.yaw); build(C, { ...L, w, d, f }); C.B.at(L.f.x, L.f.y, L.f.z, L.f.yaw);
}

/* --- Ortak parçalar --- */
const tree = (L, lx, lz, s = .8) => L.trees.push({ x: L.f.wx(lx, lz), y: L.f.y, z: L.f.wz(lx, lz), s });
/** Döşeli zemindeki ağaç: ızgaralı cepte budanmış (sokak.js kurar). */
const potted = (C, L, lx, lz, s = .9) => C.pits.push({ x: L.f.wx(lx, lz), z: L.f.wz(lx, lz), y: L.f.y + .02, yaw: L.f.yaw, s });
/** Dükkân tentesi: öne eğik bez ve saçak. */
function awning(B, x, z, w, c) { B.quad('mikro', [[x - w / 2, 2.35, z + 1.25], [x + w / 2, 2.35, z + 1.25], [x + w / 2, 2.75, z], [x - w / 2, 2.75, z]], [[0, 0], [w, 0], [w, 1], [0, 1]], c); B.quad('mikro', [[x - w / 2, 2.75, z], [x + w / 2, 2.75, z], [x + w / 2, 2.35, z + 1.25], [x - w / 2, 2.35, z + 1.25]], [[0, 0], [w, 0], [w, 1], [0, 1]], mul(c, .6)); B.box('mikro', x, 2.27, z + 1.25, w, .17, .03, c); for (const e of [-w / 2 + .06, w / 2 - .06]) B.tube('mikro', [x + e, 1.95, z], [x + e, 2.34, z + 1.22], .025, DARK); }
const car = (C, L, lx, lz, turn, color) => { const p = L.f.at(lx, lz, .02, turn); p.c = new THREE.Color(color || C.pick(['#e8e8e6', '#1f2226', '#8b9096', '#a3181c', '#1d3f6e', '#c9cbcd', '#40454b', '#e8e8e6', '#5a6a52'])); C.cars.push(p); L.f.solid(lx, lz, abs(cos(turn)) * 1.9 + abs(sin(turn)) * 4.2, abs(cos(turn)) * 4.2 + abs(sin(turn)) * 1.9, 1.5); };
const bench = (C, L, lx, lz, turn = 0) => { C.benches.push(L.f.at(lx, lz, .02, turn)); L.f.solid(lx, lz, abs(cos(turn)) * 1.9 + abs(sin(turn)) * .6, abs(cos(turn)) * .6 + abs(sin(turn)) * 1.9, .8); };
const bollard = (C, L, lx, lz) => C.bollards.push(L.f.at(lx, lz, 0));
/** Taş saksı içinde kesme çit. */
function planter(C, f, lx, lz, w = 2.2) { C.B.box('solid', lx, .32, lz, w, .64, 1, GRANITE, 'Y'); const n = max(1, Math.round(w / 1.8)); for (let k = 0; k < n; k++) { const x = lx - w / 2 + (k + .5) * w / n; C.hedges.push({ x: f.wx(x, lz), y: f.y + .6, z: f.wz(x, lz), r: f.yaw + PI / 2, s: (w / n - .15) / 1.9 }); } f.solid(lx, lz, w, 1, 1); }
/** Araç park sırası: (x0 → x1) boyunca bölmeler; doluluk oranında araba. */
function parking(C, L, x0, x1, z, turn, fill = .55) { const B = C.B, n = floor((x1 - x0) / 2.8); for (let i = 0; i <= n; i++) ground(B, 'paint', x0 + i * 2.8 - .06, z - 2.6, x0 + i * 2.8 + .06, z + 2.6, .07, PAINT); for (let i = 0; i < n; i++) if (C.r() < fill) car(C, L, x0 + i * 2.8 + 1.4, z, turn + (C.r() - .5) * .04); }
/** Çevre duvarı ya da çiti: taş etek, üstünde demir parmaklık; gaps: kenar boyunca [başlangıç, bitiş] açıklıklar. */
function wall(C, L, ax, az, bx, bz, { base = 1, bar = 1.1, gaps = [], color = STONE } = {}) {
  const B = C.B, len = hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, along = abs(ux) > abs(uz);
  const cuts = [[0, 0], ...gaps, [len, len]].sort((a, b) => a[0] - b[0]);
  for (let g = 0; g + 1 < cuts.length; g++) { const s0 = cuts[g][1], s1 = cuts[g + 1][0]; if (s1 - s0 < .5) continue; const m = (s0 + s1) / 2, l = s1 - s0, x = ax + ux * m, z = az + uz * m, w = along ? l : .36, d = along ? .36 : l;
    if (base) B.box('solid', x, base / 2, z, w, base, d, color, 'Y'); B.box('fine', x, base + bar - .06, z, along ? l : .07, .07, along ? .07 : l, DARK);
    for (let s = s0 + .2; s < s1; s += .55) B.box('fine', ax + ux * s, base + bar / 2 - .03, az + uz * s, .045, bar, .045, DARK, 'yY');
    for (let s = s0; s <= s1; s += 4.5) B.box('solid', ax + ux * s, (base + bar) / 2, az + uz * s, .42, base + bar + .1, .42, color, 'Y');
    L.f.solid(x, z, w, d, base + bar); } }
/** Giriş takı: iki taş ayak, üstünde adlı kiriş. */
function gate(C, L, x, z, width, name) { const B = C.B; for (const sd of [-1, 1]) { B.box('solid', x + sd * (width / 2 + .7), 2.6, z, 1.3, 5.2, 1.3, STONE, 'Y'); B.box('glow', x + sd * (width / 2 + .7), 3.4, z + .68, .3, .5, .08, [.95, .8, .5]); L.f.solid(x + sd * (width / 2 + .7), z, 1.3, 1.3, 5.2); }
  B.box('solid', x, 5.6, z, width + 2.9, .9, 1.1, DARK); const rc = C.atlas.text(name, '#2b2d31', '#f1e3bd'); board(B, rc, x, 5.6, z + .57, min(width + 1, 9), min(width + 1, 9) / 8); board(B, rc, x, 5.6, z - .57, min(width + 1, 9), min(width + 1, 9) / 8, PI); }
/** Yerde yatan yol şeridi (çapraz da olabilir). */
function path(B, ax, az, bx, bz, w, y, c, key = 'pave') { const l = hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * w / 2, nz = (bx - ax) / l * w / 2, P = [[ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz]]; B.quad(key, P, P.map(p => [p[0], -p[2]]), c); }
/** Süs havuzu: taş kenar, su, ortada fıskiye. */
function pool(C, L, x, z, r) { const B = C.B; drum(B, 'solid', x, z, r + .35, 0, .5, STONE, 32); disc(B, 'water', x, z, 0, r, .53, rgb('#2a6470'), 32); disc(B, 'solid', x, z, r, r + .35, .52, STONE, 32); B.cyl('solid', x, .3, z, .5, .35, 1.1, STONE, 10); B.cyl('rail', x, 1.4, z, .12, .04, 1.3, [.8, .9, 1], 8); L.f.solid(x, z, r * 1.6, r * 1.6, .6); }

/** Kat silmeleri: her döşeme hizasında duvardan taşan ince kuşak, en üstte daha derin korniş. */
function cornices(B, x, z, w, d, y0, fh, floors, c) { for (let k = 0; k < floors; k++) B.box('solid', x, y0 + k * fh, z, w + .24, .13, d + .24, c); B.box('solid', x, y0 + floors * fh - .14, z, w + .72, .28, d + .72, c); }
/** Zemin kat kolonları: camlı girişi vitrin bölmelerine ayırır (ön ve arka yüz). */
function pilasters(B, x, z, w, d, h, bay, c) { const n = max(1, Math.round(w / bay)); for (const sd of [-1, 1]) for (let k = 0; k <= n; k++) { const px = x - w / 2 + .24 + k * (w - .48) / n; B.box('solid', px, h / 2, z + sd * (d / 2 - .24), .44, h, .44, c, 'yY'); B.box('solid', px, .18, z + sd * (d / 2 - .24), .56, .36, .56, mul(c, .7), 'Y'); } }

/* --- Plaza adası: kolonlu lobi üstünde cam kule --- */
function plaza(C, L) {
  const { B, r } = C, { w, d, f } = L, n = w >= 92 ? 3 : w >= 56 ? 2 : 1, gap = 8, sw = (w - gap * (n - 1)) / n, pd = min(34, d - 8), front = d / 2 - min(9, d - pd);
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, PAVE);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + sw / 2 + i * (sw + gap), rec = 2.6, lz = front - rec - (pd - rec) / 2, tint = C.pick(TINTS), lw = sw - 1.2;
    block(B, cx, lz, lw, pd - rec, 0, 8.2, { tint: rgb('#46525a'), bay: 2.4, fh: 8.2, style: LOBBY, seed: r() * 90 }); f.solid(cx, lz, lw, pd - rec, 9);
    B.box('solid', cx, 8.75, front - pd / 2, sw, 1.1, pd, C.pick([WHITE, CONC, rgb('#8b8f94'), DARK]));
    for (let k = 0, m = max(2, Math.round(sw / 6.5)); k <= m; k++) { const x = cx - sw / 2 + .5 + k * (sw - 1) / m; B.cyl('metal', x, 0, front - .45, .3, .3, 8.2, METAL, 12); f.solid(x, front - .45, .6, .6, 8); }
    /* vitrin bandı ve kafe tentesi */
    B.box('metal', cx, 3.55, front - rec + .08, lw, .28, .16, METAL); for (const s of [-1, 1]) awning(B, cx + s * lw * .27, front - rec + .06, min(5, lw * .28), rgb(['#7a2320', '#1f4d3a', '#1f3f66', '#6a4a1c'][(i + C.plaza) % 4]));
    /* kule */
    const tw = max(14, sw - 3 - r() * 9), td = max(14, pd - 4 - r() * 8), tz = front - pd / 2 - 1.5 - r() * 2, floors = max(7, floor(9 + r() * 15 + (L.central ? 6 : 0) - (i === 1 ? 4 : 0))), H = floors * 3.6, style = C.pick([CURTAIN, CURTAIN, CURTAIN, BANDS, BANDS, FINS, GRID]), o = { tint: style === GRID ? C.pick([WHITE, STONE, rgb('#b9c0c6')]) : tint, bay: style === FINS ? 1.5 : style === GRID ? 2.1 : 1.45, fh: 3.6, style, seed: r() * 90 };
    const step = floors > 15 && r() < .6, h1 = step ? floor(floors * (.62 + r() * .2)) * 3.6 : H, y0 = 9.3; stats.towers++;
    block(B, cx, tz, tw, td, y0, h1, o);
    let top = y0 + h1, ww = tw, dd = td;
    if (step) { ww = tw * .72; dd = td * .72; crown(B, cx, tz, tw, td, top, r); block(B, cx, tz, ww, dd, top, H - h1, o); top = y0 + H; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('metal', cx + sx * ww / 2, y0 + (top - y0) / 2, tz + sz * dd / 2, .34, top - y0 + .2, .34, style === GRID ? o.tint : METAL, 'yY');      // köşe profilleri
    crown(B, cx, tz, ww, dd, top, r, style === GRID ? o.tint : [.5, .52, .54], r() < .35);
    for (let y = y0 + 6 * 3.6; y < y0 + h1 - 8; y += 6 * 3.6) B.box('metal', cx, y, tz, tw + .42, .46, td + .42, style === GRID ? mul(o.tint, .8) : [.42, .44, .47]);
    const name = PLAZAS[C.plaza++];
    if (name) { board(B, C.atlas.text(name, '#10161f', '#e8eef5'), cx, 8.75, front + .06, min(sw - 2, 8), min(sw - 2, 8) / 8);
      { const mx = cx - sw * .28, mz = front + 4.2; B.box('solid', mx, .55, mz, 3.4, 1.1, .45, GRANITE, 'Y'); board(B, C.atlas.text(name, '#2b2d31', '#f1e3bd'), mx, .68, mz + .24, 3.1, .39); f.solid(mx, mz, 3.4, .45, 1.1);
        for (let k = 0; k < 3; k++) { const px = cx + sw * .22 + k * 1.3; B.cyl('metal', px, 0, mz, .055, .04, 6.2, WHITE, 8); board(B, flagIcon(C.atlas), px + .55, 5.7, mz, 1.05, .7); f.solid(px, mz, .12, .12, 6); } }
      if (floors > 17 && r() < .6) board(B, C.atlas.text(name, '#10161f', '#e8eef5'), cx, top - 2.1, tz + dd / 2 + .12, min(ww - 1, 18), min(ww - 1, 18) / 8); }
    if (sw > 18) planter(C, f, cx + (r() < .5 ? -1 : 1) * sw * .3, front + 3.4, 3.6);
  }
  for (let x = -w / 2 + 4; x < w / 2 - 2; x += 8) potted(C, L, x, d / 2 - 2.6);
  for (let x = -w / 2 + 1.5; x < w / 2; x += 5.5) bollard(C, L, x, d / 2 - .7);
  const back = front - pd - 2;
  const rest = back + d / 2;
  if (rest > 46) { within(C, L, 0, -d / 2 + 11, w, 20, PI, offices);                    // arka sokağa bakan alçak ofisler
    const z0 = -d / 2 + 23; ground(B, 'asph', -w / 2 + 1, z0, w / 2 - 1, z0 + 13, .05, ASPH); parking(C, L, -w / 2 + 3, w / 2 - 3, z0 + 3.4, 0, .5);
    if (back - z0 - 15 > 5) { ground(B, 'lawn', -w / 2 + 1, z0 + 15, w / 2 - 1, back, .05, LAWN); path(B, -w / 2 + 2, (z0 + 15 + back) / 2, w / 2 - 2, (z0 + 15 + back) / 2, 2.4, .08, PAVE);
      for (let x = -w / 2 + 5; x < w / 2 - 4; x += 8) { tree(L, x, z0 + 18, .62); if (back - z0 > 24) tree(L, x + 4, back - 3, .55); } } }
  else if (rest > 16) { ground(B, 'asph', -w / 2 + 1, -d / 2 + 1, w / 2 - 1, back, .05, ASPH); parking(C, L, -w / 2 + 3, w / 2 - 3, -d / 2 + 4.2, 0, .5); if (rest > 28) parking(C, L, -w / 2 + 3, w / 2 - 3, back - 3.4, PI, .4); }
  else if (rest > 4) ground(B, 'lawn', -w / 2 + 1, -d / 2 + 1, w / 2 - 1, back, .05, LAWN);
}
/** Alçak ofis sırası: cam bantlı 4-7 kat. */
function offices(C, L) {
  const { B, r } = C, { w, d, f } = L, n = w > 66 ? 3 : w > 38 ? 2 : 1, gap = 9, sw = (w - gap * (n - 1)) / n;
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .025, PAVE);
  for (let i = 0; i < n; i++) { const cx = -w / 2 + sw / 2 + i * (sw + gap), bw = min(sw - 2, 30), bd = d - 6, floors = 4 + floor(r() * 4), H = floors * 3.6, style = r() < .5 ? BANDS : r() < .5 ? GRID : CURTAIN, tint = style === GRID ? C.pick([WHITE, STONE]) : C.pick(TINTS);
    block(B, cx, -1, bw, bd, 0, 4, { tint: rgb('#4a5a62'), bay: 2.4, fh: 4, style: LOBBY, seed: r() * 90 }); block(B, cx, -1, bw + .8, bd + .8, 4, H - 4, { tint, bay: 1.6, fh: 3.6, style, seed: r() * 90 });
    f.solid(cx, -1, bw + .8, bd + .8, H); crown(B, cx, -1, bw + .8, bd + .8, H, r, style === GRID ? tint : [.5, .52, .54]);
    cornices(B, cx, -1, bw + .8, bd + .8, 4, 3.6, floors - 1, style === GRID ? mul(tint, .86) : [.55, .56, .57]); pilasters(B, cx, -1, bw + .8, bd + .8, 4, 4.8, style === GRID ? tint : STONE);
    B.box('metal', cx, 3.6, bd / 2, 6, .2, 2.4, WHITE); }
  for (let x = -w / 2 + 3; x < w / 2; x += 9) potted(C, L, x, d / 2 - 1.3, .75);
}

/* --- AVM ve meydanı --- */
function mall(C, L) {
  const { B } = C, { w, d, f } = L, md = min(54, d * .56), zb = -d / 2 + 1.5, cz = zb + md / 2, zf = zb + md, mw = w - 4, H = 16, skin = rgb('#c9bda9'), dark = rgb('#3a3d42');
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, PAVE);
  B.box('solid', 0, H / 2, cz, mw, H, md, skin, 'Y'); f.solid(0, cz, mw, md, H);
  for (const y of [5.2, 10.6]) B.box('solid', 0, y, cz, mw + .5, .45, md + .5, dark, 'yY');
  for (let x = -mw / 2 + 4; x < mw / 2 - 2; x += 6.5) if (abs(x) > 19) B.box('solid', x, 10.6, zf + .22, .7, 10.4, .45, WHITE, 'Y');
  /* giriş holü: öne taşan cam kütle */
  block(B, 0, zf + 1.6, 32, 3.6, 0, 17.5, { tint: rgb('#4d6d80'), bay: 2.2, fh: 4.4, style: LOBBY, seed: 7 }); B.box('solid', 0, 17.95, zf + 1.6, 33, .9, 4.6, WHITE); f.solid(0, zf + 1.6, 32, 3.6, 17);
  /* vitrinler ve cam saçak */
  for (const sd of [-1, 1]) { const x0 = sd * 17, x1 = sd * (mw / 2 - 1); if (abs(x1) - abs(x0) < 6) continue; curtain(B, [min(x0, x1), zf + .12], [max(x0, x1), zf + .12], .2, 4.4, { tint: rgb('#5d6f78'), bay: 2.6, fh: 4.4, style: LOBBY, seed: 20 + sd });
    B.box('rail', (x0 + x1) / 2, 5.0, zf + 3.4, abs(x1 - x0), .09, 6.4, [.7, .85, .9]); for (let x = min(x0, x1) + 2; x <= max(x0, x1) - 1; x += 8) { B.cyl('metal', x, 0, zf + 6.3, .14, .14, 5, METAL, 10); f.solid(x, zf + 6.3, .3, .3, 5); B.box('metal', x, 4.9, zf + 3.3, .14, .18, 6.4, METAL); B.box('glow', x + 4, 4.86, zf + 3.4, 2.2, .06, .35, [1, .86, .62]); } }
  B.box('metal', 0, 5.0, zf + 6.4, 20, .35, 5.6, WHITE); for (const x of [-9.5, 9.5]) { B.cyl('metal', x, 0, zf + 8.9, .18, .18, 5, METAL, 10); f.solid(x, zf + 8.9, .4, .4, 5); } for (let x = -7; x <= 7; x += 3.5) B.box('glow', x, 4.8, zf + 6.2, 1.2, .06, 1.2, [1, .9, .7]);
  /* çatı: parapet, tabela, ışıklıklar */
  crown(B, 0, cz, mw, md, H, C.r, skin);
  for (const x of [-mw * .24, mw * .1, mw * .3]) B.geo('metal', new THREE.ConeGeometry(6, 2.6, 4).rotateY(PI / 4).translate(x, H + 1.3, cz + md * .12), rgb('#86a9bb'));
  B.box('solid', 0, H + 5.6, zf - .6, 30, 4.2, .5, dark); for (const x of [-13, 0, 13]) B.box('metal', x, H + 2.3, zf - 1, .25, 4.6, .25, METAL);
  board(B, C.atlas.text('YENİ MEYDAN AVM', '#8c1d24', '#fff4e0'), 0, H + 5.6, zf - .3, 28, 3.5);
  board(B, C.atlas.text('ALIŞVERİŞ  ·  SİNEMA  ·  YEMEK', '#243246', '#dfe9f4'), 0, 14.6, zf + 3.48, 24, 3);
  /* otopark rampası: öne çıkan beton ağız */
  const rx = -mw / 2 + 7.5;
  for (const sd of [-1, 1]) { B.box('solid', rx + sd * 4.1, 1.8, zf + 4, .5, 3.6, 8, CONC, 'Y'); f.solid(rx + sd * 4.1, zf + 4, .5, 8, 3.6); }
  B.box('solid', rx, 3.85, zf + 4, 8.7, .5, 8.2, CONC); B.box('solid', rx, 1.8, zf + .2, 7.7, 3.6, .2, [.012, .012, .014], 'Y'); ground(B, 'asph', rx - 3.85, zf, rx + 3.85, zf + 12, .06, [.04, .042, .045]);
  for (let k = 0; k < 8; k++) B.box('glow', rx - 3.5 + k, 3.55, zf + 7.9, .5, .16, .1, k & 1 ? [.04, .04, .04] : [1, .62, .05]);
  board(B, C.atlas.text('OTOPARK GİRİŞ', '#14438f', '#ffffff'), rx, 4.55, zf + 8.12, 6.4, .8);
  for (const z of [zf + 4.2, zf + 9.4]) { ground(B, 'paint', rx - 2.1, z, rx - 1.7, z + 1.6, .085, WHITE); B.quad('paint', [[rx - 2.55, .085, z], [rx - 1.25, .085, z], [rx - 1.9, .085, z - 1.1], [rx - 1.9, .085, z - 1.1]].reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE); }
  B.box('metal', rx - 3.4, .55, zf + 10, .35, 1.1, .35, DARK, 'Y'); for (let k = 0; k < 8; k++) B.box('solid', rx - 3 + k * .8, 1.02, zf + 10, .8, .12, .1, k & 1 ? rgb('#c22') : WHITE); f.solid(rx - 3.4, zf + 10, .4, .4, 1.2);
  /* meydan: indirme şeridi, taksiler, havuz, ağaçlar */
  const lane = min(zf + 14.5, d / 2 - 14), out = d / 2 - lane;
  ground(B, 'asph', -w / 2, lane - 4, w / 2, lane + 4, .05, ASPH); for (const sd of [-1, 1]) ground(B, 'asph', sd * (w / 2 - 9) - 4, lane + 4, sd * (w / 2 - 9) + 4, d / 2, .05, ASPH);
  for (let x = -w / 2 + 2; x < w / 2 - 3; x += 6) ground(B, 'paint', x, lane - .07, x + 2.6, lane + .07, .08, PAINT);
  for (let k = 0; k < 4; k++) { const x = 16 + k * 5.6; if (x > mw / 2 - 3) break; car(C, L, x, lane - 2, PI / 2, '#f2b705'); B.box('glow', x - .1, 1.58, lane - 2, .55, .2, .22, [1, .75, .08]); }
  ground(B, 'paint', 13, lane - 3.9, mw / 2 - 2, lane - 3.75, .08, rgb('#e2b21c')); board(B, C.atlas.text('TAKSİ', '#f2b705', '#17181a'), 12.4, 2.8, lane - 5, 2.6, .5); B.cyl('metal', 12.4, 0, lane - 5, .07, .07, 2.6, METAL, 8); f.solid(12.4, lane - 5, .2, .2, 3);
  if (out > 9) { const z0 = lane + 4.6, z1 = d / 2 - 1.5, hw = w / 2 - 15;
    ground(B, 'lawn', -hw, z0, -9, z1, .06, LAWN); ground(B, 'lawn', 9, z0, hw, z1, .06, LAWN);
    pool(C, L, 0, (z0 + z1) / 2, min(5.5, (z1 - z0) / 2 - 1));
    for (let x = 12; x < hw - 2; x += 9) for (const sd of [-1, 1]) { tree(L, sd * x, (z0 + z1) / 2, .6); bench(C, L, sd * (x + 4.5), z0 + 1.4, PI); }
    for (const x of [-hw, -8, 8, hw]) { bollard(C, L, x, z0); bollard(C, L, x, z1); } }
  for (let x = -w / 2 + 3; x < w / 2; x += 5) if (abs(abs(x) - (w / 2 - 9)) > 6) bollard(C, L, x, d / 2 - .6);
}

/* --- Hastane --- */
function hospital(C, L) {
  const { B } = C, { w, d, f } = L, mw = min(w - 6, 90), md = min(26, d * .32), zb = -d / 2 + 2, cz = zb + md / 2, zf = zb + md, H = 6 * 3.7, skin = rgb('#e9ece9'), tint = rgb('#5d8db0');
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, PAVE);
  const skinO = { tint, bay: 1.9, fh: 3.7, style: BANDS, seed: 41 };
  block(B, 0, cz, mw, md, 0, H, skinO); f.solid(0, cz, mw, md, H); crown(B, -mw * .25, cz, mw * .46, md, H, C.r, skin);
  B.box('solid', -2, H / 2 + 1.5, zf + .6, 9, H + 3, 2.4, skin, 'Y'); curtain(B, [-4.2, zf + 1.86], [.2, zf + 1.86], 1, H - 2, { tint: rgb('#3f7596'), bay: 1.1, fh: 3.7, style: CURTAIN, seed: 3 }); f.solid(-2, zf + .6, 9, 2.4, H);
  board(B, C.atlas.icon('h-mavi', 256, 256, (g, a, b) => { g.fillStyle = '#1159b8'; g.fillRect(0, 0, a, b); g.fillStyle = '#fff'; g.font = '700 200px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', a / 2, b / 2 + 10); }), -2, H + 1, zf + 1.86, 3.4, 3.4);
  /* çatı tabelası */
  for (const x of [-mw / 2 + 4, -mw / 2 + 16, -mw / 2 + 28]) B.box('metal', x, H + 1.6, zf - .8, .22, 3.2, .22, METAL);
  board(B, C.atlas.text('YENİŞEHİR DEVLET HASTANESİ', '#ffffff', '#a5121b'), -mw / 2 + 16.5, H + 3.6, zf - .65, 28, 3.5);
  /* çatıda helikopter pisti */
  const R = min(9.5, md / 2 - 1.2), hx = mw / 2 - R - 2, top = H + 2.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('metal', hx + sx * R * .6, H + 1.1, cz + sz * R * .6, .4, 2.2, .4, METAL);
  drum(B, 'solid', hx, cz, R + .4, top - .35, .35, DARK, 36); disc(B, 'solid', hx, cz, 0, R + .4, top, rgb('#56656b'), 36);
  disc(B, 'paint', hx, cz, R - 1.3, R - .7, top + .04, rgb('#f2c21b'), 40);
  for (const [px, pz, pw, pd] of [[-2.1, 0, 1.1, 7], [2.1, 0, 1.1, 7], [0, 0, 3.2, 1.1]]) ground(B, 'paint', hx + px * R / 9 - pw / 2, cz + pz - pd * R / 18, hx + px * R / 9 + pw / 2, cz + pz + pd * R / 18, top + .06, WHITE);
  for (let k = 0; k < 12; k++) B.box('glow', hx + cos(k * PI / 6) * (R + .1), top + .12, cz + sin(k * PI / 6) * (R + .1), .28, .2, .28, [.2, 1, .35]);
  /* sol kanat */
  const wing = min(24, d / 2 - zf + 6), wx = -mw / 2 + 9;
  if (wing > 12) { block(B, wx, zf + wing / 2, 18, wing, 0, 3 * 3.7, { ...skinO, seed: 77 }); f.solid(wx, zf + wing / 2, 18, wing, 11); crown(B, wx, zf + wing / 2, 18, wing, 11.1, C.r, skin); }
  /* acil: kanopi, ışıklı tabela, ambulans */
  const ex = mw / 2 - 16;
  curtain(B, [ex - 9, zf + .1], [ex + 9, zf + .1], .1, 3.6, { tint: rgb('#6a8ea2'), bay: 1.8, fh: 3.6, style: LOBBY, seed: 9 });
  B.box('solid', ex, 4.45, zf + 4.5, 20, .9, 9, rgb('#b3121c')); for (const sx of [-9, 9]) { B.cyl('metal', ex + sx, 0, zf + 8.4, .2, .2, 4, METAL, 10); f.solid(ex + sx, zf + 8.4, .45, .45, 4); }
  for (let k = -2; k <= 2; k++) B.box('glow', ex + k * 3.6, 3.96, zf + 4.5, 1.6, .06, .9, [1, .96, .9]);
  board(B, C.atlas.text('ACİL  SERVİS', '#b3121c', '#ffffff'), ex, 4.45, zf + 9.03, 9, 1.1);
  /* acil girişine eğimli rampa ve tutamakları */
  { const x0 = ex + 2.5, x1 = ex + 8; B.quad('solid', [[x0, .26, zf + 3.4], [x1, .03, zf + 3.4], [x1, .03, zf + .1], [x0, .26, zf + .1]], [[0, 0], [5, 0], [5, 3], [0, 3]], CONC); B.quad('solid', [[x0, 0, zf + 3.4], [x1, 0, zf + 3.4], [x1, .03, zf + 3.4], [x0, .26, zf + 3.4]], [[0, 0], [5, 0], [5, 1], [0, 1]], CONC);
    for (const z of [zf + 3.35, zf + .5]) { B.box('mikro', (x0 + x1) / 2, 1.02, z, x1 - x0, .06, .06, METAL); for (let x = x0; x <= x1; x += 1.35) B.box('mikro', x, .55, z, .05, .95, .05, METAL); } }
  { const ax = ex - 2, az = zf + 4.6; B.box('solid', ax + .5, 1.55, az, 3.4, 1.9, 2.1, WHITE); B.box('solid', ax - 1.9, 1.25, az, 1.4, 1.3, 2.05, WHITE); B.box('solid', ax - 2.25, 1.62, az, .72, .55, 2.07, DARK); for (const sz of [-1.06, 1.06]) B.box('solid', ax + .5, 1.35, az + sz, 3.42, .34, .03, rgb('#c41820')); for (const [px, pz] of [[-1.8, -1], [-1.8, 1], [1.5, -1], [1.5, 1]]) B.geo('solid', new THREE.CylinderGeometry(.4, .4, .3, 14).rotateX(PI / 2).translate(ax + px, .4, az + pz), DARK); B.box('glow', ax - 1.4, 2.6, az, .3, .14, 1.4, [.1, .3, 1]); f.solid(ax, az, 5.4, 2.2, 2.6); }
  /* indirme şeridi ve otopark */
  const lane = min(zf + 13.5, d / 2 - 8);
  ground(B, 'asph', -w / 2 + 1, lane - 3.6, w / 2 - 1, lane + 3.6, .05, ASPH); ground(B, 'asph', w / 2 - 10, lane + 3.6, w / 2 - 2, d / 2, .05, ASPH);
  ground(B, 'paint', ex - 9, lane - 3.4, ex + 9, lane - .2, .07, rgb('#9e1a20')); for (let x = ex - 8; x < ex + 8; x += 2.4) path(B, x, lane - .4, x + 1.6, lane - 3.2, .35, .09, WHITE, 'paint');
  if (d / 2 - lane > 16) { ground(B, 'asph', -w / 2 + 2, lane + 3.6, w / 2 - 14, d / 2 - 3, .045, ASPH); parking(C, L, -w / 2 + 4, w / 2 - 16, lane + 7, PI, .6); if (d / 2 - lane > 24) parking(C, L, -w / 2 + 4, w / 2 - 16, d / 2 - 6, 0, .45); }
  else ground(B, 'lawn', -w / 2 + 2, lane + 3.6, w / 2 - 12, d / 2 - 2, .05, LAWN);
  const sx = w / 2 - 16, sz = d / 2 - 1.2; B.box('solid', sx, 1.3, sz, 8, 2.6, .6, rgb('#1d3550'), 'Y'); board(B, C.atlas.text('HASTANE  ·  ACİL', '#1d3550', '#ffffff'), sx, 1.6, sz + .32, 7.4, .92); f.solid(sx, sz, 8, .6, 2.6);
  for (let x = -w / 2 + 4; x < w / 2 - 22; x += 8) potted(C, L, x, d / 2 - 1.6, .85);
  for (let x = -w / 2 + 1; x < w / 2 - 22; x += 2.4) { B.box('mikro', x + 1.1, .98, d / 2 - .5, 2.2, .06, .06, METAL); B.box('mikro', x + 1.1, .55, d / 2 - .5, 2.2, .045, .045, METAL); B.box('mikro', x, .5, d / 2 - .5, .08, 1.02, .08, DARK, 'Y'); f.solid(x + 1.2, d / 2 - .5, 2.4, .12, 1); }
}

/* --- Okul --- */
function school(C, L) {
  const { B } = C, { w, d, f } = L, bw = w * .56, bd = 17, zb = -d / 2 + 3, bx = -w / 2 + 3 + bw / 2, zf = zb + bd, cream = rgb('#e6dcc4'), accents = ['#d9822b', '#2f7d7a', '#c2a21f', '#a83f3a'].map(rgb);
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, PAVE);
  const o = { tint: cream, bay: 2.3, fh: 3.8, style: GRID, seed: 63 };
  block(B, bx, zb + bd / 2, bw, bd, 0, 11.4, o); f.solid(bx, zb + bd / 2, bw, bd, 12); crown(B, bx, zb + bd / 2, bw, bd, 11.4, C.r, cream); cornices(B, bx, zb + bd / 2, bw, bd, 3.8, 3.8, 2, mul(cream, .84));
  const lw = min(16, bw * .3), ll = min(26, d - bd - 26);
  if (ll > 10) { block(B, -w / 2 + 3 + lw / 2, zf + ll / 2, lw, ll, 0, 11.4, { ...o, seed: 88 }, undefined, [2]); f.solid(-w / 2 + 3 + lw / 2, zf + ll / 2, lw, ll, 12); crown(B, -w / 2 + 3 + lw / 2, zf + ll / 2, lw, ll, 11.4, C.r, cream); }
  for (let k = 0, x = bx - bw / 2 + 4; x < bx + bw / 2 - 2; x += 9.2, k++) B.box('solid', x, 5.7, zf + .14, 1, 11.4, .28, accents[k % 4], 'Y');
  const ex = bx + bw * .14;
  B.box('solid', ex, 4.2, zf + 2.4, 12, .5, 4.8, rgb('#2f4d63')); for (const sx of [-5.4, 5.4]) { B.cyl('metal', ex + sx, 0, zf + 4.4, .16, .16, 4, METAL, 10); f.solid(ex + sx, zf + 4.4, .35, .35, 4); }
  curtain(B, [ex - 3.6, zf + .3], [ex + 3.6, zf + .3], .15, 3.7, { tint: rgb('#51707f'), bay: 1.2, fh: 3.7, style: LOBBY, seed: 5 });
  board(B, C.atlas.text('YENİŞEHİR ANADOLU LİSESİ', '#2f4d63', '#ffffff'), ex, 5.4, zf + .34, 16, 2);
  /* bayrak direği */
  const fx = ex + 9, fz = zf + 8; B.cyl('metal', fx, 0, fz, .09, .06, 9.5, WHITE, 10); B.box('solid', fx, .2, fz, 1.2, .4, 1.2, GRANITE, 'Y'); board(B, flagIcon(C.atlas), fx + 1.3, 8.65, fz, 2.55, 1.7); f.solid(fx, fz, 1.2, 1.2, 9);
  /* spor alanı: basketbol ve mini futbol */
  const x0 = bx + bw / 2 + 4, x1 = w / 2 - 3;
  if (x1 - x0 > 17) { const cx = (x0 + x1) / 2, sw = min(x1 - x0, 24), z0 = -d / 2 + 3, ct = min(28, (d - 8) * .42);
    const lines = (ax, az, bx2, bz, y) => { for (const [a, b, c2, e] of [[ax, az, bx2, az + .12], [ax, bz - .12, bx2, bz], [ax, az, ax + .12, bz], [bx2 - .12, az, bx2, bz], [ax, (az + bz) / 2 - .06, bx2, (az + bz) / 2 + .06]]) ground(B, 'paint', a, b, c2, e, y, WHITE); disc(B, 'paint', (ax + bx2) / 2, (az + bz) / 2, 1.75, 1.87, y, WHITE, 24); };
    ground(B, 'asph', cx - sw / 2, z0, cx + sw / 2, z0 + ct, .06, rgb('#b5603a')); lines(cx - sw / 2 + 1, z0 + 1, cx + sw / 2 - 1, z0 + ct - 1, .09);
    for (const [hz, s] of [[z0 + 1.3, 1], [z0 + ct - 1.3, -1]]) { B.cyl('metal', cx, 0, hz - s * .7, .09, .09, 3.3, DARK, 8); B.box('solid', cx, 3.25, hz, 1.8, 1.05, .08, WHITE); B.geo('metal', new THREE.TorusGeometry(.24, .025, 6, 20).rotateX(PI / 2).translate(cx, 2.92, hz + s * .3), rgb('#e0561e')); f.solid(cx, hz - s * .7, .25, .25, 3.3); }
    const p0 = z0 + ct + 4, p1 = d / 2 - 6;
    if (p1 - p0 > 18) { ground(B, 'lawn', cx - sw / 2, p0, cx + sw / 2, p1, .06, rgb('#4f8a3a')); lines(cx - sw / 2 + 1, p0 + 1, cx + sw / 2 - 1, p1 - 1, .09);
      for (const [gz, s] of [[p0 + 1, -1], [p1 - 1, 1]]) { for (const sx of [-1.8, 1.8]) { B.box('metal', cx + sx, .9, gz, .1, 1.8, .1, WHITE); f.solid(cx + sx, gz, .12, .12, 1.8); } B.box('metal', cx, 1.8, gz, 3.7, .1, .1, WHITE); B.box('rail', cx, .9, gz + s * .9, 3.6, 1.8, .03, [.9, .92, .95]); }
      for (const [ax, az, bx2, bz] of [[cx - sw / 2 - .6, p0 - .6, cx + sw / 2 + .6, p0 - .6], [cx - sw / 2 - .6, p1 + .6, cx + sw / 2 + .6, p1 + .6]]) wall(C, L, ax, az, bx2, bz, { base: 0, bar: 3.2 }); } }
  const gx = ex;
  wall(C, L, -w / 2 + .5, d / 2 - .6, w / 2 - .5, d / 2 - .6, { base: .6, bar: 1.2, gaps: [[gx + w / 2 - .5 - 4, gx + w / 2 - .5 + 4]], color: cream });
  for (const s of [-1, 1]) wall(C, L, s * (w / 2 - .5), -d / 2 + .5, s * (w / 2 - .5), d / 2 - .6, { base: .6, bar: 1.2, color: cream }); wall(C, L, -w / 2 + .5, -d / 2 + .5, w / 2 - .5, -d / 2 + .5, { base: .6, bar: 1.2, color: cream });
  gate(C, L, gx, d / 2 - .8, 7, 'ANADOLU LİSESİ');
  for (let x = -w / 2 + 5; x < bx + bw / 2; x += 6.5) if (abs(x - gx) > 8) { tree(L, x, d / 2 - 3.4, .7); if (abs(x - gx) > 11) potted(C, L, x + 3, d / 2 - 1.6, .8); }
  for (const x of [gx - 9, gx + 14]) bench(C, L, x, d / 2 - 8, PI);
  schoolZones.push({ x: f.wx(gx, d / 2 + 4), z: f.wz(gx, d / 2 + 4) });
}

/* --- Cami: kare harim, kurşun kubbe, son cemaat yeri, ince minare ve şadırvan --- */
function mosque(C, L) {
  const { B } = C, { w, d, f } = L, s = min(26, w * .42, d * .42), zb = -d / 2 + 4, cz = zb + s / 2, zf = zb + s, stone = rgb('#ddd3bd'), lead = rgb('#7d8b91'), gold = rgb('#c9a13b');
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, rgb('#d6d0c2'));
  B.box('solid', 0, 5.6, cz, s, 11.2, s, stone, 'Y'); f.solid(0, cz, s, s, 11); B.box('solid', 0, 11.45, cz, s + .8, .5, s + .8, mul(stone, .85));
  const win = (x, z, turn, y0, wh) => { const c = cos(turn), n = sin(turn), a = [x - c * .65, z + n * .65], b = [x + c * .65, z - n * .65]; curtain(B, a, b, y0, wh, { tint: rgb('#2d4a55'), bay: .65, fh: wh / 2, style: LOBBY, seed: x * 3 + z });
    const arc = new THREE.CircleGeometry(.65, 14, 0, PI).rotateY(turn).translate(x, y0 + wh, z); B.geo('solid', arc, rgb('#35505a')); };
  for (let t = -s / 2 + 3; t <= s / 2 - 2.5; t += 4.2) { win(t, zf + .06, 0, 2.6, 4.4); win(t, zb - .06, PI, 2.6, 4.4); win(-s / 2 - .06, cz + t, -PI / 2, 2.6, 4.4); win(s / 2 + .06, cz + t, PI / 2, 2.6, 4.4); }
  /* kasnak ve kubbe */
  const R = s * .36; drum(B, 'solid', 0, cz, R + .5, 11.7, 2.6, stone, 28);
  for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * PI; win(sin(a) * (R + .53), cz + cos(a) * (R + .53), a, 12.1, 1.1); }
  B.geo('metal', new THREE.SphereGeometry(R + .35, 30, 12, 0, 2 * PI, 0, PI / 2).scale(1, .82, 1).translate(0, 14.3, cz), lead);
  B.cyl('metal', 0, 14.3 + (R + .35) * .82, cz, .2, .06, 2.2, gold, 8); B.geo('metal', new THREE.SphereGeometry(.34, 10, 8).translate(0, 14.7 + (R + .35) * .82, cz), gold);
  for (const x of [-1, 1]) for (const z of [-1, 1]) B.geo('metal', new THREE.SphereGeometry(2.2, 16, 8, 0, 2 * PI, 0, PI / 2).translate(x * (s / 2 - 2.6), 11.7, cz + z * (s / 2 - 2.6)), lead);
  /* son cemaat yeri */
  B.box('solid', 0, 5.3, zf + 2.2, s, .7, 4.4, stone);
  for (let k = 0; k <= 5; k++) { const x = -s / 2 + .5 + k * (s - 1) / 5; B.cyl('solid', x, 0, zf + 4, .26, .22, 4.95, WHITE, 12); f.solid(x, zf + 4, .55, .55, 5); if (k < 5) { const m = x + (s - 1) / 10; B.geo('metal', new THREE.SphereGeometry((s - 1) / 11, 12, 6, 0, 2 * PI, 0, PI / 2).scale(1, .7, 1).translate(m, 5.65, zf + 2.2), lead); B.box('glow', m, 4.9, zf + 2.2, .5, .1, .5, [1, .82, .52]); } }
  /* minare */
  const mx = s / 2 + 2.4, mz = zf - 1; B.box('solid', mx, 3, mz, 3, 6, 3, stone, 'Y'); f.solid(mx, mz, 3, 3, 30);
  B.cyl('solid', mx, 6, mz, 1.15, .9, 22, stone, 16); for (const y of [23]) { drum(B, 'solid', mx, mz, 1.75, y, .35, WHITE, 16, 1.75); drum(B, 'solid', mx, mz, 1.1, y - 1, 1, stone, 16, 1.75); B.cyl('rail', mx, y + .35, mz, 1.68, 1.68, .9, [.9, .9, .85], 16); B.box('glow', mx, y + .6, mz + 1.0, .4, .4, .1, [.4, 1, .5]); }
  B.cyl('solid', mx, 28, mz, .85, .8, 4.5, stone, 16); B.cyl('metal', mx, 32.5, mz, 1.05, .05, 6.5, lead, 16); B.cyl('metal', mx, 39, mz, .07, .03, 1.6, gold, 6);
  /* şadırvan */
  const sz = min(zf + 15, d / 2 - 9);
  if (sz - zf > 8) { drum(B, 'solid', 0, sz, 2.6, 0, .75, STONE, 8); disc(B, 'water', 0, sz, 0, 2.35, .77, rgb('#2a6470'), 8); for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI; B.cyl('solid', cos(a) * 3.4, 0, sz + sin(a) * 3.4, .14, .12, 3, WHITE, 8); } B.cyl('solid', 0, 3, sz, 4.1, 4.1, .3, stone, 8); B.cyl('metal', 0, 3.3, sz, 4.3, .2, 2, lead, 8); f.solid(0, sz, 5.2, 5.2, .9); }
  const gap = [[w / 2 - 4, w / 2 + 4]];
  wall(C, L, -w / 2 + .5, d / 2 - .6, w / 2 - .5, d / 2 - .6, { base: .7, bar: .8, gaps: gap, color: stone });
  for (const sd of [-1, 1]) wall(C, L, sd * (w / 2 - .5), -d / 2 + .5, sd * (w / 2 - .5), d / 2 - .6, { base: .7, bar: .8, color: stone, gaps: [[d / 2 - 2.5, d / 2 + 2.5]] });
  for (let z = zb + 2; z < d / 2 - 4; z += 9) for (const sd of [-1, 1]) { const x = sd * (w / 2 - 5); if (abs(x) > s / 2 + 6) { ground(B, 'lawn', x - 2.6, z - 2.6, x + 2.6, z + 2.6, .05, LAWN); tree(L, x, z, .95); bench(C, L, x - sd * 4, z, sd * PI / 2); } }
}

/* --- Şehir parkı --- */
function park(C, L) {
  const { B, r } = C, { w, d, f } = L, R = min(9, w * .12, d * .12);
  ground(B, 'lawn', -w / 2, -d / 2, w / 2, d / 2, .03, LAWN);
  for (const [ax, az, bx, bz] of [[-w / 2, -d / 2, w / 2, d / 2], [w / 2, -d / 2, -w / 2, d / 2]]) path(B, ax, az, bx, bz, 3.2, .08, PAVE);
  path(B, -w / 2, 0, w / 2, 0, 3.6, .09, PAVE); path(B, 0, -d / 2, 0, d / 2, 3.6, .09, PAVE);
  disc(B, 'pave', 0, 0, 0, R + 5, .11, rgb('#cbbfa8'), 36); pool(C, L, 0, 0, R);
  for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * 2 * PI; bench(C, L, sin(a) * (R + 3.6), cos(a) * (R + 3.6), a + PI); C.bins.push(L.f.at(sin(a + .25) * (R + 3.8), cos(a + .25) * (R + 3.8), .02)); }
  for (let t = .2; t <= .95; t += .15) for (const sx of [-1, 1]) for (const sz of [-1, 1]) bollard(C, L, sx * t * w / 2, sz * t * d / 2 + 2.4);
  const offPath = (x, z) => abs(x) > 4 && abs(z) > 4 && abs(abs(x) * d - abs(z) * w) / hypot(w, d) > 4 && hypot(x, z) > R + 8;
  for (let x = -w / 2 + 4; x < w / 2 - 3; x += 10) for (let z = -d / 2 + 4; z < d / 2 - 3; z += 10) if (offPath(x, z)) tree(L, x, z, .85 + r() * .25);      // düzenli ağaçlık
  B.box('solid', 0, .9, d / 2 - 2, 9, 1.8, .7, STONE, 'Y'); board(B, C.atlas.text('YENİŞEHİR PARKI', '#2e5233', '#f2ead2'), 0, 1.15, d / 2 - 1.62, 8, 1); f.solid(0, d / 2 - 2, 9, .7, 1.8);
}

/* --- Akaryakıt ve şarj istasyonu: büyük adada önde istasyon, arkasında konut, yanında yeşil --- */
function fuel(C, L) {
  const { w, d } = L, sw = min(w, 54), sd = min(d, 40), sx = -w / 2 + sw / 2;
  within(C, L, sx, d / 2 - sd / 2, sw, sd, 0, station);
  if (w - sw > 16) within(C, L, sx + sw / 2 + (w - sw) / 2 + 1, d / 2 - sd / 2, w - sw - 2, sd, 0, green);
  if (d - sd > 26) within(C, L, 0, -d / 2 + (d - sd - 2) / 2, w, d - sd - 2, PI, flats);
  else if (d - sd > 10) within(C, L, 0, -d / 2 + (d - sd - 2) / 2, w, d - sd - 2, 0, green);
}
function station(C, L) {
  const { B } = C, { w, d, f } = L, cw = min(30, w - 8), cd = min(15, d - 17), cz = d / 2 - 5 - cd / 2, teal = rgb('#0f6f74'), orange = rgb('#e2731c');
  ground(B, 'asph', -w / 2, -d / 2, w / 2, d / 2, .05, rgb('#55585c'));
  B.box('metal', 0, 5.75, cz, cw, .7, cd, WHITE); B.box('solid', 0, 6.3, cz, cw + .1, .4, cd + .1, teal); B.box('glow', 0, 5.38, cz + cd / 2 - .02, cw, .1, .08, [1, .5, .08]); B.box('glow', 0, 5.38, cz - cd / 2 + .02, cw, .1, .08, [1, .5, .08]);
  for (let x = -cw / 2 + 3; x <= cw / 2 - 2; x += 5) for (const z of [cz - cd * .22, cz + cd * .22]) B.box('glow', x, 5.38, z, 2.2, .06, .7, [1, .98, .94]);
  board(B, C.atlas.text('ALTIN SAAT ENERJİ', '#0f6f74', '#fff3da'), 0, 5.95, cz + cd / 2 + .07, 13, 1.1);
  for (const x of [-cw * .34, 0, cw * .34]) { B.box('solid', x, .12, cz, 1.3, .24, cd * .62, CONC, 'Y'); B.cyl('metal', x, 0, cz, .24, .24, 5.4, WHITE, 12); f.solid(x, cz, .6, .6, 5);
    for (const z of [cz - cd * .2, cz + cd * .2]) { B.box('solid', x, 1.05, z, .9, 1.65, .55, WHITE, 'Y'); B.box('solid', x, 2.0, z, .96, .3, .6, orange); for (const s of [-1, 1]) B.box('glow', x, 1.45, z + s * .29, .5, .32, .03, [.25, .7, .95]); f.solid(x, z, .95, .6, 2); } }
  for (const x of [-cw * .27, cw * .27]) { const q = f.at(x, cz, 5.2); extraLamps.push({ x: q.x, y: q.y, z: q.z, power: .55, white: 1, reach: 9, floor: () => G + .06 }); }
  roofs.push({ x: f.wx(0, cz), z: f.wz(0, cz), hx: cw / 2, hz: cd / 2, yaw: f.yaw, y: f.y + 6 });
  /* market */
  const mw = min(20, w * .55), md = min(9, cz - cd / 2 - (-d / 2) - 4), mx = -w / 2 + 2 + mw / 2, mz = -d / 2 + 1.5 + md / 2;
  if (md > 5) { block(B, mx, mz, mw, md, 0, 4.2, { tint: rgb('#587584'), bay: 2.2, fh: 4.2, style: LOBBY, seed: 15 }); B.box('solid', mx, 4.55, mz + .4, mw + .8, .7, md + 1.4, teal); f.solid(mx, mz, mw, md, 5); board(B, C.atlas.text('MARKET  ·  KAHVE', '#e2731c', '#ffffff'), mx, 4.55, mz + md / 2 + 1.12, 7, .66); }
  /* şarj noktaları */
  const x0 = mx + mw / 2 + 3;
  for (let k = 0; k < 4; k++) { const x = x0 + k * 3; if (x > w / 2 - 2) break; B.box('solid', x, .9, -d / 2 + 1.6, .5, 1.8, .34, WHITE, 'Y'); B.box('glow', x, 1.35, -d / 2 + 1.79, .12, .6, .03, [.1, 1, .45]); f.solid(x, -d / 2 + 1.6, .5, .4, 1.8); ground(B, 'paint', x - 1.35, -d / 2 + 2, x + 1.35, -d / 2 + 6.8, .08, rgb('#1f7a4a')); if (k === 1) car(C, L, x, -d / 2 + 4.6, PI); }
  board(B, C.atlas.text('ELEKTRİKLİ ŞARJ', '#1f7a4a', '#ffffff'), x0 + 4, 2.6, -d / 2 + 1.4, 7, .88); B.cyl('metal', x0 + 1.5, 0, -d / 2 + 1.3, .08, .08, 2.6, METAL, 8); B.cyl('metal', x0 + 6.5, 0, -d / 2 + 1.3, .08, .08, 2.6, METAL, 8);
  /* fiyat direği */
  const tx = w / 2 - 2.6, tz = d / 2 - 2.2; B.box('solid', tx, 3.6, tz, 2.8, 7.2, .5, DARK, 'Y'); f.solid(tx, tz, 2.8, .5, 7);
  [['ALTIN SAAT', '#0f6f74'], ['BENZİN  47,90', '#17181a'], ['MOTORİN  49,20', '#17181a'], ['ŞARJ  8,90', '#1f7a4a']].forEach(([t, bg], k) => board(B, C.atlas.text(t, bg, '#ffffff'), tx, 6.4 - k * .95, tz + .27, 2.6, .5));
}

/** Klima dış ünitesi: (sx, sz) duvardan dışarı yön. */
function aircon(B, x, y, z, sx, sz) { B.box('fine', x, y, z, sx ? .32 : .84, .56, sx ? .84 : .32, [.8, .81, .8]); B.box('fine', x + sx * .165 + (sz ? .16 : 0), y, z + sz * .165 - (sx ? .16 : 0), sx ? .012 : .42, .42, sx ? .42 : .012, [.16, .17, .18]); B.box('fine', x - (sz ? .36 : 0), y - .62, z + (sx ? .36 : 0), .035, .7, .035, [.62, .63, .62]); }      // önünde pervane, altında boru
/** Balkon: döşeme, yere inen doğramalı kapı, cam korkuluk (dikme ve küpeşteli) ve üstünde eşya. wall: duvarın z'si, sd: dışarı yön. */
function balcony(C, cx, wall, sd, y, wd, seed) {
  const { B } = C, fz = wall + sd * .65, edge = fz + sd * .6, side = seed & 1 ? 1 : -1, dx = cx + side * wd * .18;
  B.box('solid', cx, y + .08, fz, wd, .16, 1.3, WHITE);
  curtain(B, [dx - sd * .9, wall + sd * .03], [dx + sd * .9, wall + sd * .03], y + .16, 2.3, { tint: rgb('#33444f'), bay: .9, fh: 2.3, seed });
  B.box('rail', cx, y + .66, edge, wd, .98, .04, [.72, .86, .9]); for (const s of [-1, 1]) B.box('rail', cx + s * wd / 2, y + .66, fz, .04, .98, 1.2, [.72, .86, .9]);
  B.box('fine', cx, y + 1.18, edge, wd + .08, .07, .09, DARK); for (const s of [-1, 1]) B.box('fine', cx + s * wd / 2, y + 1.18, fz, .09, .07, 1.25, DARK);
  for (const t of [-.5, -.17, .17, .5]) B.box('fine', cx + t * wd, y + .66, edge + sd * .03, .045, 1.02, .045, DARK, 'yY');
  const k = C.r(), px = cx - side * wd * .3;
  if (k < .3) { B.box('mikro', px, y + .34, fz + sd * .25, .3, .36, .3, [.42, .16, .08]); B.box('mikro', px, y + .66, fz + sd * .25, .4, .3, .34, [.07, .14, .05]); B.box('mikro', px + .06, y + .86, fz + sd * .25, .24, .2, .22, [.09, .18, .06]); }
  else if (k < .5) { B.box('mikro', px, y + .86, fz, .62, .05, .62, [.5, .36, .22]); B.box('mikro', px, y + .5, fz, .07, .68, .07, DARK); for (const s of [-.55, .55]) { B.box('mikro', px + s, y + .6, fz, .4, .06, .4, [.6, .6, .58]); B.box('mikro', px + s * 1.33, y + .86, fz, .06, .5, .4, [.6, .6, .58]); } }
  else if (k < .64) { for (const s of [-.5, .5]) B.box('mikro', px + s, y + .7, fz, .04, 1.1, .04, METAL); B.box('mikro', px, y + 1.24, fz, 1.06, .02, .02, METAL); for (let i = 0; i < 3; i++) B.box('mikro', px - .32 + i * .32, y + .96, fz, .26, .5 - i % 2 * .14, .02, C.pick([[.75, .75, .72], [.5, .12, .1], [.12, .25, .5], [.7, .55, .15]])); }
}

/* --- Duvarlı rezidans sitesi: simetrik bloklar, ortada havuzlu avlu --- */
function block8(C, L, x, z, bw, bd, floors, body, accent, seed, shops = false) {
  const { B } = C, f = L.f, H = 3.4 + floors * 3.1;
  block(B, x, z, bw, bd, 3.4, H - 3.4, { tint: body, bay: 2.2, fh: 3.1, style: GRID, seed });
  block(B, x, z, bw - 1, bd - 1, 0, 3.4, { tint: rgb('#4a5a62'), bay: 2.4, fh: 3.4, style: LOBBY, seed: seed + 5 });
  B.box('solid', x, 3.5, z, bw + .3, .3, bd + .3, accent); f.solid(x, z, bw, bd, H);
  const n = max(2, floor(bw / 9));
  for (let k = 0; k < n; k++) { const cx = x - bw / 2 + (k + .5) * bw / n, wd = min(5.2, bw / n - 2.6);
    B.box('solid', cx + wd / 2 + .5, H / 2 + 1.7, z, .5, H - 3.4, bd + .5, accent, 'yY');
    for (const sd of [-1, 1]) for (let fl = 1; fl <= floors; fl++) balcony(C, cx, z + sd * (bd / 2), sd, 3.4 + (fl - 1) * 3.1, wd, seed + fl * 7 + k);
    for (const sd of [-1, 1]) for (let fl = 0; fl < floors; fl++) { const px = cx - wd / 2 - .8; if (C.r() < .2 && px > x - bw / 2 + .6) aircon(B, px, 3.4 + fl * 3.1 + .5, z + sd * (bd / 2 + .17), 0, sd); } }
  for (const sx of [-1, 1]) for (const sd of [-1, 1]) B.box('fine', x + sx * (bw / 2 + .09), H / 2, z + sd * (bd / 2 - .3), .11, H, .11, [.45, .46, .47], 'yY');
  crown(B, x, z, bw, bd, H, C.r, body);
  cornices(B, x, z, bw, bd, 3.4, 3.1, floors, mul(body, .84)); pilasters(B, x, z, bw, bd, 3.4, shops ? bw / max(1, Math.round(bw / 7.5)) : 4.6, body);      // dükkânlı blokta kolonlar dükkân sınırına gelir
  for (const sd of [-1, 1]) for (let fl = 0; fl < floors; fl++) for (let k = -1; k <= 1; k++) if (C.r() < .34) aircon(B, x + sd * (bw / 2 + .17), 3.4 + fl * 3.1 + .75, z + k * bd * .28 + (C.r() - .5), sd, 0);
  if (!shops) { B.box('solid', x, 2.9, z + bd / 2 + 1, 4.5, .25, 2.4, DARK); B.box('glow', x, 2.76, z + bd / 2 + 1, 1.2, .04, 1.2, [1, .85, .6]); }
}
function site(C, L) {
  const { B, r } = C, { w, d, f } = L, name = SITES[C.site++ % SITES.length], body = C.pick([WHITE, rgb('#e8dcc6'), rgb('#cfd4d8'), rgb('#dcc3a8'), rgb('#f0eee6')]), accent = C.pick([rgb('#8a4a34'), rgb('#34505e'), rgb('#6d6a62'), rgb('#a9762f'), rgb('#4c6a50')]);
  stats.sites++; ground(B, 'lawn', -w / 2, -d / 2, w / 2, d / 2, .03, LAWN);
  const bd = 12.5, bw = min(34, (w - 16) / 2), floors = 6 + floor(r() * 4), zr = d / 2 - 9 - bd / 2, xr = w / 2 - 5 - bw / 2, seed = r() * 90;
  const two = zr * 2 - bd > 18;
  for (const sx of [-1, 1]) { if (two) for (const sz of [-1, 1]) block8(C, L, sx * xr, sz * zr, bw, bd, floors, body, accent, seed + sx * 7 + sz * 3); else block8(C, L, sx * xr, -d / 2 + 5 + bd / 2, bw, bd, floors, body, accent, seed + sx * 7); }
  /* avlu: çapraz yürüyüş yolları, havuz */
  path(B, 0, -d / 2 + 1, 0, d / 2, 6, .07, PAVE); path(B, -w / 2 + 3, 0, w / 2 - 3, 0, 3, .08, PAVE);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) path(B, sx * xr, sz * (two ? zr - bd / 2 - 2.5 : d * .22), 0, sz * (two ? zr - bd / 2 - 2.5 : d * .22), 2.4, .085, PAVE);
  const pr = min(6, (two ? zr - bd / 2 : d / 3) - 4, w * .08);
  if (pr > 2.5) { disc(B, 'pave', 0, 0, 0, pr + 4, .1, rgb('#d3c6ae'), 32); pool(C, L, 0, 0, pr); for (let k = 0; k < 4; k++) { const a = (k + .5) * PI / 2; bench(C, L, sin(a) * (pr + 2.7), cos(a) * (pr + 2.7), a + PI); } }
  for (let z = -d / 2 + 4; z < d / 2 - 2; z += 6.5) for (const sx of [-1, 1]) if (abs(z) > pr + 4) bollard(C, L, sx * 3.5, z);
  for (let x = -w / 2 + 4; x < w / 2 - 3; x += 7) { if (abs(x) > 9) tree(L, x, d / 2 - 3.4, .55 + r() * .25); tree(L, x, -d / 2 + 2.6, .55 + r() * .25); }
  if (two) for (let x = pr + 8; x < w / 2 - 6; x += 8) for (const s of [-1, 1]) { tree(L, s * x, -6, .6); tree(L, s * x, 6, .6); }
  /* duvar, kapılar, nizamiye */
  const e = .5;
  wall(C, L, -w / 2 + e, d / 2 - e, w / 2 - e, d / 2 - e, { gaps: [[w / 2 - e - 4.5, w / 2 - e + 4.5]] }); wall(C, L, -w / 2 + e, -d / 2 + e, w / 2 - e, -d / 2 + e, { gaps: [[w / 2 - e - 3, w / 2 - e + 3]] });
  for (const s of [-1, 1]) wall(C, L, s * (w / 2 - e), -d / 2 + e, s * (w / 2 - e), d / 2 - e);
  gate(C, L, 0, d / 2 - .7, 8, name);
  /* girişin yanında misafir otoparkı */
  if (w > 56) { ground(B, 'asph', 12.5, d / 2 - 8.9, 26.5, d / 2 - 4.4, .09, ASPH); parking(C, L, 13, 26, d / 2 - 6.65, 0, .7); }
  block(B, 8.2, d / 2 - 3, 3.4, 3, 0, 2.9, { tint: rgb('#6b8795'), bay: 1.1, fh: 2.9, style: LOBBY, seed: 2 }); B.box('solid', 8.2, 3.05, d / 2 - 3, 4.2, .3, 3.8, DARK); f.solid(8.2, d / 2 - 3, 3.4, 3, 3);
  for (let k = 0; k < 5; k++) B.box('solid', 4.1 - k * .75, 1.05, d / 2 - 1.6, .75, .1, .08, k & 1 ? rgb('#c22') : WHITE); B.box('metal', 4.7, .55, d / 2 - 1.6, .3, 1.1, .3, DARK, 'Y');
}

/** Dükkân kapısı: metal kasa, cam kanat, dikey kol ve eşik. */
function door(B, x, z) { B.box('mikro', x, 1.18, z + .07, 1.2, 2.36, .07, METAL); B.box('mikro', x, 1.14, z + .11, 1.02, 2.2, .02, DARK); B.box('mikro', x, 1.45, z + .125, .78, 1.4, .012, [.16, .24, .3]); B.box('mikro', x + .33, 1.15, z + .15, .05, .42, .05, METAL); B.box('mikro', x, .04, z + .3, 1.3, .08, .5, STONE); }
/** Apartman girişi: çift kanatlı cam kapı, saçak, kapı numarası ve zil paneli. */
function entrance(C, x, z) {
  const { B } = C;
  B.box('solid', x, 1.4, z + .05, 2.3, 2.8, .1, DARK); curtain(B, [x - .95, z + .12], [x + .95, z + .12], .08, 2.5, { tint: rgb('#6b7f88'), bay: .95, fh: 2.5, seed: floor(x) });
  for (const s of [-.14, .14]) B.box('mikro', x + s, 1.15, z + .17, .045, .6, .05, METAL);
  B.box('solid', x, 2.98, z + .75, 3, .16, 1.45, DARK); B.box('glow', x, 2.89, z + .8, .5, .03, .3, [1, .85, .6]);
  board(B, C.atlas.text('NO: ' + (4 + 6 * floor(C.r() * 4)), '#1d4f8c', '#ffffff'), x, 3.32, z + .14, 2.6, .33);
  B.box('mikro', x + 1.35, 1.4, z + .1, .24, .42, .06, METAL); for (let i = 0; i < 4; i++) B.box('mikro', x + 1.35, 1.52 - i * .08, z + .14, .14, .025, .01, DARK);
  ground(B, 'solid', x - 1.4, z + .1, x + 1.4, z + 1.3, .06, STONE);
 for (const s of [-1.33, 1.33]) B.box('glow', x + s, 2.45, z + .13, .14, .26, .09, [1, .78, .5]);      // girişin iki yanında duvar lambası
}

/* --- Apartman adası: altı dükkân, üstü daire; arkada bahçe ve otopark --- */
function flats(C, L) {
  const { B, r } = C, { w, d, f } = L, n = w > 66 ? 3 : w > 38 ? 2 : 1, gap = 6, sw = (w - gap * (n - 1)) / n;
  ground(B, 'pave', -w / 2, -d / 2, w / 2, d / 2, .02, PAVE);
  const bd = min(16, d - 4), rows = d > 62 ? [d / 2 - 4 - bd / 2, -d / 2 + 2 + bd / 2] : [d / 2 - min(4, d - bd) - bd / 2];
  rows.forEach((z, row) => { for (let i = 0; i < n; i++) { const cx = -w / 2 + sw / 2 + i * (sw + gap), floors = 4 + floor(r() * 5), body = C.pick([WHITE, rgb('#e8d9bd'), rgb('#d7b49a'), rgb('#bfc9ce'), rgb('#c9ccb4'), rgb('#e3e0d8')]), accent = C.pick([rgb('#7c3f31'), rgb('#3d5866'), rgb('#57534c'), rgb('#96702f')]);
      block8(C, L, cx, z, min(sw, 30), bd - 1.5, floors, body, accent, floor(r() * 90), row === 0);
      if (row === 0) { const bw = min(sw, 30), m = max(1, Math.round(bw / 7.5)), step = bw / m, zs = z + (bd - 2.5) / 2;
        for (let j = 0; j < m; j++) { if (m > 1 && j === m >> 1) { entrance(C, cx - bw / 2 + (j + .5) * step, zs); continue; }
          const k = C.shop++ % SHOPS.length, sx = cx - bw / 2 + (j + .5) * step, c = ['#7a2320', '#1f4d3a', '#1f3f66', '#2b2d33', '#6a4a1c'][k % 5], wd = min(5.6, step - .9);
          B.box('solid', sx, 3.0, zs + .06, step - .24, .72, .1, rgb(c)); board(B, C.atlas.text(SHOPS[k], c, '#f4efe2'), sx, 3.0, zs + .13, wd, wd / 8);
          if (r() < .6) awning(B, sx, zs + .1, wd, rgb(c)); if (r() < .4) board(B, C.atlas.text(['İNDİRİM', 'AÇIK', 'HOŞ GELDİNİZ'][k % 3], k % 3 ? '#f4efe2' : '#b3121c', k % 3 ? '#23303f' : '#ffffff'), sx - step * .26, 1.55, zs + .06, 1.3, .17); door(B, sx + (r() < .5 ? -1 : 1) * step * .22, zs); } } } });
  if (d > 62) { const g = d / 2 - 4 - bd - 3; ground(B, 'lawn', -w / 2 + 1, -g, -2, g, .05, LAWN); ground(B, 'asph', 2, -g, w / 2 - 1, g, .05, ASPH); if (g > 6) parking(C, L, 4, w / 2 - 3, -g + 3, 0, .55);
    for (let x = -w / 2 + 4; x < -5; x += 7) for (let z = -g + 3; z < g - 2; z += 8) if (r() < .7) tree(L, x, z, .6); bench(C, L, -w / 4, g - 1.5, PI); }
  for (let x = -w / 2 + 3; x < w / 2; x += 10) potted(C, L, x, d / 2 - 1.4, .75);
}

/* --- Küçük artık arsa: yeşil --- */
function green(C, L) {
  const { B, r } = C, { w, d } = L;
  ground(B, 'lawn', -w / 2, -d / 2, w / 2, d / 2, .03, LAWN);
  if (min(w, d) > 14) path(B, -w / 2, 0, w / 2, 0, 2.4, .07, PAVE);
  for (let x = -w / 2 + 3; x < w / 2 - 2; x += 8) for (let z = -d / 2 + 3; z < d / 2 - 2; z += 8) if (abs(z) > 3) tree(L, x, z, .7 + r() * .15);
  if (w > 18 && d > 12) bench(C, L, 0, -2.2, 0);
}

const BUILD = { plaza, mall, hospital, school, mosque, park, station: fuel, site, flats, green };

/** Arsalara girmeyen köşe ve üçgenler: ızgaraya hizalı çim karolar. */
function infill(C, { id, grid }, vacant, claim) {
  const th = grid.angle * PI / 180, c = cos(th), s = sin(th), town = TOWNS.findIndex(t => t.id === id) + 1, S = 5, X = WX(grid.at[0]), Z = WZ(grid.at[1]);
  C.B.at(0, 0, 0, 0);
  const tiles = [];
  for (let j = -200; j <= 200; j++) for (let i = -200; i <= 200; i++) { const x = X + c * i * S - s * j * S, z = Z + s * i * S + c * j * S;
    if (inTown(x, z) === town && vacant(town, x, z, 3.3, 3.3, -th)) tiles.push([x, z]); }
  for (const [x, z] of tiles) {
    const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [x + (c * a - s * b) * S / 2, G + .035, z + (s * a + c * b) * S / 2]);
    C.B.quad('lawn', P, P.map(p => [p[0], -p[2]]), LAWN); claim(x, z, S / 2, S / 2, -th); }
}

/** @param vacant towns.js'in doluluk sınaması. */
export function buildYenisehir(textures, { vacant, claim }) {
  const town = TOWNS.find(t => t.id === 'yenisehir'), east = TOWNS.find(t => t.id === 'yenidogu'), r = rng(5023), kit = modernKit();
  const lots = [...findLots('yenisehir', town.grid, [-10, 8], [-6, 10], vacant), ...findLots('yenidogu', east.grid, [-4, 4], [-4, 4], vacant)];
  /* Önce özel yapılar: hedefe en yakın, yeterince büyük arsa */
  const want = (type, at, minW, minD) => { let best = null, bd = 1e9; for (const L of lots) { if (L.type || L.id !== 'yenisehir' || L.w < minW || L.d < minD) continue; const e = hypot(L.px - at[0], L.py - at[1]); if (e < bd) { bd = e; best = L; } } if (best) best.type = type; else console.warn('Yenişehir: arsa bulunamadı', type); return best; };
  const specials = { mall: want('mall', [598, 580], 76, 68), hospital: want('hospital', [668, 572], 70, 58), school: want('school', [562, 566], 66, 56), park: want('park', [634, 566], 56, 46), mosque: want('mosque', [620, 556], 46, 46), station: want('station', [548, 584], 36, 32) };
  for (const L of lots) { if (L.type) continue;
    const onBlvd = L.id === 'yenisehir' && (L.m === -1 || L.m === 0) && L.px > 545 && L.px < 670, big = L.w >= 56 && L.d >= 52;
    L.type = onBlvd && L.w >= 30 && L.d >= 30 ? 'plaza' : big ? L.id === 'yenidogu' || L.m >= 1 || r() < .3 ? 'site' : 'flats' : L.w >= 24 && L.d >= 18 ? 'flats' : 'green';
    L.central = L.px > 570 && L.px < 635; }
  const C = { B: kit.B, atlas: kit.atlas, r, pick: l => l[floor(r() * l.length)], cars: [], benches: [], bins: [], bollards: [], pits: [], trees: [], hedges: [], shop: 0, plaza: 0, site: 0 };
  for (const L of lots) { kit.B.at(L.f.x, L.f.y, L.f.z, L.f.yaw); L.trees = C.trees; BUILD[L.type](C, L); claim(L.x, L.z, L.w / 2, L.d / 2, L.f.yaw); }
  stats.lots = lots.length;
  C.lots = lots; buildBoulevard(C, extraLamps, G); buildViaducts(C, extraLamps); Object.assign(stats, buildSokak(C, textures));
  infill(C, town, vacant, claim); infill(C, east, vacant, claim);
  kit.flush();
  parkedCars(C.cars); benches(C.benches); bins(C.bins);
  /* yürüyüş yolu babaları: gece tepesi yanar */
  if (C.bollards.length) { const steel = weather(new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: .45, metalness: .6 }), { amp: .2 }), cap = kit.specs.glow.mat;
    scatter(new THREE.CylinderGeometry(.07, .085, .72, 8).translate(0, .36, 0), steel, C.bollards, { cell: 200, far: 260, layer: DETAIL_LAYER });
    const top = new THREE.CylinderGeometry(.085, .085, .12, 8).translate(0, .78, 0); top.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: top.attributes.position.count }, () => [1, .82, .52]).flat(), 3)); scatter(top, cap, C.bollards, { cell: 200, far: 420, cast: false, layer: DETAIL_LAYER }); }
  /* harita adları */
  const mid = (l, name) => { if (!l.length) return; const x = l.reduce((a, L) => a + L.x, 0) / l.length, z = l.reduce((a, L) => a + L.z, 0) / l.length, near = l.reduce((a, L) => hypot(L.x - x, L.z - z) < hypot(a.x - x, a.z - z) ? L : a);      // ortalama boşluğa (tepeye) düşebilir: en yakın adaya yaz
    districts.push({ name, x: near.x, z: near.z - (name === 'AVM Meydanı' ? 70 : 0) }); };
  for (const [key, name] of [['mall', 'AVM Meydanı'], ['hospital', 'Devlet Hastanesi'], ['school', 'Okul Kampüsü'], ['park', 'Şehir Parkı']]) if (specials[key]) mid([specials[key]], name);
  const sites = lots.filter(L => L.type === 'site' && L.id === 'yenisehir'); mid(sites.filter(L => L.px < 590), 'Rezidans Siteleri'); mid(sites.filter(L => L.px >= 590), 'Körfez Konutları');
  districts.push({ name: 'Plaza Bulvarı', x: WX(640), z: WZ(596.5) });
  return { lots, ...stats, cars: C.cars.length };
}
