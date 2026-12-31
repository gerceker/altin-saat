/* Yenişehir bulvarının ikinci katı: döner kavşakların üstünden geçen her yönde iki şeritli viyadükler ve yaya üst geçitleri.
   Sürüş yüksekliği network.js'te (viaductRise), asfaltı roadside.js'te; burada gövde, bariyer, ayak, kiriş, lamba, merdiven ve çarpışmalar. */
import { abs, min, max } from './utils.js';
import { net, roads, boulevard, viaducts, viaductRise, decks } from './network.js';
import { landAt } from './terrain.js';
import { BOULEVARD, WX, WZ } from './plan.js';
import { obstacle, slopes } from './obstacles.js';
import { COVER, roofs } from './scene.js';
import { rgb } from './modern.js';

const CONC = rgb('#bdb9b0'), DECK = rgb('#a9a69e'), UNDER = rgb('#8d8a84'), STONE = rgb('#d8d4c8'), PAVE = rgb('#8e8b84'), DARK = rgb('#2a2b2e'), PAINT = rgb('#d8d6cc'), YELLOW = rgb('#e2b21c'), BLACK = rgb('#1c1d20'), METAL = rgb('#9aa1a8'), STEEL = rgb('#3d5c74'), WARM = [1, .84, .6], COOL = [1, .93, .82];
const THICK = .8, WALL = 3.2, GIRDER = .7;                                            // tabliye kalınlığı; bu yüksekliğin altında ayak yerine istinat duvarı

