/* Saat ve yağmurdan gökyüzü, güneş/ay, pus ve ışık değerleri. Anahtar saatler arasında ara değer alınır, sonuç ATMO dizisine yazılır.
   Renkler doğrusal uzaydadır. Altın saat 17.30-18.40 arasıdır: güneş ufkun 9-4 derece üstünde, sahil düzlüğünde sağ önden vurur. */
import { PI, sin, cos, curve, clamp, lerp, max, mod, smooth } from './utils.js';
import { ATMO } from './scene.js';

export const GOLD = 17.5, PRESETS = [['Sabah', 7.5], ['Öğle', 12.5], ['Altın Saat', GOLD], ['Gece', 22.5]];
const RISE = 6, SET = 19.3, RAD = PI / 180;

/* cold/warm: ufkun güneşe uzak/yakın yanı, glow: güneş çevresi, mid: ufkun üstündeki kuşak, zen: tepe, halo: güneş halesi, disc: güneş yüzü, cD: bulutun gölge yüzü, cL: buluta vuran güneş,
   cU: alçak güneşin bulut tabanına verdiği ışık, cir: tüy bulutu, gnd: yansımalardaki yer, dark: karanlık derecesi (lamba, far ve yıldızlar buna bakar), gold: altın saat payı (far ve stop gücü) */
