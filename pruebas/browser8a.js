const H = require('./h8.js'); const fs = require('fs'); const { execSync } = require('child_process');
(async () => {
  const h = await H.iniciar(); const { page } = h;
  await h.arranque(); await h.siembra([]);                       // arranque SIN datos
  H.ok(h.errores.length === 0, 'arranca vacío sin errores', h.errores);
  await h.tab('ajustes');
  let filas = await page.$$eval('.fila-nav .t', e => e.map(x => x.textContent));
  console.log('filas de Ajustes:', filas.join(' | '));
  H.ok(['Recordatorios', 'Informe para el médico', 'Cómo se calcula'].every(x => filas.includes(x)), 'índice de Ajustes tiene las 3 páginas nuevas', filas);
  // --- Cómo se calcula SIN datos ---
  await page.click('[data-ir=calculo]'); await h.esperar(150);
  let txt = await page.$eval('#v-ajustes', e => e.innerText);
  H.ok(txt.length > 100 && !/undefined|NaN/.test(txt), 'Cómo se calcula sin datos no rompe', txt.slice(0, 200));
  await page.click('[data-atras]');
  // --- Recordatorios SIN datos ---
  await page.click('[data-ir=recordatorios]'); await h.esperar(150);
  txt = await page.$eval('#v-ajustes', e => e.innerText);
  H.ok(await page.$eval('[data-acc=crear]', b => b.disabled), 'Recordatorios sin datos: botón crear desactivado');
  H.ok(/No hay avisos/.test(txt), 'Recordatorios sin datos: mensaje');
  await page.click('[data-atras]');
  // --- Informe SIN datos ---
  await page.click('[data-ir=informe]'); await h.esperar(200);
  H.ok(await page.$eval('[data-acc=crear]', b => b.disabled), 'Informe sin datos: botón crear desactivado');
  H.ok((await page.$$('.inf-hoja')).length >= 1, 'Informe sin datos: vista previa se pinta');
  await page.click('[data-atras]');

  // ====== con datos ======
  await h.siembra(H.cuatroCiclos(), {});
  await h.tab('ajustes');
  await page.click('[data-ir=calculo]'); await h.esperar(200);
  txt = await page.$eval('#v-ajustes', e => e.innerText);
  H.ok(/Próxima regla/.test(txt) && !/undefined|NaN/.test(txt), 'Cómo se calcula con datos: resultado', txt.slice(-500));
  await page.screenshot({ path: H.SHOT + 'a1-calculo.png', fullPage: true });
  await page.click('[data-acc=analisis]'); await h.esperar(150);
  H.ok(await page.$eval('#v-analisis', e => !e.hidden), 'botón "Ver la precisión" lleva a Análisis');
  await h.tab('ajustes');
  H.ok(/Cómo se calcula/.test(await page.$eval('#v-ajustes h1', e => e.textContent)), 'al volver a Ajustes se conserva la página abierta');
  await page.click('[data-atras]');
  // --- Recordatorios ---
  await page.click('[data-ir=recordatorios]'); await h.esperar(200);
  let n = (await page.$$('.hist.av li')).length;
  H.ok(n >= 2, 'Recordatorios: lista próximos avisos', n);
  const prev0 = await page.$$eval('.hist.av li b', e => e.map(x => x.textContent));
  H.ok(prev0.every(x => x === 'Emilia'), 'títulos neutros por defecto', prev0);
  await page.screenshot({ path: H.SHOT + 'a2-recordatorios.png', fullPage: true });
  await page.click('[data-tit=claro]'); await h.esperar(150);
  const prev1 = await page.$$eval('.hist.av li b', e => e.map(x => x.textContent));
  H.ok(prev1.some(x => /Regla prevista mañana/.test(x)) && prev1.some(x => /Ovulación estimada hoy/.test(x)), 'títulos descriptivos', prev1);
  H.ok((await h.page.evaluate(() => E.ajustes.recordatorios.titulos)) === 'claro', 'se guarda la opción');
  await page.click('[data-rsw=ovulacion]'); await h.esperar(150);
  const prev2 = await page.$$eval('.hist.av li b', e => e.map(x => x.textContent));
  H.ok(prev2.every(x => /Regla/.test(x)), 'desactivar ovulación quita esos avisos', prev2);
  await page.click('[data-rsw=ovulacion]'); await h.esperar(150);
  await page.fill('#rc-hora', '07:30'); await page.dispatchEvent('#rc-hora', 'change'); await h.esperar(200);
  H.ok((await page.evaluate(() => E.ajustes.recordatorios.hora)) === '07:30', 'cambiar la hora se guarda');
  // crear: ruta de descarga (sin navigator.canShare de archivos)
  await page.evaluate(() => { navigator.canShare = undefined; });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('[data-acc=crear]')]);
  const ruta = await dl.path(); const ics = fs.readFileSync(ruta, 'utf8');
  H.ok(/^Emilia-avisos-\d{4}-\d{2}-\d{2}\.ics$/.test(dl.suggestedFilename()), 'nombre del archivo .ics', dl.suggestedFilename());
  H.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('DTSTART:') && ics.includes('T073000') && ics.endsWith('END:VCALENDAR\r\n'), 'contenido .ics válido con la hora elegida', ics.slice(0, 200));
  await h.esperar(200);
  H.ok(/Archivo creado/.test(await page.$eval('#v-ajustes', e => e.innerText)), 'mensaje de éxito');
  // crear: ruta de compartir (simulada)
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__comp = { n: d.files[0].name, t: d.files[0].type, s: d.files[0].size }; }; });
  await page.click('[data-acc=crear]'); await h.esperar(250);
  const comp = await page.evaluate(() => window.__comp);
  H.ok(comp && comp.t === 'text/calendar' && comp.s > 200, 'compartir recibe un File text/calendar', comp);
  // cancelado
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; }; });
  await page.click('[data-acc=crear]'); await h.esperar(250);
  H.ok(/cancelada/.test(await page.$eval('#v-ajustes', e => e.innerText)), 'cancelar muestra aviso');
  // gesto caducado → tarjeta "Archivo listo"
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; }; });
  await page.click('[data-acc=crear]'); await h.esperar(250);
  H.ok(!!(await page.$('[data-acc=guardar-listo]')), 'gesto caducado: aparece "Guardar archivo"');
  await page.evaluate(() => { navigator.share = async () => {}; });
  await page.click('[data-acc=guardar-listo]'); await h.esperar(250);
  H.ok(!(await page.$('[data-acc=guardar-listo]')) && /guardado/.test(await page.$eval('#v-ajustes', e => e.innerText)), 'guardar-listo funciona');
  await page.click('[data-atras]');
  H.ok(/avisos/.test(await page.$eval('[data-ir=recordatorios] .res', e => e.textContent)), 'resumen del índice');

  // --- Informe ---
  await page.click('[data-ir=informe]'); await h.esperar(250);
  H.ok(!(await page.$eval('[data-acc=crear]', b => b.disabled)), 'Informe con datos: botón activo');
  const hojas0 = (await page.$$('.inf-hoja')).length;
  await page.screenshot({ path: H.SHOT + 'a3-informe.png', fullPage: true });
  // escribir el nombre mantiene el foco y actualiza la vista
  await page.click('#inf-nombre'); await page.keyboard.type('Ana Prueba', { delay: 20 }); await h.esperar(500);
  H.ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'inf-nombre'), 'escribir el nombre no pierde el foco');
  H.ok(/Ana Prueba/.test(await page.$eval('#inf-prev', e => e.innerHTML)), 'el nombre aparece en la vista previa');
  await page.click('#inf-notas'); await page.keyboard.type('Dolor intenso el primer dia', { delay: 10 }); await h.esperar(500);
  H.ok(/Lo que quiero comentar/.test(await page.$eval('#inf-prev', e => e.innerHTML)), 'las notas aparecen en la vista previa');
  await page.evaluate(() => document.activeElement.blur());
  // las opciones
  const sw0 = await page.$$eval('[data-isw]', e => e.map(x => [x.dataset.isw, x.getAttribute('aria-checked')]));
  H.ok(sw0.filter(x => x[1] === 'true').length === 6 && sw0.filter(x => x[1] === 'false').length === 6, 'por defecto: 6 activadas, 6 opcionales apagadas', sw0);
  await page.click('[data-isw=tira]'); await h.esperar(200);
  H.ok(!/Sangrado de cada regla/.test(await page.$eval('#inf-prev', e => e.innerHTML)), 'apagar "Sangrado de cada regla" lo quita de la vista');
  await page.click('[data-isw=tira]'); await h.esperar(150);
  H.ok(/Ana Prueba/.test(await page.$eval('#inf-nombre', e => e.value)) , 'cambiar opciones conserva el nombre');
  await page.click('[data-iper="6"]'); await h.esperar(200);
  H.ok(await page.$eval('[data-iper="6"]', b => b.getAttribute('aria-pressed') === 'true'), 'periodo 6 meses seleccionado');
  await page.click('[data-acc=ampliar]'); await h.esperar(150);
  const wz = await page.$eval('.inf-hoja', e => e.getBoundingClientRect().width);
  const wc = await page.$eval('#inf-prev', e => e.getBoundingClientRect().width);
  H.ok(wz > wc * 1.5, 'ampliar: la hoja es más ancha que el contenedor', [wz, wc]);
  await page.click('[data-acc=ampliar]');
  // crear PDF (descarga)
  await page.evaluate(() => { navigator.canShare = undefined; });
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('[data-acc=crear]')]);
  const rp = await dl2.path(); fs.copyFileSync(rp, 'pdf8/desde-app.pdf');
  H.ok(/^Emilia-informe-\d{4}-\d{2}-\d{2}\.pdf$/.test(dl2.suggestedFilename()) && !/Ana/.test(dl2.suggestedFilename()), 'nombre del PDF sin datos personales', dl2.suggestedFilename());
  const q = execSync('qpdf --check pdf8/desde-app.pdf 2>&1 || true').toString();
  H.ok(/No syntax or stream encoding errors found/.test(q), 'qpdf valida el PDF creado en la app', q.slice(0, 200));
  const pt = execSync('pdftotext -layout pdf8/desde-app.pdf - 2>&1').toString();
  H.ok(/Ana Prueba/.test(pt) && /Dolor intenso el primer dia/.test(pt) && /Cifras clave/.test(pt), 'el PDF lleva nombre, notas y cifras', pt.slice(0, 300));
  // al salir y volver, nombre y notas se olvidan
  await page.click('[data-atras]'); await page.click('[data-ir=informe]'); await h.esperar(200);
  H.ok((await page.$eval('#inf-nombre', e => e.value)) === '' && (await page.$eval('#inf-notas', e => e.value)) === '', 'nombre y notas no se conservan');
  H.ok((await page.evaluate(async () => JSON.stringify(await BD.todosAjustes()))).indexOf('Ana') < 0, 'el nombre no está en la base de datos');
  await page.click('[data-atras]');

  // --- copia: etiquetas nuevas y saneado ---
  await page.click('[data-ir=copia]'); await h.esperar(200);
  const bt = await page.$$eval('#v-ajustes .btn', e => e.map(x => x.textContent.trim()));
  H.ok(bt.includes('Restaurar copia') && bt.includes('Comprobar copia'), 'botones sin "…"', bt);
  const san = await page.evaluate(() => E.copia.sanearAjustes({ huecosOk: ['2026-01-05', 'mal', '2026-01-05', 5, '2026-13-40'], recordatorios: { regla: false, ovulacion: 'x', hora: '25:00', titulos: 'otro', extra: 1 }, personal: {} }));
  H.ok(JSON.stringify(san.huecosOk) === '["2026-01-05"]', 'saneado de huecosOk', san.huecosOk);
  H.ok(san.recordatorios.regla === false && san.recordatorios.ovulacion === true && san.recordatorios.hora === '09:00' && san.recordatorios.titulos === 'neutro' && !('extra' in san.recordatorios), 'saneado de recordatorios', san.recordatorios);
  const cpy = await page.evaluate(async () => { await BD.setAjuste('recordatorios', { regla: false, ovulacion: true, hora: '08:15', titulos: 'claro' }); await BD.setAjuste('huecosOk', ['2026-02-02']); const a = await BD.todosAjustes(); return E.copia.sanearAjustes(a); });
  H.ok(cpy.recordatorios.hora === '08:15' && cpy.huecosOk[0] === '2026-02-02', 'ida y vuelta de los ajustes nuevos por la copia', cpy);

  H.ok(h.errores.length === 0, 'sin errores de consola en toda la sesión', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
