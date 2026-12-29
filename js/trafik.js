/* Trafik levhaları ve ışıkları. Levha modelleri: "Traffic Signs (20+ Assets) / Game Ready", murattd3v (Sketchfab), CC BY 4.0.
   Her levha anlamının olduğu yere konur; yeri yol ağından bulunur, elle koordinat verilmez. Işıklar yalnız görseldir. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { net, roads, mouths, viewpoints, boulevard, nearDeck } from './network.js';
import { schoolZones } from './yenisehir.js';
import { trunks, signs } from './sokak.js';
import { cornerDepth } from './corners.js';
import { getGroundHeight } from './terrain.js';
import { TOWNS, WX, WZ } from './plan.js';
import { scatter } from './scenery.js';
import { chunked } from './chunks.js';
import { glowing } from './city.js';
import { solid } from './solids.js';
import { uTime, keepDry } from './scene.js';
import { DETAIL_LAYER } from './reflections.js';

const { abs, min, max, hypot, sign, PI } = Math;
/** Modeldeki parçaların sırası. */
const LEVHA = { kasis: 0, isikli: 2, h60: 4, h50: 5, h30: 6, park: 8, durak: 10, parkYasak: 15, dur: 17, yolVer: 18, viraj: 19 };
const SCALE = .038, STREET_LINE = 10.6;                                  // levha yüzü ≈ 0,8 m; sokaktaki dur çizgisinin kavşağa uzaklığı

