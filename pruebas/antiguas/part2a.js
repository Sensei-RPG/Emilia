
  // ======================= V7 =======================
  const dmy = f => f.split('-').reverse().join('/');
  const irAj = async id => { await tab('ajustes'); await tab('ajustes'); if (id) { await page.click(`#v-ajustes [data-ir=${id}]`); await esperar(120); } };   // 2 toques: el segundo vuelve al índice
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
  ok(filasIdx.join() === 'Ciclo,Modos,Personalizar registro,Copia de seguridad,Datos,Acerca de', 'el índice solo lista los nombres de las secciones', filasIdx);
  ok((await page.$$('#v-ajustes input')).length === 0 && (await page.$$('#v-ajustes .sw-btn')).length === 0, 'el índice no contiene ajustes sueltos (ni campos ni interruptores)');
  const segs = await page.$$eval('#v-ajustes .seg button', b => b.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')));
  ok(segs.join() === 'Automático:true,Claro:false,Oscuro:false', 'arriba del todo: selector de apariencia (Automático marcado)', segs);
  ok((await page.$$eval('#v-ajustes .fila-nav .res', r => r.map(x => x.textContent))).join('|') === 'Automático|Ninguno activo|Por defecto|Sin copias||Emilia 7', 'cada fila resume su estado', await page.$$eval('#v-ajustes .fila-nav .res', r => r.map(x => x.textContent)));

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
  ok((await h1()) === 'Acerca de' && (await txt('#v-ajustes')).includes('Emilia 7'), 'página Acerca de: versión Emilia 7');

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
  await page.click('[data-tema=claro]'); await esperar(150);
  ok((await bg()) === CLARO && (await attrTema()) === 'claro' && (await E_(`E.ajustes.tema`)) === 'claro', 'Claro fuerza el modo claro aunque el iPhone esté en oscuro');
  ok((await page.getAttribute('[data-tema=claro]', 'aria-pressed')) === 'true' && (await page.getAttribute('[data-tema=auto]', 'aria-pressed')) === 'false', 'el selector marca la opción elegida');
  ok((await E_(`localStorage.getItem('emilia-tema')`)) === 'claro', 'el tema se copia en localStorage (para aplicarlo antes de pintar)');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.click('[data-tema=oscuro]'); await esperar(150);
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
  await page.click('[data-atras]'); await page.click('[data-tema=claro]'); await esperar(100); await page.click('[data-ir=acerca]');
  const cCla = await contraste();
  console.log('       contraste WCAG  oscuro:', JSON.stringify(cOsc, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), ' claro:', JSON.stringify(cCla, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  ok(cOsc.ink >= 7 && cCla.ink >= 7, 'texto principal con contraste AAA (≥7) en claro y oscuro');
  ok(cOsc.mut >= 4.5 && cCla.mut >= 4.5, 'texto secundario con contraste AA (≥4,5) en claro y oscuro', [cOsc.mut, cCla.mut]);
  await page.click('[data-atras]'); await page.click('[data-tema=auto]'); await esperar(100);
  ok((await attrTema()) === null && (await E_(`E.ajustes.tema`)) === 'auto', 'volver a Automático quita el forzado');
  await page.emulateMedia({ colorScheme: 'light' });
