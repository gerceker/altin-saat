/* Yaya: yürüme, koşma, zıplama, zemine uyum ve engeller. Sahneyi bilmez; arabanın Car sınıfı gibi yalnızca durum tutar.
   Yön arabayla aynıdır: ileri = (−sin yaw, −cos yaw), sağ = (cos yaw, −sin yaw). */
import { PI, sin, cos, abs, min, hypot, floor, clamp, lerp, damp, sign } from './utils.js';
import { riverAt } from './network.js';
import { getGroundHeight, gridAt, streamDist, X0, X1, Z0, Z1 } from './terrain.js';
import { houses } from './buildings.js';
import { eachSolid } from './solids.js';
import { pushOut } from './obstacles.js';

export const EYE = 1.70, REACH = 3.5;                          // göz yüksekliği; arabaya binilebilen uzaklık (merkezden, m)
const WALK = 1.9, RUN = 5.4, JUMP = 2.9, G = 9.81, BODY = .28; // m/s; sıçrama 43 cm; gövde yarıçapı
const UP = 1.05, DOWN = -1.25, WADE = .7;                      // çıkılabilen ve inilebilen en dik eğim; suya en çok bu kadar girilir (m)

export class Walker {
  constructor() { this.x = this.y = this.z = this.yaw = this.pitch = 0; this.q = {}; this.t = {}; this.halt(); }
  halt() { this.vx = this.vz = this.vy = this.speed = this.phase = this.amp = this.dip = 0; this.air = this.rail = false; this.side = 0; this.surf = 'asphalt'; }
  /** Yere koyar. from: hangi yükseklikten bakıldığı; köprünün üstü ile altını ayırır. */
  place(x, z, yaw, from = Infinity) { this.halt(); this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0; this.y = getGroundHeight(x, z, from, this.q); this.feel(); }

  /** Göz: baş salınımı adımla eşzamanlıdır (her adımda bir iniş çıkış, iki adımda bir sağa sola); durunca tam sıfırdır. */
  eye(out) { const s = sin(this.phase * PI) * this.amp * .55; out.x = this.x + cos(this.yaw) * s; out.y = this.y + EYE - abs(cos(this.phase * PI)) * this.amp - this.dip; out.z = this.z - sin(this.yaw) * s; return out; }

  /** @param inp { f, r, run, jump }; @param car engel olarak araba. Basılan her adımda onStep(yüzey, güç) çağrılır. */
  step(dt, inp, car, onStep) {
    const l = Math.max(hypot(inp.f, inp.r), 1), f = inp.f / l, r = inp.r / l, sn = sin(this.yaw), cs = cos(this.yaw), top = (inp.run && f > -.1 ? RUN : WALK) * (f < -.1 ? .75 : 1) * (this.surf === 'water' ? .6 : 1), k = 1 - Math.exp(-(this.air ? 1.2 : 10) * dt);
    this.vx += ((-sn * f + cs * r) * top - this.vx) * k; this.vz += ((-cs * f - sn * r) * top - this.vz) * k; if (!inp.f && !inp.r && hypot(this.vx, this.vz) < .03) this.vx = this.vz = 0;
    if (inp.jump && !this.air) { this.vy = JUMP; this.air = true; onStep?.(this.surf, .7); }

    const x0 = this.x, z0 = this.z, n = Math.ceil(hypot(this.vx, this.vz) * dt / .12); this.rail = false;
    for (let i = 0; i < n; i++) this.move(this.vx * dt / n, this.vz * dt / n, car);

    const g = getGroundHeight(this.x, this.z, this.y, this.q);
    if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; if (this.y <= g) this.y = g; if (this.y <= g && this.vy < 0) { this.dip = min(.10, -this.vy * .018); onStep?.(this.surf, clamp(-this.vy / 3, .8, 1.6)); this.vy = 0; this.air = false; } }
    else if (this.y - g > .35) { this.air = true; this.vy = 0; } else this.y = abs(this.y - g) < .002 ? g : damp(this.y, g, 22, dt);                          // küçük basamaklar yumuşar
    this.feel();

