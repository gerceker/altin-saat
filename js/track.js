/* Ana tur: kapalı parkur, başlangıç çizgisi ve kontrol noktaları. Tur sayacı yalnızca bu yolu izler; tali yollar network.js'tedir. */
import { sin, smooth, mod } from './utils.js';
import { makeRoad } from './road.js';

export const HALF_W = 6.5;                         // ana yolun yarı genişliği (m)
const S = 1.25;                                    // yatay ölçek; noktalar: [x, yükseklik, z] (+z = deniz tarafı)
const ctrl = [[-300,6,300],[-100,6,302],[110,6,302],[320,7,298],[470,9,250],[560,14,130],[535,21,15],[605,27,-85],[575,33,-205],
  [450,41,-285],[325,46,-250],[265,50,-150],[160,53,-110],[65,55,-190],[-25,56,-315],[-160,54,-375],[-310,47,-330],[-375,39,-215],
  [-325,31,-110],[-395,25,-15],[-520,18,30],[-605,11,125],[-585,7,240],[-475,6,296]].map(([x, y, z]) => [x * S, y, z * S]);
/** Kasisler: uzun dalgalı hafif iniş çıkışlar; başlangıç düzlüğünde yok. Tepe eğriliği hızlı geçişte aracı hafifletir ama yerden kesmez. */
const bumps = (s, L) => smooth(560, 760, s) * smooth(L - 60, L - 260, s) * (.26 * sin(s / 14.9) + .20 * sin(s / 23.1 + 1.3) * sin(s / 210) + .55 * sin(s / 47 + .6));

export const track = makeRoad({ id: 0, name: 'Sahil Geçidi', ctrl, closed: true, hw: HALF_W, kerbs: true, shape: bumps });
export const START_S = 90, SECTORS = 3, CP_PER_SECTOR = 3, CP_COUNT = SECTORS * CP_PER_SECTOR;   // 0 numaralı nokta başlangıç/bitiş çizgisi
export const checkpoints = Array.from({ length: CP_COUNT }, (_, k) => mod(START_S + k * track.length / CP_COUNT, track.length));
