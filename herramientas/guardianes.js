// Los "guardianes": reglas de Yan convertidas en comprobaciones automáticas.
//   node herramientas/guardianes.js
// Si una falla, el pull request se pone en rojo y NO debe aceptarse.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const C = require('./comun.js');

let rojos = 0;
const bien = m => console.log('✅ ' + m);
const mal = m => { rojos++; console.log('❌ ' + m); };
const git = cmd => execSync('git ' + cmd, { cwd: C.REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const leer = f => fs.readFileSync(f, 'utf8');

const activa = C.activa(), carpeta = C.carpetaVersion(activa);
console.log(`Versión activa: ${activa}\n`);
if (!fs.existsSync(carpeta)) { mal(`VERSION_ACTIVA dice ${activa} pero no existe versiones/${activa}`); process.exit(1); }

// ───────── 1. COHERENCIA: la app y su lista de archivos (sw.js) cuadran ─────────
// Si falta un archivo en la lista de sw.js, la app no se instala sin conexión; si sobra, falla la instalación.
{
  const html = leer(path.join(carpeta, 'index.html'));
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
  const lista = C.archivosDeLaApp(carpeta);
  const faltanEnDisco = lista.filter(f => !fs.existsSync(path.join(carpeta, f)));
  faltanEnDisco.length ? mal('sw.js lista archivos que no existen: ' + faltanEnDisco.join(', ')) : bien(`los ${lista.length} archivos de sw.js existen`);
  const sinCachear = scripts.filter(s => !lista.includes(s));
  sinCachear.length ? mal('index.html carga scripts que sw.js no guarda: ' + sinCachear.join(', ')) : bien(`los ${scripts.length} scripts de index.html están en sw.js`);
  const enCarpeta = C.archivosEnCarpeta(carpeta).filter(f => !lista.includes(f));
  enCarpeta.length ? mal('hay archivos en la versión que sw.js no lista: ' + enCarpeta.join(', ')) : bien('no sobra ningún archivo en la carpeta de la versión');
  const man = JSON.parse(leer(path.join(carpeta, 'manifest.webmanifest')));
  const iconos = (man.icons || []).map(i => i.src.replace(/^\.\//, ''));
  const iconosMal = iconos.filter(i => !fs.existsSync(path.join(carpeta, i)) || !lista.includes(i));
  iconosMal.length ? mal('iconos del manifest ausentes o sin guardar: ' + iconosMal.join(', ')) : bien('los iconos del manifest existen y se guardan sin conexión');
  const cache = (leer(path.join(carpeta, 'sw.js')).match(/const CACHE = '([^']+)'/) || [])[1];
  const num = (leer(path.join(carpeta, 'ajustes.js')).match(/VERSION_NUM = (\d+)/) || [])[1];
  const nCache = cache && (cache.match(/^emilia-v(\d+)/) || [])[1];
  (cache && num && nCache === num) ? bien(`número de versión coherente: CACHE=${cache}, VERSION_NUM=${num}`) : mal(`CACHE (${cache}) y VERSION_NUM (${num}) no coinciden`);
}

// ───────── 2. PRIVACIDAD: nada sale del dispositivo ─────────
{
  const archivos = C.archivosDeLaApp(carpeta).filter(f => /\.(js|html|webmanifest)$/.test(f));
  const prohibidos = [/XMLHttpRequest/, /sendBeacon/, /\bWebSocket\b/, /\bEventSource\b/, /importScripts\s*\(/, /@import\s+url/i, /\b(src|href)\s*=\s*["']?(https?:)?\/\//i, /url\(\s*["']?(https?:)?\/\//i];
  const urlsOk = ['http://www.w3.org/2000/svg']; // espacio de nombres del SVG: no es una conexión
  const problemas = [];
  for (const f of archivos) {
    const t = leer(path.join(carpeta, f));
    for (const re of prohibidos) if (re.test(t)) problemas.push(`${f}: usa ${re}`);
    for (const m of t.matchAll(/fetch\s*\(\s*([^),]+)/g)) {
      const a = m[1].trim();
      const local = /^['"`]\.\//.test(a) || (f === 'sw.js' && a === 'e.request');
      if (!local) problemas.push(`${f}: fetch(${a}) no es una petición a un archivo propio`);
    }
    for (const m of t.matchAll(/https?:\/\/[^\s'"`<>)]+/g)) if (!urlsOk.includes(m[0])) problemas.push(`${f}: contiene la dirección ${m[0]}`);
  }
  problemas.length ? mal('PRIVACIDAD, posible conexión a otro sitio:\n     ' + problemas.join('\n     ')) : bien('privacidad: ninguna conexión a otros dominios, CDN ni analítica');

  // Nada de copias de seguridad ni capturas/PDF en el repositorio público
  const tracked = git('ls-files').split('\n').filter(Boolean);
  const copias = tracked.filter(f => /(^|\/)Emilia-copia/i.test(f));
  const imagenes = tracked.filter(f => /\.(png|jpe?g|gif|webp|heic|pdf)$/i.test(f) && !/^versiones\/V\d+[^/]*\/[^/]+\.png$/.test(f));
  const jsons = tracked.filter(f => /\.json$/i.test(f) && /"formato"\s*:\s*"emilia-copia"/.test(leer(path.join(C.REPO, f))));
  [...copias, ...jsons].length ? mal('hay copias de seguridad de Emilia en el repositorio: ' + [...copias, ...jsons].join(', ')) : bien('no hay copias de seguridad en el repositorio');
  imagenes.length ? mal('imágenes o PDF fuera de los iconos de la app (el repositorio es público): ' + imagenes.join(', ')) : bien('no hay capturas ni PDF en el repositorio (solo los iconos de cada versión)');
}

// ───────── 3. VERSIONES ANTIGUAS INTOCABLES + número de caché al día ─────────
// Solo se puede comparar dentro de un pull request (hay una base con la que contrastar).
{
  const base = process.env.BASE_SHA;
  if (!base) console.log('ℹ️  (sin pull request que comparar: se omiten las reglas de versiones antiguas)');
  else {
    const cambios = git(`diff --name-status ${base} HEAD -- versiones/`).split('\n').filter(Boolean).map(l => { const p = l.split('\t'); return { estado: p[0], archivo: p[p.length - 1] }; });
    const enBase = new Set(git(`ls-tree -r --name-only ${base} -- versiones/`).split('\n').filter(Boolean));
    const violaciones = [];
    for (const c of cambios) {
      const v = c.archivo.split('/')[1];
      const existiaEnBase = [...enBase].some(f => f.startsWith(`versiones/${v}/`));
      if (existiaEnBase && !fs.existsSync(path.join(C.REPO, 'versiones', v, '.en-curso'))) violaciones.push(`${c.estado} ${c.archivo}`);
    }
    violaciones.length ? mal('se han tocado versiones ya publicadas (V1…V8 son intocables; para trabajar en una versión abierta debe tener el archivo .en-curso):\n     ' + violaciones.join('\n     ')) : bien('ninguna versión anterior ha cambiado');

    const swBase = (() => { try { return git(`show ${base}:versiones/${activa}/sw.js`); } catch { return null; } })();
    const cambioApp = cambios.some(c => c.archivo.startsWith(`versiones/${activa}/`));
    if (swBase && cambioApp) {
      const antes = (swBase.match(/const CACHE = '([^']+)'/) || [])[1], ahora = (leer(path.join(carpeta, 'sw.js')).match(/const CACHE = '([^']+)'/) || [])[1];
      antes === ahora ? mal(`la app ha cambiado pero el número de caché sigue en ${ahora}: el iPhone no descargaría la versión nueva`) : bien(`el número de caché cambió (${antes} → ${ahora})`);
    }
  }
}

console.log(rojos ? `\n❌ ${rojos} guardián(es) en rojo` : '\n✅ Todos los guardianes en verde');
process.exit(rojos ? 1 : 0);
