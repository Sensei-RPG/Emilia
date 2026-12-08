// ajustes.js: pestaña "Ajustes". Valores manuales, modos (embarazo, perimenopausia), copia de seguridad y borrado.
// Cada cambio se valida, se guarda con E.guardarAjuste (base de datos) y se repinta todo.
(() => {
  const { $, esc, nDias } = E;
  const raiz = $('v-ajustes');
  const VERSION = 'Emilia 6';
  let mensaje = { texto: '', error: false };      // resultado de la última acción (se mantiene aunque se repinte)
  const msg = (texto, error = false) => { mensaje = { texto, error }; const el = $('aj-msg'); if (el) { el.textContent = texto; el.className = error ? 'err' : 'peq'; } };

  // ---------- reglas de validación de los números manuales ----------
  const LIMITES = {
    cicloManual: () => [18, E.ajustes.perimenopausia ? 120 : 60, 'La duración del ciclo'],
    reglaManual: () => [1, 10, 'La duración de la regla'],
    lutea: () => [8, 18, 'La fase lútea']
  };

  const interruptor = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><button class="sw-btn" role="switch" aria-checked="${!!valor}" aria-label="${esc(titulo)}" data-sw="${clave}"></button></div>`;
  const numero = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><input type="text" inputmode="numeric" id="aj-${clave}" data-num="${clave}" placeholder="Auto" value="${valor ?? ''}" aria-label="${esc(titulo)}"></div>`;

  function seccionEmbarazo() {
    const a = E.ajustes;
    if (!a.embVisible && !a.embarazo) return '';
    if (a.embarazo) {
      const m = E.emb;
      return `<div class="tarjeta"><h3>Modo embarazo activado</h3>
        <p>Última regla: <b>${E.diaLargo(a.embarazo.fur)}</b>${m && m.valido ? ` · semana ${m.semanas} + ${m.diasExtra}` : ''}.</p>
        <p class="peq">Mientras esté activo no se predicen reglas ni días fértiles. No sustituye al seguimiento médico.</p>
        <button class="btn peligro" data-acc="fin-emb" style="width:100%">Terminar modo embarazo</button></div>`;
    }
    return `<div class="tarjeta"><h3>Modo embarazo</h3>
      <p class="peq">Calcula la semana y la fecha probable de parto a partir de la fecha de tu última regla (regla de Naegele).</p>
      <label class="campo">Primer día de tu última regla
        <input type="date" id="aj-fur" max="${E.hoy()}" min="${E.suma(E.hoy(), -300)}"></label>
      <p class="err" id="aj-fur-err" hidden></p>
      <button class="btn prim" data-acc="ini-emb" style="width:100%">Activar modo embarazo</button></div>`;
  }

  function pintar() {
    if (raiz.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;   // no molestar mientras se escribe
    const a = E.ajustes;
    const ult = a.ultimaCopia ? `Última copia: ${E.corta(a.ultimaCopia.slice(0, 10))} (hace ${nDias(Math.max(0, E.dif(a.ultimaCopia.slice(0, 10), E.hoy())))}).` : 'Todavía no has hecho ninguna copia.';
    raiz.innerHTML = `
      <h1>Ajustes</h1>
      <h2 class="sec">Ciclo</h2>
      ${numero('cicloManual', 'Duración del ciclo (días)', 'Vacío = automática, calculada con tus datos.', a.cicloManual)}
      ${numero('reglaManual', 'Duración de la regla (días)', 'Vacío = automática.', a.reglaManual)}
      ${numero('lutea', 'Fase lútea (días)', 'Días entre la ovulación y la regla. Lo habitual es 14.', a.lutea)}
      ${interruptor('fertil', 'Mostrar ventana fértil', 'Si lo desactivas, se ocultan la ovulación, los días fértiles y la probabilidad.', a.fertil)}
      <p class="err" id="aj-err" role="alert" hidden></p>

      <h2 class="sec">Modos</h2>
      ${interruptor('perimenopausia', 'Perimenopausia', 'Admite ciclos más largos e irregulares y añade síntomas propios al registro.', a.perimenopausia)}
      ${seccionEmbarazo()}
      <h2 class="sec">Opciones visibles</h2>
      ${interruptor('embVisible', 'Mostrar el modo embarazo', 'Si ya está activado, seguirá visible hasta que lo termines.', a.embVisible)}
      ${interruptor('periVisible', 'Mostrar la perimenopausia', 'Si ya está activada, seguirá visible hasta que la desactives.', a.periVisible)}

      <h2 class="sec">Copia de seguridad</h2>
      <div class="banner" style="display:block"><b>La copia no está cifrada.</b> Quien tenga el archivo podrá leer todos tus datos. Guárdalo solo en sitios que controles (Archivos de tu iPhone). El cifrado llegará en una versión próxima.</div>
      <p class="peq">${ult}</p>
      <div class="btns">
        <button class="btn prim" data-acc="exportar">Exportar copia</button>
        <button class="btn" data-acc="importar">Importar copia</button>
      </div>
      <input type="file" id="aj-archivo" accept="application/json,.json" hidden>
      <p id="aj-msg" role="status" class="${mensaje.error ? 'err' : 'peq'}">${esc(mensaje.texto)}</p>

      <h2 class="sec">Datos</h2>
      <button class="btn peligro" data-acc="borrar" style="width:100%">Borrar todos mis datos</button>

      <p class="note">${VERSION}. Los datos se guardan solo en este iPhone.<br><span id="pers"></span></p>`;
    if (navigator.storage && navigator.storage.persisted)
      navigator.storage.persisted().then(p => { const el = $('pers'); if (el) el.textContent = p ? 'Almacenamiento protegido contra borrado automático.' : 'Almacenamiento estándar del navegador.'; }).catch(() => {});
  }

  // ---------- números manuales ----------
  raiz.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'aj-archivo') { await importar(t); return; }
    if (!t.dataset.num) return;
    const clave = t.dataset.num, [min, max, nombre] = LIMITES[clave](), texto = t.value.trim();
    const err = $('aj-err');
    let valor = null, problema = '';
    if (texto === '') { if (clave === 'lutea') valor = 14; }     // la fase lútea vacía vuelve a 14
    else if (!/^\d+$/.test(texto)) problema = `${nombre} debe ser un número entero.`;
    else { valor = parseInt(texto, 10); if (valor < min || valor > max) problema = `${nombre} debe estar entre ${min} y ${max}.`; }
    err.textContent = problema; err.hidden = !problema;
    if (problema) { t.setAttribute('aria-invalid', 'true'); return; }
    t.removeAttribute('aria-invalid');
    t.blur();
    await E.guardarAjuste(clave, valor);
  });

  // ---------- clics ----------
  raiz.addEventListener('click', async e => {
    const sw = e.target.closest('[data-sw]');
    if (sw) { await E.guardarAjuste(sw.dataset.sw, !E.ajustes[sw.dataset.sw]); return; }
    const b = e.target.closest('[data-acc]');
    if (!b) return;
    const acc = b.dataset.acc;
    if (acc === 'ini-emb') await iniciarEmbarazo();
    else if (acc === 'fin-emb') await terminarEmbarazo();
    else if (acc === 'exportar') await exportar();
    else if (acc === 'importar') $('aj-archivo').click();
    else if (acc === 'borrar') await borrarTodo();
  });

  // ---------- embarazo ----------
  async function iniciarEmbarazo() {
    const fur = $('aj-fur').value, err = $('aj-fur-err');
    const m = Campos.fechaValida(fur) ? Prediccion.embarazo(fur, E.hoy()) : null;
    const problema = !fur ? 'Elige la fecha de tu última regla.' : !m ? 'La fecha no es válida.' : !m.valido ? 'La fecha debe ser de hace menos de 300 días y no futura.' : '';
    err.textContent = problema; err.hidden = !problema;
    if (problema) return;
    await E.guardarAjuste('embarazo', { fur });
    E.irA('hoy');
  }
  async function terminarEmbarazo() {
    const a = E.ajustes;
    if (!a.embarazo || !confirm('¿Terminar el modo embarazo? Las predicciones del ciclo volverán a usarse.')) return;
    await E.guardarAjuste('embarazos', [...(a.embarazos || []), { fur: a.embarazo.fur, fin: E.hoy() }]);
    await E.guardarAjuste('embarazo', null);
  }

  // ---------- copia de seguridad ----------
  async function exportar() {
    let dias, aj;
    try { dias = await BD.listarTodos(); aj = await BD.todosAjustes(); } catch (e) { msg('No se pudo leer la base de datos.', true); return; }
    delete aj.ultimaCopia;                                          // dato de este iPhone, no forma parte de la copia
    const copia = { formato: 'emilia-copia', version: 1, creada: new Date().toISOString(), app: VERSION, cifrado: false, dias, ajustes: aj };
    const nombre = `Emilia-copia-${E.hoy()}.json`;
    const blob = new Blob([JSON.stringify(copia)], { type: 'application/json' });
    const archivo = new File([blob], nombre, { type: 'application/json' });
    let hecho = false;
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: 'Copia de Emilia' }); hecho = true; }
      catch (e) { if (e && e.name === 'AbortError') { msg('Copia cancelada.'); return; } }   // otro error: se prueba la descarga
    }
    if (!hecho) {                                                    // descarga directa (también es el camino en ordenadores)
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    await E.guardarAjuste('ultimaCopia', E.hoy());
    msg(`Copia creada con ${dias.length} ${dias.length === 1 ? 'día' : 'días'}. Guárdala en Archivos.`);
  }

  // Devuelve los ajustes de una copia, dejando solo claves conocidas y valores del tipo correcto
  function sanearAjustes(x) {
    const o = {}, a = x && typeof x === 'object' ? x : {};
    ['fertil', 'embVisible', 'periVisible', 'perimenopausia'].forEach(k => { if (typeof a[k] === 'boolean') o[k] = a[k]; });
    const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
    if (a.cicloManual === null || entero(a.cicloManual, 18, 120)) o.cicloManual = a.cicloManual ?? null;
    if (a.reglaManual === null || entero(a.reglaManual, 1, 10)) o.reglaManual = a.reglaManual ?? null;
    if (entero(a.lutea, 8, 18)) o.lutea = a.lutea;
    if (a.embarazo && Campos.fechaValida(a.embarazo.fur)) o.embarazo = { fur: a.embarazo.fur };
    if (Array.isArray(a.embarazos))
      o.embarazos = a.embarazos.filter(p => p && Campos.fechaValida(p.fur) && Campos.fechaValida(p.fin)).slice(0, 50).map(p => ({ fur: p.fur, fin: p.fin }));
    return o;
  }

  async function importar(input) {
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { msg('El archivo es demasiado grande para ser una copia de Emilia.', true); return; }
    let obj;
    try { obj = JSON.parse(await f.text()); } catch (e) { msg('El archivo no se puede leer: no es una copia de Emilia.', true); return; }
    if (!obj || obj.formato !== 'emilia-copia') { msg('El archivo no es una copia de Emilia.', true); return; }
    if (obj.cifrado) { msg('Esta copia está cifrada y esta versión todavía no sabe abrirla.', true); return; }
    if (obj.version !== 1 || !Array.isArray(obj.dias) || obj.dias.length > 100000) { msg('La copia tiene un formato que esta versión no reconoce.', true); return; }
    const porFecha = new Map();
    obj.dias.forEach(d => { const s = Campos.sanearDia(d); if (s) porFecha.set(s.fecha, s); });
    const dias = [...porFecha.values()], descartados = obj.dias.length - dias.length;
    const ajustes = sanearAjustes(obj.ajustes);
    const creada = typeof obj.creada === 'string' ? obj.creada.slice(0, 10) : 'fecha desconocida';
    if (!confirm(`Se van a REEMPLAZAR todos los datos actuales por los de la copia (${dias.length} días, creada el ${creada}). ¿Continuar?`)) { msg('Importación cancelada.'); return; }
    ajustes.ultimaCopia = E.hoy();
    try { await BD.reemplazarTodo(dias, ajustes); } catch (e) { msg('No se pudo guardar la copia. Tus datos actuales no han cambiado.', true); return; }
    await E.refrescar();
    msg(`Copia restaurada: ${dias.length} días${descartados ? ` (${descartados} entradas no válidas se han ignorado)` : ''}.`);
  }

  // ---------- borrar todo ----------
  async function borrarTodo() {
    if (!confirm('¿Borrar TODOS tus datos de este iPhone? No se puede deshacer.')) return;
    if (!confirm('Última comprobación: se borrarán todos los días anotados y los ajustes. ¿Seguro?')) return;
    try { await BD.borrarTodo(); } catch (e) { msg('No se pudo borrar.', true); return; }
    mensaje = { texto: '', error: false };
    await E.refrescar();
    E.irA('hoy');
  }

  E.vistas.ajustes = { pintar };
})();
