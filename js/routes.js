/* Yarış parkurları: mevcut yolların parçalarından dikilen beş kapalı tur. Her tur 2 m'de bir örnek taşır: orta çizgi, sürülebilir genişlik, ideal çizgi, yükseklik ve
   araca göre hız profili. Sahneyi bilmez; yol ağına ve engellere yalnızca sorar. Bir parkur ilk kez istendiğinde kurulur. */
import { PI, sin, cos, abs, min, max, hypot, sqrt, atan2, clamp, lerp, smooth, wrapPi, mod } from './utils.js';
import { net, roads } from './network.js';
import { track, START_S } from './track.js';
import { obstaclesAt } from './obstacles.js';

const end = id => roads[id].length, L0 = track.length, FROM = 3830;
/** Parçalar: [yol, başlangıç, bitiş] (m). Bitiş küçükse yol ters yönde gidilir. İlk parçanın başı başlangıç çizgisidir. */
export const ROUTES = [
  { id: 'kisa', name: 'Kısa', title: 'Kordon Turu', note: 'Kordon ve şehir sokakları. Dik köşeler, kısa düzlükler.', km: 1.5, gates: 5,
    legs: () => [[8, 150, 320], [11, 0, 100], [7, 320, 480], [12, 100, 200], [6, 480, 160], [10, 200, 300], [5, 160, 0], [9, 300, 0], [8, 0, 150]] },
  { id: 'uzun', name: 'Uzun', title: 'Büyük Tur', note: 'Kıyı Yolu, şehir, liman, otoyol, yayla ve dağ geçidi tek turda.', km: 11.4, gates: 12,
    legs: () => [[0, START_S, 800], [3, 0, 645], [14, 0, end(14)], [7, 0, 160], [10, 100, 0], [8, 160, 480], [12, 0, 100], [7, 480, 640], [17, 0, end(17)], [4, 2273, end(4)], [18, 0, end(18)], [0, 1813, L0 + START_S]] },
  { id: 'engebeli', name: 'Engebeli', title: 'Zirve Tırmanışı', note: 'Dere Yolu, sığ geçit, taş köprü ve Zirve Yolu. Sürekli iniş çıkış.', km: 5.1, gates: 8,
    legs: () => [[0, START_S, 521], [1, 0, end(1)], [0, 2268, 2836], [2, 0, end(2)], [0, 3071, L0 + START_S]] },
  { id: 'hizli', name: 'Hızlı', title: 'O-55 Halkası', note: 'Otoyol düzlükleri ve geniş virajlar; dönüş Tepe Yolu üzerinden.', km: 6.5, gates: 8,
    legs: () => [[4, 900, 5337], [16, end(16), 0], [5, 320, 0], [15, 0, end(15)], [4, 630, 900]] },
  { id: 'mercan', name: 'Mercan', title: 'Mercan Halkası', note: 'Yalıyarlar, kemerli köprü, köy düzlüğü ve Kartal Geçidi: en uzun parkur.', km: 12.3, gates: 12,
    legs: () => { const at = (x, z) => roads[4].query(x, z, -1, {}).s; return [[19, FROM, end(19)], [20, 0, end(20)], [4, at(3880, -775), at(3562, -262)], [19, 0, FROM]]; } },
];
export const routeOf = id => ROUTES.find(r => r.id === id) || ROUTES[0];

/** Otoyolda gidilen şeridin ortası; daralan uçta sıfıra iner. */
const carriageway = (T, i) => T.style === 'highway' ? 5.8 * smooth(6.5, 10, T.hw + T.padR[i]) : 0;
function legPoints([id, a, b]) { const T = roads[id], dir = b > a ? 1 : -1, n = Math.round(abs(b - a) / T.ds), i0 = Math.round(a / T.ds), out = [];
  for (let k = 0; k <= n; k++) { const i = T.at(i0 + dir * k), l = dir * carriageway(T, i); out.push({ x: T.px[i] - T.tz[i] * l, z: T.pz[i] + T.tx[i] * l, y: T.py[i], tx: T.tx[i] * dir, tz: T.tz[i] * dir, h: T.base + i, way: T.style === 'highway' ? dir : 0 }); } return out; }
