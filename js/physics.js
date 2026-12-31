/* Araç fiziği: 4 tekerlekli, birleşik kaymalı lastik modeli; sabit 1/240 s adımla çağrılır. Sahneyi bilmez.
   Gövdenin yunuslama ve yatması altındaki yüzeyin normalinden gelir; ağırlığın yüzeye paralel bileşeni (m·g·sin θ) aracı yokuş aşağı çeker.
   Yerel eksenler: ileri = -Z, sağ = +X, yukarı = +Y. Pozitif yaw ve direksiyon = sola. */
import { PI, sin, cos, abs, min, max, hypot, sqrt, atan2, exp, sign, floor, clamp, lerp, smooth, damp, approach, wrapPi, mod, curve } from './utils.js';
import { track, START_S } from './track.js';
import { net, nearDeck } from './network.js';
import { obstaclesAt, overlap } from './obstacles.js';
import { dirtHeight } from './dirt.js';

const G = 9.81;
export const PHYS = {
  m: 1380, Iz: 2050, a: 1.25, b: 1.40, tw: 1.62, h: .46, R: .34, Iw: 1.4,  // kütle, yaw ataleti, aks konumları, iz, ağırlık merkezi, teker
  loadSens: .16, kPeak: .11,                                                               // lastik: yük duyarlılığı, en çok tuttuğu kayma oranı
  drag: .48, down: .95, roll: .013,
  gears: [3.25, 2.15, 1.58, 1.22, .98, .81], rev: 3.1, final: 3.55, idle: 950, redline: 7600, maxRpm: 7900, dial: 8000, warn: 7100,
  upClimb: 7350, downGas: [5600, 5900], downLift: [4100, 5300], shift: [.14, .10],         // otomatik vites: yokuşta büyütme devri, gazda ve gaz kesikken küçültme devirleri (düz, yokuş), geçiş süreleri
  torque: curve([[0, 260], [1500, 400], [3000, 510], [4800, 570], [6300, 540], [7600, 450], [8200, 300]]),   // Nm
};

/** Sürüş modları. Lastik: muF/muR = ön/arka tutunma, aPeak = tepe kayma açısı (rad), C = eğri biçimi (büyüdükçe kayınca tutunma daha çok düşer).
    Diferansiyel: front = ön aksa giden tork payı, diffPreload (Nm) + diffLock × tork = arka tekerleri birbirine bağlayan en büyük kilit torku. */
export const MODES = {
  comfort: { id: 'comfort', name: 'Comfort', note: 'Dört çeker, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.',
    muF: 1.14, muR: 1.27, aPeak: .150, C: 1.34, front: .45, diffPreload: 0, diffLock: 0, power: .80, throttleRate: 2.8, shiftUp: 6200,
    tcs: .09, esp: 4800, counter: .7, steerLock: .56, beta: [.25, .60], susp: 9, damp: .42, pitch: 1.35, roll: 1.4 },
  sport: { id: 'sport', name: 'Sport', note: 'Arka ağırlıklı dört çeker, %35 kilitli diferansiyel, en yüksek tutunma.',
    muF: 1.27, muR: 1.33, aPeak: .135, C: 1.42, front: .30, diffPreload: 60, diffLock: .35, power: 1, throttleRate: 5, shiftUp: 7250,
    tcs: .13, esp: 3400, counter: .8, steerLock: .62, beta: [.40, .85], susp: 12.5, damp: .52, pitch: .9, roll: .85 },
  drift: { id: 'drift', name: 'Drift', note: 'Arkadan itiş, %90 kilitli diferansiyel, kaygan arka lastik. Yardım yalnızca düz kalkışta.',
    muF: 1.28, muR: 1.02, aPeak: .150, C: 1.28, front: 0, diffPreload: 350, diffLock: .9, power: 1.05, throttleRate: 7, shiftUp: 7300,
    tcs: .15, tcsStraight: true, esp: 500, counter: 1.15, steerLock: .80, beta: [.50, .95], susp: 11, damp: .45, pitch: 1.1, roll: 1.15 },
};
/** Yerleşik ilk araç. Diğerleri cars.js'te, aynı alanlarla. corners: çarpışma köşeleri; box: yayanın ve yağmurun çevresinden dolaştığı kutu (yarı en, ön, arka); door: kapı önü (yana, öne). */
export const F40 = { id: 'f40', phys: PHYS, modes: MODES, corners: [.93, 2.12, 2.27], box: [1.0, 2.2, 2.3], door: [1.75, .10] };
/** Sadeleştirilmiş Pacejka: tepe x=1'de 1.0; sonrasında C'ye bağlı olarak azalır. */
const tyreCurve = (x, C, tanPeak) => sin(C * Math.atan(tanPeak * x));

