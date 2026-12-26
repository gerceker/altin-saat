/* Son işlem zinciri (ıslak yol için kare geçmişi, bloom, hız bulanıklığı, kenar karartma) ve kare hızına göre çözünürlük ayarı. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { max, min, reducedMotion } from './utils.js';
import { renderer, scene, camera } from './scene.js';
import { history } from './wetroad.js';

/** Hıza bağlı radyal bulanıklık; merkez net kalır. */
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 } },
  vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float uBlur; varying vec2 vU;
    void main(){
      vec2 d = vU - vec2(.5, .52); float r = dot(d, d) * 4.; vec3 c = texture2D(tDiffuse, vU).rgb;
      if (uBlur > .001) {
        float k = smoothstep(.22, 1.6, r) * uBlur, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        for (int i = 1; i < 8; i++) c += min(texture2D(tDiffuse, vU - d * k * (float(i) - j) / 7.).rgb, vec3(12.));
        c /= 8.;
      }
      gl_FragColor = vec4(c, 1.);
    }`,
};

/** Renk düzeltme (ekran uzayında, ton eşlemeden sonra): hafif kontrast, serin gölge / ılık ışık, kenar karartma, ince film greni. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 }, uPx: { value: new THREE.Vector2() } }, vertexShader: FINISH.vertexShader,
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float uSeed; uniform vec2 uPx; varying vec2 vU;
    /* Ucuz kenar yumuşatma (FXAA): yalnızca çoklu örnekleme kapalıyken, uPx sıfır değilken çalışır. */
    vec3 soft(vec3 m){ const vec3 L = vec3(.299, .587, .114); float a = dot(texture2D(tDiffuse, vU + vec2(-1., -1.) * uPx).rgb, L), b = dot(texture2D(tDiffuse, vU + vec2(1., -1.) * uPx).rgb, L), c = dot(texture2D(tDiffuse, vU + vec2(-1., 1.) * uPx).rgb, L), d = dot(texture2D(tDiffuse, vU + uPx).rgb, L), e = dot(m, L), lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
      if (hi - lo < max(.04, hi * .12)) return m; vec2 r = vec2(c + d - a - b, a + c - b - d); r = clamp(r / (min(abs(r.x), abs(r.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * uPx;
      vec3 p = .5 * (texture2D(tDiffuse, vU - r / 6.).rgb + texture2D(tDiffuse, vU + r / 6.).rgb), q = p * .5 + .25 * (texture2D(tDiffuse, vU - r * .5).rgb + texture2D(tDiffuse, vU + r * .5).rgb); float l = dot(q, L); return l < lo || l > hi ? p : q; }
    void main(){
      vec3 c = texture2D(tDiffuse, vU).rgb; if (uPx.x > 0.) c = soft(c); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .14);
      float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.02);
      c *= mix(vec3(.985, .998, 1.02), vec3(1.01, 1.0, .985), smoothstep(.08, .75, l));
      vec2 d = vU - .5; c *= 1. - .20 * smoothstep(.12, .62, dot(d, d) * 1.4);
      float g = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(c + g * .022 * (1. - l * .6), 1.);
    }`,
};

/** Sahnenin yarım çözünürlüklü kopyası: rgb = görüntü, a = kameraya uzaklık (m). Islak yol bir sonraki karede yansımasını buradan okur. */
class HistoryPass extends Pass {
  target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNF: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse, tDepth; uniform vec2 uNF; varying vec2 vU; void main(){ float d = texture2D(tDepth, vU).r; gl_FragColor = vec4(min(texture2D(tDiffuse, vU).rgb, vec3(24.)), min(uNF.x * uNF.y / max(uNF.y - d * (uNF.y - uNF.x), 1e-4), 9000.)); }' }));
  constructor() { super(); this.needsSwap = false; this.enabled = false; history.uHist.value = this.target.texture; }
  setSize(w, h) { this.target.setSize(max(w >> 1, 1), max(h >> 1, 1)); }
  render(r, _, read) { const u = this.quad.material.uniforms; u.tDiffuse.value = read.texture; u.tDepth.value = read.depthTexture; u.uNF.value.set(camera.near, camera.far); r.setRenderTarget(this.target); this.quad.render(r); history.ready = true; }
}

/** @param onResize (yükseklikPx); @param onSlow() çözünürlük kısıldığı hâlde yavaşsa çağrılır, kademe düştüyse true döner */
export function createPost(onResize, onSlow) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) })), finish = new ShaderPass(FINISH), grade = new ShaderPass(GRADE), hist = new HistoryPass(), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .14, .5, 1.4);
  for (const p of [new RenderPass(scene, camera), hist, bloom, finish, new OutputPass(), grade]) composer.addPass(p);
  let Q = { res: [1.75, .7], msaa: 4, bloom: true, blur: true, ssr: true }, scale = min(devicePixelRatio || 1, 1.75), frames = 0, time = 0, age = 0, slow = 0, due = false;
  function resize() { const w = max(innerWidth, 1), h = max(innerHeight, 1); renderer.setPixelRatio(scale); renderer.setSize(w, h, false); composer.setPixelRatio(scale); composer.setSize(w, h); if (Q.msaa) grade.uniforms.uPx.value.set(0, 0); else grade.uniforms.uPx.value.set(1 / (w * scale), 1 / (h * scale)); camera.aspect = w / h; camera.updateProjectionMatrix(); onResize(h * scale); }
  addEventListener('resize', resize); resize();
  return {
    get scale() { return scale; },
    /** Kalite kademesi (quality.js). */
    set(q) { Q = q; scale = min(devicePixelRatio || 1, q.res[0]); slow = 0; age = 0; bloom.enabled = q.bloom; finish.enabled = q.blur; if (!q.ssr) { hist.enabled = false; history.ready = false; }
      for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== q.msaa) { t.samples = q.msaa; t.dispose(); } due = true; },
    /** Gece ve yağmurda bloom hafifçe güçlenir; wet: ıslak yol yansıması gerekiyor mu. */
    /** Yükleme ekranında bütün geçişleri bir kez çalıştırır. */
    prime() { hist.enabled = true; composer.render(0); hist.enabled = false; history.ready = false; },
    mood(night, rain, wet) { bloom.strength = .14 + .13 * night + .07 * rain; bloom.radius = .5 + .12 * max(night, rain); bloom.threshold = 1.4 - .35 * night; hist.enabled = Q.ssr && wet > .01; if (!hist.enabled) history.ready = false; },
    render(dt, blur) { if (due) { due = false; resize(); }                                    // tuval boyutlanınca silinir: hemen ardından çizilmeli, yoksa bir kare boş görünür
      finish.uniforms.uBlur.value = blur; grade.uniforms.uSeed.value = reducedMotion ? 0 : Math.random() * 97; composer.render(dt); },
    /** Yarım saniyede bir FPS döndürür; ekran kartı yetişemiyorsa çözünürlüğü kademeli düşürür, sonra kaliteyi. judge(fps): neyin yavaşlattığı (pace.js). */
    measure(raw, judge) {
      frames++; time += raw; age += raw; if (time < .5) return 0; const fps = frames / time; const why = raw < .5 ? judge(fps) : ''; slow = why && age > 4 ? slow + 1 : 0; frames = time = 0;
      if (slow >= 4) { slow = 0; if (why === 'cpu') { onSlow(); return fps; } const floor = Q.res[1]; if (scale <= min(1, Q.res[0]) * .9 && onSlow()) return fps; if (scale > floor) { scale = max(floor, scale * .85); due = true; } }
      return fps; },
  };
}
