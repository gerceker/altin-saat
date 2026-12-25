/* Ferrari SF90 Stradale'nin prosedürel modeli. Gövde ve kabin iki sürekli B-spline yüzeydir (hull.js); farlar, hava girişleri, camlar ve arka panel bu yüzeylerden kesilip içe gömülür.
   Eksen: f = öne metre (z = −f), x = sağa, y = yukarı. Ölçüler: 4,71 × 1,97 × 1,19 m, aks aralığı 2,65 m. */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, min, max, hypot, clamp, lerp, smooth, curve } from './utils.js';
import { SF90 } from './cars.js';
import { asTexture, makeCanvas, textCanvas } from './textures.js';
import { Hull, Shell, shape, along } from './hull.js';

const AXLES = [{ f: SF90.a, R: .343, arch: .377, w: .262, x: .838 }, { f: -SF90.b, R: .349, arch: .384, w: .322, x: .822 }];
const V2 = p => new THREE.Vector2(...p), steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n));

/* ---------- Gövde kontrol ağı. Sütunlar arka ortadan (0) yan boyunca ön ortaya (17); satırlar etekten orta çizgiye ---------- */
const F = [-2.18, -2.17, -2.135, -2.02, -1.82, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.42, 1.79, 2.10, 2.36, 2.50, 2.53];
const O = [0, .45, .81, .940, .978, .996, 1.004, .990, .952, .926, .920, .938, .972, .968, .930, .825, .50, 0];                    // en dış plan çizgisi
/** d: plan çizgisinden içeri (sayı ya da sütun başına), rear / front: uç sütunlarda ileri-geri kayma. */
const row = (d, y, rear, front) => O.map((x, k) => { const e = (Array.isArray(d) ? d[k] : d) * min(1, x / .85), wr = k < 4 ? [1, 1, .9, .45][k] : 0, wf = k > 13 ? [.45, .85, 1, 1][k - 14] : 0; return [x - e, y[k], F[k] + rear * wr + front * wf]; });
const free = (x, y, f) => x.map((v, k) => [v, y[k], f[k]]);
const BODY = [
  row(.17, [.30, .30, .29, .25, .19, .135, .12, .115, .115, .115, .115, .115, .115, .11, .105, .10, .10, .10], .25, -.10),
  row(.055, [.315, .315, .31, .27, .20, .145, .13, .128, .128, .128, .128, .128, .13, .125, .12, .115, .115, .115], .13, -.03),
  row(.014, [.39, .39, .385, .35, .29, .25, .24, .235, .235, .235, .235, .235, .24, .235, .22, .205, .20, .20], .05, 0),
  row([.01, .01, .01, .01, .008, .004, .002, .010, .046, .062, .050, .022, .004, .004, .008, .01, .01, .01], [.51, .51, .505, .49, .455, .43, .42, .42, .42, .415, .41, .41, .42, .40, .36, .315, .30, .30], .035, -.018),
  row([.02, .02, .015, .008, .004, 0, 0, .004, .022, .034, .028, .012, 0, 0, .004, .01, .01, .01], [.65, .65, .65, .645, .64, .635, .63, .62, .61, .59, .575, .575, .585, .56, .495, .41, .380, .372], .055, .014),
  row([.02, .02, .02, .014, .012, .012, .010, .008, .004, .004, .004, .008, .012, .014, .016, .02, .02, .02], [.81, .81, .81, .805, .80, .80, .80, .775, .735, .705, .692, .70, .73, .70, .612, .490, .432, .420], .05, .010),
  row([.02, .02, .03, .045, .052, .052, .050, .045, .040, .040, .042, .046, .052, .054, .055, .05, .04, .04], [.922, .922, .918, .910, .902, .905, .908, .870, .812, .775, .765, .782, .822, .787, .692, .556, .485, .470], -.02, -.045),
  row([.04, .04, .06, .095, .125, .140, .145, .140, .120, .115, .120, .130, .142, .150, .150, .10, .07, .07], [.957, .957, .953, .946, .945, .952, .958, .918, .853, .815, .806, .825, .866, .832, .742, .618, .549, .534], -.03, -.12),
  free([0, .37, .68, .77, .775, .775, .78, .775, .77, .77, .765, .755, .735, .715, .66, .50, .27, 0], [.955, .955, .952, .945, .940, .945, .945, .90, .83, .79, .785, .81, .852, .818, .735, .632, .578, .565], [-2.17, -2.16, -2.12, -2.02, -1.84, -1.55, -1.23, -.90, -.50, 0, .48, .95, 1.42, 1.77, 2.00, 2.17, 2.27, 2.29]),
  free([0, .29, .50, .56, .57, .57, .57, .57, .57, .57, .57, .57, .555, .525, .455, .33, .175, 0], [.937, .935, .928, .915, .905, .90, .89, .80, .68, .66, .66, .74, .765, .736, .690, .634, .601, .592], [-2.06, -2.05, -2.02, -1.95, -1.82, -1.55, -1.23, -.90, -.50, 0, .48, .95, 1.40, 1.72, 1.92, 2.07, 2.15, 2.17]),
  free([0, .15, .25, .28, .285, .285, .285, .285, .285, .285, .285, .285, .278, .262, .225, .165, .088, 0], [.920, .918, .912, .902, .895, .89, .88, .78, .66, .64, .64, .735, .752, .724, .688, .645, .621, .613], [-1.96, -1.955, -1.94, -1.90, -1.80, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.39, 1.68, 1.86, 1.99, 2.06, 2.08]),
  free(O.map(() => 0), [.912, .910, .905, .898, .892, .888, .878, .78, .66, .64, .64, .738, .757, .729, .694, .654, .633, .627], [-1.90, -1.895, -1.885, -1.86, -1.79, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.38, 1.65, 1.82, 1.94, 2.00, 2.02])];
