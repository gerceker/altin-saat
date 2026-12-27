/* Performans kaydı (F8 ya da Ayarlar). Açıkken her karenin süresini ve neye harcandığını yazar; F9 "burada kastı" işareti koyar. Kapalıyken hiçbir maliyeti yoktur.
   Yerel sunucuda kayit/ klasörüne parça parça kaydedilir, sekme kapansa da kaybolmaz; sitede bitince tek dosya olarak iner. */
const COLS = ['t', 'dt', 'cpu', 'gpu', 'shadow', 'draw', 'mirror', 'physics', 'weather', 'race', 'audio', 'hud', 'car', 'calls', 'shadowCalls', 'mirrorCalls', 'ktris', 'programs', 'textures', 'geometries', 'x', 'z', 'speed', 'scale', 'ease', 'state'], N = COLS.length, ROWS = 512;
const C = Object.fromEntries(COLS.map((c, i) => [c, i])), local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), round = x => Math.round(x * 100) / 100;

let G = null, id = '', t0 = 0, rows = null, n = 0, total = 0, sent = 0, chunks = [], events = [], pending = [], undo = [], cur = new Float32Array(N), nest = 0, gl = null, ext = null, query = null, queries = [], free = [], watch = null, timer = 0, badge = null, seen = {}, chain = Promise.resolve(), gcSeen = null, jobs = [], hitches = 0, marks = 0;
const event = (kind, data = {}) => { const e = { t: Math.round(performance.now() - t0), kind, ...data }; events.push(e); pending.push(e); };

/** Bir yöntemin süresini sütununa ekler. İç içe çağrıda yalnızca en dıştaki yazılır (gölge ve ayna dışında). */
function time(o, key, col) { const f = o?.[key], own = o && Object.hasOwn(o, key); if (typeof f !== 'function') return; const i = C[col]; o[key] = function (...a) { const s = performance.now(); try { return f.apply(this, a); } finally { cur[i] += performance.now() - s; } }; undo.push(() => { if (own) o[key] = f; else delete o[key]; }); }
function hook() {
  const { renderer: r, reflections, post, car, weather, race, rivalView, audio, carView } = G, info = r.info.render, draw = r.render, sh = r.shadowMap, shadow = sh.render, mirror = reflections.update;
  sh.render = function (...a) { const s = performance.now(), c = info.calls; shadow.apply(this, a); cur[C.shadow] += performance.now() - s; cur[C.shadowCalls] += info.calls - c; };
  r.render = function (...a) { draw.apply(this, a); cur[nest ? C.mirrorCalls : C.calls] += info.calls; cur[C.ktris] += info.triangles / 1000; };
  reflections.update = function (...a) { nest++; const s = performance.now(); try { return mirror.apply(this, a); } finally { nest--; cur[C.mirror] += performance.now() - s; } };
  undo.push(() => { sh.render = shadow; r.render = draw; reflections.update = mirror; });
  time(post, 'render', 'draw'); time(car, 'step', 'physics'); time(weather, 'update', 'weather'); time(race, 'update', 'race'); time(rivalView, 'update', 'race'); time(audio, 'update', 'audio'); time(G.hud, 'update', 'hud'); time(G.raceHud, 'update', 'hud'); time(carView, 'sync', 'car');
}

/* Ekran kartının süresi birkaç kare sonra okunur; satırın numarası sorguyla birlikte tutulur */
function gpuBegin() { if (!ext || queries.length > 12) return; query = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, query); }
function gpuEnd(row) { if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push([query, row]); query = null; }
  while (queries.length && gl.getQueryParameter(queries[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, k] = queries.shift(); free.push(q); if (gl.getParameter(ext.GPU_DISJOINT_EXT)) continue; const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, at = k - (total - n); if (at >= 0) rows[at * N + C.gpu] = ms; else { const c = chunks.at(-1); if (c && at >= -ROWS) c[(ROWS + at) * N + C.gpu] = ms; } } }

