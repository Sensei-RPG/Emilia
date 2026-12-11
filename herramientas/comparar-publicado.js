// Comprueba que lo que hay PUBLICADO en internet es idéntico (byte a byte) a la versión activa.
//   node herramientas/comparar-publicado.js https://sensei-rpg.github.io/Emilia/ [--reintentos=N]
// Compara la huella SHA-256 de cada archivo. Reintenta porque GitHub tarda unos segundos en propagar.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const C = require('./comun.js');

const url = (process.argv[2] || '').replace(/\/?$/, '/');
const reintentos = +((process.argv.find(a => a.startsWith('--reintentos=')) || '--reintentos=12').split('=')[1]);
if (!/^https:\/\//.test(url)) { console.error('Uso: node herramientas/comparar-publicado.js https://…/'); process.exit(2); }
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const v = C.activa(), origen = C.carpetaVersion(v), app = C.archivosDeLaApp(origen);

async function una() {
  const distintos = [];
  for (const f of app) {
    const local = fs.readFileSync(path.join(origen, f));
    try {
      const r = await fetch(url + (f === 'index.html' ? '' : f) + '?comprobar=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) { distintos.push(`${f}: HTTP ${r.status}`); continue; }
      const remoto = Buffer.from(await r.arrayBuffer());
      if (sha(remoto) !== sha(local)) distintos.push(`${f}: distinto (${remoto.length} bytes publicados, ${local.length} esperados)`);
    } catch (e) { distintos.push(`${f}: no se pudo descargar (${e.message})`); }
  }
  return distintos;
}
(async () => {
  let d = [];
  for (let i = 1; i <= reintentos; i++) {
    d = await una();
    if (!d.length) { console.log(`✅ Publicado = versión ${v}: los ${app.length} archivos son idénticos byte a byte (${url})`); return; }
    console.log(`Intento ${i}/${reintentos}: ${d.length} diferencias; espero 10 s…`);
    if (i < reintentos) await new Promise(r => setTimeout(r, 10000));
  }
  console.error('❌ Lo publicado NO coincide con la versión ' + v + ':\n  ' + d.join('\n  '));
  process.exit(1);
})();
