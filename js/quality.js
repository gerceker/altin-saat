/* Grafik kalitesi: üç kademe ve ekran kartını tanıyan otomatik seçim. Kademeler hem ekran kartının (piksel, gölge, son işlem) hem işlemcinin (çizim çağrısı) yükünü kısar. */
import { renderer } from './scene.js';

/** res: en yüksek ve en düşük çözünürlük oranı; msaa: kenar yumuşatma örneği (0: ucuz FXAA); shadow: gölge haritası ve yarı genişliği (m); far: ayrıntıların görüş uzaklığı katsayısı;
    mirror: kaç karede bir yansıma yüzü çizileceği; clouds: bulut haritasının genişliği ve kaç karede bir dilim işleneceği; bloom, blur, ssr: parıltı, hız bulanıklığı, ıslak yol yansıması */
export const LEVELS = {
  low: { name: 'Düşük', res: [.8, .5], msaa: 0, shadow: [1024, 48], far: .5, mirror: 8, clouds: [2048, 3], bloom: false, blur: false, ssr: false },
  mid: { name: 'Orta', res: [1, .6], msaa: 2, shadow: [2048, 64], far: .75, mirror: 4, clouds: [2048, 1], bloom: true, blur: true, ssr: true },
  high: { name: 'Yüksek', res: [1.75, .7], msaa: 4, shadow: [4096, 80], far: 1, mirror: 3, clouds: [4096, 1], bloom: true, blur: true, ssr: true },
};
export const CHOICES = ['auto', 'low', 'mid', 'high'], below = { high: 'mid', mid: 'low' };

/** Tarayıcının kullandığı ekran kartı. */
export const GPU = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } })();
/** Donanım hızlandırma kapalı: grafikleri işlemci çiziyor. */
const SOFT = /swiftshader|llvmpipe|softpipe|basic render|software/i;
export const software = SOFT.test(GPU);
/** Ekran kartının adından ilk tahmin; yanlış çıkarsa otomatik seçim oyunda kademe düşürür. */
export function guess(name = GPU) {
  if (SOFT.test(name) || /\b(U?HD|Iris)\b.*Graphics|Intel.*Graphics(?!.*Arc)|Radeon(\(TM\))? (Graphics|Vega \d+ (Mobile )?Graphics|R[2-7] Graphics)|Mali|Adreno|PowerVR|Videocore|GeForce (GT|MX) ?\d|GeForce \d{3}M/i.test(name) && !/Arc/i.test(name)) return 'low';
  if (/Arc|Apple|GeForce GTX? ?([4-9]\d\d|10[35]0)|Radeon(\(TM\))? (HD|R[79]|RX (4|5)[56]0|\d{3}M)|Quadro/i.test(name)) return 'mid';
  return 'high'; }
/** "ANGLE (Intel, Intel(R) UHD Graphics (0x…) Direct3D11 …)" → "Intel UHD Graphics" */
export const gpuName = (GPU.match(/^ANGLE \([^,]*, (.+?)(?: \(0x| Direct3D| vs_|, |\)$)/)?.[1] || GPU).replace(/ANGLE Metal Renderer: |\((R|TM)\)/gi, '').replace(/\s+/g, ' ').slice(0, 34);