/** İki parçayı, en yakın oldukları yerde keser ve dönüşe göre açılan bir yayla bağlar. */
function join(A, B) {
  const na = min(A.length, 45), nb = min(B.length, 45); let best = 1e9, ia = 0, ib = 0;
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const p = A[A.length - 1 - i], q = B[j], d = hypot(p.x - q.x, p.z - q.z) + (i + j) * .02; if (d < best) { best = d; ia = i; ib = j; } }
  const p0 = A[A.length - 1 - ia], q0 = B[ib], turn = abs(wrapPi(atan2(q0.tx, q0.tz) - atan2(p0.tx, p0.tz))), cut = Math.round(lerp(8, 17, smooth(.1, 1.6, turn)) / 2);
  A.length = max(2, A.length - ia - cut); B.splice(0, min(ib + cut, B.length - 2));
  const p = A.at(-1), q = B[0], det = p.tx * q.tz - p.tz * q.tx, gap = hypot(q.x - p.x, q.z - p.z); let cx = (p.x + q.x) / 2, cz = (p.z + q.z) / 2;
  if (abs(det) > .15) { const u = ((q.x - p.x) * q.tz - (q.z - p.z) * q.tx) / det; if (u > 0 && u < gap * 1.5) { cx = p.x + p.tx * u; cz = p.z + p.tz * u; } }
  const n = max(2, Math.round(gap / 2)); for (let k = 1; k < n; k++) { const t = k / n, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t; A.push({ x: a * p.x + b * cx + c * q.x, z: a * p.z + b * cz + c * q.z, y: lerp(p.y, q.y, t), h: t < .5 ? p.h : q.h, way: p.way === q.way ? p.way : 0, turn }); }
}

