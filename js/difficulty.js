/* Rakip zorluğu: bütün ince ayar bu tablodadır. Paylar aracın gerçek sınırına göredir (1 = fizik ne veriyorsa hepsi); hiçbir seviye fiziğin üstüne çıkmaz. */

export const AI_DIFFICULTY_PROFILES = [
  { id: 1, name: 'Çok Kolay', tag: 'Rookie', note: 'Erken fren yapar, yokuşta yığılır, sık hata yapar. Geçmeye çekinir.',
    top: .64, corner: .46, brake: .36, apex: .35, power: .62, exit: .9, climb: 1.45, shift: .50, spread: .12,
    commit: 1.8, dare: .004, look: 1, follow: 5, hunt: 0, defend: 0, err: 3.0, errSize: 1.6, errSlow: .22, recover: 2.4, wetGrip: .70, wetBrake: .64, band: .03 },
  { id: 2, name: 'Kolay', tag: 'Casual', note: 'Rahat bir tempo tutar. Düzlükte geçer, virajda sırasını bekler.',
    top: .74, corner: .57, brake: .47, apex: .55, power: .73, exit: 1.5, climb: 1.30, shift: .38, spread: .12,
    commit: 1.1, dare: .007, look: 1, follow: 3.5, hunt: .2, defend: 0, err: 1.8, errSize: 1.2, errSlow: .17, recover: 1.7, wetGrip: .73, wetBrake: .68, band: .03 },
  { id: 3, name: 'Orta', tag: 'Club', note: 'Çizgisini bilir, boşluk bulunca geçer. Ara sıra hata yapar.',
    top: .85, corner: .70, brake: .60, apex: .78, power: .85, exit: 2.6, climb: 1.15, shift: .26, spread: .12,
    commit: .5, dare: .014, look: 1, follow: 2, hunt: .5, defend: .3, err: .9, errSize: .9, errSlow: .12, recover: 1.0, wetGrip: .77, wetBrake: .72, band: .02 },
  { id: 4, name: 'Zor', tag: 'Pro', note: 'Geç fren yapar, virajdan erken gazla çıkar, yerini savunur.',
    top: .94, corner: .84, brake: .73, apex: .93, power: .95, exit: 4.5, climb: 1.05, shift: .15, spread: .09,
    commit: .15, dare: .03, look: 1.15, follow: 1, hunt: .8, defend: .65, err: .35, errSize: .6, errSlow: .08, recover: .55, wetGrip: .80, wetBrake: .76, band: .01 },
  { id: 5, name: 'Çok Zor', tag: 'Legend', note: 'Aracın sınırında sürer, neredeyse hiç hata yapmaz, her boşluğu dener.',
    top: 1, corner: .95, brake: .84, apex: 1, power: 1, exit: 8, climb: 1, shift: .08, spread: .06,
    commit: 0, dare: 1, look: 1.3, follow: .3, hunt: 1, defend: 1, err: .08, errSize: .35, errSlow: .05, recover: .25, wetGrip: .83, wetBrake: .80, band: 0 },
];
/* Sütunlar
   top      düzlükte çıkılan hız, aracın son hızına oranı        corner   virajda kullanılan tutunma payı
   brake    frenin kullanılan payı: büyüdükçe fren noktası gecikir  apex     ideal (dış-iç-dış) çizgiye bağlılık; 0 = yolun ortası
   power    motor gücünün kullanılan payı                        exit     viraj çıkışında gaz açma hızı (1/sn)
   climb    yokuşun yavaşlatma çarpanı                           shift    vites büyütürken gücün kesildiği süre (sn)
   spread   ızgaranın başıyla sonu arasındaki tempo farkı        commit   geçişe karar verme süresi (sn)
   dare     geçişe kalkışılan en sert viraj (eğrilik, 1/m)       look     öndeki aracı fark etme uzaklığı çarpanı
   follow   hızlı giderken takipte ek ara (m)                    hunt     ilerisi açık şeridi arama isteği, 0–1
   defend   arkadakinin önüne kayma payı, 0–1                    err      virajda geçen dakika başına hata sayısı
   errSize  hatada dışarı açılma (m)                             errSlow  hatada kaybedilen hız payı
   recover  temastan sonra toparlanma süresi (sn)                wetGrip  tam ıslakta kalan viraj tutunması
   wetBrake tam ıslakta kalan fren gücü                          band     oyuncuyla fark açılınca tempoda en çok oynama payı */

export const LEVELS = [1, AI_DIFFICULTY_PROFILES.length], DEFAULT_LEVEL = 3;
export const difficulty = id => AI_DIFFICULTY_PROFILES.find(p => p.id === id) || AI_DIFFICULTY_PROFILES[DEFAULT_LEVEL - 1];
export const levelText = id => { const p = difficulty(id); return `${p.name} (${p.tag})`; };
