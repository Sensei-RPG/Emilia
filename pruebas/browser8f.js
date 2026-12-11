const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ dsf: 2 }); const { page } = h;
  await h.arranque();
  // ciclo actual: regla hace 16 días; test de ovulación positivo hace 2 días (día 15 del ciclo); 3 ciclos previos de 28
  const dias = [...H.reglaDe(-16 - 84), ...H.reglaDe(-16 - 56), ...H.reglaDe(-16 - 28), ...H.reglaDe(-16), { fecha: H.mas(-2), test_ovulacion: 'Positivo' }];
  await h.siembra(dias);
  const txt = await page.$eval('#v-hoy', e => e.innerText);
  console.log(txt.replace(/\n+/g, ' | ').slice(0, 900));
  H.ok(/ovulaci/i.test(txt) && !/NaN|undefined/.test(txt), 'Hoy muestra la ovulación con la señal del test sin errores');
  H.ok(await page.$('.tarjeta-senales, [data-senales], .senales') !== null || /test de ovulación/i.test(txt), 'aparece la tarjeta de señales / mención al test', txt.slice(0, 300));
  await page.screenshot({ path: H.SHOT + 'f1-hoy-senal.png', fullPage: true });
  // temperatura basal: salto 3 sobre 6
  const bbt = [...H.reglaDe(-16 - 56), ...H.reglaDe(-16 - 28), ...H.reglaDe(-16)];
  for (let i = 0; i < 16; i++) bbt.push({ fecha: H.mas(-16 + i), temperatura: i < 12 ? 36.3 + (i % 2) * 0.05 : 36.7 });
  const m = {}; bbt.forEach(d => { m[d.fecha] = { ...(m[d.fecha] || {}), ...d }; });
  await h.siembra(Object.values(m));
  const t2 = await page.$eval('#v-hoy', e => e.innerText);
  console.log(t2.replace(/\n+/g, ' | ').slice(0, 700));
  H.ok(!/NaN|undefined/.test(t2), 'Hoy con temperatura basal sin errores');
  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
