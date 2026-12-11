// Funciones que comparten las herramientas: leer la versión activa y la lista de archivos de la app.
const fs = require('fs'), path = require('path');

const REPO = path.resolve(__dirname, '..');
const activa = () => fs.readFileSync(path.join(REPO, 'VERSION_ACTIVA'), 'utf8').trim();
const carpetaVersion = v => path.join(REPO, 'versiones', v);

// Lee la lista ARCHIVOS de sw.js ("./index.html", "./db.js"...) y devuelve los nombres sin "./".
// "./" (la raíz) se traduce a index.html. sw.js no se lista a sí mismo, pero también se publica.
function archivosDeLaApp(carpeta) {
  const sw = fs.readFileSync(path.join(carpeta, 'sw.js'), 'utf8');
  const m = sw.match(/const ARCHIVOS = \[([\s\S]*?)\];/);
  if (!m) throw new Error('No encuentro "const ARCHIVOS = [...]" en ' + path.join(carpeta, 'sw.js'));
  const lista = [...m[1].matchAll(/'\.\/([^']*)'/g)].map(x => x[1] || 'index.html');
  return [...new Set([...lista, 'sw.js'])];
}

// Archivos que de verdad hay en la carpeta (sin carpetas ni archivos ocultos como .en-curso)
const archivosEnCarpeta = carpeta => fs.readdirSync(carpeta, { withFileTypes: true })
  .filter(d => d.isFile() && !d.name.startsWith('.')).map(d => d.name);

module.exports = { REPO, activa, carpetaVersion, archivosDeLaApp, archivosEnCarpeta };
