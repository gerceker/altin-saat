/* Oyun kolu ve direksiyon seti. Tarayıcının "standard" dediği kollar (Xbox, PlayStation, Switch Pro, Logitech F310/F510/F710 …) tak-çalıştır; ötekiler için hazır düzenler ve
   tuş atama penceresi vardır. Her bağ ya bir düğmedir { b } ya da eksenin durgun değerinden (r) uç değerine (t) gidişidir { a, r, t }; { a, hat } sekiz yönlü şapkadır. */
import { $, abs, clamp, hypot, max, smooth } from './utils.js';

const KEY = 'altinSaat.kol', B = b => ({ b }), A = (a, t, r = 0) => ({ a, r, t }), H = (a, hat) => ({ a, hat });
const sticks = (x, y, rx, ry) => ({ sl: A(x, -1), sr: A(x, 1), su: A(y, -1), sd: A(y, 1), ...(rx === undefined ? {} : { rl: A(rx, -1), rr: A(rx, 1), ru: A(ry, -1), rd: A(ry, 1) }) });
const hat = a => ({ up: H(a, -1), right: H(a, -.4286), down: H(a, .1429), left: H(a, .7143) });
const STANDARD = { ...sticks(0, 1, 2, 3), a: B(0), b: B(1), x: B(2), y: B(3), lb: B(4), rb: B(5), lt: B(6), rt: B(7), back: B(8), start: B(9), l3: B(10), r3: B(11), up: B(12), down: B(13), left: B(14), right: B(15) };
/* DirectInput kolları (eski Logitech, adsız USB kollar): düğmeler X A B Y sırasıyla, yön tuşları 9. eksende */
const DIRECT = { ...sticks(0, 1, 2, 5), x: B(0), a: B(1), b: B(2), y: B(3), lb: B(4), rb: B(5), lt: B(6), rt: B(7), back: B(8), start: B(9), l3: B(10), r3: B(11), ...hat(9) };
/* Direksiyon setleri: pedallar bırakılınca 1, basılınca −1 */
const WHEEL_PS = { sl: A(0, -1), sr: A(0, 1), rt: A(2, -1, 1), lt: A(5, -1, 1), a: B(0), x: B(1), b: B(2), y: B(3), rb: B(4), lb: B(5), back: B(8), start: B(9), r3: B(10), l3: B(11), ...hat(9) };
const WHEEL_XB = { sl: A(0, -1), sr: A(0, 1), rt: A(1, -1, 1), lt: A(2, -1, 1), a: B(0), b: B(1), x: B(2), y: B(3), rb: B(4), lb: B(5), start: B(6), back: B(7), r3: B(8), l3: B(9), ...hat(9) };
const WHEEL = /wheel|racing|driving force|momo|\bG(25|27|29|920|923)\b|c24f|c29[4-b]|c26[0-9a-e]|T(80|128|150|248|300|500|GT)\b|fanatec|moza|simagic/i, XB_WHEEL = /G920|c26[127e]|xbox/i;

const NAMES = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu', l3: 'L3', r3: 'R3' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', l3: 'L3', r3: 'R3' },
  nintendo: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', back: '−', start: '+', l3: 'L3', r3: 'R3' },
  logitech: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'Back', start: 'Start', l3: 'L3', r3: 'R3' },
}, DPAD = { up: 'Yön ↑', down: 'Yön ↓', left: 'Yön ←', right: 'Yön →' };
/** Tuş atama adımları: [ad, sorulan]. Çubuklarda karşı yön kendiliğinden bulunur. */
const STEPS = [['sl', 'Direksiyonu ya da sol çubuğu SOLA it'], ['su', 'Sol çubuğu YUKARI it (direksiyon setinde atla)'], ['rt', 'GAZ'], ['lt', 'FREN'], ['a', 'El freni / Seç'], ['b', 'Yola dön / Geri'], ['x', 'Motoru çalıştır, durdur'], ['y', 'Kamera'], ['rb', 'Vites büyüt'], ['lb', 'Vites küçült'], ['start', 'Duraklat'], ['back', 'Harita'], ['up', 'Yön tuşu YUKARI (far)'], ['down', 'Yön tuşu AŞAĞI (vites türü)'], ['left', 'Yön tuşu SOL (radar)'], ['right', 'Yön tuşu SAĞ (sürüş modu)'], ['r3', 'Arabadan in, bin'], ['rl', 'Sağ çubuğu SOLA it'], ['ru', 'Sağ çubuğu YUKARI it']];
const MIRROR = { sl: 'sr', su: 'sd', rl: 'rr', ru: 'rd' }, ALL = [...Object.keys(STANDARD)], DIGITAL = ALL.filter(n => !/^([sr][lrud]|[lr]t)$/.test(n));

