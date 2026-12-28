/* Modern yapıların malzemeleri ve yapı taşları (Yenişehir): cam giydirme cephe, kaplama, zemin döşemeleri, su, ışıklı yüzey ve tabela atlası.
   Cephenin pencereleri, doğramaları ve gece yanan odaları gölgelendiricide çizilir; bir kule birkaç dörtgendir. */
import * as THREE from 'three';
import { PI, sin, cos, max, floor, rng } from './utils.js';
import { Batch, rgb, mul } from './batch.js';
import { makeCanvas, asTexture, grain, weather } from './textures.js';
import { obstacle } from './obstacles.js';
import { uTime } from './scene.js';

export { rgb, mul };

/** Cephe biçemleri. */
export const CURTAIN = 0, BANDS = 1, GRID = 2, FINS = 3, LOBBY = 4;

/** Akşam yanan yüzeyler aLamp'ı okur: sis parçasında tanımlıdır. */
const patch = (mat, key, fn) => { const old = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { old?.call(mat, s, r); fn(s); }; mat.customProgramCacheKey = () => key; return mat; };

/* Her pencerenin ardında derinlikli bir oda vardır: bakış ışını odanın tavanına, tabanına ya da duvarına düşürülür (tek doku
   ya da geometri gerekmez). Perde, stor ve kepenk camın hemen arkasındadır; gündüz de görünür. */
const ROOM = `
  /* oda içi parlaklık: p pencere düzlemindeki nokta (m), rd yerel bakış (z içeri), S oda ölçüsü (m), k oda zarı */
  float gRoom(vec3 p, vec3 rd, vec3 S, float k, float shop){
    float dx = abs(rd.x) < 1e-4 ? (rd.x < 0. ? -1e-4 : 1e-4) : rd.x, dy = abs(rd.y) < 1e-4 ? (rd.y < 0. ? -1e-4 : 1e-4) : rd.y;      // yön korunur: göz hizasında ışın geriye dönmez
    float tx = ((dx > 0. ? S.x : 0.) - p.x) / dx, ty = ((dy > 0. ? S.y : 0.) - p.y) / dy, tz = S.z / max(rd.z, 1e-3);
    float t = max(0., min(min(tx, ty), tz)); vec3 h = clamp(p + rd * t, vec3(0.), S); float v;
    if (ty <= min(tx, tz)) v = dy > 0. ? .42 + 1.2 * step(abs(fract(h.x / 2.4 + k) - .5), .13) * step(abs(h.z - S.z * .45), .35) : .16 + .06 * step(.5, fract(h.x * 1.6));      // tavanda armatür, yerde döşeme çizgisi
    else if (tz <= tx) { float a = gHash(vec2(floor(h.x * (shop > .5 ? 1.5 : .9) + k * 7.), k));
      v = .60; if (h.y < .55 + a * .7) v = .20 + .16 * a;                                                       // eşya, tezgâh, raf
      if (shop > .5 && h.y < 2.3 && fract(h.y * 2.2) < .14) v *= .5;
      if (shop < .5 && a > .72 && abs(h.y - 1.75) < .38) v = .30; }                                             // tablo, dolap
    else v = .40;
    return v * (.50 + .50 * clamp(h.y / S.y, 0., 1.)) * (1. - .30 * h.z / S.z);
  }`;
function glassMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .9, roughness: .06, envMapIntensity: 1.45 }); mat.defines = { ...mat.defines, USE_UV: '' };
  return patch(mat, 'cam', s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF; varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vF;
        float gHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float gEdge(float x, float w, float fw){ return 1. - smoothstep(w - fw, w + fw, min(x, 1. - x)); }
        float gStep(float a, float x, float fw){ return smoothstep(a - fw, a + fw, x); }
        ${ROOM}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        vec2 gCell = vUv / vF.xy, gId = floor(gCell), gF = fract(gCell), gW = fwidth(gCell);
        float gSt = floor(vF.w + .5), gSeed = floor(vF.z * 7. + .5) / 7.;                 // ara değerlemenin kırıntısı camda karıncalanma yapmasın
        float gFar = smoothstep(.22, .6, max(gW.x, gW.y));                                     // bölme birkaç pikselden küçülünce çizgiler ortalamasına erir
        float gMull, gAvg, gSpan = 0.; vec3 gAlu = vec3(.42, .44, .46); float gAluR = .42, gAluM = .7;
        if (gSt < .5) { gMull = max(gEdge(gF.x, .035 / vF.x, gW.x), gEdge(gF.y, .045 / vF.y, gW.y)); gAvg = .07; gSpan = 1. - smoothstep(.85 / vF.y - gW.y, .85 / vF.y + gW.y, gF.y); }
        else if (gSt < 1.5) { float band = 1. - smoothstep(1.05 / vF.y - gW.y, 1.05 / vF.y + gW.y, gF.y); gMull = max(band, gEdge(gF.x, .03 / vF.x, gW.x)); gAvg = 1.05 / vF.y; gAlu = vec3(.66, .66, .64); }
        else if (gSt < 2.5) { float sill = 1. - smoothstep(1.0 / vF.y - gW.y, 1.0 / vF.y + gW.y, gF.y), head = smoothstep(.86 - gW.y, .86 + gW.y, gF.y); gMull = max(max(sill, head), gEdge(gF.x, .2, gW.x)); gAvg = .56; gAlu = vColor.rgb; gAluR = .8; gAluM = 0.; }
        else if (gSt < 3.5) { gMull = max(gEdge(gF.x, .14 / vF.x, gW.x), gEdge(gF.y, .03 / vF.y, gW.y)); gAvg = .3 / vF.x; gAlu = vec3(.74, .73, .7); gAluR = .5; gAluM = .5; }
        else { gMull = max(gEdge(gF.x, .045 / vF.x, gW.x), max(gEdge(gF.y, .12 / vF.y, gW.y), 1. - smoothstep(.025 / vF.y, .025 / vF.y + gW.y, abs(gF.y - .74)))); gAvg = .12; gAlu = vec3(.10, .11, .12); }
        gMull = mix(gMull, gAvg, gFar); gSpan *= 1. - gFar * .6;
        float gPane = gHash(gId + gSeed), gTone = .82 + .36 * gHash(gId.yx * 1.7 + gSeed);
        vec3 gGlass = gSt > 1.5 && gSt < 2.5 ? vec3(.10, .15, .19) : vColor.rgb;
        gGlass *= mix(gTone, 1., gFar); gGlass = mix(gGlass, gGlass * .45, gSpan);            // döşeme önü camı koyu
        /* oda: bir odaya düşen bölme sayısı biçeme göre değişir */
        float gShop = step(3.5, gSt), gSpanN = gShop > .5 || gSt < .5 || gSt > 2.5 ? 3. : gSt < 1.5 ? 2. : 1.;
        vec2 gRid = vec2(floor(gCell.x / gSpanN), gId.y); float gK = gHash(gRid * 1.31 + gSeed + 4.), gK2 = gHash(gRid.yx * 2.17 + gSeed + 9.);
        /* camın ardındaki perde (konut), stor (ofis, konut) ya da kepenk (dükkân) */
        float gDrape = 0.; vec3 gFab = vec3(.5);
        if (gShop > .5) { if (gK2 < .2) { gDrape = 1.; float rib = .5 + .5 * sin(vUv.y * 75.); gFab = mix(vec3(.20, .21, .22), vec3(.34, .34, .33), gHash(gRid + 2.)) * (.82 + .3 * mix(rib, .5, gFar)); } }
        else { float c = gHash(gId * 3.7 + gSeed + 2.), home = step(1.5, gSt) * step(gSt, 2.5), fw = gW.x;
          vec3 pal = c < .2 ? vec3(.74, .69, .58) : c < .3 ? vec3(.46, .18, .14) : c < .4 ? vec3(.24, .34, .40) : c < .52 ? vec3(.62, .46, .24) : vec3(.66, .66, .62);
          float kind = gHash(gId * 5.3 + gSeed + 8.);
          if (home > .5 && kind < .34) { float wl = .2 + .16 * gHash(gId + 41.), wr = .2 + .16 * gHash(gId + 43.), L = (gF.x - .2) / .6;           // iki yana toplanmış perde
            gDrape = max(1. - gStep(wl, L, fw * 1.7), gStep(1. - wr, L, fw * 1.7)); gFab = pal * (.78 + .22 * mix(sin(vUv.x * 46.), 0., gFar)); }
          else if (home > .5 && kind < .46) { gDrape = .82; gFab = vec3(.70, .69, .65) * (.90 + .10 * mix(sin(vUv.x * 30.), 0., gFar)); }                  // tül
          else if (kind < (home > .5 ? .66 : .28)) { float top = .86 - (.15 + .55 * gHash(gId + gSeed + 13.)) * (home > .5 ? .72 : 1.);              // stor
            gDrape = gStep(top, gF.y, gW.y) * .95; gFab = mix(pal, vec3(.72, .71, .68), .65) * (.86 + .14 * step(.35, mix(fract(vUv.y * 11.), .7, gFar))); } }
        gDrape *= 1. - gFar;
        vec3 gCol = mix(gGlass, gFab * (gShop > .5 ? 1. : .55), gDrape); float gRough = mix(.045 + gPane * .05, .22, gSpan), gMetal = mix(gShop > .5 ? .55 : .9, gShop > .5 ? .5 : .22, gDrape);
        if (gShop > .5 && gDrape > .5) { gRough = .55; }
        /* konut / okul penceresi: doğrama, denizlik, derinlik gölgesi ve kat silmesi */
        if (gSt > 1.5 && gSt < 2.5) { float sy = 1.0 / vF.y, wx = (gF.x - .2) / .6, wy = (gF.y - sy) / (.86 - sy), inWin = (1. - gMull) * (1. - gFar);
          float fr = max(max(gEdge(wx, .055, gW.x * 1.7), gEdge(wy, .05, gW.y * 2.)), 1. - smoothstep(.014, .014 + gW.x * 1.7, abs(wx - .5)));
          vec3 frame = gHash(vec2(gSeed, 3.)) < .6 ? vec3(.78, .78, .76) : vec3(.10, .11, .12);
          gCol = mix(gCol, frame, fr * inWin); gRough = mix(gRough, .5, fr * inWin); gMetal = mix(gMetal, .1, fr * inWin);
          gCol *= 1. - .5 * inWin * gStep(.84, wy, gW.y * 3.);                                                  // lento gölgesi
          float near = 1. - gFar, inX = gStep(.17, gF.x, gW.x) * (1. - gStep(.83, gF.x, gW.x));
          float lip = inX * gStep(sy - .06, gF.y, gW.y) * (1. - gStep(sy, gF.y, gW.y)), under = inX * gStep(sy - .12, gF.y, gW.y) * (1. - gStep(sy - .06, gF.y, gW.y));
          float slab = 1. - gStep(.06, gF.y, gW.y), shade = gStep(.955, gF.y, gW.y);
          gAlu *= 1. + near * (.35 * lip + .22 * slab - .38 * under - .30 * shade); }
        diffuseColor.rgb = mix(gCol, gAlu, gMull);
        roughnessFactor = mix(gRough, gAluR, gMull) * (1. - .4 * aWet);
        metalnessFactor = mix(gMetal, gAluM, gMull);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(gHash(gId + gSeed + 7.) - .5, gHash(gId + gSeed + 19.) - .5, 0.) * .045 * (1. - gMull) * (1. - gFar) * (1. - gDrape));       // her cam biraz başka yöne bakar: yansıma parçalanır`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (aLamp > .001) {
          float floorOn = step(.66, gHash(vec2(gId.y, gSeed * 3.1)));
          float share = gShop > .5 ? .80 : gSt < .5 || gSt > 2.5 ? .16 + floorOn * .5 : gSt < 1.5 ? .18 + floorOn * .42 : .34;       // yanan oda oranı
          float on = step(1. - share, gK) * (1. - (gShop > .5 ? step(gK2, .2) : 0.));
          float tone = gHash(gRid + gSeed + 21.);
          vec3 lamp = gShop < .5 && (gSt < .5 || gSt > 2.5) && tone > .45 ? vec3(.80, .88, 1.) : tone < .2 ? vec3(1., .54, .22) : tone > .82 ? vec3(.92, .93, .95) : vec3(1., .68, .38);
          float power = gShop > .5 ? .62 : .24 + .40 * gHash(gRid * .73 + gSeed + 31.);
          vec3 T = cross(normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), nonPerturbedNormal), U = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), D = -normalize(vViewPosition);
          vec3 rd = vec3(dot(D, T), dot(D, U), max(.05, -dot(D, nonPerturbedNormal)));
          vec3 rs = vec3(gSpanN * vF.x, vF.y, gShop > .5 ? 6.5 : 4.2);
          float inside = gRoom(vec3((gCell.x - gRid.x * gSpanN) * vF.x, gF.y * vF.y, 0.), rd, rs, gK2, gShop);
          vec3 glow = lamp * inside * power * on;
          glow = mix(glow, lamp * power * (gShop > .5 ? .34 : .20) * (on > .5 ? 1. : .06), gDrape * (gShop > .5 ? 0. : 1.));                 // perdeden süzülen ışık
          if (gShop > .5) glow *= 1. - gDrape;
          vec3 mean = mix(vec3(1., .70, .42), vec3(.86, .90, 1.), .25) * (gShop > .5 ? .20 : share * .17) * (.7 + .6 * gHash(vec2(floor(gId.y / 2.), gSeed + 5.)));
          totalEmissiveRadiance += mix(glow, mean, gFar) * (1. - gMull) * aLamp;
          /* konut duvarının alt katlarına sokak lambalarının ışığı vurur: cephe gece tek parça siyah kalmaz */
          if (gSt > 1.5 && gSt < 2.5) totalEmissiveRadiance += gAlu * vec3(1., .86, .66) * gMull * aLamp * (.012 + .07 * exp(-max(0., vUv.y) / 7.)); }
        if (gSt > 3.5 && aLamp < .6 && gDrape < .5) {                                        // gündüz vitrinin içi hafifçe seçilir
          vec3 U = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), T = cross(U, nonPerturbedNormal), D = -normalize(vViewPosition);
          float inside = gRoom(vec3((gCell.x - gRid.x * 3.) * vF.x, gF.y * vF.y, 0.), vec3(dot(D, T), dot(D, U), max(.05, -dot(D, nonPerturbedNormal))), vec3(3. * vF.x, vF.y, 6.5), gK2, 1.);
          totalEmissiveRadiance += vec3(.80, .72, .60) * mix(inside, .5, gFar) * .24 * (1. - gMull) * (1. - aLamp / .6); }`);
  });
}

/** Döşenebilir doku: taban rengi üstüne çizim. */
const tile = (size, draw, rep) => { const t = asTexture(makeCanvas(size, size, draw)); t.repeat.set(1 / rep, 1 / rep); return t; };

/* --- Tabela atlası: 2048 px; üstte 28 satır dörder yazı (8:1), altta simgeler --- */
const ATLAS = 2048, ROW = 64, CELL = 512;
function signAtlas() {
  const cv = makeCanvas(ATLAS, ATLAS, g => { g.fillStyle = '#222'; g.fillRect(0, 0, ATLAS, ATLAS); }), g = cv.getContext('2d'), seen = new Map(); let n = 0, m = 0;
  const uv = (x, y, w, h) => [x / ATLAS, 1 - (y + h) / ATLAS, (x + w) / ATLAS, 1 - y / ATLAS];
  return {
    cv,
    /** Yazılı levha: [u0, v0, u1, v1]. */
    text(t, bg = '#14202e', fg = '#f2f2ee') { const key = t + bg + fg; if (seen.has(key)) return seen.get(key);
      if (n >= 112) { console.warn('tabela atlası dolu', t); n = 111; }
      const x = (n % 4) * CELL, y = floor(n / 4) * ROW; n++; g.fillStyle = bg; g.fillRect(x, y, CELL, ROW); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let px = 44; do { g.font = `700 ${px}px "Saira Semi Condensed", "Arial Narrow", Arial`; px -= 2; } while (g.measureText(t).width > CELL - 24 && px > 14); g.fillText(t, x + CELL / 2, y + ROW / 2 + 2);
      const r = uv(x + 2, y + 2, CELL - 4, ROW - 4); seen.set(key, r); return r; },
    /** Kare ya da serbest oranlı çizim (w, h piksel; yükseklik en çok 256). */
    icon(key, w, h, draw) { if (seen.has(key)) return seen.get(key); const x = m, y = ATLAS - 256; m += w + 4; g.save(); g.translate(x, y); draw(g, w, h); g.restore(); const r = uv(x + 1, y + 1, w - 2, h - 2); seen.set(key, r); return r; },
  };
}
/** Türk bayrağı (2:3), resmî ölçülerle. */
export const flagIcon = atlas => atlas.icon('bayrak', 384, 256, (g, w, h) => { g.fillStyle = '#e30a17'; g.fillRect(0, 0, w, h); const G = h, dot = (x, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, h / 2, r, 0, 2 * PI); g.fill(); };
  dot(.5 * G, .25 * G, '#fff'); dot(.5625 * G, .2 * G, '#e30a17'); g.fillStyle = '#fff'; g.beginPath(); const cx = .895 * G, R = .125 * G;
  for (let k = 0; k < 10; k++) { const a = PI + k * PI / 5, r = k % 2 ? R * .382 : R; g[k ? 'lineTo' : 'moveTo'](cx + cos(a) * r, h / 2 + sin(a) * r); } g.fill(); });

/** Modern yapıların toplandığı tek torba. */
export function modernKit() {
  const B = new Batch(420), atlas = signAtlas(), r = rng(91);
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const noise = (base, amp) => (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); grain(g, w, h, amp); };
  const pave = tile(256, (g, w, h) => { g.fillStyle = '#9a9894'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const k = 196 + r() * 40; g.fillStyle = `rgb(${k},${k - 2},${k - 6})`; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); } grain(g, w, h, 26); }, 3.2);
  const lawn = tile(256, (g, w, h) => { g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const k = 130 + r() * 125; g.strokeStyle = `rgb(${k},${k},${k})`; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 4 - 2, y - 2 - r() * 5); g.stroke(); } grain(g, w, h, 40); }, 4);
  const asph = tile(256, noise('#c4c4c4', 80), 3);
  const layer = (map, o, lift) => weather(std({ map, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift, ...o }), { amp: .2, freq: .11 });
  const water = patch(std({ color: 0xffffff, roughness: .04, metalness: .55, envMapIntensity: 1.2 }), 'su-havuz', s => {
    s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPool;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPool; uniform float uTime;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + vec3(sin(vPool.x * 3.1 + uTime * 1.7) + sin(vPool.z * 5.3 - uTime * 2.1), 0., sin(vPool.z * 2.7 + uTime * 1.3) + sin(vPool.x * 4.6 + uTime * 1.9)) * .022);`); });
  const glow = patch(std({ roughness: .4 }), 'isikli-yuzey', s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vColor.rgb * (.05 + 4.5 * smoothstep(.1, .7, aLamp));'); });
  const sign = asTexture(atlas.cv), signMat = patch(new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, roughness: .5, side: THREE.DoubleSide }), 'tabela-isikli', s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .03 + .92 * smoothstep(.1, .7, aLamp);'); });
  const specs = {
    glass: { mat: glassMaterial(), far: 3200, extra: true },
    solid: { mat: weather(std({ roughness: .82 }), { amp: .2, freq: .35 }), far: 3200 },
    metal: { mat: weather(std({ roughness: .38, metalness: .75 }), { amp: .18, freq: .6 }), far: 1400 },
    fine: { mat: std({ roughness: .7, metalness: .2 }), far: 420, detail: true },
    mikro: { mat: std({ roughness: .7, metalness: .2 }), far: 260, detail: true },                     // küçük sokak donatısı: uzakta kapanır
    rail: { mat: std({ color: 0xffffff, roughness: .08, metalness: .8, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }), far: 420, cast: false, detail: true },
    pave: { mat: layer(pave, { roughness: .78 }, 1), far: 1700, cast: false },
    lawn: { mat: layer(lawn, { roughness: .95 }, 2), far: 1700, cast: false },
    asph: { mat: layer(asph, { roughness: .9 }, 3), far: 1700, cast: false },
    paint: { mat: std({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), far: 700, cast: false },
    water: { mat: water, far: 900, cast: false },
    glow: { mat: glow, far: 1800, cast: false },
    sign: { mat: signMat, far: 1400, cast: false },
  };
  return { B, atlas, specs, flush() { sign.needsUpdate = true; B.flush(specs); } };
}

