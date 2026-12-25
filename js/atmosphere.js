/* Saat ve yağmurdan gökyüzü, güneş/ay, pus ve ışık değerleri. Anahtar saatler arasında ara değer alınır, sonuç ATMO dizisine yazılır.
   Renkler doğrusal uzaydadır. 17.30 anahtarı oyunun özgün "altın saat" görünümüdür. */
import { PI, sin, cos, clamp, lerp, max, mod, smooth } from './utils.js';
import { ATMO } from './scene.js';

export const GOLD = 17.5, PRESETS = [['Sabah', 7.5], ['Öğle', 12.5], ['Altın Saat', GOLD], ['Gece', 22.5]];
const RISE = 6, SET = 19.3, RAD = PI / 180;

/* cold/warm: ufkun güneşe uzak/yakın yanı, glow: güneş çevresi, zen: tepe, halo: güneş halesi, disc: güneş yüzü, cD/cL: bulutun gölge/ışık yüzü,
   gnd: yansımalardaki yer, dark: karanlık derecesi (lamba, far ve yıldızlar buna bakar) */
const NIGHT = { cold: [.0145, .0215, .040], warm: [.0175, .0245, .042], glow: [0, 0, 0], zen: [.0046, .0080, .0190], halo: [0, 0, 0], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.010, .013, .021], cL: [.021, .027, .041], gnd: [.006, .007, .010], fog: .00075, env: 1.35, exp: 1.62, dark: 1 };
const KEYS = [
  { h: 0, ...NIGHT }, { h: 4.3, ...NIGHT },
  { h: 5.35, cold: [.045, .058, .095], warm: [.26, .145, .105], glow: [.22, .085, .035], zen: [.017, .029, .064], halo: [.2, .08, .03], sun: [1, .45, .2], sunI: 0, disc: [0, 0, 0], cD: [.05, .05, .075], cL: [.24, .12, .10], gnd: [.012, .013, .016], fog: .00085, env: 1, exp: 1.38, dark: .90 },
  { h: 6.0, cold: [.17, .20, .28], warm: [.72, .42, .26], glow: [.50, .24, .10], zen: [.070, .115, .21], halo: [1, .55, .28], sun: [1, .46, .20], sunI: 1.6, disc: [40, 20, 8], cD: [.22, .22, .28], cL: [1.0, .55, .36], gnd: [.032, .030, .030], fog: .00095, env: .95, exp: 1.28, dark: .55 },
  { h: 6.8, cold: [.33, .38, .47], warm: [.80, .62, .46], glow: [.42, .27, .16], zen: [.13, .20, .34], halo: [1, .72, .46], sun: [1, .62, .36], sunI: 3.4, disc: [50, 36, 24], cD: [.46, .46, .52], cL: [1.2, .88, .66], gnd: [.066, .062, .056], fog: .00090, env: .92, exp: 1.20, dark: .22 },
  { h: 8, cold: [.42, .50, .60], warm: [.78, .73, .66], glow: [.32, .26, .19], zen: [.14, .245, .415], halo: [1, .86, .68], sun: [1, .80, .60], sunI: 4.9, disc: [55, 48, 40], cD: [.62, .64, .68], cL: [1.24, 1.14, 1.0], gnd: [.085, .082, .074], fog: .00074, env: .92, exp: 1.12, dark: .05 },
  { h: 12.5, cold: [.45, .55, .67], warm: [.62, .67, .72], glow: [.20, .19, .17], zen: [.105, .215, .42], halo: [1, .95, .86], sun: [1, .92, .81], sunI: 5.4, disc: [55, 53, 49], cD: [.64, .67, .72], cL: [1.24, 1.24, 1.21], gnd: [.092, .090, .082], fog: .00052, env: .92, exp: 1.02, dark: 0 },
  { h: 16, cold: [.44, .52, .61], warm: [.73, .70, .65], glow: [.30, .26, .20], zen: [.14, .245, .41], halo: [1, .88, .72], sun: [1, .84, .66], sunI: 5.2, disc: [55, 49, 42], cD: [.64, .65, .69], cL: [1.25, 1.17, 1.06], gnd: [.088, .085, .077], fog: .00062, env: .92, exp: 1.10, dark: .03 },
  { h: GOLD, cold: [.43, .48, .54], warm: [.82, .72, .60], glow: [.38, .304, .2204], zen: [.17, .26, .39], halo: [1, .82, .60], sun: [1, .76052, .52712], sunI: 4.9, disc: [55, 46, 36], cD: [.64, .64, .66], cL: [1.25, 1.08, .90], gnd: [.085, .080, .070], fog: .00070, env: .92, exp: 1.18, dark: .14 },
  { h: 18.55, cold: [.29, .315, .39], warm: [.92, .56, .31], glow: [.62, .33, .13], zen: [.105, .16, .275], halo: [1, .60, .28], sun: [1, .50, .21], sunI: 4.0, disc: [55, 30, 12], cD: [.40, .37, .41], cL: [1.32, .77, .43], gnd: [.056, .050, .044], fog: .00080, env: .95, exp: 1.22, dark: .34 },
  { h: 19.2, cold: [.125, .14, .205], warm: [.80, .35, .135], glow: [.74, .28, .07], zen: [.045, .070, .142], halo: [1, .42, .13], sun: [1, .36, .12], sunI: 2.4, disc: [46, 16, 4], cD: [.16, .14, .18], cL: [.95, .42, .20], gnd: [.026, .023, .024], fog: .00088, env: 1, exp: 1.31, dark: .68 },
  { h: 19.85, cold: [.042, .053, .090], warm: [.30, .125, .060], glow: [.30, .095, .025], zen: [.0130, .0215, .051], halo: [.2, .07, .02], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.040, .038, .058], cL: [.24, .10, .07], gnd: [.010, .010, .013], fog: .00086, env: 1, exp: 1.39, dark: .92 },
  { h: 20.7, cold: [.0165, .0235, .044], warm: [.047, .034, .043], glow: [.03, .012, .006], zen: [.0052, .0090, .0215], halo: [0, 0, 0], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.015, .017, .027], cL: [.040, .032, .044], gnd: [.005, .006, .008], fog: .00080, env: 1.2, exp: 1.56, dark: 1 },
  { h: 21.6, ...NIGHT }, { h: 24, ...NIGHT } ];

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], scale = (a, k) => a.map(v => v * k), luma = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
/** Yön: el = ufuktan yükseklik, az = denizden (+z) sağa (+x) açı; derece. */
const direction = (el, az) => { const c = cos(el * RAD); return [sin(az * RAD) * c, sin(el * RAD), cos(az * RAD) * c]; };
const elevation = h => h >= RISE && h <= SET ? 50.36 * sin(PI * (h - RISE) / (SET - RISE)) : -42 * sin(PI * mod(h - SET, 24) / (24 - SET + RISE));
const brightness = (cold, warm, sunI) => .15 * (luma(cold) + luma(warm)) + .12 * sunI, DAY = brightness([.43, .48, .54], [.82, .72, .60], 4.9);

