/* Mazda RX-7 (FD3S): sketchfab/mazda_rx-7.glb dosyasından. Model: "Mazda RX-7", wallon, sketchfab.com, CC BY 4.0.
   İndirme ve ortak geometri araçları modelCar.js'te. Burada parçalar görevlerine ayrılır (boya, cam, far, stop, teker) ve malzeme başına tek ağda toplanır; açılır farların lambası, plaka ve kokpit eklenir.
   Dosya okunamazsa araç listeden düşer, oyun öteki arabalarla sürer. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, cos, sin, abs, min, max, hypot, smooth, lerp } from './utils.js';
import { asTexture, makeCanvas, textCanvas } from './textures.js';
import { Shell } from './hull.js';
import { loadCar, bake, build, split, islands, axleOf, mountWheel } from './modelCar.js';

const LENGTH = 4.3, SEAT = .30, OPEN = .50;       // hedef boy (m), sürücünün yanal yeri, far kapağının açısı
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n)), X = new THREE.Vector3(1, 0, 0);

export const loadRX7 = onProgress => loadCar('Mazda RX-7', '../sketchfab/mazda_rx-7.glb', LENGTH, onProgress);

export const rx7Materials = () => ({ dials: new THREE.MeshBasicMaterial({ map: asTexture(dialCanvas()), toneMapped: false }), liner: new THREE.MeshPhysicalMaterial({ color: 0x1d1e21, roughness: .92, specularIntensity: .3, side: THREE.BackSide }) });

/* ---------- Araba ---------- */
/** @param model parseGlb sonucu. Dönen nesne öteki arabaların kurucularıyla aynı alanları taşır; own: çevre yansıması alacak kendi malzemeleri. */
export function buildRX7(M, mesh, body, root, model) {
  const { group: src, wheels: found } = model, inv = new THREE.Matrix4(), group = new THREE.Group(), cabinGrp = new THREE.Group(), deck = new THREE.Group(), sets = {}, put = (k, g) => (sets[k] ||= []).push(g); group.add(cabinGrp, deck); body.add(group);
  const mid = found ? (found[0].pivot.position.z + found[2].pivot.position.z) / 2 : 0; src.updateMatrixWorld(true); inv.makeTranslation(0, 0, -mid).multiply(src.matrixWorld.clone().invert());                        // aksların ortası fizikteki ağırlık merkezine gelir
  const skip = new Set(), wheelMesh = found?.map(w => { let q = null; w.spin.traverse(o => { if (o.isMesh) { skip.add(o); q ||= o; } }); return q; }), mats = {}, box = new THREE.Box3(), lids = [], roof = [], spots = [], front = [];

  src.traverse(o => { if (!o.isMesh || skip.has(o)) return; const g = bake(o, inv), m = o.material, n = m.name; g.computeBoundingBox(); const b = g.boundingBox, w = b.max.x - b.min.x, d = b.max.z - b.min.z; box.union(b);
    if (/body|paint/i.test(n)) {
      if (b.max.y < .80 && b.min.y > .55 && d < .45 && b.max.z < -1.3 && w > 1.2) { lids.push(g); return; }                                          // iki far kapağı
      put('paint', g); if (b.max.y > 1.1) { const up = split(g, c => c.y > .80 && c.z > -.75 && c.z < 1.9 && abs(c.x) < .80 ? 'in' : null).in; if (up) roof.push(up); } return; }
    if (/glass|window/i.test(n)) { put(b.max.y > 1 ? 'glass' : 'cover', g); return; }
    if (/head_?light.*text/i.test(n)) { lamps(g, true); return; } if (/chrome/i.test(n) && b.min.y > .45 && b.min.z < -1.5 && b.max.z > 1.5) { lamps(g, false); return; }                // mercekler ve arkalarındaki yansıtıcılar
    const cab = b.min.z > -.55 && b.max.z < .70 && b.max.y > .9 && w < 1.3; put((cab ? 'cab:' : 'part:') + n, g); mats[n] = m; });

  /** Lamba adaları yerlerinden tanınır: ön dış sinyal, ön iç park farı; arkada üçlü yuvarlak, orta fren lambası, tamponda reflektör ve geri vites. */
  function lamps(g, lens) { const I = islands(g), role = (c, q) => { const x = abs(q.x); if (q.z < -1) return x > .625 ? 'signal' : 'head'; if (q.y > .60) return x > .645 ? 'signal' : 'tail'; return q.z > 1.95 && abs(c.x) < .555 ? 'revL' : 'refl'; };
    for (const [k, e] of Object.entries(split(g, (c, t) => role(c, I.at(t).c)))) { put(lens ? { signal: 'lensA', head: 'lens', tail: 'lensR', revL: 'lens', refl: 'refl' }[k] : k, e); if (k === 'tail' && lens) spots.push(e); if (k === 'head' && lens) front.push(e); } }

  /* Malzemeler: dosyadaki renkler korunur; cam ve parlak yüzeylere yansıma gücü, metal alt parçalara hafif pürüz verilir */
  const two = { side: THREE.DoubleSide }, own = [], use = (m, o) => { Object.assign(m, o); own.push(m); return m; };
  const glass = use(new THREE.MeshPhysicalMaterial({ color: 0x0b0e10, roughness: .04, transparent: true, opacity: .46, specularIntensity: 1, depthWrite: false, ...two }), { envMapIntensity: 1.5 }), cover = use(new THREE.MeshPhysicalMaterial({ color: 0x0c0e10, roughness: .03, transparent: true, opacity: .10, specularIntensity: 1, depthWrite: false, ...two }), { envMapIntensity: 1.3 });
  for (const m of Object.values(mats)) use(m, /chrome/i.test(m.name) ? { roughness: .24, envMapIntensity: .8 } : /pure/i.test(m.name) ? { roughness: .9, envMapIntensity: .5 } : { roughness: max(m.roughness, .16), envMapIntensity: 1 });
  for (const [k, l] of Object.entries(sets)) { const g = l.length > 1 ? mergeGeometries(l) : l[0], [a, n] = k.split(':'), m = n ? mats[n] : { glass, cover }[k] || M[k], o = mesh(g, m, a === 'cab' || a === 'glass' ? cabinGrp : group); if (m.transparent) o.renderOrder = 2; }

  /* Plakalar: ön tampondaki düz çıkıntı ve arka tampondaki girinti; yeri ve eğimi yüzeye ışın atılarak bulunur */
  const plate = new THREE.MeshStandardMaterial({ map: asTexture(textCanvas(512, 150, '#e9e9e4', '#16181b', '34 RX 007', '700 92px Arial')), roughness: .5 });
  if (sets.paint) { group.updateMatrixWorld(true); const skin = new THREE.Mesh(group.children.find(o => o.material === M.paint).geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), hit = (x, y, d) => { ray.set(new THREE.Vector3(x, y, d * 4), new THREE.Vector3(0, 0, -d)); const h = ray.intersectObject(skin)[0]; return h ? h.point.z * d : 0; };
    for (const [y, d] of [[.488, -1], [.450, 1]]) { const P = []; for (const e of [-.052, -.026, 0, .026, .052]) for (const x of [-.185, -.1, .001, .1, .185]) { const z = hit(x, y + e, d); if (z) P.push([e, z]); } if (P.length < 15) continue; const row = e => max(...P.filter(q => q[0] === e).map(q => q[1])), lo = row(P[0][0]), hi = row(P.at(-1)[0]), k = (hi - lo) / (P.at(-1)[0] - P[0][0]), c = max(...P.map(([e, z]) => z - k * e)); const o = mesh(new THREE.PlaneGeometry(.375, .110), plate, group, false); o.rotation.order = 'YXZ'; o.position.set(0, y, d * (c + .004)); o.rotation.set(Math.atan(k), d < 0 ? PI : 0, 0); } }

  const pods = lids.length ? [-1, 1].map(s => popUp(M, mesh, group, split(mergeGeometries(lids), c => c.x * s > 0 ? 'on' : null).on, s)) : [];
  const pair = (l, test, d) => { const b = new THREE.Box3(), c = new THREE.Vector3(); for (const g of l) { const e = split(g, q => q.x > .2 && test(q) ? 'on' : null).on; if (e) { e.computeBoundingBox(); b.union(e.boundingBox); } } if (b.isEmpty()) c.set(...d); else b.getCenter(c); return [-1, 1].map(s => [s * c.x, c.y, c.z + Math.sign(c.z) * .05]); };                       // lamba bulunamazsa gövde ölçülerinden
  const H = box.max.y, W = box.max.x, tailAt = pair(spots, () => true, [W * .60, H * .55, box.max.z - .06]), headAt = pods.length ? null : pair(front, () => true, [W * .62, H * .45, box.min.z + .12]);

  const wheels = buildWheels(mesh, root, found, wheelMesh, mid, use);
  return { group, cabinGrp, deck, pods, tailAt, ...(headAt && { headAt }), wheels, own, box, ...cockpit(M, mesh, body, roof.length ? mergeGeometries(roof) : null) };
}

