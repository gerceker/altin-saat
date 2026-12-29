/* Sokak lambaları: direk, konsol, armatür ve ayrı cam; hepsi örneklidir. Kameraya en yakın birkaç lamba gerçek spot ışık alır,
   uzaktakilerin yere vuran ışığı aynı formülle çizilen ucuz bir lekedir; ikisi mesafeyle birbirine karışır. Gölge düşürmezler. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, abs, hypot, lerp, max, min, mod, rng, smooth } from './utils.js';
import { track, START_S, checkpoints } from './track.js';
import { net, roads, viewpoints, bays, nearDeck as nearRamp } from './network.js';
import { cornerDepth } from './corners.js';
import { FLATS, SCALE, WX, WZ, TOWNS as PLAN } from './plan.js';
import { nearDeck } from './bridges.js';
import { scene, ATMO, keepDry } from './scene.js';
import { obstacle } from './obstacles.js';
import { mouths } from './network.js';
import { visibleGround } from './terrain.js';
import { inTown } from './land.js';
import { scatter } from './scenery.js';
import { weather } from './textures.js';
import { solid } from './solids.js';
import { DETAIL_LAYER } from './reflections.js';

/** Direğin orta çizgiden uzaklığı: şehirde kaldırım kenarında, yolda bariyerin arkasında. */
const poleAt = (T, i, sd) => T.style === 'city' ? T.hw + .75 : (sd > 0 ? T.offR : T.offL)[i] + .78, WHITE = new THREE.Color(1, .93, .82);
/** Yerleşim elipsleri: ana yollar buralarda aydınlatılır. */
const TOWNS = FLATS.map(([px, py, rx, ry]) => [WX(px), WZ(py), rx * SCALE, ry * SCALE]);
export const REAL = 5;                                         // gerçek ışık sayısı sabittir
const STEP = 36, POWER = 400, RANGE = 34, HEAD = { x: -2.82, y: 8.78 };
/** Islak yol ve yağmur damlalarının okuduğu en yakın 12 lamba: xyz konum, w güç. */
export const NEAR = 12, lampU = { uLampP: { value: new Float32Array(NEAR * 4) }, uLampW: { value: new Float32Array(NEAR) }, uLampC: { value: new THREE.Color(1, .66, .34) } };
const CONE = /* glsl */`float lampCone(vec3 toP){ float d = length(toP); return smoothstep(.26, .92, -toP.y / d) / (d * d + 1.); }`;

