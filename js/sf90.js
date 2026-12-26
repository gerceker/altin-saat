/* Ferrari SF90 XX Stradale: sketchfab/2023_ferrari_sf90_xx_stradale.glb dosyasından. Model: "2023 Ferrari SF90 XX Stradale", Ddiaz Design, sketchfab.com, CC BY 4.0.
   İndirme ve ortak geometri araçları modelCar.js'te. Burada 1097 parça görevlerine ayrılıp malzeme başına tek ağda toplanır; iç mekân modelin kendisidir, direksiyon ayrılıp döndürülür. */
import * as THREE from 'three';
import { abs, max } from './utils.js';
import { SF90 } from './cars.js';
import { loadCar, bake, split, islands, findAxle, mountWheel, mountSteering, lampPair, Sets, flatten, sampler } from './modelCar.js';

const LENGTH = 4.85;                                                                // gerçek boy (m)
export const loadSF90 = onProgress => loadCar('Ferrari SF90 XX Stradale', '../sketchfab/2023_ferrari_sf90_xx_stradale.glb', LENGTH, onProgress);

/** @param model parseGlb sonucu. Dönen nesne öteki arabaların kurucularıyla aynı alanları taşır; own: çevre yansıması alacak kendi malzemeleri. */
export function buildSF90(M, mesh, body, root, model) {
  const { group: src, wheels: found } = model, group = new THREE.Group(), cabinGrp = new THREE.Group(), deck = new THREE.Group(), inside = new THREE.Group(), S = new Sets(), mats = {}, box = new THREE.Box3(), brakes = [], spots = [], front = [], own = []; group.add(cabinGrp, deck); body.add(group, inside); inside.visible = false; src.updateMatrixWorld(true);
  const mid = found ? found[0].pivot.position.z + SF90.a : 0, inv = new THREE.Matrix4().makeTranslation(0, 0, -mid).multiply(src.matrixWorld.clone().invert()), skip = new Set();                          // ön aks fizikteki yerine gelir
  found?.forEach(w => w.spin.traverse(o => { if (o.isMesh) skip.add(o); }));

  /* Direksiyon: iç mekânda sürücünün önünde duran, kutuya sığan adalar (jant, göbek, düğmeler, kulakçıklar) */
  const HOLD = new THREE.Box3(), rim = {}; let ring = null;
  const cabin = (k, g) => { if (HOLD.isEmpty()) { S.put(k, g); return; } const I = islands(g), c = split(g, (_, t) => HOLD.containsBox(I.at(t).box) ? 'rim' : 'rest'); S.put(k, c.rest); if (c.rim) (rim[k] ||= []).push(c.rim); };
  const list = []; src.traverse(o => { if (o.isMesh && !skip.has(o)) list.push(o); }); list.sort((a, b) => /InteriorA/.test(b.material.name) - /InteriorA/.test(a.material.name));

  for (const o of list) {
    const m = o.material, n = m.name.replace(/^.*2024_?/, ''), g = bake(o, inv); g.computeBoundingBox(); box.union(g.boundingBox);
    if (/callip/i.test(n)) { brakes.push([g, m]); continue; } if (/WindowInside|RED_GLASS/.test(n)) continue;                                         // ikinci cam katı ve şeffaf kırmızı kat gerekmez
    if (/^Paint/.test(n)) { S.put('paint', g); continue; }
    if (/^Window/.test(n)) { const I = islands(g); for (const [k, e] of Object.entries(split(g, (_, t) => { const b = I.at(t).box, h = b.max.y - b.min.y; return h > .08 && b.max.y > .95 ? 'glass' : b.min.y > .83 && b.min.z > 1.5 ? 'tail' : 'cover'; }))) S.put(k, e); continue; }              // bagaj kenarındaki küçük cam: üçüncü fren lambası
    if (/^Light/.test(n)) { lamps(g, m); mats[n] = m; continue; }
    mats[n] = m; if (/^InteriorA/.test(n)) { const I = islands(g); let best = 0; for (const i of I.list) { const b = i.box, w = b.max.x - b.min.x, h = b.max.y - b.min.y; if (w > .30 && w < .42 && h > .18 && h < .36 && abs(i.c.x) > .25 && i.c.y > .6 && w * h > best) { best = w * h; ring = i; } } if (ring) HOLD.copy(ring.box).expandByVector(new THREE.Vector3(.02, .02, .03)); }
    cabin(n, g);
  }

  /** Lambalar: önde üç çizgi gündüz farı, iç köşede projektör; arkada dokunun beyaz şeridi stop, tampondaki ince şerit geri vites. Kalanı kendi dokusuyla yuva olarak durur. */
  function lamps(g, m) {
    const I = islands(g), bright = sampler(m.map), uv = g.attributes.uv, ix = g.index.array, lit = t => { let u = 0, v = 0; for (let e = 0; e < 3; e++) { u += uv.getX(ix[t + e]) / 3; v += uv.getY(ix[t + e]) / 3; } return bright(u, v); };
    const role = (c, t) => { const { box: b, c: q } = I.at(t), w = b.max.x - b.min.x, h = b.max.y - b.min.y; if (q.z > 0) return q.y > .70 && q.y < .82 && lit(t) > .6 ? 'tail' : q.y < .60 && q.y > .40 && abs(q.x) > .3 ? 'revL' : 'bed'; return w > .10 && h < .03 && abs(q.x) > .78 ? 'led' : w < .08 && h > .05 && abs(q.x) > .5 && abs(q.x) < .62 ? 'head' : 'bed'; };
    for (const [k, e] of Object.entries(split(g, role))) { S.put(k === 'bed' ? 'LightA_Material' : k, e); if (k === 'tail') spots.push(e); if (k === 'head') front.push(e); }
  }

  /* Malzemeler: dosyadaki renk ve dokular korunur; yalnızca cam ve parlaklık oyunun ışığına uydurulur */
  const two = { side: THREE.DoubleSide }, use = (m, o) => { Object.assign(m, o); if (!own.includes(m)) own.push(m); return m; }, lib = {
    glass: use(new THREE.MeshPhysicalMaterial({ color: 0x0b0e10, roughness: .04, transparent: true, opacity: .40, depthWrite: false, ...two }), { envMapIntensity: 1.5 }), cover: use(new THREE.MeshPhysicalMaterial({ color: 0x0c0e10, roughness: .03, transparent: true, opacity: .10, depthWrite: false, ...two }), { envMapIntensity: 1.3 }) };
  for (const m of [...Object.values(mats), ...brakes.map(b => b[1])]) if (!m.userData.flat) use(flatten(m, .6), { roughness: max(m.roughness, .14), envMapIntensity: 1 });
  for (const [n, m] of Object.entries(mats)) if (/^(Interior|SeatBelt)/.test(n)) { m.color.multiplyScalar(3); m.envMapIntensity = 2; }                  // iç mekân dosyada neredeyse simsiyah: gölgede kalan kokpit okunur olsun
  const pick = k => lib[k] || mats[k] || M[k]; S.each((k, g) => { const m = pick(k), o = mesh(g, m, k === 'glass' ? cabinGrp : group); if (m.transparent) o.renderOrder = 2; });

  const swheel = mountSteering(mesh, group, rim, ring, pick);
  const H = box.max.y, W = box.max.x; return { group, cabinGrp, deck, pods: [], tailAt: lampPair(spots, [W * .66, H * .62, box.max.z - .1]), headAt: lampPair(front, [W * .6, H * .45, box.min.z + .5]), wheels: buildWheels(), own, box, inside, swheel };

  /** Teker başına parçalar malzemeye göre birleşir. Kaliperler en yakın tekerin pivotuna geçer: direksiyonla döner, jantla dönmez (diskler dosyada jantın parçasıdır). */
  function buildWheels() {
    const at = found ? found.map(w => w.pivot.position) : [[-.83, -SF90.a], [.83, -SF90.a], [-.83, SF90.b], [.83, SF90.b]].map(([x, z]) => new THREE.Vector3(x, SF90.R, z)), near = c => { let k = 0, d = 9; at.forEach((p, i) => { const l = Math.hypot(p.x - c.x, p.z - mid - c.z); if (l < d) { d = l; k = i; } }); return k; }, still = at.map(() => new Sets());
    for (const [g] of brakes) { g.computeBoundingBox(); still[near(g.boundingBox.getCenter(new THREE.Vector3()))].put('pad', g); }
    return at.map((p, k) => { const W = new Sets(), pos = new THREE.Vector3(p.x, p.y, p.z - mid), spin = [], rest = []; let m = null; found?.[k].spin.traverse(o => { if (o.isMesh) { m = o.material; W.put('w', bake(o, inv).translate(-pos.x, -pos.y, -pos.z)); } });
      const all = W.geo('w'), ax = all && findAxle(all), c = new THREE.Vector3(); if (ax) pos.add(c.copy(ax.hub).addScaledVector(ax.axis, -ax.hub.x / ax.axis.x));                                                              // göbek: eksenin lastik ortasından geçtiği yer
      if (all) { use(flatten(m, .8), { envMapIntensity: 1 }); const e = split(all, (_, t) => ax?.fixed(t) ? 'still' : 'spin'); spin.push([e.spin.translate(-c.x, -c.y, -c.z), m]); if (e.still) rest.push([e.still.translate(-c.x, -c.y, -c.z), m]); }
      const pad = still[k].geo('pad')?.translate(-pos.x, -pos.y, -pos.z); if (pad) rest.push([pad, brakes[0][1]]); return mountWheel(mesh, root, pos, ax?.axis, spin, rest, -pos.z); });
  }
}
