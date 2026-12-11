const P = require(require('./entorno.js').ruta('prediccion.js'));
const U = P.util;
let n = 0, fallos = 0;
const ok = (c, m, x) => { n++; if (!c) { fallos++; console.log('FALLO  ' + m, x === undefined ? '' : JSON.stringify(x)); } else console.log('OK     ' + m); };
const f = (base, d) => U.aFecha(U.aNum(base) + d);
// Genera días de regla a partir de una lista de largos de ciclo. Devuelve { dias, inicios }.
function serie(primero, largos, dur = 5) {
  const dias = [], inicios = [primero];
  let ini = primero; largos.forEach(l => { ini = f(ini, l); inicios.push(ini); });
  inicios.forEach(i => { for (let k = 0; k < dur; k++) dias.push({ fecha: f(i, k), regla: 'Medio' }); });
  return { dias, inicios };
}

console.log('--- hueco de anotación (regla olvidada)');
{
  const s = serie('2026-01-01', [28, 28, 56, 28, 28]);       // el ciclo de 56 es dos de 28 con una regla sin anotar
  const hoy = f(s.inicios[5], 10);
  const h = P.historial(s.dias, hoy);
  ok(h.lista.filter(x => x.hueco).length === 1 && h.lista[2].hueco && h.lista[2].estado === 'hueco', 'el ciclo de 56 días se marca como hueco', h.lista.map(x => x.estado));
  ok(h.lista[2].faltan === 1 && h.lista[2].sugerida === f(s.inicios[2], 28), 'se estima que falta 1 regla, hacia el día 28 del ciclo', h.lista[2]);
  ok(h.n === 4 && h.media === 28, 'las estadísticas no cuentan el hueco (4 ciclos, media 28)', { n: h.n, media: h.media });
  const p = P.calcular(s.dias, hoy);
  ok(p.cicloEstimado === 28 && p.huecos.length === 1, 'la predicción sigue en 28 días y avisa del hueco', { L: p.cicloEstimado });
  const ok2 = P.calcular(s.dias, hoy, { huecosOk: [s.inicios[2]] });
  ok(ok2.huecos.length === 0 && ok2.explicacion.ciclos.some(c => c.estado === 'largo'), 'confirmado como ciclo largo: deja de ser hueco y cuenta');
  ok(ok2.cicloEstimado > 28 && ok2.cicloEstimado < 36, 'y entonces sí empuja el ciclo esperado hacia arriba (sin mandar)', ok2.cicloEstimado);
  const peri = P.historial(s.dias, hoy, { perimenopausia: true });
  ok(peri.lista.every(x => !x.hueco), 'en perimenopausia un ciclo largo NO se trata como hueco');
}
{
  const s = serie('2026-01-01', [28, 29, 70, 28]);           // 70 > 60: nunca cuenta, y se pregunta
  const hoy = f(s.inicios[4], 5);
  const h = P.historial(s.dias, hoy);
  ok(h.lista[2].hueco && h.lista[2].faltan === 2, 'un ciclo de 70 días es hueco (con ciclos de ~28 faltan 2 reglas)', h.lista[2]);
  const r = P.historial(s.dias, hoy, { huecosOk: [s.inicios[2]] });
  ok(!r.lista[2].hueco && r.lista[2].estado === 'revisado' && !r.lista[2].valido, 'revisado: deja de preguntarse pero sigue sin contar');
  const c = P.clasificarCiclos(P.detectarReglas(s.dias), {});
  ok(c.lista.length === 4, 'clasificarCiclos devuelve un ciclo por cada par de reglas');
}
{
  const s = serie('2026-01-01', [28, 28]);                   // con 2 ciclos no hay base para sospechar
  const s2 = serie('2026-01-01', [28, 45]);
  ok(P.historial(s2.dias, f(s2.inicios[2], 3)).lista.every(x => !x.hueco), 'con menos de 3 ciclos no se sospecha de nada (no hay base)');
}

console.log('\n--- estimador robusto');
{
  const s = serie('2026-01-01', [28, 28, 29, 27, 28, 44, 28, 28]);   // un 44 aislado (50 días no es hueco: 44 < 1.6*28)
  const hoy = f(s.inicios[8], 10);
  const p = P.calcular(s.dias, hoy);
  ok(p.explicacion.usados.some(x => x.recortado), 'el 44 se recorta (el límite se queda en mediana ± 3)', p.explicacion.usados.map(x => [x.largo, x.usado]));
  ok(p.cicloEstimado === 28 || p.cicloEstimado === 29, 'el ciclo esperado sigue siendo ~28 aunque haya un 44', p.cicloEstimado);
  ok(p.margen >= 3, 'pero el margen sí "nota" ese ciclo raro (SD sin recortar)', p.margen);
}

