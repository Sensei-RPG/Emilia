// personalizar.js: página "Personalizar registro" dentro de Ajustes.
// Aquí eliges QUÉ categorías y opciones ves al anotar un día, en qué ORDEN, y puedes AÑADIR opciones propias.
//
// Todo se guarda en UN ajuste llamado "personal" (el modelo y su limpieza están en campos.js):
//   { ordenCats, catsOcultas, opcOrden: {cat: [...]}, opcOcultas: {cat: [...]}, opcPropias: {cat: [...]} }
// Ocultar no borra nada: si un día ya tenía anotada una opción oculta, la sigue viendo (registro.js).
// Dos niveles, usando el router de ajustes.js:
//   personalizar            -> lista de categorías (ojo = mostrar/ocultar, flechas = orden, tocar el nombre = entrar)
//   personalizar + arg=id   -> opciones de esa categoría (ojo, flechas, borrar las propias, añadir una nueva)
(() => {
  const { $, esc } = E;
  const raiz = $('v-ajustes');
  const unidad = id => Campos.unidadPorId[id];

  const prefs = () => JSON.parse(JSON.stringify(E.ajustes.personal || {}));   // copia: se cambia la copia y luego se guarda
  // Guarda (pasando por la limpieza de campos.js) y devuelve el foco al botón que se tocó, para quien usa el teclado o lector
  async function guardar(p, enfocar) {
    await E.guardarAjuste('personal', Campos.sanearPrefs(p));
    // 'enfocar' es una lista de selectores por orden de preferencia (la flecha tocada puede quedar desactivada al llegar al extremo)
    (enfocar || []).some(s => { const b = raiz.querySelector(s); if (b) { b.focus(); return true; } return false; });
  }
  const mover = (lista, v, d) => {
    const i = lista.indexOf(v), j = i + d;
    if (i < 0 || j < 0 || j >= lista.length) return lista;
    const c = lista.slice(); [c[i], c[j]] = [c[j], c[i]]; return c;
  };
  const conmutar = (lista, v) => { const s = new Set(lista || []); if (s.has(v)) s.delete(v); else s.add(v); return [...s]; };
  const sel = (a, v) => `[${a}="${CSS.escape(v)}"]`;

  const boton = (icono, etiqueta, attrs, extra = '') =>
    `<button class="ic-btn" aria-label="${esc(etiqueta)}" ${attrs} ${extra}><svg aria-hidden="true"><use href="#i-${icono}"/></svg></button>`;

  // ---------- lista de categorías ----------
  function lista() {
    const p = E.ajustes.personal || {}, cats = Campos.unidadesEfectivas(p);
    const filas = cats.map(({ u, oculta }, i) => {
      const ops = Campos.tieneOpciones(u) ? Campos.opcionesEfectivas(u, p) : [];
      const nOc = ops.filter(o => o.oculta).length, nPr = ops.filter(o => o.propia).length;
      const notas = [];
      if (u.fija) notas.push('Siempre visible: la app la usa para calcular tu ciclo');
      if (u.solo === 'peri') notas.push('Solo con la perimenopausia activada');
      if (nOc) notas.push(`${nOc} ${nOc === 1 ? 'oculta' : 'ocultas'}`);
      if (nPr) notas.push(`${nPr} ${nPr === 1 ? 'propia' : 'propias'}`);
      const sub = notas.length ? `<small>${esc(notas.join(' · '))}</small>` : '';
      const entra = Campos.tieneOpciones(u);
      const nombre = entra
        ? `<button class="nombre" data-ir="personalizar" data-arg="${u.id}"><span>${esc(u.titulo)} ›</span>${sub}</button>`
        : `<div class="nombre fijo"><span>${esc(u.titulo)}</span>${sub}</div>`;
      return `<li class="${oculta ? 'oculta' : ''}">${nombre}
        ${boton(oculta ? 'ojo-no' : 'ojo', `Mostrar ${u.titulo}`, `data-pv="${u.id}" aria-pressed="${!oculta}"`, u.fija ? 'disabled' : '')}
        ${boton('arriba', `Subir ${u.titulo}`, `data-pm="${u.id}" data-d="-1"`, i === 0 ? 'disabled' : '')}
        ${boton('abajo', `Bajar ${u.titulo}`, `data-pm="${u.id}" data-d="1"`, i === cats.length - 1 ? 'disabled' : '')}</li>`;
    }).join('');
    return `<p class="peq">Elige qué ves al anotar un día y en qué orden. El <b>ojo</b> muestra u oculta; las <b>flechas</b> cambian el orden; toca el <b>nombre</b> para ajustar sus opciones o añadir las tuyas. Ocultar no borra nada: si un día ya tenía algo anotado, lo seguirás viendo.</p>
      <ul class="lista-pers">${filas}</ul>
      <button class="btn" data-acc="reset-todo" style="width:100%">Restablecer todo</button>`;
  }

  // ---------- opciones de una categoría ----------
  function categoria(id) {
    const u = unidad(id);
    if (!u || !Campos.tieneOpciones(u)) return '<p class="peq">Esta categoría no tiene opciones que ajustar.</p>';
    const p = E.ajustes.personal || {}, ops = Campos.opcionesEfectivas(u, p);
    const hayPropias = ops.some(o => o.propia);       // si las hay, las demás filas dejan un hueco para que los botones queden alineados
    const filas = ops.map((o, i) =>
      `<li class="${o.oculta ? 'oculta' : ''}"><div class="nombre fijo"><span>${o.icono ? Campos.icono(o.icono) + ' ' : ''}${esc(o.t)}</span>${o.propia ? '<small>Propia</small>' : ''}</div>
        ${boton(o.oculta ? 'ojo-no' : 'ojo', `Mostrar ${o.t}`, `data-ov="${esc(o.v)}" aria-pressed="${!o.oculta}"`)}
        ${boton('arriba', `Subir ${o.t}`, `data-om="${esc(o.v)}" data-d="-1"`, i === 0 ? 'disabled' : '')}
        ${boton('abajo', `Bajar ${o.t}`, `data-om="${esc(o.v)}" data-d="1"`, i === ops.length - 1 ? 'disabled' : '')}
        ${o.propia ? boton('x', `Borrar la opción ${o.t}`, `data-oe="${esc(o.v)}"`) : (hayPropias ? '<span class="ic-hueco" aria-hidden="true"></span>' : '')}</li>`).join('');
    const anadir = Campos.puedeAnadir(u)
      ? `<h2 class="sec">Añadir una opción propia</h2>
         <div class="fila-anadir"><input type="text" id="pz-nueva" maxlength="30" placeholder="Ej.: Dolor de ovarios" aria-label="Nombre de la opción nueva" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
           <button class="btn prim" data-oa="${u.id}">Añadir</button></div>
         <p class="err" id="pz-err" role="alert" hidden></p>
         <p class="peq">Las opciones propias son tuyas: aparecen al anotar un día y se guardan en tu copia de seguridad.</p>`
      : '';
    const aviso = u.tipo === 'medidas' ? '<p class="peq">Aquí solo puedes mostrar, ocultar y ordenar estas medidas.</p>' : '';
    return `${aviso}<ul class="lista-pers">${filas}</ul>${anadir}
      <button class="btn" data-acc="reset-cat" data-id="${u.id}" style="width:100%;margin-top:16px">Restablecer esta categoría</button>`;
  }

  // ---------- acciones ----------
  async function click(e, arg) {
    const t = e.target;
    let b;
    if ((b = t.closest('[data-pv]'))) {                    // ojo de una categoría
      const id = b.dataset.pv, p = prefs();
      p.catsOcultas = conmutar(p.catsOcultas, id);
      return guardar(p, [sel('data-pv', id)]);
    }
    if ((b = t.closest('[data-pm]'))) {                    // flechas de una categoría
      const id = b.dataset.pm, d = Number(b.dataset.d), p = prefs();
      p.ordenCats = mover(Campos.unidadesEfectivas(p).map(x => x.u.id), id, d);
      return guardar(p, [`[data-pm="${CSS.escape(id)}"][data-d="${d}"]:not(:disabled)`, `[data-pm="${CSS.escape(id)}"][data-d="${-d}"]`]);
    }
    if ((b = t.closest('[data-ov]'))) {                    // ojo de una opción
      const v = b.dataset.ov, id = arg, p = prefs();
      p.opcOcultas = p.opcOcultas || {};
      p.opcOcultas[id] = conmutar(p.opcOcultas[id], v);
      return guardar(p, [sel('data-ov', v)]);
    }
    if ((b = t.closest('[data-om]'))) {                    // flechas de una opción
      const v = b.dataset.om, d = Number(b.dataset.d), id = arg, p = prefs();
      p.opcOrden = p.opcOrden || {};
      p.opcOrden[id] = mover(Campos.opcionesEfectivas(unidad(id), p).map(o => o.v), v, d);
      return guardar(p, [`[data-om="${CSS.escape(v)}"][data-d="${d}"]:not(:disabled)`, `[data-om="${CSS.escape(v)}"][data-d="${-d}"]`]);
    }
    if ((b = t.closest('[data-oe]'))) {                    // borrar una opción propia
      const v = b.dataset.oe, id = arg, p = prefs();
      if (!confirm(`¿Borrar la opción «${v}»? Los días donde ya la anotaste la conservan.`)) return;
      ['opcPropias', 'opcOrden', 'opcOcultas'].forEach(k => { if (p[k] && p[k][id]) p[k][id] = p[k][id].filter(x => x !== v); });
      return guardar(p);
    }
    if ((b = t.closest('[data-oa]'))) return anadir(b.dataset.oa);
    if ((b = t.closest('[data-acc]'))) {
      if (b.dataset.acc === 'reset-todo') {
        if (!confirm('¿Restablecer el registro como venía de fábrica? Se vuelven a mostrar todas las categorías y opciones, en su orden original, y se quitan tus opciones propias. No se borra ningún dato de tus días.')) return;
        return guardar({});
      }
      if (b.dataset.acc === 'reset-cat') {
        const id = b.dataset.id;
        if (!confirm('¿Restablecer esta categoría? Se vuelven a mostrar todas sus opciones en su orden original y se quitan tus opciones propias.')) return;
        const p = prefs();
        ['opcPropias', 'opcOrden', 'opcOcultas'].forEach(k => { if (p[k]) delete p[k][id]; });
        return guardar(p);
      }
    }
  }

  async function anadir(id) {
    const u = unidad(id), campo = $('pz-nueva'), err = $('pz-err'), p = prefs();
    const texto = campo.value.trim();
    const problema = Campos.validarPropia(texto, u, p);
    err.textContent = problema; err.hidden = !problema;
    campo.setAttribute('aria-invalid', String(!!problema));
    if (problema) return;
    campo.blur();                                          // si el campo sigue con el foco, ajustes.js no repintaría la página
    p.opcPropias = p.opcPropias || {};
    p.opcPropias[id] = [...(p.opcPropias[id] || []), texto];
    await guardar(p);
    const nuevo = $('pz-nueva'); if (nuevo) nuevo.value = '';
  }

  // Enter en el campo de texto = pulsar "Añadir"
  async function tecla(e, arg) {
    if (e.key === 'Enter' && e.target.id === 'pz-nueva') { e.preventDefault(); await anadir(arg); }
  }

  function resumen() {
    const p = E.ajustes.personal || {};
    const cats = Campos.unidadesEfectivas(p);
    const nOc = cats.filter(c => c.oculta).length;
    let nPr = 0, nOpc = 0;
    cats.forEach(({ u }) => { if (Campos.tieneOpciones(u)) { const o = Campos.opcionesEfectivas(u, p); nPr += o.filter(x => x.propia).length; nOpc += o.filter(x => x.oculta).length; } });
    const partes = [];
    if (nOc) partes.push(`${nOc} ${nOc === 1 ? 'oculta' : 'ocultas'}`);
    if (nPr) partes.push(`${nPr} ${nPr === 1 ? 'propia' : 'propias'}`);
    if (!partes.length) return Object.keys(p).length ? 'Personalizado' : 'Por defecto';
    return partes.join(' · ');
  }

  E.paginas.personalizar = {
    titulo: arg => (arg && unidad(arg) ? unidad(arg).titulo : 'Personalizar registro'),
    resumen,
    html: arg => (arg ? categoria(arg) : lista()),
    click,
    tecla
  };
})();
