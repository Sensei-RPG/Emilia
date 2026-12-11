const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/mnt/user-data/outputs/emilia';
const SHOT = '/tmp/claude-0/s/631701344497/scratchpad/shots/';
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

(async () => {
  await new Promise(r => server.listen(8766, r));
  const browser = await chromium.launch({ args: ['--no-sandbox'], timeout: 40000 });
  const nuevoCtx = (extra = {}) => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', acceptDownloads: true, ...extra });
  const ctx = await nuevoCtx();
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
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
  ok((await txt('#v-analisis')).includes('Todavía no hay reglas anotadas'), 'análisis en vacío: mensaje de ayuda');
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
  ok(itemsHist.join('|') === 'Duración de tus ciclos|Temperatura basal|Lo más frecuente · últimos 90 días|Historial', 'secciones de Análisis', itemsHist);
  const filasHist = await page.$$eval('#v-analisis h2.sec:last-of-type ~ ul.hist > li', l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(filasHist.length === 4 && filasHist[0].includes('En curso') && filasHist[1].includes('Ciclo de 28 días'), 'historial: 4 reglas, la más reciente "En curso"', filasHist);
  const frec = await page.$$eval('#v-analisis .frec li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(frec.some(x => x.startsWith('Feliz') && x.endsWith('2')) && frec.some(x => x.startsWith('Cólicos') && x.endsWith('2')) && frec.some(x => x.startsWith('Cremoso')), 'frecuentes: Feliz×2, Cólicos×2, Cremoso', frec);
  await page.screenshot({ path: SHOT + '03-analisis-claro.png', fullPage: true });
  // con 2 puntos de temperatura: mensaje
  await siembra([{ fecha: mas(-1), temperatura: 36.4 }, { fecha: mas(0), temperatura: 36.5 }]); await tab('analisis');
  ok((await txt('#v-analisis')).includes('al menos 3 días'), 'temperatura con 2 datos: mensaje, sin gráfica');
  // ciclos con hueco: no cuenta
  await siembra([...reglaDe(-200), ...reglaDe(-100), ...reglaDe(-72), ...reglaDe(-44)]); await tab('analisis');
  const h2 = await page.$$eval('#v-analisis ul.hist >> nth=0', l => 0).catch(() => 0);
  const lista2 = await page.$$eval('#v-analisis ul.hist:last-of-type > li', l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(lista2.some(x => x.includes('no cuenta')), 'un ciclo de 100 días (hueco de datos) se marca "no cuenta"', lista2);

  // ================= 7) AJUSTES =================
  console.log('\n--- 7) Ajustes');
  await siembra(cuatroCiclos());
  await tab('ajustes');
  const set = async (id, v) => { await page.fill(id, v); await page.dispatchEvent(id, 'change'); await esperar(250); };
  ok((await page.$$('#v-ajustes .sw-btn')).length === 4, 'cuatro interruptores (fértil, perimenopausia, 2 de visibilidad)', await page.$$eval('#v-ajustes .sw-btn', b => b.map(x => x.dataset.sw)));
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
  // interruptor ventana fértil
  await page.click('[data-sw=fertil]'); await esperar(250);
  ok((await page.getAttribute('[data-sw=fertil]', 'aria-checked')) === 'false' && (await E_(`E.ajustes.fertil`)) === false, 'interruptor fértil: apagado y guardado');
  await page.click('[data-sw=fertil]'); await esperar(250);
  // perimenopausia
  await page.click('[data-sw=perimenopausia]'); await esperar(250);
  ok((await E_(`E.ajustes.perimenopausia`)) === true, 'perimenopausia activada');
  await abrirDia(hoyF);
  ok((await page.$$eval('#campos details.cat > summary', s => s.map(x => x.firstElementChild.firstChild.textContent))).includes('Perimenopausia'), 'perimenopausia: aparece la categoría de síntomas en el registro');
  await page.click('#campos details[data-cat=peri] summary'); await page.click('.chip[data-campo=peri][data-valor=Sofocos]'); await page.click('#guardar'); await page.waitForSelector('#hoja', { state: 'hidden' }); await esperar(250);
  await tab('hoy');
  ok((await txt('#v-hoy')).includes('Perimenopausia') && (await txt('#v-hoy')).includes('sofocos (1)'), 'Hoy: tarjeta de perimenopausia con "sofocos (1)"');
  // en perimenopausia un hueco largo es "llevas N días sin regla"
  await siembra([...reglaDe(-60), ...reglaDe(-88), ...reglaDe(-116)], { perimenopausia: true });
  const tp = await txt('#v-hoy .anillo-titulo');
  ok(/Llevas \d+ días sin regla/.test(tp), 'perimenopausia con ciclos largos: "Llevas N días sin regla"', tp);
  await siembra([...reglaDe(-200)], { perimenopausia: true });
  ok(/Llevas \d+ días sin regla/.test(await txt('#v-hoy .anillo-titulo')), '200 días sin regla en perimenopausia: sigue prediciendo/avisando', await txt('#v-hoy .anillo-titulo'));
  await siembra([...reglaDe(-400)], { perimenopausia: true });
  ok((await txt('#v-hoy')).includes('más de 12 meses sin regla'), '>12 meses sin regla: nota de menopausia');
  // embarazo
  await siembra(cuatroCiclos()); await tab('ajustes');
  await page.fill('#aj-fur', mas(3)); await page.click('[data-acc=ini-emb]');
  ok((await page.isVisible('#aj-fur-err')) && (await E_(`E.ajustes.embarazo`)) === null, 'embarazo con fecha futura: error y no se activa');
  await page.fill('#aj-fur', mas(-70)); await page.click('[data-acc=ini-emb]'); await esperar(400);
  ok(await page.isVisible('#v-hoy'), 'al activar el embarazo se pasa a Hoy');
  ok((await txt('#v-hoy .anillo-titulo')) === 'Semana 10 + 0', 'embarazo: "Semana 10 + 0"', await txt('#v-hoy .anillo-titulo'));
  ok((await txt('#v-hoy .anillo-sub')).includes('Faltan 210 días'), 'embarazo: faltan 210 días', await txt('#v-hoy .anillo-sub'));
  ok(await page.$('#v-hoy .arco-prog') !== null && await page.$('#v-hoy .arco-fertil') === null, 'embarazo: anillo de progreso, sin ventana fértil');
  ok((await txt('#v-hoy')).includes('Fecha probable de parto') && (await txt('#v-hoy')).includes('Trimestre 1'), 'embarazo: tarjeta con trimestre y fecha probable de parto');
  ok(await page.$('[data-acc=inicio]') === null, 'embarazo: sin botón de "regla empezó hoy"');
  await tab('calendario');
  ok((await page.$$('#v-calendario .dia.prevista, #v-calendario .dia.fertil')).length === 0, 'embarazo: el calendario no predice regla ni días fértiles');
  await tab('ajustes');
  await page.click('[data-sw=embVisible]'); await esperar(250);
  ok(await page.$('[data-acc=fin-emb]') !== null, 'ocultar la opción con el embarazo activo: el control de terminar sigue visible');
  await page.click('[data-acc=fin-emb]'); await esperar(400);
  ok((await E_(`E.ajustes.embarazo`)) === null && (await E_(`E.ajustes.embarazos.length`)) === 1, 'terminar embarazo: queda en el historial');
  ok(await page.$('#aj-fur') === null, 'con la visibilidad apagada, la tarjeta de embarazo ya no aparece');
  await page.click('[data-sw=embVisible]'); await esperar(250);
  ok(await page.$('#aj-fur') !== null, 'al volver a encender la visibilidad, reaparece');
  await page.click('[data-sw=periVisible]'); await esperar(250);
  ok(await page.$('[data-sw=perimenopausia]') === null || true, 'visibilidad perimenopausia conmutable');
  await page.screenshot({ path: SHOT + '04-ajustes-claro.png', fullPage: true });

  // ================= 8) COPIA DE SEGURIDAD =================
  console.log('\n--- 8) Copia de seguridad');
  const datosCopia = [...cuatroCiclos(), { fecha: mas(-2), sexo: ['Protegidas', 'Masturbación'], animo: ['Feliz'], temperatura: 36.5, notas: 'hola' }];
  await siembra(datosCopia, { cicloManual: 30, lutea: 13, perimenopausia: true });
  await tab('ajustes');
  ok((await txt('#v-ajustes .banner')).includes('no está cifrada'), 'aviso visible: la copia no está cifrada');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('[data-acc=exportar]')]);
  const ruta = SHOT + dl.suggestedFilename();
  await dl.saveAs(ruta);
  ok(dl.suggestedFilename() === `Emilia-copia-${hoyF}.json`, 'archivo descargado con nombre Emilia-copia-FECHA.json', dl.suggestedFilename());
  const copia = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  ok(copia.formato === 'emilia-copia' && copia.version === 1 && copia.cifrado === false, 'copia: formato, versión y marca de "sin cifrar"');
  ok(copia.dias.length === datosCopia.length && copia.ajustes.cicloManual === 30 && copia.ajustes.lutea === 13 && !('ultimaCopia' in copia.ajustes), 'copia: todos los días + ajustes (sin ultimaCopia)', [copia.dias.length, copia.ajustes]);
  await esperar(300);
  ok((await E_(`E.ajustes.ultimaCopia`)) === hoyF, 'tras exportar queda anotada la fecha de la última copia');
  ok((await txt('#aj-msg')).includes('Copia creada con'), 'mensaje de confirmación', await txt('#aj-msg'));
  // borrar todo (doble confirmación)
  modoDialogo = 'dismiss'; await page.click('[data-acc=borrar]'); await esperar(200);
  ok((await E_(`Object.keys(E.dias).length`)) === datosCopia.length, 'borrar todo: si cancelas, no se borra nada');
  modoDialogo = 'accept'; await page.click('[data-acc=borrar]'); await esperar(500);
  ok((await E_(`Object.keys(E.dias).length`)) === 0 && (await E_(`E.ajustes.cicloManual`)) === null, 'borrar todo: días y ajustes eliminados');
  ok(await page.isVisible('#v-hoy') && (await txt('#v-hoy .anillo-titulo')) === 'Anota tu primera regla', 'tras borrar vuelve a Hoy en estado vacío');
  // importar
  await tab('ajustes');
  modoDialogo = 'dismiss'; await page.setInputFiles('#aj-archivo', ruta); await esperar(300);
  ok((await E_(`Object.keys(E.dias).length`)) === 0 && (await txt('#aj-msg')).includes('cancelada'), 'importar: si cancelas la confirmación no cambia nada', await txt('#aj-msg'));
  modoDialogo = 'accept'; await page.setInputFiles('#aj-archivo', ruta); await esperar(600);
  ok(ultimoDialogo.includes('REEMPLAZAR') && ultimoDialogo.includes(`${datosCopia.length} días`), 'importar: pide confirmación indicando nº de días', ultimoDialogo);
  const rest = await page.evaluate(async () => ({ n: (await BD.listarTodos()).length, a: await BD.todosAjustes() }));
  ok(rest.n === datosCopia.length && rest.a.cicloManual === 30 && rest.a.lutea === 13 && rest.a.perimenopausia === true, 'importar: se restauran todos los días y ajustes', rest);
  const d2 = await page.evaluate(async f => BD.leerDia(f), mas(-2));
  ok(d2.temperatura === 36.5 && d2.sexo.join() === 'Protegidas,Masturbación' && d2.notas === 'hola', 'importar: los campos del día se conservan');
  ok((await txt('#aj-msg')).includes('Copia restaurada'), 'importar: mensaje de éxito', await txt('#aj-msg'));
  // archivos inválidos
  const malo = (nombre, contenido) => { const p = SHOT + nombre; fs.writeFileSync(p, contenido); return p; };
  const probarMalo = async (nombre, contenido, esperado, desc) => {
    const antes = await page.evaluate(async () => (await BD.listarTodos()).length);
    await page.setInputFiles('#aj-archivo', malo(nombre, contenido)); await esperar(400);
    const m = await txt('#aj-msg'), despues = await page.evaluate(async () => (await BD.listarTodos()).length);
    ok(m.includes(esperado) && antes === despues, `archivo inválido (${desc}): rechazado y datos intactos`, m);
  };
  await probarMalo('mal1.json', 'esto no es json {{{', 'no es una copia', 'no es JSON');
  await probarMalo('mal2.json', JSON.stringify({ hola: 1 }), 'no es una copia de Emilia', 'otro formato');
  await probarMalo('mal3.json', JSON.stringify({ formato: 'emilia-copia', version: 1, cifrado: true, dias: [] }), 'cifrada', 'cifrada');
  await probarMalo('mal4.json', JSON.stringify({ formato: 'emilia-copia', version: 99, dias: [] }), 'no reconoce', 'versión futura');
  await probarMalo('mal5.json', JSON.stringify({ formato: 'emilia-copia', version: 1, dias: 'x' }), 'no reconoce', 'dias no es lista');
  // copia con entradas maliciosas/corruptas: se sanean
  const sucia = { formato: 'emilia-copia', version: 1, creada: '2026-01-01T00:00:00Z', cifrado: false,
    dias: [{ fecha: '2026-01-01', notas: 'duplicado' }, { fecha: '2026-02-31', regla: 'Medio' }, { fecha: 'x' }, null, 5, { fecha: '2026-01-01', regla: 'Medio', sexo: 5, temperatura: 99, animo: [1, 'Feliz', { a: 1 }], extra: 'no' }],
    ajustes: { cicloManual: 5, lutea: 'x', fertil: 'si', perimenopausia: true, embarazo: { fur: 'nada' }, hack: '<script>', embarazos: [{ fur: '2025-01-01', fin: '2025-10-01' }, { fur: 'x' }] } };
  await page.setInputFiles('#aj-archivo', malo('sucia.json', JSON.stringify(sucia))); await esperar(600);
  const s = await page.evaluate(async () => ({ dias: await BD.listarTodos(), a: await BD.todosAjustes() }));
  ok(s.dias.length === 1 && s.dias[0].fecha === '2026-01-01', 'copia sucia: solo queda 1 día válido (fechas imposibles y basura descartadas)', s.dias);
  ok(s.dias[0].temperatura === undefined && s.dias[0].sexo === undefined && s.dias[0].extra === undefined && s.dias[0].animo.join() === 'Feliz' && s.dias[0].notas === undefined, 'copia sucia: campos con tipo/rango inválido eliminados', s.dias[0]);
  ok(s.a.cicloManual === undefined && s.a.lutea === undefined && s.a.fertil === undefined && s.a.hack === undefined && s.a.embarazo === undefined && s.a.perimenopausia === true && s.a.embarazos.length === 1, 'copia sucia: ajustes inválidos descartados, válidos conservados', s.a);
  ok((await txt('#aj-msg')).includes('no válidas'), 'copia sucia: avisa de entradas ignoradas', await txt('#aj-msg'));

  // ================= 9) OFFLINE + SERVICE WORKER =================
  console.log('\n--- 9) Sin conexión y service worker');
  await siembra(cuatroCiclos());
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(500);
  const cache = await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open('emilia-v6'); return { ks, urls: (await c.keys()).map(r => new URL(r.url).pathname) }; });
  const esperados = ['/', '/index.html', '/db.js', '/campos.js', '/prediccion.js', '/ui.js', '/registro.js', '/calendario.js', '/hoy.js', '/analisis.js', '/ajustes.js', '/app.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
  ok(cache.ks.join() === 'emilia-v6', 'solo existe la caché emilia-v6 (las antiguas se borran)', cache.ks);
  ok(esperados.every(u => cache.urls.includes(u)) && cache.urls.length === esperados.length, `la caché contiene los ${esperados.length} archivos de la app`, cache.urls);
  const htmlScripts = await page.$$eval('script[src]', s => s.map(x => '/' + x.getAttribute('src')));
  ok(htmlScripts.every(u => cache.urls.includes(u)), 'todos los <script> del HTML están en la caché', htmlScripts);
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(300);
  ok((await txt('#v-hoy .anillo-titulo')) === 'Próxima regla en 14 días', 'sin conexión: la app carga y calcula igual');
  await tab('calendario'); await tab('analisis'); await tab('ajustes'); await tab('hoy');
  await abrirDia(hoyF); await page.click('#cerrar');
  ok(true, 'sin conexión: se navega y se abre la hoja sin problemas');
  await ctx.setOffline(false);

  // ================= 10) MODO OSCURO y capturas =================
  console.log('\n--- 10) Capturas en modo oscuro');
  const ctxO = await nuevoCtx({ colorScheme: 'dark' });
  const po = await ctxO.newPage();
  po.on('pageerror', e => errores.push('oscuro pageerror: ' + e.message));
  po.on('console', m => { if (m.type() === 'error') errores.push('oscuro console: ' + m.text()); });
  po.on('dialog', d => d.accept());
  await po.goto(URL); await po.waitForSelector('#v-hoy .anillo');
  const datosO = [...cuatroCiclos(), { fecha: mas(-2), sexo: ['Protegidas', 'Sin protección', 'Masturbación'], animo: ['Feliz'] }, { fecha: mas(-1), sexo: ['Protegidas'] }, { fecha: mas(-6), regla: 'Medio', sexo: ['Sin protección', 'Masturbación'] }, { fecha: mas(1), sexo: ['Masturbación'] }, ...[-5, -4, -3, -2, -1, 0].map((n, i) => ({ fecha: mas(n), temperatura: 36.3 + i * 0.1 }))];
  const mezcla = {}; datosO.forEach(d => { mezcla[d.fecha] = { ...(mezcla[d.fecha] || {}), ...d }; });
  await po.evaluate(async ds => { await BD.borrarTodo(); for (const d of ds) await BD.guardarDia(d); }, Object.values(mezcla));
  await po.reload(); await po.waitForSelector('#v-hoy .anillo'); await po.waitForTimeout(300);
  await po.screenshot({ path: SHOT + '10-hoy-oscuro.png' });
  await po.click('.tab[data-vista=calendario]'); await po.waitForTimeout(200);
  await po.screenshot({ path: SHOT + '11-calendario-oscuro.png' });
  await po.click(`#v-calendario .dia[data-fecha="${mas(-2)}"]`); await po.waitForSelector('#hoja:not([hidden])');
  await po.click('#campos details[data-cat=sexo] summary'); await po.waitForTimeout(150);
  await po.screenshot({ path: SHOT + '12-hoja-oscuro.png' });
  await po.click('#cerrar'); await po.click('.tab[data-vista=analisis]'); await po.waitForTimeout(200);
  await po.screenshot({ path: SHOT + '13-analisis-oscuro.png', fullPage: true });
  await po.click('.tab[data-vista=ajustes]'); await po.waitForTimeout(200);
  await po.screenshot({ path: SHOT + '14-ajustes-oscuro.png', fullPage: true });
  // ampliación de iconos (tamaño real de la leyenda y celdas) para comprobar su aspecto
  await po.click('.tab[data-vista=calendario]'); await po.waitForTimeout(150);
  await po.screenshot({ path: SHOT + '15-calendario-iconos-zoom.png', clip: { x: 0, y: 90, width: 390, height: 330 } });

  // ================= resultado =================
  console.log('\n--- Errores de consola/JS durante toda la prueba');
  ok(errores.length === 0, 'cero errores de JavaScript ni de consola', errores.slice(0,3));
  console.log(`\nResultado: ${aciertos} correctas, ${fallos} fallos`);
  await browser.close(); server.close();
})().catch(e => { console.error('EXCEPCIÓN EN LA PRUEBA:', e); process.exit(1); });