/** @param busy [{ T, i, sd }] yol kenarında dolu yerler (levha, bayrak); @param extra direksiz lambalar (kanopi, küre lamba): { x, y, z, power, white, reach, floor(x, z): zemin yüksekliği } */
export function buildStreetLights(busy, extra = []) {
  const r = rng(58), list = [], q = {}, taken = [...busy, ...checkpoints.flatMap(s => [1, -1].map(sd => ({ T: track, i: track.idx(s), sd })))], put = (T, s, sd) => { let at = s, ok = false;
    for (const d of [0, 6, -6, 10, -10]) { at = s + d; const i = T.idx(at), p = T.world(i, sd * poleAt(T, i, sd), 0, {}); if (at < 4 || at > T.length - 4 || nearRamp(p.x, p.z, .8) /* katlı kavşağın altında ve üstünde direk yok */ || T.boulevard?.[i] /* bulvarın direkleri refüjdedir */ || T.cross && T.cross[i] < 13 || cornerDepth(p.x, p.z) > -.4 && cornerDepth(p.x, p.z) < 1e3 || !T.closed && T.style !== 'city' && (sd > 0 ? T.padR : T.padL)[i] > 5 && !T.rail[sd > 0 ? 1 : 0][i]) continue; if ((T !== track || abs(at - START_S) > 9) && !(T.style === 'city' && net.taken(p.x, p.z, T, i, -2.4)) && !(T.style !== 'city' && T.near[i] && net.taken(p.x, p.z, T, i, 1.2)) && !nearDeck(T, i, 1) && !(abs(T.query(p.x, p.z, -1, q).lat) < T.hw && !q.over) /* yol kendi üstüne kıvrılıyorsa direk öbür kolun asfaltında kalmasın */ && !taken.some(b => b.T === T && b.sd === sd && min(mod(b.i - i, T.N), mod(i - b.i, T.N)) * T.ds < 4.5)) { ok = true; break; } }
    if (!ok) return;
    const i = T.idx(at), off = (sd > 0 ? T.offR : T.offL)[i], pad = (sd > 0 ? T.padR : T.padL)[i], p = T.world(i, sd * poleAt(T, i, sd), 0, {}); T.query(p.x, p.z, i, q); const y = T.curb ? q.y + T.curb : max(visibleGround(p.x, p.z, q), q.y - .4), a = T.yaw[i] + (sd > 0 ? 0 : PI);
    const lens = new THREE.Vector3(p.x + Math.cos(a) * HEAD.x, y + HEAD.y, p.z - Math.sin(a) * HEAD.x), aim = T.world(i, sd * max(off - 7.6 - pad * .4, 0), 0, {}); list.push({ x: p.x, y, z: p.z, r: a, s: 1, T, i, sd, lens, aim: new THREE.Vector3(aim.x, aim.y, aim.z), t: r() * .62 }); };
  /* Bölünmüş yollar: yerleşim içinden geçen parçalar ve kavşak ağızları; adalar arası uzun yol karanlıktır */
  const lit = (T, s) => { const i = T.idx(s), x = T.px[i], z = T.pz[i]; return TOWNS.some(([cx, cz, ax, az]) => hypot((x - cx) / ax, (z - cz) / az) < 1) || mouths.some(m => m.host === T && abs(m.i * T.ds - s) < 130); };
  for (const T of roads) if (T.style === 'highway') for (let s = 14, n = 0; s < T.length - STEP * .6; s += STEP, n++) if (lit(T, s)) put(T, s, n & 1 ? -1 : 1);
  /* Tali yollar: kıyı ve vadi boyunca seyrek dizi, dağda yalnızca kavşak ağızları; her seyir cebinde bir çift */
  for (const T of roads) { if (T === track || T.style === 'highway') continue; if (T.style === 'city') { for (let s = 21, n = T.id; s < T.length - 10; s += T.lampEvery, n++) put(T, s, n & 1 ? -1 : 1); continue; } for (const [s, sd] of [[34, 1], [70, -1], [T.length - 34, 1], [T.length - 70, -1]]) put(T, s, sd); if (T.lampEvery) for (let s = 70 + T.lampEvery, n = 0; s < T.length - 90; s += T.lampEvery, n++) put(T, s, n & 1 ? -1 : 1); for (const [a, b] of T.lit || []) for (let s = a, n = 0; s < b; s += 40, n++) put(T, s, n & 1 ? -1 : 1); }
  /* Şehir içinden geçen tali yollar da aydınlatılır */
  for (const T of roads) if (T !== track && !T.style) for (let s = 30, n = 0; s < T.length - 30; s += 42, n++) if (inTown(T.px[T.idx(s)], T.pz[T.idx(s)])) put(T, s, n & 1 ? -1 : 1);
  for (const v of viewpoints) for (const d of [-1, 1]) { const s = v.s + d * (v.len / 2 - 3); if (!list.some(l => l.T === v.road && l.sd === v.side && abs(l.i * l.T.ds - s) < 12)) put(v.road, s, v.side); }

  /* Yenişehir'de direkler moderndir: ince gövde, düz LED, nötr beyaz */
  for (const l of list) if (PLAN[inTown(l.x, l.z) - 1]?.kind === 'yenisehir') l.white = 1;
  for (const l of list) if (l.T?.style === 'city') obstacle(l.x, l.z, .13, .13, 0, l.y, 8); else solid(l.x, l.z, .22);
  const poles = list.slice(); for (const e of extra) list.push({ ...e, r: e.r || 0, s: 1, sd: 1, bare: true, t: r() * .3, lens: new THREE.Vector3(e.x, e.y, e.z), aim: new THREE.Vector3(e.x, e.y - 3, e.z) });
  /* --- Geometri: dişi flanş, kapaklı alt gövde, incelen direk, kavisli konsol, armatür --- */
  const steel = weather(new THREE.MeshStandardMaterial({ color: 0x5f6669, metalness: .55, roughness: .52 }), { amp: .30, freq: .8, rough: .15 });
  { const arm = new THREE.CatmullRomCurve3([[0, 7.1, 0], [0, 7.9, 0], [-.22, 8.5, 0], [-.95, 8.80, 0], [-2.45, 8.90, 0]].map(p => new THREE.Vector3(...p)));
    const head = new THREE.BoxGeometry(.82, .15, .31, 8, 3, 4), p = head.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getX(k) / .41, w = p.getZ(k) / .155, top = p.getY(k) > 0, n = 1 - .34 * smooth(.1, 1, u) - .12 * smooth(-.6, -1, u); p.setZ(k, p.getZ(k) * n); p.setY(k, top ? p.getY(k) * (1 - .55 * u * u) * (1 - .45 * w * w) : p.getY(k) * .5); } head.computeVertexNormals();
    const rim = new THREE.BoxGeometry(.56, .035, .235), parts = [new THREE.BoxGeometry(.40, .04, .40).translate(0, .10, 0), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => new THREE.CylinderGeometry(.016, .016, .07, 6).translate(a * .15, .14, b * .15)),
      new THREE.CylinderGeometry(.098, .105, 1.15, 12).translate(0, .68, 0), new THREE.CylinderGeometry(.074, .100, .10, 12).translate(0, 1.30, 0), new THREE.BoxGeometry(.012, .42, .11).translate(-.104, .72, 0), new THREE.CylinderGeometry(.046, .074, 5.9, 12).translate(0, 4.25, 0), new THREE.CylinderGeometry(.056, .056, .07, 12).translate(0, 7.12, 0),
      new THREE.TubeGeometry(arm, 18, .036, 8), new THREE.CylinderGeometry(.016, .016, 1.12, 6).rotateZ(.86).translate(-.44, 8.02, 0), head.translate(HEAD.x + .02, HEAD.y + .115, 0), rim.translate(HEAD.x - .01, HEAD.y + .052, 0), new THREE.CylinderGeometry(.045, .05, .07, 8).translate(HEAD.x + .18, HEAD.y + .20, 0)];
    scatter(mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)), steel, poles.filter(l => !l.white), { cell: 420, far: 900 });
    const slim = [new THREE.CylinderGeometry(.19, .19, .035, 12).translate(0, .335, 0), ...[0, 1, 2, 3].map(k => new THREE.CylinderGeometry(.018, .018, .06, 6).translate(Math.cos(k * 1.5708 + .785) * .145, .375, Math.sin(k * 1.5708 + .785) * .145)), new THREE.CylinderGeometry(.115, .125, .2, 12).translate(0, .45, 0), new THREE.CylinderGeometry(.06, .11, 8.9, 12).translate(0, 4.45, 0), new THREE.BoxGeometry(2.6, .09, .09).translate(-1.3, 8.9, 0), new THREE.BoxGeometry(.9, .09, .34).translate(HEAD.x, HEAD.y + .075, 0)];
    scatter(mergeGeometries(slim.map(g => g.toNonIndexed())), weather(new THREE.MeshStandardMaterial({ color: 0x39404a, metalness: .7, roughness: .38 }), { amp: .14 }), poles.filter(l => l.white), { cell: 420, far: 900 });
    /* direkler düz beton kaideye oturur */
    const conc = weather(new THREE.MeshStandardMaterial({ color: 0x9c988f, roughness: .92 }), { amp: .3, freq: .9 });
    scatter(new THREE.CylinderGeometry(.25, .28, .34, 16).translate(0, .15, 0), conc, poles.filter(l => l.white), { cell: 420, far: 260 });
    scatter(new THREE.CylinderGeometry(.30, .34, .34, 16).translate(0, -.09, 0), conc, poles.filter(l => !l.white), { cell: 420, far: 260 }); }

  /* Cam: her lamba kendi eşiğinde yanar, ısınırken turuncudan sarıya döner */
  { const lens = new THREE.BoxGeometry(.48, .05, .20, 6, 1, 3), p = lens.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) p.setY(k, -.018 - .035 * (1 - (p.getX(k) / .24) ** 2) * (1 - (p.getZ(k) / .1) ** 2)); lens.computeVertexNormals();
    const mat = keepDry(new THREE.MeshStandardMaterial({ color: 0xb9b6aa, roughness: .22 })); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT, aW; varying float vT, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vW = aW;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT, vW;').replace('#include <emissivemap_fragment>', 'float on = smoothstep(vT, vT + .38, aLamp); totalEmissiveRadiance = mix(vec3(1., .30, .06), mix(vec3(1., .72, .42), vec3(1., .94, .86), vW), on) * (.015 + on * on * 21.);'); };
    const im = new THREE.InstancedMesh(lens, mat, poles.length), m = new THREE.Matrix4(); lens.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(poles.map(l => l.t)), 1)); lens.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(poles.map(l => l.white || 0)), 1)); poles.forEach((l, k) => im.setMatrixAt(k, m.makeRotationY(l.r).setPosition(l.lens))); im.frustumCulled = false; scene.add(im); }

  /* --- Hale: kuru gecede küçük, yağmurda geniş ve puslu --- */
  const uH = { value: 900 }, halo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => l.lens.toArray()), 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(list.map(l => l.t), 1)); g.setAttribute('aW', new THREE.Float32BufferAttribute(list.map(l => l.white || 0), 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH, uAtmo: { value: ATMO }, uC: lampU.uLampC, uFog: { value: .0007 } },
      vertexShader: `attribute float aT, aW; uniform vec4 uAtmo[13]; uniform float uH, uFog; varying float vA; varying float vCore, vW;
        void main(){ vW = aW; vec4 p = modelViewMatrix * vec4(position, 1.); float d = length(p.xyz), on = smoothstep(aT, aT + .38, uAtmo[2].w), rain = uAtmo[0].w; p.xyz *= 1. - min(.6 / d, .5);
          float size = mix(2.2, 4.6, rain) * (1. + min(d, 240.) * .006); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * uH * projectionMatrix[1][1] * .5 / max(-p.z, .1), 3., 700.);
          vA = on * on * mix(.34, .42, rain) * exp(-d * uFog * 1.1) * smoothstep(1., 6., d) * (1. - aW * .55); vCore = mix(26., 13., rain); }`,
      fragmentShader: `uniform vec3 uC; varying float vA, vCore, vW; void main(){ float r = length(gl_PointCoord - .5) * 2.; float f = exp(-r * r * vCore * 2.4) * 1.5 + exp(-r * 7.) * .42 + exp(-r * 3.) * .05; f *= smoothstep(1., .3, r); if (f * vA < .0015) discard; gl_FragColor = vec4(mix(uC, vec3(1., .93, .82), vW) * f * vA, 1.); }` })); m.frustumCulled = false; m.renderOrder = 6; m.layers.set(DETAIL_LAYER); scene.add(m); return m; })();

  /* --- Uzak lambaların yere vuran ışığı: yol yüzeyini izleyen şeritler, spot ışıkla aynı düşüş --- */
  const uFocus = { value: new THREE.Vector4(0, 0, 0, 100) }, pools = (() => { const pos = [], lamp = [], t = [], pw = [], idx = [], p = {}, C = 9, R = 7, CITY_LAT = [-8.15, -5.12, -5.0, -2.4, 0, 2.4, 5.0, 5.12, 8.15];
    for (const l of list) { const b = pos.length / 3; if (l.bare) { const W = l.reach || 7, n = 5; for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const x = l.x + (c / (n - 1) - .5) * 2 * W, z = l.z + (a / (n - 1) - .5) * 2 * W; pos.push(x, l.floor(x, z) + .025, z); lamp.push(...l.lens.toArray()); t.push(l.t); pw.push(l.power || 1, l.white || 0); const k = b + a * n + c; if (a < n - 1 && c < n - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } continue; }
      const step = l.T.curb ? 2 : 1, rows = 2 * R / step + 1;                        /* sokakta lamba çoktur: leke seyrek örneklenir */
      for (let row = 0; row < rows; row++) for (let c = 0; c < C; c++) { const a = -R + row * step, T = l.T, i = T.at(l.i + a); const lat = T.curb ? CITY_LAT[c] : lerp(-T.offL[i] + .1, T.offR[i] - .1, c / (C - 1)); T.world(i, lat, .022 + (abs(lat) > 5.05 && T.curb ? T.curb : 0), p); pos.push(p.x, p.y, p.z); lamp.push(...l.lens.toArray()); t.push(l.t); pw.push(l.power || 1, l.white || 0); const k = b + row * C + c; if (row < rows - 1 && c < C - 1) idx.push(k, k + 1, k + C, k + 1, k + C + 1, k + C); } }
    const g = new THREE.BufferGeometry(), f = (n, v, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); f('position', pos, 3); f('aPos', lamp, 3); f('aT', t, 1); f('aPw', pw, 2); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uAtmo: { value: ATMO }, uC: lampU.uLampC, uFocus, uFog: halo.material.uniforms.uFog },
      vertexShader: `attribute vec3 aPos; attribute float aT; attribute vec2 aPw; uniform vec4 uAtmo[13], uFocus; varying vec3 vL; varying float vK, vD, vWh; void main(){ vWh = aPw.y; vL = position - aPos; vK = smoothstep(aT, aT + .38, uAtmo[2].w); vK *= vK * smoothstep(uFocus.w * .62, uFocus.w, distance(aPos.xz, uFocus.xz)) * aPw.x; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform vec4 uAtmo[13]; uniform vec3 uC; uniform float uFog; varying vec3 vL; varying float vK, vD, vWh; ${CONE} void main(){ if (vK < .002) discard; gl_FragColor = vec4(mix(uC, vec3(1., .93, .82), vWh) * vK * lampCone(vL) * ${(POWER * .0088).toFixed(3)} * mix(1., .5, uAtmo[1].w) * exp(-vD * uFog), 1.); }` })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; })();

  /* --- Gerçek ışıklar --- */
  const spots = Array.from({ length: REAL }, () => { const s = new THREE.SpotLight(0xffffff, 0, RANGE, 1.18, .95, 2); s.color.copy(lampU.uLampC.value); scene.add(s, s.target); return s; }), f = new THREE.Vector3(), order = list.map(l => ({ l, d: 0 }));
  let near = []; const seen = new THREE.Vector3(1e9, 0, 1e9);
  return { list, uH,
    /** level: 0–1 yanma derecesi. Sıra her karede kurulur; güç mesafeyle sıfıra indiği için ışık el değiştirirken sıçrama olmaz. */
    update(camera, level) {
      halo.visible = pools.visible = level > .001; halo.material.uniforms.uFog.value = scene.fog.density; const e = camera.matrixWorld.elements, on = l => smooth(l.t, l.t + .38, level) ** 2, n = hypot(e[8], e[10]) || 1, fx = -e[8] / n, fz = -e[10] / n, P = lampU.uLampP.value;
      const sort = ahead => { f.set(camera.position.x + fx * ahead, 0, camera.position.z + fz * ahead); for (const o of near) o.d = hypot(o.l.lens.x - f.x, o.l.lens.z - f.z); near.sort((a, b) => a.d - b.d); };
      if (level <= .001) { for (const s of spots) s.intensity = 0; P.fill(0); return; }
      if (hypot(camera.position.x - seen.x, camera.position.z - seen.z) > 40) { seen.copy(camera.position); near = order.filter(o => hypot(o.l.lens.x - seen.x, o.l.lens.z - seen.z) < 420); if (near.length <= NEAR) near = order.slice(); }   // binlerce lambanın yalnız yakındakiler sıralanır
      sort(20); const R = min(105, near[REAL].d); uFocus.value.set(f.x, 0, f.z, R);
      spots.forEach((s, k) => { const { l, d } = near[k]; s.position.copy(l.lens); s.target.position.copy(l.aim); s.target.updateMatrixWorld(); s.intensity = POWER * (l.power || 1) * on(l) * (1 - smooth(R * .62, R, d)); if (l.white) s.color.copy(WHITE); else s.color.copy(lampU.uLampC.value); });
      sort(90); const far = near[NEAR].d; for (let k = 0; k < NEAR; k++) { const { l, d } = near[k]; P[k * 4] = l.lens.x; P[k * 4 + 1] = l.lens.y; P[k * 4 + 2] = l.lens.z; P[k * 4 + 3] = POWER * (l.power || 1) * on(l) * (1 - smooth(far * .7, far, d)); lampU.uLampW.value[k] = l.white || 0; }
    } };
}
