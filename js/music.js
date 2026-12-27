/* Açılış ve ana menü müziği. Oyunun modüllerinden önce yüklenir ki yükleme ekranında çalabilsin; sürüşe geçerken kısılıp durur, menüye dönünce kaldığı yerden sürer.
   Açılıp kısılma ses motorunda zamanlanır: dünya kurulurken ana iş parçacığı dolu olsa da pürüzsüzdür. Kaynak ve lisans: audio/ATIF.md */
const SRC = 'audio/menu.mp3', RISE = 3, FALL = .9, EDGE = 2.5, TOP = .5;         // açılma ve kısılma (sn), parçanın başında ve sonunda yumuşatma (sn), en yüksek ses
const ramp = x => { x = Math.min(Math.max(x, 0), 1); return x * x * (3 - 2 * x); }, hint = b => document.getElementById('splash').classList.toggle('ask', b);

let el = null, ctx = null, gain = null, on = false, blocked = false, busy = false, timer = 0;
function level(to, sec) { const t = ctx.currentTime, g = gain.gain, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(to, t + sec); }
/** Çalmayı dener. Tarayıcı ilk dokunuştan önce izin vermezse yükleme ekranında "Müzik için tıkla" görünür. */
async function play() {
  if (!el || !on || busy || document.hidden) return; busy = true;
  try { ctx.resume().catch(() => {}); if (ctx.state !== 'running') await new Promise(r => { ctx.addEventListener('statechange', r, { once: true }); setTimeout(r, 2000); }); blocked = ctx.state !== 'running'; if (!blocked) await el.play(); } catch { blocked = true; }
  busy = false; if (blocked) el.pause(); hint(blocked && on); if (on && !blocked) level(TOP, RISE); else if (!on) fall();
}
function fall() { hint(false); if (!el || el.paused) return; level(0, FALL); clearTimeout(timer); timer = setTimeout(() => { if (!on) el.pause(); }, FALL * 1000 + 50); }

export const music = {
  get playing() { return !!el && !el.paused; }, get volume() { return el ? gain.gain.value * el.volume : 0; }, get el() { return el; }, get blocked() { return blocked; }, get state() { return ctx?.state; },
  /** Müzik duyulsun mu; aynı değer yeniden verilirse bir şey yapmaz. */
  set(want) { if (want === on) return; on = want; if (on) play(); else fall(); },
  /** Her karede: açık mı, bir de parçanın başındaki ve sonundaki yumuşatma. */
  update(want) { this.set(want); if (!el || el.paused) return; const t = el.currentTime, d = el.duration || 1e9; el.volume = ramp(t / (EDGE * .4)) * ramp((d - t) / EDGE); },
  /** Sekme gizlenince durur. */
  suspend(hidden) { if (hidden) el?.pause(); else play(); },
};

for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (blocked) play(); }, true);
let s = {}; try { s = JSON.parse(localStorage.getItem('altinSaat.v2'))?.settings || {}; } catch { /* depolama yok */ }
on = s.music !== false && !s.muted;
/* Dosya bütünüyle indirilir (başa sarma için); olmazsa oyun müziksiz sürer. Önceliği düşüktür, modelleri bekletmez. */
fetch(SRC, { cache: 'no-cache', priority: 'low' }).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => {
  const AC = window.AudioContext || window.webkitAudioContext, a = new Audio(URL.createObjectURL(b)); a.loop = true; ctx = new AC(); ctx.addEventListener('statechange', () => { if (blocked && ctx.state === 'running') play(); }); gain = ctx.createGain(); gain.gain.value = 0; ctx.createMediaElementSource(a).connect(gain); gain.connect(ctx.destination); el = a; play();
}).catch(() => {});
