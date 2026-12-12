// V9 · TAREA 3: exportar.js (el CSV). Función pura: se prueba con datos inventados, sin navegador.
// La prueba más importante es la «de ida y vuelta»: se crea el CSV y se lee con un lector de CSV escrito AQUÍ,
// aparte (no el del código que se prueba), para comprobar que sale exactamente lo que entró, también con comillas,
// punto y coma, saltos de línea, tildes y emojis.
const E = require('./entorno.js');
const X = require(E.ruta('exportar.js'));
const C = require(E.ruta('campos.js'));
const CAMPOS = C.CAMPOS;
let n = 0, fallos = 0;
const ok = (c, m, x) => { n++; if (!c) { fallos++; console.log('FALLO  ' + m, x === undefined ? '' : JSON.stringify(x)); } else console.log('OK     ' + m); };

// Lector de CSV independiente: separador «;», comillas dobles, «""» = una comilla, saltos de línea dentro de comillas.
function leerCSV(texto) {
  if (texto.charCodeAt(0) === 0xFEFF) texto = texto.slice(1);
  const filas = []; let fila = [], campo = '', entre = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entre) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else entre = false; } else campo += c;
    } else if (c === '"') entre = true;
    else if (c === ';') { fila.push(campo); campo = ''; }
    else if (c === '\r' && texto[i + 1] === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; i++; }
    else campo += c;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

// Comprobación del propio lector (para que la prueba de ida y vuelta no sea un círculo vicioso): un CSV escrito A MANO
const a_mano = leerCSV('﻿a;"b;c";"d ""e"""\r\n"x\ny";;z\r\n');
ok(JSON.stringify(a_mano) === JSON.stringify([['a', 'b;c', 'd "e"'], ['x\ny', '', 'z']]), 'el lector de CSV de la prueba entiende comillas, «""», «;» y saltos dentro de comillas', a_mano);

const NCOL = 1 + CAMPOS.length;
const idx = id => 1 + CAMPOS.findIndex(c => c.id === id);   // columna de un campo (la 0 es la fecha)

// ---------- estructura ----------
const csv0 = X.crearCSV([], CAMPOS);
ok(csv0.charCodeAt(0) === 0xFEFF, 'empieza con el BOM (U+FEFF)');
ok(Buffer.from(csv0, 'utf8').slice(0, 3).equals(Buffer.from([0xEF, 0xBB, 0xBF])), 'en bytes UTF-8 son EF BB BF (lo que Excel necesita)');
ok(csv0.charCodeAt(1) !== 0xFEFF, 'el BOM aparece una sola vez');
const cab = leerCSV(csv0);
ok(cab.length === 1 && cab[0].length === NCOL, 'sin días: solo la fila de cabecera, con ' + NCOL + ' columnas', cab);
ok(cab[0][0] === 'Fecha' && CAMPOS.every((c, i) => cab[0][i + 1] === c.titulo), 'cabecera: «Fecha» y el título de cada campo del registro, en el orden de Campos.CAMPOS', cab[0]);
ok(CAMPOS.length === 19 && cab[0].includes('Temperatura basal (°C)') && cab[0].includes('Notas') && cab[0].includes('Perimenopausia'), 'están TODOS los campos (19), también los que solo salen con ciertos modos');
ok(csv0.endsWith('\r\n') && csv0.split('\r\n').length === 2, 'las filas acaban en CRLF y hay un salto final');
ok(csv0.slice(1).split('\r\n')[0].split(';').length === NCOL, 'las columnas se separan con punto y coma («;»), como espera Excel en español');
ok(X.crearCSV(null, CAMPOS) === csv0 && X.crearCSV(undefined, CAMPOS) === csv0 && X.crearCSV('hola', CAMPOS) === csv0, 'entrada que no es una lista: cabecera sola, sin error');

