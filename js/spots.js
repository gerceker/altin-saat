/* Serbest sürüşün başlangıç bölgeleri ve menüdeki showroom yeri. */
import { roads } from './network.js';
import { centerStreet } from './houses.js';
import { START_S } from './track.js';
import { WX, WZ } from './plan.js';

const by = name => roads.find(r => r.name === name);
/** Yolun, plandaki resim noktasına en yakın yeri. */
const near = (road, px, py) => ({ road, s: road.query(WX(px), WZ(py), -1, {}).s });
export const SPOTS = [
  { id: 'golcuk', name: 'Gölcük', note: 'Sarı Selim Köprüsü yönü', road: roads[0], s: START_S - 40 },
  { id: 'yenisehir', name: 'Yenişehir', note: 'Batı yolunun sonu', ...near(by('Gölcük – Yenişehir Yolu'), 575, 590) },
  { id: 'eskisehir', name: 'Eskişehir', note: 'Çarşı içi', road: centerStreet(), s: 14 },
  { id: 'haciyatmaz', name: 'Hacıyatmaz', note: 'Köy meydanı', ...near(by('Hacıyatmaz Yolu'), 236, 941) },
  { id: 'bati', name: 'Batı Kıyısı', note: 'Dağlar ve deniz', ...near(roads[0], 96, 520) },
  { id: 'salsa', name: 'Salsa Gölü', note: 'Göl çevresi', ...near(by('Salsa Göl Yolu'), 700, 193) },
];
export const spotOf = id => SPOTS.find(s => s.id === id) || SPOTS[0];
