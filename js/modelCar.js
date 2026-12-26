/* Hazır .glb arabalar için ortak araçlar: indirme, görevlere ayırma, malzeme başına birleştirme, teker ekseni. rx7.js, sf90.js, f40glb.js, charger.js, viper.js, corvette.js, modena.js, rx8.js ve db11.js kullanır.
   Ölçek, yön ve zemin glb.js'te bulunur. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, max, min } from './utils.js';
import { parseGlb } from './glb.js';

const STALL = 20000, X = new THREE.Vector3(1, 0, 0);                                      // indirmenin durmuş sayıldığı süre (ms)

/** Dosyayı indirip okur. Hata olursa konsola yazar ve null döndürür: araç listede kapalı kalır, oyun sürer. onProgress: 0–1. */
export async function loadCar(name, path, length, onProgress = () => {}, otherwise = 'Araç listede kapalı kalır, oyun öteki arabalarla sürer.') {
  const url = new URL(path, import.meta.url).href, stop = new AbortController(); let timer = 0; const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('indirme durdu')), STALL); };
  try {
    alive(); const res = await fetch(url, { signal: stop.signal }); if (!res.ok) throw new Error(`sunucu ${res.status} döndürdü`);
    const all = +res.headers.get('content-length') || 19e6, parts = [], reader = res.body.getReader(); let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; alive(); parts.push(value); got += value.length; onProgress(min(got / all, 1)); }
    clearTimeout(timer); const data = new Uint8Array(got); let at = 0; for (const p of parts) { data.set(p, at); at += p.length; }
    return await parseGlb(data.buffer, false, { length, width: 9 });
  } catch (e) { clearTimeout(timer); console.warn(`${name} modeli yüklenemedi (${url}): ${e.message.replace(/\.$/, '')}. ${otherwise}`); return null; }
}

/** Aynı görevdeki geometrileri biriktirir, sonunda görev başına tek ağ kurar. */
export class Sets {
  s = {};
  put(k, g) { if (g) (this.s[k] ||= []).push(g); }
  geo(k) { const l = this.s[k]; if (l?.some(g => g.attributes.color)) for (const g of l) if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return l ? l.length > 1 ? mergeGeometries(l) : l[0] : null; }
  each(f) { for (const k of Object.keys(this.s)) f(k, this.geo(k)); }
}
/** Dokunun ortalama rengi: uzaktaki tek renkli rakip ağlarında dokunun yerine geçer. */
export function flatten(m, dim = 1) {
  const c = m.color.clone(), img = m.map?.image; if (img) { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data, a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) a[k] += d[i + k] / 64 / 255; c.multiply(new THREE.Color().setRGB(...a, THREE.SRGBColorSpace)); }
  m.userData.flat = { color: c.multiplyScalar(dim), rough: max(m.roughness, .3), metal: m.metalness }; return m;
}
/** Dokunun okunabilir kopyası: (u, v) → [kırmızı, yeşil, mavi] 0–255. */
export function pixels(map) { const w = map.image.width, h = map.image.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(map.image, 0, 0); const d = g.getImageData(0, 0, w, h).data, f = x => x - Math.floor(x); return (u, v) => { const i = (min(Math.floor(f(v) * h), h - 1) * w + min(Math.floor(f(u) * w), w - 1)) * 4; return [d[i], d[i + 1], d[i + 2]]; }; }
/** (u, v) → parlaklık 0–1. */
export function sampler(map) { const p = pixels(map); return (u, v) => { const [r, g, b] = p(u, v); return (r + g + b) / 765; }; }

