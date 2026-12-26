/* Hazır .glb modeli: okuma, otomatik ölçek / yön / zemine oturtma ve varsa tekerlekleri bulma.
   Dosya bilgisayardan okunur, hiçbir yere gönderilmez. Yükleyiciler yalnızca ilk kullanımda indirilir. */
import * as THREE from 'three';
import { abs, max, min, PI } from './utils.js';

const LENGTH = 4.45, WIDTH = 2.15, MID = .06;                                    // hedef boy, en fazla en ve gövde ortasının z'si (m)
const WHEEL = /wheel|tyre|tire|teker|jant|\brim|_rim|felge/i, NOT_WHEEL = /steer|direksiyon|arch|well|fender|liner|spare|cal+ip/i;
const FRONT = /front|head_?li?ght|bonnet|hood|_f[lr]\b|\bf[lr]_|wind_?s(hield|creen)/i, REAR = /rear|tail|trunk|boot|exhaust|_r[lr]\b|\br[lr]_/i;

/** Yükleyici modülleri; bağlantı bir an koparsa farklı adresle bir kez daha denenir (tarayıcı başarısız adresi hatırlayabilir). */
const addons = q => Promise.all([import('three/addons/loaders/GLTFLoader.js' + q), import('three/addons/loaders/DRACOLoader.js' + q)]);
let loader = null;
async function getLoader() {
  if (loader) return loader;
  const [{ GLTFLoader }, { DRACOLoader }] = await addons('').catch(async () => { await new Promise(r => setTimeout(r, 800)); return addons('?2'); });
  const draco = new DRACOLoader().setDecoderPath(new URL('../vendor/draco/', import.meta.url).href).setDecoderConfig({ type: 'js' });
  loader = new GLTFLoader().setDRACOLoader(draco);
  loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img-textures' }; });       // dokular <img> ile açılır: kısıtlı sayfalarda da çalışır
  return loader;
}
const boxOf = o => new THREE.Box3().setFromObject(o, true), vec = () => new THREE.Vector3();

/** GLB verisini sahneye hazır gruba çevirir. flip: kullanıcı ön/arkayı ters bulduysa 180° çevirir; length, width: hedef boy ve en fazla en (m). */
export async function parseGlb(buffer, flip = false, { length = LENGTH, width = WIDTH } = {}) {
  if (buffer.byteLength < 20 || new DataView(buffer).getUint32(0, true) !== 0x46546C67) throw new Error('Bu dosya geçerli bir .glb değil.');
  let gltf; try {
    const l = await getLoader(), head = new TextDecoder().decode(new Uint8Array(buffer, 20, new DataView(buffer).getUint32(12, true)));                             // ilk parça: JSON başlığı
    if (head.includes('EXT_meshopt_compression')) l.setMeshoptDecoder((await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder);
    gltf = await l.parseAsync(buffer, ''); } catch (e) { console.error(e); throw new Error('Model okunamadı. Dosya bozuk ya da desteklenmeyen bir sıkıştırma kullanıyor olabilir.'); }
  const model = gltf.scene || gltf.scenes[0], group = new THREE.Group(), fit = new THREE.Group(), turn = new THREE.Group(); group.add(fit); fit.add(turn); turn.add(model);
  const drop = [], meshes = []; model.traverse(o => { if (o.isLight || o.isCamera) drop.push(o); else if (o.isMesh) meshes.push(o); }); drop.forEach(o => o.removeFromParent());
  if (!meshes.length) throw new Error('Dosyada görünür bir model yok.');
  group.updateMatrixWorld(true);

  /* Sergileme zemini gibi, arabadan geniş yassı düzlemler ölçüyü bozmasın */
  let parts = meshes.map(m => ({ m, b: boxOf(m) })).filter(p => !p.b.isEmpty());
  for (const p of [...parts]) { const s = p.b.getSize(vec()), rest = new THREE.Box3(); parts.forEach(q => q !== p && rest.union(q.b)); if (rest.isEmpty()) continue; const r = rest.getSize(vec()); if (s.y < max(s.x, s.z) * .02 && s.x > r.x * 1.1 && s.z > r.z * 1.1) { p.m.visible = false; parts = parts.filter(q => q !== p); } }
  const bounds = () => { group.updateMatrixWorld(true); const b = new THREE.Box3(); parts.forEach(p => b.union(boxOf(p.m))); return b; };
  let b = bounds(), s = b.getSize(vec()); if (!(max(s.x, s.z) > 0) || !Number.isFinite(s.length())) throw new Error('Modelin boyutları okunamadı.');

  /* Yön: uzun kenar yol boyunca; burun, parça adlarından, yoksa glTF kuralından (+z ön) bulunur. Bütün arabaya yayılan gruplar kanıt sayılmaz: dört tekeri "Front_L" adlı tek grupta toplayan dosyalar var. Oyunda ön -z'dir. */
  if (s.x > s.z * 1.05) { turn.rotation.y = PI / 2; b = bounds(); }
  { const c = b.getCenter(vec()); let f = 0, nf = 0, r = 0, nr = 0; model.traverse(o => { if (!o.isMesh && !o.children.length) return; const F = FRONT.test(o.name), R = REAR.test(o.name); if (F === R) return; const q = boxOf(o); if (q.isEmpty() || q.max.z - q.min.z > (b.max.z - b.min.z) * .45) return; const z = q.getCenter(vec()).z - c.z; if (F) { f += z; nf++; } else { r += z; nr++; } });
    const lead = nf || nr ? (nf ? f / nf : 0) - (nr ? r / nr : 0) : 1; if (lead > 0 !== flip) turn.rotation.y += PI; }

  /* Ölçek ve zemine oturtma */
  s = bounds().getSize(vec()); const k = min(length / s.z, width / s.x); fit.scale.setScalar(k); b = bounds(); const c = b.getCenter(vec()); fit.position.set(-c.x, -b.min.y, MID - c.z); b = bounds(); s = b.getSize(vec());

  const wheels = findWheels(model, group, s);
  group.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; for (const m of [o.material].flat()) if (m.transparent) o.castShadow = false; } });
  return { group, wheels, size: s, triangles: meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0) };
}

