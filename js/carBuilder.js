/* Araba görünümü: kaplamalar, malzemeler, yerleşik araçlar (dosyadan gelen F40, SF90 XX, RX-7, Charger, Viper ve Corvette) ya da yüklenen GLB, kokpit, farlar, temas gölgesi ve fizikle eşleme. */
import * as THREE from 'three';
import { PI, sin, cos, abs, min, exp, clamp, lerp, smooth, damp, wrapPi } from './utils.js';
import { scene, keepDry } from './scene.js';
import { asTexture, pixelCanvas, detailTex, weather, TRIPLANAR } from './textures.js';
import { buildF40Body, buildF40Wheels } from './f40.js';
import { buildSF90 } from './sf90.js';
import { buildRX7, rx7Materials } from './rx7.js';
import { buildF40Glb } from './f40glb.js';
import { buildCharger } from './charger.js';
import { buildViper } from './viper.js';
import { buildCorvette } from './corvette.js';
import { CARS } from './cars.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Kaplamalar: taban + vernik. flake: metal pullarının gücü, gloss: vernikteki yansıma kontrastı, dust: yol tozu, stripe: gövde boyunca çift şerit rengi. */
export const PAINTS = [
  { id: 'rosso', name: 'Rosso Corsa', swatch: 'linear-gradient(135deg,#d0473a,#9c1a12 45%,#5e0d09)', flake: .10, gloss: 1, dust: .3, mat: { color: 0x8a0001, envMapIntensity: 1, metalness: .25, roughness: .30, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'graphite', name: 'Metalik koyu gri', swatch: 'linear-gradient(135deg,#8b9096,#54595f 45%,#34373b)', mat: { color: 0x3f4348, metalness: .85, roughness: .30, clearcoat: 1, clearcoatRoughness: .09 } },
  { id: 'navy', name: 'Koyu lacivert', swatch: 'linear-gradient(135deg,#51617d,#25324a 45%,#151d2c)', mat: { color: 0x18243c, metalness: .82, roughness: .29, clearcoat: 1, clearcoatRoughness: .08 } },
  { id: 'smoke', name: 'Füme', swatch: 'linear-gradient(135deg,#6e6862,#3b3734 45%,#211f1d)', mat: { color: 0x292725, metalness: .90, roughness: .26, clearcoat: 1, clearcoatRoughness: .10 } },
  { id: 'twotone', name: 'Koyu gri, füme çift şerit', swatch: 'linear-gradient(90deg,#666b71 28%,#26272a 28% 44%,#666b71 44% 56%,#26272a 56% 72%,#666b71 72%)', stripe: 0x121315, mat: { color: 0x4b4f54, metalness: .80, roughness: .33, clearcoat: 1, clearcoatRoughness: .12 } },
  { id: 'fuoco', name: 'Rosso Fuoco, metalik', swatch: 'linear-gradient(135deg,#e2543a,#a3140c 40%,#4a0606)', flake: .55, gloss: 1, dust: .3, mat: { color: 0x9c0602, metalness: .62, roughness: .27, clearcoat: 1, clearcoatRoughness: .025 } },
  { id: 'model', name: 'Modelin kendi siyahı', only: 'rx7', swatch: 'linear-gradient(135deg,#5b6066,#1b1c1e 40%,#050506)', flake: 0, gloss: .7, dust: .3, mat: { color: 0x17181a, envMapIntensity: 1.15, metalness: 0, roughness: .11, clearcoat: 1, clearcoatRoughness: .03 } },
  { id: 'modelSf90', name: 'Modelin kendi beyazı', only: 'sf90', swatch: 'linear-gradient(135deg,#ffffff,#d9dcdf 45%,#9a9ea3)', flake: 0, gloss: .8, dust: .25, mat: { color: 0xc4c7ca, envMapIntensity: 1, metalness: .05, roughness: .22, clearcoat: 1, clearcoatRoughness: .03 } },
  { id: 'hemi', name: 'Hemi Orange', only: 'charger', swatch: 'linear-gradient(135deg,#f58a4a,#d2491a 45%,#7d2406)', flake: 0, gloss: .8, dust: .3, mat: { color: 0xc64a08, envMapIntensity: 1, metalness: .05, roughness: .26, clearcoat: 1, clearcoatRoughness: .04 } },
  { id: 'viper', name: 'Viper Red', only: 'viper', swatch: 'linear-gradient(90deg,#b3120e 30%,#e8e6e0 30% 42%,#b3120e 42% 58%,#e8e6e0 58% 70%,#b3120e 70%)', flake: .15, gloss: .9, dust: .3, mat: { color: 0xa30506, envMapIntensity: 1, metalness: .15, roughness: .28, clearcoat: 1, clearcoatRoughness: .035 } },
  { id: 'velocity', name: 'Velocity Yellow', only: 'corvette', swatch: 'linear-gradient(135deg,#ffd95c,#e0a800 45%,#8a6200)', flake: .1, gloss: .8, dust: .3, mat: { color: 0xd99a00, envMapIntensity: 1, metalness: .05, roughness: .25, clearcoat: 1, clearcoatRoughness: .04 } },
];
/** Boya gölgelendiricisi (gövdenin yerel konumundan, UV gerekmeden): metal pulları, alt kenarda yol tozu ve temas karartısı, isteğe bağlı şerit. */
function paintMaterial(p) {
  const m = new THREE.MeshPhysicalMaterial({ envMapIntensity: 1.1, ...p.mat }); m.isPaint = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDetail: { value: detailTex }, uStripe: { value: new THREE.Color(p.stripe ?? 0) }, uHasStripe: { value: p.stripe === undefined ? 0 : 1 }, uFlake: { value: (p.flake ?? 1) * .2 }, uGloss: { value: p.gloss ?? 0 }, uDust: { value: p.dust ?? 1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vNo; uniform sampler2D uDetail; uniform vec3 uStripe; uniform float uHasStripe, uFlake, uGloss, uDust; ${TRIPLANAR}
      vec3 flake(vec3 c){ c = fract(c * vec3(.1031, .1030, .0973)); c += dot(c, c.yxz + 33.33); return fract((c.xxy + c.yxx) * c.zyx) - .5; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sx = abs(vP.x), aa = fwidth(vP.x) + 1e-4; diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, uHasStripe * smoothstep(.055 - aa, .055 + aa, sx) * (1. - smoothstep(.225 - aa, .225 + aa, sx)));
        vec3 d1 = triNoise(uDetail, vP * .9, vNo), d2 = triNoise(uDetail, vP * 6., vNo);
        float dust = smoothstep(.60, .14, vP.y + (d1.r - .5) * .55) * (.45 + .55 * d2.g) + smoothstep(.55, .8, d1.r) * .05; dust *= uDust;      // eteklerde toz
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.155, .142, .124), clamp(dust * .22, 0., 1.)) * mix(mix(.42, .60, uGloss), 1., smoothstep(.13, .44, vP.y));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + dust * .12 + (d2.g - .5) * .04, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - dust * .25;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float fl = 520., fade = 1. - smoothstep(.35, 1.1, length(fwidth(vP)) * fl); normal = normalize(normal + flake(floor(vP * fl) + 700.) * uFlake * fade); }        // vernik altındaki pullar`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - clamp(dust, 0., 1.) * .25;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( USE_CLEARCOAT )
          { float lum = dot(clearcoatRadiance, vec3(.333)); clearcoatRadiance *= mix(1., mix(.30, 1.7, smoothstep(.12, 1.0, lum)), uGloss); radiance *= mix(1., .40, uGloss); }        // vernik: koyu yer koyu, gökyüzü parlak; alt katman rengi soldurmaz
        #endif`); };
  m.customProgramCacheKey = () => 'paint'; return m;
}

