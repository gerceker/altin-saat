/* Rakip araçların görünümü. Garajdaki modeller yükleme sırasında tek malzemeli, renkleri köşelerinde taşıyan ağlara pişirilir; bütün rakipler örnekleme ile
   birkaç çizim çağrısında çizilir. Üç ayrıntı düzeyi vardır: yakın, orta, uzak (tekerlekleri gövdeye katılmış). */
import * as THREE from 'three';
import { PI, sin, cos, abs, max, min, hypot, smooth, damp } from './utils.js';
import { scene, camera, keepDry, uTime, ATMO, HAZE } from './scene.js';
import { asTexture, pixelCanvas } from './textures.js';
import { DETAIL_LAYER } from './reflections.js';
import { LIVERIES } from './rivals.js';
import { view } from './chunks.js';

const MAX = 9, KIND = { body: 0, paint: 1, tail: 2, head: 3 }, POD = 4, HINGES = 2, NEAR = 17, MID = 75, FAR = 1500;

/** Ağları (nesne, dönüşüm) köşe başına malzemeli tek listeye açar. */
function gather(root, inv, skip, out, M, pods = null, podKind = POD) {
  root.updateWorldMatrix(true, true); root.traverse(o => { if (!o.isMesh || skip(o)) return; const m = o.material, tris = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    if (Array.isArray(m) || m.alphaMap || m.map && m.transparent && tris <= 2 || m.transparent && m.opacity < .5 && m.color.r > .2) return;                      // amblem, yazı ve renksiz mercekler uzaktan seçilmez
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, mat = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), c = m.map && m.transparent ? new THREE.Color(.02, .02, .022) : m.color.clone(); if (m.map && !m.transparent && c.r > .8) c.multiplyScalar(.34); const flat = m.userData.flat; if (flat) c.set(flat.color);
    let pod = 0; if (pods) for (let p = o; p; p = p.parent) if (pods.includes(p)) pod = podKind;
    out.push({ p: g.attributes.position, n: g.attributes.normal, mat, nm: new THREE.Matrix3().getNormalMatrix(mat), flip: mat.determinant() < 0, c, rough: flat?.rough ?? m.roughness ?? 1, metal: flat?.metal ?? m.metalness ?? 0, kind: (m.isPaint ? KIND.paint : m === M.tail || m.userData.lamp === 'tail' ? KIND.tail : m === M.head || m === M.led || m.userData.lamp === 'head' ? KIND.head : 0) + pod, dead: m.isMeshBasicMaterial }); }); return out;
}
/** Parçaları tek ağda birleştirir; cell > 0 ise aynı hücreye düşen köşeler toplanır, küçük üçgenler kaybolur. Konum hücreye göre ortaktır, bu yüzden yüzeyler arasında çatlak açılmaz. */
function weld(parts, cell) {
  const cells = new Map(), verts = new Map(), P = [], N = [], C = [], A = [], I = [], v = new THREE.Vector3(), n = new THREE.Vector3(), k = 1 / cell, tri = [0, 0, 0], cel = [0, 0, 0], sum = [], cnt = [], of = [];
  parts.forEach((q, id) => { const { p, n: nn, mat, nm, flip } = q; for (let t = 0; t < p.count; t += 3) { for (let e = 0; e < 3; e++) { const i = t + (flip ? [0, 2, 1][e] : e); v.fromBufferAttribute(p, i).applyMatrix4(mat); n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
        const key = (Math.round(v.x * k) + 4096) * 67108864 + (Math.round(v.y * k) + 4096) * 8192 + Math.round(v.z * k) + 4096; let c = cells.get(key); if (c === undefined) { cells.set(key, c = cnt.length); cnt.push(0); sum.push(0, 0, 0); } cnt[c]++; sum[c * 3] += v.x; sum[c * 3 + 1] += v.y; sum[c * 3 + 2] += v.z; cel[e] = c;
        const ax = abs(n.x), ay = abs(n.y), az = abs(n.z), face = ax > ay && ax > az ? n.x > 0 ? 0 : 1 : ay > az ? n.y > 0 ? 2 : 3 : n.z > 0 ? 4 : 5, vk = c * 1024 + id * 6 + face; let w = verts.get(vk); if (w === undefined) { verts.set(vk, w = of.length); of.push(c); N.push(0, 0, 0); C.push(q.c.r, q.c.g, q.c.b); A.push(q.rough, q.metal, q.kind, q.dead ? 0 : 1); } N[w * 3] += n.x; N[w * 3 + 1] += n.y; N[w * 3 + 2] += n.z; tri[e] = w; }
      if (cel[0] !== cel[1] && cel[1] !== cel[2] && cel[0] !== cel[2]) I.push(tri[0], tri[1], tri[2]); } });
  for (const c of of) P.push(sum[c * 3] / cnt[c], sum[c * 3 + 1] / cnt[c], sum[c * 3 + 2] / cnt[c]); for (let i = 0; i < N.length; i += 3) { const l = hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(N, x => Math.round(x * 127)), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(C, x => Math.round(min(x, 1) * 65535)), 3, true)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); return g;
}

