/* Kuşlar: tek tek kesilmiş gerçek ötüşler (audio/birds.wav) rastgele aralık, yön, uzaklık ve perdeyle çalınır; döngü yoktur.
   Türler yaşam alanına göre seçilir. Hattın kazancı (bus) dışarıdaki gürültüye bağlıdır: ses.js değil, GameAudio.ambienceNoiseLevel belirler. */
import { smooth, clamp } from './utils.js';
import { soundOf } from './sounds.js';

/** Tür → ötüşlerin dosyadaki yeri [başlangıç, süre] sn. */
export const CALLS = {
  blackbird: [[0.05, 2.6], [2.69, 2.25], [4.98, 2.5], [7.52, 2.7], [10.26, 2.3], [12.6, 2.4], [15.04, 2.2]],
  nightingale: [[17.28, 2.9], [20.22, 2.4], [22.66, 3.0], [25.7, 2.7], [28.44, 2.9], [31.38, 2.9]],
  chaffinch: [[34.32, 2.85], [37.21, 2.7]],
  songbird: [[39.95, 0.23], [40.22, 0.355], [40.615, 0.8]],
  lark: [[41.455, 3.5], [44.995, 3.5], [48.535, 3.5], [52.075, 3.5]],
  dove: [[55.615, 1.36], [57.015, 1.38]],
  gull: [[58.435, 0.35], [58.825, 0.45], [59.315, 0.7], [60.055, 1.35], [61.445, 4.15]],
};
/** Yaşam alanı → tür ağırlıkları ve ne sıklıkta ötüldüğü (1: 3–14 sn arayla). */
export const HABITAT = {
  forest: { rate: 1, birds: { blackbird: .30, chaffinch: .24, songbird: .28, nightingale: .18 } },
  steppe: { rate: .7, birds: { lark: .55, songbird: .20, chaffinch: .10, dove: .15 } },
  coast: { rate: .7, birds: { gull: .85, songbird: .15 } },
  town: { rate: .65, birds: { dove: .55, blackbird: .20, songbird: .25 } },
};
/** Türün sesi: kazanç, perde oynaması, en az ve en çok uzaklık (0 yanında, 1 uzakta). */
const VOICE = { blackbird: [.9, .04, .15, .9], nightingale: [.62, .04, .35, 1], chaffinch: [.8, .05, .15, .9], songbird: [.7, .10, .1, .8], lark: [.6, .04, .4, 1], dove: [.9, .06, .2, .9], gull: [.7, .07, .3, 1] };
const pick = (o, r) => { let s = 0; for (const k in o) s += o[k]; r *= s; for (const k in o) if ((r -= o[k]) <= 0) return k; return Object.keys(o)[0]; };

