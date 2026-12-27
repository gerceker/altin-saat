/* Giriş noktası: modülleri kurar, birbirine bağlar ve ana döngüyü çalıştırır.
   Akış: girdi → fizik (240 Hz sabit adım) → tur sayacı → görünüm (iki adım arası ara değer) → render. */
import * as THREE from 'three';
import { $, sin, cos, hypot, clamp, damp, smooth, reducedMotion } from './utils.js';
import { track, checkpoints, START_S } from './track.js';
import { net, roads, crossings, viewpoints, river, riverAt } from './network.js';
import { MODES, Car, autopilot } from './physics.js';
import { renderer, scene, camera, uTime } from './scene.js';
import { createTextures } from './textures.js';
import { createSurfaces } from './surfaces.js';
import { createEnvironment } from './environment.js';
import { buildTerrain, getGroundHeight, gridAt, woods, coastZ } from './terrain.js';
import { buildRoadside } from './roadside.js';
import { buildBridges } from './bridges.js';
import { buildRiver } from './water.js';
import { buildHouses } from './buildings.js';
import { buildCity } from './city.js';
import { buildStations } from './stations.js';
import { buildHarbor } from './harbor.js';
import { buildSigns } from './signs.js';
import { buildScenery, cullDistant, stats } from './scenery.js';
import { CARS, recordKey, paintKey } from './cars.js';
import { buildCar } from './carBuilder.js';
import { colorsOf, readLook, changeLook } from './paints.js';
import { loadRX7 } from './rx7.js';
import { loadSF90 } from './sf90.js';
import { loadF40, F40_LOOK } from './f40glb.js';
import { loadCharger } from './charger.js';
import { loadViper } from './viper.js';
import { loadCorvette } from './corvette.js';
import { loadModena } from './modena.js';
import { loadRX8 } from './rx8.js';
import { loadDB11 } from './db11.js';
import { createSkids, createSmoke } from './effects.js';
import { GameAudio } from './audio.js';
import { createCameraRig, dragToLook, CAMERAS } from './camera.js';
import { LapTimer } from './lap.js';
import { createHud, fmt } from './hud.js';
import { createInput } from './input.js';
import { createMenu } from './menu.js';
import { loadStore, saveStore } from './store.js';
import { createPost } from './post.js';
import { buildDetails } from './details.js';
import { createPace, EASE } from './pace.js';
import { splash } from './splash.js';
import { music } from './music.js';
import { logger } from './logger.js';
import { createGamepad } from './gamepad.js';
import { fetchSound, CLIPS } from './sounds.js';
import { createReflections, DETAIL_LAYER } from './reflections.js';
import { buildStreetLights, REAL } from './streetlights.js';
import { createRain } from './rain.js';
import { createCarLights } from './carlights.js';
import { createWeather } from './weather.js';
import { createSkyPanel, clock as hhmm } from './skypanel.js';
import { PRESETS } from './atmosphere.js';
import { createMap, setCarIcon } from './map.js';
import { createBeacon } from './waypoint.js';
import { createOnFoot, PARKED } from './onfoot.js';
import { hintAt } from './walker.js';
import { createRace } from './race.js';
import { levelText } from './difficulty.js';
import { createRaceKit } from './raceKit.js';
import { createRivalView } from './rivalView.js';
import { createRaceHud } from './raceHud.js';
import { routeShape } from './map.js';
import { parseGlb, disposeModel } from './glb.js';
import { view } from './chunks.js';
import { SPOTS, spotOf } from './spots.js';
import { ROUTES, getRoute } from './routes.js';
import { LEVELS, below, guess } from './quality.js';

/** Kurulan bölümün gölgelendiricilerini hemen sürücüye verir: sürücü derlerken kurulum sürer, sonda beklenmez. Işık sayısı son hâldekiyle aynı olmalıdır; henüz eklenmemiş ışıkların yerine sayıyı tutan yedekler konur. */
function compileAhead() { if (!scene.environment) env.refresh();
  const n = { SpotLight: REAL + 1, PointLight: 1 }, stub = new THREE.Scene(); stub.fog = scene.fog; stub.environment = scene.environment; scene.traverse(o => { if (n[o.type]) n[o.type]--; }); for (const t in n) for (let k = 0; k < n[t]; k++) stub.add(new THREE[t]());
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); renderer.setRenderTarget(target); renderer.compile(scene, camera, stub); renderer.setRenderTarget(null); target.dispose(); }
/** Yükleme sırasında tarayıcıya çizim fırsatı verir. */
const progress = (...a) => splash.step(...a);

