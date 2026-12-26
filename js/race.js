/* Yarış yöneticisi: ızgara, geri sayım, tur ve kontrol noktaları, sıralama, farklar, bitiş. Ekrana dokunmaz; olayları on() ile bildirir. */
import { abs, floor, max, min, cos, hypot, mod } from './utils.js';
import { net } from './network.js';
import { getRoute, carLimits, speedProfile, routePilot, WIDE } from './routes.js';
import { Field, gridSlot, LIVERIES } from './rivals.js';
import { LEVELS } from './difficulty.js';

const STEP = 20, OFF = 22;                          // farkların ölçüldüğü aralık (m); rotadan kopma uzaklığı (m)
export const LIMITS = { racers: [2, 10], laps: [1, 5], level: LEVELS };

/** @param car oyuncunun aracı; on: { count(n), go(), gate(n, toplam), lap(n, süre, enIyi), finish(sıra), wrong(), lost(), hit(şiddet), next(kapı), place() } */
export function createRace(car, on) {
  let seed = 1, field = null, prof = null, profKey = '', left = 0, ghost = 0, wrong = 0, lost = 0; const q = {}, log = () => new Float32Array(Math.ceil(race.laps * race.T.length / STEP) + 2).fill(-1), HOLD = { up: 0, down: 0, steer: 0, hb: 1, park: true };
  const me = { me: true, name: 'Sen', dist: 0, o: 0, v: 0, i: 0 }, stamp = (r, before) => { for (let k = max(0, Math.ceil(before / STEP)); k <= floor(r.dist / STEP) && k < r.log.length; k++) if (k >= 0 && r.log[k] < 0) r.log[k] = race.time; };
  /** Oyuncunun aracını parkurdaki bir örneğe, yarış yönünde durur hâlde koyar. */
  function put(i, lat) { const { T } = race, x = T.px[i] - T.tz[i] * lat, z = T.pz[i] + T.tx[i] * lat; net.query(x, z, T.hint[i], q, T.py[i]); const R = q.road, dir = cos(T.yaw[i] - R.yaw[q.i]) > 0 ? 1 : -1; car.reset(q.s, R, dir, q.lat); car.x = x; car.z = z; car.yaw = T.yaw[i]; net.query(x, z, R.base + q.i, car.q, T.py[i]); car.hint = car.q.h; car.ground(); car.ySprung = car.y; car.savePrev(); on.place(); }
  const finishOne = (r, t) => { r.finish = t; r.laps.push(t - r.mark); r.best = min(r.best, ...r.laps); r.mark = t; };

  const race = { state: 'off', T: null, laps: 2, racers: 6, level: 3, mix: false, time: 0, me, gate: 0, get rivals() { return field ? field.cars : []; }, get active() { return this.state !== 'off'; }, get field() { return field; },
    start({ route, racers, laps, level, mix = false }) {
      this.route = route; this.T = getRoute(route); this.racers = racers; this.laps = laps; this.level = level; this.mix = mix; this.time = 0; this.gate = 0; left = 3.6; ghost = wrong = lost = 0; this.state = 'count'; this.told = 4;
      field = new Field(this.T, racers - 1, mix ? 1 + floor(Math.random() * 1e6) : seed++, level, car.spec.id, mix); field.setWet(0); for (const r of [me, ...field.cars]) Object.assign(r, { laps: [], best: Infinity, mark: 0, finish: 0, log: log() });
      const { T } = this, s = gridSlot(racers - 1), i = T.at(-Math.round(s.back / T.ds)), lat = s.side * min(2.1, (s.side > 0 ? T.wR : T.wL)[i] - WIDE); put(i, lat); Object.assign(me, { dist: -s.back, i, o: lat, v: 0 }); prof = null; },
    stop() { this.state = 'off'; field = null; },
    /** Yarış sürerken aracın girdisi: ızgarada beklenir, bitişten sonra otomatik sürücü devralır. null: oyuncu sürer. */
    input() { return this.state === 'count' ? HOLD : this.state === 'done' ? routePilot(car, this.T, me.i, this.profile(), .62) : null; },
    /** Oyuncunun aracına göre ideal hızlar (yoldaki okların rengi). */
    profile() { const k = car.spec.id + car.mode.id; if (!prof || profKey !== k) { profKey = k; prof = speedProfile(this.T, carLimits(car.spec, car.mode.id), this.T.kl, .92); } return prof; },
    /** R: en son bulunulan yere, ideal çizgiye döner. Yakında rakip varsa biraz geriye konur. */
    recover() { if (this.state !== 'run') return; const { T } = this; let i = me.i; for (let n = 0; n < 14; n++) { if (!field.cars.some(c => hypot(c.x - T.lx[i], c.z - T.lz[i]) < 8)) break; i = T.at(i - 3); } put(i, T.line[i]); ghost = 1.6; lost = wrong = 0; },

    /** @param dt oyun zamanı; wet: yoldaki su 0–1 */
    update(dt, wet) {
      if (this.state === 'off' || dt <= 0) return; const { T } = this, L = T.length, G = T.gates.length; field.setWet(wet);
      if (this.state === 'count') { left -= dt; const n = Math.ceil(left); if (n < this.told && n <= 3 && n > 0) { this.told = n; on.count(n); } if (left <= 0) { this.state = 'run'; on.go(); } }
      const run = this.state !== 'count'; if (run) this.time += dt;
      /* Oyuncunun parkurdaki yeri: önce yakın çevrede, kopmuşsa son geçilen ile sıradaki nokta arasında aranır; ileri sıçranamaz */
      const before = me.dist; let n = T.nearest(car.x, car.z, me.i - 12, 28); const next = this.gate, nextAt = (floor(next / G) * T.N + T.gates[next % G]) * T.ds; if (n.d > 30) { const a = next ? T.gates[(next - 1) % G] : T.at(-60), span = mod(T.gates[next % G] - a, T.N) || T.N; const w = T.nearest(car.x, car.z, a, span + 4); if (w.d < OFF) n = w; }
      const free = n.d < OFF; if (free) { const a = T.along(car.x, car.z, n.i); me.i = n.i; me.o = a.lat; let d = mod(a.s - me.dist + L / 2, L) - L / 2; me.dist += d; if (this.state === 'run' && next < this.laps * G + 1 && me.dist >= nextAt && !(me.finish)) { if (before < nextAt) this.pass(next, G); } if (this.state === 'run' && this.gate === next) me.dist = min(me.dist, nextAt); }
      const along = car.vx * T.tx[me.i] + car.vz * T.tz[me.i]; me.v = max(0, along); me.x = car.x; me.z = car.z; if (run && !me.finish) stamp(me, before);
      if (this.state === 'run') { lost = free ? 0 : lost + dt; wrong = free && along < -3 && car.gear > 0 ? wrong + dt : 0; if (lost > .6) on.lost(); else if (wrong > .7) on.wrong(); }
      /* Rakipler */
      ghost = max(0, ghost - dt); const was = field.cars.map(c => c.dist); field.step(dt, free && !ghost ? me : null, run, this.time); if (!ghost) { const h = field.touch(car); if (h > 1.2) on.hit(h); }
      field.cars.forEach((c, k) => { if (!run) return; stamp(c, was[k]); if (c.finish) return; const l = floor(c.dist / L); if (l > c.laps.length && c.dist > 0) { const t = this.time - (c.dist - l * L) / max(c.v, 1); if (l >= this.laps) finishOne(c, t); else { c.laps.push(t - c.mark); c.best = min(c.best, ...c.laps); c.mark = t; } } });
    },
    pass(n, G) { const t = this.time; this.gate = n + 1; on.next((n + 1) % G); if (n === 0) return; if (n % G) { on.gate(n % G, G - 1); return; }
      if (n / G >= this.laps) { finishOne(me, t); this.state = 'done'; on.finish(this.place); return; } me.laps.push(t - me.mark); me.mark = t; const best = me.laps.at(-1) < me.best; me.best = min(me.best, me.laps.at(-1)); on.lap(n / G, me.laps.at(-1), best && me.laps.length > 1); },

    /** Sıralama: önce bitirenler süreye göre, sonra yoldakiler gidilen yola göre. */
    order() { return [me, ...this.rivals].sort((a, b) => a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.dist - a.dist); },
    get place() { return this.order().indexOf(me) + 1; },
    get lap() { return Math.min(this.laps, me.laps.length + 1); },
    get remaining() { return max(0, this.laps * this.T.length - me.dist); },
    /** front ile rear arasındaki süre farkı (sn): rear'ın bulunduğu yerden front ne kadar önce geçti. */
    gap(front, rear) { if (front.finish && rear.finish) return rear.finish - front.finish; const k = floor(rear.dist / STEP), a = k >= 0 ? front.log[k] ?? -1 : -1, b = k >= 0 ? rear.log[k] ?? -1 : -1; return a < 0 || b < 0 ? abs(front.dist - rear.dist) / max(rear.v || 0, 12) : max(0, b - a); },
    color: r => r.me ? '#ff5b45' : LIVERIES[r.paint][1],
  };
  return race;
}
