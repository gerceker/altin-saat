/* Yükleme ve açılış ekranı. Oyunun modüllerinden önce yüklenir; hiçbirine bağlı değildir.
   Çubuk ve yavaş yakınlaşma CSS geçişidir: dünya kurulurken ana iş parçacığı dolu olsa da akmayı sürdürür. */
const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms));

/** Sinematik kareler. Hepsi oyunun kendi motorunda çekildi. at: dar ekranda görüntünün korunacak yeri. */
export const loadingScreens = [
  { src: 'img/load-1.webp', name: 'Son Sürat Tırmanış', text: 'F40 asfaltı kıvılcımlarla sıyırıyor.', at: '55% 50%', tip: 'Yokuş çıkarken vites düşürmek motorun devrini yüksek tutar.' },
  { src: 'img/load-2.webp', name: 'Gece Sağanağı', text: 'Sokak lambaları ıslak asfaltta uzuyor.', at: '55% 50%', tip: 'Islak zeminde el freni arka tarafı daha erken savurur, gazı kademeli aç.' },
  { src: 'img/load-3.webp', name: 'Altın Sahil', text: 'Fener virajında gün batımı molası.', at: '62% 50%', tip: 'Saati ve havayı serbest sürüşte ekranın üstündeki panelden değiştirebilirsin.' },
  { src: 'img/load-4.webp', name: 'Dağ Geçidi Mücadelesi', text: 'Alacakaranlıkta diskler kor gibi.', at: '45% 50%', tip: 'Freni viraja girmeden düz çizgide bitir, virajın ortasından sonra gaza bas.' },
  { src: 'img/load-5.webp', name: 'Şehir Işıkları', text: 'RX-7 gece caddesinde yan yan.', at: '55% 50%', tip: 'Drift modunda arkayı el freniyle kopar, açıyı gazla koru.' },
  { src: 'img/load-6.webp', name: 'Otoyol Düzlüğü', text: 'Charger sabahın ilk ışığında O-55’te.', at: '50% 50%', tip: 'En yüksek hız için O-55 Otoyolu’nun uzun düzlüklerini kullan.' },
  { src: 'img/load-7.webp', name: 'Servis Alanı', text: 'Yağmurlu gecede benzinlikte kısa bir mola.', at: '45% 50%', tip: 'K tuşu motoru çalıştırıp durdurur, L tuşu farları değiştirir.' },
  { src: 'img/load-8.webp', name: 'Köprü Geçişi', text: 'Sisli vadinin üstünde sıra sıra arabalar.', at: '55% 50%', tip: 'Viraja dıştan gir, içe yaklaş, dışa doğru çık: en hızlı çizgi budur.' },
  { src: 'img/load-9.webp', name: 'Orman Koridoru', text: 'Ağaçların arasında savrulan yapraklar.', at: '40% 50%', tip: 'Arabayı orman kenarında durdur, motoru kapat ve kuşları dinle.' },
  { src: 'img/load-10.webp', name: 'Bitiş Çizgisi', text: 'Kordon’da gün batımı ve konfeti.', at: '55% 50%', tip: 'Kalkışta gazı bir anda kökleme; lastik patinaj yaparsa zaman kaybedersin.' },
];
const tips = ['M tuşuna basarak tüm haritayı görebilir ve hızlı seyahat edebilirsin.', 'B tuşu otomatik ve vitesli sürüş arasında geçer; vitesi E büyütür, Q küçültür.', 'C tuşu kamerayı değiştirir, sağ fare tuşuyla çevrene bakabilirsin.', 'Çim ve toprak lastiği yavaşlatır, virajda asfaltta kal.', 'Akıcılık düşerse Ayarlar’dan grafik kalitesini bir kademe indir.'];

/* Aynı kare art arda gelmez; son kare sayfa yenilense de hatırlanır. */
const KEY = 'altinSaat.sonKare', N = loadingScreens.length;
let lastScreenIndex = -1, upcoming = -1, lastTip = ''; try { const v = localStorage.getItem(KEY); if (v !== null) lastScreenIndex = +v; } catch { /* depolama yok */ }
function pick() { let i; do i = Math.floor(Math.random() * N); while (i === lastScreenIndex); return i; }

const FADE_IN = still ? 0 : 350, FADE_OUT = still ? 200 : 1200, HOLD = 2300, TIP = 7000;
const root = $('splash'), shot = $('splashShot'), bar = $('splashBar'), pct = $('splashPct');
let tipTimer = 0, pctTimer = 0, hideTimer = 0, turn = 0, goal = 0, skip = null, openedAt = 0;

