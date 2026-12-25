/* Haritada işaretlenen hedefin dünyadaki görünüşü: yerde halka ve yukarı doğru solan ışık sütunu. */
import * as THREE from 'three';
import { scene } from './scene.js';
import { DETAIL_LAYER } from './reflections.js';

export function createBeacon() {
  const g = new THREE.Group(), t = { value: 0 }, make = (geo, frag) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float t; varying vec2 u; void main(){ ${frag} }` })); m.layers.set(DETAIL_LAYER); m.renderOrder = 9; g.add(m); return m; };
  const beam = make(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, .5, 0), 'float a = pow(max(1. - u.y, 0.), 1.6) * .34; gl_FragColor = vec4(vec3(1.6, .42, .20) * a, a);');
  make(new THREE.RingGeometry(3.2, 4.6, 48).rotateX(-Math.PI / 2).translate(0, .12, 0), 'float k = .55 + .45 * sin(t * 3.2); gl_FragColor = vec4(vec3(2., .55, .26) * k * .6, k);');
  g.visible = false; scene.add(g);
  return {
    at(p) { g.visible = !!p; if (p) g.position.set(p.x, p.y, p.z); },
    /** Uzaktan da seçilsin diye sütun mesafeyle kalınlaşır. */
    update(clock, camera) { if (!g.visible) return; t.value = clock; const d = camera.position.distanceTo(g.position), r = Math.min(.5 + d * .004, 5); beam.scale.set(r, 60 + d * .12, r); } };
}
