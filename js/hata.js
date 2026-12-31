/* Hata bildirme (F2): o anki yer, kamera, araç ve tekerlek durumu, son 8 saniyenin izi ve ekran görüntüsü tek dosyada saklanır.
   Yerel sunucuda kayit/ klasörüne yazılır; yazılamazsa (site, eski sunucu) indirilir. İz hep tutulur: sarsıntıdan sonra basılsa da an kayıtta olur. */
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
export const IZ_ALANLARI = ['t', 'x', 'y', 'z', 'yaw', 'hiz', 'heave', 'thump', 'hit', 'temas', 'tabliye', 'py0', 'py1', 'py2', 'py3', 'yuzey0', 'yuzey1', 'yuzey2', 'yuzey3'];
const N = IZ_ALANLARI.length, SATIR = 1200, iz = new Float64Array(N * SATIR);
let G = null, n = 0, iste = false, son = 0, sayac = 0;

function satir(t) {
  const c = G.car, o = (n % SATIR) * N, v = [t, c.x, c.y, c.z, c.yaw, c.speed, c.heave, c.thump, c.hit, c.contact ? 1 : 0, c.q.via || 0, ...c.wheels.map(w => w.py), ...c.wheels.map(w => w.surf)];
  for (let k = 0; k < N; k++) iz[o + k] = v[k]; n++;
}
const izDok = now => { const out = []; for (let k = Math.max(0, n - SATIR); k < n; k++) { const o = (k % SATIR) * N; if (iz[o] < now - 8000) continue; out.push(Array.from(iz.subarray(o, o + N), (x, j) => j ? r3(x) : Math.round(x - now))); } return out; };

function resim() {
  const src = G.renderer.domElement, k = Math.min(1, 1600 / src.width), c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85);
}

async function kaydet(now) {
  const { car: c, game, camera, settings: s, foot, rig } = G, q = c.q, me = foot.on ? foot.me : c, p = camera.position;
  const id = `hata-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}`, ileri = camera.getWorldDirection(p.clone());
  const veri = { id, ekran: game.view, yaya: !!foot.on, yer: { x: r2(me.x), y: r2(me.y), z: r2(me.z), yaw: r3(me.yaw) }, hiz: r2(c.speed * 3.6), vites: c.gear,
    yol: { ad: q.road.name, s: r2(q.s), lat: r2(q.lat), tabliye: q.via || 0 }, teker: c.wheels.map(w => ({ yuzey: w.surf, y: r3(w.py), yol: w.q.road?.name, s: r2(w.q.s ?? 0), lat: r2(w.q.lat ?? 0), tabliye: w.q.via || 0 })),
    kamera: { yer: [r2(p.x), r2(p.y), r2(p.z)], yon: [r3(ileri.x), r3(ileri.y), r3(ileri.z)], fov: r2(camera.fov), mod: rig.mode },
    ayar: { araba: s.car, mod: s.mode, saat: r2(s.hour), yagmur: !!s.rain, kalite: s.quality, seviye: s.auto }, izAlanlari: IZ_ALANLARI, iz: izDok(now), resim: resim() };
  const govde = JSON.stringify(veri);
  let yazildi = false; if (local) try { yazildi = (await fetch(`kayit/${id}.json`, { method: 'POST', body: govde })).ok; } catch { /* sunucu yok: indirilir */ }
  if (!yazildi) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([govde], { type: 'application/json' })); a.download = `altin-saat-${id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  G.hud.message('Hata kaydedildi', `${++sayac}. kayıt${yazildi ? '' : ', dosya indirildi'}`, '', 2.2);
}

export const hata = {
  init(game) { G = game; },
  /** Her karede, sahne çizildikten hemen sonra: izi yazar; F2'ye basıldıysa bu kareyi saklar. */
  kare(now) { if (!G) return; if (G.game.view === 'drive') satir(now); if (iste) { iste = false; kaydet(now); } },
};
addEventListener('keydown', e => { if (e.code !== 'F2' || e.repeat) return; e.preventDefault(); if (performance.now() - son < 1000) return; son = performance.now(); iste = true; });
