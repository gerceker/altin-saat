// Yol müfettişinin oyunun içinde çalışan yarısı: gerçek araç fiziğiyle sürer, kenarları ışınla yoklar.
import * as THREE from 'three';
import { net, roads, decks, viaducts } from '/js/network.js';
import { landAt } from '/js/terrain.js';
import { Car, laneAt } from '/js/physics.js';
import { hardEdge } from '/js/edges.js';
import { scene } from '/js/scene.js';

const DT = 1 / 120, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hepsi = () => [...roads, ...decks];
const nokta = (R, i, lat) => ({ x: R.px[i] - R.tz[i] * lat, z: R.pz[i] + R.tx[i] * lat, y: R.py[i] + R.bank[i] * lat });

/** Bir sürüş: yol noktaları boyunca gider, her adımda sarsıntı, darbe ve sapmayı yakalar. */
function sur(car, yol, P, { hiz = 25, etiket = '', yuk = true, bas }) {
  car.reset(bas.s, bas.road, bas.dir, bas.lat); car.setMode('sport');
  const a = P[0], b = P[Math.min(3, P.length - 1)]; car.x = a.x; car.z = a.z; car.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); car.y = a.y;
  net.query(car.x, car.z, car.hint, car.q, car.y); car.hint = car.q.h; car.ground(); car.ySprung = car.y; car.heaveV = 0; car.savePrev();
  const v0 = Math.min(hiz, P[0].v ?? hiz); car.vx = -Math.sin(car.yaw) * v0; car.vz = -Math.cos(car.yaw) * v0; car.gear = v0 > 30 ? 4 : v0 > 18 ? 3 : 2; for (const w of car.wheels) w.w = v0 / car.P.R;
  const out = [], once = new Set(), W = car.wheels;
  let k = 0, adim = 0, py = null, d = null, gy = car.y, gd = null, metre = 0, durgun = 0;
  const kaydet = (tur, b, not = '') => { const key = `${tur}|${Math.round(car.x / 15)}|${Math.round(car.z / 15)}`; if (once.has(key)) return; once.add(key);
    out.push({ tur, b: +b.toFixed(3), x: +car.x.toFixed(1), z: +car.z.toFixed(1), y: +car.y.toFixed(1), yaw: +car.yaw.toFixed(2), yol, s: Math.round(car.q.s ?? 0), etiket, not: not || `${car.q.road.name}, lat ${car.q.lat?.toFixed(1)}${car.q.via ? ', tabliye' : ''}` }); };
  while (k < P.length - 4 && adim < 40000) {
    while (k < P.length - 2 && (P[k + 1].x - car.x) ** 2 + (P[k + 1].z - car.z) ** 2 <= (P[k].x - car.x) ** 2 + (P[k].z - car.z) ** 2) { metre += Math.hypot(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z); k++; }
    const L = 5 + car.speed * .32; let t = k, gidilen = 0; while (t < P.length - 1 && gidilen < L) { gidilen += Math.hypot(P[t + 1].x - P[t].x, P[t + 1].z - P[t].z); t++; }
    let e = Math.atan2(-(P[t].x - car.x), -(P[t].z - car.z)) - car.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    const vt = Math.min(hiz, P[k].v ?? hiz), v = car.speed;
    car.hit = 0; car.step(DT, { up: v < vt - .3 ? Math.min(1, (vt - v) / 3) : 0, down: v > vt + 1.5 ? Math.min(1, (v - vt) / 5) : 0, steer: Math.max(-1, Math.min(1, e * 3.4 - car.yawRate * .12)), hb: 0 }); adim++;
    const nd = py && W.map((w, i) => w.py - py[i]);
    if (adim > 60) {
      if (nd && d) W.forEach((w, i) => { const j = Math.abs(nd[i] - d[i]); if (j > .022 && w.surf !== 1 && w.surf !== 3) kaydet('teker basamagi', j, `${w.q.road.name}, teker ${i}, lat ${w.q.lat.toFixed(1)}${w.q.via ? ', tabliye' : ''}`); });
      const g = car.y - gy; if (gd !== null && Math.abs(g - gd) > .012) kaydet('govde sarsintisi', Math.abs(g - gd));
      if (car.hit > 1.2) kaydet('darbe', car.hit); else if (car.contact) kaydet('bariyere temas', 0);
      const sap = Math.min(...[k, k + 1].map(n => Math.hypot(P[n].x - car.x, P[n].z - car.z))); if (sap > 3.2) kaydet('savrulma', sap);
      if (yuk && car.y - P[k].y < -1.1) kaydet('dusme', P[k].y - car.y);
    }
    gd = car.y - gy; gy = car.y; d = nd; py = W.map(w => w.py);
    if (car.speed < 2 && adim > 240) { if (++durgun > 240) { kaydet('takilip kaldi', 0); break; } } else durgun = 0;
    if (Math.hypot(P[k].x - car.x, P[k].z - car.z) > 25) { kaydet('yoldan cikti', Math.hypot(P[k].x - car.x, P[k].z - car.z)); break; }
  }
  return { out, metre };
}

