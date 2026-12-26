/* Ferrari SF90 Stradale'nin prosedürel modeli. Gövde ve kabin iki sürekli B-spline yüzeydir (hull.js); farlar, hava girişleri, camlar ve arka panel bu yüzeylerden kesilip içe gömülür.
   Eksen: f = öne metre (z = −f), x = sağa, y = yukarı. Ölçüler: 4,71 × 1,97 × 1,19 m, aks aralığı 2,65 m. */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, min, max, hypot, clamp, lerp, smooth, curve } from './utils.js';
import { SF90 } from './cars.js';
import { asTexture, makeCanvas, textCanvas, crestMaterial, horseMaterial, mirrorArm } from './textures.js';
import { Hull, Shell, shape, along, archLiner } from './hull.js';

const AXLES = [{ f: SF90.a, R: .343, arch: .377, w: .262, x: .838 }, { f: -SF90.b, R: .349, arch: .384, w: .322, x: .822 }];
const V2 = p => new THREE.Vector2(...p), steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n));

/* ---------- Gövde kontrol ağı. Sütunlar arka ortadan (0) yan boyunca ön ortaya (17); satırlar etekten orta çizgiye ---------- */
const F = [-2.18, -2.17, -2.135, -2.02, -1.82, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.42, 1.79, 2.10, 2.36, 2.50, 2.53];
const O = [0, .45, .80, .925, .970, .996, 1.004, .990, .952, .926, .920, .938, .972, .966, .918, .800, .47, 0];                    // en dış plan çizgisi
/** d: plan çizgisinden içeri (sayı ya da sütun başına), rear / front: uç sütunlarda ileri-geri kayma. */
const row = (d, y, rear, front) => O.map((x, k) => { const e = (Array.isArray(d) ? d[k] : d) * min(1, x / .85), wr = k < 4 ? [1, 1, .9, .45][k] : 0, wf = k > 13 ? [.45, .85, 1, 1][k - 14] : 0; return [x - e, y[k], F[k] + rear * wr + front * wf]; });
const free = (x, y, f) => x.map((v, k) => [v, y[k], f[k]]);
const BODY = [
  row(.17, [.30, .30, .29, .25, .19, .135, .12, .115, .115, .115, .115, .115, .115, .105, .095, .085, .08, .08], .22, -.02),
  row(.055, [.315, .315, .31, .27, .20, .145, .13, .128, .128, .128, .128, .128, .13, .118, .108, .098, .095, .095], .10, .030),
  row(.014, [.39, .39, .385, .35, .29, .25, .24, .235, .235, .235, .235, .235, .24, .215, .190, .165, .155, .155], .03, .030),
  row([.01, .01, .01, .01, .008, .004, .002, .016, .068, .088, .072, .030, .004, .004, .008, .01, .01, .01], [.51, .51, .505, .49, .455, .43, .42, .42, .42, .415, .41, .41, .42, .385, .335, .290, .275, .275], .0, -.022),
  row([.02, .02, .015, .008, .004, 0, 0, .006, .032, .048, .038, .016, 0, 0, 0, 0, 0, 0], [.65, .65, .65, .645, .64, .635, .63, .62, .61, .59, .575, .575, .575, .515, .440, .385, .362, .356], .012, -.004),
  row([.02, .02, .02, .014, .012, .012, .010, .008, .004, .004, .004, .008, .016, .036, .058, .050, .040, .040], [.80, .80, .80, .80, .80, .80, .80, .775, .735, .705, .692, .70, .735, .672, .560, .468, .428, .420], .075, -.022),
  row([.02, .02, .03, .045, .052, .052, .050, .045, .040, .040, .042, .046, .044, .052, .078, .068, .055, .055], [.892, .892, .890, .890, .892, .902, .908, .870, .812, .775, .765, .772, .790, .710, .592, .490, .445, .436], -.045, -.034),
  row([.04, .04, .06, .095, .125, .140, .145, .140, .120, .115, .120, .130, .142, .130, .130, .105, .085, .085], [.932, .932, .930, .930, .936, .952, .958, .918, .853, .815, .806, .806, .818, .744, .626, .520, .472, .460], -.065, -.060),
  free([0, .37, .68, .77, .775, .775, .78, .775, .77, .77, .765, .755, .735, .725, .69, .53, .28, 0], [.930, .930, .929, .930, .934, .945, .945, .90, .83, .79, .785, .798, .806, .746, .640, .548, .500, .488], [-2.18, -2.17, -2.12, -2.02, -1.84, -1.55, -1.23, -.90, -.50, 0, .48, .95, 1.42, 1.77, 2.02, 2.24, 2.36, 2.38]),
  free([0, .29, .50, .56, .57, .57, .57, .57, .57, .57, .57, .57, .555, .535, .48, .35, .185, 0], [.917, .916, .913, .908, .902, .90, .89, .80, .68, .66, .66, .765, .770, .702, .616, .550, .521, .516], [-2.06, -2.05, -2.02, -1.95, -1.82, -1.55, -1.23, -.90, -.50, 0, .48, .95, 1.40, 1.73, 1.95, 2.12, 2.22, 2.24]),
  free([0, .15, .25, .28, .285, .285, .285, .285, .285, .285, .285, .285, .278, .265, .235, .172, .092, 0], [.905, .904, .901, .896, .892, .89, .88, .78, .66, .64, .64, .775, .782, .722, .648, .588, .556, .552], [-1.96, -1.955, -1.94, -1.90, -1.80, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.39, 1.69, 1.88, 2.02, 2.10, 2.12]),
  free(O.map(() => 0), [.900, .899, .897, .893, .890, .888, .878, .78, .66, .64, .64, .785, .790, .734, .666, .612, .582, .573], [-1.90, -1.895, -1.885, -1.86, -1.79, -1.54, -1.23, -.90, -.50, 0, .48, .95, 1.38, 1.66, 1.84, 1.97, 2.04, 2.06])];
