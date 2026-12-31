// Yol müfettişi: bütün yolları gerçek araç fiziğiyle sürer, taralı alanları çapraz geçer, kenar boşluklarını arar.
//   node denetim/mufettis.mjs            hepsi
//   node denetim/mufettis.mjs tarali     yalnız taralı alanlar   (ya da: yol, kenar)
// Rapor: denetim/rapor/son.json. Bulunan bir yere bakmak için: node denetim/bak.mjs <sıra no>
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ac } from './ortak.mjs';

const SEC = process.argv[2], RAPOR = fileURLToPath(new URL('./rapor/', import.meta.url));
const { p, son } = await ac({ sure: 900, w: 800, h: 450 });
const basla = Date.now();
await p.evaluate(async () => { window.__mf = await import('/denetim/tarayici.js'); });
let bulgu = [], metre = 0, sayi = 0;
if (SEC !== 'kenar') {
  const isler = (await p.evaluate(() => window.__mf.isler())).filter(i => !SEC || i.tip === SEC);
  for (let k = 0; k < isler.length; k += 6) { const r = await p.evaluate(liste => liste.map(i => window.__mf.calistir(i)), isler.slice(k, k + 6)); for (const s of r) { bulgu.push(...s.out); metre += s.metre; sayi++; }
    if ((k / 6) % 10 === 0) process.stderr.write(`  ${sayi}/${isler.length} sürüş, ${(metre / 1000).toFixed(0)} km, ${bulgu.length} ham bulgu\n`); }
}
if (!SEC || SEC === 'kenar') { const n = await p.evaluate(() => window.__mf.yolSayisi()); for (let k = 0; k < n; k++) bulgu.push(...await p.evaluate(k => window.__mf.kenar(k), k)); }

/* aynı yerdeki aynı tür tek bulgudur: en büyüğü kalır, kaç sürüşte çıktığı sayılır */
const tek = [];
for (const b of bulgu.sort((a, c) => c.b - a.b)) { const es = tek.find(t => t.tur === b.tur && Math.hypot(t.x - b.x, t.z - b.z) < 18 && Math.abs(t.y - b.y) < 3); if (es) es.kez++; else tek.push({ ...b, kez: 1 }); }
const SIRA = ['dusme', 'yoldan cikti', 'takilip kaldi', 'darbe', 'savrulma', 'teker basamagi', 'govde sarsintisi', 'bariyere temas', 'kenar boslugu'];
tek.sort((a, c) => SIRA.indexOf(a.tur) - SIRA.indexOf(c.tur) || c.b - a.b); tek.forEach((t, i) => { t.no = i + 1; });
await mkdir(RAPOR, { recursive: true }); await writeFile(RAPOR + (SEC ? `son-${SEC}.json` : 'son.json'), JSON.stringify(tek, null, 1)); await writeFile(RAPOR + 'son.json', JSON.stringify(tek, null, 1));
console.log(`${sayi} sürüş, ${(metre / 1000).toFixed(1)} km, ${((Date.now() - basla) / 1000).toFixed(0)} sn; ${tek.length} ayrı yer`);
for (const tur of SIRA) { const l = tek.filter(t => t.tur === tur); if (!l.length) continue; console.log(`\n== ${tur}: ${l.length} yer`);
  for (const t of l.slice(0, 8)) console.log(`  #${t.no} ${t.b} | ${t.yol} | ${t.etiket} | (${t.x}, ${t.z}) y${t.y} | ${t.not} | ${t.kez} kez`); }
await son(0);
