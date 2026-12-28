/* Araba görünümü: kaplamalar, malzemeler, yerleşik araçlar (sketchfab/ dosyalarından) ya da yüklenen GLB, kokpit, farlar, temas gölgesi ve fizikle eşleme. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, exp, clamp, lerp, smooth, damp, wrapPi } from './utils.js';
import { scene, keepDry } from './scene.js';
import { asTexture, pixelCanvas, weather } from './textures.js';
import { buildF40Body, buildF40Wheels } from './f40.js';
import { buildSF90 } from './sf90.js';
import { buildRX7, rx7Materials } from './rx7.js';
import { buildF40Glb } from './f40glb.js';
import { buildCharger } from './charger.js';
import { buildViper } from './viper.js';
import { buildCorvette } from './corvette.js';
import { buildModena } from './modena.js';
import { buildRX8 } from './rx8.js';
import { buildDB11 } from './db11.js';
import { CARS } from './cars.js';
import { createPaint, readLook } from './paints.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Aynı üst öğeye bağlı, aynı malzemeli ve hareketsiz parçaları tek ağda birleştirir: görünüş aynı kalır, çizim çağrısı azalır. Dönen, açılan ve gizlenen parçalar kendi gruplarında durduğu için etkilenmez. */
function fuse(root) { const parents = []; root.traverse(o => { if (!o.isMesh) parents.push(o); }); for (const P of parents) { const sets = new Map(); for (const o of P.children) { const m = o.material; if (!o.isMesh || o.isInstancedMesh || o.children.length || Array.isArray(m) || m.transparent || !o.visible) continue; o.updateMatrix(); const still = o.matrix.elements.every((v, k) => Math.abs(v - (k % 5 ? 0 : 1)) < 1e-6); if (m.isPaint && !still) continue;      // boya tozu parçanın kendi konumundan okur
      const k = [m.id, o.castShadow, o.receiveShadow, o.layers.mask, o.renderOrder, o.frustumCulled, Object.keys(o.geometry.attributes).sort()].join(); sets.has(k) ? sets.get(k).push(o) : sets.set(k, [o]); }
    for (const l of sets.values()) { if (l.length < 2) continue; const g = mergeGeometries(l.map(o => { const e = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); e.morphAttributes = {}; e.applyMatrix4(o.matrix); if (o.matrix.determinant() < 0) for (const a of Object.values(e.attributes)) for (let t = 0; t < a.count; t += 3) for (let c = 0; c < a.itemSize; c++) { const v = a.getComponent(t + 1, c); a.setComponent(t + 1, c, a.getComponent(t + 2, c)); a.setComponent(t + 2, c, v); } return e; })); const f = l[0], n = new THREE.Mesh(g, f.material); n.castShadow = f.castShadow; n.receiveShadow = f.receiveShadow; n.layers.mask = f.layers.mask; n.renderOrder = f.renderOrder; n.frustumCulled = f.frustumCulled; for (const o of l) P.remove(o); P.add(n); } } }

