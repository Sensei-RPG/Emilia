const P = require(require('./entorno.js').ruta('prediccion.js'));
const C = require(require('./entorno.js').ruta('campos.js'));
let fallos = 0;
const ok = (c, m, extra) => { console.log((c ? 'OK     ' : 'FALLO  ') + m + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); if (!c) fallos++; };
const suma = (f, n) => { const [a, m, d] = f.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10); };
const regla = (ini, dur = 5, flujo = 'Medio') => Array.from({ length: dur }, (_, i) => ({ fecha: suma(ini, i), regla: flujo }));
const cuatro = [...regla('2026-09-01'), ...regla('2026-09-29'), ...regla('2026-10-27'), ...regla('2026-11-24')];

console.log('--- opciones manuales');
let r = P.calcular(cuatro, '2026-12-08', { ciclo: 30 });
ok(r.cicloEstimado === 30 && r.proxima.inicio === '2026-12-24', 'ciclo manual de 30 manda sobre el calculado', [r.cicloEstimado, r.proxima.inicio]);
r = P.calcular(cuatro, '2026-12-08', { regla: 7 });
ok(r.duracion === 7 && r.proxima.finRegla === '2026-12-28', 'duración manual de 7 días', [r.duracion, r.proxima.finRegla]);
r = P.calcular(cuatro, '2026-12-08', { lutea: 12 });
ok(r.proxima.ovulacion === '2026-12-10' && r.proxima.fertilDesde === '2026-12-05', 'fase lútea de 12: ovulación 10 dic', r.proxima);
r = P.calcular(cuatro, '2026-12-08', {});
ok(r.proxima.ovulacion === '2026-12-08' && r.lutea === 14, 'sin opciones: igual que la v5');

console.log('--- perimenopausia');
let irreg = [...regla('2026-03-01'), ...regla('2026-04-12'), ...regla('2026-06-20'), ...regla('2026-07-30'), ...regla('2026-10-05')];
const normal = P.calcular(irreg, '2026-10-20'), peri = P.calcular(irreg, '2026-10-20', { perimenopausia: true });
console.log('       normal:', normal.cicloEstimado, '±' + normal.margen, ' peri:', peri.cicloEstimado, '±' + peri.margen);
ok(peri.margen >= normal.margen && peri.margen >= 3, 'margen perimenopausia >= normal y >= 3');
const largo = [...regla('2026-01-01'), ...regla('2026-04-02'), ...regla('2026-07-05')];       // ciclos de 91 y 94 días
ok(P.calcular(largo, '2026-07-20').nCiclos === 0, 'ciclos de 90+ días se descartan en modo normal');
ok(P.calcular(largo, '2026-07-20', { perimenopausia: true }).nCiclos === 2, 'ciclos de 90+ días valen en perimenopausia');
const des = P.calcular(regla('2026-01-01'), '2026-12-08', { perimenopausia: true });
ok(des.estado === 'desactualizado', 'perimenopausia: más de 120 días -> desactualizado', des.estado);
ok(des.diasSinRegla === Math.round((Date.UTC(2026, 11, 8) - Date.UTC(2026, 0, 5)) / 86400000), 'días sin regla contados desde el último día', des.diasSinRegla);

console.log('--- probabilidad (solo dentro de la ventana)');
r = P.calcular(cuatro, '2026-12-08');
ok(P.probabilidad(r, '2026-12-08').nivel === 'máxima' && P.probabilidad(r, '2026-12-08').ovulacion, 'día de ovulación: máxima');
ok(P.probabilidad(r, '2026-12-09').nivel === 'alta', 'ov+1: alta');
ok(P.probabilidad(r, '2026-12-03').nivel === 'alta', 'ov-5: alta');
ok(P.probabilidad(r, '2026-12-06').nivel === 'máxima', 'ov-2: máxima');
ok(P.probabilidad(r, '2026-12-12') === null && P.probabilidad(r, '2026-12-01') === null, 'fuera de la ventana: sin etiqueta (null)');

