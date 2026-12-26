/* Yağmur: kamerayı izleyen kutuda düşen çizgiler, yere çarpan damlalar ve lastiklerin kaldırdığı su spreyi. Hepsi yalnızca görseldir. */
import * as THREE from 'three';
import { sin, cos, min, max, exp, smooth, mod, rng } from './utils.js';
import { scene, ATMO, uTime, roofU, ROOF, nearestRoof } from './scene.js';
import { net } from './network.js';
import { visibleGround } from './terrain.js';
import { NEAR, lampU } from './streetlights.js';
import { DETAIL_LAYER } from './reflections.js';

const DROPS = 7500, BOX = new THREE.Vector3(34, 17, 34), SPLASH = 520, SPRAY = 900;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
/** Damlanın aldığı ışık: ortam, yakın lambalar (altlarındaki konide) ve farlar. */
const LIT = /* glsl */`uniform vec4 uAtmo[13], uLampP[${NEAR}], uBeam; uniform vec3 uLampC, uBeamD;
  vec3 lit(vec3 p){ vec3 c = uAtmo[1].rgb * .75 + uAtmo[2].rgb * .45; for (int i = 0; i < ${NEAR}; i++) { vec3 l = p - uLampP[i].xyz; float d = length(l); c += uLampC * uLampP[i].w * smoothstep(.15, .9, -l.y / d) * .021 / (d * d * .32 + 1.); }
    vec3 b = p - uBeam.xyz; float d = length(b); return c + vec3(1., .90, .74) * uBeam.w * smoothstep(.88, .99, dot(b / max(d, .01), uBeamD)) / (d * d * .05 + 1.) * smoothstep(.4, 2., d); }`;

