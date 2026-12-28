/* Dünya bölgeleri: sahne 340 m'lik karelere ayrılır. Her nesne kendi karesinin öbeğinde durur ve görüş uzaklığını bildirir.
   Uzak karelerin tamamı tek anahtarla kapanır; açık karelerde yalnızca menzildeki nesneler çizilir. Duran nesnelerin dönüşümü bir kez hesaplanır, her karede dolaşılmaz. */
import * as THREE from 'three';
import { scene } from './scene.js';
import { fadeScale } from './fade.js';

export const CHUNK = 340, chunks = new Map();
/** Görüş uzaklıklarının ortak katsayısı (kalite kademesi). */
export const view = { k: 1 };
const still = () => {}, box = new THREE.Box3(), HYST = 1.06;
function chunkAt(x, z) { const i = Math.floor(x / CHUNK), j = Math.floor(z / CHUNK), k = i * 4096 + j; let c = chunks.get(k);
  if (!c) { const g = new THREE.Group(); g.name = `bölge ${i},${j}`; g.matrixAutoUpdate = false; g.updateMatrixWorld = still; scene.add(g); chunks.set(k, c = { g, x: (i + .5) * CHUNK, z: (j + .5) * CHUNK, reach: 0, items: [] }); } return c; }
/** Nesnenin dünya küresi. */
function sphereOf(o) { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); return o.boundingSphere.clone().applyMatrix4(o.matrixWorld); } if (o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); } return box.setFromObject(o).getBoundingSphere(new THREE.Sphere()); }
/** Duran bir nesneyi bölgesine koyar. far: bu uzaklıktan (m) sonra çizilmez; near: bundan yakındayken çizilmez (uzak hâl); show: görünürlüğü başka kod yönetiyorsa false */
export function chunked(o, { far = Infinity, near = 0, show = true } = {}) {
  o.updateMatrixWorld(true); const s = sphereOf(o), c = chunkAt(s.center.x, s.center.z); c.g.add(o); const e = { o, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius, far, near, on: true }; if (show && (far < Infinity || near)) c.items.push(e);
  c.reach = Math.max(c.reach, Math.hypot(s.center.x - c.x, s.center.z - c.z) + e.far + e.r); return o; }
/** Aynı şeyin ayrıntı düzeyleri: her an yalnız biri görünür. limits: her düzeyin bittiği uzaklık (m); sonuncusu Infinity olabilir. */
export function chunkedLods(levels, limits) { let s; for (const o of levels) { o.updateMatrixWorld(true); s ||= sphereOf(o); } const c = chunkAt(s.center.x, s.center.z); levels.forEach((o, k) => { c.g.add(o); o.visible = k === levels.length - 1; }); c.items.push({ levels, limits, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius, cur: levels.length - 1 }); c.reach = Math.max(c.reach, Math.hypot(s.center.x - c.x, s.center.z - c.z) + s.radius + limits.at(-1)); }
/** Kameraya göre bölgeleri ve içindekileri açıp kapatır; birkaç karede bir çağrılması yeter. Eşikte titremesin diye kapanma uzaklığı biraz büyüktür. */
export function updateChunks(p) { let open = 0; const K = 1 / view.k; fadeScale(view.k);
  for (const c of chunks.values()) { const on = Math.hypot(p.x - c.x, p.z - c.z) < c.reach * (c.g.visible ? HYST : 1); if (c.g.visible !== on) c.g.visible = on; if (!on) continue; open++;
    for (const e of c.items) { const d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) - e.r;
      if (e.levels) { const q = d * K; const n = e.limits.findIndex((l, i) => q < l * (i === e.cur ? HYST : 1)); if (n !== e.cur) { if (e.cur >= 0) e.levels[e.cur].visible = false; if (n >= 0) e.levels[n].visible = true; e.cur = n; } continue; }
      const k = e.on ? HYST : 1, R = e.r * (k - 1), v = d * K < e.far * k + R && (!e.near || d * K > e.near / k); if (v !== e.on) e.o.visible = e.on = v; } }
  return open; }

const hidden = [];
/** Yansıma küpünde birkaç pikselden küçük kalacak nesneleri geçici olarak kapatır. k: yarıçap / uzaklık; reach: bundan uzakta (m) yalnızca arazi ve orman örtüsü kalır */
export function hideSmall(p, k, reach) { hidden.length = 0; const off = o => { if (o.visible) { o.visible = false; hidden.push(o); } };
  for (const c of chunks.values()) if (c.g.visible) for (const e of c.items) { const o = e.levels ? e.levels[e.cur] : e.o; if (!o?.visible) continue; const d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z); if (e.r < k * d || !e.levels && d - e.r > reach) off(o); } }
export function showSmall() { for (const o of hidden) o.visible = true; }

/** Uzun bir şeridin köşe verisini paylaşan parçalar: her biri kendi bölgesinde elenir, aralarında dikiş olmaz.
    @param cols enine köşe sayısı, rows parça başına sıra */
export function pieces(geo, cols, rows) {
  const idx = geo.index.array, pos = geo.attributes.position, buckets = new Map(); for (let t = 0; t < idx.length; t += 3) { const k = Math.floor(Math.floor(Math.min(idx[t], idx[t + 1], idx[t + 2]) / cols) / rows); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(idx[t], idx[t + 1], idx[t + 2]); }
  return [...buckets.values()].map(l => share(geo, l, pos)); }
export function share(geo, index, pos = geo.attributes.position) { const g = new THREE.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(index); const v = new THREE.Vector3(); box.makeEmpty(); for (const i of index) box.expandByPoint(v.fromBufferAttribute(pos, i)); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g; }
