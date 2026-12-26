/* Yarıştaki rakipler: parkur çizgisini izleyen hafif sürücüler. Tam araç fiziği yerine tur boyunca konum (dist), çizgiden yanal uzaklık (o) ve hız (v) taşırlar;
   sınırları oyuncunun lastik, güç ve sürükleme verilerinden gelir, bu sınırın ne kadarını kullandıkları difficulty.js'teki tablodan. Sahneyi bilmez. */
import { PI, sin, cos, abs, min, max, atan2, hypot, floor, clamp, lerp, smooth, damp, wrapPi, mod, rng } from './utils.js';
import { net } from './network.js';
import { overlap } from './obstacles.js';
import { CARS } from './cars.js';
import { carLimits, speedProfile, WIDE } from './routes.js';
import { difficulty } from './difficulty.js';

const NAMES = ['Deniz', 'Ekin', 'Umut', 'Derya', 'Toprak', 'Ege', 'Duru', 'Evren', 'Bora'];
/** Rakip boyaları: [ad, radar rengi, boya (doğrusal olmayan hex), metal payı]. Hepsi birbirinden kolay ayrılır. */
export const LIVERIES = [['Giallo Modena', '#f2c21a', 0xd9a400, .05], ['Blu Corsa', '#3f7fe0', 0x0b3f9c, .45], ['Bianco Avus', '#f4f4ee', 0xcfcfc8, .05], ['Verde', '#35a869', 0x0a5a30, .40], ['Nero', '#5b6068', 0x0a0b0d, .35], ['Arancio', '#ff8a2b', 0xc94a04, .25], ['Argento', '#b9c2cc', 0x8d949b, .80], ['Viola', '#a06be0', 0x35145c, .50], ['Azzurro', '#6fd0ec', 0x3b93b4, .30]];
/** Izgara: k. sıradaki aracın çizgiden uzaklığı (m) ve yanı. */
export const gridSlot = k => ({ back: 9 + k * 7.5, side: k & 1 ? 1 : -1 });
const LEN = 4.75, SIDE = 2.12;                       // iki aracın birbirine en çok yaklaşabildiği boy (uzun araçta kendi boyu) ve en
const K0 = c => c.kind.lim.mu * 9.81;                 // düz yolda tutunma ivmesi (m/sn²)
const q = {}, ob = { hx: 1, hz: 2.3, r: 2.6 };