/** Çamurluk ağzında hafif dudak. */
const lipOut = p => { if (p[0] < .6) return p; let x = p[0]; for (const a of AXLES) { const d = hypot(-p[2] - a.f, max(p[1], a.R) - a.R) - a.arch; if (d < .10 && d > -.05) x += .009 * (1 - max(d, 0) / .10) ** 2; } return [x, p[1], p[2]]; };

/* ---------- Kabin kontrol ağı: arkadan (0) ön cam ortasına (10); satırlar tabandan tavan ortasına ---------- */
const cab = (x, y, f) => x.map((v, k) => [v, y[k], f[k]]), CF = [-2.02, -1.66, -1.27, -.86, -.46, -.08, .27];
const CABIN = [
  cab([.66, .71, .745, .765, .775, .78, .778, .765, .70, .42, 0], [.76, .82, .83, .80, .76, .74, .74, .74, .74, .74, .73], [...CF, .62, .93, 1.13, 1.20]),
  cab([.62, .67, .715, .74, .752, .757, .755, .740, .665, .395, 0], [.80, .885, .90, .87, .835, .815, .81, .81, .81, .81, .80], [...CF, .60, .88, 1.08, 1.15]),
  cab([.55, .60, .650, .685, .705, .715, .712, .690, .61, .36, 0], [.83, .925, .965, .965, .955, .945, .935, .905, .872, .857, .853], [...CF, .55, .79, .97, 1.035]),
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
    rimD: std({ color: 0x1d1f22, roughness: .38, metalness: .75 }), caliperD: std({ color: 0xc58a06, roughness: .34, metalness: .15 }), crest: std({ color: 0xc99a10, roughness: .4, metalness: .2 }), led: std({ color: 0xc4c8cc, emissive: 0xf2f6ff, emissiveIntensity: .9, roughness: .2, ...two }), screen: new THREE.MeshBasicMaterial({ map: asTexture(clusterCanvas()), toneMapped: false }) };
}
/** Tek parça dijital gösterge (duran görüntü; canlı değerler ekrandaki göstergede). */
const clusterCanvas = () => makeCanvas(512, 160, g => { g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 160); g.lineCap = 'round'; g.strokeStyle = '#2a3038'; g.lineWidth = 9; g.beginPath(); g.arc(256, 92, 62, PI * .8, PI * 2.2); g.stroke(); g.strokeStyle = '#d8281c'; g.beginPath(); g.arc(256, 92, 62, PI * 1.98, PI * 2.2); g.stroke(); g.fillStyle = '#e6e9ec'; g.textAlign = 'center'; for (let k = 0; k < 9; k++) { const a = PI * (.8 + 1.4 * k / 8); g.font = '600 13px sans-serif'; g.fillText(k, 256 + cos(a) * 45, 97 + sin(a) * 45); }
  g.fillStyle = '#aab2ba'; g.font = '500 15px sans-serif'; g.fillText('HİBRİT', 96, 62); g.fillText('LASTİK', 416, 62); g.fillStyle = '#3f8fd0'; g.fillRect(46, 78, 78, 9); g.fillStyle = '#252b32'; g.fillRect(124, 78, 24, 9); g.fillStyle = '#4aa96a'; for (const x of [388, 432]) for (const y of [78, 104]) g.fillRect(x, y, 14, 18); });