/** Arsanın yerel ekseni: +z yola bakar, x boyunca cephe. */
export class Frame {
  constructor(x, y, z, yaw) { Object.assign(this, { x, y, z, yaw, c: cos(yaw), s: sin(yaw) }); }
  wx(lx, lz) { return this.x + this.c * lx + this.s * lz; }
  wz(lx, lz) { return this.z - this.s * lx + this.c * lz; }
  /** Yerel noktanın dünya konumu: örnekli nesneler için. */
  at(lx, lz, up = 0, r = 0) { return { x: this.wx(lx, lz), y: this.y + up, z: this.wz(lx, lz), r: this.yaw + r, s: 1 }; }
  solid(lx, lz, w, d, h, up = 0) { obstacle(this.wx(lx, lz), this.wz(lx, lz), w / 2, d / 2, this.yaw, this.y + up - .5, h + .5); }
}

/** Zemine yatık dörtgen (uv metre). */
export function ground(B, key, x0, z0, x1, z1, y, c) { B.quad(key, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], c); }
/** Yatay çokgen halka (disk ya da yüzük). */
export function disc(B, key, cx, cz, r0, r1, y, c, seg = 28, from = 0, to = 2 * PI) {
  for (let k = 0; k < seg; k++) { const a = from + (to - from) * k / seg, b = from + (to - from) * (k + 1) / seg, p = (r, t) => [cx + cos(t) * r, y, cz - sin(t) * r], P = [p(r0, a), p(r1, a), p(r1, b), p(r0, b)]; B.quad(key, P, P.map(v => [v[0], -v[2]]), c); } }
