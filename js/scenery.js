/* Bitki örtüsü: ağaç, çalı, ot ve kayalar kameranın çevresindeki 256 m'lik karelerde gerektikçe ekilir, uzaklaşılınca kaldırılır.
   Her kare kendi tohumuyla işlendiği için dünya her seferinde aynıdır. scatter: yol kenarı modüllerinin kullandığı örnekli yerleştirme. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, max, min, hypot, floor, clamp, lerp, smooth, rng, fbm } from './utils.js';
import { roads, nearDeck } from './network.js';
import { coastDist, inTown } from './land.js';
import { scene, uTime } from './scene.js';
import { weather } from './textures.js';
import { TRI } from './surfaces.js';
import { DETAIL_LAYER } from './reflections.js';
import { heights, roadDist, woods, gridAt, landAt, visibleGround, X0, Z0, T_NX, T_CELL } from './terrain.js';
import { solid } from './solids.js';
import { gardens } from './gardens.js';
import { chunked, updateChunks, view } from './chunks.js';
import { faded } from './fade.js';

const vTmp = new THREE.Vector3();
/* --- Örnekli (instanced) nesneler: hücrelere bölünür, görüş dışı hücreler çizilmez. far: bu uzaklıktan (m) sonra birkaç pikselden küçük kalan ayrıntı hiç çizilmez --- */
export function scatter(geo, mat, items, { cast = true, cell = 300, layer = 0, far = 1500, near = 0, name = '', show = true, fade = show && !near && far < 1500 } = {}) { const made = [];
  if (fade) { far *= 1.15; geo = faded(geo, far); }      // sınırda bir anda açılmasın: yerden büyüyerek gelir
  const cells = new Map(); for (const it of items) { const k = floor(it.x / cell) + ',' + floor(it.z / cell); cells.has(k) ? cells.get(k).push(it) : cells.set(k, [it]); }
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  for (const list of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { im.setMatrixAt(i, m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(t.rx || 0, t.r || 0, t.rz || 0)), Array.isArray(t.s) ? s.set(...t.s) : s.setScalar(t.s))); if (t.c) im.setColorAt(i, t.c); });
    im.name = name; im.castShadow = cast; im.receiveShadow = true; im.layers.set(layer); im.matrixAutoUpdate = false; chunked(im, { far, near, show }); made.push(im); }
  return made; }
/** Yaprak kartlarından ağaç geometrisi biriktirir; normaller taç merkezinden dışa bakar, böylece ışık yumuşak dağılır. */
class Cards {
  p = []; n = []; u = []; c = []; i = [];
  /** color: tek renk ya da köşe başına dört renk. */
  quad(v, uv, color, center, bark = false) { const b = this.p.length / 3, t = vTmp; for (let k = 0; k < 4; k++) { this.p.push(...v[k]); this.u.push(...(bark ? uv[k] : uv[k].map(t => .135 + t * .86)));   // sol üst 1/8 gövdeye ayrılmıştır
      t.set(v[k][0] - center[0], bark ? 0 : v[k][1] - center[1], v[k][2] - center[2]).normalize(); this.n.push(t.x, t.y, t.z); this.c.push(...(Array.isArray(color[0]) ? color[k] : color)); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  /** Boru gövde: rad(t) yarıçap, tone(k, s) renk. */
  trunk(path, rad, tone, S = 7) { const uv = [[.05, .05], [.06, .05], [.06, .06], [.05, .06]], N = path.length - 1; for (let k = 0; k < N; k++) for (let s = 0; s < S; s++) { const at = (n, a) => { const r = rad(n / N, n), th = a / S * 2 * PI; return [path[n][0] + cos(th) * r, path[n][1], path[n][2] + sin(th) * r]; };
      this.quad([at(k, s), at(k + 1, s), at(k + 1, s + 1), at(k, s + 1)], uv, tone(k, s), [path[k][0], path[k][1] + .3, path[k][2]], true); } }
  build() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); g.setIndex(this.i); return g; }
}
const UVQ = [[0, 0], [1, 0], [1, 1], [0, 1]], bark = (c, r) => () => { const v = .78 + r() * .44; return [c[0] * v, c[1] * v, c[2] * v]; };

