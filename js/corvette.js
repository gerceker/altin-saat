/* Chevrolet Corvette Z06 (2013): sketchfab/2013_chevrolet_corvette_z06.glb dosyasından. Model: "2013 Chevrolet Corvette Z06", Ddiaz Design, sketchfab.com, CC BY 4.0. */
import * as THREE from 'three';
import { CORVETTE } from './cars.js';
import { loadCar, buildModelCar, split, islands, follow, clearGlass } from './modelCar.js';

export const loadCorvette = onProgress => loadCar('Chevrolet Corvette Z06', '../sketchfab/2013_chevrolet_corvette_z06.glb', 4.46, onProgress);
export const buildCorvette = (M, mesh, body, root, model) => buildModelCar(M, mesh, body, root, model, {
  phys: CORVETTE, tyre: /3DWheel1A/, spin: /^$/, cabin: /Interior/,                          // lastik, jant ve disk aynı dokuyu paylaşır; kaliperler ayrıdır ve dönmez
  role({ g, name, part }) {
    if (/CarPaint/.test(name)) return 'paint';
    if (/Glass_Window|NORMAL_GLASS/.test(name)) return split(g, c => c.y > .74 && Math.abs(c.z) < 1.95 ? 'glass' : 'cover');
    if (/LightGlassNormal_Red/.test(name)) return 'tailLamp'; if (/LightGlass_Orange/.test(name)) return 'amber';
    if (/HeadLight/.test(part) && /M_Light_/.test(name)) return 'headLamp';
    if (/Interior_Max/.test(name)) { const I = islands(g); return split(g, (_, t) => { const { box: b, c } = I.at(t); return c.y > 1.05 && Math.abs(Math.abs(c.x) - .473) < .03 && b.max.x - b.min.x < .14 ? null : name; }); }          // güneşlik tutucuları camdan beyaz kanca gibi görünür
    return name;
  },
  lib: (use, mats) => ({ tailLamp: use(follow(new THREE.MeshPhysicalMaterial({ color: 0x8c0606, roughness: .05, clearcoat: 1, transparent: true, opacity: .78 }), M.tail, 'tail', 1), { envMapIntensity: 1.3 }), ...clearGlass(use), amber: use(new THREE.MeshPhysicalMaterial({ color: 0xb04a04, roughness: .08 }), { envMapIntensity: 1.1 }), headLamp: use(follow(mats.CM_Light_Max1.clone(), M.head, 'head', .3)) }),
  tune(m, n) { if (/Interior/.test(n)) { m.color.multiplyScalar(2); m.metalness = 0; m.envMapIntensity = 1.6; } if (/3DWheel/.test(n)) { m.color.setScalar(1.7); m.metalness = .25; m.roughness = .5; } if (/Light_Max/.test(n)) m.metalness = .4; },
});