/** Yol boyunca şerit çizgisi: hız, ilerideki virajlara göre sınırlanır. */
function serit(R, dir, latAt, vmax) {
  const P = [], son = R.closed ? R.length : R.length - 12, adim = 2;
  const S = [], L = []; for (let u = 8; u <= son; u += adim) { const i = R.idx(dir > 0 ? u : R.length - u); S.push(i); L.push(latAt(i, dir)); }
  /* şerit hedefi bir anda atlamaz; dışa erken açılır, içe geç döner (viyadük bitmeden merkeze kırma), asfaltın dışına taşmaz */
  for (let n = L.length - 2; n >= 0; n--) if (dir * L[n] < dir * L[n + 1] - .2) L[n] = L[n + 1] - dir * .2; for (let n = 1; n < L.length; n++) if (dir * L[n] < dir * L[n - 1] - .2) L[n] = L[n - 1] - dir * .2;
  /* sürücü dar virajın içini 1,5 m kadar keser: o kadar pay bırakılır, yoksa kaldırımdaki direğe girer */
  S.forEach((i, n) => { const en = Math.max(0, R.paved[i] + (L[n] > 0 ? R.padR : R.padL)[i] - 1.3 - Math.min(1.6, 28 * Math.abs(R.curv[i]))); P.push({ ...nokta(R, i, Math.max(-en, Math.min(en, L[n]))), i }); });
  /* viyadük altındaki döner kavşağın göbeği sağından dolanılır (bulvarın kendisi göbeğin yanından zaten geçer) */
  for (const v of viaducts) for (const p of P) { let dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz); if (d >= 11 || Math.abs(p.y - R.py[0]) > 30 || R === roads.find(r => r.boulevard?.some?.(Boolean))) continue; if (d < .5) { dx = -R.tz[p.i] * dir; dz = R.tx[p.i] * dir; d = 1; } p.x = v.x + dx / d * 11; p.z = v.z + dz / d * 11; }
  for (let n = 0; n < P.length; n++) { let v = vmax; for (let a = 0; a < 40 && n + a < P.length; a += 3) { const k = Math.abs(R.curv[P[n + a].i]); v = Math.min(v, Math.sqrt(4.5 / (k + 1e-4) + 2 * 4 * a * adim)); } P[n].v = v; }
  /* döner kavşağa yavaşlayarak girilir */
  if (R !== roads.find(r => r.boulevard?.some?.(Boolean))) for (const v of viaducts) for (const p of P) { const d = Math.hypot(p.x - v.x, p.z - v.z); if (d < 90) p.v = Math.min(p.v, Math.sqrt(49 + 8 * Math.max(0, d - 28))); }
  return P;
}

/** Taralı alanın bittiği (iç duvarın başladığı) yer, kolun o ucundan metre. */
const burunu = (D, uc) => { const yok = Math.fround(D.hw - .2); let gordu = false; for (let s = 10; s < D.length / 2; s += 2) { const i = D.idx(uc === 'bas' ? s : D.length - s); if (D.reach[i] !== yok) gordu = true; else if (gordu) return Math.round(s); } return 100; };
/** Sürülecek işlerin listesi. */
export function isler() {
  const out = [];
  hepsi().forEach((R, n) => { if (R.length < 40) return; for (const dir of [1, -1]) { if (R.free && dir < 0) continue; for (const tur of R.free ? ['sol', 'sag'] : ['serit', 'kenar']) out.push({ tip: 'yol', n, dir, tur }); } });
  decks.forEach((D, n) => { for (const uc of ['bas', 'son']) { const burun = burunu(D, uc); for (const c of [burun - 70, burun - 50, burun - 30, burun - 18]) for (const gidis of ['kola', 'yola']) for (const hiz of [22, 6]) out.push({ tip: 'tarali', n, uc, c, gidis, hiz }); } });
  return out;
}

