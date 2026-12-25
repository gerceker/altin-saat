/* Gökyüzü (güneş, ay, yıldız, bulut), ortam yansımaları (PMREM), yarım küre ışığı ve aracı izleyen güneş/ay gölgesi. */
import * as THREE from 'three';
import { renderer, scene, ATMO, uTime, HAZE } from './scene.js';

export function createEnvironment() {
  /* --- Gökyüzü --- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uEnv: { value: 0 }, uTime, uAtmo: { value: ATMO } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`varying vec3 vD; uniform float uEnv, uTime; ${HAZE}
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float s = 0., a = .5; for(int i = 0; i < 5; i++){ s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.), s = max(dot(d, aSun), 0.), clear = 1.;
        vec3 c = mix(hazeCol(d), aZen, 1. - exp(-h * 3.2));
        c += aHalo * (pow(s, 60.) * .35 + pow(s, 700.) * 2.0);
        if (aMoonK > .001) { float m = max(dot(d, aMoon), 0.); c += vec3(.55, .68, 1.) * aMoonK * (pow(m, 24.) * .010 + pow(m, 420.) * .06); }                       // ayın bulutsu halesi
        vec3 night = vec3(0.);
        if (aStars > .001 && uEnv < .5 && d.y > 0.) { vec3 q = d * 260., id = floor(q), r = h33(id + 400.); float l = length(fract(q) - .5 - (r - .5) * .5);
          if (r.x > .962) night = mix(vec3(1., .82, .66), vec3(.70, .82, 1.), r.y) * smoothstep(.17 + r.z * .12, .02, l) * (.08 + pow(r.z, 6.) * .75) * (.75 + .25 * sin(uTime * (1. + r.y * 3.) + r.z * 40.)) * aStars * smoothstep(.02, .30, d.y); }
        if (d.y > .015) {                                                             // uzayan ince bulutlar; yağmurda kapalı örtü
          vec2 p = d.xz / (d.y + .16); float n = fb(p * vec2(.75, 1.7) + vec2(uTime * .004, 3.)) * .75 + fb(p * 3.1) * .25;
          float k = smoothstep(.50 - aCover * .42, .78 - aCover * .30, n) * smoothstep(.015, .16, d.y);
          vec3 lit = mix(aCloudD, aCloudL, pow(s, 2.)); if (aCover > .001) { float b = fb(p * vec2(.42, .8) + vec2(uTime * .009, 9.)); lit = mix(lit, mix(aCloudD, aCloudL, smoothstep(.28, .72, b * .7 + n * .35)), aCover); }
          k *= mix(.66, .92, aCover); c = mix(c, lit, k); clear -= k;
        }
        c += night * max(clear, 0.);
        if (uEnv < .5) { c += aDisc * smoothstep(.99972, .99986, dot(d, aSun)) * smoothstep(-.012, .004, d.y);
          float m = smoothstep(.99988, .99992, dot(d, aMoon)); if (m * aMoonK > 0.) c += vec3(.86, .92, 1.) * m * aMoonK * (.45 + .75 * fb(d.xy * 95. + 3.)) * 1.5; }
        if (uEnv > .5) c = mix(c, aGround, smoothstep(.0, -.05, d.y));   // yansımalarda yer
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  /* --- Ortam ışığı ve yansımalar: gökyüzü küpünden PMREM. Hedef doku hep aynıdır, malzemeler yeniden kurulmaz --- */
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), skyMat));
  const cubeTarget = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(.1, 100, cubeTarget), pmrem = new THREE.PMREMGenerator(renderer); let env = null;
  function refresh() { const u = skyMat.uniforms.uEnv, prev = u.value; u.value = 1; cube.update(renderer, envScene); u.value = prev; env = pmrem.fromCubemap(cubeTarget.texture, env); scene.environment = env.texture; }

  /* --- Güneş ya da ay: gölge kutusu aracı izler --- */
  const SHADOW_R = 80;
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  Object.assign(sun.shadow.camera, { left: -SHADOW_R, right: SHADOW_R, top: SHADOW_R, bottom: -SHADOW_R, near: 1, far: 500 });
  scene.add(sun, sun.target, hemi);
  const dir = new THREE.Vector3(0, 1, 0), r = new THREE.Vector3(1, 0, 0), u = new THREE.Vector3(0, 0, 1);
  function placeSun(p) {                                                    // teksele yapıştır: gölge kenarları titremez
    const t = 2 * SHADOW_R / sun.shadow.mapSize.x, a = p.dot(r), b = p.dot(u);
    sun.target.position.copy(p).addScaledVector(r, Math.round(a / t) * t - a).addScaledVector(u, Math.round(b / t) * t - b);
    sun.position.copy(sun.target.position).addScaledVector(dir, 250);
  }
  /** Atmosfer değerlerini ışıklara, sise ve pozlamaya uygular. */
  function apply(o) {
    dir.fromArray(o.lit); r.set(0, 1, 0).cross(dir).normalize(); u.copy(dir).cross(r);
    sun.color.setRGB(...o.lightColor); sun.intensity = o.lightI; hemi.color.setRGB(...o.cold); hemi.groundColor.setRGB(...o.gnd); hemi.intensity = 1.6 * o.hemi;
    scene.fog.density = o.fog; scene.environmentIntensity = o.env; renderer.toneMappingExposure = o.exp;
  }
  return { sky, sun, placeSun, apply, refresh };
}
