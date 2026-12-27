/* Arazi yükseklikleri, arazi ağı ve deniz. */
import * as THREE from 'three';
import { PI, abs, min, max, hypot, floor, clamp, lerp, smooth, fbm } from './utils.js';
import { net, roads, crossings } from './network.js';
import { CITY, cityY } from './region.js';
import { chunkedLods, share } from './chunks.js';
import { buildHorizon } from './horizon.js';
import { coastZ, naturalHeight, riverAt, forest } from './land.js';
import { uTime, addMesh, keepDry } from './scene.js';
import { TRI } from './surfaces.js';

export { coastZ };
/* --- Arazi yükseklikleri --- */
/** Izgara: batı ucu X0, kuzey ucu Z0. Eski bölge ilk 420 sütundur; harita doğuya doğru uzar. */
export const T_CELL = 3400 / 420, T_NX = 1344, T_NZ = 420, X0 = -1700, Z0 = -1950, X1 = X0 + T_NX * T_CELL, Z1 = Z0 + T_NZ * T_CELL;
const SIZE = (T_NX + 1) * (T_NZ + 1);
export const heights = new Float32Array(SIZE), roadDist = new Float32Array(SIZE), streamDist = new Float32Array(SIZE), woods = new Float32Array(SIZE);
/** Köprünün altında yol dolgusu yoktur: uçlardan suya doğru biter. */
const bridgeLift = (r, i, hw) => { const c = crossings.find(c => c.road === r && i >= c.i0 && i <= c.i1); if (c.sea) return 62 * min(1, min(i - c.i0, c.i1 - i) * r.ds / 16); return 62 * min(1, min(i - c.i0, c.i1 - i) * r.ds / max(5, (c.i1 - c.i0) * r.ds / 2 - (c.over ? c.hw : hw) - 2)); };
/** Yükseklik ızgarası: doğal arazi (dere vadisiyle) → yolların dolgu ve yarmaları → dere yatağı. Aynı turda yola ve dereye uzaklık ile orman yoğunluğu da yazılır. */
export function fillHeights() { const q = {}, s = {}, n = T_NX + 1;
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) {
    const x = X0 + i * T_CELL, z = Z0 + j * T_CELL; riverAt(x, z, -1, s); let h = naturalHeight(x, z, s), num = 0, den = 0, rest = 1, near = 300, cap = 1e9, cut = 1e9, dock = 1e9;
    for (const r of roads) { const wide = r.id > 3 ? 420 : 300; if (r.gap(x, z) > wide) continue; r.query(x, z, -1, q); const dist = hypot(x - r.px[q.i], z - r.pz[q.i]); if (dist > wide) continue; let d = dist - q.off; near = min(near, d); if (r.dock?.[q.i] && q.lat > 0 && !(q.over > 0)) dock = min(dock, lerp(6, -4.5 - max(0, d) * .05, smooth(-17, -9, d) * r.dock[q.i])); if (r.id > 3 && r.style !== 'city') cut = min(cut, q.y - r.bank[q.i] * (q.lat - clamp(q.lat, -12, 12)) - .6 + max(0, d - 7) * lerp(.40, .62, smooth(20, 160, d))); if (r.span[q.i] === 1) d += bridgeLift(r, q.i, s.hw); const w = 1 - smooth(4, 62, d); if (w <= 0) continue;
      const base = q.y - r.bank[q.i] * (q.lat - clamp(q.lat, -12, 12)) - 1.1, m = w * w * w / (max(d, 0) + 1) ** 2; num += m * base; den += m; rest *= 1 - w; if (d < 5) cap = min(cap, base); }
    if (h > cut) h = lerp(cut, h, .10);                                                                             // yeni yollar dağı dar bir yarmayla değil, yayvan bir vadiyle geçer
    if (den) h = min(lerp(num / den, h, rest), cap);
    h = min(h, dock);
    if (s.d < s.hw + 8.5) h = min(h, lerp(s.y - 1.7, h, smooth(s.hw + .5, s.hw + 8.5, s.d)));                                       // dere yatağı
    heights[k] = h; roadDist[k] = near; streamDist[k] = s.d - s.hw; }
  for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i <= T_NX; i++, k++) { const x = X0 + i * T_CELL, z = Z0 + j * T_CELL, a = min(i + 1, T_NX), b = max(i - 1, 0), c = min(j + 1, T_NZ), d = max(j - 1, 0);
    woods[k] = forest(x, z, heights[k], hypot(heights[j * n + a] - heights[j * n + b], heights[c * n + i] - heights[d * n + i]) / (2 * T_CELL), streamDist[k] + 5); } }
