/* 1969 Dodge Charger R/T: sketchfab/1969_dodge_charger_rt.glb dosyasından. Model: "1969 Dodge Charger R/T", OUTPISTON, sketchfab.com, CC BY-NC-SA 4.0 (ticari olmayan kullanım; değiştirilmiş hâli aynı lisansla paylaşılır).
   Gövde rengi dosyada dokuya basılıdır: turuncu yüzeyler oyunun boyasına geçer, şerit ve yazılar üstüne çıkartma olarak döner. */
import * as THREE from 'three';
import { abs } from './utils.js';
import { CHARGER } from './cars.js';
import { loadCar, buildModelCar, split, islands, pixels, follow } from './modelCar.js';

export const loadCharger = onProgress => loadCar('Dodge Charger R/T', '../sketchfab/1969_dodge_charger_rt.glb', 5.28, onProgress);
const orange = ([r, g, b]) => abs(r - 196) + abs(g - 64) + abs(b - 24) < 70, GRID = []; for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) GRID.push([a / 4, b / 4, 1 - (a + b) / 4]);

/** Dokunun turuncusu saydamlaştırılmış kopyası: altından oyunun boyası görünür. */
function keyed(map) {
  const c = document.createElement('canvas'), { width: w, height: h } = map.image; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(map.image, 0, 0); const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) if (orange([d.data[i], d.data[i + 1], d.data[i + 2]])) d.data[i + 3] = 0; g.putImageData(d, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
export function buildCharger(M, mesh, body, root, model) {
  let read = null; const doors = [];
  const car = buildModelCar(M, mesh, body, root, model, {
    phys: CHARGER, tyre: /^Material\.008$/, spin: /^Material\.00[79]$/, cabin: /^Material\.005$/,
    role({ g, m, name, part }) {
      if (name === 'Vehicle_Exterior_mm_badges') return null; if (name === 'Material.004') return 'glass'; if (/TAILLIGHT|BRAKES/.test(part)) return 'tailLamp'; if (/HEADLIGHT/.test(part)) return 'headLamp'; 
      if (/BODY_mm_lights/.test(part)) return split(g, c => c.z > 2.4 && abs(c.x) < .55 && c.y < .56 ? 'revLamp' : name);
      if (/CHASSIS_mm_misc/.test(part)) { const I = islands(g), r = split(g, (_, t) => { const { box: b, c } = I.at(t), w = b.max.x - b.min.x; return w > .3 && w < .5 && abs(c.x) > .5 && c.z < -2.4 && b.max.y - b.min.y < .2 ? c.x < 0 ? 'left' : 'right' : 'rest'; }); for (const k of ['left', 'right']) if (r[k]) doors.push(r[k]); return { [name]: r.rest }; }
      if (name !== 'Material') return name;
      read ||= pixels(m.map); const uv = g.attributes.uv, ix = g.index.array, r = split(g, (_, t) => { let n = 0; for (const w of GRID) { let u = 0, v = 0; w.forEach((k, e) => { u += k * uv.getX(ix[t + e]); v += k * uv.getY(ix[t + e]); }); n += orange(read(u, v)); } return n === GRID.length ? 'paint' : n ? 'mix' : 'Material'; });
      if (r.mix) { r.decal = r.mix.clone(); if (r.paint) r.under = r.mix; else r.paint = r.mix; delete r.mix; } return r;
    },
    lib: (use, mats) => ({ under: M.paint, glass: use(new THREE.MeshPhysicalMaterial({ color: 0x0c1012, roughness: .04, transparent: true, opacity: .30, depthWrite: false, side: THREE.DoubleSide }), { envMapIntensity: 1.4 }),
      decal: use(mats.Material.clone(), { map: keyed(mats.Material.map), alphaTest: .5, roughness: .3, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), tailLamp: use(follow(mats['Material.006'].clone(), M.tail, 'tail', 1.4)), revLamp: use(follow(mats['Material.006'].clone(), M.revL, 'rev')), headLamp: use(follow(mats['Material.006'].clone(), M.head, 'head')) }),
    tune(m, n) { if (n === 'Material.005') { m.color.setScalar(2.4); m.envMapIntensity = 1.3; m.roughness = .75; } if (n === 'Material.001') { m.metalness = .55; m.roughness = .22; m.envMapIntensity = 1.2; } if (n === 'Material.007') { m.metalness = .6; m.roughness = .25; } if (n === 'Material.008') m.roughness = .85; },
  });
  /* Farlar ızgara kapaklarının arkasında saklıdır: yanınca kapak üst kenarından geriye doğru açılır */
  for (const g of doors) { g.computeBoundingBox(); const b = g.boundingBox, pod = new THREE.Group(); pod.position.set(0, b.max.y, b.min.z); mesh(g.translate(0, -b.max.y, -b.min.z), car.mats['Material.001'], pod, false); pod.userData = { open: -1.5, inner: new THREE.Group() }; pod.add(pod.userData.inner); car.group.add(pod); car.pods.push(pod); }
  return car;
}
