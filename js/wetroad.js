/* Islak asfalt: koyulaşan ve parlayan yüzey, gürültü maskesinden su birikintileri (vernik katmanı = su), damla halkaları.
   Yansıma üç kaynaktan gelir: gökyüzü (ortam haritası), ekran uzayı yansıması (araba, bariyer, ağaç, direk) ve lambalar ile araç ışıklarının uzayan parlamaları. */
import * as THREE from 'three';
import { fbm, smooth } from './utils.js';
import { camera, uTime, roofU, ROOF } from './scene.js';
import { asTexture, pixelCanvas } from './textures.js';
import { NEAR, lampU } from './streetlights.js';

/** Son işlem zincirinin her karede bıraktığı görüntü (rgb) ve derinlik (a, metre). */
export const history = { uHist: { value: null }, uSsr: { value: 0 } };
/** Araç ışıkları: xyz konum, w güç; renkler ayrı. Önce iki stop, sonra iki far. */
export const carU = { uCarP: { value: new Float32Array(16) }, uCarC: { value: new Float32Array(12) }, uCarF: { value: new THREE.Vector3(0, 0, -1) } };

/** Birikinti maskesi: yayvan çukurlar (R) ve kenarı bozan ince gürültü (G). */
const puddleTex = () => asTexture(pixelCanvas(512, 512, (x, y) => { const u = x / 512, v = y / 512, a = fbm(u * 7, v * 7, 4, 7), b = fbm(u * 34, v * 34, 3, 34); return [smooth(.22, .78, a) * 255, b * 255, 0]; }), false);

/** Önceki karede ışın izleme: ıslak yol ve dere aynı izleyiciyi kullanır. */
export const TRACE = /* glsl */`
  uniform sampler2D uHist; uniform float uSsr; uniform mat4 projectionMatrix;
  /** Ekran uzayında ışın izleme; p ve r görüş uzayında. x: bulunan nokta, w: güven. */
  vec3 trace(vec3 p, vec3 r, float jit, float bias, out float len){ float dt = .22, t = .10 + jit * dt; len = 0.; vec3 best = vec3(0.); bool front = true;
    for (int i = 0; i < 20; i++) { vec3 q = p + r * t; vec4 c = projectionMatrix * vec4(q, 1.); if (c.w < .05) return best; vec2 uv = c.xy / c.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return best;
      float e = -q.z - textureLod(uHist, uv, 0.).a;
      if (e > bias && e < bias + dt * 1.3 + .30) { float a = t - dt, b = t; for (int k = 0; k < 4; k++) { float m = (a + b) * .5; vec3 w = p + r * m; vec4 v = projectionMatrix * vec4(w, 1.); vec2 u2 = v.xy / v.w * .5 + .5; if (-w.z > textureLod(uHist, u2, 0.).a) { b = m; uv = u2; } else a = m; } len = b; return vec3(uv, 1.); }
      if (e > bias) { if (front && t < 9.) { best = vec3(uv, .85); len = t; } front = false; } else front = true;                                      // yakın bir cismin (arabanın) altına giren ışın gökyüzünü görmez
      dt *= 1.33; t += dt; }
    vec4 c = projectionMatrix * vec4(r, 0.); if (c.w <= 0.) return best; vec2 uv = c.xy / c.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. || textureLod(uHist, uv, 0.).a < 900.) return best; len = 400.; return vec3(uv, 1.); }`;
const PARS = TRACE + ROOF + /* glsl */`
  uniform sampler2D uPud, uWave; uniform float uTime; uniform vec4 uLampP[${NEAR}], uCarP[4]; uniform float uLampW[${NEAR}]; uniform vec3 uLampC, uCarF, uCarC[4];
  float wh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** Düşen damlaların halkaları: hücre başına bir halka, her seferinde başka yerde. */
  vec2 ringN(vec2 p, float sp){ vec2 i = floor(p), f = fract(p) - .5; float h = wh(i), c = uTime * sp + h * 7., n = floor(c), t = c - n; vec2 d = f - (vec2(wh(i + n * 1.7 + 3.1), wh(i - n * 2.3 + 7.7)) - .5) * .56; float r = length(d), e = r - t * .42; return d / (r + 1e-3) * sin(e * 70.) * smoothstep(.075, 0., abs(e)) * (1. - t) * (1. - t); }
  float ggxV(float nh, float nv, float nl, float a){ float a2 = a * a; nh = min(nh, 1.); float d = max(nh * nh * (a2 - 1.) + 1., 1e-5); return a2 / (3.1416 * d * d) * .5 / max(mix(2. * nl * nv, nl + nv, a), 1e-3); }
  /** Bir ışığın su yüzeyindeki parlaması: geniş film ve keskin birikinti payı ayrı pürüzlülükle. */
  float streak(vec3 toL, vec3 n, vec3 nw, vec3 v, float a, float pud){ float d2 = dot(toL, toL); vec3 l = toL * inversesqrt(d2), h = normalize(l + v); float nl = max(dot(n, l), 0.), nlw = max(dot(nw, l), 0.), f = .04 + .96 * pow(1. - clamp(dot(v, h), 0., 1.), 5.);
    return (ggxV(max(dot(n, h), 0.), max(dot(n, v), .02), nl, a) * nl * (1. - pud * .6) + ggxV(max(dot(nw, h), 0.), max(dot(nw, v), .02), nlw, .030) * nlw * pud) * f / d2; }`;

