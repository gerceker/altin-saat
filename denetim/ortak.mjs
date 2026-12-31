import { spawn } from 'child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';
/* puppeteer-core OneDrive disinda durur: %LOCALAPPDATA%/altin-saat-denetim (npm install --prefix ... puppeteer-core) */
const puppeteer = createRequire(join(process.env.LOCALAPPDATA, 'altin-saat-denetim', 'paket.json'))('puppeteer-core');
export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function ac({ vsync = false, w = 1920, h = 950, sure = 112, init = null } = {}) {
  const root = fileURLToPath(new URL('..', import.meta.url)), srv = spawn('node', [root + '/serve.mjs', String(5600 + Math.floor(Math.random() * 300)), '--no-open']);
  const U = await new Promise(r => srv.stdout.on('data', d => { const m = String(d).match(/http:\S+/); if (m) r(m[0]); })); let b; const son = async k => { try { await b?.close(); } catch {} srv.kill(); process.exit(k); };
  setTimeout(() => { console.log('SÜRE DOLDU'); b?.process().kill(); srv.kill(); process.exit(1); }, sure * 1000);
  b = await puppeteer.launch({ protocolTimeout: 900000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', ...(vsync ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])], defaultViewport: { width: w, height: h } });
  const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.stack.slice(0, 300)));
  if (init) await p.evaluateOnNewDocument(init);
  await p.evaluateOnNewDocument(() => { const R = window.requestAnimationFrame.bind(window), F = window.__F = { on: false, rows: [], gpuOk: null }; let gl, ext; const pend = [];
    window.requestAnimationFrame = f => R(t => { if (!F.on || !window.__game) return f(t);
      if (f.name !== 'frame') return f(t);
      if (!gl) { gl = __game.renderer.getContext(); ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); F.gpuOk = !!ext; }
      const row = { t, cpu: 0, gpu: null, tag: F.tag }; let q; if (ext && !__game.logger?.on) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
      const a = performance.now(); f(t); row.cpu = performance.now() - a; if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push([q, row]); }
      row.mem = performance.memory?.usedJSHeapSize / 1e6; row.scale = __game.post.scale; row.call = __game.renderer.info.render.calls; F.rows.push(row);
      while (pend.length && gl.getQueryParameter(pend[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [Q, r] = pend.shift(); r.gpu = gl.getQueryParameter(Q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(Q); } }); });
  let hazir = false; p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) { console.log('konsol', m.text().slice(0, 400)); if (!hazir && /^\w*Error/.test(m.text())) son(1); } });
  await p.goto(U); await p.waitForFunction('window.__game && !document.getElementById("go").disabled && !window.__game.splash?.busy', { timeout: 75000 }).catch(async e => { console.log('TAKILDI', JSON.stringify(await Promise.race([p.evaluate(() => ({ yazi: document.getElementById('loadText')?.textContent, game: !!window.__game, go: document.getElementById('go')?.disabled, gor: document.visibilityState, sn: performance.now() / 1000 | 0 })), wait(5000).then(() => 'yanıt yok')]))); const h = await p.evaluate(() => new Promise(r => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; f(); setTimeout(() => r(n), 1000); })); console.log('bir saniyede kare', h); await wait(3000); console.log('sonra', await p.evaluate(() => [!!window.__game, document.getElementById('go').disabled])); throw e; }); hazir = true; return { p, son };
}
