// cripto.js: cifrado de la copia de seguridad con una contraseña. Usa Web Crypto, que ya trae Safari (no hay librerías).
//
//  CONTRASEÑA ──PBKDF2 (600.000 vueltas + sal aleatoria)──▶ CLAVE de 256 bits ──AES-GCM──▶ datos cifrados
//
//  · PBKDF2 convierte una contraseña (corta, previsible) en una clave larga, y es LENTO a propósito:
//    cada intento de adivinar la contraseña cuesta 600.000 cálculos.
//  · La sal (16 bytes al azar) hace que la misma contraseña dé claves distintas en cada copia.
//  · AES-GCM cifra Y firma: si la contraseña es incorrecta o alguien toca el archivo, descifrar FALLA
//    (no devuelve basura). Por eso no hace falta guardar la contraseña ni un "hash" para comprobarla.
//  · El IV (12 bytes al azar) debe ser distinto en cada cifrado con la misma clave.
//  · La cabecera (versión y vueltas) va como "datos autenticados": si alguien la cambia, falla.
//  · La contraseña NO se guarda en ningún sitio. Si se olvida, la copia no se puede abrir.
const Cripto = (() => {
  const wc = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto : require('node:crypto').webcrypto;
  const ITER = 600000, ITER_MIN = 100000, ITER_MAX = 3000000;   // tope: un archivo hostil no puede colgar el móvil
  const MIN_CLAVE = 8;
  const enc = new TextEncoder(), dec = new TextDecoder();

  const aB64 = bytes => {                      // por trozos para no desbordar la pila con archivos grandes
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const deB64 = t => { const s = atob(t); const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
  const aleatorio = n => wc.getRandomValues(new Uint8Array(n));
  const error = (codigo, texto) => Object.assign(new Error(texto), { codigo });

  // NFKC: el teclado del iPhone y otros pueden escribir la misma "é" de dos formas distintas;
  // así ambas dan la misma clave.
  const normaliza = p => String(p).normalize('NFKC');
  const aad = iter => enc.encode(`emilia-copia|2|PBKDF2-SHA256|${iter}|AES-256-GCM`);

  async function derivar(pass, sal, iter) {
    const base = await wc.subtle.importKey('raw', enc.encode(normaliza(pass)), 'PBKDF2', false, ['deriveKey']);
    return wc.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: iter, hash: 'SHA-256' }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // '' si la contraseña vale; si no, el motivo
  const validarClave = p => (typeof p !== 'string' || p.length < MIN_CLAVE ? `La contraseña debe tener al menos ${MIN_CLAVE} caracteres.` : '');

  // ¿Parece un archivo cifrado de Emilia? (solo mira la forma, no descifra)
  const esSobre = o => !!o && typeof o === 'object' && o.formato === 'emilia-copia' && o.cifrado === true;

  // 'copia' = el objeto normal de la copia (con dias y ajustes). Devuelve el "sobre" cifrado listo para guardar.
  async function cifrar(copia, pass, opc = {}) {
    const iter = opc.iter || ITER, sal = aleatorio(16), iv = aleatorio(12);
    const clave = await derivar(pass, sal, iter);
    const ct = await wc.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(iter) }, clave, enc.encode(JSON.stringify(copia)));
    return {
      formato: 'emilia-copia', version: 2, cifrado: true, creada: copia.creada, app: copia.app,
      kdf: { alg: 'PBKDF2-SHA256', iter, sal: aB64(sal) },
      cifra: { alg: 'AES-256-GCM', iv: aB64(iv) },
      datos: aB64(new Uint8Array(ct))
    };
  }

  // Devuelve la copia original. Si falla lanza un Error con .codigo:
  //   'formato' -> el archivo no tiene la forma esperada   ·   'clave' -> contraseña incorrecta o archivo alterado
  async function descifrar(sobre, pass) {
    let sal, iv, datos;
    try {
      if (!esSobre(sobre) || sobre.version !== 2) throw 0;
      const k = sobre.kdf, c = sobre.cifra;
      if (!k || k.alg !== 'PBKDF2-SHA256' || !Number.isInteger(k.iter) || k.iter < ITER_MIN || k.iter > ITER_MAX) throw 0;
      if (!c || c.alg !== 'AES-256-GCM' || typeof sobre.datos !== 'string') throw 0;
      sal = deB64(k.sal); iv = deB64(c.iv); datos = deB64(sobre.datos);
      if (sal.length !== 16 || iv.length !== 12 || datos.length < 17) throw 0;
    } catch (e) { throw error('formato', 'El archivo cifrado no tiene un formato válido.'); }
    let plano;
    try {
      const clave = await derivar(pass, sal, sobre.kdf.iter);
      plano = await wc.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad(sobre.kdf.iter) }, clave, datos);
    } catch (e) { throw error('clave', 'Contraseña incorrecta o archivo dañado.'); }
    try { return JSON.parse(dec.decode(plano)); } catch (e) { throw error('formato', 'El contenido descifrado no es válido.'); }
  }

  return { cifrar, descifrar, esSobre, validarClave, ITER, MIN_CLAVE };
})();
if (typeof module !== 'undefined') module.exports = Cripto;