console.log('\n--- señales del ciclo en curso');
const base = '2026-03-01';
function ciclo(extra = [], largos = [28, 28, 28]) {
  const s = serie(base, largos); const ultimo = s.inicios[s.inicios.length - 1];
  return { ...s, ultimo, dias: [...s.dias, ...extra.map(([d, o]) => ({ fecha: f(ultimo, d), ...o }))] };
}
{
  const a = ciclo(), pa = P.calcular(a.dias, f(a.ultimo, 13));
  ok(pa.explicacion.fuenteProxima === 'calendario' && pa.proxima.inicio === f(a.ultimo, 28), 'sin señales: calendario (último + 28)', pa.proxima.inicio);
  ok(pa.proxima.ovulacion === f(a.ultimo, 14) && pa.ovulacionActual === null, 'ovulación = próxima regla - 14');
  const b = ciclo([[16, { test_ovulacion: 'Positivo' }]]), pb = P.calcular(b.dias, f(b.ultimo, 17));
  ok(pb.ovulacionActual && pb.ovulacionActual.fuente === 'test de ovulación' && pb.ovulacionActual.fecha === f(b.ultimo, 17), 'LH positivo el día 17 -> ovulación el día 18 (índice +17)', pb.ovulacionActual);
  ok(pb.proxima.inicio === f(b.ultimo, 17 + 14) && pb.explicacion.fuenteProxima === 'test de ovulación', 'la próxima regla se cuenta desde la ovulación (+14)', pb.proxima.inicio);
  ok(pb.proxima.margen === 2 && pb.proxima.ovMargen === 1, 'margen 2 días (antes 1-3 según SD) y ovulación ±1', pb.proxima);
  ok(pb.marcas[f(b.ultimo, 17)] === 'ovulacion' && pb.proxima.fertilDesde === f(b.ultimo, 12), 'el calendario marca la ovulación con señal y la ventana se recoloca');
  const c = ciclo([[10, { test_ovulacion: 'Línea tenue' }]]), pc = P.calcular(c.dias, f(c.ultimo, 11));
  ok(pc.ovulacionActual === null, '"Línea tenue" no cuenta como positivo');
  const d = ciclo([[2, { test_ovulacion: 'Positivo' }]]), pd = P.calcular(d.dias, f(d.ultimo, 5));
  ok(pd.ovulacionActual === null, 'un "positivo" en los primeros días del ciclo (menos de 6) se ignora');
  // temperatura: 8 días a 36,3-36,5 y subida de +0,3 durante 3 días
  const temps = []; for (let i = 5; i <= 14; i++) temps.push([i, { temperatura: [36.4, 36.3, 36.5, 36.4, 36.3, 36.4, 36.5, 36.4, 36.3, 36.4][i - 5] }]);
  temps.push([15, { temperatura: 36.7 }], [16, { temperatura: 36.8 }], [17, { temperatura: 36.8 }]);
  const e = ciclo(temps), pe = P.calcular(e.dias, f(e.ultimo, 17));
  ok(pe.ovulacionActual && pe.ovulacionActual.fuente === 'temperatura' && pe.ovulacionActual.fecha === f(e.ultimo, 14) && pe.ovulacionActual.nivel === 'confirmada', 'temperatura: 3 días por encima -> ovulación el día anterior a la subida (confirmada)', pe.ovulacionActual);
  const pe2 = P.calcular(ciclo(temps.slice(0, 12)).dias, f(e.ultimo, 16));
  ok(pe2.ovulacionActual === null, 'con solo 2 días de subida todavía no se confirma');
  const temps2 = temps.map(([i, o]) => (i === 17 ? [i, { temperatura: 36.55 }] : [i, o]));
  ok(P.calcular(ciclo(temps2).dias, f(e.ultimo, 17)).ovulacionActual === null, 'si el tercer día no sube al menos 0,2 °C, no se confirma');
  const huecoT = temps.filter(([i]) => i !== 10 && i !== 11);   // faltan 2 de los 6 días de referencia (quedan 4 < 5)
  ok(P.calcular(ciclo(huecoT).dias, f(e.ultimo, 17)).ovulacionActual === null, 'si faltan demasiados días de referencia, no se confirma (no se inventa)');
  // flujo: señal débil, no mueve la próxima regla
  const g = ciclo([[10, { moco: 'Clara de huevo' }], [11, { moco: 'Clara de huevo' }]]), pg = P.calcular(g.dias, f(g.ultimo, 12));
  ok(pg.ovulacionActual && pg.ovulacionActual.nivel === 'indicio' && pg.ovulacionActual.fecha === f(g.ultimo, 12), 'clara de huevo -> indicio: ovulación estimada el día siguiente al último');
  ok(pg.proxima.inicio === f(g.ultimo, 28), 'pero el flujo NO cambia la fecha de la próxima regla');
  ok(P.calcular(g.dias, f(g.ultimo, 12), { sinSenales: true }).ovulacionActual === null, 'sinSenales ignora todo (lo usa la prueba de precisión)');
  // ordenación: temperatura gana a LH
  const h = ciclo([...temps, [12, { test_ovulacion: 'Positivo' }]]), ph = P.calcular(h.dias, f(h.ultimo, 17));
  ok(ph.ovulacionActual.fuente === 'temperatura', 'si hay temperatura y test, manda la temperatura (confirma después de ocurrir)');
}