/** Çamurluk ağzında hafif dudak. */
const lipOut = p => { if (p[0] < .6) return p; let x = p[0]; for (const a of AXLES) { const d = hypot(-p[2] - a.f, max(p[1], a.R) - a.R) - a.arch; if (d < .10 && d > -.05) x += .009 * (1 - max(d, 0) / .10) ** 2; } return [x, p[1], p[2]]; };

/* ---------- Kabin kontrol ağı: arkadan (0) ön cam ortasına (10); satırlar tabandan tavan ortasına ---------- */
const cab = (x, y, f) => x.map((v, k) => [v, y[k], f[k]]), CF = [-2.02, -1.66, -1.27, -.86, -.46, -.08, .27];
const CABIN = [
  cab([.66, .71, .745, .765, .775, .78, .775, .755, .66, .39, 0], [.76, .82, .83, .80, .76, .74, .74, .74, .74, .74, .73], [...CF, .62, .93, 1.13, 1.20]),
  cab([.62, .67, .715, .74, .752, .757, .752, .725, .625, .365, 0], [.80, .885, .90, .87, .835, .815, .81, .81, .81, .81, .80], [...CF, .60, .88, 1.08, 1.15]),
  cab([.55, .60, .650, .685, .705, .715, .708, .675, .575, .335, 0], [.83, .925, .965, .965, .955, .945, .935, .905, .872, .857, .853], [...CF, .55, .79, .97, 1.035]),
  cab([.46, .49, .535, .578, .608, .620, .610, .565, .47, .27, 0], [.85, .950, 1.022, 1.075, 1.105, 1.113, 1.083, 1.012, .953, .928, .920], [...CF, .47, .67, .82, .875]),
  cab([.37, .40, .450, .495, .530, .545, .533, .485, .395, .225, 0], [.86, .950, 1.037, 1.108, 1.153, 1.166, 1.137, 1.070, 1.010, .983, .975], [...CF.slice(0, 6), .24, .40, .57, .70, .745]),
  cab([.20, .22, .245, .265, .280, .288, .282, .255, .205, .115, 0], [.86, .935, 1.018, 1.100, 1.172, 1.193, 1.176, 1.118, 1.066, 1.042, 1.036], [...CF.slice(0, 6), .20, .33, .47, .575, .61]),
  cab(Array(11).fill(0), [.86, .930, 1.012, 1.098, 1.177, 1.199, 1.184, 1.133, 1.085, 1.062, 1.056], [...CF.slice(0, 6), .18, .30, .42, .52, .55])];

