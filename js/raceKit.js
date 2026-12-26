/* Yarışın yoldaki işaretleri: başlangıç takı ve çizgisi, kontrol noktası dubaları, yanlış yolları kapatan panolar ve ideal çizgiyi gösteren oklar.
   Hepsi yükleme sırasında bir kez kurulur; yarış başlayınca yerlerine konur, serbest sürüşte gizlidir. */
import * as THREE from 'three';
import { PI, sin, cos, min, max, sqrt, smooth } from './utils.js';
import { scene } from './scene.js';
import { asTexture, makeCanvas, textCanvas } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DETAIL_LAYER } from './reflections.js';
import { net } from './network.js';
import { track } from './track.js';
import { obstacle, removeObstacle } from './obstacles.js';

const ARROWS = 34, GATES = 26, BOARDS = 60;
export function createRaceKit() {
  const std = o => new THREE.MeshStandardMaterial(o), root = new THREE.Group(); root.visible = false; scene.add(root); let solids = [];
  const dark = std({ color: 0x2c3036, roughness: .6, metalness: .5 }), mesh = (g, m, cast = true, parent = root) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };
  const many = (g, m, n, cast = true) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; o.layers.set(DETAIL_LAYER); root.add(o); return o; };
  /* Başlangıç takı: genişliği yola göre ölçeklenir */
  const arch = new THREE.Group(), W = 6.6, face = std({ map: asTexture(textCanvas(2048, 200, '#141a26', '#f4f1e8', 'BAŞLANGIÇ  ·  BİTİŞ', '700 136px "Saira Semi Condensed", "Arial Narrow", Arial')), roughness: .6 }); root.add(arch);
  { const b = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z); mesh(mergeGeometries([...[-1, 1].flatMap(s => [b(.30, 6.3, .30, s * W, 3.15, -.4), b(.30, 6.3, .30, s * W, 3.15, .4), b(.9, .4, 1.6, s * W, .2, 0), ...[1.2, 2.6, 4.0].map(y => b(.12, .12, .8, s * W, y, 0))]), b(2 * W + .3, 1.36, .9, 0, 5.7, 0)]), dark, true, arch);
    for (const s of [-1, 1]) { const p = mesh(new THREE.PlaneGeometry(2 * W, 1.24), face, false, arch); p.position.set(0, 5.7, s * .46); if (s < 0) p.rotation.y = PI; } }
  const chk = asTexture(makeCanvas(512, 64, g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#d8d5ca' : '#17181b'; g.fillRect(x * 32, y * 32, 32, 32); } })), stripe = mesh(new THREE.PlaneGeometry(1, 1.5).rotateX(-PI / 2), std({ map: chk, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false);
  /* Dubalar: ince, uzun, üstü bantlı; sıradaki kontrol noktasınınkiler ışır */
  const pylon = new THREE.LatheGeometry([[.42, 0], [.42, .10], [.27, .14], [.23, 1.6], [.17, 2.7], [.10, 2.86], [0, 2.9]].map(p => new THREE.Vector2(...p)), 20), wrap = asTexture(makeCanvas(32, 256, (g, w, h) => { g.fillStyle = '#e9e5da'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f6f9c'; for (const y of [.10, .30, .50]) g.fillRect(0, h * y, w, h * .09); }));
  const idle = many(pylon, std({ map: wrap, roughness: .65 }), GATES), live = many(pylon, std({ color: 0x0c4a66, emissive: 0x2fb9ef, emissiveIntensity: .85, roughness: .5 }), 2, false);
  /* Kapatılan yol: ayaklı panolar. Oklu olan gidilecek yanı gösterir */
  const legs = [-.9, .9].flatMap(x => [new THREE.BoxGeometry(.07, 1.15, .07).translate(x, .57, 0), new THREE.BoxGeometry(.10, .06, .8).translate(x, .03, 0)]), panel = new THREE.BoxGeometry(2.36, .74, .06).translate(0, .86, 0);
  const board = draw => std({ map: asTexture(makeCanvas(512, 160, (g, w, h) => { g.fillStyle = '#f1efe8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c3241a'; draw(g, w, h); })), roughness: .55 });
  const arrow = many(panel, board((g, w, h) => { for (let k = 0; k < 4; k++) { const x = k * 128 + 24; g.beginPath(); g.moveTo(x + 58, 8); g.lineTo(x, h / 2); g.lineTo(x + 58, h - 8); g.lineTo(x + 96, h - 8); g.lineTo(x + 38, h / 2); g.lineTo(x + 96, 8); g.fill(); } }), BOARDS), shut = many(panel, board((g, w, h) => { for (let x = -h; x < w; x += 128) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 64, 0); g.lineTo(x + 64, h); g.fill(); } }), BOARDS), feet = many(mergeGeometries(legs), dark, BOARDS * 2);
  /* Yoldaki oklar: mavi serbest, sarı yavaşla, kırmızı fren */
  const chev = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 3.4).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: asTexture(makeCanvas(128, 144, g => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 10); g.lineTo(122, 74); g.lineTo(122, 124); g.lineTo(64, 62); g.lineTo(6, 124); g.lineTo(6, 74); g.fill(); })), transparent: true, opacity: .82, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), ARROWS);
  chev.setColorAt(0, new THREE.Color()); chev.frustumCulled = false; chev.renderOrder = 2; chev.layers.set(DETAIL_LAYER); root.add(chev);

  const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(), q = {}, BLUE = new THREE.Color(.10, .62, 1), AMBER = new THREE.Color(1, .62, .06), RED = new THREE.Color(1, .10, .05), c = new THREE.Color();
  const put = (o, k, x, y, z, yaw, roll = 0, pitch = 0) => o.setMatrixAt(k, m.compose(p.set(x, y, z), qt.setFromEuler(e.set(pitch, yaw, roll)), one));
  let T = null; const gateAt = (o, k, i) => { for (const s of [-1, 1]) { const l = s * (min(s > 0 ? T.wR[i] : T.wL[i], 6.6) + .75), x = T.px[i] - T.tz[i] * l, z = T.pz[i] + T.tx[i] * l; net.query(x, z, T.hint[i], q, T.py[i]); put(o, k++, x, q.y - .03, z, 0); } return k; };
  const kit = {
    /** Parkurun işaretlerini yerlerine koyar. */
    set(route) {
      this.clear(); T = route; root.visible = true; const wl = min(T.wL[0], 6.6), wr = min(T.wR[0], 6.6), mid = (wr - wl) / 2, wide = wl + wr; net.query(T.px[0], T.pz[0], T.hint[0], q, T.py[0]); const x = T.px[0] - T.tz[0] * mid, z = T.pz[0] + T.tx[0] * mid;
      arch.visible = stripe.visible = !(q.road === track && Math.abs(q.s - 90) < 30);                                     // ana yolun kendi takı ve çizgisi vardır
      arch.position.set(x, T.py[0], z); arch.rotation.y = stripe.rotation.y = T.yaw[0]; arch.scale.x = (wide / 2 + 1.1) / W; stripe.position.set(x, T.py[0] + .02, z); stripe.scale.x = wide;
      let k = 0; T.gates.forEach((i, n) => { if (n) k = gateAt(idle, k, i); }); idle.count = k; idle.instanceMatrix.needsUpdate = true;
      let a = 0, s = 0, f = 0; for (const b of T.blocks) { const n = max(2, Math.round(b.half * 2 / 2.6)); for (let j = 0; j < n; j++) { const u = (j - (n - 1) / 2) * 2.6, X = b.x + cos(b.yaw) * u, Z = b.z - sin(b.yaw) * u; net.query(X, Z, b.h, q, b.y); const o = b.dir ? arrow : shut, flip = b.dir < 0;
            if (b.dir) put(o, a++, X, q.y + (flip ? 1.72 : 0), Z, b.yaw, flip ? PI : 0); else put(o, s++, X, q.y, Z, b.yaw); put(feet, f++, X, q.y, Z, b.yaw); }
        const o = obstacle(b.x, b.z, n * 1.3, .12, b.yaw, b.y - 1, 2.4); o.temp = true; solids.push(o); }
      arrow.count = a; shut.count = s; feet.count = f; for (const o of [arrow, shut, feet]) { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; } this.next(1 % T.gates.length); },
    /** Sıradaki kontrol noktasının dubaları ışır. */
    next(g) { gateAt(live, 0, T.gates[g]); live.instanceMatrix.needsUpdate = true; live.visible = g > 0; },
    /** İdeal çizgi okları: i oyuncunun örneği, v hızı, prof aracın hız profili, dark: karanlık (gece oklar göz almaz). */
    guide(i, v, prof, on, dark = 0) { chev.visible = on; if (!on) return; chev.material.color.setScalar(1 - .60 * dark); const step = 3, i0 = Math.ceil((i + 4) / step) * step; for (let k = 0; k < ARROWS; k++) { const j = T.at(i0 + k * step), d = (i0 + k * step - i) * T.ds, w = prof[j], arrive = sqrt(max(0, v * v - 2 * 8 * d)); const fade = smooth(ARROWS * step * T.ds, 60, d); chev.setMatrixAt(k, m.compose(p.set(T.lx[j], T.ly[j] + .035, T.lz[j]), qt.setFromEuler(e.set(Math.atan(T.grade[j]), T.yaw[j], 0)), sc.set(.55 + .45 * fade, 1, .55 + .45 * fade)));
        chev.setColorAt(k, c.copy(arrive > w * 1.02 ? RED : v > w ? AMBER : BLUE)); } chev.instanceMatrix.needsUpdate = chev.instanceColor.needsUpdate = true; },
    clear() { root.visible = false; for (const o of solids) removeObstacle(o); solids = []; } };
  return kit;
}