export class Car {
  constructor() {
    this.wet = 0;                                              // yoldaki su 0–1; yalnızca P.wet tanımlı araçların tutunmasını düşürür
    // Teker sırası: ön-sol, ön-sağ, arka-sol, arka-sağ (x = sağa, f = öne)
    this.wheels = [1, 1, 0, 0].map(front =>
      ({ x: 0, f: 0, front: front > 0, water: 0, bump: 0, soil: 0, step: 0, dy: 0, w: 0, spin: 0, slide: 0, rho: 0, kappa: 0, px: 0, pz: 0, py: 0, surf: 0, q: {} }));
    this.q = {}; this.cq = {}; this.hint = -1; this.torque = [0, 0, 0, 0];
    this.engine = 'on'; this.manual = false; this.ignT = 0;                                    // engine: on | crank (marş) | off; manual: vitesi sürücü değiştirir
    this.rideHeight = 0; this.setCar(F40);
    this.reset(START_S - 40);
  }
  /** Aracı değiştirir: gövde, akslar, güç ve modlar. Konum ve hız korunur. */
  setCar(spec) { const P = this.P = spec.phys, t = P.tw / 2, [w, f, r] = spec.corners; this.spec = spec; this.wheels.forEach((o, i) => { o.x = i & 1 ? t : -t; o.f = o.front ? P.a : -P.b; }); this.corners = [[-w, f], [w, f], [-w, -r], [w, -r]]; this.corners.extent = [w, f, r]; if (this.gear > P.gears.length) this.gear = P.gears.length; this.setMode(this.mode?.id || 'sport'); }
  setMode(id) { this.mode = this.spec.modes[id]; this.tanPeak = Math.tan(PI / 2 / this.mode.C); }
  /** Süspansiyon yüksekliği (m, 0 = standart). Alçalınca ağırlık merkezi iner, yük transferi ve yatma azalır, yere basma kuvveti artar. */
  setRideHeight(m) { this.rideHeight = clamp(m, -.04, .05); }

  /** Aracı verilen yol konumuna durur halde yerleştirir; dir −1 ise yolun ters yönüne bakar. */
  reset(s, road = track, dir = 1, lat = null) {
    const i = road.idx(s), side = lat ?? laneAt(road, i, dir);                      // bölünmüş yolda ve şehirde sağ şerit; eski yollarda orta çizgi
    this.x = road.px[i] - road.tz[i] * side; this.z = road.pz[i] + road.tx[i] * side; this.yaw = road.yaw[i] + (dir < 0 ? PI : 0); this.y = road.py[i] + road.bank[i] * side;
    this.vx = this.vz = this.yawRate = this.vf = this.vr = this.speed = 0;
    this.steerIn = this.steer = this.thr = this.brk = this.hbTime = 0;
    this.gear = 1; this.rpm = this.engine === 'on' ? this.P.idle : 0; this.shiftT = this.cut = this.flare = 0; this.diffT = 0; this.braking = false; this.handbrake = false;
    this.af = this.ar = 0;                                    // anlık ivme (öne / sağa)
    this.sf = this.sfV = this.sr = this.srV = 0;              // süspansiyonun gecikmeli takip ettiği ivme
    this.gp = this.gr = 0; this.hit = 0; this.rough = 0; this.contact = false;
    this.n = { x: 0, y: 1, z: 0 }; this.up = 1;               // zemin normali (dünya) ve cos θ
    this.body = [0, 0, 0]; this.bodyV = [0, 0, 0];             // toprak yolda gövdenin süspansiyonla sallanışı: yükseklik, baş-kıç, sağ-sol (m)
    this.heave = this.heaveV = 0; this.press = 1;             // gövdenin yola göre dikey oynaması; tekerleri yere bastıran ivme / g
    this.strain = this.load = 0; this.water = 0; this.bridge = false; this.thump = 0; this.panel = 0;
    for (const w of this.wheels) w.w = w.slide = w.rho = w.kappa = w.water = w.bump = w.soil = w.step = w.dy = 0;
    net.query(this.x, this.z, road.base + i, this.q, this.y); this.hint = this.q.h;
    this.ground(); this.ySprung = this.y; this.savePrev();
  }
  savePrev() { this.prev = { x: this.x, y: this.y, z: this.z, yaw: this.yaw, gp: this.gp, gr: this.gr, sf: this.sf, sr: this.sr, heave: this.heave }; }

