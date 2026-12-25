/* Ferrari F40'ın prosedürel modeli: sert yüzeyli (hard-surface) kabuk, kabin, kanat, burun, kuyruk ve tekerlekler.
   Yöntem: gövde, araç boyunca kesitlerden (istasyon) örülür; her kesit aynı sırada özellik noktaları taşır (etek, kanal, koç çizgisi, omuz, çamurluk tepesi, kaput).
   Kanal kenarları ve ağızları çift satır/sütunla dik duvar olur; normaller açıya göre kırılır, düz paneller düz, kenarlar keskin kalır.
   Eksen: f = öne metre (z = -f), x = sağa, y = yukarı. */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, min, max, hypot, sqrt, clamp, lerp, smooth, curve } from './utils.js';
import { PHYS } from './physics.js';
import { asTexture, makeCanvas, textCanvas, grain } from './textures.js';

const FA = PHYS.a, RA = -PHYS.b, NOSE = 2.18, TAIL = -2.21, E = 6e-5;
const AXLES = [{ f: FA, R: .326, arch: .374, w: .255 }, { f: RA, R: PHYS.R, arch: .388, w: .335 }];          // gerçek F40 gibi arka lastik daha geniş ve yüksek

/* ---------- Ana hatlar ---------- */
const width = curve([[-2.24, .945], [-1.85, .970], [-1.4, .985], [-.75, .955], [0, .936], [.6, .930], [1.25, .955], [1.75, .932], [2.18, .885]]);
const coach = curve([[-2.24, .545], [0, .540], [1.25, .518], [2.18, .440]]);                                  // gövdeyi çepeçevre dolaşan siyah koç çizgisi
const shoulder = curve([[-2.24, .828], [-1.4, .838], [-.7, .800], [0, .768], [.8, .748], [1.25, .708], [1.75, .594], [2.18, .472]]);
const crown = curve([[-2.24, .902], [-1.4, .900], [-.7, .832], [0, .792], [.8, .776], [1.25, .745], [1.75, .626], [2.18, .490]]);      // çamurluk tepesi
const hood = curve([[-2.24, .888], [-1.4, .840], [-.6, .790], [.3, .765], [.95, .738], [1.35, .668], [1.8, .574], [2.18, .476]]);
const rear = f => smooth(-.55, -1.35, f);                                                                    // 0: ön gövde, 1: arka çamurluk (yuvarlak omuz)
const sill = f => .135 + .068 * smooth(-1.80, -2.20, f);                                                // etek; arkada difüzöre doğru yükselir
const archY = f => { for (const a of AXLES) { const d = abs(f - a.f); if (d < a.arch) return a.R + sqrt(a.arch ** 2 - d * d); } return 0; };
/** Yan yüzeyin x'i: koç çizgisinin üstünde içe yatık, altında dik, etekte içe kırık. Davlumbaz ağzında ince bir çıkıntı vardır. */
function sideX(f, y) {
  const c = coach(f), s = shoulder(f); let x = width(f) - (y >= c ? (.055 - .013 * smooth(-1.0, -2.0, f)) * (y - c) / (s - c) : .014 * min(1, (c - y) / (c - .215)) + max(0, .215 - y) * .6);
  for (const a of AXLES) { const lip = hypot(f - a.f, max(y, a.R) - a.R) - a.arch; if (lip < .09) x += .007 * (1 - max(lip, 0) / .09); } return x;
}
/** Burunda plan görünüşü: köşeler geriye süpürülür, burun üstü ve çene hafif kırıktır. */
const warp = (f, x, y) => f - max(0, (f - 1.66) / (NOSE - 1.66)) ** 1.6 * (.20 * (abs(x) / .9) ** 2.6 + max(0, y - .451) * 1.6 + max(0, .215 - y) * .35);
const P = (f, x, y) => [x, y, -warp(f, x, y)];

/* NACA kanalları: dar başlar, genişleyerek derinleşir; ağızda dik karanlık duvarla biter. t = 0..1 */
const LOW = { a: .28, b: -.80, depth: .125 }, HIGH = { a: -.48, b: -.87, depth: .075 }, NACA = { a: 1.74, b: 1.30, depth: .052 };
const ramp = (d, f) => f > d.a || f < d.b ? 0 : (d.a - f) / (d.a - d.b);
const open = (d, f) => f < d.b ? max(0, 1 - (d.b - f) / .16) : ramp(d, f);                                // kenar açıklığı: ağızdan sonra kapanır, duvar tam örtülür

/* Arka çamurluktaki dikey soğutma yarıkları: tekerleğin ardında, koç çizgisinin üstünde. */
const GILLS = { at: [-1.866, -1.918, -1.970, -2.022], half: .0125, y0: .590, y1: .762, depth: .030 }, inGill = f => GILLS.at.some(c => abs(f - c) < GILLS.half);

