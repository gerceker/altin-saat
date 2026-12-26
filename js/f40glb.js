/* Ferrari F40: sketchfab/ferrari_f40.glb dosyasından. Model: "Ferrari f40", Black Snow, sketchfab.com, CC BY 4.0.
   Dosya okunamazsa yerine f40.js'teki elle kurulmuş F40 gelir: oyun hiçbir durumda arabasız açılmaz. */
import * as THREE from 'three';
import { abs, max } from './utils.js';
import { PHYS } from './physics.js';
import { loadCar, buildModelCar, split, islands } from './modelCar.js';

export const loadF40 = onProgress => loadCar('Ferrari F40', '../sketchfab/ferrari_f40.glb', 4.36, onProgress, 'Yerine elle kurulmuş F40 kullanılır.');
/** Model yüklenince F40'ın görünüşe bağlı değerleri bunlarla değişir; fizik ve çarpışma kutusu aynı kalır. */
export const F40_LOOK = { hood: [0, 1.0, -.72], eye: [-.325, .985, .22], beam: -2.40, credit: { text: '3D model: “Ferrari f40”, Black Snow (Sketchfab), CC BY 4.0', url: 'https://sketchfab.com/3d-models/ferrari-f40-52a66c41cfcd4f999fb1b1c49bf24d70' } };

const ROLE = { material: 'paint', super_brakelight: 'tail', super_reverselight: 'revL', super_headlight: 'head', super_signal_L: 'signal', F40_Glass: 'glass', F40_Window: 'glass', 'F40_Glass.001': 'rearGlass', F40_Headlights: 'cover', 'F40_Window.001': 'cover' };
export const buildF40Glb = (M, mesh, body, root, model) => buildModelCar(M, mesh, body, root, model, {
  phys: PHYS, tyre: /^Scene_-_Root/, spin: /Rrims|Brake/, cabin: /Cockpit|Skin|Chrome|Logos|Estra/, role: p => { if (/Chrome|Mechanics|Cockpit|Logos/.test(p.name)) { const I = islands(p.g); return split(p.g, (_, t) => { const { box: b, c } = I.at(t); return abs(c.x) > .55 && c.y > .70 && abs(c.z + .1) < .9 && Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) < .09 ? p.name + '@' : p.name; }); } return ROLE[p.name] || p.name; },                 // yan cama bağlı küçük kilit ve vidalar camla gizlenir
  lib: use => { const clear = (color, opacity, e) => use(new THREE.MeshPhysicalMaterial({ color, roughness: .04, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { envMapIntensity: e }); return { glass: clear(0x0b0e10, .34, 1.4), rearGlass: clear(0x08090a, .55, 1.2), cover: clear(0x101316, .12, 1.3) }; },
  tune(m, n) { if (/Cockpit|Skin|Tappetini/.test(n)) { m.color.setRGB(max(m.color.r, .035), max(m.color.g, .035), max(m.color.b, .037)); m.envMapIntensity = 1.5; m.metalness = 0; } if (/gauges|Display/.test(n)) m.metalness = .1; if (/^Scene/.test(n)) { m.color.set(0x141415); m.metalness = 0; m.roughness = .9; } },
});