const car = new Car();
export function calistir(is) {
  if (is.tip === 'yol') {
    const R = hepsi()[is.n], koy = !!R.village, vmax = koy || R.style === 'city' ? 14 : 25;
    const latAt = R.free ? () => is.tur === 'sol' ? -1.75 : 1.75 : is.tur === 'serit' ? (i, dir) => laneAt(R, i, dir) : (i, dir) => dir * Math.max(0, R.paved[i] + Math.min(0, (dir > 0 ? R.padR : R.padL)[i]) - 1.3);
    const P = serit(R, is.dir, latAt, vmax); if (P.length < 10) return { out: [], metre: 0 };
    return sur(car, R.name || `tabliye ${is.n - roads.length}`, P, { hiz: vmax, etiket: `${is.tur} ${is.dir > 0 ? 'ileri' : 'geri yön'}`, bas: { s: is.dir > 0 ? 8 : R.length - 8, road: R, dir: is.dir, lat: latAt(P[0].i, is.dir) } });
  }
  /* taralı alanın üstünden çapraz geçiş: ana yoldan kola ya da koldan ana yola */
  const D = decks[is.n], bas = is.uc === 'bas', H = D.hosts[bas ? 0 : 1], c = bas ? is.c : D.length - is.c; let s0 = Math.max(2, c - (bas ? 45 : 70)); const s1 = Math.min(D.length - 2, c + (bas ? 17 : 45)), P = [], q = {};
  for (let s = s0; s <= s1; s += 2) { const i = D.idx(s), r = nokta(D, i, 0); H.query(r.x, r.z, -1, q); const yan = Math.sign(q.lat) || 1, h = nokta(H, q.i, yan * Math.max(0, H.paved[q.i] - 3.2));
    let b = bas ? sm(c - 25, c + 15, s) : 1 - sm(c - 15, c + 25, s); if (!bas && s < D.length - burunu(D, 'son') + 2) continue; if (is.gidis === 'yola') b = 1 - b; P.push({ x: h.x + (r.x - h.x) * b, z: h.z + (r.z - h.z) * b, y: h.y + (r.y - h.y) * b }); }
  if (P.length < 8) return { out: [], metre: 0 }; const a = P[0]; const i0 = D.idx(s0 = Math.max(s0, bas ? 0 : D.length - burunu(D, 'son') + 2)); H.query(a.x, a.z, -1, q); const yon = Math.sign(H.tx[q.i] * D.tx[i0] + H.tz[q.i] * D.tz[i0]) || 1;
  const kolda = bas ? is.gidis === 'yola' : is.gidis === 'kola';
  return sur(car, `tabliye ${is.n} taralı alan`, P, { hiz: is.hiz, yuk: false, etiket: `${is.uc} ${is.c} m, ${is.gidis}, ${Math.round(is.hiz * 3.6)} km/sa`, bas: kolda ? { s: s0, road: D, dir: 1, lat: 0 } : { s: q.s, road: H, dir: yon, lat: q.lat } });
}