  /** Kontak: çalışan motoru durdurur, duranı marşla çalıştırır. */
  toggleEngine() { if (this.engine === 'off') { this.engine = 'crank'; this.ignT = .75; } else this.engine = 'off'; return this.engine; }
  /** Motoru marşsız, hemen çalışır duruma getirir (sürüş ve yarış başlangıcı). */
  ready() { if (this.engine !== 'on') { this.engine = 'on'; this.rpm = this.P.idle; } }
  /** Elle vites: d = 1 büyütür, −1 küçültür; sıra R, N, 1, 2… Dönüş: boş ya da değişmeme nedeni ('top', 'low', 'rev': devir sınırı aşılır, 'stop': önce durmalı). */
  shift(d) {
    const P = this.P, n = P.gears.length, g = this.gear, v = this.vf, rpmAt = k => abs(v) / P.R * P.gears[k - 1] * P.final * 60 / (2 * PI);
    if (d > 0) {
      if (g >= n) return 'top'; if (g === 0 && v < -2) return 'stop';
      let k = g + 1; if (g === 0) while (k < n && rpmAt(k) > P.redline) k++;                 // boşta hızlanmışsa hıza uyan vites girer
      this.gear = k;
    } else {
      if (g < 0) return 'low'; if (g === 1 && v > 3 || g === 0 && v > 1) return 'stop'; if (g > 1 && rpmAt(g - 1) > P.redline) return 'rev';
      this.gear = g - 1;
    }
    this.shiftT = P.shift[d > 0 ? 0 : 1]; return '';
  }

  /** Vites mantığı: devir eşiklerine göre otomatik; dururken S geri vitese, W ileri vitese alır.
      Gazla tırmanırken vites geç büyür, erken küçülür; gaz kesikken yokuş aşağı düşük vites tutulur ve motor freni hissedilir. */
  gearbox(dt, inp, wheelW) {
    const P = this.P;
    if (this.engine === 'crank' && (this.ignT -= dt) <= 0) { this.engine = 'on'; this.flare = 1; }
    if (this.engine !== 'on') {                                                                // motor kapalı: aktarma boşta, araba yuvarlanır
      const crank = this.engine === 'crank'; this.rpm = damp(this.rpm, crank ? 230 + 60 * sin(this.ignT * 70) : 0, crank ? 14 : 3.5, dt); this.shiftT = 0; this.strain = damp(this.strain, 0, 5, dt); this.load = 0; return 0; }
    this.flare = max(0, this.flare - dt * 2);                                                  // ilk çalışmada devir kısa süre yükselir
    if (this.manual) this.cut = max(0, this.cut - dt); else { this.cut = 0; if (this.gear === 0) this.gear = 1; }
    if (this.manual) { /* vitesi shift() değiştirir */ }
    else if (this.gear > 0 && inp.down > .1 && inp.up < .1 && this.vf < .6) this.gear = -1;
    else if (this.gear < 0 && inp.up > .1 && this.vf > -.6) this.gear = 1;
    this.shiftT = max(0, this.shiftT - dt);
    const M = this.mode, grade = sin(this.gp), climb = smooth(.025, .10, grade) * smooth(.3, .8, this.thr), hold = smooth(-.02, -.08, grade) * smooth(.3, .05, this.thr);
    const upAt = lerp(M.shiftUp, max(M.shiftUp, P.upClimb), climb), downAt = this.thr > .5 ? lerp(...P.downGas, climb) : lerp(...P.downLift, hold);
    const toRpm = r => abs(wheelW) * r * P.final * 60 / (2 * PI);
    if (this.gear > 0 && !this.shiftT && !this.manual) {
      const g = this.gear, rpm = toRpm(P.gears[g - 1]), road = abs(this.vf) / P.R * P.gears[g - 1] * P.final * 60 / (2 * PI);
      // Yukarı vites yol hızına da bakar: yalnızca patinajla vites büyümesin
      if (rpm > upAt && road > upAt * lerp(.72, .86, climb) && g < P.gears.length) { this.gear++; this.shiftT = P.shift[0]; }
      else if (g > 1 && toRpm(P.gears[g - 2]) < downAt) { this.gear--; this.shiftT = P.shift[1]; }
    }
    if (this.gear === 0) {                                                                     // boş vites: motor yüksüz devirlenir, sınırda gaz kesilir
      if (this.rpm > P.redline) this.cut = .07;
      const goal = this.cut ? P.redline - 900 : P.idle * (1 + this.flare * .9) + this.thr * (P.maxRpm * 1.08 - P.idle);
      this.rpm = damp(this.rpm, goal, goal > this.rpm ? 4.5 : this.cut ? 9 : 2.4, dt); this.strain = damp(this.strain, 0, 5, dt); this.load = this.thr * .55; return 0; }
    const ratio = this.gear > 0 ? P.gears[this.gear - 1] : P.rev, coupled = toRpm(ratio);
    if (this.manual && coupled > P.redline) this.cut = .07;                                     // elle sürüşte devir kesici
    const launch = P.idle * (1 + this.flare * .9) + this.thr * 2500;                  // kalkışta kavrama kaydırma devri
    this.rpm = damp(this.rpm, min(max(coupled, launch), P.maxRpm) - (this.cut ? 350 : 0), this.flare ? 9 : 22, dt);
    this.strain = damp(this.strain, this.thr * clamp(grade * 8, 0, 1), 5, dt); this.load = this.thr * (1 + this.strain * .35);          // motorun yükü: gaz + yokuşun direnci (ses buna göre değişir)
    let T = 0, drag = 0;
    if (!this.shiftT) {
      T = coupled > P.redline || this.cut ? 0 : P.torque(max(coupled, launch)) * this.thr * this.mode.power;
      if (coupled > 1300) drag = (1 - this.thr) * (22 + coupled * .011) * sign(wheelW);   // motor freni: tekerin dönüşüne karşı
    }
    return (T * (this.gear > 0 ? 1 : -1) - drag) * ratio * P.final * .9;
  }

