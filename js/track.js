/* Ana tur: kapalı parkur, başlangıç çizgisi ve kontrol noktaları. Tur sayacı yalnızca bu yolu izler; tali yollar network.js'tedir. */
import { mod } from './utils.js';
import { makeRoad } from './road.js';
import { ROADS } from './plan.js';
import { lay } from './lay.js';

export const HALF_W = 10.8;                        // ana yolun yarı genişliği (m)
/** Ana tur: adaları dolaşan bölünmüş çevre yolu. Güzergâh plan.js'tedir, yükseklik araziden çıkar. */
export const track = makeRoad({ id: 0, name: 'Büyük Çevre Yolu', ctrl: lay(ROADS.cevre, { closed: true, grade: .045, cap: 45 }), closed: true, style: 'highway', color: '#1f6b3a', hw: HALF_W, narrow: 10.6, margin: 1.7,
  blurXZ: 130, blurY: 500, bank: [7, .055], lane: 6.6, lampEvery: 0 });
export const START_S = 90, SECTORS = 3, CP_PER_SECTOR = 3, CP_COUNT = SECTORS * CP_PER_SECTOR;   // 0 numaralı nokta başlangıç/bitiş çizgisi
export const checkpoints = Array.from({ length: CP_COUNT }, (_, k) => mod(START_S + k * track.length / CP_COUNT, track.length));