/** Açılır far. Modelde kapağın altı boştur: kapağın kenarından aşağı inen kasa ve ön yüzüne oturan lamba eklenir. Kapak arka kenarından döner. */
function popUp(M, mesh, group, lid, s) {
  lid.computeBoundingBox(); const b = lid.boundingBox, pod = new THREE.Group(), inner = new THREE.Group(), hinge = new THREE.Vector3(0, b.max.y - .012, b.max.z); lid.translate(0, -hinge.y, -hinge.z); { const n = lid.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3 + 1] = hinge.y; a[i * 3 + 2] = hinge.z; } lid.setAttribute('aShift', new THREE.BufferAttribute(a, 3)); } pod.position.copy(hinge); group.add(pod); pod.add(inner); pod.userData = { open: OPEN, inner }; inner.visible = false; mesh(lid, M.paint, pod);
  /* Kapağın kenarı: tek üçgene ait kenarlar */
  const p = lid.attributes.position, I = lid.index.array, id = new Map(), pts = [], of = i => { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; let w = id.get(k); if (w === undefined) { id.set(k, w = pts.length); pts.push(new THREE.Vector3().fromBufferAttribute(p, i)); } return w; }, edges = new Map();
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = of(I[t + e]), c = of(I[t + (e + 1) % 3]), k = a < c ? a * 1e5 + c : c * 1e5 + a; edges.has(k) ? edges.set(k, null) : edges.set(k, [a, c]); }
  const rim = [...edges.values()].filter(Boolean).map(e => e.map(i => pts[i])), down = new THREE.Vector3(0, -1, 0).applyAxisAngle(X, -OPEN), low = v => v.clone().addScaledVector(down, .004 - v.z * .62), P = [], N = [], at = new THREE.Vector3(), n = new THREE.Vector3(); lid.computeBoundingBox(); lid.boundingBox.getCenter(at);
  for (const [a, c] of rim) { n.crossVectors(c.clone().sub(a), down).normalize(); if (n.dot(a.clone().sub(at)) < 0) n.negate(); for (const v of [a, c, low(c), a, low(c), low(a)]) { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); } }
  mesh(build(new Float32Array(P), new Float32Array(N), new Float32Array(P.length / 3 * 2), Array.from({ length: P.length / 3 }, (_, i) => i)), M.black, inner);
  /* Lamba: ön kenarın iç ve dış ucu arasında, açıkken dik durur */
  const z0 = min(...rim.map(e => e[0].z)), all = rim.flat(), A = all.filter(v => v.z < z0 + .04).reduce((q, v) => abs(v.x) < abs(q.x) ? v : q), B = all.filter(v => v.z < z0 + .15).reduce((q, v) => abs(v.x) > abs(q.x) ? v : q), up = down.clone().negate(), out = new THREE.Vector3().subVectors(B, A).cross(up).normalize(); if (out.z > 0) out.negate();
  const w = A.distanceTo(B), lamp = new THREE.Group(); lamp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, out), up, out)); const bulge = max(...all.map(v => v.clone().sub(A).dot(out))); lamp.position.lerpVectors(A, B, .5).addScaledVector(down, .070).addScaledVector(out, bulge + .004); inner.add(lamp);
  const face = (a, h, q) => { const S = new THREE.Shape(); S.moveTo(-a + q, -h); S.lineTo(a - q, -h); S.quadraticCurveTo(a, -h, a, -h + q); S.lineTo(a, h - q); S.quadraticCurveTo(a, h, a - q, h); S.lineTo(-a + q, h); S.quadraticCurveTo(-a, h, -a, h - q); S.lineTo(-a, -h + q); S.quadraticCurveTo(-a, -h, -a + q, -h); return S; };
  mesh(new THREE.ExtrudeGeometry(face(w * .44, .056, .022), { depth: .060, bevelThickness: .003, bevelSize: .003, bevelSegments: 2 }).translate(0, 0, -.062), M.black, lamp); mesh(new THREE.ShapeGeometry(face(w * .39, .044, .018), 8).translate(0, 0, .0015), M.head, lamp, false);
  mesh(new THREE.TorusGeometry(.036, .004, 8, 36).translate(-s * w * .10, 0, .003), M.lip, lamp, false); mesh(new THREE.ShapeGeometry(face(w * .40, .045, .018), 8).translate(0, 0, .009), M.lens, lamp, false).renderOrder = 2; return pod;
}