/** Bütün rakip ağlarının tek malzemesi. aMat: pürüz, metal, tür (boya, stop, far; +4 ve +8 açılır far kapağı: hangi menteşe), ışık alır mı. */
function rivalMaterial(uPod, uHinge) {
  const m = keepDry(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }));
  m.onBeforeCompile = s => { s.uniforms.uPod = uPod; s.uniforms.uHinge = uHinge;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; attribute vec3 iLamp; varying vec4 vMat; varying vec3 vLamp, vP; uniform float uPod; uniform vec3 uHinge[${HINGES}];`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nfloat kind = mod(aMat.z + .1, 4.) - .1; vColor.rgb = color.rgb;\n#ifdef USE_INSTANCING_COLOR\n if (abs(kind - 1.) < .5) vColor.rgb = instanceColor.rgb;\n#endif\nvMat = vec4(aMat.xy, kind, aMat.w); if (abs(kind - 1.) < .5) vMat.xy = vec2(.29, iLamp.z); vLamp = iLamp; vP = position;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aMat.z > 3.5 && uPod > .001) { vec3 H = aMat.z > 7.5 ? uHinge[1] : uHinge[0]; float c = cos(uPod * H.x), n = sin(uPod * H.x); vec2 q = transformed.yz - H.yz; transformed.yz = H.yz + vec2(q.x * c - q.y * n, q.x * n + q.y * c); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vLamp, vP;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat isPaint = step(abs(vMat.z - 1.), .5); diffuseColor.rgb *= mix(1., mix(.60, 1., smoothstep(.13, .44, vP.y)), isPaint);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'if (vMat.z > 1.5) totalEmissiveRadiance += vMat.z < 2.5 ? vec3(.88, .012, .002) * vLamp.x : vec3(1., .90, .76) * vLamp.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = isPaint; if (vMat.w < .5) { material.specularColor = vec3(0.); material.specularF90 = 0.; }')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #ifdef USE_FOG
          reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(mix(2.4, .16, aLamp))); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(40., .35, aLamp)));        // gece dibindeki araba farlarımızda patlamaz
        #endif`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( USE_CLEARCOAT )
          { float lum = dot(clearcoatRadiance, vec3(.333)); clearcoatRadiance *= mix(1., mix(.30, 1.7, smoothstep(.12, 1., lum)), isPaint); radiance *= mix(1., .45, isPaint) * vMat.w; }
        #endif`); };
  m.customProgramCacheKey = () => 'rival'; return m;
}