/** Yalnızca bu arabada kullanılan malzemeler: karbon örgü, petek ızgara, iki renkli jant, koyu kaliper, gösterge ekranı. */
export function sf90Materials() {
  const two = { side: THREE.DoubleSide }, std = o => new THREE.MeshStandardMaterial(o);
  const weave = asTexture(makeCanvas(64, 64, g => { g.fillStyle = '#8d8d8d'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = (i + j) % 4 < 2, x = i * 16, y = j * 16, s = g.createLinearGradient(x, y, a ? x + 16 : x, a ? y : y + 16); s.addColorStop(0, '#6d6d6d'); s.addColorStop(.5, a ? '#d2d2d2' : '#a2a2a2'); s.addColorStop(1, '#6d6d6d'); g.fillStyle = s; g.fillRect(x, y, 16, 16); } }), true, 26, 26);
  const hex = asTexture(makeCanvas(128, 222, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 222); g.lineWidth = 15; g.strokeStyle = '#c9c9c9'; const R = 74; for (const [x, y] of [[0, 0], [128, 0], [64, 111], [0, 222], [128, 222]]) { g.beginPath(); for (let k = 0; k < 7; k++) g[k ? 'lineTo' : 'moveTo'](x + R * sin(k * PI / 3), y + R * cos(k * PI / 3)); g.stroke(); } }), true, 1 / .030, 1 / .052);
  return { carbon: new THREE.MeshPhysicalMaterial({ color: 0x25272a, map: weave, roughness: .62, clearcoat: .35, clearcoatRoughness: .3, specularIntensity: .5, ...two }), comb: std({ color: 0x2c2f33, map: hex, roughness: .55, metalness: .3, ...two }),
    rimD: std({ color: 0x1d1f22, roughness: .38, metalness: .75 }), caliperD: std({ color: 0x16171a, roughness: .32, metalness: .35 }), crest: std({ color: 0xc99a10, roughness: .4, metalness: .2 }), led: std({ color: 0xc4c8cc, emissive: 0xf2f6ff, emissiveIntensity: .9, roughness: .2, ...two }), screen: new THREE.MeshBasicMaterial({ map: asTexture(clusterCanvas()), toneMapped: false }) };
}
/** Tek parça dijital gösterge (duran görüntü; canlı değerler ekrandaki göstergede). */
const clusterCanvas = () => makeCanvas(512, 160, g => { g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 160); g.lineCap = 'round'; g.strokeStyle = '#2a3038'; g.lineWidth = 9; g.beginPath(); g.arc(256, 92, 62, PI * .8, PI * 2.2); g.stroke(); g.strokeStyle = '#d8281c'; g.beginPath(); g.arc(256, 92, 62, PI * 1.98, PI * 2.2); g.stroke(); g.fillStyle = '#e6e9ec'; g.textAlign = 'center'; for (let k = 0; k < 9; k++) { const a = PI * (.8 + 1.4 * k / 8); g.font = '600 13px sans-serif'; g.fillText(k, 256 + cos(a) * 45, 97 + sin(a) * 45); }
  g.fillStyle = '#aab2ba'; g.font = '500 15px sans-serif'; g.fillText('HİBRİT', 96, 62); g.fillText('LASTİK', 416, 62); g.fillStyle = '#3f8fd0'; g.fillRect(46, 78, 78, 9); g.fillStyle = '#252b32'; g.fillRect(124, 78, 24, 9); g.fillStyle = '#4aa96a'; for (const x of [388, 432]) for (const y of [78, 104]) g.fillRect(x, y, 14, 18); });