export function buildViaducts(C, extraLamps) {
  const { B } = C, T = boulevard.road;
  /* s: yol boyunca (m), lat: gidiş yönünün sağı */
  const frame = s => { const i = T.idx(s), e = s - i * T.ds; return { i, x: T.px[i] + T.tx[i] * e, y: T.py[i], z: T.pz[i] + T.tz[i] * e, yaw: T.yaw[i], tx: T.tx[i], tz: T.tz[i] }; };
  const at = (s, lat, y) => { const f = frame(s); return [f.x - f.tz * lat, y, f.z + f.tx * lat]; };
  const spot = (s, lat) => { const p = at(s, lat, 0); return { x: p[0], z: p[2], y: frame(s).y, yaw: frame(s).yaw }; };
  const quad = (key, p, c) => { B.at(0, 0, 0, 0); B.quad(key, p, p.map(v => [v[0] + v[1], -v[2] + v[1]]), c); };
  /* yatık yüz: köşe sırası ne olursa olsun yukarı bakar */
  const lay = (key, p, c) => quad(key, (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) < 0 ? [p[3], p[2], p[1], p[0]] : p, c);
  const box = (key, s, lat, y, w, h, d, c) => { const p = at(s, lat, y); B.at(p[0], p[1], p[2], frame(s).yaw); B.box(key, 0, 0, 0, w, h, d, c); };
  const block = (s, lat, halfW, len, y, h) => { const p = at(s, lat, 0); return obstacle(p[0], p[2], halfW, len / 2, frame(s).yaw, y, h); };
  /* yol boyunca giden yüzler: alt ve üst (o: yanlamasına, h: yükseklik) iki noktanın arasını (s0 → s1) kaplar; dış yüz a → b'nin sağında */
  const strip = (key, s0, s1, a, b, y0, y1, c) => quad(key, [at(s0, a[0], y0 + a[1]), at(s1, a[0], y1 + a[1]), at(s1, b[0], y1 + b[1]), at(s0, b[0], y0 + b[1])], c);
  const flat = (key, s0, s1, l0, l1, y0, y1, c) => strip(key, s0, s1, [l1, 0], [l0, 0], y0, y1, c);                                   // üste bakar (l0 < l1)

  viaducts.forEach((v, n) => {
    const W = v.width, rise = d => viaductRise(v, v.s + d), road = d => frame(v.s + d).y, deck = d => road(d) + rise(d);
    let wall = v.flat; while (wall < v.half && rise(wall) > WALL) wall += 1;                    // |d| > wall: dolgu duvar
    const steps = []; for (let d = -v.half; d < v.half; d += 2) steps.push([d, min(d + 2, v.half)]);
    for (const [a, b] of steps) { const s0 = v.s + a, s1 = v.s + b, ya = deck(a), yb = deck(b), solid = abs((a + b) / 2) > wall;
      const ba = solid ? road(a) - .1 : ya - THICK, bb = solid ? road(b) - .1 : yb - THICK;
      quad('solid', [at(s0, W, ba), at(s1, W, bb), at(s1, W, yb + .02), at(s0, W, ya + .02)], solid ? CONC : DECK);
      quad('solid', [at(s1, -W, bb), at(s0, -W, ba), at(s0, -W, ya + .02), at(s1, -W, yb + .02)], solid ? CONC : DECK);
      if (!solid) { flat('solid', s0, s1, W, -W, ya - THICK, yb - THICK, UNDER);                                                      // alt yüz (ters sıra: aşağı bakar)
        for (const o of [-5.2, -1.8, 1.8, 5.2]) { for (const e of [-.25, .25]) { const q = [at(s0, o + e, ya - THICK - .45), at(s1, o + e, yb - THICK - .45), at(s1, o + e, yb - THICK), at(s0, o + e, ya - THICK)]; quad('solid', e > 0 ? q : [q[1], q[0], q[3], q[2]], UNDER); }
          flat('solid', s0, s1, o + .25, o - .25, ya - THICK - .45, yb - THICK - .45, UNDER); } }
      /* jersey bariyer: geniş ayaklı, eğik iç yüz */
      /* ayağa kadar iner, ucu yerden alçak bir burunla yükselir: bariyersiz yan basamak kalmaz */
      const burun = r => .3 + .7 * min(1, max(0, r - .03) / .45), acik = max(rise(a), rise(b)) > .03, ka = acik ? burun(rise(a)) : 0, kb = acik ? burun(rise(b)) : 0, uc = min(ka, kb) < 1, boya = (((a + v.half) / 2) | 0) & 1 ? BLACK : YELLOW;   /* uç sarı-siyah: şerit çizgisiyle karışmasın */
      if (max(ka, kb) > 0) for (const sd of [-1, 1]) { const c = sd * (W - .22), prof = [[.23, 0], [.23, .9], [-.08, .9], [-.13, .36], [-.27, .12], [-.27, 0]];
        for (let k = 0; k < prof.length - 1; k++) { const [o0, h0] = prof[k], [o1, h1] = prof[k + 1], q = [at(s0, c + sd * o0, ya + h0 * ka), at(s1, c + sd * o0, yb + h0 * kb), at(s1, c + sd * o1, yb + h1 * kb), at(s0, c + sd * o1, ya + h1 * ka)]; quad('solid', sd > 0 ? q : [q[1], q[0], q[3], q[2]], uc ? (k === 1 ? YELLOW : boya) : k === 1 ? STONE : CONC); }
        if (abs(a) > v.half - 14 && min(rise(a), rise(b)) > .25) continue; }
      /* şerit çizgileri: iki yanda kesintisiz, ortada kesikli */
      if (min(rise(a), rise(b)) > .03) { for (const o of [.85 - W, W - .85]) flat('paint', s0, s1, o - .07, o + .07, ya + .045, yb + .045, PAINT); for (const o of [-.17, .17]) flat('paint', s0, s1, o - .06, o + .06, ya + .045, yb + .045, YELLOW); if ((((a + v.half) / 2) | 0) % 3 === 0) for (const o of [-3.5, 3.5]) flat('paint', s0, s1, o - .07, o + .07, ya + .045, yb + .045, PAINT); } }
    /* dolgu duvarın açık ağzı ve panel derzleri */
    for (const e of [-1, 1]) { const d = e * wall, s = v.s + d, q = [at(s, -W, road(d) - .1), at(s, W, road(d) - .1), at(s, W, deck(d) - .02), at(s, -W, deck(d) - .02)];
      quad('solid', e < 0 ? [q[1], q[0], q[3], q[2]] : q, CONC); quad('solid', e < 0 ? q : [q[1], q[0], q[3], q[2]], CONC);
      for (let m = wall + 5; m < v.half - 8; m += 5) for (const sd of [-1, 1]) box('fine', v.s + e * m, sd * (W + .014), road(e * m) + rise(e * m) / 2 + .39, .02, rise(e * m) + .98, .045, UNDER); }      // derz duvarın dibinden bariyerin tepesine kesintisiz
    /* genleşme derzleri */
    for (let d = -v.half; d <= v.half; d += 22) if (rise(d) > .02) flat('paint', v.s + d - .11, v.s + d + .11, -W + .45, W - .45, deck(d - .11) + .05, deck(d + .11) + .05, DARK);
    for (const d of [-v.half + 3, v.half - 3]) flat('paint', v.s + d - .11, v.s + d + .11, -W + .45, W - .45, deck(d - .11) + .05, deck(d + .11) + .05, DARK);
    /* bariyer ve duvar çarpışmaları */
    for (let d = -v.half + 2; d < v.half - 2; d += 4) { const m = d + 2; if (min(rise(m - 2.05), rise(m + 2.05)) < .06) continue;   /* görünen bariyerin ötesinde görünmez duvar kalmasın */
      const y = deck(m), solid = abs(m) > wall, y0 = solid ? road(m) - .5 : y - .6;
      for (const sd of [-1, 1]) block(v.s + m, sd * (W - .2), .25, 4.1, y0, y + 1 - y0).yan = true; }
    /* ayak grupları: ada ortasında ve 22 m arayla; başlık kirişi, dipte sarı-siyah uyarı bandı */
    for (const d of [0, -26, 26, -48, 48, -70, 70]) { const s = v.s + d, g = road(d), top = deck(d) - THICK - .45, base = d ? g : g + .28;
      box('solid', s, 0, top - .36, W * 2 - .9, .72, 1.15, CONC);
      for (const sd of [-1, 1]) { const p = spot(s, sd * (W - 3.2)); B.at(0, 0, 0, 0);
        B.cyl('solid', p.x, base, p.z, .55, .55, top - .72 - base, CONC, 14); B.cyl('solid', p.x, base, p.z, .72, .72, .22, UNDER, 14);
        if (d) for (let k = 0; k < 6; k++) B.cyl('solid', p.x, g + .22 + k * .2, p.z, .57, .57, .2, k & 1 ? BLACK : YELLOW, 14);
        obstacle(p.x, p.z, .58, .58, p.yaw, g - .5, 3.5); }
      /* çapraz bağ */
      if (d) { B.at(0, 0, 0, 0); for (const e of [-1, 1]) B.tube('solid', at(s, (3.2 - W) * e, top - 2.4), at(s, (W - 3.2) * e, top - .8), .1, CONC); } }
    /* enine kirişler */
    for (let d = -wall + 3; d < wall - 2; d += 5.5) if (rise(d) > WALL) box('solid', v.s + d, 0, deck(d) - THICK - .17, W * 2 - .3, .34, .3, UNDER);
    /* alt yüzde aşağı bakan armatürler */
    for (let d = -wall + 5.75; d < wall - 4; d += 11) for (const sd of [-1, 1]) { const g = road(d), y = deck(d) - THICK - .03, p = at(v.s + d, sd * W * .6, 0);
      box('glow', v.s + d, sd * W * .6, y, .32, .06, .9, WARM); box('fine', v.s + d, sd * W * .6, y + .03, .42, .05, 1.02, DARK);
      extraLamps.push({ x: p[0], y: y - .08, z: p[2], power: .4, white: .55, reach: 10, floor: () => g + .01 }); }
    /* ayaklar arasında yükseltilmiş ada: araç tabliyenin altına dalmaz */
    for (const e of [-1, 1]) { for (let m = 23.5; m < wall; m += 2) { const d0 = e * m, d1 = e * min(m + 2, wall), s0 = v.s + min(d0, d1), s1 = v.s + max(d0, d1), y0 = frame(s0).y, y1 = frame(s1).y;
        flat('pave', s0, s1, .3 - W, W - .3, y0 + .18, y1 + .18, PAVE);
        for (const sd of [-1, 1]) { flat('solid', s0, s1, sd * (W - .15) - .16, sd * (W - .15) + .16, y0 + .2, y1 + .2, STONE); const q = [at(s0, sd * (W + .01), y0 - .02), at(s1, sd * (W + .01), y1 - .02), at(s1, sd * (W + .01), y1 + .2), at(s0, sd * (W + .01), y0 + .2)]; quad('solid', sd > 0 ? q : [q[1], q[0], q[3], q[2]], STONE); } }
      const d = e * 23.5, q = [at(v.s + d, -W, road(d) - .02), at(v.s + d, W, road(d) - .02), at(v.s + d, W, road(d) + .2), at(v.s + d, -W, road(d) + .2)]; quad('solid', e < 0 ? q : [q[1], q[0], q[3], q[2]], YELLOW);
      block(v.s + e * (23.5 + wall) / 2, 0, W, wall - 23.5, frame(v.s + e * 40).y - .5, 1.1); }
    /* rampa ağzı: refüjün sivri ucu taralı, ucunda yön levhası */
    for (const e of [-1, 1]) { const tip = e * (v.half + 17), g = road(tip); let crossed = false; for (let d = v.half; d <= v.half + 18; d += 2) crossed ||= T.cross[T.idx(v.s + e * d)] < 6; if (crossed) continue;   /* kavşağın ortasına ok ve levha konmaz */
      for (let k = 0; k < 6; k++) { const s = v.s + e * (v.half + 3 + k * 2.2), y = road(s - v.s) + .014; for (const sd of [-1, 1]) lay('paint', [at(s, 0, y), at(s + e * 1.1, sd * 1.5, y), at(s + e * 1.6, sd * 1.5, y), at(s + e * .5, 0, y)], PAINT); }
      box('fine', v.s + tip, 0, g + .55, .1, 1.1, .1, METAL);
      for (let k = 0; k < 4; k++) box('fine', v.s + tip, -.6 + k * .4, g + 1.35, .4, .6, .07, k & 1 ? BLACK : YELLOW);
      block(v.s + tip, 0, .8, .3, g - .5, 2.2); }
    /* yan şeritlerin direkleri: orta refüj viyadükte olduğu için kaldırım kenarında */
    for (let d = -105; d <= 105; d += 30) for (const sd of [-1, 1]) { const s = v.s + d, i = frame(s).i, off = T.offR[i] + .55, p = spot(s, sd * off), g = p.y;
      B.at(0, 0, 0, 0); B.cyl('solid', p.x, g, p.z, .27, .24, .34, CONC, 14); B.cyl('metal', p.x, g + .34, p.z, .18, .18, .035, STEEL, 10); B.cyl('metal', p.x, g, p.z, .13, .09, 8.2, STEEL, 8); box('metal', s, sd * (off - 1.3), g + 8.15, 2.7, .09, .12, STEEL); box('glow', s, sd * (off - 2.5), g + 8.08, .7, .06, .3, COOL);
      obstacle(p.x, p.z, .18, .18, p.yaw, g - .5, 8); const l = at(s, sd * (off - 2.6), 0); extraLamps.push({ x: l[0], y: g + 8, z: l[2], power: .8, white: 1, reach: 11, floor: () => g + .01 }); }
    /* yağmur: tabliyenin altına damla düşmez, asfalt yarı kuru */
    const f = frame(v.s); COVER.set([f.x, f.z, f.tx, f.tz], n * 4); roofs.push({ x: f.x, z: f.z, hx: W, hz: 52, yaw: f.yaw, y: f.y + v.rise - THICK });
  });

  buildDecks(C, extraLamps);

  /* --- Yaya üst geçitleri: kaldırımdan merdivenle çıkılır, altından 5,5 m boşlukla araç geçer --- */
  BOULEVARD.foot.forEach(([px, pz]) => {
    const s = T.query(WX(px), WZ(pz), -1, {}).s, f = frame(s), g = f.y, base = g + .17, top = g + 6, H = top - base, off = T.offR[f.i], end = off + 3.1, mid = off + 1.85, HALF = 1.5, RUN = 12;
    const walk = (s0, lat, halfW, halfL, y0, y1) => { const p = at(s0, lat, 0); slopes.push({ x: p[0], z: p[2], yaw: frame(s0).yaw, hx: halfW, hz: halfL, y0, y1 }); };
    /* köprü: kutu kiriş, döşeme, korkuluk */
    box('solid', s, 0, top - .29, end * 2, .5, HALF * 2, STEEL); box('solid', s, 0, top - .02, end * 2, .06, HALF * 2 - .2, STONE);
    walk(s, 0, end, HALF + .25, top, top);                                                  // merdivenle üst üste biner: arada boşluk kalmasın
    for (const e of [-1, 1]) { const sa = s + e * (HALF - .05);
      for (let lat = -end; lat < end - .01; lat += 1) { const c = lat + min(1, end - lat) / 2, gap = abs(c - e * mid) < 1.2;                    // merdivenin bağlandığı yerde boşluk
        if (gap) continue; box('metal', sa, c, top + 1.05, min(1, end - lat) + .02, .07, .08, METAL); box('metal', sa, lat, top + .52, .06, 1.05, .06, METAL); box('rail', sa, c, top + .55, min(1, end - lat), .8, .03, [.65, .8, .86]); }
      for (const [a, b] of e > 0 ? [[-end, mid - 1.2], [mid + 1.2, end]] : [[-end, -mid - 1.2], [-mid + 1.2, end]]) if (b - a > .05) block(sa, (a + b) / 2, (b - a) / 2, .12, top - .3, 1.4); }
    for (const sd of [-1, 1]) { box('metal', s, sd * end, top + 1.05, .08, .07, HALF * 2, METAL); box('rail', s, sd * end, top + .55, .03, .8, HALF * 2, [.65, .8, .86]); block(s, sd * end, .08, HALF * 2, top - .3, 1.4);
      /* ayak */
      const p = spot(s, sd * (off + .42)); B.at(0, 0, 0, 0); B.cyl('solid', p.x, g, p.z, .24, .24, top - .54 - g, STEEL, 10); obstacle(p.x, p.z, .26, .26, p.yaw, g - .5, 4);
      /* merdiven: sağda ileri, solda geri iner */
      const n = 30, step = RUN / n;
      for (let k = 0; k < n; k++) { const sm = s + sd * (HALF + (k + .5) * step), y = top - H * (k + 1) / (n + 1); box('solid', sm, sd * mid, y - .09, 2.2, .18, step + .03, k % 10 === 9 ? CONC : STONE); }
      const sc = s + sd * (HALF + RUN / 2); walk(sc, sd * mid, 1.1, RUN / 2, sd > 0 ? base : top, sd > 0 ? top : base);
      for (const o of [-1.14, 1.14]) { const lat = sd * mid + o;
        B.at(0, 0, 0, 0); B.tube('metal', at(s + sd * HALF, lat, top + 1), at(s + sd * (HALF + RUN), lat, base + 1.1), .045, METAL); B.tube('solid', at(s + sd * HALF, lat, top - .2), at(s + sd * (HALF + RUN), lat, base + .05), .11, STEEL);
        for (let k = 0; k <= 6; k++) { const y = top - H * k / 6; box('metal', s + sd * (HALF + RUN * k / 6), lat, y + .5, .05, 1.05, .05, METAL); }
        for (let k = 0; k < 8; k++) { const y = top - H * (k + .5) / 8; block(s + sd * (HALF + RUN * (k + .5) / 8), lat, .06, RUN / 8, y - .3, 1.3); } }
      /* merdivenin altı: alçak kısımda içinden geçilmez */
      for (let k = 0; k < 8; k++) { const low = top - H * (k + 1) / 8, h = low - .35 - g; if (h > .3 && low < g + 2.6) block(s + sd * (HALF + RUN * (k + .5) / 8), sd * mid, 1.1, RUN / 8, g - .5, h + .5); } }
    /* orta ayak (refüjde) */
    const c = spot(s, 0); B.at(0, 0, 0, 0); B.cyl('solid', c.x, g, c.z, .3, .3, top - .54 - g, STEEL, 10); for (let k = 0; k < 5; k++) B.cyl('solid', c.x, g + .2 + k * .2, c.z, .32, .32, .2, k & 1 ? BLACK : YELLOW, 10); obstacle(c.x, c.z, .34, .34, c.yaw, g - .5, 4);
  });
}

