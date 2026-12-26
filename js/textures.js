/* Prosedürel dokular: hepsi canvas ya da dizi üzerinde üretilir, dışarıdan görsel yüklenmez. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, hypot, sqrt, exp, floor, clamp, lerp, smooth, rng, fbm } from './utils.js';
import { renderer } from './scene.js';

export const maxAniso = renderer.capabilities.getMaxAnisotropy();
export const makeCanvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
export function asTexture(src, srgb = true, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Döşenebilir gürültü alanı (0..1). */
export const tileNoise = (size, freq, oct) => { const a = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) a[y * size + x] = fbm(x / size * freq, y / size * freq, oct, freq); return a; };
/** Piksel işleviyle doldurulan gri/renkli canvas. */
export const pixelCanvas = (w, h, fn) => makeCanvas(w, h, g => { const im = g.createImageData(w, h), d = im.data;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const c = fn(x, y); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } g.putImageData(im, 0, 0); });
/** Yükseklik alanından normal haritası. */
export const normalCanvas = (H, n, k) => pixelCanvas(n, n, (x, y) => {
  const dx = (H[y * n + (x + n - 1) % n] - H[y * n + (x + 1) % n]) * k, dy = (H[((y + n - 1) % n) * n + x] - H[((y + 1) % n) * n + x]) * k, l = hypot(dx, dy, 1);
  return [(dx / l * .5 + .5) * 255, (-dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255]; });

export const rnd = rng(7);
export const textCanvas = (w, h, bg, fg, text, font) => makeCanvas(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 3); });

/** Canvas'a piksel düzeyinde gürültü ekler: hiçbir yüzey düz renk kalmasın. */
export function grain(g, w, h, amount) { const im = g.getImageData(0, 0, w, h), d = im.data; for (let k = 0; k < d.length; k += 4) { const n = (rnd() + rnd() - 1) * amount; d[k] += n; d[k + 1] += n; d[k + 2] += n * .92; } g.putImageData(im, 0, 0); }

/** Aynı işin hızlısı: hazır gürültü karosu üst üste boyanır. Çok sayıda levha için; pikseller tek tek okunmaz. */
let speck = null;
export function grainFast(g, w, h, amount) { speck ||= makeCanvas(256, 256, c => { const im = c.createImageData(256, 256), d = im.data, r = rng(5); for (let k = 0; k < d.length; k += 4) { const n = r() + r() - 1; d[k] = d[k + 1] = d[k + 2] = n > 0 ? 255 : 0; d[k + 3] = Math.abs(n) * 255; } c.putImageData(im, 0, 0); }); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = Math.min(1, amount / 160); g.fillStyle = g.createPattern(speck, 'repeat'); g.fillRect(0, 0, w, h); g.restore(); }

/** R: iri leke, G: ince leke, B: piksel gürültüsü. Dokusu olmayan yüzeylerin mikro ayrıntısı buradan gelir. */
export const detailTex = (() => { const a = tileNoise(256, 6, 5), b = tileNoise(256, 48, 3); return asTexture(pixelCanvas(256, 256, (x, y) => [a[y * 256 + x] * 255, b[y * 256 + x] * 255, rnd() * 255]), false); })();
export const TRIPLANAR = /* glsl */`
  vec3 triNoise(sampler2D t, vec3 p, vec3 n){ vec3 b = pow(abs(n), vec3(4.)); b /= b.x + b.y + b.z; return texture2D(t, p.zy).rgb * b.x + texture2D(t, p.xz).rgb * b.y + texture2D(t, p.xy).rgb * b.z; }`;
/** Malzemeye yıpranma ekler: renk ve pürüzlülük dünya (ya da local: yerel) konumuna göre çok ölçekli gürültüyle oynar.
    amp: renk oynaması, freq: leke sıklığı (1/m), rough: pürüzlülük oynaması. */
export function weather(mat, { amp = .3, freq = .35, rough = .18, local = false } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDetail: { value: detailTex }, uWear: { value: new THREE.Vector4(amp, freq, rough, local ? 1 : 0) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear; uniform vec4 uWear;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.);\n #ifdef USE_INSTANCING\n q = instanceMatrix * q;\n #endif\n vWear = mix((modelMatrix * q).xyz, position, uWear.w); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWear; uniform vec4 uWear; uniform sampler2D uDetail; ${TRIPLANAR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize(cross(dFdx(vWear), dFdy(vWear))), w1 = triNoise(uDetail, vWear * uWear.y, wn), w2 = triNoise(uDetail, vWear * uWear.y * 7.3, wn);
        float wear = clamp((w1.r - .5) * 2. + (w2.g - .5) * 1.3 + (w2.b - .5) * .3, -1., 1.); diffuseColor.rgb *= 1. + uWear.x * wear;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + uWear.z * wear, .05, 1.);');
  };
  mat.customProgramCacheKey = () => 'weather'; return mat;
}

