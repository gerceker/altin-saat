/* Dağ tüneli: panel kaplamalı kemer, yaya kaldırımı, tavan lambaları, havalandırma kanalı ve fanlar, acil çıkış kapıları, iki ağızdaki giriş duvarı.
   Güneşin, pusun ve yağmurun içeride kesilmesi scene.js'tedir; burada ona tünelin yeri bildirilir. Arazi tünelin üstünde kalır (terrain.js),
   ağızlarda tüpün içine giren kısmı çizilmez.
   Modeller (sketchfab/tunnel, CC BY 4.0, küçültülmüş kopyalar): "Exit Sign" ZachWilkins1997,
   "Ventilation" Bluenoseddonkey, "Ventilation Duct" Gunnar Correa (Sketchfab). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, abs, max, min, rng } from './utils.js';
import { tunnels, net } from './network.js';
import { addMesh, uTime, TUBE } from './scene.js';
import { ribbon } from './ribbon.js';
import { asTexture, grain, makeCanvas, weather } from './textures.js';
import { chunked } from './chunks.js';

const SEG = 32, LAMPS = 6;                 // gölgelendiricideki parça sayısı ve parça başına lamba
const LEDGE = 1.35, CURB = .28, PANEL = 3.5;   // kaldırım genişliği ve yüksekliği, kaplamanın üst kenarı (m)
const NICHE = .9, OPEN = 2.7, HEAD = CURB + 2.52;   // acil çıkış girintisinin derinliği, ağzının eni ve tavanı (m)
/** Kemerin kaplamadan yukarısı (soldan sağa): [yanal uzaklık, yükseklik]. L, R: sol ve sağ duvarın orta çizgiye uzaklığı. */
const vault = (L, R) => [[-L, PANEL], [-L * .985, 4.6], [-L * .93, 5.55], [-L * .74, 6.7], [-L * .40, 7.55], [0, 7.85], [R * .40, 7.55], [R * .74, 6.7], [R * .93, 5.55], [R * .985, 4.6], [R, PANEL]];
/** Bütün kesit: giriş duvarındaki delik. */
const profile = (L, R) => [[-L, -.3], ...vault(L, R), [R, -.3]];
const walls = (T, i) => [T.offL[i] + LEDGE, T.offR[i] + LEDGE];
{ const { road: T, i0, i1 } = tunnels[0], box = [1e9, 1e9, -1e9, -1e9], step = Math.round((i1 - i0) / SEG);
  for (let k = 0; k <= SEG; k++) { const i = Math.round(i0 + (i1 - i0) * k / SEG), x = T.px[i], z = T.pz[i];
    let half = 0; for (let j = i - step; j <= i + step; j++) half = max(half, ...walls(T, T.at(j))); half += 1.6;   /* iki komşu parçadaki en geniş yer: duvara güneş sızmaz */
    TUBE.set([x, T.py[i], z, half], (3 + k) * 4);
    box[0] = min(box[0], x - 30); box[1] = min(box[1], z - 30); box[2] = max(box[2], x + 30); box[3] = max(box[3], z + 30); }
  TUBE.set(box, 0); TUBE.set([T.px[i0], T.pz[i0], T.tx[i0], T.tz[i0]], 4); TUBE.set([T.px[i1], T.pz[i1], -T.tx[i1], -T.tz[i1]], 8); }