/** Kenar boşluğu: asfaltın hemen dışında çizilen hiçbir yüzey yoksa. Köprü, tünel, köy yolu ve viyadük atlanır. */
/* yol yüzeylerinin üçgenleri ızgaraya dizilir: bir noktanın altındaki yükseklik ışın atmadan hesaplanır */
let izgara = null; const HUCRE = 6;
function dizi(sec = o => o.name === 'yol' || o.name === 'walk') {
  const izgara = new Map(); const v = new THREE.Vector3(); scene.updateMatrixWorld(true);
  scene.traverse(o => { if (!o.isMesh || !sec(o)) return; const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
    const W = new Float32Array(P.count * 3); for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); v.toArray(W, k * 3); }
    for (let t = 0; t + 2 < n; t += 3) { const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3, tri = [W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2]];
      const i0 = Math.floor(Math.min(tri[0], tri[3], tri[6]) / HUCRE), i1 = Math.floor(Math.max(tri[0], tri[3], tri[6]) / HUCRE), j0 = Math.floor(Math.min(tri[2], tri[5], tri[8]) / HUCRE), j1 = Math.floor(Math.max(tri[2], tri[5], tri[8]) / HUCRE);
      if ((i1 - i0) * (j1 - j0) > 400) continue;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i * 100000 + j; let l = izgara.get(key); if (!l) izgara.set(key, l = []); l.push(tri); } } });
  return izgara;
}
/** (x, z)'de ust yüksekliğinin altındaki en yüksek yol yüzeyi; yoksa -Infinity. */
function altinda(x, z, ust, g = izgara ||= dizi()) {
  let best = -Infinity;
  for (const t of g.get(Math.floor(x / HUCRE) * 100000 + Math.floor(z / HUCRE)) || []) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t, d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
    const y = u * ay + w * by + (1 - u - w) * cy; if (y <= ust && y > best) best = y; }
  return best;
}
export const yolSayisi = () => hepsi().length;
export function kenar(n) {
  const e = {}, out = [];
  [hepsi()[n]].forEach(R => { for (const sd of [-1, 1]) { let run = null; const bitir = () => { if (run) out.push(run); run = null; };
    for (let s = 6; s < R.length - 6; s += 4) { const i = R.idx(s);
      if (R.village || R.span?.[i] || R.tunnel?.[i] || sd > 0 && R.dock?.[i] > .9) { bitir(); continue; }
      const dis = R.free ? R.hw : hardEdge(R, i, sd, e) ? e.lat : Math.max(sd > 0 ? R.offR[i] : R.offL[i], R.paved[i] + (sd > 0 ? R.padR : R.padL)[i]), kot = !R.free && hardEdge(R, i, sd, e) ? e.top : 0, lat = sd * (dis + .35), p = nokta(R, i, lat), y = R.py[i] + R.bank[i] * sd * dis + kot;
      if (viaducts.some(v => (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < (v.half + 12) ** 2) || R.free && D_yukseK(R, i)) { bitir(); continue; }
      /* kenarın yüksekliği çizilen yüzeyden okunur: kavşakta yol komşusunun kotuna doğru yükselir */
      const ic = nokta(R, i, sd * (dis - .3)), cizili = altinda(ic.x, ic.z, y + 1.5), ust = cizili > y - 1.5 ? cizili : y;
      const zemin = Math.max(landAt(p.x, p.z), altinda(p.x, p.z, ust + .5));
      const bosluk = ust - zemin; if (bosluk < .45) { bitir(); continue; }
      if (run && s - run.s1 <= 8) { run.s1 = Math.round(s); if (bosluk > run.b) Object.assign(run, { b: +bosluk.toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +y.toFixed(1), yaw: +R.yaw[i].toFixed(2) }); }
      else { bitir(); run = { tur: 'kenar boslugu', b: +bosluk.toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +y.toFixed(1), yaw: +R.yaw[i].toFixed(2), yol: R.name || `tabliye ${n - roads.length}`, s: Math.round(s), s1: Math.round(s), etiket: sd < 0 ? 'sol' : 'sağ', not: '' }; } }
    bitir(); } });
  return [...out.map(o => ({ ...o, not: `s ${o.s}-${o.s1}` })), ...delik(n), ...zemin(n)];
}
/** Kaldırım deliği: asfalttan dış kenara enine kesitte, iki yanı yüzey olan boşluk. */
let asfalt = null;
/** Zemin uyuşmazlığı: ekranda asfalt olan yerde fizik çim ya da toprak okuyor (araba asfaltta zangırdar). */
function zemin(n) {
  const R = hepsi()[n], out = []; if (R.village) return out; asfalt ||= dizi(o => o.name === 'yol' && !!o.geometry.attributes.aKind);
  const q = {}; let h = -1, run = null; const bitir = () => { if (run) out.push(run); run = null; };
  for (let s = 6; s < R.length - 6; s += 4) { const i = R.idx(s), kot = R.py[i];
    const var_ = l => Math.abs(altinda(R.px[i] - R.tz[i] * l, R.pz[i] + R.tx[i] * l, kot + 1.2, asfalt) - (kot + R.bank[i] * l)) < .5;
    let yer = null, en = 0;
    for (let l = -18; l <= 18; l += 1) { if (!var_(l) || !var_(l - .7) || !var_(l + .7)) continue;
      const x = R.px[i] - R.tz[i] * l, z = R.pz[i] + R.tx[i] * l; net.query(x, z, h, q, kot + R.bank[i] * l); h = q.h;
      const tasma = Math.abs(q.lat) - Math.max(q.edge, q.asfalt); if (q.road.village || tasma < .4 || tasma < .95 && q.kerb) continue;
      if (tasma > en) { en = tasma; yer = { x, z }; } }
    if (!yer) { bitir(); continue; }
    if (run && s - run.s1 <= 8) { run.s1 = s; if (en > run.b) Object.assign(run, { b: +en.toFixed(2), x: +yer.x.toFixed(1), z: +yer.z.toFixed(1) }); }
    else { bitir(); run = { tur: 'zemin uyusmazligi', b: +en.toFixed(2), x: +yer.x.toFixed(1), z: +yer.z.toFixed(1), y: +kot.toFixed(1), yaw: +R.yaw[i].toFixed(2), yol: R.name || `tabliye ${n - roads.length}`, s, s1: s, etiket: '', not: '' }; } }
  bitir(); return out.map(o => ({ ...o, not: `s ${o.s}-${o.s1}, ${(o.s1 - o.s + 4).toFixed(0)} m` }));
}
let yuzeyler = null;
/** Adayı çim, meydan gibi başka bir yüzey kapatıyor mu: yukarıdan sahnedeki her şeye bakılır. */
function acik(o) {
  if (!yuzeyler) { yuzeyler = []; scene.traverse(m => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh) yuzeyler.push(m); }); }
  const h = new THREE.Raycaster(new THREE.Vector3(o.x, o.y + 1.2, o.z), new THREE.Vector3(0, -1, 0), 0, 30).intersectObjects(yuzeyler, false).find(h => h.object.visible);
  o.b = h ? +(o.y - h.point.y).toFixed(2) : 9; return o.b > .45;
}
function delik(n) {
  const R = hepsi()[n], e = {}, out = []; if (R.free || R.village) return out;
  for (const sd of [-1, 1]) { let run = null; const bitir = () => { if (run) out.push(run); run = null; };
    for (let s = 6; s < R.length - 6; s += .5) { const i = R.idx(s);
      if (R.span?.[i] || R.tunnel?.[i] || !hardEdge(R, i, sd, e) || !e.top || viaducts.some(v => (R.px[i] - v.x) ** 2 + (R.pz[i] - v.z) ** 2 < (v.half + 12) ** 2)) { bitir(); continue; }
      const kot = R.py[i], son = e.lat + .35; let dolu = false, bos = null, b = 0, yer = null;
      for (let l = R.paved[i] - .4; l <= son; l += .2) { const x = R.px[i] - R.tz[i] * sd * l, z = R.pz[i] + R.tx[i] * sd * l, y = altinda(x, z, kot + R.bank[i] * sd * l + 1.5), d = kot + R.bank[i] * sd * l - y;
        if (d > .6) { if (dolu && !bos) bos = { x, z, d: Math.min(d, 9) }; } else { if (bos && bos.d > b) { b = bos.d; yer = bos; } bos = null; dolu = true; } }
      if (!yer) { bitir(); continue; }
      if (run && s - run.s1 <= 2) { run.s1 = s; if (b > run.b) Object.assign(run, { b: +b.toFixed(2), x: +yer.x.toFixed(1), z: +yer.z.toFixed(1) }); }
      else { bitir(); run = { tur: 'kaldirim deligi', b: +b.toFixed(2), x: +yer.x.toFixed(1), z: +yer.z.toFixed(1), y: +kot.toFixed(1), yaw: +R.yaw[i].toFixed(2), yol: R.name, s, s1: s, etiket: sd < 0 ? 'sol' : 'sağ', not: '' }; } }
    bitir(); }
  return out.filter(acik).map(o => ({ ...o, not: `s ${o.s}-${o.s1}` }));
}
/** Kolun duvarlı ya da köprülü kısmı: yan yüzü zaten vardır. */
const D_yukseK = (D, i) => D.rise[i] > .2;
