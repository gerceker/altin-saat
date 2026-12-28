/* Toprak köy yolunun yüzeyi: tümsek, çukur ve tekerlek izi. Görüntü (village.js) ve araç fiziği (physics.js) aynı fonksiyonu okur:
   gördüğün çukur, tekerleğin düştüğü çukurdur. */
import { abs, min, max, sin, floor } from './utils.js';

export const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };
export const noise = (x, z) => { const i = floor(x), k = floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, k) * (1 - a) + hash(i + 1, k) * a) * (1 - b) + (hash(i, k + 1) * (1 - a) + hash(i + 1, k + 1) * a) * b; };
export const ramp = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Tekerlek izinin derinliği (0–1). s: yol boyunca (m), f: yanal konum / yarı genişlik. */
export const rutAt = (s, f) => ramp(.24, .03, abs(abs(f) - .47 - (noise(s * .09, f < 0 ? 7 : 14) - .5) * .34));

/** Yol kotuna göre yükseklik (m). Yolun iki ucunda düzleşir. */
export function dirtHeight(x, z, s, f, len) {
  const swell = (noise(x * .23, z * .23) - .5) * .15, lumps = (noise(x * .6, z * .6) - .5) * .032, hole = ramp(.64, .86, noise(x * .42 + 37, z * .42 + 11)) * .09;
  const rut = rutAt(s, f) * .05 * (.5 + noise(s * .21, f < 0 ? 13 : 26));
  return max(-.11, min(.075, -.008 + swell + lumps - hole - rut)) * ramp(0, 7, min(s, len - s));
}