/** @param M malzemeler; mesh(geo, mat, parent, cast) ağ ekler. */
export function buildSF90Body(M, mesh, body) {
  const group = new THREE.Group(), cabinGrp = new THREE.Group(), S = new Shell(), K = new Shell(); body.add(group); group.add(cabinGrp);
  const add = (g, m, p = group, cast = true) => mesh(g, m, p, cast), hull = new Hull(BODY, { warp: lipOut }), cabin = new Hull(CABIN, { capA: false });

  /* --- Gövde bölgeleri --- */
  const front = (s, z = -1.9) => (p, n) => p[2] < z && n[2] < .1 ? s(p[0], p[1]) : 1, rearOf = s => (p, n) => p[2] > 1.88 && n[2] > -.2 ? s(p[0], p[1]) : 1, sideOf = s => (p, n) => n[0] > .15 && p[0] > .6 ? s(-p[2], p[1]) : 1, topOf = s => (p, n) => n[1] > .08 ? s(p[0], -p[2]) : 1;
  const arch = p => p[0] < .55 ? 1 : min(...AXLES.map(a => hypot(-p[2] - a.f, max(p[1], a.R) - a.R) - a.arch));
  const intake = shape([[.42, .180], [.79, .180], [.845, .262], [.830, .395], [.70, .400], [.52, .345], [.44, .275]], .016), mouth = shape([[-.37, .172], [.33, .172], [.375, .225], [.345, .290], [-.3, .305]], .012), curtain = shape([[2.02, .215], [2.085, .205], [2.115, .455], [2.045, .480]], .010);
  const scoop = shape([[-.02, .628], [-.42, .735], [-.78, .812], [-.955, .818], [-.905, .665], [-.795, .470], [-.66, .425], [-.38, .520]], .014), dig = { dir: [-1, 0, .15], depth: p => .175 * smooth(0, -.80, -p[2]) ** 1.15 }, dark = p => -p[2] + .60 + (p[1] - .62) * .55, joint = p => abs(dark(p)) < .012 && scoop(-p[2], p[1]) < -.006;
  const panel = shape([[-.9, .690], [.70, .690], [.825, .715], [.872, .765], [.860, .826], [.80, .842], [-.9, .848]], .008), lower = shape([[-1, 0], [1, 0], [1, .30], [.90, .345], [.74, .43], [.60, .49], [.535, .635], [-1, .635]], .014);
  const skirt = p => p[1] - (.150 + .10 * smooth(-1.0, -.55, -p[2]) * smooth(.95, -.6, -p[2])), chin = p => p[2] < -1.8 ? p[1] - .145 : 1, deckS = shape([[-1, 1.12], [.30, 1.10], [.60, .86], [.72, .45], [.72, -.2], [.68, -.95], [.40, -1.40], [-1, -1.40]], 0);
  const vent = shape([[.20, 1.50], [.44, 1.44], [.475, 1.535], [.235, 1.61]], .012);
  hull.mesh(S, steps(0, hull.M - 1, 170), steps(0, hull.K - 1, 62), [
    { key: 'none', sdf: arch, drop: true, fine: .011 },
    { key: 'well', sdf: sideOf(curtain), dir: [-.75, 0, .45], depth: () => .07, wall: 'matte', fine: .009 },
    { key: 'lampbed', sdf: topOf(LAMP), dir: [0, -1, .25], depth: () => .030, wall: 'matte', cover: 'lens', fine: .009 },
    { key: 'comb', sdf: front(intake), dir: [0, 0, 1], depth: () => .095, wall: 'matte', fine: .010 },
    { key: 'comb', sdf: front(mouth), dir: [0, 0, 1], depth: () => .080, wall: 'matte', fine: .010 },
    { key: 'well', sdf: topOf(vent), dir: [0, -1, 0], depth: () => .05, wall: 'matte', fine: .010 },
    { key: 'well', sdf: (p, n) => max(sideOf(scoop)(p, n), dark(p)), ...dig, wall: 'well', open: joint, fine: .010 },
    { key: 'paint', sdf: sideOf(scoop), ...dig, wall: 'paint', open: p => dark(p) < .012, fine: .010 },
    { key: 'panel', sdf: rearOf(panel), dir: [0, 0, -1], depth: () => .034, wall: 'matte', fine: .010 },
    { key: 'carbon', sdf: rearOf(lower), dir: [0, 0, -1], depth: p => .02 + .20 * smooth(.50, .20, p[1]) * smooth(.80, .62, p[0]), wall: 'carbon', fine: .012 },
    { key: 'carbon', sdf: p => min(skirt(p), chin(p)), fine: .015 },
    { key: 'deck', sdf: topOf(deckS), fine: .06 }], 'paint');

  /* --- Kabin: koyu tavan ve A sütunları, arkada gövde rengi iki yan destek arasında panjurlu motor camı --- */
  const wind = shape([[-.9, 1.09], [.30, 1.035], [.545, .845], [.590, .70], [.520, .44], [.462, .215], [-.9, .165]], .014), windowS = shape([[.62, .868], [.12, 1.062], [-.12, 1.094], [-.46, 1.082], [-.68, 1.015], [-.80, .925], [-.40, .868]], .016), louvre = shape([[-.9, -.60], [.235, -.62], [.205, -1.20], [.175, -1.72], [-.9, -1.74]], .02);
  const black = p => (-.40 - (1.17 - p[1]) * 1.9 + p[2]) * .47;
  cabin.mesh(K, steps(0, 10, 90), steps(.25, 6, 38), [
    { key: 'glass', sdf: topOf(wind), dir: [0, -1, 0], depth: () => .003, wall: 'seal', fine: .013 },
    { key: 'glass', sdf: (p, n) => n[0] > .3 ? windowS(-p[2], p[1]) : 1, dir: [-1, 0, 0], depth: () => .005, wall: 'seal', fine: .013 },
    { key: 'smoke', sdf: topOf(louvre), dir: [0, -1, 0], depth: () => .012, wall: 'seal', fine: .013 },
    { key: 'carbon', sdf: black, fine: .013 }], 'paint');
  for (const [k, m] of [['paint', M.paint], ['glass', M.glass], ['smoke', M.smoke], ['seal', M.matte], ['carbon', M.carbon]]) add(K.geo(k), m, cabinGrp, k !== 'smoke');

  /* --- Ön: LED şerit, hava kanatçıkları, ayırıcı --- */
  hull.stroke(S, 'led', 'top', LED, t => .0072 * smooth(0, .06, t) * smooth(1, .97, t) + .0015, { lift: -.018, thick: .004, step: .02 });
  hull.stroke(S, 'signal', 'top', LED.map(([x, f]) => [x - .030, f - .024]).slice(1, -1), .0030, { lift: -.020, thick: .003, step: .02 });
  for (let k = 0; k < 4; k++) { const [x, f] = [[.56, 2.268], [.655, 2.215], [.735, 2.135], [.79, 2.03]][k], q = hull.find('top', x, f); pods(add, M, group, along(q.p, q.n, -.018), q.n); }
  const blade = (key, pts, out, y, th, both = true) => { const T = pts.map((p, i) => { const a = pts[max(i - 1, 0)], b = pts[min(i + 1, pts.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], o = typeof out === 'function' ? out(i / (pts.length - 1)) : out, s = n[0] * p[0] + n[1] * p[1] * .2 < 0 ? -1 : 1; return [p, [p[0] + n[0] * o * s, p[1] + n[1] * o * s]]; });
    const at = ([x, f], h) => [x, h, -f]; for (let i = 1; i < T.length; i++) { const [a, A] = T[i - 1], [b, B] = T[i]; S.quad(key, at(a, y + th), at(A, y + th), at(B, y + th), at(b, y + th), [0, 1, 0], both); S.quad(key, at(a, y), at(A, y), at(B, y), at(b, y), [0, -1, 0], both); S.quad(key, at(A, y), at(B, y), at(B, y + th), at(A, y + th), [A[0], 0, -A[1] * .3], both); } };
  const outline = (u0, u1, n) => steps(u0, u1, n).map(u => { const p = hull.base(u, 1.5), q = hull.base(clamp(u - .02, 0, 17), 1.5), w = hull.base(clamp(u + .02, 0, 17), 1.5), dx = w[0] - q[0], df = q[2] - w[2], l = hypot(dx, df); return [p[0] - df / l * .15, -p[2] + dx / l * .15]; });                    // gövdenin etek çizgisi, 15 cm içeriden
  blade('matte', outline(13.05, 17, 30), t => .150 + .016 * smooth(0, .4, t), .100, .024);
  blade('matte', outline(7.25, 11.05, 24), t => .148 + .014 * smooth(.9, .1, t), .108, .026);
  for (const [y, x0, x1] of [[.255, .465, .828], [.325, .530, .826]]) hull.stroke(S, 'gloss', 'front', [[x0, y - .006], [(x0 + x1) / 2, y], [x1, y + .012]], .0055, { lift: -.040, thick: .030, step: .03 });                // yan girişlerdeki iki yatay kanatçık

  /* --- Arka: ince yatay stoplar, yüksek çift egzoz, difüzör --- */
  const ring = (x0, x1, y0, y1) => { const r = (y1 - y0) / 2, o = []; for (let k = 0; k <= 8; k++) { const a = PI / 2 + PI * k / 8; o.push([x0 + r + cos(a) * r, (y0 + y1) / 2 + sin(a) * r]); } for (let k = 0; k <= 8; k++) { const a = -PI / 2 + PI * k / 8; o.push([x1 - r + cos(a) * r, (y0 + y1) / 2 + sin(a) * r]); } return o; };
  for (const [a, b] of [[.375, .590], [.615, .835]]) hull.stroke(S, 'tail', 'rear', ring(a, b, .735, .800), .0085, { lift: -.026, thick: .020, closed: true, step: .025 });
  hull.stroke(S, 'signal', 'rear', [[.655, .7675], [.795, .7675]], .0045, { lift: -.028, thick: .008 }); hull.stroke(S, 'revL', 'rear', [[.415, .7675], [.55, .7675]], .0045, { lift: -.028, thick: .008 });
  hull.stroke(S, 'carbon', 'top', [[.86, -1.99], [.80, -2.055], [.70, -2.10], [.45, -2.128], [0, -2.136]], t => .003 + .013 * smooth(0, .25, t), { lift: .001, thick: .012, step: .04 });                          // ördek kuyruğunun ince karbon dudağı
  hull.stroke(S, 'tail', 'rear', [[-.12, .872], [0, .873], [.12, .872]], .0045, { lift: .0005, thick: .003, both: false });                      // üçüncü stop
  const zR = 2.10; for (const s of [-1, 1]) { const ex = new THREE.Group(); ex.position.set(s * .385, .562, zR + .012); group.add(ex); const L = (p, m, cast) => add(toCreasedNormals(new THREE.LatheGeometry(p.map(V2), 40).rotateX(PI / 2), .6), m, ex, cast);
    L([[.080, -.03], [.086, .030], [.084, .046], [.076, .050], [.073, .040], [.073, -.03]], M.gloss, true); L([[.066, -.05], [.067, .058], [.064, .064], [.058, .062], [.056, .050], [.055, -.10]], M.pipe, true); add(new THREE.CircleGeometry(.056, 28).translate(0, 0, -.085), M.well, ex, false); }
  for (const x of [.09, .27, .45, .60]) { const T = .007, y0 = .138, y1 = x > .5 ? .36 : .43, P = [[1.72, y0 + .02], [2.05, y0], [2.10, y0 + .05], [2.12, y1], [1.90, y1 - .06]]; for (const s of [-1, 1]) S.quad('carbon', ...[0, 1, 3, 4].map(i => [x + s * T, P[i][1], P[i][0]]), [s, 0, 0]); for (let i = 1; i < 4; i++) S.quad('carbon', [x - T, P[i][1], P[i][0]], [x + T, P[i][1], P[i][0]], [x + T, P[i + 1]?.[1] ?? y1, P[i + 1]?.[0] ?? 2.1], [x - T, P[i + 1]?.[1] ?? y1, P[i + 1]?.[0] ?? 2.1], [0, 0, 1]); }
  S.quad('carbon', [0, .425, 2.13], [.66, .415, 2.10], [.66, .40, 1.95], [0, .41, 1.98], [0, 1, 0]); S.quad('carbon', [0, .425, 2.13], [.66, .415, 2.10], [.66, .395, 2.10], [0, .405, 2.13], [0, 0, 1]);
  S.quad('refl', [.80, .372, 2.082], [.90, .388, 2.022], [.90, .404, 2.022], [.80, .388, 2.082], [.4, 0, 1]);
  { const plate = add(new THREE.PlaneGeometry(.46, .100), new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(512, 112, '#e9e9e4', '#16181b', '34 SF 090', '700 76px Arial')), roughness: .5 }), group, false); plate.position.set(0, .555, 2.182); }

  /* --- Zemin: gölge düşüren alt taban, tekerleklerin arasından dar geçer --- */
  { const w = f => AXLES.some(a => abs(f - a.f) < a.arch + .02) ? .56 : min(.84, curve(F.map((v, i) => [v, O[i]]))(f) - .11); const fs = [-1.90, ...AXLES.flatMap(a => [a.f - a.arch - .021, a.f - a.arch - .019, a.f + a.arch + .019, a.f + a.arch + .021]), -.3, .4, 2.1, 2.30, 2.40].sort((a, b) => a - b); for (let i = 1; i < fs.length; i++) { const a = fs[i - 1], b = fs[i]; S.quad('well', [0, .135, -a], [w(a), .135, -a], [w(b), .135, -b], [0, .135, -b], [0, -1, 0]); } }

  /* --- Panel aralıkları, kapı kolu, ayna, silecek, koltuk --- */
  const seam = (v, p, o) => hull.stroke(S, 'gap', v, p.length < 4 ? p : new THREE.SplineCurve(p.map(V2)).getPoints(p.length * 6).map(q => [q.x, q.y]), .0022, { lift: .0035, step: .02, ...o });
  seam('side', [[.92, .715], [.93, .56], [.90, .38], [.80, .275]]); seam('side', [[.80, .275], [.20, .262], [-.46, .285]]); seam('side', [[-.46, .285], [-.60, .40], [-.64, .425]]); seam('side', [[-.72, .815], [-.66, .800]]);
  seam('top', [[.60, 1.26], [.655, 1.50], [.66, 1.78], [.60, 1.99], [.42, 2.13], [0, 2.19]]); seam('top', [[0, -1.80], [.44, -1.79], [.60, -1.68], [.66, -1.45]]);
  hull.stroke(S, 'gloss', 'side', [[-.50, .655], [-.36, .640]], .010, { lift: .001, thick: .004 });
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * .955, .905, -.60); group.add(g); const m = new THREE.SphereGeometry(1, 28, 18), p = m.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * .098, y * (.050 - .012 * s * x), z > .25 ? .030 : z * .092 + s * x * .012); } m.computeVertexNormals(); add(m, M.carbon, g); const gl = add(new THREE.CircleGeometry(1, 28).scale(.082, .037, 1), M.lip, g, false); gl.position.z = .032;
    const arm = add(new THREE.BoxGeometry(.17, .014, .045), M.carbon, g); arm.position.set(-s * .125, -.050, .0); arm.rotation.z = s * .28; }
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * .36, 0, .10); cabinGrp.add(g); const bk = add(new THREE.CapsuleGeometry(.19, .34, 6, 14).scale(1, 1, .42), M.seat, g, false); bk.position.set(0, .74, .12); bk.rotation.x = .30; const hd = add(new THREE.CapsuleGeometry(.075, .09, 5, 12).rotateZ(PI / 2).scale(1, 1, .6), M.seat, g, false); hd.position.set(0, 1.03, .22); }
  { const b = add(new THREE.CylinderGeometry(.026, .026, .004, 28).scale(.8, 1, 1)  , M.crest, group, false), q = hull.find('top', 0, 2.27); b.position.set(...along(q.p, q.n, .002)); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...q.n)); }
  /* Motor camının altındaki panjurlar */
  for (let k = 0; k < 6; k++) { const f = -.78 - k * .155, y = 1.108 - .10 * k * (1 - .035 * k) * .86, w = .245 - k * .010; S.quad('matte', [0, y + .014, -f], [w, y + .010, -f], [w, y - .012, -f + .085], [0, y - .008, -f + .085], [0, 1, .2]); }

  const deck = add(S.geo('deck'), M.matte);
  for (const [k, m] of [['paint', M.paint], ['gloss', M.gloss], ['well', M.well], ['comb', M.comb], ['carbon', M.carbon], ['panel', M.matte], ['matte', M.matte], ['lampbed', M.gloss], ['lens', M.lens], ['led', M.led], ['tail', M.tail], ['signal', M.signal], ['revL', M.revL], ['refl', M.refl], ['gap', M.gap]]) if (S.b[k]) add(S.geo(k), m, group, ['paint', 'carbon', 'well'].includes(k));
  wheelWells(add, M);
  const at = hull.find('top', .715, 2.165); return { group, cabinGrp, deck, headAt: [-1, 1].map(s => [s * at.p[0], at.p[1], at.p[2] - .04]), tailAt: [-1, 1].map(s => [s * .605, .768, 2.17]), ...cockpit(M, mesh, body, K) };
}
/* Far: çamurluk sırtından burna inen ince bıçak. LED: dış kenarı izleyen C biçimli şerit. (x, f) üstten görünüş */
const LAMP = shape([[.470, 2.335], [.625, 2.275], [.765, 2.150], [.852, 1.970], [.880, 1.760], [.858, 1.755], [.806, 1.930], [.718, 2.075], [.590, 2.175], [.455, 2.235]], .006);
const LED = [[.480, 2.262], [.478, 2.312], [.610, 2.262], [.745, 2.140], [.830, 1.968], [.862, 1.800]];
/** Matris LED mercekleri. */
function pods(add, M, group, p, n) { for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(p[0] * s, p[1], p[2]); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n[0] * s * .5, n[1] * .6, n[2] - .5).normalize()); add(new THREE.CylinderGeometry(.013, .015, .010, 18).rotateX(PI / 2), M.lip, g, false); add(new THREE.CircleGeometry(.0095, 16).translate(0, 0, .0058), M.led, g, false); group.add(g); } }

