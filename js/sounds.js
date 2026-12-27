/* global fetch */
/* Motor sesleri: gerçek kayıtlardan çıkarılmış, sabit devirli kesintisiz döngüler (audio/*.wav). Aynı anda en çok iki döngü duyulur; devir değiştikçe hızları kayar ve birbirine karışırlar.
   RX-7 ve RX-8'in döngüleri kayıt değildir: rotor ateşlemeleri tek tek hesaplanarak üretildi. Kaynaklar ve lisanslar: audio/ATIF.md */
import { clamp, smooth } from './utils.js';

/** Her döngü: [devir, başlangıç sn, bitiş sn] */
export const LOOPS = {
  f40: [[1000, 0.06, 1.74], [1650, 1.86, 3.31453], [2500, 3.43453, 4.87453], [3100, 4.99453, 6.38809], [3600, 6.50809, 7.84144], [4900, 7.96144, 9.43081], [6300, 9.55081, 10.92225], [7800, 11.04225, 12.42688]],
  sf90: [[1050, 0.06, 1.77428], [1650, 1.89428, 3.34881], [2450, 3.46881, 4.93819], [3000, 5.05819, 6.49819], [3500, 6.61819, 7.98963], [4800, 8.10962, 9.45963], [6200, 9.57963, 10.97319], [7900, 11.09319, 12.46028]],
  rx7: [[950, 0.06, 1.76525], [1500, 1.88525, 3.56525], [2300, 3.68525, 5.38091], [3300, 5.50091, 7.21], [4600, 7.33, 9.02566], [6200, 9.14566, 10.84887], [8000, 10.96888, 12.67137]],
  charger: [[750, 0.06, 1.82], [1100, 1.94, 3.68547], [1550, 3.80547, 5.19903], [2050, 5.31903, 6.72391], [2550, 6.84391, 8.25566], [3300, 8.37566, 9.83019], [4100, 9.95019, 11.41359], [5000, 11.53359, 12.97359]],
  viper: [[820, 0.06, 1.81609], [1400, 1.93609, 3.30753], [2150, 3.42753, 4.76706], [3200, 4.88706, 6.23706], [4500, 6.35706, 7.79706], [6200, 7.91706, 9.31062]],
  corvette: [[750, 0.06, 1.82], [1180, 1.94, 3.66881], [1900, 3.78881, 5.17828], [2800, 5.29828, 6.71256], [3700, 6.83256, 8.19472], [4600, 8.31472, 9.72341], [5700, 9.84341, 11.23287], [6900, 11.35287, 12.70941]],
  modena: [[1060, 0.06, 1.75812], [1640, 1.87813, 3.34153], [2350, 3.46153, 4.84025], [2800, 4.96025, 6.37453], [3700, 6.49453, 7.954], [4900, 8.074, 9.54337], [6400, 9.66338, 11.01337], [8300, 11.13337, 12.57916]],
  rx8: [[950, 0.06, 1.76525], [1500, 1.88525, 3.56525], [2300, 3.68525, 5.38091], [3300, 5.50091, 7.21], [4600, 7.33, 9.02566], [6400, 9.14566, 10.84253], [9000, 10.96253, 12.66253]],
  db11: [[660, 0.06, 1.69637], [1500, 1.81638, 3.25637], [2300, 3.37637, 4.78506], [3200, 4.90506, 6.25506], [4400, 6.37506, 7.84778], [5200, 7.96778, 9.35241], [6100, 9.47241, 10.88881]],
};
/** gain: arabalar arası denge; open, shut: gazda ve gaz kesikken tiz sınırı (Hz); turbo: ıslık ve basınç boşaltma şiddeti */
export const TONE = {
  f40: { gain: 1, open: 13000, shut: 2600, turbo: 1 }, sf90: { gain: 1, open: 9000, shut: 2200, turbo: .55 }, rx7: { gain: 1, open: 11000, shut: 2400, turbo: 1.1 }, charger: { gain: 1, open: 9000, shut: 1500, turbo: 0 }, viper: { gain: 1, open: 8000, shut: 1700, turbo: 0 },
  corvette: { gain: 1, open: 11000, shut: 2100, turbo: 0 }, modena: { gain: 1, open: 11000, shut: 2600, turbo: 0 }, rx8: { gain: 1, open: 13000, shut: 3000, turbo: 0 }, db11: { gain: 1, open: 10000, shut: 1900, turbo: .35 },
};
/** Garajda gösterilen kayıt atıfları. */
export const SOUND_CREDIT = {
  f40: { text: 'Motor sesi: “Ferrari 355 (motor bölmesi)”, enginemusic (Freesound), CC BY 3.0, “Ferrari 360 Spider”, PritzProductions (Freesound), CC0; uyarlandı', url: 'https://freesound.org/s/43484/' },
  sf90: { text: 'Motor sesi: “Ferrari 355 (motor bölmesi)”, enginemusic (Freesound), CC BY 3.0, “Ferrari 360 Spider”, PritzProductions (Freesound), CC0; uyarlandı', url: 'https://freesound.org/s/43484/' },
  charger: { text: 'Motor sesi: “1969 Charger”, chandie (Freesound), CC0, “Dodge Charger, 1979”, YleArkisto (Freesound), CC BY 4.0; uyarlandı', url: 'https://freesound.org/s/652466/' },
  viper: { text: 'Motor sesi: “Lamborghini Huracán V10”, JaimeLopes (Freesound), CC BY 4.0; uyarlandı', url: 'https://freesound.org/s/564375/' },
  corvette: { text: 'Motor sesi: “Corvette C5”, Galarne (Freesound), CC0; uyarlandı', url: 'https://freesound.org/s/360451/' },
  modena: { text: 'Motor sesi: “Ferrari 355 (motor bölmesi)”, enginemusic (Freesound), CC BY 3.0, “Ferrari 360 Spider”, PritzProductions (Freesound), CC0; uyarlandı', url: 'https://freesound.org/s/43484/' },
  db11: { text: 'Motor sesi: “Aston Martin DB9”, tall.alex (Freesound), CC BY 3.0; uyarlandı', url: 'https://freesound.org/s/73748/' },
};

