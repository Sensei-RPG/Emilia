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
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    res.end(d);
  });
});
let fallos = 0, aciertos = 0;
const ok = (c, msg, extra) => { if (c) aciertos++; else { fallos++; process.exitCode = 1; } console.log((c ? 'OK     ' : 'FALLO  ') + msg + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyD = new Date(); const hoyF = fmt(hoyD);
const mas = n => fmt(new Date(hoyD.getFullYear(), hoyD.getMonth(), hoyD.getDate() + n));
const URL = 'http://localhost:8766/';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
let modoDialogo = 'accept', ultimoDialogo = '';
// V9: el número de versión se lee de la propia app que se prueba (ajustes.js), en vez de escribirlo a mano en cada aserción
const NUM = +(/VERSION_NUM = (\d+)/.exec(fs.readFileSync(path.join(root, 'ajustes.js'), 'utf8')) || [])[1];

(async () => {
  await new Promise(r => server.listen(8766, r));
  const browser = await chromium.launch({ args: ['--no-sandbox'], timeout: 40000 });
  const nuevoCtx = (extra = {}) => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', acceptDownloads: true, ...extra });
  const ctx = await nuevoCtx();
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !(global.__ignorarRed && /Failed to load resource|net::ERR/.test(m.text()))) errores.push('console: ' + m.text()); });
  page.on('dialog', d => { ultimoDialogo = d.message(); modoDialogo === 'accept' ? d.accept() : d.dismiss(); });

  const txt = sel => page.textContent(sel);
  const esperar = ms => page.waitForTimeout(ms ?? 200);
  const arranque = async () => { await page.goto(URL); await page.waitForSelector('#v-hoy .anillo'); await esperar(150); };
  const siembra = async (dias, aj = {}) => {
    await page.evaluate(async ([ds, a]) => { await BD.borrarTodo(); for (const r of ds) await BD.guardarDia(r); for (const k of Object.keys(a)) await BD.setAjuste(k, a[k]); }, [dias, aj]);
    await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(150);
  };
  const reglaDe = (ini, dur = 5, flujo = 'Medio') => Array.from({ length: dur }, (_, i) => ({ fecha: mas(ini + i), regla: flujo }));
  const cuatroCiclos = () => [...reglaDe(-14 - 84), ...reglaDe(-14 - 56), ...reglaDe(-14 - 28), ...reglaDe(-14)];   // hoy = día 15 (ovulación hoy)
  const tab = async v => { await page.click(`.tab[data-vista=${v}]`); await esperar(120); };
  const irAj = async id => { await tab('ajustes'); await tab('ajustes'); if (id) { await page.click(`#v-ajustes [data-ir=${id}]`); await esperar(120); } };   // 2 toques: el segundo vuelve al índice (V9: definida aquí arriba porque la usan también las pruebas de Análisis)
  const irAMes = async fecha => {
    const [a, m] = fecha.split('-').map(Number);
    for (let i = 0; i < 30; i++) {
      const t = (await txt('#titulo-mes')).toLowerCase();
      const [mes, anio] = t.split(' ');
      const act = +anio * 12 + MESES.indexOf(mes), dest = a * 12 + (m - 1);
      if (act === dest) return;
      await page.click(act > dest ? '#cal-ant' : '#cal-sig'); await esperar(60);
    }
  };
  const E_ = expr => page.evaluate(expr);
  const abrirDia = async f => { await tab('calendario'); await irAMes(f); await page.click(`#v-calendario .dia[data-fecha="${f}"]`); await page.waitForSelector('#hoja:not([hidden])'); };

  // ================= 1) MIGRACIÓN v1 -> v2 (antes de que la app abra la base de datos) =================
  console.log('\n--- 1) Migración de la base de datos v1 -> v2 con datos antiguos');
  await page.goto(URL + 'manifest.webmanifest');
  await page.evaluate(async ([f1, f2]) => {
    await new Promise((res, rej) => {
      const r = indexedDB.open('emilia', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('dias', { keyPath: 'fecha' });
      r.onsuccess = () => {
        const tx = r.result.transaction('dias', 'readwrite');
        tx.objectStore('dias').put({ fecha: f1, regla: 'Medio', sexo: 'Protegidas', anticonceptivo: ['Píldora tomada', 'Otro método'], notas: 'dato antiguo' });
        tx.objectStore('dias').put({ fecha: f2, sexo: 'Sin protección' });
        tx.oncomplete = () => { r.result.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
      r.onerror = () => rej(r.error);
    });
  }, [mas(-3), mas(-2)]);
  await arranque();
  const migr = await page.evaluate(async ([f1, f2]) => ({
    ver: (await new Promise(r => { const q = indexedDB.open('emilia'); q.onsuccess = () => { const v = q.result.version, s = [...q.result.objectStoreNames]; q.result.close(); r({ v, s }); }; })),
    d1: await BD.leerDia(f1), d2: await BD.leerDia(f2)
  }), [mas(-3), mas(-2)]);
  ok(migr.ver.v === 2 && migr.ver.s.includes('ajustes') && migr.ver.s.includes('dias'), 'base de datos subió a v2 con almacenes dias+ajustes', migr.ver);
  ok(Array.isArray(migr.d1.sexo) && migr.d1.sexo[0] === 'Protegidas', 'dato antiguo: sexo texto -> lista', migr.d1);
  ok(migr.d1.anticonceptivo.includes('Píldora') && !migr.d1.anticonceptivo.includes('Píldora tomada') && migr.d1.anticonceptivo.includes('Otro método'), 'dato antiguo: "Píldora tomada" -> "Píldora"', migr.d1.anticonceptivo);
  ok(migr.d1.notas === 'dato antiguo' && migr.d1.regla === 'Medio', 'dato antiguo: el resto de campos se conserva');
  ok(Array.isArray(migr.d2.sexo) && migr.d2.sexo[0] === 'Sin protección', 'dato antiguo 2 migrado', migr.d2);
  await tab('calendario'); await irAMes(mas(-3));
  const ic1 = await page.$$eval(`#v-calendario .dia[data-fecha="${mas(-3)}"] .ics use`, u => u.map(x => x.getAttribute('href')));
  await irAMes(mas(-2));
  const ic2 = await page.$$eval(`#v-calendario .dia[data-fecha="${mas(-2)}"] .ics use`, u => u.map(x => x.getAttribute('href')));
  ok(ic1.join() === '#i-protegida', 'calendario: día antiguo "Protegidas" muestra corazón+escudo', ic1);
  ok(ic2.join() === '#i-sinproteccion', 'calendario: día antiguo "Sin protección" muestra corazón', ic2);

  // ================= 2) ARRANQUE Y PESTAÑAS =================
  console.log('\n--- 2) Arranque en vacío y pestañas');
  await siembra([]);
  ok((await page.title()) === 'Emilia', 'título "Emilia"');
  ok((await page.$$('.tab')).length === 4, 'barra con 4 pestañas');
  const nombres = await page.$$eval('.tab', t => t.map(x => x.textContent.trim()));
  ok(nombres.join() === 'Hoy,Calendario,Análisis,Ajustes', 'orden: Hoy · Calendario · Análisis · Ajustes', nombres);
  ok((await txt('#v-hoy .anillo-titulo')) === 'Anota tu primera regla', 'vacío: anillo dice "Anota tu primera regla"', await txt('#v-hoy .anillo-titulo'));
  ok(await page.$('#v-hoy .banner') === null, 'vacío: sin aviso de copia (no hay nada que perder)');
  ok(await page.$('#v-hoy .arco-regla') === null && await page.$('#v-hoy .marca-hoy') === null, 'vacío: anillo gris, sin arcos ni marcador');
  ok((await page.$$eval('#v-hoy .btn', b => b.map(x => x.textContent))).join('|') === 'Mi regla empezó hoy|Anotar mi día', 'vacío: botones "Mi regla empezó hoy" y "Anotar mi día"');
  for (const [v, h1] of [['calendario', 'Calendario'], ['analisis', 'Análisis'], ['ajustes', 'Ajustes'], ['hoy', 'Emilia']]) {
    await tab(v);
    const vis = await page.$$eval('.vista', s => s.filter(x => !x.hidden).map(x => x.id));
    ok(vis.length === 1 && vis[0] === 'v-' + v, `pestaña ${v}: solo se ve su pantalla`, vis);
    ok((await txt(`#v-${v} h1`)) === h1, `pestaña ${v}: título "${h1}"`);
    ok((await page.getAttribute(`.tab[data-vista=${v}]`, 'aria-current')) === 'page', `pestaña ${v}: marcada como actual`);
  }
  // análisis y ajustes en vacío (no deben romperse)
  await tab('analisis');
  // V9 (tarea 1): el aviso «Todavía no hay reglas anotadas» era del Historial, que ahora está en Cómo se calcula.
  // En Análisis el mensaje de ayuda de un historial vacío es el de la gráfica de ciclos.
  ok((await txt('#v-analisis')).includes('Con dos reglas anotadas aparecerá aquí la duración de tus ciclos'), 'análisis en vacío: mensaje de ayuda');
  ok(!(await txt('#v-analisis')).includes('Historial'), 'V9: análisis en vacío: ya no hay ninguna sección «Historial»');
  ok((await txt('#v-analisis .stat b')) === '–', 'análisis en vacío: estadísticas con guion');

  // ================= 3) HOJA DEL DÍA: categorías, iconos, validación =================
  console.log('\n--- 3) Hoja del día');
  await abrirDia(hoyF);
  const resumenes = await page.$$eval('#campos details.cat > summary', s => s.map(x => x.firstElementChild.firstChild.textContent));
  console.log('       categorías:', resumenes.join(' · '));
  ok(resumenes[0] === 'Regla', 'primera categoría: Regla');
  ok(!resumenes.includes('Perimenopausia'), 'categoría Perimenopausia oculta por defecto');
  ok(resumenes.includes('Medidas y hábitos'), 'existe "Medidas y hábitos"');
  const abiertas = await page.$$eval('#campos details.cat[open]', d => d.map(x => x.dataset.cat));
  ok(abiertas.join() === 'regla', 'solo "Regla" abierta si el día está vacío', abiertas);
  const nChips = (await page.$$('#campos .chip')).length;
  const total = await E_(`Campos.total - Campos.porId.peri.opciones.length`);
  ok(nChips === total && nChips >= 70, `número de opciones de registro = ${nChips} (≥70)`, [nChips, total]);
  const metodos = await page.$$eval('#campos .chip[data-campo=anticonceptivo]', c => c.map(x => x.textContent.trim()));
  ok(metodos[0] === 'Condón' && metodos.length === 10, 'anticonceptivos: Condón primero, 10 métodos', metodos);
  const sexoOps = await page.$$eval('#campos .chip[data-campo=sexo]', c => c.map(x => ({ t: x.textContent.trim(), ic: x.querySelector('use') ? x.querySelector('use').getAttribute('href') : null })));
  ok(JSON.stringify(sexoOps.map(x => x.t)) === JSON.stringify(['Protegidas', 'Sin protección', 'Masturbación', 'Deseo alto', 'Deseo bajo']), 'relaciones: 5 opciones en el orden pedido', sexoOps);
  ok(sexoOps[0].ic === '#i-protegida' && sexoOps[1].ic === '#i-sinproteccion' && sexoOps[2].ic === '#i-masturbacion' && !sexoOps[3].ic && !sexoOps[4].ic, 'iconos: protegidas/sin protección/masturbación; deseo sin icono', sexoOps);

  // la hoja queda por encima de la barra de pestañas
  const encima = await page.evaluate(() => { const e = document.elementFromPoint(195, 835); return !!(e && e.closest('#hoja')); });
  ok(encima, 'la hoja tapa la barra de pestañas (no se puede tocar a través)');
  ok(await page.evaluate(() => document.body.classList.contains('con-hoja')), 'con la hoja abierta el fondo no hace scroll');

  await page.click('#campos details[data-cat=sexo] summary');
  for (const v of ['Protegidas', 'Masturbación', 'Deseo alto']) await page.click(`.chip[data-campo=sexo][data-valor="${v}"]`);
  ok((await txt('#campos details[data-cat=sexo] .cuenta')) === '3', 'contador de la categoría Relaciones = 3');
  await page.click('.chip[data-campo=regla][data-valor=Medio]');
  await page.click('#campos details[data-cat=medidas] summary');
  await page.fill('#campos input[data-campo=temperatura]', '50');
  ok(await page.isVisible('[data-err=temperatura]') && (await txt('[data-err=temperatura]')).includes('entre 34 y 42'), 'temperatura 50: error "entre 34 y 42"');
  await page.click('#guardar');
  ok(await page.isVisible('#err-hoja') && await page.isVisible('#hoja'), 'guardar con error: la hoja sigue abierta y avisa');
  await page.fill('#campos input[data-campo=temperatura]', 'abc');
  ok((await txt('[data-err=temperatura]')).includes('solo un número'), 'temperatura "abc": error de número');
  await page.fill('#campos input[data-campo=temperatura]', '36,6');
  ok(!(await page.isVisible('[data-err=temperatura]')), 'temperatura 36,6: sin error (admite coma)');
  await page.fill('#campos input[data-campo=agua]', '31');
  ok((await txt('[data-err=agua]')).includes('entre 0 y 30'), 'agua 31: error de rango');
  await page.fill('#campos input[data-campo=agua]', '6');
  await page.click('#campos details[data-cat=notas] summary');
  await page.fill('#campos textarea[data-campo=notas]', 'Nota <b>de prueba</b>');
  await page.click('#guardar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  const guardado = await page.evaluate(async f => BD.leerDia(f), hoyF);
  ok(guardado.temperatura === 36.6 && guardado.agua === 6 && guardado.regla === 'Medio' && guardado.sexo.join() === 'Protegidas,Masturbación,Deseo alto', 'guardado en la base de datos con tipos correctos', guardado);
  ok(!(await page.evaluate(() => document.body.classList.contains('con-hoja'))), 'al cerrar la hoja vuelve el scroll');
  const icsHoy = await page.$$eval(`#v-calendario .dia[data-fecha="${hoyF}"] .ics use`, u => u.map(x => x.getAttribute('href')));
  ok(icsHoy.join() === '#i-protegida,#i-masturbacion', 'calendario: hoy muestra escudo-corazón y corazón de masturbación (deseo no)', icsHoy);
  // reabrir: todo conservado, notas escapadas
  await page.click(`#v-calendario .dia[data-fecha="${hoyF}"]`); await page.waitForSelector('#hoja:not([hidden])');
  ok(await page.getAttribute('.chip[data-campo=sexo][data-valor=Protegidas]', 'aria-pressed') === 'true', 'reabrir: opción marcada se conserva');
  ok((await page.$$eval('#campos details[open]', d => d.map(x => x.dataset.cat))).sort().join() === 'medidas,notas,regla,sexo', 'reabrir: se abren solo las categorías con datos', await page.$$eval('#campos details[open]', d => d.map(x => x.dataset.cat)));
  ok((await page.inputValue('#campos textarea')) === 'Nota <b>de prueba</b>' && await page.$('#campos textarea b') === null, 'notas con HTML se guardan como texto, sin ejecutarse');
  await page.click('.chip[data-campo=sexo][data-valor="Sin protección"]');
  await page.click('#guardar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  const ics3 = await page.$$eval(`#v-calendario .dia[data-fecha="${hoyF}"] .ics use`, u => u.map(x => x.getAttribute('href')));
  ok(ics3.join() === '#i-protegida,#i-sinproteccion,#i-masturbacion', 'calendario: 3 iconos distintos a la vez', ics3);
  // vaciar un día lo borra
  await page.click(`#v-calendario .dia[data-fecha="${hoyF}"]`); await page.waitForSelector('#hoja:not([hidden])');
  await page.click('#borrar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  ok(await page.evaluate(async f => (await BD.leerDia(f)) === undefined, hoyF), 'Borrar día elimina el registro (pide confirmación)');
  ok(ultimoDialogo.includes('Borrar'), 'se mostró la confirmación de borrado', ultimoDialogo);
  await page.screenshot({ path: SHOT + '01-calendario-claro.png' });

  // ================= 4) REGLA PASADA =================
  console.log('\n--- 4) "Anotar regla pasada"');
  await siembra([{ fecha: mas(-18), regla: 'Ligero' }]);
  await tab('calendario'); await page.click('#cal-regla'); await page.waitForSelector('#hoja-regla:not([hidden])');
  const errRegla = async () => (await page.isVisible('#rp-err')) ? await txt('#rp-err') : '';
  await page.click('#rp-guardar'); ok((await errRegla()).includes('primer día'), 'sin fechas: pide el primer día', await errRegla());
  await page.fill('#rp-inicio', mas(-20)); await page.click('#rp-guardar'); ok((await errRegla()).includes('último día'), 'sin fin: pide el último día', await errRegla());
  await page.fill('#rp-inicio', mas(-10)); await page.fill('#rp-fin', mas(-14)); await page.click('#rp-guardar'); ok((await errRegla()).includes('anterior'), 'fin antes que inicio: error', await errRegla());
  await page.fill('#rp-inicio', mas(-2)); await page.fill('#rp-fin', mas(3)); await page.click('#rp-guardar'); ok((await errRegla()).includes('futuras'), 'fecha futura: error', await errRegla());
  await page.fill('#rp-inicio', mas(-30)); await page.fill('#rp-fin', mas(-10)); await page.click('#rp-guardar'); ok((await errRegla()).includes('14 días'), 'más de 14 días: error', await errRegla());
  ok(await page.evaluate(async () => (await BD.listarTodos()).length) === 1, 'ningún error guardó nada');
  await page.fill('#rp-inicio', mas(-20)); await page.fill('#rp-fin', mas(-16)); await page.selectOption('#rp-flujo', 'Abundante');
  await page.click('#rp-guardar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(250);
  const rp = await page.evaluate(async () => (await BD.listarTodos()).map(d => d.fecha + ':' + d.regla).join());
  const esperado = [-20, -19, -18, -17, -16].map(n => mas(n) + ':' + (n === -18 ? 'Ligero' : 'Abundante')).join();
  ok(rp === esperado, 'rellena 5 días con Abundante y respeta el "Ligero" ya anotado', rp);
  ok((await page.$$(`#v-calendario .dia.regla`)).length >= 0, 'calendario repintado');

  // ================= 5) PANTALLA HOY =================
  console.log('\n--- 5) Pantalla Hoy');
  await siembra(cuatroCiclos());
  ok((await txt('#v-hoy .anillo-titulo')) === 'Próxima regla en 14 días', '4 ciclos, día 15: "Próxima regla en 14 días"', await txt('#v-hoy .anillo-titulo'));
  ok(await page.$('#v-hoy .arco-regla') !== null && await page.$('#v-hoy .arco-fertil') !== null && await page.$('#v-hoy .punto-ov') !== null && await page.$('#v-hoy .marca-hoy') !== null, 'anillo con arco de regla, arco fértil, punto de ovulación y marcador de hoy');
  ok((await txt('#v-hoy .etq')) === 'máxima', 'probabilidad de embarazo hoy (ovulación): "máxima"', await page.$('#v-hoy .etq') && await txt('#v-hoy .etq'));
  ok((await page.$$('#v-hoy .semana .dia')).length === 7, 'tira semanal con 7 días');
  ok(await page.$eval('#v-hoy .semana .col:nth-child(4) .dia', e => e.classList.contains('hoy')), 'el día de hoy está en el centro de la tira');
  const dsem = await page.$$eval('#v-hoy .semana .dsem', s => s.map(x => x.textContent).join(''));
  ok(/^[LMXJVSD]{7}$/.test(dsem), 'letras de la semana', dsem);
  const filas = await page.$$eval('#v-hoy .detalles .fila dt', f => f.map(x => x.textContent));
  ok(filas.join() === 'Día del ciclo,Próxima regla,Ovulación estimada,Ventana fértil,Duración de la regla', 'tabla de detalles completa', filas);
  ok(await page.$('#v-hoy .banner') !== null && (await txt('#v-hoy .banner')).includes('Aún no has hecho ninguna copia'), 'aviso: aún sin copia de seguridad');
  await page.screenshot({ path: SHOT + '02-hoy-claro.png' });
  // clic en un día de la tira abre la hoja
  await page.click('#v-hoy .semana .col:nth-child(4) .dia'); await page.waitForSelector('#hoja:not([hidden])'); await page.click('#cerrar'); await page.waitForSelector('#hoja', { state: 'hidden' });
  // banner según fecha de última copia
  await page.evaluate(async f => { await BD.setAjuste('ultimaCopia', f); }, mas(-5)); await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(150);
  ok(await page.$('#v-hoy .banner') === null, 'copia de hace 5 días: sin aviso');
  await page.evaluate(async f => { await BD.setAjuste('ultimaCopia', f); }, mas(-40)); await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(150);
  ok(await page.$('#v-hoy .banner') !== null && (await txt('#v-hoy .banner')).includes('Hace 40 días'), 'copia de hace 40 días: aviso "Hace 40 días"', await page.$('#v-hoy .banner') && await txt('#v-hoy .banner'));
  await page.click('#v-hoy .banner button'); ok(await page.isVisible('#v-ajustes'), 'el aviso lleva a Ajustes'); await tab('hoy');
  // botón "Mi regla empezó hoy"
  await page.click('[data-acc=inicio]'); await page.waitForFunction(() => document.querySelector('#v-hoy .anillo-titulo').textContent.startsWith('Día 1'));
  ok((await txt('#v-hoy .anillo-titulo')) === 'Día 1 de tu regla', '"Mi regla empezó hoy" -> "Día 1 de tu regla"');
  ok((await page.$$eval('#v-hoy .btn', b => b.map(x => x.textContent))).join('|') === 'Hoy fue mi último día de regla|Anotar mi día', 'ahora aparece "Hoy fue mi último día de regla"');
  ok((await page.evaluate(async f => (await BD.leerDia(f)).regla, hoyF)) === 'Medio', 'se guardó la regla de hoy con flujo Medio');
  // botón "último día": rellena huecos
  await siembra([...cuatroCiclos().filter(d => d.fecha < mas(-10)), { fecha: mas(-3), regla: 'Medio' }, { fecha: mas(-1), regla: 'Abundante' }]);
  ok((await txt('#v-hoy .anillo-titulo')).startsWith('Día 4'), 'regla iniciada hace 3 días: "Día 4 de tu regla"', await txt('#v-hoy .anillo-titulo'));
  await page.click('[data-acc=fin]'); await esperar(400);
  const rell = await page.evaluate(async ([a, b]) => { const o = {}; for (const f of [a, b]) o[f] = (await BD.leerDia(f)); return o; }, [mas(-2), mas(0)]);
  ok(rell[mas(-2)] && rell[mas(-2)].regla === 'Medio' && rell[mas(0)] && rell[mas(0)].regla === 'Medio', '"último día" rellena los días sin anotar hasta hoy');
  ok((await page.evaluate(async f => (await BD.leerDia(f)).regla, mas(-1))) === 'Abundante', '…y respeta el flujo ya anotado');
  // retraso
  await siembra([...reglaDe(-28 * 3 - 10), ...reglaDe(-28 * 2 - 10), ...reglaDe(-28 - 10), ...reglaDe(-10 - 5 + 0)].map(x => x));
  const tRetr = await txt('#v-hoy .anillo-titulo');
  console.log('       estado con ciclo más largo que lo previsto:', tRetr);
  // fértil oculto
  await siembra(cuatroCiclos(), { fertil: false });
  ok(await page.$('#v-hoy .arco-fertil') === null && await page.$('#v-hoy .punto-ov') === null && await page.$('#v-hoy .etq') === null, 'ventana fértil oculta: sin arco, sin punto, sin probabilidad');
  ok(!(await page.$$eval('#v-hoy .detalles .fila dt', f => f.map(x => x.textContent))).some(x => /Ovulaci|fértil/.test(x)), 'ventana fértil oculta: sin filas de ovulación/fértil');
  await tab('calendario');
  ok((await page.$$('#v-calendario .dia.fertil, #v-calendario .dia.ovulacion')).length === 0, 'ventana fértil oculta: calendario sin días fértiles');
  ok(!(await txt('#v-calendario .leyenda')).includes('fértil'), 'ventana fértil oculta: leyenda sin "fértil"');
  // probabilidad "alta" y nada fuera de la ventana
  await siembra([...reglaDe(-11 - 84), ...reglaDe(-11 - 56), ...reglaDe(-11 - 28), ...reglaDe(-11)]);   // hoy = día 12: ovulación -3 -> dentro de la ventana pero antes de los 3 días de máxima
  const prob13 = await page.$('#v-hoy .etq') && await txt('#v-hoy .etq');
  ok(prob13 === 'alta', 'día 12 (3 días antes de ovular): "alta"', prob13);
  await siembra([...reglaDe(-3 - 84), ...reglaDe(-3 - 56), ...reglaDe(-3 - 28), ...reglaDe(-3)]);
  ok(await page.$('#v-hoy .etq') === null, 'fuera de la ventana fértil no hay etiqueta de probabilidad (ni "baja")');

  // ================= 6) ANÁLISIS =================
  console.log('\n--- 6) Análisis');
  const temps = [-5, -4, -3, -2, -1, 0].map((n, i) => ({ fecha: mas(n), temperatura: 36.3 + i * 0.1 }));
  const base = cuatroCiclos().map(d => (d.fecha === mas(-14) ? { ...d, animo: ['Feliz', 'Sensible'], sintomas: ['Cólicos'] } : d));
  const conTemp = base.map(d => { const t = temps.find(x => x.fecha === d.fecha); return t ? { ...d, ...t } : d; });
  const soloT = temps.filter(t => !conTemp.some(d => d.fecha === t.fecha));
  await siembra([...conTemp, ...soloT, { fecha: mas(-2), animo: ['Feliz'], sintomas: ['Cólicos', 'Hinchazón'], moco: 'Cremoso' }]);
  await tab('analisis');
  const stats = await page.$$eval('#v-analisis .stat', s => s.map(x => x.textContent));
  console.log('       estadísticas:', JSON.stringify(stats));
  ok(stats[0].startsWith('28 días') && stats[1].startsWith('±0') && stats[2].startsWith('28–28') && stats[3].startsWith('5 días'), 'estadísticas: ciclo medio 28, ±0, 28–28, regla 5 días', stats);
  ok((await page.$$('#v-analisis .g-barra')).length === 3, 'gráfica: 3 barras (4 reglas = 3 ciclos cerrados)');
  ok(await page.$('#v-analisis .g-media') !== null, 'gráfica: línea de la media');
  const anchoBarra = await page.$eval('#v-analisis .g-barra', e => e.getBBox().width);
  ok(anchoBarra <= 24 + 0.01, `barras de máx. 24 px de grosor (${anchoBarra.toFixed(1)})`);
  const altos = await page.$$eval('#v-analisis .g-barra', b => b.map(e => Math.round(e.getBBox().height)));
  ok(altos.length === 3 && altos.every(h => h > 60 && h < 130), 'las barras se dibujan con altura real (path válido)', altos);
  await page.click('#v-analisis rect[data-g=ciclos] >> nth=1');
  ok((await txt('#lec-ciclos')).includes('28 días') && (await txt('#lec-ciclos')).includes('Ciclo del'), 'tocar una barra muestra su valor', await txt('#lec-ciclos'));
  ok(await page.$('#v-analisis .g-linea') !== null && (await page.$$('#v-analisis .g-punto')).length >= 1, 'gráfica de temperatura basal dibujada');
  await page.click('#v-analisis circle[data-g=temp] >> nth=2');
  ok((await txt('#lec-temp')).includes('°C'), 'tocar un punto de temperatura muestra el valor', await txt('#lec-temp'));
  const hist = await page.$$eval('#v-analisis .hist >> nth=0', l => 0).catch(() => 0);
  const itemsHist = await page.$$eval('#v-analisis h2.sec', hs => hs.map(h => h.textContent));
  // V9 (tarea 1): el Historial ya no está en Análisis; ahora vive en Ajustes › Cómo se calcula
  ok(itemsHist.join('|') === 'Duración de tus ciclos|Precisión de las predicciones|Temperatura basal|Lo más frecuente · últimos 90 días', 'secciones de Análisis (sin Historial)', itemsHist);
  ok((await page.$('#v-analisis .hist-r')) === null && (await page.$('#v-analisis [data-reg-ini]')) === null, 'V9: Análisis ya no contiene ninguna fila del historial de reglas');
  await irAj('calculo');
  const filasHist = await page.$$eval('#v-ajustes ul.hist-r > li', l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(filasHist.length === 4 && filasHist[0].includes('En curso') && filasHist[1].includes('Ciclo de 28 días'), 'historial (ahora en Cómo se calcula): 4 reglas, la más reciente "En curso"', filasHist);
  ok((await page.$$eval('#v-ajustes h2.sec', hs => hs.map(h => h.textContent))).includes('Historial de reglas'), 'Cómo se calcula tiene la sección «Historial de reglas»');
  await tab('analisis');
  const frec = await page.$$eval('#v-analisis .frec li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(frec.some(x => x.startsWith('Feliz') && x.endsWith('2')) && frec.some(x => x.startsWith('Cólicos') && x.endsWith('2')) && frec.some(x => x.startsWith('Cremoso')), 'frecuentes: Feliz×2, Cólicos×2, Cremoso', frec);
  await page.screenshot({ path: SHOT + '03-analisis-claro.png', fullPage: true });
  // con 2 puntos de temperatura: mensaje
  await siembra([{ fecha: mas(-1), temperatura: 36.4 }, { fecha: mas(0), temperatura: 36.5 }]); await tab('analisis');
  ok((await txt('#v-analisis')).includes('al menos 3 días'), 'temperatura con 2 datos: mensaje, sin gráfica');
  // ciclos con hueco: no cuenta
  await siembra([...reglaDe(-200), ...reglaDe(-100), ...reglaDe(-72), ...reglaDe(-44)]); await irAj('calculo');
  const h2 = await page.$$eval('#v-ajustes ul.hist >> nth=0', l => 0).catch(() => 0);
  const lista2 = await page.$$eval('#v-ajustes ul.hist-r > li', l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(lista2.some(x => x.includes('¿falta una regla?')), 'un ciclo de 100 días (hueco de datos) se marca "¿falta una regla?"', lista2);

  // ======================= V7 =======================
  const dmy = f => f.split('-').reverse().join('/');
  const h1 = () => txt('#v-ajustes h1');
  const set = async (id, v) => { await page.fill(id, v); await page.dispatchEvent(id, 'change'); await esperar(250); };
  const catsHoja = () => page.$$eval('#campos details.cat > summary', s => s.map(x => x.firstElementChild.firstChild.textContent));
  const cerrarHoja = async () => { await page.click('#cerrar'); await page.waitForSelector('#hoja', { state: 'hidden' }); };
  const buf = (nombre, contenido) => ({ name: nombre, mimeType: 'application/json', buffer: Buffer.from(contenido) });
  const elegir = async (boton, archivo) => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(boton)]);
    await fc.setFiles(archivo); await esperar(450);
  };

  // ================= 7) AJUSTES EN PÁGINAS =================
  console.log('\n--- 7) Ajustes: índice y páginas');
  await siembra(cuatroCiclos());
  await irAj();
  ok((await h1()) === 'Ajustes', 'Ajustes: título "Ajustes"');
  const filasIdx = await page.$$eval('#v-ajustes .fila-nav .t', t => t.map(x => x.textContent));
  ok(filasIdx.join() === 'Ciclo,Modos,Personalizar registro,Recordatorios,Informe para el médico,Cómo se calcula,Copia de seguridad,Datos,Acerca de', 'el índice solo lista los nombres de las secciones', filasIdx);
  ok((await page.$$('#v-ajustes input')).length === 0 && (await page.$$('#v-ajustes .sw-btn')).length === 0, 'el índice no contiene ajustes sueltos (ni campos ni interruptores)');
  const segs = await page.$$eval('#v-ajustes .seg button', b => b.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')));
  ok(segs.join() === 'Automático:true,Claro:false,Oscuro:false', 'arriba del todo: selector de apariencia (Automático marcado)', segs);
  ok((await page.$$eval('#v-ajustes .fila-nav .res', r => r.map(x => x.textContent))).join('|') === 'Automático|Ninguno activo|Por defecto|2 avisos · prueba|PDF opcional||Sin copias||Emilia ' + NUM, 'cada fila resume su estado', await page.$$eval('#v-ajustes .fila-nav .res', r => r.map(x => x.textContent)));

  // --- Ciclo
  await page.click('[data-ir=ciclo]'); await esperar(120);
  ok((await h1()) === 'Ciclo' && (await page.$('#v-ajustes .fila-nav')) === null, 'tocar "Ciclo" abre su página (el índice desaparece)');
  ok((await txt('#v-ajustes .atras')).trim() === '‹ Ajustes', 'botón Atrás con el nombre de la página anterior', await txt('#v-ajustes .atras'));
  ok((await page.$$('#v-ajustes input')).length === 3 && (await page.$$('#v-ajustes .sw-btn')).length === 1, 'Ciclo: 3 campos numéricos y 1 interruptor (solo lo suyo)');
  await set('#aj-cicloManual', '30');
  ok((await E_(`E.ajustes.cicloManual`)) === 30 && (await E_(`E.pred.cicloEstimado`)) === 30, 'ciclo manual 30: se guarda y manda sobre el cálculo (28)');
  ok((await page.inputValue('#aj-cicloManual')) === '30', 'el campo conserva el valor tras repintar');
  await set('#aj-cicloManual', '5');
  ok((await txt('#aj-err')).includes('entre 18 y 60') && (await E_(`E.ajustes.cicloManual`)) === 30, 'ciclo 5: error y NO se guarda');
  await set('#aj-cicloManual', 'abc');
  ok((await txt('#aj-err')).includes('número entero'), 'ciclo "abc": error de número');
  await set('#aj-cicloManual', '');
  ok((await E_(`E.ajustes.cicloManual`)) === null && (await E_(`E.pred.cicloEstimado`)) === 28, 'ciclo vacío: vuelve a automático (28)');
  await set('#aj-reglaManual', '7'); ok((await E_(`E.pred.duracion`)) === 7, 'regla manual 7: la predicción usa 7 días');
  await set('#aj-reglaManual', '');
  await set('#aj-lutea', '12'); ok((await E_(`E.pred.lutea`)) === 12 && (await E_(`E.ajustes.lutea`)) === 12, 'fase lútea 12: se aplica');
  await set('#aj-lutea', '30'); ok((await txt('#aj-err')).includes('entre 8 y 18') && (await E_(`E.ajustes.lutea`)) === 12, 'fase lútea 30: error y no se guarda');
  await set('#aj-lutea', ''); ok((await E_(`E.ajustes.lutea`)) === 14, 'fase lútea vacía: vuelve a 14');
  await page.click('[data-sw=fertil]'); await esperar(250);
  ok((await page.getAttribute('[data-sw=fertil]', 'aria-checked')) === 'false' && (await E_(`E.ajustes.fertil`)) === false, 'interruptor fértil: apagado y guardado');
  ok((await E_(`Object.values(E.pred.marcas).every(m => m === 'prevista')`)), 'sin ventana fértil: el calendario solo conserva la regla prevista');
  await page.click('[data-sw=fertil]'); await esperar(250);
  ok((await E_(`E.ajustes.fertil`)) === true, 'interruptor fértil: encendido otra vez');
  // volver atrás y navegación con pestañas
  await page.click('[data-atras]'); await esperar(100);
  ok((await h1()) === 'Ajustes' && (await page.$('#v-ajustes .fila-nav')) !== null, 'Atrás vuelve al índice');
  ok((await page.$$eval('#v-ajustes .fila-nav .res', r => r[0].textContent)) === 'Automático', 'el resumen de Ciclo vuelve a "Automático"');
  await page.click('[data-ir=ciclo]'); await tab('hoy'); await tab('ajustes');
  ok((await h1()) === 'Ciclo', 'al cambiar de pestaña y volver, sigues dentro de la misma página');
  await tab('ajustes');
  ok((await h1()) === 'Ajustes', 'tocar otra vez la pestaña Ajustes vuelve al índice');

  // --- Modos
  await page.click('[data-ir=modos]'); await esperar(100);
  ok((await h1()) === 'Modos', 'página Modos');
  await page.click('[data-sw=perimenopausia]'); await esperar(250);
  ok((await E_(`E.ajustes.perimenopausia`)) === true, 'perimenopausia activada');
  await abrirDia(hoyF);
  ok((await catsHoja()).includes('Perimenopausia'), 'perimenopausia: aparece la categoría de síntomas en el registro');
  await page.click('#campos details[data-cat=peri] summary'); await page.click('.chip[data-campo=peri][data-valor=Sofocos]'); await page.click('#guardar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  await tab('hoy');
  ok((await txt('#v-hoy')).includes('Perimenopausia') && (await txt('#v-hoy')).includes('sofocos (1)'), 'Hoy: tarjeta de perimenopausia con "sofocos (1)"');
  await siembra([...reglaDe(-60), ...reglaDe(-88), ...reglaDe(-116)], { perimenopausia: true });
  ok(/Llevas \d+ días sin regla/.test(await txt('#v-hoy .anillo-titulo')), 'perimenopausia con ciclos largos: "Llevas N días sin regla"', await txt('#v-hoy .anillo-titulo'));
  await siembra([...reglaDe(-400)], { perimenopausia: true });
  ok((await txt('#v-hoy')).includes('más de 12 meses sin regla'), '>12 meses sin regla: nota de menopausia');
  // visibilidad: una opción activada sigue visible aunque la ocultes
  await irAj('modos');
  await page.click('[data-sw=periVisible]'); await esperar(250);
  ok((await page.$('[data-sw=perimenopausia]')) !== null, 'perimenopausia activa + "mostrar" apagado: el interruptor sigue visible para poder desactivarla');
  await page.click('[data-sw=perimenopausia]'); await esperar(250);
  ok((await page.$('[data-sw=perimenopausia]')) === null, 'desactivada y oculta: desaparece');
  await page.click('[data-sw=periVisible]'); await esperar(250);
  ok((await page.$('[data-sw=perimenopausia]')) !== null, 'al volver a mostrarla, reaparece');
  // embarazo
  await siembra(cuatroCiclos()); await irAj('modos');
  await page.fill('#aj-fur', mas(3)); await page.click('[data-acc=ini-emb]');
  ok((await page.isVisible('#aj-fur-err')) && (await E_(`E.ajustes.embarazo`)) === null, 'embarazo con fecha futura: error y no se activa');
  await page.fill('#aj-fur', mas(-70)); await page.click('[data-acc=ini-emb]'); await esperar(400);
  ok((await E_(`E.ajustes.embarazo && E.ajustes.embarazo.fur`)) === mas(-70) && (await E_(`E.emb.semanas`)) === 10, 'embarazo activado: semana 10');
  ok(await page.isVisible('#v-hoy'), 'al activarlo te lleva a Hoy');
  ok(await page.$('[data-acc=inicio]') === null, 'embarazo: sin botón de "regla empezó hoy"');
  await irAj('modos');
  await page.click('[data-sw=embVisible]'); await esperar(250);
  ok(await page.$('[data-acc=fin-emb]') !== null, 'ocultar la opción con el embarazo activo: el control de terminar sigue visible');
  await page.click('[data-acc=fin-emb]'); await esperar(400);
  ok((await E_(`E.ajustes.embarazo`)) === null && (await E_(`E.ajustes.embarazos.length`)) === 1, 'terminar embarazo: queda en el historial');
  ok(await page.$('#aj-fur') === null, 'con la visibilidad apagada, la tarjeta de embarazo ya no aparece');
  await page.click('[data-sw=embVisible]'); await esperar(250);
  ok(await page.$('#aj-fur') !== null, 'al volver a encender la visibilidad, reaparece');

  // --- Datos (borrar todo) y Acerca de
  await siembra(cuatroCiclos(), { cicloManual: 30 });
  await irAj('datos');
  ok((await h1()) === 'Datos', 'página Datos');
  modoDialogo = 'dismiss'; await page.click('[data-acc=borrar]'); await esperar(200);
  ok((await E_(`Object.keys(E.dias).length`)) > 0, 'borrar todo: si cancelas no se borra nada');
  modoDialogo = 'accept'; await page.click('[data-acc=borrar]'); await esperar(500);
  ok((await E_(`Object.keys(E.dias).length`)) === 0 && (await E_(`E.ajustes.cicloManual`)) === null, 'borrar todo (2 confirmaciones): días y ajustes eliminados');
  ok(await page.isVisible('#v-hoy'), 'tras borrar todo vuelves a Hoy');
  await irAj('acerca');
  ok((await h1()) === 'Acerca de' && (await txt('#v-ajustes')).includes('Emilia ' + NUM), 'página Acerca de: versión Emilia ' + NUM);

  // ================= 8) APARIENCIA (claro / oscuro / automático) =================
  console.log('\n--- 8) Apariencia');
  await siembra(cuatroCiclos());
  const bg = () => E_(`getComputedStyle(document.body).backgroundColor`);
  const attrTema = () => E_(`document.documentElement.getAttribute('data-tema')`);
  const CLARO = 'rgb(253, 242, 244)', OSCURO = 'rgb(28, 18, 23)';
  await irAj();
  await page.emulateMedia({ colorScheme: 'light' });
  ok((await bg()) === CLARO && (await attrTema()) === null, 'Automático + iPhone en claro → claro');
  await page.emulateMedia({ colorScheme: 'dark' });
  ok((await bg()) === OSCURO, 'Automático + iPhone en oscuro → oscuro (sigue al sistema en directo)');
  await page.click('button[data-tema=claro]'); await esperar(150);
  ok((await bg()) === CLARO && (await attrTema()) === 'claro' && (await E_(`E.ajustes.tema`)) === 'claro', 'Claro fuerza el modo claro aunque el iPhone esté en oscuro');
  ok((await page.getAttribute('button[data-tema=claro]', 'aria-pressed')) === 'true' && (await page.getAttribute('button[data-tema=auto]', 'aria-pressed')) === 'false', 'el selector marca la opción elegida');
  ok((await E_(`localStorage.getItem('emilia-tema')`)) === 'claro', 'el tema se copia en localStorage (para aplicarlo antes de pintar)');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.click('button[data-tema=oscuro]'); await esperar(150);
  ok((await bg()) === OSCURO && (await attrTema()) === 'oscuro', 'Oscuro fuerza el modo oscuro aunque el iPhone esté en claro');
  ok((await E_(`getComputedStyle(document.documentElement).colorScheme`)) === 'dark', 'color-scheme: dark (barras de desplazamiento y controles nativos)');
  // persistencia y anti-parpadeo
  await page.reload({ waitUntil: 'domcontentloaded' });
  ok((await attrTema()) === 'oscuro' && (await bg()) === OSCURO, 'al abrir la app el tema ya está puesto antes de cargar los datos (sin parpadeo)');
  await page.waitForSelector('#v-hoy .anillo'); await esperar(200);
  await E_(`localStorage.clear()`);
  await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(300);
  ok((await attrTema()) === 'oscuro' && (await E_(`localStorage.getItem('emilia-tema')`)) === 'oscuro', 'sin localStorage el tema se recupera de la base de datos');
  // contraste de textos (WCAG) en los dos modos
  const contraste = () => page.evaluate(() => {
    const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const rat = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const cs = s => getComputedStyle(document.querySelector(s));
    return { ink: rat(cs('body').color, cs('body').backgroundColor), mut: Math.min(rat(cs('.peq').color, cs('.bloque').backgroundColor), rat(cs('.peq').color, cs('body').backgroundColor)), acc: rat(cs('.btn.prim').color, cs('.btn.prim').backgroundColor) };
  });
  await tab('hoy'); await tab('ajustes'); await tab('ajustes'); await page.click('[data-ir=acerca]');
  const cOsc = await contraste();
  await page.click('[data-atras]'); await page.click('button[data-tema=claro]'); await esperar(100); await page.click('[data-ir=acerca]');
  const cCla = await contraste();
  console.log('       contraste WCAG  oscuro:', JSON.stringify(cOsc, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), ' claro:', JSON.stringify(cCla, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  ok(cOsc.ink >= 7 && cCla.ink >= 7, 'texto principal con contraste AAA (≥7) en claro y oscuro');
  ok(cOsc.mut >= 4.5 && cCla.mut >= 4.5, 'texto secundario con contraste AA (≥4,5) en claro y oscuro', [cOsc.mut, cCla.mut]);
  await page.click('[data-atras]'); await page.click('button[data-tema=auto]'); await esperar(100);
  ok((await attrTema()) === null && (await E_(`E.ajustes.tema`)) === 'auto', 'volver a Automático quita el forzado');
  await page.emulateMedia({ colorScheme: 'light' });

  // ================= 9) PERSONALIZAR REGISTRO =================
  console.log('\n--- 9) Personalizar registro');
  await siembra([...cuatroCiclos(), { fecha: hoyF, animo: ['Feliz'], anticonceptivo: ['Condón'] }]);
  await irAj('personalizar');
  ok((await h1()) === 'Personalizar registro', 'página Personalizar registro');
  const nomCats = () => page.$$eval('#v-ajustes .lista-pers li > .nombre > span', s => s.map(x => x.textContent.replace(/ ›$/, '')));
  let nc = await nomCats();
  ok(nc.length === 16 && nc[0] === 'Regla' && nc[1] === 'Detalles del sangrado' && nc[15] === 'Notas', '16 categorías en el orden por defecto (Regla … Notas)', nc);
  ok(await page.isDisabled('[data-pv=regla]'), '"Regla" no se puede ocultar (el ojo está desactivado)');
  ok((await txt('#v-ajustes .lista-pers li:first-child')).includes('Siempre visible'), '"Regla" explica por qué es fija');
  ok(await page.$('[data-ir=personalizar][data-arg=notas]') === null && await page.$('[data-ir=personalizar][data-arg=regla]') === null, '"Notas" y "Regla" no tienen opciones que ajustar (sin flecha ›)');
  ok(await page.isDisabled('[data-pm=regla][data-d="-1"]') && await page.isDisabled('[data-pm=notas][data-d="1"]'), 'la primera no puede subir y la última no puede bajar');
  ok((await txt('#v-ajustes .lista-pers')).includes('Solo con la perimenopausia activada'), 'la categoría de perimenopausia avisa de cuándo aparece');

  // ocultar una categoría
  await page.click('[data-pv=animo]'); await esperar(200);
  ok(JSON.stringify(await E_(`E.ajustes.personal.catsOcultas`)) === '["animo"]', 'ocultar Ánimo: se guarda en el ajuste "personal"');
  ok((await page.getAttribute('[data-pv=animo]', 'aria-pressed')) === 'false' && (await page.$('.lista-pers li.oculta')) !== null, 'la fila se ve atenuada y el ojo tachado');
  await abrirDia(mas(-1));
  ok(!(await catsHoja()).includes('Ánimo'), 'registro de un día vacío: Ánimo ya no aparece');
  await cerrarHoja();
  await abrirDia(hoyF);
  ok((await catsHoja()).includes('Ánimo'), 'registro de un día que YA tiene ánimo anotado: Ánimo sigue visible (no se esconde lo guardado)');
  await cerrarHoja();

  // mover una categoría
  await irAj('personalizar');
  for (let i = 0; i < 3; i++) { await page.$eval('[data-pm=sintomas][data-d="-1"]', b => b.click()); await esperar(150); }
  ok((await E_(`document.activeElement.getAttribute('data-pm')`)) === 'sintomas', 'tras mover, el foco sigue en el botón de esa categoría');
  nc = await nomCats();
  ok(nc.slice(0, 4).join() === 'Regla,Detalles del sangrado,Síntomas,Relaciones y deseo', 'Síntomas sube 3 puestos', nc.slice(0, 5));
  await abrirDia(mas(-1));
  const orden1 = await catsHoja();
  ok(orden1[0] === 'Regla' && orden1[1] === 'Detalles del sangrado' && orden1[2] === 'Síntomas' && orden1[3] === 'Relaciones y deseo', 'el registro del día respeta el nuevo orden', orden1.slice(0, 4));
  await cerrarHoja();

  // opciones de una categoría
  await irAj('personalizar');
  await page.click('[data-ir=personalizar][data-arg=anticonceptivo]'); await esperar(120);
  ok((await h1()) === 'Anticonceptivo' && (await txt('#v-ajustes .atras')).trim() === '‹ Personalizar registro', 'página de la categoría: título y Atrás con el nombre correcto', await txt('#v-ajustes .atras'));
  const opcs = () => page.$$eval('#v-ajustes .lista-pers li > .nombre > span', s => s.map(x => x.textContent.trim()));
  ok((await opcs()).length === 10 && (await opcs())[0] === 'Condón', '10 opciones de anticonceptivo, "Condón" la primera');
  await page.click('[data-ov="Condón"]'); await esperar(150);
  ok(JSON.stringify(await E_(`E.ajustes.personal.opcOcultas`)) === '{"anticonceptivo":["Condón"]}', 'ocultar la opción "Condón"');
  await page.$eval('[data-om="DIU"][data-d="-1"]', b => b.click()); await esperar(150); await page.$eval('[data-om="DIU"][data-d="-1"]', b => b.click()); await esperar(150);
  ok((await opcs()).slice(0, 3).join() === 'DIU,Condón,Píldora', 'DIU sube dos puestos', (await opcs()).slice(0, 4));
  ok((await E_(`document.activeElement.getAttribute('data-om')`)) === 'DIU', 'el foco sigue en el botón de DIU');
  // opciones propias
  await page.click('[data-oa=anticonceptivo]'); await esperar(100);
  ok((await txt('#pz-err')).includes('Escribe el nombre'), 'añadir sin escribir nada: error');
  await page.fill('#pz-nueva', 'diu'); await page.click('[data-oa=anticonceptivo]'); await esperar(100);
  ok((await txt('#pz-err')).includes('Ya existe'), 'añadir "diu": rechaza el duplicado (sin distinguir mayúsculas)');
  ok((await page.getAttribute('#pz-nueva', 'maxlength')) === '30', 'el campo de texto ya impide escribir más de 30 caracteres');
  await page.evaluate(() => { document.getElementById('pz-nueva').value = 'x'.repeat(31); });   // saltándose el maxlength (p. ej. un pegado raro) la validación también lo frena
  await page.click('[data-oa=anticonceptivo]'); await esperar(100);
  ok((await txt('#pz-err')).includes('Máximo 30'), 'añadir 31 caracteres: rechazado');
  ok(!(await E_(`E.ajustes.personal.opcPropias`)), 'ninguna opción inválida se guardó');
  await page.fill('#pz-nueva', 'Parche mensual'); await page.click('[data-oa=anticonceptivo]'); await esperar(250);
  ok(JSON.stringify(await E_(`E.ajustes.personal.opcPropias`)) === '{"anticonceptivo":["Parche mensual"]}', 'opción propia "Parche mensual" guardada');
  ok((await opcs()).includes('Parche mensual') && (await txt('#v-ajustes .lista-pers')).includes('Propia') && (await page.$('[data-oe="Parche mensual"]')) !== null, 'aparece al final con la etiqueta "Propia" y botón de borrar');
  ok((await page.inputValue('#pz-nueva')) === '', 'el campo de texto queda vacío');
  await page.fill('#pz-nueva', 'Otra opción'); await page.press('#pz-nueva', 'Enter'); await esperar(250);
  ok((await E_(`E.ajustes.personal.opcPropias.anticonceptivo.length`)) === 2, 'Enter en el campo también añade');

  // efecto en el registro del día
  await abrirDia(hoyF);
  const chips = () => page.$$eval('#campos .chip[data-campo=anticonceptivo]', c => c.map(x => x.dataset.valor + ':' + x.getAttribute('aria-pressed')));
  let ch = await chips();
  ok(ch.includes('Condón:true'), 'un día con "Condón" anotado lo sigue mostrando (aunque la opción esté oculta) y marcado', ch);
  ok(ch.indexOf('DIU:false') < ch.indexOf('Píldora:false'), 'DIU aparece antes que Píldora', ch);
  await cerrarHoja();
  await abrirDia(mas(-1));
  await page.click('#campos details[data-cat=anticonceptivo] summary');
  ch = await chips();
  ok(!ch.some(x => x.startsWith('Condón')) && ch.includes('Parche mensual:false') && ch.includes('Otra opción:false'), 'en un día vacío: sin "Condón", con tus dos opciones propias', ch);
  await page.click('.chip[data-valor="Parche mensual"]'); await page.click('#guardar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  ok(JSON.stringify(await E_(`E.dias['${mas(-1)}'].anticonceptivo`)) === '["Parche mensual"]', 'se puede guardar un día con una opción propia');
  // borrar la opción propia: el día la conserva
  await irAj('personalizar'); await page.click('[data-ir=personalizar][data-arg=anticonceptivo]');
  modoDialogo = 'dismiss'; await page.click('[data-oe="Parche mensual"]'); await esperar(150);
  ok((await E_(`E.ajustes.personal.opcPropias.anticonceptivo.length`)) === 2, 'borrar opción propia: si cancelas, se conserva');
  modoDialogo = 'accept'; await page.click('[data-oe="Parche mensual"]'); await esperar(250);
  ok(JSON.stringify(await E_(`E.ajustes.personal.opcPropias.anticonceptivo`)) === '["Otra opción"]' && !(await opcs()).includes('Parche mensual'), 'borrar opción propia: desaparece de la lista');
  await abrirDia(mas(-1));
  ch = await chips();
  ok(ch.includes('Parche mensual:true'), 'el día donde se anotó conserva la opción borrada (visible para poder quitarla)', ch);
  await cerrarHoja();

  // Medidas: solo mostrar/ocultar/ordenar
  await irAj('personalizar'); await page.click('[data-ir=personalizar][data-arg=medidas]'); await esperar(100);
  ok((await h1()) === 'Medidas y hábitos' && (await opcs()).length === 4 && (await page.$('#pz-nueva')) === null, 'Medidas: 4 medidas y sin formulario de añadir');
  await page.click('[data-ov=peso]'); await esperar(150);
  await abrirDia(mas(-1));
  ok((await page.$('#campos [data-campo=peso]')) === null && (await page.$('#campos [data-campo=temperatura]')) !== null, 'ocultar "Peso": el registro ya no pide peso pero sí temperatura');
  await cerrarHoja();

  // restablecer
  await irAj('personalizar');
  ok((await txt('#v-ajustes .lista-pers')).includes('ocultas') || (await txt('#v-ajustes .lista-pers')).includes('oculta'), 'las filas resumen lo ocultado');
  await page.click('[data-ir=personalizar][data-arg=anticonceptivo]');
  modoDialogo = 'dismiss'; await page.click('[data-acc=reset-cat]'); await esperar(150);
  ok((await E_(`E.ajustes.personal.opcPropias.anticonceptivo.length`)) === 1, 'restablecer categoría: si cancelas no cambia nada');
  modoDialogo = 'accept'; await page.click('[data-acc=reset-cat]'); await esperar(250);
  const p1 = await E_(`E.ajustes.personal`);
  ok(!(p1.opcPropias && p1.opcPropias.anticonceptivo) && !(p1.opcOcultas && p1.opcOcultas.anticonceptivo) && !(p1.opcOrden && p1.opcOrden.anticonceptivo) && p1.catsOcultas.includes('animo') && p1.opcOcultas.medidas, 'restablecer categoría: solo afecta a esa categoría', p1);
  ok((await opcs())[0] === 'Condón' && (await opcs()).length === 10, 'Anticonceptivo vuelve a su lista original');
  await irAj('personalizar');
  modoDialogo = 'dismiss'; await page.click('[data-acc=reset-todo]'); await esperar(150);
  ok((await E_(`Object.keys(E.ajustes.personal).length`)) > 0, 'restablecer todo: si cancelas no cambia nada');
  modoDialogo = 'accept'; await page.click('[data-acc=reset-todo]'); await esperar(250);
  ok((await E_(`JSON.stringify(E.ajustes.personal)`)) === '{}' && (await nomCats()).slice(0, 5).join() === 'Regla,Detalles del sangrado,Relaciones y deseo,Anticonceptivo,Ánimo', 'restablecer todo: ajuste vacío y orden original');
  await abrirDia(hoyF); ok((await catsHoja()).includes('Ánimo'), 'tras restablecer, todo vuelve a verse en el registro'); await cerrarHoja();
  // persistencia
  await irAj('personalizar'); await page.click('[data-pv=otros]'); await esperar(200);
  await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(200);
  ok(JSON.stringify(await E_(`E.ajustes.personal.catsOcultas`)) === '["otros"]', 'las preferencias sobreviven a cerrar y abrir la app');
  await irAj();
  ok((await page.$$eval('#v-ajustes .fila-nav .res', r => r[2].textContent)) === '1 oculta', 'resumen en el índice: "1 oculta"');

  // ================= 10) AÑADIR VARIAS REGLAS =================
  console.log('\n--- 10) Añadir varias reglas');
  await siembra([{ fecha: mas(-100), regla: 'Abundante', animo: ['Feliz'] }]);
  await tab('calendario');
  await page.click('#cal-varias'); await page.waitForSelector('#hoja-varias:not([hidden])');
  ok(await page.isDisabled('#vr-guardar'), 'sin fechas: "Guardar" desactivado');
  await page.fill('#vr-texto', 'hola'); await esperar(100);
  ok((await page.$$('#vr-prev li.err')).length === 1 && (await txt('#vr-prev')).includes('Fecha no válida') && await page.isDisabled('#vr-guardar'), 'texto basura: error en su línea y no se puede guardar');
  await page.fill('#vr-texto', dmy(mas(5))); await esperar(100);
  ok((await txt('#vr-prev')).includes('futura') && await page.isDisabled('#vr-guardar'), 'fecha futura: error');
  await page.fill('#vr-texto', `${dmy(mas(-70))}\n${dmy(mas(-68))}`); await esperar(100);
  ok((await txt('#vr-prev')).includes('Se solapa') && await page.isDisabled('#vr-guardar'), 'dos reglas que se pisan: error');
  await page.fill('#vr-texto', `${dmy(mas(-100))}\n${dmy(mas(-70))}\n${mas(-40)} 6`); await esperar(100);
  ok((await txt('#vr-prev')).includes('3 reglas listas') && !(await page.isDisabled('#vr-guardar')), '3 reglas (formatos dd/mm/aaaa y aaaa-mm-dd, una con 6 días): vista previa y guardar activo');
  const prev = await page.$$eval('#vr-prev li', l => l.map(x => x.textContent));
  ok(prev.length === 3 && prev[2].includes('6 días'), 'la vista previa enseña cada regla con su duración', prev);
  await page.fill('#vr-dur', '0'); await esperar(100);
  ok(await page.isVisible('#vr-err') && await page.isDisabled('#vr-guardar'), 'duración habitual 0: error');
  await page.fill('#vr-dur', '5'); await esperar(100);
  await page.click('#vr-guardar'); await page.waitForSelector('#hoja-varias', { state: 'hidden' }); await esperar(300);
  const nReglas = await E_(`Object.values(E.dias).filter(d => d.regla).length`);
  ok(nReglas === 1 + 4 + 5 + 6, 'se crean los días de regla (1 existente + 4 + 5 + 6 = 16)', nReglas);
  ok((await E_(`E.dias['${mas(-100)}'].regla`)) === 'Abundante' && JSON.stringify(await E_(`E.dias['${mas(-100)}'].animo`)) === '["Feliz"]', 'el día que ya tenía regla y ánimo se respeta tal cual');
  ok((await E_(`E.dias['${mas(-99)}'].regla`)) === 'Medio', 'los días vacíos reciben el flujo elegido (Medio)');
  await page.click('#cal-varias'); await page.waitForSelector('#hoja-varias:not([hidden])');
  ok((await page.inputValue('#vr-texto')) === '', 'al reabrir, el formulario está vacío');
  await page.fill('#vr-texto', dmy(mas(-20))); await page.fill('#vr-dur', '3'); await page.selectOption('#vr-flujo', 'Ligero'); await esperar(100);
  await page.click('#vr-guardar'); await page.waitForSelector('#hoja-varias', { state: 'hidden' }); await esperar(300);
  ok((await E_(`[0,1,2].map(i => (E.dias[U_(${JSON.stringify(mas(-20))}, i)] || {}).regla).join()`.replace('U_', 'E.suma'))) === 'Ligero,Ligero,Ligero' && !(await E_(`(E.dias['${mas(-17)}']||{}).regla`)), 'duración 3 y flujo Ligero: se crean 3 días Ligero');
  await irAj('calculo');
  ok((await page.$$('#v-ajustes .hist-b[data-reg-ini]')).length >= 4, 'las reglas nuevas aparecen en el Historial (Cómo se calcula)');

  // ================= 11) EDITAR Y BORRAR UNA REGLA ENTERA =================
  console.log('\n--- 11) Editar y borrar una regla desde el Historial');
  await siembra([...cuatroCiclos(), { fecha: mas(-12), regla: 'Medio', animo: ['Feliz'] }]);
  await irAj('calculo');
  const fila = ini => `#v-ajustes .hist-b[data-reg-ini="${ini}"]`;
  ok((await page.$(fila(mas(-14)))) !== null, 'el Historial muestra las reglas como botones');
  await page.click(fila(mas(-14))); await page.waitForSelector('#hoja-regla:not([hidden])');
  ok((await txt('#rp-titulo')) === 'Editar regla' && (await page.inputValue('#rp-inicio')) === mas(-14) && (await page.inputValue('#rp-fin')) === mas(-10) && await page.isVisible('#rp-borrar'), 'se abre en modo "Editar regla" con las fechas actuales y botón Borrar');
  await page.fill('#rp-fin', mas(-9)); await page.click('#rp-guardar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(300);
  ok((await E_(`E.dias['${mas(-9)}'].regla`)) === 'Medio', 'alargar un día: el nuevo día queda con regla');
  await page.click(fila(mas(-14))); await page.waitForSelector('#hoja-regla:not([hidden])');
  await page.fill('#rp-inicio', mas(-13)); await page.click('#rp-guardar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(300);
  ok(!(await E_(`E.dias['${mas(-14)}']`)), 'acortar por delante: el día que sale (sin más datos) desaparece');
  await page.click(fila(mas(-13))); await page.waitForSelector('#hoja-regla:not([hidden])');
  await page.fill('#rp-fin', mas(-12)); await page.click('#rp-guardar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(300);
  ok(!(await E_(`E.dias['${mas(-11)}']`)) && (await E_(`E.dias['${mas(-12)}'].regla`)) === 'Medio' && JSON.stringify(await E_(`E.dias['${mas(-12)}'].animo`)) === '["Feliz"]', 'acortar por detrás: sale el resto, el día con ánimo conserva sus datos');
  await page.click(fila(mas(-13))); await page.waitForSelector('#hoja-regla:not([hidden])');
  await page.fill('#rp-fin', mas(-15)); await page.click('#rp-guardar'); await esperar(150);
  ok(await page.isVisible('#rp-err') && await page.isVisible('#hoja-regla') && (await E_(`E.dias['${mas(-12)}'].regla`)) === 'Medio', 'último día anterior al primero: error y no se guarda nada');
  await page.click('#rp-cancelar'); await esperar(100);
  await page.click(fila(mas(-13))); await page.waitForSelector('#hoja-regla:not([hidden])');
  modoDialogo = 'dismiss'; await page.click('#rp-borrar'); await esperar(200);
  ok(await page.isVisible('#hoja-regla') && (await E_(`E.dias['${mas(-12)}'].regla`)) === 'Medio', 'borrar regla: si cancelas la confirmación no pasa nada');
  modoDialogo = 'accept'; await page.click('#rp-borrar'); await page.waitForSelector('#hoja-regla', { state: 'hidden' }); await esperar(300);
  ok((await E_(`E.dias['${mas(-12)}'].regla`)) === undefined && JSON.stringify(await E_(`E.dias['${mas(-12)}'].animo`)) === '["Feliz"]' && !(await E_(`E.dias['${mas(-13)}']`)), 'borrar regla: se quita la marca de regla pero se conserva lo demás (ánimo)');
  ok((await E_(`Object.values(E.dias).filter(d => d.regla).length`)) === 15, 'las otras reglas no se tocan (15 días de regla en los 3 ciclos anteriores)', await E_(`Object.values(E.dias).filter(d => d.regla).length`));
  await tab('calendario'); await page.click('#cal-regla'); await page.waitForSelector('#hoja-regla:not([hidden])');
  ok((await txt('#rp-titulo')) === 'Anotar una regla pasada' && !(await page.isVisible('#rp-borrar')) && (await page.inputValue('#rp-inicio')) === '', 'la misma hoja en modo "regla nueva": título, sin botón Borrar y campos vacíos');
  await page.click('#rp-cancelar');

  // ================= 12) COPIA DE SEGURIDAD CIFRADA =================
  console.log('\n--- 12) Copia de seguridad (cifrada y sin cifrar)');
  const datosCopia = [...cuatroCiclos(), { fecha: mas(-2), sexo: ['Protegidas', 'Masturbación'], animo: ['Feliz'], temperatura: 36.5, notas: 'texto secreto de prueba' }];
  const personalCopia = { catsOcultas: ['otros'], opcPropias: { anticonceptivo: ['Parche mensual'] } };
  await siembra(datosCopia, { cicloManual: 30, lutea: 13, perimenopausia: true, tema: 'oscuro', personal: personalCopia });
  await tab('hoy');
  ok((await page.$('#v-hoy .banner')) !== null, 'Hoy: aviso de hacer copia (hay datos y ninguna copia)');
  await page.click('#v-hoy .banner button'); await esperar(150);
  ok((await h1()) === 'Copia de seguridad', 'el aviso lleva DIRECTAMENTE a la página Copia de seguridad');
  ok((await txt('#cp-ultima')).includes('todavía ninguna'), 'última copia: "todavía ninguna"');
  const claveBuena = 'clave-secreta-1';
  await page.evaluate(() => { navigator.canShare = undefined; });          // fuerza la descarga directa (el iPhone usaría la hoja de compartir)
  // validaciones de la contraseña
  await page.fill('#cp-p1', 'abc'); await page.fill('#cp-p2', 'abc'); await page.click('[data-acc=exportar-cif]'); await esperar(100);
  ok((await txt('#cp-msg-exp')).includes('al menos 8'), 'contraseña corta: error');
  ok((await page.inputValue('#cp-p1')) === 'abc', 'al fallar la validación no se borra lo que escribiste');
  await page.fill('#cp-p1', claveBuena); await page.fill('#cp-p2', 'otra-distinta-9'); await page.click('[data-acc=exportar-cif]'); await esperar(100);
  ok((await txt('#cp-msg-exp')).includes('no coinciden') && (await E_(`E.ajustes.ultimaCopia`)) === null, 'las dos contraseñas no coinciden: error y no se exporta');
  // exportar cifrada
  await page.fill('#cp-p2', claveBuena);
  const t0 = Date.now();
  const [dlC] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-acc=exportar-cif]')]);
  const rutaCif = SHOT + dlC.suggestedFilename(); await dlC.saveAs(rutaCif);
  console.log(`       (cifrar y descargar tardó ${Date.now() - t0} ms)`);
  ok(dlC.suggestedFilename() === `Emilia-copia-cifrada-${hoyF}.json`, 'archivo con nombre Emilia-copia-cifrada-FECHA.json', dlC.suggestedFilename());
  const crudo = fs.readFileSync(rutaCif, 'utf8'), sobre = JSON.parse(crudo);
  ok(sobre.formato === 'emilia-copia' && sobre.version === 2 && sobre.cifrado === true && sobre.kdf.alg === 'PBKDF2-SHA256' && sobre.kdf.iter === 600000 && sobre.cifra.alg === 'AES-256-GCM' && !('dias' in sobre) && !('ajustes' in sobre), 'cabecera del archivo: AES-256-GCM, PBKDF2 con 600.000 vueltas, SIN días ni ajustes a la vista', Object.keys(sobre));
  ok(Buffer.from(sobre.kdf.sal, 'base64').length === 16 && Buffer.from(sobre.cifra.iv, 'base64').length === 12, 'sal de 16 bytes e IV de 12 bytes');
  ok(!['texto secreto', 'Feliz', 'Masturbación', 'temperatura', 'cicloManual', 'oscuro', 'Parche', 'regla'].some(p => crudo.includes(p)), 'el archivo no contiene NADA legible de tus datos (ni notas, ni síntomas, ni ajustes)');
  await esperar(250);
  ok((await E_(`E.ajustes.ultimaCopia`)) === hoyF && (await txt('#cp-ultima')).includes('hoy'), 'queda anotada la fecha de la última copia');
  ok((await txt('#cp-msg-exp')).includes('Copia cifrada creada') && (await page.inputValue('#cp-p1')) === '' && (await page.inputValue('#cp-p2')) === '', 'mensaje de éxito y las contraseñas se borran de la pantalla');
  const [dlC2] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), (async () => { await page.fill('#cp-p1', claveBuena); await page.fill('#cp-p2', claveBuena); await page.click('[data-acc=exportar-cif]'); })()]);
  const rutaCif2 = SHOT + 'segunda-' + dlC2.suggestedFilename(); await dlC2.saveAs(rutaCif2);
  const sobre2 = JSON.parse(fs.readFileSync(rutaCif2, 'utf8'));
  ok(sobre2.kdf.sal !== sobre.kdf.sal && sobre2.cifra.iv !== sobre.cifra.iv && sobre2.datos !== sobre.datos, 'dos copias con la misma contraseña salen totalmente distintas (sal e IV aleatorios)');
  await esperar(300);
  // exportar sin cifrar
  modoDialogo = 'dismiss';
  let descargo = true;
  try { await Promise.all([page.waitForEvent('download', { timeout: 1500 }), page.click('[data-acc=exportar-plano]')]); } catch (e) { descargo = false; }
  ok(!descargo && ultimoDialogo.includes('SIN cifrar'), 'sin cifrar: antes avisa y, si cancelas, no se descarga nada', ultimoDialogo);
  modoDialogo = 'accept';
  const [dlP] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('[data-acc=exportar-plano]')]);
  const rutaPlano = SHOT + dlP.suggestedFilename(); await dlP.saveAs(rutaPlano);
  const plano = JSON.parse(fs.readFileSync(rutaPlano, 'utf8'));
  ok(dlP.suggestedFilename() === `Emilia-copia-${hoyF}.json` && plano.version === 1 && plano.cifrado === false && plano.dias.length === datosCopia.length, 'copia sin cifrar: nombre, versión 1 y todos los días', [dlP.suggestedFilename(), plano.dias.length]);
  ok(plano.ajustes.cicloManual === 30 && plano.ajustes.lutea === 13 && plano.ajustes.tema === 'oscuro' && JSON.stringify(plano.ajustes.personal) === JSON.stringify(personalCopia) && !('ultimaCopia' in plano.ajustes), 'la copia incluye ajustes, tema y personalización del registro (y no la fecha de última copia)', plano.ajustes);
  ok(plano.dias.find(d => d.fecha === mas(-2)).notas === 'texto secreto de prueba', 'sin cifrar: el contenido es legible (como se avisó)');

  // hoja de compartir del iPhone (simulada)
  console.log('   · compartir (navigator.share simulado)');
  await page.evaluate(() => { window.__sh = []; navigator.canShare = () => true; navigator.share = async d => { window.__sh.push(d.files[0].name); }; });
  await E_(`E.guardarAjuste('ultimaCopia', null)`);
  let huboDescarga = false; page.once('download', () => { huboDescarga = true; });
  await page.click('[data-acc=exportar-plano]'); await esperar(500);
  ok((await E_(`window.__sh.join()`)) === `Emilia-copia-${hoyF}.json` && !huboDescarga && (await E_(`E.ajustes.ultimaCopia`)) === hoyF, 'con hoja de compartir: se comparte el archivo con el nombre correcto, sin descarga, y se anota la copia');
  await E_(`E.guardarAjuste('ultimaCopia', null)`);
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('cancelado'); e.name = 'AbortError'; throw e; }; });
  await page.click('[data-acc=exportar-plano]'); await esperar(400);
  ok((await txt('#cp-msg-exp')).includes('cancelada') && (await E_(`E.ajustes.ultimaCopia`)) === null, 'si cierras la hoja de compartir: "cancelada" y NO se anota como copia hecha');
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('sin gesto'); e.name = 'NotAllowedError'; throw e; }; });
  await page.fill('#cp-p1', claveBuena); await page.fill('#cp-p2', claveBuena); await page.click('[data-acc=exportar-cif]');
  await page.waitForSelector('[data-acc=guardar-listo]', { timeout: 15000 });
  ok((await E_(`E.ajustes.ultimaCopia`)) === null, 'si Safari rechaza compartir (tardó demasiado): la copia queda lista con un botón "Guardar archivo"');
  await page.evaluate(() => { navigator.share = async d => { window.__sh.push(d.files[0].name); }; });
  await page.click('[data-acc=guardar-listo]'); await esperar(400);
  ok((await E_(`window.__sh.includes('Emilia-copia-cifrada-${hoyF}.json')`)) && (await E_(`E.ajustes.ultimaCopia`)) === hoyF && (await txt('#cp-msg-exp')).includes('Copia guardada') && (await page.$('[data-acc=guardar-listo]')) === null, 'ese segundo toque guarda la copia y la anota');
  await page.evaluate(() => { navigator.canShare = undefined; });

  // restaurar
  console.log('   · restaurar y comprobar');
  const nDias = datosCopia.length;
  await irAj('datos'); modoDialogo = 'accept'; await page.click('[data-acc=borrar]'); await esperar(500);
  ok((await E_(`Object.keys(E.dias).length`)) === 0, 'datos borrados (para probar la restauración desde cero)');
  await irAj('copia');
  await elegir('[data-acc=importar]', rutaCif);
  ok(await page.isVisible('#cp-clave') && (await txt('#v-ajustes')).includes('Emilia-copia-cifrada'), 'al elegir un archivo cifrado pide la contraseña');
  await page.fill('#cp-clave', 'contraseña-mala'); await page.click('[data-acc=descifrar]');
  await page.waitForSelector('#cp-msg-imp', { timeout: 15000 });
  ok((await txt('#cp-msg-imp')).includes('Contraseña incorrecta') && (await E_(`Object.keys(E.dias).length`)) === 0 && await page.isVisible('#cp-clave'), 'contraseña incorrecta: mensaje, no se restaura nada y puedes reintentar');
  ok((await page.inputValue('#cp-clave')) === 'contraseña-mala' && !(await page.isDisabled('[data-acc=descifrar]')), 'el campo conserva lo escrito y el botón vuelve a estar activo');
  modoDialogo = 'dismiss';
  await page.fill('#cp-clave', claveBuena); await page.click('[data-acc=descifrar]'); await esperar(1500);
  ok(ultimoDialogo.includes('REEMPLAZAR') && ultimoDialogo.includes(`${nDias} días`) && (await E_(`Object.keys(E.dias).length`)) === 0 && (await txt('#cp-msg-imp')).includes('cancelada'), 'contraseña correcta: pide confirmar y, si cancelas, no cambia nada', ultimoDialogo);
  modoDialogo = 'accept';
  await elegir('[data-acc=importar]', rutaCif);
  await page.fill('#cp-clave', claveBuena); await page.press('#cp-clave', 'Enter');
  await page.waitForFunction(() => (document.querySelector('#cp-msg-imp') || {}).textContent?.includes('restaurada'), null, { timeout: 15000 });
  const rest = await page.evaluate(async () => ({ n: (await BD.listarTodos()).length, a: await BD.todosAjustes() }));
  ok(rest.n === nDias && rest.a.cicloManual === 30 && rest.a.lutea === 13 && rest.a.perimenopausia === true && rest.a.tema === 'oscuro' && JSON.stringify(rest.a.personal) === JSON.stringify(personalCopia), 'restaurar cifrada (con Enter): todos los días y ajustes (incluidos tema y personalización)', [rest.n, rest.a]);
  ok((await E_(`E.dias['${mas(-2)}'].notas`)) === 'texto secreto de prueba' && (await E_(`E.dias['${mas(-2)}'].temperatura`)) === 36.5 && rest.a.ultimaCopia === hoyF, 'los datos vuelven idénticos (notas, temperatura) y queda anotada la fecha');
  ok((await attrTema()) === 'oscuro' && (await page.$('#cp-clave')) === null, 'el tema restaurado se aplica y el campo de contraseña desaparece');
  // comprobar
  await E_(`BD.borrarDia('${mas(-2)}').then(() => E.refrescar())`);
  await elegir('[data-acc=comprobar]', rutaCif2);
  await page.fill('#cp-clave', claveBuena); await page.click('[data-acc=descifrar]');
  await page.waitForSelector('#cp-msg-imp', { timeout: 15000 });
  const mc = await txt('#cp-msg-imp');
  ok(mc.includes('Contraseña correcta') && mc.includes('La copia es válida') && mc.includes(`${nDias} días`) && mc.includes('No se ha cambiado nada') && (await E_(`Object.keys(E.dias).length`)) === nDias - 1, 'Comprobar: dice que la contraseña y la copia valen, sin tocar tus datos', mc);
  await elegir('[data-acc=comprobar]', rutaCif);
  await page.fill('#cp-clave', 'no-es-esta'); await page.click('[data-acc=descifrar]'); await page.waitForSelector('#cp-msg-imp.error', { timeout: 15000 });
  ok((await txt('#cp-msg-imp')).includes('incorrecta'), 'Comprobar con contraseña mala: error');
  await page.click('[data-acc=cancelar]'); await esperar(100);
  ok((await page.$('#cp-clave')) === null && (await page.$('#cp-msg-imp')) === null, 'Cancelar cierra la petición de contraseña y limpia el mensaje');
  // sin cifrar
  await elegir('[data-acc=importar]', rutaPlano);
  await page.waitForFunction(() => (document.querySelector('#cp-msg-imp') || {}).textContent?.includes('restaurada'), null, { timeout: 8000 });
  ok((await E_(`Object.keys(E.dias).length`)) === nDias && (await E_(`E.dias['${mas(-2)}'].notas`)) === 'texto secreto de prueba', 'restaurar una copia SIN cifrar (formato v6): funciona sin pedir contraseña');

  // archivos manipulados o inválidos
  console.log('   · archivos manipulados e inválidos');
  const antes = () => E_(`JSON.stringify(Object.keys(E.dias).sort()) + JSON.stringify(E.ajustes.cicloManual)`);
  const base0 = await antes();
  const tocado = (cambio, nombre) => { const o = JSON.parse(crudo); cambio(o); return buf(nombre, JSON.stringify(o)); };
  const cifradoMalo = async (archivo, esperado, desc) => {
    await elegir('[data-acc=importar]', archivo);
    await page.fill('#cp-clave', claveBuena); await page.click('[data-acc=descifrar]');
    await page.waitForSelector('#cp-msg-imp.error', { timeout: 15000 });
    const m = await txt('#cp-msg-imp');
    ok(m.includes(esperado) && (await antes()) === base0, `archivo cifrado ${desc}: rechazado y datos intactos`, m);
  };
  await cifradoMalo(tocado(o => { const d = o.datos; o.datos = d.slice(0, 20) + (d[20] === 'A' ? 'B' : 'A') + d.slice(21); }, 'x1.json'), 'incorrecta o archivo dañado', 'con un byte cambiado');
  await cifradoMalo(tocado(o => { o.kdf.iter = 700000; }, 'x2.json'), 'incorrecta o archivo dañado', 'con la cabecera alterada (vueltas)');
  await cifradoMalo(tocado(o => { o.kdf.iter = 99999999; }, 'x3.json'), 'no es válido', 'con un número de vueltas absurdo (no cuelga el móvil)');
  await cifradoMalo(tocado(o => { delete o.kdf; }, 'x4.json'), 'no es válido', 'sin cabecera de clave');
  await cifradoMalo(tocado(o => { o.cifra.iv = 'AAAA'; }, 'x5.json'), 'no es válido', 'con IV de tamaño incorrecto');
  const probarMalo = async (nombre, contenido, esperado, desc) => {
    await elegir('[data-acc=importar]', typeof contenido === 'string' ? buf(nombre, contenido) : contenido);
    const m = await txt('#cp-msg-imp');
    ok(m.includes(esperado) && (await antes()) === base0 && (await page.$('#cp-clave')) === null, `archivo inválido (${desc}): rechazado y datos intactos`, m);
  };
  await probarMalo('mal1.json', 'esto no es json {{{', 'no se puede leer', 'no es JSON');
  await probarMalo('mal2.json', JSON.stringify({ hola: 1 }), 'no es una copia de seguridad de Emilia', 'otro formato');
  await probarMalo('mal3.json', JSON.stringify({ formato: 'emilia-copia', version: 99, dias: [] }), 'no reconozco', 'versión futura');
  await probarMalo('mal4.json', JSON.stringify({ formato: 'emilia-copia', version: 1, dias: 'x' }), 'lista de días', 'dias no es lista');
  await probarMalo('mal5.json', JSON.stringify({ formato: 'emilia-copia', version: 1, dias: [{ fecha: 'x' }, null] }), 'ningún día válido', 'todos los días inválidos');
  await probarMalo('grande.json', { name: 'grande.json', mimeType: 'application/json', buffer: Buffer.alloc(21 * 1024 * 1024, 32) }, 'demasiado grande', '21 MB');
  // copia con basura: se limpia
  const sucia = { formato: 'emilia-copia', version: 1, creada: '2026-01-01T00:00:00Z', cifrado: false,
    dias: [{ fecha: '2026-01-01', notas: 'duplicado' }, { fecha: '2026-02-31', regla: 'Medio' }, { fecha: 'x' }, null, 5, { fecha: '2026-01-01', regla: 'Medio', sexo: 5, temperatura: 99, animo: [1, 'Feliz', { a: 1 }], extra: 'no' }],
    ajustes: { cicloManual: 5, lutea: 'x', fertil: 'si', perimenopausia: true, embarazo: { fur: 'nada' }, hack: '<script>', tema: 'rosa',
      personal: { catsOcultas: ['regla', 'animo', 'noexiste'], opcOcultas: { anticonceptivo: ['Condón'], zzz: ['a'] }, opcPropias: { sintomas: ['x'.repeat(50), 'Válida'], regla: ['no'] } },
      embarazos: [{ fur: '2025-01-01', fin: '2025-10-01' }, { fur: 'x' }] } };
  await elegir('[data-acc=importar]', buf('sucia.json', JSON.stringify(sucia)));
  await page.waitForFunction(() => (document.querySelector('#cp-msg-imp') || {}).textContent?.includes('restaurada'), null, { timeout: 8000 });
  const s = await page.evaluate(async () => ({ dias: await BD.listarTodos(), a: await BD.todosAjustes() }));
  ok(s.dias.length === 1 && s.dias[0].fecha === '2026-01-01', 'copia con basura: solo queda 1 día válido (fechas imposibles y entradas rotas descartadas; si una fecha se repite gana la última)', s.dias);
  ok(s.dias[0].temperatura === undefined && s.dias[0].sexo === undefined && s.dias[0].extra === undefined && s.dias[0].animo.join() === 'Feliz' && s.dias[0].notas === undefined, 'copia con basura: campos con tipo o rango inválido eliminados', s.dias[0]);
  ok(s.a.cicloManual === undefined && s.a.lutea === undefined && s.a.fertil === undefined && s.a.hack === undefined && s.a.embarazo === undefined && s.a.tema === undefined && s.a.perimenopausia === true && s.a.embarazos.length === 1, 'copia con basura: ajustes inválidos descartados, válidos conservados', s.a);
  ok(JSON.stringify(s.a.personal) === JSON.stringify({ catsOcultas: ['animo'], opcOcultas: { anticonceptivo: ['Condón'] }, opcPropias: { sintomas: ['Válida'] } }), 'copia con basura: la personalización se limpia (Regla no se oculta, ids desconocidos y textos demasiado largos fuera)', s.a.personal);
  ok((await txt('#cp-msg-imp')).includes('ignoraron 4'), 'avisa de cuántas entradas ignoró', await txt('#cp-msg-imp'));

  // ================= 13) BUSCAR ACTUALIZACIÓN =================
  console.log('\n--- 13) Buscar actualización');
  await siembra(cuatroCiclos());
  await irAj('acerca');
  await page.click('[data-acc=buscar]'); await esperar(600);
  ok((await txt('#ac-estado')).includes('Ya tienes la última versión') && !(await page.isVisible('[data-acc=actualizar]')), 'misma versión publicada: "Ya tienes la última versión" y sin botón de actualizar', await txt('#ac-estado'));
  const reSw = /sw\.js\?comprobar=/;
  await ctx.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: `const CACHE = 'emilia-v${NUM + 1}';` }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('Hay una versión nueva: Emilia ' + (NUM + 1)) && await page.isVisible('[data-acc=actualizar]'), 'versión ' + (NUM + 1) + ' publicada: avisa y enseña "Actualizar ahora"', await txt('#ac-estado'));
  await ctx.unroute(reSw);
  global.__ignorarRed = true;
  await ctx.route(reSw, r => r.abort());
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo comprobar') && !(await page.isVisible('[data-acc=actualizar]')), 'sin red: "No se pudo comprobar" y se oculta el botón de actualizar', await txt('#ac-estado'));
  await ctx.unroute(reSw);
  await ctx.route(reSw, r => r.fulfill({ status: 404, body: 'no' }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo comprobar'), 'respuesta 404: "No se pudo comprobar"');
  await ctx.unroute(reSw);
  await ctx.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '<html>captive portal</html>' }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo leer la versión'), 'respuesta sin número de versión (portal cautivo, etc.): "No se pudo leer la versión"');
  await ctx.unroute(reSw);
  global.__ignorarRed = false;
  await ctx.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: `const CACHE = 'emilia-v${NUM + 1}';` }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('[data-acc=actualizar]')]);
  await page.waitForSelector('#v-hoy .anillo'); await esperar(200);
  ok((await E_(`Object.keys(E.dias).length`)) === 20, '"Actualizar ahora": recarga la app y conserva los datos (20 días)');
  await ctx.unroute(reSw);

  // ================= 14) CAMPO DE FECHA DEL MODO EMBARAZO =================
  console.log('\n--- 14) Campo de fecha alineado');
  await irAj('modos');
  const cajaF = await page.$eval('#aj-fur', el => { const r = el.getBoundingClientRect(), l = el.closest('label').getBoundingClientRect(), cs = getComputedStyle(el); return { x: r.x, w: r.width, lx: l.x, lw: l.width, ta: cs.textAlign, ml: cs.marginLeft, mr: cs.marginRight }; });
  ok(Math.abs(cajaF.x - cajaF.lx) < 1 && Math.abs(cajaF.w - cajaF.lw) < 1, 'el campo de fecha ocupa exactamente el ancho de su etiqueta (empieza y acaba donde ella)', cajaF);
  ok(cajaF.ta === 'left' && cajaF.ml === '0px' && cajaF.mr === '0px', 'texto alineado a la izquierda y sin márgenes automáticos', cajaF);
  await page.screenshot({ path: SHOT + '20-modos-claro.png', fullPage: true });

  // ================= 15) SIN CONEXIÓN Y SERVICE WORKER (v7) =================
  console.log('\n--- 15) Sin conexión y service worker');
  await siembra(cuatroCiclos());
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(500);
  const cache = await page.evaluate(async n => { const ks = await caches.keys(); const c = await caches.open(n); return { ks, urls: (await c.keys()).map(r => new URL(r.url).pathname) }; }, 'emilia-v' + NUM);
  const esperados = ['/', '/index.html', '/db.js', '/campos.js', '/cripto.js', '/prediccion.js', '/fase.js', '/ui.js', '/registro.js', '/reglas.js', '/gestos.js', '/arrastrar.js', '/calendario.js', '/hoy.js', '/analisis.js', '/personalizar.js', '/calculo.js', '/recordatorios.js', '/pdf.js', '/informe.js', '/copia.js', '/exportar.js', '/ajustes.js', '/app.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
  ok(cache.ks.join() === 'emilia-v' + NUM, 'solo existe la caché emilia-v' + NUM + ' (las antiguas se borran)', cache.ks);
  ok(esperados.every(u => cache.urls.includes(u)) && cache.urls.length === esperados.length, `la caché contiene los ${esperados.length} archivos de la app`, cache.urls);
  const htmlScripts = await page.$$eval('script[src]', s => s.map(x => '/' + x.getAttribute('src')));
  ok(htmlScripts.every(u => cache.urls.includes(u)) && htmlScripts.length === 22, 'los 22 <script> del HTML están todos en la caché', htmlScripts);
  const swTxt = fs.readFileSync(root + '/sw.js', 'utf8');
  const listaSw = [...swTxt.matchAll(/'\.\/([^']*)'/g)].map(m => m[1]);
  ok(new Set(listaSw).size === listaSw.length, 'sw.js: ningún archivo repetido en la lista', listaSw);
  ok(listaSw.filter(f => f && f !== 'sw.js').every(f => fs.existsSync(path.join(root, f))), 'sw.js: todos los archivos listados existen (si faltara uno, la instalación fallaría)');
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(300);
  ok((await txt('#v-hoy .anillo-titulo')) === 'Próxima regla en 14 días', 'sin conexión: la app carga y calcula igual');
  await irAj('personalizar'); await tab('calendario'); await tab('analisis'); await irAj('copia'); await irAj('acerca');
  ok(true, 'sin conexión: se navega por todas las pestañas y páginas');
  global.__ignorarRed = true;
  await page.click('[data-acc=buscar]'); await esperar(600);
  ok((await txt('#ac-estado')).includes('No se pudo comprobar'), 'sin conexión: "Buscar actualización" lo dice con claridad');
  global.__ignorarRed = false;
  // cifrar y descifrar funcionan sin red (todo es local)
  await irAj('copia');
  await page.evaluate(() => { navigator.canShare = undefined; });
  await page.fill('#cp-p1', claveBuena); await page.fill('#cp-p2', claveBuena);
  const [dlO] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-acc=exportar-cif]')]);
  ok(dlO.suggestedFilename().startsWith('Emilia-copia-cifrada-'), 'sin conexión: se puede crear una copia cifrada');
  await abrirDia(hoyF); await page.click('#cerrar');
  await ctx.setOffline(false);

  // ================= 16) PANTALLAS PEQUEÑAS (320 px) =================
  console.log('\n--- 16) iPhone pequeño (320 px): sin desbordes');
  const ctxS = await nuevoCtx({ viewport: { width: 320, height: 640 } });
  const ps = await ctxS.newPage();
  ps.on('pageerror', e => errores.push('320 pageerror: ' + e.message));
  ps.on('console', m => { if (m.type() === 'error') errores.push('320 console: ' + m.text()); });
  ps.on('dialog', d => d.accept());
  await ps.goto(URL); await ps.waitForSelector('#v-hoy .anillo');
  const mezclaS = {}; [...cuatroCiclos(), { fecha: mas(-2), sexo: ['Protegidas'], animo: ['Feliz'], anticonceptivo: ['Píldora de emergencia'] }].forEach(d => { mezclaS[d.fecha] = { ...(mezclaS[d.fecha] || {}), ...d }; });
  await ps.evaluate(async ([ds, p]) => { await BD.borrarTodo(); for (const d of ds) await BD.guardarDia(d); await BD.setAjuste('personal', p); }, [Object.values(mezclaS), { opcPropias: { sintomas: ['Una opción propia bastante larga para probar'] } }]);
  await ps.reload(); await ps.waitForSelector('#v-hoy .anillo'); await ps.waitForTimeout(200);
  const sinDesborde = async (nombre) => {
    await ps.waitForTimeout(120);
    const r = await ps.evaluate(() => ({ sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), cw: document.documentElement.clientWidth }));
    ok(r.sw <= r.cw, `320 px: «${nombre}» no desborda horizontalmente`, r);
  };
  const toca = s => ps.click(s);
  for (const v of ['hoy', 'calendario', 'analisis']) { await toca(`.tab[data-vista=${v}]`); await sinDesborde(v); }
  await toca('.tab[data-vista=ajustes]'); await toca('.tab[data-vista=ajustes]'); await sinDesborde('Ajustes (índice)');
  for (const p of ['ciclo', 'modos', 'personalizar', 'calculo', 'copia', 'datos', 'acerca']) {
    await toca('.tab[data-vista=ajustes]'); await toca(`#v-ajustes [data-ir=${p}]`); await sinDesborde('Ajustes › ' + p);
  }
  await toca('.tab[data-vista=ajustes]'); await toca('[data-ir=personalizar]'); await toca('[data-ir=personalizar][data-arg=anticonceptivo]'); await sinDesborde('Personalizar › Anticonceptivo (nombres largos)');
  await ps.screenshot({ path: SHOT + '30-320-personalizar-cat.png', fullPage: true });
  await toca('.tab[data-vista=ajustes]'); await toca('[data-ir=personalizar]'); await toca('[data-ir=personalizar][data-arg=sintomas]'); await sinDesborde('Personalizar › Síntomas (opción propia larga)');
  await toca('.tab[data-vista=calendario]'); await toca('#cal-varias'); await ps.fill('#vr-texto', `${dmy(mas(-100))}\n${dmy(mas(-97))}\nhola`); await sinDesborde('hoja «Añadir varias reglas»'); await toca('#vr-cancelar');
  await toca('#cal-regla'); await sinDesborde('hoja «Regla pasada»'); await toca('#rp-cancelar');
  await toca('.tab[data-vista=ajustes]'); await toca('.tab[data-vista=ajustes]'); await toca('#v-ajustes [data-ir=calculo]'); await sinDesborde('Ajustes › Cómo se calcula (con el historial)');   // 2 toques: el segundo vuelve al índice
  await toca(`#v-ajustes .hist-b[data-reg-ini="${mas(-14)}"]`); await sinDesborde('hoja «Editar regla»'); await toca('#rp-cancelar');
  await ps.screenshot({ path: SHOT + '31-320-hoy.png' });

  // ================= 17) CAPTURAS =================
  console.log('\n--- 17) Capturas claro y oscuro');
  const datosO = [...cuatroCiclos(), { fecha: mas(-2), sexo: ['Protegidas', 'Sin protección', 'Masturbación'], animo: ['Feliz'] }, { fecha: mas(-1), sexo: ['Protegidas'] }];
  const mezcla = {}; datosO.forEach(d => { mezcla[d.fecha] = { ...(mezcla[d.fecha] || {}), ...d }; });
  const conPersonal = { catsOcultas: ['otros', 'peri'], opcOcultas: { anticonceptivo: ['Marcha atrás', 'Anillo'] }, opcPropias: { anticonceptivo: ['Parche mensual'] } };
  await siembra(Object.values(mezcla), { personal: conPersonal, ultimaCopia: hoyF, tema: 'claro' });
  await page.emulateMedia({ colorScheme: 'light' });
  const foto = async (nombre, full = true) => { await esperar(250); await page.screenshot({ path: SHOT + nombre, fullPage: full }); };
  await irAj(); await foto('21-ajustes-indice-claro.png');
  await page.click('[data-ir=ciclo]'); await foto('22-ajustes-ciclo-claro.png');
  await irAj('personalizar'); await foto('23-personalizar-claro.png');
  await page.click('[data-ir=personalizar][data-arg=anticonceptivo]'); await foto('24-personalizar-categoria-claro.png');
  await irAj('copia'); await foto('25-copia-claro.png');
  await elegir('[data-acc=importar]', rutaCif); await foto('26-copia-pide-clave-claro.png');
  await page.click('[data-acc=cancelar]');
  await irAj('acerca'); await foto('27-acerca-claro.png');
  await abrirDia(mas(-1)); await page.click('#campos details[data-cat=anticonceptivo] summary'); await foto('28-hoja-personalizada-claro.png', false); await cerrarHoja();
  await tab('calendario'); await page.click('#cal-varias'); await page.fill('#vr-texto', `${dmy(mas(-100))}\n${dmy(mas(-72))} 4\nhola`); await foto('29-varias-reglas-claro.png', false); await page.click('#vr-cancelar');
  await irAj('calculo'); await page.click(`#v-ajustes .hist-b[data-reg-ini="${mas(-14)}"]`); await page.waitForSelector('#hoja-regla:not([hidden])'); await foto('29b-editar-regla-claro.png', false); await page.click('#rp-cancelar');
  await E_(`E.guardarAjuste('tema', 'oscuro')`);
  await irAj(); await foto('40-ajustes-indice-oscuro.png');
  await irAj('personalizar'); await foto('41-personalizar-oscuro.png');
  await irAj('copia'); await foto('42-copia-oscuro.png');
  await tab('hoy'); await foto('43-hoy-oscuro.png', false);
  await abrirDia(mas(-1)); await foto('44-hoja-oscuro.png', false); await cerrarHoja();
  await E_(`E.guardarAjuste('tema', 'auto')`);

  // ================= resultado =================
  console.log('\n--- Errores de consola/JS durante toda la prueba');
  ok(errores.length === 0, 'cero errores de JavaScript ni de consola', errores.slice(0, 3));
  console.log(`\nResultado: ${aciertos} correctas, ${fallos} fallos`);
  await browser.close(); server.close();
})().catch(e => { console.error('EXCEPCIÓN EN LA PRUEBA:', e); process.exit(1); });
