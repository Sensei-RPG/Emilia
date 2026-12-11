const I = require(require('./entorno.js').ruta('informe.js')); const Pdf = require(require('./entorno.js').ruta('pdf.js'));
const ejemplo = require('./gen8.js'); const { execSync } = require('child_process'); const fs = require('fs');
let ok = 0, mal = 0; const t = (n, c, x) => { if (c) ok++; else { mal++; console.log('FALLA:', n, x !== undefined ? JSON.stringify(x) : ''); } };
const dias = ejemplo(), hoy = '2026-12-08';
const D = I.datos(dias, hoy, { huecosOk: [] }, { meses: 0 });
t('usables 10', D.usables === 10, D.usables);
t('media 29,7', Math.abs(D.cicloMedio - 29.7) < 1e-9, D.cicloMedio);
t('min/max 26/41', D.cicloMin === 26 && D.cicloMax === 41);
t('variación 15', D.variacion === 15);
t('fuera 1', D.fueraCiclo === 1);
t('incompletos: 1 hueco de 52', D.incompletos.length === 1 && D.incompletos[0].largo === 52 && D.incompletos[0].estado === 'hueco' && D.incompletos[0].faltan === 1, D.incompletos);
t('duración media 64/12', Math.abs(D.duracionMedia - 64 / 12) < 1e-9);
t('regla de 9 días → 1 larga', D.largasRegla === 1 && D.duracionMax === 9);
t('flujo total 64', D.diasReglaConFlujo === 64);
t('manchado fuera: 3 episodios', D.entre.episodios.length === 3 && D.entre.dias === 3, D.entre);
t('dolor: 36 días, media 5,5, máx 7, intensos 9', D.dolor.dias === 36 && D.dolor.media === 5.5 && D.dolor.max === 7 && D.dolor.intensos === 9, D.dolor);
t('dolor todo durante regla', D.dolor.nDurante === 36 && D.dolor.nFuera === 0);
t('sangrado: coágulos pequeños 8 días en 4 reglas', (D.detallesSangrado.find(x => x.nombre === 'Coágulos pequeños') || {}).dias === 8 && D.detallesSangrado.find(x => x.nombre === 'Coágulos pequeños').reglas === 4, D.detallesSangrado);
t('síntomas generales: 96 días', D.sintomas.general.dias === 96);
t('Todo bien no se cuenta', !D.sintomas.general.top.some(s => s.nombre === 'Todo bien'));
t('tests: 6 positivos', D.tests.ovPos.length === 6);
t('relaciones: 12 / 1', D.relaciones.protegidas === 12 && D.relaciones.sinProteccion === 1);
t('temperatura: 12', D.temperatura.dias === 12);
t('notas: 12', D.notasDias.length === 12);
t('tira: 12 filas', D.tira.length === 12 && !D.tiraRecortada);
t('tira: regla de 9 días tiene 9 cuadrados', D.tira.some(r => r.flujos.length === 9));
// ventanas
const D6 = I.datos(dias, hoy, { huecosOk: [] }, { meses: 6 });
t('6 meses: inicio ≥ 2026-06-08', D6.ini === '2026-06-08', D6.ini);
t('6 meses: menos ciclos', D6.usables < D.usables && D6.usables > 0, D6.usables);
t('6 meses: reglas empiezan en ventana', D6.reglas.every(r => r.inicio >= D6.ini));
t('menosMeses 31 mar −1', I.menosMeses('2026-03-31', 1) === '2026-02-28');
t('menosMeses cruza año', I.menosMeses('2026-01-15', 2) === '2025-11-15');
// huecosOk: confirmar que el hueco de 52 d es un ciclo largo auténtico → cuenta
const Dok = I.datos(dias, hoy, { huecosOk: [D.incompletos[0].inicio] }, { meses: 0 });
t('hueco revisado → ciclo largo cuenta', Dok.usables === 11 && Dok.incompletos.length === 0 && Dok.cicloMax === 52, [Dok.usables, Dok.cicloMax]);
// vacío / casos límite
const vacio = I.datos([], hoy, {}, { meses: 12 });
t('vacío: sin datos', vacio.diasConDatos === 0 && vacio.nReglas === 0 && vacio.usables === 0 && vacio.cicloMedio === null && vacio.dolor === null);
const sin = I.generar([], hoy, {}, { meses: 12, incluir: Object.fromEntries(Object.keys(I.DEFECTO_INCLUIR).map(k => [k, true])) });
t('vacío: genera PDF', sin.paginas.length >= 1 && sin.pdf().length > 1000);
const soloSint = [{ fecha: '2026-12-01', sintomas: ['Cólicos'] }, { fecha: '2026-12-02', sintomas: ['Todo bien'] }];
const gs = I.generar(soloSint, hoy, {}, { meses: 6 });
t('solo síntomas: genera', gs.D.diasConDatos === 2 && gs.pdf().length > 1000);
const unaRegla = [{ fecha: '2026-12-06', regla: 'Medio' }, { fecha: '2026-12-07', regla: 'Medio' }];
const gu = I.generar(unaRegla, hoy, {}, { meses: 12 });
t('regla en curso: marcada', gu.D.tira[0].enCurso === true && gu.D.nDuraciones === 0, gu.D.tira);
// nombre/notas largos y caracteres raros
const raro = I.generar(dias, hoy, { huecosOk: [] }, { meses: 12, nombre: 'Ñandú (López) \\ 😀 ≤ ü', notas: 'x'.repeat(800) + '\n(' + 'palabra '.repeat(40) });
const pdfRaro = raro.pdf(); fs.writeFileSync('pdf8/raro.pdf', pdfRaro);
const q = execSync('qpdf --check pdf8/raro.pdf 2>&1 || true').toString();
t('qpdf raro', /No syntax or stream encoding errors found/.test(q), q.slice(0, 200));
const txt = execSync('pdftotext -layout pdf8/raro.pdf - 2>&1 || true').toString();
t('nombre en el texto', txt.includes('Ñandú (López) \\') && txt.includes('ü'), txt.slice(0, 300));
// svg de vista previa bien formado y sin texto fuera
t('svgs', raro.svgs.length === raro.paginas.length && raro.svgs.every(s => s.startsWith('<svg') && s.endsWith('</svg>')));
// minimalismo: con valores por defecto no salen bloques opcionales
const min = I.generar(dias, hoy, { huecosOk: [] }, { meses: 12, incluir: {}, nombre: '' });
fs.writeFileSync('pdf8/min.pdf', min.pdf());
const tmin = execSync('pdftotext -layout pdf8/min.pdf - 2>&1').toString();
['Anticonceptivos anotados', 'Temperatura basal', 'Relaciones sexuales', 'Notas de los días', 'Estado de ánimo', 'Tests', 'Nombre', 'Lo que quiero comentar'].forEach(x => t('por defecto NO incluye: ' + x, !tmin.includes(x)));
['Cifras clave', 'Duración de cada ciclo', 'Sangrado de cada regla', 'Cuándo conviene consultar', 'Posible registro incompleto'].forEach(x => t('por defecto incluye: ' + x, tmin.includes(x)));
t('sin nombre ni "undefined"/"NaN"/"null"', !/undefined|NaN|null/.test(tmin) && !/undefined|NaN|null/.test(txt));
// no debe salir ninguna predicción en el informe
t('sin predicciones', !/prevista|pr[oó]xima regla/i.test(tmin));
console.log(`informe datos: ${ok} ok, ${mal} fallos`);