  step(dt, inp) {
    const P = this.P, M = this.mode, sn = sin(this.yaw), cs = cos(this.yaw), L = P.a + P.b, h = P.h + this.rideHeight;
    let vf = -sn * this.vx - cs * this.vz, vr = cs * this.vx - sn * this.vz;    // gövde eksenlerinde hız
    const v = hypot(vf, vr); this.vf = vf; this.vr = vr; this.speed = v;

    /* --- Pedallar ve direksiyon --- */
    // Otomatikte geri viteste pedallar yer değiştirir; elle sürüşte ve motor kapalıyken W hep gaz, S hep frendir
    const run = this.engine === 'on', direct = this.manual || !run, fwd = this.gear > 0, gas = !run ? 0 : direct || fwd ? inp.up : inp.down, stop = direct || fwd ? inp.down : inp.up;
    this.thr = approach(this.thr, gas, dt * (gas > this.thr ? M.throttleRate : 9));
    this.brk = approach(this.brk, stop, dt * 8);
    this.handbrake = inp.hb > 0;
    this.hbTime = this.handbrake ? 1.1 : max(0, this.hbTime - dt);              // bırakınca ESP yavaşça geri gelir
    this.braking = stop > .05 || !direct && !fwd && inp.down > .05 || this.handbrake && !inp.park;             // park freni stop lambasını yakmaz
    const rate = abs(inp.steer) > .01 && inp.steer * this.steerIn >= 0 ? lerp(4.2, 2.6, smooth(5, 50, v)) : 6;
    this.steerIn = approach(this.steerIn, inp.steer, dt * rate);
    // En fazla direksiyon açısı, ön lastiğin tepe kayma açısına göre hızla daralır
    const maxSteer = min(M.steerLock, Math.atan(L * 11 / max(v * v, 1)) + M.aPeak * 1.12);
    // Arka kayınca direksiyonu hareket yönüne çeviren kontra yardımı
    const beta = v > 4 && vf > 0 ? atan2(vr, vf) : 0;
    const counter = -sign(beta) * max(0, abs(beta) - .05) * M.counter;
    this.steer = clamp(this.steerIn * maxSteer + counter, -M.steerLock - .04, M.steerLock + .04);

    /* --- Teker yükleri: süspansiyon durumundan gelen ağırlık transferi --- */
    const down = P.down * (1 - this.rideHeight * 5) * v * v, dLong = P.m * this.sf * h / L, dLat = P.m * this.sr * h / P.tw, N = P.m * G * this.up * this.press;   // N: yüzeye dik ağırlık; tümsek tepesinde hafifler
    const axleF = N * P.b / L - dLong + down * .42, axleR = N * P.a / L + dLong + down * .58;

    /* --- Aktarma: ön/arka tork payı ve arka diferansiyel moda bağlı --- */
    const W = this.wheels, rearW = (W[2].w + W[3].w) / 2, drive = this.gearbox(dt, inp, M.front * (W[0].w + W[1].w) / 2 + (1 - M.front) * rearW);
    const spin = max(abs(W[2].kappa), abs(W[3].kappa));
    const loose = (W[0].surf === 3) / 4 + (W[1].surf === 3) / 4 + (W[2].surf === 3) / 4 + (W[3].surf === 3) / 4;   // toprakta çekiş kontrolü patinaja daha çok izin verir
    const launch0 = loose * smooth(9, 3, v) * this.thr * smooth(.45, .1, abs(this.steerIn));              // toprakta kalkış: tekerler boşa döner, yanal tutuş etkilenmez
    const tcs = M.tcsStraight && abs(beta) > .12 || this.hbTime > 0 || this.thr < .05 ? 1 : clamp(1 - (spin - M.tcs - .08 * loose - .85 * launch0) * 4, .3, 1);    // çekiş kontrolü
    const grab = M.tcsFront ? clamp(1 - (max(abs(W[0].kappa), abs(W[1].kappa)) - M.tcsFront - .06 * loose - .85 * launch0) * 9, .06, 1) : 1;                                  // elektrikli ön aks kendi patinajını keser
    const bog = 1 - .9 * loose * smooth(17, 27, v) * (this.gear > 0 && this.thr > .05 ? 1 : 0);      // bozuk toprak yol hızlanmaya izin vermez: 90 km/sa dolayında tıkanır
    const frontT = drive * M.front * tcs * grab * bog, rearT = this.handbrake ? 0 : drive * (1 - M.front) * tcs * bog;
    // Sınırlı kaymalı diferansiyel: hızlı dönen arka tekerden yavaşa tork aktarır; açık diferansiyelde sınır sıfırdır
    const lockMax = this.handbrake ? 0 : M.diffPreload + M.diffLock * abs(rearT);
    this.diffT = clamp((W[3].w - W[2].w) * 110, -lockMax, lockMax);
    const torque = this.torque; torque[0] = torque[1] = frontT / 2; torque[2] = rearT / 2 + this.diffT; torque[3] = rearT / 2 - this.diffT;

    let Ff = 0, Fr = 0, Mz = 0, rough = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], st = w.front ? this.steer : 0, ss = sin(st), sc = cos(st);
      // Zemin: 0 asfalt, 1 bordür, 2 çim/toprak arazi, 3 toprak köy yolu
      w.px = this.x + cs * w.x - sn * w.f; w.pz = this.z - sn * w.x - cs * w.f;
      net.query(w.px, w.pz, this.hint, w.q, this.y); w.py = w.q.y;
      const over = abs(w.q.lat) - max(w.q.edge, w.q.asfalt); w.water = over < 3 && w.q.water ? clamp(w.q.water - w.py, 0, .3) : 0;
      w.surf = w.q.road.village && abs(w.q.lat) < w.q.road.hw * 1.1 ? 3 : over < 0 ? 0 : over < .95 && w.q.kerb ? 1 : 2;
      /* toprak yolun gerçek tümsek ve çukurları: tekerleğin bastığı yükseklik değişir, gövde de onunla */
      const was = w.soil, soil = w.surf === 3 ? dirtHeight(w.px, w.pz, w.q.s, w.q.lat / w.q.road.hw, w.q.road.length) : 0; /* kaldırım basamağı: teker yarıçapı kadar yolda tırmanılır (yavaşta daha uzun sürer), gövde de yayla yükselir */
      const lift = w.q.lift || 0, ride = this.tyreLift(w, st, lift); w.step += (ride - w.step) * min(1, dt * (5 + v * 1.6)); w.soil += (soil - w.soil) * min(1, dt * 30); w.bump = w.soil + w.step; w.py += w.bump - lift;
      if (w.soil < -.05 && was >= -.05 && v > 3) this.thump = max(this.thump, min(.7, .15 + v * .022));                  // çukura düşme
      // toprak yolda tutuş düşük ve yer yer değişir (çamur lekeleri)
      const grip = (w.surf === 2 ? .62 : w.surf === 3 ? .9 - (w.front ? .22 : .3) * smooth(12, 24, v) + .04 * sin(w.px * .53) * sin(w.pz * .71) : w.surf === 1 ? .96 : 1) * (1 - w.water);   // toprak: hızlandıkça kayar
      rough += w.surf === 2 ? .25 : w.surf === 1 ? .16 : 0;          // toprak yolda yapay titreme yok: sarsan tümseklerin kendisi