/* --- Katlı kavşağın serbest kolları: tek yönlü iki şerit, alçakta istinat duvarı, yüksekte tek orta ayak --- */
function buildDecks({ B }, extraLamps) {
  const q = {}, quad = (key, p, c) => { B.at(0, 0, 0, 0); B.quad(key, p, p.map(v => [v[0] + v[1], -v[2] + v[1]]), c); };
  /** (x, z) yerdeki bir yolun asfaltına ya da daha alçaktaki bir kola denk geliyor mu? */
  const busy = (D, x, z, y, pad) => roads.some(r => r.gap(x, z) <= 40 && (r.query(x, z, -1, q), !q.over && abs(q.lat) < r.paved[q.i] + pad)) || decks.some(E => E !== D && E.gap(x, z) <= E.hw + pad && (E.query(x, z, -1, q), !q.over && abs(q.lat) < E.hw + pad && q.y < y - 2));
  for (const D of decks) {
    const W = D.hw, N = D.N, at = (i, lat, y) => [D.px[i] - D.tz[i] * lat, y + D.bank[i] * lat, D.pz[i] + D.tx[i] * lat];
    const flat = (key, i, j, l0, l1, dy, c) => quad(key, [at(i, l1, D.py[i] + dy), at(j, l1, D.py[j] + dy), at(j, l0, D.py[j] + dy), at(i, l0, D.py[i] + dy)], c);
    /** sd yanındaki yüz: sağa (sd) bakar */
    const side = (key, i, j, lat, sd, a0, a1, b0, b1, c) => { const p = [at(i, lat, a0), at(j, lat, a1), at(j, lat, b1), at(i, lat, b0)]; quad(key, sd > 0 ? p : [p[1], p[0], p[3], p[2]], c); };
    /* bariyer: yoldan yükselen yerde; henüz yükselmemiş dış kenarda da altı boşalıyorsa. Yerdeki yolun asfaltına konmaz */
    const open = [-1, 1].map(sd => Uint8Array.from({ length: N }, (_, i) => { if (D.rise[i] > 3) return 1; const p = at(i, sd * (W - .2), 0), low = D.rise[i] < .12;
      if (low) { if (sd === D.side && D.reach[i] > W - .1) return 0; const e = at(i, sd * (W + .8), 0); if (D.py[i] - landAt(e[0], e[2]) < .6) return 0; }
      return (low ? roads : D.hosts).some(h => h.gap(p[0], p[2]) <= 40 && (h.query(p[0], p[2], -1, q), !q.over && abs(q.lat) < h.paved[q.i] + (low ? 1.7 : -.1) && abs(q.y - D.py[i]) < 1.5)) ? 0 : 1; }));
    /* dış bariyerin uçları küt başlamaz: birkaç metrede yerden yükselir (iç bariyerin ağzını çarpma yastığı kapatır) */
    const inn = D.side > 0 ? 1 : 0, tall = open.map((o, n) => { const t = Float32Array.from(o, v => v ? 1 : 0); if (n === inn) return t; for (let i = 1; i < N; i++) if (o[i]) t[i] = min(t[i], t[i - 1] + .17); for (let i = N - 2; i >= 0; i--) if (o[i]) t[i] = min(t[i], t[i + 1] + .17); return t; });
    /* yolun kendi asfaltının üstüne kolun çizgisi çizilmez */
    const host = (i, lat) => { if (D.rise[i] > .9) return false; const p = at(i, lat, 0); return D.hosts.some(h => (h.query(p[0], p[2], -1, q), !q.over && abs(q.lat) < h.paved[q.i] - .1)); };
    for (let i = 0; i + 1 < N; i++) { const j = i + 1, y0 = D.py[i], y1 = D.py[j], rise = (D.rise[i] + D.rise[j]) / 2;
      if (rise > .2) { const solid = rise <= WALL, foot = k => solid ? min(D.py[k] - D.rise[k], landAt(D.px[k], D.pz[k])) - .6 : D.py[k] - THICK;
        for (const sd of [-1, 1]) side('solid', i, j, sd * W, sd, foot(i), foot(j), y0 + .02, y1 + .02, solid ? CONC : DECK);
        if (!solid) { quad('solid', [at(i, -W, y0 - THICK), at(j, -W, y1 - THICK), at(j, W, y1 - THICK), at(i, W, y0 - THICK)], UNDER);
          for (const e of [-1, 1]) side('solid', i, j, e * 2.7, e, y0 - THICK - GIRDER, y1 - THICK - GIRDER, y0 - THICK, y1 - THICK, DECK); for (const e of [-1, 1]) side('solid', i, j, e * 2.7, -e, y0 - THICK - GIRDER, y1 - THICK - GIRDER, y0 - THICK, y1 - THICK, UNDER); quad('solid', [at(i, -2.7, y0 - THICK - GIRDER), at(j, -2.7, y1 - THICK - GIRDER), at(j, 2.7, y1 - THICK - GIRDER), at(i, 2.7, y0 - THICK - GIRDER)], UNDER);   /* tek kutu kiriş */ } }
      [-1, 1].forEach((sd, n) => { if (!open[n][i] || !open[n][j]) return; const c = sd * (W - .22), prof = [[.23, -.3], [.23, .9], [-.08, .9], [-.13, .36], [-.27, .12], [-.27, 0]];
        for (let k = 0; k < prof.length - 1; k++) { const [o0, h0] = prof[k], [o1, h1] = prof[k + 1], ti = tall[n][i], tj = tall[n][j], p = [at(i, c + sd * o0, y0 + (h0 > 0 ? h0 * ti : h0)), at(j, c + sd * o0, y1 + (h0 > 0 ? h0 * tj : h0)), at(j, c + sd * o1, y1 + h1 * tj), at(i, c + sd * o1, y0 + h1 * ti)]; quad('solid', sd > 0 ? p : [p[1], p[0], p[3], p[2]], k === 1 ? STONE : CONC); } });
      /* şerit çizgileri: iki kenarda kesintisiz, ortada kesikli */
      for (const sd of [-1, 1]) if (!host(i, sd * (W - .75)) && !host(j, sd * (W - .75))) flat('paint', i, j, sd * (W - .75) - .07, sd * (W - .75) + .07, .05, PAINT);
      if (i % 5 < 2 && !host(i, 0) && !host(j, 0)) flat('paint', i, j, -.07, .07, .05, PAINT);
      /* ayrılma üçgeni taralıdır: eğik beyaz bantlar */
      const g = D.reach[i], sg = D.side; if (i % 2 === 0 && g > W + .9 && i + 3 < N && D.reach[i + 3] > W + .9) { const a = sg * (W + .15), b = sg * (g - .45); quad('paint', sg > 0 ? [at(i, b, D.py[i] + .05), at(i + 1, b, D.py[i + 1] + .05), at(i + 3, a, D.py[i + 3] + .05), at(i + 2, a, D.py[i + 2] + .05)] : [at(i + 2, a, D.py[i + 2] + .05), at(i + 3, a, D.py[i + 3] + .05), at(i + 1, b, D.py[i + 1] + .05), at(i, b, D.py[i] + .05)], PAINT); } }
    /* ayrılma burnu: iç bariyerin başladığı yerde sarı-siyah çarpma yastığı */
    for (const [from, step] of [[0, 1], [N - 1, -1]]) { let i = -1; for (let n = 1; n < N / 2 && i < 0; n++) if ([0, 1, 2, 3, 4, 5].every(k => open[inn][from + (n + k) * step])) i = from + n * step; if (i < 0) continue;
      const q0 = at(i, D.side * (W - .22), D.py[i]), p = [q0[0] - D.tx[i] * .7 * step, q0[1], q0[2] - D.tz[i] * .7 * step];
      for (let k = 0; k < 5; k++) { B.at(p[0], p[1], p[2], D.yaw[i]); B.box('solid', 0, .1 + k * .2, 0, .72, .2, 1.6, k & 1 ? BLACK : YELLOW); } obstacle(p[0], p[2], .36, .8, D.yaw[i], p[1] - .5, 1.6); }
    /* bariyer çarpışmaları */
    for (let i = 1; i + 2 < N; i += 2) [-1, 1].forEach((sd, n) => { if (!open[n][i - 1] || !open[n][i + 1]) return; const p = at(i, sd * (W - .2), 0), y0 = D.rise[i] <= WALL ? min(D.py[i] - D.rise[i], landAt(p[0], p[2])) - 1.5 : D.py[i] - .6; obstacle(p[0], p[2], .25, D.ds + .05, D.yaw[i], y0, D.py[i] + 1 - y0).yan = true; });   /* dolgu duvarın dibinden de geçilmez */
    /* duvarın bittiği yerde alın yüzü */
    for (let i = 1; i < N; i++) if ((D.rise[i] <= WALL) !== (D.rise[i - 1] <= WALL)) { const y = D.py[i], b = min(y - D.rise[i], landAt(D.px[i], D.pz[i])) - .6, p = [at(i, -W, b), at(i, W, b), at(i, W, y - THICK), at(i, -W, y - THICK)]; quad('solid', p, CONC); quad('solid', [p[1], p[0], p[3], p[2]], CONC); }
    /* ayaklar: ~26 m arayla; asfalta ya da alttaki kola denk gelirse biraz kaydırılır */
    for (let s = 14; s < D.length - 10; s += 26) for (const o of [0, -4, 4, -8, 8, -12, 12]) { const i = D.idx(s + o); if (D.rise[i] <= WALL + .6) continue; const x = D.px[i], z = D.pz[i];
      if (busy(D, x, z, D.py[i], 1.4)) continue; const g = min(landAt(x, z), D.py[i] - D.rise[i]) - .3, top = D.py[i] - THICK - GIRDER, yaw = D.yaw[i];
      B.at(x, top - .36, z, yaw); B.box('solid', 0, 0, 0, W * 2 - 1, .72, 1.3, CONC);
      B.at(0, 0, 0, 0); B.cyl('solid', x, g, z, .85, .72, top - .72 - g, CONC, 16); B.cyl('solid', x, g, z, 1.05, 1.05, .5, UNDER, 16);
      obstacle(x, z, .85, .85, yaw, g - .5, min(5, top - g)); break; }
    /* köprü lambaları: gidişin sağında */
    for (let s = 20; s < D.length - 20; s += 38) { const i = D.idx(s); if (D.rise[i] < 1.2) continue; const y = D.py[i], p = at(i, W - .05, y), l = at(i, W - 2.4, y), yaw = D.yaw[i];
      B.at(0, 0, 0, 0); B.cyl('metal', p[0], y + .8, p[2], .11, .08, 6.4, STEEL, 8);
      const a = at(i, W - 1.2, y + 7.15); B.at(a[0], a[1], a[2], yaw); B.box('metal', 0, 0, 0, 2.4, .09, .12, STEEL);
      B.at(l[0], y + 7.08, l[2], yaw); B.box('glow', 0, 0, 0, .7, .06, .3, COOL);
      extraLamps.push({ x: l[0], y: y + 7, z: l[2], power: .7, white: 1, reach: 10, floor: () => y + .01 }); }
  }
}