/* --- Dokular --- */
const r = rng(29);
const speckle = (g, w, h, n, dark, light) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < .6 ? dark : light; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); } };
/* Kaplama: tuvalin eni duvar yüksekliği (solda dip), boyu yol boyunca 8 m. 2 m'lik emaye paneller, dipte kir, üstte çelik kuşak. */
const panelTex = () => asTexture(makeCanvas(512, 1024, (g, w, h) => {
  g.fillStyle = '#d4d1c6'; g.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(${r() < .5 ? '60,60,50' : '255,252,240'},${.03 + r() * .05})`; g.fillRect(0, k * h / 4, w, h / 4); }
  const soot = g.createLinearGradient(0, 0, w * .34, 0); soot.addColorStop(0, 'rgba(38,34,28,.82)'); soot.addColorStop(.45, 'rgba(52,46,36,.34)'); soot.addColorStop(1, 'rgba(60,52,40,0)'); g.fillStyle = soot; g.fillRect(0, 0, w * .34, h);
  g.fillStyle = '#1f6f5c'; g.fillRect(w * .70, 0, w * .055, h); g.fillStyle = '#e8e6dc'; g.fillRect(w * .765, 0, w * .012, h);
  g.fillStyle = '#4a4d50'; g.fillRect(w * .93, 0, w * .07, h);
  for (let k = 0; k < 4; k++) { const y = k * h / 4; g.fillStyle = 'rgba(40,40,36,.75)'; g.fillRect(0, y, w * .93, 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y + 4, w * .93, 2); for (const u of [.12, .86]) for (const d of [16, h / 4 - 16]) { g.fillStyle = 'rgba(60,60,56,.8)'; g.beginPath(); g.arc(w * u, y + d, 3.5, 0, 7); g.fill(); } }
  for (let i = 0; i < 70; i++) { const y = r() * h, len = 20 + r() * 130; g.fillStyle = `rgba(70,62,48,${.04 + r() * .08})`; g.fillRect(w * .93 - len, y, len, 2 + r() * 6); }   // üstten süzülen izler
  speckle(g, w * .5, h, 1400, 'rgba(40,36,28,.22)', 'rgba(255,255,255,.12)'); grain(g, w, h, 9); }));
/* Kemer: eni kesit boyunca, boyu 6 m'lik beton halka; halka derzi, kalıp delikleri ve egzoz isi. */
const vaultTex = () => asTexture(makeCanvas(512, 512, (g, w, h) => {
  g.fillStyle = '#77746c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = r() * w, y = 40 + r() * (h - 80), s = 14 + r() * 46, d = g.createRadialGradient(x, y, 0, x, y, s); d.addColorStop(0, r() < .55 ? 'rgba(30,28,24,.13)' : 'rgba(190,184,170,.10)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - s, y - s, s * 2, s * 2); }
  const soot = g.createLinearGradient(0, 0, w, 0); soot.addColorStop(0, 'rgba(20,18,16,0)'); soot.addColorStop(.5, 'rgba(20,18,16,.45)'); soot.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = soot; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(25,24,21,.8)'; g.fillRect(0, 0, w, 6); g.fillStyle = 'rgba(200,196,184,.35)'; g.fillRect(0, 6, w, 4);
  for (let k = 1; k < 8; k++) { g.fillStyle = 'rgba(25,24,21,.28)'; g.fillRect(k * w / 8, 0, 2, h); for (const y of [60, h - 60]) { g.fillStyle = 'rgba(30,28,24,.6)'; g.beginPath(); g.arc(k * w / 8 - 16, y, 4, 0, 7); g.fill(); } }
  speckle(g, w, h, 2600, 'rgba(30,28,24,.28)', 'rgba(215,210,196,.18)'); grain(g, w, h, 12); }));
/* Kaldırım: 2 m'de bir derzli beton */
const ledgeTex = () => asTexture(makeCanvas(256, 512, (g, w, h) => {
  g.fillStyle = '#99968d'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2400, 'rgba(45,42,36,.3)', 'rgba(230,226,214,.2)'); g.fillStyle = 'rgba(40,38,34,.7)'; for (const y of [0, h / 2]) g.fillRect(0, y, w, 4); grain(g, w, h, 16); }));

/* --- Acil çıkış: kapı, ışıklı tabela ve yön levhası --- */
const FONT = '"Saira Semi Condensed", "Arial Narrow", Arial';
const label = (g, text, x, y, size, max) => { g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText(text, x, y, max); };
/** Koşan adam: (x, y) sol üst köşesi, k = 1'de yaklaşık 80 × 100 piksel. */
function runner(g, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); g.translate(-20, -22); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.arc(70, 34, 11, 0, 7); g.fill();
  for (const l of [[[64, 52], [52, 80]], [[62, 55], [38, 62], [28, 76]], [[62, 55], [82, 70], [96, 66]], [[52, 80], [72, 92], [68, 112]], [[52, 80], [40, 100], [22, 104]]]) { g.beginPath(); l.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
  g.restore();
}
const lit = (w, h, draw, glow = 1.35) => new THREE.MeshBasicMaterial({ map: asTexture(makeCanvas(w, h, draw)), color: new THREE.Color(glow, glow, glow) });
const green = (g, w, h) => { g.fillStyle = '#077a42'; g.fillRect(0, 0, w, h); g.strokeStyle = '#eef5ee'; g.lineWidth = h * .045; g.strokeRect(h * .06, h * .06, w - h * .12, h * .88); };
/** Kanat yüzü (1,1 × 2,26 m; 500 piksel/m): fırçalanmış çelik, gözetleme camı, etiket ve tekmelik. */
const leafMat = sd => new THREE.MeshStandardMaterial({ roughness: .5, metalness: .15, map: asTexture(makeCanvas(550, 1130, (g, w, h) => {
  const Y = m => h - m * 500;
  g.fillStyle = '#8c949a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(30,36,40,.06)'; g.fillRect(r() * w, 0, 1 + r() * 3, h); }
  g.strokeStyle = 'rgba(30,34,38,.55)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
  /* cam: koyu, arkadaki merdiven boşluğundan hafif sıcak ışık */
  const x = w / 2 - 80, y = Y(2.02), gh = Y(1.52) - y; g.fillStyle = '#4b5258'; g.fillRect(x - 18, y - 18, 196, gh + 36);
  const glass = g.createLinearGradient(x, y, x, y + gh); glass.addColorStop(0, '#6d6a55'); glass.addColorStop(.35, '#2a2f30'); glass.addColorStop(1, '#151a1d'); g.fillStyle = glass; g.fillRect(x, y, 160, gh);
  g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(x + 20, y + gh); g.lineTo(x + 92, y); g.lineTo(x + 128, y); g.lineTo(x + 56, y + gh); g.fill();
  g.fillStyle = '#2b3034'; for (const a of [-9, 169]) for (const b of [-9, gh + 9]) { g.beginPath(); g.arc(x + a, y + b, 4, 0, 7); g.fill(); }
  g.textAlign = 'center';
  /* iki kanatta aynı biçimde etiket */
  { const t = Y(1.43), line = sd < 0 ? ['ACİL ÇIKIŞ KAPISI', 'ÖNÜNÜ KAPATMAYIN'] : ['AÇMAK İÇİN', 'KOLA BASTIRIN'];
    g.fillStyle = '#f2f1ea'; g.fillRect(36, t, w - 72, 168); g.fillStyle = '#077a42'; g.fillRect(45, t + 9, w - 90, 150); label(g, line[0], w / 2, t + 48, 58, w - 108); label(g, line[1], w / 2, t + 118, 58, w - 108); }
  g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(70, Y(.95), w - 140, 24);                                                                   // kolun gölgesi
  { const light = g.createLinearGradient(0, 0, 0, h); light.addColorStop(0, 'rgba(255,244,214,.22)'); light.addColorStop(.45, 'rgba(255,244,214,0)'); light.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = light; g.fillRect(0, 0, w, h); }   // tavan lambasından gelen ışık
  g.fillStyle = '#6a7176'; g.fillRect(24, Y(.32), w - 48, 135); g.strokeStyle = 'rgba(230,236,240,.35)'; g.lineWidth = 4; for (let a = 0; a < 13; a++) for (let b = 0; b < 3; b++) { const px = 46 + a * 37 + (b % 2) * 18, py = Y(.32) + 24 + b * 40; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 16, py + (((a + b) % 2) ? 14 : -14)); g.stroke(); }
  grain(g, w, h, 8); })) });
/** Acil çıkışın parçaları. door: girintinin dibinde (yerel +Z tünele bakar, y = 0 kaldırım); front: duvar yüzünde; plate: yol yönüne dik levha. */
function exitKit() {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, side: THREE.DoubleSide, ...o });
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), join = l => mergeGeometries(l);
  const steel = std(0x3d4449, { metalness: .5, roughness: .45 }), bar = std(0xc4331f, { roughness: .4, vertexColors: true }), chrome = std(0xb9c0c4, { metalness: .6, roughness: .35 });
  /* kol: üstü aydınlık, altı gölgeli; tünelin düz ışığında da yuvarlak görünsün */
  const rod = x => { const g = new THREE.CylinderGeometry(.042, .042, .82, 16).rotateZ(PI / 2), n = g.attributes.normal, c = []; for (let i = 0; i < n.count; i++) { const v = .7 + .75 * n.getY(i) + .15 * n.getZ(i); c.push(v, v, v); } return g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)).translate(x, 1.0, .17); };
  const door = [
    { material: steel, geometry: join([box(.12, 2.36, .13, -1.16, 1.18, .065), box(.12, 2.36, .13, 1.16, 1.18, .065), box(2.44, .12, .13, 0, 2.32, .065), box(.035, 2.26, .03, 0, 1.13, .065)]) },
    ...[-1, 1].map(sd => ({ material: leafMat(sd), geometry: new THREE.PlaneGeometry(1.096, 2.26).translate(sd * .55, 1.13, .045) })),
    { material: bar, geometry: join([-1, 1].map(sd => rod(sd * .55))) },
    { material: chrome, geometry: join([-1, 1].flatMap(sd => [...[-.4, .4].map(x => box(.085, .15, .13, sd * .55 + x * 1.05, 1.0, .11)), ...[.3, 1.15, 2.0].map(y => box(.045, .19, .06, sd * 1.085, y, .08)),
      /* kapı hidroliği: gövde ve kasaya uzanan kol */
      box(.3, .085, .08, sd * .66, 2.16, .09), box(.3, .022, .025, sd * .44, 2.215, .14), box(.022, .1, .025, sd * .3, 2.255, .14)]).concat(box(2.2, .025, .2, 0, .012, .1))) },
  ];
  const sign = lit(768, 192, (g, w, h) => { green(g, w, h); runner(g, 40, 24, 1.42); g.textAlign = 'center'; label(g, 'ACİL ÇIKIŞ', w * .53, h * .53, 112, w * .56);
    g.lineWidth = 22; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(w - 62, 50); g.lineTo(w - 62, 140); g.moveTo(w - 94, 108); g.lineTo(w - 62, 142); g.lineTo(w - 30, 108); g.stroke(); });
  const front = [
    { material: new THREE.MeshBasicMaterial({ color: new THREE.Color(.55, 1.25, .8) }), geometry: join([box(.09, HEAD - CURB + .09, .05, -OPEN / 2 - .045, (HEAD - CURB + .09) / 2, .02), box(.09, HEAD - CURB + .09, .05, OPEN / 2 + .045, (HEAD - CURB + .09) / 2, .02), box(OPEN, .09, .05, 0, HEAD - CURB + .045, .02)]) },
    { material: steel, geometry: box(2.06, .52, .07, 0, (HEAD + .09 + PANEL) / 2 - CURB, .035) },
    { material: sign, geometry: new THREE.PlaneGeometry(1.98, .46).translate(0, (HEAD + .09 + PANEL) / 2 - CURB, .075) },
    { material: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.0, 2.5) }), geometry: box(1.5, .035, .28, 0, HEAD - CURB - .025, -NICHE * .5) },
  ];
  const man = lit(256, 256, (g, w, h) => { green(g, w, h); runner(g, 58, 40, 1.7); });
  const plate = [
    { material: steel, geometry: box(.58, .58, .045, 0, 0, 0) },
    { material: chrome, geometry: join([-.19, .19].map(y => box(.2, .045, .045, 0, y, 0))), arm: true },
    { material: man, geometry: join([0, PI].map(a => new THREE.PlaneGeometry(.54, .54).translate(0, 0, .025).rotateY(a))) },
  ];
  return { door, front, plate };
}
/** Pervane kendi ekseni etrafında gölgelendiricide döner; parçanın ortası orijine alınmış olmalıdır. */
function spinning(mat) {
  mat.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nmat2 turn2(){ float a = uTime * 11.; return mat2(cos(a), sin(a), -sin(a), cos(a)); }')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xy = turn2() * objectNormal.xy;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy = turn2() * transformed.xy;'); };
  mat.customProgramCacheKey = () => 'pervane'; return mat;
}

/* --- Hazır modeller --- */
/** Modeli dünya dönüşümü uygulanmış, malzemesine göre birleştirilmiş parçalara çevirir; ortası orijine alınır. pick: alınacak ağ adı. */
async function model(loader, name, pick = () => true) {
  const gltf = await loader.loadAsync(new URL(`../sketchfab/tunnel/${name}.glb`, import.meta.url).href), by = new Map(), box = new THREE.Box3();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (!o.isMesh || !pick(o.name)) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') g.deleteAttribute(a);
    g.computeBoundingBox(); box.union(g.boundingBox); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(g.index ? g.toNonIndexed() : g); });
  const c = box.getCenter(new THREE.Vector3()), parts = [...by].map(([material, l]) => ({ material, geometry: (l.length > 1 ? mergeGeometries(l) : l[0]).translate(-c.x, -c.y, -c.z) }));
  return { parts, size: box.getSize(new THREE.Vector3()) };
}
/** Köşeleri verilen koşula uyan üçgenlerden yeni geometri (dizinsiz geometri için). */
function cull(g, ok) {
  const p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) if (ok(p, i) && ok(p, i + 1) && ok(p, i + 2)) keep.push(i);
  const out = new THREE.BufferGeometry(); for (const n in g.attributes) { const a = g.attributes[n], s = a.itemSize, v = new Float32Array(keep.length * 3 * s); keep.forEach((i, t) => { for (let k = 0; k < 3; k++) for (let c = 0; c < s; c++) v[(t * 3 + k) * s + c] = a.getComponent(i + k, c); }); out.setAttribute(n, new THREE.BufferAttribute(v, s)); }
  return out;
}
/** L biçimli kanalın yan kolunu atar: +x ucunun kesitinde kalan üçgenler. Kalan parça orta eksene alınır. */
function straight(g) {
  const p = g.attributes.position, box = new THREE.Box3().setFromBufferAttribute(p), edge = box.max.x - (box.max.x - box.min.x) * .03; let z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > edge) { z0 = min(z0, p.getZ(i)); z1 = max(z1, p.getZ(i)); }
  const slack = (z1 - z0) * .08;
  return cull(g, (q, i) => q.getZ(i) > z0 - slack && q.getZ(i) < z1 + slack).translate(0, 0, -(z0 + z1) / 2);
}

export async function buildTunnel() {
  const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, ...o });
  const panel = std({ map: panelTex(), roughness: .42 }), arch = std({ map: vaultTex() }), ledge = std({ map: ledgeTex() }), gutter = std({ color: 0x3f3e3b, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  /* Acil çıkış yüzeyleri: köşe rengi derinlik gölgesi verir */
  const paintGreen = std({ color: 0x13955a, roughness: .55, vertexColors: true }), inner = std({ color: 0xaeaba1, vertexColors: true }), sill = std({ map: ledge.map, vertexColors: true }), exit = exitKit();
  const barrier = weather(std({ color: 0x9a968c }), { amp: .14, freq: .4 });
  const concrete = weather(std({ color: 0x8b867c }), { amp: .34, freq: .3 }), trim = std({ color: 0xc9c4b4, roughness: .7 }), steel = std({ color: 0x55595d, metalness: .55, roughness: .5 }), paint = std({ color: 0xd9a21f, roughness: .6 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.9, 2.1) }), reflector = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, .2) });
  const m = new THREE.Matrix4(), spin = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  /** Yol çerçevesinde bir yer: lat sağa, up yukarı, turn düşey eksende ek dönüş; yerel −Z gidiş yönüdür. */
  const place = (T, i, lat, up, turn = 0) => { const p = T.world(i, lat, up, {}); return m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(0, T.yaw[i], 0)), one).multiply(spin.makeRotationY(turn)).clone(); };

  let kit = null;
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new GLTFLoader();
    const [sign, duct, fan] = await Promise.all([model(L, 'exit_sign'), model(L, 'duct'), model(L, 'fan', n => n === 'Duto_0' || n === 'Helice_0')]);
    for (const p of sign.parts) { p.geometry.scale(1.15 / sign.size.x, 1.15 / sign.size.x, .4 * 1.15 / sign.size.x); p.material = new THREE.MeshBasicMaterial({ map: p.material.map, color: new THREE.Color(1.5, 1.5, 1.5) }); }
    duct.parts = duct.parts.map(p => { const g = straight(p.geometry); g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), k = .95 / s.y; return { geometry: g.scale(k, k, k), material: std({ color: 0x6f757b, metalness: .35, roughness: .5, normalMap: p.material.normalMap }), length: s.x * k }; });
    for (const p of fan.parts) { const k = 1.3 / max(fan.size.x, fan.size.y); p.geometry.scale(k, k, k);
      if (/Helice/i.test(p.material.name)) { p.geometry.computeBoundingBox(); p.hub = p.geometry.boundingBox.getCenter(new THREE.Vector3()); p.geometry.translate(-p.hub.x, -p.hub.y, -p.hub.z); p.material = spinning(std({ color: 0x2b2f33, metalness: .4, roughness: .45 })); }
      else p.material = std({ color: 0x8b9298, metalness: .4, roughness: .45 }); }
    kit = { sign, duct, fan };
  } catch (err) { console.warn('Tünel modelleri yüklenemedi:', err); }

  for (const { road: T, i0, i1 } of tunnels) {
    const range = { from: i0, to: i1 }, len = (i1 - i0) * T.ds, at = s => T.at(i0 + Math.round(s / T.ds));
    /** Aynı parçanın tünel boyunca kopyaları; 240 m'lik öbekler hâlinde, uzaktakiler çizilmez. list: [[s, matris], …] */
    const many = (geometry, material, list, far = 700) => { const groups = new Map(); for (const [s, mat] of list) { const k = Math.floor(s / 240); (groups.get(k) || groups.set(k, []).get(k)).push(mat); }
      for (const l of groups.values()) { const o = new THREE.InstancedMesh(geometry, material, l.length); l.forEach((mat, n) => o.setMatrixAt(n, mat)); o.computeBoundingSphere(); chunked(o, { far }); } };
    const strip = (cols, vert, mat, mask) => addMesh(ribbon(T, cols, vert, { ...range, mask }), mat);
    /* Acil çıkışların yeri: iki duvarda 240 m arayla, karşılıklı değil. Girinti kapının iki yanındaki yol örneğine dek açılır. */
    const exits = []; for (const sd of [-1, 1]) for (let s = sd < 0 ? 130 : 250; s < len - 80; s += 240) exits.push({ sd, s, i: at(s) });
    const open = sd => new Set(exits.filter(x => x.sd === sd).flatMap(x => [T.at(x.i - 1), x.i]));

    /* Kemer ve kaplama */
    { const n = vault(1, 1).length; strip(n, (i, j, k) => { const p = vault(...walls(T, i))[j]; return [p[0], p[1], j / (n - 1), (k - i0) * T.ds / 6]; }, arch); }
    for (const sd of [-1, 1]) { const w = i => walls(T, i)[sd > 0 ? 1 : 0], off = i => (sd > 0 ? T.offR : T.offL)[i], flip = sd > 0 ? j => j : j => 1 - j;
      const holes = open(sd); strip(2, (i, j, k) => { const t = flip(j); return [sd * w(i), t ? CURB : PANEL, t ? 0 : 1, (k - i0) * T.ds / 8]; }, panel, i => !holes.has(i));
      /* Yaya kaldırımı: bordür yüzü ve üstü */
      const step = [[0, -.08], [0, CURB - .03], [.07, CURB], [LEDGE, CURB]];
      strip(4, (i, j, k) => { const [d, up] = step[sd > 0 ? 3 - j : j]; return [sd * (off(i) + d), up, d / LEDGE + (up < CURB ? -.1 : 0), (k - i0) * T.ds / 4]; }, ledge);
      strip(2, (i, j) => [sd * (off(i) - .006), flip(j) ? .12 : CURB - .05, 0, 0], paint);
      /* Kaplamanın üstünde kablo tavası */
      const tray = [[0, PANEL - .04], [.30, PANEL], [.30, PANEL + .16], [0, PANEL + .20]];
      strip(4, (i, j) => { const [d, up] = tray[sd > 0 ? 3 - j : j]; return [sd * (w(i) - d), up, 0, 0]; }, steel); }
    /* Acil çıkış girintileri: yeşil boyalı cephe, derinleştikçe kararan yan yüzler, tavan, taban ve arka duvar */
    { const sheets = new Map(), a = {}, b = {};
      for (const { sd, i } of exits) {
        /** u: girintinin ortasından yol boyunca (m), d: duvarın gerisine derinlik, up: yükseklik; komşu örnekle aradaki doğru üstünde, kaplamaya dikişsiz oturur. */
        const at3 = (u, d, up) => { const k = T.at(i + Math.sign(u)), f = abs(u) / T.ds, lat = j => sd * (walls(T, j)[sd > 0 ? 1 : 0] + d); T.world(i, lat(i), up, a); T.world(k, lat(k), up, b); return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f]; };
        /** corners: [[u, derinlik, yükseklik, gölge, doku u, doku v], …] dört köşe. */
        const quad = (mat, corners) => { const l = sheets.get(mat) || sheets.set(mat, { p: [], uv: [], c: [] }).get(mat); for (const k of [0, 1, 2, 0, 2, 3]) { const [u, d, up, shade = 1, tu = 0, tv = 0] = corners[k]; l.p.push(...at3(u, d, up)); l.uv.push(tu, tv); l.c.push(shade, shade, shade); } };
        const W = T.ds, o = OPEN / 2, D = NICHE;
        for (const s of [-1, 1]) {
          quad(paintGreen, [[s * o, 0, CURB, .8], [s * W, 0, CURB, .8], [s * W, 0, PANEL], [s * o, 0, PANEL]]);                                    // cephenin iki yanı
          quad(paintGreen, [[0, 0, HEAD], [s * o, 0, HEAD], [s * o, 0, PANEL], [0, 0, PANEL]]);                                                      // lento
          quad(paintGreen, [[s * o, 0, CURB, .55], [s * o, D, CURB, .25], [s * o, D, HEAD, .75], [s * o, 0, HEAD, .95]]);                             // yan yüz
          quad(sill, [[0, 0, CURB, 1, 0, 0], [s * o, 0, CURB, 1, 0, .6], [s * o, D, CURB, .55, .7, .6], [0, D, CURB, .7, .7, 0]]);
          quad(inner, [[0, 0, HEAD, .95], [s * o, 0, HEAD, .75], [s * o, D, HEAD, .7], [0, D, HEAD, .9]]);                                            // tavan
          quad(inner, [[0, D, CURB, .45], [s * o, D, CURB, .3], [s * o, D, HEAD, .8], [0, D, HEAD, 1.15]]); } }                                        // arka duvar
      for (const [mat, l] of sheets) { const g = new THREE.BufferGeometry(); for (const [n, data, size] of [['position', l.p, 3], ['uv', l.uv, 2], ['color', l.c, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(data, size)); g.computeVertexNormals(); addMesh(g, mat); }
      /* Kapı girintinin dibinde; cephede ışıklı çerçeve ve tabela; o yanın trafiğine doğru dışarı taşan ince yön levhası */
      const doors = [], fronts = [], plates = [], arms = [], side = (j, sd) => walls(T, j)[sd > 0 ? 1 : 0];
      for (const { sd, s, i } of exits) { const turn = sd < 0 ? PI / 2 : -PI / 2, up = T.at(i - sd);
        doors.push([s, place(T, i, sd * (side(i, sd) + NICHE - .02), CURB, turn)]); fronts.push([s, place(T, i, sd * (side(i, sd) - .005), CURB, turn)]);
        plates.push([s, place(T, up, sd * (side(up, sd) - .47), 2.45)]); arms.push([s, place(T, up, sd * (side(up, sd) - .09), 2.45)]); }
      for (const p of exit.door) many(p.geometry, p.material, doors, 450);
      for (const p of exit.front) many(p.geometry, p.material, fronts, 700);
      for (const p of exit.plate) many(p.geometry, p.material, p.arm ? arms : plates, 450); }

    /* Ortadaki beton ayırıcı: dışarıdakiyle aynı kesit, temiz boyalı */
    { const P = [[-.42, -.1], [-.42, .08], [-.24, .33], [-.12, .92], [-.09, .95], [.09, .95], [.12, .92], [.24, .33], [.42, .08], [.42, -.1]], hard = P.slice(1).flatMap((b, k) => [P[k], b]), on = i => T.median[i] && T.median[T.at(i + 1)];
      addMesh(ribbon(T, hard.length, (i, j) => [...hard[j], 0, 0], { ...range, mask: on }), barrier);
      for (const sd of [-1, 1]) addMesh(ribbon(T, 2, (i, j) => [sd * (.18 + (((sd > 0) === !!j) ? .011 : -.011)), (sd > 0) === !!j ? .59 : .69, 0, 0], { ...range, mask: on }), paint); }
    /* Asfaltın ve kaldırımın altındaki taban: boşluk kalmaz */
    addMesh(ribbon(T, 2, (i, j) => [j ? walls(T, i)[1] : -walls(T, i)[0], -.09, 0, 0], { from: i0 - 4, to: i1 + 4 }), gutter);

    /* Tavan lambaları (iki sıra) ve bordürdeki yansıtıcılar */
    { const box = new THREE.BoxGeometry(.62, .16, 2.5), tube = new THREE.BoxGeometry(.42, .08, 2.25), housing = [], glow = [], eyes = [];
      for (let k = 0; k < SEG * LAMPS; k++) { const s = len * (k + .5) / (SEG * LAMPS), i = at(s); for (const sd of [-1, 1]) { const lat = sd * walls(T, i)[sd > 0 ? 1 : 0] * .44; housing.push([s, place(T, i, lat, 7.36)]); glow.push([s, place(T, i, lat, 7.27)]); } }
      for (let s = 4; s < len; s += 8) { const i = at(s); for (const sd of [-1, 1]) eyes.push([s, place(T, i, sd * ((sd > 0 ? T.offR : T.offL)[i] - .02), .2)]); }
      many(box, steel, housing, 600); many(tube, lamp, glow, 1800); many(new THREE.BoxGeometry(.03, .07, .16), reflector, eyes, 350); }
    if (!kit) continue;

    /* Tavanın ortasında havalandırma kanalı */
    for (const p of kit.duct.parts) { const list = []; for (let s = p.length / 2; s < len - p.length / 2; s += p.length) list.push([s, place(T, at(s), 0, 7.32, PI / 2)]); many(p.geometry, p.material, list, 520); }
    /* Fanlar: 150 m'de bir çift, tavana askılı */
    { const list = [], hang = []; for (let s = 90; s < len - 60; s += 150) { const i = at(s); for (const sd of [-1, 1]) { const lat = sd * walls(T, i)[sd > 0 ? 1 : 0] * .22; list.push([s, place(T, i, lat, 6.55)]); for (const z of [-.45, .45]) hang.push([s, place(T, at(s + z), lat, 7.32)]); } }
      for (const p of kit.fan.parts) many(p.geometry, p.material, p.hub ? list.map(([s, mat]) => [s, mat.clone().multiply(spin.makeTranslation(p.hub.x, p.hub.y, p.hub.z))]) : list, 600); many(new THREE.BoxGeometry(.5, .75, .09), steel, hang, 450); }
    /* Çıkışlar arasında yol gösteren tabelalar: sol duvarda ok geriye, sağ duvarda ileriyi gösterir */
    { const signs = []; for (const { sd, s } of exits) { const near = s + sd * 60; if (near > 20 && near < len - 20) { const k = at(near); signs.push([near, place(T, k, sd * (walls(T, k)[sd > 0 ? 1 : 0] - .14), 2.3, sd < 0 ? PI / 2 : -PI / 2)]); } }
      for (const p of kit.sign.parts) many(p.geometry, p.material, signs, 450); }
  }

  /* Giriş duvarları: kemer biçiminde delikli beton, ağzı çevreleyen saçak */
  for (const { road: T, i0, i1 } of tunnels) for (const [i, out] of [[i0, 0], [i1, 1]]) {
    const [L, R] = walls(T, i), W = max(L, R) + 13, shape = new THREE.Shape([[-W, -4], [W, -4], [W, 9.5], [W * .55, 12.5], [-W * .55, 12.5], [-W, 9.5]].map(p => new THREE.Vector2(...p)));
    const hole = profile(L, R), n = hole.length; hole[0] = [-L, -3.5]; hole[n - 1] = [R, -3.5]; shape.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p))));
    const face = new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }).translate(0, 0, out ? -2.4 : 0); face.deleteAttribute('uv');
    const lip = []; for (let k = 1; k < n; k++) { const [x0, y0] = hole[k - 1], [x1, y1] = hole[k], a = Math.atan2(y1 - y0, x1 - x0); if (abs(y1 - y0) < .01 && y0 < 0) continue;
      const g = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + .5, .7, .7).rotateZ(a).translate((x0 + x1) / 2 - Math.sin(a) * .35, (y0 + y1) / 2 + Math.cos(a) * .35, out ? -2.6 : 2.6).toNonIndexed(); g.deleteAttribute('uv'); lip.push(g); }
    const frame = place(T, i, 0, 0); addMesh(face.applyMatrix4(frame), concrete); addMesh(mergeGeometries(lip).applyMatrix4(frame), trim); }   // gölge atmaz: kemerin gölgesi yolda anlamsız bir şerit bırakıyordu
}
const probe = {};
/** Nokta tünelin içinde mi (yağmur için)? */
export function inTunnel(p) { const q = net.query(p.x, p.z, -1, probe); return !!q.tunnel && p.y < q.y + 8 && abs(q.lat) < q.off + LEDGE; }
