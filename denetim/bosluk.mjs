// Kavşak kollarının kenar taraması (oyunun içinde): asfaltın altında açık boşluk, duvar dibinde aralık, uçurum kenarında bariyersizlik.
import { ac } from './ortak.mjs';
const { p, son } = await ac({ sure: 120, w: 800, h: 450 });
const r = await p.evaluate(async () => {
  const { decks } = await import('/js/network.js'), { landAt } = await import('/js/terrain.js');
  const THREE = await import('three'), { scene } = await import('/js/scene.js'), ray = new THREE.Raycaster(), etek = []; scene.traverse(o => { if (o.userData.etek) etek.push(o); });
  const q = {}, names = ['G→B', 'K→D', 'B→K', 'D→G'], out = [];
  decks.forEach((D, n) => {
    const W = D.hw;
    for (const sd of [-1, 1]) { let run = null;
      const flush = () => { if (run) out.push(run); run = null; };
      for (let i = 0; i < D.N; i++) {
        const lat = sd * W, x = D.px[i] - D.tz[i] * lat, z = D.pz[i] + D.tx[i] * lat, y = D.py[i] + D.bank[i] * lat;
        const x1 = D.px[i] - D.tz[i] * (lat + sd * .6), z1 = D.pz[i] + D.tx[i] * (lat + sd * .6);
        let ground = landAt(x, z), onHost = false;
        for (const h of D.hosts) { h.query(x1, z1, -1, q); if (!q.over && Math.abs(q.lat) < q.off + .5 && q.y < y + .5) { if (q.y - .05 > ground) ground = q.y - .05; if (Math.abs(q.lat) < h.paved[q.i] && Math.abs(q.y - y) < .35) onHost = true; } }
        ray.set(new THREE.Vector3(D.px[i] - D.tz[i] * (lat + sd * .25), y + .3, D.pz[i] + D.tx[i] * (lat + sd * .25)), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(etek, false)[0]; if (hit && hit.point.y > ground) ground = hit.point.y;
        const drop = y - ground, rise = D.rise[i];
        let kind = null;
        if (!onHost && drop > .3 && rise <= .2) kind = 'bosluk';
        else if (rise > .2 && rise <= 3.2 && Math.min(D.py[i] - rise, landAt(D.px[i], D.pz[i])) - .6 > ground + .1) kind = 'duvar-dibi';
        if (!kind) { flush(); continue; }
        const s = Math.round(i * D.ds);
        if (run && run.kind === kind && s - run.s1 <= 6) { run.s1 = s; if (drop > run.drop) { run.drop = drop; run.y = +D.py[i].toFixed(1); run.rise = +rise.toFixed(2); run.at = [Math.round(x), Math.round(z)]; run.i = i; } }
        else { flush(); run = { kol: names[n], yan: sd < 0 ? 'sol' : 'sağ', kind, s0: s, s1: s, drop, y: +D.py[i].toFixed(1), rise: +rise.toFixed(2), at: [Math.round(x), Math.round(z)], i }; }
      }
      flush();
    }
  });
  return { etek: etek.length, len: decks.map(D => Math.round(D.length)), out: out.map(o => ({ ...o, drop: +o.drop.toFixed(2) })) };
});
console.log('etek örgüsü', r.etek); console.log('boylar', r.len.join(' '));
for (const o of r.out) console.log(o.kol, o.yan, o.kind, `s ${o.s0}-${o.s1}`, 'en derin', o.drop, 'm  y', o.y, 'rise', o.rise, 'yer', o.at.join(','), 'i', o.i);
console.log('toplam', r.out.length);
await son(0);
