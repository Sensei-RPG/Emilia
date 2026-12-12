// V9 · TAREA 2: la fase del ciclo en palabras en la pestaña Hoy («Día 22 · fase lútea»).
// Comprueba en el navegador (iPhone simulado): que aparece cuando debe y SOLO cuando debe, que el texto es el
// esperado, el orden en la pantalla, lo que lee un lector de pantalla (árbol de accesibilidad), modo oscuro y 320 px.
// Datos de prueba siempre inventados (fechas relativas a hoy).
const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ dsf: 1 }); const { page, esperar } = h;
  await h.arranque();
  const reglas = (...offs) => offs.flatMap(o => H.reglaDe(o));
  const card = () => page.$('#v-hoy .tarjeta-fase');
  const titulo = async () => (await card()) ? (await page.textContent('#v-hoy .tarjeta-fase h3')).trim() : null;

  // --- 1) un ciclo normal: día 22 de 28 → fase lútea
  await h.siembra(reglas(-105, -77, -49, -21));
  H.ok((await titulo()) === 'Día 22 · fase lútea', 'ejemplo del encargo en pantalla: «Día 22 · fase lútea»', await titulo());
  const t = await page.$eval('#v-hoy .tarjeta-fase', e => e.innerText.replace(/\s+/g, ' ').trim());
  H.ok(/puede haber más cansancio/.test(t) && /Cada cuerpo es distinto/.test(t) && /no un diagnóstico/.test(t), 'lleva la frase prudente y el aviso («puede», «no un diagnóstico»)', t);
  // orden en la pantalla: tira de 7 días › fase › detalles
  const orden = await page.$$eval('#v-hoy > *', l => l.map(x => x.className.split(' ')[0] || x.tagName.toLowerCase()));
  const iSem = orden.indexOf('semana'), iFase = orden.indexOf('tarjeta'), iDet = orden.indexOf('detalles');
  H.ok(iSem >= 0 && iFase > iSem && iDet > iFase, 'orden en Hoy: tira de 7 días › tarjeta de la fase › detalles', orden);

  // --- 2) accesibilidad: lo que oye VoiceOver
  const h3 = await page.$eval('#v-hoy .tarjeta-fase h3', e => ({ label: e.getAttribute('aria-label'), id: e.id }));
  H.ok(h3.label === 'Día 22, fase lútea' && !h3.label.includes('·'), 'el título lleva aria-label «Día 22, fase lútea» (sin el «·»)', h3);
  H.ok(await page.$eval('#v-hoy .tarjeta-fase', (e, id) => e.tagName === 'SECTION' && e.getAttribute('aria-labelledby') === id, h3.id), 'la tarjeta es una región (<section>) nombrada por su título');
  let arbol = '';
  try { arbol = await page.locator('#v-hoy .tarjeta-fase').ariaSnapshot(); } catch (e) { arbol = 'ERROR ' + e.message; }
  H.ok(/heading "Día 22, fase lútea"/.test(arbol), 'árbol de accesibilidad: encabezado «Día 22, fase lútea»', arbol);
  H.ok(/region "Día 22, fase lútea"/.test(arbol) || /Día 22, fase lútea/.test(arbol), 'árbol de accesibilidad: la región se anuncia con su nombre', arbol);

  // --- 3) las 4 fases en su día (ciclos de 28 días, la ovulación se estima el día 15)
  const caso = async (inicioUltima, esperado, nombre, aj) => {
    await h.siembra(reglas(inicioUltima - 84, inicioUltima - 56, inicioUltima - 28, inicioUltima), aj);
    H.ok((await titulo()) === esperado, nombre, await titulo());
  };
  await caso(-1, 'Día 2 · fase menstrual', 'día 2: fase menstrual');
  await caso(-9, 'Día 10 · fase folicular', 'día 10: fase folicular');
  await caso(-14, 'Día 15 · fase ovulatoria', 'día 15: fase ovulatoria');
  await caso(-19, 'Día 20 · fase lútea', 'día 20: fase lútea');

  // --- 4) «Mostrar ventana fértil» desactivado: sin fase ovulatoria ni palabras de ovulación/fertilidad
  await caso(-14, 'Día 15 · fase folicular', 'sin ventana fértil, día 15: fase folicular', { fertil: false });
  const t4 = await page.$eval('#v-hoy .tarjeta-fase', e => e.innerText);
  H.ok(!/ovula|f[eé]rtil|embarazo/i.test(t4), 'sin ventana fértil: la tarjeta no menciona ovulación, fertilidad ni embarazo', t4);

  // --- 5) cuándo NO aparece
  await h.siembra([]);
  H.ok(!(await card()), 'sin ningún dato: no aparece');
  await h.siembra(H.reglaDe(-10));
  H.ok(!(await card()), 'con una sola regla anotada (aún sin ciclo completo): no aparece');
  await h.siembra(reglas(-119, -91, -63, -35));
  H.ok(!(await card()) && /Retraso/.test(await page.$eval('#v-hoy .anillo-titulo', e => e.textContent)), 'con retraso: no aparece (el anillo ya explica el retraso)');
  await h.siembra(reglas(-105, -77, -49, -21), { embarazo: { fur: H.mas(-60) } });
  H.ok(!(await card()), 'en modo embarazo: no aparece');
  await h.siembra(reglas(-700, -672));
  H.ok(!(await card()), 'con la última regla hace casi 2 años: no aparece');

  // --- 6) perimenopausia: aviso específico
  await h.siembra(reglas(-105, -77, -49, -21), { perimenopausia: true });
  H.ok(/perimenopausia/.test(await page.$eval('#v-hoy .tarjeta-fase', e => e.innerText)), 'en perimenopausia el aviso lo menciona');

  // --- 7) se actualiza sola al anotar: «Mi regla empezó hoy» → Día 1 · fase menstrual
  await h.siembra(reglas(-112, -84, -56, -28));
  H.ok((await titulo()) === 'Día 29 · fase lútea', 'antes de anotar: Día 29 · fase lútea', await titulo());
  await page.click('[data-acc=inicio]'); await esperar(500);
  H.ok((await titulo()) === 'Día 1 · fase menstrual', 'tras pulsar «Mi regla empezó hoy» la tarjeta pasa a «Día 1 · fase menstrual»', await titulo());

  // --- 8) modo oscuro y 320 px: se ve, no desborda, texto legible
  await h.siembra(reglas(-105, -77, -49, -21));
  for (const esquema of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: esquema }); await esperar(150);
    const r = await page.$eval('#v-hoy .tarjeta-fase', e => {
      const cs = getComputedStyle(e), h3 = getComputedStyle(e.querySelector('h3')), p = getComputedStyle(e.querySelector('p')), q = getComputedStyle(e.querySelector('p.peq'));
      const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      return { fondo: cs.backgroundColor, h3: contraste(h3.color, cs.backgroundColor), p: contraste(p.color, cs.backgroundColor), peq: contraste(q.color, cs.backgroundColor), tam: parseFloat(q.fontSize) };
    });
    H.ok(r.h3 >= 4.5 && r.p >= 4.5 && r.peq >= 4.5 && r.tam >= 14, `modo ${esquema === 'dark' ? 'oscuro' : 'claro'}: contraste del texto ≥ 4,5:1 y letra pequeña ≥ 14 px`, r);
    await page.screenshot({ path: H.SHOT + `92-hoy-fase-${esquema}.png`, fullPage: true });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 320, height: 640 }); await esperar(200);
  const r320 = await page.evaluate(() => { const c = document.querySelector('#v-hoy .tarjeta-fase').getBoundingClientRect(); return { sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), cw: document.documentElement.clientWidth, izq: Math.round(c.left), dcha: Math.round(c.right) }; });
  H.ok(r320.sw <= r320.cw && r320.izq >= 0 && r320.dcha <= r320.cw, '320 px: la tarjeta cabe entera y no hay desborde horizontal', r320);
  await page.screenshot({ path: H.SHOT + '93-hoy-fase-320.png', fullPage: true });

  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