/** İğne yapraklı: gap = eksik dal olasılığı; alt dallar kuruyabilir. */
function pine(seed, { H = 8.6, layers = 15, R = 2.5, gap = 0, bend = 0, dead = 0, lo = false }) { if (lo) { layers = 6; gap = 0; } const b = new Cards(), r = rng(seed), at = y => [bend * (y / H) ** 2, y, bend * .4 * sin(y)]; b.trunk((lo ? [-1, H * .5, H] : [-1, 0, H * .35, H * .7, H]).map(at), t => lerp(.22, .035, t), bark([.13, .105, .082], r), lo ? 3 : 7);
  for (let l = 0; l < layers; l++) { const y0 = 1.1 + l * (H - 1.1) / layers, rad = lerp(R, .4, (l / (layers - 1)) ** .85), n = lo ? (l > 3 ? 3 : 4) : l > layers * .7 ? 4 : 6; for (let k = 0; k < n; k++) { if (r() < gap) continue; const y = y0 + (r() - .5) * .45, o = at(y), a = (k + r() * .6 + l * .37) / n * 2 * PI, ca = cos(a), sa = sin(a), L = rad * (.72 + r() * .5), w = L * (lo ? .92 : .52), sh = lerp(.60, 1.18, r()), dry = l < 4 && r() < dead, c = dry ? [sh * 1.5, sh * .98, sh * .72] : [sh * (.92 + r() * .2), sh, sh * (.85 + r() * .2)], sag = .11 + r() * .06;
      for (const roll of lo ? [k & 1 ? .9 : -.9] : [.75, -.75]) { const wy = w * sin(roll), wh = w * cos(roll), pt = (d, q) => [o[0] + ca * d - sa * q * wh, y + q * wy - d * d * sag - d * .18 + .3, o[2] + sa * d + ca * q * wh]; b.quad([pt(0, -1), pt(L, -1), pt(L, 1), pt(0, 1)], UVQ, [c, c.map(v => v * 1.15), c.map(v => v * 1.15), c], [o[0], y - 1.3, o[2]]); } } }
  return b.build(); }

/** Geniş yapraklı: yaprak öbekleri [x, y, z, yarıçap]; her öbeğe gövdeden dal uzanır. */
export function broad(seed, { trunk, clumps, n, size = .7, flat = .8, r0 = .2, dry = .1, lo = false }) { if (lo) { n = Math.round(n * .27); size *= 1.75; } const b = new Cards(), r = rng(seed), top = trunk.at(-1), tc = bark([.15, .125, .10], r); b.trunk(lo ? [trunk[0], top] : trunk, t => lerp(r0, r0 * .5, t), tc, lo ? 3 : 7);
  if (!lo) for (const q of clumps) { const m = [(top[0] + q[0]) / 2 + (r() - .5) * .3, lerp(top[1], q[1], .4), (top[2] + q[2]) / 2 + (r() - .5) * .3]; b.trunk([top, m, [q[0], q[1], q[2]]], t => lerp(r0 * .5, .025, t), tc, 4); }
  const ys = clumps.map(q => q[1]), y0 = Math.min(...ys) - 1.2, y1 = max(...ys) + 1.4, mid = lerp(y0, y1, .35);
  for (let k = 0; k < n; k++) { const q = clumps[k % clumps.length], a = r() * 6.283, e = Math.asin(r() * 1.8 - .8), d = q[3] * (.5 + r() * .5), c = [q[0] + cos(a) * cos(e) * d, q[1] + sin(e) * d * flat, q[2] + sin(a) * cos(e) * d], s = size * (1 + r() * .7), sh = lerp(.50, 1.24, clamp((c[1] - y0) / (y1 - y0), 0, 1)) * (.82 + r() * .36), pale = r() < dry;
    const u = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), v = new THREE.Vector3(r() - .5, r() - .5, r() - .5).cross(u).normalize(), pt = (x, y) => [c[0] + (u.x * x + v.x * y) * s, c[1] + (u.y * x + v.y * y) * s, c[2] + (u.z * x + v.z * y) * s]; b.quad([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], UVQ, pale ? [sh * 1.35, sh * 1.12, sh * .85] : [sh * (.9 + r() * .2), sh, sh * (.8 + r() * .3)], [0, mid, 0]); }
  return b.build(); }

