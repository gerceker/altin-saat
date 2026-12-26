/* Ferrari 360 Modena (1999): sketchfab/1999_ferrari_360_modena.glb dosyasından. Model: "1999 Ferrari 360 Modena", Ddiaz Design, sketchfab.com, CC BY-NC-SA 4.0 (ticari olmayan kullanım; değiştirilmiş hâli aynı lisansla paylaşılır).
   Gövde rengi dosyada dokuya basılıdır (açık mavi): mavi yüzeyler oyunun boyasına geçer. */
import { MODENA } from './cars.js';
import { loadCar, buildModelCar, split, peel, keyed, follow, clearGlass } from './modelCar.js';

export const loadModena = onProgress => loadCar('Ferrari 360 Modena', '../sketchfab/1999_ferrari_360_modena.glb', 4.477, onProgress);
const blue = ([r, g, b]) => b > r * 1.12 && b > 46 && b >= g;
export const buildModena = (M, mesh, body, root, model) => buildModelCar(M, mesh, body, root, model, {
  phys: MODENA, tyre: /^tire$/, spin: /^(material_10|rotor)$/, cabin: /Leather|^plastic|^int1|^material_23|^material$/,
  role({ g, m, name, part }) {
    if (name === 'material_13') return peel(g, m, blue, name);
    if (name === 'winsows') return 'glass'; if (name === 'glass_light') return 'cover';
    if (/^Light_(Emiss|glass_Color)$/.test(name) || /BOOT_mm_lights/.test(part)) return 'tailLamp';
    if (/BODY_mm_lights/.test(part)) return split(g, c => c.z < 0 ? 'headLamp' : name);
    return name;
  },
  lib(use, mats) { const L = mats.lights, P = mats.material_13, lamp = (l, kind, gain) => use(follow(L.clone(), l, kind, gain), { metalness: .1, roughness: .2 });
    return { ...clearGlass(use), under: M.paint, decal: use(P.clone(), { map: keyed(P.map, blue), alphaTest: .5, roughness: .3, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), tailLamp: lamp(M.tail, 'tail', 1.2), headLamp: lamp(M.head, 'head', .45) }; },
  tune(m, n) { if (/Leather|plastic|int1|nat04|mat02|met02|material_(19|23)|^material$|speaker/.test(n)) { m.metalness = 0; m.color.setScalar(1.7); m.envMapIntensity = 1.4; } if (n === 'tire') { m.metalness = 0; m.roughness = .85; } if (n === 'material_10') { m.metalness = .55; m.roughness = .28; } if (/^(misc|chassis|material_13|badges)$/.test(n)) m.metalness = .2; if (n === 'badges') { m.transparent = false; m.alphaTest = .4; } },
});
