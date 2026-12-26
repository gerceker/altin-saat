/* Garajdaki yerleşik araçlar: ölçüler, kamera ve kapı noktaları, fizik parametreleri. Fizik motoru ortaktır, araçlar yalnızca bu değerlerle ayrışır. */
import { PHYS, MODES, F40 } from './physics.js';
import { curve } from './utils.js';

/** 4.0 V8 biturbo + üç elektrik motoru, 8 ileri çift kavrama. Elektrik torku alt devirleri doldurur: eğri düz, ivmelenme doğrusal. */
export const SF90 = {
  ...PHYS, m: 1670, Iz: 2420, a: 1.42, b: 1.23, tw: 1.66, h: .415, R: .346, Iw: 1.6, loadSens: .145,
  drag: .565, down: 1.85,                                                       // yere basma kuvveti F40'ın iki katına yakın, bedeli biraz daha çok sürükleme
  gears: [3.30, 2.35, 1.80, 1.45, 1.21, 1.04, .90, .787], rev: 3.0, final: 3.9, idle: 1000, redline: 8000, maxRpm: 8250, dial: 8500, warn: 7500, upClimb: 7750, downGas: [5900, 6200], downLift: [4300, 5500], shift: [.07, .06],
  torque: curve([[0, 640], [1500, 760], [3000, 815], [5500, 830], [7000, 785], [8000, 700], [8500, 420]]),
};
/** 13B-REW: iki rotorlu, sıralı çift turbolu Wankel. Hafif gövde, 50:50 ağırlık, arkadan itiş; güç 4500 devirden sonra gelir.
    wet: ıslak yolda ön ve arka lastiğin yitirdiği tutunma payı. Arka daha çok kaybeder: yağmurda gazla ya da el freniyle kontrollü kayar. */
export const RX7 = {
  ...PHYS, m: 1270, Iz: 1780, a: 1.2125, b: 1.2125, tw: 1.51, h: .44, R: .356, Iw: 1.2, loadSens: .15,
  drag: .40, down: .42, wet: [.06, .14],
  gears: [3.48, 2.02, 1.39, 1.00, .762], rev: 3.3, final: 4.55, idle: 900, redline: 8000, maxRpm: 8300, dial: 9000, warn: 7500, upClimb: 7800, downGas: [5200, 5600], downLift: [3900, 5000], shift: [.15, .11],
  torque: curve([[0, 130], [1500, 205], [2500, 262], [3500, 296], [5000, 314], [6500, 305], [7500, 262], [8000, 228], [8500, 130]]),
};
/** 440 Magnum: 7,2 litre V8, 4 ileri. Alt devirde bol tork, 5000'de biten nefes; ağır ön, yumuşak süspansiyon, dar lastik. */
export const CHARGER = {
  ...PHYS, m: 1740, Iz: 3150, a: 1.31, b: 1.66, tw: 1.53, h: .52, R: .30, Iw: 1.5, loadSens: .17,
  drag: .60, down: .10, wet: [.07, .15],
  gears: [2.66, 1.91, 1.39, 1.00], rev: 2.6, final: 2.95, idle: 750, redline: 5200, maxRpm: 5500, dial: 6000, warn: 4800, upClimb: 5000, downGas: [3000, 3400], downLift: [2100, 2900], shift: [.22, .16],
  torque: curve([[0, 300], [1000, 460], [2000, 545], [3200, 570], [4200, 520], [5000, 435], [5500, 330], [6000, 150]]),
};
/** Kaplama ayarının adı: dosyadan gelen araçlarınki ayrı tutulur, çünkü modelin kendi rengiyle başlarlar. */
export const paintKey = car => ({ rx7: 'paintRx7', sf90: 'paintSf90', charger: 'paintCharger' })[car] || 'paint';
/** Rekorlar araç ve moda göre ayrı tutulur; F40'ınkiler eski adlarıyla kalır. */
export const recordKey = (car, mode) => car === 'f40' ? mode : `${car}-${mode}`;
const tune = (id, o) => ({ ...MODES[id], tcsFront: .07, ...o });

