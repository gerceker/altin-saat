/* Adım adım menü: Araç → Mod → Parkur / Ayar → Başla. Ayrıca yarış duraklatma ekranı ve Ayarlar / Kontroller penceresi. Yalnızca gösterir; kararlar on ile main.js'e gider. */
import { $ } from './utils.js';
import { MODES } from './physics.js';
import { CARS, paintKey } from './cars.js';
import { COLORS, FINISHES, PATTERNS, ACCENTS, readLook, lookName } from './paints.js';
import { fmt } from './hud.js';
import { ROUTES } from './routes.js';
import { AI_DIFFICULTY_PROFILES, difficulty } from './difficulty.js';
import { roads } from './network.js';
import { SPOTS } from './spots.js';
import { SOUND_CREDIT } from './sounds.js';
import { LEVELS, software, gpuName } from './quality.js';
import { pathOf, routeShape, kmText } from './map.js';

const ORDER = ['car', 'mode', 'setup'], num = (x, n = 0) => x.toFixed(n).replace('.', ',');
/** Teknik çubuklar: oyun fiziğinde Sport modunda (drift: Drift modunda) ölçülen değerlerin 0–1 karşılığı ve yazısı. */
const BARS = [['Hız', s => s.top / 350, s => `${s.top} km/sa`], ['İvmelenme', s => 1.25 - s.t100 / 7.6, s => `0-100: ${num(s.t100, 1)} sn`], ['Yol tutuş', s => (s.g - .6) / .6, s => `${num(s.g, 2)} g`], ['Drift', s => (s.slide - .4) / .4, () => '']];