export class Field {
  /** @param T parkur; count: rakip sayısı; level: zorluk 1–5; player: oyuncunun aracı. mix yanlışsa (adil) rakipler aynı sınıftandır (klass): F40 ve SF90 birbirine denk, Viper, Corvette, 360 Modena ve DB11 bir sınıftır, RX-7 ile RX-8 de öyle; Charger yalnızca kendi türüyle yarışır. Doğruysa (karma) garajdaki bütün araçlardan, güce bakmadan rastgele çekilir. */
  constructor(T, count, seed = 1, level = 3, player = 'f40', mix = false) {
    const r = this.rand = rng(seed * 7919 + 13), D = this.D = difficulty(level), paints = LIVERIES.map((_, i) => i), names = NAMES.slice(); for (const l of [paints, names]) for (let i = l.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    this.T = T; this.wet = -1; this.kinds = Object.values(CARS).filter(c => !c.off && (mix || c.klass === CARS[player].klass)).map(spec => ({ spec, lim: carLimits(spec) })); this.len = max(LEN, ...this.kinds.map(k => k.spec.box[1] + k.spec.box[2])); const { apex } = D; this.bend = T.kl.map((k, i) => lerp(T.curv[i], k, apex));      // sürülen çizginin eğriliği
    const bag = [], draw = () => { if (!bag.length) bag.push(...this.kinds); return bag.splice(floor(r() * bag.length), 1)[0]; };                    // torbadan çekiliş: sıra rastgele, ama ızgara tek araca yığılmaz
    this.cars = Array.from({ length: count }, (_, k) => { const slot = gridSlot(k), kind = mix ? draw() : this.kinds[(k + (seed & 1)) % this.kinds.length], i = T.at(-Math.round(slot.back / T.ds));
      return { k, name: names[k], paint: paints[k], kind, spec: kind.spec, pace: 1 - D.spread * (count > 1 ? k / (count - 1) : .4) - r() * .015, bias: (r() - .5) * (1.7 - D.apex), delay: .12 + r() * .35,       // öndekiler daha hızlıdır, oyuncu arkadan başlar
        dist: -slot.back, o: slot.side * min(2.1, (slot.side > 0 ? T.wR : T.wL)[i] - WIDE), ov: 0, v: 0, side: 0, stuck: 0, shove: 0, gas: 1, cut: 0, held: 0, think: 0, daze: 0, was: 0, slip: 0, slipT: 0, errIn: this.nextErr(r), guard: 0, guardO: 0, brake: false, thr: 0, twist: 0, twistV: 0, steer: 0, spin: 0, lean: 0, dive: 0, rpm: 1000, gear: 1, x: 0, y: 0, z: 0, yaw: T.yaw[i], gp: 0, gr: 0, i, near: true, hit: 0 }; });
    this.setWet(0); for (const c of this.cars) this.pose(c, 0, true);
  }
  /** Bir sonraki hataya kadar virajda geçecek süre (sn). */
  nextErr(r) { return 60 / this.D.err * (.35 + r() * 1.3); }
  /** Hız profilleri. Islakta viraj hızı ve fren gücü ayrı ayrı düşer: fren noktası öne gelir, viraja daha yavaş girilir. */
  setWet(w) {
    const step = Math.round(w * 4) / 4; if (step === this.wet) return; this.wet = step; const { D, T } = this, grip = lerp(1, D.wetGrip, step), bite = lerp(1, D.wetBrake, step);
    for (const k of this.kinds) { const top = k.lim.vmax * D.top; k.fast = speedProfile(T, k.lim, this.bend, D.corner * grip, D.brake, bite, top); k.off = speedProfile(T, k.lim, T.curv, D.corner * .92 * grip, D.brake, bite, top); }
  }
  /** Virajda ara sıra hata: geç kalan fren yüzünden dışarı açılma ya da gereksiz yavaşlama. */
  mistake(c, k, dt) {
    if (c.slipT > 0) { c.slipT -= dt; if (c.slipT <= 0) c.slip = 0; } else if (abs(k) > .008 && c.v > 9 && (c.errIn -= dt * (1 + .6 * this.wet)) <= 0) { const r = this.rand; c.errIn = this.nextErr(r); c.slipT = 1 + r() * 1.2; c.slip = r() < .7 ? (k > 0 ? 1 : -1) * this.D.errSize * (.6 + r() * .4) : 0; c.errs = (c.errs || 0) + 1; }
  }
  /** Savunma: arkadaki yaklaşırken onun tarafına tek bir hamle. Yan yana gelmişse kapı kapatılmaz. */
  defend(c, line, me, gap, dt) {
    const { D } = this; c.guard -= dt; if (c.guard > 0) return c.guardO; if (c.guard > -4) return 0; c.guardO = 0;
    const see = o => { const d = gap(c.dist, o.dist); if (o !== c && d > this.len + 2 && d < 20 && o.v > c.v - .5 && abs(o.o - line) > 1 && abs(o.o - line) < 5) { c.guard = 2.2; c.guardO = clamp((o.o - line) * D.defend, -2.2, 2.2); } }; for (const o of this.cars) see(o); if (me) see(me); return c.guardO;
  }

  /** @param me oyuncunun durumu { dist, o, v, x, z }; run: yarış başladı mı; time: başlangıçtan beri geçen süre */
  step(dt, me, run, time) {
    if (dt <= 0) return; const { T, cars, D } = this, L = T.length, gap = (a, b) => { const d = mod(a - b + L / 2, L) - L / 2; return d; };
    for (const c of cars) {
      if (!run || time < c.delay) { c.brake = true; c.thr = 0; this.pose(c, dt); continue; }
      const u = mod(c.dist, L) / T.ds, i = floor(u) % T.N, j = T.at(i + 1), f = u - floor(u), k0 = T.kl[i], lo = -T.wL[i] + WIDE, hi = T.wR[i] - WIDE, fit = x => lo > hi ? 0 : clamp(x, lo, hi); c.i = i; this.mistake(c, k0, dt);
      if (c.hit > 1 && c.hit > c.was) c.daze = max(c.daze, D.recover * clamp(c.hit / 4, .3, 1)); c.was = c.hit; c.daze = max(0, c.daze - dt);
      const load = min(1, c.v * c.v * abs(k0) / (K0(c) * D.corner)), wash = this.wet * load * (k0 > 0 ? 1 : -1), ideal = lerp(T.line[i], T.line[j], f) * D.apex, line = ideal + c.slip + wash * .35;   // ıslakta burun dışarı kaçar
      const pull = smooth(-6, 130, c.dist), straight = smooth(.012, .002, abs(k0)); let want = lerp(c.o, line + c.bias * straight, pull * .9 + .1), cap = 1e3;
      if (pull < .5) want = lerp(c.o, want, pull); else if (D.defend && abs(k0) < .02) want += this.defend(c, line, me, gap, dt);
      /* Önümüzdeki en yakın araç: yanından geçilecek yer varsa o yana kay, yoksa arkasında kal */
      let ahead = null, ad = 1e9; const near = (o, d) => { if (d > .5 && d < ad && d < (9 + max(0, c.v - o.v) * 1.9 + c.v * .12) * D.look && abs(o.o - want) < 2.5 && abs(o.o - c.o) < 5) { ad = d; ahead = o; } };
      for (const o of cars) if (o !== c) near(o, gap(o.dist, c.dist)); if (me) near(me, gap(me.dist, c.dist));
      c.shove = max(0, c.shove - dt);
      if (ahead && !c.shove) {
        const taken = x => { for (const o of cars) if (o !== c && o !== ahead) { const d = gap(o.dist, c.dist); if (d > -5.5 && d < ad + 5 && abs(o.o - x) < 2.2) return true; } if (me && me !== ahead) { const d = gap(me.dist, c.dist); if (d > -5.5 && d < ad + 5 && abs(me.o - x) < 2.2) return true; } return false; };
        /* İlerisi tıkalı şerit pahalıdır: usta sürücü trafiğin arasındaki açık yolu seçer */
        const queue = x => { let n = 0; if (D.hunt) for (const o of cars) if (o !== c && o !== ahead) { const d = gap(o.dist, c.dist); if (d > ad && d < ad + 34 && o.v < c.v + 3 && abs(o.o - x) < 2.2) n++; } return n * 2.2 * D.hunt; };
        const opt = [-1, 1].map(s => { const x = ahead.o + s * 2.65; return { s, x, ok: x >= lo - .05 && x <= hi + .05 && !taken(x), cost: abs(x - c.o) + abs(x - line) * .5 - (c.side === s ? 1.2 : 0) + queue(x) }; }).filter(p => p.ok).sort((a, b) => a.cost - b.cost)[0];
        /* Karar: acemi bir süre tereddüt eder ve sert virajda geçmeye kalkışmaz; başlanmış geçiş sürdürülür */
        c.think += dt; const go = opt && (c.side || ahead.v < 8 || c.think > D.commit && abs(k0) < D.dare); if (go) { want = opt.x; c.side = opt.s; } else c.side = 0;
        if (abs(ahead.o - c.o) < SIDE || !go) cap = max(ahead.v + (ad - this.len - 1.6 - (go ? 0 : D.follow * smooth(4, 20, c.v))) * (go ? 1.7 : 1.1), 0);
      } else { c.side = 0; c.think = max(0, c.think - dt * 2); }
      /* Yan yana giderken aradaki pay korunur */
      const beside = o => { const d = gap(o.dist, c.dist); if (abs(d) > this.len + .8 || abs(o.o - c.o) > 4) return; if (c.o < o.o) want = min(want, o.o - 2.45); else want = max(want, o.o + 2.45); };
      for (const o of cars) if (o !== c) beside(o); if (me) beside(me);
      want = fit(want); const reach = min(.5 + c.v * .085, 4.2); c.ov = damp(c.ov, clamp((want - c.o) * (c.daze ? .8 : 1.9), -reach, reach) + (abs(want - line) < 1 ? (T.line[j] - T.line[i]) * D.apex / T.ds * c.v * .95 * pull : 0), 7, dt); c.o += c.ov * dt;
      if (c.o < lo) { c.o = lo; c.ov = max(c.ov, 0); } else if (c.o > hi) { c.o = hi; c.ov = min(c.ov, 0); }
      /* Hız: çizgideyken ideal profil, çizgiden uzaktayken orta çizginin daha yavaş profili. Oyuncuyla fark açılınca tempo en çok D.band kadar oynar */
      const K = c.kind, a = K.fast[j], b = min(a, K.off[j]), pace = c.pace * (me ? 1 - D.band * clamp((c.dist - me.dist) / 500, -1, 1) : 1) * (c.slipT > 0 ? 1 - D.errSlow : 1) * (c.daze ? .9 : 1), top = min(lerp(a, b, smooth(.6, 3, abs(c.o - ideal))) * pace, cap);
      /* Gaz, frenden sonra yavaş yavaş açılır; vites büyütürken güç kısa süre kesilir; ıslakta teker daha erken boşa döner */
      const vi = min(120, max(0, Math.round(c.v))), slope = 9.81 * T.grade[i], g = K.lim.gear[vi]; c.held -= dt; c.cut = max(0, c.cut - dt); if (g > c.gear - 1 && c.thr === 1 && c.held <= 0) { c.cut = D.shift; c.held = 1.6; }
      const drive = K.lim.accel[vi] * D.power * (c.daze ? min(c.gas, .55) : c.gas) * (c.cut ? .2 : 1) * lerp(1, .5 + .5 * D.wetGrip, this.wet), pull0 = drive - slope * (slope > 0 ? D.climb : 1); let acc;
      if (c.v < top) { acc = min(pull0, (top - c.v) / dt); c.gas = min(1, c.gas + D.exit * dt); } else { acc = -min(K.lim.mu * 8.6 * lerp(1, D.wetBrake, this.wet) + max(slope, -3), (c.v - top) / dt); if (acc < -1.5) c.gas = .4; }
      if (this.wet) c.twistV += wash * (.8 + .8 * sin(time * 3.3 + c.k * 1.7)) * dt; c.v = max(0, c.v + acc * dt); c.brake = damp(+c.brake, acc < -2.2 ? 1 : 0, 14, dt); c.brake = c.brake > .5; c.thr = acc > .2 ? 1 : .25; c.acc = damp(c.acc || 0, clamp(acc, -11, 9), 7, dt);
      /* Önü kapalı kalan sürücü bir süre sonra araçları hafifçe iterek yol açar */
      c.stuck = c.v < 1.2 ? c.stuck + dt : 0; if (c.stuck > 2.2) { c.shove = 2.5; c.stuck = 0; }
      c.dist += c.v * dt / clamp(1 + T.curv[i] * c.o, .55, 1.6);
      this.pose(c, dt);
    }
    this.separate(dt);
  }

  /** Çizgi konumundan dünyadaki duruşa. Yakındakiler yüzeye dört noktadan oturur, uzaktakiler tek örnekten. */
  pose(c, dt, now = false) {
    const { T } = this, u = mod(c.dist, T.length) / T.ds, i = floor(u) % T.N, j = T.at(i + 1), f = u - floor(u), tx = lerp(T.tx[i], T.tx[j], f), tz = lerp(T.tz[i], T.tz[j], f), l = hypot(tx, tz), P = c.spec.phys; c.i = i; c.tx = tx / l; c.tz = tz / l;
    c.x = lerp(T.px[i], T.px[j], f) - c.tz * c.o; c.z = lerp(T.pz[i], T.pz[j], f) + c.tx * c.o;
    if (dt > 0) { c.twistV += (-c.twist * 34 - c.twistV * 7) * dt; c.twist = clamp(c.twist + c.twistV * dt, -.7, .7); c.hit = damp(c.hit, 0, 7, dt); }
    /* Burun, gidilen yöne (yol yönü + yana kayış) yumuşakça döner */
    const base = atan2(-c.tx, -c.tz), go = base - atan2(c.ov, max(c.v, 4)); c.head = now ? base : c.head + clamp(wrapPi(go - c.head), -.6, .6) * (1 - Math.exp(-10 * dt)); c.yaw = c.head + c.twist;
    if (c.near || now) { const sn = sin(c.yaw), cs = cos(c.yaw), at = (x, d) => net.query(c.x + cs * x - sn * d, c.z - sn * x - cs * d, T.hint[i], q, T.ly[i]).y, a = at(0, P.a), b = at(0, -P.b), e = at(-.8, 0), d = at(.8, 0); c.y = lerp(b, a, P.b / (P.a + P.b)); c.gp = Math.atan((a - b) / (P.a + P.b)); c.gr = Math.atan((d - e) / 1.6); }
    else { c.y = lerp(T.ly[i], T.ly[j], f); c.gp = Math.atan(T.grade[i]); c.gr = 0; }
    const k = T.kl[i]; c.steer = damp(c.steer, clamp(k * (P.a + P.b) * 1.35 - c.ov * .012, -.5, .5), now ? 1e3 : 9, dt || 1); c.lean = damp(c.lean, clamp(c.v * c.v * k, -13, 13), 5, dt); c.dive = damp(c.dive, c.acc || 0, 6, dt); c.spin = mod(c.spin + c.v / P.R * dt, 2 * PI);
    const g = c.kind.lim.gear[min(120, Math.round(c.v))], rpm = max(P.idle, c.v / P.R * P.gears[g] * P.final * 60 / (2 * PI)); c.gear = g + 1; c.rpm = dt > 0 ? damp(c.rpm, min(rpm, P.maxRpm), 16, dt) : rpm;
  }

  /** Rakipler birbirinin içine giremez: boylamasına ya da yanlamasına, hangisi azsa o yönde ayrılırlar. */
  separate() {
    const { T, cars } = this, L = T.length; for (let n = 0; n < 3; n++) for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) { const A = cars[a], B = cars[b], d = mod(B.dist - A.dist + L / 2, L) - L / 2, e = B.o - A.o, pl = this.len - abs(d), pw = SIDE - abs(e); if (pl <= 0 || pw <= 0) continue; const soft = p => min(p, .09);                    // derin girişte bile kare başına birkaç santim: araç sıçramaz
       
        if (pw < pl) { const s = e >= 0 ? 1 : -1, hitV = (A.ov - B.ov) * s; A.o -= s * soft(pw / 2); B.o += s * soft(pw / 2); if (hitV > 0) { A.ov -= s * hitV * .6; B.ov += s * hitV * .6; if (hitV > 1) { A.hit = B.hit = hitV; } } for (const c of [A, B]) { const lo = -T.wL[c.i] + WIDE - .2, hi = T.wR[c.i] - WIDE + .2; c.o = clamp(c.o, min(lo, 0), max(hi, 0)); } }
        else { const [F, R] = d >= 0 ? [B, A] : [A, B]; F.dist += soft(pl * .35); R.dist -= soft(pl * .65); const dv = R.v - F.v; if (dv > 0) { R.v -= dv * .7; F.v += dv * .3; if (dv > 1.5) R.hit = F.hit = dv; } } }
    }