/** Çevre ve teker döngüleri (audio/<ad>.wav): [başlangıç, bitiş] sn. skid: lastik ötüşü, skid2: sert kayma, roll: yuvarlanma, wind: ağaçlarda esinti. birds döngü değildir, ötüşlerin yerleri birds.js'te */
export const CLIPS = { skid: [.06, 10.76], skid2: [.06, 1.36], roll: [.06, 8.86], wind: [.06, 21.56], birds: null };

const bank = new Map();                                              // araba → { raw: Promise<ArrayBuffer>, buf: AudioBuffer }
/** Dosyayı indirir; ses motoru varsa çözer. Bitmediyse ya da olmadıysa oyun kendi ürettiği sesle sürer. */
export function fetchSound(id, ctx = null) {
  if (!LOOPS[id] && !(id in CLIPS)) return Promise.resolve(null); let e = bank.get(id); if (!e) bank.set(id, e = { raw: fetch(`audio/${id}.wav`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(() => null), buf: null, job: null });
  if (e.buf) return Promise.resolve(e.buf); if (!ctx) return e.raw;
  return e.job ||= e.raw.then(a => a && ctx.decodeAudioData(a)).then(b => e.buf = b || null).catch(() => null); }
export const soundOf = id => bank.get(id)?.buf || null;
/** Sürekli çalan bir çevre döngüsü; at: döngünün neresinden başlayacağı (0–1). */
export function playClip(ctx, id, to, at = Math.random()) { const [a, b] = CLIPS[id], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = soundOf(id); s.loop = true; s.loopStart = a; s.loopEnd = b; g.gain.value = 0; s.connect(g); g.connect(to); s.start(0, a + at * (b - a)); return { s, g }; }

/** Bir arabanın çalan döngüleri. */
export class Sampler {
  constructor(ctx, id, to) {
    this.id = id; this.ctx = ctx; this.tone = TONE[id]; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(to);
    this.voices = LOOPS[id].map(([rpm, a, b]) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = soundOf(id); s.loop = true; s.loopStart = a; s.loopEnd = b; g.gain.value = 0; s.connect(g); g.connect(this.out); s.start(0, a + Math.random() * (b - a)); return { s, g, rpm, k: 0 }; });
  }
  /** rpm: devir; shift: Doppler gibi ek hız çarpanı */
  set(rpm, shift = 1, tc = .02) {
    const t = this.ctx.currentTime, V = this.voices; let i = 0; while (i < V.length - 2 && rpm > V[i + 1].rpm) i++;
    const u = smooth(.2, .8, clamp(Math.log(Math.max(rpm, 300) / V[i].rpm) / Math.log(V[i + 1].rpm / V[i].rpm), 0, 1));
    V.forEach((v, j) => { const k = j === i ? Math.cos(u * Math.PI / 2) : j === i + 1 ? Math.sin(u * Math.PI / 2) : 0; if (k || v.k) { v.s.playbackRate.setTargetAtTime(rpm / v.rpm * shift, t, tc); v.g.gain.setTargetAtTime(k, t, .035); } v.k = k; });
  }
  /** Kısarak susturur ve kaynaklarını bırakır. */
  stop() { const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(0, t, .03); for (const v of this.voices) v.s.stop(t + .25); setTimeout(() => this.out.disconnect(), 400); }
}
