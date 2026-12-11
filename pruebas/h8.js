// Arnés común de pruebas en navegador (V8)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = require('./entorno.js').RAIZ;
const SHOT = require('./entorno.js').SHOT;
fs.mkdirSync(SHOT, { recursive: true });
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(d);
  });
});
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyD = new Date(), hoyF = fmt(hoyD);
const mas = n => fmt(new Date(hoyD.getFullYear(), hoyD.getMonth(), hoyD.getDate() + n));
const PORT = 8771, URL = `http://localhost:${PORT}/`;
let fallos = 0, aciertos = 0;
const ok = (c, msg, extra) => { if (c) aciertos++; else { fallos++; process.exitCode = 1; } console.log((c ? 'OK     ' : 'FALLO  ') + msg + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };
const reglaDe = (ini, dur = 5, flujo = 'Medio') => Array.from({ length: dur }, (_, i) => ({ fecha: mas(ini + i), regla: flujo }));
const cuatroCiclos = () => [...reglaDe(-14 - 84), ...reglaDe(-14 - 56), ...reglaDe(-14 - 28), ...reglaDe(-14)];

async function iniciar(opts = {}) {
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ args: ['--no-sandbox'], timeout: 40000 });
  const ctx = await browser.newContext({ viewport: { width: opts.ancho || 390, height: opts.alto || 844 }, deviceScaleFactor: opts.dsf || 1, isMobile: true, hasTouch: true, locale: 'es-ES', acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !global.__ignorarRed) errores.push('console: ' + m.text()); });
  const est = { modo: 'accept', ultimo: '' };
  page.on('dialog', d => { est.ultimo = d.message(); est.modo === 'accept' ? d.accept() : d.dismiss(); });
  const esperar = ms => page.waitForTimeout(ms ?? 150);
  const arranque = async () => { await page.goto(URL); await page.waitForSelector('#v-hoy .anillo'); await esperar(120); };
  const siembra = async (dias, aj = {}) => {
    await page.evaluate(async ([ds, a]) => { await BD.borrarTodo(); for (const r of ds) await BD.guardarDia(r); for (const k of Object.keys(a)) await BD.setAjuste(k, a[k]); }, [dias, aj]);
    await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(150);
  };
  const tab = async v => { await page.click(`.tab[data-vista=${v}]`); await esperar(120); };
  const cdp = await ctx.newCDPSession(page);
  // Toques reales (CDP): generan eventos táctiles Y de puntero, como un dedo
  const toque = {
    async inicio(puntos) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: puntos.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 })) }); },
    async mover(puntos) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: puntos.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 })) }); },
    async fin() { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async deslizar(x0, y0, x1, y1, pasos = 8, pausa = 12) {
      await this.inicio([[x0, y0]]);
      for (let i = 1; i <= pasos; i++) { await this.mover([[x0 + (x1 - x0) * i / pasos, y0 + (y1 - y0) * i / pasos]]); await page.waitForTimeout(pausa); }
      await this.fin();
    },
    async pellizco(cx, cy, d0, d1, pasos = 8, pausa = 12) {
      await this.inicio([[cx - d0 / 2, cy], [cx + d0 / 2, cy]]);
      for (let i = 1; i <= pasos; i++) { const d = d0 + (d1 - d0) * i / pasos; await this.mover([[cx - d / 2, cy], [cx + d / 2, cy]]); await page.waitForTimeout(pausa); }
      await this.fin();
    }
  };
  return { browser, ctx, page, errores, est, esperar, arranque, siembra, tab, toque, cdp };
}
async function cerrar(h) { await h.browser.close(); server.close(); }
module.exports = { iniciar, cerrar, ok, mas, hoyF, hoyD, fmt, reglaDe, cuatroCiclos, SHOT, URL, resumen: () => ({ fallos, aciertos }) };
