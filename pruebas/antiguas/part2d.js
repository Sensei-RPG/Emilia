
  // ================= 15) SIN CONEXIÓN Y SERVICE WORKER (v7) =================
  console.log('\n--- 15) Sin conexión y service worker');
  await siembra(cuatroCiclos());
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('#v-hoy .anillo'); await esperar(500);
  const cache = await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open('emilia-v7'); return { ks, urls: (await c.keys()).map(r => new URL(r.url).pathname) }; });
  const esperados = ['/', '/index.html', '/db.js', '/campos.js', '/cripto.js', '/prediccion.js', '/ui.js', '/registro.js', '/reglas.js', '/calendario.js', '/hoy.js', '/analisis.js', '/personalizar.js', '/copia.js', '/ajustes.js', '/app.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
  ok(cache.ks.join() === 'emilia-v7', 'solo existe la caché emilia-v7 (las antiguas se borran)', cache.ks);
  ok(esperados.every(u => cache.urls.includes(u)) && cache.urls.length === esperados.length, `la caché contiene los ${esperados.length} archivos de la app`, cache.urls);
  const htmlScripts = await page.$$eval('script[src]', s => s.map(x => '/' + x.getAttribute('src')));
  ok(htmlScripts.every(u => cache.urls.includes(u)) && htmlScripts.length === 14, 'los 14 <script> del HTML están todos en la caché', htmlScripts);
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
  for (const p of ['ciclo', 'modos', 'personalizar', 'copia', 'datos', 'acerca']) {
    await toca('.tab[data-vista=ajustes]'); await toca(`#v-ajustes [data-ir=${p}]`); await sinDesborde('Ajustes › ' + p);
  }
  await toca('.tab[data-vista=ajustes]'); await toca('[data-ir=personalizar]'); await toca('[data-ir=personalizar][data-arg=anticonceptivo]'); await sinDesborde('Personalizar › Anticonceptivo (nombres largos)');
  await ps.screenshot({ path: SHOT + '30-320-personalizar-cat.png', fullPage: true });
  await toca('.tab[data-vista=ajustes]'); await toca('[data-ir=personalizar]'); await toca('[data-ir=personalizar][data-arg=sintomas]'); await sinDesborde('Personalizar › Síntomas (opción propia larga)');
  await toca('.tab[data-vista=calendario]'); await toca('#cal-varias'); await ps.fill('#vr-texto', `${dmy(mas(-100))}\n${dmy(mas(-97))}\nhola`); await sinDesborde('hoja «Añadir varias reglas»'); await toca('#vr-cancelar');
  await toca('#cal-regla'); await sinDesborde('hoja «Regla pasada»'); await toca('#rp-cancelar');
  await toca('.tab[data-vista=analisis]'); await toca(`#v-analisis .hist-b[data-reg-ini="${mas(-14)}"]`); await sinDesborde('hoja «Editar regla»'); await toca('#rp-cancelar');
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
  await tab('analisis'); await page.click(`#v-analisis .hist-b[data-reg-ini="${mas(-14)}"]`); await page.waitForSelector('#hoja-regla:not([hidden])'); await foto('29b-editar-regla-claro.png', false); await page.click('#rp-cancelar');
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