function sideRows(f) { // [y, içe derinlik]
  const c = coach(f), s = shoulder(f), g = smooth(-1.0, -1.6, f), t = ramp(LOW, f), u = ramp(HIGH, f), k = open(LOW, f) ** .7, m = open(HIGH, f) ** .7, lo = .215, hi = c - .011, l2 = c + .011;
  const dl = lerp(lerp(lo, hi, .49), .272, k), dh = lerp(lerp(lo, hi, .51), .476, k), ul = lerp(lerp(lerp(l2, s, .60), .600, m), GILLS.y0, g), uh = lerp(lerp(lerp(l2, s, .62), s - .030, m), GILLS.y1, g), d = LOW.depth * t, e = HIGH.depth * u + (inGill(f) ? GILLS.depth : 0);
  return [[sill(f), 0], [lo, 0], [dl, 0], [dl + E, d], [dh, d], [dh + E, 0], [hi, 0], [l2, 0], [ul, 0], [ul + E, e], [uh, e], [uh + E, 0], [s, 0]];
}
function topRows(f, ducts = true) { // [x, y] omuzdan ortaya
  const s = shoulder(f), xs = sideX(f, s), C = crown(f), H = hood(f), b = rear(f), x4 = xs - lerp(.44, .36, b), t = ducts ? ramp(NACA, f) : 0, hw = lerp(.010, .088, ducts ? open(NACA, f) ** .7 : 0), d = NACA.depth * t, h = x => H + .010 * (1 - (x / x4) ** 2);
  const arc = (x, y, a) => [xs - lerp(x, .080 * (1 - cos(a)), b), lerp(s, C, lerp(y, sin(a), b))];                    // önde kırık kenar, arkada omuz çizgisine oturan yay
  return [arc(.011, .31, .39), arc(.022, .62, .785), arc(.056, .81, 1.18), arc(.09, 1, PI / 2), [xs - lerp(.37, .27, b), C - .006], [x4, H], [.29 + hw + E, h(.29 + hw)], [.29 + hw, h(.29 + hw) - d], [.29 - hw, h(.29 - hw) - d], [.29 - hw - E, h(.29 - hw)], [0, h(0)]];
}
/** Kaput / çamurluk yüzeyinin yüksekliği. */
function topY(f, x) { const s = shoulder(f), r = [[sideX(f, s), s], ...topRows(f, false)]; x = abs(x); for (let k = 1; k < r.length; k++) if (x >= r[k][0]) { const [a, b] = [r[k - 1], r[k]]; return lerp(b[1], a[1], clamp((x - b[0]) / (a[0] - b[0] || 1), 0, 1)); } return r.at(-1)[1]; }

/** Malzeme kovalarına ayrılmış üçgen yığını; S'li yöntemler sağ yarıyı sola da yansıtır. */
class Soup {
  b = {};
  tri(k, a, b, c) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; if (hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-9) (this.b[k] ||= []).push(...a, ...b, ...c); }
  quad(k, a, b, c, d) { this.tri(k, a, b, c); this.tri(k, a, c, d); }
  quadS(k, ...q) { this.quad(k, ...q); const m = q.map(([x, y, z]) => [-x, y, z]).reverse(); this.quad(k, ...m); }
  /** us × vs ızgarası; pick null döndürürse hücre boş kalır (delik). */
  grid(us, vs, at, pick, both = true) { for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) { const k = typeof pick === 'string' ? pick : pick((us[i - 1] + us[i]) / 2, (vs[j - 1] + vs[j]) / 2); if (k) this[both ? 'quadS' : 'quad'](k, at(us[i - 1], vs[j - 1]), at(us[i - 1], vs[j]), at(us[i], vs[j]), at(us[i], vs[j - 1])); } }
  geo(k, angle = .36) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.b[k] || [], 3)); return toCreasedNormals(g, angle); }
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n));
/** (z, y) düzleminde profil → x boyunca kalınlık veren pahlı ekstrüzyon, x'te ortalanmış. */
function extrudeX(points, span, bevel) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), { depth: span - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
  return g.translate(0, 0, -(span - 2 * bevel) / 2).rotateY(-PI / 2);
}

