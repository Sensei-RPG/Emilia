// V9 · TAREA 2: fase.js (la fase del ciclo en palabras). Función pura: se prueba con datos inventados, sin navegador.
// Se prueban dos cosas: (a) la función con objetos «pred» fabricados a mano (casos límite) y
// (b) la función con la salida REAL de prediccion.js, recorriendo un ciclo entero día a día.
const E = require('./entorno.js');
const Fase = require(E.ruta('fase.js'));
const P = require(E.ruta('prediccion.js'));
const U = P.util;
let n = 0, fallos = 0;
const ok = (c, m, x) => { n++; if (!c) { fallos++; console.log('FALLO  ' + m, x === undefined ? '' : JSON.stringify(x)); } else console.log('OK     ' + m); };

// ---------- (a) objetos fabricados a mano ----------
// Un «pred» mínimo: lo que Fase.de() lee. Ciclo de 28 días que empezó el 2026-03-01 (ovulación el día 15 = 2026-03-15).
const base = (extra = {}) => ({ estado: 'normal', diaCiclo: 22, nCiclos: 4, ultimoInicio: '2026-03-01', proxima: { inicio: '2026-03-29', ovulacion: '2026-03-15' }, explicacion: { fuenteCiclo: 'tuyos' }, ...extra });
const f22 = Fase.de(base());
ok(f22 && f22.titulo === 'Día 22 · fase lútea', 'ejemplo del encargo: «Día 22 · fase lútea»', f22 && f22.titulo);
ok(f22.clave === 'lutea' && f22.dia === 22 && f22.nombre === 'fase lútea', 'devuelve clave, día y nombre');
ok(f22.lector === 'Día 22, fase lútea' && !f22.lector.includes('·'), 'texto para VoiceOver sin el punto medio «·»', f22.lector);
ok(typeof f22.frase === 'string' && f22.frase.length > 20 && typeof f22.aviso === 'string' && f22.aviso.length > 10, 'incluye una frase y un aviso');

// el día a día de un ciclo de 28 días con la ovulación el día 15 (la ovulatoria dura 3 días: 14, 15 y 16)
const claves = d => (Fase.de(base({ diaCiclo: d })) || {}).clave;
ok(claves(8) === 'folicular' && claves(13) === 'folicular', 'días 8 y 13: folicular');
ok(claves(14) === 'ovulatoria' && claves(15) === 'ovulatoria' && claves(16) === 'ovulatoria', 'días 14, 15 y 16: ovulatoria (el de la ovulación y los dos de al lado)');
ok(claves(17) === 'lutea' && claves(28) === 'lutea', 'días 17 y 28: lútea');
ok(Fase.de(base({ estado: 'enRegla', diaCiclo: 1 })).clave === 'menstrual' && Fase.de(base({ estado: 'enRegla', diaCiclo: 4 })).clave === 'menstrual', 'estado «enRegla»: menstrual');
ok(Fase.de(base({ estado: 'enRegla', diaCiclo: 4 })).titulo === 'Día 4 · fase menstrual', 'título de la fase menstrual: «Día 4 · fase menstrual»');

// «Mostrar ventana fértil» desactivado: no existe la fase ovulatoria y no se nombra la ovulación ni la fertilidad
const sinFertil = d => Fase.de(base({ diaCiclo: d }), { fertil: false });
ok(sinFertil(14).clave === 'folicular' && sinFertil(15).clave === 'folicular' && sinFertil(16).clave === 'lutea', 'sin ventana fértil: el día de la ovulación cuenta como folicular y desde el siguiente es lútea');
let textos = '';
for (let d = 1; d <= 28; d++) { const x = Fase.de(base({ diaCiclo: d, estado: d <= 5 ? 'enRegla' : 'normal' }), { fertil: false }); if (x) textos += ' ' + x.frase + ' ' + x.titulo + ' ' + x.aviso; }
ok(textos.length > 100 && !/ovula|f[eé]rtil|embarazo|concep/i.test(textos), 'sin ventana fértil: ningún texto menciona ovulación, fertilidad ni embarazo');

// cuándo NO se enseña nada
ok(Fase.de(null) === null && Fase.de(undefined) === null && Fase.de({}) === null && Fase.de('x') === null, 'entradas vacías o raras: null, sin error');
ok(['sinDatos', 'desactualizado', 'embarazo', 'retraso'].every(e => Fase.de(base({ estado: e })) === null), 'estados sinDatos, desactualizado, embarazo y retraso: no se enseña');
ok(Fase.de(base({ nCiclos: 0 })) === null, 'sin ningún ciclo completo (una sola regla anotada): no se enseña');
ok(Fase.de(base({ nCiclos: 1 })) !== null, 'con 1 ciclo completo ya se enseña (el mínimo es ' + Fase.MIN_CICLOS + ')');
ok(Fase.de(base({ nCiclos: 0, explicacion: { fuenteCiclo: 'manual' } })) !== null, 'con el ciclo puesto a mano en Ajustes también se enseña');
ok(Fase.de(base({ diaCiclo: 0 })) === null && Fase.de(base({ diaCiclo: -3 })) === null && Fase.de(base({ diaCiclo: 3.5 })) === null && Fase.de(base({ diaCiclo: '22' })) === null && Fase.de(base({ diaCiclo: NaN })) === null, 'día del ciclo inválido (0, negativo, decimal, texto, NaN): null');
ok(Fase.de(base({ proxima: null })) === null && Fase.de(base({ proxima: {} })) === null && Fase.de(base({ proxima: { ovulacion: 'mañana' } })) === null, 'sin fecha de ovulación válida: null');
ok(Fase.de(base({ ultimoInicio: undefined })) === null && Fase.de(base({ ultimoInicio: '01/03/2026' })) === null, 'sin fecha del último inicio válida: null');

