
  // ================= 9) PERSONALIZAR REGISTRO =================
  console.log('\n--- 9) Personalizar registro');
  await siembra([...cuatroCiclos(), { fecha: hoyF, animo: ['Feliz'], anticonceptivo: ['Condón'] }]);
  await irAj('personalizar');
  ok((await h1()) === 'Personalizar registro', 'página Personalizar registro');
  const nomCats = () => page.$$eval('#v-ajustes .lista-pers li > .nombre > span', s => s.map(x => x.textContent.replace(/ ›$/, '')));
  let nc = await nomCats();
  ok(nc.length === 14 && nc[0] === 'Regla' && nc[13] === 'Notas', '14 categorías en el orden por defecto (Regla … Notas)', nc);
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
  for (let i = 0; i < 3; i++) { await page.click('[data-pm=sintomas][data-d="-1"]'); await esperar(150); }
  ok((await E_(`document.activeElement.getAttribute('data-pm')`)) === 'sintomas', 'tras mover, el foco sigue en el botón de esa categoría');
  nc = await nomCats();
  ok(nc.slice(0, 4).join() === 'Regla,Síntomas,Relaciones y deseo,Anticonceptivo', 'Síntomas sube 3 puestos', nc.slice(0, 5));
  await abrirDia(mas(-1));
  const orden1 = await catsHoja();
  ok(orden1[0] === 'Regla' && orden1[1] === 'Síntomas' && orden1[2] === 'Relaciones y deseo', 'el registro del día respeta el nuevo orden', orden1.slice(0, 4));
  await cerrarHoja();

  // opciones de una categoría
  await irAj('personalizar');
  await page.click('[data-ir=personalizar][data-arg=anticonceptivo]'); await esperar(120);
  ok((await h1()) === 'Anticonceptivo' && (await txt('#v-ajustes .atras')).trim() === '‹ Personalizar registro', 'página de la categoría: título y Atrás con el nombre correcto', await txt('#v-ajustes .atras'));
  const opcs = () => page.$$eval('#v-ajustes .lista-pers li > .nombre > span', s => s.map(x => x.textContent.trim()));
  ok((await opcs()).length === 10 && (await opcs())[0] === 'Condón', '10 opciones de anticonceptivo, "Condón" la primera');
  await page.click('[data-ov="Condón"]'); await esperar(150);
  ok(JSON.stringify(await E_(`E.ajustes.personal.opcOcultas`)) === '{"anticonceptivo":["Condón"]}', 'ocultar la opción "Condón"');
  await page.click('[data-om="DIU"][data-d="-1"]'); await esperar(150); await page.click('[data-om="DIU"][data-d="-1"]'); await esperar(150);
  ok((await opcs()).slice(0, 3).join() === 'DIU,Condón,Píldora', 'DIU sube dos puestos', (await opcs()).slice(0, 4));
  ok((await E_(`document.activeElement.getAttribute('data-om')`)) === 'DIU', 'el foco sigue en el botón de DIU');
  // opciones propias
  await page.click('[data-oa=anticonceptivo]'); await esperar(100);
  ok((await txt('#pz-err')).includes('Escribe el nombre'), 'añadir sin escribir nada: error');
  await page.fill('#pz-nueva', 'diu'); await page.click('[data-oa=anticonceptivo]'); await esperar(100);
  ok((await txt('#pz-err')).includes('Ya existe'), 'añadir "diu": rechaza el duplicado (sin distinguir mayúsculas)');
  await page.fill('#pz-nueva', 'x'.repeat(31)); await page.click('[data-oa=anticonceptivo]'); await esperar(100);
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
  ok((await E_(`JSON.stringify(E.ajustes.personal)`)) === '{}' && (await nomCats()).slice(0, 5).join() === 'Regla,Relaciones y deseo,Anticonceptivo,Ánimo,Síntomas', 'restablecer todo: ajuste vacío y orden original');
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
  await tab('analisis');
  ok((await page.$$('#v-analisis .hist-b[data-reg-ini]')).length >= 4, 'las reglas nuevas aparecen en el Historial');

  // ================= 11) EDITAR Y BORRAR UNA REGLA ENTERA =================
  console.log('\n--- 11) Editar y borrar una regla desde el Historial');
  await siembra([...cuatroCiclos(), { fecha: mas(-12), regla: 'Medio', animo: ['Feliz'] }]);
  await tab('analisis');
  const fila = ini => `#v-analisis .hist-b[data-reg-ini="${ini}"]`;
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