/* ---------- Geometri yardımcıları ---------- */
/** Ağı araba eksenine taşınmış, yalın (konum, normal, uv, varsa renk) bir kopyaya çevirir. */
export function bake(o, inv) {
  const { position: p, normal: n, uv } = o.geometry.attributes, m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(m), P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), U = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, i * 3); if (n) v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, i * 3); if (uv) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); } }
  const g = build(P, N, U, o.geometry.index ? Array.from(o.geometry.index.array) : Array.from({ length: p.count }, (_, i) => i), !n), c = o.geometry.attributes.color; if (c) { const C = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { C[i * 3] = c.getX(i); C[i * 3 + 1] = c.getY(i); C[i * 3 + 2] = c.getZ(i); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); } return g;
}
export function build(P, N, U, I, normals = false) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); if (normals) g.computeVertexNormals(); return g; }
/** Üçgenleri test(orta nokta) sonucuna göre ayrı geometrilere böler; kullanılmayan köşeler atılır. */
export function split(g, test) {
  const { position: p, normal: n, uv, color } = g.attributes, I = g.index.array, out = new Map(), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) { c.set(0, 0, 0); for (let e = 0; e < 3; e++) c.add(v.fromBufferAttribute(p, I[t + e])); const k = test(c.divideScalar(3), t); if (k === null) continue; let l = out.get(k); if (!l) out.set(k, l = []); l.push(I[t], I[t + 1], I[t + 2]); }
  const res = {}; for (const [k, l] of out) { const id = new Map(), P = [], N = [], U = [], C = [], J = l.map(i => { let w = id.get(i); if (w === undefined) { id.set(i, w = id.size); P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(uv.getX(i), uv.getY(i)); if (color) C.push(color.getX(i), color.getY(i), color.getZ(i)); } return w; }); res[k] = build(new Float32Array(P), new Float32Array(N), new Float32Array(U), J); if (color) res[k].setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); } return res;
}
/** Aynı konumdaki köşeleri kaynaştırıp birbirine değmeyen adaları bulur: { of: üçgenin adası, list: [{ box, c }] }. */
export function islands(g) {
  const p = g.attributes.position, I = g.index.array, key = new Map(), of = new Int32Array(p.count), par = [], find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; let w = key.get(k); if (w === undefined) { key.set(k, w = par.length); par.push(w); } of[i] = w; }
  for (let t = 0; t < I.length; t += 3) { par[find(of[I[t + 1]])] = find(of[I[t]]); par[find(of[I[t + 2]])] = find(of[I[t]]); }
  const map = new Map(), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { const r = find(of[i]); let q = map.get(r); if (!q) map.set(r, q = { box: new THREE.Box3(), c: new THREE.Vector3() }); q.box.expandByPoint(v.fromBufferAttribute(p, i)); } for (const q of map.values()) q.box.getCenter(q.c);
  return { list: [...map.values()], at: t => map.get(find(of[I[t]])) };
}

/** Tekerleğin gerçek dönüş ekseni: dönel simetrik bir cismin köşe dağılımının en dar olduğu yön (kuvvet yinelemesi). */
export function axleOf(g, start = X) {
  const p = g.attributes.position, m = new THREE.Vector3(), v = new THREE.Vector3(), C = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < p.count; i++) m.add(v.fromBufferAttribute(p, i)); m.divideScalar(p.count);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(m); C[0] += v.x * v.x; C[1] += v.y * v.y; C[2] += v.z * v.z; C[3] += v.x * v.y; C[4] += v.x * v.z; C[5] += v.y * v.z; }
  const T = C[0] + C[1] + C[2], a = start.clone(); for (let k = 0; k < 90; k++) a.set((T - C[0]) * a.x - C[3] * a.y - C[4] * a.z, (T - C[1]) * a.y - C[3] * a.x - C[5] * a.z, (T - C[2]) * a.z - C[4] * a.x - C[5] * a.y).normalize(); return a;
}

/** Bir tekerlek kurar: pivot (direksiyon) > tilt (kamber) > spin (dönüş). sets: { spin: [[geometri, malzeme]], still: [...] } parçaları pivotun merkezine göredir.
    Dosyalarda teker kamberli durabilir: gerçek eksen (axis) tilt grubuna verilir, yoksa teker dönerken yalpalar. */
export function mountWheel(mesh, root, at, axis, spinning, still, f, turn = 1) {
  const pivot = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(), R = at.y, back = new THREE.Quaternion(); pivot.position.copy(at); pivot.add(tilt); tilt.add(spin); root.add(pivot);
  if (axis) { back.setFromUnitVectors(axis, X); tilt.quaternion.setFromUnitVectors(X, new THREE.Vector3(axis.x, axis.y * turn, axis.z)); }
  for (const [g, m] of spinning) mesh(g.userData.level ? g : Object.assign(g.applyQuaternion(back), { userData: { level: true } }), m, spin).rotation.y = turn < 0 ? PI : 0;
  for (const [g, m] of still) mesh(g, m, pivot).rotation.y = turn < 0 ? PI : 0;
  return { pivot, spin, f, R };
}
/** Çok parçalı tekerin ekseni ve göbeği: en yuvarlak halkadan ölçülür (lastik yere basık, jant asimetrik olabilir). Halka yoksa null.
    fixed: üçgen numarası jantla dönmeyen büyük parçadan mı (toz kapağı gibi, göbeği eksenden kaçık). */