/** Tarayıcının bildirdiği uzun işler: hangi dosyadaki hangi işlev, ne kadar; yerleşim ve çizim payı. */
function observe() {
  const add = (type, f) => { try { const o = new PerformanceObserver(l => l.getEntries().forEach(f)); o.observe({ type }); jobs.push(o); } catch { /* desteklenmiyor */ } };
  add('long-animation-frame', e => { if (e.duration > 40) event('long', { at: Math.round(e.startTime - t0), ms: Math.round(e.duration), block: Math.round(e.blockingDuration), render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0, scripts: e.scripts.filter(s => s.duration > 4).map(s => ({ ms: Math.round(s.duration), who: s.invoker, fn: s.sourceFunctionName, file: s.sourceURL.split('/').pop(), layout: Math.round(s.forcedStyleAndLayoutDuration) })) }); });
  add('resource', e => { if (e.transferSize > 2e5 || e.decodedBodySize > 2e5) event('net', { at: Math.round(e.startTime - t0), ms: Math.round(e.duration), file: e.name.split('/').pop().split('?')[0], kb: Math.round((e.decodedBodySize || e.transferSize) / 1024) }); });
}
/** Büyük bellek temizliğinin izi: kimsenin tutmadığı bir nesne toplanınca haber gelir. */
function gcTrap() { if (!window.FinalizationRegistry) return; gcSeen = new FinalizationRegistry(() => { if (!logger.on) return; event('gc'); gcSeen.register({}, 0); }); gcSeen.register({}, 0); }

/** Değiştikçe yazılan durum: yol, araba, hava, kalite … */
function status() {
  const { game, car, settings: s, race, weather, foot, atlas, post, pace, renderer: r } = G, now = { view: game.view, road: car.q.road.name, s: 0, car: s.car, mode: s.mode, camera: G.rig.mode, race: race.state, foot: !!foot.on, map: !!atlas.open, rain: s.rain, hour: Math.round(s.hour * 2) / 2, night: weather.sky.dark > .5, quality: s.quality, level: s.auto, scale: round(post.scale), ease: pace.level, shadow: G.renderer.shadowMap.enabled, programs: r.info.programs.length, size: `${r.domElement.width}x${r.domElement.height}`, muted: s.muted };
  const diff = {}; let any = false; for (const k in now) if (now[k] !== seen[k]) { diff[k] = now[k]; any = true; } if (any) { event('state', diff); seen = now; }
}

