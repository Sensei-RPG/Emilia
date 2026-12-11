// copia.js: página "Copia de seguridad" dentro de Ajustes.
//
//   EXPORTAR  datos (IndexedDB) ──▶ objeto "copia" ──┬─▶ cifrar con contraseña (cripto.js) ──▶ archivo .json cifrado
//                                                    └─▶ (si tú lo eliges) archivo .json SIN cifrar
//   IMPORTAR  archivo ──▶ ¿cifrado? pedir contraseña y descifrar ──▶ validar y LIMPIAR ──▶ confirmar ──▶ reemplazar todo
//
// Lo importante al restaurar: el archivo viene "de fuera", así que NUNCA se guarda tal cual. Cada día pasa por
// Campos.sanearDia y los ajustes por sanearAjustes (abajo): solo entran campos conocidos, con el tipo y rango correctos.
// Y el reemplazo es una sola transacción: o se aplica entero o no cambia nada.
(() => {
  const { $, esc } = E;
  const raiz = $('v-ajustes');
  const MAX_BYTES = 20 * 1024 * 1024, MAX_DIAS = 100000;

  // Estado de la página. Vive aquí (no en el HTML) para sobrevivir a los repintados.
  let mensaje = null;      // { zona: 'exp'|'imp', texto, tipo: 'ok'|'error' }
  let pendiente = null;    // archivo cifrado esperando contraseña: { sobre, modo: 'importar'|'comprobar', nombre }
  let listo = null;        // copia ya preparada que no pudo compartirse al primer intento: { texto, nombre, cifrada }
  let ocupado = false;     // mientras se cifra o descifra

  const msg = zona => (mensaje && mensaje.zona === zona
    ? `<p class="msg ${mensaje.tipo === 'error' ? 'error' : ''}" id="cp-msg-${zona}" role="${mensaje.tipo === 'error' ? 'alert' : 'status'}">${esc(mensaje.texto)}</p>` : '');
  const zonaHtml = z => `<div id="cp-zona-${z}">${msg(z)}</div>`;
  const repintar = () => { if (E.ajustesPagina() === 'copia') E.ajustesRepintar(); };
  // completo = true repinta toda la página; false solo cambia el mensaje (así no se borra lo que estás escribiendo)
  function decir(zona, texto, tipo = 'ok', completo = true) {
    mensaje = { zona, texto, tipo };
    if (completo) repintar();
    else { const z = $('cp-zona-' + zona); if (z) z.innerHTML = msg(zona); }
  }

  const fechaLarga = iso => {
    const d = new Date(iso);
    return isNaN(d) ? 'una fecha desconocida' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  // ---------- limpieza de los ajustes que vienen de un archivo ----------
  function sanearAjustes(a) {
    a = a && typeof a === 'object' && !Array.isArray(a) ? a : {};
    const out = {};
    ['fertil', 'embVisible', 'periVisible', 'perimenopausia'].forEach(k => { if (typeof a[k] === 'boolean') out[k] = a[k]; });
    const entero = (k, min, max, nulo) => {
      const v = a[k];
      if (Number.isInteger(v) && v >= min && v <= max) out[k] = v; else if (v === null && nulo) out[k] = null;
    };
    entero('cicloManual', 18, 120, true); entero('reglaManual', 1, 10, true); entero('lutea', 8, 18, false);
    if (out.cicloManual > 60 && !out.perimenopausia) delete out.cicloManual;      // más de 60 días solo se admite con perimenopausia
    const emb = a.embarazo;
    if (emb === null) out.embarazo = null; else if (emb && Campos.fechaValida(emb.fur)) out.embarazo = { fur: emb.fur };
    if (Array.isArray(a.embarazos)) {
      out.embarazos = a.embarazos.filter(x => x && Campos.fechaValida(x.fur) && Campos.fechaValida(x.fin) && x.fin >= x.fur).slice(0, 50).map(x => ({ fur: x.fur, fin: x.fin }));
    }
    if (['auto', 'claro', 'oscuro'].includes(a.tema)) out.tema = a.tema;
    if (a.personal !== undefined) out.personal = Campos.sanearPrefs(a.personal);
    // V8: reglas "sin anotar" que ya revisaste (fechas válidas, sin repetir, máximo 200) y ajustes de los recordatorios
    if (Array.isArray(a.huecosOk)) out.huecosOk = [...new Set(a.huecosOk.filter(f => Campos.fechaValida(f)))].sort().slice(-200);
    if (a.recordatorios && typeof a.recordatorios === 'object' && !Array.isArray(a.recordatorios)) {
      const r = a.recordatorios, hora = typeof r.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.hora) ? r.hora : '09:00';
      out.recordatorios = { regla: r.regla !== false, ovulacion: r.ovulacion !== false, hora, titulos: r.titulos === 'claro' ? 'claro' : 'neutro' };
    }
    return out;
  }

  // Valida una copia ya en claro. Devuelve { dias, ajustes, descartados, creada } o lanza Error con un mensaje para la usuaria.
  function validar(c) {
    if (!c || typeof c !== 'object' || c.formato !== 'emilia-copia') throw new Error('Este archivo no es una copia de seguridad de Emilia.');
    if (c.version !== 1) throw new Error('Esta copia es de una versión de Emilia que no reconozco.');
    if (!Array.isArray(c.dias)) throw new Error('La copia no contiene una lista de días válida.');
    if (c.dias.length > MAX_DIAS) throw new Error('La copia tiene demasiados días: no parece válida.');
    const porFecha = new Map();
    let descartados = 0;
    c.dias.forEach(r => { const d = Campos.sanearDia(r); if (d) porFecha.set(d.fecha, d); else descartados++; });   // si una fecha se repite, gana la última
    if (c.dias.length > 0 && porFecha.size === 0) throw new Error('La copia no contiene ningún día válido.');
    return { dias: [...porFecha.values()], ajustes: sanearAjustes(c.ajustes), descartados, creada: c.creada };
  }

  // ---------- exportar ----------
  async function crearCopia() {
    const dias = await BD.listarTodos(), ajustes = await BD.todosAjustes();
    delete ajustes.ultimaCopia;                      // la fecha de la última copia es de ESTE iPhone, no viaja en el archivo
    return { formato: 'emilia-copia', version: 1, cifrado: false, creada: new Date().toISOString(), app: 'Emilia 8', dias, ajustes };
  }
  function descargar(archivo) {
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // En el iPhone abre la hoja de compartir (Guardar en Archivos, AirDrop...). Si no existe, descarga el archivo.
  // Devuelve 'ok', 'cancelado' o 'gesto' (Safari exige que el compartir salga justo de un toque; si tardó, se pide otro).
  async function entregar(texto, nombre) {
    const archivo = new File([texto], nombre, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: nombre }); return 'ok'; }
      catch (e) { return e && e.name === 'AbortError' ? 'cancelado' : 'gesto'; }
    }
    descargar(archivo);
    return 'ok';
  }
  async function terminarExportacion(texto, nombre, cifrada) {
    const r = await entregar(texto, nombre);
    if (r === 'gesto') { listo = { texto, nombre, cifrada }; mensaje = null; repintar(); return; }
    listo = null;
    if (r === 'cancelado') { decir('exp', 'Exportación cancelada: no se ha guardado ninguna copia.', 'error'); return; }
    await E.guardarAjuste('ultimaCopia', E.hoy());
    decir('exp', cifrada
      ? 'Copia cifrada creada. Guarda el archivo en un sitio seguro (iCloud Drive, por ejemplo) y no pierdas la contraseña: sin ella no se puede abrir.'
      : 'Copia creada SIN cifrar. Cualquiera que tenga el archivo puede leerlo: guárdalo en un sitio privado.');
  }

  async function exportarCifrada(boton) {
    const p1 = $('cp-p1').value, p2 = $('cp-p2').value;
    const problema = Cripto.validarClave(p1) || (p1 !== p2 ? 'Las dos contraseñas no coinciden.' : '');
    if (problema) { decir('exp', problema, 'error', false); return; }
    if (ocupado) return;
    mensaje = null; { const z = $('cp-zona-exp'); if (z) z.innerHTML = ''; }
    ocupado = true; boton.disabled = true; boton.textContent = 'Cifrando…';
    try {
      const sobre = await Cripto.cifrar(await crearCopia(), p1);
      await terminarExportacion(JSON.stringify(sobre), `Emilia-copia-cifrada-${E.hoy()}.json`, true);
    } catch (e) { decir('exp', 'No se pudo crear la copia. Inténtalo de nuevo.', 'error'); }
    finally { ocupado = false; repintar(); }
  }
  async function exportarPlana() {
    if (!confirm('La copia SIN cifrar es un archivo de texto que cualquiera puede leer, con todo lo que has anotado (síntomas, notas, relaciones…). ¿Exportarla de todas formas?')) return;
    try { await terminarExportacion(JSON.stringify(await crearCopia(), null, 1), `Emilia-copia-${E.hoy()}.json`, false); }
    catch (e) { decir('exp', 'No se pudo crear la copia. Inténtalo de nuevo.', 'error'); }
  }

  // ---------- importar y comprobar ----------
  // El selector de archivos vive FUERA de la página (en <body>): si la página se repinta mientras el iPhone enseña el
  // selector, el archivo elegido seguiría llegando a este mismo elemento.
  const entrada = document.createElement('input');
  entrada.type = 'file'; entrada.accept = '.json,application/json,text/plain'; entrada.hidden = true;
  document.body.appendChild(entrada);
  let modoElegido = 'importar';
  entrada.addEventListener('change', async () => {
    const f = entrada.files && entrada.files[0];
    entrada.value = '';                               // así se puede elegir otra vez el mismo archivo
    if (f) await leerArchivo(f, modoElegido);
  });

  async function leerArchivo(f, modo) {
    pendiente = null;
    if (f.size > MAX_BYTES) { decir('imp', 'El archivo es demasiado grande para ser una copia de Emilia (máximo 20 MB).', 'error'); return; }
    let obj;
    try { obj = JSON.parse(await f.text()); } catch (e) { decir('imp', 'El archivo no es una copia de Emilia: no se puede leer como texto JSON.', 'error'); return; }
    if (!obj || typeof obj !== 'object' || obj.formato !== 'emilia-copia') { decir('imp', 'Este archivo no es una copia de seguridad de Emilia.', 'error'); return; }
    if (Cripto.esSobre(obj)) { pendiente = { sobre: obj, modo, nombre: f.name }; mensaje = null; repintar(); setTimeout(() => { const c = $('cp-clave'); if (c) c.focus(); }, 50); return; }
    await procesar(obj, modo, false);
  }

  async function descifrar(boton) {
    const campo = $('cp-clave'), clave = campo.value;
    if (!clave) { decir('imp', 'Escribe la contraseña de la copia.', 'error', false); return; }
    if (ocupado || !pendiente) return;
    const textoBoton = boton.textContent;
    campo.blur();                                    // baja el teclado; y así la página puede repintarse al terminar
    ocupado = true; boton.disabled = true; boton.textContent = 'Descifrando…';
    const { sobre, modo } = pendiente;
    let copia;
    try { copia = await Cripto.descifrar(sobre, clave); }
    catch (e) {
      ocupado = false;
      if (e.codigo === 'formato') { pendiente = null; decir('imp', 'El archivo cifrado no es válido.', 'error'); return; }
      boton.disabled = false; boton.textContent = textoBoton;            // se queda la contraseña escrita para corregirla
      decir('imp', 'Contraseña incorrecta o archivo dañado.', 'error', false);
      return;
    }
    ocupado = false;
    pendiente = null;
    await procesar(copia, modo, true);
  }

  async function procesar(copia, modo, eraCifrada) {
    let v;
    try { v = validar(copia); } catch (e) { decir('imp', e.message, 'error'); return; }
    const n = v.dias.length;
    const fechas = v.dias.map(d => d.fecha).sort();
    const rango = n ? ` (del ${E.corta(fechas[0])} de ${fechas[0].slice(0, 4)} al ${E.corta(fechas[n - 1])} de ${fechas[n - 1].slice(0, 4)})` : '';
    const ignorados = v.descartados ? ` Se ignoraron ${v.descartados} registros no válidos.` : '';
    if (modo === 'comprobar') {
      decir('imp', `${eraCifrada ? 'Contraseña correcta. ' : ''}La copia es válida: contiene ${E.nDias(n)}${rango} y se creó el ${fechaLarga(v.creada)}.${ignorados} No se ha cambiado nada.`);
      return;
    }
    const actuales = Object.keys(E.dias).length;
    if (!confirm(`Vas a REEMPLAZAR todos tus datos actuales (${E.nDias(actuales)}) por los de la copia (${E.nDias(n)}, creada el ${fechaLarga(v.creada)}). No se puede deshacer. ¿Continuar?`)) {
      decir('imp', 'Restauración cancelada: no se ha cambiado nada.', 'error');
      return;
    }
    try { await BD.reemplazarTodo(v.dias, { ...v.ajustes, ultimaCopia: E.hoy() }); }
    catch (e) { decir('imp', 'No se pudo restaurar la copia. Tus datos actuales no se han tocado.', 'error'); return; }
    mensaje = { zona: 'imp', texto: `Copia restaurada: ${E.nDias(n)}.${ignorados}`, tipo: 'ok' };
    await E.refrescar();
    repintar();                                      // fuerza el repintado: E.refrescar() no repinta si hay un campo con el foco
  }

  // ---------- la página ----------
  function html() {
    const ult = E.ajustes.ultimaCopia;
    const cuando = ult ? (() => { const d = E.dif(ult, E.hoy()); return `${E.corta(ult)} de ${ult.slice(0, 4)} (${d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`})`; })() : 'todavía ninguna';
    const aviso = pendiente
      ? `<div class="tarjeta"><h3>Archivo cifrado</h3>
          <p class="peq">${esc(pendiente.nombre)}: escribe la contraseña con la que lo cifraste.</p>
          <label class="campo">Contraseña<input type="password" id="cp-clave" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
          <div class="btns" style="margin:0"><button class="btn prim" data-acc="descifrar">${pendiente.modo === 'comprobar' ? 'Comprobar' : 'Descifrar y restaurar'}</button>
          <button class="btn" data-acc="cancelar">Cancelar</button></div></div>`
      : '';
    const guardarListo = listo
      ? `<div class="tarjeta"><h3>Copia lista</h3><p class="peq">${esc(listo.nombre)} está preparada. Pulsa para guardarla.</p>
          <button class="btn prim" data-acc="guardar-listo" style="width:100%">Guardar archivo</button></div>` : '';
    return `<p class="peq">Una copia es un archivo con todos tus datos. Guárdala <b>fuera</b> del iPhone (iCloud Drive o Archivos): si borras la app o cambias de móvil, es lo único que te permite recuperarlo todo.</p>
      <p class="peq" id="cp-ultima">Última copia: ${esc(cuando)}.</p>

      <h2 class="sec">Crear copia cifrada</h2>
      <p class="peq">Recomendada. El archivo se cifra con una contraseña que solo tú sabes; sin ella nadie puede leerlo. <b>Si la olvidas, la copia no se puede recuperar</b>: ni yo ni nadie podemos abrirla.</p>
      <label class="campo">Contraseña (mínimo ${Cripto.MIN_CLAVE} caracteres)<input type="password" id="cp-p1" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
      <label class="campo">Repite la contraseña<input type="password" id="cp-p2" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
      <button class="btn prim" data-acc="exportar-cif" style="width:100%">Exportar copia cifrada</button>
      ${guardarListo}
      ${zonaHtml('exp')}

      <h2 class="sec">Exportar sin cifrar</h2>
      <p class="peq">Un archivo de texto que se puede leer sin contraseña. Más cómodo, pero cualquiera con el archivo ve todo lo que anotaste.</p>
      <button class="btn" data-acc="exportar-plano" style="width:100%">Exportar sin cifrar</button>

      <h2 class="sec">Restaurar una copia</h2>
      <p class="peq">Sirve para copias cifradas y sin cifrar. <b>Restaurar reemplaza todos los datos actuales</b>; «Comprobar» solo mira si el archivo y la contraseña valen, sin tocar nada.</p>
      <div class="btns">
        <button class="btn" data-acc="importar">Restaurar copia</button>
        <button class="btn" data-acc="comprobar">Comprobar copia</button>
      </div>
      ${aviso}
      ${zonaHtml('imp')}`;
  }

  async function click(e) {
    const b = e.target.closest('[data-acc]');
    if (!b) return;
    const a = b.dataset.acc;
    if (a === 'exportar-cif') await exportarCifrada(b);
    else if (a === 'exportar-plano') await exportarPlana();
    else if (a === 'importar' || a === 'comprobar') { modoElegido = a; mensaje = null; entrada.click(); }
    else if (a === 'descifrar') await descifrar(b);
    else if (a === 'cancelar') { pendiente = null; mensaje = null; repintar(); }
    else if (a === 'guardar-listo' && listo) {
      const l = listo;
      const r = await entregar(l.texto, l.nombre);
      if (r === 'ok') { listo = null; await E.guardarAjuste('ultimaCopia', E.hoy()); decir('exp', 'Copia guardada.'); }
      else if (r === 'cancelado') decir('exp', 'Exportación cancelada: no se ha guardado ninguna copia.', 'error');
      else decir('exp', 'No se pudo abrir la hoja de compartir. Inténtalo de nuevo.', 'error');
    }
  }
  async function tecla(e) {
    if (e.key === 'Enter' && e.target.id === 'cp-clave') { e.preventDefault(); const b = raiz.querySelector('[data-acc=descifrar]'); if (b) await descifrar(b); }
  }

  E.paginas.copia = {
    titulo: 'Copia de seguridad',
    resumen: () => (E.ajustes.ultimaCopia ? `Última: ${E.corta(E.ajustes.ultimaCopia)}` : 'Sin copias'),
    abrir: () => { mensaje = null; pendiente = null; listo = null; ocupado = false; },
    html, click, tecla
  };
  E.copia = { sanearAjustes, validar };     // expuesto para las pruebas
})();