export function findAxle(g, least = .3) {
  const I = islands(g), v = new THREE.Vector3(), s = new THREE.Vector3(), off = new Set(); let best = null; const big = [];
  for (const i of I.list) { if (i.box.getSize(s).y < least) continue; const e = split(g, (_, t) => I.at(t) === i ? 'on' : null).on, axis = axleOf(e), hub = hubOf(e, axis), p = e.attributes.position, far = new Array(12).fill(0);
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).sub(hub).projectOnPlane(axis); const q = Math.floor((Math.atan2(v.y, v.z) / PI + 1) * 6) % 12; far[q] = max(far[q], v.length()); }
    const spread = max(...far) - min(...far), c = { i, axis, hub, spread }; big.push(c); if (!best || spread < best.spread) best = c; }
  if (!best) return null; for (const c of big) if (v.copy(c.hub).sub(best.hub).projectOnPlane(best.axis).length() > .02) off.add(c.i); return { axis: best.axis, hub: best.hub, fixed: t => off.has(I.at(t)) };
}
/** Döner cismin eksen çevresindeki gerçek merkezi: eksene dik düzlemdeki kutunun ortası. */
export function hubOf(g, axis) { const q = new THREE.Quaternion().setFromUnitVectors(axis, X), b = new THREE.Box3(), v = new THREE.Vector3(), p = g.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyQuaternion(q)); return b.getCenter(new THREE.Vector3()).applyQuaternion(q.invert()); }

/** Direksiyonu ayrı döner gruba koyar (z ekseni sürücüye bakar). rim: malzeme → geometriler, ring: simidin adası, pick: ad → malzeme. */
export function mountSteering(mesh, group, rim, ring, pick) {
  const tilt = new THREE.Group(), swheel = new THREE.Group(); tilt.add(swheel); group.add(tilt); if (!ring) return swheel;
  const main = Object.values(rim).flat().flatMap(g => { const I = islands(g), e = split(g, (_, t) => I.at(t).c.distanceTo(ring.c) < .002 ? 'on' : null).on; return e ? [e] : []; })[0], z = axleOf(main, new THREE.Vector3(0, .3, 1).normalize()); if (z.z < 0) z.negate();
  const p = main.attributes.position, up = new THREE.Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), side = new THREE.Vector3().crossVectors(up, z), v = new THREE.Vector3(), c = ring.c, half = (ring.box.max.x - ring.box.min.x) / 2; let top = -9; for (let i = 0; i < p.count; i++) top = max(top, v.fromBufferAttribute(p, i).sub(c).dot(up));                  // altı düz simit: merkez, tepeden yarıçap kadar aşağıda
  tilt.position.copy(c).addScaledVector(up, top - half); tilt.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, z)); tilt.updateMatrix(); const back = tilt.matrix.clone().invert(); for (const [k, l] of Object.entries(rim)) for (const g of l) mesh(g.applyMatrix4(back), pick(k), swheel, false);
  return swheel;
}
/** Sol ve sağ lambanın ışık noktası: verilen geometrilerin sağ yarısının ortası, gövdenin 4 cm dışında. Lamba bulunamazsa d. */
export function lampPair(list, d) {
  const b = new THREE.Box3(), c = new THREE.Vector3(...d); for (const g of list) { const e = split(g, q => q.x > .3 ? 'on' : null).on; if (e) { e.computeBoundingBox(); b.union(e.boundingBox); } }
  if (!b.isEmpty()) { b.getCenter(c); c.z = c.z < 0 ? b.min.z : b.max.z; } return [-1, 1].map(s => [s * c.x, c.y, c.z + Math.sign(c.z) * .04]);
}

/** Teker adları olmayan dosyalar için genel kurucu: dört köşe lastiklerden bulunur, lastiğin içinde kalan parçalar o tekere geçer.
    R: { phys, tyre, spin, cabin (malzeme adı desenleri), skip (kurulmayacak parçaların adı), column (direksiyon miliyle tek parçaysa simidin derinlik sınırı, m), role(parça) → görev, { görev: geometri } ya da null, lib(use) → göreve özel malzemeler, tune(malzeme, ad) }. Görev adı M'de varsa oyunun malzemesi (boya, stop, far), yoksa dosyanınki kullanılır. Sonu @ olan görev camla birlikte kokpit kamerasında gizlenir. */
