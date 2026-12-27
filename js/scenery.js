/* Bitki örtüsü, kayalar, banket taşları ve deniz feneri. Her türün birkaç ayrı geometrisi vardır; boy, eğim, yön ve renk örnek başına değişir. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, max, min, hypot, floor, clamp, lerp, smooth, rng, fbm } from './utils.js';
import { net, river, OLD, EAST, FAR } from './network.js';
import { FAR_X, cliff } from './region.js';
import { scene, uTime } from './scene.js';
import { weather } from './textures.js';
import { TRI } from './surfaces.js';
import { DETAIL_LAYER } from './reflections.js';
import { coastZ, heights, roadDist, streamDist, woods, gridAt, landAt, visibleGround, X1, Z0 } from './terrain.js';
import { cityGap } from './region.js';
import { inYard } from './buildings.js';
import { solid } from './solids.js';
import { chunked, updateChunks, view } from './chunks.js';

const vTmp = new THREE.Vector3();
/* --- Örnekli (instanced) nesneler: hücrelere bölünür, görüş dışı hücreler çizilmez. far: bu uzaklıktan (m) sonra birkaç pikselden küçük kalan ayrıntı hiç çizilmez --- */
export function scatter(geo, mat, items, { cast = true, cell = 300, layer = 0, far = 1500, name = '', show = true } = {}) { const made = [];
  const cells = new Map(); for (const it of items) { const k = floor(it.x / cell) + ',' + floor(it.z / cell); cells.has(k) ? cells.get(k).push(it) : cells.set(k, [it]); }
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  for (const list of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { im.setMatrixAt(i, m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(t.rx || 0, t.r || 0, t.rz || 0)), Array.isArray(t.s) ? s.set(...t.s) : s.setScalar(t.s))); if (t.c) im.setColorAt(i, t.c); });
    im.name = name; im.castShadow = cast; im.receiveShadow = true; im.layers.set(layer); im.matrixAutoUpdate = false; chunked(im, { far, show }); made.push(im); }
  return made; }
/** Ağaçlar: yakında ayrıntılı, uzakta birkaç büyük karttan oluşan sade geometri. Uzak hâl geniş kümeler hâlinde tek çağrıda çizilir;
    kameraya yaklaşan hücre kümeden çıkar, yerine ayrıntılı ağı görünür. */
