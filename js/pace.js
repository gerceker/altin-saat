/* Akıcılık denetimi: kare süresini işlemci mi ekran kartı mı uzatıyor, onu ayırır ve doğru yükü kısar.
   Çözünürlük yalnızca ekran kartını rahatlatır; işlemci yetişemiyorsa daha az nesne çizdirmek gerekir. */

/** Yük basamakları. mirror: yansıma yüzleri arasına eklenen kare; shadow: gölge alanının, far: ayrıntı uzaklığının katsayısı. */
export const EASE = [{ mirror: 0, shadow: 1, far: 1 }, { mirror: 2, shadow: .8, far: .9 }, { mirror: 4, shadow: .7, far: .75 }, { mirror: 6, shadow: .6, far: .6 }];
const TOP = EASE.length - 1, FRAME = 1000 / 60, BUSY = .62;                             // karenin bu kadarını JavaScript dolduruyorsa sorun işlemcidedir

/** @param onEase(basamak) yük basamağı değişince çağrılır */
export function createPace(onEase) {
  let level = 0, cpu = 0, n = 0, best = 0, slow = 0, calm = 0, patience = 20, eased = false;
  const go = to => { level = to; slow = calm = 0; onEase(EASE[level]); };
  return {
    get level() { return level; }, cpu: 0,
    /** Her karede: bu karenin işlemci süresi (ms). */
    tick(ms) { cpu += ms; n++; },
    /** Yarım saniyede bir. Dönüş: '' sorun yok ya da burada çözülüyor, 'gpu' çözünürlük kısılmalı, 'cpu' basamaklar bitti, kademe düşmeli. */
    judge(fps) {
      const ms = this.cpu = n ? cpu / n : 0; cpu = n = 0; best = Math.max(best, Math.min(fps, 60));                     // 50 Hz ekranda hedef 50'dir
      const bound = ms > BUSY * FRAME, late = bound && fps < best * .94 || ms > .9 * FRAME && fps < 56;                    // ikincisi: baştan beri yavaş olan makinede en iyi değer ölçü olamaz
      if (late) {
        calm = 0; if (++slow < 2) return ''; if (level === TOP) return 'cpu';
        if (eased) { patience = Math.min(patience * 2, 240); eased = false; } go(level + 1); return ''; }
      slow = 0; if (!bound && fps < Math.max(45, best * .85)) { calm = 0; return 'gpu'; }
      if (level && ms < .5 * FRAME) { if (++calm >= patience) { eased = true; go(level - 1); } } else calm = 0; return '';               // uzun süre rahatsa bir basamak geri verilir; sık gidip gelirse bekleme uzar
    },
  };
}
