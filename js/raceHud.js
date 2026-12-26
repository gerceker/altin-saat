/* Yarış göstergesi, geri sayım ve sonuç ekranı. Yalnızca yazar; yarışın durumu race.js'tedir. */
import { $, abs } from './utils.js';
import { fmt } from './hud.js';
import { kmText } from './map.js';
import { difficulty, levelText } from './difficulty.js';

const row = r => r.me ? ' class="me"' : '', short = t => (t < 0 ? '−' : '+') + (abs(t) < 60 ? abs(t).toFixed(1).replace('.', ',') : fmt(abs(t)).slice(0, -2));
export function createRaceHud(race, on) {
  const shown = {}, set = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }, html = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).innerHTML = v; } }; let wait = 0, countT = 0, open = false;
  $('rAgain').addEventListener('click', on.again); $('rFree').addEventListener('click', on.free); $('rMenu').addEventListener('click', on.menu);
  const api = { get open() { return open; },
    show(v) { $('hud').classList.toggle('race', v); if (!v) { this.results(false); $('count').className = ''; } wait = 0; },
    count(n) { const e = $('count'); e.textContent = n || 'GO'; e.className = ''; void e.offsetWidth; e.className = n ? 'on' : 'on go'; countT = n ? 1.1 : 1; },
    results(v) { if (open === v) return; open = v; $('result').hidden = !v; $('hud').classList.toggle('done', v); if (v) { shown.rRows = null; requestAnimationFrame(() => $('rAgain').focus({ preventScroll: true })); } },
    update(dt) {
      if (countT > 0 && (countT -= dt) <= 0) $('count').className = ''; if (!race.active || (wait -= dt) > 0) return; wait = .1;
      const list = race.order(), me = race.me, at = list.indexOf(me), lead = list[0];
      set('rPos', String(at + 1)); set('rOf', `/${list.length}`); set('rLevel', difficulty(race.level).name); set('rLap', `${race.lap}/${race.laps}`); set('rTime', fmt(me.finish || race.time)); set('rLeft', kmText(race.remaining)); set('rBest', me.best < Infinity ? fmt(me.best) : '–');
      const A = list[at - 1], B = list[at + 1], go = race.time > 0; html('rGaps', `<span>${A ? `Önde ${A.name}` : 'Önde kimse yok'}</span><b>${A && go && me.dist > 0 ? short(-race.gap(A, me)) : ''}</b><span>${B ? `Arkada ${B.name}` : 'Arkada kimse yok'}</span><b>${B && go && B.dist > 0 ? short(race.gap(me, B)) : ''}</b>`);
      html('rBoard', list.map((r, k) => `<li${row(r)}><i style="background:${race.color(r)}"></i><span>${k + 1}</span><b>${r.name}</b><em>${!go || r.dist < 0 ? '' : k ? short(race.gap(lead, r)) : r.finish ? 'Bitti' : 'Lider'}</em></li>`).join(''));
      if (!open) return; set('rTitle', me.finish ? at ? `${at + 1}. oldun` : 'Kazandın' : ''); set('rNote', `${race.T.name} parkur, ${race.laps} tur, ${kmText(race.T.length * race.laps)}. Zorluk: ${levelText(race.level)}, ${race.mix ? 'karma' : 'adil'} yarış. ${list.every(r => r.finish) ? 'Yarış tamamlandı.' : 'Rakipler hâlâ yolda; süreler geldikçe yazılır.'}`);
      const top = Math.min(...list.map(r => r.best)); html('rRows', list.map((r, k) => `<tr${row(r)}><td>${k + 1}</td><td><i style="background:${race.color(r)}"></i>${r.name}</td><td>${on.carOf(r)}</td><td>${r.finish ? fmt(r.finish) : 'Yolda'}</td><td>${r.finish ? k ? short(r.finish - lead.finish) : '–' : ''}</td><td${r.best === top ? ' class="record"' : ''}>${r.best < Infinity ? fmt(r.best) : '–'}</td></tr>`).join(''));
    } };
  return api;
}
