/* Başlangıç ekranı ve garaj: sürüş modu, kaplama, araç modeli (GLB), süspansiyon yüksekliği, ses. Aynı panel sürüş sırasında G ile açılır. */
import { $ } from './utils.js';
import { MODES } from './physics.js';
import { CARS, paintKey } from './cars.js';
import { PAINTS } from './carBuilder.js';
import { fmt } from './hud.js';
import { ROUTES } from './routes.js';
import { AI_DIFFICULTY_PROFILES, difficulty } from './difficulty.js';
import { roads } from './network.js';
import { LEVELS, software, gpuName } from './quality.js';
import { pathOf, routeShape, kmText } from './map.js';

/** @param on { car(id), mode(id), paint(i), ride(mm), muted(bool), quality(id), go(), file(File), flip(), stock() } */
export function createMenu(on) {
  const radio = (name, value, label) => `<label class="${name}"><input type="radio" name="${name}" value="${value}">${label}</label>`;
  $('cars').innerHTML = Object.values(CARS).map(c => radio('car', c.id, `<span>${c.name}</span>`)).join(''); for (const c of Object.values(CARS)) if (c.off) { const e = document.querySelector(`input[name=car][value=${c.id}]`); e.disabled = true; e.parentElement.title = 'Model dosyası yüklenemedi'; }
  $('cars').addEventListener('change', e => on.car(e.target.value));
  $('modes').innerHTML = Object.values(MODES).map((m, i) => radio('mode', m.id, `<span>${m.name}<kbd>${i + 1}</kbd></span>`)).join('');
  $('paints').innerHTML = PAINTS.map((p, i) => radio('paint', i, `<span style="background:${p.swatch}" title="${p.name}"></span><em class="sr">${p.name}</em>`)).join('');
  $('modes').addEventListener('change', e => on.mode(e.target.value));
  $('paints').addEventListener('change', e => on.paint(+e.target.value));
  $('ride').addEventListener('input', e => on.ride(+e.target.value));
  $('sound').addEventListener('change', e => on.muted(!e.target.checked));
  $('gfx').innerHTML = [['auto', 'Otomatik'], ...Object.entries(LEVELS).map(([id, q]) => [id, q.name])].map(([id, name]) => `<label class="mode"><input type="radio" name="gfx" value="${id}"><span>${name}</span></label>`).join(''); $('gfx').addEventListener('change', e => on.quality(e.target.value)); $('gfxNote').hidden = !software;
  $('go').addEventListener('click', on.go); $('again').addEventListener('click', on.again); $('quit').addEventListener('click', on.quit);
  /* Oyun modu ve yarış kurulumu */
  for (const e of document.querySelectorAll('input[name=play]')) e.addEventListener('change', () => on.play(e.value));
  $('routes').innerHTML = ROUTES.map(r => radio('route', r.id, `<span>${r.name}<small>${r.km.toFixed(1).replace('.', ',')} km</small></span>`)).join(''); $('routes').addEventListener('change', e => on.setup({ route: e.target.value }));
  $('racers').addEventListener('input', e => on.setup({ racers: +e.target.value })); $('laps').addEventListener('input', e => on.setup({ laps: +e.target.value })); $('mixes').addEventListener('change', e => on.setup({ mix: e.target.value === '1' })); $('routeMap').addEventListener('click', on.map);
  for (const [id, name] of [['levels', 'level'], ['nextLevels', 'nextLevel']]) { $(id).innerHTML = AI_DIFFICULTY_PROFILES.map(p => `<label class="level"><input type="radio" name="${name}" value="${p.id}"><span>${p.name}<small>${p.tag}</small></span></label>`).join(''); $(id).addEventListener('change', e => on.setup({ level: +e.target.value })); }
  let drawn = ''; const web = roads.map(pathOf);
  /** Parkurun küçük resmi: bütün yollar soluk, tur parlak; başlangıç kırmızı. */
  function preview(id) { if (drawn === id) return; drawn = id; const cv = $('routeView'), g = cv.getContext('2d'), { T, path } = routeShape(id), W = cv.width, H = cv.height, x0 = Math.min(...T.px), x1 = Math.max(...T.px), z0 = Math.min(...T.pz), z1 = Math.max(...T.pz), k = Math.min((W - 70) / (x1 - x0), (H - 60) / (z1 - z0)); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, W / 2 - (x0 + x1) / 2 * k, H / 2 - (z0 + z1) / 2 * k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.20)'; g.lineWidth = 4 / k; for (const p of web) g.stroke(p); g.strokeStyle = '#4db4ff'; g.lineWidth = 7 / k; g.stroke(path); const dot = (i, r, c) => { g.beginPath(); g.arc(T.px[i], T.pz[i], r / k, 0, 7); g.fillStyle = c; g.fill(); }; T.gates.forEach((i, n) => n && dot(i, 6, '#fff')); dot(0, 11, '#fff'); dot(0, 8, '#ff5b45');
    const i = T.at(Math.round(60 / k / T.ds * .6)), a = 15 / k; g.fillStyle = '#ff5b45'; g.beginPath(); g.moveTo(T.px[i] + T.tx[i] * a, T.pz[i] + T.tz[i] * a); g.lineTo(T.px[i] - T.tx[i] * a * .6 - T.tz[i] * a * .8, T.pz[i] - T.tz[i] * a * .6 + T.tx[i] * a * .8); g.lineTo(T.px[i] - T.tx[i] * a * .6 + T.tz[i] * a * .8, T.pz[i] - T.tz[i] * a * .6 - T.tx[i] * a * .8); g.fill(); }

  /* GLB: düğmeyle seçilir ya da pencerenin herhangi bir yerine bırakılır */
  $('glbPick').addEventListener('click', () => $('glb').click());
  $('glb').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) on.file(f); });
  $('glbFlip').addEventListener('click', on.flip); $('glbStock').addEventListener('click', on.stock);
  let depth = 0; const files = e => e.dataTransfer?.types.includes('Files'), over = v => $('drop').classList.toggle('on', v);
  addEventListener('dragenter', e => { if (files(e)) { e.preventDefault(); depth++; over(true); } });
  addEventListener('dragover', e => { if (files(e)) e.preventDefault(); });
  addEventListener('dragleave', e => { if (files(e) && --depth <= 0) { depth = 0; over(false); } });
  addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); depth = 0; over(false); const f = e.dataTransfer.files[0]; if (f) on.file(f); });

  return {
    /** Araç modeli bölümünün durumu. */
    model({ name = '', note = '', busy = false, custom = false, error = false }) {
      $('glbName').textContent = name; $('glbNote').textContent = note; $('glbNote').classList.toggle('warn', error); $('glbPick').disabled = busy; $('glbPick').textContent = busy ? 'Yükleniyor…' : 'GLB Yükle'; $('glbFlip').hidden = $('glbStock').hidden = !custom; $('glbFlip').disabled = $('glbStock').disabled = busy; },
    show(visible, garage = false) {
      const m = $('menu'); m.classList.toggle('off', !visible); m.inert = !visible; m.classList.toggle('garage', garage);
      if (garage) { $('title').textContent = 'Garaj'; $('intro').textContent = 'Oyun duraklatıldı. Ayarlar hemen araca uygulanır.'; }
      if (visible) $('go').focus({ preventScroll: true }); else document.activeElement?.blur();
    },
    ready() { $('go').disabled = false; $('panel').hidden = $('plays').hidden = false; $('go').focus({ preventScroll: true }); },
    /** Oyun modu bölümü. racing: süren bir yarış var; same: kurulumu değişmemiş; garage: garajdan bakılıyor. */
    race(s, best, { racing, same, garage }) {
      const on = s.play === 'race', r = ROUTES.find(r => r.id === s.route); document.querySelector(`input[name=play][value=${s.play}]`).checked = true; $('menu').classList.toggle('race', on); $('setup').hidden = !on;
      if (!$('go').disabled) $('go').textContent = on ? racing && same ? 'Yarışa dön' : 'Yarışı başlat' : garage && !racing ? 'Sürüşe dön' : 'Sürüşe başla'; $('again').hidden = !(on && racing && same); $('quit').hidden = !racing; for (const n of ['level', 'nextLevel']) document.querySelector(`input[name=${n}][value="${s.level}"]`).checked = true; document.querySelector(`input[name=mix][value="${+s.mix}"]`).checked = true; $('levelNote').textContent = difficulty(s.level).note; if (!on) return;
      document.querySelector(`input[name=route][value=${s.route}]`).checked = true; preview(s.route); const { T } = routeShape(s.route); $('routeTitle').textContent = r.title; $('routeNote').textContent = r.note; $('routeBest').textContent = `Tur ${kmText(T.length)}, tırmanış ${Math.round(T.climb)} m. ${best ? `En iyi turun ${fmt(best)}.` : ''}`;
      $('racers').value = s.racers; $('racersVal').textContent = `Sen + ${s.racers - 1} rakip`; $('laps').value = s.laps; $('lapsVal').textContent = `${s.laps} tur, ${kmText(T.length * s.laps)}`; },
    /** Grafik kalitesi: seçim ve şu an kullanılan kademe. */
    quality(choice, level) { document.querySelector(`input[name=gfx][value=${choice}]`).checked = true; $('gfxName').textContent = choice === 'auto' ? `Şu an ${LEVELS[level].name.toLowerCase()}` : ''; $('gfxName').title = gpuName; },
    /** Denetimleri ayarlarla eşitler (kısayol tuşlarıyla da değişebilirler). */
    sync(s, record, ideal) {
      const c = CARS[s.car]; $('carNote').textContent = c.note; $('credit').hidden = !c.credit; if (c.credit) { $('credit').textContent = c.credit.text; $('credit').href = c.credit.url; } const paint = s[paintKey(s.car)]; PAINTS.forEach((p, i) => { const e = document.querySelector(`input[name=paint][value="${i}"]`); if (e && p.only) e.parentElement.hidden = p.only !== s.car; }); document.querySelector(`input[name=car][value=${s.car}]`).checked = true;
      document.querySelector(`input[name=mode][value=${s.mode}]`).checked = true; document.querySelector(`input[name=paint][value="${paint}"]`).checked = true;
      $('modeNote').textContent = c.modes[s.mode].note; $('paintName').textContent = PAINTS[paint].name;
      $('ride').value = s.ride; $('rideVal').textContent = s.ride === 0 ? 'Standart' : `${s.ride > 0 ? '+' : '−'}${Math.abs(s.ride)} mm`; $('sound').checked = !s.muted;
      $('recMode').textContent = `${c.short} ${MODES[s.mode].name}`; $('recLap').textContent = record.lap ? fmt(record.lap) : 'Henüz yok';
      $('recSec').textContent = record.sectors.some(Boolean) ? record.sectors.map((t, i) => `S${i + 1} ${t ? fmt(t) : '–'}`).join('   ') + (ideal ? `   İdeal ${fmt(ideal)}` : '') : '';
    },
  };
}