console.log('--- historial y estadísticas');
let h = P.historial(cuatro, '2026-12-08');
ok(h.lista.length === 4 && h.n === 3 && h.media === 28 && h.sd === 0 && h.min === 28 && h.max === 28, 'cuatro reglas de 28: n=3, media 28, sd 0', [h.n, h.media, h.sd]);
ok(h.lista[3].enCurso && !h.lista[0].enCurso && h.lista[0].largoCiclo === 28 && h.lista[3].largoCiclo === null, 'la última es "en curso" y no tiene largo');
ok(h.duracionMedia === 5, 'duración media 5', h.duracionMedia);
h = P.historial([...regla('2026-10-01'), ...regla('2026-10-29', 4), ...regla('2026-11-30', 6)], '2026-12-02');
ok(h.n === 2 && h.min === 28 && h.max === 32 && h.media === 30, 'ciclos 28 y 32: media 30, rango 28-32', [h.n, h.media, h.min, h.max]);
ok(Math.abs(h.sd - 2.83) < 0.01, 'desviación típica de 28 y 32 = 2.83', h.sd);
ok(h.duracionMedia === 4.5, 'regla en curso no cuenta para la duración media (5 y 4 -> 4.5)', h.duracionMedia);
h = P.historial([], '2026-12-08'); ok(h.n === 0 && h.media === null && h.lista.length === 0, 'sin datos: todo vacío');
h = P.historial([...regla('2026-03-01'), ...regla('2026-09-01')], '2026-09-10');
ok(h.n === 0 && h.lista[0].valido === false && h.lista[0].largoCiclo === 184, 'un hueco de 184 días se lista pero no cuenta', h.lista[0]);

console.log('--- embarazo');
let e = P.embarazo('2026-09-29', '2026-12-08');
ok(e.dias === 70 && e.semanas === 10 && e.diasExtra === 0, 'FUR 29 sep -> hoy: 10 semanas + 0', [e.semanas, e.diasExtra]);
ok(e.parto === '2027-07-06', 'fecha probable de parto = FUR + 280 días (6 jul 2027)', e.parto);
ok(e.faltan === 210 && e.trimestre === 1 && e.valido, 'faltan 210 días, 1.er trimestre');
e = P.embarazo('2026-06-01', '2026-12-08'); ok(e.semanas === 27 && e.diasExtra === 1 && e.trimestre === 2, 'semana 27+1 = 2.º trimestre (190 días)', [e.semanas, e.diasExtra, e.trimestre]);
e = P.embarazo('2026-05-01', '2026-12-08'); ok(e.semanas === 31 && e.trimestre === 3, 'semana 31 = 3.er trimestre');
ok(!P.embarazo('2026-12-20', '2026-12-08').valido, 'FUR en el futuro: no válido');
ok(!P.embarazo('2025-11-01', '2026-12-08').valido, 'FUR de hace más de 300 días: no válido');
ok(P.embarazo('2026-03-01', '2026-12-08').progreso === 1 && P.embarazo('2026-12-08', '2026-12-08').progreso === 0, 'progreso acotado entre 0 y 1');

console.log('--- migración y limpieza de datos (campos.js)');
let n = C.normalizarDia({ fecha: '2026-11-01', sexo: 'Protegidas', anticonceptivo: ['Píldora tomada', 'Otro método'] });
ok(n.cambio && JSON.stringify(n.reg.sexo) === '["Protegidas"]' && JSON.stringify(n.reg.anticonceptivo) === '["Píldora","Otro método"]', 'sexo texto -> lista; "Píldora tomada" -> "Píldora"', n.reg);
n = C.normalizarDia({ fecha: '2026-11-01', sexo: ['Protegidas'], animo: ['Feliz'] }); ok(!n.cambio, 'un registro nuevo no se toca');
ok(C.total >= 70, `hay ${C.total} opciones de registro (Flo: más de 70)`);
ok(C.iconosDia({ sexo: ['Masturbación', 'Protegidas', 'Deseo alto'] }).join() === 'protegida,masturbacion', 'iconos del día: protegida y masturbación; el deseo no lleva icono', C.iconosDia({ sexo: ['Masturbación', 'Protegidas', 'Deseo alto'] }));
ok(C.iconosDia({ sexo: 'Sin protección' }).join() === 'sinproteccion', 'también con el formato antiguo (texto)');
ok(C.iconosDia({}).length === 0, 'sin relaciones: sin icono');
const s = C.sanearDia({ fecha: '2026-11-01', regla: 'Medio', animo: ['Feliz', 5, 'x'.repeat(80)], temperatura: 99, agua: 4, desconocido: 1, notas: 'hola', sexo: 'Protegidas' });
ok(s && s.regla === 'Medio' && s.animo.length === 1 && s.temperatura === undefined && s.agua === 4 && s.desconocido === undefined && s.notas === 'hola' && s.sexo[0] === 'Protegidas', 'sanear: quita lo desconocido, lo fuera de rango y lo mal tipado', s);
ok(C.sanearDia({ fecha: '2026-02-30' }) === null && C.sanearDia({ fecha: 'ayer' }) === null && C.sanearDia(null) === null, 'sanear: fechas imposibles o ausentes -> null');
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo correcto'); process.exitCode = fallos ? 1 : 0;
