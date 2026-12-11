// Rutas comunes a todas las pruebas.
// Antes cada prueba tenía escrita a mano la carpeta del ordenador donde se creó.
// Ahora todas preguntan aquí, así funcionan igual en tu nube, en GitHub y en cualquier ordenador.
const path = require('path'), fs = require('fs'), os = require('os');

const REPO = path.resolve(__dirname, '..');                       // raíz del repositorio
const ACTIVA = fs.readFileSync(path.join(REPO, 'VERSION_ACTIVA'), 'utf8').trim(); // "V8", "V9"...
// Carpeta de la app que se prueba: la versión activa, salvo que se indique otra con EMILIA_DIR
const RAIZ = path.resolve(process.env.EMILIA_DIR || path.join(REPO, 'versiones', ACTIVA));
// Capturas de pantalla de las pruebas (temporales; NUNCA se suben al repositorio)
const SHOT = (process.env.EMILIA_CAPTURAS || path.join(os.tmpdir(), 'emilia-capturas')) + path.sep;
fs.mkdirSync(SHOT, { recursive: true });

module.exports = { REPO, ACTIVA, RAIZ, SHOT, ruta: f => path.join(RAIZ, f) };