/** Izgaradan çift doğrusal okuma. */
export function gridAt(A, x, z) {
  const u = clamp((x - X0) / T_CELL, 0, T_NX - .001), v = clamp((z - Z0) / T_CELL, 0, T_NZ - .001), i = floor(u), j = floor(v), k = j * (T_NX + 1) + i;
  return lerp(lerp(A[k], A[k + 1], u - i), lerp(A[k + T_NX + 1], A[k + T_NX + 2], u - i), v - j);
}
/** Banketin bariyer dışındaki alçalması. */
export const skirt = d => d < .7 ? 0 : d < 3 ? (d - .7) * .22 : .5 + (d - 3) * .5;
/** Dere kıyısının kesiti (water.js aynı kesiti çizer): su kenarına uzaklık → su yüzeyine göre yükseklik. */
export const bankAt = d => d < 0 ? -.05 : d < 2.2 ? lerp(-.05, .55, d / 2.2) : d < 5 ? lerp(.55, .8, (d - 2.2) / 2.8) : lerp(.8, .1, (d - 5) / 6);
/** Arazinin görünen yüksekliği; dere kıyısında kıyı kesiti ağın üstündedir. */
/** Dere ağzı: 0 karada, 1 kıyı çizgisinin ötesinde; kıyı şeridi denizin içine dil gibi uzamasın diye batırılır. */
export const mouthAt = (x, z) => smooth(-22, 5, z - coastZ(x));
export const landAt = (x, z) => { const g = gridAt(heights, x, z), e = gridAt(streamDist, x, z); if (e > 14) return g; const s = riverAt(x, z), d = s.d - s.hw; return d < 11 ? max(g, s.y + bankAt(d) - 2.4 * mouthAt(x, z)) : g; };
/** Görünen zemin yüksekliği (banket + arazi). */
/** Şehirde sokakların arası döşeli zemindir: yaya binaların ve parkın önünde kaldırım kotunda yürür. */
export const paved = (x, z) => x > CITY.ground.x0 && x < CITY.ground.x1 && z > CITY.ground.z0 && z < CITY.ground.z1;
export const visibleGround = (x, z, q) => { if (x > CITY.ground.x0 && paved(x, z)) return cityY(x, z) + CITY.curb; if (z >= CITY.ground.z1 && z < CITY.ground.z1 + 6) { const s = stairAt(x, z); if (s !== null) return max(s, landAt(x, z)); } const d = q.over > 0 || q.road?.span[q.i] === 1 ? 99 : abs(q.lat) - q.off, h = landAt(x, z); return d > 9 || q.lat > 0 && q.road?.dock?.[q.i] > .9 ? h : max(q.y - skirt(d), h); };
/** Kordon'dan sahile inen merdivenlerin yüzeyi; dışında null. */
const stairAt = (x, z) => { for (const X of [1760, 1920, 2080]) if (abs(x - X) < 4) return lerp(cityY(x, CITY.ground.z1) + CITY.curb, landAt(x, CITY.ground.z1 + 6), clamp((z - CITY.ground.z1) / 5.5, 0, 1)); return null; };
const gq = {};
/** Ayağın basacağı yükseklik: yol, köprü tabliyesi, sığ geçit, banket ya da arazi. from: ayağın şimdiki yüksekliği; tabliyenin altındaki yaya köprünün üstüne sıçramaz.
    out: net.query alanları ve deck (köprünün üstünde mi). */
export function getGroundHeight(x, z, from = Infinity, out = gq) {
  const q = net.query(x, z, -1, out, from), kind = q.over > 0 ? -1 : q.road.span[q.i]; q.deck = kind === 1 && abs(q.lat) < q.off + .44 && from > q.y - 1;
  return q.deck || (kind === 0 || kind === 2) && abs(q.lat) < q.off ? q.y : visibleGround(x, z, q);
}
export const col = h => new THREE.Color(h), PAL = { grass: col('#65653f'), dry: col('#8b7f5f'), dark: col('#474b34'), rock: col('#7d766c'), sand: col('#b5a88f'), dirt: col('#7c7060'), bare: col('#776a59'), gravel: col('#77726a'), litter: col('#554a35'), moss: col('#4c5532'), straw: col('#9a8c66'), wet: col('#5c5546') };
/** @param road 9: yoldan uzak, 0: çakıl banket, 1: toprak; @param f orman yoğunluğu; @param sd su kenarına uzaklık */
export function groundColor(out, h, slope, x, z, road, f = gridAt(woods, x, z), sd = gridAt(streamDist, x, z)) {
  const n = fbm(x * .013, z * .013, 4), m = fbm(x * .06 + 5, z * .06, 3), b = fbm(x * .031 + 70, z * .031 + 20, 4);
  out.copy(PAL.grass).lerp(PAL.dry, smooth(.40, .66, n)).lerp(PAL.dark, smooth(.52, .75, m) * .6).lerp(PAL.bare, smooth(.52, .68, b) * .75);   // yer yer çıplak toprak
  out.lerp(PAL.straw, (1 - f) * smooth(.36, .60, n + (m - .5) * .4) * .55).lerp(PAL.moss, f * .62).lerp(PAL.litter, f * smooth(.42, .62, b) * .8);                                 // orman tabanı koyu ve yapraklı, bozkır saman sarısı
  out.lerp(PAL.rock, (1 - f) * smooth(.60, .74, b + slope * .3) * .5);
  out.lerp(PAL.rock, smooth(.42, .8, slope + (m - .5) * .35)).lerp(PAL.sand, smooth(4.2, 1.6, h + (m - .5) * 2));
  if (sd < 9) out.lerp(PAL.wet, smooth(9, 1, sd + (m - .5) * 5) * .8);
  if (road < 1.2) out.lerp(PAL.dirt, smooth(1.2, .5, road) * .9).lerp(PAL.gravel, smooth(.5, .1, road));
  return out.multiplyScalar(.85 + .3 * m);
}