const lods = [], LOD0 = 95, SUPER = 340, FOREST = 2300, DEEP0 = 620, WIDE = 1360, regions = new Map(); export const stats = {};
/** En uzak hâl: 620 m'den ötedeki ağaçların bütün türleri malzeme başına tek geometriyle, 1360 m'lik bölgeler hâlinde çizilir. */
function regionOf(kind, c) { const k = kind.key + floor(c.x / WIDE) + ',' + floor(c.z / WIDE); let R = regions.get(k); if (!R) regions.set(k, R = { kind, groups: [], im: null, dirty: false, c: new THREE.Vector3() }); return R; }
/** Bütün kümeler hazır olunca bölgelerin ağları açılır. */
function sealForest() { for (const R of regions.values()) { const n = R.groups.reduce((s, g) => s + Math.ceil(g.total * .62), 0), im = R.im = new THREE.InstancedMesh(R.kind.geo, R.kind.mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.name = 'orman'; im.receiveShadow = true; im.matrixAutoUpdate = false; im.boundingSphere = new THREE.Sphere().copy(R.groups[0].c); for (const g of R.groups) im.boundingSphere.union(g.c); R.c.copy(im.boundingSphere.center); chunked(im, { far: FOREST, show: false }); fillRegion(R); } }
function fillRegion(R) { let n = 0; for (const g of R.groups) { g.deep = g.want; if (!g.deep) { g.im.visible = g.im.count > 0; continue; } g.im.visible = false; const m = Math.ceil(g.total * .62); R.im.instanceMatrix.array.set(g.im.instanceMatrix.array.subarray(0, m * 16), n * 16); R.im.instanceColor.array.set(g.im.instanceColor.array.subarray(0, m * 3), n * 3); n += m; } R.im.count = n; R.im.visible = n > 0; R.im.instanceMatrix.needsUpdate = R.im.instanceColor.needsUpdate = true; R.dirty = false; }
function scatterLod(near, far, mat, items, kind) { for (const t of items) solid(t.x, t.z, .24 * (t.s[0] ?? t.s)); const groups = new Map();
  for (const a of scatter(near, mat, items, { cell: 88, name: 'agac', far: FOREST, show: false })) { a.visible = false; const c = a.boundingSphere.center, k = floor(c.x / SUPER) + ',' + floor(c.z / SUPER); groups.has(k) ? groups.get(k).push(a) : groups.set(k, [a]); }
  for (const cells of groups.values()) { const n = cells.reduce((s, a) => s + a.count, 0), im = new THREE.InstancedMesh(far, mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.name = 'agacUzak'; im.receiveShadow = true; im.matrixAutoUpdate = false;
    im.boundingSphere = new THREE.Sphere().copy(cells[0].boundingSphere); for (const a of cells) im.boundingSphere.union(a.boundingSphere); chunked(im, { far: FOREST, show: false }); const g = { im, cells, c: im.boundingSphere, off: false, all: cells.every(a => a.count > 0), total: n, deep: false, want: false, region: regionOf(kind, im.boundingSphere.center) }; g.region.groups.push(g); lods.push(g); fillFar(g); } }
function fillFar(g) { const { im, cells } = g; let n = 0; for (const a of cells) if (!a.visible) { im.instanceMatrix.array.set(a.instanceMatrix.array, n * 16); im.instanceColor.array.set(a.instanceColor.array, n * 3); n += a.count; } g.full = im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }
/** Kameradan uzak ayrıntı hücrelerini kapatır, ağaçların ayrıntı düzeyini seçer; birkaç karede bir çağrılması yeter. */
export function cullDistant(p) {
  updateChunks(p); const LOD = LOD0 * view.k, DEEP = DEEP0 * view.k;
  let late = null; for (const g of lods) { const d = g.c.center.distanceTo(p) - g.c.radius, want = d > (g.want ? DEEP - 60 : DEEP); if (want !== g.want) { g.want = want; g.region.dirty = true; } if (g.region.dirty && (!late || g.region.c.distanceToSquared(p) < late.c.distanceToSquared(p))) late = g.region; if (d > LOD + 60) { if (g.idle) { thin(g, d); continue; } g.idle = true; } else g.idle = false; let dirty = false; for (const a of g.cells) { const near = a.boundingSphere.center.distanceTo(p) - a.boundingSphere.radius < LOD; if (near !== a.visible) { a.visible = near; dirty = true; } } if (dirty) fillFar(g); thin(g, d); }
  if (at.distanceTo(p) > 250) { for (const R of regions.values()) if (R.dirty) fillRegion(R); } else if (late) fillRegion(late); at.copy(p); }                       // ışınlanınca hepsi birden, sürerken her seferinde bir bölge
const at = new THREE.Vector3(1e6, 0, 0);
/** Uzak orman seyrelir: örnekler karışık sırada durduğu için baştan bir bölümünü çizmek yeter. */
function thin(g, d) { const n = Math.ceil(g.full * (d < 420 ? 1 : .8)); if (g.im.count !== n) g.im.count = n; g.im.visible = n > 0 && !g.deep; }
/** Aynı türün birkaç geometrisi: öğeler t.v alanına göre dağıtılır. */
const scatterVar = (geos, mat, items, o) => geos.forEach((g, k) => { const l = items.filter(t => t.v % geos.length === k); if (l.length) scatter(g, mat, l, o); });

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
function broad(seed, { trunk, clumps, n, size = .7, flat = .8, r0 = .2, dry = .1, lo = false }) { if (lo) { n = Math.round(n * .27); size *= 1.75; } const b = new Cards(), r = rng(seed), top = trunk.at(-1), tc = bark([.15, .125, .10], r); b.trunk(lo ? [trunk[0], top] : trunk, t => lerp(r0, r0 * .5, t), tc, lo ? 3 : 7);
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

/** @returns yol kenarı modülünün (details.js) kullandığı ortak geometri ve malzemeler */
export function buildScenery({ needleTex, leafTex, frondTex, grassTex, soil }, garden) {
  /** Yaprak malzemesi: çift yüzlü ama normal çevrilmez; uçlar rüzgârda hafifçe salınır. */
  function foliageMat(tex, sway = 1) {
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
    m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.uniforms.uSway = { value: .006 * sway };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING\n float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .11; transformed.xz += vec2(sin(uTime * 1.3 + ph + position.y), cos(uTime * 1.1 + ph)) * position.y * uSway;\n #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
    return m;
  }
  const leafMat = foliageMat(leafTex), needleMat = foliageMat(needleTex), frondMat = foliageMat(frondTex), grassMat = foliageMat(grassTex, 6), bushMat = foliageMat(leafTex, 2);
  const PINES = [[3, {}], [4, { H: 10.2, layers: 17, R: 2.2, gap: .14, bend: .5, dead: .4 }], [6, { H: 6.6, layers: 11, R: 2.7, gap: .24, bend: -.7, dead: .6 }]], pines = PINES.map(p => pine(...p)), pinesFar = PINES.map(([s, o]) => pine(s, { ...o, lo: true }));
  const BROADS = [
    [11, { trunk: [[0, -1, 0], [.12, 1.6, .05], [-.1, 3.3, .1]], clumps: [[0, 5.6, 0, 1.7], [1.5, 4.5, .4, 1.45], [-1.3, 4.7, .9, 1.5], [-.3, 4.2, -1.5, 1.4], [.7, 4.0, 1.6, 1.2], [1.0, 5.2, -1.0, 1.2]], n: 88 }],
    [12, { trunk: [[0, -.8, 0], [.22, .5, .1], [-.05, 1.3, -.12]], clumps: [[.9, 2.7, .3, 1.15], [-.8, 2.9, .5, 1.1], [.1, 3.3, -.8, 1.1], [-.2, 2.4, 1.1, .95], [.3, 3.6, .2, .95]], n: 74, size: .52, r0: .26, dry: .22 }],        // zeytin
    [13, { trunk: [[0, -1, 0], [-.2, 2.2, .1], [.25, 4.4, -.1]], clumps: [[.3, 7.3, 0, 1.7], [1.9, 6.0, .7, 1.5], [-1.7, 6.3, .8, 1.6], [-.6, 5.4, -1.9, 1.5], [1.2, 5.6, -1.6, 1.3], [-.4, 5.2, 1.9, 1.3], [.4, 8.3, -.4, 1.1]], n: 104, size: .74, r0: .25 }],
    [14, { trunk: [[0, -1, 0], [.35, 2.4, 0], [.5, 4.8, .15], [.35, 6.4, .1]], clumps: [[.3, 7.9, 0, 1.7], [2.1, 7.5, .4, 1.5], [-1.5, 7.6, .8, 1.5], [-.2, 7.4, -1.8, 1.5], [.9, 7.5, 1.8, 1.4]], n: 92, flat: .34, size: .66, r0: .21, dry: .06 }]], broads = BROADS.map(b => broad(...b)), broadsFar = BROADS.map(([s, o]) => broad(s, { ...o, lo: true }));           // fıstık çamı
  const cypressOf = lo => { const b = new Cards(), r = rng(15); b.trunk([[0, -1, 0], [0, 1.2, 0], [0, 7, 0]], t => lerp(.15, .03, t), bark([.14, .12, .10], r), 5); for (let k = 0; k < (lo ? 30 : 112); k++) { const t = r(), y = .7 + t * 7.4, R = .78 * sin(PI * clamp(.10 + (1 - t) * .82, 0, 1)) + .05, a = r() * 6.3, s = (.36 + r() * .3) * (lo ? 1.75 : 1), sh = lerp(.52, 1.05, t) * (.8 + r() * .35), x = cos(a), z = sin(a), e = k % 4 ? .7 : .12, c = [x * R * e, y, z * R * e]; b.quad([[-1, -1.5], [1, -1.5], [1, 1.5], [-1, 1.5]].map(([p, q]) => [c[0] - z * p * s - x * q * s * .16, c[1] + q * s, c[2] + x * p * s - z * q * s * .16]), UVQ, [sh * .9, sh, sh * .9], [0, y - .6, 0]); } return b.build(); }, cypress = cypressOf(false), cypressFar = cypressOf(true);
  const palms = [palm(5, { H: 7.2, bend: .9, n: 26, skirt: 7 }), palm(6, { H: 6.0, bend: 2.3, n: 24, skirt: 4, sway: .25 }), palm(7, { H: 9.6, bend: 1.3, n: 28, len: 2.7, skirt: 12, sway: -.35 }), palm(8, { H: 2.9, bend: .15, n: 22, len: 2.5 }), palm(9, { H: 8.1, bend: -1.6, n: 23, skirt: 9, sway: .3 })];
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

  let r = rng(21); const q = {}, hsl = (h, s, l) => new THREE.Color().setHSL(h, s, l), any = () => floor(r() * 60);
  /** Güneşte solmuş doğal tonlar: çoğu zeytuni, bir kısmı sararmış, bir kısmı mavimsi yeşil. */
  const tint = (dry = .25) => { const k = r(); return k < dry ? hsl(.105 + r() * .04, .20 + r() * .16, .62 + r() * .26) : k < .85 ? hsl(.16 + r() * .09, .08 + r() * .14, .52 + r() * .38) : hsl(.28 + r() * .12, .07 + r() * .08, .50 + r() * .28); };
  const rockTint = () => { const v = .66 + r() * .5, w = (r() - .3) * .10; return new THREE.Color(v * (1 + w), v * .97, v * (.92 - w)); }, slopeAt = (x, z) => hypot(gridAt(heights, x + 6, z) - gridAt(heights, x - 6, z), gridAt(heights, x, z + 6) - gridAt(heights, x, z - 6)) / 12;
  /* İki bölge ayrı ekilir: eski batı ve yeni doğu. Doğunun yolları ayrı tohumla işlendiği için batının görünüşü korunur */
  const WILD = EAST.filter(T => T.style !== 'city' && !FAR.includes(T)), ZONES = [{ roads: OLD, x0: -1640, x1: 1240, z0: -1880, z1: 420, k: 1, west: true }, { roads: WILD, x0: 1240, x1: FAR_X, z0: Z0 + 70, z1: 440, k: .85, west: false }, { roads: FAR, x0: FAR_X, x1: X1 - 40, z0: Z0 + 70, z1: 780, k: .85, west: false, far: true }];
  const PINE = { key: 'p', geo: pinesFar[0], mat: needleMat }, BROAD = { key: 'b', geo: broadsFar[0], mat: leafMat }, CYPRESS = { key: 'c', geo: cypressFar, mat: leafMat };
  for (const zone of ZONES) { if (!zone.west) r = rng(zone.far ? 79 : 77); const { roads } = zone;
  /** Yol ağında uzunluğa göre eşit olasılıklı bir örnek. */
  const total = roads.reduce((n, T) => n + T.N, 0), pick = () => { let k = floor(r() * total); for (const T of roads) { if (k < T.N) return [T, k]; k -= T.N; } return [roads[0], 0]; };
  const beside = (T, i, lat) => ({ x: T.px[i] - T.tz[i] * lat, z: T.pz[i] + T.tx[i] * lat }), side = () => r() < .5 ? -1 : 1, wood = (x, z) => gridAt(woods, x, z), stream = (x, z) => gridAt(streamDist, x, z);

  /* --- Ağaçlar: ızgara üzerinde titretilmiş yerler, sıklığı orman maskesi belirler. Tür de öbek öbek değişir: yükseldikçe çam, dere boyunda geniş yapraklı --- */
  { const P = [], B = [], C = [], pitch = 6.9, lean = () => (r() - .5) * .14;
    for (let gx = zone.x0; gx < zone.x1; gx += pitch) for (let gz = zone.z0; gz < zone.z1; gz += pitch) { const x = gx + (r() - .5) * pitch * .84, z = gz + (r() - .5) * pitch * .84, d = gridAt(roadDist, x, z), roll = r();
      if (d < 5.2) continue; const f = wood(x, z), open = 1 - smooth(.05, .35, f), thin = d < 70 ? 1 : d < 200 ? lerp(1, .30, (d - 70) / 130) : d < 299 ? .21 : .10; if (roll > min(f * 1.15, 1) * thin * .84 * zone.k + open * .011 * (d < 299 ? 1 : .3)) continue;
      const h = gridAt(heights, x, z), sd = stream(x, z); if (h < 3.4 || sd < 1.6 || coastZ(x) - z < 46 || slopeAt(x, z) > .9 || inYard(x, z) || !zone.west && cityGap(x, z) < 7) continue;
      const w = .82 + r() * .36, far = d >= 200 ? 1.22 : 1, it = { x, y: landAt(x, z) - .15, z, r: r() * 6.3, rx: lean(), rz: lean() };
      if (open > .6) { const k = r(); if (k < .24 && h < 60) { const s = .6 + r() * .6; C.push({ ...it, rx: 0, rz: lean() * .3, s: [s * .9, s * (1 + r() * .5), s * .9], c: tint(.2) }); } else { const v = k < .68 ? 1 : 3, s = .62 + r() * .7; B.push({ ...it, v, s: [s * w, s * (.8 + r() * .3), s * w], c: v === 1 ? hsl(.17 + r() * .06, .07 + r() * .06, .70 + r() * .24) : tint(.35) }); } continue; }
      const patch = fbm(x * .0085 + 90, z * .0085 + 4, 3) + smooth(25, 95, h) * .22 - smooth(60, 12, sd) * .34 + (r() - .5) * .10;                              // aynı türden ağaçlar bir arada durur
      if (patch > .53) { const s = (.62 + r() ** 1.3 * .85) * far; P.push({ ...it, v: any(), s: [s * w, s * (.9 + r() * .4), s * w], c: r() < .84 ? hsl(.21 + r() * .10, .06 + r() * .12, .44 + r() * .34) : tint(.4) }); }
      else { const tallV = sd < 40 || r() < .5, v = tallV ? (r() < .6 ? 2 : 0) : r() < .75 ? 0 : 3, s = (.66 + r() ** 1.4 * .72) * far; B.push({ ...it, v, s: [s * w, s * (.86 + r() * .4), s * w], c: r() < .82 ? hsl(.19 + r() * .09, .08 + r() * .15, .48 + r() * .34) : tint(.3) }); } }
    /* Zeytinlikler: köyün gerisinde sıra sıra dikili ağaçlar */
    if (zone.far) for (const [x0, x1, z0, z1] of [[6930, 7270, 214, 330], [7330, 7560, 190, 322], [7610, 7930, 170, 300]]) for (let x = x0; x < x1; x += 9.5) for (let z = z0; z < z1; z += 8.5) { const u = x + (r() - .5) * 1.6, v = z + (r() - .5) * 1.6; if (r() < .07 || gridAt(roadDist, u, v) < 8 || slopeAt(u, v) > .4 || inYard(u, v)) continue; const s = .62 + r() * .34; B.push({ x: u, y: landAt(u, v) - .12, z: v, r: r() * 6.3, rx: lean(), rz: lean(), v: 1, s: [s, s * (.85 + r() * .25), s], c: hsl(.20 + r() * .05, .06 + r() * .06, .66 + r() * .22) }); }
    if (zone.west) for (const g of garden.trees) B.push({ ...g, v: r() < .7 ? 1 : 0, c: tint(.1) });
    stats.trees = (stats.trees || 0) + P.length + B.length + C.length; pines.forEach((g, k) => scatterLod(g, pinesFar[k], needleMat, P.filter(i => i.v % 3 === k), PINE)); broads.forEach((g, k) => scatterLod(g, broadsFar[k], leafMat, B.filter(i => i.v % 4 === k), BROAD)); scatterLod(cypress, cypressFar, leafMat, C, CYPRESS); }
  /* Palmiyeler: sahil düzlüğünde, tekli ve ikili-üçlü öbekler */
  { const L = []; for (const T of roads) for (let s = 60; s < T.length - 30; s += 52) for (const sd of [-1, 1]) { const i0 = T.idx(s + sd * 13 + (r() - .5) * 26); if (r() < .22 || T.pz[i0] < 345 || T.py[i0] > 9) continue; const n = r() < .28 ? 2 + floor(r() * 2) : 1;
      for (let k = 0; k < n; k++) { const i = T.idx(i0 * T.ds + k * (2 + r() * 2)); if (T.dock?.[i]) continue; const { x, z } = beside(T, i, sd * ((sd > 0 ? T.offR : T.offL)[i] + 2.6 + r() * 3.4 + k * .8)); if (inYard(x, z, 0) || gridAt(roadDist, x, z) < 1.2 || stream(x, z) < 2 || !zone.west && cityGap(x, z) < 4) continue; T.query(x, z, i, q); const s = .66 + r() * .5, w = .9 + r() * .25; L.push({ x, y: visibleGround(x, z, q), z, r: r() * 6.3, rx: (r() - .5) * .16, rz: (r() - .5) * .16, v: any(), s: [s * w, s * (.88 + r() * .34), s * w], c: tint(.3) }); } }
    if (zone.west) for (const t of garden.palms || []) L.push({ ...t, r: r() * 6.3, rx: (r() - .5) * .1, rz: (r() - .5) * .1, v: any(), c: tint(.3) });
    for (const t of L) solid(t.x, t.z, .20 * t.s[0]); scatterVar(palms, frondMat, L, { cell: 700, far: 1200 }); }
  /* --- Çalılar: ormanda alt örtü, açıkta öbek öbek maki, dere boyunda sık --- */
  { const L = zone.west ? garden.bushes.map(b => ({ ...b, v: any() })) : []; for (let n = 0; n < 32000 && L.length < 12500; n++) { const [T, i] = pick(), c = beside(T, i, side() * (10.5 + r() ** 1.7 * 80)), f = wood(c.x, c.z), wet = smooth(26, 6, stream(c.x, c.z)); if (r() > .20 + f * .75 + wet * .6) continue; const forestish = f > .4, m = 1 + floor(r() ** 1.5 * (forestish ? 6 : 9)), spread = 1 + m * .55, v = any(), col = forestish ? hsl(.19 + r() * .10, .10 + r() * .12, .42 + r() * .30) : tint(.45), sz = (.5 + r() ** 1.6 * 1.1) * (forestish ? .95 : 1);
      for (let k = 0; k < m; k++) { const x = c.x + (r() - .5) * 2 * spread, z = c.z + (r() - .5) * 2 * spread, d = gridAt(roadDist, x, z), h = gridAt(heights, x, z), w = sz * (.5 + r() * .8); if (d < 2.6 + w || h < 2.6 || stream(x, z) < .9 || inYard(x, z, 0) || !zone.west && cityGap(x, z) < 3 || !forestish && !wet && fbm(x * .03 + 11, z * .03, 3) < .47) continue; L.push({ x, y: landAt(x, z) - .12, z, r: r() * 6.3, v: r() < .7 ? v : any(), s: [w, w * (.6 + r() * .6), w * (.8 + r() * .4)], c: r() < .7 ? col : tint(.4) }); } }
    stats.bushes = (stats.bushes || 0) + L.length; scatterVar(bushes, bushMat, L, { cell: 300, layer: DETAIL_LAYER, far: 330, name: 'cali' }); }
  /* --- Kayalar: taşlı bozkırda ve dik yamaçta bloklar ile dökülmüş küçükleri; dere kıyısında yuvarlak taşlar; sahilde dağınık --- */
  { const L = [], put = (x, z, s, flat = .7, inWater = false) => { const d = gridAt(roadDist, x, z), y = landAt(x, z); if (d < 2.4 + s * 1.35 || !inWater && stream(x, z) < s || inYard(x, z, 0) || !zone.west && cityGap(x, z) < 6) return; L.push({ x, y: y - s * (.10 + r() * .22), z, r: r() * 6.3, rx: (r() - .5) * .7, rz: (r() - .5) * .7, v: any(), s: [s * (.8 + r() * .5), s * flat * (.75 + r() * .5), s * (.8 + r() * .5)], c: rockTint() }); };
    for (let n = 0; n < 16000 && L.length < 2300; n++) { const [T, i] = pick(), c = beside(T, i, side() * (13 + r() ** 1.4 * 125)), sl = slopeAt(c.x, c.z), h = gridAt(heights, c.x, c.z), dry = 1 - wood(c.x, c.z), stony = smooth(.46, .62, fbm(c.x * .012 + 31, c.z * .012, 3)); if (h < -1 || r() > .03 + dry * (.05 + stony * .30) + sl * .9) continue; const big = .6 + r() ** 2.2 * (sl > .3 ? 3.6 : 2.1); put(c.x, c.z, big, .82); for (let k = 0, m = 2 + floor(r() * (4 + stony * 5)); k < m; k++) { const a = r() * 6.3, d = big * (1 + r() * 2.2); put(c.x + cos(a) * d, c.z + sin(a) * d, big * (.10 + r() * .32)); } }
    if (zone.west) for (let n = 0; n < 950; n++) { const i = floor(r() * (river.N - 60)), hw = river.half[i], lat = side() * (hw * (.35 + r() ** .6 * .95)), { x, z } = beside(river, i, lat), s = .16 + r() ** 3 * 1.25; put(x, z, s, .72, true); if (L.length && L.at(-1).x === x) L.at(-1).y = river.py[i] - (abs(lat) < hw ? .42 : -.05) + s * .1; }
    for (let n = 0, m = 0; n < 5000 && m < 260; n++) { const x = zone.west ? (r() - .5) * 2300 : zone.x0 + r() * (zone.x1 - zone.x0), z = coastZ(x) - 20 + r() * 34, h = gridAt(heights, x, z); if (h < -1.2 || h > 3) continue; m++; put(x, z, .35 + r() ** 3 * 1.9); }
    /* Yalıyarın dibinde denizden çıkan kaya öbekleri */
    if (zone.far) for (let n = 0; n < 420; n++) { const x = lerp(4450, 6800, r()), c = cliff(x); if (r() > c) continue; const z = coastZ(x) + 4 + r() ** 2 * 46, h = gridAt(heights, x, z), s = 1.2 + r() ** 2.4 * 6.5; if (h > 1.5 || h < -7) continue; L.push({ x, y: max(h, -s * .9) + s * .12, z, r: r() * 6.3, rx: (r() - .5) * .5, rz: (r() - .5) * .5, v: any(), s: [s * (.8 + r() * .5), s * (1 + r() * .7), s * (.8 + r() * .5)], c: rockTint() }); }
    /* Yalıyar yüzünden dışarı taşan, toprağa gömülü çıkıntılar: dik yerlerde öbek öbek, enine yatık */
    if (zone.far) for (let n = 0; n < 5200; n++) { const x = lerp(4450, 6900, r()), z = coastZ(x) - 1 - r() * 74, sl = slopeAt(x, z); if (r() > cliff(x) || sl < .55 || fbm(x * .021 + 5, z * .034, 3) < .5 || gridAt(roadDist, x, z) < 14) continue; const s = .9 + r() ** 2 * 3.6 * smooth(.5, .95, sl); L.push({ x, y: landAt(x, z) - s * .34, z, r: r() * 6.3, rx: (r() - .5) * .6, rz: (r() - .5) * .6, v: any(), s: [s * (1 + r() * .9), s * (.6 + r() * .5), s * (.9 + r() * .6)], c: rockTint() }); }
    for (const t of L) if (t.s[1] > .34) solid(t.x, t.z, Math.min(t.s[0], t.s[2]) * .82);
    stats.rocks = (stats.rocks || 0) + L.length; scatterVar(rocks, rockMat, L.filter(t => t.s[1] > .8), { cell: 700, far: 620, name: 'kaya' }); scatter(rocks[1], rockMat, L.filter(t => t.s[1] <= .8), { cell: 280, layer: DETAIL_LAYER, far: 210, name: 'kaya' }); }
  /* --- Banket taşları ve otlar: yalnızca yol yakınında, gölge düşürmez. Ormanda ve dere boyunda uzun yeşil, bozkırda kısa ve sarı --- */
  { const S = [], G = [], free = (T, i, x, z) => !T.span[i] && !(T.near[i] && net.taken(x, z, T, i, .3)); for (let n = 0; n < 9800; n++) { const [T, i] = pick(), sd = side(), off = (sd > 0 ? T.offR : T.offL)[i], pad = (sd > 0 ? T.padR : T.padL)[i], lat = sd * lerp(max(T.paved[i], T.kerb[i] ? T.hw + 1 : 0) + pad + .12, off + 2.2, r() ** 1.3), { x, z } = beside(T, i, lat); if (!free(T, i, x, z)) continue; T.query(x, z, i, q); const s = .018 + r() ** 5 * .10; S.push({ x, y: visibleGround(x, z, q) - .01, z, r: r() * 6.3, rx: r(), rz: r(), s: [s, s * .7, s * (.8 + r() * .5)], c: rockTint() }); }
    scatter(pebble, pebbleMat, S, { cast: false, cell: 120, layer: DETAIL_LAYER, far: 60 });
    for (let n = 0; n < 130000 && G.length < 50000; n++) { const [T, i] = pick(), sd = side(), off = (sd > 0 ? T.offR : T.offL)[i], pad = (sd > 0 ? T.padR : T.padL)[i], deep = r() < .42, lat = sd * (deep ? off + 1 + r() * 34 : lerp(T.hw + pad + 1.2, off + 13, r() ** .9)), { x, z } = beside(T, i, lat), f = wood(x, z), sw = stream(x, z), lush = max(f, smooth(16, 5, sw)); if (sw < .5 || fbm(x * .16, z * .16, 2) < .40 - lush * .08 + r() * .16 || !free(T, i, x, z)) continue; T.query(x, z, i, q); if (abs(q.lat) < T.hw + pad + 1.1 || gridAt(roadDist, x, z) < -1 && abs(q.lat) > q.off + 1 || abs(q.lat) > q.off + 3 && slopeAt(x, z) > .75) continue;
      const out = abs(q.lat) - q.off, high = out > .4 && r() < .30 + lush * .45, v = high ? 1 : r() < .5 ? 0 : 2, s = (.45 + r() * .8) * (high ? 1 + lush * .7 : 1);
      G.push({ x, y: visibleGround(x, z, q) - .03, z, r: r() * 6.3, v, s: [s, s * (.75 + r() * .5), s], c: r() < lush * .85 ? hsl(.20 + r() * .07, .12 + r() * .14, .46 + r() * .30) : v === 1 ? hsl(.105 + r() * .03, .12 + r() * .12, .60 + r() * .24) : tint(.5) }); }
    stats.grass = (stats.grass || 0) + G.length; scatterVar(tufts, grassMat, G, { cast: false, cell: 190, layer: DETAIL_LAYER, far: 150, name: 'ot' }); }
  }

  /* Deniz feneri */
  const [tip] = [FAR[3]].map(T => { const i = T.query(6515, 760, -1, {}).i, d = T.offR[i] + 17; return { x: T.px[i] - T.tz[i] * d, z: T.pz[i] + T.tx[i] * d }; }); for (const at of [{ x: 742, z: coastZ(742) - 12 }, tip]) { const lh = new THREE.Group(), white = weather(new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: .85 })), red = weather(new THREE.MeshStandardMaterial({ color: 0x7e4038, roughness: .8 })); [[2.6, 2.3, 7, 3.5, white], [2.3, 2, 6, 10, red], [2, 1.7, 6, 16, white], [2.4, 2.4, .5, 19.2, red], [.1, 1.8, 1.8, 22.8, red]].forEach(([a, b, h, y, m]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(a, b === 1.8 ? b : b + .3, h, 20), m); c.position.y = y; lh.add(c); });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd28a, emissiveIntensity: 3 })); lamp.position.y = 20.6; lh.add(lamp); const lx = at.x, lz = at.z; solid(lx, lz, 2.7); lh.position.set(lx, gridAt(heights, lx, lz) - 1, lz); scene.add(lh); }
  sealForest();
  return { rock: rocks[0], rockMat, tuft: tufts[1], grass: tufts[0], grassMat, bush: bushes[1], bushMat, rockTint, tint };
}
