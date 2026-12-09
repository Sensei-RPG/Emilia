// db.js: la "capa de datos". Es lo único que habla con IndexedDB (la base de datos del móvil).
// El resto de la app solo usa BD.guardarDia, BD.leerDia, etc. y no sabe cómo funciona por dentro.
//
// Dos "tablas" (almacenes de objetos):
//   dias     un registro por día, con la fecha "AAAA-MM-DD" como clave
//   ajustes  pares clave/valor: preferencias, modo embarazo, fecha de la última copia...
const BD = (() => {
  const NOMBRE = 'emilia';
  const VERSION = 2;          // la v1 solo tenía "dias"; la v2 añade "ajustes"
  const DIAS = 'dias';
  const AJUSTES = 'ajustes';
  let abierta = null;

  // Abre la base de datos (la crea la primera vez). Se abre una sola vez y se reutiliza.
  function abrir() {
    if (abierta) return abierta;
    abierta = new Promise((ok, fallo) => {
      const peticion = indexedDB.open(NOMBRE, VERSION);
      // MIGRACIÓN: se ejecuta solo cuando la base de datos se crea o sube de versión.
      // Si ya existía la v1, los datos de "dias" NO se tocan: solo se añade lo que falte.
      peticion.onupgradeneeded = () => {
        const bd = peticion.result;
        if (!bd.objectStoreNames.contains(DIAS)) bd.createObjectStore(DIAS, { keyPath: 'fecha' });
        if (!bd.objectStoreNames.contains(AJUSTES)) bd.createObjectStore(AJUSTES);   // clave fuera del objeto
      };
      peticion.onsuccess = () => {
        const bd = peticion.result;
        bd.onversionchange = () => { bd.close(); abierta = null; };
        // Pedimos al navegador que no borre estos datos si falta espacio (puede que no lo conceda)
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        ok(bd);
      };
      peticion.onerror = () => { abierta = null; fallo(peticion.error); };
    });
    return abierta;
  }

  // Ejecuta una operación dentro de una transacción: o se completa entera o no se aplica nada.
  // 'operacion' recibe los almacenes por nombre y devuelve una petición (o un objeto con .result).
  function transaccion(almacenes, modo, operacion) {
    return abrir().then(bd => new Promise((ok, fallo) => {
      const tx = bd.transaction(almacenes, modo);
      const st = {};
      almacenes.forEach(n => { st[n] = tx.objectStore(n); });
      let r;
      try { r = operacion(st); } catch (e) { try { tx.abort(); } catch (_) {} fallo(e); return; }
      tx.oncomplete = () => ok(r && typeof r === 'object' && 'result' in r ? r.result : r);
      tx.onerror = () => fallo(tx.error);
      tx.onabort = () => fallo(tx.error || new Error('operación cancelada'));
    }));
  }

  return {
    // ---- días ----
    guardarDia: dia => transaccion([DIAS], 'readwrite', s => s[DIAS].put(dia)),
    // Guarda varios días de golpe (todos o ninguno)
    guardarVarios: lista => transaccion([DIAS], 'readwrite', s => { lista.forEach(d => s[DIAS].put(d)); }),
    // Guarda unos días y borra otros en UNA transacción (editar o borrar una regla entera): todo o nada
    aplicar: (guardar, borrar) => transaccion([DIAS], 'readwrite', s => {
      guardar.forEach(d => s[DIAS].put(d));
      borrar.forEach(f => s[DIAS].delete(f));
    }),
    leerDia: fecha => transaccion([DIAS], 'readonly', s => s[DIAS].get(fecha)),
    borrarDia: fecha => transaccion([DIAS], 'readwrite', s => s[DIAS].delete(fecha)),
    listarRango: (desde, hasta) => transaccion([DIAS], 'readonly', s => s[DIAS].getAll(IDBKeyRange.bound(desde, hasta))),
    listarTodos: () => transaccion([DIAS], 'readonly', s => s[DIAS].getAll()),

    // ---- ajustes ----
    getAjuste: clave => transaccion([AJUSTES], 'readonly', s => s[AJUSTES].get(clave)),
    setAjuste: (clave, valor) => transaccion([AJUSTES], 'readwrite', s => s[AJUSTES].put(valor, clave)),
    // Devuelve todos los ajustes como un objeto { clave: valor }
    todosAjustes: () => transaccion([AJUSTES], 'readonly', s => {
      const claves = s[AJUSTES].getAllKeys(), valores = s[AJUSTES].getAll();
      return { get result() { const o = {}; claves.result.forEach((k, i) => { o[k] = valores.result[i]; }); return o; } };
    }),

    // ---- todo a la vez (copia de seguridad y borrado) ----
    borrarTodo: () => transaccion([DIAS, AJUSTES], 'readwrite', s => { s[DIAS].clear(); s[AJUSTES].clear(); }),
    // Sustituye TODO el contenido por el de una copia, en una sola transacción:
    // si algo falla a medias, no se aplica nada y se conservan los datos actuales.
    reemplazarTodo: (dias, ajustes) => transaccion([DIAS, AJUSTES], 'readwrite', s => {
      s[DIAS].clear(); s[AJUSTES].clear();
      dias.forEach(d => s[DIAS].put(d));
      Object.keys(ajustes).forEach(k => s[AJUSTES].put(ajustes[k], k));
    })
  };
})();