const NIGHT = { cold: [.0145, .0215, .040], warm: [.0175, .0245, .042], glow: [0, 0, 0], mid: [.0085, .0140, .030], zen: [.0040, .0072, .0180], halo: [0, 0, 0], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.0085, .011, .019], cL: [.020, .026, .040], cU: [.002, .002, .002], gnd: [.006, .007, .010], fog: .00070, env: 1.35, exp: 1.55, dark: 1, cir: .3, gold: 0 };
const KEYS = [
  { h: 0, ...NIGHT }, { h: 4.3, ...NIGHT },
  { h: 5.35, cold: [.050, .062, .105], warm: [.28, .150, .110], glow: [.24, .085, .035], mid: [.040, .050, .105], zen: [.013, .025, .070], halo: [.2, .08, .03], sun: [1, .45, .2], sunI: 0, disc: [0, 0, 0], cD: [.030, .034, .062], cL: [.10, .055, .06], cU: [.16, .06, .05], gnd: [.012, .013, .016], fog: .00080, env: 1, exp: 1.30, dark: .90, cir: .6, gold: .2 },
  { h: 6.0, cold: [.21, .22, .32], warm: [.86, .46, .27], glow: [.60, .26, .10], mid: [.145, .155, .30], zen: [.038, .075, .205], halo: [1, .55, .28], sun: [1, .46, .20], sunI: 1.8, disc: [40, 20, 8], cD: [.13, .13, .20], cL: [.75, .42, .30], cU: [.62, .24, .13], gnd: [.032, .030, .030], fog: .00085, env: .95, exp: 1.25, dark: .55, cir: .7, gold: .6 },
  { h: 6.8, cold: [.38, .42, .52], warm: [.92, .66, .45], glow: [.44, .26, .14], mid: [.20, .27, .46], zen: [.050, .115, .305], halo: [1, .72, .46], sun: [1, .64, .37], sunI: 4.2, disc: [50, 36, 24], cD: [.23, .25, .34], cL: [1.0, .74, .55], cU: [.30, .16, .09], gnd: [.066, .062, .056], fog: .00072, env: .92, exp: 1.06, dark: .22, cir: .7, gold: .3 },
  { h: 8, cold: [.38, .55, .73], warm: [.62, .65, .66], glow: [.30, .24, .16], mid: [.105, .265, .59], zen: [.038, .128, .38], halo: [1, .86, .68], sun: [1, .82, .62], sunI: 5.2, disc: [55, 48, 40], cD: [.29, .35, .45], cL: [1.05, .94, .80], cU: [.05, .04, .03], gnd: [.085, .082, .074], fog: .00055, env: .90, exp: .92, dark: .05, cir: .5, gold: 0 },
  { h: 12.5, cold: [.36, .58, .78], warm: [.46, .64, .80], glow: [.13, .13, .11], mid: [.085, .255, .640], zen: [.024, .100, .365], halo: [1, .95, .86], sun: [1, .94, .85], sunI: 5.6, disc: [55, 53, 49], cD: [.31, .38, .49], cL: [1.05, 1.02, .97], cU: [0, 0, 0], gnd: [.092, .090, .082], fog: .00042, env: .90, exp: .86, dark: 0, cir: .5, gold: 0 },
  { h: 15.6, cold: [.38, .56, .74], warm: [.50, .60, .69], glow: [.17, .15, .11], mid: [.090, .250, .60], zen: [.032, .116, .37], halo: [1, .88, .72], sun: [1, .86, .69], sunI: 5.5, disc: [55, 49, 42], cD: [.30, .35, .45], cL: [1.06, .96, .82], cU: [.02, .014, .008], gnd: [.088, .085, .077], fog: .00048, env: .90, exp: .86, dark: .02, cir: .5, gold: 0 },
  { h: 16.7, cold: [.42, .47, .56], warm: [.90, .62, .37], glow: [.46, .25, .10], mid: [.185, .270, .47], zen: [.034, .092, .300], halo: [1, .78, .50], sun: [1, .70, .41], sunI: 5.6, disc: [55, 42, 28], cD: [.25, .27, .36], cL: [1.12, .84, .58], cU: [.34, .16, .06], gnd: [.080, .074, .064], fog: .00056, env: .90, exp: .95, dark: .10, cir: .6, gold: .5 },
  { h: GOLD, cold: [.36, .325, .385], warm: [.95, .415, .145], glow: [.78, .27, .055], mid: [.185, .195, .355], zen: [.022, .052, .205], halo: [1, .62, .28], sun: [1, .56, .245], sunI: 6.0, disc: [60, 36, 16], cD: [.150, .140, .225], cL: [1.10, .76, .47], cU: [1.05, .37, .085], gnd: [.062, .052, .044], fog: .00064, env: 1.1, exp: 1.02, dark: .20, cir: .7, gold: 1 },
  { h: 18.4, cold: [.235, .20, .280], warm: [.90, .365, .120], glow: [.85, .28, .055], mid: [.130, .122, .260], zen: [.014, .032, .145], halo: [1, .50, .18], sun: [1, .455, .165], sunI: 4.8, disc: [58, 28, 9], cD: [.090, .085, .155], cL: [.88, .50, .28], cU: [1.02, .32, .070], gnd: [.042, .034, .032], fog: .00070, env: 1.12, exp: 1.12, dark: .36, cir: .7, gold: 1 },
  { h: 19.15, cold: [.125, .115, .190], warm: [.76, .27, .090], glow: [.78, .26, .06], mid: [.078, .074, .178], zen: [.0085, .0205, .092], halo: [1, .42, .13], sun: [1, .36, .12], sunI: 2.6, disc: [46, 16, 4], cD: [.050, .047, .092], cL: [.42, .20, .12], cU: [.74, .22, .07], gnd: [.026, .023, .024], fog: .00074, env: 1, exp: 1.22, dark: .64, cir: 1, gold: .8 },
  { h: 19.85, cold: [.042, .053, .090], warm: [.31, .125, .060], glow: [.31, .095, .025], mid: [.026, .030, .070], zen: [.0072, .0130, .045], halo: [.2, .07, .02], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.018, .019, .038], cL: [.04, .02, .025], cU: [.20, .065, .04], gnd: [.010, .010, .013], fog: .00076, env: 1, exp: 1.34, dark: .92, cir: .8, gold: .3 },
  { h: 20.7, cold: [.0165, .0235, .044], warm: [.047, .034, .043], glow: [.03, .012, .006], mid: [.0100, .0155, .034], zen: [.0046, .0082, .0215], halo: [0, 0, 0], sun: [1, .4, .15], sunI: 0, disc: [0, 0, 0], cD: [.0095, .012, .021], cL: [.020, .024, .036], cU: [.010, .005, .005], gnd: [.005, .006, .008], fog: .00072, env: 1.2, exp: 1.50, dark: 1, cir: .4, gold: 0 },
  { h: 21.6, ...NIGHT }, { h: 24, ...NIGHT } ];

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], scale = (a, k) => a.map(v => v * k), luma = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
/** Yön: el = ufuktan yükseklik, az = denizden (+z) sağa (+x) açı; derece. */
const direction = (el, az) => { const c = cos(el * RAD); return [sin(az * RAD) * c, sin(el * RAD), cos(az * RAD) * c]; };
const ARC = curve([[RISE, 0], [7.5, 15], [9.5, 35], [12.5, 54], [15, 37], [16.5, 18], [GOLD, 9], [18.4, 4.4], [SET, 0]]);
const elevation = h => h >= RISE && h <= SET ? ARC(h) : -42 * sin(PI * mod(h - SET, 24) / (24 - SET + RISE));
const brightness = (cold, warm, sunI) => .15 * (luma(cold) + luma(warm)) + .12 * sunI, DAY = brightness([.38, .56, .74], [.50, .60, .69], 5.5);