const post = (part, body) => fetch(`kayit/${id}.${part}`, { method: 'POST', body, keepalive: false }).then(r => { if (!r.ok) throw Error(r.status); });
function flush(last = false) {
  if (!local) { pending = []; return; } const lines = pending.map(e => JSON.stringify(e) + '\n').join(''); pending = [];
  if (last) { if (n) navigator.sendBeacon(`kayit/${id}.bin`, new Blob([rows.slice(0, n * N)])); if (lines) navigator.sendBeacon(`kayit/${id}.jsonl`, lines); return; }
  const out = chunks.slice(sent, Math.max(chunks.length - 1, sent)); sent += out.length;                       // son parçanın ekran kartı süreleri henüz gelmemiş olabilir
  chain = chain.then(async () => { for (const c of out) await post('bin', c); if (lines) await post('jsonl', lines); }).catch(() => { if (badge) badge.dataset.bad = '1'; });
}
const clock = () => { const s = Math.floor((performance.now() - t0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const paint = () => { badge.textContent = `Kayıt ${clock()}, ${hitches} takılma${marks ? `, ${marks} işaret` : ''}${badge.dataset.bad ? ' (dosyaya yazılamıyor)' : ''}`; };

export const logger = {
  on: false, COLS, onChange: null,
  init(game) { G = game; },
  begin() { cur.fill(0); gpuBegin(); },
  /** Karenin sonunda. now: karenin zamanı, began: işin başladığı an */
  end(now, dt, began) {
    const { renderer: r, car, foot, race, game, post, pace } = G, m = r.info, me = foot.on ? foot.me : car, row = total; gpuEnd(row);
    cur[C.t] = now - t0; cur[C.dt] = dt * 1000; cur[C.draw] -= cur[C.shadow]; cur[C.programs] = m.programs.length; cur[C.textures] = m.memory.textures; cur[C.geometries] = m.memory.geometries; cur[C.x] = me.x; cur[C.z] = me.z; cur[C.speed] = foot.on ? 0 : car.speed * 3.6; cur[C.scale] = post.scale; cur[C.ease] = pace.level; cur[C.state] = (game.view === 'drive' ? 1 : 0) + (race.active ? 2 : 0) + (foot.on ? 4 : 0) + (game.hold ? 8 : 0) + (document.hidden ? 16 : 0);
    if (dt > .034 && game.view === 'drive' && !document.hidden) hitches++; cur[C.cpu] = performance.now() - began; rows.set(cur, n * N); n++; total++;
    if (n === ROWS) { chunks.push(rows); rows = new Float32Array(ROWS * N); n = 0; flush(); } if (total % 30 === 0) status();
  },
  mark() { if (!this.on) return; marks++; event('mark', { x: Math.round(G.car.x), z: Math.round(G.car.z), road: G.car.q.road.name, fps: Math.round(G.game.fps || 0) }); paint(); },
  start() {
    if (this.on || !G) return; id = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-'); t0 = performance.now(); rows = new Float32Array(ROWS * N); n = total = sent = hitches = marks = 0; chunks = []; events = []; pending = []; seen = {}; chain = Promise.resolve();
    gl = G.renderer.getContext(); ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); hook(); observe(); gcTrap();
    event('start', { cols: COLS, date: new Date().toISOString(), gpu: G.settings.gpu, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, dpr: devicePixelRatio, win: [innerWidth, innerHeight], screen: [screen.width, screen.height], ua: navigator.userAgent, timer: !!ext, origin: location.host });
    badge = document.createElement('div'); badge.id = 'recBadge'; document.body.append(badge); paint(); timer = setInterval(paint, 1000); watch = e => { if (e.code === 'F9') { e.preventDefault(); if (!e.repeat) this.mark(); } else if (!e.repeat) event('key', { code: e.code }); }; addEventListener('keydown', watch, true); this.on = true; this.onChange?.(true);
  },
  async stop() {
    if (!this.on) return; this.on = false; event('end', { frames: total }); undo.reverse().forEach(f => f()); undo = []; jobs.forEach(o => o.disconnect()); jobs = []; clearInterval(timer); removeEventListener('keydown', watch, true); for (const [q] of queries) gl.deleteQuery(q); queries = []; const tail = rows.slice(0, n * N);
    if (local) { const rest = chunks.slice(sent); sent = chunks.length; const lines = pending.map(e => JSON.stringify(e) + '\n').join(''); pending = []; chain = chain.then(async () => { for (const c of [...rest, tail]) if (c.length) await post('bin', c); await post('jsonl', lines); }).catch(() => { badge.dataset.bad = '1'; }); await chain; }
    if (!local || badge.dataset.bad) { const all = new Blob([JSON.stringify(events), '\n', ...chunks, tail]), a = document.createElement('a'); a.href = URL.createObjectURL(all); a.download = `altin-saat-${id}.kayit`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    const b = badge; b.textContent = local && !b.dataset.bad ? `Kayıt bitti: kayit/${id}` : 'Kayıt bitti, dosya indirildi'; setTimeout(() => b.remove(), 6000); this.onChange?.(false);
  },
  toggle() { if (this.on) this.stop(); else this.start(); },
};
addEventListener('keydown', e => { if (e.code === 'F8' && !e.repeat) { e.preventDefault(); logger.toggle(); } });
addEventListener('pagehide', () => { if (logger.on) { event('end', { frames: total, closed: true }); if (chunks.length > sent) for (const c of chunks.slice(sent)) navigator.sendBeacon(`kayit/${id}.bin`, new Blob([c])); flush(true); } });
