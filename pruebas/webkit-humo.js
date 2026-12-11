// Prueba de humo en WebKit (EXPERIMENTAL): ¿arranca la app y no da errores en un motor tipo Safari?
const { webkit } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { RAIZ } = require('./entorno.js');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const servidor = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(RAIZ, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(d);
  });
});
(async () => {
  await new Promise(r => servidor.listen(8772, r));
  const navegador = await webkit.launch();
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-ES' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
  await page.goto('http://localhost:8772/');
  await page.waitForSelector('#v-hoy .anillo', { timeout: 20000 });
  let fallos = 0;
  const ok = (c, m) => { if (!c) fallos++; console.log((c ? 'OK     ' : 'FALLO  ') + m); };
  ok(true, 'la pestaña Hoy dibuja el anillo del ciclo');
  for (const v of ['calendario', 'analisis', 'ajustes']) {
    await page.click(`.tab[data-vista=${v}]`); await page.waitForTimeout(200);
    ok(await page.isVisible(`#v-${v}`), `la pestaña ${v} se abre`);
  }
  ok(errores.length === 0, 'sin errores de consola');
  if (errores.length) console.log(errores.join('\n'));
  await navegador.close(); servidor.close();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
