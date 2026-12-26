/* Hava ve saat paneli: Güneşli/Yağmurlu anahtarı, 00:00–24:00 sürgüsü ve hazır saatler. Menüde ayar adımının içinde, serbest sürüşte ekranın üstünde durur; yarışta görünmez. */
import { $, abs } from './utils.js';
import { PRESETS } from './atmosphere.js';

export const clock = h => { const m = Math.round(h * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

/** @param on { rain(bool), hour(saat, surukleme) }; @param isDriving sürüşte odak bırakılır ki yön tuşları arabada kalsın */
export function createSkyPanel(on, isDriving) {
  const release = e => { if (isDriving()) e.currentTarget.blur(); }, s = $('hour');
  $('presets').innerHTML = PRESETS.map(([n, h]) => `<button type="button" data-h="${h}">${n}</button>`).join('');
  for (const b of $('presets').children) b.addEventListener('click', e => { on.hour(+b.dataset.h, false); release(e); });
  for (const b of $('wx').children) b.addEventListener('click', e => { on.rain(b.dataset.w === 'rain'); release(e); });
  s.addEventListener('input', () => on.hour(+s.value, true)); s.addEventListener('change', release); s.addEventListener('pointerup', release);
  $('sky').hidden = false;
  return { sync({ hour, rain }) {
    s.value = hour; s.setAttribute('aria-valuetext', clock(hour)); $('hourVal').textContent = clock(hour);
    for (const b of $('presets').children) b.setAttribute('aria-pressed', String(abs(b.dataset.h - hour) < .01)); for (const b of $('wx').children) b.setAttribute('aria-pressed', String((b.dataset.w === 'rain') === rain)); },
    place(driving) { const e = $('sky'); e.classList.toggle('drive', driving); if (driving) $('atlas').before(e); else $('skyDock').append(e); } };
}
