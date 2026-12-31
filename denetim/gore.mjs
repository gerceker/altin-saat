// üçgen (gore) boyunca kolun yola göre yüksekliği: hiçbir yerde havada kalmamalı
const R = new URL('../js/', import.meta.url).href;
const { decks } = await import(R + 'network.js'), q = {};
decks.forEach((D, n) => { for (const half of [0, 1]) { let a = null, b = null, hi = -9; const h = D.hosts[half];
  for (let i = half ? D.N >> 1 : 0; i < (half ? D.N : D.N >> 1); i++) { if (D.reach[i] <= D.hw + .1) continue; a ??= i; b = i; for (const lat of [D.side * D.hw, D.side * D.reach[i]]) { const x = D.px[i] - D.tz[i] * lat, z = D.pz[i] + D.tx[i] * lat; h.query(x, z, -1, q); hi = Math.max(hi, D.py[i] + D.bank[i] * lat + .02 - q.y); } }
  console.log(n, half ? 'katılım' : 'ayrılma', 'üçgen s', a && Math.round(a * D.ds), '..', b && Math.round(b * D.ds), 'yoldan en çok', hi.toFixed(2), 'm yüksek'); } });
