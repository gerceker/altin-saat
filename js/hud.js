/* Sürüş ekranı: hız/devir göstergesi, tur ve sektör süreleri, mesajlar, radar. */
import { $, PI, hypot, sin, cos, abs, floor, clamp } from './utils.js';
import { CP_COUNT, CP_PER_SECTOR, SECTORS } from './track.js';
import { createRadar } from './radar.js';
import { kmText } from './map.js';

export const fmt = t => { const m = floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(3).padStart(6, '0'); };
const orDash = t => t ? fmt(t) : '–';
export const fmtDelta = d => (d < 0 ? '−' : '+') + abs(d).toFixed(2);

/** @param lit () => farlar açık mı */
export function createHud(car, lap, lit = () => false) {
  const shown = {}, set = (id, v, cls) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } if (cls !== undefined && shown[id + '.c'] !== cls) { shown[id + '.c'] = cls; $(id).className = cls; } };   // DOM'a yalnızca değişince yaz
  const radar = createRadar($('map'));
  let dial = 8000, warn = 7100, msgT = 0, msgKey = '', hudT = 0, deltaT = 0;

  { // Devir yayı
    const p = deg => [116 + 98 * cos(deg * PI / 180), 112 + 98 * sin(deg * PI / 180)].map(n => n.toFixed(1)).join(' '), d = `M${p(145)} A98 98 0 1 1 ${p(35)}`;
    for (const i of ['arcBg', 'arc', 'arcRed']) $(i).setAttribute('d', d); }
  $('cps').innerHTML = Array.from({ length: CP_COUNT }, (_, i) => `<i${i % CP_PER_SECTOR === 0 && i ? ' class="gap"' : ''}></i>`).join('');
  $('sectors').innerHTML = Array.from({ length: SECTORS }, (_, i) => `<span>S${i + 1}</span><b id="s${i}t">–</b><span id="s${i}b">–</span>`).join('');

  const hud = {
    radar,
    message(text, sub = '', cls = '', dur = 1.8) {
      const e = $('msg'), key = text + '|' + sub; if (key !== msgKey) { e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); } msgKey = key; }
      e.className = 'on ' + cls; msgT = dur; },
    /** Devir göstergesinin ölçeği ve kırmızı bölgesi. */
    setCar({ phys: P }) { dial = P.dial; warn = P.warn; const r = P.redline * .955 / dial * 100; $('arcRed').style.strokeDasharray = `0 ${r} ${100 - r} 0`; },
    /** Tur sayacından gelen olayı gösterir. */
    lapEvent(ev) {
      this.paintProgress(); if (ev.type === 'start') return;
      const cls = d => d === null ? '' : d <= 0 ? 'faster' : 'slower';
      if (ev.delta !== null) { set('tDelta', fmtDelta(ev.delta), cls(ev.delta)); deltaT = 4; }
      if (ev.type === 'lap') this.message(fmt(ev.time), ev.mixed ? 'Mod ya da araç değiştiği için kayda geçmedi' : ev.record ? 'En iyi tur' : `Tur tamamlandı, ${fmtDelta(ev.delta)}`, ev.record ? 'record' : '', 3.4);
      else if (ev.sector) this.message(`Sektör ${ev.sector.i + 1}: ${fmt(ev.sector.time)}`, ev.sector.delta === null ? '' : ev.sector.record ? `En iyi sektör, ${fmtDelta(ev.sector.delta)}` : fmtDelta(ev.sector.delta), ev.sector.record ? 'record' : cls(ev.sector.delta), 2.4);
      else this.message(`Kontrol noktası ${ev.n}/${CP_COUNT - 1}`, ev.delta === null ? fmt(ev.time) : fmtDelta(ev.delta), cls(ev.delta), 1.5); },
    paintProgress() { [...$('cps').children].forEach((e, i) => e.classList.toggle('done', lap.running && (lap.next === 0 || i < lap.next))); },
    setLabels({ mode, camera, muted }) { set('sMode', mode); set('sCam', camera); $('mute').textContent = muted ? 'Ses kapalı' : 'Ses açık'; $('mute').setAttribute('aria-pressed', String(muted)); },
    setFps(f) { set('sFps', String(Math.round(f))); },
    /** Ekranın alt ortasındaki kısa tuş ipucu; boşsa gizlenir. */
    prompt(text) { if (text) set('prompt', text); if (shown.hint !== text) { shown.hint = text; $('prompt').classList.toggle('on', !!text); } },
    /** @param me yaya modunda yaya: gösterge yerine yalnızca radar ve hedef tazelenir */
    update(dt, me = null) {
      if (msgT > 0 && (msgT -= dt) <= 0) { $('msg').classList.remove('on'); msgKey = ''; }
      if (deltaT > 0 && (deltaT -= dt) <= 0) set('tDelta', '', '');
      if (me) { if ((hudT += dt) < .033) return; const step = hudT; hudT = 0; set('goal', radar.target ? `Hedef ${kmText(hypot(radar.target.x - me.x, radar.target.z - me.z))}` : ''); radar.draw(car, lap.next, step, me); return; }
      const arc = $('arc').style; arc.strokeDasharray = `${clamp(car.rpm / dial * 100, 0, 100)} 200`; arc.stroke = car.rpm > warn ? '#ff5b45' : '#fff';
      if ((hudT += dt) < .033) return; const step = hudT; hudT = 0;
      set('spd', String(Math.round(abs(car.vf) * 3.6))); set('gear', car.engine === 'off' ? '–' : car.gear < 0 ? 'R' : !car.gear || !car.manual && car.speed < .4 && car.thr < .05 ? 'N' : String(car.gear)); set('box', `${car.engine === 'off' ? 'Motor kapalı' : car.manual ? 'Vitesli' : 'Otomatik'}${lit() ? ', far açık' : ''}`); set('rpm', Math.round(car.rpm / 50) * 50 + ' d/dk');
      const rec = lap.record, cur = lap.sector; set('tNow', fmt(lap.time)); set('tLap', lap.lap ? String(lap.lap) : '–'); set('tLast', orDash(lap.last)); set('tBest', orDash(rec.lap)); set('tIdeal', orDash(lap.ideal));
      for (let i = 0; i < SECTORS; i++) { // sürmekte olan sektör canlı sayar, bitenler sonucuna göre renklenir
        const r = lap.results[i]; if (i === cur) set(`s${i}t`, fmt(lap.time - lap.splits[i * CP_PER_SECTOR]), 'live'); else set(`s${i}t`, r ? fmt(r.time) : '–', !r ? '' : r.record ? 'record' : r.delta === null ? '' : 'slower');
        set(`s${i}b`, orDash(rec.sectors[i])); }
      const drift = car.vf > 6 && abs(car.vr) > 2.8; set('sState', car.water > .02 ? 'Sığ geçit' : car.handbrake ? 'El freni' : drift ? `Drift ${Math.round(abs(Math.atan2(car.vr, car.vf)) * 57.3)}°` : car.wheels.some(w => w.surf === 2) ? 'Yol dışı' : '');
      const pct = Math.round(Math.tan(car.gp) * 100 * (car.gear < 0 ? -1 : 1)), T = car.q.road; set('place', `${T.name}, ${Math.round(car.y)} m${abs(pct) > 1 ? `, %${abs(pct)} ${pct > 0 ? 'çıkış' : 'iniş'}` : ''}`); set('goal', radar.target ? `Hedef ${kmText(hypot(radar.target.x - car.x, radar.target.z - car.z))}` : '');
      radar.draw(car, lap.next, step);
    },
  };
  return hud;
}
