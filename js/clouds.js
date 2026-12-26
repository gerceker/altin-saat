/* Hacimli bulutlar. Kümülüs tabakası 3B gürültüde ışın yürütülerek hesaplanır ve ufuktan tepeye 360 derecelik bir haritaya yazılır.
   Harita her karede bir dilim yenilenir (maliyet karelere yayılır) ve bir öncekiyle yumuşakça geçişir. İçinde renk değil ölçü durur:
   R örtme, G güneşten gelen ışık, B yükseklik payı (0 taban, 1 tepe), A kalınlık. Renk, saate göre gökyüzü gölgelendiricisinde verilir. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { min, max, floor, sqrt, smooth, rng } from './utils.js';
import { renderer, ATMO } from './scene.js';

let W = 4096, H = 768;
const N = 64, SLICES = 80, WIND = [.021, .0125];                         // rüzgâr: km/sn (gözle seçilsin diye biraz hızlandırılmış)

/** Döşenebilir 3B gürültü. R: Perlin-Worley (bulut kütlesi), G: ince Worley (kenar kabarıkları), B: yayvan örtü. */
function noise3() {
  const r = rng(91), cells = f => { const a = new Float32Array(f * f * f * 3); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }, out = new Uint8Array(N * N * N * 4);
  const worley = f => { const c = cells(f), o = new Float32Array(N * N * N), s = f / N, wrap = v => v < 0 ? v + f : v >= f ? v - f : v; for (let z = 0, k = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const px = x * s, py = y * s, pz = z * s, ix = floor(px), iy = floor(py), iz = floor(pz); let best = 9;
    for (let c2 = -1; c2 < 2; c2++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const i = ((wrap(iz + c2) * f + wrap(iy + b)) * f + wrap(ix + a)) * 3, dx = ix + a + c[i] - px, dy = iy + b + c[i + 1] - py, dz = iz + c2 + c[i + 2] - pz, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; } o[k] = 1 - min(sqrt(best), 1); } return o; };
  const value = f => { const c = new Float32Array(f * f * f); for (let i = 0; i < c.length; i++) c[i] = r(); const o = new Float32Array(N * N * N), s = f / N, e = t => t * t * t * (t * (t * 6 - 15) + 10); for (let z = 0, k = 0; z < N; z++) { const pz = z * s, z0 = floor(pz), z1 = (z0 + 1) % f, w = e(pz - z0); for (let y = 0; y < N; y++) { const py = y * s, y0 = floor(py), y1 = (y0 + 1) % f, v = e(py - y0); for (let x = 0; x < N; x++, k++) { const px = x * s, x0 = floor(px), x1 = (x0 + 1) % f, u = e(px - x0), at = (a, b, d) => c[(d * f + b) * f + a], m = (a, b, t) => a + (b - a) * t;
    o[k] = m(m(m(at(x0, y0, z0), at(x1, y0, z0), u), m(at(x0, y1, z0), at(x1, y1, z0), u), v), m(m(at(x0, y0, z1), at(x1, y0, z1), u), m(at(x0, y1, z1), at(x1, y1, z1), u), v), w); } } } return o; };
  const w4 = worley(4), w8 = worley(8), w16 = worley(16), v4 = value(4), v8 = value(8), v16 = value(16), v3 = value(3), v6 = value(6);
  for (let k = 0; k < N * N * N; k++) { const wf = w4[k] * .60 + w8[k] * .28 + w16[k] * .12, p = v4[k] * .52 + v8[k] * .30 + v16[k] * .18; out[k * 4] = min(255, max(0, (p * .55 + wf * .62 - .16) * 255)); out[k * 4 + 1] = (w8[k] * .55 + w16[k] * .45) * 255; out[k * 4 + 2] = (v3[k] * .66 + v6[k] * .34) * 255; out[k * 4 + 3] = v16[k] * 255; }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** Yön ↔ harita: yatayda azimut, düşeyde √sin(yükseklik): çözünürlük, baktığımız alçak kuşakta toplanır. */
const MAP = /* glsl */`vec2 cloudUv(vec3 d){ return vec2(atan(d.z, d.x) * .15915494 + .5, sqrt(max(d.y, 0.))); }`;

const BAKE = /* glsl */`precision highp sampler3D;
  uniform sampler3D uNoise; uniform vec2 uWind; uniform vec3 uSunD; uniform float uCover, uJit; varying vec2 vU;
  const float RE = 2600.;                                                                 // km; gerçek yarıçaptan küçük: ufka yakın bulutlar daha çabuk alçalır
  float shell(float y, float h){ return RE * (sqrt(y * y + 2. * h / RE) - y); }
  float lo, hi;
  float dens(vec3 p, bool fine){                                                          // p: km; yükseklik y'de
    float h = (p.y - lo) / (hi - lo); if (h <= 0. || h >= 1.) return 0.; vec2 q = p.xz + uWind;
    float w = texture(uNoise, vec3(q * .058, .35)).b * .66 + texture(uNoise, vec3(q * .150 + .4, .71)).b * .34;                                       // nerede bulut var
    float cov = smoothstep(.43 - uCover * .43, .64 - uCover * .24, w); if (cov <= 0.) return 0.;
    float top = mix(.34 + .66 * cov, .55 + .45 * cov, uCover), prof = smoothstep(0., mix(.07, .14, uCover), h) * smoothstep(top, top * mix(.35, .60, uCover), h);           // düz taban, kubbe tepe
    float b = texture(uNoise, vec3(q, p.y * 1.25).xzy * .20).r; float d = clamp((b - (1. - cov * prof * mix(.74, .98, uCover))) * 2.6, 0., 1.); if (d <= 0. || !fine) return d;
    vec3 s = vec3(q + uWind * .35, p.y).xzy; float e = 1. - texture(uNoise, s * .66).g * .62 - texture(uNoise, s * 1.9).g * .38;                    // karnabahar kabarıkları
    return clamp((d - e * mix(.80, .42, uCover) * (1. - d * .62)) * 1.7, 0., 1.); }
  void main(){
    float y = vU.y * vU.y, a = (vU.x - .5) * 6.2831853, r = sqrt(max(1. - y * y, 0.)); vec3 d = vec3(cos(a) * r, y, sin(a) * r); lo = mix(1.05, .62, uCover); hi = mix(2.55, 2.75, uCover);
    float t0 = shell(y, lo), t1 = min(shell(y, hi), t0 + 16.); const int S = 96; float dt = (t1 - t0) / float(S), t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJit * 5.588, vec2(.06711056, .00583715))));
    float T = 1., lit = 0., amb = 0., sum = 0.; vec3 L = normalize(vec3(uSunD.x, max(uSunD.y, .10), uSunD.z));
    for (int i = 0; i < S; i++) { vec3 p = d * t; p.y += t * t * (1. - y * y) / (2. * RE); float k = dens(p, true);
      if (k > .004) { float od = 0., st = .055; vec3 q = p; for (int j = 0; j < 5; j++) { q += L * st; od += dens(q, j < 3) * st; st *= 1.65; }
        float ext = k * dt * mix(20., 16., uCover), tr = exp(-ext), beer = max(exp(-od * 11.), .46 * exp(-od * 2.4)) * (1. - .40 * exp(-k * 6.)), g = T * (1. - tr);
        lit += g * beer; amb += g * clamp((p.y - lo) / (hi - lo) * 1.5, 0., 1.); sum += k * dt; T *= tr; if (T < .015) break; }
      t += dt; }
    float o = 1. - T, n = max(o, 1e-4); gl_FragColor = vec4(o * smoothstep(.0, .05, y), lit / n, amb / n, 1. - exp(-sum * .9)); }`;

/** Gökyüzü gölgelendiricisinin kullandığı örnekleme: iki harita arası geçiş, kenarlarda ekran çözünürlüğünde kabarık ve yüksek ince tüy bulutları. */
export const CLOUDS = /* glsl */`precision highp sampler3D; uniform sampler2D uCloudA, uCloudB; uniform sampler3D uNoise; uniform float uMix; uniform vec2 uWind; ${MAP}
  vec4 cumulus(vec3 d){ vec2 u = cloudUv(d); vec4 c = mix(texture2D(uCloudA, u), texture2D(uCloudB, u), uMix); vec2 p = d.xz / (d.y + .035) * 1.4 + uWind; float n = texture(uNoise, vec3(p * 1.7, .2)).g * .6 + texture(uNoise, vec3(p * 4.1, .6)).g * .4;
    c.r = clamp(c.r + (n - .42) * 1.1 * c.r * (1. - c.r), 0., 1.); return c; }
  float storm(vec3 d){ vec2 p = d.xz / (d.y + .26) * 1.7 + uWind; vec2 w = vec2(texture(uNoise, vec3(p * .21, .3)).b, texture(uNoise, vec3(p * .21 + .4, .8)).b) - .5; p += w * 1.1; return texture(uNoise, vec3(p * .19, .15)).r * .62 + texture(uNoise, vec3(p * .47, .55)).r * .28 + texture(uNoise, vec3(p * 1.1, .7)).g * .10; }                  // kapalı havada tabanın koyu ve aydınlık öbekleri
  float cirrus(vec3 d){ vec2 p = d.xz / (d.y + .34) * 1.5 + uWind * .22; vec2 w = vec2(texture(uNoise, vec3(p * .11, .13)).b, texture(uNoise, vec3(p * .11 + .5, .57)).b) - .5; p = mat2(.83, .55, -.55, .83) * p + w * 1.5;
    float a = texture(uNoise, vec3(p * vec2(.16, .30), .3)).r * .58 + texture(uNoise, vec3(p * vec2(.46, .80), .8)).r * .28 + texture(uNoise, vec3(p * vec2(1.3, 1.7), .5)).g * .14, m = texture(uNoise, vec3(p * .055, .9)).b; return smoothstep(.40, .82, a) * smoothstep(.46, .74, m) * smoothstep(.04, .28, d.y); }`;

export function createClouds() {
  const target = () => { const t = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); t.scissorTest = true; return t; };
  const maps = [target(), target(), target()], noise = noise3(), uNoise = { value: noise }, uWind = { value: new THREE.Vector2(3.4, 1.2) };
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uNoise, uWind: { value: new THREE.Vector2() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0 }, uJit: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE });
  const quad = new FullScreenQuad(mat), uniforms = { uCloudA: { value: maps[0].texture }, uCloudB: { value: maps[1].texture }, uMix: { value: 1 }, uNoise, uWind }; let slice = 0, every = 1, turnNo = 0, baked = false, cycle = 0, age = 0, span = 1;
  const begin = () => { const u = mat.uniforms; u.uWind.value.copy(uWind.value); u.uSunD.value.set(...(ATMO[33] > 0 || ATMO[1] > -.05 ? [ATMO[0], ATMO[1], ATMO[2]] : [ATMO[28], ATMO[29], ATMO[30]])); u.uCover.value = smooth(0, 1, ATMO[3]); u.uJit.value = cycle % 8; };
  const paint = n => { const t = maps[2], x0 = floor(slice * W / SLICES), x1 = floor(min(slice + n, SLICES) * W / SLICES), prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; t.scissor.set(x0, 0, x1 - x0, H); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(t); quad.render(renderer); renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = auto; slice += n; };
  const turn = () => { maps.push(maps.shift()); [uniforms.uCloudA.value, uniforms.uCloudB.value] = [maps[0].texture, maps[1].texture]; slice = 0; cycle++; span = max(age, .05); age = 0; uniforms.uMix.value = 0; };
  return { uniforms,
    /** Harita genişliği ve kaç karede bir dilim işleneceği (kalite kademesi). Boy değişince harita yeniden hesaplanır. */
    setQuality(w, n) { every = n; if (w === W) return; W = w; H = w * 3 / 16; for (const t of maps) t.setSize(W, H); if (baked) this.bake(); },
    /** Haritayı hemen baştan sona hesaplar (açılış, ışınlanan saat). */
    bake() { baked = true; slice = 0; begin(); while (slice < SLICES) { paint(8); renderer.getContext().flush(); } turn(); uniforms.uCloudA.value = uniforms.uCloudB.value; uniforms.uMix.value = 1; age = 0; span = 1; },
    /** Kare başına bir dilim; hava ya da saat değişirken daha hızlı. Harita tamamlandığında true döner. */
    update(dt, hurry) { uWind.value.x += WIND[0] * dt; uWind.value.y += WIND[1] * dt; age += dt; uniforms.uMix.value = min(1, uniforms.uMix.value + dt / span); if (!hurry && ++turnNo % every) return false; if (slice === 0) begin(); paint(hurry ? 4 : 1); if (slice < SLICES) return false; turn(); return true; } };
}
