/* Mini harita: aracın yönüne göre dönen yakın radar; N ile bütün yolların görünümüne geçer. Haritada işaretlenen hedef de burada görünür. */
import { PI, sin, cos, min, max, hypot, smooth, damp } from './utils.js';
import { track, checkpoints, HALF_W } from './track.js';
import { roads, tunnels, decks } from './network.js';
import { pathOf, carIcon, walkerIcon } from './map.js';

export function createRadar(canvas) {
  const g = canvas.getContext('2d'), S = canvas.width, R = S / 2 - 4;
  const road = pathOf(track), minor = new Path2D(), streets = new Path2D(); for (const T of roads) if (T !== track) (T.style === 'city' ? streets : minor).addPath(pathOf(T)); for (const D of decks) minor.addPath(pathOf(D));
  const gates = checkpoints.map(s => { const i = track.idx(s); return { x: track.px[i], z: track.pz[i], nx: -track.tz[i], nz: track.tx[i] }; });
  const ext = n => [min(...roads.map(T => min(...T[n]))), max(...roads.map(T => max(...T[n])))], [x0, x1] = ext('px'), [z0, z1] = ext('pz');
  const full = { k: min((S - 60) / (x1 - x0), (S - 60) / (z1 - z0)), x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  let k = 1;

  return {
    full: false, target: null,
    /** Yarışta: { path, gates, next, rivals: [{ x, z, color }] }; yoksa null. */
    race: null,
    /** @param next sıradaki kontrol noktası; @param me yaya modunda yaya: radar ona göre ortalanır, araba ayrı işaretlenir, kenarda yönler yazar */
    draw(car, next, dt, me = null) {
      const near = !this.full, who = me || car; k = damp(k, me ? R / 70 : R / (150 + 130 * smooth(10, 70, car.speed)), 3, dt);
      const scale = near ? k : full.k, rot = near ? who.yaw : 0, cx = S / 2, cy = near && !me ? S * .62 : S / 2, ox = near ? who.x : full.x, oz = near ? who.z : full.z;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.save();
      g.beginPath(); g.arc(S / 2, S / 2, R, 0, 2 * PI); g.fillStyle = 'rgba(14,18,30,.5)'; g.fill(); g.clip();

      g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(scale, scale); g.translate(-ox, -oz); g.lineJoin = 'round';
      g.lineWidth = max(9, 2.2 / scale); g.strokeStyle = 'rgba(214,210,200,.6)'; g.stroke(streets);
      const w2 = max(11, 4.5 / scale); g.lineWidth = w2 + 5 / scale; g.strokeStyle = 'rgba(8,10,18,.75)'; g.stroke(minor); g.lineWidth = w2; g.strokeStyle = 'rgba(255,217,160,.86)'; g.stroke(minor);
      const w = max(HALF_W * 2, 7 / scale); g.lineWidth = w + 5 / scale; g.strokeStyle = 'rgba(8,10,18,.75)'; g.stroke(road); g.lineWidth = w; g.strokeStyle = 'rgba(255,255,255,.86)'; g.stroke(road);
      for (const { road: T, i0, i1 } of tunnels) { g.beginPath(); for (let i = i0; i <= i1; i += 2) g.lineTo(T.px[i], T.pz[i]); g.setLineDash([12 / scale, 9 / scale]); g.lineWidth = w * .6; g.strokeStyle = 'rgba(8,10,18,.65)'; g.stroke(); g.setLineDash([]); }
      const race = this.race, doors = race ? race.gates : gates; if (race) { next = race.next; g.lineJoin = 'round'; g.lineWidth = w + 1 / scale; g.strokeStyle = '#2f9be8'; g.stroke(race.path); }
      if (!me) doors.forEach((c, i) => { const h = w / 2 + 5 / scale; g.beginPath(); g.moveTo(c.x - c.nx * h, c.z - c.nz * h); g.lineTo(c.x + c.nx * h, c.z + c.nz * h); g.lineWidth = (i === next ? 9 : 5) / scale; g.strokeStyle = i === next ? race ? '#fff' : '#2fb9ef' : i === 0 ? '#1b2030' : 'rgba(27,32,48,.55)'; g.stroke(); });
      g.restore();

      // Sıradaki nokta radar dışındaysa yönü kenarda gösterilir
      const mark = (c, r, fill, ring) => { const dx = (c.x - ox) * scale, dz = (c.z - oz) * scale; let px = cx + dx * cos(rot) - dz * sin(rot) - S / 2, py = cy + dx * sin(rot) + dz * cos(rot) - S / 2; const d = hypot(px, py), m = R - 16; if (d > m) { px *= m / d; py *= m / d; } g.beginPath(); g.arc(S / 2 + px, S / 2 + py, r, 0, 2 * PI); g.fillStyle = fill; g.fill(); if (ring) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); } };
      if (!me) mark(doors[next], 9, '#8fe3ff'); if (race) for (const r of race.rivals) { const d = hypot(r.x - car.x, r.z - car.z); if (near && d * scale > R * 1.25) continue; mark(r, near ? 9 : 8, '#10131c'); mark(r, near ? 7 : 6, r.color); } if (this.target) mark(this.target, 12, '#e84a30', true);

      if (me) { let dx = (car.x - ox) * scale, dz = (car.z - oz) * scale; const c = cos(rot), s = sin(rot); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; const l = hypot(dx, dz), m = R - 46, far = l > m; if (far) { dx *= m / l; dz *= m / l; }
        g.save(); g.translate(cx + dx, cy + dz); if (far) { g.beginPath(); g.arc(0, 0, 22, 0, 2 * PI); g.fillStyle = '#20242c'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.fill(); g.stroke(); } else g.rotate(rot - car.yaw); carIcon(g, far ? 28 : 40); g.restore();
        if (near) { g.font = '700 27px "Saira Semi Condensed", "Arial Narrow", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [['K', 0], ['D', PI / 2], ['G', PI], ['B', -PI / 2]].forEach(([t, a]) => { g.fillStyle = t === 'K' ? '#ff8a76' : 'rgba(255,255,255,.88)'; const x = S / 2 + sin(a + rot) * (R - 20), y = S / 2 - cos(a + rot) * (R - 20); g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = 'rgba(14,18,30,.95)'; g.strokeText(t, x, y); g.fillText(t, x, y); }); }
        g.save(); g.translate(near ? cx : cx + (me.x - ox) * scale, near ? cy : cy + (me.z - oz) * scale); if (!near) g.rotate(-me.yaw); walkerIcon(g, 9); g.restore(); g.restore(); }
      else { g.translate(near ? cx : cx + (car.x - ox) * scale, near ? cy : cy + (car.z - oz) * scale); if (!near) g.rotate(-car.yaw);
      g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fillStyle = '#ff5b45'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore(); }
      g.beginPath(); g.arc(S / 2, S / 2, R, 0, 2 * PI); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2.5; g.stroke();
    },
  };
}
