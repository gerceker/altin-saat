/* PBR yüzey takımları: her yüzey tek bir yükseklik alanından üretilir; renk, normal ve pürüzlülük haritaları aynı taşı, aynı çatlağı gösterir.
   "Oran" dokuları doğrusaldır ve ortalaması 0,5'tir: altındaki rengi ×2 ile çarpar, genel parlaklığı değiştirmez. */
import { PI, sin, cos, min, max, hypot, sqrt, floor, clamp, lerp, smooth, rng } from './utils.js';
import { asTexture, makeCanvas, tileNoise } from './textures.js';

/** Döşenebilir yüzey tuvali: yükseklik (piksel), renk ve pürüzlülük dizileri. */
class Field {
  constructor(size, seed) { this.S = size; this.h = new Float32Array(size * size); this.c = new Float32Array(size * size * 3); this.q = new Float32Array(size * size); this.r = rng(seed); }
  /** fn(x, y, out) → out: [yükseklik, r, g, b, pürüzlülük] */
  fill(fn) { const { S, h, c, q } = this, o = [0, 0, 0, 0, 0]; for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { fn(x, y, o); h[k] = o[0]; c[k * 3] = o[1]; c[k * 3 + 1] = o[2]; c[k * 3 + 2] = o[3]; q[k] = o[4]; } return this; }
  /** Eliptik çakıl tanesi: kubbe biçimli, dibinde temas karartısı. */
  stone(x, y, a, b, rot, height, tone, rough) {
    const { S, h, c, q } = this, M = S - 1, R = Math.ceil(max(a, b) * 1.25), ca = cos(rot), sa = sin(rot), X = floor(x), Y = floor(y), base = h[(Y & M) * S + (X & M)] - height * .25;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = (i * ca + j * sa) / a, v = (j * ca - i * sa) / b, d = u * u + v * v; if (d > 1.5) continue; const k = ((Y + j) & M) * S + ((X + i) & M);
      if (d >= 1) { const m = .80 + .4 * (d - 1); c[k * 3] *= m; c[k * 3 + 1] *= m; c[k * 3 + 2] *= m; continue; }
      const z = base + height * sqrt(1 - d); if (z <= h[k]) continue; h[k] = z; const s = .74 + .30 * (1 - d); c[k * 3] = tone[0] * s; c[k * 3 + 1] = tone[1] * s; c[k * 3 + 2] = tone[2] * s; q[k] = rough; } }
  /** Kıvrılan ince çizgi: çatlak (dh < 0) ya da kuru ot/dal (dh > 0). */
  line(x, y, a, len, bend, width, dh, tone, mixK, rough) {
    const { S, h, c, q } = this, M = S - 1, w = Math.ceil(width); for (let n = 0; n < len; n++) { a += (this.r() - .5) * bend; x += cos(a); y += sin(a); const X = floor(x), Y = floor(y);
      for (let j = -w; j <= w; j++) for (let i = -w; i <= w; i++) { const f = clamp(width + .5 - hypot(X + i + .5 - x, Y + j + .5 - y), 0, 1); if (!f) continue; const k = ((Y + j) & M) * S + ((X + i) & M), m = f * mixK; h[k] += dh * f * .5; for (let e = 0; e < 3; e++) c[k * 3 + e] = lerp(c[k * 3 + e], tone[e], m); q[k] = lerp(q[k], rough, m); } } }
  /** @param ratio oran dokusu mu; @param k normal gücü */
  maps(ratio, k, tile) {
    const { S, h, c, q } = this, M = S - 1; let mean = 0; if (ratio) { for (let i = 0; i < c.length; i++) mean += c[i]; mean = .5 / (mean / c.length) * 255; } else mean = 1;
    const make = f => asTexture(makeCanvas(S, S, g => { const im = g.createImageData(S, S), d = im.data; for (let n = 3; n < d.length; n += 4) d[n] = 255; f(d); g.putImageData(im, 0, 0); }), false);
    const map = make(d => { for (let n = 0, m = 0; n < d.length; n += 4, m += 3) { d[n] = c[m] * mean; d[n + 1] = c[m + 1] * mean; d[n + 2] = c[m + 2] * mean; } }); if (!ratio) map.colorSpace = 'srgb';
    const normal = make(d => { for (let y = 0, n = 0; y < S; y++) { const u = ((y - 1) & M) * S, v = ((y + 1) & M) * S, w = y * S; for (let x = 0; x < S; x++, n += 4) { const dx = (h[w + ((x - 1) & M)] - h[w + ((x + 1) & M)]) * .5 * k, dy = (h[u + x] - h[v + x]) * .5 * k, l = 127.5 / sqrt(dx * dx + dy * dy + 1); d[n] = dx * l + 127.5; d[n + 1] = 127.5 - dy * l; d[n + 2] = l + 127.5; } } });
    const rough = make(d => { for (let n = 0, m = 0; n < d.length; n += 4, m++) d[n] = d[n + 1] = d[n + 2] = q[m] * 255; });
    for (const t of [map, normal, rough]) t.anisotropy = min(t.anisotropy, 8); return { map, normal, rough, tile };
  }
}