// ---------- un día completo ----------
const dia = {
  fecha: '2026-03-05', regla: 'Medio', sangrado: ['Coágulos pequeños', 'Doble protección'], sexo: ['Protegidas', 'Deseo alto'], anticonceptivo: ['Píldora'],
  animo: ['Feliz', 'Cambios de humor'], sintomas: ['Cólicos', 'Dolor de cabeza'], dolor: 0, moco: 'Clara de huevo', digestion: ['Normal'], actividad: ['Yoga', 'Caminar'],
  test_ovulacion: 'Positivo', test_embarazo: 'Negativo', peri: ['Sofocos'], otros: ['Viaje'], temperatura: 36.5, agua: 6, sueno: 7.25, peso: 60.4, notas: 'Día tranquilo'
};
const csv1 = X.crearCSV([dia], CAMPOS), t1 = leerCSV(csv1);
ok(t1.length === 2 && t1[1].length === NCOL, 'un día: cabecera + 1 fila, ambas con ' + NCOL + ' columnas', t1.map(f => f.length));
ok(t1[1][0] === '2026-03-05', 'la fecha va en formato AAAA-MM-DD (Excel la reconoce como fecha)');
ok(t1[1][idx('sintomas')] === 'Cólicos | Dolor de cabeza' && t1[1][idx('animo')] === 'Feliz | Cambios de humor' && t1[1][idx('actividad')] === 'Yoga | Caminar', 'las listas se unen con « | »', [t1[1][idx('sintomas')], t1[1][idx('animo')]]);
ok(t1[1][idx('sangrado')] === 'Coágulos pequeños | Doble protección', 'las tildes de las listas salen bien');
ok(t1[1][idx('regla')] === 'Medio' && t1[1][idx('moco')] === 'Clara de huevo' && t1[1][idx('test_ovulacion')] === 'Positivo', 'los campos de una sola opción salen como texto');
ok(t1[1][idx('dolor')] === '0', 'el dolor 0 se escribe «0» (no se confunde con «sin anotar»)', t1[1][idx('dolor')]);
ok(t1[1][idx('temperatura')] === '36,5' && t1[1][idx('sueno')] === '7,25' && t1[1][idx('peso')] === '60,4' && t1[1][idx('agua')] === '6', 'decimales con coma («36,5») y enteros sin decimales', [t1[1][idx('temperatura')], t1[1][idx('sueno')], t1[1][idx('peso')], t1[1][idx('agua')]]);
ok(!csv1.slice(1).split('\r\n')[1].includes('36.5'), 'no queda ningún decimal con punto en la fila');
ok(Buffer.from(csv1, 'utf8').toString('utf8') === csv1, 'el texto sobrevive a la conversión a bytes UTF-8 y vuelta');

// ---------- vacíos ----------
const t2 = leerCSV(X.crearCSV([{ fecha: '2026-03-06' }, { fecha: '2026-03-07', animo: [], regla: '', notas: null, temperatura: undefined, dolor: NaN, agua: Infinity }], CAMPOS));
ok(t2.length === 3 && t2[1].slice(1).every(c => c === '') && t2[2].slice(1).every(c => c === ''), 'campos sin anotar, listas vacías, null, undefined, NaN e Infinity: celdas vacías', t2);
ok(t2[1][0] === '2026-03-06' && t2[1].length === NCOL, 'una fila con solo fecha tiene igualmente todas las columnas');