/** @param models araç kimliği → indirilen modeller. null olan araç filoya girmez; F40'ın yerine elle kurulmuşu gelir. */
export function buildCar(models = {}) {
  const paint = createPaint();
  const root = new THREE.Group(), body = new THREE.Group(); root.rotation.order = 'YXZ'; root.add(body); scene.add(root);
  const two = { side: THREE.DoubleSide }, std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    paint, lid: paint,
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0c0d, roughness: .04, transparent: true, opacity: .80, specularIntensity: 1 }),
    smoke: new THREE.MeshPhysicalMaterial({ color: 0x08090a, roughness: .10, transparent: true, opacity: .66, specularIntensity: .8 }),       // füme motor kapağı
    lens: new THREE.MeshPhysicalMaterial({ color: 0xc8d0d4, roughness: .03, transparent: true, opacity: .16, specularIntensity: 1, depthWrite: false }),
    matte: weather(new THREE.MeshPhysicalMaterial({ color: 0x121417, roughness: .85, specularIntensity: .35, ...two }), { amp: .25, freq: 2.2, rough: .08, local: true }),               // ızgara, difüzör, kanal içi, panjur
    black: weather(new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: .72, specularIntensity: .45, ...two }), { amp: .35, freq: 2.2, local: true }),
    well: new THREE.MeshBasicMaterial({ color: 0x030304, ...two }),                                                     // davlumbaz içi, alt taban, kanal ağzı: ışık almayan boşluk
    gap: new THREE.MeshBasicMaterial({ color: 0x070606, ...two, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),       // panel aralıkları
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x08090a, roughness: .2, clearcoat: 1, ...two }),
    tyre: weather(new THREE.MeshPhysicalMaterial({ color: 0x0e0e0e, roughness: .95, specularIntensity: .35 }), { amp: .45, freq: 3, local: true }),
    rim: std({ color: 0x8a8d91, roughness: .36, metalness: .9 }), lip: std({ color: 0xa9acb0, roughness: .20, metalness: 1, ...two }), bowl: std({ color: 0x1b1d1f, roughness: .45, metalness: .6, ...two }),
    pipe: std({ color: 0x77736d, metalness: 1, roughness: .34, ...two }), disc: std({ color: 0x6b6967, roughness: .42, metalness: 1 }), caliper: std({ color: 0x2b2d30, metalness: .5, roughness: .42 }), seat: weather(std({ color: 0x5e1511, roughness: .95 }), { amp: .3, freq: 5, local: true }),
    head: std({ color: 0x9a9da0, emissive: 0xfff0d8, emissiveIntensity: 0, roughness: .15, ...two }), amber: std({ color: 0x8a4208, emissive: 0xd86a10, emissiveIntensity: .10, roughness: .25, ...two }),
    tail: std({ color: 0x5a0b08, emissive: 0xe00601, emissiveIntensity: .1, ...two, roughness: .22 }), revL: std({ color: 0x8a8a88, emissive: 0xffffff, emissiveIntensity: 0, ...two, roughness: .3 }),
    signal: std({ color: 0xa84a08, emissive: 0xf07412, emissiveIntensity: .22, ...two, roughness: .25 }), refl: new THREE.MeshPhysicalMaterial({ color: 0x3c0302, emissive: 0x900804, emissiveIntensity: .10, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }),                 // arka sinyal, tampon reflektörü
    lensR: new THREE.MeshPhysicalMaterial({ color: 0x8a0805, roughness: .04, transparent: true, opacity: .42, depthWrite: false, ...two }), lensA: new THREE.MeshPhysicalMaterial({ color: 0xc86410, roughness: .04, transparent: true, opacity: .34, depthWrite: false, ...two }),
    muffler: std({ color: 0x4e4b47, metalness: .9, roughness: .42 }), badge: std({ color: 0xf4f6f8, metalness: .6, roughness: .24, transparent: true }), led: std({ color: 0xc4c8cc, emissive: 0xf2f6ff, emissiveIntensity: .9, roughness: .2, side: THREE.DoubleSide }), ...rx7Materials(),
  };
  const mesh = (g, m, parent = body, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };

  const box = (w, h, d, x, y, f, m, p) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, p); o.position.set(x, y, -f); return o; };

  const trim = weather(new THREE.MeshPhysicalMaterial({ color: 0x242528, roughness: .88, specularIntensity: .5 }), { amp: .32, freq: 4.5, rough: .12, local: true }); M.trim = trim.clone(); M.trim.side = THREE.DoubleSide; M.trim.onBeforeCompile = trim.onBeforeCompile; M.trim.customProgramCacheKey = trim.customProgramCacheKey;
  /* --- Yedek F40: model dosyası inmediyse elle kurulmuş gövde ve yalnızca iç kamerada görünen kokpit --- */
  const handF40 = () => {
    const f40 = buildF40Body(M, mesh, body), wheels = buildF40Wheels(M, mesh, root), seam = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: .7 });
    const inside = new THREE.Group(); inside.visible = false; body.add(inside);
    { const g = new THREE.BoxGeometry(1.52, .16, .62, 20, 4, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + .035 * exp(-(((x + .36) / .2) ** 2)) * smooth(-.1, .25, z) - .05 * smooth(0, -.31, z) - .03 * (x / .76) ** 4); } g.computeVertexNormals(); mesh(g, trim, inside, false).position.set(0, .785, -.68); box(1.5, .012, .014, 0, .845, .366, seam, inside); }
    for (const s of [-1, 1]) { const a = new THREE.Vector3(s * .735, .82, -.92), b = new THREE.Vector3(s * .60, 1.25, -.10), o = mesh(new THREE.BoxGeometry(.042, .03, a.distanceTo(b)), trim, inside, false); o.position.copy(a).lerp(b, .5); o.lookAt(b); o.updateMatrix(); box(.32, .10, 1.27, s * .665, .795, -.265, trim, inside); }
    box(1.24, .03, .3, 0, 1.262, -.08, trim, inside); const rv = box(.19, .045, .02, .02, 1.195, .30, trim, inside); { const tub = mesh(new THREE.BoxGeometry(1.62, .62, 2.3), new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: .9, side: THREE.BackSide }), inside, false); tub.position.set(0, .53, .45); } box(1.5, .42, .1, 0, .56, .42, trim, inside); rv.rotation.x = .1; const glassM = mesh(new THREE.PlaneGeometry(.18, .037), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .04 }), rv, false); glassM.position.z = .0105;
    const swheel = new THREE.Group(), sTilt = new THREE.Group(); sTilt.position.set(-.36, .87, -.26); sTilt.rotation.x = -.38; sTilt.add(swheel); inside.add(sTilt);
    mesh(new THREE.TorusGeometry(.172, .0155, 12, 48), trim, swheel, false); mesh(new THREE.CylinderGeometry(.05, .055, .035, 20).rotateX(PI / 2), trim, swheel, false);
    for (const a of [0, PI, -PI / 2]) { const o = mesh(new THREE.BoxGeometry(.13, .026, .012), trim, swheel, false); o.position.set(cos(a) * .105, sin(a) * .105, 0); o.rotation.z = a; }
    { const o = mesh(new THREE.BoxGeometry(.012, .034, .034), M.seat, swheel, false); o.position.y = .172; }

    return { ...f40, inside, swheel, wheels, tailAt: [[-.566, .688, 2.27], [.566, .688, 2.27]] };
  };

  const BUILD = { sf90: buildSF90, rx7: buildRX7, charger: buildCharger, viper: buildViper, corvette: buildCorvette, modena: buildModena, rx8: buildRX8, db11: buildDB11 }, fleet = { f40: { spec: CARS.f40, ...(models.f40 ? buildF40Glb(M, mesh, body, root, models.f40) : handF40()) } }; for (const id in BUILD) if (models[id]) fleet[id] = { spec: CARS[id], ...BUILD[id](M, mesh, body, root, models[id]) }; let active = fleet.f40;

  /* --- Farlar ve temas gölgesi: ışıklar ortaktır, araç değişince yalnızca yerleri değişir (ışık sayısı değişseydi bütün malzemeler yeniden derlenirdi) --- */
  const beam = new THREE.SpotLight(0xffe9c8, 150, 80, .46, 1, 1.5); beam.position.set(0, .62, -2.0); beam.target.position.set(0, .1, -16); body.add(beam, beam.target);
  const glow = new THREE.PointLight(0xff1a08, 0, 9, 1.8); glow.position.set(0, 1.15, 3.9); body.add(glow);
  /* Temas gölgesi (AO): dinamik gölgeden bağımsız, yere paralel, kenarı yumuşak sönümlü düzlemler. Biri gövdenin altı, dördü lastik temas noktaları. */
  const aoTex = (n, pw, hard) => asTexture(pixelCanvas(128, 128, (x, y) => { const u = abs(x / 63.5 - 1), v = abs(y / 63.5 - 1), d = (u ** n + v ** n) ** (1 / n), a = 255 * smooth(1, hard, d) ** pw; return [a, a, a]; }), false);
  const aoPlane = (w, d, tex, opacity, order, parent) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0, alphaMap: tex, transparent: true, opacity, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 - order, polygonOffsetUnits: -4 - order })); o.renderOrder = 1 + order; o.position.y = .012 + order * .004; parent.add(o); return o; };
  const under = [aoPlane(3.7, 6.5, aoTex(2.2, 1.1, .1), .66, 0, root), aoPlane(2.42, 5.1, aoTex(3.4, 1, .62), .88, 1, root)]; for (const o of under) o.position.z = .07;
  { const spot = aoTex(2, 1, .3); for (const c of Object.values(fleet)) for (const w of c.wheels) { const o = w.spot = aoPlane(.92, 1.12, spot, .96, 2, root); o.position.x = w.pivot.position.x; o.position.z = w.pivot.position.z; } }

  const TRAVEL = .05;                                                   // gövde ile tekerlek arasında görünen en büyük oynama (m)
  let bump = 0, ride = 0, custom = null, envTex = null;
  const reflect = o => o.traverse(n => { if (n.isMesh) for (const m of [n.material].flat()) if (m.isMeshStandardMaterial && !m.envMap && m.roughness < .6) { m.envMap = envTex; m.needsUpdate = true; } });
  fuse(root);
  const dry = o => o.traverse(n => { if (n.isMesh) for (const m of [n.material].flat()) keepDry(m); }); dry(root); keepDry(paint);                  // araba, çevrenin ıslanma koyulaşmasına girmez
  /** Seçili aracın parçalarını gösterir; own yanlışsa (yüklenen model) hepsi gizlenir. */
  const show = own => { for (const c of Object.values(fleet)) { const on = c === active; c.group.visible = own && on; if (!on) c.inside.visible = false; for (const w of c.wheels) { w.pivot.visible = own && on; w.spot.visible = on; } } };
  return { root, body, fleet, mirrors: [], get active() { return active; }, get inside() { return active.inside; }, get cabinGrp() { return active.cabinGrp; }, get deck() { return active.deck; }, lights: false, lamps: { beam, glow, tail: M.tail, head: M.head, led: M.led, get body() { return active.group; } },
    /** Garajdan araç seçimi. Araçların hepsi sahnede durur, yalnızca görünürlük değişir: geçişte derleme ve takılma olmaz. */
    setCar(id) { active = fleet[id]; const [, nose, tail] = active.spec.box, k = (nose + tail) / 4.5; for (const o of under) { o.position.z = (tail - nose) / 2 + .02; o.scale.z = k; } show(!custom); },
    /** look: saklanan görünüm yazısı, car: aracın kimliği. Kendi şeridi olan araçta (Viper) Çift şerit deseni odur. */
    setPaint(look, car) { const c = fleet[car], L = readLook(look, car), twin = L.pattern.id === 'twin', d = c?.stripe; paint.setLook(L, c?.box, c?.group.position.z, !(d && twin)); if (d) { d.visible = twin; d.color.set(L.accent.hex); d.roughness = L.finish.mat.roughness; d.metalness = L.finish.mat.metalness; } },
    /** Yerleşik aracın yerine yüklenen modeli koyar; null verilirse yerleşik araç geri gelir. Eski modeli döndürür. */
    setModel(m) { const old = custom; old?.group.removeFromParent(); custom = m; if (m) { dry(m.group); reflect(m.group); body.add(m.group); } return old; },
    /** Boya, cam ve jantların çevre yansıması. mirrors: aynı yansımayı kullanan öteki malzemeler (rakip araçlar). */
    setEnvironment(tex) { envTex = tex; for (const m of [paint, M.glass, M.smoke, M.lens, M.gloss, M.rim, M.lip, M.pipe, M.lensR, M.lensA, M.refl, M.badge, ...Object.values(fleet).flatMap(c => c.own || []), ...this.mirrors]) { m.envMap = tex; m.needsUpdate = true; } if (custom) reflect(custom.group); },
    /** Fizik durumunu (iki adım arası ara değerle) modele uygular. */
    sync(car, k, dt, t) {
      const p = car.prev, mix = n => lerp(p[n], car[n], k), yaw = p.yaw + wrapPi(car.yaw - p.yaw) * k;
      root.position.set(mix('x'), mix('y'), mix('z')); root.rotation.set(mix('gp'), yaw, mix('gr'));
      bump = damp(bump, car.rough, 12, dt); const n = (sin(t * 47) + sin(t * 71 + 1)) * bump;
      const stiff = 1 + car.rideHeight * 6, kp = car.mode.pitch * stiff, kr = car.mode.roll * stiff; ride = damp(ride, car.rideHeight, 6, dt);   // alçak araç daha az yatar
      const rx = clamp(mix('sf') * .0044 * kp, -.055, .055), rz = clamp(mix('sr') * .0062 * kr, -.085, .085), hv = mix('heave');     // kalkışta arka çöker, frende burun dalar
      let gap = 0; active.wheels.forEach((w, i) => { const q = w.pivot.position, up = hv + q.x * rz - q.z * rx; gap = max(gap, abs(up) / (TRAVEL - clamp(car.wheels[i].dy * -Math.sign(up), 0, .03))); });
      const k2 = gap > 1 ? 1 / gap : 1;                                  // tekerlek çamurluktan sarkmasın, içine de gömülmesin
      body.rotation.set(rx * k2 + n * .0045, 0, rz * k2 + sin(t * 53 + 2) * bump * .006);
      body.position.y = ride + hv * k2 + n * .008 - clamp(car.speed * car.speed * 3e-6, 0, .018);
      const { inside, swheel, wheels } = active; wheels.forEach((w, i) => { const c = car.wheels[i]; w.spin.rotation.x = -c.spin; if (w.f > 0) w.pivot.rotation.y = car.steer; w.pivot.position.y = w.R + max(c.dy, -.035) + (c.surf && car.rough ? abs(sin(t * 39 + i * 2)) * .012 * min(1, car.rough * 2) : 0); });
      swheel.rotation.z = car.steer * 3.6;
      const own = !custom || inside.visible; show(own);              // yüklenen modelin içi bilinmez: kokpit kamerası seçili aracın kokpitini gösterir
      if (custom) { custom.group.visible = !own; custom.wheels?.forEach((w, i) => { w.pivot.position.y = (w.y0 ??= w.pivot.position.y) + max(car.wheels[i].dy, -.035) / (w.pivot.parent?.scale.y || 1); w.spin.rotation.x = -car.wheels[i].spin; if (i < 2) w.pivot.rotation.y = car.steer; }); }
      for (const p of active.pods) { p.rotation.x = damp(p.rotation.x, this.lights ? p.userData.open || .46 : 0, 7, dt); p.userData.inner.visible = p.rotation.x > .01; }                          // açılır farlar
      M.tail.emissiveIntensity = damp(M.tail.emissiveIntensity, car.braking ? 2.2 : this.lights ? .5 : .1, 30, dt); glow.intensity = damp(glow.intensity, car.braking ? 1.1 : 0, 30, dt);
      M.revL.emissiveIntensity = car.gear < 0 ? 3 : 0; M.head.emissiveIntensity = this.lights ? 3.2 : 0; M.led.emissiveIntensity = this.lights ? 3.4 : 1.1; beam.intensity = this.lights ? 70 : 0;
    } };
}