/* --- Dünya --- */
const LOAD = { f40: loadF40, sf90: loadSF90, rx7: loadRX7, charger: loadCharger, viper: loadViper, corvette: loadCorvette, modena: loadModena, rx8: loadRX8, db11: loadDB11 }, got = Object.keys(LOAD).map(() => 0), files = Promise.all(Object.values(LOAD).map((f, i) => f(k => { got[i] = k; }))), share = () => got.reduce((a, b) => a + b) / got.length;                    // indirmeler, dünya kurulurken arkada sürer
await progress('DOKULAR HAZIRLANIYOR...', .12, .2); const textures = createTextures();
await progress('YÜZEYLER İŞLENİYOR...', .2, .28); Object.assign(textures, createSurfaces());
await progress('HARİTA YÜKLENİYOR...', .28, .42);
const env = createEnvironment(), { sky, placeSun } = env, groundMat = buildTerrain(textures), { flagMats, road } = buildRoadside(textures, groundMat); buildRiver(textures, groundMat); buildBridges(textures);
const garden = buildHouses(textures); await progress('ŞEHİR KURULUYOR...', .42, .52); const city = buildCity(textures, groundMat, garden), stations = buildStations(textures, garden), harbor = buildHarbor(), extraLamps = [...city.lamps, ...stations.lamps, ...harbor.lamps]; compileAhead(); await progress('ORMANLAR EKİLİYOR...', .52, .62); const kit = buildScenery(textures, garden);
const busy = buildDetails(kit); buildSigns(); const lamps = buildStreetLights(busy, extraLamps); camera.layers.enable(DETAIL_LAYER); compileAhead();
await progress('ARAÇLAR ISINIYOR...', .62, .66); const waiting = setInterval(() => { if (share() < 1) { splash.say('ARAÇLAR İNDİRİLİYOR...'); splash.at(.62 + .16 * share()); } }, 200), list = await files, models = Object.fromEntries(Object.keys(LOAD).map((id, i) => [id, list[i]])); clearInterval(waiting); if (models.f40) Object.assign(CARS.f40, F40_LOOK); for (const id in models) CARS[id].off = id !== 'f40' && !models[id];
const carView = buildCar(models), skids = createSkids(), smoke = createSmoke(), rainFx = createRain(), carLights = createCarLights(carView), reflections = createReflections(sky, carView), rivalView = createRivalView(carView), raceKit = createRaceKit();

/* --- Oyun durumu --- */
const store = loadStore(), { settings } = store, save = () => saveStore(store); if (CARS[settings.car].off) settings.car = 'f40';
const car = new Car(), lap = new LapTimer(store.records, recordKey(settings.car, settings.mode), save), audio = new GameAudio(settings.muted);
const rig = createCameraRig(camera, car, carView), hud = createHud(car, lap, () => carView.lights), pace = createPace(e => setEase(e)), post = createPost(h => { for (const o of [smoke, rainFx, carLights, lamps, rivalView]) o.uH.value = h; }, easeOff);
setQuality();
const weather = createWeather({ env, post, road, lamps, carLights, carView, rainFx, audio }); weather.set(settings.hour, settings.rain, true);
const foot = createOnFoot({ camera, car, rig, audio, input: { walk: () => input.walk(), clear: () => input.clear() }, canvas: $('view'), say: (...a) => hud.message(...a) });
const game = { view: 'menu', auto: false, fps: 0, wrong: 0, flow: 1, away: 0, road: track, podium: 0 };              // view: menu | drive | garage; flow: zamanın akışı (harita açılınca yumuşakça durur); away: ana yoldan ayrı geçen süre; podium: sonuç ekranına kalan süre

/* --- Grafik kalitesi --- */
/** Geçerli kademe: seçilen ya da otomatik modda ekran kartından tahmin edilen. */
function levelId() { return settings.quality === 'auto' ? settings.auto || guess() : settings.quality; }
function setQuality() { const q = LEVELS[levelId()]; post.set(q); env.clouds.setQuality(...q.clouds); setEase(EASE[pace.level]); }
/** Kademenin üstüne yük basamağını uygular: gölge alanı, ayrıntı uzaklığı ve yansıma sıklığı. */
function setEase(e) { const q = LEVELS[levelId()]; env.setShadow(q.shadow[0], q.shadow[1] * e.shadow); view.k = q.far * e.far; reflections.interval = q.mirror + e.mirror; renderer.shadowMap.needsUpdate = true; }
/** Oyun çözünürlük kısıldığı hâlde yavaşsa: otomatik modda bir kademe iner ve bunu hatırlar. */
function easeOff() { const to = settings.quality === 'auto' && below[levelId()]; if (!to) return false; apply({ auto: to }); setQuality(); if (game.view === 'drive') hud.message(`Grafik: ${LEVELS[to].name}`, 'Akıcı oynanış için ayarlandı', '', 2.4); return true; }