/** hour: 0–24, rain ve wet: 0–1. ATMO'yu doldurur; ışık, pozlama ve sis için sayıları döndürür. */
export function atmosphere(hour, rain, wet) {
  let k = 1; while (KEYS[k].h < hour) k++; const a = KEYS[k - 1], b = KEYS[k], t = clamp((hour - a.h) / (b.h - a.h), 0, 1), o = {};
  for (const n in a) if (n !== 'h') o[n] = Array.isArray(a[n]) ? mix3(a[n], b[n], t) : lerp(a[n], b[n], t);
  const el = elevation(hour), sun = direction(el, 42.51 + (GOLD - hour) * 13), night = mod(hour - SET, 24) / (24 - SET + RISE), up = night < 1 ? sin(PI * night) : 0, moon = direction(8 + 36 * up, 78 - 96 * clamp(night, 0, 1));
  o.sunI *= smooth(-1.2, 3.5, el); const moonI = smooth(.08, .24, night) * smooth(1, .88, night) * (night < 1 ? 1 : 0);

  /* Kapalı hava: renkler aynı parlaklıkta griye yaklaşır, sonra kısılır; güneş bulutun arkasında kalır */
  if (rain > 0) { const g = luma(o.cold) * .5 + luma(o.warm) * .28 + luma(o.zen) * .22, r = rain * .90, tint = (c, m) => mix3(c, scale(m, g), r);
    o.cold = tint(o.cold, [.60, .65, .71]); o.warm = tint(o.warm, [.76, .755, .75]); o.zen = tint(o.zen, [.43, .47, .53]); o.cD = tint(o.cD, [.30, .33, .38]); o.cL = tint(o.cL, [.80, .83, .87]); o.gnd = scale(o.gnd, 1 - .45 * rain);
    o.glow = scale(o.glow, 1 - .93 * rain); o.halo = scale(o.halo, 1 - rain); o.disc = scale(o.disc, max(0, 1 - 1.6 * rain)); o.sunI *= 1 - .94 * rain; o.fog += .00145 * rain; o.exp *= 1 + .06 * rain; }
  o.dark = clamp(o.dark + rain * .42 * (1 - o.dark * .4), 0, 1);
  o.lamp = smooth(.34, .92, o.dark); o.amb = max(clamp(brightness(o.cold, o.warm, o.sunI) / DAY, 0, 1.1), .02 + .05 * o.lamp);
  o.lit = o.sunI > 0 ? sun : moon; o.lightColor = o.sunI > 0 ? o.sun : [.55, .68, 1]; o.lightI = o.sunI > 0 ? o.sunI : .62 * moonI * (1 - .8 * rain); o.hemi = smooth(.30, 1, o.dark);

  ATMO.set([...sun, rain, ...o.cold, wet, ...o.warm, o.lamp, ...o.glow, o.amb, ...o.zen, rain, ...o.cD, smooth(.6, 1, a.dark + (b.dark - a.dark) * t) * (1 - rain), ...o.cL, moonI * (1 - .9 * rain), ...moon, 0, ...o.disc, 0, ...o.halo, 0, ...o.gnd, 0]);
  return o;
}