/** Adında tekerlek geçen, dört köşede duran yuvarlak parçaları döner eksene bağlar. Dördü de bulunamazsa model sabit tekerlekli kalır. */
function findWheels(model, group, size) {
  const corners = [[], [], [], []];                                                // ön-sol, ön-sağ, arka-sol, arka-sağ
  const visit = o => {
    if (WHEEL.test(o.name) && !NOT_WHEEL.test(o.name)) { const b = boxOf(o); if (!b.isEmpty()) { const s = b.getSize(vec()), c = b.getCenter(vec());
      if (s.y < 1 && s.x < .7 && abs(s.y - s.z) < .22 * max(s.y, s.z) && abs(c.x) > size.x * .2 && abs(c.z - MID) > size.z * .12 && c.y < .6) { corners[(c.z > MID ? 2 : 0) + (c.x > 0 ? 1 : 0)].push({ o, b }); return; } } }
    [...o.children].forEach(visit); };
  visit(model); if (corners.some(c => !c.length)) return null;
  /* Lastiğin dilimleri, bijon gibi kendi başına yuvarlak olmayan parçalar: adı teker olan ve bir tekerin kutusuna sığanlar o tekere katılır, yoksa jant dönerken yerlerinde kalırlar */
  const taken = new Set(corners.flat().map(p => p.o)), near = corners.map(l => l.reduce((b, p) => b.union(p.b), new THREE.Box3()).expandByScalar(.02)), collect = o => { if (taken.has(o)) return; if (o.isMesh && WHEEL.test(o.name) && !NOT_WHEEL.test(o.name)) { const b = boxOf(o), k = near.findIndex(q => q.containsBox(b)); if (k >= 0) { corners[k].push({ o, b }); return; } } [...o.children].forEach(collect); }; collect(model);
  return corners.map(list => { const b = new THREE.Box3(); list.forEach(p => b.union(p.b)); const pivot = new THREE.Group(), spin = new THREE.Group(); b.getCenter(pivot.position); pivot.add(spin); group.add(pivot); group.updateMatrixWorld(true); list.forEach(p => spin.attach(p.o)); return { pivot, spin, f: -pivot.position.z }; });
}

/** Değiştirilen modelin GPU belleğini boşaltır. */
export function disposeModel(group) {
  group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) v.dispose(); m.dispose(); } });
}