/* --- Oyun modu: serbest sürüş ya da yarış --- */
const race = createRace(car, {
  place() { skids.cut(); rainFx.clear(); rig.snap(); },
  count(n) { raceHud.count(n); audio.tone(440, .16); }, go() { raceHud.count(0); audio.tone(880, .55, .26); },
  gate(n, all) { hud.message(`Kontrol noktası ${n}/${all}`, gapText(), '', 1.5); }, next(g) { raceKit.next(g); if (hud.radar.race) hud.radar.race.next = g; },
  lap(n, t, best) { keepLap(); hud.message(n === race.laps - 1 ? 'Son tur' : `Tur ${n + 1}/${race.laps}`, `${fmt(t)}${best ? ', en iyi turun' : ''}`, best ? 'record' : '', 2.8); },
  finish(p) { keepLap(); hud.message(p === 1 ? 'Kazandın' : `${p}. bitirdin`, '', 'record', 2); game.podium = 1.7; },
  wrong() { hud.message('Ters yön', '', 'warn', .4); }, lost() { hud.message('Rotadan çıktın', 'R ile rotaya dön', 'warn', .4); }, hit(v) { audio.burst && audio.ctx && !audio.muted && audio.burst('lowpass', 520, .8, Math.min(.5, v * .05), .16); },
}), raceHud = createRaceHud(race, { again: () => startRace(), free: () => { endRace(); apply({ play: 'free' }); }, menu: () => toMenu(), carOf: r => r.me ? car.spec.short : r.spec.short });
/** Yarış sürerken (geri sayım dahil) araç, kaplama, hava ve saat kilitlidir. */
const locked = () => race.active && race.state !== 'done';
function refuse(what) { if (game.view === 'drive') hud.message(`${what} yarışta kilitli`, '', '', 1.4); return true; }
/** Bir sonraki sıradakiyle fark, kontrol noktası bildiriminde. */
function gapText() { const l = race.order(), k = l.indexOf(race.me), A = l[k - 1], B = l[k + 1]; return A ? `${k + 1}. sıradasın, ${A.name} ${race.gap(A, race.me).toFixed(1).replace('.', ',')} sn önde` : B ? `Lidersin, ${B.name} ${race.gap(race.me, B).toFixed(1).replace('.', ',')} sn arkada` : ''; }
function keepLap() { const r = store.races[race.route], b = race.me.best; if (b < Infinity && (!r.lap || b < r.lap)) { r.lap = b; save(); } }
/** Yarışı kurar: araçlar ızgaraya, işaretler yola konur; ayarlar menüden gelir. */
function startRace() {
  car.ready();
  if (foot.leave()) seated(); raceHud.show(true); raceHud.results(false); const shape = routeShape(settings.route); hud.radar.race = { path: shape.path, gates: shape.gates, next: 0, rivals: [] }; race.start(settings); rig.rivals = race.rivals; raceKit.set(race.T); raceKit.next(0);
  atlas.setTarget(null); hud.radar.target = null; beacon.at(null); atlas.route(race.route); game.podium = game.wrong = game.away = 0; lap.arm(car.q.s); highlightGate(); rig.set(rig.mode); hud.message(`${race.T.name}: ${race.T.title}`, `${race.racers} yarışçı, ${race.laps} tur, ${levelText(race.level)}${race.mix ? ', karma' : ''}`, '', 2.6); input.clear();
}
/** Yarışı kaldırır; oyuncu bulunduğu yerde serbest sürüşe geçer. */
function endRace() { if (!race.active) return; race.stop(); rig.rivals = []; raceKit.clear(); raceHud.show(false); rivalView.hide(); hud.radar.race = null; audio.rival = null; atlas.route(null); game.podium = 0; game.road = car.q.road; game.away = 0; lap.arm(track.query(car.x, car.z, -1, {}).s); hud.paintProgress(); highlightGate(); if (game.view === 'drive') { rig.set(rig.mode); rig.snap(); document.activeElement?.blur(); } input.clear(); }
/** Rakiplerin sesi: en yakın olanın motoru. */
function nearestRival() { let b = null, d = 80; for (const r of race.rivals) { const l = hypot(r.x - camera.position.x, r.z - camera.position.z); if (l < d) { d = l; b = r; } } if (!b) return null; const x = b.x - camera.position.x, z = b.z - camera.position.z, c = cos(rig.heading), s = sin(rig.heading), ux = x / Math.max(d, 1), uz = z / Math.max(d, 1); return { d, id: b.spec.id || 'f40', voice: b.spec.voice, rpm: b.rpm, thr: b.thr, pan: clamp((x * c - z * s) / Math.max(d, 1), -1, 1) * .7, closing: (car.vx - b.tx * b.v) * ux + (car.vz - b.tz * b.v) * uz }; }

/* --- Ayarlar: tek yerden uygulanır, saklanır ve arayüze yansıtılır --- */
function apply(change = {}) {
  Object.assign(settings, change);
  if (car.spec !== CARS[settings.car]) fitCar(CARS[settings.car]);
  car.setMode(settings.mode); lap.setMode(recordKey(settings.car, settings.mode)); car.setRideHeight(settings.ride / 1000); carView.setPaint(settings[paintKey(settings.car)], settings.car); audio.setMuted(settings.muted); hud.radar.full = settings.fullMap;
  hud.setLabels({ mode: MODES[settings.mode].name, camera: CAMERAS[rig.mode], muted: settings.muted }); menu.sync(settings, lap.record, lap.ideal); menu.quality(settings.quality, levelId()); syncPlay(); panel.sync(settings); if (Object.keys(change).length) save();
}
const syncPlay = () => menu.setup(settings, store.races[settings.route].lap);
/** Seçilen aracı bütün modüllere bildirir: fizik gövdesi, model, ışık yerleri, devir saati, harita işareti, kamera. Kapı ve kutu ölçülerini yaya ve yağmur car.spec'ten okur. */
function fitCar(spec) { car.setCar(spec); car.ground(); car.savePrev(); carView.setCar(spec.id); carLights.setCar(carView.active); hud.setCar(spec); setCarIcon(spec); skids.cut(); rig.set(rig.mode, game.view === 'drive' && foot.on ? 'foot' : game.view); }
/** Garajdan araç seçimi; yüklenmiş model varsa yerini seçilen araca bırakır. */
function setCar(id) { if (loading || locked() && refuse('Araç')) return; if (model) { swapModel(null); model = null; menu.model({}); } apply({ car: id }); rig.focus(); }
/** Hava ve saat; dragging: sürgü sürüklenirken ışık hemen izler. */
function setSky(change, dragging = false) { if (locked() && refuse('Hava ve saat')) return; apply(change); if (dragging) weather.drag(settings.hour); else weather.set(settings.hour, settings.rain); if (game.view === 'drive' && !dragging) hud.message(settings.rain ? 'Yağmurlu' : 'Güneşli', hhmm(settings.hour), '', 1.4); }
/** Otomatik ya da elle vites. */
function setGearbox(manual) { if (manual === settings.manual) return; apply({ manual }); if (game.view === 'drive') hud.message(manual ? 'Vitesli sürüş' : 'Otomatik vites', manual ? 'E büyütür, Q küçültür' : '', '', 2.2); }
const NO_SHIFT = { rev: 'Devir çok yüksek', stop: 'Önce dur' };
function shift(d) { if (!settings.manual) { hud.message('Otomatik vites', 'B ile vitesli sürüşe geç', '', 1.6); return; } if (!car.manual) return; const why = car.shift(d); if (NO_SHIFT[why]) hud.message(NO_SHIFT[why], '', 'warn', .9); }
function ignition() { const on = car.toggleEngine() !== 'off'; audio.ignition(on); hud.message(on ? 'Motor çalışıyor' : 'Motor kapalı', on ? '' : 'K ile çalıştır', '', 1.4); }
function headlights() { const l = weather.nextLamp(); hud.message(l === 'auto' ? 'Farlar otomatik' : l === 'on' ? 'Farlar açık' : 'Farlar kapalı', l === 'auto' ? 'Hava kararınca yanar' : '', '', 1.4); }
function setMode(id) { if (id === settings.mode) return; const mid = lap.running; apply({ mode: id }); if (game.view === 'drive') hud.message(MODES[id].name, mid ? 'Bu tur kayda geçmez' : '', '', 1.4); }
const highlightGate = () => flagMats.forEach((m, i) => { m.emissiveIntensity = i === lap.next ? .55 : 0; });