export function createRivalView(carView) {
  const uPod = { value: 0 }, uHinge = { value: Array.from({ length: HINGES }, () => new THREE.Vector3()) }, mat = rivalMaterial(uPod, uHinge), M = { tail: carView.lamps.tail, head: carView.lamps.head, led: carView.lamps.led }, fleet = {}, hinged = [], all = [], uH = { value: 900 }; carView.mirrors.push(mat);
  const inst = (g, n, cast) => { const o = new THREE.InstancedMesh(g, mat, n); g.setAttribute('iLamp', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.layers.set(DETAIL_LAYER); o.visible = false; scene.add(o); all.push(o); return o; };
  for (const [id, c] of Object.entries(carView.fleet)) {
    const still = new Set(); for (const w of c.wheels) w.spin.traverse(o => still.add(o)); const base = c.group.parent; base.updateWorldMatrix(true, true); const inv = base.matrixWorld.clone().invert(), own = c.pods?.length ? hinged.push(id) : 0, body = gather(c.group, inv, () => false, [], M, c.pods, POD * own);
    for (const w of c.wheels) gather(w.pivot, inv, o => still.has(o), body, M);
    const w = c.wheels[1], spin = gather(w.spin, w.spin.updateWorldMatrix(true, false) || w.spin.matrixWorld.clone().invert(), () => false, [], M), rolled = c.wheels.reduce((l, x) => gather(x.spin, inv, () => false, l, M), body.slice());
    if (own) uHinge.value[own - 1].set(c.pods[0].userData.open || .46, c.pods[0].position.y, c.pods[0].position.z);
    fleet[id] = { wheels: c.wheels.map((x, k) => ({ x: x.pivot.position.x, y: x.R, z: x.pivot.position.z, sx: k & 1 ? 1 : -1, r: x.R / w.R, front: x.f > 0 })), tailAt: c.tailAt, headAt: c.headAt, body: [inst(weld(body, .005), MAX, true), inst(weld(body, .028), MAX, true), inst(weld(rolled, .085), MAX, false)], tyre: [inst(weld(spin, .006), MAX * 4, true), inst(weld(spin, .035), MAX * 4, false)] };
  }
  /* Temas gölgesi, yoldaki far ışığı */
  const flat = (w, d, tex, o) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, ...o }), MAX); m.frustumCulled = false; m.renderOrder = 1; m.layers.set(DETAIL_LAYER); m.visible = false; scene.add(m); return m; };
  const blob = asTexture(pixelCanvas(96, 96, (x, y) => { const u = abs(x / 47.5 - 1), v = abs(y / 47.5 - 1), d = (u ** 3 + v ** 3) ** (1 / 3), a = 255 * smooth(1, .45, d); return [a, a, a]; }), false), under = flat(2.5, 5.3, null, { color: 0, alphaMap: blob, opacity: .86, fog: false });
  const pool = flat(7, 21, asTexture(pixelCanvas(64, 128, (x, y) => { const u = (x / 31.5 - 1), v = 1 - y / 127, w = .22 + v * .75, a = 255 * smooth(1, 0, abs(u) / w) * smooth(0, .10, v) * smooth(1, .12, v) ** 1.6; return [a, a * .9, a * .74]; })), { blending: THREE.AdditiveBlending });
  /* Işık haleleri: araç başına iki stop, iki far */
  const hP = new Float32Array(MAX * 12), hC = new Float32Array(MAX * 12), hG = new THREE.BufferGeometry(); hG.setAttribute('position', new THREE.BufferAttribute(hP, 3)); hG.setAttribute('aC', new THREE.BufferAttribute(hC, 3));
  const halo = new THREE.Points(hG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH }, vertexShader: 'attribute vec3 aC; uniform float uH; varying vec3 vC; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - .12 / max(length(p.xyz), 1.); vC = aC; gl_Position = dot(aC, vec3(1.)) < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; gl_PointSize = clamp(.8 * uH * projectionMatrix[1][1] * .5 / max(-p.z, .1), 5., 300.); }',
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2., f = (exp(-r * r * 22.) * .8 + exp(-r * 5.) * .3) * smoothstep(1., .5, r); gl_FragColor = vec4(vC * f, 1.); }' })); halo.frustumCulled = false; halo.renderOrder = 6; halo.layers.set(DETAIL_LAYER); halo.visible = false; scene.add(halo);
  /* Islak yolda araçların arkasında kalkan su: parçacıklar gölgelendiricide hesaplanır, durum tutulmaz */
  const PUFF = 26, sP = new Float32Array(MAX * PUFF * 4), sV = new Float32Array(MAX * PUFF * 4), sG = new THREE.BufferGeometry(); sG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * PUFF * 3), 3)); sG.setAttribute('aP', new THREE.BufferAttribute(sP, 4)); sG.setAttribute('aV', new THREE.BufferAttribute(sV, 4));
  const spray = new THREE.Points(sG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH, uTime, uAtmo: { value: ATMO } }, vertexShader: `attribute vec4 aP, aV; uniform float uH, uTime; varying float vA, vS; varying vec3 vC; ${HAZE}
      void main(){ float t = fract(uTime * 1.15 + aP.w), side = (fract(aP.w * 7.31) - .5), sp = length(aV.xz); vec2 d = aV.xz / max(sp, .1); vec3 p = aP.xyz; p.xz -= d * (2.1 + sp * t * .52); p.xz += vec2(-d.y, d.x) * side * (1.7 + t * 2.4); p.y += .15 + t * (1.1 + sp * .022) * (.5 + fract(aP.w * 3.7));
        vec4 m = viewMatrix * vec4(p, 1.); vS = aP.w; vA = aV.w * smoothstep(0., .08, t) * (1. - t) * smoothstep(2., 7., -m.z); vC = (aCold * .75 + aWarm * .45) * 1.1; gl_Position = vA < .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * m; gl_PointSize = min((.7 + t * 2.6) * uH * projectionMatrix[1][1] * .5 / max(-m.z, .1), 380.); }`,
    fragmentShader: 'varying float vA, vS; varying vec3 vC; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main(){ float r = length(gl_PointCoord - .5) * 2., a = smoothstep(1., .1, r) * smoothstep(.18, .8, n(gl_PointCoord * 5. + vS * 37.) * .6 + n(gl_PointCoord * 11. + vS * 17.) * .4); if (a * vA < .003) discard; gl_FragColor = vec4(vC, a * vA); }' })); spray.frustumCulled = false; spray.renderOrder = 7; spray.layers.set(DETAIL_LAYER); spray.visible = false; scene.add(spray);

  const root = new THREE.Matrix4(), tilt = new THREE.Matrix4(), m = new THREE.Matrix4(), w4 = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(), col = LIVERIES.map(l => new THREE.Color(l[2])), v = new THREE.Vector3(), fwd = new THREE.Vector3(); let shown = false, pod = 0;
  const hide = () => { for (const o of [...all, under, pool, halo, spray]) o.visible = false; shown = false; };
  return { uH, hide, meshes: all,
    /** @param cars rakipler; lamps: ortam karanlığı 0–1; wet: yoldaki su */
    update(cars, dt, lamps, wet) {
      if (!cars.length) { if (shown) hide(); return; } shown = true; const on = lamps > .2 ? 1 : 0; pod = damp(pod, on, 7, dt); uPod.value = pod; camera.getWorldDirection(fwd); for (const o of all) o.count = 0; let n = 0, h = 0, s = 0; hC.fill(0); for (let i = 3; i < sV.length; i += 4) sV[i] = 0;
      for (const c of cars) {
        const F = fleet[c.spec.id], dx = c.x - camera.position.x, dy = c.y - camera.position.y, dz = c.z - camera.position.z, d = hypot(dx, dy, dz); c.near = d < 110; const behind = dx * fwd.x + dy * fwd.y + dz * fwd.z < -9, lod = d < NEAR * view.k ? 0 : d < MID * view.k ? 1 : 2; if (d > FAR || behind) continue;
        root.compose(p.set(c.x, c.y, c.z), qt.setFromEuler(e.set(c.gp, c.yaw, c.gr)), one); tilt.makeRotationFromEuler(e.set(c.dive * .0034, 0, c.lean * -.0036)); m.multiplyMatrices(root, tilt);
        const B = F.body[lod], k = B.count++; B.setMatrixAt(k, m); B.setColorAt(k, col[c.paint]); B.geometry.attributes.iLamp.setXYZ(k, (c.brake ? 2.6 + lamps * 2 : on * (.5 + lamps)) + .08, on * 3.2 + .12, LIVERIES[c.paint][3]);
        if (lod < 2) { const W = F.tyre[lod]; for (const w of F.wheels) { e.set(-c.spin, 0, 0, 'YXZ'); w4.makeRotationFromEuler(e); if (w.sx < 0) { w4.makeRotationX(c.spin); w4.premultiply(tilt.makeRotationY(PI)); } if (w.front) w4.premultiply(tilt.makeRotationY(c.steer)); w4.scale(sc.set(1, w.r, w.r)); w4.setPosition(w.x, w.y, w.z); W.setMatrixAt(W.count, w4.premultiply(root)); W.geometry.attributes.iLamp.setXYZ(W.count, 0, 0, 0); W.count++; } }
        if (d < 260) { under.setMatrixAt(n, root); p.set(0, .02, .07); under.instanceMatrix.array.set(w4.copy(root).multiply(tilt.makeTranslation(0, .02, .08)).elements, n * 16); pool.instanceMatrix.array.set(w4.copy(root).multiply(tilt.makeTranslation(0, .05, -12.6)).elements, n * 16); n++; }
        for (let i = 0; i < 4; i++) { const at = i < 2 ? F.tailAt[i] : F.headAt[i - 2], back = i < 2 ? 1 : -1; v.set(...at).applyMatrix4(m).toArray(hP, h * 3); const fx = -sin(c.yaw) * back, fz = -cos(c.yaw) * back, face = smooth(.02, .7, (dx * -fx + dz * -fz) / max(d, 1) * -1), q = i < 2 ? on * .5 * lamps + (c.brake ? .4 + lamps : 0) : on * 1.35 * lamps; hC[h * 3] = q * face; hC[h * 3 + 1] = q * face * (i < 2 ? .05 : .87); hC[h * 3 + 2] = q * face * (i < 2 ? .02 : .68); h++; }
        if (wet > .05 && d < 320) for (let i = 0; i < PUFF; i++, s++) { sP[s * 4] = c.x; sP[s * 4 + 1] = c.y; sP[s * 4 + 2] = c.z; sP[s * 4 + 3] = (i * .618034 + c.k * .137) % 1; sV[s * 4] = -sin(c.yaw) * c.v; sV[s * 4 + 1] = 0; sV[s * 4 + 2] = -cos(c.yaw) * c.v; sV[s * 4 + 3] = wet * smooth(7, 42, c.v) * .30; }
      }
      for (const o of all) { o.visible = o.count > 0; if (!o.visible) continue; o.instanceMatrix.needsUpdate = true; o.geometry.attributes.iLamp.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
      under.count = pool.count = n; under.visible = n > 0; pool.visible = n > 0 && lamps > .2; under.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true; pool.material.color.setScalar(.34 * smooth(.2, .9, lamps));
      halo.visible = h > 0; hG.attributes.position.needsUpdate = hG.attributes.aC.needsUpdate = true; spray.visible = s > 0; sG.attributes.aP.needsUpdate = sG.attributes.aV.needsUpdate = true;
    } };
}
