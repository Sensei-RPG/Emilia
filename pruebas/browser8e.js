const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ ancho: 390, alto: 844, dsf: 2 }); const { page } = h;
  await h.arranque();
  const dias = []; for (let c = 0; c < 9; c++) H.reglaDe(-14 - 28 * c - (c % 3), 5 + (c % 2)).forEach(d => dias.push(d));
  dias.push({ fecha: H.mas(-2), dolor: 6, sintomas: ['Cólicos', 'Hinchazón'], sangrado: ['Coágulos grandes'] });
  dias.push({ fecha: H.mas(-20), test_ovulacion: 'Positivo', temperatura: 36.7 });
  await h.siembra(dias);
  for (const tema of ['claro', 'oscuro']) {
    await page.emulateMedia({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' }); await h.esperar(300);
    const S = n => page.screenshot({ path: H.SHOT + `e-${tema}-${n}.png` });
    await h.tab('hoy'); await S('1-hoy');
    await h.tab('calendario'); await S('2-mes');
    await page.click('#cal-completa'); await h.esperar(350); await S('3-completa');
    await page.click('#cp-anio'); await h.esperar(450); await S('4-anio');
    await page.click('#cp-cerrar'); await h.esperar(250);
    await h.tab('ajustes');
    await page.click('[data-ir=personalizar]'); await h.esperar(250); await S('5-personalizar');
    await page.click('[data-atras]'); await h.esperar(150);
    await page.click('[data-ir=informe]'); await h.esperar(300);
    await page.evaluate(() => document.querySelector('.inf-barra').scrollIntoView()); await h.esperar(200); await S('6-informe');
    await page.click('[data-atras]'); await h.esperar(150);
    await page.click('[data-ir=calculo]'); await h.esperar(300); await S('7-calculo');
    await page.click('[data-atras]'); await h.esperar(150);
    await page.evaluate(f => E.registro.abrir(f), H.mas(-2)); await h.esperar(350);
    await page.evaluate(() => document.querySelector('.dolor').scrollIntoView({ block: 'center' })); await h.esperar(200); await S('8-dolor');
    await page.evaluate(() => E.registro.cerrar()); await h.esperar(250);
  }
  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