/* --- Harita: M açar ve kapatır --- */
const beacon = createBeacon(), atlas = createMap(car, { walker: () => foot.on ? foot.me : null, race: () => ({ route: race.active ? race.route : settings.route, live: race.active, want: settings.play === 'race', locked: race.active || game.view !== 'drive', next: hud.radar.race?.next, rivals: race.rivals.map(r => ({ x: r.x, z: r.z, name: r.name, color: race.color(r) })) }), close: () => showMap(false), target: p => { hud.radar.target = p; beacon.at(p); if (!p) hud.message('Hedef kaldırıldı', '', '', 1.4); },
  teleport(road, s, lat = null, name = road.name) { showMap(false); place(road, s, lat ? Math.sign(lat) : 1, lat); if (foot.on) { foot.recall(); foot.lock(); } stopLap(); hud.message(name, `Rakım ${Math.round(car.y)} m`, '', 1.8); } });
function showMap(open, peek = false) { if (open === atlas.open || open && !peek && game.view !== 'drive') return; if (open) atlas.show(); else atlas.hide(); $('sky').hidden = open; input.clear(); if (open) foot.unlock(); else if (game.view === 'drive') { document.activeElement?.blur(); foot.lock(); } }
/** Aracı bir yola koyar; ekrandaki iz, sprey ve kamera yeni yere uyarlanır. */
function place(road, s, dir, lat = null) { car.reset(s, road, dir, lat); game.road = car.q.road; game.away = 0; lap.sync(track.query(car.x, car.z, -1, {}).s); skids.cut(); rainFx.clear(); rig.snap(); }
/** Ana yoldan ayrılınca ya da ışınlanınca süren tur sayılmaz; çizgiden yeniden başlar. */
function stopLap() { const was = lap.running; lap.arm(track.query(car.x, car.z, -1, {}).s); hud.paintProgress(); highlightGate(); return was; }

/** F: arabadan iner, yanındaysa geri biner (yayayken E de bindirir). */
function swap() { if (race.active) { hud.message('Yarışta arabadan inilmez', '', '', 1.4); return; } if (foot.on) { foot.in(); return; } if (!foot.out()) return; const was = stopLap(); $('hud').classList.add('foot'); weather.hold = true; game.wrong = 0; hud.radar.full = false; hud.message('Yaya', was ? 'Tur durdu, çizgiden yeniden başlar' : '', '', 1.8); }
function seated() { $('hud').classList.remove('foot'); weather.hold = false; hud.radar.full = settings.fullMap; input.clear(); }

/* --- Menü akışı: ana menüde (menu) araç showroom'da durur, seçilen bölge ya da parkur arkada gösterilir; serbest sürüşte duraklatınca (garage) araç olduğu yerde kalır --- */
let shown = SPOTS[0].id, cutting = 0;
/** Sahneyi kısa bir kararmayla değiştirir. */
function cut(fn) { const n = ++cutting, v = $('veil'); if (reducedMotion) { fn(); return; } v.classList.add('on'); setTimeout(() => { if (n !== cutting) return; fn(); setTimeout(() => { if (n === cutting) v.classList.remove('on'); }, 90); }, 170); }
/** Ana menüde arka planı adıma uydurur. */
function stage(step = menu.step) {
  rig.frame = step; if (game.view !== 'menu') return; const on = step === 'setup', id = !on ? SPOTS[0].id : settings.play === 'race' ? 'yol-' + settings.route : settings.spot; if (id === shown) return; shown = id;
  cut(() => { if (game.view !== 'menu') return; if (id.startsWith('yol-')) { const T = getRoute(settings.route), q = net.query(T.px[0], T.pz[0], T.hint[0], {}, T.py[0]); place(q.road, q.s, cos(T.yaw[0] - q.road.yaw[q.i]) > 0 ? 1 : -1); } else { const p = spotOf(id); place(p.road, p.s, 1); } }); }
/** Menüden sürüş ekranına geçer. */
function enter() { cutting++; $('veil').classList.remove('on'); game.view = 'drive'; smoke.visible = true; camera.fov = 46; rig.set(rig.mode, foot.on ? 'foot' : 'drive'); menu.show(false); panel.place(true); $('hud').classList.add('on'); audio.start(); input.clear(); foot.lock(); }
/** Son adımdaki büyük düğme: seçilen yerde serbest sürüş ya da yeni yarış. */
function launch() {
  if ($('go').disabled || game.view === 'drive') return; endRace(); if (foot.leave()) seated(); car.ready(); enter(); if (settings.play === 'race') { startRace(); return; }
  const p = spotOf(settings.spot); place(p.road, p.s, 1); lap.arm(track.query(car.x, car.z, -1, {}).s); hud.paintProgress(); highlightGate(); hud.message(p.name, 'W ya da ↑ ile kalk', '', 3); }