/** @param M malzemeler; mesh(geo, mat, parent, cast) ağ ekler. */
export function buildSF90Body(M, mesh, body) {
  const group = new THREE.Group(), cabinGrp = new THREE.Group(), S = new Shell(), K = new Shell(); body.add(group); group.add(cabinGrp);
  const add = (g, m, p = group, cast = true) => mesh(g, m, p, cast), hull = new Hull(BODY, { warp: lipOut }), cabin = new Hull(CABIN, { capA: false });

  /* --- Gövde bölgeleri --- */
  const front = (s, z = -1.9) => (p, n) => p[2] < z && n[2] < .1 ? s(p[0], p[1]) : 1, rearOf = s => (p, n) => p[2] > 1.88 && n[2] > -.2 ? s(p[0], p[1]) : 1, topOf = s => (p, n) => n[1] > .08 ? s(p[0], -p[2]) : 1;
  const arch = p => p[0] < .55 ? 1 : min(...AXLES.map(a => hypot(-p[2] - a.f, max(p[1], a.R) - a.R) - a.arch));
  const onUV = s => (p, n, u, v) => s(u * .15, v * .085), uv = (pts, r) => onUV(shape(pts.map(([u, v]) => [u * .15, v * .085]), r));
  // burun: tek parça geniş ağız, ortada parlak siyah omurga
  const mouth = shape([[.330, .192], [.60, .214], [.885, .292], [.915, .392], [.85, .392], [.50, .340], [.275, .316]], .010), keel = shape([[-.235, .262], [.235, .262], [.265, .235], [.185, .118], [-.185, .118], [-.265, .235]], .006);
  // yan giriş: camın hemen arkasında, omuzda; önden rampayla iner, arkada karanlık ağız
  const scoop = shape([[7.52 * .15, 4.90 * .085], [7.54 * .15, 6.50 * .085], [6.55 * .15, 6.80 * .085], [6.57 * .15, 6.12 * .085]], .030), ramp = p => .15 * smooth(-.62, -.92, -p[2]), split = -.81;
  // arka: stopların arasındaki ince siyah yarık, egzoz delikleri, ızgaralı kemer, plaka altı
  const slot = shape([[-.9, .748], [.52, .748], [.52, .806], [-.9, .806]], .004), pipe = (x, y) => hypot(x - .268, y - .560) - .094, brow = shape([[.275, .20], [.275, .350], [.315, .430], [.44, .492], [.60, .490], [.735, .430], [.815, .330], [.815, .20]], .012), lower = shape([[-1, 0], [.29, 0], [.29, .325], [-1, .325]], .004);
  const cell = (x0, w, h, r) => shape([[x0 - w + r, .777 - h + r], [x0 + w - r, .777 - h + r], [x0 + w - r, .777 + h - r], [x0 - w + r, .777 + h - r]], r), lampR = (x, y) => min(cell(.612, .083, .060, .034)(x, y), cell(.782, .083, .060, .034)(x, y));
  const skirt = p => p[1] - (.150 + .055 * smooth(.95, -.2, -p[2]) + .125 * smooth(-.38, -.84, -p[2]) * smooth(-1.4, -1.2, -p[2])), chin = p => p[2] < -1.8 ? p[1] - .100 : 1, deckS = shape([[-1, 1.12], [.30, 1.10], [.60, .86], [.72, .45], [.72, -.2], [.68, -.95], [.56, -1.66], [-1, -1.70]], 0);
  const vent = shape([[.372, 2.120], [.440, 2.085], [.520, 1.830], [.508, 1.822]], .004);
  hull.mesh(S, steps(0, hull.M - 1, 170), steps(0, hull.K - 1, 62), [
    { key: 'none', sdf: arch, drop: true, fine: .011 },
    { key: 'lampbed', sdf: uv(LAMP, .004), dir: [-.35, -.55, .6], depth: () => .030, wall: 'matte', fine: .009 },
    { key: 'well', sdf: uv(BLADE, .002), dir: [-.35, 0, .8], depth: () => .040, wall: 'matte', fine: .009 },
    { key: 'panel', sdf: front(keel), dir: [0, 0, 1], depth: p => .060 * smooth(.118, .235, p[1]), wall: 'matte', fine: .010 },
    { key: 'comb', sdf: front(mouth, -1.75), dir: [0, 0, 1], depth: () => .085, wall: 'matte', fine: .010 },
    { key: 'well', sdf: topOf(vent), dir: [0, -1, 0], depth: () => .035, wall: 'matte', fine: .010 },
    { key: 'well', sdf: (p, n, u, v) => max(onUV(scoop)(p, n, u, v), -p[2] - split), dir: [-1, -.25, .2], depth: ramp, wall: 'matte', open: p => abs(-p[2] - split) < .003, fine: .009 },
    { key: 'paint', sdf: onUV(scoop), dir: [-1, -.25, .2], depth: ramp, wall: 'paint', fine: .009 },
    { key: 'gloss', sdf: rearOf(lampR), dir: [0, 0, -1], depth: () => .022, wall: 'gloss', fine: .009 },
    { key: 'panel', sdf: rearOf(slot), dir: [0, 0, -1], depth: () => .045, wall: 'matte', fine: .010 },
    { key: 'well', sdf: rearOf(pipe), dir: [0, 0, -1], depth: () => .10, wall: 'matte', fine: .009 },
    { key: 'comb', sdf: rearOf(brow), dir: [0, 0, -1], depth: () => .035, wall: 'matte', fine: .012 },
    { key: 'well', sdf: uv([[3.42, 1.8], [3.60, 1.8], [3.70, 4.5], [3.55, 4.7]], .002), dir: [-.7, 0, -.7], depth: () => .035, wall: 'matte', fine: .009 },
    { key: 'carbon', sdf: rearOf(lower), dir: [0, 0, -1], depth: () => .03, wall: 'carbon', fine: .012 },
    { key: 'carbon', sdf: p => min(skirt(p), chin(p)), fine: .015 },
    { key: 'deck', sdf: topOf(deckS), fine: .06 }], 'paint');

  /* --- Kabin: koyu tavan ve A sütunları, arkada gövde rengi iki yan destek arasında panjurlu motor camı --- */
  const wind = shape([[-.9, 1.150], [.33, 1.085], [.585, .895], [.640, .72], [.545, .44], [.462, .215], [-.9, .165]], .014), windowS = shape([[.66, .842], [.12, 1.066], [-.12, 1.098], [-.46, 1.086], [-.69, 1.015], [-.82, .915], [-.40, .846]], .016), glassR = shape([[-.9, -.965], [.265, -.965], [.315, -1.06], [.410, -1.60], [.395, -1.66], [-.9, -1.66]], .012), ventR = shape([[.335, -1.10], [.375, -1.10], [.555, -1.60], [.545, -1.65], [.425, -1.65], [.425, -1.60]], .006), notch = shape([[-.9, -.655], [.285, -.655], [.335, -.72], [.300, -.885], [-.9, -.885]], .012);
  const black = p => (-.40 - (1.17 - p[1]) * 1.9 + p[2]) * .47;
  cabin.mesh(K, steps(0, 10, 90), steps(.25, 6, 38), [
    { key: 'glass', sdf: topOf(wind), dir: [0, -1, 0], depth: () => .003, wall: 'seal', fine: .013 },
    { key: 'glass', sdf: (p, n) => n[0] > .3 ? windowS(-p[2], p[1]) : 1, dir: [-1, 0, 0], depth: () => .005, wall: 'seal', fine: .013 },
    { key: 'smoke', sdf: topOf(notch), dir: [0, -1, 0], depth: p => .085 * smooth(-.90, -.70, -p[2]), wall: 'seal', fine: .013 },
    { key: 'smoke', sdf: topOf(glassR), dir: [0, -1, 0], depth: p => .012 + .050 * smooth(-1.62, -1.0, -p[2]), wall: 'seal', fine: .013 },
    { key: 'comb', sdf: topOf(ventR), dir: [0, -1, 0], depth: () => .030, wall: 'seal', fine: .010 },
    { key: 'carbon', sdf: black, fine: .013 }], 'paint');
  for (const [k, m] of [['paint', M.paint], ['glass', M.glass], ['smoke', M.smoke], ['seal', M.matte], ['comb', M.comb], ['carbon', M.gloss]]) add(K.geo(k), m, cabinGrp, k !== 'smoke');

  /* --- Ön: LED şerit, hava kanatçıkları, ayırıcı --- */
  hull.stroke(S, 'led', 'uv', LED, t => .0062 * smooth(0, .06, t) * smooth(1, .97, t) + .0015, { lift: -.016, thick: .004, step: .12 });
  hull.stroke(S, 'signal', 'uv', LED.map(([u, v]) => [u, v + .13]).slice(1, -1), .0026, { lift: -.020, thick: .003, step: .12 });
  for (const [u, v] of [[15.24, 5.40], [14.80, 5.33], [14.36, 5.27]]) { const q = hull.at(u, v); pods(add, M, group, along(q.p, q.n, -.016), q.n); }
  for (const v of [4.40, 4.18]) hull.stroke(S, 'chrome', 'uv', [[13.80, v - .04], [14.45, v + .06]], .0028, { lift: -.022, thick: .012, step: .1 });                          // farın altındaki yatay kanatçıklar
  const blade = (key, pts, out, y, th, both = true) => { const T = pts.map((p, i) => { const a = pts[max(i - 1, 0)], b = pts[min(i + 1, pts.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], o = typeof out === 'function' ? out(i / (pts.length - 1)) : out, s = n[0] * p[0] + n[1] * p[1] * .2 < 0 ? -1 : 1; return [p, [p[0] < .002 ? 0 : p[0] + n[0] * o * s, p[1] + n[1] * o * s]]; });
    const at = ([x, f], h) => [x, h, -f]; for (let i = 1; i < T.length; i++) { const [a, A] = T[i - 1], [b, B] = T[i]; S.quad(key, at(a, y + th), at(A, y + th), at(B, y + th), at(b, y + th), [0, 1, 0], both); S.quad(key, at(a, y), at(A, y), at(B, y), at(b, y), [0, -1, 0], both); S.quad(key, at(A, y), at(B, y), at(B, y + th), at(A, y + th), [A[0], 0, -A[1] * .3], both); } };
  const outline = (u0, u1, n) => steps(u0, u1, n).map(u => { const p = hull.base(u, 1.5), q = hull.base(clamp(u - .02, 0, 17), 1.5), w = hull.base(clamp(u + .02, 0, 17), 1.5), dx = w[0] - q[0], df = q[2] - w[2], l = hypot(dx, df); return [p[0] - df / l * .15, -p[2] + dx / l * .15]; });                    // gövdenin etek çizgisi, 15 cm içeriden
  blade('matte', outline(13.05, 17, 30), t => .140 + .012 * smooth(0, .4, t), .072, .018);
  blade('matte', outline(7.25, 11.05, 24), t => .148 + .014 * smooth(.9, .1, t), .108, .026);

  /* --- Arka: ince yatay stoplar, yüksek çift egzoz, difüzör --- */
  const squircle = (x0, w, h) => Array.from({ length: 36 }, (_, k) => { const a = k / 36 * 2 * PI, c = cos(a), q = sin(a), m = (abs(c) ** 4 + abs(q) ** 4) ** -.25; return [x0 + c * m * w, .777 + q * m * h]; });
  for (const x of [.612, .782]) hull.stroke(S, 'tail', 'rear', squircle(x, .060, .038), .0095, { lift: -.016, thick: .016, closed: true, step: .025 });
  hull.stroke(S, 'signal', 'rear', [[.752, .777], [.812, .777]], .0060, { lift: -.020, thick: .008 }); hull.stroke(S, 'revL', 'rear', [[.582, .777], [.642, .777]], .0060, { lift: -.020, thick: .008 });
  hull.stroke(S, 'tail', 'rear', [[-.17, .888], [0, .889], [.17, .888]], .0050, { lift: .0005, thick: .003, both: false });                      // üçüncü stop
  for (const s of [-1, 1]) { const ex = new THREE.Group(); ex.position.set(s * .268, .560, 2.090); group.add(ex); const L = (p, m, cast) => add(toCreasedNormals(new THREE.LatheGeometry(p.map(V2), 40).rotateX(PI / 2), .6), m, ex, cast);
    L([[.076, -.06], [.079, .030], [.077, .044], [.071, .046], [.069, .036], [.069, -.06]], M.gloss, true); L([[.062, -.06], [.063, .050], [.060, .056], [.055, .054], [.053, .042], [.052, -.09]], M.pipe, true); add(new THREE.CircleGeometry(.053, 28).translate(0, 0, -.075), M.well, ex, false); }
  // iki yana ayrılan siyah tampon kanatları: gövdeden ayrık durur, içinde reflektör ve ızgara, altında kısa kanatçıklar
  const plan = x => 2.13 - .10 * (abs(x) / .86) ** 3, face = (t, k, d = 0) => { const y = lerp(.392, .178, t), x = lerp(lerp(.345, .262, t), lerp(.812, .775, t), k); return [x, y - .022 * (k - .5) ** 2 * (1 - t), plan(x) + .020 + .018 * sin(PI * min(1, t * 1.25)) + d]; }, ks = steps(0, 1, 14);
  S.sheet('matte', steps(0, 1, 8).map(t => ks.map(k => face(t, k))), true); S.sheet('matte', [0, -.11].map(d => ks.map(k => face(0, k, d))), true, true); S.sheet('matte', [0, -.17].map(d => ks.map(k => face(1, k, d))), true);
  for (const k of [0, 1]) S.sheet('matte', steps(0, 1, 8).map(t => [face(t, k), face(t, k, -.15)]), true, !!k);
  const inset = (key, t0, t1, k0, k1, d) => { for (let i = 0; i < 8; i++) { const a = lerp(k0, k1, i / 8), b = lerp(k0, k1, (i + 1) / 8); S.quad(key, face(t0, a, d), face(t0, b, d), face(t1, b, d), face(t1, a, d), [0, 0, 1]); } };
  inset('refl', .335, .425, .26, .70, .004); inset('comb', .56, .80, .24, .80, .003);
  for (const x of [.10, .36, .48, .60, .71]) { const T = .008, e = plan(x) + .004, P = [[1.88, .150], [2.05, .120], [e, .134], [e, .205], [1.88, .205]].map(([z, y]) => s => [x + s * T, y, z]);          // difüzör kanatçıkları: kapalı prizma
    for (const s of [-1, 1]) for (const [a, b, c, d] of [[0, 1, 2, 3], [0, 3, 4, 4]]) S.quad('carbon', P[a](s), P[b](s), P[c](s), P[d](s), [s, 0, 0]); for (const [i, h] of [[0, [0, -1, 0]], [1, [0, -1, 0]], [2, [0, 0, 1]]]) S.quad('carbon', P[i](-1), P[i](1), P[i + 1](1), P[i + 1](-1), h); }
  { const plate = add(new THREE.PlaneGeometry(.46, .100), new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(512, 112, '#e9e9e4', '#16181b', '34 SF 090', '700 76px Arial')), roughness: .5 }), group, false); const z = hull.find('rear', 0, .405).p[2]; plate.position.set(0, .405, z + .0125); add(new THREE.BoxGeometry(.47, .108, .07), M.gloss, group, false).position.set(0, .405, z - .024); }

  /* --- Zemin: gölge düşüren alt taban, tekerleklerin arasından dar geçer --- */
  { const w = f => AXLES.some(a => abs(f - a.f) < a.arch + .02) ? .56 : min(.84, curve(F.map((v, i) => [v, O[i]]))(f) - .11); const fs = [-1.97, ...AXLES.flatMap(a => [a.f - a.arch - .021, a.f - a.arch - .019, a.f + a.arch + .019, a.f + a.arch + .021]), -.3, .4, 2.1, 2.30, 2.40].sort((a, b) => a - b); for (let i = 1; i < fs.length; i++) { const a = fs[i - 1], b = fs[i]; S.quad('well', [0, .135, -a], [w(a), .135, -a], [w(b), .135, -b], [0, .135, -b], [0, -1, 0]); } }

  for (const [a, b] of [[0, .45], [.45, .80]]) S.quad('well', [a, .125, 1.965], [b, .125, 1.965], [b, .345, 1.985], [a, .345, 1.985], [0, 0, 1]);          // arka tampon altını kapatan panel

  /* --- Panel aralıkları, kapı kolu, ayna, silecek, koltuk --- */
  const seam = (v, p, o) => hull.stroke(S, 'gap', v, p.length < 4 ? p : new THREE.SplineCurve(p.map(V2)).getPoints(p.length * 6).map(q => [q.x, q.y]), .0022, { lift: .0035, step: .02, ...o });
  seam('side', [[.92, .715], [.93, .56], [.90, .38], [.80, .275]]); seam('side', [[.80, .275], [.20, .262], [-.46, .285]]); seam('side', [[-.46, .285], [-.60, .42], [-.67, .58], [-.70, .715]]);
  seam('top', [[.665, 1.13], [.680, 1.45], [.640, 1.76], [.545, 2.02], [.36, 2.185], [.18, 2.235], [0, 2.245]]); seam('top', [[0, -1.80], [.44, -1.79], [.60, -1.68], [.66, -1.45]]);
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * .990, .925, -.62); group.add(g); const m = new THREE.SphereGeometry(1, 28, 18), p = m.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, Math.sign(x) * abs(x) ** .72 * .108, Math.sign(y) * abs(y) ** .8 * (.046 - .013 * s * x) + .010 * s * x, z > .25 ? .034 : z * .125 + s * x * .022); } m.computeVertexNormals(); add(m, M.paint, g); const gl = add(new THREE.CircleGeometry(1, 28).scale(.092, .036, 1), M.lip, g, false); gl.position.z = .036;
    { const q = hull.find('side', .66, .770), a = along(q.p, q.n, -.012); add(mirrorArm([a[0] * s, a[1], a[2]], [s * .972, .918, -.635], .016, .012), M.gloss); }
    { const q = hull.find('side', .985, .695), o = add(new THREE.PlaneGeometry(.060, .080), crestMaterial(), group, false); o.position.set(...along(q.p, q.n, .004)); o.position.x *= s; o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(q.n[0] * s, q.n[1], q.n[2])); } }
  add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, -.02], [.11, -.02], [.095, .045], [.070, .050]].map(V2)), { depth: .010, bevelThickness: .003, bevelSize: .003, bevelSegments: 2 }).translate(0, 0, -.005).rotateY(-PI / 2), M.gloss, cabinGrp).position.set(0, 1.158, .50);                                    // anten yüzgeci
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * .36, 0, .10); cabinGrp.add(g); const bk = add(new THREE.CapsuleGeometry(.19, .34, 6, 14).scale(1, 1, .42), M.seat, g, false); bk.position.set(0, .74, .12); bk.rotation.x = .30; const hd = add(new THREE.CapsuleGeometry(.075, .09, 5, 12).rotateZ(PI / 2).scale(1, 1, .6), M.seat, g, false); hd.position.set(0, 1.03, .22); }
  { const q = hull.at(17, 5.3), o = add(new THREE.PlaneGeometry(.046, .062), crestMaterial(), group, false); o.position.set(...along(q.p, q.n, .003)); o.lookAt(...along(q.p, q.n, 1)); }
  { const q = hull.find('rear', 0, .715), o = add(new THREE.PlaneGeometry(.056, .070), horseMaterial(), group, false); o.position.set(...along(q.p, q.n, .003)); o.lookAt(...along(q.p, q.n, 1)); }
  const deck = add(S.geo('deck'), M.matte);
  for (const [k, m] of [['paint', M.paint], ['gloss', M.gloss], ['well', M.well], ['comb', M.comb], ['carbon', M.carbon], ['panel', M.matte], ['matte', M.matte], ['lampbed', M.gloss], ['chrome', M.rim], ['lens', M.lens], ['led', M.led], ['tail', M.tail], ['signal', M.signal], ['revL', M.revL], ['refl', M.refl], ['gap', M.gap]]) if (S.b[k]) add(S.geo(k), m, group, ['paint', 'carbon', 'well'].includes(k));
  for (const a of AXLES) { const g = archLiner((f, y) => hull.find('side', f, y).p[0], a); add(g, M.well, group, false); }
  const at = hull.at(14.8, 5.25); return { group, cabinGrp, deck, headAt: [-1, 1].map(s => [s * at.p[0], at.p[1], at.p[2] - .04]), tailAt: [-1, 1].map(s => [s * .69, .777, 2.12]), ...cockpit(M, mesh, body, K) };
}
/* Far: ön köşede omzun hemen altında yatan yatay kama; altında burna uzanan siyah hava yarığı. LED: alt ve dış kenarı izleyen C. (u, v) yüzey koordinatı */
const LAMP = [[13.55, 5.68], [14.60, 5.70], [15.55, 5.68], [15.74, 5.50], [15.20, 5.08], [14.40, 4.78], [13.60, 4.62]];
const LED = [[14.98, 5.17], [14.40, 4.92], [13.74, 4.76], [13.68, 5.52]];
const BLADE = [[13.60, 4.50], [14.40, 4.65], [15.25, 4.94], [15.85, 4.90], [16.45, 4.48], [16.40, 4.36], [15.70, 4.62], [15.00, 4.40], [14.35, 3.86], [13.74, 3.80]];
/** Matris LED mercekleri. */
function pods(add, M, group, p, n) { for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(p[0] * s, p[1], p[2]); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n[0] * s * .5, n[1] * .6, n[2] - .5).normalize()); add(new THREE.CylinderGeometry(.013, .015, .010, 18).rotateX(PI / 2), M.lip, g, false); add(new THREE.CircleGeometry(.0095, 16).translate(0, 0, .0058), M.led, g, false); group.add(g); } }