export function createTextures() {
  const nCoarse = tileNoise(512, 8, 5), nFine = tileNoise(256, 64, 2);

  /** Yol: 13 m × 48 m'lik parça. Güneşte solmuş antrasit asfalt (#2b2e33 çevresi), agrega, cilalı teker yolları, ince çatlak ağı, aşınmış ince çizgiler. */
  const roadTex = asTexture(makeCanvas(1024, 4096, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data, pm = w / 13, pl = h / 48;                // piksel/m: enine, boyuna
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
      const m = x / pm - 6.5, big = nCoarse[(y >> 3) * 512 + (x >> 1)], mid = nCoarse[(y % 512) * 512 + (x * 2 + 77) % 512], fine = nFine[(y % 256) * 256 + x % 256];
      let c = 56 + (big - .5) * 34 + (mid - .5) * 24 + (fine - .5) * 16 + (rnd() - .5) * 18;
      for (const t of [-2.6, -.95, .95, 2.6]) c -= (6 + 7 * big) * exp(-(((m - t) / .36) ** 2));           // teker yolları
      c -= 7 * exp(-(((abs(m) - 1.8) / .3) ** 2)) * mid;                                     // şerit ortasında yağ izi
      const q = rnd(); if (q < .02) c += 30; else if (q > .985) c -= 22;                      // açık agrega ve boşluklar
      d[k] = c * .965; d[k + 1] = c * 1.0; d[k + 2] = c * 1.06; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
    const crack = (x, y, a, n, width, alpha) => { g.beginPath(); g.moveTo(x, y); for (let k = 0; k < n; k++) { a += (rnd() - .5) * 1.0; x += cos(a) * 13; y = clamp(y + sin(a) * 13, 60, h - 60); g.lineTo(x, y); if (n > 10 && rnd() < .13) { const p = [x, y]; g.stroke(); crack(x, y, a + (rnd() < .5 ? 1 : -1), 6, width * .7, alpha); g.beginPath(); g.moveTo(...p); } } g.strokeStyle = `rgba(17,18,20,${alpha})`; g.lineWidth = width; g.stroke(); };
    for (let n = 0; n < 34; n++) crack(w * (.12 + rnd() * .76), 80 + rnd() * (h - 160), rnd() * 6.3, 8 + floor(rnd() * 22), .8 + rnd() * 1.3, .35 + rnd() * .4);
    for (let n = 0; n < 9; n++) { const cx = w * (.5 + (rnd() < .5 ? -1 : 1) * (.07 + rnd() * .15)), cy = 200 + rnd() * (h - 400), R = 26 + rnd() * 44; for (let k = 0; k < 34; k++) { const a = rnd() * 6.3, q = sqrt(rnd()) * R; crack(cx + cos(a) * q, cy + sin(a) * q * 2.4, floor(rnd() * 6) * 1.05, 2 + floor(rnd() * 3), .7 + rnd() * .6, .30 + rnd() * .3); } }          // teker yolunda timsah sırtı çatlaklar
    for (let n = 0; n < 8; n++) { let q = w * (.18 + rnd() * .64), y = 100 + rnd() * (h - 900), a = 1.57; g.strokeStyle = 'rgba(20,20,22,.72)'; g.lineWidth = 5 + rnd() * 3; g.beginPath(); g.moveTo(q, y); for (let k = 0; k < 26 + rnd() * 20; k++) { a = 1.57 + (rnd() - .5) * 1.1; q += cos(a) * 16; y += sin(a) * 16; g.lineTo(q, y); } g.stroke(); }                                // ziftle doldurulmuş boyuna çatlaklar
    for (let n = 0; n < 5; n++) { const y = 300 + rnd() * (h - 600); g.strokeStyle = 'rgba(16,17,19,.55)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + (rnd() - .5) * 7); g.stroke(); }   // enine derz
    const paint = (cx, s0, s1, wm) => { const x0 = floor((cx + 6.5 - wm / 2) * pm), pw = Math.ceil(wm * pm), y0 = floor(s0 * pl), n = floor((s1 - s0) * pl), a = g.getImageData(x0, y0, pw, n), q = a.data;
      for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < pw; x++, k += 4) { const end = min(y, n - y) < 3 ? .5 : 1, side = x === 0 || x === pw - 1 ? .55 : 1;
        const wear = smooth(.34, .60, nCoarse[((y + y0) * 2 % 512) * 512 + ((x + x0) * 5) % 512] * .78 + rnd() * .30) * .72 * end * side; q[k] = lerp(q[k], 186, wear); q[k + 1] = lerp(q[k + 1], 184, wear); q[k + 2] = lerp(q[k + 2], 175, wear); }
      g.putImageData(a, x0, y0); };
    for (let s = 2; s < 48; s += 12) paint(0, s, s + 4, .11);                                  // orta çizgi: 4 m dolu, 8 m boş
    for (let s = 1; s < 48; s += 12) for (const x of [-3.6, 3.6]) paint(x, s, s + 9, .10);     // kenar çizgisi: 9 m dolu, 3 m boş
  }));

  /** Zemin ayrıntısı: köşe renkleriyle çarpılan açık gri doku. */
  const groundTex = asTexture(pixelCanvas(512, 512, (x, y) => { const n = nCoarse[y * 512 + x], f = nFine[(y % 256) * 256 + x % 256], v = 200 + (n - .5) * 175 + (f - .5) * 130 + (rnd() - .5) * 58; return [v, v * .985, v * .955]; }));
  const groundNrm = asTexture(normalCanvas(nCoarse, 512, 9), false);
  const waveNrm = asTexture(normalCanvas(tileNoise(256, 8, 4), 256, 7), false);

  /** Yaprak dokuları DataTexture: saydam pikseller de yeşil kalır, mip kenarları kararmaz. Sol üst köşe gövde için düz beyaz. */
  function foliageTexture(size, avg, draw) {
    const c = makeCanvas(size, size, (g, w, h) => { g.translate(w / 8, h / 8); g.scale(7 / 8, 7 / 8); draw(g, w, h); }), d = c.getContext('2d').getImageData(0, 0, size, size).data, out = new Uint8Array(d);
    for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k += 4) {
      if (x < size / 8 && y < size / 8) { const v = 190 + rnd() * 65; out[k] = out[k + 1] = out[k + 2] = v; out[k + 3] = 255; }
      else if (d[k + 3] < 90) { out[k] = avg[0]; out[k + 1] = avg[1]; out[k + 2] = avg[2]; }
    }
    const t = new THREE.DataTexture(out, size, size); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  const green = (l, warm = 0) => `rgb(${floor(82 * l + 26 * warm)},${floor(90 * l + 15 * warm)},${floor(56 * l + 7 * warm)})`;
  const leafTex = foliageTexture(512, [58, 64, 40], (g, s) => {
    for (let i = 0; i < 1150; i++) { const r = rnd() ** .62 * s * .47, a = rnd() * 6.283, l = .32 + i / 1150 * .62 + rnd() * .2;
      g.save(); g.translate(s / 2 + cos(a) * r, s / 2 + sin(a) * r); g.rotate(rnd() * 6.3); g.fillStyle = green(l, rnd()); g.beginPath(); g.ellipse(0, 0, 9.5, 3.8, 0, 0, 6.3); g.fill(); g.restore(); } });
  const needleTex = foliageTexture(512, [46, 54, 38], (g, s) => {                // dal soldan sağa uzanır
    const twig = (x, y, a, len, w) => { const ex = x + cos(a) * len, ey = y + sin(a) * len; g.strokeStyle = '#4a3a26'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      for (let t = 0; t < 1; t += .02) for (const q of [-1, 1]) { const b = a + q * (.75 + rnd() * .4), l = 27 * (1 - t * .5) * (.6 + rnd() * .5); g.strokeStyle = green(.42 + rnd() * .62, rnd() * .4); g.lineWidth = 2.8; g.beginPath(); g.moveTo(lerp(x, ex, t), lerp(y, ey, t)); g.lineTo(lerp(x, ex, t) + cos(b) * l, lerp(y, ey, t) + sin(b) * l); g.stroke(); } };
    for (let i = 0; i < 9; i++) { const t = i / 9; for (const q of [-1, 1]) twig(s * (.04 + t * .78), s / 2, q * (.95 - t * .35), s * .38 * (1 - t * .62), 2); }
    twig(2, s / 2, 0, s * .95, 5); });
  const frondTex = foliageTexture(512, [78, 80, 50], (g, s) => {
    for (let t = 0; t < 1; t += .0125) for (const q of [-1, 1]) { const x = s * (.03 + t * .90), l = s * .47 * sin(PI * min(1, t * .80 + .20)) * (.86 + rnd() * .2), lean = lerp(.42, 1.05, t) + (rnd() - .5) * .12, ex = x + l * lean * .75, ey = s / 2 + q * l * (1 - t * .25), nx = 3.4 + rnd() * 1.3; if (rnd() < .035) continue;
      g.fillStyle = green(.50 + rnd() * .62, rnd() * 1.1); g.beginPath(); g.moveTo(x - nx, s / 2); g.quadraticCurveTo(lerp(x, ex, .45) - nx, lerp(s / 2, ey, .55), ex, ey); g.quadraticCurveTo(lerp(x, ex, .55) + nx, lerp(s / 2, ey, .45), x + nx, s / 2); g.fill(); }
    g.strokeStyle = '#74694a'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s * .95, s / 2); g.stroke(); });
  const grassTex = foliageTexture(256, [118, 108, 76], (g, s) => {
    for (let i = 0; i < 120; i++) { const f = rnd() + rnd() - 1, x = s * (.5 + f * .17), l = s * (.30 + rnd() * .62) * (1 - abs(f) * .35), ex = x + s * (f * .30 + (rnd() - .5) * .16), dry = rnd() < .55; g.strokeStyle = dry ? green(1.15 + rnd() * .55, 1.6 + rnd()) : green(.75 + rnd() * .5, .5 + rnd()); g.lineWidth = 1.8 + rnd() * 1.4; g.beginPath(); g.moveTo(x, s); g.quadraticCurveTo(x, s - l * .6, ex, s - l); g.stroke();
      if (dry && rnd() < .5) { g.fillStyle = green(1.3 + rnd() * .4, 2); g.beginPath(); g.ellipse(ex, s - l, 3, 9, (ex - x) / 120, 0, 7); g.fill(); } } });
  return { roadTex, groundTex, groundNrm, waveNrm, leafTex, needleTex, frondTex, grassTex };
}