/** Silindir yan yüzü ya da havuz kenarı. */
export const drum = (B, key, cx, cz, r, y0, h, c, seg = 24, top = r) => B.cyl(key, cx, y0, cz, r, top, h, c, seg);

/** Cam giydirme duvar: (ax, az) → (bx, bz), dış yüz (b − a) × yukarı yönünde. bay: hedef bölme eni; fh: kat boyu. */
export function curtain(B, a, b, y0, h, { tint, bay = 1.6, fh = 3.6, seed = 0, style = CURTAIN }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(L / bay)), floors = max(1, Math.round(h / fh));
  B.quad('glass', [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]]], [[0, 0], [L, 0], [L, h], [0, h]], tint, [L / n, h / floors, seed, style]);
}
/** Dört yanı cephe, üstü düz çatılı kütle. skip: çizilmeyen yanlar (0 ön, 1 sağ, 2 arka, 3 sol). */
export function block(B, x, z, w, d, y0, h, o, roof = [.16, .165, .17], skip = []) {
  const X = w / 2, Z = d / 2, P = [[x - X, z + Z], [x + X, z + Z], [x + X, z - Z], [x - X, z - Z]];
  for (let k = 0; k < 4; k++) if (!skip.includes(k)) curtain(B, P[k], P[(k + 1) % 4], y0, h, { ...o, seed: (o.seed || 0) + k * 13 });
  ground(B, 'solid', x - X, z - Z, x + X, z + Z, y0 + h, roof);
}
/** Çatı: parapet, klima santralleri, asansör kulesi. */
export function crown(B, x, z, w, d, y, r, c = [.55, .56, .57], tall = false) {
  const X = w / 2, Z = d / 2;
  for (const [px, pz, pw, pd] of [[x, z + Z - .15, w, .3], [x, z - Z + .15, w, .3], [x + X - .15, z, .3, d - .6], [x - X + .15, z, .3, d - .6]]) B.box('solid', px, y + .55, pz, pw, 1.1, pd, c, 'Y');
  B.box('solid', x - w * .18, y + 1.7, z - d * .12, w * .26, 3.4, d * .24, mul(c, .85), 'Y');
  for (let k = 0; k < 4; k++) B.box('metal', x + (r() - .5) * (w - 5), y + .55, z + (r() - .1) * d * .3, 2.2 + r() * 1.6, 1.1, 1.6, [.5, .52, .54], 'Y');
  if (tall) { B.cyl('metal', x - w * .18, y + 3.4, z - d * .12, .22, .06, 9 + r() * 6, [.6, .62, .64], 8); B.box('glow', x - w * .18, y + 3.6 + 9, z - d * .12, .3, .3, .3, [.9, .08, .05]); }
}
/** Tabela: merkez (x, y, z), ön yüz +z; turn: y ekseninde dönüş. */
export function board(B, rect, x, y, z, w, h, turn = 0) {
  const c = cos(turn), s = sin(turn), p = (u, v) => [x + c * u * w / 2, y + v * h / 2, z - s * u * w / 2], [u0, v0, u1, v1] = rect;
  B.quad('sign', [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [1, 1, 1]);
}