/** Menüdeki düğme: yükleme ekranı kapanınca launch çalışır; geri sayım ve sesler ekran açılırken başlar. */
function depart() {
  if (splash.busy || $('go').disabled || game.view === 'drive') return; const race = settings.play === 'race';
  splash.run(race ? ['PARKUR HAZIRLANIYOR...', 'YAPAY ZEKA HAZIRLANIYOR...', 'ARAÇLAR ISINIYOR...'] : ['HARİTA YÜKLENİYOR...', 'IŞIKLAR AYARLANIYOR...', 'ARAÇLAR ISINIYOR...'], () => { game.hold = audio.held = true; launch(); }, () => { game.hold = audio.held = false; input.clear(); });
}
/** Duraklatılan sürüşe ya da yarışa kaldığı yerden döner. */
function resume() { if (game.view === 'garage') enter(); }
/** Yarışı bırakıp ana menünün ilk adımına döner. */
function toMenu() { if (race.state === 'done') music.restart(); endRace(); if (foot.leave()) seated(); game.view = 'menu'; shown = ''; open('car'); }
function open(step, paused = false) { smoke.visible = false; car.rough = car.hit = 0; rig.orbit = 0; rig.set(rig.mode, 'garage'); panel.place(false); $('hud').classList.remove('on'); apply(); menu.show(true, { step, paused }); input.clear(); }                      // donmuş duman aracı kapatmasın
/** G ya da Esc. Yarışta yalnızca duraklatma ekranı açılır; bitmiş yarışta sonuçlar, sonra ana menü. */
function garage() {
  if (race.active && !locked()) { if (raceHud.open) toMenu(); else { game.podium = 0; rig.set(rig.mode, 'garage'); raceHud.results(true); } return; }
  foot.unlock(); game.view = 'garage'; if (race.active) menu.pauseNote(`${race.T.name} parkur, tur ${race.lap}/${race.laps}, ${race.place}. sıradasın.`); open(race.active ? 'pause' : 'car', true); }

/* --- Kullanıcının GLB dosyası: yerleşik aracın yerine görünür, fiziği seçili araçtan gelir --- */
let model = null, loading = false;                                                                  // { name, buffer, flip }
function swapModel(m) { const old = carView.setModel(m); if (old) disposeModel(old.group); }
async function showModel(flip, next = model) {
  if (loading) return; loading = true; menu.model({ name: next.name, busy: true, custom: !!model });
  try {
    const m = await parseGlb(next.buffer, flip), f = x => x.toFixed(2).replace('.', ','); swapModel(m); model = { ...next, flip };
    menu.model({ name: next.name, custom: true, note: `${f(m.size.z)} × ${f(m.size.x)} × ${f(m.size.y)} m, ${Math.round(m.triangles).toLocaleString('tr')} üçgen. ${m.wheels ? 'Tekerlekler döner.' : 'Tekerlek parçaları ayrı bulunamadı, sabit kalır.'}` });
    if (game.view === 'drive') hud.message('Model yüklendi', next.name, '', 2);
  } catch (e) { menu.model({ name: model?.name, note: e.message, error: true, custom: !!model }); if (game.view === 'drive') hud.message('Model yüklenemedi', e.message, 'warn', 3); }
  loading = false;
}
async function openModel(file) {
  if (loading || locked() && refuse('Araç')) return; if (!/\.glb$/i.test(file.name)) { menu.model({ name: model?.name, custom: !!model, error: true, note: 'Yalnızca .glb dosyası yüklenebilir.' }); if (game.view === 'drive') hud.message('Yalnızca .glb yüklenebilir', '', 'warn', 2.5); return; }
  showModel(false, { name: file.name, buffer: await file.arrayBuffer() });
}

const menu = createMenu({ car: setCar, mode: setMode, gearbox: setGearbox, paint: change => { const key = paintKey(settings.car); apply({ [key]: changeLook(settings[key], settings.car, change) }); }, ride: mm => apply({ ride: mm }), muted: m => apply({ muted: m }), music: m => apply({ music: m }), quality: q => { apply({ quality: q, auto: '' }); setQuality(); }, go: depart, resume, restart: () => { enter(); startRace(); }, quit: toMenu, step: stage, play: play => apply({ play }), setup: o => { apply(o); if ('spot' in o || 'route' in o) stage(); }, map: () => showMap(true, true), file: openModel, flip: () => showModel(!model.flip), stock: () => { swapModel(null); model = null; menu.model({}); } });
const panel = createSkyPanel({ rain: rain => setSky({ rain }), hour: (hour, dragging) => setSky({ hour }, dragging) }, () => game.view === 'drive');
const toggleMute = () => apply({ muted: !settings.muted });
$('mute').addEventListener('click', e => { toggleMute(); e.currentTarget.blur(); });

