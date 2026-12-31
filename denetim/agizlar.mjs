// Tek bir birleşim noktası, her açıdan: node nokta.mjs <etiket> [kol] [s]
import { ac, wait } from './ortak.mjs';
const ETIKET = process.argv[2] || 'once', KOL = +(process.argv[3] ?? 3), S = +(process.argv[4] ?? 90);
const { p, son } = await ac({ sure: 118, w: 1280, h: 720, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const L = await p.evaluate(async (KOL, S) => { const g = __game; document.getElementById('sky').style.display = 'none'; document.getElementById('hud').style.display = 'none'; const N = await import('/js/network.js');
  const u = g.rig.update.bind(g.rig); g.rig.update = (...a) => { u(...a); const c = window.__cam; if (c) { g.camera.fov = c.fov; g.camera.far = 6000; g.camera.updateProjectionMatrix(); g.camera.position.set(...c.pos); g.camera.lookAt(...c.at); g.camera.updateMatrixWorld(); } };
  g.weather.set(13, 0, true); const D = N.decks[KOL];
  const P = (s, lat, up) => { const i = D.idx(s); return [D.px[i] - D.tz[i] * lat, D.py[i] + up, D.pz[i] + D.tx[i] * lat]; };
  const k = (ad, a, b, fov = 55) => ({ ad, pos: P(...a), at: P(...b), fov });
  const out = []; N.decks.forEach((E, n) => { const at = (s, lat, up) => { const i = E.idx(s); return [E.px[i] - E.tz[i] * lat, E.py[i] + up, E.pz[i] + E.tx[i] * lat]; }; for (const [ad, a, b] of [['bas', 105, 160], ['son', E.length - 105, E.length - 160]]) out.push({ ad: 'k' + n + '_' + ad, pos: at(a, 0, 3.2), at: at(b, -1, .5), fov: 60 }); }); return out;
}, KOL, S);
for (const s of L) { await p.evaluate(s => { const g = __game, c = { x: s.at[0], z: s.at[2] }; window.__cam = s; g.view.k = 1.6; g.primeTerrain(c); g.primeScenery(c); g.primeTowns(c); }, s); await wait(1100); await p.screenshot({ path: `bir/n_${ETIKET}_${s.ad}.jpg`, type: 'jpeg', quality: 86 }); console.log(s.ad); }
await son(0);