export async function buildTraffic(lamps = []) {
  const list = Object.fromEntries(Object.keys(LEVHA).map(k => [k, []])), lights = [], placed = [], q = {};
  const padded = (r, i, sd) => r.paved[i] + (sd > 0 ? r.padR : r.padL)[i], half = (r, i, sd) => r.style !== 'city' && r.walks?.[i] ? (sd > 0 ? r.offR : r.offL)[i] : padded(r, i, sd);

  /** Nokta hiçbir asfaltta, lambada ya da başka levhada değil mi? */
  const free = (x, z, gap = 2.5) => { const c = cornerDepth(x, z); if (c < .35) return false;
    for (const r of roads) { if (r.gap(x, z) > 20) continue; r.query(x, z, -1, q); if (!q.over && abs(q.lat) < half(r, q.i, q.lat > 0 ? 1 : -1) + .3) return false; }
    return !lamps.some(l => abs(l.x - x) < 1.4 && abs(l.z - z) < 1.4) && !trunks.some(t => abs(t[0] - x) < 1.7 && abs(t[1] - z) < 1.7) && !signs.some(t => abs(t.x - x) < 14 && abs(t.z - z) < 14) && !placed.some(p => abs(p[0] - x) < gap && abs(p[1] - z) < gap); };
  /** r yolunda s metresinde, dir yönünde giden sürücünün sağında (lat: orta çizgiden) bir yer; dolu ise geriye kaydırılır. */
  const spot = (r, s, dir, lat, gap) => { for (let back = 0; back <= 7.5; back += 1.5) { const at = s - dir * back; if (at < 2 || at > r.length - 2) continue; const i = r.idx(at), l = typeof lat === 'function' ? lat(i) : lat, p = r.world(i, dir * l, 0, {}); if (!free(p.x, p.z, gap)) continue; return { x: p.x, z: p.z, y: getGroundHeight(p.x, p.z), r: r.yaw[i] + (dir > 0 ? 0 : PI), s: 1, i }; } return null; };
  const keep = p => { placed.push([p.x, p.z]); solid(p.x, p.z, .09); };
  const post = (kind, r, s, dir, lat, gap) => { const p = spot(r, s, dir, lat, gap); if (p && !nearDeck(p.x, p.z, .8)) { list[kind].push(p); keep(p); } return p; };
  const beside = (r, d = .9) => dirLat => i => half(r, i, dirLat) + d;

  /* --- 1) Sokakların dur çizgisine yaklaşımları: hangi yola geliniyor, sokak orada bitiyor mu? --- */
  const approaches = [];
  for (const T of roads) { if (T.style !== 'city' || T.village) continue;
    for (const dir of [1, -1]) for (let k = 1; k < T.N; k++) { const i = dir > 0 ? k : T.N - 1 - k, was = T.cross[i - dir], now = T.cross[i]; if (!(was > STREET_LINE && now <= STREET_LINE && now > 5)) continue;
      const ahead = T.at(i + dir * Math.round(10 / T.ds)); let b = null, best = 1e9;
      for (const [c] of T.near[i] || []) { c.query(T.px[ahead], T.pz[ahead], -1, q); const d = abs(q.lat) - half(c, q.i, q.lat > 0 ? 1 : -1); if (q.over < 6 && d < best && abs(q.tx * T.tx[i] + q.tz * T.tz[i]) < .8) { best = d; b = c; } }
      if (!b || b.village || best > 6) continue;
      b.query(T.px[i], T.pz[i], -1, q); const side = sign(q.lat) || 1; let through = false;
      for (let m = 1; m * T.ds < 70; m++) { const j = i + dir * m; if (j < 0 || j >= T.N) break; b.query(T.px[j], T.pz[j], -1, q); if (sign(q.lat) === -side && abs(q.lat) > half(b, q.i, -side) + 6) { through = true; break; } }
      b.query(T.px[ahead], T.pz[ahead], -1, q);
      approaches.push({ T, b, dir, i, side, through, s: q.s, lit: false }); } }

  const atRound = (b, s) => b === boulevard.road && boulevard.rounds.some(r => abs(r.s - s) < boulevard.R + 20);    // döner kavşakta ışık ve DUR yoktur
  /* --- 2) Işıklı kavşaklar: ana yolu iki yandan sokak kesen yerler, birbirinden en az 150 m --- */
  const junctions = [];
  for (const b of new Set(approaches.map(a => a.b))) { if (b.style === 'city' || b.name === 'Sanayi Pisti') continue;
    const mine = approaches.filter(a => a.b === b).sort((a, c) => a.s - c.s), groups = [];
    for (const a of mine) { const g = groups.at(-1); if (g && a.s - g.last < 16) { g.list.push(a); g.last = a.s; } else groups.push({ list: [a], last: a.s }); }
    let prev = -1e9;
    for (const g of groups) { const s = g.list.reduce((t, a) => t + a.s, 0) / g.list.length;
      if (atRound(b, s) || new Set(g.list.map(a => a.side)).size < 2 || s - prev < 150 || s < 30 || s > b.length - 30 || !b.walks?.[b.idx(s)]) continue;
      prev = s; for (const a of g.list) a.lit = true; junctions.push({ b, s }); } }

  for (const { b, s } of junctions) for (const dir of [1, -1]) {                      // ana yol: dur yerinde direkli ve konsollu ışık, geride uyarı levhası
    const p = spot(b, s - dir * 11, dir, beside(b)(dir), 1.5); if (p) { lights.push({ ...p, ph: 0, arm: half(b, p.i, dir) * .5 + .9 }); keep(p); }
    post('isikli', b, s - dir * 85, dir, beside(b, 1.2)(dir)); }
  for (const a of approaches) { const { T, b, dir, i } = a, s = i * T.ds, lat = T.hw + .55;
    if (a.lit) { const p = spot(T, s, dir, lat, 1.5); if (p) { lights.push({ ...p, ph: .5, arm: 0 }); keep(p); } }
    else if (b.style !== 'city') post(atRound(b, a.s) ? 'yolVer' : 'dur', T, s, dir, lat);
    else if (!a.through && b.closed && !T.closed) post('yolVer', T, s, dir, lat); }                                         // sokak arasında her çatala levha konmaz: yalnız çevre caddesine çıkarken

  /* --- 3) Ana yolların birbirine bağlandığı ağızlar (yerleşim dışı): otoyola DUR, ötekine yol ver --- */
  for (const m of mouths) { const R = m.road, host = m.host; if (R.style === 'city' || R.village) continue;
    const dir = m.end ? 1 : -1, back = half(host, m.i, 1) + 14, s = m.end ? R.length - back : back;
    if (s < 4 || s > R.length - 4) continue; const i = R.idx(s);
    post(host.style === 'highway' ? 'dur' : 'yolVer', R, s, dir, beside(R)(dir)); if (!R.flat?.[i] && R.length > 400) post('h60', R, m.end ? 60 : R.length - 60, m.end ? -1 : 1, beside(R)(m.end ? -1 : 1)); }

  /* --- 4) Yerleşime giriş ve çıkış: şehirde 50, kasabada 30; çıkışta 60 --- */
  for (const b of roads) { if (b.style === 'city' || b.village || b.name === 'Sanayi Pisti' || !b.flat) continue; let last = -1e9;
    for (let i = 1; i < b.N; i++) { const a = b.flat[i - 1], c = b.flat[i]; if (!a === !c || (i - last) * b.ds < 120) continue; last = i;
      const into = c ? 1 : -1, town = TOWNS[(c || a) - 1], s = i * b.ds;
      post(town.kind === 'kasaba' ? 'h30' : 'h50', b, s, into, beside(b)(into)); post('h60', b, s, -into, beside(b)(-into)); } }

  /* --- 5) Köy sokakları: asfalttan toprağa girişte hız 30 ve kasis --- */
  for (const r of roads) { if (!r.village || r.closed) continue;
    for (const [s, dir] of [[10, 1], [r.length - 10, -1]]) { const end = dir > 0 ? 0 : r.N - 1, x = r.px[end], z = r.pz[end];
      if (!roads.some(o => { if (o.village || o.gap(x, z) > 12) return false; o.query(x, z, -1, q); return !q.over && abs(q.lat) < o.hw + 2; })) continue;
      post('kasis', r, s, dir, r.hw + .8); post('h30', r, s + dir * 5, dir, r.hw + .8, 1.5); } }

  /* --- 6) Seyir cepleri ve barınak: park; şehir caddelerinde durak ve park yasağı --- */
  for (const v of viewpoints) post('park', v.road, v.s - v.side * (v.len / 2 + 8), v.side, i => (v.side > 0 ? v.road.offR : v.road.offL)[i] + .7);
  { const liman = roads.find(r => r.name === 'Balıkçı Limanı Yolu'); if (liman) { liman.query(WX(90), WZ(899), -1, q); post('park', liman, q.s, 1, liman.hw + .8); } }
  for (const t of TOWNS) { if (t.kind === 'kasaba' || t.kind === 'sanayi') continue;
    roads.filter(r => r.town?.id === t.id && r.length > 140).sort((a, c) => c.length - a.length).slice(0, 4).forEach((r, n) => { for (const [kind, f, dir] of [['durak', .3, 1], ['parkYasak', .7, -1]]) { if (kind === 'durak' && n > 1) continue; const s = r.length * f; if (r.cross[r.idx(s)] > 18) post(kind, r, s, dir, r.hw + .55); } }); }

  /* --- Okul önü: hız 30 ve kasis --- */
  for (const z of schoolZones) if (z.road) for (const dir of [1, -1]) { post('kasis', z.road, z.s - dir * 22, dir, z.road.hw + .55); post('h30', z.road, z.s - dir * 34, dir, z.road.hw + .55, 1.5); }

  /* --- 7) Keskin virajlar: dış yanda yön okları (ön yüzü sağı, arka yüzü solu gösterir) --- */
  for (const r of roads) { if (r.style === 'city' || r.style === 'highway' || r.village || r.name === 'Sanayi Pisti') continue;
    for (let i = 2; i < r.N - 2;) { const k = r.curv[i], sharp = j => abs(r.curv[j]) > .013 && sign(r.curv[j]) === sign(k) && !r.flat?.[j] && !r.span[j] && !r.tunnel?.[j];
      if (!sharp(i)) { i++; continue; } let j = i; while (j < r.N - 2 && sharp(j + 1)) j++;
      if ((j - i) * r.ds >= 14) for (let s = i * r.ds; s <= j * r.ds; s += 11) { const n = r.idx(s), sd = k > 0 ? 1 : -1, p = r.world(n, sd * ((sd > 0 ? r.offR : r.offL)[n] + .7), 0, {}); if (!free(p.x, p.z)) continue;
          const o = { x: p.x, z: p.z, y: max(getGroundHeight(p.x, p.z), p.y - .5), r: r.yaw[n] + (k > 0 ? PI : 0), s: 1 }; list.viraj.push(o); keep(o); }
      i = j + 1; } }

  buildLights(lights);
  try { await buildPlates(list); } catch (e) { console.warn('Levha modeli yüklenemedi', e); }
  return { levha: Object.fromEntries(Object.entries(list).map(([k, v]) => [k, v.length])), isik: lights.length, kavsak: junctions.length, yer: { list, lights } };
}