console.log('\n--- fase lútea propia');
{
  // ciclos de 30 días, con LH positivo el día 18 (-> ovulación día 19 -> lútea = 30-18 = 12)
  const s = serie('2026-01-01', [30, 30, 30, 30]);
  const extra = []; for (let i = 0; i < 4; i++) extra.push({ fecha: f(s.inicios[i], 17), test_ovulacion: 'Positivo' });
  const dias = [...s.dias, ...extra];
  const hoy = f(s.inicios[4], 3);
  const p = P.calcular(dias, hoy);
  ok(p.lutea === 12 && p.explicacion.luteaFuente === 'tuya' && p.explicacion.luteaMuestras === 4, 'con 4 ciclos con test positivo la app aprende tu lútea (12)', p.explicacion);
  ok(P.calcular(dias, hoy, { lutea: 11 }).lutea === 11, 'si la cambias a mano, manda la manual');
  ok(P.calcular(dias, hoy, { sinSenales: true }).lutea === 14, 'sinSenales vuelve a 14');
  ok(P.calcular(s.dias, hoy).explicacion.luteaFuente === 'estandar', 'sin datos de ovulación: estándar (14)');
}

console.log('\n--- horizonte de 6 meses y márgenes');
{
  const s = serie('2026-01-01', [28, 28, 28, 28, 28, 28]);
  const hoy = f(s.inicios[6], 10), p = P.calcular(s.dias, hoy);
  ok(p.predicciones.length >= 6 && p.predicciones.length <= 8, 'se predicen ~6 meses (6-8 reglas con ciclo de 28)', p.predicciones.length);
  const ultimo = p.predicciones[p.predicciones.length - 1];
  ok(U.aNum(ultimo.inicio) - U.aNum(hoy) <= 190, 'ninguna predicción pasa de 190 días', ultimo.inicio);
  ok(p.predicciones[0].margen <= p.predicciones[3].margen && p.predicciones[3].margen <= ultimo.margen, 'el margen no baja con la distancia', p.predicciones.map(x => x.margen));
  const ms = Object.keys(p.marcas).filter(k => p.marcas[k] === 'prevista'), mx = ms.sort().pop();
  ok(U.aNum(mx) - U.aNum(hoy) > 150, 'el calendario recibe marcas de regla prevista a 5+ meses', mx);
  const p1 = p.predicciones[0], di = p.detalle[p1.inicio], df = p.detalle[p1.finRegla];
  ok(di && di.ini === p1.margen && df && df.fin === p1.margenFin && p.detalle[f(p1.inicio, 2)].ini === undefined, 'el primer y el último día prevista llevan su margen (los del medio, no)', { di, df });
  ok(df.fin >= di.ini, 'el último día es más incierto que el primero (suma la duda de la duración)', { di, df });
  ok(p.detalle[ultimo.inicio].k === ultimo.k && ultimo.k > 4, 'cada marca sabe a qué ciclo pertenece (para pintarla más tenue si está lejos)');
  const p0 = P.calcular(s.dias, hoy, { ciclo: 21 });
  ok(p0.predicciones.length > p.predicciones.length && p0.predicciones.length <= 12, 'con ciclo corto salen más reglas, máx. 12', p0.predicciones.length);
  const pr = P.calcular(s.dias, f(s.inicios[6], 40), {});
  ok(pr.estado === 'retraso' && pr.proxima.inicio === f(s.inicios[6], 40), 'retraso: la próxima se espera "hoy"');
}

