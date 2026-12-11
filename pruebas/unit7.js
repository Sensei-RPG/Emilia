const path = require('./entorno.js').RAIZ + '/';
const Cripto = require(path + 'cripto.js'), Campos = require(path + 'campos.js'), Reglas = require(path + 'reglas.js');
let n = 0, fallos = 0;
const ok = (c, m, x) => { n++; if (!c) { fallos++; console.log('FALLO  ' + m, x === undefined ? '' : JSON.stringify(x)); } else console.log('OK     ' + m); };
const lanza = async (f) => { try { await f(); return null; } catch (e) { return e; } };

(async () => {
  console.log('--- cripto.js');
  const copia = { formato: 'emilia-copia', version: 1, creada: '2026-12-09T10:00:00Z', app: 'Emilia 7', cifrado: false, dias: [{ fecha: '2026-12-01', regla: 'Medio', notas: 'ñandú 🌸' }], ajustes: { cicloManual: 30 } };
  const ITER = 100000;                                    // en las pruebas, pocas vueltas para ir rápido (la app usa 600.000)
  const s = await Cripto.cifrar(copia, 'una frase larga', { iter: ITER });
  ok(s.formato === 'emilia-copia' && s.version === 2 && s.cifrado === true, 'el sobre declara formato, versión 2 y cifrado');
  ok(!JSON.stringify(s).includes('ñandú') && !JSON.stringify(s).includes('2026-12-01') && !JSON.stringify(s).includes('Medio'), 'en el archivo no aparece ningún dato en claro');
  ok(Object.keys(s).sort().join() === 'app,cifra,cifrado,creada,datos,formato,kdf,version', 'solo hay cabecera técnica + datos cifrados', Object.keys(s));
  const d = await Cripto.descifrar(s, 'una frase larga');
  ok(JSON.stringify(d) === JSON.stringify(copia), 'cifrar y descifrar devuelve exactamente la copia original');
  let e = await lanza(() => Cripto.descifrar(s, 'otra frase larga'));
  ok(e && e.codigo === 'clave', 'contraseña incorrecta -> error "clave"', e && e.codigo);
  e = await lanza(() => Cripto.descifrar(s, ''));
  ok(e && e.codigo === 'clave', 'contraseña vacía -> error "clave"');
  const t = JSON.parse(JSON.stringify(s)); const bytes = Buffer.from(t.datos, 'base64'); bytes[bytes.length >> 1] ^= 1; t.datos = bytes.toString('base64');
  e = await lanza(() => Cripto.descifrar(t, 'una frase larga'));
  ok(e && e.codigo === 'clave', 'archivo alterado (1 bit) -> falla (no devuelve basura)', e && e.codigo);
  const t2 = JSON.parse(JSON.stringify(s)); t2.kdf.iter = ITER + 1;
  e = await lanza(() => Cripto.descifrar(t2, 'una frase larga'));
  ok(e && e.codigo === 'clave', 'cabecera alterada (vueltas distintas) -> falla');
  const t3 = JSON.parse(JSON.stringify(s)); t3.kdf.sal = Buffer.alloc(16, 7).toString('base64');
  e = await lanza(() => Cripto.descifrar(t3, 'una frase larga'));
  ok(e && e.codigo === 'clave', 'sal alterada -> falla');
  const t4 = JSON.parse(JSON.stringify(s)); t4.kdf.iter = 2000000000;
  const ini = Date.now(); e = await lanza(() => Cripto.descifrar(t4, 'una frase larga'));
  ok(e && e.codigo === 'formato' && Date.now() - ini < 500, 'vueltas absurdas (2.000 millones) se rechazan al instante, sin colgar', e && e.codigo);
  const t5 = JSON.parse(JSON.stringify(s)); t5.kdf.iter = 10;
  e = await lanza(() => Cripto.descifrar(t5, 'una frase larga')); ok(e && e.codigo === 'formato', 'vueltas demasiado pocas (10) se rechazan');
  for (const [campo, malo] of [['datos', 5], ['datos', 'AA=='], ['cifra', null], ['kdf', { alg: 'MD5', iter: ITER, sal: 'AA==' }]]) {
    const x = JSON.parse(JSON.stringify(s)); x[campo] = malo;
    e = await lanza(() => Cripto.descifrar(x, 'una frase larga')); ok(e && e.codigo === 'formato', `sobre mal formado (${campo}=${JSON.stringify(malo)}) -> "formato"`, e && e.codigo);
  }
  e = await lanza(() => Cripto.descifrar({ formato: 'emilia-copia', version: 1, cifrado: false }, 'x')); ok(e && e.codigo === 'formato', 'una copia sin cifrar no se acepta como sobre');
  e = await lanza(() => Cripto.descifrar(null, 'x')); ok(e && e.codigo === 'formato', 'null no revienta');
  const s2 = await Cripto.cifrar(copia, 'una frase larga', { iter: ITER });
  ok(s2.datos !== s.datos && s2.kdf.sal !== s.kdf.sal && s2.cifra.iv !== s.cifra.iv, 'dos copias con la misma contraseña usan sal, IV y resultado distintos');
  const comp = 'contraseñá larga', desc = 'contraseñá larga';       // misma frase escrita compuesta vs descompuesta
  const s3 = await Cripto.cifrar(copia, 'café con leche', { iter: ITER });
  ok(JSON.stringify(await Cripto.descifrar(s3, 'café con leche')) === JSON.stringify(copia), 'la misma "é" escrita de dos formas Unicode da la misma clave (NFKC)');
  ok(Cripto.validarClave('corta') !== '' && Cripto.validarClave('12345678') === '' && Cripto.validarClave(null) !== '', 'validarClave: mínimo 8 caracteres');
  ok(Cripto.esSobre(s) && !Cripto.esSobre(copia) && !Cripto.esSobre(null), 'esSobre distingue copias cifradas de las normales');
  // copia grande (miles de días): sin desbordar la pila
  const grande = { ...copia, dias: Array.from({ length: 30000 }, (_, i) => ({ fecha: '2000-01-01', i, notas: 'x'.repeat(40) })) };
  const sg = await Cripto.cifrar(grande, 'una frase larga', { iter: ITER });
  ok((await Cripto.descifrar(sg, 'una frase larga')).dias.length === 30000, 'copia grande (30.000 días, ~2 MB) cifra y descifra bien');

  console.log('\n--- reglas.js: parsear');
  const hoy = '2026-12-09';
  const p = Reglas.parsear('15/03/2026\n12-4-26 6\n2026-05-10\n\n  10.06.2026  ', hoy, 5);
  ok(p.validas === 4 && p.errores === 0, '4 formatos de fecha válidos (/ - . y AAAA-MM-DD), líneas vacías ignoradas', p);
  ok(p.filas[0].ini === '2026-03-15' && p.filas[0].fin === '2026-03-19' && p.filas[0].dur === 5, 'duración por defecto 5 -> 15 al 19');
  ok(p.filas[1].ini === '2026-04-12' && p.filas[1].fin === '2026-04-17' && p.filas[1].dur === 6, 'duración propia (6) y año de 2 cifras');
  const bad = Reglas.parsear('31/02/2026\nhola\n01/01/2026 x\n01/01/2026 99\n01/01/2026 5 7\n15/12/2026\n01/01/1980', hoy, 5);
  ok(bad.errores === 7 && bad.validas === 0, 'fechas imposibles, texto, duración mala, demasiados datos, futura y de 1980 -> 7 errores', bad.filas.map(f => f.error));
  const sol = Reglas.parsear('01/11/2026\n03/11/2026\n20/11/2026\n22/11/2026', hoy, 5);
  ok(sol.filas[1].error.includes('solapa') && sol.filas[3].error.includes('solapa') && sol.errores === 2, 'reglas que se pisan se marcan (la posterior)', sol.filas.map(f => f.error));
  const cerca = Reglas.parsear('01/11/2026\n08/11/2026', hoy, 5);
  ok(cerca.errores === 0 && cerca.filas[1].aviso.includes('una sola'), 'reglas separadas ≤3 días: aviso de que se contarán como una', cerca.filas[1]);
  const enCurso = Reglas.parsear('07/12/2026', hoy, 5);
  ok(enCurso.filas[0].fin === '2026-12-09' && enCurso.filas[0].recortada && enCurso.filas[0].dur === 3, 'una regla que empezó hace 3 días se recorta hasta hoy (en curso)', enCurso.filas[0]);
  ok(Reglas.parsear('01/01/2026\n'.repeat(201), hoy, 5).global !== undefined, 'más de 200 líneas se rechaza');
  ok(Reglas.parsear('', hoy, 5).validas === 0 && Reglas.parsear(null, hoy, 5).filas.length === 0, 'texto vacío o null no rompe');
  const dg = Reglas.diasAGuardar(Reglas.parsear('01/11/2026 3', hoy, 5).filas, { '2026-11-02': { fecha: '2026-11-02', regla: 'Ligero', animo: ['Feliz'] }, '2026-11-03': { fecha: '2026-11-03', notas: 'x' } }, 'Medio');
  ok(dg.length === 2 && dg.find(d => d.fecha === '2026-11-01').regla === 'Medio' && dg.find(d => d.fecha === '2026-11-03').regla === 'Medio' && dg.find(d => d.fecha === '2026-11-03').notas === 'x', 'diasAGuardar: rellena huecos, conserva datos de otros campos', dg);
  ok(!dg.some(d => d.fecha === '2026-11-02'), 'diasAGuardar: no toca un día que ya tenía regla');

  console.log('\n--- reglas.js: editar / borrar');
  const dias = {
    '2026-11-01': { fecha: '2026-11-01', regla: 'Manchado' },
    '2026-11-02': { fecha: '2026-11-02', regla: 'Medio', animo: ['Feliz'] },
    '2026-11-03': { fecha: '2026-11-03', regla: 'Abundante' },
    '2026-11-04': { fecha: '2026-11-04', regla: 'Medio', notas: 'ojo' },
    '2026-11-05': { fecha: '2026-11-05', regla: 'Ligero' },
    '2026-11-06': { fecha: '2026-11-06', regla: 'Manchado' },
    '2026-11-30': { fecha: '2026-11-30', regla: 'Medio' }, '2026-12-01': { fecha: '2026-12-01', regla: 'Medio' }
  };
  const rc = Reglas.rachaDe(dias, '2026-11-02', '2026-11-05');
  ok(rc.ini === '2026-11-01' && rc.fin === '2026-11-06', 'rachaDe incluye el manchado pegado a la regla', rc);
  const rc2 = Reglas.rachaDe(dias, '2026-11-30', '2026-12-01');
  ok(rc2.ini === '2026-11-30' && rc2.fin === '2026-12-01', 'rachaDe no se mete en otra regla lejana', rc2);
  const bo = Reglas.edicion(dias, { ini: '2026-11-02', fin: '2026-11-05' }, null, 'Medio');
  ok(bo.borrar.sort().join() === '2026-11-01,2026-11-03,2026-11-05,2026-11-06', 'borrar: elimina los días que se quedan vacíos (incluido el manchado)', bo.borrar);
  ok(bo.guardar.length === 2 && bo.guardar.find(d => d.fecha === '2026-11-02').animo[0] === 'Feliz' && !('regla' in bo.guardar.find(d => d.fecha === '2026-11-02')) && bo.guardar.find(d => d.fecha === '2026-11-04').notas === 'ojo' && !bo.guardar.find(d => d.fecha === '2026-11-04').regla, 'borrar: conserva ánimo y notas, solo quita la marca de regla', bo.guardar);
  ok(!bo.borrar.includes('2026-11-30') && !bo.guardar.some(d => d.fecha === '2026-11-30'), 'borrar: no toca otras reglas');
  const ed = Reglas.edicion(dias, { ini: '2026-11-02', fin: '2026-11-05' }, { ini: '2026-11-03', fin: '2026-11-07' }, 'Ligero');
  const g = f => ed.guardar.find(d => d.fecha === f);
  ok(!('regla' in g('2026-11-02')) && g('2026-11-02').animo[0] === 'Feliz', 'editar: el día que sale del rango pierde la regla pero conserva el ánimo', g('2026-11-02'));
  ok(g('2026-11-07').regla === 'Ligero' && g('2026-11-06') === undefined || g('2026-11-06').regla === 'Manchado', 'editar: día nuevo recibe el flujo elegido', ed);
  ok(g('2026-11-03') === undefined, 'editar: un día que ya tenía regla y sigue dentro no se reescribe');
  ok(ed.borrar.length === 0, 'editar: no borra nada si los días que salen tenían otros datos', ed.borrar);
  const ed2 = Reglas.edicion({ '2026-11-02': { fecha: '2026-11-02', regla: 'Medio' }, '2026-11-03': { fecha: '2026-11-03', regla: 'Medio' } }, { ini: '2026-11-02', fin: '2026-11-03' }, { ini: '2026-11-03', fin: '2026-11-03' }, 'Medio');
  ok(ed2.borrar.join() === '2026-11-02' && ed2.guardar.length === 0, 'editar: acortar una regla borra el día que se queda vacío', ed2);

  console.log('\n--- campos.js: personalizar');
  const U = Campos.UNIDADES;
  ok(U.length === 16 && U[0].id === 'regla' && U[U.length - 1].id === 'notas' && U.some(u => u.id === 'medidas' && u.campos.length === 4), 'unidades: 16 categorías (V8: + detalles del sangrado y dolor), "Medidas y hábitos" agrupa 4 campos', U.map(u => u.id));
  const base = Campos.unidadesEfectivas({});
  ok(base.map(x => x.u.id).join() === U.map(u => u.id).join() && base.every(x => !x.oculta), 'sin preferencias: orden y visibilidad por defecto');
  const pf = { ordenCats: ['animo', 'regla', 'zzz', 'animo'], catsOcultas: ['digestion', 'regla'] };
  const ef = Campos.unidadesEfectivas(pf);
  ok(ef[0].u.id === 'animo' && ef[1].u.id === 'regla' && ef.length === U.length, 'ordenar: respeta el orden dado, ignora ids desconocidos y duplicados, completa con el resto');
  ok(ef.find(x => x.u.id === 'digestion').oculta === true && ef.find(x => x.u.id === 'regla').oculta === false, 'ocultar: funciona, salvo "regla" que no se puede ocultar');
  const ant = Campos.unidadPorId.anticonceptivo;
  const oe = Campos.opcionesEfectivas(ant, { opcOrden: { anticonceptivo: ['DIU', 'Condón'] }, opcOcultas: { anticonceptivo: ['Parche'] }, opcPropias: { anticonceptivo: ['Espermicida'] } });
  ok(oe[0].v === 'DIU' && oe[1].v === 'Condón' && oe.length === 11 && oe[oe.length - 1].v === 'Espermicida' && oe[oe.length - 1].propia === true, 'opciones: orden propio, propia al final', oe.map(o => o.v));
  ok(oe.find(o => o.v === 'Parche').oculta === true && oe.filter(o => o.oculta).length === 1, 'opciones: Parche oculto, el resto visibles');
  ok(Campos.opcionesEfectivas(Campos.unidadPorId.regla, { opcOcultas: { regla: ['Medio'] }, opcPropias: { regla: ['X'] } }).every(o => !o.oculta && !o.propia) && Campos.opcionesEfectivas(Campos.unidadPorId.regla, {}).length === 4, '"regla": opciones fijas (no se ocultan ni se añaden)');
  const me = Campos.opcionesEfectivas(Campos.unidadPorId.medidas, { opcOcultas: { medidas: ['peso'] } });
  ok(me.length === 4 && me.find(o => o.v === 'peso').oculta && me[0].t.startsWith('Temperatura'), 'medidas: 4 campos, "peso" oculto, con su título');
  const ic = Campos.opcionesEfectivas(Campos.unidadPorId.sexo, {});
  ok(ic[0].icono === 'protegida' && ic[2].icono === 'masturbacion', 'las opciones con icono conservan su icono');
  const vp = (t, prefs = {}) => Campos.validarPropia(t, Campos.unidadPorId.sintomas, prefs);
  ok(vp('Mi dolor') === '' && vp('  ') !== '' && vp('x'.repeat(31)) !== '' && vp('cólicos') !== '' && vp('CÓLICOS') !== '' && vp('mi dolor', { opcPropias: { sintomas: ['Mi dolor'] } }) !== '', 'validarPropia: vacío, largo y repetidos (sin importar mayúsculas) se rechazan');
  ok(Campos.validarPropia('X', Campos.unidadPorId.regla, {}) !== '' && Campos.validarPropia('X', Campos.unidadPorId.notas, {}) !== '' && Campos.validarPropia('X', Campos.unidadPorId.medidas, {}) !== '', 'no se pueden añadir opciones a regla, notas ni medidas');
  const lleno = { opcPropias: { sintomas: Array.from({ length: 30 }, (_, i) => 'op' + i) } };
  ok(vp('otra', lleno) !== '', 'máximo 30 opciones propias por categoría');
  const sucio = { ordenCats: ['animo', 'inventada', 5], catsOcultas: ['sintomas', 'regla', 'nada'], opcOrden: { animo: ['Feliz', 3, 'Culpa'], inventada: ['a'], notas: ['x'] }, opcOcultas: { anticonceptivo: ['DIU', ''] },
    opcPropias: { sintomas: ['Bien', ' mal ', 'x'.repeat(50), 'Bien'], regla: ['no'], medidas: ['no'] }, extra: '<script>' };
  const sn = Campos.sanearPrefs(sucio);
  ok(JSON.stringify(sn.ordenCats) === '["animo"]' && JSON.stringify(sn.catsOcultas) === '["sintomas"]', 'sanearPrefs: ids desconocidos/"regla" fuera', sn);
  ok(JSON.stringify(sn.opcOrden) === '{"animo":["Feliz","Culpa"]}' && JSON.stringify(sn.opcOcultas) === '{"anticonceptivo":["DIU"]}', 'sanearPrefs: listas de texto limpias, categorías sin opciones descartadas', sn);
  ok(JSON.stringify(sn.opcPropias) === '{"sintomas":["Bien"]}' && !('extra' in sn), 'sanearPrefs: propias válidas (sin espacios sobrantes, ≤30, sin repetir), solo en categorías permitidas', sn.opcPropias);
  ok(JSON.stringify(Campos.sanearPrefs(null)) === '{}' && JSON.stringify(Campos.sanearPrefs('hola')) === '{}' && JSON.stringify(Campos.sanearPrefs([])) === '{}', 'sanearPrefs: basura -> objeto vacío');
  // una opción propia viaja bien por el saneado de días (copia de seguridad)
  ok(Campos.sanearDia({ fecha: '2026-01-02', sintomas: ['Mi dolor', 'Cólicos'] }).sintomas.join() === 'Mi dolor,Cólicos', 'un día con opción propia pasa el saneado de la copia');

  console.log(`\n${fallos ? 'HAY FALLOS' : 'Todo correcto'}\nOK totales: ${n - fallos} de ${n}`);
  process.exit(fallos ? 1 : 0);
})();
