// genera datos de ejemplo realistas y el informe
const U = require(require('./entorno.js').ruta('prediccion.js')).util;
function ejemplo() {
  const dias = {}; const put = (f, o) => { dias[f] = { ...(dias[f] || { fecha: f }), ...o }; };
  const largos = [28, 30, 27, 29, 41, 28, 26, 31, 28, 52, 29, 28];   // 41 = fuera de rango; 52 = ¿hueco?
  let n = U.aNum('2025-12-01');
  const flujos = ['Ligero', 'Medio', 'Abundante', 'Medio', 'Ligero', 'Manchado'];
  largos.forEach((L, c) => {
    const dur = c === 4 ? 9 : 5;
    for (let d = 0; d < dur; d++) {
      const f = U.aFecha(n + d);
      put(f, { regla: c === 4 ? 'Medio' : d === 0 ? 'Ligero' : flujos[Math.min(d, 5)] });
      if (c % 3 === 0 && d < 2) put(f, { sangrado: ['Coágulos pequeños', ...(c === 3 ? ['Coágulos grandes', 'Cambio cada 1–2 horas'] : [])] });
      if (d < 3) put(f, { dolor: 4 + (c % 4), sintomas: ['Cólicos', ...(d === 0 ? ['Dolor de cabeza'] : [])] });
      if (d === 1) put(f, { notas: 'Mucho dolor; tuve que tomar ibuprofeno (y faltar al trabajo, 1 día).' });
    }
    // días previos con síntomas
    for (let k = 1; k <= 5; k++) put(U.aFecha(n - k), { sintomas: ['Hinchazón', 'Pecho sensible', ...(k < 3 ? ['Antojos'] : [])], animo: ['Irritabilidad'] });
    // manchado a mitad de ciclo
    if (c % 4 === 1) put(U.aFecha(n + 13), { regla: 'Manchado' });
    // test de ovulación + temperatura
    if (c % 2 === 0) { put(U.aFecha(n + 13), { test_ovulacion: 'Positivo', temperatura: 36.4 }); put(U.aFecha(n + 15), { temperatura: 36.7 }); }
    put(U.aFecha(n + 8), { anticonceptivo: ['Condón'], sexo: ['Protegidas'] });
    if (c === 5) put(U.aFecha(n + 9), { sexo: ['Sin protección'], test_embarazo: 'Negativo' });
    n += L;
  });
  return Object.values(dias).filter(d => d.fecha <= '2026-12-08');
}
module.exports = ejemplo;
