/* Gövde yansımaları: aracın bulunduğu yerden çevre küpü çekilir ve PMREM'e dönüştürülür.
   Her karede tek yüz çizilir; altı yüz tamamlanınca yansıma yenilenir. Böylece boyada gerçek tepeler, ağaçlar ve ufuk okunur. */
import * as THREE from 'three';
import { renderer, scene } from './scene.js';
import { hideSmall, showSmall } from './chunks.js';

/** Bu katmandaki küçük nesneler (ot, levha, tel) yansımada çizilmez. */
export const DETAIL_LAYER = 1;

export function createReflections(sky, carView) {
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(.4, 7000, target), pmrem = new THREE.PMREMGenerator(renderer);
  cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem();
  let output = null, face = 0, wait = 0; const skyPos = new THREE.Vector3(), masks = [];
  /** Araç kendi yansımasında görünmez ama farları sahnede kalır: ışık sayısı değişseydi her malzeme ikinci kez derlenirdi. */
  const hideCar = () => { masks.length = 0; carView.root.traverse(o => { if (!o.isLight) { masks.push(o, o.layers.mask); o.layers.mask = 0; } }); }, showCar = () => { for (let i = 0; i < masks.length; i += 2) masks[i].layers.mask = masks[i + 1]; };

  function renderFace(i) {
    const auto = renderer.shadowMap.autoUpdate, env = sky.material.uniforms.uEnv, prev = renderer.getRenderTarget();
    scene.matrixWorldAutoUpdate = false; renderer.shadowMap.autoUpdate = false; hideCar(); hideSmall(cube.position, .03, 260); env.value = 1; skyPos.copy(sky.position); sky.position.copy(cube.position); sky.updateMatrixWorld();   // güneş diski yansımaya girmez: parlamayı yön ışığı verir
    renderer.setRenderTarget(target, i); renderer.render(scene, cube.children[i]); renderer.setRenderTarget(prev);
    scene.matrixWorldAutoUpdate = true; renderer.shadowMap.autoUpdate = auto; showSmall(); showCar(); env.value = 0; sky.position.copy(skyPos); sky.updateMatrixWorld();
  }
  function place() { cube.position.copy(carView.root.position); cube.position.y += .85; cube.updateMatrixWorld(true); }
  function filter() { output = pmrem.fromCubemap(target.texture, output); }

  return {
    interval: 1,                                          // kaç karede bir yüz çizileceği; 0 = donuk
    capture() { place(); for (let i = 0; i < 6; i++) renderFace(i); filter(); carView.setEnvironment(output.texture); },
    update() {
      if (!this.interval || ++wait < this.interval) return; wait = 0;
      if (face === 0) place(); renderFace(face); face = (face + 1) % 6; if (face === 0) filter();
    },
  };
}
