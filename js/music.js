/* Açılış ve ana menü müziği. Oyunun modüllerinden önce yüklenir ki yükleme ekranında çalabilsin; sürüşe geçerken kısılıp durur, menüye dönünce kaldığı yerden sürer.
   Parçalar karışık sırayla çalar; biten yarıştan menüye dönülünce rastgele biri baştan başlar.
   Açılıp kısılma ses motorunda zamanlanır: dünya kurulurken ana iş parçacığı dolu olsa da pürüzsüzdür. Kaynak ve lisans: audio/ATIF.md */
const TRACKS = ['audio/menu-1.mp3', 'audio/menu-2.mp3', 'audio/menu-3.mp3'], KEY = 'altinSaat.sonMuzik';
const RISE = 3, FALL = .9, EDGE = 2.5, TOP = .5;         // açılma ve kısılma (sn), parçanın başında ve sonunda yumuşatma (sn), en yüksek ses
const ramp = x => { x = Math.min(Math.max(x, 0), 1); return x * x * (3 - 2 * x); }, hint = b => document.getElementById('splash').classList.toggle('ask', b);

let now = -1, next = null, swapping = false; try { now = +(localStorage.getItem(KEY) ?? -1); } catch { /* depolama yok */ }
let el = null, ctx = null, gain = null, on = false, blocked = false, busy = false, timer = 0;
function level(to, sec) { const t = ctx.currentTime, g = gain.gain, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(to, t + sec); }
/** Çalandan farklı bir parça seçip bütünüyle indirir; inmezse url boş kalır. Önceliği düşüktür, modelleri bekletmez. */
function draw() { let i; do i = Math.floor(Math.random() * TRACKS.length); while (i === now); return { i, url: fetch(TRACKS[i], { cache: 'no-cache', priority: 'low' }).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => URL.createObjectURL(b)).catch(() => '') }; }
/** Sıradaki parçaya geçer ve baştan başlatır; o inmediyse eldeki parça baştan çalar. */
async function advance() {
  if (swapping) return; swapping = true; const n = next || draw(), url = await n.url; next = null;
  if (url) { const old = el.src; el.src = url; if (old) URL.revokeObjectURL(old); now = n.i; try { localStorage.setItem(KEY, now); } catch { /* yok say */ } } else if (el.src) el.currentTime = 0;
  el.volume = 1; swapping = false; if (el.src) play();
}
/** Çalmayı dener. Tarayıcı ilk dokunuştan önce izin vermezse yükleme ekranında "Müzik için tıkla" görünür. */
async function play() {
  if (!el?.src || !on || busy || swapping || document.hidden) return; busy = true;
  try { ctx.resume().catch(() => {}); if (ctx.state !== 'running') await new Promise(r => { ctx.addEventListener('statechange', r, { once: true }); setTimeout(r, 2000); }); blocked = ctx.state !== 'running'; if (!blocked) await el.play(); } catch { blocked = true; }
  busy = false; if (blocked) el.pause(); hint(blocked && on); if (on && !blocked) level(TOP, RISE); else if (!on) fall();
}
function fall() { hint(false); if (!el || el.paused) return; level(0, FALL); clearTimeout(timer); timer = setTimeout(() => { if (!on) el.pause(); }, FALL * 1000 + 50); }

export const music = {
  get playing() { return !!el && !el.paused; }, get volume() { return el ? gain.gain.value * el.volume : 0; }, get el() { return el; }, get blocked() { return blocked; }, get state() { return ctx?.state; },
  /** Müzik duyulsun mu; aynı değer yeniden verilirse bir şey yapmaz. */
  set(want) { if (want === on) return; on = want; if (on) play(); else fall(); },
  /** Rastgele bir parçayı baştan başlatır (duyulması istenince). */
  restart() { if (el) advance(); },
  get track() { return now; },
  /** Her karede: açık mı, bir de parçanın başındaki ve sonundaki yumuşatma. Sıradaki parça oyun yüklendikten sonra indirilir. */
  update(want) { this.set(want); if (el && !next && !swapping) next = draw(); if (!el || el.paused) return; const t = el.currentTime, d = el.duration || 1e9; el.volume = ramp(t / (EDGE * .4)) * ramp((d - t) / EDGE); },
  /** Kullanıcı kola bastı: engellenmişse yeniden dener. */
  poke() { if (blocked) play(); },
  /** Sekme gizlenince durur. */
  suspend(hidden) { if (hidden) el?.pause(); else play(); },
};

for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (blocked) play(); }, true);
let s = {}; try { s = JSON.parse(localStorage.getItem('altinSaat.v2'))?.settings || {}; } catch { /* depolama yok */ }
on = s.music !== false && !s.muted;
const AC = window.AudioContext || window.webkitAudioContext;
if (AC) { el = new Audio(); ctx = new AC(); ctx.addEventListener('statechange', () => { if (blocked && ctx.state === 'running') play(); }); gain = ctx.createGain(); gain.gain.value = 0; ctx.createMediaElementSource(el).connect(gain); gain.connect(ctx.destination); el.addEventListener('ended', advance); advance(); }