async function buildPlates(list) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), gltf = await new GLTFLoader().loadAsync(new URL('../sketchfab/sehir/levhalar.glb', import.meta.url).href);
  const parts = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) parts.push(o); });
  const mat = parts[0].material; mat.roughness = .5; mat.metalness = .1; mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; glowing(mat, .12);                 // geceleri hafifçe yansır
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8e90, metalness: .6, roughness: .55 });
  for (const [kind, items] of Object.entries(list)) { if (!items.length) continue;
    const g = parts[LEVHA[kind]].geometry.clone().applyMatrix4(parts[LEVHA[kind]].matrixWorld); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3());
    g.translate(-c.x, -b.min.y, -c.z); g.scale(SCALE, SCALE, SCALE);
    if (kind === 'viraj') { g.translate(0, .75, 0); scatter(mergeGeometries([-.42, .42].map(x => new THREE.CylinderGeometry(.035, .035, .92, 8).translate(x, .31, 0))), steel, items, { cell: 400, far: 380, layer: DETAIL_LAYER }); }   // bu parçanın direği yoktur
    scatter(g, mat, items, { cell: 400, far: 500, name: 'levha' }); }
}

/** Direkli (ana yolda konsollu) üç gözlü ışık. ph: döngüdeki yer; arm: şeridin üstüne uzanan kolun boyu (yerel −x). */
function buildLights(items) {
  if (!items.length) return;
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: .55, metalness: .5, side: THREE.DoubleSide }), LENS = [.3, 0, -.3], HEAD = 3.15, HIGH = 5.6;
  const head = (x, y) => [new THREE.BoxGeometry(.34, 1.02, .24).translate(x, y, 0), ...LENS.map(d => new THREE.CylinderGeometry(.14, .14, .18, 14, 1, true, PI * .5, PI).rotateX(PI / 2).translate(x, y + d + .01, .21))].map(g => g.index ? g.toNonIndexed() : g);
  const solidPart = g => g.index ? g.toNonIndexed() : g;
  const pole = mergeGeometries([solidPart(new THREE.CylinderGeometry(.065, .095, 3.7, 12).translate(0, 1.85, 0)), ...head(0, HEAD)]);
  scatter(pole, iron, items, { cell: 340, far: 450 });
  scatter(new THREE.CylinderGeometry(.2, .23, .34, 14).translate(0, .15, 0), new THREE.MeshStandardMaterial({ color: 0x9c988f, roughness: .92 }), items, { cell: 340, far: 220 });
  /* Konsol: kol boyu yola göre değiştiği için dikme ve yatay kol örnek ölçeğiyle uzatılır */
  const arms = items.filter(t => t.arm);
  if (arms.length) { scatter(new THREE.CylinderGeometry(.075, .085, HIGH - 3.4, 10).translate(0, (HIGH + 3.4) / 2 + .1, 0), iron, arms, { cell: 340, far: 450 });
    scatter(new THREE.BoxGeometry(1, .11, .11).translate(-.5, HIGH + .1, 0), iron, arms.map(t => ({ ...t, s: [t.arm, 1, 1] })), { cell: 340, far: 450 });
    scatter(mergeGeometries(head(0, HIGH - .5)), iron, arms.map(t => ({ ...t, x: t.x - Math.cos(t.r) * t.arm, z: t.z + Math.sin(t.r) * t.arm })), { cell: 340, far: 450 }); }
  /* Camlar: hepsi tek ağ; hangisinin yanacağını gölgelendirici zamana göre seçer */
  const heads = [...items.map(t => ({ t, x: 0, y: HEAD })), ...arms.map(t => ({ t, x: -t.arm, y: HIGH - .5 }))], n = heads.length * 3, lens = new THREE.CircleGeometry(.115, 18), mat = keepDry(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .25 }));
  const data = new Float32Array(n * 2), m = new THREE.Matrix4(), im = new THREE.InstancedMesh(lens, mat, n);
  heads.forEach(({ t, x, y }, k) => LENS.forEach((d, e) => { const cs = Math.cos(t.r), sn = Math.sin(t.r), z = .131; im.setMatrixAt(k * 3 + e, m.makeRotationY(t.r).setPosition(t.x + cs * x + sn * z, t.y + y + d, t.z - sn * x + cs * z)); data[(k * 3 + e) * 2] = t.ph; data[(k * 3 + e) * 2 + 1] = e; }));
  lens.setAttribute('aSig', new THREE.InstancedBufferAttribute(data, 2));
  mat.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSig; varying vec2 vSig;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSig = aSig;');
    /* 30 sn: yeşil 12, sarı 3, kırmızı 15 (son 2,4 sn'de sarı da yanar); karşı yönler yarım döngü kayık */
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSig; uniform float uTime;').replace('#include <emissivemap_fragment>', 'float t = fract(uTime / 30. + vSig.x), on = vSig.y < .5 ? step(.5, t) : vSig.y < 1.5 ? max(step(.4, t) * step(t, .5), step(.92, t)) : step(t, .4); vec3 sc = vSig.y < .5 ? vec3(1., .04, .02) : vSig.y < 1.5 ? vec3(1., .48, .02) : vec3(.04, 1., .34); diffuseColor.rgb = sc * .06; totalEmissiveRadiance = sc * (on * mix(2.6, 4.5, aLamp) + .015);'); };
  mat.customProgramCacheKey = () => 'sinyal'; im.name = 'sinyal'; im.layers.set(DETAIL_LAYER); im.computeBoundingSphere(); chunked(im, { far: 700 });
}
