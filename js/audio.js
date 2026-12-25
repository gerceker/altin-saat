/* Sentetik ses (Web Audio API): motor, rüzgâr/yol, lastik kayması, çakıl ve çarpma. Ses dosyası kullanılmaz.
   Motorun temel frekansı krank çevrimidir (RPM / 120); V8 karakteri bu çevrimin 8. harmoniği ve katlarından gelir. */
import { abs, min, max, clamp, smooth, rng } from './utils.js';

/** Harmonik genlik işlevinden dalga biçimi; fazlar dağıtılır ki dalga tek bir sivri tepeye yığılmasın. */
function wave(ctx, n, amp, seed) {
  const re = new Float32Array(n + 1), im = new Float32Array(n + 1), r = rng(seed);
  for (let k = 1; k <= n; k++) { const a = amp(k), p = r() * 6.283; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); }
  return ctx.createPeriodicWave(re, im);
}
const firing = k => k % 8 === 0 ? 1 : k % 4 === 0 ? .42 : k % 2 === 0 ? .10 : .045;    // ateşleme sırası ve ara düzenler

export class GameAudio {
  constructor(muted = false) { this.muted = muted; this.ctx = null; this.rain = this.wet = this.near = 0; }

  /** Tarayıcı kuralı gereği ilk kullanıcı etkileşiminde çağrılır. (ctx dışarıdan verilebilir: çevrimdışı test.) */
  start(ctx = null) {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!ctx && !AC) return;
    const c = this.ctx = ctx || new AC();
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };

    const limiter = c.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.ratio.value = 6; limiter.connect(c.destination);
    this.master = gain(this.muted ? 0 : .8, limiter);

    /* Motor: yükte (parlak) ve gaz kesikken (boğuk) iki dalga → doyum → devirle açılan alçak geçiren → gövde rezonansı */
    this.engine = gain(0, this.master);
    const body = this.body = filter('peaking', 120, 1.1, this.engine); body.gain.value = 7;
    this.engineLP = filter('lowpass', 500, .9, body);
    const shaper = c.createWaveShaper(); shaper.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.4)); shaper.oversample = '2x'; shaper.connect(this.engineLP);
    this.onLoad = gain(0, shaper); this.offLoad = gain(.6, shaper);
    const osc = (w, to, detune) => { const o = c.createOscillator(); o.setPeriodicWave(w); o.detune.value = detune; o.frequency.value = 8; o.connect(to); o.start(); return o; };
    const bright = wave(c, 64, k => firing(k) / (k / 8 + .35) ** .55, 3), dull = wave(c, 32, k => firing(k) / (k / 8 + .3) ** 1.5, 9);
    this.oscs = [osc(bright, this.onLoad, 0), osc(bright, this.onLoad, 9), osc(dull, this.offLoad, -4)];

    /* Gürültü kaynağı paylaşılır; her katman kendi süzgecinden geçer */
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0), r = rng(77); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    const noise = c.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
    const layer = (type, f, q) => { const g = gain(0, this.master), b = filter(type, f, q, g); noise.connect(b); return { g, b }; };
    this.intake = layer('bandpass', 300, 1.6);       // emiş hırıltısı: ateşleme frekansını izler
    this.wind = layer('lowpass', 500, .3);           // hızla büyür
    this.road = layer('bandpass', 260, .7);          // lastik-yol uğultusu: frekansı hızı izler
    this.scrub = layer('bandpass', 1500, 1.2);       // kaymanın sürtünme hışırtısı
    this.gravel = layer('bandpass', 620, .6);
    this.thud = layer('lowpass', 170, .8);
    this.shower = layer('highpass', 1900, .3);       // yağmur
    this.hiss = layer('bandpass', 3100, .5);         // ıslak yolda lastik hışırtısı

    this.stream = layer('bandpass', 1150, .35);      // dere şırıltısı ve sığ geçitte sıçrayan su
    /* Köprü yankısı: motor ve yol sesi beton korkuluklardan kısa gecikmeyle döner */
    { this.echo = gain(0, this.master); const lp = filter('lowpass', 1700, .4, filter('highpass', 260, .5, this.echo));   // bas dışarıda: yankı uğultuya dönmesin
      for (const [time, back] of [[.041, .42], [.067, .36]]) { const d = c.createDelay(.2), f = c.createGain(); d.delayTime.value = time; f.gain.value = back; d.connect(f); f.connect(d); d.connect(lp); this.engine.connect(d); this.road.g.connect(d); } }

    /* Lastik çığlığı: titreşen iki testere dişi, dar bant süzgeç */
    this.squeal = gain(0, this.master); const sq = filter('bandpass', 1050, 3.2, this.squeal);
    const wobble = gain(26, c.createGain()), lfo = c.createOscillator(); lfo.frequency.value = 23; lfo.connect(wobble); lfo.start();
    this.squealOsc = [1, 1.347].map(m => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 700 * m; wobble.connect(o.frequency); o.connect(sq); o.start(); return { o, m }; });
    this.squealBP = sq;
  }

  setMuted(m) { this.muted = m; }

  /** Her karede çağrılır. s: araç durumu (rpm, thr, load, strain, vf, speed, shiftT, wheels, rough, hit, thump, bridge, water). paused iken ses kısılır. */
  update(s, paused = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, tc = .03) => p.setTargetAtTime(v, t, tc);
    set(this.master.gain, this.muted || paused ? 0 : .8, .04);

    const load = s.shiftT > 0 ? .12 : s.load ?? s.thr, strain = s.strain || 0, over = (1 - s.thr) * smooth(2400, 6000, s.rpm) * smooth(3, 12, s.vf), rev = clamp(s.rpm / 7600, 0, 1.1), f = s.rpm / 120;
    for (const o of this.oscs) set(o.frequency, f, .018);
    set(this.onLoad.gain, .15 + load * .85); set(this.offLoad.gain, .75 - min(load, 1) * .55 + over * .30);                      // over: gaz kesik, motor freni yapıyor
    set(this.body.gain, 7 + strain * 5, .08); set(this.body.frequency, 120 - strain * 26, .08);                                                // yokuşta zorlanan motor kalınlaşır
    set(this.engineLP.frequency, 320 + rev * 1700 + load * (700 + rev * 2600));
    set(this.engine.gain, (.13 + load * .15) * (.75 + rev * .45));
    set(this.intake.b.frequency, clamp(f * 12, 120, 2400)); set(this.intake.g.gain, load * rev * .16);

    const v = abs(s.vf); set(this.wind.g.gain, smooth(14, 80, v) * .55); set(this.wind.b.frequency, 300 + v * 11);
    set(this.road.b.frequency, 140 + v * 9); set(this.road.g.gain, smooth(2, 45, v) * .22);

    let slide = 0, loose = 0; for (const w of s.wheels) if (w.surf === 2) loose++; else slide = max(slide, w.slide);
    const sq = smooth(2, 8, slide), pitch = 560 + min(slide, 22) * 20;
    for (const { o, m } of this.squealOsc) set(o.frequency, pitch * m, .05); set(this.squealBP.frequency, pitch * 1.6, .05);
    set(this.squeal.gain, sq * .42); set(this.scrub.g.gain, sq * .34); set(this.scrub.b.frequency, 1100 + min(slide, 25) * 40);
    set(this.gravel.g.gain, loose / 4 * smooth(2, 22, s.speed) * .5); set(this.thud.g.gain, min(1.2, s.rough * .5 + s.hit * .2 + (s.thump || 0) * .7), .015);
    set(this.echo.gain, s.bridge ? .55 : 0, .12); set(this.stream.g.gain, this.near * .10 + min(1, (s.water || 0) * 8) * smooth(1, 14, v) * .5, .1);
    set(this.shower.g.gain, this.rain * .045, .3); set(this.hiss.g.gain, this.wet * smooth(4, 45, v) * .16);
  }

  /** Sekme gizlenince sesi durdurur. */
  suspend(hidden) { if (this.ctx?.suspend) hidden ? this.ctx.suspend() : this.ctx.resume(); }
}
