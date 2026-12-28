/* Lastik izleri, duman ve toz. */
import * as THREE from 'three';
import { min, max, hypot, exp, smooth } from './utils.js';
import { scene, ATMO, reactive } from './scene.js';

/** Lastik izleri: halka tamponda dörtgenler; en eskisi üzerine yazılır. */
export function createSkids() {
  const MAX = 3600, pos = new Float32Array(MAX * 12), clr = new Float32Array(MAX * 16), idx = new Uint32Array(MAX * 6);
  for (let q = 0; q < MAX; q++) idx.set([0, 1, 2, 1, 3, 2].map(k => q * 4 + k), q * 6);
  const g = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(pos, 3), aC = new THREE.BufferAttribute(clr, 4); aP.setUsage(THREE.DynamicDrawUsage); aC.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aP); g.setAttribute('color', aC); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.frustumCulled = false; scene.add(m); reactive.unlit.push([m.material, m.material.color.clone()]); reactive.decals.push(m.material);
  const last = [null, null, null, null]; let head = 0;
  return { update(car) {
    let dirty = false;
    car.wheels.forEach((w, i) => {
      const a = w.surf === 2 ? smooth(1.5, 7, w.slide) * .5 : w.surf === 3 ? smooth(1, 6, w.slide) * .6 : smooth(1.5, 9, w.slide) * .72; if (a < .04) { last[i] = null; return; }
      const L = last[i]; if (!L) { last[i] = { x: w.px, y: w.py, z: w.pz, e: null, a: 0 }; return; }
      const dx = w.px - L.x, dz = w.pz - L.z, d = hypot(dx, dz); if (d < .22) return; if (d > 5) { last[i] = null; return; }
      const nx = -dz / d * .115, nz = dx / d * .115, e = [w.px - nx, w.py + .018, w.pz - nz, w.px + nx, w.py + .018, w.pz + nz], s = L.e || [L.x - nx, L.y + .018, L.z - nz, L.x + nx, L.y + .018, L.z + nz], c = w.surf === 2 ? [.11, .075, .04] : w.surf === 3 ? [.055, .035, .018] : [.012, .012, .013];
      pos.set(s, head * 12); pos.set(e, head * 12 + 6); clr.set([...c, L.a, ...c, L.a, ...c, a, ...c, a], head * 16); head = (head + 1) % MAX; last[i] = { x: w.px, y: w.py, z: w.pz, e, a }; dirty = true; });
    if (dirty) aP.needsUpdate = aC.needsUpdate = true;
  }, cut() { last.fill(null); } };
}
/** Duman ve toz parçacıkları. */
export function createSmoke() {
  const MAX = 520, pos = new Float32Array(MAX * 3), dat = new Float32Array(MAX * 2), clr = new Float32Array(MAX * 3), P = Array.from({ length: MAX }, () => ({ life: 0 })); let head = 0, acc = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 2)); g.setAttribute('clr', new THREE.BufferAttribute(clr, 3));
  const uH = { value: 900 }, m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH, uAtmo: { value: ATMO } },
    vertexShader: `attribute vec2 dat; attribute vec3 clr; varying float vA; varying vec3 vC; uniform float uH; void main(){ vA = dat.y; vC = clr; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(dat.x * uH * projectionMatrix[1][1] * .5 / max(-p.z, .1), 420.); }`,
    fragmentShader: `uniform vec4 uAtmo[13]; varying float vA; varying vec3 vC; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float a = smoothstep(1., .0, r); a *= a; if (vA * a < .003) discard; gl_FragColor = vec4(vC * uAtmo[3].w * (1. - q.y * .5), vA * a); }` })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  return { uH, set visible(v) { m.visible = v; }, update(car, dt) {
    acc += dt; const emit = acc > .016, dry = 1 - .88 * ATMO[7]; if (emit) acc = 0;                                                  // ıslak zeminde toz kalkmaz, lastik az duman çıkarır
    if (emit) car.wheels.forEach((w, i) => { const grass = w.surf === 2, dirt = w.surf === 3, k = grass ? smooth(6, 25, car.speed) * .7 : dirt ? max(smooth(5, 22, car.speed) * .45, smooth(1, 7, w.slide)) : smooth(3.5, 12, w.slide) * (i > 1 ? 1 : .5); for (let n = 0; n < 3; n++) { if (Math.random() > k * dry) continue;
      const p = P[head], back = Math.random() * .017; head = (head + 1) % MAX; Object.assign(p, { x: w.px - car.vx * back + (Math.random() - .5) * .3, y: w.py + .15, z: w.pz - car.vz * back + (Math.random() - .5) * .3, vx: car.vx * .22 + Math.random() - .5, vy: .5 + Math.random() * .7, vz: car.vz * .22 + Math.random() - .5, life: 1, rate: 1 / (grass || dirt ? .9 : 1.5 + Math.random()), s: .55 + Math.random() * .4, a: grass ? .12 : dirt ? .05 + .09 * k : .065 * k + .015, c: grass ? [.40, .34, .26] : dirt ? [.42, .31, .20] : [.60, .58, .55] }); } });
    P.forEach((p, i) => { if (p.life > 0) { p.life -= dt * p.rate; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = exp(-1.6 * dt); p.vx *= q; p.vz *= q; p.vy *= q; p.s += dt * 1.9; pos.set([p.x, p.y, p.z], i * 3); dat.set([p.s, max(0, p.a * min(1, p.life * 1.6))], i * 2); clr.set(p.c, i * 3); } else dat[i * 2 + 1] = 0; });
    for (const n of ['position', 'dat', 'clr']) g.attributes[n].needsUpdate = true; } };
}