    const d = hypot(this.x - x0, this.z - z0); this.speed = dt > 0 ? d / dt : 0; const run = clamp((this.speed - WALK) / (RUN - WALK), 0, 1), moving = this.speed > .25 && !this.air;
    this.amp = damp(this.amp, moving ? lerp(.026, .052, run) * min(1, this.speed / WALK) : 0, 9, dt); this.dip = damp(this.dip, 0, 9, dt); if (!moving && this.amp < 4e-4) this.amp = this.phase = 0; if (this.dip < 4e-4) this.dip = 0;
    if (moving) { const p = this.phase; this.phase += d / lerp(.74, 1.32, run); if (floor(this.phase) !== floor(p)) onStep?.(this.surf, lerp(.7, 1.15, run)); }
  }

  /** Ayağın altındaki yüzey: ses ve yürüme hızı buna bakar. */
  feel() { const q = this.q, over = q.over > 0 ? 99 : abs(q.lat) - q.edge; let s = q.deck ? 'bridge' : over < .2 ? 'asphalt' : over < 1.6 ? 'gravel' : 'grass';
    if (!q.deck && gridAt(streamDist, this.x, this.z) < 12) { const r = riverAt(this.x, this.z, -1, this.t); if (over < 0 ? q.water > this.y + .02 : r.d < r.hw) s = 'water'; } this.surf = s; }

  /** Küçük bir adım: geçilemiyorsa tek eksende kayar, sonra engellerden dışarı itilir. */
  move(dx, dz, car) {
    const x = this.x, z = this.z; if (this.can(x + dx, z + dz)) { this.x += dx; this.z += dz; } else if (this.can(x + dx, z)) this.x += dx; else if (this.can(x, z + dz)) this.z += dz; else return;
    for (let i = 0; i < 2; i++) this.push(car); const px = this.x, pz = this.z; this.x = x; this.z = z;
    if (this.can(px, pz)) { this.x = px; this.z = pz; }                                                                           // itilen yer de geçilebilir olmalı
  }

  /** Eğim, derin su ve dünya sınırı. Kötü bir yerdeyken daha iyiye giden adım her zaman serbesttir. */
  can(x, z) {
    const E = 30; if (x < X0 + E || x > X1 - E || z < Z0 + E || z > Z1 - E) return false; const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz); if (d < 1e-6) return true;
    const t = this.t, h = getGroundHeight(x, z, this.y, t), road = t.deck || !(t.over > 0) && abs(t.lat) < t.off;
    if (t.road.span[t.i] === 1 && !t.deck && !(t.over > 0) && abs(t.lat) < t.off + .5 && t.y - 1.75 - h < 1.85 && t.y - this.y > 1) return false;                      // tabliyenin altında baş sığmıyor
    if (!road) { if (h < -.4 && h <= getGroundHeight(this.x, this.z, this.y, t)) return false;                                                                        // deniz
      if (gridAt(streamDist, x, z) < 12) { const a = riverAt(x, z, -1, t), da = a.d - a.hw; if (da < -WADE) { const b = riverAt(this.x, this.z, -1, t); if (da < b.d - b.hw) return false; } } }
    const L = .5, g0 = getGroundHeight(this.x, this.z, this.y, t), s = (getGroundHeight(this.x + dx / d * L, this.z + dz / d * L, this.y, t) - g0) / L; return s < UP && s > DOWN;
  }

  /** Bariyer, korkuluk, araba, ev ve dikey nesneler. */
  push(car) {
    /* Yol kenarı: çelik bariyer ve seyir duvarı ancak zıplayarak aşılır, köprü korkuluğu aşılmaz */
    { const q = this.t; getGroundHeight(this.x, this.z, this.y, q); const span = q.road.span[q.i] === 1, d = abs(q.lat) - q.off; if (q.road.median[q.i] && !this.air && !(q.over > 0) && abs(q.lat) < .44 + BODY) { const k = (.44 + BODY - abs(q.lat)) * (sign(q.lat) || 1); this.x -= q.tz * k; this.z += q.tx * k; this.rail = true; }
      if (q.over > 0 || !span && !q.road.rail[q.lat > 0 ? 1 : 0][q.i] || span && !q.deck && q.y - this.y > .9) this.side = 0;                       // şehirde ve istasyonda bariyer yok
      else { if (d < -.3) this.side = -1; else if (d > .62) this.side = 1; else if (span || !this.air) { const side = span ? -1 : this.side || (d < .1 ? -1 : 1), to = (side < 0 ? -.3 : .62) - d, k = to * sign(q.lat); this.x -= q.tz * k; this.z += q.tx * k; this.side = side; this.rail = !span && side < 0; } else this.side = d < .1 ? -1 : 1; } }
    if (car && abs(car.y - this.y) < 1.4) { const sn = sin(car.yaw), cs = cos(car.yaw), dx = this.x - car.x, dz = this.z - car.z, a = cs * dx - sn * dz, f = -sn * dx - cs * dz, [half, nose, tail] = car.spec.box, X = half + BODY, F = (f > 0 ? nose : tail) + BODY;
      if (abs(a) < X && abs(f) < F) { const px = X - abs(a), pf = F - abs(f), mx = px < pf ? sign(a || 1) * px : 0, mf = px < pf ? 0 : sign(f || 1) * pf; this.x += cs * mx - sn * mf; this.z += -sn * mx - cs * mf; } }
    eachSolid(this.x, this.z, (x, z, r) => { const dx = this.x - x, dz = this.z - z, d = hypot(dx, dz), R = r + BODY; if (d < R && d > 1e-5) { this.x += dx / d * (R - d); this.z += dz / d * (R - d); } });
    pushOut(this, BODY, this.y);
    for (const h of houses()) { const dx = this.x - h.x, dz = this.z - h.z; if (dx * dx + dz * dz > 400) continue; const cs = cos(h.a), sn = sin(h.a), D = h.depth / 2, W = h.front / 2; let u = dx * cs - dz * sn, v = dx * sn + dz * cs; const u0 = u, v0 = v, X = D + BODY + .1, Z = W + BODY + .1;
      if (abs(u) < X && abs(v) < Z) { if (X - abs(u) < Z - abs(v)) u = sign(u) * X; else v = sign(v) * Z; }
      /* Bahçe duvarı alçaktır, üstünden atlanır; ön yüzdeki çit atlanmaz, kapısı açıktır */
      const a = -D - 4, b = D + 6.5, z = W + 4.2, w = BODY + .12, near = (p, at) => abs(p - at) < w ? at + (p < at ? -w : w) : p; if (u > a - w && u < b + w && abs(v) < z + w) { if (!this.air) { u = near(u, a); v = near(near(v, z), -z); } if ((!this.air || h.fence) && !(abs(v - h.gate) < .85)) u = near(u, b); }
      if (u !== u0 || v !== v0) { this.x = h.x + u * cs + v * sn; this.z = h.z - u * sn + v * cs; } }
  }
  /** Bu noktada durulabilir mi (itilmeden, benzer yükseklikte)? */
  fits(x, z, y) { this.place(x, z, this.yaw, y + 1); for (let i = 0; i < 2; i++) this.push(null); return hypot(this.x - x, this.z - z) < .1 && abs(this.y - y) < .9; }
}
/** Yağmur damlalarının ağ sorgusu için ipucu. */
export const hintAt = w => w.q.h;
