/* Aston Martin DB11: sketchfab/aston_martin_db11.glb dosyasından. Model: "Aston Martin db11", Black Snow, sketchfab.com, CC BY 4.0.
   Dosyada kaputun altında iki motor ve bütün süspansiyon da vardır: dışarıdan görünmedikleri için kurulmazlar. */
import * as THREE from 'three';
import { max } from './utils.js';
import { DB11 } from './cars.js';
import { loadCar, buildModelCar, split, clearGlass } from './modelCar.js';

export const loadDB11 = onProgress => loadCar('Aston Martin DB11', '../sketchfab/aston_martin_db11.glb', 4.739, onProgress);
const ROLE = { amdb11: 'paint', amdb11_glass_tint: 'rearGlass', amdb11_rearglass: 'redGlass', amdb11_taillight: 'tail', amdb11_chmsl: 'tail', amdb11_signal_RL: 'tail', amdb11_signal_RR: 'tail', amdb11_reverselight: 'revL', amdb11_headlight: 'head', amdb11_highbeam: 'head', amdb11_runninglight: 'led' };
export const buildDB11 = (M, mesh, body, root, model) => buildModelCar(M, mesh, body, root, model, {
  phys: DB11, tyre: /^Scene_-_Root/, spin: /mirror$|black_ext|brake$/, cabin: /leather|finish|interior|symbols|badging_chrome/,
  skip: /amdb11_(engbaycrap|engine|intake|radiator|strutbrace|bumperbar|tierod|swaybar|subframe|strut|steeringbox|lowerarm|upperarm|hub|spring|shock|halfshaft|diff)_/,
  role: ({ g, name, part }) => /headlightglass/.test(part) ? 'cover' : name === 'amdb11_glass' ? split(g, c => c.y > .85 ? 'glass' : 'cover') : /bumper|trunk|hood|body/.test(part) && /black_ext|_amr$/.test(name) ? 'amdb11_black_2' : ROLE[name] || name,                     // aynı malzeme jantta gümüş, gövde altında siyahtır
  lib: use => { const clear = (color, opacity, e) => use(new THREE.MeshPhysicalMaterial({ color, roughness: .05, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { envMapIntensity: e }); return { ...clearGlass(use), rearGlass: clear(0x08090a, .55, 1.3), redGlass: clear(0x500404, .45, 1.2) }; },
  tune(m, n) { if (/leather|finish|interior|stitch|detail|trim|grey|misc$|black/.test(n)) { m.metalness = 0; m.color.setRGB(max(m.color.r, .022), max(m.color.g, .022), max(m.color.b, .024)); } if (/leather|finish|interior/.test(n)) m.envMapIntensity = 1.5; if (/^Scene/.test(n)) { m.color.set(0x141415); m.metalness = 0; m.roughness = .9; } },
});
