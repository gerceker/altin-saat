/* Yol üreticisi: kontrol noktalarından eşit aralıklı örnekler ve "dünya → yol" sorgusu. Ana tur, tali yollar ve dere aynı yapıyı kullanır.
   Yerel eksenler: lat = gidiş yönünün sağına uzaklık (m), up = yüzeyden yükseklik (m). */
import * as THREE from 'three';
import { abs, max, min, hypot, atan2, clamp, lerp, smooth, wrapPi, mod } from './utils.js';

/** @param o ctrl: [x, yükseklik, z] noktaları; closed: kapalı tur; hw: asfaltın yarı genişliği; blurXZ / blurY: yumuşatma adımı;
    shape(s, uzunluk): yüksekliğe eklenen kasis (m); bank: [viraj katsayısı, en büyük enine eğim]; margin: asfalttan bariyere uzaklık; kerbs: virajlarda bordür */
export function makeRoad(o) {
  const { ctrl, closed = false, hw = 6.5, blurXZ = 90, blurY = 900, shape = null, bank: [bankK, bankMax] = [2.4, .06], margin = 2.3, kerbs = false, narrow = 5 } = o;
  const curve3 = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(...p)), closed, 'centripetal'); curve3.arcLengthDivisions = max(3000, ctrl.length * 40);
  const N = Math.round(curve3.getLength() / 2) + (closed ? 0 : 1), at = closed ? i => mod(i, N) : i => i < 0 ? 0 : i >= N ? N - 1 : i, P = curve3.getSpacedPoints(closed ? N : N - 1).slice(0, N);   // yaklaşık 2 m'de bir örnek
  /** [1 2 1]/4 yumuşatma; açık yolda uçlar yerinde kalır. */
  const blur = (arr, it, pin = false) => { for (let k = 0; k < it; k++) { const s = arr.slice(); for (let i = pin && !closed ? 1 : 0, n = pin && !closed ? N - 1 : N; i < n; i++) arr[i] = (s[at(i - 1)] + 2 * s[i] + s[at(i + 1)]) / 4; } return arr; };
  const X = blur(P.map(p => p.x), blurXZ, true), Z = blur(P.map(p => p.z), blurXZ, true), Y = blur(P.map(p => p.y), blurY, true);
  // Yumuşatma aralıkları bozar: toplam uzunluğa göre yeniden eşit aralıkla
  const M = closed ? N : N - 1, cum = [0]; for (let i = 0; i < M; i++) { const j = at(i + 1); cum.push(cum[i] + hypot(X[j] - X[i], Z[j] - Z[i])); }
  const length = cum[M], ds = length / M, px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  for (let i = 0, k = 0; i < N; i++) { const s = min(i * ds, length - 1e-6); while (cum[k + 1] < s) k++; const f = (s - cum[k]) / (cum[k + 1] - cum[k]), b = at(k + 1);
    px[i] = lerp(X[k], X[b], f); py[i] = lerp(Y[k], Y[b], f) + (shape ? shape(i * ds, length) : 0); pz[i] = lerp(Z[k], Z[b], f); }
  const tx = new Float32Array(N), tz = new Float32Array(N), yaw = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = hypot(dx, dz); tx[i] = dx / l; tz[i] = dz / l; yaw[i] = atan2(-tx[i], -tz[i]); }
  const curv = blur(Array.from(yaw, (_, i) => { const a = at(i - 1), b = at(i + 1); return wrapPi(yaw[b] - yaw[a]) / ((closed ? 2 : b - a) * ds); }), 12);   // + = sola viraj
  const bank = blur(curv.map(k => clamp(k * bankK, -bankMax, bankMax)), 60);                                  // viraj dışı yüksek
  // Bariyer uzaklıkları: viraj dışında kaçış alanı genişler
  const wide = k => 5 * smooth(.005, .016, k), offR = blur(curv.map(k => hw + margin + wide(k)), 80), offL = blur(curv.map(k => hw + margin + wide(-k)), 80);
  const kerb = kerbs ? blur(curv.map(k => abs(k)), 20).map(k => k > .0062) : curv.map(() => false);
  // Görünen asfalt yarı genişliği: düzlükte dar, bordürlü ya da keskin virajda hw'ye genişler
  const tight = kerbs ? kerb : curv.map(k => abs(k) > .012), paved = blur(kerb.map((_, i) => { for (let d = -14; d <= 14; d++) if (tight[at(i + d)]) return hw; return narrow; }), 40);
  const zero = () => new Float32Array(N);

  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (let i = 0; i < N; i++) { bx0 = min(bx0, px[i]); bx1 = max(bx1, px[i]); bz0 = min(bz0, pz[i]); bz1 = max(bz1, pz[i]); }
  /* Tam taramayı hızlandıran kutular: 96 örneklik her parçanın çevresi. Daha yakını bulunmuş uzak parçalar örnek örnek gezilmez; sonuç aynıdır. */
  const SPAN = 96, boxes = []; for (let a = 0; a < N; a += SPAN) { const b = [1e9, -1e9, 1e9, -1e9]; for (let i = a; i < min(a + SPAN, N); i++) { b[0] = min(b[0], px[i]); b[1] = max(b[1], px[i]); b[2] = min(b[2], pz[i]); b[3] = max(b[3], pz[i]); } boxes.push(b); }
  let last = 0;
  const road = {
    id: 0, name: '', ...o, hw, closed, N, ds, length, px, py, pz, tx, tz, yaw, curv, bank, offL, offR, paved, kerb,
    padL: zero(), padR: zero(),              // seyir cebi: asfaltın o yandaki ek genişliği
    lane: o.lane || 0,                       // aracın koyulacağı şeridin orta çizgiden uzaklığı
    median: new Uint8Array(N),               // 1: ortada beton ayırıcı var
    rail: [new Uint8Array(N).fill(1), new Uint8Array(N).fill(1)],            // [sol, sağ] çelik bariyer
    curb: o.curb || 0,                       // yükseltilmiş kaldırım (m)
    span: new Uint8Array(N), deck: zero(),   // 1 köprü, 2 sığ geçit; deck: köprü başından uzaklık (m)
    waterY: 0,                               // sığ geçitteki su yüzeyi
    near: null,                              // kavşak çevresinde [komşu yol, onun örneği] listeleri (network.js)
    at, blur,
    /** Yolu çevreleyen kutuya uzaklık: uzak yollar taranmadan elenir. */
    gap: (x, z) => hypot(max(bx0 - x, x - bx1, 0), max(bz0 - z, z - bz1, 0)),
    idx: s => at(Math.round(s / ds)),
    /** Yol çerçevesindeki noktayı dünyaya taşır: lat = sağa uzaklık, up = yol düzleminden yükseklik. Kavşakta yükseklik iki yolun karışımıdır. */
    world(i, lat, up, out) { out.x = px[i] - tz[i] * lat; out.z = pz[i] + tx[i] * lat; out.y = (road.join && road.near?.[i] ? road.join(out.x, out.z, i) : py[i] + bank[i] * lat) + up; return out; },
    /** Dünya (x,z) → yol: en yakın örnek, yanal uzaklık, yol yüksekliği, bariyer uzaklığı.
        hint = önceki örnek; yerel tepe tırmanışı kullanıldığı için maliyeti sabittir. hint < 0 bütün yolu tarar. */
    query(x, z, hint, out = {}) {
      const d2 = i => (x - px[i]) ** 2 + (z - pz[i]) ** 2;
      let i = hint, best = i < 0 ? Infinity : d2(i);
      if (i >= 0) for (let n = 0; n < 80; n++) { const a = at(i + 1), b = at(i - 1), da = d2(a), db = d2(b);
        if (da < best && da <= db) { i = a; best = da; } else if (db < best) { i = b; best = db; } else break; }
      if (best > 1600) { const near = (Math.sqrt(d2(last)) + 14) ** 2;                    // son yanıtın uzaklığı: bundan uzaktaki parçalar en yakını taşıyamaz
        for (let a = 0, n = 0; a < N; a += SPAN, n++) { const b = boxes[n], ex = max(b[0] - x, x - b[1], 0), ez = max(b[2] - z, z - b[3], 0); const e2 = ex * ex + ez * ez; if (e2 >= best || e2 > near) continue; for (let k = a, e = min(a + SPAN, N); k < e; k += 6) { const d = d2(k); if (d < best || i < 0) { best = d; i = k; } } }
        for (let k = i - 6, e = i + 6; k <= e; k++) { const q = at(k), d = d2(q); if (d < best) { best = d; i = q; } } last = i; }
      const al = (x - px[i]) * tx[i] + (z - pz[i]) * tz[i];
      const j = al >= 0 ? i : at(i - 1), k = at(j + 1), f = j === k ? 0 : clamp(j === i ? al / ds : 1 + al / ds, 0, 1);
      let ax = lerp(tx[j], tx[k], f), az = lerp(tz[j], tz[k], f); const l = hypot(ax, az); ax /= l; az /= l;
      const lat = (x - lerp(px[j], px[k], f)) * -az + (z - lerp(pz[j], pz[k], f)) * ax, R = lat > 0;
      out.i = i; out.s = (j + f) * ds; out.lat = lat; out.tx = ax; out.tz = az;
      out.over = closed || i > 0 && i < N - 1 ? 0 : i === 0 ? max(0, -al) : max(0, al);                       // açık yolun ucundan taşma
      out.y = lerp(py[j], py[k], f) + lerp(bank[j], bank[k], f) * lat;
      out.off = R ? lerp(offR[j], offR[k], f) : lerp(offL[j], offL[k], f);
      const pad = R ? road.padR : road.padL; out.edge = road.span[i] === 1 ? 99 : road.curb ? out.off + .3 : hw + lerp(pad[j], pad[k], f);   // köprüde kaldırım da betondur
      /* çizilen asfaltın kenarı: yol genişlediyse paved, kaldırımlı ana yolda bordür. Yalnız zemin için; yol seçimi ve yükseklik edge ile kalır */
      const asfalt = lerp(road.paved[j], road.paved[k], f) + lerp(pad[j], pad[k], f); out.asfalt = road.walks?.[i] && !road.village ? max(asfalt, out.off) : asfalt;
      out.kerb = kerb[i]; out.road = road; out.water = road.span[i] === 2 ? road.waterY : 0;
      return out;
    },
  };
  return road;
}
