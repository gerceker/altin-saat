/* Ayarların ve rekorların tarayıcıda saklanması. Depolama kapalıysa oyun yine çalışır, yalnızca hatırlamaz. */
import { MODES } from './physics.js';
import { CARS, recordKey } from './cars.js';
import { PAINTS } from './carBuilder.js';
import { emptyRecord } from './lap.js';
import { CP_COUNT } from './track.js';
import { clamp } from './utils.js';

const KEY = 'altinSaat.v2', OLD_KEY = 'altinSaat.best';
const num = (x, d) => Number.isFinite(x) ? x : d;

/** Saklanan veriyi okur; eksik ya da bozuk alanları varsayılana çevirir. */
export function loadStore() {
  let raw = {}, old = 0;
  try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; old = +localStorage.getItem(OLD_KEY) || 0; } catch { /* depolama yok */ }
  const s = raw.settings || {}, records = {};
  for (const id of Object.keys(CARS).flatMap(c => Object.keys(MODES).map(m => recordKey(c, m)))) {
    const r = raw.records?.[id], e = emptyRecord();
    records[id] = r ? { lap: num(r.lap, 0), splits: Array.isArray(r.splits) && r.splits.length === CP_COUNT + 1 ? r.splits : null, sectors: e.sectors.map((_, i) => num(r.sectors?.[i], 0)) } : e;
  }
  if (old && !raw.records) records.sport.lap = old;                 // ilk sürümün en iyi turu Sport moduna taşınır
  return { records, settings: { mode: MODES[s.mode] ? s.mode : 'sport', car: CARS[s.car] ? s.car : 'f40', paint: CARS[s.car] ? clamp(num(s.paint, 0) | 0, 0, PAINTS.length - 1) : 0, ride: clamp(num(s.ride, 0), -40, 50), muted: !!s.muted, fullMap: !!s.fullMap, hour: clamp(num(s.hour, 17.5), 0, 24), rain: !!s.rain } };
}
export function saveStore(store) { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* yok say */ } }
