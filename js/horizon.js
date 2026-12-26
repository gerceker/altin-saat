/* Haritanın dışında kalan uzak arazi: aynı doğal arazi işlevinin seyrek örneklenmiş devamı. Oynanan alanın kenarında boşluk görünmez; dağlar ve kıyı ufka kadar sürer, pusla göğe karışır. */
import * as THREE from 'three';
import { hypot, smooth } from './utils.js';
import { scene } from './scene.js';
import { wild, forest } from './land.js';
import { groundColor, gridAt, heights, T_CELL, X0, X1, Z0 } from './terrain.js';

const OUT = 36, CANOPY = new THREE.Color('#39422c');
export function buildHorizon(mat) { const S = T_CELL * 14;                       // oynanan ızgaranın 14 hücresi: kenar köşeleri çakışır
  const c = new THREE.Color(), h = (x, z) => wild(x, z), nx = Math.round((X1 - X0) / S);
  /** Izgara yaması; edge: oynanan araziye değen kenarın köşeleri onun yüksekliğini alır. */
  const patch = (x0, z0, NX, NZ, edge) => { const W = NX + 1, H = NZ + 1, pos = [], uv = [], cl = [], idx = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * S, z = z0 + j * S, y = edge(i, j) ? gridAt(heights, x, z) : h(x, z), sl = hypot(h(x + 40, z) - h(x - 40, z), h(x, z + 40) - h(x, z - 40)) / 80, f = forest(x, z, y, sl, 999); pos.push(x, y, z); uv.push(x / 9, z / 9); groundColor(c, y, sl, x, z, 9, f, 999); c.lerp(CANOPY, f * smooth(3, 9, y) * .85); cl.push(c.r, c.g, c.b);
      if (i < NX && j < NZ) { const k = j * W + i; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); } }
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', pos, 3); f('uv', uv, 2); f('color', cl, 3); f('aGravel', new Float32Array(pos.length / 3), 1); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = 'ufuk'; m.matrixAutoUpdate = false; m.updateMatrixWorld(true); scene.add(m); };
  const nz = OUT + 24;
  patch(X0 - OUT * S, Z0 - OUT * S, OUT, nz, (i, j) => i === OUT && j >= OUT); patch(X1, Z0 - OUT * S, OUT, nz, (i, j) => i === 0 && j >= OUT); patch(X0, Z0 - OUT * S, nx, OUT, (i, j) => j === OUT);
  /* Kenar etekleri: ince ve seyrek ağ arasındaki yarıkları kapatır */
  const skirt = (pts) => { const pos = [], uv = [], cl = [], idx = []; pts.forEach(([x, z], k) => { const y = gridAt(heights, x, z); groundColor(c, y, .3, x, z, 9, .5, 999); for (const d of [0, 60]) { pos.push(x, y - d, z); uv.push(x / 9, z / 9); cl.push(c.r, c.g, c.b); } if (k) { const b = k * 2; idx.push(b - 2, b - 1, b, b, b - 1, b + 1, b - 2, b, b - 1, b, b + 1, b - 1); } });
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', pos, 3); f('uv', uv, 2); f('color', cl, 3); f('normal', pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3); f('aGravel', new Float32Array(pos.length / 3), 1); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); scene.add(m); };
  const run = (n, at) => Array.from({ length: n + 1 }, (_, k) => at(k * S / 2)); skirt(run(48, d => [X0, Z0 + d])); skirt(run(48, d => [X1 - .01, Z0 + d])); skirt(run(nx * 2, d => [Math.min(X0 + d, X1 - .01), Z0]));
}
