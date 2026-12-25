/* Bütün yolların yüzeyi, banketi, bordür, bariyer, başlangıç takı ve kontrol noktası bayrakları. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, abs, max, min, exp, clamp, lerp, smooth, fbm } from './utils.js';
import { track, START_S, checkpoints } from './track.js';
import { net, roads } from './network.js';
import { ribbon } from './ribbon.js';
import { walled } from './bridges.js';
import { solid } from './solids.js';
import { scene, addMesh, keepDry } from './scene.js';
import { makeCanvas, asTexture, rnd, textCanvas, grain, weather } from './textures.js';
import { edgeWobble } from './details.js';
import { groundColor } from './terrain.js';
import { wetRoad, bindRoad } from './wetroad.js';

/** @returns flagMats: kontrol noktası bayraklarının malzemeleri (sıradaki parlatılır), road: kuru/ıslak yüzey anahtarı */
export function buildRoadside({ roadTex, asphalt, gravel, waveNrm }, groundMat) {
  let road; const p = {};
  /* Asfalt: köşe renkleri ideal çizgide lastik karartısı verir */
  { const C = 15, surface = T => { const k = 26, ideal = Array.from(T.curv, (_, i) => { let s = 0; for (let d = -k; d <= k; d += 2) s += T.curv[T.at(i + d)]; return clamp(-s / (k + 1) * 330, -3.2, 3.2); });
      return ribbon(T, C, (i, j) => { const deck = T.span[i] === 1, e = deck ? 0 : j === 0 ? edgeWobble(i, -1) : j === C - 1 ? edgeWobble(i, 1) : 0, L = -T.paved[i] - T.padL[i], R = T.paved[i] + T.padR[i], lat = lerp(L, R, j / (C - 1)) + e, u = lat / 13 + .5, t = i * T.ds + T.id * 900;   // doku metreye bağlı: şerit genişliği sabit kalır
        const rubber = (T.id ? .20 : .34) * exp(-(((lat - ideal[i]) / 1.7) ** 2)) * (.5 + .5 * smooth(.002, .012, abs(T.curv[i]))), v = (1 - rubber) * (.74 + .52 * fbm(t * .021, lat * .12, 3)); let edge = min(R - lat, lat - L) + abs(e), up = 0;
        if (T.near[i]) { T.world(i, lat, 0, p); const q = net.inside(p.x, p.z, T, i); edge = max(edge, q); if (T.id) up = -.012 - .05 * smooth(.4, 1.6, q); }                                                       // kavşakta kenar çakılı yolun ortasına girmez; tali yol ana yolun altına iner
        return [lat, up, u, undefined, [v, v, v], deck ? max(edge, 3) : edge, [deck ? 1 : 0, T.deck[i]]]; }, { color: true, vTile: 48, extra: [['aEdge', 1], ['aDeck', 2]] }); };                          // aEdge: asfalt kenarına uzaklık (m); aDeck: beton tabliye ve başından uzaklık
    asphalt.normal.repeat.set(8, 30); asphalt.rough.repeat.set(8, 30);
    const params = { map: roadTex, vertexColors: true, normalMap: asphalt.normal, normalScale: new THREE.Vector2(.55, .55), roughnessMap: asphalt.rough, roughness: 1 }, mat = weather(keepDry(new THREE.MeshStandardMaterial(params)), { amp: .26, freq: .45, rough: .08 }), base = mat.onBeforeCompile;
    mat.onBeforeCompile = s => { base(s); Object.assign(s.uniforms, { uAsph: { value: asphalt.map }, uGrav: { value: gravel.map }, uGravN: { value: gravel.normal } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge; attribute vec2 aDeck; varying float vEdge; varying vec2 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vDeck = aDeck;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; varying vec2 vDeck; uniform sampler2D uAsph, uGrav, uGravN;')
        .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vec2(clamp(vMapUv.x, .012, .988), vMapUv.y));')                                          // genişleyen ceplerde çizgiler tekrarlanmaz
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float lm = abs(vMapUv.x - .5) * 13., trk = exp(-pow((lm - .95) / .36, 2.)) + exp(-pow((lm - 2.6) / .36, 2.));                                      // cilalanmış teker yolları
          vec3 am = texture2D(uAsph, vMapUv * vec2(8., 30.)).rgb; diffuseColor.rgb *= am * 2.; roughnessFactor = clamp(roughnessFactor + .05 - trk * .10, .4, 1.);
          vec2 gq = vWear.xz / ${gravel.tile.toFixed(2)}; vec3 gc = texture2D(uGrav, gq).rgb; vec3 en = texture2D(uDetail, vWear.xz * .11).rgb; float en2 = texture2D(uDetail, vWear.xz * .53).g;
          float ed = vEdge + (en.r - .5) * 1.5 + (en2 - .5) * .7, dust = smoothstep(1.9, -.1, ed), gk = max(smoothstep(.50, .12, ed - (gc.g - .12) * 1.9), smoothstep(.20, .30, gc.g) * smoothstep(1.5, .3, ed) * .9);          // tozlu geçiş, sonra tek tek taşlar, en dışta tam çakıl
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.120, .106, .086) * (.6 + en2 * .8), dust * .42); diffuseColor.rgb = mix(diffuseColor.rgb, gc * .88, gk); roughnessFactor = mix(roughnessFactor, .97, max(gk, dust * .7));
          float dk = smoothstep(.5, .9, vDeck.x); if (dk > 0.) { float jm = abs(fract(vDeck.y / 12. + .5) - .5) * 12., aa = fwidth(vDeck.y), groove = sin(vDeck.y * 157.) * smoothstep(.022, .006, aa);                                  // köprü: süpürülmüş beton plaklar ve çelik derzler
            float tone = .82 + .36 * fract(sin(floor(vDeck.y / 12. + .5) * 12.9) * 43758.5); vec3 cc = vec3(.215, .208, .192) * tone * (.55 + am * .9) * (1. + groove * .10) * (.74 + en.r * .5); float paintK = smoothstep(.27, .40, dot(diffuseColor.rgb, vec3(.333)));
            cc = mix(cc, vec3(.030, .031, .033), smoothstep(.13 + aa, .10, jm)); cc = mix(cc, vec3(.16, .16, .17), smoothstep(.035 + aa * .5, .02, jm)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(cc, vec3(.50, .49, .45), paintK), dk); roughnessFactor = mix(roughnessFactor, .90 - trk * .12, dk); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 cn = texture2D(uGravN, gq).xy * 2. - 1.; normal = normalize(mix(normal, nonPerturbedNormal + mat3(viewMatrix) * vec3(cn.x, 0., cn.y), gk)); }`); };
    mat.customProgramCacheKey = () => 'road'; road = bindRoad(roads.map(T => addMesh(surface(T), mat)), mat, keepDry(wetRoad(params, mat.onBeforeCompile, waveNrm))); }
  /* Banketler */
  { const c = new THREE.Color(), prof = [-.02, -.02, -.03, 0, 0, -.5, -3.5], out = [0, .7, 3, 9];   // asfalt altı, çakıl, toprak, bariyer dibi, dış şev
    for (const T of roads) for (const sd of [-1, 1]) addMesh(ribbon(T, 7, (i, j) => { const n = sd > 0 ? j : 6 - j, off = sd > 0 ? T.offR[i] : T.offL[i], pad = (sd > 0 ? T.padR : T.padL)[i], pv = T.paved[i] + pad;
      const lat = n === 0 ? pv - .3 : n === 1 ? max(pv + .5, T.hw + pad - .25) : n === 2 ? min(T.hw + pad + 1.1, off - .1) : off + out[n - 3]; T.world(i, lat * sd, 0, p); let up = prof[n];
      if (T.near[i]) { const q = net.inside(p.x, p.z, T, i); up -= .4 * smooth(-.5, .1, q) + .05 * T.id * smooth(-6, -2, q); }                                                                                       // öbür yolun asfaltı altında kalır
      groundColor(c, max(T.py[i], 5), .1, p.x, p.z, n === 0 ? .1 : n === 1 ? .35 : n === 2 ? 1 : 9); return [lat * sd, up, 0, 'xz', [c.r, c.g, c.b], [1, 1, .60, .30, .12, 0, 0][n]]; }, { mask: i => T.span[i] !== 1 || T.span[T.at(i + 1)] !== 1, color: true, extra: [['aGravel', 1]] }), groundMat); }
  /* Bordürler */
  { const tex = asTexture(makeCanvas(64, 256, (g, w, h) => { g.fillStyle = '#b3afa4'; g.fillRect(0, 0, w, h); g.fillStyle = '#6f413b'; g.fillRect(0, 0, w, h / 2); g.globalAlpha = .16; for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .7 ? '#15161a' : '#a09a8c'; g.fillRect(rnd() * w, rnd() * h, rnd() * 11, 1 + rnd() * 2); } g.globalAlpha = 1; grain(g, w, h, 46); }));
    const mat = weather(new THREE.MeshStandardMaterial({ map: tex, roughness: .85 }), { amp: .35, freq: .6 }), P = [[-.02, .004], [.12, .035], [.75, .06], [.95, -.05]];
    for (const sd of [-1, 1]) addMesh(ribbon(track, 4, (i, j) => { const n = sd > 0 ? j : 3 - j; return [sd * (track.hw + P[n][0]), P[n][1], j / 3]; }, { mask: i => { if (!track.kerb[i]) return false; track.world(i, sd * (track.hw + .5), 0, p); return !net.taken(p.x, p.z, track, i, 1); }, vTile: 3 }), mat); }
  /* Çelik bariyer: W kesitli ray + dikmeler */
  { const P = [[.045, .46], [-.03, .495], [-.03, .54], [.04, .605], [-.03, .67], [-.03, .715], [.045, .75]], steel = weather(new THREE.MeshStandardMaterial({ color: 0x8b8e90, metalness: .72, roughness: .60, side: THREE.DoubleSide }), { amp: .30, freq: .5, rough: .22 });   // galvaniz, donuk
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.06, 1.0, .11), steel, roads.reduce((n, T) => n + T.N, 8)), m = new THREE.Matrix4(), v = new THREE.Vector3(), e = new THREE.Euler(), qn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ends = []; let k = 0;
    for (const T of roads) for (const sd of [-1, 1]) { const off = sd > 0 ? T.offR : T.offL, open = i => { if (walled(T, i, sd)) return false; if (!T.near[i]) return true; T.world(i, sd * off[i], 0, p); return !net.taken(p.x, p.z, T, i, .05); }, free = Array.from({ length: T.N }, (_, i) => open(i));   // kavşak ağzı, köprü ve seyir duvarında ray yok
      addMesh(ribbon(T, 7, (i, j) => [sd * (off[i] + P[j][0]), P[j][1], 0], { mask: i => free[i] && free[T.at(i + 1)] }), steel, true);
      for (let i = 0; i + 1 < T.N; i += 2) if (free[i]) { T.world(i, sd * (off[i] + .12), .28, v); post.setMatrixAt(k++, m.compose(v, qn.setFromEuler(e.set(0, T.yaw[i], 0)), one)); }
      for (let i = 1; i < T.N - 1; i++) if (free[i] !== free[i + 1]) { const n = free[i] ? i : i + 1; T.world(n, sd * (off[n] + .02), .60, v); ends.push(new THREE.BoxGeometry(.16, .36, .34).applyMatrix4(m.compose(v, qn.setFromEuler(e.set(0, T.yaw[n], 0)), one))); } }                          // ray uçlarındaki başlık
    addMesh(mergeGeometries(ends), steel, true);
    post.count = k; post.castShadow = post.receiveShadow = true; scene.add(post); }

  /* --- Başlangıç takı, çizgisi ve kontrol noktası bayrakları --- */
  const flagMats = [];
  { const i = track.idx(START_S), grp = new THREE.Group(), dark = weather(new THREE.MeshStandardMaterial({ color: 0x34373b, roughness: .62, metalness: .5 }), { amp: .28 }), concrete = weather(new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: .95 }), { amp: .35, freq: .7 }), W = 10.2;
    const box = (w, h, d, x, y, z, m = dark) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; grp.add(b); return b; };
    for (const s of [-1, 1]) { solid(track.px[i] - track.tz[i] * W * s, track.pz[i] + track.tx[i] * W * s, .75); box(.35, 6.4, .35, s * W, 3.2, -.5); box(.35, 6.4, .35, s * W, 3.2, .5); box(1, .5, 1.8, s * W, .25, 0, concrete); }
    const ban = new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(2048, 160, '#c9c6bb', '#2b3340', 'ALTIN SAAT  ·  SAHİL GEÇİDİ', '700 112px "Saira Semi Condensed", "Arial Narrow", Arial')), roughness: .7 });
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
    checkpoints.forEach((s, n) => { const k = track.idx(s), mat = new THREE.MeshStandardMaterial({ map: cloth, emissive: 0xc98f52, emissiveIntensity: 0, side: THREE.DoubleSide, roughness: .8 }); flagMats.push(mat);
      if (n) for (const sd of [-1, 1]) { const g = new THREE.Group(), a = new THREE.Mesh(fg, mat), b = new THREE.Mesh(pole, dark); b.position.y = 2.2; a.castShadow = true; g.add(a, b); track.world(k, sd * ((sd > 0 ? track.offR : track.offL)[k] + .5), 0, g.position); g.rotation.y = track.yaw[k] + (sd > 0 ? 0 : PI); scene.add(g); } }); }
  return { flagMats, road };
}