const COMMANDS = {
  KeyR() { if (race.active) { race.recover(); return; } const T = car.q.road, facing = -sin(car.yaw) * car.q.tx - cos(car.yaw) * car.q.tz; place(T, car.q.s, T === track || facing > 0 ? 1 : -1); },                       // tali yolda gidilen yön korunur
  KeyC() { rig.set((rig.mode + 1) % CAMERAS.length); rig.snap(); apply(); },
  KeyL: headlights, KeyK: ignition, KeyB() { setGearbox(!settings.manual); }, KeyE() { shift(1); }, KeyQ() { shift(-1); },
  KeyP() { if (locked() && refuse('Kaplama')) return; const key = paintKey(settings.car), list = colorsOf(settings.car), k = list.indexOf(readLook(settings[key], settings.car).color); apply({ [key]: changeLook(settings[key], settings.car, { color: list[(k + 1) % list.length].id }) }); },
  KeyN() { apply({ fullMap: !settings.fullMap }); },
  KeyH() { setSky({ rain: !settings.rain }); },
  KeyT() { setSky({ hour: (PRESETS.find(p => p[1] > settings.hour + .01) || PRESETS[0])[1] }); },                                          // sıradaki hazır saat
  KeyM() { showMap(true); },
  KeyG: garage, Escape: garage,
  Digit1: () => setMode('comfort'), Digit2: () => setMode('sport'), Digit3: () => setMode('drift'),
};
/** Yaya modunda sürüşe ait komutlar (kamera, mod, kaplama) kapalıdır, far ve motor yalnızca arabanın yanında açılıp kapanır; park hâlindeki araba olduğu gibi kalır. */
const ON_FOOT = { KeyL() { if (foot.near) headlights(); }, KeyK() { if (foot.near) ignition(); }, KeyR() { foot.recall(); rainFx.clear(); }, KeyN() { hud.radar.full = !hud.radar.full; }, KeyH: COMMANDS.KeyH, KeyT: COMMANDS.KeyT, KeyM: COMMANDS.KeyM, KeyG: garage, Escape: garage };
COMMANDS.KeyF = ON_FOOT.KeyF = ON_FOOT.KeyE = swap;
dragToLook(rig, $('view'), () => game.view === 'drive' && !foot.on && !atlas.open && !raceHud.open);
const pad = createGamepad({ settings,
  context: () => splash.busy ? 'splash' : menu.prefsOpen ? 'prefs' : atlas.open ? 'map' : raceHud.open ? 'result' : game.view === 'drive' ? foot.on ? 'foot' : 'drive' : 'menu',
  press: code => input.press(code), skip: () => splash.skip(), advance: () => menu.advance(), mode: () => { const ids = Object.keys(MODES); setMode(ids[(ids.indexOf(settings.mode) + 1) % ids.length]); },
  sway(x, y, held, dt = 0) { if (foot.on) { foot.lookBy(x * dt * 1300, y * dt * 900); return; } rig.held = held; rig.idle = 0; rig.toTurn = -x * (rig.mode ? 1.7 : 2.9); rig.toTilt = y * (y > 0 ? .8 : .16); },            // çubuk ne kadar itilirse o kadar döner
  pan: (x, y, z) => atlas.pan(x, y, z), pickMap: () => atlas.pickCenter(),
  first() { unlock(); music.poke(); }, lost() { if (game.view === 'drive' && !raceHud.open && !atlas.open) garage(); }, changed: () => syncPad() });
/** Ayarlar penceresindeki kol bölümü. */
function syncPad() {
  $('padName').textContent = pad.connected ? pad.name : 'Bağlı değil'; $('padMap').disabled = !pad.connected; $('padReset').hidden = !pad.custom; $('padHint').textContent = !pad.connected ? 'Kolu tak ve bir tuşuna bas.' : pad.custom ? 'Kendi tuş atamaların kullanılıyor.' : pad.wheel ? 'Direksiyon seti: pedallar ters ya da eksikse tuşları ata.' : 'Tuşlar yanlışsa buradan ata.';
  const L = pad.label; $('atlasPad').textContent = `${pad.wheel ? 'Yön tuşları' : 'Sol çubuk'} kaydırır, ${L('rt')} / ${L('lt')} yakınlaştırır, ${L('a')} seçer, ${L('b')} kapatır.`; $('padKeys').innerHTML = !pad.connected ? '' : [[`${L('rt')} / ${L('lt')}`, 'Gaz / fren, geri'], [pad.wheel ? 'Direksiyon' : 'Sol çubuk', 'Yön'], [L('a'), 'El freni'], [`${L('rb')} / ${L('lb')}`, 'Vites büyüt / küçült'], [L('x'), 'Motor'], [L('b'), 'Yola dön'], [L('y'), 'Kamera'], ['Sağ çubuk', 'Çevrene bak'], ['Yön ↑ / ↓', 'Far / vites türü'], ['Yön ← / →', 'Radar / sürüş modu'], [L('r3'), 'İn, bin'], [`${L('back')} / ${L('start')}`, 'Harita / duraklat']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); }
$('rumble').addEventListener('change', e => apply({ rumble: e.target.checked })); $('padSens').addEventListener('input', e => apply({ padSens: +e.target.value })); $('rumble').checked = settings.rumble; $('padSens').value = settings.padSens; syncPad();
for (const k of ['message', 'prompt']) { const say = hud[k]; hud[k] = function (a, b, ...r) { return say.call(this, pad.text(a), k === 'prompt' ? b : pad.text(b), ...r); }; }                        // ipuçları elde ne varsa ona göre yazılır
const input = createInput(code => {
  if (splash.busy || menu.prefsOpen) return;                                    // pencere kendi tuşlarını yönetir
  if (code === 'KeyV') return toggleMute();
  if (atlas.open) { if (code === 'Enter') return; if (code === 'KeyM' || !atlas.key(code) && code === 'Escape') showMap(false); return; }
  if (game.view === 'drive') return (foot.on ? ON_FOOT : COMMANDS)[code]?.();
  if ($('go').disabled) return; const at = document.activeElement;
  if (code === 'Enter') { if (!at?.closest('button, a')) menu.advance(); } else if (code === 'Escape') menu.back(); else if (code === 'KeyG') resume();
  else if (/^Digit[123]$/.test(code) && menu.step === 'car') COMMANDS[code]();
}, () => game.view === 'drive', pad);
function unlock() { audio.start(); for (const id of [...Object.keys(CLIPS), ...Object.keys(CARS)]) fetchSound(id, audio.ctx); }
for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock, { once: true, capture: true });          // ses motoru menüdeki ilk dokunuşta sessizce kurulur, sürüş başlarken değil
document.addEventListener('visibilitychange', () => { audio.suspend(document.hidden); music.suspend(document.hidden); input.clear(); });