export const WIDE = 1.15;                           // aracın ortasının kenara en az uzaklığı
function build(def) {
  const legs = def.legs().map(legPoints); for (let k = 0; k < legs.length; k++) { const A = legs[k], B = legs[(k + 1) % legs.length]; if (k < legs.length - 1) join(A, B); }
  /* Son parça ilk parçanın başladığı yerde biter: aynı nokta iki kez sayılmaz */
  legs.at(-1).pop(); const P = legs.flat(), M = P.length, cum = [0]; for (let i = 0; i < M; i++) { const a = P[i], b = P[(i + 1) % M]; cum.push(cum[i] + hypot(b.x - a.x, b.z - a.z)); }
  const length = cum[M], N = Math.round(length / 2), ds = length / N, F = () => new Float32Array(N), at = i => mod(i, N), px = F(), pz = F(), py = F(), hint = new Int32Array(N), way = new Int8Array(N);
  for (let i = 0, k = 0; i < N; i++) { const s = i * ds; while (cum[k + 1] < s) k++; const f = (s - cum[k]) / max(cum[k + 1] - cum[k], 1e-6), a = P[k], b = P[(k + 1) % M]; px[i] = lerp(a.x, b.x, f); pz[i] = lerp(a.z, b.z, f); py[i] = lerp(a.y, b.y, f); hint[i] = f < .5 ? a.h : b.h; way[i] = a.way; }
  const blur = (arr, it) => { for (let k = 0; k < it; k++) { const s = arr.slice(); for (let i = 0; i < N; i++) arr[i] = (s[at(i - 1)] + 2 * s[i] + s[at(i + 1)]) / 4; } return arr; }; blur(px, 6); blur(pz, 6);
  const tx = F(), tz = F(), yaw = F(), curv = F(); for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = hypot(dx, dz); tx[i] = dx / l; tz[i] = dz / l; yaw[i] = atan2(-tx[i], -tz[i]); }
  for (let i = 0; i < N; i++) curv[i] = wrapPi(yaw[at(i + 1)] - yaw[at(i - 1)]) / (2 * ds); blur(curv, 4);

  /* Barikatlar: rotadan ayrılan yolun ağzı kapatılır. Yol orada bitiyorsa (T kavşak) pano karşı kenara konur. dir: gidilecek yan, +1 sol */
  const blocks = [], L = def.legs(), far = (x, z) => { let b = 1e9; for (let i = 0; i < N; i += 2) b = min(b, (x - px[i]) ** 2 + (z - pz[i]) ** 2); return sqrt(b); };
  for (let k = 0; k < L.length; k++) { const [ia, a, b] = L[k], [ib, c, d] = L[(k + 1) % L.length]; if (ia === ib) continue; const A = roads[ia], B = roads[ib], da = b > a ? 1 : -1, db = d > c ? 1 : -1, i0 = A.at(Math.round(b / A.ds)), j0 = B.at(Math.round(c / B.ds)), turn = wrapPi(B.yaw[B.at(j0 + db * 8)] + (db < 0 ? PI : 0) - A.yaw[A.at(i0 - da * 4)] - (da < 0 ? PI : 0)), dir = turn > 0 ? 1 : -1;
    /* Yolun kendi devamı, yoksa düz karşıya uzanan bir başka yol, yoksa varılan yolun öbür ucu */
    const ways = [[A, i0, da]]; if (abs(turn) > .5) ways.push([B, j0, -db]); if (ia > 4 || ib > 4) for (const r of roads) if (r !== A && r !== B && r.gap(A.px[i0], A.pz[i0]) < 5) { const e = r.query(A.px[i0], A.pz[i0], -1, {}); if (abs(e.lat) < 3 && !e.over) ways.push([r, e.i, 1], [r, e.i, -1]); }
    for (const [r, from, step] of ways) for (let n = 3; n < 45; n++) { const i = from + step * n; if (!r.closed && (i < 0 || i >= r.N)) break; const j = r.at(i), two = r.style === 'highway' && r.hw + r.padR[j] > 9, l = two ? step * 5.8 : 0, x = r.px[j] - r.tz[j] * l, z = r.pz[j] + r.tx[j] * l; if (far(x, z) < 10.5) continue;
      if (!blocks.some(o => hypot(o.x - x, o.z - z) < 12)) blocks.push({ x, z, y: r.py[j] + r.bank[j] * l, yaw: r.yaw[j] + (step < 0 ? PI : 0), half: two ? 4.8 : min(r.paved[j], r.hw), dir: r === A ? dir : 0, h: r.base + j }); break; } }
  /* Sürülebilir genişlik: asfaltın, ayırıcının ya da bir engelin bittiği yere kadar iki yana yoklanır */
  const q = {}, open = (i, l) => { const x = px[i] - tz[i] * l, z = pz[i] + tx[i] * l; for (const b of blocks) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < 64 && abs(dx * sin(b.yaw) + dz * cos(b.yaw)) < 1.6 && abs(dx * cos(b.yaw) - dz * sin(b.yaw)) < b.half + .8) return false; }
    net.query(x, z, hint[i], q, py[i]); const T = q.road, e = min(T.paved[q.i], T.hw) + min(q.lat > 0 ? T.padR[q.i] : T.padL[q.i], 0); if ((q.over > 1 || abs(q.lat) > e) && net.inside(x, z, T, q.i) < 0) return false;                     // çatalda öbür yolun asfaltı da sayılır
    if (T.median[q.i] && abs(q.lat) < .9 || way[i] && q.lat * way[i] < .9 && T.hw + T.padR[q.i] > 9) return false;
    for (const o of obstaclesAt(x, z)) { if (o.temp || q.y > o.top - .15 || q.y + 1.2 < o.y) continue; const dx = x - o.x, dz = z - o.z; if (abs(dx * o.c - dz * o.s) < o.hx + .3 && abs(dx * o.s + dz * o.c) < o.hz + .3) return false; } return true; };
  const reach = sd => { const w = F(); for (let i = 0; i < N; i++) { let l = 0; while (l < 8.8 && open(i, sd * (l + 1.1))) l += 1.1; while (l < 8.8 && open(i, sd * (l + .3))) l += .3; w[i] = l; } const m = F(); for (let i = 0; i < N; i++) { m[i] = 9; for (let d = -3; d <= 3; d++) m[i] = min(m[i], w[at(i + d)]); } const soft = blur(m.slice(), 12); for (let i = 0; i < N; i++) m[i] = min(m[i], soft[i]); for (let n = 0; n < 2 * N; n++) { m[at(n + 1)] = min(m[at(n + 1)], m[at(n)] + ds * .14); m[at(-n - 1)] = min(m[at(-n - 1)], m[at(-n)] + ds * .14); } return m; };                       // daralma yavaş yavaş başlar
  const wR = reach(1), wL = reach(-1);

  /* İdeal çizgi: genişliğin içinde eğriliği en küçük yol. Kabadan inceye: önce 64 m'lik adımlar, sonda 2 m */
  const line = F(), lo = i => min(0, -wL[i] + WIDE + .15), hi = i => max(0, wR[i] - WIDE - .15), X = i => px[i] - tz[i] * line[i], Z = i => pz[i] + tx[i] * line[i];
  for (const st of [32, 16, 8, 4, 2, 1]) { const n = Math.floor(N / st), I = k => mod(k, n) * st;
    for (let it = 0; it < (st > 4 ? 60 : 90); it++) for (let k = 0; k < n; k++) { const i = I(k), a = I(k - 1), b = I(k + 1), c = I(k - 2), d = I(k + 2), mx = (4 * (X(a) + X(b)) - X(c) - X(d)) / 6, mz = (4 * (Z(a) + Z(b)) - Z(c) - Z(d)) / 6; line[i] = clamp(-(mx - px[i]) * tz[i] + (mz - pz[i]) * tx[i], lo(i), hi(i)); }
    if (st > 1) for (let k = 0; k < n; k++) { const i = I(k), b = I(k + 1), m = k === n - 1 ? N - i : st; for (let j = 1; j < m; j++) line[i + j] = clamp(lerp(line[i], line[b], j / m), lo(i + j), hi(i + j)); } }
  blur(line, 3); const lx = F(), lz = F(), ly = F(), kl = F(), ford = new Uint8Array(N);
  for (let i = 0; i < N; i++) { lx[i] = X(i); lz[i] = Z(i); net.query(lx[i], lz[i], hint[i], q, py[i]); ly[i] = q.y; ford[i] = q.water ? 1 : 0; net.query(px[i], pz[i], hint[i], q, py[i]); py[i] = q.y; hint[i] = q.h; }
  for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1); kl[i] = wrapPi(atan2(-(lx[b] - lx[i]), -(lz[b] - lz[i])) - atan2(-(lx[i] - lx[a]), -(lz[i] - lz[a]))) / ds; } blur(kl, 4);
  const grade = F(); for (let i = 0; i < N; i++) grade[i] = (ly[at(i + 2)] - ly[at(i - 2)]) / (4 * ds); blur(grade, 6);
  const lift = F(); for (let i = 0; i < N; i++) lift[i] = (grade[at(i + 2)] - grade[at(i - 2)]) / (4 * ds); blur(lift, 4);                       // düşey eğrilik: tepede eksi, tekerler hafifler

  const gates = Array.from({ length: def.gates }, (_, k) => Math.round(k * N / def.gates));
  let climb = 0; for (let i = 0; i < N; i++) climb += max(0, ly[at(i + 1)] - ly[i]);

  const T = { ...def, N, ds, length, px, py, pz, tx, tz, yaw, curv, wL, wR, line, lx, ly, lz, kl, grade, lift, hint, ford, gates, blocks, climb, at,
    idx: s => at(Math.round(s / ds)),
    /** Orta çizgiye en yakın örnek; yalnız [from, from+n) penceresine bakar. */
    nearest(x, z, from, n) { let b = 1e9, j = 0; for (let k = 0; k < n; k++) { const i = at(from + k), d = (x - px[i]) ** 2 + (z - pz[i]) ** 2; if (d < b) { b = d; j = k; } } return { i: at(from + j), k: j, d: sqrt(b) }; },
    /** Örnek i yakınındaki noktanın tur boyunca konumu (m, sürekli) ve yanal uzaklığı. */
    along(x, z, i) { const dx = x - px[i], dz = z - pz[i]; return { s: i * ds + clamp(dx * tx[i] + dz * tz[i], -ds, ds), lat: -dx * tz[i] + dz * tx[i] }; } };
  return T;
}
const ready = {};
export const getRoute = id => ready[id] ||= build(routeOf(id));

