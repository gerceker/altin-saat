/* bütün birleşim yerleri: node birlesim.mjs <küme>  (kol | viy | dugum) */
import { ac, wait } from './ortak.mjs';
const KUME = process.argv[2], SEC = process.argv[3];
const { p, son } = await ac({ sure: 118, w: 1600, h: 900, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const L = await p.evaluate(async kume => { const g = __game; document.getElementById('sky').style.display = 'none'; document.getElementById('hud').style.display = 'none'; const N = window.N = await import('/js/network.js');
  const u = g.rig.update.bind(g.rig); g.rig.update = (...a) => { u(...a); const c = window.__cam; if (c) { g.camera.fov = c.fov; g.camera.far = 6000; g.camera.updateProjectionMatrix(); g.camera.position.set(...c.pos); g.camera.lookAt(...c.at); g.camera.updateMatrixWorld(); } };
  g.weather.set(13, 0, true); const out = [], T = N.boulevard.road;
  /* yol boyunca bir noktaya: geriden (back), yana (side), yukarıdan (up) */
  const bak = (R, s, dir, back, up, side = 0, ileri = 15, fov = 55) => { const i = R.idx(s), tx = R.tx[i] * dir, tz = R.tz[i] * dir, y = R.py[i]; return { pos: [R.px[i] - tx * back - tz * side, y + up, R.pz[i] - tz * back + tx * side], at: [R.px[i] + tx * ileri, y, R.pz[i] + tz * ileri], fov }; };
  if (kume === 'kol') N.decks.forEach((D, n) => { for (const [ad, s, dir] of [['cikis', 85, 1], ['katilim', D.length - 85, -1]]) { out.push({ ad: `k${n}_${ad}_ust`, ...bak(D, s, dir, 45, 55, 0, 15) }); out.push({ ad: `k${n}_${ad}_surucu`, ...bak(D, dir > 0 ? 25 : D.length - 25, dir, 12, 3.2, 0, 40, 62) }); } });
  if (kume === 'viy') N.viaducts.forEach((v, n) => { for (const e of [-1, 1]) { out.push({ ad: `v${n}_${e < 0 ? 'bati' : 'dogu'}_surucu`, ...bak(T, v.s + e * (v.half + 45), -e, 0, 3.5, 6, 45, 65) }); out.push({ ad: `v${n}_${e < 0 ? 'bati' : 'dogu'}_ust`, ...bak(T, v.s + e * (v.half + 8), -e, 55, 48, 0, 5) }); } });
  if (kume === 'dugum') { const X = 1699, Z = 779; out.push({ ad: 'd_tepe', pos: [X, 190, Z + 20], at: [X, 10, Z], fov: 50 }, { ad: 'd_zemin_bati', pos: [X - 90, 16, Z + 6], at: [X, 11, Z], fov: 62 }, { ad: 'd_zemin_kuzey', pos: [X + 22, 17, Z - 110], at: [X, 11, Z], fov: 62 },
      { ad: 'd_gecis_bulvar', ...bak(T, N.boulevard.i1 * T.ds, 1, 45, 34, 0, 20) }, { ad: 'd_gecis_surucu', ...bak(T, N.boulevard.i1 * T.ds - 25, 1, 0, 3.5, 6, 60, 65) }, { ad: 'd_bati_surucu', ...bak(T, T.length - 90, -1, 0, 3.5, 6, 60, 65) });
    for (const [n, f] of [[2, .5], [0, .5]]) out.push({ ad: `d_alt${n}`, ...bak(N.decks[n], N.decks[n].length * f, 1, 55, -4, 24, 10, 65) }); }
  return out; }, KUME);
for (const s of L) { if (SEC && !s.ad.includes(SEC)) continue; await p.evaluate(s => { const g = __game, c = { x: s.at[0], z: s.at[2] }; window.__cam = s; g.view.k = 1.6; g.primeTerrain(c); g.primeScenery(c); g.primeTowns(c); }, s); await wait(1100); await p.screenshot({ path: 'bir/' + s.ad + '.jpg', type: 'jpeg', quality: 86 }); console.log(s.ad); }
await son(0);