/** Gölgelendiricileri sürücüye topluca verip bitmelerini bekler: ilk çizimde tek tek derlenmelerinden hızlıdır, sayfayı da dondurmaz. */
async function compileAll(target) { renderer.setRenderTarget(target); const ready = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await ready; }
/** Parkurları ekran kartı derlerken, işlemci boştayken hesaplar ve menü adımlarını bir kez çizdirir: yarış seçilince ya da adım değişince donma olmaz. */
async function planRoutes() { for (const r of ROUTES) { await new Promise(f => setTimeout(f, 0)); getRoute(r.id); } menu.prime(true); await new Promise(f => setTimeout(f, 300)); }
/** Bütün dünyayı küçük bir hedefe bir kez çizer: gölgelendirici, doku ve ağlar yükleme ekranında hazırlanır, sürüşte takılma olmaz. */
async function warmUp() {
  const target = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType }), undo = [], put = (o, k, v) => { if (o[k] !== v) { const old = o[k]; undo.push(() => { o[k] = old; }); o[k] = v; } }, draw = () => { renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); };
  await compileAll(target); reflections.capture(); road.wet = 1; await compileAll(target);                   // ikincisi: yansıması bağlanan araç ve ıslak yol
  scene.traverse(o => { put(o, 'visible', true); put(o, 'frustumCulled', false); if (o.isInstancedMesh && o.count > 1) put(o, 'count', 1); });                   // gizli olanlar da (yağmur, sprey, uzak ağaçlar) çizilir; her öbekten bir örnek yeter
  draw(); post.prime(); road.wet = 0; draw(); renderer.readRenderTargetPixels(target, 0, 0, 1, 1, new Uint16Array(4));                   // okuma, ekran kartının bütün derlemeleri bitirmesini bekler
  undo.reverse().forEach(f => f()); road.wet = weather.wet; target.dispose();
}

/** Serbest gezinti: hangi yolda olunduğunu izler, tali yola girince turu durdurur, hedefe varışı bildirir. */
function roam(dt) {
  const T = car.q.road, who = foot.on ? foot.me : car; if (foot.on) game.away = 0; else if (T !== track) { game.away += dt; if (game.away > .8 && game.road !== T) { game.road = T; const was = stopLap(); hud.message(T.name, was ? 'Tur durdu, çizgiden yeniden başlar' : T.note, '', 2.4); } }
  else { if (game.away) lap.sync(car.q.s); game.away = 0; if (game.road !== track && Math.abs(car.q.lat) < 6) { game.road = track; hud.message(track.name, '', '', 1.6); } }
  const p = atlas.target; if (p && hypot(p.x - who.x, p.z - who.z) < 16) { atlas.setTarget(null); hud.radar.target = null; beacon.at(null); hud.message('Hedefe vardın', p.name || p.road.name, 'record', 2.6); }
}

/** Motor sesleri oyun açıldıktan sonra, seçili arabadan başlayarak sırayla iner; oyuncu beklemez. */
async function loadSounds() { for (const id of [settings.car, ...Object.keys(CLIPS), ...Object.keys(CARS).filter(c => c !== settings.car)]) await fetchSound(id, audio.ctx); }

/** Dinleyicinin çevresindeki orman (0–1): yakındaki ağaçlar tam, 90 m ötedekiler az sayılır. */
function woodsNear(x, z) { let s = 0; for (const [r, k] of [[0, 1], [30, 1], [60, .7], [90, .4]]) for (let i = 0; i < (r ? 6 : 1); i++) s = Math.max(s, k * gridAt(woods, x + cos(i * 1.047 + r) * r, z + sin(i * 1.047 + r) * r)); return smooth(.18, .7, s); }

/** Kuşların yaşam alanı payları: orman, bozkır, kıyı (denize 180 m'den yakın) ve kasaba (bina arası yollar). */
function habitat(x, z, forest) { const coast = smooth(180, 60, coastZ(x) - z), town = car.q.road.style === 'city' ? 1 : 0, open = 1 - forest; return { forest, coast, town: town * open, steppe: open * (1 - town) * (1 - coast * .6) }; }

