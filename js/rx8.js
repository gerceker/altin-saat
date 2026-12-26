/* Mazda RX-8 (2006): sketchfab/2006_mazda_rx-8.glb dosyasından. Model: "2006 Mazda RX-8", Ddiaz Design, sketchfab.com, CC BY-NC-SA 4.0 (ticari olmayan kullanım; değiştirilmiş hâli aynı lisansla paylaşılır). */
import * as THREE from 'three';
import { RX8 } from './cars.js';
import { loadCar, buildModelCar, split, follow, shrink, clearGlass } from './modelCar.js';

export const loadRX8 = onProgress => loadCar('Mazda RX-8', '../sketchfab/2006_mazda_rx-8.glb', 4.43, onProgress);
const at = (x, y, z) => [[-x, y, z], [x, y, z]];                                              // sis farları ve plaka lambası aynı malzemede: ışık noktaları elle verilir
export const buildRX8 = (M, mesh, body, root, model) => Object.assign(buildModelCar(M, mesh, body, root, model, {
  phys: RX8, tyre: /^Tire$/, column: .38, spin: /^(Rims|Breaks|Badges)$/, cabin: /^(Internl|Plastic|Chrome)$/,
  role({ g, name }) {
    if (name === 'CaarPaint') return 'paint'; if (name === 'RX8phong4SG1') return 'glass'; if (name === 'light_glass') return 'cover'; if (name === 'red_glass') return 'redGlass'; if (name === 'Orange_glass') return 'amber';
    if (name === 'Light_C') return split(g, c => c.z < 0 ? 'headLamp' : Math.abs(c.x) > .4 && c.y > .6 ? 'tailLamp' : name); return name;
  },
  lib: (use, mats) => ({ ...clearGlass(use), redGlass: use(new THREE.MeshPhysicalMaterial({ color: 0x7a0404, roughness: .05, transparent: true, opacity: .68, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { envMapIntensity: 1.2 }),
    headLamp: use(follow(mats.Light_C.clone(), M.head, 'head', .3)), tailLamp: use(follow(mats.Light_C.clone(), M.tail, 'tail', .8)) }),
  tune(m, n) {
    if (n === 'Chassis') { shrink(m, 1024); m.normalMap = null; } if (/^(Chassis|Grille_1|grille_2|Badges)$/.test(n)) { m.transparent = false; m.alphaTest = .4; m.metalness = .2; }                    // 4096'lık şasi dokusu alttan görünür, küçüğü yeter
    if (/^(Internl|Plastic)$/.test(n)) { m.metalness = 0; m.color.setScalar(2); m.envMapIntensity = 1.5; } if (n === 'Tire') { m.metalness = 0; m.roughness = .85; } if (n === 'Rims') { m.metalness = .6; m.roughness = .3; } if (n === 'Light_C') m.emissiveIntensity = 0; if (n === 'mirror') { m.metalness = 1; m.roughness = .05; }
  },
}), { headAt: at(.67, .67, -1.88), tailAt: at(.68, .82, 2.10) });
