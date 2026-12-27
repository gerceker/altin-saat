/* Serbest sürüşün başlangıç bölgeleri ve menüdeki showroom yeri. */
import { roads } from './network.js';
import { START_S } from './track.js';

const by = name => roads.find(r => r.name === name);
export const SPOTS = [
  { id: 'sahil', name: 'Sahil Yolu', note: 'Palmiyeler ve deniz kıyısı', road: roads[0], s: START_S - 40 },
  { id: 'sehir', name: 'Şehir Merkezi', note: 'Kordon ve çarşı sokakları', road: by('Kordon'), s: 200 },
  { id: 'gecit', name: 'Dağ Geçidi', note: 'Orman ve seyir noktaları', road: roads[0], s: 2600 },
  { id: 'otoyol', name: 'Otoyol', note: 'O-55, uzun düzlükler', road: by('O-55 Otoyolu'), s: 840 },
  { id: 'mercan', name: 'Mercan Kıyısı', note: 'Uzun yol, yalıyar ve koylar', road: by('Mercan Sahil Yolu'), s: 520 },
  { id: 'kartal', name: 'Kartal Geçidi', note: 'Yüksek ve virajlı dağ yolu', road: by('Kartal Geçidi'), s: 1960 },
];
export const spotOf = id => SPOTS.find(s => s.id === id) || SPOTS[0];