/* --- Ana döngü --- */
const floorAt = (x, z) => getGroundHeight(x, z);
const STEP = 1 / 240, MAX_FRAME = .1, focus = new THREE.Vector3();            // sabit adım; takılmada en fazla 0,1 s telafi edilir
let last = performance.now(), acc = 0, clock = 0, tick = 0, still = 0;
/** Yakında hızla hareket eden bir şey yoksa gölge haritası iki karede bir çizilir; hareket varken gölge arabanın gerisinde kalıp titrerdi. */
function calmScene() { if (foot.on || car.speed > 1.5) return false; if (race.active) for (const r of race.rivals) if (r.v > 1.5 && hypot(r.x - car.x, r.z - car.z) < 110) return false; return true; }
function frame(now) {
  requestAnimationFrame(frame); const began = performance.now(); if (logger.on) logger.begin();
  const raw = (now - last) / 1000, dt = clamp(raw, 0, MAX_FRAME), playing = game.view === 'drive', paused = game.view === 'garage'; last = now; clock += dt; uTime.value = clock; pad.update(dt, car);

  game.flow = atlas.open ? Math.max(0, game.flow - dt * 4) : Math.min(1, game.flow + dt * 4); const mapped = game.flow === 0;
  if (!paused && !mapped && !game.hold) {
    const inp = game.view === 'menu' ? PARKED : playing && race.active ? race.input() || input.read() : playing && foot.on ? PARKED : playing && !game.auto ? input.read() : autopilot(car, car.q.road); acc += dt * game.flow; car.wet = weather.wet; car.manual = settings.manual && !game.auto && !(race.active && race.state === 'done');   // otomatik sürücü vitesi kendi değiştirir
    while (acc >= STEP) {
      car.savePrev(); car.step(STEP, inp); acc -= STEP;
      if (playing && !race.active && car.q.road === track) { const ev = lap.update(STEP, car.q.s); if (ev) { hud.lapEvent(ev); highlightGate(); } }
    }
    if (!Number.isFinite(car.x + car.z + car.yaw + car.vx + car.yawRate)) place(track, lap.prevS || START_S, 1);   // emniyet
    skids.update(car); smoke.update(car, dt); harbor.cones.update(car, dt * game.flow, floorAt); car.hit = damp(car.hit, 0, 7, dt); car.thump = damp(car.thump, 0, 26, dt); audio.near = smooth(70, 6, riverAt(foot.on ? foot.me.x : car.x, foot.on ? foot.me.z : car.z).d);
    if (playing) { if (foot.update(dt * game.flow)) seated(); if (race.active) race.update(dt * game.flow, weather.wet); else roam(dt); }
    if (game.podium > 0 && (game.podium -= dt) <= 0) { rig.orbit = 0; rig.set(rig.mode, 'garage'); raceHud.results(true); }
  }
  carView.sync(car, acc / STEP, dt, clock); const walking = playing && foot.on; if (walking) foot.view(dt, clock); else { if (playing) rig.frame = 'result'; rig.update(dt, clock, raceHud.open ? 'garage' : game.view); } rainFx.hint = walking ? hintAt(foot.me) : null; camera.updateMatrixWorld(); weather.update(car, camera, dt, !paused && !mapped, !carView.inside.visible); if (race.active) { rivalView.update(race.rivals, dt, Math.max(weather.sky.dark, weather.sky.gold * .5), weather.wet); raceKit.guide(race.me.i, car.speed, race.profile(), race.state !== 'done', weather.sky.dark); audio.rival = nearestRival(); } audio.update(car, !playing || atlas.open, walking ? foot.ear : null); music.update(game.view === 'menu' && settings.music && !settings.muted && !splash.leaving); beacon.update(clock, camera);

  const p = walking ? foot.me : carView.root.position, ahead = playing ? 38 : 0, look = walking ? foot.me.yaw : rig.heading; placeSun(focus.set(p.x - sin(look) * ahead, p.y, p.z - cos(look) * ahead)); sky.position.copy(camera.position);
  if (playing) {
    game.wrong = !race.active && !walking && car.q.road === track && !mapped && car.vx * car.q.tx + car.vz * car.q.tz < -4 && car.gear > 0 ? game.wrong + dt : 0; if (game.wrong > 1) hud.message('Ters yön', '', 'warn', .4);
    hud.update(game.hold ? 0 : dt, walking ? foot.me : null); { const off = !walking && car.engine === 'off' ? 'Motoru Çalıştır [K]' : '', more = race.active ? '' : foot.prompt(); hud.prompt(atlas.open ? '' : [off, more].filter(Boolean).join(', ')); } if (race.active) { hud.radar.race.rivals = race.rivals.map(r => ({ x: r.x, z: r.z, color: race.color(r) })); raceHud.update(dt); }
  }
  if (tick % 15 === 0) { const w = walking ? foot.me : car; audio.woods = woodsNear(w.x, w.z); audio.place = habitat(w.x, w.z, audio.woods); audio.day = 1 - smooth(.35, .8, weather.sky.dark); }
  if (tick++ % 6 === 0) cullDistant(camera.position);
  still = calmScene() ? still + 1 : 0; renderer.shadowMap.autoUpdate = still < 3 || tick % 2 === 0; reflections.update(); post.render(dt, reducedMotion || !playing || walking ? 0 : smooth(28, 85, car.speed) * .06);
  pace.tick(performance.now() - began); const fps = post.measure(raw, f => playing && !game.hold && clock > 4 ? pace.judge(f) : ''); if (fps) { game.fps = fps; hud.setFps(fps); } if (logger.on) logger.end(now, raw, began);
}
await progress('YAPAY ZEKA HAZIRLANIYOR...', .8, .97, 5000); camera.fov = 45; carView.sync(car, 1, 0, 0); await Promise.all([warmUp(), planRoutes()]); menu.prime(false); await atlas.prime(); rig.set(0, 'menu'); fitCar(CARS[settings.car]); apply(); panel.place(false); menu.ready(); splash.finish(); loadSounds(); syncPlay(); highlightGate();
window.__game = { pace, post, env, view, reflections, setQuality, LEVELS, car, game, lap, track, checkpoints, camera, renderer, scene, carView, settings, store, rig, Car, CARS, setCar, MODES, autopilot, GameAudio, LapTimer, audio, weather, net, roads, crossings, viewpoints, river, stats, atlas, showMap, race, raceKit, rivalView, startRace, endRace, menu, launch, depart, splash, music, logger, pad, input, hud, raceHud, toMenu, foot, swap, getGroundHeight };   // konsoldan inceleme ve test için
logger.init(window.__game); logger.onChange = on => { $('rec').textContent = on ? 'Kaydı bitir' : 'Kaydı başlat'; }; $('rec').addEventListener('click', () => { logger.toggle(); $('prefsClose').click(); });
requestAnimationFrame(frame);