export class Birds {
  constructor(ctx, to) {
    this.ctx = ctx; this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(to); this.level = 0; this.next = 0; this.live = new Set(); this.last = ''; this.kind = ''; this.count = 0;
    if (ctx.createConstantSource) { const z = ctx.createConstantSource(); z.offset.value = 0; z.connect(this.bus); z.start(); }                                        // sessiz kaynak: hat uyumaz, kazanç geçişleri kuş yokken de işler
    /* Açık havanın kısa yankısı: uzaktaki kuş daha çok yankıyla duyulur */
    const n = Math.floor(ctx.sampleRate * .9), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let low = 0; for (let i = 0; i < n; i++) { low += (Math.random() * 2 - 1 - low) * .55; d[i] = low * Math.exp(-i / n * 6.5) * smooth(0, .02, i / n); } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; this.verb.connect(this.bus);
  }
  /** Her karede. noise: maskeleyen gürültü 0–1; day: gündüz 0–1; place: yaşam alanlarının payı { forest, steppe, coast, town }; foot: yaya mı. */
  update(noise, day, place, foot) {
    const t = this.ctx.currentTime, want = noise > .8 ? 0 : (1 - smooth(.12, .8, noise)) * day * (foot ? 1 : .8);
    if (want < this.level - .004 || want > this.level + .004) { this.bus.gain.setTargetAtTime(want, t, want < this.level ? .07 : 1.1); this.level = want; }           // gürültü gelince anında söner, sessizlikte yavaşça açılır
    if (want < .05) { if (this.live.size && this.quiet === undefined) this.quiet = t; if (t - this.quiet > .5) for (const s of this.live) s.stop(); this.next = Math.max(this.next, t + 1.8 + Math.random() * 2.5); return; }
    this.quiet = undefined; if (t < this.next || !soundOf('birds')) return;
    const w = {}; let most = 0; for (const h in HABITAT) { w[h] = (place[h] || 0) * HABITAT[h].rate; most = Math.max(most, w[h]); } this.next = t + 3 + Math.random() ** 1.4 * 11; if (Math.random() > most) return;                     // kuşun az olduğu yerde sıra boş geçer
    let kind = pick(HABITAT[pick(w, Math.random())].birds, Math.random()); if (kind === this.kind && Math.random() < .6) kind = pick(HABITAT[pick(w, Math.random())].birds, Math.random()); this.kind = kind;
    const pan = (Math.random() < .5 ? -1 : 1) * (.15 + Math.random() * .7), end = this.phrase(kind, t + .02, pan);
    if (Math.random() < .28) this.phrase(kind === 'nightingale' || kind === 'lark' ? 'songbird' : kind, end + .3 + Math.random() * 1.3, -pan * (.5 + Math.random() * .5), .25);                       // karşıdan başka bir kuş yanıt verir
    this.next = Math.max(this.next, end + 2);
  }
  /** Bir kuşun söylediği: türüne göre bir ya da birkaç ötüş. Dönüş: bittiği an. */
  phrase(kind, t, pan, away = 0) {
    const R = Math.random, L = CALLS[kind], [gain, bend, near, far] = VOICE[kind], dist = clamp(near + (far - near) * R() + away, 0, 1), pitch = 1 + (R() * 2 - 1) * bend; this.count++;
    const one = (j, at, k = 1, p = 1) => this.call(L[j], at, { pan: clamp(pan + (R() - .5) * .12, -1, 1), dist, rate: pitch * p * (1 + (R() - .5) * .012), gain: gain * k }), other = n => { let j; do j = Math.floor(R() * n); while (n > 1 && kind + j === this.last); this.last = kind + j; return j; };
    if (kind === 'songbird') {                                                                   // kısa notalar: tek, çift, üçlü ya da küçük dizi
      const form = R(); if (form < .2) return one(2, t); const n = form < .45 ? 1 : form < .7 ? 2 : 3 + Math.floor(R() * 3), gap = .10 + R() * .22, step = 1 + (R() - .5) * .05; let j = R() < .5 ? 0 : 1; const swap = R() < .5; for (let i = 0; i < n; i++) { t = one(j, t, 1 - i * .06, step ** i) + gap * (.85 + R() * .3); if (swap) j = 1 - j; } return t; }
    if (kind === 'dove') { const n = 2 + Math.floor(R() * 3), gap = .18 + R() * .2; for (let i = 0; i < n; i++) t = one(other(L.length), t, i ? 1 : .85) + gap; return t; }
    if (kind === 'gull') { if (R() < .22) return one(4, t); const n = 1 + Math.floor(R() * 3); for (let i = 0; i < n; i++) t = one(other(4), t, 1 - i * .12) + .15 + R() * .7; return t; }
    return one(other(L.length), t);
  }
  /** Tek ötüş: kaynak → uzaklık süzgeci → yön → hat; bir bölümü yankıya gider. */
  call([from, len], t, { pan, dist, rate, gain }) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), wet = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), v = gain * (1 - dist * .68);
    s.buffer = soundOf('birds'); s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = 11000 - dist * 6500; g.gain.value = v; wet.gain.value = v * (.10 + dist * .45);
    if (p.pan) { p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(clamp(pan + (Math.random() - .5) * .18, -1, 1), t + len / rate); }
    s.connect(f); f.connect(g); f.connect(wet); g.connect(p); p.connect(this.bus); wet.connect(this.verb); s.start(t, from, len); this.live.add(s); s.onended = () => { this.live.delete(s); for (const n of [f, g, wet, p]) n.disconnect(); }; return t + len / rate;
  }
}
