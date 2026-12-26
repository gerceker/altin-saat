/* Araç ışıklarının gece ve yağmur davranışı: far ve stop gücü, haleler, yağmurdaki far hüzmesi, ıslak yoldaki parlamalar.
   Arabanın geometrisine dokunmaz; carBuilder'ın lambalarını okuyup güçlerini ayarlar. */
import * as THREE from 'three';
import { damp, lerp } from './utils.js';
import { carU } from './wetroad.js';
import { DETAIL_LAYER } from './reflections.js';

/** Açık konumdaki far lambalarının gövdeye göre yerleri (modelden ölçülür). */
function headPositions({ pods, head, group: body }) {
  return pods.map(p => { const turn = p.rotation.x, box = new THREE.Box3(), c = new THREE.Vector3(); p.rotation.x = p.userData.open || .46; body.parent.parent.updateMatrixWorld(true); p.traverse(o => { if (o.isMesh && o.material === head) box.union(new THREE.Box3().setFromObject(o)); });
    box.getCenter(c); c.z = box.min.z; body.parent.worldToLocal(c); p.rotation.x = turn; return [c.x, c.y, c.z - .02]; });
}

export function createCarLights(carView) {
  const { beam, glow, tail, head } = carView.lamps, first = carView.fleet.f40; for (const c of Object.values(carView.fleet)) c.headAt ||= headPositions({ ...c, head }); const uH = { value: 900 };
  /* Haleler */
  const g = new THREE.BufferGeometry(), aK = new THREE.Float32BufferAttribute(new Float32Array(4), 1); g.setAttribute('position', new THREE.Float32BufferAttribute([...first.tailAt, ...first.headAt].flat(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, .05, .02, 1, .05, .02, 1, .86, .66, 1, .86, .66], 3)); g.setAttribute('aK', aK); g.setAttribute('aDir', new THREE.Float32BufferAttribute([1, 1, -1, -1], 1));
  const halo = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH, uRain: { value: 0 } },
    vertexShader: 'attribute vec3 color; attribute float aK, aDir; uniform float uH, uRain; varying vec3 vC; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); float f = dot(normalize(-p.xyz), normalize((modelViewMatrix * vec4(0., 0., aDir, 0.)).xyz)); p.xyz *= 1. - .10 / max(length(p.xyz), 1.); vC = color * aK * smoothstep(.05, .75, f); gl_Position = projectionMatrix * p; gl_PointSize = min((.62 + uRain * .55) * uH * projectionMatrix[1][1] * .5 / max(-p.z, .1), 420.); }',
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2., f = (exp(-r * r * 22.) * .8 + exp(-r * 5.) * .30) * smoothstep(1., .5, r); if (dot(vC, vec3(1.)) * f < .002) discard; gl_FragColor = vec4(vC * f, 1.); }' })); halo.frustumCulled = false; halo.renderOrder = 6; halo.layers.set(DETAIL_LAYER); carView.body.add(halo);
  /* Far hüzmeleri: yağmurda ve puslu gecede görünen yumuşak koniler */
  const cone = new THREE.CylinderGeometry(.10, 2.3, 15, 28, 1, true).rotateX(Math.PI / 2 ).translate(0, 0, -7.5), shaft = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying float vL, vE; void main(){ vL = -position.z / 15.; vec4 p = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); vE = abs(dot(n, normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uK; varying float vL, vE; void main(){ gl_FragColor = vec4(vec3(1., .90, .74) * uK * pow(max(vE, 0.), 2.2) * pow(max(1. - vL, 0.), 2.) * smoothstep(0., .03, vL), 1.); }' });
  const shafts = first.headAt.map(([x, y, z]) => { const o = new THREE.Mesh(cone, shaft); o.position.set(x, y, z); o.rotation.x = -.045; o.renderOrder = 6; o.frustumCulled = false; o.layers.set(DETAIL_LAYER); carView.body.add(o); return o; });

  const v = new THREE.Vector3(), d = new THREE.Vector3(); let on = 0, stop = 0; carU.uCarC.value.set([1, .035, .015, 1, .035, .015, 1, .88, .70, 1, .88, .70]);
  return { uH,
    /** Işık noktalarını seçili araca taşır. beam: burnun önünden çıkar ki güçlü ışık tamponu yakmasın. */
    setCar({ spec, tailAt, headAt }) { beam.position.z = spec.beam; g.attributes.position.array.set([...tailAt, ...headAt].flat()); g.attributes.position.needsUpdate = true; shafts.forEach((s, i) => s.position.set(...headAt[i])); },
    /** carView.sync'ten sonra çağrılır. dark, rain: 0–1. */
    update(car, dt, dark, rain, wet, rainFx, showCar) {
      on = damp(on, carView.lights ? 1 : 0, 9, dt); stop = damp(stop, car.braking ? 1 : 0, 26, dt); const need = Math.max(dark, rain * .5), { group: body, tailAt, headAt } = carView.active, own = body.visible && showCar ? 1 : 0;
      tail.emissiveIntensity = lerp(.1, lerp(.5, 1.5, need), on) + stop * lerp(2.1, 4.6, need); glow.intensity = (on * .32 * need + stop * lerp(1.1, 3.2, need)); glow.distance = 9 + 5 * need;
      beam.intensity = on * lerp(70, 760, need); beam.distance = lerp(80, 110, need); beam.angle = lerp(.46, .54, need);
      aK.array.set([0, 1, 2, 3].map(k => own * (k < 2 ? on * .55 * need + stop * lerp(.35, 1.5, need) : on * lerp(.25, 1.5, need)))); aK.needsUpdate = true; halo.material.uniforms.uRain.value = rain; halo.visible = on + stop > .01;
      shaft.uniforms.uK.value = on * need * (.007 + .038 * rain); for (const s of shafts) s.visible = showCar && shaft.uniforms.uK.value > .002;
      carView.body.updateWorldMatrix(true, false); const P = carU.uCarP.value; [...tailAt, ...headAt].forEach((p, k) => { v.set(...p).applyMatrix4(carView.body.matrixWorld).toArray(P, k * 4); P[k * 4 + 3] = k < 2 ? on * 1.6 * need + stop * lerp(5, 11, need) : on * 9 * need; });
      rainFx.tail.set((P[0] + P[4]) / 2, P[1], (P[2] + P[6]) / 2, (on * .08 + stop * .42) * need); d.set(0, -.05, -1).transformDirection(carView.body.matrixWorld); carU.uCarF.value.copy(d); rainFx.beamDir.copy(d); rainFx.beam.set((P[8] + P[12]) / 2, P[9], (P[10] + P[14]) / 2, on * need * .85);
    } };
}
