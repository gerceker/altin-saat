/* Belirme: uzaklık sınırındaki örnekli ayrıntı bir anda açılıp kapanmaz, her örnek kendi uzaklığına göre yerden büyüyerek gelir.
   Yalnız köşe gölgelendiricisinde hesaplanır (parça atılmaz). Gölge geçişine dokunmaz. */
import * as THREE from 'three';

/* aFade: bu uzaklıkta (m) örnek tamamen yoktur; özniteliği olmayan ağda 0 okunur ve hiçbir şey değişmez */
const SHRINK = `#include <begin_vertex>
#ifdef USE_INSTANCING
if (aFade > 0.) { vec3 io = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz; transformed *= 1. - smoothstep(aFade * .76, aFade, distance(io.xz, cameraPosition.xz)); }
#endif`;
for (const lib of [THREE.ShaderLib.standard, THREE.ShaderLib.physical])
  lib.vertexShader = '#ifdef USE_INSTANCING\nattribute float aFade;\n#endif\n' + lib.vertexShader.replace('#include <begin_vertex>', SHRINK);

const cache = new Map(), attrs = []; let scale = 1;
/** geo'nun köşelerini paylaşan, end metrede (kalite katsayısıyla çarpılır) kaybolan eşi. */
export function faded(geo, end) {
  const key = geo.uuid + ':' + end; let g = cache.get(key); if (g) return g;
  g = new THREE.BufferGeometry(); g.setIndex(geo.index); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); for (const q of geo.groups) g.addGroup(q.start, q.count, q.materialIndex);
  const a = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(end * scale), 1); g.setAttribute('aFade', a); attrs.push([a, end]); cache.set(key, g); return g;
}
/** Ayrıntı uzaklığı katsayısı değişince (kalite kademesi, yük basamağı) sınırlar da değişir. */
export function fadeScale(k) { if (k === scale) return; scale = k; for (const [a, end] of attrs) { a.array.fill(end * k); a.needsUpdate = true; } }