/** @param on { context(), press(kod), sway(x, y), pan(dx, dy, yakınlık), pickMap(), mode(), first(), lost(), changed(), settings } */
export function createGamepad(on) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* depolama yok */ }
  let pad = null, map = null, id = '', active = false, ctx = '', blocked = new Set(), repeat = 0, first = true, swaying = false, wizard = null, buzz = 0, lastHit = 0, armed = {}, seen = new Map(), step = '', settle = 0;
  const V = Object.fromEntries(ALL.map(n => [n, 0])), was = { ...V }, down = n => V[n] > .5, hit = n => V[n] > .5 && was[n] <= .5 && !blocked.has(n);

  const family = name => /054c|playstation|dualshock|dualsense|wireless controller/i.test(name) ? 'ps' : /057e|nintendo|pro controller|joy-con/i.test(name) ? 'nintendo' : /046d|logitech/i.test(name) ? 'logitech' : 'xbox';
  const layout = p => saved[p.id] || (WHEEL.test(p.id) ? XB_WHEEL.test(p.id) ? WHEEL_XB : WHEEL_PS : p.mapping === 'standard' ? STANDARD : DIRECT), isWheel = () => WHEEL.test(id);
  const label = n => pad && !saved[id] ? NAMES[family(id)][n] || DPAD[n] || '' : DPAD[n] || (map?.[n]?.b !== undefined ? `Tuş ${map[n].b + 1}` : NAMES.xbox[n]);

  /** Bağın 0–1 değeri. Durgun değeri uçta olan pedal, bir kez bırakılmış görülmeden sayılmaz: tarayıcı ilk harekete dek 0 bildirir. */
  function value(p, n) {
    const k = map[n]; if (!k) return 0; if (k.b !== undefined) { const b = p.buttons[k.b]; return b ? max(b.value, b.pressed ? .51 : 0) : 0; }
    const v = p.axes[k.a]; if (v === undefined) return 0; if (k.hat !== undefined) { const d = abs(v - k.hat); return v <= 1.01 && (d < .33 || d > 1.67 && d < 2) ? 1 : 0; }
    if (abs(k.r) > .5 && !armed[k.a]) { if (abs(v - k.r) < .15) armed[k.a] = true; else return 0; }
    return clamp((v - k.r) / (k.t - k.r), 0, 1); }
  /** Çubuğun ölü bölgesi: ortadaki küçük oynamalar yok sayılır, kalan yol baştan başlar. */
  const stick = (x, y, dead = .15) => { const l = hypot(x, y), k = l > dead ? Math.min((l - dead) / (1 - dead - .04), 1) / l : 0; return [x * k, y * k]; };

  function choose() {
    const list = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && (p.buttons.length || p.axes.length)); let best = null;
    for (const p of list) { const old = seen.get(p.index), now = [...p.axes, ...p.buttons.map(b => b.value)]; if (old && now.some((v, i) => abs(v - old[i]) > .3)) { best = p; seen.set(p.index, now); } else if (!old || old.length !== now.length) seen.set(p.index, now); else for (let i = 0; i < now.length; i++) if (abs(now[i] - old[i]) > .02 && abs(now[i] - old[i]) <= .3 && best !== p) old[i] += (now[i] - old[i]) * .02; }
    const use = best || (pad && list.find(p => p.index === pad.index)) || list[0] || null; if (use && (use.id !== id || !pad)) { id = use.id; map = layout(use); armed = {}; pad = use; on.changed(); } else if (!use && pad) { pad = null; id = ''; ALL.forEach(n => { V[n] = 0; }); const mine = active; setActive(false); on.changed(); if (mine) on.lost(); }
    pad = use; if (best) { setActive(true); return true; } return false; }
  function setActive(v) { if (v === active) return; active = v; document.body.classList.toggle('pad', v); if (!v && swaying) { swaying = false; on.sway(0, 0, false); } }

  /* --- Menüde gezinme: basılan yöndeki en yakın öğeye geçer --- */
  const SEL = 'button, input:not([type=file]):not([hidden])', box = e => (e.matches('input[type=radio], input[type=checkbox]') && e.closest('label') || e).getBoundingClientRect();
  const root = () => $('prefs').open ? $('prefs') : ctx === 'result' ? $('result') : ctx === 'map' ? $('atlasPick') : $('menu');
  const items = () => [...root().querySelectorAll(SEL)].filter(e => { if (e.disabled || e.id === 'glbPick' || e.closest('[inert], [hidden]') || !e.checkVisibility({ visibilityProperty: true })) return false; const r = box(e); return r.width > 2 && r.height > 2; });
  function focus(e) { if (!e) return; e.focus({ preventScroll: true, focusVisible: true }); (e.closest('label') || e).scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  /** Pencerenin ya da menü adımının ilk odağı: büyük düğme, yoksa seçili kart. */
  function home() { const list = items(), here = list.filter(e => ctx !== 'menu' || e.closest('.step.on')); focus(here.find(e => e.matches('.main')) || here.find(e => e.dataset.play === on.settings.play) || here[0] || list[0]); }
  function move(dx, dy) {
    const list = items(), at = list.includes(document.activeElement) ? document.activeElement : null; if (!at) { home(); return; }
    if (dx && at.type === 'range') { const old = at.value; if (dx > 0) at.stepUp(); else at.stepDown(); if (at.value !== old) { at.dispatchEvent(new Event('input', { bubbles: true })); at.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    const a = box(at), mx = (a.left + a.right) / 2, my = (a.top + a.bottom) / 2; let best = null, low = 1e9;
    for (const e of list) { if (e === at) continue; const r = box(e), x = (r.left + r.right) / 2 - mx, y = (r.top + r.bottom) / 2 - my, along = dx ? x * dx : y * dy; if (along < 4) continue;
      const gap = dx ? max(r.left - a.right, a.left - r.right, 0) : max(r.top - a.bottom, a.top - r.bottom, 0), off = dx ? max(r.top - a.bottom, a.top - r.bottom, 0) : max(r.left - a.right, a.left - r.right, 0), slant = dx ? abs(y) : abs(x), same = dx ? r.top < a.bottom - 3 && r.bottom > a.top + 3 : r.left < a.right - 3 && r.right > a.left + 3, cost = gap + off * 3 + slant * .3 + along * .1 + (same ? 0 : 60); if (cost < low) { low = cost; best = e; } }
    focus(best); }
  function navigate(dt) {
    const [x, y] = stick(V.sr - V.sl, V.sd - V.su, .5), dx = down('right') || x > .3 ? 1 : down('left') || x < -.3 ? -1 : 0, dy = dx ? 0 : down('down') || y > .3 ? 1 : down('up') || y < -.3 ? -1 : 0;
    const now = ctx === 'menu' ? $('menu').dataset.step : ctx; if (now !== step) { step = now; settle = .3; } if (settle > 0 && (settle -= dt) <= 0) { const e = document.activeElement; if (!items().includes(e) || ctx === 'menu' && !e.closest('.step.on')) home(); }
    if (!dx && !dy) repeat = 0; else if (repeat <= 0 || (repeat -= dt) <= 0) { const start = repeat === 0; move(dx, dy); repeat = start ? .38 : .11; }
    if (hit('a')) { const e = document.activeElement; if (items().includes(e) && e.type !== 'range') e.click(); else if (!items().includes(e)) home(); }
  }

  /* --- Tuş atama penceresi --- */
  const raw = p => [p.axes.slice(), p.buttons.map(b => max(b.value, b.pressed ? 1 : 0))];
  function ask() { const w = wizard; if (w.i >= STEPS.length) { finish(true); return; } $('padStep').textContent = `${w.i + 1} / ${STEPS.length}`; $('padAsk').textContent = STEPS[w.i][1]; }
  function finish(keep) { const w = wizard; wizard = null; $('padBind').close(); if (keep && Object.keys(w.map).length) { saved[w.id] = w.map; store(); } armed = {}; if (pad) map = layout(pad); blocked = new Set(DIGITAL); on.changed(); }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* yok say */ } }
  function capture() {
    const w = wizard, p = pad; if (!p || p.id !== w.id) { finish(false); return; } const [ax, bt] = raw(p);
    if (w.wait) { const loose = bt.every(v => v < .3) && ax.every((v, i) => abs(v - w.rest[0][i]) < .3); if (loose) { w.wait = false; w.rest = [ax, bt]; } return; }
    let k = null, top = .55; bt.forEach((v, i) => { if (v > .5 && w.rest[1][i] < .3) { k = B(i); top = 9; } }); if (!k) ax.forEach((v, i) => { const r = w.rest[0][i], d = abs(v - r); if (abs(r) > 1.05) { if (v <= 1.01) { k = H(i, v); top = 9; } } else if (d > top) { top = d; w.peak = max(w.peak || 0, d); k = A(i, v > r ? 1 : -1, abs(r) > .7 ? Math.sign(r) : abs(r) < .25 ? 0 : r); } });
    if (!k) return; const n = STEPS[w.i][0]; w.map[n] = k; if (MIRROR[n] && k.a !== undefined && k.hat === undefined) w.map[MIRROR[n]] = A(k.a, 2 * k.r - k.t, k.r); w.i++; w.wait = true; ask(); }
  $('padSkip').addEventListener('click', () => { wizard.i++; wizard.rest = pad ? raw(pad) : wizard.rest; ask(); }); $('padCancel').addEventListener('click', () => finish(false)); $('padBind').addEventListener('cancel', e => { e.preventDefault(); finish(false); });
  $('padMap').addEventListener('click', () => { if (!pad) return; wizard = { id, i: 0, map: {}, wait: true, rest: raw(pad) }; wizard.rest[0] = wizard.rest[0].map((v, i) => (map && Object.values(map).some(k => k.a === i && abs(k.r) > .5) ? 1 : v)); $('padBind').showModal(); ask(); });
  $('padReset').addEventListener('click', () => { delete saved[id]; store(); armed = {}; if (pad) map = layout(pad); on.changed(); });

  /** Titreşim: çarpma, kayan lastik ve bozuk zemin. */
  function rumble(dt, car) {
    const act = pad?.vibrationActuator; if (!act?.playEffect || !on.settings.rumble || !active) return; const jolt = car.hit > lastHit + 1.2 ? smooth(1, 9, car.hit) : 0; lastHit = car.hit; if ((buzz -= dt) > 0 && !jolt) return; buzz = .09;
    let slide = 0, dirt = 0; for (const w of car.wheels) { slide = max(slide, w.slide); if (w.surf >= 2) dirt += w.surf === 2 ? .25 : .15; } const weak = clamp(smooth(3, 14, slide) * .45 + dirt * smooth(2, 22, car.speed) * .4, 0, 1), strong = clamp(jolt + dirt * smooth(4, 30, car.speed) * .22, 0, 1);
    if (weak + strong > .04) act.playEffect('dual-rumble', { duration: jolt ? 240 : 130, strongMagnitude: strong, weakMagnitude: max(weak, jolt * .7) }).catch(() => {}); }

  /* Klavye ya da fare kullanılınca ipuçları klavyeye döner */
  addEventListener('keydown', e => { if (e.isTrusted) setActive(false); }); addEventListener('pointerdown', () => setActive(false)); addEventListener('mousemove', e => { if (abs(e.movementX) + abs(e.movementY) > 6) setActive(false); });

  /** Klavye tuşu geçen ipuçlarını koldaki karşılığıyla yazar. */
  const WORDS = [['[K]', 'x'], ['[F]', 'r3'], ['[Space]', 'a']];
  return {
    get active() { return active; }, get connected() { return !!pad; }, get id() { return id; }, get custom() { return !!saved[id]; }, label, get wheel() { return !!pad && isWheel(); }, V,
    /** Yalın ad: "Logitech Gamepad F310" */
    get name() { return id.replace(/\s*\((STANDARD GAMEPAD|Vendor|.*Vendor:).*$/i, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim() || 'Oyun kolu'; },
    text(t) { if (!active || !t) return t; for (const [k, n] of WORDS) t = t.replace(k, `[${label(n)}]`); return t.replace('E büyütür, Q küçültür', `${label('rb')} büyütür, ${label('lb')} küçültür`).replace(/^B ile/, `${label('down')} ile`).replace(/^K ile/, `${label('x')} ile`).replace(/^R ile/, `${label('b')} ile`).replace('W ya da ↑ ile', `${label('rt')} ile`); },
    drive() { if (!active || ctx !== 'drive') return null; const x = V.sl - V.sr, dead = isWheel() ? .01 : .1, l = max(abs(x) - dead, 0) / (1 - dead - (isWheel() ? 0 : .03)), pow = isWheel() ? 1 : 2.3 - on.settings.padSens * .24; return { up: V.rt < .04 ? 0 : V.rt, down: V.lt < .04 ? 0 : V.lt, steer: Math.sign(x) * Math.min(l, 1) ** pow, hb: down('a') && !blocked.has('a') ? 1 : 0 }; },
    walk() { if (!active || ctx !== 'foot') return null; const [r, b] = stick(V.sr - V.sl, V.sd - V.su); return { f: -b, r, run: down('lb') || V.rt > .4 || down('l3') ? 1 : 0, jump: down('a') && !blocked.has('a') ? 1 : 0 }; },
    /** Her karenin başında. */
    update(dt, car) {
      const used = document.hasFocus() && choose(); if (!pad || !document.hasFocus()) { ALL.forEach(n => { V[n] = was[n] = 0; }); return; } if (wizard) { capture(); return; }
      for (const n of ALL) { was[n] = V[n]; V[n] = value(pad, n); } for (const n of blocked) if (V[n] < .3) blocked.delete(n); if (!active) return;
      if (used && first && DIGITAL.some(down)) { first = false; on.first(); }
      const now = on.context(); if (now !== ctx) { ctx = now; blocked = new Set(DIGITAL.filter(down)); repeat = .38; if (swaying) { swaying = false; on.sway(0, 0, false); } step = ''; }
      const [lx, ly] = stick(V.rr - V.rl, V.rd - V.ru), press = c => on.press(c);
      if (ctx === 'splash') { if (hit('a') || hit('start')) on.skip(); return; }
      if (ctx === 'prefs') { navigate(dt); if (hit('b') || hit('start')) $('prefs').close(); return; }
      if (ctx === 'map') { if ($('atlasPick').hidden) { const [x, y] = stick(V.sr - V.sl + (down('right') - down('left')), V.sd - V.su + (down('down') - down('up'))); on.pan(x * dt, y * dt, (V.rt - V.lt - ly) * dt); if (hit('a')) on.pickMap(); } else navigate(dt); if (hit('b')) press('Escape'); if (hit('back') || hit('start')) press('KeyM'); return; }
      if (ctx === 'result') { navigate(dt); return; }
      if (ctx === 'menu') { navigate(dt); if (hit('b')) press('Escape'); if (hit('start')) press($('resume').hidden ? 'Enter' : 'KeyG'); if (hit('rb') && document.querySelector('#menu:not([data-step=pause]):not([data-step=setup])')) on.advance(); if (hit('lb') && document.querySelector('#menu:not([data-step=pause]):not([data-step=car])')) press('Escape'); if (hit('y')) $('prefsOpen').click(); return; }
      if (lx || ly || swaying) { swaying = !!(lx || ly); on.sway(lx, ly, swaying, dt); }
      if (hit('back')) press('KeyM'); if (hit('start')) press('Escape'); if (hit('up')) press('KeyL'); if (hit('left')) press('KeyN'); if (hit('r3')) press('KeyF');
      if (ctx === 'foot') { if (hit('x') || hit('y')) press('KeyF'); if (hit('b')) press('KeyR'); return; }
      if (hit('x')) press('KeyK'); if (hit('b')) press('KeyR'); if (hit('y')) press('KeyC'); if (hit('rb')) press('KeyE'); if (hit('lb')) press('KeyQ'); if (hit('down')) press('KeyB'); if (hit('right')) on.mode(); rumble(dt, car);
    },
  };
}
