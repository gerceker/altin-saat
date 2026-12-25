/* Yayanın içinden geçemeyeceği dikey nesneler (gövde, direk, ayak, kaya): 8 m'lik hücrelerde daireler. Çevreyi kuran modüller ekler, walker.js okur. */
const CELL = 8, cells = new Map(), key = (i, j) => i * 4096 + j;
/** @param r yarıçap (m) */
export function solid(x, z, r) { const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, z, r]); }
/** Noktanın çevresindeki dokuz hücrede fn(x, z, r) çağırır. */
export function eachSolid(x, z, fn) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = cells.get(key(i + a, j + b)); if (l) for (const s of l) fn(s[0], s[1], s[2]); } }