function wheelWells(add, M) { for (const s of [-1, 1]) for (const a of AXLES) { const X = .985, x0 = .56, R = a.arch + .002, put = (g, x, y) => add(g, M.well, undefined, false).position.set(s * x, y, -a.f);
  put(new THREE.CylinderGeometry(R, R, X - x0 - .02, 44, 1, true, 0, PI).rotateZ(PI / 2), (X + x0) / 2 - .01, a.R); put(new THREE.CircleGeometry(R, 44, 0, PI).rotateY(PI / 2), x0, a.R); put(new THREE.BoxGeometry(.01, a.R - .13, 2 * R), x0, (a.R + .13) / 2); } }

/** 20 inç dövme jant: beş çift kollu yıldız, yüzü elmas kesim, yanakları koyu. Geniş karbon-seramik disk, koyu kaliper. */
export function buildSF90Wheels(M, mesh, root) {
  return [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, ax]) => {
    const { f, R, w, x } = AXLES[ax], h = w / 2, r = .258, dish = ax ? .040 : .024, pivot = new THREE.Group(), spin = new THREE.Group(), out = g => g.rotateZ(-PI / 2 * s);
    pivot.position.set(s * x, R, -f); pivot.add(spin); root.add(pivot);
    const lathe = (p, n = 64) => out(new THREE.LatheGeometry(p.map(V2), n)), groove = []; for (const y of [-.60, -.21, .21, .60]) groove.push([R, h * y - .006], [R - .007, h * y - .004], [R - .007, h * y + .004], [R, h * y + .006]);
    mesh(toCreasedNormals(lathe([[r, -h + .012], [r + .02, -h], [R - .030, -h + .003], [R - .008, -h + .018], [R, -h + .034], ...groove, [R, h - .034], [R - .008, h - .018], [R - .030, h - .003], [r + .02, h], [r, h - .010]]), .5), M.tyre, spin);
    mesh(toCreasedNormals(lathe([[r - .022, h - dish - .010], [r - .018, h - dish + .002], [r - .012, h - .016], [r - .006, h - .007], [r + .004, h - .004], [r + .006, h - .014]]), .5), M.lip, spin); mesh(lathe([[r + .002, -h + .01], [r - .014, -h + .02], [r - .022, h - dish - .05], [r - .022, h - dish - .008]]), M.rimD, spin);
    const dark = [], face = [], arm = (pts, depth, bevel, up) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(V2)), { depth, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 }).rotateX(-PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = hypot(p.getX(i), p.getZ(i)) / r; p.setY(i, p.getY(i) + up - .030 * (1 - q) * (1 - q) - .012 * (1 - q)); } g.computeVertexNormals(); return g; };
    for (let k = 0; k < 5; k++) for (const m of [-1, 1]) { const o = (a, b) => [a * m, -b], half = [[.003, .052], [.031, .046], [.040, .120], [.068, .2275], [.036, .2330], [.012, .125]], thin = [[.007, .062], [.027, .057], [.036, .121], [.062, .2270], [.041, .2305], [.016, .126]], order = L => m > 0 ? L.slice().reverse() : L;
      dark.push(out(arm(order(half).map(p => o(...p)), .026, .004, h - dish - .036).rotateY(k * 2 * PI / 5).translate(0, 0, 0))); face.push(out(arm(order(thin).map(p => o(...p)), .003, .001, h - dish - .0085).rotateY(k * 2 * PI / 5))); }
    dark.push(out(new THREE.CylinderGeometry(.056, .066, .034, 36).translate(0, h - dish - .046, 0).toNonIndexed())); mesh(mergeGeometries(dark), M.rimD, spin); mesh(mergeGeometries(face), M.rim, spin);
    { const n = []; for (let k = 0; k < 5; k++) n.push(out(new THREE.CylinderGeometry(.0085, .0085, .012, 6).translate(cos(k * 1.2566 + .628) * .040, h - dish - .026, sin(k * 1.2566 + .628) * .040))); mesh(mergeGeometries(n), M.lip, spin, false); mesh(out(new THREE.CylinderGeometry(.024, .026, .012, 24).translate(0, h - dish - .026, 0)), M.crest, spin, false); }
    const dx = s * (h - dish - .095), dR = ax ? .195 : .199, disc = mesh(new THREE.CylinderGeometry(dR, dR, .034, 56).rotateZ(PI / 2), M.disc, spin); disc.position.x = dx; mesh(new THREE.CylinderGeometry(.095, .095, .052, 28).rotateZ(PI / 2), M.rimD, spin).position.x = dx + s * .004;
    { const g = []; for (let k = 0; k < 40; k++) { const a = k / 40 * 2 * PI, q = .118 + (k % 4) * .020; g.push(new THREE.CylinderGeometry(.0045, .0045, .0355, 6).rotateZ(PI / 2).translate(0, cos(a) * q, sin(a) * q)); } mesh(mergeGeometries(g), M.well, spin, false).position.x = dx; }
    const cal = mesh(toCreasedNormals(new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, .216, -.55, .55, false).absarc(0, 0, .135, .55, -.55, true), { depth: .070, bevelThickness: .007, bevelSize: .006, bevelSegments: 2, curveSegments: 16 }), .5).translate(0, 0, -.035).rotateY(PI / 2), M.caliperD, pivot); cal.position.x = dx; cal.rotation.x = ax ? .35 : PI - .35;
    return { pivot, spin, f, R }; });
}

