// Prepara la carpeta que se publica en GitHub Pages: una copia EXACTA de la versión activa.
//   node herramientas/preparar-sitio.js _site
// No modifica ni un byte de ningún archivo; solo los copia. Se niega a publicar si algo no cuadra.
const fs = require('fs'), path = require('path');
const C = require('./comun.js');

const salida = path.resolve(process.argv[2] || '_site');
const v = C.activa(), origen = C.carpetaVersion(v);
if (!fs.existsSync(origen)) { console.error(`❌ VERSION_ACTIVA dice ${v} pero no existe versiones/${v}`); process.exit(1); }

const app = C.archivosDeLaApp(origen);
const faltan = app.filter(f => !fs.existsSync(path.join(origen, f)));
const sobran = C.archivosEnCarpeta(origen).filter(f => !app.includes(f));
if (faltan.length) { console.error('❌ Faltan archivos que sw.js dice que existen: ' + faltan.join(', ')); process.exit(1); }
if (sobran.length) { console.error('❌ Hay archivos en la carpeta que sw.js no lista (la app sin conexión se rompería): ' + sobran.join(', ')); process.exit(1); }

fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(salida, { recursive: true });
for (const f of app) fs.copyFileSync(path.join(origen, f), path.join(salida, f));
console.log(`✅ Sitio preparado en ${salida}: versión ${v}, ${app.length} archivos copiados tal cual.`);