/** @param on { car(id), mode(id), gearbox(elle mi), paint(değişiklik), ride(mm), muted(bool), music(bool), quality(id), file(File), flip(), stock(), play(id), setup(değişiklik), map(), step(adım), go(), resume(), restart(), quit() } */
export function createMenu(on) {
  const menu = $('menu'), prefs = $('prefs'), radio = (name, value, label) => `<label class="${name}"><input type="radio" name="${name}" value="${value}">${label}</label>`, pick = (name, value) => { const e = document.querySelector(`input[name=${name}][value="${value}"]`); if (e) e.checked = true; };
  let step = 'car', paused = false, play = 'free', ready = false;

  /* --- 1. Araç --- */
  $('cars').insertAdjacentHTML('afterbegin', Object.values(CARS).map(c => radio('car', c.id, `<span><img src="img/car-${c.id}.webp" alt="" width="320" height="150"><b title="${c.name}">${c.short}</b><small>${c.stats.hp} bg, ${num(c.stats.top)} km/sa</small></span>`)).join(''));
  for (const c of Object.values(CARS)) if (c.off) { const e = document.querySelector(`input[name=car][value=${c.id}]`); e.disabled = true; e.parentElement.title = 'Model dosyası yüklenemedi'; }
  let inView = ''; $('cars').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $('cars').scrollLeft += e.deltaY; }, { passive: true });                    // dar pencerede şerit yana kayar
  $('cars').addEventListener('change', e => { if (e.target.name === 'car') on.car(e.target.value); });
  $('modes').innerHTML = Object.values(MODES).map((m, i) => radio('mode', m.id, `<span>${m.name}<kbd>${i + 1}</kbd></span>`)).join('');
  const chip = (name, id, title, style) => radio(name, id, `<span style="${style}" title="${title}"></span><em class="sr">${title}</em>`), tone = c => `--c:${c.sw}`;
  $('finishes').innerHTML = FINISHES.map(f => radio('finish', f.id, `<span>${f.name}</span>`)).join(''); $('paints').innerHTML = COLORS.map(c => chip('paint', c.id, c.name, tone(c))).join('');
  $('patterns').innerHTML = PATTERNS.map(p => chip('pattern', p.id, p.name, `background:${p.css}`)).join(''); $('accents').innerHTML = ACCENTS.map(id => COLORS.find(c => c.id === id)).map(c => chip('accent', c.id, c.name, tone(c))).join('');
  for (const [box, key] of [['finishes', 'finish'], ['paints', 'color'], ['patterns', 'pattern'], ['accents', 'accent']]) $(box).addEventListener('change', e => on.paint({ [key]: e.target.value }));
  $('modes').addEventListener('change', e => on.mode(e.target.value)); $('boxes').innerHTML = radio('box', 'auto', '<span>Otomatik</span>') + radio('box', 'manual', '<span>Vitesli</span>'); $('boxes').addEventListener('change', e => on.gearbox(e.target.value === 'manual')); $('ride').addEventListener('input', e => on.ride(+e.target.value));
  $('bars').innerHTML = BARS.map(([n]) => `<div><span>${n}</span><b></b><i><u></u></i></div>`).join('');
  const tabs = [...document.querySelectorAll('#infoTabs button')], tab = id => { for (const t of tabs) { const sel = t.dataset.tab === id; t.setAttribute('aria-selected', String(sel)); t.tabIndex = sel ? 0 : -1; $(t.dataset.tab).hidden = !sel; } };
  for (const t of tabs) { t.addEventListener('click', () => tab(t.dataset.tab)); t.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.code]; if (!d) return; const o = tabs[(tabs.indexOf(t) + d + tabs.length) % tabs.length]; tab(o.dataset.tab); o.focus(); }); } tab('tabTech');

  /* --- 2. Mod --- */
  for (const b of document.querySelectorAll('#kinds button')) b.addEventListener('click', () => { on.play(b.dataset.play); go('setup'); });

  /* --- 3. Parkur / Ayar --- */
  $('spots').innerHTML = SPOTS.map(s => radio('spot', s.id, `<span><img src="img/spot-${s.id}.webp" alt="" width="320" height="180"><b>${s.name}</b><small>${s.note}</small></span>`)).join(''); $('spots').addEventListener('change', e => on.setup({ spot: e.target.value }));
  $('routes').innerHTML = ROUTES.map(r => radio('route', r.id, `<span><canvas width="368" height="196" data-route="${r.id}" aria-hidden="true"></canvas><b>${r.name}</b><small>${num(r.km, 1)} km</small></span>`)).join(''); $('routes').addEventListener('change', e => on.setup({ route: e.target.value }));
  $('racers').addEventListener('input', e => on.setup({ racers: +e.target.value })); $('laps').addEventListener('input', e => on.setup({ laps: +e.target.value })); $('mixes').addEventListener('change', e => on.setup({ mix: e.target.value === '1' })); $('routeMap').addEventListener('click', on.map);
  for (const [id, name] of [['levels', 'level'], ['nextLevels', 'nextLevel']]) { $(id).innerHTML = AI_DIFFICULTY_PROFILES.map(p => `<label class="level"><input type="radio" name="${name}" value="${p.id}"><span>${p.name}<small>${p.tag}</small></span></label>`).join(''); $(id).addEventListener('change', e => on.setup({ level: +e.target.value })); }
  let drawn = false; const web = roads.map(pathOf);
  /** Parkurların küçük resimleri: bütün yollar soluk, tur parlak; başlangıç kırmızı. Adım ilk açıldığında çizilir. */
  function previews() { if (drawn) return; drawn = true; for (const cv of document.querySelectorAll('[data-route]')) { const g = cv.getContext('2d'), { T, path } = routeShape(cv.dataset.route), W = cv.width, H = cv.height, x0 = Math.min(...T.px), x1 = Math.max(...T.px), z0 = Math.min(...T.pz), z1 = Math.max(...T.pz), k = Math.min((W - 60) / (x1 - x0), (H - 44) / (z1 - z0)); g.setTransform(k, 0, 0, k, W / 2 - (x0 + x1) / 2 * k, H / 2 - (z0 + z1) / 2 * k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3 / k; for (const p of web) g.stroke(p); g.strokeStyle = '#ffc27a'; g.lineWidth = 6 / k; g.stroke(path); const dot = (r, c) => { g.beginPath(); g.arc(T.px[0], T.pz[0], r / k, 0, 7); g.fillStyle = c; g.fill(); }; dot(10, '#fff'); dot(7, '#ff5b45'); } }

  /* --- Adımlar --- */
  function go(to, focus = true) {
    step = to; menu.dataset.step = to; const at = ORDER.indexOf(to); if (to === 'setup' && play === 'race') previews();
    for (const s of document.querySelectorAll('.step')) { const k = ORDER.indexOf(s.dataset.step), sel = s.dataset.step === to; s.classList.toggle('on', sel); s.classList.toggle('past', k >= 0 && k < at); s.inert = !sel; }
    for (const b of document.querySelectorAll('#steps button')) { const k = ORDER.indexOf(b.dataset.to); if (k === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('past', k >= 0 && k < at); b.disabled = !ready || k < 0 && to !== 'setup'; }
    menu.scrollTop = 0; on.step(to); if (focus) requestAnimationFrame(() => { if (!menu.inert) ({ car: $('next'), mode: document.querySelector(`#kinds [data-play=${play}]`), setup: $('go'), pause: $('pResume') })[to].focus({ preventScroll: true }); }); }
  const back = () => { const k = ORDER.indexOf(step); if (k > 0) go(ORDER[k - 1]); else if (paused) on.resume(); };
  for (const b of document.querySelectorAll('#steps button')) b.addEventListener('click', () => b.dataset.to === 'go' ? on.go() : go(b.dataset.to));
  $('next').addEventListener('click', () => go('mode')); for (const b of document.querySelectorAll('.back')) b.addEventListener('click', back);
  $('go').addEventListener('click', on.go); $('resume').addEventListener('click', on.resume); $('pResume').addEventListener('click', on.resume); $('pRestart').addEventListener('click', on.restart); $('pQuit').addEventListener('click', on.quit);

  /* --- Ayarlar / Kontroller --- */
  for (const id of ['prefsOpen', 'pPrefs']) $(id).addEventListener('click', () => prefs.showModal()); $('prefsClose').addEventListener('click', () => prefs.close()); prefs.addEventListener('click', e => { if (e.target === prefs) prefs.close(); });
  $('sound').addEventListener('change', e => on.muted(!e.target.checked)); $('music').addEventListener('change', e => on.music(e.target.checked));
  $('gfx').innerHTML = [['auto', 'Otomatik'], ...Object.entries(LEVELS).map(([id, q]) => [id, q.name])].map(([id, name]) => `<label class="mode"><input type="radio" name="gfx" value="${id}"><span>${name}</span></label>`).join(''); $('gfx').addEventListener('change', e => on.quality(e.target.value)); $('gfxNote').hidden = !software;

  /* GLB: kartla seçilir ya da pencerenin herhangi bir yerine bırakılır */
  $('glbPick').addEventListener('click', () => $('glb').click()); $('glb').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) on.file(f); }); $('glbFlip').addEventListener('click', on.flip); $('glbStock').addEventListener('click', on.stock);
  let depth = 0; const files = e => e.dataTransfer?.types.includes('Files'), over = v => $('drop').classList.toggle('on', v);
  addEventListener('dragenter', e => { if (files(e)) { e.preventDefault(); depth++; over(true); } }); addEventListener('dragover', e => { if (files(e)) e.preventDefault(); });
  addEventListener('dragleave', e => { if (files(e) && --depth <= 0) { depth = 0; over(false); } }); addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); depth = 0; over(false); const f = e.dataTransfer.files[0]; if (f) on.file(f); });

  return {
    get step() { return step; }, get prefsOpen() { return prefs.open; }, go, back,
    /** Enter: bir sonraki adım, son adımda başlat. */
    advance() { if (step === 'pause') on.resume(); else if (step === 'setup') on.go(); else go(ORDER[ORDER.indexOf(step) + 1]); },
    /** Kullanıcının modelinin durumu. */
    model({ name = '', note = '', busy = false, custom = false, error = false }) {
      $('glbName').textContent = busy ? 'Yükleniyor…' : custom && name ? name : 'GLB Yükle'; $('glbNote').textContent = note; $('glbNote').classList.toggle('warn', error); $('glbPick').disabled = busy; $('glbPick').classList.toggle('sel', custom); menu.classList.toggle('custom', custom); $('glbFlip').disabled = $('glbStock').disabled = busy; },
    /** opt: { paused: süren sürüşün üstünde, step } */
    show(visible, opt = {}) { menu.classList.toggle('off', !visible); menu.inert = !visible; if (!visible) { if (prefs.open) prefs.close(); document.activeElement?.blur(); return; } paused = !!opt.paused; $('resume').hidden = !paused || opt.step === 'pause'; menu.classList.toggle('paused', opt.step === 'pause'); if (opt.step) go(opt.step); },
    /** Yükleme ekranı dururken bütün adımları neredeyse saydam çizdirir: tarayıcı katmanları ilk tıklamada değil burada hazırlar. */
    prime(on) { menu.classList.toggle('prime', on); if (on) previews(); },
    ready() { ready = true; menu.classList.remove('load'); $('go').disabled = false; go('car'); },
    /** Duraklatma ekranındaki yarış özeti. */
    pauseNote(text) { $('pNote').textContent = text; },
    /** Mod, bölge ve yarış kurulumu. */
    setup(s, best) {
      play = s.play; menu.dataset.play = play; for (const b of document.querySelectorAll('#kinds button')) b.classList.toggle('sel', b.dataset.play === play); $('stepName').textContent = play === 'race' ? 'Parkur' : 'Bölge'; $('go').textContent = play === 'race' ? 'Yarışı Başlat' : 'Sürüşe Başla';
      pick('spot', s.spot); for (const n of ['level', 'nextLevel']) pick(n, s.level); pick('mix', +s.mix); $('levelNote').textContent = difficulty(s.level).note; if (play !== 'race') return;
      if (step === 'setup') previews(); const r = ROUTES.find(r => r.id === s.route), { T } = routeShape(s.route); pick('route', s.route); $('routeTitle').textContent = r.title; $('routeNote').textContent = r.note; $('routeBest').textContent = `Tur ${kmText(T.length)}, tırmanış ${Math.round(T.climb)} m. ${best ? `En iyi turun ${fmt(best)}.` : ''}`;
      $('racers').value = s.racers; $('racersVal').textContent = `Sen + ${s.racers - 1} rakip`; $('laps').value = s.laps; $('lapsVal').textContent = `${s.laps} tur, ${kmText(T.length * s.laps)}`; },
    /** Grafik kalitesi: seçim ve şu an kullanılan kademe. */
    quality(choice, level) { pick('gfx', choice); $('gfxName').textContent = choice === 'auto' ? `Şu an ${LEVELS[level].name.toLowerCase()}` : ''; $('gfxName').title = gpuName; document.body.classList.toggle('plain', level === 'low'); },
    /** Araç bölümünü ve sesi ayarlarla eşitler (kısayol tuşlarıyla da değişebilirler). */
    sync(s, record, ideal) {
      const c = CARS[s.car], t = c.stats, look = readLook(s[paintKey(s.car)], s.car); pick('car', s.car); if (s.car !== inView) { inView = s.car; document.querySelector(`input[name=car][value=${s.car}]`).parentElement.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } $('carName').textContent = c.name; $('carNote').textContent = c.note; $('credit').hidden = !c.credit; if (c.credit) { $('credit').textContent = c.credit.text; $('credit').href = c.credit.url; } const w = SOUND_CREDIT[s.car]; $('voiceCredit').hidden = !w; if (w) { $('voiceCredit').textContent = w.text; $('voiceCredit').href = w.url; }
      $('fPower').textContent = `${t.hp} bg`; $('fMass').textContent = `${c.phys.m.toLocaleString('tr')} kg`; $('fDrive').textContent = t.drive; $('fGears').textContent = `${c.phys.gears.length} ileri`; [...$('bars').children].forEach((e, k) => { const [, f, text] = BARS[k]; e.querySelector('u').style.width = `${Math.round(Math.max(.05, Math.min(1, f(t))) * 100)}%`; e.querySelector('b').textContent = text(t); });
      for (const c of COLORS) if (c.only) document.querySelector(`input[name=paint][value="${c.id}"]`).parentElement.hidden = c.only !== s.car; pick('mode', s.mode); pick('box', s.manual ? 'manual' : 'auto'); $('boxNote').textContent = s.manual ? 'E büyütür, Q küçültür. Geri vites için dur, R görünene kadar Q.' : 'Vitesi araba değiştirir. Sürerken B ile geçersin.'; pick('paint', look.color.id); pick('finish', look.finish.id); pick('pattern', look.pattern.id); pick('accent', look.accent.id); $('tabPaint').style.cssText = `--a:${look.color.sw};--b:${look.accent.sw}`; $('accentBox').classList.toggle('none', !!look.pattern.solo); $('accents').inert = !!look.pattern.solo; $('patternName').textContent = look.pattern.name; $('accentName').textContent = look.accent.name; $('modeNote').textContent = c.modes[s.mode].note; $('paintName').textContent = look.color.name; $('tabPaint').setAttribute('aria-label', lookName(look));
      $('ride').value = s.ride; $('rideVal').textContent = s.ride === 0 ? 'Standart' : `${s.ride > 0 ? '+' : '−'}${Math.abs(s.ride)} mm`; $('sound').checked = !s.muted; $('music').checked = s.music;
      $('recMode').textContent = `En iyi tur, ${MODES[s.mode].name}`; $('recLap').textContent = record.lap ? fmt(record.lap) : 'Henüz yok'; $('recSec').textContent = record.sectors.some(Boolean) ? record.sectors.map((t, i) => `S${i + 1} ${t ? fmt(t) : '–'}`).join('  ') + (ideal ? `  İdeal ${fmt(ideal)}` : '') : ''; },
  };
}
