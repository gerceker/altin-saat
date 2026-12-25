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
/** Rekorlar araç ve moda göre ayrı tutulur; F40'ınkiler eski adlarıyla kalır. */
export const recordKey = (car, mode) => car === 'f40' ? mode : `${car}-${mode}`;
const tune = (id, o) => ({ ...MODES[id], tcsFront: .07, ...o });

export const CARS = {
  f40: { ...F40, name: 'Ferrari F40', short: 'F40', note: 'Çift turbo V8, 478 bg, 5 ileri. Hafif ve sert mizaçlı.',
    hood: [0, 1.06, -.72], eye: [-.36, 1.055, .20], beam: -2.45, icon: { w: .46, wing: true } },
  sf90: { id: 'sf90', name: 'Ferrari SF90 Stradale', short: 'SF90', note: 'Hibrit V8, 1000 bg, dört çeker, 8 ileri. Daha dengeli, yüksek hızda yola daha çok basar.', phys: SF90,
    modes: { comfort: tune('comfort', { muF: 1.18, muR: 1.31, front: .48, power: .74, shiftUp: 6300, esp: 6200, pitch: 1.1, roll: 1.1, susp: 10 }), sport: tune('sport', { muF: 1.31, muR: 1.39, front: .36, power: 1.08, shiftUp: 7750, throttleRate: 6, tcs: .05, esp: 6400, pitch: .75, roll: .65, susp: 13.5, damp: .56 }), drift: tune('drift', { note: 'Ön aksa yalnızca %10 tork, %90 kilitli diferansiyel, kaygan arka lastik. Yardım yalnızca düz kalkışta.', muF: 1.30, muR: 1.06, front: .10, power: .85, shiftUp: 7700, esp: 900, pitch: .95, roll: .9 }) },
    corners: [.95, 2.42, 2.08], box: [1.02, 2.52, 2.17], door: [1.78, .30], hood: [0, 1.04, -.95], eye: [-.36, 1.005, .10], beam: -2.72, icon: { w: .42, wing: false } },
};
