/* Bir yolu (ya da dereyi) boyunca izleyen şerit ağı üreticisi: asfalt, banket, bordür, bariyer, köprü tabliyesi, dere yatağı ve su. */
import * as THREE from 'three';
const { min } = Math;

/** vert(i, j) → [lat, up, u, vMetre, (renk), ...ek değerler]; mask(i) yanlışsa o dilim atlanır.
    vMetre: sayı = doku satırı, undefined = yol boyunca vTile metrede bir, 'xz' = dünya konumu.
    @param extra [[ad, bileşen sayısı], …]: gölgelendiriciye giden ek köşe verileri; from / to: örnek aralığı */
export function ribbon(T, cols, vert, { mask = null, vTile = 24, color = false, extra = [], from = 0, to = T.closed ? T.N : T.N - 1, stride = 1 } = {}) {
  const rows = Math.ceil((to - from) / stride) + 1, n = rows * cols, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), cl = color ? new Float32Array(n * 3) : null, ex = extra.map(([, s]) => new Float32Array(n * s)), idx = [], p = {};
  const step = T.closed ? Math.round(T.length / vTile) / T.N : T.ds / vTile;
  for (let r = 0, k = 0; r < rows; r++) for (let j = 0; j < cols; j++, k++) {
    const at = min(from + r * stride, to), i = T.at(at), a = vert(i, j, at); T.world(i, a[0], a[1], p); pos.set([p.x, p.y, p.z], k * 3);
    if (a[3] === 'xz') uv.set([p.x / 9, p.z / 9], k * 2); else uv.set([a[2], a[3] === undefined ? at * step : a[3]], k * 2);
    if (cl) cl.set(a[4], k * 3); extra.forEach(([, s], e) => s === 1 ? ex[e][k] = a[5 + e] : ex[e].set(a[5 + e], k * s));
    if (r < rows - 1 && j < cols - 1 && (!mask || mask(i))) idx.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (cl) g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); extra.forEach(([name, s], e) => g.setAttribute(name, new THREE.BufferAttribute(ex[e], s))); g.setIndex(idx); g.computeVertexNormals(); return g;
}
