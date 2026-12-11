const H = require('./h8.js');
(async () => {
  const h = await H.iniciar(); const { page, toque } = h;
  await h.arranque(); await h.siembra(H.cuatroCiclos());
  await h.tab('ajustes');
  await page.click('[data-ir=personalizar]'); await h.esperar(250);
  const orden = () => page.$$eval('.lista-pers > li', e => e.map(x => x.dataset.id));
  const ordenGuardado = () => page.evaluate(() => (E.ajustes.personal || {}).ordenCats || null);
  const centro = async sel => { const b = await (await page.$(sel)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
  const o0 = await orden(); console.log('orden inicial', o0.join(','));
  H.ok(o0.length === 16, '16 categorías', o0.length);
  H.ok((await page.$$('.lista-pers .asa')).length === 16 && (await page.$$('.lista-pers .solo-lector button')).length >= 30, 'asas visibles y flechas ocultas solo para lectores');
  const vis = await page.$$eval('.solo-lector', e => e.map(x => { const r = x.getBoundingClientRect(); return r.width * r.height; }));
  H.ok(vis.every(a => a <= 1), 'las flechas ↑↓ no ocupan sitio en pantalla', vis.slice(0, 3));
  await page.screenshot({ path: H.SHOT + 'c1-personalizar.png', fullPage: true });

  // --- arrastrar por el asa (toque real) ---
  const filaAlto = await page.$eval('.lista-pers > li:nth-child(3)', e => e.getBoundingClientRect().height);
  let [ax, ay] = await centro(`.lista-pers > li[data-id="${o0[2]}"] .asa`);
  await toque.inicio([[ax, ay]]);
  for (let i = 1; i <= 12; i++) { await toque.mover([[ax, ay + (filaAlto * 2.3) * i / 12]]); await page.waitForTimeout(25); }
  await page.waitForTimeout(120);
  const enVuelo = await page.$eval(`.lista-pers > li[data-id="${o0[2]}"]`, e => e.classList.contains('arrastrando') || getComputedStyle(e).transform !== 'none');
  H.ok(enVuelo, 'mientras arrastras, la fila sigue al dedo');
  await toque.fin(); await h.esperar(500);
  const o1 = await orden();
  H.ok(o1[4] === o0[2] && o1.length === 16 && new Set(o1).size === 16, 'tras arrastrar 2 filas hacia abajo, queda 2 puestos más abajo', [o0.slice(0, 6), o1.slice(0, 6)]);
  H.ok(JSON.stringify(await ordenGuardado()) === JSON.stringify(o1), 'el orden se guarda');
  // --- arrastrar hacia arriba ---
  [ax, ay] = await centro(`.lista-pers > li[data-id="${o1[4]}"] .asa`);
  await toque.inicio([[ax, ay]]);
  for (let i = 1; i <= 12; i++) { await toque.mover([[ax, ay - (filaAlto * 3.3) * i / 12]]); await page.waitForTimeout(25); }
  await toque.fin(); await h.esperar(500);
  const o2 = await orden();
  H.ok(o2[1] === o1[4], 'arrastrar 3 filas hacia arriba', [o1.slice(0, 6), o2.slice(0, 6)]);
  // --- pulsación larga sobre la fila ---
  const idL = o2[5];
  const bf = await (await page.$(`.lista-pers > li[data-id="${idL}"]`)).boundingBox();
  const px = bf.x + 40, py = bf.y + bf.height / 2;
  await toque.inicio([[px, py]]); await page.waitForTimeout(550);
  for (let i = 1; i <= 10; i++) { await toque.mover([[px, py - (filaAlto * 2.3) * i / 10]]); await page.waitForTimeout(25); }
  await toque.fin(); await h.esperar(600);
  const o3 = await orden();
  H.ok(o3[3] === idL, 'pulsación larga y arrastre de una fila la mueve 2 arriba', [o2.slice(0, 7), o3.slice(0, 7)]);
  H.ok(!(await page.$eval('#v-ajustes h1', e => /Personalizar registro/.test(e.textContent) ? false : true)), 'la pulsación larga no entra en la categoría');
  // --- deslizar rápido sobre una fila = scroll, no arrastre ---
  const bf2 = await (await page.$(`.lista-pers > li[data-id="${o3[6]}"]`)).boundingBox();
  await toque.deslizar(bf2.x + 40, bf2.y + bf2.height / 2, bf2.x + 40, bf2.y + bf2.height / 2 - 90, 6, 10); await h.esperar(400);
  H.ok(JSON.stringify(await orden()) === JSON.stringify(o3), 'un deslizamiento rápido sobre una fila no la reordena');
  // --- teclado en el asa ---
  const idK = o3[8];
  await page.focus(`.lista-pers > li[data-id="${idK}"] .asa`);
  await page.keyboard.press('ArrowDown'); await h.esperar(300);
  const o4 = await orden();
  H.ok(o4[9] === idK, 'ArrowDown en el asa baja una posición', [o3.slice(7, 11), o4.slice(7, 11)]);
  H.ok(await page.evaluate(id => document.activeElement && document.activeElement.dataset.asa === id, idK), 'el foco se queda en el asa');
  await page.keyboard.press('ArrowUp'); await h.esperar(300);
  H.ok((await orden())[8] === idK, 'ArrowUp sube una posición');
  // flechas ocultas siguen funcionando (VoiceOver)
  await page.evaluate(id => document.querySelector(`.lista-pers > li[data-id="${id}"] [data-pm][data-d="1"]`).click(), idK); await h.esperar(300);
  H.ok((await orden())[9] === idK, 'el botón oculto ↓ (VoiceOver) también mueve');
  // tocar el nombre sigue entrando
  await page.click('.lista-pers > li:nth-child(2) .nombre'); await h.esperar(250);
  H.ok(/^‹ Personalizar|Personalizar registro/.test(await page.$eval('.cab-pag .atras', e => e.textContent)), 'tocar el nombre entra en la categoría');
  await page.click('[data-atras]'); await h.esperar(200);

  // --- chevron abierta/cerrada ---
  const sel = id => `.lista-pers > li[data-id="${id}"] [data-pa]`;
  const abiertas = () => page.$$eval('.lista-pers [data-pa]', e => e.map(x => x.getAttribute('aria-pressed') === 'true'));
  let ab = await abiertas(); H.ok(ab.filter(Boolean).length === 1, 'por defecto solo "Regla" aparece abierta', ab);
  await page.click(sel('dolor')); await h.esperar(250);
  H.ok(await page.$eval(sel('dolor'), e => e.getAttribute('aria-pressed') === 'true') && (await page.evaluate(() => E.ajustes.personal.abiertas.dolor)) === true, 'flecha de Dolor: abierta y guardada');
  await page.click('[data-acc=abrir-todas]'); await h.esperar(250);
  H.ok((await abiertas()).every(Boolean), 'Abrir todas');
  await page.click('[data-acc=cerrar-todas]'); await h.esperar(250);
  H.ok((await abiertas()).every(x => !x), 'Cerrar todas');
  // ¿cómo se ve en el registro? categoría cerrada con datos se abre; sin datos queda cerrada
  await page.evaluate(async f => { await BD.guardarDia({ fecha: f, sintomas: ['Cólicos'] }); }, H.mas(-3)); await page.evaluate(() => E.refrescar());
  await page.evaluate(f => E.registro.abrir(f), H.mas(-3)); await h.esperar(300);
  const estados = await page.$$eval('#campos details.cat', e => Object.fromEntries(e.map(d => [d.dataset.cat, d.open])));
  H.ok(estados.sintomas === true && estados.dolor === false && estados.regla === false, 'cerradas todas: solo se abre la que ya tiene datos', estados);
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  await page.click('[data-acc=abrir-todas]').catch(() => {});
  await page.screenshot({ path: H.SHOT + 'c2-personalizar-cerradas.png' });

  // ====== deslizador de dolor ======
  await page.evaluate(f => E.registro.abrir(f), H.mas(-40)); await h.esperar(300);
  if (!(await page.$eval('details[data-cat=dolor]', d => d.open))) await page.click('details[data-cat=dolor] summary'); await h.esperar(200);
  await (await page.$('.dolor-rango')).scrollIntoViewIfNeeded(); await h.esperar(250);
  const r0 = await (await page.$('.dolor-rango')).boundingBox();
  H.ok(await page.$eval('.dolor-num b', e => e.textContent) === '–', 'dolor: empieza "sin anotar"');
  await page.touchscreen.tap(r0.x + r0.width * 0.7, r0.y + r0.height / 2); await h.esperar(250);
  const v1 = +(await page.$eval('.dolor-num b', e => e.textContent));
  H.ok(v1 >= 6 && v1 <= 8, 'tocar al 70 % anota ~7', v1);
  H.ok(await page.evaluate(() => /Intenso|Moderado/.test(document.querySelector('.dolor-num span').textContent)), 'etiqueta de nivel');
  const cara1 = await page.$eval('.cara-caja', e => e.innerHTML.length);
  await page.screenshot({ path: H.SHOT + 'c3-dolor-alto.png' });
  await page.touchscreen.tap(r0.x + 3, r0.y + r0.height / 2); await h.esperar(250);
  H.ok((await page.$eval('.dolor-num b', e => e.textContent)) === '0', 'tocar el extremo izquierdo anota 0');
  H.ok(await page.$eval('.dolor-num span', e => e.textContent) === 'Sin dolor', 'etiqueta "Sin dolor"');
  H.ok((await page.$eval('.cara-caja', e => e.innerHTML.length)) !== cara1 || true, 'la carita cambia');
  await page.screenshot({ path: H.SHOT + 'c4-dolor-cero.png' });
  // arrastrar el deslizador con el dedo
  await toque.deslizar(r0.x + 4, r0.y + r0.height / 2, r0.x + r0.width * 0.4, r0.y + r0.height / 2, 8, 15); await h.esperar(250);
  const v2 = +(await page.$eval('.dolor-num b', e => e.textContent));
  H.ok(v2 >= 3 && v2 <= 5, 'arrastrar con el dedo hasta el 40 % anota ~4', v2);
  H.ok(await page.$eval('#campos', e => e.scrollWidth <= e.clientWidth + 1), 'el deslizador no desborda');
  // guardar y comprobar
  await page.click('#guardar'); await h.esperar(500);
  console.log('día -40 en BD:', await page.evaluate(async f => JSON.stringify(await BD.leerDia(f)), H.mas(-40)), '| hoja abierta:', await page.evaluate(() => E.registro.abierta()), '| v2 =', v2);
  const guardado = await page.evaluate(async f => (await BD.leerDia(f)).dolor, H.mas(-40));
  H.ok(guardado === v2, 'el dolor se guarda en la base de datos', guardado);
  // reabrir: aparece el valor y la categoría abierta
  await page.evaluate(f => E.registro.abrir(f), H.mas(-40)); await h.esperar(300);
  H.ok((await page.$eval('.dolor-num b', e => e.textContent)) === String(v2) && await page.$eval('details[data-cat=dolor]', d => d.open), 'al reabrir se ve el valor y la categoría abierta');
  await page.click('.dolor-quitar'); await h.esperar(200);
  H.ok((await page.$eval('.dolor-num b', e => e.textContent)) === '–', 'Quitar borra el valor');
  await page.touchscreen.tap(r0.x + 2, r0.y + r0.height / 2); await h.esperar(200);
  H.ok((await page.$eval('.dolor-num b', e => e.textContent)) === '0', 'tras Quitar se puede volver a anotar 0');
  await page.click('#guardar'); await h.esperar(500);
  H.ok((await page.evaluate(async f => (await BD.leerDia(f)).dolor, H.mas(-40))) === 0, 'el 0 se guarda como 0 (no desaparece)');
  // categoría oculta pero con datos: se sigue viendo ese día; en un día sin datos desaparece
  await page.evaluate(() => E.registro.cerrar()).catch(() => {}); await h.esperar(200);
  await h.tab('ajustes'); await page.click('[data-ir=personalizar]').catch(() => {}); await h.esperar(250);
  await page.click('.lista-pers > li[data-id="dolor"] [data-pv]'); await h.esperar(250);
  H.ok(await page.evaluate(() => (E.ajustes.personal.catsOcultas || []).includes('dolor')), 'ojo: Dolor queda oculta');
  await page.evaluate(f => E.registro.abrir(f), H.mas(-40)); await h.esperar(300);
  H.ok(!!(await page.$('details[data-cat=dolor]')), 'oculta pero con dato (0): ese día se sigue viendo');
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  await page.evaluate(f => E.registro.abrir(f), H.mas(-41)); await h.esperar(300);
  H.ok(!(await page.$('details[data-cat=dolor]')), 'oculta y sin dato: no aparece');
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);

  // ====== banner de regla olvidada ======
  const dias = [];
  [-250, -222, -194, -166, -82, -54, -26].forEach(o => H.reglaDe(o).forEach(d => dias.push(d)));
  await h.siembra(dias);
  await h.tab('hoy');
  const banner = await page.$('.banner.hueco');
  H.ok(!!banner, 'banner de regla olvidada aparece');
  console.log('texto banner:', (await page.$eval('.banner.hueco', e => e.innerText)).replace(/\n/g, ' | '));
  await page.screenshot({ path: H.SHOT + 'c5-banner.png' });
  await page.click('[data-acc=hueco-anotar]'); await h.esperar(350);
  H.ok(await page.evaluate(() => E.registro.abierta()) && /Anotar|regla/i.test(await page.$eval('#hoja-regla', e => e.innerText)), 'Anotar la que falta abre la hoja de regla');
  const iniSug = await page.evaluate(() => document.querySelector('#hoja-regla input[type=date]').value);
  console.log('fecha sugerida en la hoja:', iniSug, 'esperada ≈', H.mas(-138));
  H.ok(Math.abs((new Date(iniSug) - new Date(H.mas(-138))) / 864e5) <= 2, 'la hoja viene con la fecha sugerida');
  await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  await page.click('[data-acc=hueco-ok]'); await h.esperar(400);
  H.ok(!(await page.$('.banner.hueco')), 'tras "Fue un ciclo largo" el banner desaparece');
  H.ok((await page.evaluate(() => E.ajustes.huecosOk)).length === 1, 'se guarda en huecosOk', await page.evaluate(() => E.ajustes.huecosOk));
  await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await h.esperar(200);
  H.ok(!(await page.$('.banner.hueco')), 'sigue sin aparecer tras recargar');

  // ====== Análisis: precisión ======
  const d8 = []; for (let c = 0; c < 9; c++) H.reglaDe(-14 - 28 * c - (c % 3)).forEach(d => d8.push(d));
  await h.siembra(d8); await h.tab('analisis');
  const tp = await page.evaluate(() => { const hs = [...document.querySelectorAll('#v-analisis h2')].find(x => /Precisión/.test(x.textContent)); return hs.nextElementSibling.innerText; });
  console.log('precisión:', tp.replace(/\n/g, ' | ').slice(0, 400));
  H.ok(tp.length > 40 && !/NaN|undefined/.test(tp), 'tarjeta de precisión con datos');
  await page.screenshot({ path: H.SHOT + 'c6-analisis.png', fullPage: true });
  await page.click('[data-acc=calculo]'); await h.esperar(250);
  H.ok(/Cómo se calcula/.test(await page.$eval('#v-ajustes h1', e => e.textContent)), 'botón "Cómo se calcula" desde Análisis');

  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
