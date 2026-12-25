/* Başlangıç ekranı ve garaj: sürüş modu, kaplama, araç modeli (GLB), süspansiyon yüksekliği, ses. Aynı panel sürüş sırasında G ile açılır. */
import { $ } from './utils.js';
import { MODES } from './physics.js';
import { CARS } from './cars.js';
import { PAINTS } from './carBuilder.js';
import { fmt } from './hud.js';

/** @param on { car(id), mode(id), paint(i), ride(mm), muted(bool), go(), file(File), flip(), stock() } */
export function createMenu(on) {
  const radio = (name, value, label) => `<label class="${name}"><input type="radio" name="${name}" value="${value}">${label}</label>`;
  $('cars').innerHTML = Object.values(CARS).map(c => radio('car', c.id, `<span>${c.name}</span>`)).join(''); 
  $('cars').addEventListener('change', e => on.car(e.target.value));
  $('modes').innerHTML = Object.values(MODES).map((m, i) => radio('mode', m.id, `<span>${m.name}<kbd>${i + 1}</kbd></span>`)).join('');
  $('paints').innerHTML = PAINTS.map((p, i) => radio('paint', i, `<span style="background:${p.swatch}" title="${p.name}"></span><em class="sr">${p.name}</em>`)).join('');
  $('modes').addEventListener('change', e => on.mode(e.target.value));
  $('paints').addEventListener('change', e => on.paint(+e.target.value));
  $('ride').addEventListener('input', e => on.ride(+e.target.value));
  $('sound').addEventListener('change', e => on.muted(!e.target.checked));
  $('go').addEventListener('click', on.go);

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
      if (garage) { $('title').textContent = 'Garaj'; $('intro').textContent = 'Oyun duraklatıldı. Ayarlar hemen araca uygulanır.'; $('go').textContent = 'Sürüşe dön'; }
      if (visible) $('go').focus({ preventScroll: true }); else document.activeElement?.blur();
    },
    ready() { $('go').disabled = false; $('go').textContent = 'Sürüşe başla'; $('panel').hidden = false; $('go').focus({ preventScroll: true }); },
    /** Denetimleri ayarlarla eşitler (kısayol tuşlarıyla da değişebilirler). */
    sync(s, record, ideal) {
      const c = CARS[s.car]; $('carNote').textContent = c.note; document.querySelector(`input[name=car][value=${s.car}]`).checked = true;
      document.querySelector(`input[name=mode][value=${s.mode}]`).checked = true; document.querySelector(`input[name=paint][value="${s.paint}"]`).checked = true;
      $('modeNote').textContent = c.modes[s.mode].note; $('paintName').textContent = PAINTS[s.paint].name;
      $('ride').value = s.ride; $('rideVal').textContent = s.ride === 0 ? 'Standart' : `${s.ride > 0 ? '+' : '−'}${Math.abs(s.ride)} mm`; $('sound').checked = !s.muted;
      $('recMode').textContent = `${c.short} ${MODES[s.mode].name}`; $('recLap').textContent = record.lap ? fmt(record.lap) : 'Henüz yok';
      $('recSec').textContent = record.sectors.some(Boolean) ? record.sectors.map((t, i) => `S${i + 1} ${t ? fmt(t) : '–'}`).join('   ') + (ideal ? `   İdeal ${fmt(ideal)}` : '') : '';
    },
  };
}
