/* Dodge Viper SRT10 (2008): sketchfab/2008_dodge_viper_srt10.glb dosyasından. Model: "2008 Dodge Viper SRT10", Ddiaz Design, sketchfab.com, CC BY-NC 4.0 (ticari olmayan kullanım).
   Beyaz şeritler dosyada boya dokusuna basılıdır: kırmızı yüzey oyunun boyasına geçer, şeritler üstüne çıkartma olarak döner ve Çift şerit deseninin yerini tutar. */
import * as THREE from 'three';
import { VIPER } from './cars.js';
import { loadCar, buildModelCar, split, peel, follow, clearGlass } from './modelCar.js';

export const loadViper = onProgress => loadCar('Dodge Viper SRT10', '../sketchfab/2008_dodge_viper_srt10.glb', 4.46, onProgress);
const red = ([r, g, b]) => r > 150 && g < 110 && b < 110;

/** Şerit maskesi: dokunun kırmızı olmayan yeri beyaz. */
function stripes(map) {
  const c = document.createElement('canvas'), { width: w, height: h } = map.image; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(map.image, 0, 0); const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 1]; g.putImageData(d, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}
const at = (x, y, z) => [[-x, y, z], [x, y, z]];                                              // lambalar kavislidir: ışık noktası camın yüzünde, elle verilir
export const buildViper = (M, mesh, body, root, model) => { let stripe; return Object.assign(buildModelCar(M, mesh, body, root, model, {
  phys: VIPER, tyre: /neuma6$/, spin: /Tire_(Hub|Disk)/, cabin: /Details_(INT|MAT)/,
  role({ g, m, name }) {
    if (/Metallic_Red_108/.test(name)) return null;                                          // dosyanın yer tutucu küçük kutusu
    if (/Glass_292/.test(name)) return split(g, c => c.z < -1.4 || c.z > 1.45 && c.y < .84 ? 'cover' : 'glass');
    if (name === 'red_glass') return 'redGlass'; if (/Lights_315/.test(name)) return split(g, c => c.z < 0 ? c.y > .44 ? 'headLamp' : 'fog' : Math.abs(c.x) < .2 ? name : 'tailLamp');
    if (!/Metallic_Red_101/.test(name)) return name; const r = peel(g, m, red, 'white'); if (r.white) r.bare = r.white.clone(); return r;                       // bare: şerit kapatılınca altından çıkan boya
  },
  lib(use, mats) {
    const L = mats.dMAT_Lights_315, P = mats.dMAT_Viper_SRT_10_Metallic_Red_101, lamp = (l, kind, gain) => { const glowMap = L.emissiveMap, m = follow(L.clone(), l, kind, gain); m.emissiveMap = glowMap || m.map; return use(m); };
    const decal = stripe = use(new THREE.MeshPhysicalMaterial({ color: 0xc9c9c6, alphaMap: stripes(P.map), alphaTest: .5, roughness: .3, clearcoat: 1, clearcoatRoughness: .14, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));          // white: tamamı şerit olan parçalar
    return { ...clearGlass(use), under: M.paint, bare: M.paint, decal, white: decal, redGlass: use(new THREE.MeshPhysicalMaterial({ color: 0x5a0303, roughness: .05, transparent: true, opacity: .35, depthWrite: false }), { envMapIntensity: 1.2 }),
      headLamp: lamp(M.head, 'head', .55), fog: lamp(M.head, 'head', .4), tailLamp: lamp(M.tail, 'tail', 1.3) };
  },
  tune(m, n) { if (/neuma6/.test(n)) { m.metalness = 0; m.roughness = .85; } if (/Tire_Hub/.test(n)) { m.metalness = .75; m.roughness = .28; } if (/Details_INT/.test(n)) { m.metalness = 0; m.color.setScalar(2.2); m.envMapIntensity = 1.6; } if (/Lights_315/.test(n)) m.emissiveIntensity = 0; if (/Details_MAT|Details_EXT|Grid|Disk|Lights/.test(n)) m.metalness = Math.min(m.metalness, .5); },
}), { headAt: at(.64, .62, -1.86), tailAt: at(.66, .71, 2.10), stripe }); };
