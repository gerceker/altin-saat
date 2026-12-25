/* Dere: çakıllı yatak ve kıyı, üstünde yarı saydam akan su. Derinlik arttıkça koyulaşır, sığ yerde dip görünür; yüzey gökyüzünü yansıtır. */
import * as THREE from 'three';
import { abs, max, min, clamp, lerp, smooth, fbm } from './utils.js';
import { addMesh, keepDry, uTime } from './scene.js';
import { river, crossings } from './network.js';
import { bankAt, groundColor, mouthAt } from './terrain.js';
import { ribbon } from './ribbon.js';
import { TRACE, gateSsr, history } from './wetroad.js';

/** Yatağın su yüzeyine göre derinliği (m); hızlı akan dik kesimler sığdır. */
const depthAt = i => min(.34 + .62 * fbm(i * .045, 3.3, 3) + .5 * smooth(river.length - 160, river.length - 60, i * river.ds), max(river.py[i] - .05, .14));                    // ağızda dip deniz düzleminin altına inmez
const steep = i => smooth(.028, .075, (river.py[river.at(i - 3)] - river.py[river.at(i + 3)]) / (6 * river.ds));
const ford = crossings.find(c => c.type === 2);

export function buildRiver({ waveNrm }, groundMat) {
  const c = new THREE.Color(), q = {}, fordAt = (x, z) => { if (!ford) return null; const r = ford.road; r.query(x, z, ford.mid, q); return abs(q.i - ford.mid) * r.ds < 22 && abs(q.lat) < q.off + 1.5 ? q : null; }, p = {};
  /* Yatak ve kıyılar: zemin malzemesi, suya doğru çakıl */
  const OUT = [11, 5, 2.2, 0];
  addMesh(ribbon(river, 11, (i, j) => { const sd = j < 5 ? -1 : 1, n = j < 5 ? j : 10 - j, hw = river.half[i], d = n < 4 ? OUT[n] : 0, wob = n < 3 ? (fbm(i * .21 + sd * 30, n * 5.1, 2) - .5) * (2.4 - n * .4) : 0, lat = j === 5 ? 0 : sd * (n === 4 ? hw * .55 : hw + d + wob), D = depthAt(i);
    let up = j === 5 ? -D : n === 4 ? -D * .78 : bankAt(d); river.world(i, lat, 0, p); const f = fordAt(p.x, p.z); if (f) up = min(up, f.y - p.y - .4); up -= 2.4 * mouthAt(p.x, p.z);
    groundColor(c, max(river.py[i], 5), .1, p.x, p.z, n < 1 ? 9 : 1.6, .55, j === 5 || n === 4 ? -1 : d); if (n >= 3 || j === 5) c.multiplyScalar(.62); return [lat, up, 0, 'xz', [c.r, c.g, c.b], j === 5 || n >= 3 ? 1 : n === 2 ? .62 : n === 1 ? .2 : 0]; }, { color: true, extra: [['aGravel', 1]] }), groundMat);

  /* Su yüzeyi */
  let end = river.N - 1; while (river.py[end] < .06) end--;
  const mat = keepDry(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .07, metalness: 0, transparent: true, depthWrite: false }));
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime, uWave: { value: waveNrm }, ...history });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFlow; varying vec4 vF; varying vec3 vW; varying vec2 vS;').replace('#include <project_vertex>', '#include <project_vertex>\nvF = aFlow; vW = transformed; vS = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec4 vF; varying vec3 vW; varying vec2 vS; uniform float uTime; uniform sampler2D uWave;
        float wh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec2 ring(vec2 p, float sp){ vec2 i = floor(p), f = fract(p) - .5; float h = wh(i), c = uTime * sp + h * 7., n = floor(c), t = c - n; vec2 d = f - (vec2(wh(i + n * 1.7 + 3.1), wh(i - n * 2.3 + 7.7)) - .5) * .56; float r = length(d), e = r - t * .42; return d / (r + 1e-3) * sin(e * 70.) * smoothstep(.075, 0., abs(e)) * (1. - t) * (1. - t); }`)
      .replace('#include <map_fragment>', /* glsl */`
        // vF: derinlik, akıntı dikliği, kıyıya uzaklık, uç saydamlığı. vS: enine ve akış yönünde metre
        float dep = max(vF.x, 0.), rap = vF.y; vec2 fl = vec2(vS.x, vS.y - uTime * 1.5), f2 = vec2(vS.x, vS.y - uTime * .9);
        vec2 w1 = texture2D(uWave, fl * vec2(.21, .13)).xy + texture2D(uWave, f2 * vec2(.47, .33) + .37).xy + texture2D(uWave, vec2(fl.y * .71 + .1, fl.x * 1.1)).xy - 1.5;
        float churn = texture2D(uWave, fl * vec2(.35, .16)).x + texture2D(uWave, fl * vec2(.9, .42) + .3).y * .7;
        float foam = smoothstep(1.02, 1.22, churn + rap * .42 + smoothstep(.9, .05, vF.z) * .10) * (.25 + .75 * rap) * smoothstep(.02, .10, dep);
        float body = 1. - exp(-dep * 2.6); diffuseColor.rgb = mix(vec3(.085, .098, .062), vec3(.020, .046, .044), smoothstep(.15, 1.1, dep)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .64, .62), foam);
        float facing = clamp(normalize(vFogDir).y * -1., 0., 1.), fres = pow(1. - facing, 4.);                                                        // yatık bakışta ayna, tepeden bakışta cam
        diffuseColor.a = clamp(mix(.16 + body * .72, 1., fres * .9) + foam * .5, 0., 1.) * smoothstep(-.02, .07, vF.x) * vF.w;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + smoothstep(20., 160., length(vViewPosition)) * .10, .7, foam);')
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + TRACE)
      .replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
        { vec3 rr = reflect(-geometryViewDir, normalize(mix(nonPerturbedNormal, normal, .45))), wr = inverseTransformDirection(rr, viewMatrix); radiance *= mix(vec3(.16, .19, .13), vec3(1.), smoothstep(.04, .55, wr.y)) * .85;             // yatık yansıma gökyüzünü değil, kıyıdaki ağaçları görür
          float dist = length(vViewPosition), bias = .03 + fwidth(vViewPosition.z) * 2.8; if (uSsr > .01 && dist < 190.) { float len, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 hit = trace(geometryPosition, rr, jit, bias, len);
            if (hit.z > .5) { vec2 e = min(hit.xy, 1. - hit.xy); radiance = mix(radiance, textureLod(uHist, hit.xy, clamp(log2(1. + len * .25), 0., 3.)).rgb, smoothstep(0., .08, e.x) * smoothstep(0., .12, e.y) * uSsr * hit.z * smoothstep(190., 120., dist)); } } }`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { float k = mix(.16, .46, rap); vec2 rg = aRain > .01 ? (ring(vW.xz * 1.9, 1.4) + ring(vW.xz * 3.3 + 5., 1.8)) * aRain * smoothstep(30., 6., length(vViewPosition)) * .22 : vec2(0.);
          normal = normalize(mat3(viewMatrix) * normalize(vec3(w1.x * k + rg.x, 1., w1.y * k + rg.y))); }`); };
  const water = addMesh(ribbon(river, 9, (i, j) => { const t = j / 8 * 2 - 1, hw = river.half[i] + 1.1, lat = t * hw, a = abs(lat), D = depthAt(i), W = river.half[i]; river.world(i, lat, 0, p); const f = fordAt(p.x, p.z);
    let dep = a < W * .55 ? lerp(D, D * .78, a / (W * .55)) : a < W ? lerp(D * .78, .05, (a - W * .55) / (W * .45)) : lerp(.05, -.22, (a - W) / 1.1); if (f) dep = clamp(p.y - f.y, -.05, .3);
    return [lat, 0, lat, i * river.ds, null, [dep, steep(i), W - a, smooth(end * river.ds, end * river.ds - 26, i * river.ds) * smooth(0, 8, i * river.ds)]]; }, { to: end, extra: [['aFlow', 4]] }), mat);
  water.renderOrder = 1; gateSsr(water); return water;
}