/** Çamurluk arması: sarı kalkan, üstte üç renkli şerit. */
let crestM; export const crestMaterial = () => crestM ||= new THREE.MeshStandardMaterial({ transparent: true, roughness: .35, map: asTexture(makeCanvas(96, 128, g => { g.beginPath(); g.moveTo(6, 8); g.lineTo(90, 8); g.lineTo(88, 74); g.quadraticCurveTo(80, 108, 48, 124); g.quadraticCurveTo(16, 108, 8, 74); g.closePath(); g.fillStyle = '#e2b007'; g.fill(); g.save(); g.clip(); for (const [i, c] of ['#1c7a3a', '#f0f0ea', '#b81a14'].entries()) { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 20); } g.restore(); g.lineWidth = 5; g.strokeStyle = '#17181a'; g.stroke(); g.fillStyle = '#17181a'; g.font = '700 46px Georgia, serif'; g.textAlign = 'center'; g.fillText('F', 48, 78); }), true) });
/** Ayna kolu: gövdenin içinden başlayıp aynanın içinde biten yassı kol; iki ucu da gömülüdür, havada kalamaz. */
export function mirrorArm(from, to, w = .020, bend = .02) { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), m = a.clone().lerp(b, .5); m.y -= bend; const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 10, w, 10), p = g.attributes.position, c = m.z; for (let i = 0; i < p.count; i++) p.setZ(i, c + (p.getZ(i) - c) * 1.9); g.computeVertexNormals(); return g; }

