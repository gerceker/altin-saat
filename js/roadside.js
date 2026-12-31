/* Bütün yolların yüzeyi, banketi, bordür, bariyer, başlangıç takı ve kontrol noktası bayrakları. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, abs, max, min, exp, clamp, lerp, smooth, fbm, mod } from './utils.js';
import { track, START_S, checkpoints } from './track.js';
import { net, roads, boulevard, viaducts, viaductRise, decks } from './network.js';
import { chunked, pieces } from './chunks.js';
import { scatter } from './scenery.js';
import { ribbon } from './ribbon.js';
import { buildSidewalks, curbed as kerbAt } from './sidewalks.js';
import { buildVerges } from './verge.js';
import { corners } from './corners.js';
import { walled } from './bridges.js';
import { solid } from './solids.js';
import { scene, addMesh, keepDry, reactive } from './scene.js';
import { obstacle } from './obstacles.js';
import { DETAIL_LAYER } from './reflections.js';
import { makeCanvas, asTexture, rnd, textCanvas, grain, weather } from './textures.js';
import { groundColor } from './terrain.js';
import { wetRoad, bindRoad } from './wetroad.js';

/** Şeritlerin üçgenlerini 340 m'lik bölgelere göre yeniden gruplar. */
function byCell(list) {
  const cells = new Map();
  for (const g of list) { const I = g.index.array, A = g.attributes, seen = new Map();
    for (let t = 0; t < I.length; t += 3) { const k = Math.floor(A.position.getX(I[t]) / 340) + ',' + Math.floor(A.position.getZ(I[t]) / 340); let c = cells.get(k); if (!c) cells.set(k, c = { data: Object.fromEntries(Object.keys(A).map(n => [n, []])), size: Object.fromEntries(Object.keys(A).map(n => [n, A[n].itemSize])), idx: [], n: 0 });
      let map = seen.get(k); if (!map) seen.set(k, map = new Map());
      for (let e = 0; e < 3; e++) { const v = I[t + e]; let w = map.get(v); if (w === undefined) { map.set(v, w = c.n++); for (const n in A) for (let q = 0; q < A[n].itemSize; q++) c.data[n].push(A[n].array[v * A[n].itemSize + q]); } c.idx.push(w); } } }
  return [...cells.values()].map(c => { const g = new THREE.BufferGeometry(); for (const n in c.data) g.setAttribute(n, new THREE.Float32BufferAttribute(c.data[n], c.size[n])); g.setIndex(c.idx); g.computeBoundingSphere(); return g; });
}

/** Asfalt kenarı cetvelle çizilmiş gibi durmaz. */
const edgeWobble = (i, sd) => (fbm(i * .37 + sd * 40, 3.1, 3) - .5) * .34;

/** Gölgelendiricide çizilen yol çizgileri: kenarları her uzaklıkta keskin. m: yol boyunca metre. */
const PAINT = /* glsl */`
  float bar(float x, float c, float h, float aa){ return smoothstep(h + aa, h - aa, abs(x - c)); }
  float dash(float m, float period, float len, float aa){ float f = abs(mod(m, period) - len * .5); f = min(f, period - f); return smoothstep(len * .5 + aa, len * .5 - aa, f); }
  /* Şehir: kavşakta yaya geçidi ve dur çizgisi, arada kesik orta çizgi */
  float cityPaint(float x, float m, float cr, float dir){ float ax = fwidth(x) * .7 + .004, am = fwidth(cr) * .7 + .004, a = abs(x);
    float zebra = bar(cr, 8.1, 1.25, am) * dash(x + 50.25, 1.0, .5, ax) * step(a, 4.62), stop = bar(cr, 10.35, .20, am) * step(.12, x * dir) * step(a, 4.7), mid = bar(x, 0., .06, ax) * smoothstep(11.3, 11.4, cr) * max(step(cr, 24.), dash(m, 6., 3., fwidth(m)));
    float side = bar(a, 4.72, .05, ax) * smoothstep(13., 13.1, cr); return max(max(zebra, stop), max(mid, side)); }
  /* Bulvar: refüj kenarında ve dışta kesintisiz, iki şerit arasında kesik çizgi; kavşakta geçit ve dur çizgisi */
  float blvdPaint(float x, float m, float cr, float dir, float wide){ float a = abs(x), ax = fwidth(x) * .7 + .004, am = fwidth(cr) * .7 + .004, k1 = step(.5, wide) * step(wide, 1.5), k2 = step(1.5, wide), inner = mix(1.2, 8.35, k1), outer = mix(11.35, 14.75, max(k1, k2));        /* wide: 1 ortada viyadük, 2 viyadüğe yaklaşım (yanda dört şerit) */
    float zebra = bar(cr, 8.1, 1.25, am) * dash(x + 50.25, 1.0, .5, ax) * step(inner + .1, a) * step(a, outer - .15), stop = bar(cr, 10.35, .22, am) * step(inner, x * dir) * step(a, outer - .15);
    float w0 = max(bar(a, 4.6, .065, ax), bar(a, 8.0, .065, ax)), lanes = mix(mix(w0, max(w0, bar(a, 11.4, .065, ax)), k2), bar(a, 11.55, .065, ax), k1), lines = max(max(bar(a, inner, .075, ax), bar(a, outer, .075, ax)), lanes * max(step(cr, 24.), dash(m, 9., 3., fwidth(m)))) * smoothstep(11.3, 11.4, cr);
    return max(max(zebra, stop), lines); }
  /* Otoyol: iki yanda kesintisiz çizgi, şerit arasında kesik; uçlarda tek şeride iner */
  float highPaint(float x, float m, float k, float mouth){ float a = abs(x), ax = fwidth(x) * .7 + .003, am = fwidth(m); float inn = bar(a, mix(1.2, .10, smoothstep(.3, 1., k)), .075, ax), outr = bar(a, mix(8.5, 4.75, k), .09, ax) * mix(1., dash(m, 3., 1.2, am), mouth), mid = bar(a, 4.85, .065, ax) * dash(m, 12., 4., am) * step(k, .02); return max(max(inn, outr), mid); }`;

