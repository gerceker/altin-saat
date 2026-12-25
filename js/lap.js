/* Tur, kontrol noktası ve sektör zamanlaması. Ekrana dokunmaz; olay döndürür. Rekorlar sürüş moduna göre ayrı tutulur. */
import { mod } from './utils.js';
import { track, checkpoints, CP_COUNT, CP_PER_SECTOR, SECTORS } from './track.js';

/** splits[n]: en iyi turda n. noktaya varış süresi (splits[CP_COUNT] = tur). sectors: her sektörün şimdiye kadarki en iyisi. */
export const emptyRecord = () => ({ lap: 0, splits: null, sectors: Array(SECTORS).fill(0) });

export class LapTimer {
  /** @param records mod kimliği → kayıt; @param onRecord kayıt değişince çağrılır (kalıcı saklama için) */
  constructor(records, mode, onRecord = () => {}) { this.records = records; this.mode = mode; this.onRecord = onRecord; this.arm(0); }
  get record() { return this.records[this.mode]; }
  /** Teorik en iyi: en iyi sektörlerin toplamı. */
  get ideal() { const s = this.record.sectors; return s.every(Boolean) ? s.reduce((a, b) => a + b, 0) : 0; }
  get sector() { return this.running ? Math.floor((this.next === 0 ? CP_COUNT - 1 : this.next - 1) / CP_PER_SECTOR) : -1; }

  /** Yeni oturum: çizgiden ilk geçiş turu başlatır. */
  arm(s) { this.lap = 0; this.next = 0; this.time = 0; this.last = 0; this.running = false; this.mixed = false; this.splits = [0]; this.results = []; this.prevS = s; }
  /** Araç ışınlandığında (R) çizgi geçişi sayılmasın. */
  sync(s) { this.prevS = s; }
  /** Tur ortasında mod değişirse o tur kayda geçmez: modlar arası süreler karışmasın. */
  setMode(id) { if (id === this.mode) return; this.mode = id; if (this.running) this.mixed = true; }

  /** Her fizik adımında çağrılır. Bir nokta geçildiyse olay döner, yoksa null. */
  update(dt, s) {
    if (this.running) this.time += dt;
    const L = track.length, rel = x => mod(x - checkpoints[this.next] + L / 2, L) - L / 2, before = rel(this.prevS), after = rel(s); this.prevS = s;
    if (!(before < 0 && after >= 0 && after < 20)) return null;

    if (!this.running) { this.startLap(); return { type: 'start' }; }
    const n = this.next === 0 ? CP_COUNT : this.next, rec = this.record, time = this.time, ev = { type: 'cp', n, time, delta: rec.splits && !this.mixed ? time - rec.splits[n] : null };
    this.splits[n] = time;

    if (n % CP_PER_SECTOR === 0) {
      const i = n / CP_PER_SECTOR - 1, t = time - this.splits[n - CP_PER_SECTOR], best = rec.sectors[i], record = !this.mixed && (!best || t < best);
      ev.sector = { i, time: t, delta: best && !this.mixed ? t - best : null, record }; this.results[i] = ev.sector;
      if (record) { rec.sectors[i] = t; this.onRecord(); }
    }
    if (n === CP_COUNT) {
      ev.type = 'lap'; ev.mixed = this.mixed; ev.delta = rec.lap && !this.mixed ? time - rec.lap : null; ev.record = !this.mixed && (!rec.lap || time < rec.lap); this.last = time;
      if (ev.record) { rec.lap = time; rec.splits = this.splits.slice(); this.onRecord(); }
      this.startLap();
    } else this.next = (this.next + 1) % CP_COUNT;
    return ev;
  }
  startLap() { this.running = true; this.time = 0; this.lap++; this.next = 1; this.mixed = false; this.splits = [0]; }
}