export function buildModelCar(M, mesh, body, root, model, R) {
  const group = new THREE.Group(), cabinGrp = new THREE.Group(), deck = new THREE.Group(), inside = new THREE.Group(), S = new Sets(), box = new THREE.Box3(), own = [], mats = {}, lampGeo = { tail: [], head: [] }; group.add(cabinGrp, deck); body.add(group, inside); inside.visible = false; model.group.updateMatrixWorld(true);
  const inv = model.group.matrixWorld.clone().invert(), parts = [], use = (m, o = {}) => { Object.assign(m, o); if (!own.includes(m)) own.push(m); return m; }, v = new THREE.Vector3(), { phys } = R;
  model.group.traverse(o => { if (o.isMesh && o.visible) { const part = `${o.parent?.name} ${o.name}`; if (R.skip?.test(part)) return; const g = bake(o, inv); g.computeBoundingBox(); parts.push({ g, m: o.material, name: o.material.name, part }); } });

  /* Dört köşe: lastiklerin kutuları. Aksların ortası fizikteki ortaya gelir. */
  const tyres = parts.filter(p => R.tyre.test(p.name)), all = new THREE.Box3(); tyres.forEach(p => all.union(p.g.boundingBox)); const zm = all.getCenter(new THREE.Vector3()).z, corner = Array.from({ length: 4 }, () => new THREE.Box3()), cornerOf = c => (c.z > zm ? 2 : 0) + (c.x > 0 ? 1 : 0);
  for (const p of tyres) { const a = p.g.attributes.position; for (let i = 0; i < a.count; i++) corner[cornerOf(v.fromBufferAttribute(a, i))].expandByPoint(v); }
  const at = corner.map(b => b.getCenter(new THREE.Vector3())), shift = (phys.b - phys.a) / 2 - (at[0].z + at[2].z) / 2, room = corner.map(b => b.clone().expandByScalar(.01)), W = corner.map(() => ({ spin: new Sets(), still: new Sets() }));
  for (const p of parts) { const { g } = p; if (!room.some(b => b.intersectsBox(g.boundingBox))) continue; const I = islands(g), tag = new Map(), out = split(g, (_, t) => { const i = I.at(t); let k = tag.get(i); if (k === undefined) { const w = cornerOf(i.c), on = room[w].containsBox(i.box); tag.set(i, k = !on ? 'body' : (R.tyre.test(p.name) || R.spin.test(p.name) || Math.hypot(i.c.y - at[w].y, i.c.z - at[w].z) < .02 && i.box.max.y - i.box.min.y < .2 ? 'spin' : 'still') + w); } return k; });
    for (const [k, e] of Object.entries(out)) if (k !== 'body') { mats[p.name] ||= p.m; W[+k.at(-1)][k.slice(0, -1)].put(p.name, e); } p.g = out.body; }

  /* Direksiyon: iç mekânda sürücünün önündeki, simit ölçüsündeki ada ve onun düzleminde duran parçalar */
  const rim = {}, HOLD = new THREE.Box3(), axis = new THREE.Vector3(); let ring = null, best = 0; const inCabin = parts.filter(p => p.g && R.cabin.test(p.name)).map(p => ({ p, I: islands(p.g) }));
  for (const { p, I } of inCabin) for (const i of I.list) { const w = i.box.max.x - i.box.min.x, h = i.box.max.y - i.box.min.y; if (w > .30 && w < .46 && h > .18 && h < .46 && Math.abs(i.c.x) > .22 && i.c.y > .5 && i.c.z < zm + .35 && i.box.max.z - i.box.min.z < (R.column || .3) && w * h > best) { const e = split(p.g, (_, t) => I.at(t) === i ? 'on' : null).on, a = axleOf(e, new THREE.Vector3(0, .3, 1).normalize()); if (Math.abs(a.z) < .6) continue; best = w * h; ring = i; axis.copy(a); } }
  if (ring) { HOLD.copy(ring.box).expandByScalar(.02); for (const { p, I } of inCabin) { const c = split(p.g, (_, t) => { const i = I.at(t); return HOLD.containsBox(i.box) && Math.abs(v.copy(i.c).sub(ring.c).dot(axis)) < .07 ? 'rim' : 'rest'; }); p.g = c.rest; if (c.rim) { mats[p.name] ||= p.m; (rim[p.name] ||= []).push(c.rim); } } }

  for (const p of parts) { if (!p.g) continue; mats[p.name] ||= p.m; p.g.computeBoundingBox(); box.union(p.g.boundingBox); const r = R.role(p); if (!r) continue; for (const [k, g] of typeof r === 'string' ? [[r, p.g]] : Object.entries(r)) { S.put(k, g); lampGeo[k.replace(/Lamp$/, '')]?.push(g); } }
  const lib = R.lib(use, mats), pick = k => lib[k] || (k in mats ? mats[k] : M[k]); for (const [n, m] of Object.entries(mats)) { m.roughness = max(m.roughness, .14); R.tune?.(m, n); use(flatten(m, .6), {}); }
  S.each((k, g) => { const n = k.replace(/@$/, ''), m = pick(n), o = mesh(g, m, m === lib.glass || n !== k ? cabinGrp : group); if (m.transparent) { o.renderOrder = 2; o.castShadow = false; } });
  const swheel = mountSteering(mesh, group, rim, ring, pick), X1 = box.max.x, H = box.max.y;
  const res = { group, cabinGrp, deck, pods: [], tailAt: lampPair(lampGeo.tail, [X1 * .6, H * .55, box.max.z]), headAt: lampPair(lampGeo.head, [X1 * .6, H * .5, box.min.z]), own, box, mats, inside, swheel };
  for (const o of [group]) o.position.z = shift; for (const l of [res.tailAt, res.headAt]) for (const q of l) q[2] += shift; box.translate(v.set(0, 0, shift));
  res.wheels = at.map((p, k) => { const w = W[k], one = Object.values(w.spin.s).flat(), pos = p.clone(), ax = findAxle(mergeGeometries(one.map(g => { const e = g.clone(); for (const n of Object.keys(e.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') e.deleteAttribute(n); return e; }))); if (ax) pos.copy(ax.hub).addScaledVector(ax.axis, (p.x - ax.hub.x) / ax.axis.x);
    const list = s => { const l = []; s.each((n, g) => l.push([g.translate(-pos.x, -pos.y, -pos.z), pick(n)])); return l; }; const spin = list(w.spin), still = list(w.still); pos.z += shift; return mountWheel(mesh, root, pos, ax?.axis, spin, still, -pos.z); });
  return res;
}
const GRID = []; for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) GRID.push([a / 4, b / 4, 1 - (a + b) / 4]);
/** Rengi dokuya basılı gövdeyi ayırır. isPaint([k, y, m]): doku noktası gövde rengi mi. paint: tamamı boya olan üçgenler, decal: şerit ya da yazı taşıyanlar (under: altlarındaki boya), rest adıyla: boyasız olanlar. */
export function peel(g, m, isPaint, rest) {
  const read = m.userData.read ||= pixels(m.map), uv = g.attributes.uv, ix = g.index.array, r = split(g, (_, t) => { let n = 0; for (const w of GRID) { let u = 0, v = 0; w.forEach((k, e) => { u += k * uv.getX(ix[t + e]); v += k * uv.getY(ix[t + e]); }); n += isPaint(read(u, v)); } return n === GRID.length ? 'paint' : n ? 'mix' : rest; });
  if (r.mix) { r.decal = r.mix.clone(); if (r.paint) r.under = r.mix; else r.paint = r.mix; delete r.mix; } return r;
}
/** Dokunun gövde rengi (isPaint) saydamlaştırılmış kopyası: altından oyunun boyası görünür. */
export function keyed(map, isPaint) {
  const c = document.createElement('canvas'), { width: w, height: h } = map.image; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(map.image, 0, 0); const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) if (isPaint([d.data[i], d.data[i + 1], d.data[i + 2]])) d.data[i + 3] = 0; g.putImageData(d, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
/** Gereğinden büyük dokuyu küçültür (ekran kartı belleği). */
export function shrink(m, size) { const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(m.map.image, 0, 0, size, size); const t = m.map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; m.map = t; }
/** Araba camı ve lamba kapağı. */
export const clearGlass = use => { const f = (color, opacity, e) => use(new THREE.MeshPhysicalMaterial({ color, roughness: .04, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { envMapIntensity: e }); return { glass: f(0x0b0e10, .36, 1.4), cover: f(0x101316, .10, 1.3) }; };
/** Işığı oyunun bir lambasını (M.tail, M.head…) izleyen, kendi dokusunu koruyan malzeme. */
export function follow(m, lamp, kind, gain = 1) { m.emissive.copy(lamp.emissive); m.emissiveMap = m.map; Object.defineProperty(m, 'emissiveIntensity', { get: () => lamp.emissiveIntensity * gain, set() {} }); m.userData.lamp = kind; return m; }
