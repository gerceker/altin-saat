/* Bağımlılıksız yerel sunucu: node serve.mjs [port] [--no-open]. Yalnızca bu bilgisayardan erişilir. */
import http from 'node:http';
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
let port = +process.argv[2] || 5173;

/* Performans kaydı: oyun kare verisini parça parça yollar, kayit/ klasörüne eklenir. Yanına saniyede bir bilgisayarın genel işlemci yükü yazılır (başka programlar mı yoruyor). */
let load = null, idle = 0;
function sample(file) {
  idle = 0; if (load) { if (load.file === file) return; clearInterval(load.timer); } let prev = os.cpus();
  const timer = setInterval(() => { if (++idle > 30) { clearInterval(timer); load = null; return; } const now = os.cpus(), busy = now.map((c, i) => { const a = c.times, b = prev[i].times, all = Object.keys(a).reduce((s, k) => s + a[k] - b[k], 0); return all ? Math.round(100 - (a.idle - b.idle) / all * 100) : 0; }); prev = now; appendFile(file, JSON.stringify({ wall: Date.now(), kind: 'system', busy, freeMB: Math.round(os.freemem() / 1048576) }) + '\n').catch(() => {}); }, 1000); load = { file, timer }; }
async function record(req, res) {
  const h = /^\/kayit\/(hata-\d{8}-\d{6})\.json$/.exec(req.url), m = h || /^\/kayit\/(\d{8}-\d{6})\.(bin|jsonl)$/.exec(req.url), from = req.headers.origin; if (!m || !/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host || '') || from !== `http://${req.headers.host}`) { res.writeHead(403); res.end(); return; }
  const parts = []; let size = 0; for await (const c of req) { size += c.length; if (size > 4e6) { res.writeHead(413); res.end(); return; } parts.push(c); }
  const dir = join(ROOT, 'kayit'), data = Buffer.concat(parts); await mkdir(dir, { recursive: true });
  if (h) { await writeFile(join(dir, `${h[1]}.json`), data); res.writeHead(204); res.end(); return; }   // oyundaki F2: hata bildirimi
  await appendFile(join(dir, `${m[1]}.${m[2]}`), data);
  if (m[2] === 'jsonl' && data.includes('"kind":"end"')) { if (load) clearInterval(load.timer); load = null; } else sample(join(dir, `${m[1]}.system.jsonl`)); res.writeHead(204); res.end();
}
const server = http.createServer(async (req, res) => {
  if (req.method === 'POST') { record(req, res).catch(() => { res.writeHead(500); res.end(); }); return; }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = normalize(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) throw Error('klasör dışı');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': (TYPES[extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(data);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Bulunamadı'); }
});
server.on('error', e => { if (e.code === 'EADDRINUSE') server.listen(++port, '127.0.0.1'); else throw e; });       // port doluysa sıradakini dene
server.on('listening', () => {
  const url = `http://localhost:${port}/`; console.log(`Oyun: ${url}  (kapatmak için Ctrl+C)`);
  if (!process.argv.includes('--no-open')) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
});
server.listen(port, '127.0.0.1');