/** Tekerlekler. Dosyadaki dört teker aynı ağın dönmüş kopyasıdır (öndekiler direksiyon kırık kaydedilmiş): düz duran arka sol teker dördünde de kullanılır. Kaliper jantla dönmez.
    Tekerler dosyada kamberlidir (4,35° yatık): dönüş ekseni ağdan ölçülür ve tilt grubu o yatıklığı taşır, yoksa teker dönerken yalpalar.
    Tekerler ayrı bulunamadıysa gövde tek parça sürülür, tekerlerin yerinde boş gruplar kalır. */
function buildWheels(mesh, root, found, meshes, mid, use) {
  const at = found ? found.map(w => w.pivot.position) : [[-.75, -1.21], [.75, -1.21], [-.75, 1.21], [.75, 1.21]].map(([x, z]) => new THREE.Vector3(x, .34, z)), same = found && meshes.every(m => m && m.geometry.attributes.position.count === meshes[2].geometry.attributes.position.count), cut = [];
  const parts = k => { if (cut[k]) return cut[k]; const g = bake(meshes[k], found[k].pivot.matrixWorld.clone().invert()), I = islands(g), R = found[k].pivot.position.y, c = split(g, (_, t) => { const q = I.at(t).c; return hypot(q.y, q.z) > .3 * R ? 'still' : 'spin'; }); c.axis = axleOf(c.spin); return cut[k] = c; };
  return at.map((p, k) => { const c = found && parts(same ? 2 : k), m = found && use(meshes[k].material, { envMapIntensity: 1 }); if (m) m.userData.flat = { color: 0x17181a, rough: .5, metal: .2 };                    // flat: uzaktaki rakiplerde dokunun yerine geçen renk
    return mountWheel(mesh, root, new THREE.Vector3(p.x, p.y, p.z - mid), c?.axis, c?.spin ? [[c.spin, m]] : [], c?.still ? [[c.still, m]] : [], mid - p.z, same && p.x > 0 ? -1 : 1); });
}

