// Lanza TODAS las pruebas de la versión activa, una detrás de otra, y dice si alguna falló.
//   node pruebas/ejecutar.js              -> todas
//   node pruebas/ejecutar.js --solo=node  -> solo las de lógica (rápidas, sin navegador)
//   node pruebas/ejecutar.js --solo=navegador
// Sale con código 1 si algo falla, y eso es lo que pone el ❌ en GitHub.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ENT = require('./entorno.js');

const NODE = ['unit.js', 'unit6.js', 'unit7.js', 'unit8.js', 'unit8b.js', 'unit8c.js', 'unit8d.js', 'testpdf.js', 'testinforme.js', 'unit9b.js', 'unit9c.js'];
const NAVEGADOR = ['browser7v8.js', 'browser8a.js', 'browser8b.js', 'browser8c.js', 'browser8d.js', 'browser8e.js', 'browser8f.js', 'browser9a.js', 'browser9b.js', 'browser9c.js'];
const solo = (process.argv.find(a => a.startsWith('--solo=')) || '').slice(7);
const lista = solo === 'node' ? NODE : solo === 'navegador' ? NAVEGADOR : [...NODE, ...NAVEGADOR];

// Las pruebas escriben PDFs de ejemplo en "pdf8/" (ruta relativa): se ejecutan en una carpeta temporal.
const trabajo = fs.mkdtempSync(path.join(os.tmpdir(), 'emilia-pruebas-'));
fs.mkdirSync(path.join(trabajo, 'pdf8'));

// Cada prueba cuenta sus fallos a su manera; aquí se reconocen todas las formas.
function veredicto(salida, codigo) {
  const motivos = [];
  if (codigo !== 0) motivos.push('código de salida ' + codigo);
  if (/^FALLO\b/m.test(salida)) motivos.push('línea FALLO');
  if (/^HAY FALLOS/m.test(salida)) motivos.push('HAY FALLOS');
  if (/EXCEPCI[OÓ]N/.test(salida)) motivos.push('excepción');
  for (const m of salida.matchAll(/(\d+) FALLOS/g)) if (+m[1] > 0) motivos.push(m[0]);
  for (const m of salida.matchAll(/(\d+) fallos/gi)) if (+m[1] > 0) motivos.push(m[0]);
  for (const m of salida.matchAll(/"fallos":(\d+)/g)) if (+m[1] > 0) motivos.push(m[0]);
  if (!salida.trim()) motivos.push('no imprimió nada');
  return motivos;
}

let rojas = 0;
const resumen = [];
for (const f of lista) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { cwd: trabajo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  const salida = (r.stdout || '') + (r.stderr || '');
  const motivos = veredicto(salida, r.status === null ? -1 : r.status);
  const lineas = salida.trim().split('\n').filter(Boolean);
  const ultima = lineas[lineas.length - 1] || '';
  const pasan = (salida.match(/^OK\b/gm) || []).length;
  const seg = ((Date.now() - t0) / 1000).toFixed(1);
  if (motivos.length) {
    rojas++;
    console.log(`❌ ${f} (${seg}s): ${motivos.join('; ')}`);
    console.log(lineas.filter(l => /FALLO|EXCEPCI|Error|->/.test(l)).slice(0, 25).map(l => '     ' + l).join('\n'));
  } else console.log(`✅ ${f} (${seg}s): ${pasan ? pasan + ' líneas OK; ' : ''}${ultima.slice(0, 110)}`);
  resumen.push({ prueba: f, ok: !motivos.length });
}
console.log(`\n${rojas ? '❌ ' + rojas + ' de ' + lista.length + ' pruebas con fallos' : '✅ Las ' + lista.length + ' pruebas pasan'} (versión ${ENT.ACTIVA})`);
fs.rmSync(trabajo, { recursive: true, force: true });
process.exit(rojas ? 1 : 0);