/** Sürücü gözünden görünen iç mekân: cam çerçeveleri dış kabinle aynı yüzeydir; ön panel tek parça kavisli, arkasında dijital gösterge. */
function cockpit(M, mesh, body, K) {
  const inside = new THREE.Group(), S = new Shell(), put = (g, m, p = inside) => mesh(g, m, p, false); inside.visible = false; body.add(inside); put(K.geo('carbon'), M.trim); put(K.geo('seal'), M.trim);
  const prof = [[1.19, .772], [1.02, .800], [.84, .822], [.68, .832], [.585, .818], [.555, .780], [.560, .700], [.64, .58], [.70, .40]], hump = (x, k) => .050 * Math.exp(-(((x + .36) / .20) ** 4)) * [0, .1, .5, 1, 1, .5, 0, 0, 0][k];
  S.sheet('trim', prof.map(([f, y], k) => steps(-.74, .74, 36).map(x => [x, y + hump(x, k) - .030 * abs(x / .74) ** 4, -(f - .16 * (x / .74) ** 2 * smooth(.6, 1.2, f))])), false, true);
  for (const s of [-1, 1]) S.sheet('trim', [[.775, .845], [.735, .850], [.690, .820], [.665, .72], [.665, .30]].map(([x, y]) => steps(1.0, -.85, 14).map(f => [s * (x - .10 * smooth(.55, 1.1, f)), y, -f])), false, s < 0);
  S.quad('seat', [-.055, .815, -.545], [.055, .815, -.545], [.085, .56, .20], [-.085, .56, .20], [0, 1, 0], false); S.quad('trim', [-.74, .32, -.70], [.74, .32, -.70], [.74, .32, .7], [-.74, .32, .7], [0, 1, 0], false);
  put(S.geo('trim'), M.trim); put(S.geo('seat'), M.seat); { const e = put(new THREE.PlaneGeometry(.30, .094), M.screen); e.position.set(-.36, .818, -.548); e.rotation.x = -.16; const b = put(new THREE.BoxGeometry(.33, .115, .02), M.gloss); b.position.set(-.36, .818, -.561); b.rotation.x = -.16; }
  for (const x of [-.63, -.09, .30, .58]) { const v = put(new THREE.CylinderGeometry(.040, .046, .03, 26).rotateX(PI / 2), M.gloss); v.position.set(x, .775, -.548); const r = put(new THREE.TorusGeometry(.041, .004, 8, 28), M.lip); r.position.set(x, .775, -.532); }
  const rv = put(new THREE.BoxGeometry(.21, .050, .02), M.trim); rv.position.set(0, 1.082, -.27); rv.rotation.x = .1; put(new THREE.PlaneGeometry(.198, .041), M.lip, rv).position.z = .0105;
  const tilt = new THREE.Group(), swheel = new THREE.Group(); tilt.position.set(-.36, .800, -.30); tilt.rotation.x = -.36; tilt.add(swheel); inside.add(tilt);
  { const c = new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, k) => { const a = k / 28 * 2 * PI; return new THREE.Vector3(cos(a) * .172, max(sin(a) * .160, -.118), 0); }), true); put(new THREE.TubeGeometry(c, 84, .0165, 10, true), M.trim, swheel); }              // altı düz direksiyon
  put(new THREE.CylinderGeometry(.056, .060, .034, 26).rotateX(PI / 2), M.trim, swheel); put(new THREE.CylinderGeometry(.016, .016, .036, 20).rotateX(PI / 2), M.crest, swheel);
  for (const [a, l] of [[.12, .125], [PI - .12, .125], [-PI / 2, .085]]) { const o = put(new THREE.BoxGeometry(l, .036, .014), M.carbon, swheel); o.position.set(cos(a) * .100, sin(a) * .080, 0); o.rotation.z = a; } put(new THREE.BoxGeometry(.05, .007, .010), M.led, swheel).position.set(0, .160, .013);
  for (const s of [-1, 1]) { const o = put(new THREE.BoxGeometry(.022, .11, .006), M.carbon, tilt); o.position.set(s * .125, .035, -.035); o.rotation.z = -s * .25; }
  return { inside, swheel };
}
