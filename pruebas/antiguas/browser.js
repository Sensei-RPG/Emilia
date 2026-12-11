const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/mnt/user-data/outputs/emilia';
const SHOT = '/tmp/claude-0/s/631701344497/scratchpad/';
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    res.end(d);
  });
});
const ok = (c, msg, extra) => { console.log((c ? 'OK     ' : 'FALLO  ') + msg + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); if (!c) process.exitCode = 1; };
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyD = new Date(); const hoyF = fmt(hoyD);
const mas = n => fmt(new Date(hoyD.getFullYear(), hoyD.getMonth(), hoyD.getDate() + n));
let browser;
(async () => {
  await new Promise(r => server.listen(8765, r));
  browser = await chromium.launch({ args: ['--no-sandbox'], timeout: 40000 });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  const siembra = async regs => { await page.evaluate(async rs => { for (const k of await BD.listarTodos()) await BD.borrarDia(k.fecha); for (const r of rs) await BD.guardarDia(r); }, regs); await page.reload(); await page.waitForSelector('.dia'); };
  const reglaDe = (ini, dur = 5) => Array.from({ length: dur }, (_, i) => ({ fecha: mas(ini + i), regla: 'Medio' }));
  const txt = id => page.textContent(id);

  // --- 1) Estado vacío
  await page.goto('http://localhost:8765/'); await page.waitForSelector('.dia');
  ok((await txt('#resumen-titulo')) === 'Anota tu primera regla', 'vacío: "Anota tu primera regla"', await txt('#resumen-titulo'));
  ok(await page.$('.dia.prevista, .dia.fertil, .dia.ovulacion') === null, 'vacío: no hay días pintados como predicción');
  ok((await page.$$('.detalles .fila')).length === 0, 'vacío: sin tabla de detalles');
  ok((await txt('.note:last-of-type')).includes('Versión 5'), 'se ve "Versión 5"');

  // --- 2) Primer registro desde la pantalla: hoy es el día 1 de la regla
  await page.click('.dia.hoy'); await page.waitForSelector('#hoja:not([hidden])');
  await page.click('.chip[data-campo=regla][data-valor=Medio]'); await page.click('#guardar');
  await page.waitForSelector('.dia.hoy.regla');
  ok((await txt('#resumen-titulo')) === 'Día 1 de tu regla', 'tras anotar hoy: "Día 1 de tu regla"', await txt('#resumen-titulo'));
  ok((await txt('#resumen-sub')).includes('Próxima regla') && (await txt('#resumen-sub')).includes('±3 días'), 'con 0 ciclos: margen ±3 días', await txt('#resumen-sub'));
  ok((await txt('#nota-pred')).includes('valores típicos') && (await txt('#nota-pred')).includes('no sirven como método anticonceptivo'), 'nota: valores típicos + aviso anticonceptivo');

  // --- 3) Cuatro ciclos de 28 días, hoy = día 15 (ovulación hoy)
  await siembra([...reglaDe(-14 - 84), ...reglaDe(-14 - 56), ...reglaDe(-14 - 28), ...reglaDe(-14)]);
  ok((await txt('#resumen-titulo')) === 'Próxima regla en 14 días', '4 ciclos, día 15: "Próxima regla en 14 días"', await txt('#resumen-titulo'));
  const filas = await page.$$eval('.detalles .fila', fs => fs.map(f => f.textContent));
  console.log('       detalles:', JSON.stringify(filas));
  ok(filas.length === 5 && filas[0].includes('15'), 'tabla de detalles: 5 filas, día del ciclo 15');
  ok((await txt('#nota-pred')).includes('3 ciclos anotados') && !(await txt('#nota-pred')).includes('orientativa'), 'nota: 3 ciclos anotados (sin aviso de pocos datos)');
  ok(await page.$eval('.dia.hoy', e => e.classList.contains('ovulacion')), 'hoy está marcado como ovulación');
  const nFert = (await page.$$('.dia.fertil')).length, nPrev = (await page.$$('.dia.prevista')).length;
  const esperadoPrev = hoyD.getDate() + 14 <= new Date(hoyD.getFullYear(), hoyD.getMonth() + 1, 0).getDate() ? 5 : null;
  console.log(`       en este mes: ${nFert} días fértiles, ${nPrev} de regla prevista`);
  ok(nFert >= 1, 'hay días fértiles en el calendario');
  ok(await page.evaluate(h => [...document.querySelectorAll('.dia.fertil, .dia.ovulacion, .dia.prevista')].every(b => b.dataset.fecha >= h), hoyF), 'ninguna predicción se pinta en días pasados');
  ok(await page.evaluate(() => [...document.querySelectorAll('.dia.regla')].every(b => !b.classList.contains('prevista') && !b.classList.contains('fertil'))), 'una regla anotada nunca se tapa con una predicción');
  await page.screenshot({ path: SHOT + 'claro.png' });
  await page.emulateMedia({ colorScheme: 'dark' }); await page.screenshot({ path: SHOT + 'oscuro.png' }); await page.emulateMedia({ colorScheme: 'light' });

  // --- 4) La predicción cambia al anotar datos nuevos
  await page.click('.dia.hoy'); await page.waitForSelector('#hoja:not([hidden])');
  await page.click('.chip[data-campo=regla][data-valor=Abundante]'); await page.click('#guardar');
  await page.waitForSelector('.dia.hoy.regla');
  ok((await txt('#resumen-titulo')) === 'Día 1 de tu regla', 'anotar regla hoy (día 15 -> nuevo inicio): "Día 1 de tu regla"', await txt('#resumen-titulo'));
  // ciclo nuevo de 14 días se descarta (menos de 18): sigue contando 28 de los otros
  ok((await txt('#nota-pred')).includes('3 ciclos anotados'), 'un "ciclo" de 14 días se descarta como error de anotación', await txt('#nota-pred'));

  // --- 5) Estado "en regla" (día 2)
  await siembra([...reglaDe(-28 * 2 - 1), ...reglaDe(-28 - 1), ...reglaDe(-1)]);
  ok((await txt('#resumen-titulo')) === 'Día 2 de tu regla', 'día 2 de la regla', await txt('#resumen-titulo'));

  // --- 6) Retraso
  await siembra([...reglaDe(-28 * 2 - 33), ...reglaDe(-28 - 33), ...reglaDe(-33)]);
  const t6 = await txt('#resumen-titulo'); ok(t6 === 'Retraso de 5 días', 'retraso de 5 días (33 - 28)', t6);
  ok((await txt('.detalles')).includes('Esperada hoy'), 'en retraso: "Esperada hoy"');
  ok(await page.$('.dia.hoy.prevista') !== null, 'en retraso: hoy aparece como regla prevista');

  // --- 7) Meses siguientes y vuelta
  await siembra([...reglaDe(-14 - 84), ...reglaDe(-14 - 56), ...reglaDe(-14 - 28), ...reglaDe(-14)]);
  await page.click('#sig'); await page.waitForFunction(() => !document.querySelector('.dia.hoy'));
  ok(await page.$('.dia.prevista') !== null, 'el mes siguiente muestra la regla prevista');
  await page.click('#sig'); await page.click('#sig');
  const mes3 = new Date(hoyD.getFullYear(), hoyD.getMonth() + 3, 1);
  const titulo3 = mes3.toLocaleDateString('es-ES', { month: 'long' }) + ' ' + mes3.getFullYear();
  await page.waitForFunction(t => document.querySelector('#titulo-mes').textContent.toLowerCase() === t, titulo3);
  console.log('       mes mostrado tras 3 clics:', await txt('#titulo-mes'));
  ok(await page.$('.dia.prevista') === null && await page.$('.dia.fertil') === null, 'tres meses después ya no hay predicción (se predicen 3 ciclos)');
  await page.click('#ir-hoy'); await page.waitForSelector('.dia.hoy');

  // --- 8) Abrir un día previsto: el formulario funciona igual
  const previsto = await page.$('.dia.prevista'); if (previsto) { await previsto.click(); await page.waitForSelector('#hoja:not([hidden])'); ok(true, 'tocar un día previsto abre el formulario'); await page.click('#cerrar'); }

  // --- 9) Sin conexión con la nueva caché
  await page.waitForFunction(async () => { await navigator.serviceWorker.ready; const k = await caches.keys(); if (!k.includes('emilia-v5')) return false; return (await (await caches.open('emilia-v5')).keys()).length >= 9; }, null, { timeout: 15000 });
  const cacheados = await page.evaluate(async () => (await (await caches.open('emilia-v5')).keys()).map(r => new URL(r.url).pathname));
  console.log('       en caché:', cacheados.join(' '));
  ok(cacheados.includes('/prediccion.js') && cacheados.includes('/app.js') && cacheados.includes('/db.js'), 'la caché incluye db.js, prediccion.js y app.js');
  await ctx.setOffline(true); await page.reload(); await page.waitForSelector('.dia.ovulacion');
  ok((await txt('#resumen-titulo')) === 'Próxima regla en 14 días', 'sin conexión: carga y predice igual'); await ctx.setOffline(false);

  console.log('       errores en consola:', errores.length ? errores : 'ninguno');
  if (errores.length) process.exitCode = 1;
  await browser.close(); server.close();
})().catch(async e => { console.log('ERROR DEL TEST:', e.message.split('\n')[0]); process.exitCode = 1; if (browser) await browser.close(); server.close(); });
