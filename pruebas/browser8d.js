const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ ancho: 320, alto: 640, dsf: 2 }); const { page, toque } = h;
  await h.arranque();
  const dias = [...H.cuatroCiclos(), { fecha: H.mas(-2), dolor: 6, sintomas: ['Cólicos', 'Hinchazón'], sangrado: ['Coágulos grandes'], notas: 'Una nota larga '.repeat(8) }];
  await h.siembra(dias);
  const desborde = async nombre => {
    const r = await page.evaluate(() => {
      const w = window.innerWidth, malos = [];
      document.querySelectorAll('body *').forEach(e => {
        if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
        const b = e.getBoundingClientRect();
        if (b.width && (b.right > w + 1 || b.left < -1) && !e.closest('.inf-prev, .anio-scroll, svg, .solo-lector, .cal-pantalla.anio')) malos.push((e.id || e.className || e.tagName) + ':' + Math.round(b.left) + '→' + Math.round(b.right));
      });
      return { sw: document.documentElement.scrollWidth, w, malos: malos.slice(0, 6) };
    });
    H.ok(r.sw <= r.w && r.malos.length === 0, `320 px sin desborde: ${nombre}`, r);
  };
  await desborde('Hoy');
  await h.tab('calendario'); await h.esperar(200); await desborde('Calendario (mes)');
  await page.screenshot({ path: H.SHOT + 'd1-320-mes.png' });
  await page.click('#cal-completa'); await h.esperar(350); await desborde('Calendario (pantalla completa)');
  await page.screenshot({ path: H.SHOT + 'd2-320-completa.png' });
  await page.click('#cp-anio'); await h.esperar(350); await desborde('Calendario (año)');
  await page.screenshot({ path: H.SHOT + 'd3-320-anio.png' });
  const miniW = await page.$eval('.mini', e => e.getBoundingClientRect().width); console.log('ancho mini-mes:', miniW);
  await page.click('#cp-cerrar'); await h.esperar(250);
  await h.tab('analisis'); await desborde('Análisis');
  await page.screenshot({ path: H.SHOT + 'd4-320-analisis.png', fullPage: true });
  await h.tab('ajustes');
  for (const p of ['personalizar', 'recordatorios', 'informe', 'calculo', 'copia']) {
    await page.click(`[data-ir=${p}]`); await h.esperar(250); await desborde('Ajustes › ' + p);
    await page.screenshot({ path: H.SHOT + `d5-320-${p}.png`, fullPage: true });
    await page.click('[data-atras]'); await h.esperar(150);
  }
  await page.evaluate(f => E.registro.abrir(f), H.mas(-2)); await h.esperar(350);
  await desborde('Registro del día (con dolor, notas)');
  await page.screenshot({ path: H.SHOT + 'd6-320-registro.png' });
  await page.evaluate(() => E.registro.cerrar());
  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