/* stats: güç (bg), Sport modunda ölçülen son hız (km/sa), 0-100 (sn) ve yanal tutunma (g); slide: Drift modunda 7 saniyelik kaymanın açıyı koruduğu pay. Fizik değişirse yeniden ölçülmeli. */
export const CARS = {
  f40: { ...F40, name: 'Ferrari F40', short: 'F40', note: 'Çift turbo V8, 478 bg. Hafif ve sert mizaçlı.',
    stats: { hp: 478, top: 311, t100: 3.4, g: 1.14, slide: .64, drive: 'Arka ağırlıklı 4x4' }, klass: 'super', voice: 'v8', hood: [0, 1.06, -.72], eye: [-.36, 1.055, .20], beam: -2.45, icon: { w: .46 } },
  sf90: { id: 'sf90', name: 'Ferrari SF90 XX Stradale', short: 'SF90 XX', note: 'Hibrit V8, 1030 bg, dört çeker, 8 ileri. Sabit arka kanat; dengeli, yüksek hızda yola daha çok basar.', phys: SF90, stats: { hp: 1030, top: 338, t100: 2.5, g: 1.16, slide: .68, drive: 'Dört çeker' }, klass: 'super', voice: 'v8',
    modes: { comfort: tune('comfort', { muF: 1.18, muR: 1.31, front: .48, power: .74, shiftUp: 6300, esp: 6200, pitch: 1.1, roll: 1.1, susp: 10 }), sport: tune('sport', { muF: 1.31, muR: 1.39, front: .36, power: 1.08, shiftUp: 7750, throttleRate: 6, tcs: .05, esp: 6400, pitch: .75, roll: .65, susp: 13.5, damp: .56 }), drift: tune('drift', { note: 'Ön aksa yalnızca %10 tork, %90 kilitli diferansiyel, kaygan arka lastik. Yardım yalnızca düz kalkışta.', muF: 1.30, muR: 1.06, front: .10, power: .85, shiftUp: 7700, esp: 900, pitch: .95, roll: .9 }) },
    corners: [.95, 2.55, 2.08], box: [1.02, 2.67, 2.18], door: [1.78, .30], hood: [0, 1.04, -.95], eye: [-.345, 1.0, .14], beam: -2.87, icon: { w: .43, sharp: true },
    credit: { text: '3D model: “2023 Ferrari SF90 XX Stradale”, Ddiaz Design (Sketchfab), CC BY 4.0', url: 'https://sketchfab.com/3d-models/2023-ferrari-sf90-xx-stradale-2c80c667232544649328cf3589921bcd' } },
  rx7: { id: 'rx7', name: 'Mazda RX-7', short: 'RX-7', note: 'FD3S. İki rotorlu Wankel, çift turbo, 280 bg, 5 ileri. Hafif, dengeli, arkadan itiş.', phys: RX7, stats: { hp: 280, top: 269, t100: 4.9, g: 1.14, slide: .71, drive: 'Arkadan itiş' }, klass: 'sport', voice: 'rotary',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.12, muR: 1.24, front: 0, power: .82, shiftUp: 6400, esp: 5200 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Virajda çevik, gazda dikkat ister.', muF: 1.24, muR: 1.31, front: 0, power: 1, shiftUp: 7700, esp: 4000, tcs: .11 }), drift: tune('drift', { muF: 1.27, muR: 1.02, power: 1.25, shiftUp: 7800 }) },
    corners: [.87, 2.04, 2.16], box: [.94, 2.12, 2.27], door: [-1.70, .10], hood: [0, 1.04, -.62], eye: [.30, 1.030, .24], beam: -2.34, icon: { w: .43 },
    credit: { text: '3D model: “Mazda RX-7”, wallon (Sketchfab), CC BY 4.0', url: 'https://sketchfab.com/3d-models/mazda-rx-7-45cb02e634ed477a9a04bb19813443f2' } },
  charger: { id: 'charger', name: 'Dodge Charger R/T', short: 'Charger', note: '1969. 7,2 litre V8, 375 bg, 4 ileri. Ağır ve tok; virajda yatar, gazda arkasını salar.', phys: CHARGER, stats: { hp: 375, top: 197, t100: 6.4, g: .91, slide: .63, drive: 'Arkadan itiş' }, klass: 'muscle', voice: 'muscle',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.02, muR: 1.13, front: 0, power: .82, shiftUp: 4300, esp: 5600, pitch: 1.7, roll: 1.7 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Erken fren, sabırlı gaz ister.', muF: 1.10, muR: 1.19, front: 0, power: 1, shiftUp: 5050, esp: 4600, tcs: .10, pitch: 1.4, roll: 1.4 }), drift: tune('drift', { muF: 1.16, muR: .93, power: 1.1, shiftUp: 5150, pitch: 1.5, roll: 1.5 }) },
    corners: [.90, 2.18, 2.90], box: [.98, 2.28, 3.0], door: [1.72, -.20], hood: [0, 1.20, -.55], eye: [-.40, 1.13, .10], beam: -2.48, icon: { w: .37 },
    credit: { text: '3D model: “1969 Dodge Charger R/T”, OUTPISTON (Sketchfab), CC BY-NC-SA 4.0', url: 'https://sketchfab.com/3d-models/1969-dodge-charger-rt-e602948fc44a451daa0522d4deeab4ff' } },
};
