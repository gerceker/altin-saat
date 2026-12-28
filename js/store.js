/* Ayarların ve rekorların tarayıcıda saklanması. Depolama kapalıysa oyun yine çalışır, yalnızca hatırlamaz. */
import { MODES } from './physics.js';
import { CARS, recordKey, paintKey } from './cars.js';
import { readLook, writeLook } from './paints.js';
import { emptyRecord } from './lap.js';
import { CP_COUNT } from './track.js';
import { clamp } from './utils.js';
import { ROUTES } from './routes.js';
import { LIMITS } from './race.js';
import { spotOf } from './spots.js';
import { DEFAULT_LEVEL } from './difficulty.js';
import { CHOICES, LEVELS, GPU } from './quality.js';

/** Tur süreleri haritaya bağlıdır: yeni haritanın kaydı ayrıdır. Eski haritanın kaydına dokunulmaz, yalnızca ayarları devralınır. */
const KEY = 'altinSaat.ada', OLD_KEY = 'altinSaat.v2';
const num = (x, d) => Number.isFinite(x) ? x : d;

/** Saklanan veriyi okur; eksik ya da bozuk alanları varsayılana çevirir. */
export function loadStore() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY)) || { settings: JSON.parse(localStorage.getItem(OLD_KEY))?.settings }; } catch { /* depolama yok */ }
  const s = raw.settings || {}, records = {};
  for (const id of Object.keys(CARS).flatMap(c => Object.keys(MODES).map(m => recordKey(c, m)))) {
    const r = raw.records?.[id], e = emptyRecord();
    records[id] = r ? { lap: num(r.lap, 0), splits: Array.isArray(r.splits) && r.splits.length === CP_COUNT + 1 ? r.splits : null, sectors: e.sectors.map((_, i) => num(r.sectors?.[i], 0)) } : e;
  }
  const races = {}, whole = (x, d, [a, b]) => clamp(Math.round(num(x, d)), a, b); for (const r of ROUTES) races[r.id] = { lap: num(raw.races?.[r.id]?.lap, 0) };            // parkurdaki en iyi turun
  return { records, races, settings: { play: s.play === 'race' ? 'race' : 'free', spot: spotOf(s.spot).id, route: ROUTES.some(r => r.id === s.route) ? s.route : ROUTES[0].id, racers: whole(s.racers, 6, LIMITS.racers), laps: whole(s.laps, 2, LIMITS.laps), level: whole(s.level, DEFAULT_LEVEL, LIMITS.level), mix: !!s.mix, music: s.music !== false, rumble: s.rumble !== false, padSens: whole(s.padSens, 3, [1, 5]), quality: CHOICES.includes(s.quality) ? s.quality : 'auto', auto: s.gpu === GPU && LEVELS[s.auto] ? s.auto : '', gpu: GPU, mode: MODES[s.mode] ? s.mode : 'sport', car: CARS[s.car] ? s.car : 'f40', ...Object.fromEntries(Object.keys(CARS).map(c => [paintKey(c), writeLook(readLook(s[paintKey(c)], c))])), ride: clamp(num(s.ride, 0), -40, 50), muted: !!s.muted, fullMap: !!s.fullMap, manual: !!s.manual, hour: clamp(num(s.hour, 17.5), 0, 24), rain: !!s.rain } };
}
export function saveStore(store) { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* yok say */ } }