console.log('\n--- prueba de precisión');
{
  const s = serie('2025-01-01', [28, 29, 27, 28, 30, 28, 27, 29, 28, 28, 29, 27]);
  const hoy = f(s.inicios[12], 4), r = P.precision(s.dias, hoy);
  ok(r.n === 10 && r.filas.length === 10, 'con 13 reglas se evalúan 10 (hacen falta 2 ciclos de partida)', r.n);
  ok(r.mae !== null && r.mae <= 1.5, 'error medio pequeño en ciclos muy regulares', r.mae);
  ok(r.dentro2 >= 9 && r.dentro1 <= r.dentro2 && r.dentro2 <= r.dentro3, 'los porcentajes dentro de ±1/±2/±3 son coherentes', r);
  ok(r.mae28 !== null && r.maeMedia !== null, 'se comparan los dos métodos tontos');
  ok(r.filas.every(x => x.predicho && x.real && Number.isInteger(x.error)), 'cada fila lleva fecha prevista, real y error entero');
  ok(r.conSenales.n === 0, 'sin tests ni temperatura no hay comparación con señales');
  // con tests de ovulación en todos los ciclos
  const extra = []; for (let i = 0; i < 12; i++) extra.push({ fecha: f(s.inicios[i], 14), test_ovulacion: 'Positivo' });
  const rc = P.precision([...s.dias, ...extra], hoy);
  ok(rc.conSenales.n >= 8, 'con test positivo en cada ciclo se pueden comparar con/sin señales', rc.conSenales);
  const hm = P.precision(serie('2026-01-01', [28, 28]).dias, '2026-03-20');
  ok(hm.n === 0 && hm.mae === null, 'con pocos datos no hay prueba (n=0, sin números inventados)');
}

console.log('\n--- simulación: estimador nuevo vs. el de la V7 (media ponderada simple)');
{
  // Réplica del estimador anterior, para comparar
  const antiguo = rec => { let sp = 0, s = 0; rec.forEach((l, i) => { const p = Math.pow(0.8, rec.length - 1 - i); sp += p; s += p * l; }); const pp = Math.max(0, 3 - rec.length) * 0.5; return (s + pp * 28) / (sp + pp); };
  let semilla = 12345; const rnd = () => { semilla = (semilla * 1664525 + 1013904223) % 4294967296; return semilla / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  let eViejo = 0, eNuevo = 0, total = 0, olvidos = 0, mediaFalsa = 0;
  for (let u = 0; u < 400; u++) {
    const media = 24 + rnd() * 12, sd = 1 + rnd() * 3.5;
    const reales = Array.from({ length: 14 }, () => Math.max(20, Math.round(media + gauss() * sd)));
    // la usuaria olvida anotar el 8 % de las reglas: el ciclo observado absorbe al siguiente
    const obs = []; let acum = 0, ocultos = [];
    reales.forEach((l, i) => { acum += l; if (i < reales.length - 1 && rnd() < 0.08) { olvidos++; return; } obs.push({ largo: acum, verdadero: l, junto: acum !== l }); acum = 0; });
    const largos = obs.map(o => o.largo);
    const s = serie('2024-01-01', largos.slice(0, -1));
    for (let j = 6; j < obs.length - 1; j++) {
      const ini = s.inicios[j], hoy = ini;                         // se predice el día que empieza la regla j
      const dias = s.dias.filter(d => d.fecha <= ini);
      const p = P.calcular(dias, hoy, { sinSenales: true });
      const real = obs[j].largo;
      if (obs[j].junto) continue;                                  // no se evalúa contra un ciclo falseado por el olvido
      const hist = largos.slice(0, j).filter(l => l >= 18 && l <= 60).slice(-6);
      eViejo += Math.abs(Math.round(antiguo(hist)) - real);
      eNuevo += Math.abs(p.cicloEstimado - real);
      total++;
    }
  }
  console.log(`       ciclos evaluados: ${total}, reglas olvidadas simuladas: ${olvidos}`);
  console.log(`       error medio V7: ${(eViejo / total).toFixed(3)} días · V8: ${(eNuevo / total).toFixed(3)} días`);
  ok(eNuevo <= eViejo * 1.0001, 'con reglas olvidadas, el estimador nuevo NO es peor que el de la V7 (error medio)', { v7: eViejo / total, v8: eNuevo / total });
  ok(eNuevo < eViejo, 'y de hecho mejora', { v7: eViejo / total, v8: eNuevo / total });
}

console.log(fallos ? `\n${fallos} FALLOS de ${n}` : `\nTodo correcto (${n} comprobaciones)`);
process.exitCode = fallos ? 1 : 0;