/** Palmiye: halkalı, kavisli gövde; genç yeşil, orta sararmış, altta sarkan kuru yapraklar. */
function palm(seed, { H, bend, n, len = 2.9, skirt = 0, sway = 0 }) { const b = new Cards(), r = rng(seed), K = 16, path = Array.from({ length: K + 1 }, (_, k) => { const t = k / K; return [bend * t ** 2, t * (H + .8) - .8, sway * sin(t * PI * 1.3)]; }), top = path[K];
  b.trunk(path, (t, k) => lerp(.21, .125, t ** .6) * (k & 1 ? 1.09 : .93) + .09 * smooth(.14, 0, t), k => { const v = (k & 1 ? 1.1 : .72) * (.85 + r() * .3); return [.235 * v, .195 * v, .15 * v]; }, 8);
  for (let k = 0; k < n + skirt; k++) { const old = k >= n, a = k * 2.39996 + r() * .5, age = old ? 1 : k / n, up = old ? -1.5 - r() * .8 : lerp(1.35, -.25, age) + (r() - .5) * .3, L = len * (old ? .62 : .82 + r() * .34), droop = lerp(.20, .36, age) * (.8 + r() * .5), roll = (r() - .5) * .5, v = .82 + r() * .4, base = old ? [1.30 * v, .92 * v, .66 * v] : r() < age * .45 ? [1.24 * v, 1.08 * v, .74 * v] : [.92 * v, 1.0 * v, .82 * v];
    const at = (t, q) => { const d = L * t, h = old ? d * .35 : d * (1 - .10 * abs(up) * t), w = .46 * q * (old ? .6 : 1); return [top[0] + cos(a) * h - sin(a) * w, top[1] + (old ? -d * .95 : up * d * .75 - d * d * droop) - abs(q) * .28 + q * roll * t, top[2] + sin(a) * h + cos(a) * w]; }, tone = t => base.map(c => c * (.82 + .42 * t)), S = old ? 2 : 5;
    for (let s = 0; s < S; s++) for (const h of [-1, 0]) { const t0 = s / S, t1 = (s + 1) / S; b.quad([at(t0, h), at(t1, h), at(t1, h + 1), at(t0, h + 1)], [[t0, (h + 1) / 2], [t1, (h + 1) / 2], [t1, (h + 2) / 2], [t0, (h + 2) / 2]], [tone(t0), tone(t1), tone(t1), tone(t0)], [top[0], top[1] - 1.4, top[2]]); } }
  return b.build(); }

/** Kaya: gürültüyle bozulmuş küre, rastgele düzlemlerle kesilir; yüzeyleri kırık görünür. */
function rock(seed, detail, cuts, rough = .5) { const r = rng(seed), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, planes = Array.from({ length: cuts }, () => [new THREE.Vector3(r() - .5, (r() - .5) * .9, r() - .5).normalize(), .44 + r() * .30]);
  for (let k = 0; k < p.count; k++) { const v = vTmp.fromBufferAttribute(p, k), f = 1 - rough / 2 + rough * fbm(v.x * 1.7 + seed, v.y * 1.7 + v.z * 2.1 + 9, 3); v.multiplyScalar(f); for (const [n, d] of planes) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * .97); } const j = (fbm(v.x * 6 + seed, v.y * 6 + v.z * 5, 2) - .5) * .16; p.setXYZ(k, v.x * (1 + j), v.y * (1 + j), v.z * (1 + j)); }
  g.deleteAttribute('uv'); return toCreasedNormals(g, .42); }

/* --- Kare kare ekim --- */
const QUAD = 256, SUB = QUAD / 2, NQ = T_NX * T_CELL / QUAD, TREES = 1150, NEAR = 100, BUSH = 340, GRASS = 185, ROCK = 660, PITCH = 8.5;
export const stats = { trees: 0, quads: 0 };
let veg = null;
/** Kameradan uzak ayrıntıyı kapatır, yeni kareleri eker; birkaç karede bir çağrılması yeter. */
export function cullDistant(p) { updateChunks(p); veg?.update(p, 1); }
/** Yükleme ve ışınlanma: çevredeki bütün kareler hemen ekilir. */
export const primeScenery = p => veg?.update(p, Infinity);