const filled = () => { const m = /matrix\(([^,]+)/.exec(getComputedStyle(bar).transform); return m ? +m[1] : 0; };
function fill(to, ms) { goal = to; bar.style.transitionDuration = `${ms}ms`; bar.style.transform = `scaleX(${to})`; }
function reset() { bar.style.transitionDuration = '0ms'; bar.style.transform = 'scaleX(0)'; void bar.offsetWidth; pct.textContent = '%0'; }
function tip(own) { let t = own; if (!t) { const all = [...tips, ...loadingScreens.map(s => s.tip)]; do t = all[Math.floor(Math.random() * all.length)]; while (t === lastTip); } lastTip = t; $('splashTip').textContent = `İpucu: ${t}`; }

function show(opening) {
  const my = ++turn, i = upcoming >= 0 && upcoming !== lastScreenIndex ? upcoming : pick(), s = loadingScreens[i]; upcoming = -1; lastScreenIndex = i; try { localStorage.setItem(KEY, i); } catch { /* yok say */ }
  clearTimeout(hideTimer); clearInterval(tipTimer); clearInterval(pctTimer); $('splashName').textContent = s.name; $('splashText').textContent = s.text; tip(Math.random() < .5 ? s.tip : ''); reset(); openedAt = performance.now();
  shot.classList.remove('in'); shot.style.objectPosition = s.at; shot.src = s.src; shot.decode().catch(() => {}).then(() => { if (my === turn && shot.naturalWidth) shot.classList.add('in'); });      // görsel inmezse koyu zemin kalır
  root.hidden = false; root.classList.toggle('opening', opening); void root.offsetWidth; root.classList.add('on');
  tipTimer = setInterval(() => tip(), TIP); pctTimer = setInterval(() => { pct.textContent = `%${Math.round(filled() * 100)}`; }, 80);
}
/** Kararır; bitince görüntü bellekten bırakılır ve sıradaki kare boş zamanda indirilir. */
function hide() {
  const my = turn; clearInterval(tipTimer); clearInterval(pctTimer); pct.textContent = '%100'; skip = null; root.classList.remove('on');
  hideTimer = setTimeout(() => { if (my !== turn) return; root.hidden = true; shot.classList.remove('in'); shot.removeAttribute('src'); upcoming = pick(); (window.requestIdleCallback || setTimeout)(() => { fetch(loadingScreens[upcoming]?.src).catch(() => {}); }); }, FADE_OUT + 60);
}

export const splash = {
  /** Ekran açıkken doğru: oyun tuşları ve benzetim bekler. */
  busy: true, leaving: false, FADE_OUT,
  /** Açılıştaki gerçek ilerleme. Çubuk, bir sonraki adımın payına doğru ağır ağır ilerler. */
  async step(text, from, to, ms = 2500) {
    $('loadText').textContent = text; if (filled() < from) { fill(from, 200); if (!still) await wait(30); } fill(to, ms);
    await new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });       // geçiş ekrana ulaşmadan ağır iş başlamasın
  },
  skip() { if (!early()) skip?.(true); },
  say(text) { $('loadText').textContent = text; },
  at(k) { if (k > goal) fill(k, 400); },
  /** Açılış yüklemesi bitti. */
  async finish() { fill(1, 350); await wait(400); this.busy = false; hide(); },
  /** Sürüşe geçiş: ekran kapanınca work çalışır, metinler sırayla görünür, sonra reveal çağrılıp ekran açılır. Tık, Enter ya da Boşluk geçer. */
  async run(texts, work, reveal) {
    if (this.busy) return; this.busy = this.leaving = true; const skipped = new Promise(r => { skip = r; });
    try { show(false); $('loadText').textContent = texts[0]; await wait(FADE_IN + 40); work(); fill(1, HOLD); for (let i = 0; i < texts.length; i++) { $('loadText').textContent = texts[i]; if (await Promise.race([skipped, wait(HOLD / texts.length)]) === true) { fill(1, 120); await wait(140); break; } } }
    finally { this.busy = this.leaving = false; reveal(); hide(); }
  },
};
const early = () => performance.now() - openedAt < 600;                      // ekranı açan basış onu geçmesin
root.addEventListener('pointerdown', () => { if (!early()) skip?.(true); });
addEventListener('keydown', e => { if (splash.busy && skip && !e.repeat && !early() && /^(Enter|NumpadEnter|Space|Escape)$/.test(e.code)) { e.preventDefault(); skip(true); } }, true);
show(true); fill(.12, 4000);