/** Bir aracın yarış başarımı: oyuncunun fiziğindeki aynı lastik, yere basma, tork ve vites verilerinden okunur. */
export function carLimits(spec, modeId = 'sport') {
  const P = spec.phys, M = spec.modes[modeId], mu = min(M.muF, M.muR) * .95, D = P.down / P.m, accel = new Float32Array(121), gear = new Uint8Array(121);
  for (let v = 0; v <= 120; v++) { let best = 0; P.gears.forEach((r, g) => { const rpm = max(v / P.R * r * P.final * 60 / (2 * PI), 3200); if (rpm > P.redline) return; const F = P.torque(rpm) * M.power * r * P.final * .9 / P.R; if (F > best) { best = F; gear[v] = g; } });
    accel[v] = min(best / P.m, mu * 9.81 * (M.front ? .92 : .62)) - (P.drag * v * v) / P.m - P.roll * 9.81; }
  /** Yük arttıkça lastiğin katsayısı düşer (fizikteki loadSens). */
  const hold = (v, k) => mu * clamp(1 - P.loadSens * (P.m * (9.81 + (D + k) * v * v) / 4 / 3400 - 1), .7, 1.12);
  let vmax = 120; while (vmax > 40 && accel[vmax] < .05) vmax--;
  return { mu, D, accel, gear, P, hold, vmax };
}
/** Her örnek için güvenli en yüksek hız: viraj sınırı, ardından geriye doğru frenleme (yokuş dahil). curv: ideal ya da orta çizginin eğriliği;
    grip: virajda kullanılan tutunma payı; brake: frenin kullanılan payı; bite: frenlerken bulunan tutunma; top: hız tavanı (m/s). */
