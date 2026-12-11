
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
  await page.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: "const CACHE = 'emilia-v8';" }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('Hay una versión nueva: Emilia 8') && await page.isVisible('[data-acc=actualizar]'), 'versión 8 publicada: avisa y enseña "Actualizar ahora"', await txt('#ac-estado'));
  await page.unroute(reSw);
  global.__ignorarRed = true;
  await page.route(reSw, r => r.abort());
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo comprobar') && !(await page.isVisible('[data-acc=actualizar]')), 'sin red: "No se pudo comprobar" y se oculta el botón de actualizar', await txt('#ac-estado'));
  await page.unroute(reSw);
  await page.route(reSw, r => r.fulfill({ status: 404, body: 'no' }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo comprobar'), 'respuesta 404: "No se pudo comprobar"');
  await page.unroute(reSw);
  await page.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '<html>captive portal</html>' }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  ok((await txt('#ac-estado')).includes('No se pudo leer la versión'), 'respuesta sin número de versión (portal cautivo, etc.): "No se pudo leer la versión"');
  await page.unroute(reSw);
  global.__ignorarRed = false;
  await page.route(reSw, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: "const CACHE = 'emilia-v8';" }));
  await page.click('[data-acc=buscar]'); await esperar(500);
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('[data-acc=actualizar]')]);
  await page.waitForSelector('#v-hoy .anillo'); await esperar(200);
  ok((await E_(`Object.keys(E.dias).length`)) === 20, '"Actualizar ahora": recarga la app y conserva los datos (20 días)');
  await page.unroute(reSw);

  // ================= 14) CAMPO DE FECHA DEL MODO EMBARAZO =================
  console.log('\n--- 14) Campo de fecha alineado');
  await irAj('modos');
  const cajaF = await page.$eval('#aj-fur', el => { const r = el.getBoundingClientRect(), l = el.closest('label').getBoundingClientRect(), cs = getComputedStyle(el); return { x: r.x, w: r.width, lx: l.x, lw: l.width, ta: cs.textAlign, ml: cs.marginLeft, mr: cs.marginRight }; });
  ok(Math.abs(cajaF.x - cajaF.lx) < 1 && Math.abs(cajaF.w - cajaF.lw) < 1, 'el campo de fecha ocupa exactamente el ancho de su etiqueta (empieza y acaba donde ella)', cajaF);
  ok(cajaF.ta === 'left' && cajaF.ml === '0px' && cajaF.mr === '0px', 'texto alineado a la izquierda y sin márgenes automáticos', cajaF);
  await page.screenshot({ path: SHOT + '20-modos-claro.png', fullPage: true });
