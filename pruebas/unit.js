const P = require(require('./entorno.js').ruta('prediccion.js'));
let fallos = 0;
const ok = (c, m, extra) => { console.log((c ? 'OK     ' : 'FALLO  ') + m + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); if (!c) fallos++; };
const sumaDias = (f, n) => { const [a, m, d] = f.split('-').map(Number); const x = new Date(Date.UTC(a, m - 1, d + n)); return x.toISOString().slice(0, 10); };
// genera días de regla: inicio + duración
const regla = (ini, dur = 5, flujo = 'Medio') => Array.from({ length: dur }, (_, i) => ({ fecha: sumaDias(ini, i), regla: flujo }));

// 1) Sin datos
ok(P.calcular([], '2026-12-08').estado === 'sinDatos', 'sin datos -> estado sinDatos');
ok(P.calcular([{ fecha: '2026-12-01', animo: ['Feliz'] }], '2026-12-08').estado === 'sinDatos', 'días sin regla no cuentan -> sinDatos');

// 2) Cuatro reglas exactas cada 28 días, regla de 5 días
let d = [...regla('2026-09-01'), ...regla('2026-09-29'), ...regla('2026-10-27'), ...regla('2026-11-24')];
let r = P.calcular(d, '2026-12-08');
ok(r.estado === 'normal', 'estado normal', r.estado);
ok(r.nCiclos === 3, '3 ciclos detectados', r.nCiclos);
ok(r.cicloEstimado === 28, 'ciclo estimado = 28', r.cicloEstimado);
ok(r.diaCiclo === 15, 'día del ciclo = 15', r.diaCiclo);
ok(r.proxima.inicio === '2026-12-22', 'próxima regla = 22 dic', r.proxima.inicio);
ok(r.diasHastaRegla === 14, 'faltan 14 días', r.diasHastaRegla);
ok(r.duracion === 5, 'duración 5 días', r.duracion);
ok(r.margen === 1, 'ciclos idénticos -> margen mínimo 1', r.margen);
ok(r.proxima.ovulacion === '2026-12-08' && r.proxima.fertilDesde === '2026-12-03' && r.proxima.fertilHasta === '2026-12-09', 'ovulación 14 días antes; ventana -5/+1', r.proxima);
ok(r.proxima.finRegla === '2026-12-26', 'fin de regla prevista = 26 dic', r.proxima.finRegla);
ok(r.predicciones[1].inicio === '2027-01-19' && r.predicciones[2].inicio === '2027-02-16', 'segunda y tercera regla (cada 28 días)');
ok(r.predicciones[2].margen > r.predicciones[0].margen, 'la incertidumbre crece en ciclos más lejanos', r.predicciones.map(p => p.margen));
ok(r.marcas['2026-12-08'] === 'ovulacion' && r.marcas['2026-12-09'] === 'fertil', 'marcas: hoy ovulación, mañana fértil');
ok(r.marcas['2026-12-03'] === undefined, 'no se marca el pasado');
ok(r.marcas['2026-12-22'] === 'prevista' && r.marcas['2026-12-26'] === 'prevista' && r.marcas['2026-12-27'] === undefined, 'regla prevista del 22 al 26');

// 3) Un solo inicio de regla: se usan los valores típicos
r = P.calcular(regla('2026-12-01'), '2026-12-03');
ok(r.estado === 'enRegla' && r.diaRegla === 3, 'en regla, día 3', [r.estado, r.diaRegla]);
ok(r.nCiclos === 0 && r.cicloEstimado === 28 && r.proxima.inicio === '2026-12-29', 'sin ciclos completos: usa 28 días', [r.nCiclos, r.cicloEstimado, r.proxima.inicio]);
ok(r.duracion === 5, 'sin reglas terminadas: duración típica 5', r.duracion);

// 4) Dos reglas (un ciclo de 32): mezcla a partes iguales con 28
r = P.calcular([...regla('2026-10-01'), ...regla('2026-11-02')], '2026-11-20');
ok(r.nCiclos === 1 && r.cicloEstimado === 30, 'un ciclo de 32 + prior 28 => 30', r.cicloEstimado);

// 5) Ciclos de 30 días estables
d = [...regla('2026-08-01'), ...regla('2026-08-31'), ...regla('2026-09-30'), ...regla('2026-10-30')];
r = P.calcular(d, '2026-11-10');
ok(r.cicloEstimado === 30 && r.proxima.inicio === '2026-11-29', 'ciclos de 30 -> próxima 29 nov', [r.cicloEstimado, r.proxima.inicio]);