export function buildScenery({ needleTex, leafTex, grassTex, soil }) {
  /** Yaprak malzemesi: çift yüzlü ama normal çevrilmez; uçlar rüzgârda hafifçe salınır. */
  function foliageMat(tex, sway = 1) {
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
    m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.uniforms.uSway = { value: .006 * sway };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING\n float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .11; transformed.xz += vec2(sin(uTime * 1.3 + ph + position.y), cos(uTime * 1.1 + ph)) * position.y * uSway;\n #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
    return m;
  }
  const leafMat = foliageMat(leafTex), needleMat = foliageMat(needleTex), grassMat = foliageMat(grassTex, 6), bushMat = foliageMat(leafTex, 2);
  const PINES = [[3, {}], [4, { H: 10.2, layers: 17, R: 2.2, gap: .14, bend: .5, dead: .4 }], [6, { H: 6.6, layers: 11, R: 2.7, gap: .24, bend: -.7, dead: .6 }]], pines = PINES.map(p => pine(...p)), pinesFar = PINES.map(([s, o]) => pine(s, { ...o, lo: true }));
  const BROADS = [
    [11, { trunk: [[0, -1, 0], [.12, 1.6, .05], [-.1, 3.3, .1]], clumps: [[0, 5.6, 0, 1.7], [1.5, 4.5, .4, 1.45], [-1.3, 4.7, .9, 1.5], [-.3, 4.2, -1.5, 1.4], [.7, 4.0, 1.6, 1.2], [1.0, 5.2, -1.0, 1.2]], n: 88 }],
    [12, { trunk: [[0, -.8, 0], [.22, .5, .1], [-.05, 1.3, -.12]], clumps: [[.9, 2.7, .3, 1.15], [-.8, 2.9, .5, 1.1], [.1, 3.3, -.8, 1.1], [-.2, 2.4, 1.1, .95], [.3, 3.6, .2, .95]], n: 74, size: .52, r0: .26, dry: .22 }],        // zeytin
    [13, { trunk: [[0, -1, 0], [-.2, 2.2, .1], [.25, 4.4, -.1]], clumps: [[.3, 7.3, 0, 1.7], [1.9, 6.0, .7, 1.5], [-1.7, 6.3, .8, 1.6], [-.6, 5.4, -1.9, 1.5], [1.2, 5.6, -1.6, 1.3], [-.4, 5.2, 1.9, 1.3], [.4, 8.3, -.4, 1.1]], n: 104, size: .74, r0: .25 }],
    [14, { trunk: [[0, -1, 0], [.35, 2.4, 0], [.5, 4.8, .15], [.35, 6.4, .1]], clumps: [[.3, 7.9, 0, 1.7], [2.1, 7.5, .4, 1.5], [-1.5, 7.6, .8, 1.5], [-.2, 7.4, -1.8, 1.5], [.9, 7.5, 1.8, 1.4]], n: 92, flat: .34, size: .66, r0: .21, dry: .06 }]], broads = BROADS.map(b => broad(...b)), broadsFar = BROADS.map(([s, o]) => broad(s, { ...o, lo: true }));           // fıstık çamı
  const bushGeo = (seed, n, R, hh, size) => { const b = new Cards(), q = rng(seed); for (let k = 0; k < n; k++) { const a = q() * 6.283, e = q() * 1.4, d = R * (.5 + q() * .7), c = [cos(a) * cos(e) * d, .1 + sin(e) * d * hh, sin(a) * cos(e) * d], s = size * (.75 + q() * .6), sh = lerp(.45, 1.18, clamp(c[1] / hh, 0, 1)) * (.85 + q() * .3), w = .9 + q() * .3, u = [cos(a + 1.57 + q()), (q() - .5) * .8, sin(a + 1.57 + q())], v = [(q() - .5) * .9, 1, (q() - .5) * .9]; b.quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [0, 1, 2].map(n => c[n] + (u[n] * x + v[n] * y) * s)), UVQ, [sh * w, sh, sh * .9], [0, -.3, 0]); } return b.build(); };
  const bushes = [bushGeo(17, 30, .70, .85, .44), bushGeo(18, 26, .95, .46, .38), bushGeo(19, 34, .62, 1.35, .40)];
  const tuft = (n, h, w, tip) => { const b = new Cards(); for (let k = 0; k < n; k++) { const a = k / n * PI + .2, c = cos(a) * w, s = sin(a) * w, l = (k % 2 - .5) * .14; b.quad([[-c, -.04, -s], [c, -.04, s], [c + l, h, s + l], [-c + l, h, -s + l]], [[0, 1], [1, 1], [1, 0], [0, 0]], [[.7, .7, .68], [.7, .7, .68], tip, tip], [0, -3, 0]); } return b.build(); };
  const tufts = [tuft(3, .50, .46, [1.12, 1.08, .98]), tuft(4, .88, .50, [1.32, 1.20, .96]), tuft(3, .30, .50, [1.2, 1.1, .85])];
  const rocks = [rock(31, 5, 15), rock(37, 5, 19, .4), rock(43, 5, 12, .8)], pebble = rock(47, 1, 3, .5);

  /** Kaya malzemesi: toprak takımının taş dokusu üç eksenli örneklenir; üst yüzde toz, altta nem. */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5f594f, roughness: .96 });
  rockMat.onBeforeCompile = s => { Object.assign(s.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vN; varying float vLow;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.); vec3 n = objectNormal;\n #ifdef USE_INSTANCING\n q = instanceMatrix * q; n = mat3(instanceMatrix) * n;\n #endif\n vW = (modelMatrix * q).xyz; vN = n; vLow = position.y; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vN; varying float vLow; uniform sampler2D uSoil, uSoilN; ${TRI}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wN = normalize(vN), gw = triW(wN); vec3 a1 = triC(uSoil, vW / 5.3, gw), a2 = triC(uSoil, vW / 1.7 + .4, gw); diffuseColor.rgb *= (.05 + a1 * 1.9) * (.15 + a2 * 1.7); float strata = texture2D(uSoil, vec2(vW.x * .02, vW.y * .42)).r; diffuseColor.rgb *= .45 + strata * 1.1;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.135, .118, .088) * (.4 + a1.r * 1.2), smoothstep(.55, .95, wN.y) * .55); diffuseColor.rgb *= mix(.58, 1., smoothstep(-.35, .35, vLow));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * (triN(uSoilN, vW / 5.3, gw) * .8 + triN(uSoilN, vW / 1.7 + .4, gw) * .5));'); };
  const pebbleMat = weather(new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: .95 }), { amp: .35, freq: 1.7 });


  const hsl = (h, s, l) => new THREE.Color().setHSL(h, s, l), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  const group = new THREE.Group(); group.name = 'bitki'; group.matrixAutoUpdate = false; scene.add(group);
  /** Öğelerden örnekli ağ; items: { x, y, z, r, rx, rz, s: sayı ya da [x, y, z], c }. */
  function instanced(geo, mat, items, { cast = true, layer = 0, name = '' } = {}) {
    if (!items.length) return null; const im = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((t, i) => { im.setMatrixAt(i, M.compose(P.set(t.x, t.y, t.z), Q.setFromEuler(E.set(t.rx || 0, t.r || 0, t.rz || 0)), Array.isArray(t.s) ? S.set(...t.s) : S.setScalar(t.s))); if (t.c) im.setColorAt(i, t.c); });
    im.name = name; im.castShadow = cast; im.receiveShadow = true; im.layers.set(layer); im.matrixAutoUpdate = false; im.computeBoundingSphere(); group.add(im); return im;
  }
  /* Yol kenarı otları için yol örnekleri karelere dağıtılır */
  const verge = new Map();
  for (const T of roads) for (let i = 0; i < T.N; i += 2) { if (T.span[i] || T.style === 'city' || inTown(T.px[i], T.pz[i])) continue; const k = floor((T.px[i] - X0) / SUB) + 512 * floor((T.pz[i] - Z0) / SUB); (verge.get(k) || verge.set(k, []).get(k)).push([T, i]); }
  const q = {}, slopeAt = (x, z) => hypot(gridAt(heights, x + 8, z) - gridAt(heights, x - 8, z), gridAt(heights, x, z + 8) - gridAt(heights, x, z - 8)) / 16, planted = new Set(), quads = new Map();

  /** (x, z), m payıyla bir komşu yolun asfaltında ya da çakılında mı? Kavşakta ve birleşmede bir yolun kenarı ötekinin ortasıdır. */
  const oq = {}, onOther = (T, i, x, z, m) => (T.near[i] || []).some(([o, j]) => { o.query(x, z, j, oq); return !oq.over && abs(oq.lat) < (o.village ? o.hw * 1.2 : o.paved[oq.i] + (oq.lat > 0 ? o.padR : o.padL)[oq.i]) + m; });
  function plant(I, J) {
    const key = J * NQ + I, x0 = X0 + I * QUAD, z0 = Z0 + J * QUAD, r = rng(key * 7919 + 17), first = !planted.has(key); planted.add(key);
    /** Güneşte solmuş doğal tonlar: çoğu zeytuni, bir kısmı sararmış, bir kısmı mavimsi yeşil. */
    const tint = (dry = .25) => { const k = r(); return k < dry ? hsl(.105 + r() * .04, .20 + r() * .16, .62 + r() * .26) : k < .85 ? hsl(.16 + r() * .09, .08 + r() * .14, .52 + r() * .38) : hsl(.28 + r() * .12, .07 + r() * .08, .50 + r() * .28); };
    const subs = [0, 1, 2, 3].map(n => ({ x: x0 + (n & 1) * SUB, z: z0 + (n >> 1) * SUB, pine: [], broad: [], grass: [], meshes: [], tufts: null, near: false }));
    const at = (x, z) => subs[(x >= x0 + SUB) + 2 * (z >= z0 + SUB)];
    /* Ağaçlar: titretilmiş ızgara; sıklığı orman maskesi belirler. Tür öbek öbek değişir: yükseldikçe çam */
    for (let a = PITCH / 2; a < QUAD; a += PITCH) for (let b = PITCH / 2; b < QUAD; b += PITCH) { const x = x0 + a + (r() - .5) * PITCH * .84, z = z0 + b + (r() - .5) * PITCH * .84, roll = r(), f = gridAt(woods, x, z), open = 1 - smooth(.05, .35, f);
      if (roll > min(f * 1.15, 1) * .85 + open * .010) continue; const h = gridAt(heights, x, z); if (h < 3.4 || gridAt(roadDist, x, z) < 5.4 || coastDist(x, z) < 28 || slopeAt(x, z) > 1.25 || inTown(x, z)) continue;
      const w = .84 + r() * .36, it = { x, y: landAt(x, z) - .15, z, r: r() * 6.3, rx: (r() - .5) * .14, rz: (r() - .5) * .14 };
      if (open > .6) { const s = .62 + r() * .7; at(x, z).broad.push({ ...it, s: [s * w, s * (.8 + r() * .3), s * w], c: tint(.35) }); }
      else if (fbm(x * .0085 + 90, z * .0085 + 4, 3) + smooth(25, 95, h) * .22 + (r() - .5) * .10 > .53) { const s = .66 + r() ** 1.3 * .9; at(x, z).pine.push({ ...it, s: [s * w, s * (.9 + r() * .4), s * w], c: r() < .84 ? hsl(.21 + r() * .10, .06 + r() * .12, .44 + r() * .34) : tint(.4) }); }
      else { const s = .7 + r() ** 1.4 * .75; at(x, z).broad.push({ ...it, s: [s * w, s * (.86 + r() * .4), s * w], c: r() < .82 ? hsl(.19 + r() * .09, .08 + r() * .15, .48 + r() * .34) : tint(.3) }); } }
    /* kasaba bahçelerinin ağaçları (kendi tohumuyla: ormanın dizilişi değişmez) */
    for (const g of gardens) if (g.v === undefined && g.x >= x0 && g.x < x0 + QUAD && g.z >= z0 && g.z < z0 + QUAD) { const t = rng(floor(g.x * 7 + g.z * 13)); at(g.x, g.z).broad.push({ x: g.x, y: landAt(g.x, g.z) - .1, z: g.z, r: t() * 6.3, rx: 0, rz: 0, s: [g.s, g.s * (.9 + t() * .2), g.s], c: hsl(.2 + t() * .08, .14 + t() * .12, .56 + t() * .22) }); }
    const trees = subs.flatMap(s => [...s.pine, ...s.broad]);
    if (first) { for (const t of trees) solid(t.x, t.z, .24 * t.s[0]); stats.trees += trees.length; }
    /* Yakın ağaçlar ayrıntılı: her çeyrekte bir çam ve bir yapraklı biçimi */
    subs.forEach((s, n) => { const v = (I * 3 + J * 5 + n) % 12; s.meshes = [instanced(pines[v % 3], needleMat, s.pine, { name: 'agac' }), instanced(broads[v % 4], leafMat, s.broad, { name: 'agac' })].filter(Boolean); for (const m of s.meshes) m.visible = false; });
    const far = [['pine', pinesFar[0], needleMat], ['broad', broadsFar[1], leafMat]].flatMap(([kind, geo, mat]) => { const l = subs.flatMap(s => s[kind]); if (!l.length) return []; l.sort(() => r() - .5); const owner = new Map(); subs.forEach((s, n) => { for (const t of s[kind]) owner.set(t, n); });
      const im = instanced(geo, mat, l, { cast: false, name: 'agacUzak' }); return [{ im, matrix: im.instanceMatrix.array.slice(), color: im.instanceColor.array.slice(), owner: l.map(t => owner.get(t)), full: l.length }]; });
    /* Çalılar ve kayalar */
    const bush = [], stone = [];
    for (let n = 0; n < 300; n++) { const x = x0 + r() * QUAD, z = z0 + r() * QUAD, f = gridAt(woods, x, z), h = gridAt(heights, x, z); if (h < 2.8 || r() > .10 + f * .55 || (f < .4 && fbm(x * .03 + 11, z * .03, 3) < .5)) continue; const w = (.5 + r() ** 1.6 * 1.1) * (.5 + r() * .8); if (gridAt(roadDist, x, z) < 2.6 + w || coastDist(x, z) < 14 || inTown(x, z)) continue; bush.push({ x, y: landAt(x, z) - .12, z, r: r() * 6.3, s: [w, w * (.6 + r() * .6), w * (.8 + r() * .4)], c: tint(.4) }); }
    for (let n = 0; n < 150; n++) { const x = x0 + r() * QUAD, z = z0 + r() * QUAD, sl = slopeAt(x, z), h = gridAt(heights, x, z), c = coastDist(x, z); if (h < -1.2 || r() > .02 + smooth(.45, 1, sl) * .7 + (c < 22 && h < 3 ? .25 : 0) + (1 - gridAt(woods, x, z)) * .03) continue; const s = .5 + r() ** 2.2 * (sl > .5 ? 3.4 : 1.6); if (gridAt(roadDist, x, z) < 2.4 + s * 1.35 || inTown(x, z)) continue; const v = .66 + r() * .5, w = (r() - .3) * .10;
      if (first && s > .5) solid(x, z, s * .7); stone.push({ x, y: landAt(x, z) - s * (.14 + r() * .24), z, r: r() * 6.3, rx: (r() - .5) * .7, rz: (r() - .5) * .7, s: [s * (.8 + r() * .5), s * .7 * (.75 + r() * .5), s * (.8 + r() * .5)], c: new THREE.Color(v * (1 + w), v * .97, v * (.92 - w)) }); }
    const low = [instanced(faded(bushes[key % 3], BUSH), bushMat, bush, { layer: DETAIL_LAYER, name: 'cali' }), instanced(faded(rocks[key % 3], ROCK), rockMat, stone, { name: 'kaya' })];
    /* meydanın çınarı: türü belli, uzaktan da görünür */
    for (const g of gardens) if (g.v !== undefined && g.x >= x0 && g.x < x0 + QUAD && g.z >= z0 && g.z < z0 + QUAD) { if (first) solid(g.x, g.z, .3 * g.s); low.push(instanced(broads[g.v], leafMat, [{ x: g.x, y: landAt(g.x, g.z) - .1, z: g.z, r: 1, s: g.s, c: hsl(.23, .2, .66) }], { name: 'cinar' })); }
    /* Banket ve yol kenarı otları: ormanda uzun yeşil, açıkta kısa ve sarı */
    for (const s of subs) { const list = verge.get(floor((s.x - X0) / SUB) + 512 * floor((s.z - Z0) / SUB)); if (!list) continue; const g = [];
      for (const [T, i] of list) for (const sd of [-1, 1]) for (let n = 0; n < 3; n++) { const off = (sd > 0 ? T.offR : T.offL)[i], pad = (sd > 0 ? T.padR : T.padL)[i], lat = sd * (r() < .4 ? off + 1 + r() * 18 : lerp(max(T.hw, T.paved[i]) + pad + 1.2, off + 9, r() ** .9)), along = (r() - .5) * 4, x = T.px[i] - T.tz[i] * lat + T.tx[i] * along, z = T.pz[i] + T.tx[i] * lat + T.tz[i] * along;
        T.query(x, z, i, q); if (nearDeck(x, z, 1) || T.tunnel?.[q.i] || abs(q.lat) < max(T.hw, T.paved[q.i]) + pad + 1.1 || gridAt(roadDist, x, z) < -1 && abs(q.lat) > q.off + 1 || fbm(x * .16, z * .16, 2) < .36 + r() * .14) continue; const lush = gridAt(woods, x, z), high = abs(q.lat) - q.off > .4 && r() < .3 + lush * .45, sz = (.45 + r() * .8) * (high ? 1 + lush * .7 : 1);
        if (onOther(T, i, x, z, .35 + .5 * sz)) continue;
        g.push({ x, y: visibleGround(x, z, q) - .03, z, r: r() * 6.3, s: [sz, sz * (.75 + r() * .5), sz], c: r() < lush * .85 ? hsl(.20 + r() * .07, .12 + r() * .14, .46 + r() * .30) : high ? hsl(.105 + r() * .03, .12 + r() * .12, .60 + r() * .24) : tint(.5) }); }
      s.tufts = instanced(faded(tufts[(key + (s.x > x0 ? 1 : 0)) % 3], GRASS), grassMat, g, { cast: false, layer: DETAIL_LAYER, name: 'ot' }); }
    stats.quads++; return { x0, z0, subs, far, low };
  }
  function uproot(Qd) { for (const m of [...Qd.subs.flatMap(s => [...s.meshes, s.tufts]), ...Qd.far.map(f => f.im), ...Qd.low]) if (m) { group.remove(m); m.dispose(); } stats.quads--; }
  /** Yakındaki çeyreğin ağaçları uzak kümeden çıkar; yerine ayrıntılı ağları görünür. */
  function refill(Qd) { for (const f of Qd.far) { const M = f.im.instanceMatrix.array, C = f.im.instanceColor.array; let n = 0; for (let i = 0; i < f.owner.length; i++) if (!Qd.subs[f.owner[i]].near) { M.set(f.matrix.subarray(i * 16, i * 16 + 16), n * 16); C.set(f.color.subarray(i * 3, i * 3 + 3), n * 3); n++; } f.full = f.im.count = n; f.im.instanceMatrix.needsUpdate = f.im.instanceColor.needsUpdate = true; } }
  const gap = (p, x, z, size) => hypot(max(x - p.x, p.x - x - size, 0), max(z - p.z, p.z - z - size, 0)), want = [];
  veg = { update(p, budget) {
    const k = view.k, R = TREES * k; want.length = 0;
    for (let J = max(0, floor((p.z - R - Z0) / QUAD)); J <= min(NQ - 1, floor((p.z + R - Z0) / QUAD)); J++) for (let I = max(0, floor((p.x - R - X0) / QUAD)); I <= min(NQ - 1, floor((p.x + R - X0) / QUAD)); I++) if (!quads.has(J * NQ + I)) { const d = gap(p, X0 + I * QUAD, Z0 + J * QUAD, QUAD); if (d < R) want.push({ I, J, d }); }
    if (want.length) { want.sort((a, b) => a.d - b.d); for (const w of want.slice(0, budget)) quads.set(w.J * NQ + w.I, plant(w.I, w.J)); }
    for (const [key, Qd] of quads) { const d = gap(p, Qd.x0, Qd.z0, QUAD); if (d > R + 300) { uproot(Qd); quads.delete(key); continue; }
      let moved = false;
      for (const s of Qd.subs) { const ds = gap(p, s.x, s.z, SUB), near = ds < NEAR * k * (s.near ? 1.15 : 1); if (near !== s.near) { s.near = near; moved = true; for (const m of s.meshes) m.visible = near; } if (s.tufts) s.tufts.visible = ds < GRASS * k; }
      if (moved) refill(Qd);
      for (const f of Qd.far) { f.im.visible = d < R; const n = Math.ceil(f.full * (d < 460 ? 1 : .7)); f.im.count = n; }
      if (Qd.low[0]) Qd.low[0].visible = d < BUSH * k; if (Qd.low[1]) Qd.low[1].visible = d < ROCK * k; } } };
  return { rock: rocks[0], rockMat, tuft: tufts[1], grass: tufts[0], grassMat, bush: bushes[1], bushMat };
}