// avisos honestos según los datos
ok(/pocos ciclos/.test(Fase.de(base({ nCiclos: 2 })).aviso), 'con menos de 3 ciclos el aviso dice que es solo orientativo');
ok(!/pocos ciclos/.test(Fase.de(base({ nCiclos: 5 })).aviso) && /no un diagnóstico/.test(Fase.de(base({ nCiclos: 5 })).aviso), 'con 3 o más ciclos el aviso es el normal («no un diagnóstico»)');
ok(/perimenopausia/.test(Fase.de(base(), { perimenopausia: true }).aviso), 'en perimenopausia el aviso lo menciona');

// pureza: no modifica lo que recibe y da siempre lo mismo
const congelado = JSON.parse(JSON.stringify(base()));
const copia = JSON.stringify(congelado);
const r1 = Fase.de(congelado), r2 = Fase.de(congelado);
ok(JSON.stringify(congelado) === copia, 'no modifica el objeto que recibe');
ok(JSON.stringify(r1) === JSON.stringify(r2), 'misma entrada, misma salida');
const profundo = o => { Object.values(o).forEach(v => { if (v && typeof v === 'object') profundo(v); }); return Object.freeze(o); };
let sinError = true; try { Fase.de(profundo(JSON.parse(copia))); } catch (e) { sinError = false; }
ok(sinError, 'funciona con un objeto totalmente congelado (no intenta escribir en él)');

// lenguaje prudente: todas las frases usan «suele/puede»; ninguna afirma, diagnostica ni promete
const frases = Object.values(Fase.FASES).map(f => f.frase);
ok(frases.length === 4 && frases.every(f => /\b(suele|puede|pueden|suelen)\b/i.test(f)), 'las 4 frases usan lenguaje de estimación («suele», «puede»)', frases);
ok(frases.every(f => !/diagn[oó]stic|enfermedad|trastorno|s[ií]ndrome|tratamiento|medicaci[oó]n|siempre|nunca|seguro|garantiz|debes|tienes que|f[eé]rtil|embarazo|anticonceptiv/i.test(f)), 'ninguna frase diagnostica, ordena, promete ni habla de fertilidad o embarazo');
ok(Object.values(Fase.FASES).every(f => /^fase [a-zá-ú]+$/.test(f.nombre)), 'los nombres de fase son «fase …» en minúscula');

// ---------- (b) con la salida REAL de prediccion.js ----------
// 4 reglas de 5 días cada 28 días; la última empieza el 2026-03-01. Se «vive» el ciclo día a día (solo con los datos que
// habría ese día: nada del futuro) y se mira que la fase avance sin volver atrás.
const dias = [];
for (let c = 0; c < 4; c++) for (let d = 0; d < 5; d++) dias.push({ fecha: U.aFecha(U.aNum('2026-03-01') - (3 - c) * 28 + d), regla: true });
const orden = ['menstrual', 'folicular', 'ovulatoria', 'lutea'];
const vistas = [];
for (let d = 1; d <= 28; d++) {
  const hoy = U.aFecha(U.aNum('2026-03-01') + d - 1);
  const pred = P.calcular(dias.filter(x => x.fecha <= hoy), hoy, { lutea: 14 });
  const f = Fase.de(pred, { fertil: true });
  vistas.push(f ? f.clave : null);
  if (f && f.dia !== d) ok(false, 'el día mostrado coincide con el día del ciclo', { d, f });
}
ok(vistas.every(Boolean), 'ciclo real de 28 días: hay fase TODOS los días (1 a 28)', vistas);
ok(vistas.every((c, i) => i === 0 || orden.indexOf(c) >= orden.indexOf(vistas[i - 1])), 'las fases solo avanzan: menstrual › folicular › ovulatoria › lútea', vistas.join(','));
ok(new Set(vistas).size === 4, 'se ven las 4 fases a lo largo del ciclo', [...new Set(vistas)]);
ok(vistas[0] === 'menstrual' && vistas[4] === 'menstrual' && vistas[14] === 'ovulatoria' && vistas[27] === 'lutea', 'día 1 y 5 menstrual, día 15 ovulatoria, día 28 lútea', [vistas[0], vistas[4], vistas[14], vistas[27]]);
// con una sola regla anotada no se enseña
const una = P.calcular(dias.slice(-5), '2026-03-12', { lutea: 14 });
ok(Fase.de(una, { fertil: true }) === null, 'con una sola regla anotada (sin ciclo completo) no se enseña la fase', una.nCiclos);
// sin ninguna regla / regla antiquísima
ok(Fase.de(P.calcular([], '2026-03-12', {})) === null && Fase.de(P.calcular(dias, '2026-12-12', {})) === null, 'sin reglas o con la última hace meses: no se enseña');
// una señal medida (test de ovulación positivo el día 10) adelanta la ovulación y la fase la sigue
const conTest = [...dias, { fecha: U.aFecha(U.aNum('2026-03-01') + 9), test_ovulacion: 'Positivo' }];
const hoyT = U.aFecha(U.aNum('2026-03-01') + 12);   // día 13 del ciclo
const pt = P.calcular(conTest.filter(x => x.fecha <= hoyT), hoyT, { lutea: 14 });
const ft = Fase.de(pt, { fertil: true });
ok(ft && (ft.clave === 'ovulatoria' || ft.clave === 'lutea'), 'con un test positivo el día 10, el día 13 ya no es folicular (la fase sigue a la ovulación medida)', ft && ft.clave);

console.log(fallos ? `\n${fallos} FALLOS` : `\nTodo correcto (${n} comprobaciones)`);
