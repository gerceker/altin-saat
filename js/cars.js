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
/** 8,4 litre V10, 6 ileri, 600 bg: rölantiden kırmızı çizgiye tork duvarı. Elektronik yardımı neredeyse yok; ıslakta arka lastik kolay kopar. */
export const VIPER = {
  ...PHYS, m: 1560, Iz: 2230, a: 1.265, b: 1.245, tw: 1.53, h: .44, R: .345, Iw: 1.6, loadSens: .155,
  drag: .512, down: .55, wet: [.07, .16],
  gears: [2.66, 1.78, 1.30, 1.00, .74, .50], rev: 2.9, final: 3.07, idle: 800, redline: 6200, maxRpm: 6400, dial: 7000, warn: 5800, upClimb: 6000, downGas: [3400, 3800], downLift: [2300, 3200], shift: [.17, .12],
  torque: curve([[0, 420], [1000, 590], [2000, 670], [3500, 730], [5000, 760], [6000, 712], [6400, 560], [7000, 250]]),
};
/** LS7: 7,0 litre atmosferik V8, 512 bg, 6 ileri. Alüminyum şasi, 50:50 ağırlık; 7000 devire kadar çeker. */
export const CORVETTE = {
  ...PHYS, m: 1450, Iz: 2150, a: 1.345, b: 1.340, tw: 1.58, h: .43, R: .340, Iw: 1.5, loadSens: .15,
  drag: .468, down: .60, wet: [.05, .12],
  gears: [2.66, 1.78, 1.30, 1.00, .74, .50], rev: 2.9, final: 3.42, idle: 850, redline: 7000, maxRpm: 7200, dial: 8000, warn: 6500, upClimb: 6800, downGas: [4000, 4400], downLift: [2800, 3800], shift: [.15, .11],
  torque: curve([[0, 340], [1000, 470], [2500, 560], [4000, 615], [4800, 637], [6300, 570], [7000, 500], [7400, 260]]),
};
/** 360 Modena: 3,6 litre atmosferik V8, düz krank, 8500 devir. Tork yukarıda; ortadan motorlu, hafif ve çevik. */
export const MODENA = {
  ...PHYS, m: 1390, Iz: 1950, a: 1.46, b: 1.14, tw: 1.64, h: .42, R: .335, Iw: 1.3, loadSens: .15,
  drag: .425, down: .75, wet: [.05, .12],
  gears: [3.29, 2.16, 1.61, 1.27, 1.03, .85], rev: 3.1, final: 4.20, idle: 1000, redline: 8500, maxRpm: 8700, dial: 10000, warn: 8000, upClimb: 8250, downGas: [5600, 6000], downLift: [4100, 5300], shift: [.10, .08],
  torque: curve([[0, 180], [1500, 270], [3000, 325], [4750, 373], [6500, 362], [8000, 342], [8500, 330], [8900, 160]]),
};
/** 13B-MSP Renesis: atmosferik iki rotorlu Wankel, 231 bg, 9000 devir. Tork az, ağırlık 50:50; gücü devirde tutmak ister. */
export const RX8 = {
  ...PHYS, m: 1365, Iz: 2030, a: 1.35, b: 1.35, tw: 1.50, h: .44, R: .323, Iw: 1.1, loadSens: .15,
  drag: .455, down: .35, wet: [.05, .12],
  gears: [3.76, 2.27, 1.65, 1.19, 1.00, .84], rev: 3.4, final: 4.44, idle: 900, redline: 9000, maxRpm: 9200, dial: 10000, warn: 8500, upClimb: 8700, downGas: [6000, 6400], downLift: [4400, 5600], shift: [.15, .11],
  torque: curve([[0, 95], [1500, 155], [3000, 188], [5500, 211], [7500, 206], [8200, 199], [9000, 168], [9400, 60]]),
};
/** 5,2 litre çift turbo V12, 608 bg, 8 ileri otomatik. 1500 devirden sonra düz tork; ağır ve uzun, hızlı virajda oturaklı. */
export const DB11 = {
  ...PHYS, m: 1875, Iz: 3000, a: 1.375, b: 1.430, tw: 1.66, h: .45, R: .358, Iw: 1.7, loadSens: .15,
  drag: .535, down: .70, wet: [.06, .13],
  gears: [4.71, 3.14, 2.11, 1.67, 1.29, 1.00, .84, .67], rev: 3.3, final: 2.70, idle: 700, redline: 7000, maxRpm: 7200, dial: 8000, warn: 6500, upClimb: 6700, downGas: [3300, 3700], downLift: [2300, 3200], shift: [.09, .08],
  torque: curve([[0, 380], [1000, 560], [1500, 700], [5000, 700], [6000, 690], [6500, 657], [7000, 500], [7400, 200]]),
};
/** Kaplama ayarının adı: dosyadan gelen araçlarınki ayrı tutulur, çünkü modelin kendi rengiyle başlarlar. */
export const paintKey = car => car === 'f40' ? 'paint' : 'paint' + car[0].toUpperCase() + car.slice(1);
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
  viper: { id: 'viper', name: 'Dodge Viper SRT10', short: 'Viper', note: '2008. 8,4 litre V10, 600 bg, arkadan itiş. Her devirde tork; yardımı az, gazı affetmez.', phys: VIPER, stats: { hp: 600, top: 326, t100: 4.2, g: 1.08, slide: .66, drive: 'Arkadan itiş' }, klass: 'gt', voice: 'v10',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.12, muR: 1.27, front: 0, power: .72, shiftUp: 4900, esp: 5400, pitch: 1.2, roll: 1.2 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç, az yardım. Viraj çıkışında gazı yavaş aç.', muF: 1.23, muR: 1.42, front: 0, power: 1.04, shiftUp: 6050, esp: 3300, tcs: .13, pitch: .95, roll: .8 }), drift: tune('drift', { muF: 1.27, muR: 1.02, power: .9, shiftUp: 6100 }) },
    corners: [.94, 2.16, 2.30], box: [1.0, 2.26, 2.40], door: [1.75, -.10], hood: [0, 1.06, -.75], eye: [-.385, 1.0, .46], beam: -2.46, icon: { w: .43 },
    credit: { text: '3D model: “2008 Dodge Viper SRT10”, Ddiaz Design (Sketchfab), CC BY-NC 4.0', url: 'https://sketchfab.com/3d-models/2008-dodge-viper-srt10-65d8b5fc4ba7462db1f8a981af9ae32a' } },
  corvette: { id: 'corvette', name: 'Chevrolet Corvette Z06', short: 'Corvette Z06', note: '2013. 7,0 litre atmosferik V8, 512 bg, arkadan itiş. Hafif, dengeli; virajı hızlı taşır.', phys: CORVETTE, stats: { hp: 512, top: 318, t100: 4.1, g: 1.14, slide: .70, drive: 'Arkadan itiş' }, klass: 'gt', voice: 'ls',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.14, muR: 1.27, front: 0, power: .76, shiftUp: 5600, esp: 5400, pitch: 1.1, roll: 1.1 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Dengeli; sınırı önceden belli eder.', muF: 1.27, muR: 1.42, front: 0, power: 1.04, shiftUp: 6850, esp: 4000, tcs: .13, pitch: .85, roll: .75 }), drift: tune('drift', { muF: 1.28, muR: 1.02, power: .95, shiftUp: 6900 }) },
    corners: [.94, 2.25, 2.18], box: [1.0, 2.35, 2.28], door: [1.75, -.05], hood: [0, 1.06, -.75], eye: [-.37, 1.03, .32], beam: -2.55, icon: { w: .43 },
    credit: { text: '3D model: “2013 Chevrolet Corvette Z06”, Ddiaz Design (Sketchfab), CC BY 4.0', url: 'https://sketchfab.com/3d-models/2013-chevrolet-corvette-z06-a0a8832577594c13b8626fa9069885d2' } },
  modena: { id: 'modena', name: 'Ferrari 360 Modena', short: '360 Modena', note: '1999. 3,6 litre atmosferik V8, 400 bg, ortadan motorlu. 8500 devire kadar çığlık atar; çevik ve keskin.', phys: MODENA, stats: { hp: 400, top: 295, t100: 4.4, g: 1.15, slide: .71, drive: 'Arkadan itiş' }, klass: 'gt', voice: 'v8',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.15, muR: 1.27, front: 0, power: .80, shiftUp: 6800, esp: 5400, pitch: 1.05, roll: 1 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Burnu hızlı döner, devri yüksek tut.', muF: 1.27, muR: 1.40, front: 0, power: .98, shiftUp: 8300, esp: 4200, tcs: .12, pitch: .8, roll: .7 }), drift: tune('drift', { muF: 1.30, muR: 1.02, power: 1.15, shiftUp: 8350 }) },
    corners: [.95, 2.46, 1.86], box: [1.0, 2.56, 1.97], door: [1.75, -.20], hood: [0, 1.04, -1.05], eye: [-.345, .985, -.10], beam: -2.76, icon: { w: .43 },
    credit: { text: '3D model: “1999 Ferrari 360 Modena”, Ddiaz Design (Sketchfab), CC BY-NC-SA 4.0', url: 'https://sketchfab.com/3d-models/1999-ferrari-360-modena-ae8192a1699742869c542314f88b3ccc' } },
  rx8: { id: 'rx8', name: 'Mazda RX-8', short: 'RX-8', note: '2006. Atmosferik iki rotorlu Wankel, 231 bg, 9000 devir. Torku az, dengesi kusursuz.', phys: RX8, stats: { hp: 231, top: 238, t100: 6.3, g: 1.11, slide: .76, drive: 'Arkadan itiş' }, klass: 'sport', voice: 'rotary',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.10, muR: 1.21, front: 0, power: .88, shiftUp: 7200, esp: 5200 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Hızını virajda koru, düzlükte arama.', muF: 1.23, muR: 1.30, front: 0, power: 1.02, shiftUp: 8750, esp: 4200, tcs: .11, pitch: .95, roll: .9 }), drift: tune('drift', { muF: 1.25, muR: .96, power: 1.55, shiftUp: 8800 }) },
    corners: [.91, 2.11, 2.17], box: [.97, 2.21, 2.28], door: [1.72, .0], hood: [0, 1.10, -.75], eye: [-.36, 1.08, .20], beam: -2.41, icon: { w: .42 },
    credit: { text: '3D model: “2006 Mazda RX-8”, Ddiaz Design (Sketchfab), CC BY-NC-SA 4.0', url: 'https://sketchfab.com/3d-models/2006-mazda-rx-8-e8268b3c50e14d85b9e0570ffa4f2bb3' } },
  db11: { id: 'db11', name: 'Aston Martin DB11', short: 'DB11', note: '5,2 litre çift turbo V12, 608 bg, 8 ileri. Büyük bir gran turismo: ağır, sessizce hızlı, yolda oturaklı.', phys: DB11, stats: { hp: 608, top: 323, t100: 4.1, g: 1.06, slide: .71, drive: 'Arkadan itiş' }, klass: 'gt', voice: 'v12',
    modes: { comfort: tune('comfort', { note: 'Arkadan itiş, açık diferansiyel, yumuşak süspansiyon. Yardımlar tam açık.', muF: 1.12, muR: 1.26, front: 0, power: .74, shiftUp: 5200, esp: 5800, pitch: 1.3, roll: 1.25 }), sport: tune('sport', { note: 'Arkadan itiş, kilitli diferansiyel, tam güç. Ağırlığını erken frenle, torkuna güven.', muF: 1.26, muR: 1.49, front: 0, power: 1.06, shiftUp: 6700, esp: 4400, tcs: .13, pitch: .95, roll: .85 }), drift: tune('drift', { muF: 1.28, muR: 1.02, power: .95, shiftUp: 6750 }) },
    corners: [.96, 2.25, 2.35], box: [1.02, 2.35, 2.45], door: [1.80, -.05], hood: [0, 1.12, -.80], eye: [-.38, 1.07, .35], beam: -2.50, icon: { w: .43 },
    credit: { text: '3D model: “Aston Martin db11”, Black Snow (Sketchfab), CC BY 4.0', url: 'https://sketchfab.com/3d-models/aston-martin-db11-0ce56f01b1ff40b3a4e36bc56873dbc7' } },
};