/** 20 inç dövme jant: beş çift kollu yıldız, yüzü elmas kesim, yanakları koyu. Geniş karbon-seramik disk, koyu kaliper. */
export function buildSF90Wheels(M, mesh, root) {
  return [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, ax]) => {
    const { f, R, w, x } = AXLES[ax], h = w / 2, r = .276, dish = ax ? .046 : .030, pivot = new THREE.Group(), spin = new THREE.Group(), out = g => g.rotateZ(-PI / 2 * s);
    pivot.position.set(s * x, R, -f); pivot.add(spin); root.add(pivot);
    const lathe = (p, n = 64) => out(new THREE.LatheGeometry(p.map(V2), n)), groove = []; for (const y of [-.60, -.21, .21, .60]) groove.push([R, h * y - .006], [R - .007, h * y - .004], [R - .007, h * y + .004], [R, h * y + .006]);
    mesh(toCreasedNormals(lathe([[r, -h + .012], [r + .02, -h], [R - .030, -h + .003], [R - .008, -h + .018], [R, -h + .034], ...groove, [R, h - .034], [R - .008, h - .018], [R - .030, h - .003], [r + .02, h], [r, h - .010]]), .5), M.tyre, spin);
    mesh(toCreasedNormals(lathe([[r - .022, h - dish - .010], [r - .018, h - dish + .002], [r - .012, h - .016], [r - .006, h - .007], [r + .004, h - .004], [r + .006, h - .014]]), .5), M.rim, spin); mesh(lathe([[r + .002, -h + .01], [r - .014, -h + .02], [r - .022, h - dish - .05], [r - .022, h - dish - .008]]), M.rimD, spin);
    const dark = [], face = [], arm = (pts, depth, bevel, up) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(V2)), { depth, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 }).rotateX(-PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = hypot(p.getX(i), p.getZ(i)) / r; p.setY(i, p.getY(i) + up - .030 * (1 - q) * (1 - q) - .012 * (1 - q)); } g.computeVertexNormals(); return g; };
    for (let k = 0; k < 5; k++) for (const m of [-1, 1]) { const o = (a, b) => [a * m, -b], half = [[.001, .050], [.036, .044], [.038, .110], [.050, .2490], [.013, .2540], [.004, .120]], thin = [[.005, .062], [.030, .057], [.033, .112], [.044, .2470], [.017, .2510], [.008, .122]], order = L => m > 0 ? L.slice().reverse() : L;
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
