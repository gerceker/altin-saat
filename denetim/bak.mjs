// Bir noktaya her açıdan bakar ve tek görselde toplar.
//   node denetim/bak.mjs 12                     son müfettiş raporundaki 12 numaralı yer
//   node denetim/bak.mjs 1732 557 [yaw] [y]     koordinat
//   node denetim/bak.mjs kayit/hata-....json    oyunda F2 ile kaydedilen hata: ekranını çıkarır, izini inceler, o yere bakar
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ac, wait } from './ortak.mjs';

const DIZIN = fileURLToPath(new URL('./', import.meta.url)), RAPOR = DIZIN + 'rapor/', arg = process.argv.slice(2);
await mkdir(RAPOR, { recursive: true });
let yer, ad;
if (arg[0]?.endsWith('.json')) {
  const h = JSON.parse(await readFile(arg[0], 'utf8')); ad = h.id;
  await writeFile(`${RAPOR}${ad}-oyuncu.jpg`, Buffer.from(h.resim.split(',')[1], 'base64'));
  yer = { x: h.yer.x, z: h.yer.z, y: h.yer.y, yaw: h.yer.yaw };
  console.log(`yol: ${h.yol.ad} s ${h.yol.s} lat ${h.yol.lat}${h.yol.tabliye ? ' (tabliye)' : ''}; hız ${h.hiz} km/sa, vites ${h.vites}; ${h.ayar.araba}, saat ${h.ayar.saat}`);
  /* izdeki ani basamak, darbe ve temaslar: an (ms, basıştan önce eksi) */
  const c = Object.fromEntries(h.izAlanlari.map((k, i) => [k, i])), iz = h.iz; let say = 0;
  for (let i = 2; i < iz.length && say < 15; i++) { const [a, b, d] = [iz[i - 2], iz[i - 1], iz[i]], dt1 = (b[c.t] - a[c.t]) || 16, dt2 = (d[c.t] - b[c.t]) || 16;
    const j = Math.max(...[0, 1, 2, 3].map(w => Math.abs((d[c['py' + w]] - b[c['py' + w]]) / dt2 - (b[c['py' + w]] - a[c['py' + w]]) / dt1) * dt2));
    if (j > .025 || d[c.hit] > 1 || d[c.thump] > .3) { say++; console.log(`  ${d[c.t]} ms: basamak ${j.toFixed(3)} m, darbe ${d[c.hit].toFixed(1)}, vuruntu ${d[c.thump].toFixed(2)}${d[c.tabliye] ? ', tabliye' : ''} @ (${d[c.x]}, ${d[c.z]}) yüzey ${[0, 1, 2, 3].map(w => d[c['yuzey' + w]]).join('')}`); } }
  /* zangırdamanın ilk şüphelisi: oyunun tekere hangi zemini okuduğu (ekran görüntüsüyle kıyasla) */
  { const Z = ['asfalt', 'bordür', 'ÇİMEN', 'toprak'], n = [0, 0, 0, 0]; for (const r of iz) if (r[c.hiz] > 3) for (let w = 0; w < 4; w++) n[r[c['yuzey' + w]]]++; const t = n.reduce((a, b) => a + b, 0); if (t) console.log('  son 8 sn teker zemini: ' + Z.map((z, k) => n[k] ? `${z} %${Math.round(100 * n[k] / t)}` : '').filter(Boolean).join(', ')); }
  console.log(`oyuncunun ekranı: ${RAPOR}${ad}-oyuncu.jpg`);
} else if (arg.length === 1) {
  const b = JSON.parse(await readFile(RAPOR + 'son.json', 'utf8')).find(t => t.no === +arg[0]); yer = b; ad = `no${b.no}`; console.log(b.tur, b.b, b.yol, b.etiket, b.not);
} else { yer = { x: +arg[0], z: +arg[1], yaw: +(arg[2] ?? 0), y: arg[3] === undefined ? null : +arg[3] }; ad = `${Math.round(yer.x)}_${Math.round(yer.z)}`; }

const { p, son } = await ac({ sure: 170, w: 1280, h: 720, vsync: true });
await p.evaluate(() => { __game.settings.play = 'free'; __game.launch(); }); await wait(300);
const L = await p.evaluate(yer => { const g = __game; document.getElementById('sky').style.display = 'none'; document.getElementById('hud').style.display = 'none';
  const u = g.rig.update.bind(g.rig); g.rig.update = (...a) => { u(...a); const c = window.__cam; if (c) { g.camera.fov = c.fov; g.camera.far = 6000; g.camera.updateProjectionMatrix(); g.camera.position.set(...c.pos); g.camera.lookAt(...c.at); g.camera.updateMatrixWorld(); } };
  g.weather.set(13, 0, true); const y = yer.y ?? g.getGroundHeight(yer.x, yer.z), fx = -Math.sin(yer.yaw), fz = -Math.cos(yer.yaw), rx = -fz, rz = fx;
  /** ileri, sağa, yukarı metre */
  const P = (f, r, h) => [yer.x + fx * f + rx * r, y + h, yer.z + fz * f + rz * r], k = (ad, pos, at, fov = 55) => ({ ad, pos: P(...pos), at: P(...at), fov });
  return [k('surucu', [-18, 0, 2.4], [8, 0, 0], 62), k('egik_sag', [-11, 10, 4], [3, 0, -.3]), k('egik_sol', [-11, -10, 4], [3, 0, -.3]), k('yandan_alcak', [-4, 8, .25], [1, 1, -.3]), k('ust', [-9, 0, 26], [2, 0, 0], 50), k('uzaktan', [-230, 0, 9], [0, 0, 0], 14), k('dip_sag', [-3, 5, -.5], [1, 0, -.5]), k('dip_sol', [-3, -5, -.5], [1, 0, -.5])];
}, yer);
const cekilen = [];
for (const s of L) { await p.evaluate(s => { const g = __game, c = { x: s.at[0], z: s.at[2] }; window.__cam = s; g.view.k = 1.6; g.primeTerrain(c); g.primeScenery(c); g.primeTowns(c); }, s); await wait(1100); const f = `${RAPOR}${ad}-${s.ad}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 86 }); cekilen.push(f); }
execFileSync('python', [DIZIN + 'montaj.py', `${RAPOR}${ad}.jpg`, ...cekilen]);
console.log(`${RAPOR}${ad}.jpg`);
await son(0);
