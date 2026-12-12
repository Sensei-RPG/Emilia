// V9 · TAREA 3: Ajustes › Datos › «Exportar datos (CSV)».
// Comprueba en el navegador (iPhone simulado): el aviso de que NO va cifrado ANTES de exportar (en la página y en el
// diálogo de confirmación), que cancelar no crea nada, que el archivo descargado es un CSV UTF-8 con BOM, separado por «;»,
// con el escapado correcto, que la ruta de «compartir» del iPhone (hoja de compartir) funciona, y que no hay ninguna
// conexión de red. Datos de prueba siempre inventados.
const fs = require('fs');
const H = require('./h8.js');
(async () => {
  const h = await H.iniciar({ dsf: 1 }); const { page, esperar, est } = h;
  // Todas las peticiones de red: ninguna puede salir de localhost (el CSV se crea en el propio navegador)
  const peticiones = [];
  page.on('request', r => peticiones.push(r.url()));
  await h.arranque();
  const irDatos = async () => { await h.tab('ajustes'); await h.tab('ajustes'); await page.click('#v-ajustes [data-ir=datos]'); await esperar(150); };
  const textoAj = () => page.$eval('#v-ajustes', e => e.innerText);

  // Lector de CSV independiente (el mismo de unit9c.js, copiado: las pruebas no comparten código con la app)
  function leerCSV(texto) {
    if (texto.charCodeAt(0) === 0xFEFF) texto = texto.slice(1);
    const filas = []; let fila = [], campo = '', entre = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (entre) { if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else entre = false; } else campo += c; }
      else if (c === '"') entre = true;
      else if (c === ';') { fila.push(campo); campo = ''; }
      else if (c === '\r' && texto[i + 1] === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; i++; }
      else campo += c;
    }
    if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
    return filas;
  }

  // --- 1) sin datos: botón desactivado y explicación
  await h.siembra([]);
  await irDatos();
  H.ok(await page.$eval('[data-acc=exportar-csv]', b => b.disabled) && (await textoAj()).includes('Todavía no hay días anotados'), 'sin datos: el botón «Exportar datos (CSV)» está desactivado y se explica por qué');

  // --- 2) con datos (inventados, con textos difíciles)
  const nota = 'Ha dicho "hola"; luego\nsegunda línea con tildes: áéíóú ñ 🌸';
  const dias = [
    ...H.cuatroCiclos(),
    { fecha: H.mas(-2), regla: undefined, sintomas: ['Cólicos', 'Hinchazón'], animo: ['Feliz'], dolor: 0, temperatura: 36.5, notas: nota },
    { fecha: H.mas(-1), moco: 'Cremoso', sueno: 7.25, notas: ' con espacios ' }
  ];
  const porFecha = {}; dias.forEach(d => { porFecha[d.fecha] = { ...(porFecha[d.fecha] || {}), ...d }; });
  const lista = Object.values(porFecha).map(d => { const x = { ...d }; Object.keys(x).forEach(k => x[k] === undefined && delete x[k]); return x; });
  await h.siembra(lista);
  await irDatos();
  await page.evaluate(() => { navigator.canShare = undefined; });          // fuerza la descarga directa (el iPhone usaría la hoja de compartir)
  const txt = await textoAj();
  H.ok(await page.isVisible('[data-acc=exportar-csv]') && !(await page.$eval('[data-acc=exportar-csv]', b => b.disabled)), 'con datos: el botón «Exportar datos (CSV)» está activo');
  H.ok(/NO va cifrado/.test(txt), 'la página avisa ANTES de exportar de que el CSV NO va cifrado', txt.slice(0, 600));
  H.ok(txt.indexOf('NO va cifrado') < txt.indexOf('Exportar datos (CSV)', txt.indexOf('NO va cifrado')), 'el aviso está encima del botón (se lee antes de pulsarlo)');
  const orden = await page.$$eval('#v-ajustes h2.sec, #v-ajustes [data-acc=exportar-csv], #v-ajustes [data-acc=borrar]', l => l.map(e => e.textContent.trim()));
  H.ok(orden.join('|') === 'Exportar datos|Exportar datos (CSV)|Borrar datos|Borrar todos mis datos', 'orden de la página: Exportar › botón › Borrar (lo peligroso queda al final)', orden);

  // --- 3) cancelar el aviso: no se crea nada
  let descargas = 0; page.on('download', () => { descargas++; });
  est.modo = 'dismiss'; est.ultimo = '';
  await page.click('[data-acc=exportar-csv]'); await esperar(400);
  H.ok(/NO va cifrado/.test(est.ultimo) && /cualquiera/.test(est.ultimo), 'al pulsar sale un diálogo que avisa de que NO va cifrado', est.ultimo);
  H.ok(descargas === 0 && !(await textoAj()).includes('Archivo creado'), 'si cancelas el aviso no se crea ni se descarga nada');

  // --- 4) aceptar: descarga del CSV
  est.modo = 'accept';
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('[data-acc=exportar-csv]')]);
  const nombre = dl.suggestedFilename(), bytes = fs.readFileSync(await dl.path());
  H.ok(nombre === `Emilia-datos-${H.hoyF}.csv`, 'nombre del archivo: Emilia-datos-AAAA-MM-DD.csv', nombre);
  H.ok(bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF, 'el archivo empieza con el BOM UTF-8 (EF BB BF)', [...bytes.slice(0, 4)]);
  const csv = bytes.toString('utf8'), filas = leerCSV(csv);
  const NCOL = await page.evaluate(() => 1 + Campos.CAMPOS.length), idx = id => page.evaluate(i => 1 + Campos.CAMPOS.findIndex(c => c.id === i), id);
  H.ok(filas.length === 1 + lista.length && filas.every(f => f.length === NCOL), `una fila por día (${lista.length}) + cabecera, todas con ${NCOL} columnas`, [filas.length, filas.map(f => f.length).join()]);
  H.ok(filas[0][0] === 'Fecha' && filas[0].includes('Notas') && filas[0].includes('Temperatura basal (°C)'), 'cabecera con los títulos de los campos');
  H.ok(filas.slice(1).map(f => f[0]).join() === lista.map(d => d.fecha).sort().join(), 'ordenado por fecha');
  const f2 = filas.find(f => f[0] === H.mas(-2)), f1 = filas.find(f => f[0] === H.mas(-1));
  H.ok(f2[await idx('notas')] === nota, 'las notas con comillas, «;», salto de línea, tildes y emoji salen EXACTAS', f2[await idx('notas')]);
  H.ok(f2[await idx('sintomas')] === 'Cólicos | Hinchazón' && f2[await idx('animo')] === 'Feliz', 'las listas salen unidas con « | »', f2[await idx('sintomas')]);
  H.ok(f2[await idx('temperatura')] === '36,5' && f2[await idx('dolor')] === '0' && f1[await idx('sueno')] === '7,25', 'decimales con coma y el dolor 0 se conserva', [f2[await idx('temperatura')], f2[await idx('dolor')], f1[await idx('sueno')]]);
  H.ok(f1[await idx('notas')] === ' con espacios ' && f1[await idx('moco')] === 'Cremoso', 'espacios al principio y al final conservados (van entre comillas)');
  H.ok(csv.includes('\r\n') && !/\r\n\r\n/.test(csv) && csv.endsWith('\r\n'), 'filas terminadas en CRLF');
  const msg = await textoAj();
  H.ok(/Archivo creado con \d+ días/.test(msg) && /no va cifrado/i.test(msg), 'después de exportar, la página confirma cuántos días y recuerda que no va cifrado', msg.slice(-300));

  // --- 5) la ruta del iPhone: hoja de compartir (navigator.share)
  await page.evaluate(() => {
    window.__compartido = null;
    navigator.canShare = d => !!(d && d.files && d.files.length);
    navigator.share = async d => { const f = d.files[0]; window.__compartido = { nombre: f.name, tipo: f.type, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) }; };   // se leen los BYTES: File.text() quita el BOM al decodificar
  });
  await page.click('[data-acc=exportar-csv]'); await esperar(500);
  const comp = await page.evaluate(() => window.__compartido);
  H.ok(comp && comp.nombre === nombre && /^text\/csv/.test(comp.tipo) && Buffer.from(comp.bytes).equals(bytes) && comp.bytes[0] === 0xEF, 'con hoja de compartir: se comparte un File text/csv con los MISMOS bytes que el descargado (BOM incluido)', comp && [comp.nombre, comp.tipo, comp.bytes.length, bytes.length]);
  // el usuario cierra la hoja de compartir sin guardar
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('cancelado'); e.name = 'AbortError'; throw e; }; });
  await page.click('[data-acc=exportar-csv]'); await esperar(400);
  H.ok((await textoAj()).includes('Exportación cancelada'), 'si cierras la hoja de compartir: «Exportación cancelada»');
  // Safari rechaza compartir si tardó demasiado desde el toque: se ofrece un botón «Guardar archivo» y funciona con el siguiente toque
  await page.evaluate(() => { navigator.share = async () => { const e = new Error('gesto'); e.name = 'NotAllowedError'; throw e; }; });
  await page.click('[data-acc=exportar-csv]'); await esperar(400);
  H.ok(await page.isVisible('[data-acc=guardar-csv]') && (await textoAj()).includes('Archivo listo'), 'si Safari exige otro toque: aparece «Archivo listo» con el botón «Guardar archivo»');
  await page.evaluate(() => { window.__compartido = null; navigator.share = async d => { window.__compartido = { nombre: d.files[0].name }; }; });
  await page.click('[data-acc=guardar-csv]'); await esperar(400);
  H.ok((await page.evaluate(() => window.__compartido)) && !(await page.$('[data-acc=guardar-csv]')) && (await textoAj()).includes('Archivo guardado'), 'el segundo toque comparte el archivo y quita el botón');

  // --- 6) los demás botones de Datos siguen funcionando (borrar)
  est.modo = 'accept';
  await page.click('[data-acc=borrar]'); await esperar(500);
  H.ok((await page.evaluate(() => Object.keys(E.dias).length)) === 0, '«Borrar todos mis datos» sigue funcionando');

  // --- 7) privacidad: ninguna petición salió de localhost
  const externas = peticiones.filter(u => !/^(http:\/\/localhost:\d+\/|blob:|data:)/.test(u));
  H.ok(externas.length === 0, 'privacidad: ninguna petición de red fuera de localhost durante toda la prueba', externas);
  H.ok(!peticiones.some(u => /\.csv(\?|$)/i.test(u)), 'el CSV no se pide ni se envía a ningún sitio (se crea en el navegador)');

  // --- 8) 320 px y modo oscuro
  await h.siembra(lista);
  await page.setViewportSize({ width: 320, height: 640 });
  await irDatos();
  const r = await page.evaluate(() => ({ sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), cw: document.documentElement.clientWidth }));
  H.ok(r.sw <= r.cw, '320 px: la página Datos no desborda', r);
  await page.screenshot({ path: H.SHOT + '94-datos-320.png', fullPage: true });
  await page.emulateMedia({ colorScheme: 'dark' }); await esperar(150);
  const col = await page.$eval('#v-ajustes .peq', p => ({ c: getComputedStyle(p).color, b: getComputedStyle(document.body).backgroundColor }));
  H.ok(col.c !== col.b, 'modo oscuro: el texto del aviso se distingue del fondo', col);
  await page.screenshot({ path: H.SHOT + '95-datos-oscuro.png', fullPage: true });

  H.ok(h.errores.length === 0, 'sin errores de consola', h.errores);
  console.log(JSON.stringify(H.resumen()));
  await H.cerrar(h);
})().catch(e => { console.error('EXCEPCIÓN', e); process.exit(1); });
