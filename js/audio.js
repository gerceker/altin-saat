/* Ses (Web Audio API). Motor gerçek kayıtlardan gelir (sounds.js); lastik kayması, yuvarlanma, esinti ve kuşlar da kayıttır; sürüş rüzgârı, çakıl ve çarpma hesaplanır. Aşağıdaki sentetik motor, kayıt inene kadar ve inmezse duyulur.
   Motorun temel frekansı krank çevrimidir (RPM / 120); V8 karakteri bu çevrimin 8. harmoniği ve katlarından gelir. */
import { abs, min, max, clamp, damp, smooth, rng } from './utils.js';
import { Sampler, fetchSound, soundOf, playClip } from './sounds.js';
import { Birds } from './birds.js';

/** Harmonik genlik işlevinden dalga biçimi; fazlar dağıtılır ki dalga tek bir sivri tepeye yığılmasın. */
function wave(ctx, n, amp, seed) {
  const re = new Float32Array(n + 1), im = new Float32Array(n + 1), r = rng(seed);
  for (let k = 1; k <= n; k++) { const a = amp(k), p = r() * 6.283; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); }
  return ctx.createPeriodicWave(re, im);
}
const firing = k => k % 8 === 0 ? 1 : k % 4 === 0 ? .42 : k % 2 === 0 ? .10 : .045;    // ateşleme sırası ve ara düzenler
/** İki rotorlu Wankel: eksantrik mil devrinde iki ateşleme (çevrimin 4. harmoniği). Sübap olmadığı için egzoz darbesi keskindir: üst düzenler güçlü, ses ince ve vızıltılı. */
const rotary = k => k % 4 === 0 ? 1 : k % 2 === 0 ? .30 : .13;

/** Çapraz krankli büyük Amerikan V8'i: iki egzoz hattına düzensiz dağılan ateşleme, yarım düzenleri güçlendirir (homurtu). */
const muscle = k => k % 8 === 0 ? 1 : k % 4 === 0 ? .72 : k % 2 === 0 ? .30 : .16;

/** Viper'ın V10'u: 10. düzen ateşleme, eşit olmayan aralıklar 5. düzeni öne çıkarır; tok ve pürüzlü. */
const v10 = k => k % 10 === 0 ? 1 : k % 5 === 0 ? .78 : k % 2 === 0 ? .20 : .13;
/** LS7: çapraz krank homurtusu, ama yüksek devirde daha keskin. */
const ls = k => k % 8 === 0 ? 1 : k % 4 === 0 ? .58 : k % 2 === 0 ? .22 : .11;
/** DB11'in V12'si: 12. düzen ateşleme, dengeli krank; ara düzenler zayıf, ses pürüzsüz ve tok. */
const v12 = k => k % 12 === 0 ? 1 : k % 6 === 0 ? .55 : k % 3 === 0 ? .20 : .05;

export class GameAudio {
  constructor(muted = false) { this.muted = muted; this.ctx = null; this.rain = this.wet = this.near = 0; this.rival = null; this.woods = 0; this.day = 1; this.place = {}; this.ambienceNoiseLevel = 0; this.gust = 0; this.blow = null; this.held = false; this.openAt = -9; }