const dry = (b, p) => { const c = cos(b.yaw), s = sin(b.yaw), x = p.x - b.x, z = p.z - b.z; return Math.abs(x * c - z * s) < b.hx && Math.abs(x * s + z * c) < b.hz; };
export function createRain() {
  const r = rng(404), shared = { uAtmo: { value: ATMO }, ...lampU, uBeam: { value: new THREE.Vector4() }, uBeamD: { value: new THREE.Vector3(0, 0, -1) } };
  /* --- Damla çizgileri --- */
  const drops = (() => { const g = quad(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: DROPS * 4 }, () => r())), 4)); g.instanceCount = DROPS;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uOff: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3(0, -1, 0) }, uCar: { value: new THREE.Vector4() }, uCarY: { value: new THREE.Vector2(1, 0) }, uBox: { value: new THREE.Vector3() }, ...roofU },
      vertexShader: `${ROOF} attribute vec4 aSeed; uniform vec3 uOff, uC, uRel; uniform vec4 uCar; uniform vec2 uCarY; uniform vec3 uBox; varying vec3 vC; varying vec2 vQ; varying float vA; ${LIT}
        void main(){ const vec3 B = vec3(${BOX.toArray().map(v => v.toFixed(1))}); float sp = .82 + aSeed.w * .36; vec3 p = mod(aSeed.xyz * B + uOff * vec3(1., sp, 1.) - uC, B) - .5 * B + uC, s = uRel * (.7 + aSeed.w * .6), v = cameraPosition - p; float d = length(v);
          vec3 side = normalize(cross(s, v)) * (.0016 + d * .00062); vec3 w = p + s * position.y + side * position.x; vec3 q = p - uCar.xyz; vec2 l = vec2(q.x * uCarY.x - q.z * uCarY.y, q.x * uCarY.y + q.z * uCarY.x);      // aracın içine yağmaz
          float in_ = step(abs(l.x), uBox.x) * step(abs(l.y - uBox.y), uBox.z) * step(q.y, 1.35); vec3 e = abs(p - uC) / (.5 * B);
          vA = aSeed.w < uAtmo[0].w * 1.02 ? (1. - in_) * (1. - underRoof(p)) * smoothstep(.5, 2.2, d) * smoothstep(1., .72, max(e.x, e.z)) * .34 / (1. + length(s) * .55) : 0.; vC = lit(p); vQ = position.xy;
          gl_Position = vA < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vQ; varying float vA; void main(){ gl_FragColor = vec4(vC * 1.35, vA * max(1. - vQ.x * vQ.x, 0.) * smoothstep(0., .25, vQ.y) * smoothstep(1., .7, vQ.y)); }' })); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; m.layers.set(DETAIL_LAYER); scene.add(m); return m; })();
  /* --- Yere çarpan damlalar: açılan küçük taç --- */
  const sPos = new Float32Array(SPLASH * 4), sLife = new Float32Array(SPLASH * 2).fill(-9), splash = (() => { const g = quad(); g.setAttribute('aP', new THREE.InstancedBufferAttribute(sPos, 4)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(sLife, 2)); g.instanceCount = SPLASH;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uTime }, vertexShader: `attribute vec4 aP; attribute vec2 aL; uniform float uTime; varying vec2 vQ; varying float vT; varying vec3 vC; ${LIT}
        void main(){ vT = (uTime - aL.x) / aL.y; vec3 v = cameraPosition - aP.xyz; vec3 side = normalize(vec3(v.z, 0., -v.x)); float s = aP.w * (1. + length(v) * .03); vQ = position.xy; vC = lit(aP.xyz + vec3(0., .1, 0.)); gl_Position = vT < 0. || vT > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(aP.xyz + side * position.x * s + vec3(0., position.y * s * .95, 0.), 1.); }`,
      fragmentShader: `varying vec2 vQ; varying float vT; varying vec3 vC; void main(){ float w = .25 + vT * .7, x = vQ.x / w, top = (.25 + 2.2 * vT * (1. - vT)) * (.55 + .45 * x * x), a = smoothstep(.16, .0, abs(vQ.y - top)) * (.55 + .45 * sin(x * 17.)) + smoothstep(.13, 0., vQ.y) * smoothstep(.35, .0, abs(abs(x) - .8)) * .8; a *= smoothstep(1.05, .85, abs(x)) * (1. - vT) * .42; if (a < .01) discard; gl_FragColor = vec4(vC * 1.5, a); }` })); m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.layers.set(DETAIL_LAYER); scene.add(m); return m; })();
  /* --- Lastik spreyi: hızla büyüyen, dağılan su buharı --- */
  const pos = new Float32Array(SPRAY * 3), dat = new Float32Array(SPRAY * 4), P = Array.from({ length: SPRAY }, () => ({ life: 0 })), uH = { value: 900 }, uTail = { value: new THREE.Vector4() }, spray = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, uH, uTail }, vertexShader: `attribute vec4 dat; uniform float uH; uniform vec4 uTail; varying float vA, vSeed, vFine; varying vec3 vC; ${LIT}
        void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); float d = length(p.xyz); vSeed = dat.z; vFine = dat.w; vA = dat.y * smoothstep(1.2, 4.5, d); vec3 t = position - uTail.xyz; vC = lit(position) * 1.12 + vec3(1., .035, .015) * uTail.w / (dot(t, t) + .5); gl_Position = projectionMatrix * p; gl_PointSize = min(dat.x * uH * projectionMatrix[1][1] * .5 / max(-p.z, .1), 460.); }`,
      fragmentShader: `varying float vA, vSeed, vFine; varying vec3 vC; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float drops(vec2 g){ vec2 i = floor(g); return smoothstep(.20, .04, length(fract(g) - .25 - .5 * vec2(h(i), h(i + 9.3)))) * step(.52, h(i + 31.7)) * 1.6; }
        void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2., a = smoothstep(1., .1, r); vec2 u = gl_PointCoord * 5. + vSeed * 37.; float cloud = n(u) * .6 + n(u * 2.3) * .4; a *= mix(smoothstep(.18, .80, cloud), drops(gl_PointCoord * 15. + vSeed * 91.), vFine); if (vA * a < .003) discard; gl_FragColor = vec4(vC * (1.12 - q.y * .3), vA * a); }` })); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; m.layers.set(DETAIL_LAYER); scene.add(m); return m; })();

  const vel = new THREE.Vector3(), last = new THREE.Vector3(), off = drops.material.uniforms.uOff.value, fwd = new THREE.Vector3(), q = {}, g = { x: 0, z: 0 }; let head = 0, soak = 0, sh = 0, sAcc = 0, eAcc = 0, first = true;
  return { uH, hint: null, beam: shared.uBeam.value, beamDir: shared.uBeamD.value, tail: uTail.value,
    /** rain: yağış, wet: zemindeki su (yağmur dinse de sprey sürer); live: oyun akıyor mu. */
    update(car, camera, dt, rain, wet, live) { soak = car.water > .01 ? 1 : max(0, soak - dt * .8); const ford = car.water > .01 ? 1 : 0; wet = max(wet, soak);                                  // sığ geçitte kuru havada da su sıçrar
      const on = rain > .01; drops.visible = splash.visible = on; spray.visible = wet > .05 && live; camera.getWorldDirection(fwd);
      const roof = on ? nearestRoof(camera.position) : null; if (on) { const u = drops.material.uniforms, gust = 1 + .35 * sin(uTime.value * .37) + .2 * sin(uTime.value * 1.13); vel.set(1.9 * gust, -10.5, -1.3 * gust); for (const n of ['x', 'y', 'z']) off[n] = mod(off[n] + vel[n] * dt, BOX[n] * (n === 'y' ? 1000 : 1));
        const cv = u.uRel.value; if (!first && dt > 0) { cv.copy(camera.position).sub(last).divideScalar(dt); if (cv.length() > 110) cv.set(0, 0, 0); } else cv.set(0, 0, 0); cv.multiplyScalar(-1).add(vel).multiplyScalar(.021); if (cv.length() > .95) cv.setLength(.95);                      // hızlandıkça çizgiler üstümüze yatar
        u.uC.value.copy(camera.position).addScaledVector(fwd, 11); u.uC.value.y = camera.position.y + 3.5; u.uCar.value.set(car.x, car.y, car.z, 0); u.uCarY.value.set(cos(car.yaw), sin(car.yaw)); const [half, nose, tail] = car.spec.box; u.uBox.value.set(half - .02, (tail - nose) / 2, (tail + nose) / 2 + .05);
        sAcc = min(sAcc + dt * SPLASH / .30 * rain, 60); while (sAcc >= 1) { sAcc--; const a = Math.atan2(-fwd.x, -fwd.z) + (r() - .5) * 1.7, d = 2.2 + r() ** 1.5 * 26; g.x = camera.position.x - sin(a) * d; g.z = camera.position.z - cos(a) * d; net.query(g.x, g.z, this.hint ?? car.hint, q); if (Math.abs(q.lat) > q.off + 6 || roof && dry(roof, g)) continue;
          const c = cos(car.yaw), s = sin(car.yaw), dx = g.x - car.x, dz = g.z - car.z; if (Math.abs(dx * c - dz * s) < half && Math.abs(dx * s + dz * c - (tail - nose) / 2) < (tail + nose) / 2) continue; sPos.set([g.x, visibleGround(g.x, g.z, q) + .004, g.z, .015 + r() * .026], sh * 4); sLife.set([uTime.value, .20 + r() * .16], sh * 2); sh = (sh + 1) % SPLASH; }
        splash.geometry.attributes.aP.needsUpdate = splash.geometry.attributes.aL.needsUpdate = true; }
      last.copy(camera.position); first = false;
      if (!spray.visible) return;
      eAcc += dt; const emit = eAcc > .016; if (emit) eAcc = 0; const speed = car.speed, k = soak === wet && !ford && rain < .01 ? 0 : max(smooth(5, 42, speed) * wet, ford * smooth(2, 16, speed));
      if (emit && k > .01) car.wheels.forEach((w, i) => { if (w.surf === 2) return; const rear = i > 1, n = (rear ? 4 : 2) + ford * 3; for (let m = 0; m < n; m++) { if (r() > k * 1.15 + .05) continue; const p = P[head], back = r() * .017, fine = r() < .30 ? 1 : 0, sx = car.vx / max(speed, 1), sz = car.vz / max(speed, 1), out = (i & 1 ? 1 : -1) * (.3 + r() * 1.0), lift = (.5 + r() * 2.0) * (.45 + k * .75) * (1 + ford * .8); head = (head + 1) % SPRAY;
          Object.assign(p, { x: w.px - car.vx * back - sx * .34 + (r() - .5) * .22, y: w.py + .10 + r() * .16, z: w.pz - car.vz * back - sz * .34 + (r() - .5) * .22, vx: car.vx * (.34 + r() * .22) - sz * out, vy: lift, vz: car.vz * (.34 + r() * .22) + sx * out, life: 1, rate: 1 / (fine ? .35 + r() * .3 : .8 + r() * .9 * k), s: fine ? .30 + r() * .3 : .30 + r() * .30, a: (fine ? .26 : .13) * (rear ? 1 : .5) * (.35 + .65 * k), grow: fine ? 1.2 : 1.7 + 1.6 * k, fine, seed: r() }); } });
      P.forEach((p, i) => { if (p.life > 0) { p.life -= dt * p.rate; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const e = exp(-1.9 * dt); p.vx *= e; p.vz *= e; p.vy = p.vy * exp(-1.2 * dt) - (p.fine ? 4.5 : .9) * dt; p.s += dt * p.grow; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; dat[i * 4] = p.s; dat[i * 4 + 1] = max(0, p.a * min(1, p.life * 1.7) * min(1, (1 - p.life) * 9)); dat[i * 4 + 2] = p.seed; dat[i * 4 + 3] = p.fine; } else dat[i * 4 + 1] = 0; });
      spray.geometry.attributes.position.needsUpdate = spray.geometry.attributes.dat.needsUpdate = true;
    },
    /** Işınlanma: eski yerdeki spreyi siler. */
    clear() { for (const p of P) p.life = 0; first = true; } };
}