/** @param M malzemeler; mesh(geo, mat, parent, cast) ağ ekler. Döndürdükleri: kabin grubu, güverte, açılır farlar. */
export function buildF40Body(M, mesh, body) {
  const S = new Soup(), group = new THREE.Group(), cabinGrp = new THREE.Group(); body.add(group); group.add(cabinGrp);
  const add = (g, m, p = group, cast = true) => mesh(g, m, p, cast);
  const box = (w, h, d, x, y, f, m, p = group) => { const o = add(new THREE.BoxGeometry(w, h, d), m, p); o.position.set(x, y, -f); return o; };

  /* --- Kabuk --- */
  const cols = [...steps(TAIL, NOSE, 62), LOW.a, LOW.b + E, LOW.b - E, HIGH.a, HIGH.b + E, HIGH.b - E, NACA.a, NACA.b + E, NACA.b - E, .93, 1.66, -2.03, -2.16, ...GILLS.at.flatMap(c => [-1, 1].flatMap(s => [-E, E].map(e => c + s * GILLS.half + e)))];
  for (const a of AXLES) { for (let k = 0; k <= 28; k++) cols.push(a.f + a.arch * cos(k / 28 * PI) * .9999); cols.push(a.f + a.arch + .003, a.f - a.arch - .003); }
  cols.sort((a, b) => b - a); const fs = cols.filter((f, i) => !i || cols[i - 1] - f > 2e-5 && f >= TAIL && f <= NOSE);
  const NS = sideRows(0).length;
  const column = f => { const ay = archY(f), side = sideRows(f).map(([y, d]) => { y = max(y, ay); return P(f, sideX(f, y) - d, y); }); return side.concat(topRows(f).map(([x, y]) => P(f, x, y))); };
  const pick = (r, f, wall) => {
    if (r === 6) return 'matte';                                                                            // koç çizgisi
    if (r === 3) { const t = ramp(LOW, f); return wall === 'low' ? 'well' : t > .62 ? 'matte' : 'paint'; }
    if (r >= 8 && r <= 10 && (wall === 'gill' || inGill(f))) return r === 9 && wall !== 'gill' ? 'matte' : 'well';
    if (r === 9) { const t = ramp(HIGH, f); return wall === 'high' ? 'well' : t > .35 ? 'matte' : 'paint'; }
    if (r === 2 || r === 4) return ramp(LOW, f) > .62 ? 'matte' : 'paint';
    if (r === NS - 1 + 8) { const t = ramp(NACA, f); return wall === 'naca' ? 'well' : t > .45 ? 'matte' : 'paint'; }
    return r >= NS - 1 + 5 && f < .93 && f > -2.03 ? 'deck' : 'paint';                                        // kabin ve motorun altı
  };
  for (let c = 1; c < fs.length; c++) { const A = column(fs[c - 1]), B = column(fs[c]), f = (fs[c - 1] + fs[c]) / 2, thin = fs[c - 1] - fs[c] < 3 * E, wall = !thin ? '' : abs(f - LOW.b) < E ? 'low' : abs(f - HIGH.b) < E ? 'high' : abs(f - NACA.b) < E ? 'naca' : f < -1.8 ? 'gill' : '';
    for (let r = 0; r < A.length - 1; r++) S.quadS(pick(r, f, wall), A[r], A[r + 1], B[r + 1], B[r]);
    const a = sill(fs[c - 1]), b = sill(fs[c]), tun = f < -1.72, xi = tun ? .66 : .5; if (!tun) S.quad('well', [.5, a, A[0][2]], [-.5, a, A[0][2]], [-.5, b, B[0][2]], [.5, b, B[0][2]]); if (!archY(f)) S.quadS('well', A[0], [xi, a, A[0][2]], [xi, b, B[0][2]], B[0]); }                        // düz alt taban, davlumbazlar açık

  /* --- Burun yüzü: ızgara, fren kanalları ve far yuvaları gerçek deliklerdir --- */
  const topEdge = (() => { const s = shoulder(NOSE), r = [[sideX(NOSE, s), s], ...topRows(NOSE)].map(([x, y]) => P(NOSE, x, y)); return x => { for (let k = 1; k < r.length; k++) if (x >= r[k][0] - 1e-9) { const a = r[k - 1], b = r[k], t = clamp((x - b[0]) / (a[0] - b[0] || 1), 0, 1); return b.map((v, n) => lerp(v, a[n], t)); } return r.at(-1); }; })();
  const XE = sideX(NOSE, shoulder(NOSE)), nx = [...new Set([0, .11, .22, .33, .43, .47, .50, .56, .62, .68, .74, .79, .83, XE, ...topRows(NOSE).map(p => p[0])])].sort((a, b) => a - b),          // kaput kenarının köşe noktaları da var: birleşimde çatlak kalmaz
     ny = [.135, .160, .215, .288, .312, .414, coach(NOSE) - .011, coach(NOSE) + .011, 9];
  const holes = [{ x0: 0, x1: .43, y0: .160, y1: .288, d: .16 }, { x0: .50, x1: .79, y0: .160, y1: .288, d: .13 }, { x0: .47, x1: .83, y0: .312, y1: .414, d: .10, lamp: true }];
  const face = (x, y, d = 0) => { if (y === 9) return topEdge(x); const p = P(NOSE, x > .74 ? lerp(.74, sideX(NOSE, y), (x - .74) / (XE - .74)) : x, y); p[2] += d; return p; };
  S.grid(nx, ny, face, (x, y) => holes.some(h => x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1) ? null : y > ny[6] && y < ny[7] ? 'matte' : 'paint');
  for (const h of holes) { const xs = nx.filter(x => x >= h.x0 && x <= h.x1), k = h.lamp ? 'bowl' : 'matte', wall = (a, b) => S.quadS(k, face(...a), face(...b), face(...b, h.d), face(...a, h.d));
    for (let i = 1; i < xs.length; i++) { wall([xs[i - 1], h.y0], [xs[i], h.y0]); wall([xs[i - 1], h.y1], [xs[i], h.y1]); } if (h.x0) wall([h.x0, h.y0], [h.x0, h.y1]); wall([h.x1, h.y0], [h.x1, h.y1]);
    S.grid(xs, [h.y0, h.y1], (x, y) => face(x, y, h.d), h.lamp ? 'bowl' : 'well');
    if (h.lamp) S.grid(xs, [h.y0, h.y1], (x, y) => face(x, y, -.001), 'lens'); }
  { const bars = []; for (const y of [.186, .211, .236, .261]) { const g = new THREE.BoxGeometry(.86, .005, .02, 12, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - warp(NOSE, p.getX(i), y) + .035); g.translate(0, y, 0); bars.push(g); } for (const x of steps(-.4, .4, 10)) bars.push(new THREE.BoxGeometry(.005, .126, .012).translate(x, .224, -warp(NOSE, x, .224) + .045)); add(mergeGeometries(bars), M.matte); }
  { const g = new THREE.BoxGeometry(1.72, .022, .16, 28, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) * (p.getZ(i) < 0 ? 1.2 : 1) - warp(NOSE, x, .2) + .05); } add(g.translate(0, .122, 0), M.matte); }          // ön dudak
  const round = (r, d, x, y, z, m, p = group) => { const o = add(new THREE.CylinderGeometry(r, r, d, 28).rotateX(PI / 2), m, p, false); o.position.set(x, y, z); return o; };
  for (const s of [-1, 1]) { const z = x => -warp(NOSE, x, .36);                                                  // şeffaf camın arkasındaki yardımcı far ve sinyal
    round(.046, .03, s * .545, .363, z(.545) + .062, M.lip); round(.039, .012, s * .545, .363, z(.545) + .045, M.head);
    const sig = box(.115, .064, .02, s * .72, .363, -z(.72) - .062, M.amber); sig.rotation.y = -s * .32; const bez = box(.135, .082, .012, s * .72, .363, -z(.72) - .076, M.lip); bez.rotation.y = -s * .32; }

  /* --- Kabin: ön cam, direkler, yan camlar, tavan ve kuyruğa inen yelkenler --- */
  const edgeY = curve([[-2.16, .893], [-1.75, .928], [-1.2, 1.005], [-.62, 1.088], [-.2, 1.102], [.14, 1.082], [.55, .938], [.98, .772]]), edgeX = curve([[-2.16, .665], [-1.3, .600], [-.6, .555], [.14, .565], [.98, .695]]), baseX = curve([[-2.16, .765], [-.8, .770], [.2, .750], [.98, .705]]), dome = curve([[-2.16, .004], [-.6, .018], [.1, .024], [.98, .032]]);
  const cv = [0, .07, .16, .90, 1], cu = [.055, .15, .36, .58, .79, 1], CF = [.98, .93, ...steps(.86, .24, 9), .195, .14, .04, -.08, -.2, -.32, -.42, -.48, -.56, -.62, -.68, -.82, ...steps(-.95, -1.95, 8), -2.04, -2.16];
  const cabinPt = (f, x, y, X) => { const q = 1 - (x / X) ** 2, ff = f + .15 * smooth(0, .98, f) * q; return [x, f === .98 ? topY(ff, x) - .012 : y + dome(f) * q, -ff]; };
  const cabinCol = f => { const xb = baseX(f), yb = crown(f) - .02, X = edgeX(f), y = max(edgeY(f), yb + .003); return [...cv.map(v => [lerp(xb, X, v), f === .98 ? topY(f, lerp(xb, X, v)) - .012 : lerp(yb, y, v), -f]), ...cu.map(u => cabinPt(f, X * (1 - u), y, X))]; };
  const cabinPick = (r, f) => {
    if (r === 0) return f > -.42 && f < .93 ? 'seal' : 'paint';
    if (r < 3) return f > -.42 ? 'glass' : f < -.48 && f > -.82 && r === 2 ? 'seal' : 'paint';
    if (r < 5) return 'paint';                                                                                // ön direk, tavan kenarı, yelken
    if (r === 5) return f > .14 ? 'seal' : 'paint';
    if (f > .14) return f > .93 || f < .195 ? 'seal' : 'glass'; return f < -.68 && f > -2.04 ? 'smoke' : 'paint'; };
  const K = new Soup(); for (let c = 1; c < CF.length; c++) { const A = cabinCol(CF[c - 1]), B = cabinCol(CF[c]), f = (CF[c - 1] + CF[c]) / 2; for (let r = 0; r < A.length - 1; r++) K.quadS(cabinPick(r, f), A[r], A[r + 1], B[r + 1], B[r]); }
  for (const [k, m] of [['paint', M.paint], ['glass', M.glass], ['smoke', M.smoke], ['seal', M.matte]]) add(K.geo(k, .3), m, cabinGrp, k !== 'smoke');
  { // füme arka kapak: enine panjurlar, altında motor
    const slats = [], surf = (f, x) => { const X = edgeX(f); return edgeY(f) + dome(f) * (1 - (x / X) ** 2); };
    for (const f of steps(-.78, -1.98, 12)) { const g = new THREE.BoxGeometry(2 * edgeX(f) * .82, .009, .066, 10, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + surf(f, p.getX(i)) + .013 + p.getZ(i) * .10); slats.push(g.translate(0, 0, -f)); }
    for (const x of [-.28, 0, .28]) for (const [a, b] of [[-.74, -1.35], [-1.35, -2.02]]) { const g = new THREE.BoxGeometry(.014, .012, hypot(b - a, surf(b, x) - surf(a, x))).rotateX(-Math.atan2(surf(b, x) - surf(a, x), a - b)); slats.push(g.translate(x, (surf(a, x) + surf(b, x)) / 2 + .004, -(a + b) / 2)); }
    add(mergeGeometries(slats), M.matte, cabinGrp);
    for (const s of [-1, 1]) { box(.17, .07, .46, s * .34, .865, -1.18, M.lip, cabinGrp); const c = add(new THREE.CylinderGeometry(.036, .036, .5, 16).rotateX(PI / 2), M.caliper, cabinGrp); c.position.set(s * .14, .885, 1.16); box(.10, .05, .26, s * .16, .86, -1.66, M.lip, cabinGrp); } }
  for (const s of [-1, 1]) { // kırmızı kumaş koltuklar; yan camdan görünür
    const seat = add(extrudeX([[0, 0], [.12, 0], [.20, .30], [.13, .31], [.06, .12]], .34, .02), M.seat, cabinGrp); seat.position.set(s * .33, .70, .12);
    for (const y of [.26, .44, .62, .80]) { const g = new THREE.BoxGeometry(.012, .010, .27), f = -.65, a = crown(f) - .02, b = edgeY(f), o = add(g, M.black, cabinGrp); o.position.set(s * (lerp(baseX(f), edgeX(f), y) + .006), lerp(a, b, y), -f); }          // arka çeyrek panjuru
    // düz, köşeli yan ayna
    const m = add(extrudeX([[0, 0], [.085, .008], [.095, .095], [.030, .100]], .165, .010), M.paint, cabinGrp); m.position.set(s * .905, .845, -.70); m.rotation.y = -s * .10;
    const g = box(.140, .072, .004, s * .905, .897, .600, M.lip, cabinGrp); g.rotation.x = -.06; const arm = box(.13, .016, .05, s * .80, .838, .66, M.matte, cabinGrp); arm.rotation.z = s * .22; }
  { const w = new THREE.CatmullRomCurve3([[.05, 1.04], [-.18, .86], [-.42, .72]].map(([x, f]) => { const q = 1 - (x / edgeX(f)) ** 2; return new THREE.Vector3(x, edgeY(f) + dome(f) * q + .012, -(f + .15 * smooth(0, .98, f) * q)); })); add(new THREE.TubeGeometry(w, 14, .006, 6), M.matte, cabinGrp, false); }                      // tek silecek

  /* --- Panel aralıkları, kapı kolu, açılır far kapakları: yüzeyi izleyen ince şeritler --- */
  const onSide = (f, y, lift) => P(f, sideX(f, y) + lift, y), onTop = (f, x, lift) => { const p = P(f, x, topY(f, x)); p[1] += lift; return p; };
  function stroke(path, half, at, key, lift = .0016) { for (let k = 1; k < path.length; k++) { const [a, b] = path[k - 1], [c, d] = path[k], L = hypot(c - a, d - b), n = max(1, Math.ceil(L / .06)), u = -(d - b) / L * half, v = (c - a) / L * half;
    for (let i = 0; i < n; i++) { const p = (t, s) => at(lerp(a, c, t) + u * s, lerp(b, d, t) + v * s, lift); S.quadS(key, p(i / n, -1), p(i / n, 1), p((i + 1) / n, 1), p((i + 1) / n, -1)); } } }
  const rows = f => sideRows(f), dr = -.44, R = rows(dr);
  stroke([[.76, .165], [.735, .52], [.70, shoulder(.70)]], .0035, onSide, 'gap'); stroke([[.76, .165], [dr, .165], [dr, R[2][0]]], .0035, onSide, 'gap'); stroke([[dr, R[5][0]], [dr - .01, shoulder(dr)]], .0035, onSide, 'gap');
  stroke([[-.94, .56], [-.94, shoulder(-.94)]], .003, onSide, 'gap'); stroke([[.80, .55], [.80, shoulder(.80)]], .003, onSide, 'gap');
  stroke([[.80, sideX(.80, shoulder(.80)) - .002], [.80, .72]], .003, onTop, 'gap'); stroke([[-.94, sideX(-.94, shoulder(-.94)) - .002], [-.94, .78]], .003, onTop, 'gap');
  stroke([[1.02, .60], [1.90, .47], [2.08, .40], [2.08, 0]], .003, onTop, 'gap');                                                                        // ön kaput hattı
  stroke([[-.22, .672], [-.36, .672]], .017, onSide, 'gap', .002); stroke([[-.235, .672], [-.345, .672]], .007, onSide, 'handle', .010);                             // siyah kapı kolu
  const pods = [-1, 1].map(s => { const x0 = .540, x1 = .782, f0 = 1.61, f1 = 1.90, hinge = new THREE.Vector3(0, topY(f0, .7), -f0), pod = new THREE.Group(); pod.position.copy(hinge); group.add(pod);
    const L = new Soup(), local = (f, x) => { const p = onTop(f, x, .006); return [p[0] * s, p[1] - hinge.y, p[2] - hinge.z]; }, us = steps(f0, f1, 6), vs = steps(x0, x1, 5); for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) { const q = [local(us[i], vs[j - 1]), local(us[i], vs[j]), local(us[i - 1], vs[j]), local(us[i - 1], vs[j - 1])]; L.quad('p', ...(s > 0 ? q.reverse() : q)); }
    add(L.geo('p'), M.lid, pod); const zf = -(f1 - f0) + .075, y = topY(f1, .7) - hinge.y - .014, inner = new THREE.Group(); pod.add(inner); pod.userData.inner = inner; box(.226, .080, .20, s * .661, y - .040, -zf - .10, M.black, inner);
    for (const dx of [-.052, .052]) round(.034, .01, s * .661 + dx, y - .040, zf - .006, M.head, inner); return pod; });
  { const x0 = .535, x1 = .787, f0 = 1.605, f1 = 1.905; const us = steps(f1, f0, 6), vs = steps(x1, x0, 5); S.grid(us, vs, (f, x) => onTop(f, x, .0012), 'well'); }

  /* --- Kuyruk (Kammback): kabuk yuvarlanarak arka yüze döner; gömme petek ızgara, ayrı stop/sinyal lambaları, tampon yuvasında üçlü egzoz, tünelli difüzör --- */
  { const Z0 = -TAIL, ZF = 2.285, V = p => new THREE.Vector2(...p), qz = (key, a, b, za, zb) => S.quad(key, [...a, za], [...a, zb], [...b, zb], [...b, za]);
    const edge = column(TAIL).map(p => [p[0], p[1]]).filter((p, i, a) => !i || hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-3), last = edge.length - 1;
    const nrm = edge.map((_, i) => { if (!i) return [1, 0]; if (i === last) return [0, 1]; const a = edge[i - 1], b = edge[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
    const ring = t => edge.map(([x, y], i) => [x - nrm[i][0] * .034 * (1 - cos(t)), y - nrm[i][1] * .034 * (1 - cos(t)), Z0 + (ZF - Z0) * sin(t)]);
    for (let k = 1; k <= 6; k++) { const A = ring((k - 1) / 12 * PI), B = ring(k / 12 * PI); for (let i = 0; i < last; i++) S.quadS(abs((edge[i][1] + edge[i + 1][1]) / 2 - coach(TAIL)) < .004 ? 'matte' : 'paint', A[i], A[i + 1], B[i + 1], B[i]); }
    /** Köşeleri yuvarlatılmış dikdörtgenin noktaları. */
    const rrect = (cx, cy, hw, hh, rad, n = 6) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([sx, sy, q]) => steps(0, PI / 2, n).map(a => [cx + sx * (hw - rad) + rad * cos(a + q * PI / 2), cy + sy * (hh - rad) + rad * sin(a + q * PI / 2)]));
    const rim = ring(PI / 2).map(p => [p[0], p[1]]), low = [[.165, .235], [.205, .345], [.600, .345], [.665, .212]], right = [...low, ...rim], shape = new THREE.Shape([...right, ...right.slice(0, -1).map(([x, y]) => [-x, y]).reverse()].map(V));
    const XC = sideX(TAIL, coach(TAIL)) - .032, GY = .6875, EY = .437, grille = rrect(0, GY, .838, .1275, .045), nest = rrect(0, EY, .160, .056, .052, 8); for (const h of [grille, nest]) shape.holes.push(new THREE.Path(h.map(V)));
    { const g = new THREE.ShapeGeometry(shape).translate(0, 0, ZF), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * .20, b = (p.getY(i) - .50) * .75, l = hypot(a, b, 1); n.setXYZ(i, a / l, b / l, 1 / l); } add(g, M.paint); }          // yansımada hafif bombe: normal konumla doğrusal değişir
    for (const [h, z] of [[grille, 2.12], [nest, 2.14]]) { h.forEach((p, i) => qz('matte', p, h[(i + 1) % h.length], ZF, z)); add(new THREE.ShapeGeometry(new THREE.Shape(h.map(V))).translate(0, 0, z), M.well, group, false); }
    { const b = [[0, .235], ...low, rim[0]]; for (let i = 1; i < b.length; i++) { const [p, q] = [b[i - 1], b[i]]; S.quadS('paint', [...p, ZF], [...p, ZF - .09], [...q, ZF - .09], [...q, ZF]); } }        // tampon altının kalınlığı
    S.quadS('gapR', [0, coach(TAIL) - .008, ZF + .002], [XC, coach(TAIL) - .008, ZF + .002], [XC, coach(TAIL) + .008, ZF + .002], [0, coach(TAIL) + .008, ZF + .002]);

    const LAMP_X = { stop: .566, signal: .743 };                                                          // referans fotoğraftaki gibi sinyal dışta, stop içte; yer değiştirmek için iki sayıyı takas et
    // petek: gerçek delikli (saydam) ince ağ; 3 cm arkasında karanlık boşluk ve susturucu görünür
    const comb = asTexture(makeCanvas(512, 128, (g, w, h) => { g.fillStyle = '#3a3d41'; g.fillRect(0, 0, w, h); grain(g, w, h, 16); const cw = w / 7, rad = cw / Math.sqrt(3), hex = (x, y, k) => { g.beginPath(); for (let a = 0; a < 6; a++) g.lineTo(x + k * rad * sin(a * PI / 3), y + k * rad * cos(a * PI / 3) * (h / (rad * 3))); g.closePath(); };
      for (let j = -1; j < 4; j++) for (let i = -1; i < 9; i++) { const x = (i + (j & 1 ? .5 : 0)) * cw, y = j * h / 2; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#0b0c0d'; hex(x, y + 3, .86); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; hex(x, y, .78); g.fill(); } }), true, 1 / .098, 1 / .0245);
    const net = new THREE.Shape(grille.map(V)); for (const s of [-1, 1]) for (const x of Object.values(LAMP_X)) net.holes.push(new THREE.Path().absarc(s * x, GY, .084, 0, 2 * PI, true));
    add(new THREE.ShapeGeometry(net, 40), new THREE.MeshStandardMaterial({ map: comb, transparent: true, roughness: .55, metalness: .5 }), group, false).position.z = 2.258;
    { const g = new THREE.LatheGeometry([[0, -.50], [.050, -.50], [.062, -.485], [.062, -.30], [.066, -.295], [.066, -.27], [.062, -.265], [.062, .265], [.066, .27], [.066, .295], [.062, .30], [.062, .485], [.050, .50], [0, .50]].map(V), 28).rotateZ(PI / 2); add(g, M.muffler, group, false).position.set(0, GY - .035, 2.185); }

    // lambalar: siyah yuva > metal yansıtıcı çanak > basamaklı renk halkaları > bombeli cam.
    for (const sd of [-1, 1]) for (const kind of ['stop', 'signal']) { const stop = kind === 'stop', col = stop ? M.tail : M.signal, at = (pts, m) => { const o = add(new THREE.LatheGeometry(pts.map(V), 44).rotateX(PI / 2), m, group, false); o.position.set(sd * LAMP_X[kind], GY, 2.205); };
      at([[.085, 0], [.085, .080], [.082, .086], [.078, .083], [.0755, .030]], M.gloss); at([[.0755, .030], [.062, .014], [.042, .006], [.024, .008]], M.lip);
      at([[.073, .036], [.069, .046], [.060, .048], [.055, .038]], col); at([[.048, .028], [.044, .038], [.036, .039], [.032, .028]], col); at([[.026, .026], [.022, .038], [.012, .042], [0, .043]], stop ? M.tail : M.revL);
      at([[.0775, .066], [.072, .075], [.056, .0825], [.054, .0815], [.040, .0865], [.038, .0855], [.022, .0885], [0, .0895]], stop ? M.lensR : M.lensA); }

    // plaka: ızgaranın ortasında, ince siyah çerçeve
    box(.500, .134, .016, 0, GY - .006, -2.268, M.gloss); const plate = add(new THREE.PlaneGeometry(.468, .102), new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(512, 112, '#cfcdc6', '#17181a', '35 SHL 08', '700 88px Arial')), roughness: .45 }), group, false); plate.position.set(0, GY - .006, 2.2768);
    // metal "Ferrari" yazısı: ızgaranın hemen üstündeki boyalı dudakta
    { const word = asTexture(makeCanvas(1024, 160, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.save(); g.scale(1.42, 1); let x = 14; g.font = '700 176px "Times New Roman", Tinos, Georgia, serif'; g.fillText('F', x, 146); x += 100; g.font = '700 150px "Times New Roman", Tinos, Georgia, serif'; for (const ch of 'errari') { g.fillText(ch, x, 146); x += g.measureText(ch).width + 13; } g.restore(); g.fillRect(150, 28, 790, 15); }), false);
      const geo = new THREE.PlaneGeometry(.262, .041), y = .8385; add(geo, new THREE.MeshBasicMaterial({ color: 0x120202, alphaMap: word, transparent: true, opacity: .8, depthWrite: false }), group, false).position.set(.0014, y - .0018, ZF + .0012);
      M.badge.alphaMap = word; const o = add(geo, M.badge, group, false); o.position.set(0, y, ZF + .004); o.renderOrder = 1; }

    // tampon: reflektörler, köşe ızgaraları, koyu yuvada üçlü egzoz
    for (const sd of [-1, 1]) { box(.130, .058, .010, sd * .690, EY, -ZF, M.black); box(.106, .036, .012, sd * .690, EY, -ZF - .004, M.refl); for (const k of [-.35, 0, .35]) box(.0025, .034, .002, sd * .690 + k * .106, EY, -ZF - .0105, M.gap); }
    for (const y of [.236, .254, .272]) S.quadS('gapR', [.700, y, ZF + .002], [.868, y, ZF + .002], [.868, y + .006, ZF + .002], [.700, y + .006, ZF + .002]);
    for (const y of [.262, .280]) S.quadS('gapR', [0, y, ZF + .002], [.150, y, ZF + .002], [.150, y + .006, ZF + .002], [0, y + .006, ZF + .002]);
    { const b = new THREE.Shape(rrect(0, EY, .168, .064, .060, 8).map(V)); b.holes.push(new THREE.Path(nest.map(V))); add(new THREE.ExtrudeGeometry(b, { depth: .004, bevelThickness: .002, bevelSize: .002, bevelOffset: -.002, bevelSegments: 2 }).translate(0, 0, ZF - .001), M.black); }
    for (const [x, q] of [[-.096, .044], [0, .039], [.096, .044]]) { const tube = (pts, m) => add(new THREE.LatheGeometry(pts.map(V), 36).rotateX(PI / 2), m, group, false).position.set(x, EY, 2.145);
      tube([[q - .006, .105], [q - .006, .146], [q - .003, .151], [q, .146], [q, 0]], M.pipe); tube([[q - .0062, 0], [q - .0062, .108]], M.well); round(q - .005, .004, x, EY, 2.175, M.well); }

    // difüzör: yükselen iki tünel, orta omurga ve alçak, geriye kavisli kanatçıklar
    const roof = z => .135 + .205 * clamp((z - 1.70) / .57, 0, 1) ** 1.6, zs = steps(1.70, 2.27, 10), bez = (a, m, b) => steps(0, 1, 8).map(t => [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k]));
    add(extrudeX([...zs.map(z => [z, roof(z)]), ...zs.map(z => [z, roof(z) + .010]).reverse()], 1.33, 0), M.matte); add(extrudeX([[1.84, .160], [2.195, .236], [2.195, .350], [1.84, .230]], .335, .004), M.matte);
    for (const sd of [-1, 1]) { add(extrudeX([[1.80, .150], [2.20, .206], [2.20, .345], [1.80, .230]], .020, .003), M.matte).position.x = sd * .664;
      for (const x of [.305, .402, .499]) add(extrudeX([...bez([1.84, .150], [2.10, .112], [2.290, .172]), ...bez([2.288, .184], [2.215, .200], [2.150, roof(2.15) + .004]), [1.98, roof(1.98) + .004]], .018, .004), M.matte).position.x = sd * x; } }

  /* --- Arka kanat: çamurluktan yükselip yuvarlak köşeyle kanada dönen tek parça süpürme yüzey --- */
  { const W = new Soup(), path = [[.858, .838], [.856, .87], [.850, .94], [.843, 1.02], [.839, 1.06], ...steps(.10, PI / 2, 8).map(a => [.773 + .066 * cos(a), 1.066 + .066 * sin(a)]), [.48, 1.1335], [.24, 1.1345], [0, 1.135]];
    const lead = curve([[.80, 1.40], [.86, 1.58], [.94, 1.755], [1.02, 1.88], [1.07, 1.935], [1.135, 1.985]]), trail = curve([[.79, 2.225], [1.06, 2.285], [1.135, 2.325]]), thick = curve([[.79, .086], [1.02, .064], [1.08, .044], [1.135, .030]]);
    const half = [...steps(0, PI / 2, 5).map(a => [.07 * (1 - cos(a)), sin(a)]), [.5, 1], [.90, .84], [1, .60]], loop = [...half, ...half.slice(1).map(([u, o]) => [u, -o]).reverse(), half[0]];
    const rows_ = path.map(([x, y], i) => { const a = path[max(i - 1, 0)], b = path[min(i + 1, path.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), nx_ = i === path.length - 1 ? 0 : (b[1] - a[1]) / l, ny_ = i === path.length - 1 ? 1 : (a[0] - b[0]) / l, h = thick(y) / 2, z0 = lead(y), z1 = trail(y); return loop.map(([u, o]) => [x + nx_ * o * h, y + ny_ * o * h, lerp(z0, z1, u)]); });
    for (let i = 1; i < rows_.length; i++) for (let j = 1; j < loop.length; j++) W.quadS('p', rows_[i - 1][j - 1], rows_[i][j - 1], rows_[i][j], rows_[i - 1][j]); add(W.geo('p', .5), M.paint); }

  const deck = add(S.geo('deck'), M.matte);
  for (const [k, m] of [['paint', M.paint], ['matte', M.matte], ['bowl', M.bowl], ['well', M.well], ['lens', M.lens], ['gap', M.gap], ['gapR', M.gap], ['handle', M.black]]) add(S.geo(k), m, group, k === 'paint');
  for (const s of [-1, 1]) for (const a of AXLES) { // davlumbaz: üst yarım silindir, iç duvar
    const X = sideX(a.f, a.R) - .003, x0 = .56, R = a.arch + .004, put = (g, x, y) => add(g, M.well, group, false).position.set(s * x, y, -a.f);
    put(new THREE.CylinderGeometry(R, R, X - x0, 40, 1, true, 0, PI).rotateZ(PI / 2), (X + x0) / 2, a.R); put(new THREE.CircleGeometry(R, 40, 0, PI).rotateY(PI / 2), x0, a.R); put(new THREE.BoxGeometry(.01, a.R - .13, 2 * R), x0, (a.R + .13) / 2); }
  return { group, cabinGrp, deck, pods };
}