  /** Tarayıcı kuralı gereği ilk kullanıcı etkileşiminde çağrılır. (ctx dışarıdan verilebilir: çevrimdışı test.) */
  start(ctx = null) {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!ctx && !AC) return;
    const c = this.ctx = ctx || new AC();
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };

    const limiter = c.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.ratio.value = 6; limiter.connect(c.destination);
    this.master = gain(this.muted || this.held ? 0 : .8, limiter);

    /* Motor: yükte (parlak) ve gaz kesikken (boğuk) iki dalga → doyum → devirle açılan alçak geçiren → gövde rezonansı */
    /* Araba sesi ortak hattan geçer: yaya uzaklaştıkça kısılır, tizleri kaybolur ve yönüne kayar */
    this.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); this.pan.connect(this.master); this.carLP = filter('lowpass', 20000, .3, this.pan); this.carBus = gain(1, this.carLP);
    this.engine = gain(0, this.carBus); this.synth = gain(1, this.engine); this.sampLP = filter('lowpass', 8000, .5, this.engine); this.sampler = this.rSampler = null; this.boost = 0;
    const body = this.body = filter('peaking', 120, 1.1, this.synth); body.gain.value = 7;
    this.engineLP = filter('lowpass', 500, .9, body);
    const shaper = c.createWaveShaper(); shaper.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.4)); shaper.oversample = '2x'; shaper.connect(this.engineLP);
    this.onLoad = gain(0, shaper); this.offLoad = gain(.6, shaper);
    const osc = (w, to, detune) => { const o = c.createOscillator(); o.setPeriodicWave(w); o.detune.value = detune; o.frequency.value = 8; o.connect(to); o.start(); return o; };
    const bright = wave(c, 64, k => firing(k) / (k / 8 + .35) ** .55, 3), dull = wave(c, 32, k => firing(k) / (k / 8 + .3) ** 1.5, 9);
    this.waves = { v8: [bright, dull], rotary: [wave(c, 64, k => rotary(k) / (k / 4 + .6) ** .42, 5), wave(c, 40, k => rotary(k) / (k / 4 + .4) ** 1.15, 11)], muscle: [wave(c, 64, k => muscle(k) / (k / 8 + .3) ** .85, 13), wave(c, 32, k => muscle(k) / (k / 8 + .3) ** 1.6, 17)], v10: [wave(c, 64, k => v10(k) / (k / 10 + .3) ** .75, 19), wave(c, 40, k => v10(k) / (k / 10 + .3) ** 1.5, 23)], ls: [wave(c, 64, k => ls(k) / (k / 8 + .3) ** .7, 29), wave(c, 32, k => ls(k) / (k / 8 + .3) ** 1.45, 31)], v12: [wave(c, 72, k => v12(k) / (k / 12 + .3) ** .7, 37), wave(c, 40, k => v12(k) / (k / 12 + .3) ** 1.4, 41)] }; this.voice = this.rVoice = 'v8';
    this.oscs = [osc(bright, this.onLoad, 0), osc(bright, this.onLoad, 9), osc(dull, this.offLoad, -4)];

    /* Hibrit araçta elektrik motorlarının hızla incelen vınlaması */
    this.volt = gain(0, this.carBus); this.volts = [1, 2.02].map((m, i) => { const o = c.createOscillator(), g = gain(i ? .3 : 1, this.volt); o.frequency.value = 200; o.connect(g); o.start(); return { o, m }; });

    /* En yakın rakip: aynı motor dalgası, uzaklıkla kısılan ve yana kayan ayrı bir ses */
    this.rPan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); this.rPan.connect(this.master); this.rGain = gain(0, this.rPan); this.rLP = filter('lowpass', 900, .7, this.rGain); this.rSynth = gain(1, this.rLP); this.rOsc = osc(bright, this.rSynth, 5);

    /* Turbo: basınçla yükselen ince ıslık */
    this.turbo = gain(0, this.carBus); this.turboBP = filter('bandpass', 5000, 9, this.turbo);

    /* Gürültü kaynağı paylaşılır; her katman kendi süzgecinden geçer */
    const buf = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0), r = rng(77); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    const noise = c.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
    const layer = (type, f, q, to = this.master) => { const g = gain(0, to), b = filter(type, f, q, g); noise.connect(b); return { g, b }; };
    this.intake = layer('bandpass', 300, 1.6, this.carBus);       // emiş hırıltısı: ateşleme frekansını izler
    noise.connect(this.turboBP); this.turboOsc = c.createOscillator(); { const g = gain(.05, this.turbo); this.turboOsc.connect(g); this.turboOsc.start(); }
    this.wind = layer('lowpass', 500, .3);           // hızla büyür
    this.road = layer('bandpass', 260, .7);          // lastik-yol uğultusu: frekansı hızı izler
    this.scrub = layer('bandpass', 1500, 1.2);       // kaymanın sürtünme hışırtısı
    this.gravel = layer('bandpass', 620, .6);
    this.thud = layer('lowpass', 170, .8);
    this.shower = layer('highpass', 1900, .3);       // yağmur
    this.hiss = layer('bandpass', 3100, .5);         // ıslak yolda lastik hışırtısı

    this.stream = layer('bandpass', 1150, .35);      // dere şırıltısı ve sığ geçitte sıçrayan su
    /* Köprü yankısı: motor ve yol sesi beton korkuluklardan kısa gecikmeyle döner */
    { this.echo = gain(0, this.carBus); const lp = filter('lowpass', 1700, .4, filter('highpass', 260, .5, this.echo));   // bas dışarıda: yankı uğultuya dönmesin
      for (const [time, back] of [[.041, .42], [.067, .36]]) { const d = c.createDelay(.2), f = c.createGain(); d.delayTime.value = time; f.gain.value = back; d.connect(f); f.connect(d); d.connect(lp); this.engine.connect(d); this.road.g.connect(d); } }

    /* Lastik çığlığı: titreşen iki testere dişi, dar bant süzgeç */
    this.squeal = gain(0, this.master); const sq = filter('bandpass', 1050, 3.2, this.squeal);
    const wobble = gain(26, c.createGain()), lfo = c.createOscillator(); lfo.frequency.value = 23; lfo.connect(wobble); lfo.start();
    this.squealOsc = [1, 1.347].map(m => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 700 * m; wobble.connect(o.frequency); o.connect(sq); o.start(); return { o, m }; });
    this.squealBP = sq;

    /* Kayıtlı katmanlar: dosyaları inince bağlanır (attach), o zamana kadar hesaplanan sesler duyulur */
    this.clips = null; this.skidLP = filter('lowpass', 7000, .4, this.master); this.rollLP = filter('lowpass', 2500, .4, this.master); this.windLP = filter('lowpass', 4000, .3, this.master);
    this.birds = new Birds(c, this.master);
  }
  /** Çevre kayıtları indiyse döngüleri başlatır. */
  attach() {
    if (this.clips || !['skid', 'skid2', 'roll', 'wind'].every(soundOf)) return this.clips; const c = this.ctx, P = (id, to, at) => playClip(c, id, to, at);
    return this.clips = { skid: P('skid', this.skidLP), hard: P('skid2', this.skidLP), roll: P('roll', this.rollLP), wind: P('wind', this.windLP) };
  }
  /** Kuşları örten toplam gürültü (0–1): hız, gaz, devir, yağmur, yakındaki rakip ve esinti. Kaynaklar üst üste biner, biri bile 1 olunca kuş duyulmaz. */
  masking(s, ear) {
    const P = s.P || {}, idle = P.idle || 900, own = ear ? 1 / (1 + (ear.d / 5) ** 1.35) : 1, live = (s.engine || 'on') !== 'off' ? 1 : 0, r = this.rival;
    const parts = [smooth(1.1, 4, abs(s.vf)) * own, live * smooth(.05, .30, s.thr) * own, live * (.20 + .80 * smooth(1.35, 2.3, s.rpm / idle)) * own, smooth(.12, .6, this.rain), r ? smooth(60, 14, r.d) : 0, this.gust * .22];
    return 1 - parts.reduce((q, x) => q * (1 - min(1, x)), 1);
  }
  /** Esinti: arada bir yükselip sönen hava (0–1). Bir sonrakine 7–20 sn kalır. */
  breeze(t) {
    const b = this.blow ||= { at: t + 2.5, rise: 2.2, hold: 2.5, fall: 3.5, top: .8 }; const x = t - b.at; if (x < 0) return 0; if (x < b.rise) return b.top * smooth(0, b.rise, x); if (x < b.rise + b.hold) return b.top; const y = x - b.rise - b.hold; if (y < b.fall) return b.top * (1 - smooth(0, b.fall, y));
    const r = Math.random; this.blow = { at: t + 7 + r() * 13, rise: 1.6 + r() * 2, hold: 1 + r() * 4, fall: 2.5 + r() * 2.5, top: .5 + r() * .5 }; return 0;
  }

  setMuted(m) { this.muted = m; }

  /** Her karede çağrılır. s: araç durumu (rpm, thr, load, strain, vf, speed, shiftT, wheels, rough, hit, thump, bridge, water). paused iken ses kısılır. ear: yaya dinleyici { d: arabaya uzaklık, pan: −1..1 }. */
  update(s, paused = false, ear = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, tc = .03) => p.setTargetAtTime(v, t, tc);
    if (this.held) this.openAt = t; set(this.master.gain, this.muted || paused || this.held ? 0 : .8 * smooth(0, 1.3, t - this.openAt), .04);                 // yükleme ekranından sonra sesler patlamadan açılır

    const d = ear?.d ?? 0; set(this.carBus.gain, 1 / (1 + (d / 5) ** 1.35) * smooth(170, 90, d), .06); set(this.carLP.frequency, max(700, 20000 * Math.exp(-d / 14)), .06); if (this.pan.pan) set(this.pan.pan, ear?.pan ?? 0, .06);

    const voice = s.spec?.voice || 'v8', rot = voice === 'rotary' ? 1 : 0; if (voice !== this.voice) { this.voice = voice; const [on, off] = this.waves[voice]; [on, on, off].forEach((w, i) => this.oscs[i].setPeriodicWave(w)); }
    if (this.rival && (this.rival.voice || 'v8') !== this.rVoice) { this.rVoice = this.rival.voice; this.rOsc.setPeriodicWave(this.waves[this.rVoice][0]); }
    const live = (s.engine || 'on') === 'on' ? 1 : smooth(250, 900, s.rpm);                       // kontak kapanınca devirle birlikte söner
    const load = s.shiftT > 0 ? .12 : s.load ?? s.thr, strain = s.strain || 0, over = (1 - s.thr) * smooth(2400, 6000, s.rpm) * smooth(3, 12, s.vf), rev = clamp(s.rpm / (s.P?.redline || 7600), 0, 1.1), f = s.rpm / 120;
    for (const o of this.oscs) set(o.frequency, f, .018);
    set(this.onLoad.gain, .15 + load * .85); set(this.offLoad.gain, .75 - min(load, 1) * .55 + over * .30);                      // over: gaz kesik, motor freni yapıyor
    set(this.body.gain, 7 - rot * 3 + strain * 5, .08); set(this.body.frequency, 120 + rot * 95 - strain * 26, .08);                                                // yokuşta zorlanan motor kalınlaşır
    set(this.engineLP.frequency, 320 + rev * 1700 + load * (700 + rev * 2600) + rot * (260 + rev * 1500));
    set(this.engine.gain, (.13 + load * .15) * (.75 + rev * .45) * live); const real = this.sample(s, load, rev, over, set, t);
    set(this.intake.b.frequency, rot ? 900 + rev * 3300 : clamp(f * 12, 120, 2400), rot ? .16 : .03); set(this.intake.g.gain, load * rev * (real ? .035 : rot ? .11 : .16), rot ? .12 : .03);                    // rotary'de turbo ıslığı: devri gecikmeyle izler

    { const v = abs(s.vf), on = s.spec?.id === 'sf90' ? live : 0; for (const { o, m } of this.volts) set(o.frequency, (170 + v * 33) * m, .04); set(this.volt.gain, on * smooth(.5, 9, v) * (.010 + load * .026) * (1 - .55 * smooth(30, 75, v)), .05); }
    const C = this.attach(), v = abs(s.vf), flutter = 1 + .16 * Math.sin(t * .83) * Math.sin(t * .31 + 1) + .09 * Math.sin(t * 2.3); set(this.wind.g.gain, smooth(14, 80, v) * .55 * flutter + (C ? 0 : 1) * (ear ? .022 + .012 * Math.sin(t * .7) * Math.sin(t * .23) : 0)); set(this.wind.b.frequency, 300 + v * 11);
    set(this.road.b.frequency, 140 + v * 9); set(this.road.g.gain, smooth(2, 45, v) * (C ? .07 : .22));

    let slide = 0, loose = 0, many = 0; for (const w of s.wheels) if (w.surf >= 2) loose += w.surf === 2 ? 1 : .6; else { slide = max(slide, w.slide); many += smooth(1.5, 6, w.slide) / 4; }
    const sq = smooth(2, 8, slide), pitch = 560 + min(slide, 22) * 20;
    for (const { o, m } of this.squealOsc) set(o.frequency, pitch * m, .05); set(this.squealBP.frequency, pitch * 1.6, .05);
    set(this.squeal.gain, C ? 0 : sq * .42); set(this.scrub.g.gain, sq * (C ? .10 : .34));
    if (C) {
      const dry = 1 - this.wet * .75, hard = smooth(7, 18, slide), loud = sq * (.55 + many * .45) * dry, rate = .90 + min(slide, 24) * .009 + smooth(5, 45, v) * .05;      // ıslak yolda lastik ötmez, hışırdar
      set(C.skid.g.gain, loud * (1 - hard * .45) * .85, sq > this.sq ? .035 : .09); set(C.hard.g.gain, loud * hard * .75, .06); set(C.skid.s.playbackRate, rate, .08); set(C.hard.s.playbackRate, rate * .97, .08); set(this.skidLP.frequency, 3800 + min(slide, 20) * 220, .08); this.sq = sq;
      const paved = 1 - loose / 4; set(C.roll.g.gain, smooth(.8, 38, v) ** .8 * (.30 + paved * .70) * .42, .08); set(C.roll.s.playbackRate, .72 + smooth(0, 60, v) * .55, .12); set(this.rollLP.frequency, (500 + v * 75) * (.55 + paved * .45), .1);
      /* Çevre: duran ya da yavaş giden arabada ve yürürken duyulur; hızlandıkça yol ve rüzgâr sesi örter */
      const calm = 1 - smooth(1.5, 12, v), dry2 = 1 - this.rain * .6; this.gust = this.breeze(t); set(C.wind.g.gain, (ear ? 1 : calm) * (.025 + this.gust * (.26 + this.woods * .12)) * dry2, .25); set(this.windLP.frequency, 900 + this.gust * 3200 + this.woods * 1200, .3);
    } set(this.scrub.b.frequency, 1100 + min(slide, 25) * 40);
    set(this.gravel.g.gain, loose / 4 * smooth(2, 22, s.speed) * .5); set(this.thud.g.gain, min(1.2, s.rough * .5 + s.hit * .2 + (s.thump || 0) * .7), .015);
    set(this.echo.gain, s.bridge ? .55 : 0, .12); set(this.stream.g.gain, this.near * .10 + min(1, (s.water || 0) * 8) * smooth(1, 14, v) * .5, .1);
    this.ambienceNoiseLevel = this.masking(s, ear); this.birds.update(paused || this.muted ? 1 : this.ambienceNoiseLevel, this.day * (1 - smooth(.15, .6, this.rain)), this.place, !!ear);
    { const r = this.rival, k = r ? smooth(75, 4, r.d) : 0; set(this.rGain.gain, r ? k * k * (.10 + r.thr * .12) : 0, .07); if (r) { this.sampleRival(r, set); set(this.rOsc.frequency, r.rpm / 120 * (1 + clamp(r.closing, -60, 60) / 340), .04); set(this.rLP.frequency, 350 + 3200 * k * (.4 + r.thr * .6), .06); if (this.rPan.pan) set(this.rPan.pan, r.pan, .06); } }
    set(this.shower.g.gain, this.rain * .045, .3); set(this.hiss.g.gain, this.wet * smooth(4, 45, v) * .16);
  }

  /** Kendi arabamızın kayıtlı motor sesi. Dönüş: kayıt çalıyor mu. */
  sample(s, load, rev, over, set, t) {
    const id = s.spec?.id || 'f40', was = this.sampler; if (was?.id !== id) { if (soundOf(id)) { was?.stop(); this.sampler = new Sampler(this.ctx, id, this.sampLP); this.boost = 0; } else { if (was) { was.stop(); this.sampler = null; } fetchSound(id, this.ctx); } }
    const S = this.sampler, dt = clamp(t - (this.last ?? t), 0, .1); this.last = t; set(this.synth.gain, S ? 0 : 1, .05); if (!S) { set(this.turbo.gain, 0); return false; }
    const k = clamp(load, 0, 1), T = S.tone; S.set(s.rpm); set(S.out.gain, T.gain * (3.3 + k * .35 + over * .5), .04); set(this.sampLP.frequency, T.shut * (.7 + rev * .7) + (T.open - T.shut) * k * (.45 + rev * .55), .045);
    const want = k * smooth(.22, .62, rev); if (T.turbo && this.boost > .5 && k < .2 && s.shiftT <= 0 && !this.muted) { this.burst('bandpass', 2600, 1.1, .085 * T.turbo * this.boost, .30, 0, .02); this.burst('bandpass', 4300, 2, .04 * T.turbo * this.boost, .20, .03, .02); this.boost = .1; }       // gaz kesilince basınç boşalır
    this.boost = damp(this.boost, want, want > this.boost ? 2.6 : 5, dt); const b = this.boost; set(this.turbo.gain, T.turbo * b * b * .16, .05); set(this.turboBP.frequency, 2600 + b * 4200 + rev * 1500, .06); set(this.turboOsc.frequency, 2600 + b * 4200 + rev * 1500, .06); return true;
  }
  sampleRival(r, set) {
    const id = r.id; if (this.rSampler?.id !== id) { if (soundOf(id)) { this.rSampler?.stop(); this.rSampler = new Sampler(this.ctx, id, this.rLP); set(this.rSampler.out.gain, this.rSampler.tone.gain * 1.3, .05); } else { this.rSampler?.stop(); this.rSampler = null; fetchSound(id, this.ctx); } }
    set(this.rSynth.gain, this.rSampler ? 0 : 1, .05); this.rSampler?.set(r.rpm, 1 + clamp(r.closing, -60, 60) / 340, .04);
  }

  /** Tek vuruşluk ses: süzgeçten geçen gürültü patlaması. at: gecikme (sn). */
  burst(type, f, q, vol, len, at = 0, attack = .004) {
    const c = this.ctx, t = c.currentTime + at, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(1e-4, t + len); n.connect(b); b.connect(g); g.connect(this.master); n.start(t, Math.random() * 1.6, len + .05);
  }
  /** Tok vuruş: frekansı düşen sinüs. */
  knock(f0, f1, vol, len, at = 0) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + len + .02);
  }
  /** Geri sayım: üç kısa, bir uzun ve tiz ton. */
  tone(f, len, vol = .22) { if (!this.ctx || this.muted) return; const c = this.ctx, t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.setValueAtTime(vol, t + len * .7); g.gain.exponentialRampToValueAtTime(1e-4, t + len); g.connect(this.master); for (const [m, k] of [[1, 1], [2, .25]]) { const o = c.createOscillator(), a = c.createGain(); a.gain.value = k; o.frequency.value = f * m; o.connect(a); a.connect(g); o.start(t); o.stop(t + len + .02); } }
  /** Adım. surf: asphalt | bridge | gravel | grass | water; force: 1 = olağan. */
  step(surf, force = 1) {
    if (!this.ctx || this.muted) return; const v = force * (2.7 + Math.random() * .9), k = .88 + Math.random() * .24, wet = this.wet;
    if (surf === 'grass') { this.burst('lowpass', 900 * k, .5, .20 * v, .17, 0, .02); this.burst('bandpass', 3200 * k, .6, .035 * v, .13, .02, .03); this.knock(82 * k, 48, .10 * v, .09); }
    else if (surf === 'gravel') { this.burst('bandpass', 2300 * k, .7, .17 * v, .10); this.burst('bandpass', 3600 * k, .9, .10 * v, .09, .035); this.knock(95 * k, 55, .10 * v, .07); }
    else if (surf === 'water') { this.burst('bandpass', 950 * k, .8, .30 * v, .24, 0, .02); this.burst('highpass', 2600, .4, .06 * v, .30, .05, .04); }
    else { const deck = surf === 'bridge'; this.burst('bandpass', (deck ? 1150 : 1650) * k, .9, .15 * v, deck ? .10 : .065); this.knock((deck ? 128 : 112) * k, 62, (deck ? .22 : .14) * v, deck ? .15 : .08); if (deck) this.burst('bandpass', 800 * k, 1.2, .035 * v, .22, .06, .02); }
    if (wet > .3 && surf !== 'water') this.burst('bandpass', 2500 * k, .7, .07 * v * wet, .14, .01, .015);                                     // ıslak zeminde şıpırtı
  }
  /** Kontak. on: marş motorunun kesik kesik dönüşü (motor .75 sn sonra çalışır); değilse yalnızca anahtar sesi. */
  ignition(on) {
    if (!this.ctx || this.muted) return; this.burst('bandpass', 2700, 2.2, .10, .03); if (!on) return;
    for (let i = 0; i < 7; i++) { const t = .06 + i * .098; this.knock(150, 92, .20, .09, t); this.burst('bandpass', 760 + i * 14, 2.4, .26, .085, t, .02); this.burst('bandpass', 1900, 3, .07, .07, t + .015, .015); }
  }
  /** Kapı: mandal, açılış, ardından kapanış. */
  door(entering) {
    if (!this.ctx || this.muted) return; this.burst('bandpass', 2900, 2.5, .16, .035); this.burst('bandpass', 1500, 2, .11, .05, .05); const t = entering ? .72 : .80, k = entering ? .8 : 1;
    this.knock(118, 46, .62 * k, .20, t); this.burst('lowpass', 780, .7, .42 * k, .13, t); this.burst('bandpass', 2400, 1.8, .13 * k, .05, t + .018);
  }

  /** Sekme gizlenince sesi durdurur. */
  suspend(hidden) { if (this.ctx?.suspend) hidden ? this.ctx.suspend() : this.ctx.resume(); }
}