/** @returns flagMats: kontrol noktası bayraklarının malzemeleri (sıradaki parlatılır), road: kuru/ıslak yüzey anahtarı */
export function buildRoadside({ roadTex, asphalt, gravel, waveNrm }, groundMat) {
  let road; const p = {}, KIND = { city: 1, highway: 2, dusty: 3 };
  /** Yol boyu şeridi 400–600 m'lik parçalara bölüp bölgelerine koyar. */
  const lay = (T, geo, cols, mat, { cast = false, far = 2600, rows = T.id > 3 ? 320 : 560, receive = true } = {}) => pieces(geo, cols, rows).map(g => { const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.name = 'yol'; return chunked(m, { far }); });
  /* Asfalt: köşe renkleri ideal çizgide lastik karartısı verir. aKind: yol biçemi (0 eski yol, 1 şehir, 2 otoyol, 3 tozlu dağ yolu) ve biçemin ek değeri (kavşağa yaklaşılan şerit ya da daralma) */
  /* Otoyolun sd yanında sokak ağzı var mı? (kenar çizgisi orada kesikli olur) */
  const mouth = (T, i, sd) => { if (!sd || !T.near[i]) return false; T.world(i, sd * ((T.walks?.[i] ? (sd > 0 ? T.offR : T.offL)[i] : T.paved[i]) + .8), 0, p); return net.inside(p.x, p.z, T, i) > 0; };
  /* Yuvarlatılan kavşak köşesinin asfaltı: köşe noktasından yaya kadar */
  const cornerFill = c => { const pts = [[c.P[0] - (c.u[0] + c.v[0]) * .03, c.P[1] - (c.u[1] + c.v[1]) * .03], ...c.arc], pos = [], uv = [], col = [], idx = [], n = pts.length;
    for (const [x, z] of pts) { pos.push(x, c.road.join(x, z, c.i) - .004, z); uv.push(.5 + ((x - c.P[0]) * -c.u[1] + (z - c.P[1]) * c.u[0]) / 13, (x * c.u[0] + z * c.u[1]) / 48); const v = .74 + .52 * fbm(x * .021, z * .021, 3); col.push(v, v, v); }
    for (let k = 1; k + 1 < n; k++) { const up = (pts[k][1] - pts[0][1]) * (pts[k + 1][0] - pts[0][0]) - (pts[k][0] - pts[0][0]) * (pts[k + 1][1] - pts[0][1]) > 0; idx.push(0, up ? k : k + 1, up ? k + 1 : k); }
    const g = new THREE.BufferGeometry(), set = (name, data, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size)), fill = v => Array.from({ length: n }, () => v).flat();
    set('position', pos, 3); set('uv', uv, 2); set('color', col, 3); set('aEdge', fill([3]), 1); set('aDeck', fill([0, 11]), 2); set('aKind', fill([1, 0]), 2); g.setIndex(idx); g.computeVertexNormals(); return g; };
  { const COLS = T => T.style === 'highway' ? 25 : T.style === 'city' ? 7 : 15, surface = (T, from = 0, to = T.closed ? T.N : T.N - 1, blvd = false) => { const C = COLS(T), kind = KIND[T.style] || 0, look = T.ramp ? 1 : kind, cr = T.ramp ? T.paintCross : T.cross, k = 26, /* look: yüzeyin boyanışı (inen rampa şehir sokağıdır), kind: kesiti */ ideal = Array.from(T.curv, (_, i) => { let s = 0; for (let d = -k; d <= k; d += 2) s += T.curv[T.at(i + d)]; return clamp(-s / (k + 1) * 330, -3.2, 3.2); });
      /* kaldırımlı yerde asfalt kenarı dalgalanmaz (bordürle arasında yarık kalmasın); ana yolda asfalt bordüre kadar gider */
      return ribbon(T, C, (i, j) => { const deck = T.span[i] === 1, curbed = kind === 1 || !!T.flat?.[i], e = deck || curbed ? 0 : j === 0 ? edgeWobble(i, -1) : j === C - 1 ? edgeWobble(i, 1) : 0, kerb = kind !== 1 && kerbAt(T, i), L = kerb ? -T.offL[i] : -T.paved[i] - T.padL[i], R = kerb ? T.offR[i] : T.paved[i] + T.padR[i], lat = lerp(L, R, j / (C - 1)) + e, u = lat / 13 + .5, t = i * T.ds + T.id * 900;   // doku metreye bağlı: şerit genişliği sabit kalır
        const city = blvd || look === 1, rubber = city || kind === 2 ? 0 : (T.id ? .20 : .34) * exp(-(((lat - ideal[i]) / 1.7) ** 2)) * (.5 + .5 * smooth(.002, .012, abs(T.curv[i]))), tone = city ? (T.world(i, lat, 0, p), fbm(p.x * .021, p.z * .021, 3)) : fbm(t * .021, lat * .12, 3), v = (1 - rubber) * (.74 + .52 * tone);   // şehirde ton dünyaya bağlı: kavşakta üst üste binen yollar ayrışmaz
        let edge = min(R - lat, lat - L) + abs(e), up = 0;
        if (T.near[i]) { T.world(i, lat, 0, p); const q = net.inside(p.x, p.z, T, i); edge = max(edge, q); if (T.id) { const f = net.inside(p.x, p.z, T, i, true); up = f > -99 ? -.012 - .05 * smooth(.4, 1.6, f) : 0; } }                                                       // kavşakta kenar çakılı yolun ortasına girmez; tali yol ana yolun altına iner
        const turn = city ? Math.sign(cr[T.at(i - 1)] - cr[T.at(i + 1)]) : 0, round = blvd && boulevard.rounds.some(r => abs(i * T.ds - r.s) < boulevard.R + 4), extra = blvd ? round ? 9 : viaducts.some(v => abs(i * T.ds - v.s) < v.half + 14) ? 12 + turn : viaducts.some(v => abs(i * T.ds - v.s) < v.half + 52) ? 20 + turn : 5 + turn : T.ramp ? turn - 5 : kind === 1 ? turn : kind === 2 ? -T.padL[i] / 5.2 : 0;
        const merged = T.merge?.[lat > 0 ? 1 : 0][i] && abs(lat) > T.paved[i] - 3;                                                                          // katlı kavşağın ayrılma ve katılma ağzı
        return [lat, up, u, undefined, [v, v, v], T.tunnel?.[i] ? 9 : deck || curbed || merged ? max(edge, 3) : edge, [deck ? 1 : merged || kind === 2 && mouth(T, i, Math.sign(lat)) ? .3 : 0, city ? cr[i] : T.deck[i]], [blvd ? 1 : T.wide?.[i] ? 2 : look, extra]]; }, { color: true, vTile: 48, from, to, extra: [['aEdge', 1], ['aDeck', 2], ['aKind', 2]] }); };                          // aEdge: asfalt kenarına uzaklık (m); aDeck: beton tabliye ve başından uzaklık
    asphalt.normal.repeat.set(8, 30); asphalt.rough.repeat.set(8, 30);
    const params = { map: roadTex, vertexColors: true, normalMap: asphalt.normal, normalScale: new THREE.Vector2(.55, .55), roughnessMap: asphalt.rough, roughness: 1 }, mat = weather(keepDry(new THREE.MeshStandardMaterial(params)), { amp: .26, freq: .45, rough: .08 }), base = mat.onBeforeCompile;
    mat.onBeforeCompile = s => { base(s); Object.assign(s.uniforms, { uAsph: { value: asphalt.map }, uGrav: { value: gravel.map }, uGravN: { value: gravel.normal } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge; attribute vec2 aDeck, aKind; varying float vEdge; varying vec2 vDeck, vKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vDeck = aDeck; vKind = aKind;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; varying vec2 vDeck, vKind; uniform sampler2D uAsph, uGrav, uGravN;\n' + PAINT)
        .replace('#include <map_fragment>', `float rLat = (vMapUv.x - .5) * 13., rA = abs(rLat); vec2 plainUv = vec2((abs(fract(rLat / 5.6) * 2. - 1.) * 2.7 + .35) / 13. + .5, vMapUv.y);                       // çizgisiz asfalt şeridi aynalanarak tekrarlanır
          float plainK = vKind.x > .5 && vKind.x < 2.5 ? 1. : smoothstep(5.0, 6.2, rA), paintK2 = 0.; vec4 plain = texture2D(map, plainUv), old = texture2D(map, vec2(clamp(vMapUv.x, .012, .988), vMapUv.y)); diffuseColor *= mix(old, plain, plainK);
          if (plainK > .99 && vKind.x > .5 && vKind.x < 2.5) paintK2 = vKind.x < 1.5 ? vKind.y > 18. ? blvdPaint(rLat, vMapUv.y * 48., vDeck.y, vKind.y - 20., 2.) : vKind.y > 10. ? blvdPaint(rLat, vMapUv.y * 48., vDeck.y, vKind.y - 12., 1.) : vKind.y > 7.5 && vKind.y < 10. ? 0. : vKind.y > 3.5 ? blvdPaint(rLat, vMapUv.y * 48., vDeck.y, vKind.y - 5., 0.) : vKind.y < -2.5 ? max(cityPaint(rLat, vMapUv.y * 48., vDeck.y, vKind.y + 5.), bar(rA, 4.05, .06, fwidth(rLat) * .7 + .004) * smoothstep(13., 13.1, vDeck.y)) : cityPaint(rLat, vMapUv.y * 48., vDeck.y, vKind.y) : highPaint(rLat, vMapUv.y * 48., vKind.y, step(.05, vDeck.x) * step(vDeck.x, .45));`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float lm = vKind.x > 1.5 && vKind.x < 2.5 ? abs(rA - 4.85) : rA, trk = exp(-pow((lm - .95) / .36, 2.)) + exp(-pow((lm - 2.6) / .36, 2.));                                      // cilalanmış teker yolları
          if (vKind.x > .5 && vKind.x < 1.5) { float soft = dot(texture2D(map, plainUv, 5.).rgb, vec3(.333)), sharp = dot(plain.rgb, vec3(.333)), crackK = smoothstep(.004, .012, soft - sharp) * (1. - paintK2); diffuseColor.rgb *= mix(1., min(4., soft / max(.004, sharp)), crackK * .85); }        // şehirde çatlaklar silik
          vec3 am = texture2D(uAsph, vMapUv * vec2(8., 30.)).rgb; diffuseColor.rgb *= am * 2.; roughnessFactor = clamp(roughnessFactor + .05 - trk * .10, .4, 1.);
          if (vKind.x > .5) { vec3 kn = texture2D(uDetail, vWear.xz * .017).rgb, kn2 = texture2D(uDetail, vWear.xz * .23).rgb; if (vKind.x < 1.5) { diffuseColor.rgb *= vec3(.66, .67, .70) * (.86 + kn.r * .3) * (1. - .10 * min(1., trk)); roughnessFactor = clamp(roughnessFactor - .10 * min(1., trk) - .05 * smoothstep(.52, .70, kn.g), .46, 1.); } else if (vKind.x < 2.5) diffuseColor.rgb *= vec3(.98, .97, .95) * (.93 + kn.r * .14); else { float d3 = smoothstep(.38, .72, kn.r * .7 + kn2.r * .4 + smoothstep(1.6, 4.6, rA) * .16 - trk * .10), patchK = smoothstep(.60, .63, kn2.g * .35 + kn.g * .65); diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., .58, patchK), vec3(.165, .138, .102) * (.55 + kn2.r * .8), d3 * .55); roughnessFactor = min(1., roughnessFactor + d3 * .2); }
            float wearK = smoothstep(.26, vKind.x < 1.5 ? .52 : .36, kn2.r * .7 + kn2.b * .25 + kn.g * .25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .515, .49), paintK2 * wearK * .92); roughnessFactor = mix(roughnessFactor, .72, paintK2 * wearK * .7); }
          vec2 gq = vWear.xz / ${gravel.tile.toFixed(2)}; vec3 gc = texture2D(uGrav, gq).rgb; vec3 en = texture2D(uDetail, vWear.xz * .11).rgb; float en2 = texture2D(uDetail, vWear.xz * .53).g;
          float ed = vEdge + (en.r - .5) * 1.5 + (en2 - .5) * .7, dust = smoothstep(1.9, -.1, ed), gk = max(smoothstep(.50, .12, ed - (gc.g - .12) * 1.9), smoothstep(.20, .30, gc.g) * smoothstep(1.5, .3, ed) * .9);          // tozlu geçiş, sonra tek tek taşlar, en dışta tam çakıl
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.120, .106, .086) * (.6 + en2 * .8), dust * .42); diffuseColor.rgb = mix(diffuseColor.rgb, gc * .88, gk); roughnessFactor = mix(roughnessFactor, .97, max(gk, dust * .7));
          float dk = smoothstep(.5, .9, vDeck.x); if (dk > 0.) { float jm = abs(fract(vDeck.y / 12. + .5) - .5) * 12., aa = fwidth(vDeck.y), groove = sin(vDeck.y * 157.) * smoothstep(.022, .006, aa);                                  // köprü: süpürülmüş beton plaklar, aralarında ince derz
            float tone = .82 + .36 * fract(sin(floor(vDeck.y / 12. + .5) * 12.9) * 43758.5); vec3 cc = vec3(.215, .208, .192) * tone * (.55 + am * .9) * (1. + groove * .10) * (.74 + en.r * .5); float paintK = smoothstep(.27, .40, dot(diffuseColor.rgb, vec3(.333)));
            cc *= 1. - .16 * smoothstep(.016 + aa, .006, jm) * smoothstep(.45, .06, aa); diffuseColor.rgb = mix(diffuseColor.rgb, mix(cc, vec3(.50, .49, .45), paintK), dk); roughnessFactor = mix(roughnessFactor, .90 - trk * .12, dk); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 cn = texture2D(uGravN, gq).xy * 2. - 1.; normal = normalize(mix(normal, nonPerturbedNormal + mat3(viewMatrix) * vec3(cn.x, 0., cn.y), gk)); }`); };
    mat.customProgramCacheKey = () => 'road';
    /* Şehir sokakları bölge başına tek ağda toplanır */
    const parts = T => T === boulevard.road ? [[0, boulevard.i0], [boulevard.i0, boulevard.i1, true], [boulevard.i1, T.N - 1]] : [[]];      // bulvar kendi çizgileriyle ayrı dilim
    const meshes = roads.filter(T => T.style !== 'city').flatMap(T => parts(T).flatMap(([a, b, wide]) => lay(T, surface(T, a, b, wide), COLS(T), mat)));
    for (const g of byCell([...roads.filter(T => T.style === 'city' && !T.village).map(T => surface(T)), ...corners.map(cornerFill)])) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'yol'; meshes.push(chunked(m, { far: 2600 })); }
    /* Viyadük tabliyesi de aynı asfalttır: yağmurda aynı ıslaklık ve yansıma. Çizgileri viaduct.js çizer. */
    for (const v of viaducts) { const T = boulevard.road, from = Math.ceil((v.s - v.half) / T.ds), to = Math.floor((v.s + v.half) / T.ds);
      meshes.push(...lay(T, ribbon(T, 9, (i, j) => { const lat = lerp(-v.width + .2, v.width - .2, j / 8), t = i * T.ds, c = .74 + .52 * fbm(t * .021, lat * .12, 3); return [lat, viaductRise(v, t) + .025, lat / 13 + .5, undefined, [c, c, c], 3, [0, 99], [1, 9]]; }, { color: true, vTile: 48, from, to, extra: [['aEdge', 1], ['aDeck', 2], ['aKind', 2]] }), 9, mat, { cast: true })); }
    const kol = []; for (const D of decks) kol.push(...lay(D, ribbon(D, 7, (i, j) => { const r = D.reach[i], w = D.hw - .2, lat = lerp(D.side > 0 ? -w : -r, D.side > 0 ? r : w, j / 6), c = .74 + .52 * fbm(i * D.ds * .021, lat * .12, 3); return [lat, .02, lat / 13 + .5, undefined, [c, c, c], 3, [0, 99], [1, 9]]; }, { color: true, vTile: 48, extra: [['aEdge', 1], ['aDeck', 2], ['aKind', 2]] }), 7, mat, { cast: true })); meshes.push(...kol);   /* katlı kavşağın kolları */
    road = bindRoad(meshes, mat, keepDry(wetRoad(params, mat.onBeforeCompile, waveNrm)));
    /* kol asfaltı otoyolla aynı kottadır: titreşmeden üstte kalsın diye yalnız derinlikte öne alınır */
    for (const m of kol) { const on = m.onBeforeRender; m.onBeforeRender = (...a) => { on(...a); Object.assign(a[4], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); }; m.onAfterRender = (...a) => { a[4].polygonOffset = false; }; } }
  buildSidewalks();
  /* Banketler */
  { const c = new THREE.Color(), prof = [-.02, -.02, -.03, 0, 0, -.5, -3.5], out = [0, .7, 3, 9];   // asfalt altı, çakıl, toprak, bariyer dibi, dış şev
    for (const T of roads) if (T.style !== 'city') for (const sd of [-1, 1]) lay(T, ribbon(T, 7, (i, j) => { const n = sd > 0 ? j : 6 - j, off = sd > 0 ? T.offR[i] : T.offL[i], pad = (sd > 0 ? T.padR : T.padL)[i], pv = T.paved[i] + pad;
      const lat = n === 0 ? pv - .3 : n === 1 ? max(pv + .5, T.hw + pad - .25) : n === 2 ? min(T.hw + pad + 1.1, off - .1) : off + out[n - 3]; T.world(i, lat * sd, 0, p); let up = prof[n], side = 0;
      if (T.near[i]) { const q = net.inside(p.x, p.z, T, i); up -= .4 * smooth(.15, .7, q) + .012 * min(T.id, 4) * smooth(-6, -2, q); side = smooth(-3.6, -1, q); }                                                                                       // öbür yolun asfaltı altında kalır
      groundColor(c, max(T.py[i], 5), .1, p.x, p.z, lerp(n === 0 ? .1 : n === 1 ? .35 : n === 2 ? 1 : 9, .35, side)); return [lat * sd, up, 0, 'xz', [c.r, c.g, c.b], max([1, 1, .60, .30, .12, 0, 0][n], side)]; }, { mask: i => !(T.flat?.[i] && T.flat[T.at(i + 1)]) && !(T.tunnel?.[i] && T.tunnel[T.at(i + 1)]) && (T.span[i] !== 1 || T.span[T.at(i + 1)] !== 1) && !(sd > 0 && T.dock?.[i] > .9), color: true, extra: [['aGravel', 1]] }), 7, groundMat, { far: 1500 }); }
  buildVerges(groundMat);                                               // yerleşimde asfaltın ve kaldırımın kenarı araziye buradan bağlanır
  /* Bordürler */
  { const tex = asTexture(makeCanvas(64, 256, (g, w, h) => { g.fillStyle = '#b3afa4'; g.fillRect(0, 0, w, h); g.fillStyle = '#6f413b'; g.fillRect(0, 0, w, h / 2); g.globalAlpha = .16; for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .7 ? '#15161a' : '#a09a8c'; g.fillRect(rnd() * w, rnd() * h, rnd() * 11, 1 + rnd() * 2); } g.globalAlpha = 1; grain(g, w, h, 46); }));
    const mat = weather(new THREE.MeshStandardMaterial({ map: tex, roughness: .85 }), { amp: .35, freq: .6 }), P = [[-.02, .004], [.12, .035], [.75, .06], [.95, -.05]];
    for (const sd of [-1, 1]) addMesh(ribbon(track, 4, (i, j) => { const n = sd > 0 ? j : 3 - j; return [sd * (track.hw + P[n][0]), P[n][1], j / 3]; }, { mask: i => { if (!track.kerb[i]) return false; track.world(i, sd * (track.hw + .5), 0, p); return !net.taken(p.x, p.z, track, i, 1); }, vTile: 3 }), mat); }
  /* Çelik bariyer: W kesitli ray + dikmeler */
  { const P = [[.045, .46], [-.03, .495], [-.03, .54], [.04, .605], [-.03, .67], [-.03, .715], [.045, .75]], steel = weather(new THREE.MeshStandardMaterial({ color: 0x8b8e90, metalness: .72, roughness: .60, side: THREE.DoubleSide }), { amp: .30, freq: .5, rough: .22 });   // galvaniz, donuk
    const posts = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), e = new THREE.Euler(), qn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ends = new Map();
    for (const T of roads) for (const sd of [-1, 1]) { const off = sd > 0 ? T.offR : T.offL, open = i => { if (!T.rail[sd > 0 ? 1 : 0][i] || walled(T, i, sd)) return false; if (!T.near[i]) return true; T.world(i, sd * off[i], 0, p); return !net.taken(p.x, p.z, T, i, .05); }, free = Array.from({ length: T.N }, (_, i) => open(i));   // kavşak ağzı, köprü ve seyir duvarında ray yok
      if (T.style !== 'city') lay(T, ribbon(T, 7, (i, j) => [sd * (off[i] + P[j][0]), P[j][1], 0], { mask: i => free[i] && free[T.at(i + 1)] }), 7, steel, { cast: true, far: 900 });
      for (let i = 0; i + 1 < T.N; i += 2) if (free[i]) { T.world(i, sd * (off[i] + .12), .28, v); posts.push({ x: v.x, y: v.y, z: v.z, r: T.yaw[i], s: 1 }); }
      for (let i = 1; i < T.N - 1; i++) if (free[i] !== free[i + 1]) { const n = free[i] ? i : i + 1; T.world(n, sd * (off[n] + .02), .60, v); const cell = Math.floor(v.x / 700) + ',' + Math.floor(v.z / 700); (ends.get(cell) || ends.set(cell, []).get(cell)).push(new THREE.BoxGeometry(.16, .36, .34).applyMatrix4(m.compose(v, qn.setFromEuler(e.set(0, T.yaw[n], 0)), one))); } }                          // ray uçlarındaki başlık
    for (const l of ends.values()) { const o = new THREE.Mesh(mergeGeometries(l), steel); o.castShadow = o.receiveShadow = true; chunked(o, { far: 500 }); }
    scatter(new THREE.BoxGeometry(.06, 1.0, .11), steel, posts, { cell: 320, far: 360, layer: DETAIL_LAYER, name: 'bariyer' }); }
  /* Otoyolun beton orta ayırıcısı: New Jersey kesiti, üstünde yansıtıcılar */
  { const conc = weather(new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: .92 }), { amp: .34, freq: .4 }), P = [[-.42, -.1], [-.42, .08], [-.24, .33], [-.12, .92], [-.09, .95], [.09, .95], [.12, .92], [.24, .33], [.42, .08], [.42, -.1]], hard = P.slice(1).flatMap((b, k) => [P[k], b]);                    // her yüz kendi köşeleriyle: kenarlar keskin kalır
    for (const T of roads) { if (!T.median.some(Boolean)) continue; const on = i => T.median[i] && T.median[T.at(i + 1)] && !(T.tunnel?.[i] && T.tunnel[T.at(i + 1)]); /* tüneldeki ayırıcıyı tunnel.js kurar */ lay(T, ribbon(T, hard.length, (i, j) => [...hard[j], 0], { mask: on }), hard.length, conc, { cast: true, far: 1400 });
      const caps = [], studs = []; for (let i = 0; i < T.N; i++) { if (T.median[i] !== T.median[T.at(i + 1)]) { const n = T.median[i] ? i : i + 1, dir = T.median[i] ? 1 : -1; T.world(n, 0, 0, p); caps.push({ x: p.x, y: p.y, z: p.z, r: T.yaw[n] + (dir > 0 ? 0 : PI), s: 1 }); obstacle(p.x + T.tx[n] * .5 * dir, p.z + T.tz[n] * .5 * dir, .46, .75, T.yaw[n], p.y, 1); }
        if (T.median[i] && i % 6 === 0) { T.world(i, 0, .98, p); studs.push({ x: p.x, y: p.y, z: p.z, r: T.yaw[i], s: 1 }); } }
      const nose = asTexture(makeCanvas(128, 128, (g, w, h) => { g.fillStyle = '#d8a01c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#17181a'; g.lineWidth = 22; for (let x = -128; x < 256; x += 46) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 128, 0); g.stroke(); } grain(g, w, h, 30); })); scatter(new THREE.CylinderGeometry(.42, .48, .95, 20).translate(0, .47, -.42), weather(new THREE.MeshStandardMaterial({ map: nose, roughness: .6 }), { amp: .25 }), caps, { far: 600 });
      const eye = new THREE.MeshStandardMaterial({ color: 0xd09a30, emissive: 0xd08a20, emissiveIntensity: .2, roughness: .2 }); reactive.reflectors.push([eye, .2]); scatter(new THREE.BoxGeometry(.09, .10, .03), eye, studs, { cast: false, cell: 240, far: 300, layer: DETAIL_LAYER }); } }

  /* --- Başlangıç takı, çizgisi ve kontrol noktası bayrakları --- */
  const flagMats = [], busy = [];
  { const i = track.idx(START_S), grp = new THREE.Group(), dark = weather(new THREE.MeshStandardMaterial({ color: 0x34373b, roughness: .62, metalness: .5 }), { amp: .28 }), concrete = weather(new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: .95 }), { amp: .35, freq: .7 }), W = track.offR[i] + .6;
    const box = (w, h, d, x, y, z, m = dark) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; grp.add(b); return b; };
    for (const s of [-1, 1]) { solid(track.px[i] - track.tz[i] * W * s, track.pz[i] + track.tx[i] * W * s, .75); box(.35, 6.4, .35, s * W, 3.2, -.5); box(.35, 6.4, .35, s * W, 3.2, .5); box(1, .5, 1.8, s * W, .25, 0, concrete); }
    const ban = new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(2048, 160, '#c9c6bb', '#2b3340', 'ALTIN SAAT  ·  GÖLCÜK', '700 112px "Saira Semi Condensed", "Arial Narrow", Arial')), roughness: .7 });
    box(2 * W + .35, 1.6, 1.1, 0, 5.8, 0, [dark, dark, dark, dark, ban, ban]);
    grp.position.set(track.px[i], track.py[i], track.pz[i]); grp.rotation.y = track.yaw[i]; scene.add(grp);
    const chk = asTexture(makeCanvas(416, 64, g => { for (let x = 0; x < 13; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#aeaba0' : '#2c2d30'; g.fillRect(x * 32, y * 32, 32, 32); } grain(g, 416, 64, 60); }));
    const line = addMesh(new THREE.PlaneGeometry(2 * track.paved[i] - 2.4, 1.2).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: chk, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    line.position.set(track.px[i], track.py[i] + .015, track.pz[i]); line.rotation.y = track.yaw[i];
    const flag = new THREE.Shape(); flag.moveTo(0, .5); flag.lineTo(0, 4.4); flag.quadraticCurveTo(.75, 4.3, .85, 3.3); flag.lineTo(.72, .8); flag.closePath(); const fg = new THREE.ShapeGeometry(flag), pole = new THREE.CylinderGeometry(.03, .04, 4.6, 6);
    const cloth = asTexture(makeCanvas(128, 512, (g, w, h) => { g.fillStyle = '#b4afa2'; g.fillRect(0, 0, w, h); g.fillStyle = '#39434a'; g.fillRect(0, h * .62, w, h * .38); g.fillStyle = '#7c5a41'; g.fillRect(0, h * .59, w, h * .03);
      g.fillStyle = '#39434a'; for (const y of [.36, .43, .50]) g.fillRect(0, h * y, w, h * .022);                      // iki yüzü de görünür: yazı yerine simetrik bant
      for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${.02 + rnd() * .05})`; g.fillRect(rnd() * w, 0, 2 + rnd() * 9, h); } grain(g, w, h, 34); }));
    { const a = fg.attributes.position, u = fg.attributes.uv; for (let k = 0; k < a.count; k++) u.setXY(k, a.getX(k) / .86, (a.getY(k) - .5) / 3.9); }   // bayrak kumaşı
    /* Bayrak başka bir yolun ağzına denk gelirse en yakın boş yere kayar (iki yan birlikte) */
    const fq = {}, fp = new THREE.Vector3(), flagLat = (k, sd) => sd * ((sd > 0 ? track.offR : track.offL)[k] + .5);
    const clearFlag = (k, sd) => { track.world(k, flagLat(k, sd), 0, fp); return !roads.some(o => { if (o.gap(fp.x, fp.z) > 20) return false; o.query(fp.x, fp.z, -1, fq); return !fq.over && abs(fq.lat) < o.paved[fq.i] + (fq.lat > 0 ? o.padR : o.padL)[fq.i] + 1.2; }); };
    const flagSample = s => { for (let d = 0; d <= 60; d += 3) for (const at of d ? [s - d, s + d] : [s]) { const k = track.idx(mod(at, track.length)); if (clearFlag(k, 1) && clearFlag(k, -1)) return k; } return -1; };
    checkpoints.forEach((s, n) => { const k = flagSample(s), mat = new THREE.MeshStandardMaterial({ map: cloth, emissive: 0xc98f52, emissiveIntensity: 0, side: THREE.DoubleSide, roughness: .8 }); flagMats.push(mat);
      if (n && k >= 0) for (const sd of [-1, 1]) { busy.push({ T: track, i: k, sd }); const g = new THREE.Group(), a = new THREE.Mesh(fg, mat), b = new THREE.Mesh(pole, dark); b.position.y = 2.2; a.castShadow = true; g.add(a, b); track.world(k, flagLat(k, sd), 0, g.position); g.rotation.y = track.yaw[k] + (sd > 0 ? 0 : PI); scene.add(g); } }); }
  return { flagMats, road, busy };
}