/** Tekerlek: pivot (direksiyon) > spin (dönüş). Beş kollu yıldız jant, parlak çember, siyah merkez somunu, delikli disk ve kaliper. */
export function buildF40Wheels(M, mesh, root) {
  return [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, ax]) => {
    const { f, R, w } = AXLES[ax], h = w / 2, r = .222, dish = ax ? .062 : .034, pivot = new THREE.Group(), spin = new THREE.Group(), out = g => g.rotateZ(-PI / 2 * s);                    // +y → dış taraf
    pivot.position.set(s * PHYS.tw / 2 - s * .012, R, -f); pivot.add(spin); root.add(pivot);
    const lathe = (p, n = 56) => out(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n)), groove = [];
    for (const y of [-.62, -.22, .22, .62]) groove.push([R, h * y - .007], [R - .008, h * y - .005], [R - .008, h * y + .005], [R, h * y + .007]);
    mesh(toCreasedNormals(lathe([[r, -h + .012], [r + .03, -h], [R - .035, -h + .003], [R - .010, -h + .018], [R, -h + .036], ...groove, [R, h - .036], [R - .010, h - .018], [R - .035, h - .003], [r + .03, h], [r, h - .012]]), .5), M.tyre, spin);
    mesh(toCreasedNormals(lathe([[r - .030, h - dish - .004], [r - .024, h - dish + .004], [r - .020, h - .022], [r - .010, h - .010], [r + .006, h - .004], [r + .008, h - .016]]), .5), M.lip, spin);
    mesh(lathe([[r + .002, -h + .01], [r - .018, -h + .02], [r - .030, h - dish - .03], [r - .030, h - dish - .003]]), M.black, spin);
    const parts = [];
    for (let k = 0; k < 5; k++) { const sh = new THREE.Shape([[-.052, .030], [-.046, .100], [-.029, .200], [.029, .200], [.046, .100], [.052, .030]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(sh, { depth: .022, bevelThickness: .008, bevelSize: .008, bevelOffset: -.004, bevelSegments: 2, steps: 1 }).rotateX(-PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + .016 * (hypot(p.getX(i), p.getZ(i)) / .2) ** 2); g.computeVertexNormals(); g.rotateY(k / 5 * 2 * PI).translate(0, h - dish - .040, 0); parts.push(out(g)); }
    parts.push(out(new THREE.CylinderGeometry(.062, .070, .034, 30).translate(0, h - dish - .022, 0).toNonIndexed()));
    mesh(mergeGeometries(parts), M.rim, spin); mesh(out(new THREE.CylinderGeometry(.024, .034, .030, 6).translate(0, h - dish + .010, 0)), M.gloss, spin);
    const dx = s * (h - dish - .085), disc = mesh(new THREE.CylinderGeometry(.168, .168, .026, 48).rotateZ(PI / 2), M.disc, spin); disc.position.x = dx; const hat = mesh(new THREE.CylinderGeometry(.085, .085, .05, 28).rotateZ(PI / 2), M.black, spin); hat.position.x = dx + s * .004;
    { const g = []; for (let k = 0; k < 30; k++) { const a = k / 30 * 2 * PI, q = .105 + (k % 3) * .021; g.push(new THREE.CylinderGeometry(.0052, .0052, .0275, 6).rotateZ(PI / 2).translate(0, cos(a) * q, sin(a) * q)); } mesh(mergeGeometries(g), M.well, spin, false).position.x = dx; }
    const cal = mesh(toCreasedNormals(new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, .184, -.44, .44, false).absarc(0, 0, .112, .44, -.44, true), { depth: .062, bevelThickness: .006, bevelSize: .005, bevelSegments: 2, curveSegments: 14 }), .5).translate(0, 0, -.031).rotateY(PI / 2), M.caliper, pivot); cal.position.x = dx; cal.rotation.x = ax ? .35 : PI - .35;
    return { pivot, spin, f, R }; });
}