export function buildTerrain({ groundTex, groundNrm, waveNrm, soil, gravel }) {
  fillHeights();
  /* Zemin: uzakta iri leke (macro), yakında 3,8 m'lik toprak takımı, yol kenarında (aGravel) çakıl. Renk, normal ve pürüzlülük aynı taşları gösterir. */
  soil.rough.repeat.setScalar(9 / soil.tile);
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, normalMap: groundNrm, normalScale: new THREE.Vector2(.7, .7), roughnessMap: soil.rough, roughness: 1 });
  groundMat.onBeforeCompile = s => { // üç eksenli örnekleme dik yamaçta esnemeyi, farklı ölçekler döşeme tekrarını önler
    Object.assign(s.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal }, uGrav: { value: gravel.map }, uGravN: { value: gravel.normal } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGravel; varying float vGr; varying vec3 vW, vN;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = transformed; vN = objectNormal; vGr = aGravel;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGr; varying vec3 vW, vN; uniform sampler2D uSoil, uSoilN, uGrav, uGravN; ${TRI}`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec3 wN = normalize(vN), gw = triW(wN), gp = vW / 9., sp = vW / ${soil.tile.toFixed(2)};
      vec3 g1 = triC(map, gp, gw), g2 = texture2D(map, vMapUv * .137 + .3).rgb, d1 = triC(uSoil, sp, gw), d2 = texture2D(uSoil, vW.zx * .057 + .3).rgb;
      float soilK = smoothstep(.62, .86, texture2D(map, gp.xz * .43 + .7).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.150, .128, .102), soilK * .38);
      diffuseColor.rgb *= g1 * g2 * (d1 * 1.7 + .15) * (.28 + d2 * 1.44) * 1.52;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 gc = texture2D(uGrav, vW.xz / ${gravel.tile.toFixed(2)}).rgb; float gn = texture2D(map, gp.xz * 1.9).r;                                                     // çakıl: kenarı düz çizgi değil, taş taş seyrelir
      float gk = smoothstep(.36, .62, vGr + (gn - .56) * 1.3 + (gc.g - .12) * 1.6) * step(.004, vGr); diffuseColor.rgb = mix(diffuseColor.rgb, gc * (.52 + g2 * .62), gk);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dn = triN(uSoilN, sp, gw) * .85; vec2 cn = texture2D(uGravN, vW.xz / ${gravel.tile.toFixed(2)}).xy * 2. - 1.; normal = normalize(normal + mat3(viewMatrix) * mix(dn, vec3(cn.x, 0., cn.y), gk)); }`); };
  { const n = T_NX + 1, pos = new Float32Array(SIZE * 3), uv = new Float32Array(SIZE * 2), cl = new Float32Array(SIZE * 3), idx = new Uint32Array(T_NX * T_NZ * 6), c = new THREE.Color();
    for (let j = 0, k = 0; j <= T_NZ; j++) for (let i = 0; i < n; i++, k++) {
      const x = X0 + i * T_CELL, z = Z0 + j * T_CELL, h = heights[k];
      pos.set([x, h, z], k * 3); uv.set([x / 9, z / 9], k * 2);
      const hx = heights[j * n + min(i + 1, T_NX)] - heights[j * n + max(i - 1, 0)], hz = heights[min(j + 1, T_NZ) * n + i] - heights[max(j - 1, 0) * n + i];
      groundColor(c, h, hypot(hx, hz) / (2 * T_CELL), x, z, 9, woods[k], streamDist[k]); cl.set([c.r, c.g, c.b], k * 3);
      if (i < T_NX && j < T_NZ) idx.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], (j * T_NX + i) * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('aGravel', new THREE.BufferAttribute(new Float32Array(SIZE), 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    /* Karolar: 680 m. Aynı köşe verisini üç ayrı sıklıkta üçgenler; karo kenarı her düzeyde tam sıklıkta kaldığı için komşular arasında çatlak oluşmaz */
    const Q = 84, tile = (I, J, s) => { const l = [], at = (a, b) => (J * Q + b) * n + I * Q + a; for (let b = 0; b < Q; b += s) for (let a = 0; a < Q; a += s) { const L = a === 0, R = a + s === Q, T = b === 0, B = b + s === Q; if (s === 1) { const k = at(a, b); l.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); continue; }
        const e = []; for (let u = 0; u < s; u += L ? 1 : s) e.push([a, b + u]); for (let u = 0; u < s; u += B ? 1 : s) e.push([a + u, b + s]); for (let u = 0; u < s; u += R ? 1 : s) e.push([a + s, b + s - u]); for (let u = 0; u < s; u += T ? 1 : s) e.push([a + s - u, b]);          // hücrenin çevresi, saat yönünün tersine
        const c = [L ? a + s : a, T ? b + s : b], o = e.findIndex(p => p[0] === c[0] && p[1] === c[1]), m = e.length; for (let u = 1; u < m - 1; u++) { const p = e[(o + u) % m], q = e[(o + u + 1) % m]; if ((p[0] - c[0]) * (q[1] - c[1]) !== (p[1] - c[1]) * (q[0] - c[0])) l.push(at(...c), at(...p), at(...q)); } } return l; };
    for (let J = 0; J < T_NZ / Q; J++) for (let I = 0; I < T_NX / Q; I++) { let road = 300; for (let b = 0; b <= Q; b += 3) for (let a = 0; a <= Q; a += 3) road = min(road, roadDist[(J * Q + b) * n + I * Q + a]); const N1 = road < 12 ? 460 : road < 200 ? 280 : 120, N2 = N1 + 900;       // yol geçen karo daha uzağa kadar ince kalır
      chunkedLods([1, 3, 7].map(s => { const m = new THREE.Mesh(share(g, tile(I, J, s)), groundMat); m.receiveShadow = true; m.name = 'arazi'; return m; }), [N1, N2, Infinity]); } }
  buildHorizon(groundMat);

  /* --- Deniz: iki kayan dalga katmanı, sığlıkta turkuaz, kıyıda köpük --- */
  { const depth = new Uint8Array(SIZE * 4); heights.forEach((h, k) => depth[k * 4] = clamp((h + 12) / 14, 0, 1) * 255);
    const dTex = new THREE.DataTexture(depth, T_NX + 1, T_NZ + 1); dTex.minFilter = dTex.magFilter = THREE.LinearFilter; dTex.needsUpdate = true;
    const m = keepDry(new THREE.MeshStandardMaterial({ color: 0x16303a, roughness: .17, metalness: 0 }));
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime, uWave: { value: waveNrm }, uDepth: { value: dTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime; uniform sampler2D uWave, uDepth;')
        .replace('#include <map_fragment>', /* glsl */`
          vec2 dUv = (vW.xz - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${(X1 - X0).toFixed(1)}, ${(Z1 - Z0).toFixed(1)});
          float land = texture2D(uDepth, clamp(dUv, 0., 1.)).r * 14. - 12.; float inside = step(abs(dUv.x - .5), .5) * step(abs(dUv.y - .5), .5); land = mix(-12., land, inside);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .27, .27), smoothstep(-5., -.2, land));
          float fn = texture2D(uWave, vW.xz * .035 + uTime * .01).x + texture2D(uWave, vW.xz * .11 - uTime * .02).y * .6;
          float foam = smoothstep(.80, 1.02, fn + smoothstep(-1.5, .1, land + sin(uTime * .7 + vW.x * .05) * .25) * .55 - .28) * smoothstep(-2.2, -.4, land);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .70, .67), foam);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + smoothstep(100., 1600., length(vViewPosition)) * .16, .8, foam);')
        .replace('#include <normal_fragment_maps>', /* glsl */`
          vec2 w1 = texture2D(uWave, vW.xz * .023 + uTime * vec2(.011, .007)).xy + texture2D(uWave, vW.xz * .0071 - uTime * vec2(.004, .006)).xy + texture2D(uWave, vW.zx * .083 + uTime * vec2(-.02, .024)).xy - 1.5;
          normal = normalize(mat3(viewMatrix) * normalize(vec3(w1.x * .34, 1., w1.y * .34)));`); };
    const g = new THREE.PlaneGeometry(29000, 20000); g.rotateX(-PI / 2); g.translate(3740, 0, 0); addMesh(g, m); }
  return groundMat;
}
