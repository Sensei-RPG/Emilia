const H = require('./h8.js');
(async () => {
  const h = await H.iniciar(); const { page, toque } = h;
  await h.arranque(); await h.siembra(H.cuatroCiclos());
  await h.tab('calendario');
  const titulo = () => page.$eval('#titulo-mes', e => e.textContent.trim());
  const nivel = () => page.evaluate(() => E.calendario.nivel());
  const mes = () => page.evaluate(() => JSON.stringify(E.calendario.mes()));
  const hojaAbierta = () => page.evaluate(() => E.registro.abierta());
  const caja = async sel => (await page.$(sel)).boundingBox();
  const t0 = await titulo(), m0 = await mes();
  let g = await caja('#cuadricula'); const cy = g.y + g.height / 2;
  console.log('mes inicial', t0, m0, 'rejilla', JSON.stringify(g));

  // ---- deslizar horizontal en el mes ----
  await toque.deslizar(g.x + g.width - 30, cy, g.x + 30, cy);   // hacia la izquierda = mes siguiente
  await h.esperar(450);
  const t1 = await titulo(); H.ok(t1 !== t0, 'deslizar a la izquierda cambia al mes siguiente', [t0, t1]);
  H.ok(!(await hojaAbierta()), 'el deslizamiento no abre el registro de un día');
  await toque.deslizar(g.x + 30, cy, g.x + g.width - 30, cy);   // derecha = mes anterior
  await h.esperar(450);
  H.ok((await titulo()) === t0, 'deslizar a la derecha vuelve al mes anterior');
  // deslizamiento corto: no cambia de mes
  await toque.deslizar(g.x + 200, cy, g.x + 180, cy, 4);
  await h.esperar(350);
  H.ok((await titulo()) === t0 && !(await hojaAbierta()), 'un deslizamiento muy corto no cambia el mes ni toca el día');
  // rápido (flick)
  await toque.deslizar(g.x + 260, cy, g.x + 200, cy, 3, 6);
  await h.esperar(450);
  console.log('flick rápido de 60 px →', await titulo());
  await page.click('#cal-hoy'); await h.esperar(250);
  H.ok((await titulo()) === t0, '"Ir a hoy" vuelve al mes actual');
  // un toque normal sobre un día sigue abriendo el registro
  await page.touchscreen.tap(g.x + g.width / 2, cy); await h.esperar(350);
  H.ok(await hojaAbierta(), 'un toque en un día abre su registro');
  await page.click('#hoja [data-cerrar], #hoja .cerrar, #hoja button[aria-label*="errar"]').catch(() => page.evaluate(() => E.registro.cerrar()));
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  H.ok(!(await hojaAbierta()), 'se cierra el registro');

  // ---- vertical: abrir pantalla completa ----
  await toque.deslizar(g.x + g.width / 2, cy + 80, g.x + g.width / 2, cy + 80 - 30, 4);   // corto: no abre
  await h.esperar(300);
  H.ok((await nivel()) === 'mes', 'vertical corto (30 px) no abre pantalla completa');
  await toque.deslizar(g.x + g.width / 2, cy + 120, g.x + g.width / 2, cy - 40);          // largo
  await h.esperar(500);
  H.ok((await nivel()) === 'completa', 'deslizar arriba (160 px) abre pantalla completa');
  H.ok(await page.evaluate(() => getComputedStyle(document.querySelector('.tabs, nav.tabs, .tab').parentElement).visibility !== 'hidden' ? document.body.classList.contains('con-pantalla') : true), 'body.con-pantalla activo');
  await page.screenshot({ path: H.SHOT + 'b1-completa.png' });
  // horizontal en completa
  const tc0 = await page.$eval('#cp-titulo', e => e.textContent);
  let gc = await caja('#cp-grid'); const cyc = gc.y + gc.height / 2;
  await toque.deslizar(gc.x + gc.width - 30, cyc, gc.x + 30, cyc); await h.esperar(450);
  const tc1 = await page.$eval('#cp-titulo', e => e.textContent);
  H.ok(tc1 !== tc0, 'deslizar en completa cambia de mes', [tc0, tc1]);
  await page.click('#cp-ant'); await h.esperar(350);
  H.ok((await page.$eval('#cp-titulo', e => e.textContent)) === tc0, 'botón ‹ vuelve');
  // pellizco: dentro → año
  gc = await caja('#cp-grid');
  await toque.pellizco(gc.x + gc.width / 2, gc.y + gc.height / 2, 200, 90); await h.esperar(500);
  H.ok((await nivel()) === 'anio', 'pellizcar (cerrar dedos) en completa abre el año');
  await page.screenshot({ path: H.SHOT + 'b2-anio.png' });
  const minis = await page.$$eval('.mini', e => e.length); H.ok(minis >= 12, 'año: hay mini-meses', minis);
  // pellizco fuera → completa
  let sc = await caja('#anio-scroll');
  await toque.pellizco(sc.x + sc.width / 2, sc.y + sc.height / 2, 90, 220); await h.esperar(500);
  H.ok((await nivel()) === 'completa', 'abrir los dedos en el año vuelve a completa');
  // pellizco fuera en completa → cierra
  gc = await caja('#cp-grid');
  await toque.pellizco(gc.x + gc.width / 2, gc.y + gc.height / 2, 90, 220); await h.esperar(500);
  H.ok((await nivel()) === 'mes', 'abrir los dedos en completa vuelve al mes');
  // pellizco dentro en el mes → completa
  g = await caja('#cuadricula');
  await toque.pellizco(g.x + g.width / 2, cy, 220, 90); await h.esperar(500);
  H.ok((await nivel()) === 'completa', 'pellizcar en el mes abre pantalla completa');
  await page.click('#cp-cerrar'); await h.esperar(300);
  H.ok((await nivel()) === 'mes' && !(await page.evaluate(() => document.body.classList.contains('con-pantalla'))), '✕ cierra la pantalla completa');

  // ---- botones: todo gesto tiene alternativa ----
  await page.click('#cal-completa'); await h.esperar(300); H.ok((await nivel()) === 'completa', 'botón Pantalla completa');
  await page.click('#cp-anio'); await h.esperar(300); H.ok((await nivel()) === 'anio', 'botón «‹ año» abre la vista de año');
  await page.click('.mini[data-m="0"]'); await h.esperar(350);
  H.ok((await nivel()) === 'completa' && (await mes()).includes('"m":0'), 'tocar un mini-mes (enero) abre ese mes en completa', await mes());
  await page.click('#cp-cerrar'); await h.esperar(250);
  await page.click('#cal-anio-b'); await h.esperar(350); H.ok((await nivel()) === 'anio', 'botón Año');
  const vis0 = await page.$eval('#an-vis', e => e.textContent);
  await page.click('#an-sig'); await h.esperar(500);
  H.ok((await page.$eval('#an-vis', e => +e.textContent)) === +vis0 + 1, 'botón año siguiente', vis0);
  await page.click('#an-hoy'); await h.esperar(500);
  H.ok((await page.$eval('#an-vis', e => +e.textContent)) === new Date().getFullYear(), 'botón Hoy en el año');
  // scroll vertical del año con el dedo
  sc = await caja('#anio-scroll');
  const s0 = await page.$eval('#anio-scroll', e => e.scrollTop);
  await toque.deslizar(sc.x + sc.width / 2, sc.y + sc.height - 80, sc.x + sc.width / 2, sc.y + 60, 10); await h.esperar(500);
  const s1 = await page.$eval('#anio-scroll', e => e.scrollTop);
  H.ok(s1 > s0 + 100, 'el año se desplaza con el dedo', [s0, s1]);
  H.ok((await page.$eval('#an-vis', e => +e.textContent)) > new Date().getFullYear() - 1, 'el año del título sigue al scroll', await page.$eval('#an-vis', e => e.textContent));
  await page.keyboard.press('Escape'); await h.esperar(250);
  H.ok((await nivel()) === 'mes', 'Escape cierra la capa');
  await page.click('#cal-anio'); await h.esperar(350); H.ok((await nivel()) === 'anio', 'tocar el título del mes abre el año');
  H.ok(await page.evaluate(() => { const t = document.querySelector('.tab').getBoundingClientRect(), o = document.getElementById('cal-pantalla'); const el = document.elementFromPoint(t.x + t.width / 2, t.y + t.height / 2); return o.contains(el); }), 'con la capa abierta la barra de pestañas queda tapada (a propósito)');
  await page.keyboard.press('Escape'); await h.esperar(250);
  await page.click('#cal-sig'); await h.esperar(350);
  H.ok((await titulo()) !== t0, 'avanzo un mes con ›');
  await h.tab('calendario'); await h.esperar(300);                   // volver a tocar la pestaña
  H.ok((await nivel()) === 'mes' && (await titulo()) === t0, 'tocar otra vez la pestaña vuelve al mes actual');
  // completa: tocar un día abre registro
  await page.click('#cal-completa'); await h.esperar(300);
  const celda = await page.$('#cp-grid .celda[data-fecha]'); await celda.tap(); await h.esperar(350);
  H.ok(await hojaAbierta(), 'tocar un día en pantalla completa abre el registro');
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  await page.click('#cp-cerrar'); await h.esperar(250);

  // ---- reduce motion ----
  await page.emulateMedia({ reducedMotion: 'reduce' });
  g = await caja('#cuadricula');
  await toque.deslizar(g.x + g.width - 30, cy, g.x + 30, cy); await h.esperar(250);
  H.ok((await titulo()) !== t0, 'con "reducir movimiento" el deslizamiento sigue cambiando de mes');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.click('#cal-hoy'); await h.esperar(250);

  // ---- horizonte de 6 meses y atenuado ----
  const lej = await page.evaluate(() => { const r = {}; const p = E.pred.predicciones; return { n: p.length, ultimo: p[p.length - 1].inicio, lejos1: E.lejos(1), lejos6: E.lejos(6) }; });
  H.ok(lej.n >= 6 && lej.lejos6 < lej.lejos1 && lej.lejos6 >= 0.55, 'predicciones a ~6 meses, más tenues cuanto más lejos', lej);

  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
