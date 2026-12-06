// db.js: la "capa de datos". Es lo único que habla con IndexedDB (la base de datos del móvil).
// El resto de la app solo usa BD.guardarDia, BD.leerDia, etc. y no sabe cómo funciona por dentro.
const BD = (() => {
  const NOMBRE = 'emilia';   // nombre de la base de datos
  const VERSION = 1;         // si algún día cambia la estructura, se sube este número
  const ALMACEN = 'dias';    // "tabla" donde se guarda un registro por día
  let abierta = null;

  // Abre la base de datos (la crea la primera vez). Se abre una sola vez y se reutiliza.
  function abrir() {
    if (abierta) return abierta;
    abierta = new Promise((ok, fallo) => {
      const peticion = indexedDB.open(NOMBRE, VERSION);
      // Solo se ejecuta cuando la base de datos se crea o cambia de versión
      peticion.onupgradeneeded = () => {
        peticion.result.createObjectStore(ALMACEN, { keyPath: 'fecha' });  // la clave es el campo "fecha"
      };
      peticion.onsuccess = () => {
        // Pedimos al navegador que no borre estos datos si falta espacio (puede que no lo conceda)
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        ok(peticion.result);
      };
      peticion.onerror = () => fallo(peticion.error);
    });
    return abierta;
  }

  // Ejecuta una operación dentro de una transacción: o se completa entera o no se aplica.
  // 'operacion' recibe el almacén y devuelve la petición cuyo resultado queremos.
  function transaccion(modo, operacion) {
    return abrir().then(bd => new Promise((ok, fallo) => {
      const tx = bd.transaction(ALMACEN, modo);
      const peticion = operacion(tx.objectStore(ALMACEN));
      tx.oncomplete = () => ok(peticion.result);   // el resultado se entrega cuando la transacción termina
      tx.onerror = () => fallo(tx.error);
      tx.onabort = () => fallo(tx.error);
    }));
  }

  return {
    // Guarda un día. Si ya existía uno con esa fecha, lo sustituye.
    guardarDia: dia => transaccion('readwrite', a => a.put(dia)),
    // Devuelve el registro de un día ("2026-12-05") o undefined si no hay nada.
    leerDia: fecha => transaccion('readonly', a => a.get(fecha)),
    borrarDia: fecha => transaccion('readwrite', a => a.delete(fecha)),
    // Devuelve todos los días entre dos fechas, ambas incluidas (por ejemplo, un mes entero).
    listarRango: (desde, hasta) => transaccion('readonly', a => a.getAll(IDBKeyRange.bound(desde, hasta))),
    listarTodos: () => transaccion('readonly', a => a.getAll())
  };
})();