/** Aynı üst öğeye bağlı, aynı malzemeli ve hareketsiz parçaları tek ağda birleştirir: görünüş aynı kalır, çizim çağrısı azalır. Dönen, açılan ve gizlenen parçalar kendi gruplarında durduğu için etkilenmez. */
function fuse(root) { const parents = []; root.traverse(o => { if (!o.isMesh) parents.push(o); }); for (const P of parents) { const sets = new Map(); for (const o of P.children) { const m = o.material; if (!o.isMesh || o.isInstancedMesh || o.children.length || Array.isArray(m) || m.transparent || !o.visible) continue; o.updateMatrix(); const still = o.matrix.elements.every((v, k) => Math.abs(v - (k % 5 ? 0 : 1)) < 1e-6); if (m.isPaint && !still) continue;      // boya tozu parçanın kendi konumundan okur
      const k = [m.id, o.castShadow, o.receiveShadow, o.layers.mask, o.renderOrder, o.frustumCulled, Object.keys(o.geometry.attributes).sort()].join(); sets.has(k) ? sets.get(k).push(o) : sets.set(k, [o]); }
    for (const l of sets.values()) { if (l.length < 2) continue; const g = mergeGeometries(l.map(o => { const e = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); e.morphAttributes = {}; e.applyMatrix4(o.matrix); if (o.matrix.determinant() < 0) for (const a of Object.values(e.attributes)) for (let t = 0; t < a.count; t += 3) for (let c = 0; c < a.itemSize; c++) { const v = a.getComponent(t + 1, c); a.setComponent(t + 1, c, a.getComponent(t + 2, c)); a.setComponent(t + 2, c, v); } return e; })); const f = l[0], n = new THREE.Mesh(g, f.material); n.castShadow = f.castShadow; n.receiveShadow = f.receiveShadow; n.layers.mask = f.layers.mask; n.renderOrder = f.renderOrder; n.frustumCulled = f.frustumCulled; for (const o of l) P.remove(o); P.add(n); } } }

