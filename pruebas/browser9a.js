// V9 · TAREA 1: el Historial de reglas ya no está en Análisis; vive solo en Ajustes › Cómo se calcula.
// Comprueba: (1) Análisis no lo tiene, (2) Cómo se calcula lo tiene en TODOS los estados (sin datos, con datos,
// embarazo, regla olvidada hace mucho), (3) tocar una fila abre la hoja para editar la regla, (4) 320 px y modo oscuro.
// Datos de prueba siempre inventados (fechas relativas a hoy).
const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ dsf: 1 }); const { page, esperar } = h;
  await h.arranque();
  const irCalculo = async () => { await h.tab('ajustes'); await h.tab('ajustes'); await page.click('#v-ajustes [data-ir=calculo]'); await esperar(150); };
  const textoAj = () => page.$eval('#v-ajustes', e => e.innerText);
  const titulos = () => page.$$eval('#v-ajustes h2.sec', l => l.map(x => x.textContent));

  // --- 1) sin ningún dato
  await h.siembra([]);
  await h.tab('analisis');
  H.ok((await page.$('#v-analisis .hist-r')) === null && !(await page.$eval('#v-analisis', e => e.innerText)).includes('Historial'), 'sin datos: Análisis no tiene sección Historial');
  await irCalculo();
  H.ok((await textoAj()).includes('Todavía no hay reglas anotadas'), 'sin datos: Cómo se calcula dice «Todavía no hay reglas anotadas»');
  H.ok((await titulos()).includes('Historial de reglas'), 'sin datos: existe la sección «Historial de reglas»', await titulos());

  // --- 2) con 4 reglas (3 ciclos de 28 días): filas, orden y texto
  await h.siembra(H.cuatroCiclos());
  await h.tab('analisis');
  H.ok((await page.$('#v-analisis .hist-r')) === null && (await page.$('#v-analisis [data-reg-ini]')) === null, 'con datos: Análisis no tiene filas de reglas');
  H.ok(JSON.stringify(await page.$$eval('#v-analisis h2.sec', l => l.map(x => x.textContent))) === JSON.stringify(['Duración de tus ciclos', 'Precisión de las predicciones', 'Temperatura basal', 'Lo más frecuente · últimos 90 días']), 'Análisis conserva sus 4 secciones');
  await irCalculo();
  const filas = await page.$$eval('#v-ajustes ul.hist-r > li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  H.ok(filas.length === 4 && filas[0].includes('En curso') && filas.slice(1).every(f => f.includes('Ciclo de 28 días')), 'Cómo se calcula: 4 reglas, la más reciente «En curso», las demás «Ciclo de 28 días»', filas);
  H.ok((await textoAj()).includes('Toca una regla para editarla o borrarla.'), 'Cómo se calcula: indica que cada regla se puede tocar');
  // la sección va entre «Resultado» y «Lo que Emilia NO usa»
  const t = await titulos();
  H.ok(t.indexOf('Historial de reglas') === t.indexOf('Resultado') + 1 && t.indexOf('Lo que Emilia NO usa') === t.indexOf('Historial de reglas') + 1, 'orden de secciones: Resultado › Historial de reglas › Lo que Emilia NO usa', t);
  // accesibilidad: cada fila es un botón con etiqueta que dice qué hace
  const etiquetas = await page.$$eval('#v-ajustes .hist-b', l => l.map(b => b.getAttribute('aria-label')));
  H.ok(etiquetas.length === 4 && etiquetas.every(e => /^Editar la regla del /.test(e)), 'cada fila es un botón con aria-label «Editar la regla del …» (lo lee VoiceOver)', etiquetas);

  // --- 3) tocar una fila abre la hoja de edición; al cancelar se vuelve a Cómo se calcula
  await page.click(`#v-ajustes .hist-b[data-reg-ini="${H.mas(-14 - 28)}"]`); await page.waitForSelector('#hoja-regla:not([hidden])');
  H.ok((await page.textContent('#rp-titulo')) === 'Editar regla' && (await page.inputValue('#rp-inicio')) === H.mas(-14 - 28) && await page.isVisible('#rp-borrar'), 'tocar una regla abre «Editar regla» con sus fechas y el botón Borrar');
  await page.click('#rp-cancelar'); await esperar(150);
  H.ok((await page.textContent('#v-ajustes h1')) === 'Cómo se calcula', 'al cancelar se vuelve a Cómo se calcula');
  // editar de verdad: acortar la regla un día y ver que la fila lo refleja
  await page.click(`#v-ajustes .hist-b[data-reg-ini="${H.mas(-14 - 28)}"]`); await page.waitForSelector('#hoja-regla:not([hidden])');
  await page.fill('#rp-fin', H.mas(-14 - 28 + 3)); await page.click('#rp-guardar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(300);
  const tras = await page.$eval(`#v-ajustes .hist-b[data-reg-ini="${H.mas(-14 - 28)}"]`, b => b.textContent.replace(/\s+/g, ' '));
  H.ok(tras.includes('4 días de regla'), 'tras editar, la fila se actualiza sola (4 días de regla)', tras);

  // --- 4) con el modo embarazo activado: no hay predicción pero el historial sigue ahí
  await h.siembra(H.cuatroCiclos(), { embarazo: { fur: H.mas(-60) } });
  await irCalculo();
  H.ok((await textoAj()).includes('modo embarazo') && (await page.$$('#v-ajustes .hist-b')).length === 4, 'embarazo: avisa de que no hay predicción y aun así lista las 4 reglas');

  // --- 5) regla olvidada hace muchísimo («desactualizado»): historial visible
  await h.siembra([...H.reglaDe(-500), ...H.reglaDe(-472)]);
  await irCalculo();
  H.ok((await textoAj()).includes('Hace mucho que no hay una regla anotada') && (await page.$$('#v-ajustes .hist-b')).length === 2, 'sin regla reciente: sigue habiendo historial (2 reglas)');

  // --- 6) la regla de un hueco largo se sigue marcando
  await h.siembra([...H.reglaDe(-200), ...H.reglaDe(-100), ...H.reglaDe(-72), ...H.reglaDe(-44)]);
  await irCalculo();
  H.ok((await page.$$eval('#v-ajustes ul.hist-r > li', l => l.map(x => x.textContent))).some(x => x.includes('¿falta una regla?')), 'un hueco de 100 días se marca «¿falta una regla?»');

  // --- 7) 320 px y modo oscuro: sin desborde
  await page.setViewportSize({ width: 320, height: 640 });
  await h.siembra(H.cuatroCiclos());
  await irCalculo();
  const r = await page.evaluate(() => ({ sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), cw: document.documentElement.clientWidth }));
  H.ok(r.sw <= r.cw, '320 px: Cómo se calcula (con historial) no desborda', r);
  await page.emulateMedia({ colorScheme: 'dark' }); await esperar(150);
  const colores = await page.$eval('#v-ajustes .hist-b', b => { const c = getComputedStyle(b); return { color: c.color, bg: getComputedStyle(document.body).backgroundColor }; });
  H.ok(colores.color !== colores.bg, 'modo oscuro: el texto de las filas no es del color del fondo', colores);
  await page.screenshot({ path: H.SHOT + '91-calculo-historial-oscuro.png', fullPage: true });

  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