/** Beş yuvarlak saat: ortada devir göstergesi (duran görüntü; canlı değerler ekrandaki göstergede). */
const dialCanvas = () => makeCanvas(640, 192, g => { g.fillStyle = '#050608'; g.fillRect(0, 0, 640, 192); g.textAlign = 'center'; g.textBaseline = 'middle';
  const dial = (x, y, r, n, step, red, turn, label) => { g.strokeStyle = '#3a3f46'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); const A = k => PI * (.75 + 1.5 * k / n); g.strokeStyle = '#c23a20'; g.lineWidth = r * .09; if (red < n) { g.beginPath(); g.arc(x, y, r * .88, A(red), A(n)); g.stroke(); } g.fillStyle = '#e4b36a'; g.strokeStyle = '#e4b36a'; g.font = `600 ${r * .22}px sans-serif`;
    for (let k = 0; k <= n; k++) { g.lineWidth = 2; g.beginPath(); g.moveTo(x + cos(A(k)) * r * .80, y + sin(A(k)) * r * .80); g.lineTo(x + cos(A(k)) * r * .93, y + sin(A(k)) * r * .93); g.stroke(); if (step) g.fillText(k * step, x + cos(A(k)) * r * .60, y + sin(A(k)) * r * .60); } g.strokeStyle = '#ff6a2a'; g.lineWidth = r * .05; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(A(turn)) * r * .8, y + sin(A(turn)) * r * .8); g.stroke(); g.fillStyle = '#1b1d20'; g.beginPath(); g.arc(x, y, r * .13, 0, 7); g.fill(); g.fillStyle = '#9aa0a6'; g.font = `500 ${r * .15}px sans-serif`; g.fillText(label, x, y + r * .42); };
  dial(320, 96, 90, 9, 1, 8, 1, 'x1000'); dial(148, 104, 68, 9, 20, 9, 0, 'km/h'); dial(486, 108, 58, 4, 0, 4, 2, 'YAĞ'); dial(590, 118, 42, 4, 0, 4, 2, 'SU'); dial(50, 118, 42, 4, 0, 4, 3, 'YAKIT'); });

