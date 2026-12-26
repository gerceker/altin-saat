/* Araba boyası: renk, kaplama (yüzey) ve desen ayrı ayrı seçilir. Hepsi tek malzemede, tek gölgelendiricide durur; seçim yalnızca sayıları değiştirir, sürüşte derleme olmaz.
   Görünüm "renk.kaplama.desen.desenRengi" biçiminde bir yazı olarak saklanır. */
import * as THREE from 'three';
import { detailTex, TRIPLANAR } from './textures.js';

/** Kaplamalar. Rengin kendi kaplaması (fin) seçiliyse rengin elle ayarlanmış değerleri (mat) kullanılır, değilse buradakiler. lift: rengi beyaza yaklaştırma payı (krom koyu renkte simsiyah görünmesin). */
export const FINISHES = [
  { id: 'gloss', name: 'Parlak', flake: .06, gloss: .85, dust: .3, mat: { envMapIntensity: 1.2, metalness: .05, roughness: .25, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'metal', name: 'Metalik', flake: .6, gloss: .9, dust: .3, mat: { envMapIntensity: 1.15, metalness: .6, roughness: .28, clearcoat: 1, clearcoatRoughness: .04 } },
  { id: 'matte', name: 'Mat', flake: 0, gloss: 0, dust: .3, mat: { envMapIntensity: .9, metalness: 0, roughness: .58, clearcoat: .001, clearcoatRoughness: .6 } },      // vernik sıfır olsa gölgelendirici değişirdi
  { id: 'chrome', name: 'Krom', pure: .8, flake: 0, gloss: 0, dust: .12, lift: .06, mat: { envMapIntensity: 1.7, metalness: 1, roughness: .07, clearcoat: .001, clearcoatRoughness: .05 } },
];

/** Renkler. hex: boya, sw: menüdeki karşılığı, only: yalnızca o aracın fabrika rengi. */
export const COLORS = [
  { id: 'model', name: 'Modelin kendi siyahı', only: 'rx7', hex: 0x17181a, sw: '#222427', fin: 'gloss', flake: 0, gloss: .7, mat: { envMapIntensity: 1.15, metalness: 0, roughness: .11, clearcoat: 1, clearcoatRoughness: .03 } },
  { id: 'modelSf90', name: 'Modelin kendi beyazı', only: 'sf90', hex: 0xc4c7ca, sw: '#dfe2e5', fin: 'gloss', flake: 0, gloss: .8, dust: .25, mat: { envMapIntensity: 1, metalness: .05, roughness: .22, clearcoat: 1, clearcoatRoughness: .03 } },
  { id: 'hemi', name: 'Hemi Orange', only: 'charger', hex: 0xc64a08, sw: '#d2491a', fin: 'gloss', flake: 0, gloss: .8, mat: { envMapIntensity: 1, metalness: .05, roughness: .26, clearcoat: 1, clearcoatRoughness: .04 } },
  { id: 'viper', name: 'Viper Red', only: 'viper', hex: 0xa30506, sw: '#b3120e', fin: 'gloss', flake: .15, gloss: .9, mat: { envMapIntensity: 1, metalness: .15, roughness: .28, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'velocity', name: 'Velocity Yellow', only: 'corvette', hex: 0xd99a00, sw: '#e0a800', fin: 'gloss', flake: .1, gloss: .8, mat: { envMapIntensity: 1, metalness: .05, roughness: .25, clearcoat: 1, clearcoatRoughness: .04 } },
  { id: 'azzurro', name: 'Azzurro', only: 'modena', hex: 0x54788f, sw: '#6a8ea5', fin: 'gloss', flake: .3, gloss: .8, mat: { envMapIntensity: 1.1, metalness: .3, roughness: .26, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'mica', name: 'Velocity Red', only: 'rx8', hex: 0x7a0608, sw: '#98120f', fin: 'gloss', flake: .3, gloss: .9, mat: { envMapIntensity: 1.1, metalness: .3, roughness: .27, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'kopi', name: 'Modelin kendi altını', only: 'db11', hex: 0x9d8436, sw: '#a88f42', fin: 'gloss', flake: .5, gloss: .9, mat: { envMapIntensity: 1.1, metalness: .55, roughness: .28, clearcoat: 1, clearcoatRoughness: .03 } },
  { id: 'rosso', name: 'Rosso Corsa', hex: 0x8a0001, sw: '#a8180f', fin: 'gloss', flake: .10, gloss: 1, mat: { envMapIntensity: 1, metalness: .25, roughness: .30, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'fuoco', name: 'Rosso Fuoco', hex: 0x9c0602, sw: '#c42a18', fin: 'metal', flake: .55, gloss: 1, mat: { envMapIntensity: 1.1, metalness: .62, roughness: .27, clearcoat: 1, clearcoatRoughness: .025 } },
  { id: 'bordo', name: 'Bordo', hex: 0x3f0610, sw: '#571019' },
  { id: 'papaya', name: 'Papaya turuncu', hex: 0xdc5a06, sw: '#ee6f17' },
  { id: 'sari', name: 'Giallo sarı', hex: 0xe6ac00, sw: '#f5c211' },
  { id: 'limon', name: 'Limon sarısı', hex: 0xd2d312, sw: '#dfe02e' },
  { id: 'fistik', name: 'Fıstık yeşili', hex: 0x58a510, sw: '#6cbb22' },
  { id: 'zumrut', name: 'Zümrüt yeşili', hex: 0x05663c, sw: '#0b7d4c' },
  { id: 'yaris', name: 'Yarış yeşili', hex: 0x062a19, sw: '#0d3d26' },
  { id: 'zeytin', name: 'Zeytin yeşili', hex: 0x3f4323, sw: '#535831' },
  { id: 'turkuaz', name: 'Turkuaz', hex: 0x07898c, sw: '#129fa2' },
  { id: 'gok', name: 'Gök mavisi', hex: 0x5a9fcb, sw: '#74b4dc' },
  { id: 'mavi', name: 'Yarış mavisi', hex: 0x0a3fb4, sw: '#1450cd' },
  { id: 'navy', name: 'Koyu lacivert', hex: 0x18243c, sw: '#25324a', fin: 'metal', flake: 1, gloss: 0, dust: 1, mat: { envMapIntensity: 1.1, metalness: .82, roughness: .29, clearcoat: 1, clearcoatRoughness: .08 } },
  { id: 'mor', name: 'Mor', hex: 0x3d1478, sw: '#52209a' },
  { id: 'lila', name: 'Lila', hex: 0x8f7dbd, sw: '#a493d0' },
  { id: 'pembe', name: 'Pembe', hex: 0xcf3f82, sw: '#e2559a' },
  { id: 'beyaz', name: 'Kutup beyazı', hex: 0xd4d6d8, sw: '#f1f2f3' },
  { id: 'krem', name: 'Krem', hex: 0xc4b48f, sw: '#ddcfac' },
  { id: 'altin', name: 'Altın', hex: 0xb27f24, sw: '#c89838' },
  { id: 'bronz', name: 'Bronz', hex: 0x64422a, sw: '#7d5639' },
  { id: 'gumus', name: 'Gümüş', hex: 0x9da2a8, sw: '#b9bec4' },
  { id: 'nardo', name: 'Çimento grisi', hex: 0x6e7376, sw: '#868b8f' },
  { id: 'ash', name: 'Koyu gri', hex: 0x4b4f54, sw: '#666b71', fin: 'metal', flake: 1, gloss: 0, dust: 1, mat: { envMapIntensity: 1.1, metalness: .80, roughness: .33, clearcoat: 1, clearcoatRoughness: .12 } },
  { id: 'graphite', name: 'Grafit', hex: 0x3f4348, sw: '#4b5056', fin: 'metal', flake: 1, gloss: 0, dust: 1, mat: { envMapIntensity: 1.1, metalness: .85, roughness: .30, clearcoat: 1, clearcoatRoughness: .09 } },
  { id: 'smoke', name: 'Füme', hex: 0x292725, sw: '#35312e', fin: 'metal', flake: 1, gloss: 0, dust: 1, mat: { envMapIntensity: 1.1, metalness: .90, roughness: .26, clearcoat: 1, clearcoatRoughness: .10 } },
  { id: 'siyah', name: 'Piyano siyahı', hex: 0x070809, sw: '#101113' },
];

/** Desenler; sıra gölgelendiricideki numaradır. css: menüdeki küçük resim (--a gövde, --b desen rengi). solo: desen rengi seçilmez. */
export const PATTERNS = [
  { id: 'plain', name: 'Düz', solo: true, css: 'var(--a)' },
  { id: 'twin', name: 'Çift şerit', css: 'linear-gradient(90deg,var(--a) 28%,var(--b) 28% 44%,var(--a) 44% 56%,var(--b) 56% 72%,var(--a) 72%)' },
  { id: 'single', name: 'Tek kalın şerit', css: 'linear-gradient(90deg,var(--a) 33%,var(--b) 33% 67%,var(--a) 67%)' },
  { id: 'offset', name: 'Yandan şerit', css: 'linear-gradient(90deg,var(--a) 18%,var(--b) 18% 36%,var(--a) 36% 43%,var(--b) 43% 50%,var(--a) 50%)' },
  { id: 'rocker', name: 'Yan etek şeridi', css: 'linear-gradient(0deg,var(--a) 16%,var(--b) 16% 40%,var(--a) 40% 48%,var(--b) 48% 56%,var(--a) 56%)' },
  { id: 'split', name: 'İki ton', css: 'linear-gradient(0deg,var(--b) 48%,var(--a) 48%)' },
  { id: 'fade', name: 'Renk geçişi', css: 'linear-gradient(90deg,var(--a) 15%,var(--b) 88%)' },
  { id: 'slash', name: 'Çapraz bantlar', css: 'linear-gradient(115deg,var(--a) 34%,var(--b) 34% 54%,var(--a) 54% 61%,var(--b) 61% 70%,var(--a) 70% 76%,var(--b) 76% 80%,var(--a) 80%)' },
  { id: 'check', name: 'Dama', css: 'conic-gradient(var(--b) 25%,var(--a) 0 50%,var(--b) 0 75%,var(--a) 0) 0 0/16px 16px' },
  { id: 'hex', name: 'Petek', css: 'radial-gradient(circle,var(--b) 44%,transparent 50%) 0 0/12px 12px,var(--a)' },
  { id: 'camo', name: 'Kamuflaj', css: 'radial-gradient(ellipse 11px 7px at 24% 30%,var(--b) 98%,transparent),radial-gradient(ellipse 9px 6px at 78% 66%,var(--b) 98%,transparent),radial-gradient(ellipse 13px 6px at 62% 14%,color-mix(in srgb,var(--a),#000 50%) 98%,transparent),radial-gradient(ellipse 11px 6px at 26% 84%,color-mix(in srgb,var(--a),var(--b)) 98%,transparent),var(--a)' },
  { id: 'carbon', name: 'Karbon kaput ve tavan', solo: true, css: 'conic-gradient(#3b3e42 25%,#17181a 0 50%,#3b3e42 0 75%,#17181a 0) 0 0/6px 6px' },
];
export const ACCENTS = ['beyaz', 'siyah', 'gumus', 'altin', 'rosso', 'papaya', 'sari', 'fistik', 'mavi', 'pembe'];

const byId = (list, id) => list.find(e => e.id === id), STOCK = { rx7: 'model', sf90: 'modelSf90', charger: 'hemi', viper: 'viper', corvette: 'velocity', modena: 'azzurro', rx8: 'mica', db11: 'kopi' };
/** Önceki sürümde saklanan sıra numaraları. */
const OLD = ['rosso.gloss', 'graphite.metal', 'navy.metal', 'smoke.metal', 'ash.metal.twin.siyah', 'fuoco.metal', 'model.gloss', 'modelSf90.gloss', 'hemi.gloss', 'viper.gloss', 'velocity.gloss'];
export const colorsOf = car => COLORS.filter(c => !c.only || c.only === car);
/** Saklanan görünümü okur; eksik, bozuk ya da başka araca ait seçimler aracın fabrika boyasına döner. */
export function readLook(v, car) {
  const old = typeof v === 'number', stock = car === 'viper' && (old && v !== 4 || !v) ? 'twin' : '', [c, f, p = stock, s] = String(old ? OLD[v] : v ?? '').split('.'), color = colorsOf(car).find(e => e.id === c) || byId(COLORS, STOCK[car] || 'rosso'); let accent = ACCENTS.includes(s) ? s : 'beyaz'; if (accent === color.id) accent = accent === 'beyaz' ? 'siyah' : 'beyaz';           // desen gövdeyle aynı renkte kaybolmasın
  return { color, finish: byId(FINISHES, f) || byId(FINISHES, color.fin || 'gloss'), pattern: byId(PATTERNS, p) || PATTERNS[0], accent: byId(COLORS, accent) };
}
export const writeLook = L => [L.color.id, L.finish.id, L.pattern.id, L.accent.id].join('.');
/** Görünümün bir bölümünü değiştirir. change: { color, finish, pattern, accent } kimlikleri */
export function changeLook(v, car, change) { const L = readLook(v, car), id = k => change[k] ?? L[k].id; return writeLook(readLook([id('color'), id('finish'), id('pattern'), id('accent')].join('.'), car)); }
export const lookName = L => [L.color.name, L.finish.name.toLocaleLowerCase('tr'), L.pattern.id === 'plain' ? '' : L.pattern.name.toLocaleLowerCase('tr')].filter(Boolean).join(', ');

/** Boya malzemesi (gövdenin yerel konumundan, UV gerekmeden): metal pulları, alt kenarda yol tozu ve temas karartısı, desen.
    Gövdeden ayrı duran parça (açılır far kapağı) gövdedeki yerini aShift özniteliğiyle bildirir; olmayan ağda sıfırdır. */
export function createPaint() {
  const U = { uDetail: { value: detailTex }, uAccent: { value: new THREE.Color() }, uPattern: { value: 0 }, uBox: { value: new THREE.Vector4(-2.2, 2.2, .1, 1.2) }, uFlake: { value: 0 }, uGloss: { value: 0 }, uDust: { value: 0 }, uPure: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial(), white = new THREE.Color(1, 1, 1); m.isPaint = true;
  /** box: gövdenin sınırları (Box3), shift: modelin boyuna kaydırılması, drawn: deseni boya çizsin mi; desenler araca oranla yerleşir */
  m.setLook = (L, box, shift = 0, drawn = true) => { const own = L.finish.id === (L.color.fin || '') && L.color.mat, F = own ? L.color : L.finish, tint = (c, k) => c.lerp(white, k || 0), lift = own ? 0 : L.finish.lift;
    const { envMapIntensity, metalness, roughness, clearcoat, clearcoatRoughness } = F.mat; Object.assign(m, { envMapIntensity, metalness, roughness, clearcoat, clearcoatRoughness }); tint(m.color.set(L.color.hex), lift); tint(U.uAccent.value.set(L.accent.hex), lift);
    U.uPattern.value = drawn ? PATTERNS.indexOf(L.pattern) : 0; U.uFlake.value = (F.flake ?? 0) * .2; U.uGloss.value = F.gloss ?? 0; U.uDust.value = F.dust ?? .3; U.uPure.value = F.pure || 0; if (box) U.uBox.value.set(box.min.z - shift, box.max.z - shift, box.min.y, box.max.y); };
  m.setLook(readLook('', 'f40'));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aShift; varying vec3 vP, vNo, vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal; vQ = position + aShift;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vNo, vQ; uniform sampler2D uDetail; uniform vec3 uAccent; uniform vec4 uBox; uniform int uPattern; uniform float uFlake, uGloss, uDust, uPure; ${TRIPLANAR}
      vec3 flake(vec3 c){ c = fract(c * vec3(.1031, .1030, .0973)); c += dot(c, c.yxz + 33.33); return fract((c.xxy + c.yxx) * c.zyx) - .5; }
      float band(float x, float a, float b){ float w = fwidth(x) * .75 + 1e-4; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
      float cell(vec3 p){ return flake(p + 300.).x + .5; }
      float lumps(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
        return mix(mix(mix(cell(i), cell(i + e.yxx), f.x), mix(cell(i + e.xyx), cell(i + e.yyx), f.x), f.y), mix(mix(cell(i + e.xxy), cell(i + e.yxy), f.x), mix(cell(i + e.xyy), cell(i + e.yyy), f.x), f.y), f.z); }
      /* Desen. u: burundan (0) kuyruğa (1), h: alttan üste; c düzlemsel desenlerin yüzeye en yakın düzlemdeki konumu */
      void livery(inout vec3 col, inout float metal, inout float rough){ if (uPattern == 0) return;
        float u = (vQ.z - uBox.x) / (uBox.y - uBox.x), h = (vQ.y - uBox.z) / (uBox.w - uBox.z), sx = abs(vQ.x), k = 0.; vec3 n = abs(normalize(vNo)); vec2 c = n.x > max(n.y, n.z) ? vQ.zy : n.y > n.z ? vQ.zx : vQ.xy;
        if (uPattern == 1) k = band(sx, .055, .225);
        else if (uPattern == 2) k = band(sx, -1., .21) + band(sx, .235, .25);
        else if (uPattern == 3) k = band(vQ.x, -.50, -.28) + band(vQ.x, -.24, -.20);
        else if (uPattern == 4) k = (band(h, .17, .29) + band(h, .315, .335)) * smoothstep(.45, .6, n.x);
        else if (uPattern == 5) k = band(h - .07 * u, -9., .42);
        else if (uPattern == 6) k = smoothstep(.22, .88, u);
        else if (uPattern == 7) { float d = vQ.z + vQ.y * .75; k = band(d, .42, .82) + band(d, .92, 1.08) + band(d, 1.17, 1.24); }
        else if (uPattern == 8) { vec2 g = c / .15, w = fwidth(g) + 1e-4, t = clamp((abs(fract(g * .5) - .5) - .25) / w * 2., -.5, .5); float a = .5 - 2. * t.x * t.y; k = mix(a, .5, smoothstep(.4, 1., max(w.x, w.y))) * smoothstep(.42, .62, u); }
        else if (uPattern == 9) { vec2 r = vec2(1., 1.7320508), g = c / .13, a = mod(g, r) - r * .5, b = mod(g - r * .5, r) - r * .5, q = abs(dot(a, a) < dot(b, b) ? a : b); float d = max(q.x, dot(q, r * .5)), w = fwidth(length(c)) / .13 + .01, s = .5 * smoothstep(.12, .95, u); k = (1. - smoothstep(s - w, s + w, d)) * step(.02, s); }
        else if (uPattern == 10) { vec3 g = vQ * vec3(2.6, 4.2, 2.1); float a = lumps(g) * .7 + lumps(g * 2.7 + 9.) * .3, b = lumps(g * 1.1 + 31.) * .7 + lumps(g * 2.9 + 57.) * .3, w = .012; col = mix(col, col * .38, smoothstep(.55 - w, .55 + w, b)); col = mix(col, mix(col, uAccent, .5), smoothstep(.47 - w, .47 + w, a)); k = smoothstep(.57 - w, .57 + w, a); }
        else { float top = smoothstep(.62, .72, n.y) * smoothstep(.38, .42, h); vec2 g = c / .011; float w = max(fwidth(g.x), fwidth(g.y)), t = mod(floor(g.x) + floor(g.y), 4.) < 2. ? 1. : 0.; t = mix(t, .5, smoothstep(.25, .8, w)); col = mix(col, mix(vec3(.006), vec3(.035), t), top); metal = mix(metal, .35, top); rough = mix(rough, .34, top); return; }
        col = mix(col, uAccent, clamp(k, 0., 1.)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float liveryMetal = metalness, liveryRough = roughness; livery(diffuseColor.rgb, liveryMetal, liveryRough);
        vec3 d1 = triNoise(uDetail, vQ * .9, vNo), d2 = triNoise(uDetail, vQ * 6., vNo);
        float dust = smoothstep(.60, .14, vQ.y + (d1.r - .5) * .55) * (.45 + .55 * d2.g) + smoothstep(.55, .8, d1.r) * .05; dust *= uDust;      // eteklerde toz
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.155, .142, .124), clamp(dust * .22, 0., 1.)) * mix(mix(.42, .60, uGloss), 1., smoothstep(.13, .44, vQ.y));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(liveryRough + dust * .12 + (d2.g - .5) * .04, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = liveryMetal * (1. - dust * .25);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float fl = 520., fade = 1. - smoothstep(.35, 1.1, length(fwidth(vP)) * fl); normal = normalize(normal + flake(floor(vP * fl) + 700.) * uFlake * fade); }        // vernik altındaki pullar`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - clamp(dust, 0., 1.) * .25;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( USE_CLEARCOAT )
          { float lum = dot(clearcoatRadiance, vec3(.333)); clearcoatRadiance *= mix(1., mix(.30, 1.7, smoothstep(.12, 1.0, lum)), uGloss); radiance *= mix(1., .40, uGloss); radiance = mix(radiance, vec3(dot(radiance, vec3(.3, .5, .2))), uPure); }        // vernik: koyu yer koyu, gökyüzü parlak; alt katman rengi soldurmaz. uPure: kromda mavi gök sarıyı yeşile çevirmesin
        #endif`); };
  m.customProgramCacheKey = () => 'paint'; return m;
}
