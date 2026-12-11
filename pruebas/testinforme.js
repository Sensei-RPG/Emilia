const I = require(require('./entorno.js').ruta('informe.js')); const Pdf = require(require('./entorno.js').ruta('pdf.js'));
const ejemplo = require('./gen8.js'); const fs = require('fs'); const { execSync } = require('child_process');
let ok = 0, mal = 0; const t = (n, c, x) => { if (c) ok++; else { mal++; console.log('FALLA:', n, x !== undefined ? JSON.stringify(x) : ''); } };
const dias = ejemplo(), hoy = '2026-12-08';
const todo = {}; Object.keys(I.DEFECTO_INCLUIR).forEach(k => { todo[k] = true; });
const casos = { minimo: { meses: 12, incluir: {} }, completo: { meses: 0, incluir: todo, nombre: 'Yan Ejemplo', notas: 'Tengo reglas muy dolorosas desde hace un año.\nQuiero comentar el manchado de mitad de ciclo y la regla de 9 días.', perimenopausia: false } };
for (const [nombre, cfg] of Object.entries(casos)) {
  const g = I.generar(dias, hoy, { huecosOk: [] }, cfg);
  const D = g.D;
  console.log(nombre, 'páginas', g.paginas.length, 'ciclos usables', D.usables, 'media', D.cicloMedio && D.cicloMedio.toFixed(1), 'var', D.variacion, 'fuera', D.fueraCiclo, 'dur', D.duracionMedia, 'incompletos', D.incompletos.length);
  const bytes = g.pdf(); fs.writeFileSync(`pdf8/${nombre}.pdf`, bytes);
  // desbordes: ningún texto fuera de márgenes
  const L = 40, R = Pdf.A4.w - 40;
  g.paginas.forEach((ops, pi) => {
    ops.filter(o => o.t === 't').forEach(o => {
      const w = Pdf.ancho(o.s, o.f, o.z), x0 = o.a === 'c' ? o.x - w / 2 : o.a === 'r' ? o.x - w : o.x;
      if (x0 < L - 1 || x0 + w > R + 1) t(`${nombre} p${pi + 1} fuera de margen: ${o.s.slice(0, 40)}`, false, [x0, x0 + w]);
      if (o.y > Pdf.A4.h - 20 || o.y < 20) t(`${nombre} p${pi + 1} fuera vertical`, false, o.y);
    });
    // solapes horizontales en una misma línea base
    const porY = {}; ops.filter(o => o.t === 't' && o.s.trim()).forEach(o => { (porY[Math.round(o.y * 2) / 2] = porY[Math.round(o.y * 2) / 2] || []).push(o); });
    Object.values(porY).forEach(fila => {
      const ext = fila.map(o => { const w = Pdf.ancho(o.s, o.f, o.z); const x0 = o.a === 'c' ? o.x - w / 2 : o.a === 'r' ? o.x - w : o.x; return [x0, x0 + w, o.s]; }).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < ext.length; i++) if (ext[i][0] < ext[i - 1][1] - 0.3) t(`${nombre} p${pi + 1} solape: "${ext[i - 1][2].slice(0, 30)}" y "${ext[i][2].slice(0, 30)}"`, false, [ext[i - 1][1], ext[i][0]]);
    });
  });
  fs.writeFileSync(`pdf8/${nombre}.json`, JSON.stringify(D, null, 1));
  const q = execSync(`qpdf --check pdf8/${nombre}.pdf 2>&1 || true`).toString();
  t(`${nombre} qpdf`, /No syntax or stream encoding errors found/.test(q), q.slice(0, 300));
  execSync(`pdftoppm -r 90 -png pdf8/${nombre}.pdf pdf8/${nombre}`);
}
console.log(`informe: ${ok} ok, ${mal} fallos`);