/** Kuru yol malzemesinin gölgelendiricisine su katmanını ekler. dry: kuru kurulum işlevi. */
export function wetRoad(params, dry, waveNrm) {
  const mat = new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, clearcoatRoughness: .03 }), uPud = { value: puddleTex() };
  mat.onBeforeCompile = s => { dry(s); Object.assign(s.uniforms, { uPud, uWave: { value: waveNrm }, uTime, ...history, ...lampU, ...carU, ...roofU });
    s.fragmentShader = s.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + PARS)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        vec2 wp = vWear.xz; float dist = length(vViewPosition), solid = 1. - gk;
        float pit = texture2D(uPud, wp * .037).r * .70 + texture2D(uPud, wp * .143 + .37).r * .22 + texture2D(uPud, wp * .31).g * .16 + trk * .060 + smoothstep(1.5, .1, vEdge) * .07;          // çukurlar; teker yollarında ve kenarda su toplanır
        float line = mix(1.02, .745, smoothstep(.15, 1., aWet)), pud = smoothstep(line, line + .035, pit) * solid, film = smoothstep(line - .26, line, pit);
        float rDry = roughnessFactor; diffuseColor.rgb *= mix(1., mix(.46, .32, film), aWet * (.55 + .45 * solid)); roughnessFactor = mix(rDry, mix(.23, .13, film) + (rDry - .78) * .22, aWet * solid); roughnessFactor = clamp(mix(roughnessFactor, rDry * .55, aWet * gk), .08, 1.);`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        vec2 wv = texture2D(uWave, wp * .19 + uTime * vec2(.021, .013)).xy + texture2D(uWave, wp * .57 - uTime * vec2(.017, .031)).xy - 1.; float nearK = smoothstep(26., 5., dist);
        vec2 rg = nearK > 0. && aRain > .01 ? (ringN(wp * 2.6, 1.5) + ringN(wp * 4.3 + 5., 1.9) + ringN(wp * 1.7 + 11., 1.2)) * nearK * aRain * (1. - underRoof(vWear)) : vec2(0.);
        vec3 waterN = normalize(nonPerturbedNormal + mat3(viewMatrix) * vec3(wv.x * .030 + rg.x * .11, 0., wv.y * .030 + rg.y * .11)), filmN = normalize(nonPerturbedNormal + mat3(viewMatrix) * vec3(wv.x * .11 + rg.x * .07, 0., wv.y * .11 + rg.y * .07));
        normal = normalize(mix(normal, filmN, aWet * solid * mix(.62, .86, film))); clearcoatNormal = waterN;`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = pud; material.clearcoatRoughness = .03 + (1. - pud) * .06;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        float bias = .012 + fwidth(vViewPosition.z) * 2.8;                                                                                            // uzakta ışın yolun kendisine çarpmasın
        if (uSsr > .01 && aWet > .02 && dist < 170.) { vec3 mN = normalize(mix(mix(nonPerturbedNormal, normal, .55), waterN, pud)), rr = reflect(-geometryViewDir, mN); float len, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 7.) * 47., vec2(.06711056, .00583715)))); vec3 hit = trace(geometryPosition, rr, jit, bias, len);
          if (hit.z > .5) { vec2 e = min(hit.xy, 1. - hit.xy); float k = smoothstep(0., .07, e.x) * smoothstep(0., .10, e.y) * uSsr * solid * hit.z * smoothstep(170., 110., dist), soft = clamp(log2(1. + len * material.roughness * 7.), 0., 5.);
            vec3 blur = (textureLod(uHist, hit.xy, soft).rgb * 2. + textureLod(uHist, hit.xy + vec2(0., .006 * soft), soft).rgb + textureLod(uHist, hit.xy - vec2(0., .006 * soft), soft).rgb) * .25;
            radiance = mix(radiance, blur, k); clearcoatRadiance = mix(clearcoatRadiance, textureLod(uHist, hit.xy, clamp(log2(1. + len * .10), 0., 2.)).rgb, k); } }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (aWet > .02) { vec3 vw = normalize(cameraPosition - vWear), nw = inverseTransformDirection(normal, viewMatrix), ww = inverseTransformDirection(waterN, viewMatrix); float a = max(material.roughness * material.roughness, .02), sum = 0.; vec3 add = vec3(0.), tone = vec3(0.);
          if (aLamp > .001) for (int i = 0; i < ${NEAR}; i++) if (uLampP[i].w > .01) { float k = uLampP[i].w * streak(uLampP[i].xyz - vWear, nw, ww, vw, a, pud); sum += k; tone += k * mix(uLampC, vec3(1., .93, .82), uLampW[i]); } add = tone / max(sum, 1e-4) * min(sum * .42, 14.);
          for (int i = 0; i < 4; i++) if (uCarP[i].w > .001) add += uCarC[i] * smoothstep(.02, .30, dot(normalize(vWear - uCarP[i].xyz), i < 2 ? -uCarF : uCarF)) * min(uCarP[i].w * streak(uCarP[i].xyz - vWear, nw, ww, vw, a, pud), 10.);
          reflectedLight.directSpecular += add * aWet * solid; }`); };
  mat.customProgramCacheKey = () => 'road-wet'; return mat;
}
export const gateSsr = mesh => { mesh.onBeforeRender = (_, __, cam) => { history.uSsr.value = cam === camera && history.uHist.value && history.ready ? 1 : 0; }; };
/** Kuru ve ıslak malzeme arasında geçiş. Yansıma küpü ve ısınma çizimlerinde ekran uzayı yansıması kapalıdır. */
export function bindRoad(meshes, dryMat, wetMat) {
  meshes.forEach(gateSsr);
  return { set wet(w) { for (const mesh of meshes) mesh.material = w > .004 ? wetMat : dryMat; } };
}
