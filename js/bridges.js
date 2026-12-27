/* Köprüler ve seyir cepleri: beton tabliye, korkuluk, ayak ve kenar duvarları; taş duvarlı terasta bank, dürbün ve bilgi panosu. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, sin, cos, abs, max, min, rng } from './utils.js';
import { crossings, viewpoints, riverAt } from './network.js';
import { obstacle } from './obstacles.js';
import { addMesh, scene } from './scene.js';
import { ribbon } from './ribbon.js';
import { gridAt, heights } from './terrain.js';
import { asTexture, grain, makeCanvas, weather } from './textures.js';
import { solid as block } from './solids.js';
import { DETAIL_LAYER } from './reflections.js';

const plain = g => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o; };

/** Koyu ayaksız geçen beton kemer: iki kaburga, çapraz kirişler ve tabliyeyi taşıyan dikmeler. put(geometri, örnek): geometri o örneğin yerel ekseninde, yüksekliği mutlaktır. */
function arch(c, T, H, put) {
  const mid = c.mid, half = (c.i1 - c.i0) / 2 * T.ds - 10, top = T.py[mid] - H - 1.5, foot = 2, X = T.hw * .66, y = u => top - (top - foot) * u * u, n = 44, S = u => T.at(mid + Math.round(u * half / T.ds));
  for (let k = 0; k < n; k++) { const a = -1 + 2 * k / n, b = -1 + 2 * (k + 1) / n, m = (a + b) / 2, i = S(m), dz = (b - a) * half, dy = y(b) - y(a), h = 1.7 + 1.5 * m * m; for (const x of [-X, X]) put(new THREE.BoxGeometry(1.7, h, Math.hypot(dz, dy) + .25).rotateX(Math.atan2(dy, dz)).translate(x, (y(a) + y(b)) / 2, 0), i); if (k % 4 === 2) put(new THREE.BoxGeometry(X * 2, 1.1, .8).translate(0, y(m), 0), i); }
  const posts = Math.round(half * 2 / 13.5); for (let k = 0; k <= posts; k++) { const u = -1 + 2 * k / posts, i = S(u), t = T.py[i] - H, h = t - y(u) + .6; if (h < 2.2) continue; for (const x of [-X, X]) put(new THREE.BoxGeometry(1.0, h, .9).translate(x, t - h / 2, 0), i); put(new THREE.BoxGeometry(T.hw * 2 + 1, .9, 1.2).translate(0, t - .4, 0), i); if (h > 16) put(new THREE.BoxGeometry(X * 2, .7, .7).translate(0, t - h * .5, 0), i); }
  for (const u of [-1, 1]) put(new THREE.BoxGeometry(X * 2 + 5, 9, 8).translate(0, foot - 2, 0), S(u));
}
export function buildBridges({ masonry }) {
  const concrete = weather(new THREE.MeshStandardMaterial({ color: 0x8d887d, roughness: .93, flatShading: true }), { amp: .36, freq: .28 }), steel = weather(new THREE.MeshStandardMaterial({ color: 0x7e8588, metalness: .7, roughness: .5 }), { amp: .3, freq: .6 });
  const m = new THREE.Matrix4(), e = new THREE.Euler(), qn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), at = (p, yaw) => m.compose(new THREE.Vector3(p.x, p.y, p.z), qn.setFromEuler(e.set(0, yaw, 0)), one);
  for (const c of crossings) { if (c.type !== 1) continue; const T = c.road, range = { from: c.i0 - 1, to: c.i1 + 1 }, off = (i, sd) => (sd > 0 ? T.offR : T.offL)[i], tall = c.gap > 8, H = tall ? 1.5 : 1.0, solid = [];
    /* Tabliye ile korkuluk tek kapalı kesit: sol dış yüz → sol korkuluk → üst yüzey → sağ korkuluk → alt yüz */
    const P = [[-1, .44, -H], [-1, .44, .78], [-1, .22, .78], [-1, .17, .42], [-1, .02, .16], [-1, 0, -.025], [1, 0, -.025], [1, .02, .16], [1, .17, .42], [1, .22, .78], [1, .44, .78], [1, .44, -H], [1, -.9, -H - .25], [-1, -.9, -H - .25], [-1, .44, -H]];
    const deck = addMesh(ribbon(T, P.length, (i, j) => [P[j][0] * (off(i, P[j][0]) + P[j][1]), P[j][2], 0], range).toNonIndexed(), concrete, true); deck.geometry.computeVertexNormals();
    /* Çelik küpeşte: iki boru ve dikmeler */
    for (const sd of [-1, 1]) for (const [up, r] of [[1.12, .045], [.94, .028]]) addMesh(ribbon(T, 5, (i, j) => { const a = j / 4 * 2 * PI; return [sd * (off(i, sd) + .33) + sin(a) * r, up + cos(a) * r, 0]; }, range), steel, true);
    for (let i = c.i0; i <= c.i1; i++) for (const sd of [-1, 1]) { const p = T.world(i, sd * (off(i, sd) + .33), .95, {}); solid.push([new THREE.BoxGeometry(.05, .40, .05).applyMatrix4(at(p, T.yaw[i])), steel]); }
    /* Orta ayaklar: su yatağının dışına gelecek biçimde; ayak dibinde geniş temel */
    if (c.sea) arch(c, T, H, (geo, i) => { const q = T.world(i, 0, 0, {}); solid.push([geo.applyMatrix4(at({ x: q.x, y: 0, z: q.z }, T.yaw[i])), concrete]); });
    const n = c.sea ? 1 : c.over ? 2 : max(1, Math.round((c.i1 - c.i0) * T.ds / (tall ? 24 : 15))); for (let k = 1; k < n; k++) { const i = Math.round(c.i0 + (c.i1 - c.i0) * k / n), y = T.py[i] - H - .25, p = T.world(i, 0, 0, {}), g = min(gridAt(heights, p.x, p.z), riverAt(p.x, p.z).y) - 1.5, h = y - g, W = T.hw * 2; if (h < 1.2) continue; if (c.over) { const q = c.over.query(p.x, p.z, -1, {}), l = abs(q.lat); if (l > 1 && l < c.over.hw + 2.2) continue; if (l <= 1) obstacle(p.x, p.z, .75, 4.6, c.over.yaw[q.i], q.y, 5.5); }
      const put = (geo, x, yy) => solid.push([geo.translate(x, yy, 0).applyMatrix4(at({ x: p.x, y: 0, z: p.z }, T.yaw[i])), concrete]);
      put(new THREE.BoxGeometry(W, .8, 1.5), 0, y - .35); for (const x of tall ? [-W * .27, W * .27] : [-W * .32, 0, W * .32]) { block(p.x + cos(T.yaw[i]) * x, p.z - sin(T.yaw[i]) * x, tall ? 1.1 : .5); put(new THREE.CylinderGeometry(tall ? .72 : .42, tall ? .92 : .42, h, 18), x, g + h / 2); put(new THREE.CylinderGeometry(tall ? 1.7 : .8, tall ? 2.0 : 1.0, 1.6, 18), x, g + 1.6); } if (tall && h > 9) put(new THREE.BoxGeometry(W * .54, .7, .9), 0, y - h * .45); }
    /* Kenar ayakları: dolgunun bittiği yerde tabliyeyi taşıyan duvar */
    for (const i of [c.i0, c.i1]) { const y = T.py[i], w = off(i, 1) + off(i, -1) + .9, p = T.world(i, (off(i, 1) - off(i, -1)) / 2, 0, {}), d = 3.6 + min(c.gap * .25, 4); solid.push([new THREE.BoxGeometry(w, d, 1.6).translate(0, y - .55 - d / 2, 0).applyMatrix4(at({ x: p.x, y: 0, z: p.z }, T.yaw[i])), concrete]);
      for (const sd of [-1, 1]) { const q = T.world(i, sd * (off(i, sd) + .24), 0, {}); solid.push([new THREE.BoxGeometry(.62, 1.35, 1.1).translate(0, .42, 0).applyMatrix4(at(q, T.yaw[i])), concrete]); } }
    for (const mat of [concrete, steel]) { const l = solid.filter(s => s[1] === mat).map(s => plain(s[0])); if (l.length) { const o = addMesh(mergeGeometries(l), mat, true); o.geometry.computeVertexNormals(); } } }

  /* --- Seyir cepleri --- */
  const r = rng(71), wall = new THREE.MeshStandardMaterial({ map: masonry?.map || null, normalMap: masonry?.normal || null, color: masonry ? 0xffffff : 0x9a9080, roughness: .95 }), cap = weather(new THREE.MeshStandardMaterial({ color: 0xa39b8a, roughness: .9 }), { amp: .3 }), wood = weather(new THREE.MeshStandardMaterial({ color: 0x6d5139, roughness: .85 }), { amp: .4, freq: 1.4 });
  for (const v of viewpoints) { const T = v.road, sd = v.side, off = sd > 0 ? T.offR : T.offL, pad = sd > 0 ? T.padR : T.padL, half = Math.round((v.len / 2 + 14) / T.ds), rg = { from: v.i - half, to: v.i + half }, big = T.name === 'Zirve Yolu', parts = { [0]: [], [1]: [], [2]: [] };
    if (T.closed === false) { rg.from = max(rg.from, 1); rg.to = min(rg.to, T.N - 2); }
    /* Taş korkuluk duvarı */
    const W = [[-.02, -.6], [0, .72], [.36, .72], [.38, -2.6]], order = sd > 0 ? W : W.slice().reverse(); let run = 0; addMesh(ribbon(T, 4, (i, j, n) => { run = (n - rg.from) * T.ds; const [d, up] = order[j]; return [sd * (off[i] + d), up, [0, .55, .72, 1.6][sd > 0 ? j : 3 - j], run / 2.2]; }, rg).toNonIndexed(), wall, true).geometry.computeVertexNormals();
    addMesh(ribbon(T, 4, (i, j) => { const [d, up] = [[-.07, .70], [-.07, .80], [.45, .80], [.45, .70]][sd > 0 ? j : 3 - j]; return [sd * (off[i] + d), up, 0]; }, rg).toNonIndexed(), cap, true).geometry.computeVertexNormals();
    const put = (g, k, i, d, up, turn = 0) => { const p = T.world(i, sd * (off[i] - d), up, {}); parts[k].push(plain(g).applyMatrix4(at(p, T.yaw[i] + (sd > 0 ? -PI / 2 : PI / 2) + turn))); };                                        // yerel −Z: manzara
    const step = Math.round((big ? 8 : 11) / T.ds); for (let k = big ? -2 : -1; k <= (big ? 2 : 1); k++) { const i = v.i + k * step; if (pad[i] < v.depth * .7 || k === 0) continue; { const p = T.world(i, sd * (off[i] - 1.3), 0, {}); for (const e of [-.6, 0, .6]) block(p.x + T.tx[i] * e, p.z + T.tz[i] * e, .24); }                                      // banklar manzaraya bakar
      for (const z of [-.18, 0, .18]) put(new THREE.BoxGeometry(1.9, .045, .15).translate(0, .46, z), 1, i, 1.25, 0); for (const y of [.68, .86]) put(new THREE.BoxGeometry(1.9, .13, .04).translate(0, y, .30), 1, i, 1.25, 0); for (const x of [-.78, .78]) { put(new THREE.BoxGeometry(.08, .46, .5).translate(x, .22, 0), 0, i, 1.25, 0); put(new THREE.BoxGeometry(.05, .55, .05).translate(x, .68, .33), 0, i, 1.25, 0); } }
    { const p = T.world(v.i, sd * (off[v.i] - .75), 0, {}); block(p.x, p.z, .16); }
    { const i = v.i, tel = [new THREE.CylinderGeometry(.045, .06, 1.15, 12).translate(0, .57, 0), new THREE.CylinderGeometry(.20, .24, .07, 16).translate(0, .03, 0), new THREE.BoxGeometry(.24, .30, .34).translate(0, 1.30, 0), new THREE.CylinderGeometry(.085, .10, .42, 14).rotateX(PI / 2).translate(-.075, 1.36, -.24), new THREE.CylinderGeometry(.085, .10, .42, 14).rotateX(PI / 2).translate(.075, 1.36, -.24)]; for (const g of tel) put(g, 2, i, .75, 0, .12); }                        // madeni paralı dürbün
    /* Bilgi panosu: adı ve rakımı */
    const i = v.i - Math.round(6 / T.ds), tex = asTexture(makeCanvas(1024, 512, (g, w, h) => { g.fillStyle = '#5d4030'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#e6e0d0'; g.lineWidth = 10; g.strokeRect(22, 22, w - 44, h - 44); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 104px "Saira Semi Condensed", "Arial Narrow", Arial'; g.fillText(v.name, w / 2, 168, w - 110); g.font = '600 82px "Saira Semi Condensed", "Arial Narrow", Arial'; g.fillText(`Rakım ${Math.round(v.y)} m`, w / 2, 300); g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w / 2 - 210, 430); g.lineTo(w / 2 - 70, 362); g.lineTo(w / 2, 402); g.lineTo(w / 2 + 90, 346); g.lineTo(w / 2 + 210, 430); g.stroke(); grain(g, w, h, 12); }));
    const p = T.world(i, sd * (off[i] - .8), 0, {}), board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .75), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 })); board.position.set(p.x, p.y + 1.28, p.z); board.rotation.set(0, T.yaw[i] + (sd > 0 ? -PI / 2 : PI / 2), 0); board.layers.set(DETAIL_LAYER); board.updateMatrix(); scene.add(board);
    put(new THREE.BoxGeometry(1.56, .81, .05).translate(0, 1.28, -.035), 1, i, .8, 0); for (const x of [-.6, .6]) put(new THREE.BoxGeometry(.09, 1.7, .09).translate(x, .85, -.09), 1, i, .8, 0);
    if (big) for (const s of [-1, 1]) { const f = v.i + s * Math.round(17 / T.ds); put(new THREE.CylinderGeometry(.035, .05, 6.4, 10).translate(0, 3.2, 0), 2, f, .6, 0); const cl = new THREE.PlaneGeometry(1.5, .95, 8, 1), a = cl.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, sin(a.getX(k) * 4) * .09); cl.computeVertexNormals(); const o = new THREE.Mesh(cl.translate(.78, 5.85, 0), new THREE.MeshStandardMaterial({ color: s > 0 ? 0xb5432f : 0xd9d3c2, side: THREE.DoubleSide, roughness: .85 })), q = T.world(f, sd * (off[f] - .6), 0, {}); o.position.set(q.x, q.y, q.z); o.rotation.y = r() * .6 + .4; o.castShadow = true; scene.add(o); }
    [cap, wood, steel].forEach((mat, k) => { if (parts[k].length) addMesh(mergeGeometries(parts[k]), mat, true).layers.enable(DETAIL_LAYER); }); }
}
/** Koridorda bir nokta korkuluklu köprünün ya da seyir duvarının üstünde mi (çelik bariyer çizilmez)? */
export function walled(T, i, sd) { return T.span[i] === 1 || T.rail[sd > 0 ? 1 : 0][i] && viewpoints.some(v => v.road === T && v.side === sd && abs(i - v.i) * T.ds < v.len / 2 + 13); }
/** Köprünün yakınında kılavuz direği, levha ve lamba koyulmayacak yerler. */
export const nearDeck = (T, i, pad = 6) => crossings.some(c => c.road === T && c.type === 1 && i >= c.i0 - pad && i <= c.i1 + pad);