/** Sürücü gözünden görünen iç mekân (direksiyon sağda, Japon pazarı arabası): sürücüyü saran kavisli ön panel, beş yuvarlak saat, üç kollu ince direksiyon. */
function cockpit(M, mesh, body, shell) {
  const inside = new THREE.Group(), S = new Shell(), put = (g, m, p = inside) => mesh(g, m, p, false); inside.visible = false; body.add(inside); if (shell) put(shell, M.liner);
  const prof = [[.84, .772], [.72, .792], [.60, .806], [.48, .812], [.405, .800], [.375, .765], [.385, .690], [.44, .58], [.50, .40]], hump = (x, k) => .066 * Math.exp(-(((x - SEAT) / .21) ** 4)) * [0, .1, .5, 1, 1, .45, 0, 0, 0][k];
  S.sheet('trim', prof.map(([f, y], k) => steps(-.66, .66, 36).map(x => [x, y + hump(x, k) - .028 * abs(x / .66) ** 4, -(f - .15 * (x / .66) ** 2 * smooth(.45, .84, f))])), false, true);
  for (const s of [-1, 1]) S.sheet('trim', [[.690, .800], [.650, .806], [.612, .778], [.590, .68], [.590, .30]].map(([x, y]) => steps(.72, -.85, 14).map(f => [s * (x - .06 * smooth(.40, .75, f)), y, -f])), false, s < 0);
  S.quad('trim', [-.085, .730, -.40], [.085, .730, -.40], [.105, .56, .30], [-.105, .56, .30], [0, 1, 0], false); S.quad('trim', [-.68, .30, -.55], [.68, .30, -.55], [.68, .30, .85], [-.68, .30, .85], [0, 1, 0], false); put(S.geo('trim'), M.trim);
  { const e = put(new THREE.PlaneGeometry(.350, .105), M.dials); e.position.set(SEAT, .806, -.365); e.rotation.x = -.18; const b = put(new THREE.BoxGeometry(.38, .128, .02), M.trim); b.position.set(SEAT, .806, -.379); b.rotation.x = -.18; }
  for (const x of [.02, -.09, -.52]) { const v = put(new THREE.BoxGeometry(.088, .046, .02), M.gloss); v.position.set(x, .752, -.376); } { const k = put(new THREE.CylinderGeometry(.012, .012, .12, 14), M.trim); k.position.set(-.01, .69, .02); put(new THREE.SphereGeometry(.026, 18, 12), M.gloss).position.set(-.01, .755, .02); }
  const rv = put(new THREE.BoxGeometry(.20, .048, .02), M.trim); rv.position.set(0, 1.120, -.13); rv.rotation.x = .1; put(new THREE.PlaneGeometry(.188, .039), M.lip, rv).position.z = .0105;
  const tilt = new THREE.Group(), swheel = new THREE.Group(); tilt.position.set(SEAT, .790, -.13); tilt.rotation.x = -.36; tilt.add(swheel); inside.add(tilt);
  put(new THREE.TorusGeometry(.178, .0145, 12, 56), M.trim, swheel); put(new THREE.CylinderGeometry(.062, .066, .036, 28).rotateX(PI / 2), M.trim, swheel); for (const a of [.18, PI - .18, -PI / 2]) { const o = put(new THREE.BoxGeometry(.125, .034, .012), M.trim, swheel); o.position.set(cos(a) * .110, sin(a) * .110, 0); o.rotation.z = a; }
  return { inside, swheel };
}