export function createSurfaces() {
  const A = tileNoise(256, 6, 5), B = tileNoise(512, 48, 3);
  /** Gürültü okuyucuları (0..1): lo iri leke (yumuşak), hi ince pürüz. */
  const lo = (S, x, y) => { const u = x / S * 256, v = y / S * 256, i = floor(u), j = floor(v), a = u - i, b = v - j, i1 = (i + 1) & 255, j1 = ((j + 1) & 255) * 256, j0 = (j & 255) * 256, i0 = i & 255; return lerp(lerp(A[j0 + i0], A[j0 + i1], a), lerp(A[j1 + i0], A[j1 + i1], a), b); };
  const hi = (x, y) => B[(y & 511) * 512 + (x & 511)];

  /* Asfalt (2,1 m): zift bağlayıcı içinde 3-9 mm agrega, boşluklar, kılcal çatlaklar */
  const asphalt = (() => { const f = new Field(1024, 501), { r } = f;
    f.fill((x, y, o) => { const n = hi(x, y), m = lo(1024, x, y), c = .30 + (n - .5) * .22 + (m - .5) * .16 + (r() - .5) * .07; o[0] = n * 2.2 + m * 2; o[1] = c * .97; o[2] = c; o[3] = c * 1.04; o[4] = .93; });
    for (let i = 0; i < 30000; i++) { const a = 1.5 + r() ** 2 * 3.6, t = .30 + r() ** 1.6 * .52, w = (r() - .45) * .12; f.stone(r() * 1024, r() * 1024, a, a * (.62 + r() * .38), r() * PI, a * .55, [t * (1 + w), t, t * (1 - w)], .76 + r() * .16); }
    for (let i = 0; i < 4200; i++) { const a = 1 + r() * 2.2, x = floor(r() * 1024), y = floor(r() * 1024); for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { if (u * u + v * v > a * a) continue; const k = ((y + v) & 1023) * 1024 + ((x + u) & 1023); f.h[k] -= 1.6; f.q[k] = .98; for (let e = 0; e < 3; e++) f.c[k * 3 + e] *= .5; } }                          // dökülmüş tane boşlukları
    for (let i = 0; i < 7; i++) f.line(r() * 1024, r() * 1024, r() * 6.3, 160 + r() * 300, .55, .8, -2.4, [.10, .10, .11], .8, .98);
    return f.maps(true, .85, 2.1); })();

  /* Banket çakılı (2,6 m): toz ve kum üstünde kum tanesinden yumruğa kadar taşlar */
  const gravel = (() => { const f = new Field(1024, 502), { r } = f, tones = [[132, 126, 117], [118, 108, 96], [146, 134, 116], [104, 98, 92], [126, 106, 88], [158, 150, 138]];
    f.fill((x, y, o) => { const n = hi(x, y), m = lo(1024, x, y), c = .66 + (n - .5) * .5 + (m - .5) * .5 + (r() - .5) * .16; o[0] = n * 3 + m * 7; o[1] = 118 * c; o[2] = 107 * c; o[3] = 92 * c; o[4] = .97; });
    const put = (count, a0, a1) => { for (let i = 0; i < count; i++) { const a = a0 + r() ** 2 * (a1 - a0), t = tones[floor(r() * 6)], v = .72 + r() * .42; f.stone(r() * 1024, r() * 1024, a, a * (.58 + r() * .42), r() * PI, a * .8, [t[0] * v, t[1] * v, t[2] * v], .82 + r() * .14); } };
    put(17000, 1.2, 3.4); put(5200, 3, 7.5); put(520, 7, 15); put(3500, 1, 2.4); return f.maps(false, .8, 2.6); })();

  /* Toprak (3,8 m): ufalanmış toprak, seyrek taş, kuru ot sapları, kuruma çatlakları */
  const soil = (() => { const f = new Field(1024, 503), { r } = f;
    f.fill((x, y, o) => { const n = hi(x, y), m = lo(1024, x, y), c = .50 + (n - .5) * .46 + (m - .5) * .42 + (r() - .5) * .14; o[0] = n * 4 + m * 12; o[1] = c * 1.05; o[2] = c; o[3] = c * .90; o[4] = .96; });
    for (let i = 0; i < 12000; i++) { const a = 1 + r() ** 2 * 2.8, v = .34 + r() * .36; f.stone(r() * 1024, r() * 1024, a, a * (.6 + r() * .4), r() * PI, a * .7, [v * 1.06, v, v * .88], .97); }
    for (let i = 0; i < 26; i++) f.line(r() * 1024, r() * 1024, r() * 6.3, 60 + r() * 160, .9, 1, -3, [.16, .14, .12], .7, .98);
    for (let i = 0; i < 1500; i++) { const a = 1.8 + r() ** 2.4 * 6.5, v = .55 + r() * .4; f.stone(r() * 1024, r() * 1024, a, a * (.6 + r() * .4), r() * PI, a * .75, [v * 1.02, v, v * .94], .86); }
    for (let i = 0; i < 5200; i++) { const dry = r() < .68, v = .75 + r() * .5; f.line(r() * 1024, r() * 1024, r() * 6.3, 9 + r() * 26, .16, .55 + r() * .4, 1.6, dry ? [.86 * v, .76 * v, .50 * v] : [.26 * v, .25 * v, .15 * v], .8, .95); }
    return f.maps(true, .75, 3.8); })();

  /* Sıva (2,4 m): mala izleri, ince kum, kılcal çatlak */
  const plaster = (() => { const f = new Field(512, 504), { r } = f;
    f.fill((x, y, o) => { const n = hi(x, y), m = lo(512, x, y), c = .5 + (m - .5) * .16 + (n - .5) * .10 + (r() - .5) * .035; o[0] = n * 2.4 + m * 5 + r() * .5; o[1] = o[2] = o[3] = c; o[4] = .93; });
    for (let i = 0; i < 60; i++) f.line(r() * 512, r() * 512, r() * 6.3, 20 + r() * 50, .08, 4, .12, [.52, .52, .52], .25, .93);
    for (let i = 0; i < 5; i++) f.line(r() * 512, r() * 512, r() * 6.3, 50 + r() * 120, .32, .5, -2, [.30, .29, .27], .6, .97); return f.maps(true, .55, 2.4); })();

  /* Alaturka kiremit (2,1 m × 2,1 m): 10 sıra oluk, 6 bindirme; her kiremitin rengi farklı */
  const tiles = (() => { const f = new Field(1024, 505), { r } = f, C = 10, R = 6, tint = Array.from({ length: C * R }, () => { const v = .74 + r() * .46, t = r(); return t < .12 ? [118 * v, 84 * v, 66 * v] : t < .24 ? [176 * v, 124 * v, 92 * v] : [158 * v, 92 * v, 64 * v]; });
    return f.fill((x, y, o) => { const u = x / 1024 * C, cx = floor(u), pu = (u - cx) * 2 - 1, v = y / 1024 * R, wob = (hi(cx * 37, 11) - .5) * .12, cy = floor(v + wob + R) % R, pv = (v + wob + R) % 1, t = tint[cy * C + cx], dome = sqrt(max(0, 1 - (pu / .84) ** 2)), n = hi(x, y), m = lo(1024, x, y);          // pv: 0 üst (gömülü) → 1 alt kenar
      const lip = smooth(0, .035, pv), edge = smooth(1, .985, pv); o[0] = dome * 26 * edge + pv * 10 * lip + n * 1.6; const s = (.45 + .55 * smooth(0, .45, dome)) * (.55 + .45 * smooth(0, .09, pv)) * (.80 + .4 * n) * (.82 + .36 * m), moss = smooth(.56, .74, m + (n - .5) * .2) * (1 - dome * .5) * .45;
      o[1] = lerp(t[0] * s, 74, moss); o[2] = lerp(t[1] * s, 72, moss); o[3] = lerp(t[2] * s, 56, moss); o[4] = .86 + moss * .1; }).maps(false, .8, 2.1); })();

  /* Moloz taş duvar (2,2 m): derzli, düzensiz taşlar */
  const masonry = (() => { const f = new Field(512, 506), { r } = f, G = 7, pts = Array.from({ length: G * G }, () => { const v = .62 + r() * .5, w = (r() - .5) * .16; return [r() * .8 + .1, r() * .8 + .1, 150 * v * (1 + w), 141 * v, 126 * v * (1 - w), r() * 5]; });
    return f.fill((x, y, o) => { const n = hi(x, y), m = lo(512, x, y), u = x / 512 * G + (m - .5) * .5, v = y / 512 * G * 1 + (n - .5) * .16, i = floor(u), j = floor(v); let a = 9, b = 9, p = null;
      for (let q = -1; q <= 1; q++) for (let e = -1; e <= 1; e++) { const t = pts[((j + q + G) % G) * G + (i + e + G) % G], d = hypot(i + e + t[0] - u, (j + q + t[1] - v) * 1.35); if (d < a) { b = a; a = d; p = t; } else if (d < b) b = d; }
      const k = smooth(.05, .16, b - a), s = .72 + .5 * n; o[0] = k * (9 + p[5]) + n * 4; o[1] = lerp(108 * s, p[2] * s, k); o[2] = lerp(101 * s, p[3] * s, k); o[3] = lerp(90 * s, p[4] * s, k); o[4] = .94; }).maps(false, .7, 2.2); })();

  return { asphalt, gravel, soil, plaster, tiles, masonry };
}

/** Eksen örneklemesi: dünya konumu p, dünya normali n. Yatay düzlem + baskın dikey düzlem okunur (üç yerine iki doku okuması); türevler seçimden önce alınır, sınırda dikiş oluşmaz. */
export const TRI = /* glsl */`
  vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(4.)); return w / (w.x + w.y + w.z); }
  vec4 triS(sampler2D t, vec3 p, vec3 w){ vec3 dx = dFdx(p), dy = dFdy(p); bool a = w.x > w.z; return textureGrad(t, a ? p.zy : p.xy, a ? dx.zy : dx.xy, a ? dy.zy : dy.xy); }
  vec3 triC(sampler2D t, vec3 p, vec3 w){ return mix(triS(t, p, w).rgb, texture2D(t, p.xz).rgb, w.y); }
  vec3 triN(sampler2D t, vec3 p, vec3 w){ vec2 a = texture2D(t, p.xz).xy * 2. - 1., b = triS(t, p, w).xy * 2. - 1.; return vec3(a.x, 0., a.y) * w.y + (w.x > w.z ? vec3(0., b.y, b.x) : vec3(b.x, b.y, 0.)) * (1. - w.y); }`;