// 6) Irregular: 26, 35, 28, 30 -> los recientes pesan más, margen mayor
d = [...regla('2026-06-01'), ...regla('2026-06-27'), ...regla('2026-08-01'), ...regla('2026-08-29'), ...regla('2026-09-28')];
r = P.calcular(d, '2026-10-05');
ok(r.nCiclos === 4, '4 ciclos', r.nCiclos);
ok(r.cicloEstimado >= 29 && r.cicloEstimado <= 31, 'media ponderada razonable (29-31)', r.cicloEstimado);
ok(r.margen >= 3, 'ciclos irregulares -> margen >= 3', r.margen);

// 7) Retraso: última regla hace 38 días con ciclo de 28
d = [...regla('2026-09-01'), ...regla('2026-09-29'), ...regla('2026-10-27')];
r = P.calcular(d, '2026-12-05');
ok(r.estado === 'retraso' && r.retraso === 11 && r.diasHastaRegla === 0, 'retraso de 11 días (27 oct + 28 = 24 nov; hoy 5 dic)', [r.estado, r.retraso, r.diasHastaRegla]);
ok(r.proxima.inicio === '2026-12-05', 'con retraso se espera para hoy', r.proxima.inicio);

// 8) Demasiado tiempo sin anotar
r = P.calcular(regla('2026-06-01'), '2026-12-08');
ok(r.estado === 'desactualizado', 'más de 60 días sin regla -> desactualizado', r.estado);

// 9) Un hueco grande entre reglas (se dejó de anotar) no cuenta como ciclo
d = [...regla('2026-03-01'), ...regla('2026-09-01'), ...regla('2026-09-29')];
r = P.calcular(d, '2026-10-05');
ok(r.nCiclos === 1 && r.cicloEstimado === 28, 'hueco de 6 meses ignorado', [r.nCiclos, r.cicloEstimado]);

// 10) Manchado: no es inicio de regla
d = [{ fecha: '2026-11-20', regla: 'Manchado' }, ...regla('2026-11-22', 4)];
r = P.calcular(d, '2026-11-25');
ok(r.ultimoInicio === '2026-11-22', 'el manchado previo no cuenta como inicio', r.ultimoInicio);
ok(P.calcular([{ fecha: '2026-11-20', regla: 'Manchado' }], '2026-11-25').estado === 'sinDatos', 'solo manchado -> sinDatos');

// 11) Olvidar anotar un día en medio de la regla no la parte en dos
d = [{ fecha: '2026-11-01', regla: 'Medio' }, { fecha: '2026-11-02', regla: 'Medio' }, { fecha: '2026-11-04', regla: 'Ligero' }, { fecha: '2026-11-05', regla: 'Ligero' }];
r = P.calcular([...regla('2026-10-04'), ...d], '2026-11-10');
ok(r.nCiclos === 1 && r.cicloEstimado === 28, 'regla con un día sin anotar sigue siendo una sola (1 ciclo de 28)', [r.nCiclos, r.cicloEstimado]);
ok(P.calcular(d, '2026-11-10').duracion === 5, 'duración de la regla con hueco = 5 (1 al 5)', P.calcular(d, '2026-11-10').duracion);

// 12) Datos en el futuro no cuentan
r = P.calcular([...regla('2026-11-01'), ...regla('2027-01-01')], '2026-11-10');
ok(r.ultimoInicio === '2026-11-01', 'reglas anotadas en el futuro se ignoran', r.ultimoInicio);

// 13) Cambio de hora (marzo/octubre): conversión fecha <-> número sin saltos
const dias = []; for (let i = 0; i < 366; i++) dias.push(sumaDias('2026-01-01', i));
let saltos = 0;
for (let i = 0; i < dias.length; i++) {
  const x = P.calcular(regla(dias[i], 1), dias[i]);
  if (x.ultimoInicio !== dias[i] || x.proxima.inicio !== sumaDias(dias[i], 28)) saltos++;
}
ok(saltos === 0, 'todo 2026 (con cambios de hora): fechas sin desplazarse', saltos);

// 14) Rendimiento: 10 años de historial
let hist = []; let f = '2016-01-01'; for (let i = 0; i < 130; i++) { hist.push(...regla(f)); f = sumaDias(f, 26 + (i % 6)); }
const t0 = process.hrtime.bigint(); r = P.calcular(hist, '2026-06-01'); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
ok(ms < 50, `10 años (${hist.length} días anotados) se calculan en ${ms.toFixed(1)} ms`);
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodas las pruebas del motor pasan');
process.exitCode = fallos ? 1 : 0;