/** @param models { f40, sf90, rx7, charger, viper, corvette }: indirilen modeller. null olan araç filoya girmez; F40'ın yerine elle kurulmuşu gelir. */
export function buildCar(models = {}) {
  const paints = PAINTS.map(p => paintMaterial(p));
  const root = new THREE.Group(), body = new THREE.Group(); root.rotation.order = 'YXZ'; root.add(body); scene.add(root);
  const two = { side: THREE.DoubleSide }, std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    paint: paints[0], lid: paints[0],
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

  const fleet = { f40: { spec: CARS.f40, ...(models.f40 ? buildF40Glb(M, mesh, body, root, models.f40) : handF40()) }, ...(models.sf90 && { sf90: { spec: CARS.sf90, ...buildSF90(M, mesh, body, root, models.sf90) } }), ...(models.rx7 && { rx7: { spec: CARS.rx7, ...buildRX7(M, mesh, body, root, models.rx7) } }), ...(models.charger && { charger: { spec: CARS.charger, ...buildCharger(M, mesh, body, root, models.charger) } }), ...(models.viper && { viper: { spec: CARS.viper, ...buildViper(M, mesh, body, root, models.viper) } }), ...(models.corvette && { corvette: { spec: CARS.corvette, ...buildCorvette(M, mesh, body, root, models.corvette) } }) }; let active = fleet.f40;

  /* --- Farlar ve temas gölgesi: ışıklar ortaktır, araç değişince yalnızca yerleri değişir (ışık sayısı değişseydi bütün malzemeler yeniden derlenirdi) --- */
  const beam = new THREE.SpotLight(0xffe9c8, 150, 80, .46, 1, 1.5); beam.position.set(0, .62, -2.0); beam.target.position.set(0, .1, -16); body.add(beam, beam.target);
  const glow = new THREE.PointLight(0xff1a08, 0, 9, 1.8); glow.position.set(0, 1.15, 3.9); body.add(glow);
  /* Temas gölgesi (AO): dinamik gölgeden bağımsız, yere paralel, kenarı yumuşak sönümlü düzlemler. Biri gövdenin altı, dördü lastik temas noktaları. */
  const aoTex = (n, pw, hard) => asTexture(pixelCanvas(128, 128, (x, y) => { const u = abs(x / 63.5 - 1), v = abs(y / 63.5 - 1), d = (u ** n + v ** n) ** (1 / n), a = 255 * smooth(1, hard, d) ** pw; return [a, a, a]; }), false);
  const aoPlane = (w, d, tex, opacity, order, parent) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0, alphaMap: tex, transparent: true, opacity, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 - order, polygonOffsetUnits: -4 - order })); o.renderOrder = 1 + order; o.position.y = .012 + order * .004; parent.add(o); return o; };
  const under = [aoPlane(3.7, 6.5, aoTex(2.2, 1.1, .1), .66, 0, root), aoPlane(2.42, 5.1, aoTex(3.4, 1, .62), .88, 1, root)]; for (const o of under) o.position.z = .07;
  { const spot = aoTex(2, 1, .3); for (const c of Object.values(fleet)) for (const w of c.wheels) { const o = w.spot = aoPlane(.92, 1.12, spot, .96, 2, root); o.position.x = w.pivot.position.x; o.position.z = w.pivot.position.z; } }

  let bump = 0, ride = 0, custom = null, envTex = null;
  const reflect = o => o.traverse(n => { if (n.isMesh) for (const m of [n.material].flat()) if (m.isMeshStandardMaterial && !m.envMap && m.roughness < .6) { m.envMap = envTex; m.needsUpdate = true; } });
  fuse(root); const painted = []; root.traverse(o => { if (o.material === M.paint) painted.push(o); });
  const dry = o => o.traverse(n => { if (n.isMesh) for (const m of [n.material].flat()) keepDry(m); }); dry(root); paints.forEach(keepDry);                  // araba, çevrenin ıslanma koyulaşmasına girmez
  /** Seçili aracın parçalarını gösterir; own yanlışsa (yüklenen model) hepsi gizlenir. */
  const show = own => { for (const c of Object.values(fleet)) { const on = c === active; c.group.visible = own && on; if (!on) c.inside.visible = false; for (const w of c.wheels) { w.pivot.visible = own && on; w.spot.visible = on; } } };
  return { root, body, fleet, mirrors: [], get active() { return active; }, get inside() { return active.inside; }, get cabinGrp() { return active.cabinGrp; }, get deck() { return active.deck; }, lights: false, lamps: { beam, glow, tail: M.tail, head: M.head, led: M.led, get body() { return active.group; } },
    /** Garajdan araç seçimi. Araçların hepsi sahnede durur, yalnızca görünürlük değişir: geçişte derleme ve takılma olmaz. */
    setCar(id) { active = fleet[id]; const [, nose, tail] = active.spec.box, k = (nose + tail) / 4.5; for (const o of under) { o.position.z = (tail - nose) / 2 + .02; o.scale.z = k; } show(!custom); },
    setPaint(i) { for (const o of painted) o.material = paints[i]; },
    /** Yerleşik aracın yerine yüklenen modeli koyar; null verilirse yerleşik araç geri gelir. Eski modeli döndürür. */
    setModel(m) { const old = custom; old?.group.removeFromParent(); custom = m; if (m) { dry(m.group); reflect(m.group); body.add(m.group); } return old; },
    /** Boya, cam ve jantların çevre yansıması. mirrors: aynı yansımayı kullanan öteki malzemeler (rakip araçlar). */
    setEnvironment(tex) { envTex = tex; for (const m of [...paints, M.glass, M.smoke, M.lens, M.gloss, M.rim, M.lip, M.pipe, M.lensR, M.lensA, M.refl, M.badge, ...Object.values(fleet).flatMap(c => c.own || []), ...this.mirrors]) { m.envMap = tex; m.needsUpdate = true; } if (custom) reflect(custom.group); },
    /** Fizik durumunu (iki adım arası ara değerle) modele uygular. */
    sync(car, k, dt, t) {
      const p = car.prev, mix = n => lerp(p[n], car[n], k), yaw = p.yaw + wrapPi(car.yaw - p.yaw) * k;
      root.position.set(mix('x'), mix('y'), mix('z')); root.rotation.set(mix('gp'), yaw, mix('gr'));
      bump = damp(bump, car.rough, 12, dt); const n = (sin(t * 47) + sin(t * 71 + 1)) * bump;
      const stiff = 1 + car.rideHeight * 6, kp = car.mode.pitch * stiff, kr = car.mode.roll * stiff; ride = damp(ride, car.rideHeight, 6, dt);   // alçak araç daha az yatar
      body.rotation.set(clamp(mix('sf') * .0044 * kp, -.055, .055) + n * .0045, 0, clamp(mix('sr') * .0062 * kr, -.085, .085) + sin(t * 53 + 2) * bump * .006);     // kalkışta arka çöker, frende burun dalar
      body.position.y = ride + mix('heave') + n * .008 - clamp(car.speed * car.speed * 3e-6, 0, .018);
      const { inside, swheel, wheels } = active; wheels.forEach((w, i) => { const c = car.wheels[i]; w.spin.rotation.x = -c.spin; if (w.f > 0) w.pivot.rotation.y = car.steer; w.pivot.position.y = w.R + (c.surf ? abs(sin(t * 39 + i * 2)) * .012 * min(1, car.rough * 2) : 0); });
      swheel.rotation.z = car.steer * 3.6;
      const own = !custom || inside.visible; show(own);              // yüklenen modelin içi bilinmez: kokpit kamerası seçili aracın kokpitini gösterir
      if (custom) { custom.group.visible = !own; custom.wheels?.forEach((w, i) => { w.spin.rotation.x = -car.wheels[i].spin; if (i < 2) w.pivot.rotation.y = car.steer; }); }
      for (const p of active.pods) { p.rotation.x = damp(p.rotation.x, this.lights ? p.userData.open || .46 : 0, 7, dt); p.userData.inner.visible = p.rotation.x > .01; }                          // açılır farlar
      M.tail.emissiveIntensity = damp(M.tail.emissiveIntensity, car.braking ? 2.2 : this.lights ? .5 : .1, 30, dt); glow.intensity = damp(glow.intensity, car.braking ? 1.1 : 0, 30, dt);
      M.revL.emissiveIntensity = car.gear < 0 ? 3 : 0; M.head.emissiveIntensity = this.lights ? 3.2 : 0; M.led.emissiveIntensity = this.lights ? 3.4 : 1.1; beam.intensity = this.lights ? 70 : 0;
    } };
}