/** hour: 0–24, rain ve wet: 0–1. ATMO'yu doldurur; ışık, pozlama ve sis için sayıları döndürür. */
export function atmosphere(hour, rain, wet) {
  let k = 1; while (KEYS[k].h < hour) k++; const a = KEYS[k - 1], b = KEYS[k], t = clamp((hour - a.h) / (b.h - a.h), 0, 1), o = {};
  for (const n in a) if (n !== 'h') o[n] = Array.isArray(a[n]) ? mix3(a[n], b[n], t) : lerp(a[n], b[n], t);
  const el = elevation(hour), sun = direction(el, 56 + (GOLD - hour) * 11), night = mod(hour - SET, 24) / (24 - SET + RISE), up = night < 1 ? sin(PI * night) : 0, moon = direction(8 + 36 * up, 78 - 96 * clamp(night, 0, 1));
  o.sunI *= smooth(-1.2, 2.2, el); const moonI = smooth(.08, .24, night) * smooth(1, .88, night) * (night < 1 ? 1 : 0);

  /* Kapalı hava: renkler aynı parlaklıkta griye yaklaşır, sonra kısılır; güneş bulutun arkasında kalır */
  if (rain > 0) { const g = luma(o.cold) * .5 + luma(o.warm) * .28 + luma(o.zen) * .22, r = rain * .90, tint = (c, m) => mix3(c, scale(m, g), r);
    o.cold = tint(o.cold, [.60, .65, .71]); o.warm = tint(o.warm, [.76, .755, .75]); o.mid = tint(o.mid, [.36, .39, .44]); o.zen = tint(o.zen, [.30, .33, .38]); o.cD = tint(o.cD, [.30, .33, .38]); o.cL = tint(o.cL, [.34, .355, .375]); o.cU = scale(o.cU, 1 - .95 * rain); o.gold *= 1 - .6 * rain; o.gnd = scale(o.gnd, 1 - .45 * rain);
    o.glow = scale(o.glow, 1 - .93 * rain); o.halo = scale(o.halo, 1 - rain); o.disc = scale(o.disc, max(0, 1 - 1.6 * rain)); o.sunI *= 1 - .988 * rain; o.fog += .00145 * rain; o.exp *= 1 + .06 * rain; }
  o.dark = clamp(o.dark + rain * .42 * (1 - o.dark * .4), 0, 1);
  o.lamp = smooth(.34, .92, o.dark); o.amb = max(clamp(brightness(o.cold, o.warm, o.sunI) / DAY, 0, 1.1), .02 + .05 * o.lamp);
  o.lit = o.sunI > 0 ? sun : moon; o.lightColor = o.sunI > 0 ? o.sun : [.55, .68, 1]; o.lightI = o.sunI > 0 ? o.sunI : .62 * moonI * (1 - .8 * rain); o.hemi = smooth(.30, 1, o.dark);

  ATMO.set([...sun, rain, ...o.cold, wet, ...o.warm, o.lamp, ...o.glow, o.amb, ...o.zen, rain, ...o.cD, smooth(.6, 1, a.dark + (b.dark - a.dark) * t) * (1 - rain), ...o.cL, moonI * (1 - .9 * rain), ...moon, 0, ...o.disc, 0, ...o.halo, 0, ...o.gnd, 0, ...o.mid, o.cir, ...o.cU, 0]);
  return o;
}
