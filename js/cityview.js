/* Şehir binalarının çizimi. Her binanın hafif hâli hep sahnededir (420 m'lik karelerde birkaç ağ). Kameranın yakınındaki 60 m'lik
   parçalar tam ayrıntıyla kare kare kurulur, hazır olunca hafif hâlleri kapatılır; uzaklaşınca silinip hafif hâle dönülür. */
import * as THREE from 'three';
import { min, max, hypot, floor } from './utils.js';
import { scene } from './scene.js';
import { view, chunked } from './chunks.js';
import { DETAIL_LAYER } from './reflections.js';
import { makeCanvas, asTexture } from './textures.js';
import { materials, signMaterial, HouseBatch, geometry } from './facadekit.js';
import { signAtlas } from './signkit.js';
import { drawNear, drawFar } from './housedraw.js';

const CELL = 60, FAR = 420, BUDGET = 2;                                 // yakın parça ve uzak kare boyu (m); karede kuruluşa ayrılan süre (ms)

export function createCity(textures, houses) {
  const spec = materials(textures), SIGN = { cast: false, detail: true };
  const mesh = (o, sp, mat = sp.mat) => { const m = new THREE.Mesh(geometry(o), mat); m.name = 'ev-' + o.key; m.castShadow = sp.cast !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; if (sp.detail) m.layers.set(DETAIL_LAYER); return m; };

  /* --- Uzak hâl: her binanın üçgenleri dizinde bir aralıktır; yakın hâli kurulunca o aralık sıfırlanır --- */
  const F = new HouseBatch(FAR), far = new Map();
  for (const h of houses) { F.key = `${floor(h.cx / FAR)},${floor(h.cz / FAR)}`; const names = [`wall|${F.key}`, `glass|${F.key}`], before = names.map(n => F.sets.get(n)?.ni || 0); if (h.draw) { for (const _ of h.draw(F, h, null, true)); } else drawFar(F, h);
    h.far = names.map((n, k) => [n, before[k], (F.sets.get(n)?.ni || 0) - before[k]]).filter(x => x[2]); }
  for (const [k, o] of F.sets) { const m = mesh(o, spec[o.key]); m.castShadow = false; far.set(k, { index: m.geometry.index, saved: m.geometry.index.array.slice() }); chunked(m, { far: 2600 }); }
  F.sets.clear();
  const show = (h, on) => { for (const [k, s, n] of h.far) { const { index, saved } = far.get(k); if (on) index.array.set(saved.subarray(s, s + n), s); else index.array.fill(0, s, s + n); index.addUpdateRange(s, n); index.needsUpdate = true; } };

  /* --- Yakın parçalar --- */
  const cells = new Map();
  for (const h of houses) { const k = `${floor(h.cx / CELL)},${floor(h.cz / CELL)}`; let c = cells.get(k); if (!c) cells.set(k, c = { houses: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, group: null, sign: null, d: 0 });
    c.houses.push(h); c.x0 = min(c.x0, h.cx); c.x1 = max(c.x1, h.cx); c.z0 = min(c.z0, h.cz); c.z1 = max(c.z1, h.cz); }
  const distance = (c, p) => hypot(max(c.x0 - p.x, 0, p.x - c.x1), max(c.z0 - p.z, 0, p.z - c.z1));
  const stats = { buildings: houses.length, shops: houses.reduce((a, h) => a + h.plan.low.filter(e => e.t === 'shop').length, 0), near: 0 };

  function* build(c) {
    const B = new HouseBatch(1e9, true); B.key = 0;
    let shops = 0, plates = 0; for (const h of c.houses) for (const e of h.plan.low) if (e.t === 'shop') shops++; else if (e.t === 'door') plates++;
    const signs = signAtlas(shops + Math.ceil(plates / 2));
    for (const h of c.houses) { yield* (h.draw ? h.draw(B, h, signs, false) : drawNear(B, h, signs)); yield; }
    /* Ağlar sahneye tek tek, hiçbir şey çizmeden girer: ekran kartına yükleme de karelere yayılır. Hepsi hazır olunca birlikte görünür. */
    const group = new THREE.Group(); group.matrixAutoUpdate = false; scene.add(group);
    for (const o of B.sets.values()) { let m; if (o.key === 'sign') { c.sign = signMaterial(signs.texture()); m = mesh(o, SIGN, c.sign); } else m = mesh(o, spec[o.key]); m.geometry.setDrawRange(0, 0); m.frustumCulled = false; group.add(m); yield; }
    for (const m of group.children) { m.geometry.setDrawRange(0, Infinity); m.frustumCulled = true; }
    c.group = group; for (const h of c.houses) show(h, false); stats.near += c.houses.length; detail(c);
  }
  function drop(c) {
    for (const h of c.houses) show(h, true); scene.remove(c.group); for (const m of c.group.children) m.geometry.dispose();
    if (c.sign) { c.sign.map.dispose(); c.sign.dispose(); c.sign = null; } c.group = null; stats.near -= c.houses.length;
  }
  /** Yaprak, korkuluk çubuğu, dükkân önü eşyası yalnız yakındayken çizilir. */
  const detail = c => { for (const m of c.group.children) if (m.name === 'ev-fine') m.visible = c.d < 20 + 30 * view.k; };

  let queue = [], job = null, building = null, tick = 0;
  function survey(p) {
    const R = 30 + 40 * view.k; queue = [];
    for (const c of cells.values()) { c.d = distance(c, p); if (c.group) { if (c.d > R + 30) drop(c); else detail(c); } else if (c.d < R && c !== building) queue.push(c); }
    queue.sort((a, b) => a.d - b.d);
  }
  /** Bir adım: bir bina ya da bir ağ. İş kalmadıysa false. */
  function step() {
    if (!job) { const c = queue.shift(); if (!c) return false; if (c.group) return true; building = c; job = build(c); }
    if (job.next().done) job = building = null;
    return true;
  }

  /* Gölgelendiriciler yükleme ekranında derlensin diye her malzemeden görünmeyen bir örnek */
  const blank = () => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aF', 4], ['aG', 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n)); return g; };
  const samples = new THREE.Group(); samples.visible = false;
  for (const sp of [...Object.values(spec), { ...SIGN, mat: signMaterial(asTexture(makeCanvas(4, 4, () => {}))) }]) { const m = new THREE.Mesh(blank(), sp.mat); m.castShadow = sp.cast !== false; m.receiveShadow = true; if (sp.detail) m.layers.set(DETAIL_LAYER); samples.add(m); }
  scene.add(samples);

  return {
    stats,
    /** Her karede: kameraya göre gerekenleri seçer ve süre bütçesi kadar kurar. */
    update(p) { if (tick++ % 8 === 0) survey(p); const t0 = performance.now(); while (step() && performance.now() - t0 < BUDGET); },
    /** Işınlanınca ve açılışta: çevredeki her şeyi hemen kurar. */
    prime(p) { survey(p); while (step()); },
    /** Kuruluş sürüyor mu? (testler bekler) */
    get busy() { return !!job || queue.length > 0; },
  };
}