      const share = w.front ? .56 : .44, load = max(80, (w.front ? axleF : axleR) / 2 - sign(w.x) * dLat * share);
      const mu = (w.front ? M.muF : M.muR) * (P.wet ? 1 - this.wet * P.wet[w.front ? 0 : 1] : 1) * clamp(1 - P.loadSens * (load / 3400 - 1), .7, 1.12);   // yük arttıkça katsayı düşer: yük transferi toplam tutunmayı azaltır
      const D = load * grip * mu;

      // Temas noktasının hızı → teker eksenleri
      const pr = vr - this.yawRate * w.f, pf = vf + this.yawRate * w.x;
      const vl = pf * sc - pr * ss, vs = pr * sc + pf * ss, den = max(abs(vl), 3);
      const kappa = (w.w * P.R - vl) / den, alpha = atan2(vs, den);
      const kn = kappa / P.kPeak, an = alpha / M.aPeak, rho = max(hypot(kn, an), 1e-6);
      const F = D * tyreCurve(rho, M.C, this.tanPeak);                                             // birleşik kayma: tek sürtünme elipsi
      const Fx = F * kn / rho * (w.surf === 3 && torque[i] > 0 ? 1 - (M.front ? .52 : .2) * launch0 : 1), latCut = !w.front && this.handbrake ? .72 : 1, Fy = -F * an / rho * latCut;