  /** Oyuncunun aracıyla temas: iki kütleli itme. Hız, konum ve dönüş iki araca da yansır; dönen sayı çarpışmanın şiddetidir (m/s). */
  touch(car, limit = 1) {
    let hard = 0; const [w, nose, tail] = car.corners.extent, P = car.P;
    for (const c of this.cars) { if (abs(c.x - car.x) > 7 || abs(c.z - car.z) > 7 || abs(c.y - car.y) > 2) continue; const [cw, cf, cr] = c.spec.corners, s = sin(c.yaw), k = cos(c.yaw), m = (cf - cr) / 2; ob.x = c.x - s * m; ob.z = c.z - k * m; ob.c = k; ob.s = s; ob.hx = cw; ob.hz = (cf + cr) / 2; ob.r = hypot(ob.hx, ob.hz);
      const h = overlap(ob, car.x, car.z, car.yaw, w, nose, tail); if (!h) continue; const { nx, nz } = h, mass = c.spec.phys.m, share = mass / (mass + P.m), push = h.pen * limit; car.x += nx * push * share; car.z += nz * push * share; const back = push * (1 - share), Tn = nx * c.tx + nz * c.tz, Nn = -nx * c.tz + nz * c.tx; c.dist -= Tn * back; c.o -= Nn * back;
      const rx = h.px - car.x, rz = h.pz - car.z, vx = c.tx * c.v - c.tz * c.ov, vz = c.tz * c.v + c.tx * c.ov, pvx = car.vx + car.yawRate * rz - vx, pvz = car.vz - car.yawRate * rx - vz, vn = pvx * nx + pvz * nz; if (vn >= 0) continue;
      const rn = rz * nx - rx * nz, qx = h.px - c.x, qz = h.pz - c.z, rm = qz * nx - qx * nz, I2 = c.spec.phys.Iz, J = -1.16 * vn / (1 / P.m + rn * rn / P.Iz + 1 / mass + rm * rm / I2), sx = -nz, sz = nx, vt = pvx * sx + pvz * sz, Jt = clamp(-vt * P.m * .2, -.16 * J, .16 * J);
      car.vx += (nx * J + sx * Jt) / P.m; car.vz += (nz * J + sz * Jt) / P.m; car.yawRate += rn * J / P.Iz * .5; const dx = -(nx * J + sx * Jt) / mass, dz = -(nz * J + sz * Jt) / mass; c.v = max(0, c.v + dx * c.tx + dz * c.tz); c.ov = clamp(c.ov - dx * c.tz + dz * c.tx, -5, 5); c.twistV = clamp(c.twistV - rm * J / I2 * .55, -2.4, 2.4);
      c.hit = max(c.hit, -vn); hard = max(hard, -vn); }
    if (hard) car.hit = max(car.hit, hard); return hard;
  }
}
