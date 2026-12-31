// Kavşak kollarının denetimi: boy, eğim, viraj yarıçapı, altındaki yol ve öteki kollarla dikey açıklık, arazi.
const R = new URL('../js/', import.meta.url).href;
const { roads, decks } = await import(R + 'network.js');
const { wild, coastDist } = await import(R + 'land.js');
const q = {};
const NAMES = ['G→B', 'K→D', 'B→K', 'D→G'];
decks.forEach((D, n) => {
  let grade = 0, gradeAt = 0, rad = 1e9, radAt = 0; const clash = new Map(), buried = [];
  for (let i = 1; i < D.N; i++) { const g = Math.abs(D.py[i] - D.py[i - 1]) / D.ds; if (g > grade) { grade = g; gradeAt = i * D.ds; } const k = Math.abs(D.curv[i]); if (k && 1 / k < rad) { rad = 1 / k; radAt = i * D.ds; } }
  for (let i = 0; i < D.N; i += 2) {
    const y = D.py[i];
    for (const lat of [-4.2, 0, 4.2]) { const x = D.px[i] - D.tz[i] * lat, z = D.pz[i] + D.tx[i] * lat;
      const note = (key, gap) => { const c = clash.get(key); if (!c || gap < c.gap) clash.set(key, { gap: +gap.toFixed(1), s: Math.round(i * D.ds), at: [Math.round(x - 1699.2), Math.round(z - 778.8)] }); };
      // altındaki zemin yolları: 0.6 m ile 5.6 m arasında kalan her yer sorunludur (ne katılır ne altından geçilir)
      for (const r of roads) { if (r.gap(x, z) > 20) continue; r.query(x, z, -1, q); if (q.over || Math.abs(q.lat) > r.paved[q.i]) continue; const gap = y - q.y; if (gap > .7 && gap < 6) note('yol ' + r.name, gap); }
      decks.forEach((E, m) => { if (m === n || E.gap(x, z) > 5) return; E.query(x, z, -1, q); if (q.over || Math.abs(q.lat) > E.hw) return; const gap = y - q.y; if (gap >= -.6 && gap < 6) note('kol ' + NAMES[m], gap); });
      const land = wild(x, z); if (land > y + .3) buried.push(Math.round(i * D.ds)); } }
  console.log(NAMES[n], 'boy', D.length.toFixed(0), 'en dik %' + (grade * 100).toFixed(1), '@' + gradeAt.toFixed(0), 'en dar viraj', rad.toFixed(0), 'm @' + radAt.toFixed(0), 'tepe', Math.max(...D.rise).toFixed(1), 'arazi altında', buried.length ? buried.slice(0, 4) : 0);
  for (const [k, v] of clash) console.log('    ', k, 'açıklık', v.gap, 's', v.s, 'yer', v.at.join(','));
});