      // Teker dönüşü: lastik kuvveti çok sert olduğundan yarı-örtük (implicit) çözülür
      const T = torque[i];
      const stiff = D * this.tanPeak * M.C / P.kPeak * P.R / den, Ie = P.Iw + dt * P.R * stiff;
      let nw = w.w + dt * (T - Fx * P.R) / Ie;
      let brake = this.brk * P.m * G * 1.3 * P.R * (w.front ? .31 : .19);
      brake = min(brake, D * P.R * .95 * clamp(1.15 - abs(an) * .45, .3, 1));     // ABS: tutunma sınırını aşma
      if (!w.front && this.handbrake) brake += 4500;
      const db = brake * dt / Ie; nw = abs(nw) <= db ? 0 : nw - sign(nw) * db;
      w.w = nw; w.kappa = kappa; w.rho = rho;
      w.slide = rho > 1.25 ? hypot(w.w * P.R - vl, vs) : 0;                      // iz ve duman için kayma hızı

      const wr = Fy * sc - Fx * ss, wf = Fx * sc + Fy * ss - (w.surf >= 2 ? load * (w.surf === 2 ? .07 : .025 + .34 * smooth(25, 42, abs(pf))) * clamp(pf, -1, 1) : 0) - w.water * 22 * pf * min(abs(pf), 26);           // su, tekeri hızın karesiyle tutar
      Fr += wr; Ff += wf; Mz += w.x * wf - w.f * wr;
    }

    /* --- Gövdeye etkiyen diğer kuvvetler --- */
    const slopeF = P.m * G * sin(this.gp), slopeR = P.m * G * sin(this.gr) * cos(this.gp);                 // F = m·g·sin θ, gövde eksenlerinde
    Ff -= P.drag * v * vf + P.roll * N * clamp(vf, -1, 1) + slopeF;
    Fr -= P.drag * v * vr + slopeR;
    // Hafif ESP: hedef yaw hızına çeker; el freni sırasında çekilir ki drift mümkün olsun
    const lim = 12.5 / max(v, 6), target = clamp(vf * this.steerIn * maxSteer / (L + .004 * v * v), -lim, lim);
    Mz -= (this.yawRate - target) * M.esp * smooth(4, 18, v) * (1 - .88 * min(this.hbTime, 1));

    // Drift emniyeti: kayma açısı modun sınırını (beta) aşınca açıyı büyüten dönüş sönümlenir; el freni basılıyken 180 dönüşe izin verir
    if (beta * this.yawRate > 0) Mz -= this.yawRate * 15000 * smooth(M.beta[0], M.beta[1], abs(beta)) * (this.handbrake ? .3 : 1) + sign(beta) * 3000 * smooth(M.beta[1] - .2, M.beta[1] + .25, abs(beta)) * (this.handbrake ? 0 : 1);

    /* --- Yarı-örtük Euler --- */
    this.af = Ff / P.m; this.ar = Fr / P.m;
    this.vx += (-sn * this.af + cs * this.ar) * dt; this.vz += (-cs * this.af - sn * this.ar) * dt;
    this.yawRate += Mz / P.Iz * dt;
    if (v < .25 && this.thr < .02 && (abs(slopeF) < P.m * .3 || this.brk > .3 || this.handbrake)) { const k = inp.park ? 0 : exp(-12 * dt); this.vx *= k; this.vz *= k; this.yawRate *= k; }   // düzlükte ya da frende park halinde titremesin; yokuşta fren yoksa araç kayar
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.yawRate * dt;
    this.collide(dt);
    /* gövde tümsekleri aynen kopyalamaz: ~1,5 Hz'lik sönümlü yayla izler, hızlı tırtıklar tekerlekte kalır */
    { const [d0, d1, d2, d3] = W.map(w => w.bump), goal = [(d0 + d1 + d2 + d3) / 4, (d0 + d1 - d2 - d3) / 2, (d1 + d3 - d0 - d2) / 2];
      for (let k = 0; k < 3; k++) { this.bodyV[k] += ((goal[k] - this.body[k]) * 90 - this.bodyV[k] * 14) * dt; this.body[k] += this.bodyV[k] * dt; } }

    /* --- Süspansiyon: ikinci dereceden yay-sönüm; hem yükleri hem gövde yatmasını sürer. Girdi ivmeölçerin göreceğidir: ivme + yerçekiminin o eksendeki payı --- */
    const wn = M.susp, z2 = 2 * M.damp * wn;
    this.sfV += ((clamp(this.af + slopeF / P.m, -15, 15) - this.sf) * wn * wn - this.sfV * z2) * dt; this.sf += this.sfV * dt;
    this.srV += ((clamp(this.ar + slopeR / P.m, -15, 15) - this.sr) * wn * wn - this.srV * z2) * dt; this.sr += this.srV * dt;

    net.query(this.x, this.z, this.hint, this.q, this.y); this.hint = this.q.h;
    const y0 = this.y; this.rough = rough * smooth(1, 12, v); this.ground();
    // Dikey: gövde, yolun iniş çıkışını yay ve amortisörle izler; düz rampada hızlanma ya da fren yayı oynatmaz
    const az = clamp(wn * wn * (this.y - this.ySprung) + z2 * ((this.y - y0) / dt - this.heaveV), -26, 26); this.heaveV += (az + this.af * sin(this.gp) + this.ar * sin(this.gr)) * dt; this.ySprung += this.heaveV * dt;
    if (abs(this.ySprung - this.y) > .3) { this.ySprung = this.y; this.heaveV = 0; } this.heave = clamp(this.ySprung - this.y, -.065, .055); this.press = clamp(1 + az / G, .35, 1.8);
    this.bridge = this.q.road?.span[this.q.i] === 1; const panel = this.bridge ? floor(this.q.road.deck[this.q.i] / 12) : 0; if (panel !== this.panel) { this.panel = panel; if (v > 3) this.thump = min(1, .35 + v * .012); }                       // köprü derzi
    this.water = max(W[0].water, W[1].water, W[2].water, W[3].water);
    for (const w of W) w.spin = mod(w.spin + w.w * dt, 2 * PI);
  }

  /** Kaldırımda lastiğin oturduğu yükseklik: tek temas noktası değil, lastiğin eni ve yuvarlaklığı. Basamağa yaklaşan teker üstüne biner, içine girmez. */
  tyreLift(w, st, lift) {
    const q = w.q, l = abs(q.lat);
    if (abs(l - q.road.hw) > 1.2 && abs(l - q.off) > 1.2) return lift;                  // bordür çizgisinden uzakta tek nokta yeter
    const R = this.P.R, sn = sin(this.yaw + st), cs = cos(this.yaw + st);
    for (const [fwd, side] of [[0, -.115], [0, .115], [.15, -.1], [.15, .1], [-.15, -.1], [-.15, .1], [.26, 0], [-.26, 0]]) {
      net.query(w.px - sn * fwd + cs * side, w.pz - cs * fwd - sn * side, this.hint, this.cq, this.y);
      lift = max(lift, this.cq.lift - (R - sqrt(R * R - fwd * fwd)));
    }
    return lift;
  }

  /** Yüzeye oturt: aks ve yan yüksekliklerinden zemin normalini bul; yunuslama ve yatma doğrudan bu normalden gelir. */
  ground() {
    const sn = sin(this.yaw), cs = cos(this.yaw), q = this.cq, { a: A, b: B } = this.P;
    const hAt = (x, f) => { net.query(this.x + cs * x - sn * f, this.z - sn * x - cs * f, this.hint, q, this.y); return q.y - q.lift; };      // kaldırım payı tekerlerden, süzülerek gelir
    /* teker sırası: ön-sol, ön-sağ, arka-sol, arka-sağ */
    const [mean, tip, lean] = this.body;
    this.wheels.forEach((w, i) => { w.dy = clamp(w.bump - mean - (i < 2 ? tip : -tip) / 2 - (i & 1 ? lean : -lean) / 2, -.07, .07); });      // gövde düzleminin uymadığı pay süspansiyonda
    const f = hAt(0, A) + mean + tip / 2, r = hAt(0, -B) + mean - tip / 2, a = hAt(-.8, 0) + mean - lean / 2, b = hAt(.8, 0) + mean + lean / 2;
    this.y = lerp(r, f, B / (A + B)); 
    const nx = -(b - a) / 1.6, nz = (f - r) / (A + B), l = 1 / sqrt(nx * nx + nz * nz + 1), n = this.n; this.up = l;                                       // gövde eksenlerinde (sağ × ileri), sonra dünyaya
    n.x = (cs * nx + sn * nz) * l; n.y = l; n.z = (cs * nz - sn * nx) * l; this.gp = Math.atan(nz); this.gr = -Math.asin(nx * l);
  }

  /** Bariyer: köşe başına itme (impuls). Az sekme ve düşük sürtünme sayesinde araç duvar boyunca kayar, takılmaz. */
  collide(dt) {
    const P = this.P, q = this.cq; this.contact = false;
    for (const [cx, cf] of this.corners) {
      const sn = sin(this.yaw), cs = cos(this.yaw), rx = cs * cx - sn * cf, rz = -sn * cx - cs * cf;
      net.query(this.x + rx, this.z + rz, this.hint, q, this.y);
      const mid = q.road.median[q.i] && abs(q.lat) < .44, side = mid ? .44 - abs(q.lat) : abs(q.lat) - (q.off - .12), end = q.over - .8;          // end: çıkmaz sokağın sonu
      let pen = side, nx, nz; if (end > 0 && end > side) { const sd = q.i < q.road.N / 2 ? 1 : -1; pen = end; nx = q.tx * sd; nz = q.tz * sd; }
      else { if (side <= 0 || side > 2.5 && nearDeck(this.x + rx, this.z + rz, 7)) continue;      /* kolun yanında yolun sınır çizgisinden metrelerce ötede olan köşe bariyere değmiyordur: geri fırlatılmaz */
        const sd = mid ? sign(q.lat) || 1 : -sign(q.lat); nx = -q.tz * sd; nz = q.tx * sd; }                  // bariyerden yola bakan normal
      this.x += nx * pen; this.z += nz * pen; this.contact = true;
      const pvx = this.vx + this.yawRate * rz, pvz = this.vz - this.yawRate * rx, vn = pvx * nx + pvz * nz;
      if (vn < 0) {
        const rn = rz * nx - rx * nz, j = -1.18 * vn / (1 / P.m + rn * rn / P.Iz);
        const wx = -nz, wz = nx, vt = pvx * wx + pvz * wz, jt = clamp(-vt * P.m * .3, -.09 * j, .09 * j);
        this.vx += (nx * j + wx * jt) / P.m; this.vz += (nz * j + wz * jt) / P.m;
        this.yawRate += rn * j / P.Iz * .55;                                    // savrulmayı yumuşat
        this.hit = max(this.hit, -vn);
      }
      // Burun duvardayken aracı yavaşça yol yönüne çevir
      if (cf > 0 && this.speed > 1 && !(end > 0 && end >= pen)) {
        const along = atan2(-q.tx, -q.tz); let d = wrapPi(along - this.yaw); if (abs(d) > PI / 2) d = wrapPi(d + PI);
        this.yawRate += clamp(d * 4 - this.yawRate, -2, 2) * 5 * dt;
      }
    }
    /* Direk, pompa, konteyner, ayak: temas noktasında itme; dar engelin çevresinden kayılır */
    const [w, nose, tail] = this.corners.extent;
    for (const o of obstaclesAt(this.x, this.z)) { if (this.y > o.top - .15 || this.y + 1.2 < o.y) continue; const h = overlap(o, this.x, this.z, this.yaw, w, nose, tail); if (!h) continue;
      this.x += h.nx * h.pen; this.z += h.nz * h.pen; this.contact = true; const rx = h.px - this.x, rz = h.pz - this.z, pvx = this.vx + this.yawRate * rz, pvz = this.vz - this.yawRate * rx, vn = pvx * h.nx + pvz * h.nz; if (vn >= 0) continue;
      const rn = rz * h.nx - rx * h.nz, j = -1.22 * vn / (1 / P.m + rn * rn / P.Iz), tx = -h.nz, tz = h.nx, vt = pvx * tx + pvz * tz, jt = clamp(-vt * P.m * .3, -.10 * j, .10 * j);
      this.vx += (h.nx * j + tx * jt) / P.m; this.vz += (h.nz * j + tz * jt) / P.m; this.yawRate += rn * j / P.Iz * .55; this.hit = max(this.hit, -vn); }
  }
}