// ---------- escapado: la prueba de ida y vuelta ----------
const raras = [
  'comillas "dobles" en medio', '"empieza y acaba entre comillas"', 'punto y coma; en medio', ';', 'dos;;seguidos', '"', '""', '"";"";""',
  'salto\nde línea', 'salto\r\nWindows', 'salto final\n', '\nsalto inicial', 'tabulador\ten medio', ' espacio al principio', 'espacio al final ', '   ', 'coma, normal',
  'tildes: áéíóú ÁÉÍÓÚ ñ Ñ ü ¿? ¡! º ª €', 'emoji 🌸💧 y símbolos °C ±', 'barra | vertical', 'una línea muy larga '.repeat(100), '=SUMA(A1:A2)', '+34 600 000 000', '@usuario', '-guion', "comilla 'simple'", 'a\\b', '<b>html</b> & "x"'
];
const diasRaros = raras.map((t, i) => ({ fecha: '2026-04-' + String(i + 1).padStart(2, '0'), notas: t, sintomas: [t, 'otro'] }));
const trs = leerCSV(X.crearCSV(diasRaros, CAMPOS));
ok(trs.length === raras.length + 1 && trs.every(f => f.length === NCOL), 'textos raros: ni una fila de más ni una columna de más (los saltos y «;» no rompen la tabla)', [trs.length, trs.filter(f => f.length !== NCOL).length]);
const malas = raras.filter((t, i) => trs[i + 1][idx('notas')] !== t);
ok(malas.length === 0, 'ida y vuelta de las notas: sale EXACTAMENTE lo que entró (' + raras.length + ' textos raros)', malas);
const malasL = raras.filter((t, i) => trs[i + 1][idx('sintomas')] !== t + ' | otro');
ok(malasL.length === 0, 'ida y vuelta dentro de una lista: «texto | otro»', malasL);
ok(X.escapar('simple') === 'simple' && X.escapar('') === '' && X.escapar('Cólicos | Dolor') === 'Cólicos | Dolor', 'un texto normal NO lleva comillas');
ok(X.escapar('a;b') === '"a;b"' && X.escapar('di "hola"') === '"di ""hola"""' && X.escapar('a\nb') === '"a\nb"' && X.escapar(' x') === '" x"', 'escapar: comillas solo cuando hacen falta, y las de dentro duplicadas', [X.escapar('a;b'), X.escapar('di "hola"')]);
ok(X.celda(['a', '', null, 'b']) === 'a | b' && X.celda([]) === '' && X.celda(['solo']) === 'solo', 'celda(): lista con huecos se limpia');

// ---------- orden, volumen y pureza ----------
const desordenados = [{ fecha: '2026-05-03', notas: 'c' }, { fecha: '2026-05-01', notas: 'a' }, { fecha: '2026-05-02', notas: 'b' }, { fecha: '2025-12-31', notas: 'z' }];
const copia = JSON.stringify(desordenados);
const t3 = leerCSV(X.crearCSV(desordenados, CAMPOS));
ok(t3.slice(1).map(f => f[0]).join() === '2025-12-31,2026-05-01,2026-05-02,2026-05-03', 'filas ordenadas por fecha, de la más antigua a la más reciente');
ok(JSON.stringify(desordenados) === copia, 'no modifica la lista que recibe (ni la reordena)');
ok(leerCSV(X.crearCSV([{ fecha: '2026-01-01' }, null, undefined, 7, 'x', {}, { notas: 'sin fecha' }, { fecha: 5 }], CAMPOS)).length === 2, 'elementos sin fecha válida (null, números, objetos sin fecha…) se ignoran sin error');
const diez = []; for (let i = 0; i < 3650; i++) diez.push({ fecha: new Date(Date.UTC(2016, 0, 1 + i)).toISOString().slice(0, 10), regla: i % 28 < 5 ? 'Medio' : undefined, animo: ['Feliz'], temperatura: 36 + (i % 10) / 10, notas: 'día ' + i });
const t0 = Date.now(), tg = leerCSV(X.crearCSV(diez, CAMPOS));
ok(tg.length === 3651 && tg.every(f => f.length === NCOL) && Date.now() - t0 < 2000, '10 años de datos diarios (3650 filas): correcto y en menos de 2 s', [tg.length, Date.now() - t0]);

// ---------- con registros REALES de la app (pasados por Campos.sanearDia) ----------
const real = C.sanearDia({ fecha: '2026-06-01', regla: 'Ligero', animo: ['Sensible'], sexo: ['Masturbación'], dolor: 3, temperatura: 36.45, notas: 'Probando "Emilia"; todo bien\nsegunda línea' });
const tr = leerCSV(X.crearCSV([real], CAMPOS));
ok(tr[1][idx('notas')] === 'Probando "Emilia"; todo bien\nsegunda línea' && tr[1][idx('temperatura')] === '36,45' && tr[1][idx('dolor')] === '3', 'un registro real pasa limpio por el CSV');
// el CSV no contiene nada que no sea de los días (ni ajustes ni datos extra)
ok(!/emilia-copia|cicloManual|personal/.test(X.crearCSV([real], CAMPOS)), 'el CSV no mezcla ajustes ni metadatos de la app');

console.log(fallos ? `\n${fallos} FALLOS` : `\nTodo correcto (${n} comprobaciones)`);