/** Krom şahlanan at arması (saydam zeminde siluet). */
export function horseMaterial() {
  const P = [[38, 8], [46, 2], [50, 10], [60, 16], [68, 30], [66, 44], [76, 50], [88, 40], [96, 22], [90, 8], [104, 18], [108, 38], [98, 56], [86, 66], [88, 82], [78, 98], [84, 116], [76, 134], [64, 134], [70, 116], [62, 100], [58, 90], [52, 106], [38, 116], [34, 128], [24, 128], [28, 108], [42, 96], [46, 76], [38, 66], [22, 68], [12, 80], [4, 76], [16, 60], [34, 54], [22, 46], [8, 50], [6, 42], [24, 36], [40, 42], [46, 30], [40, 24], [26, 30], [20, 24], [32, 14]];
  const map = asTexture(makeCanvas(112, 140, g => { g.clearRect(0, 0, 112, 140); g.fillStyle = '#e4e6e8'; g.beginPath(); P.forEach(([x, y], i) => { const [a, b] = P[(i + 1) % P.length], m = [(x + a) / 2, (y + b) / 2]; if (i) g.quadraticCurveTo(x, y, ...m); else g.moveTo(...m); }); g.closePath(); g.fill(); }));
  return new THREE.MeshStandardMaterial({ map, alphaTest: .5, roughness: .25, metalness: .6 });
}