const aq = {};
/** Gidiş yönünün şeridi: orta çizgiden sağa uzaklık (m). Daralan uçta orta çizgiye yaklaşır. */
export const laneAt = (road, i, dir = 1) => road.lane ? road.boulevard?.[i] ? dir * 9 : dir * max(1.5, road.lane + (dir > 0 ? min(road.padR[i], 0) : min(road.padL[i], 0))) : 0;
/** Basit otomatik sürücü: açılış ekranında aracı sürer (ve testlerde yolları doğrular). way −1: ters yön. */
export function autopilot(car, road = track, way = 1) {
  const own = car.q.road === road ? car.q : road.query(car.x, car.z, -1, aq), i0 = own.i, v = car.speed, t = road.idx(own.s + way * (9 + v * .5)), lane = laneAt(road, t, way);
  const dir = wrapPi(atan2(-(road.px[t] - road.tz[t] * lane - car.x), -(road.pz[t] + road.tx[t] * lane - car.z)) - car.yaw);
  let vt = 70;
  for (let d = 0; d < 220; d += 8) { const k = abs(road.curv[road.at(i0 + way * Math.round(d / road.ds))]); vt = min(vt, sqrt(6.3 * car.mode.muR * (car.P.wet ? 1 - car.wet * car.P.wet[1] : 1) / (k + 1e-4) + 2 * 6.5 * d)); }
  const sliding = v > 5 && abs(atan2(car.vr, abs(car.vf))) > .10;
  return { up: v < vt ? (sliding ? .25 : 1) : 0, down: v > vt + 1 ? clamp((v - vt) / 5, 0, 1) : 0, steer: clamp(dir * 3.4 - car.yawRate * .12, -1, 1), hb: 0 };
}