export function speedProfile(T, lim, curv, grip = 1, brake = .80, bite = grip, top = 95) {
  const { N, ds, grade } = T, v = new Float32Array(N).fill(95);
  for (let i = 0; i < N; i++) { const k = abs(curv[i]), up = min(T.lift[i], 0); let w = 40; for (let n = 0; n < 6; n++) { const mu = lim.hold(w, up) * grip, c = k - mu * (lim.D + up); w = (w + (c > 1e-4 ? min(sqrt(mu * 9.81 / c), 95) : 95)) / 2; } v[i] = min(w, T.ford[i] ? 21 : 95, top); }
  for (let n = 2 * N; n >= 0; n--) { const i = T.at(n), j = T.at(n + 1), u = v[j], up = min(T.lift[i], 0), a = lim.hold(u, up) * bite * max(3, 9.81 + (lim.D + up) * u * u), used = min(1, u * u * abs(curv[i]) / a), b = a * brake * sqrt(max(.04, 1 - used * used)) + 9.81 * grade[i]; v[i] = min(v[i], sqrt(u * u + 2 * max(b, 1.5) * ds)); }
  return v;
}
/** Oyuncunun aracını ideal çizgide süren otomatik sürücü: bitişten sonra direksiyonu devralır (ve parkurları doğrular). */
export function routePilot(car, T, i, prof, k = 1) {
  const v = car.speed, t = T.at(i + Math.round((5.5 + v * .42) / T.ds)), dir = wrapPi(atan2(-(T.lx[t] - car.x), -(T.lz[t] - car.z)) - car.yaw), want = prof[T.at(i + 1)] * k, slide = v > 5 && abs(atan2(car.vr, abs(car.vf))) > .12;
  return { up: v < want ? slide ? .3 : 1 : 0, down: v > want + .6 ? clamp((v - want) / 3, 0, 1) : 0, steer: clamp(dir * 3.2 - car.yawRate * .1, -1, 1), hb: 0 };
}
