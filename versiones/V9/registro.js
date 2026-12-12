// registro.js: las dos hojas que suben desde abajo.
//   1) Registro de un día: se genera a partir de la lista Campos.CAMPOS (categorías desplegables).
//   2) "Anotar regla pasada": de tal día a tal día, con validación.
// Regla de oro de siempre: lo que se toca se cambia en una COPIA (ed.reg); solo "Guardar" escribe en la base de datos.
(() => {
  const { $, esc } = E;
  let ed = null;            // día abierto: { fecha, reg, errores: { id: texto } }
  let edicionRegla = null;  // regla que se está editando desde el Historial: { ini, fin } (null = regla nueva)

  const HOJAS = ['hoja', 'hoja-regla', 'hoja-varias'];
  const abierta = () => HOJAS.some(h => !$(h).hidden);
  function mostrar(idHoja) {
    $('fondo').hidden = false; $(idHoja).hidden = false;
    document.body.classList.add('con-hoja');
  }
  function cerrar() {
    $('fondo').hidden = true; HOJAS.forEach(h => { $(h).hidden = true; });
    document.body.classList.remove('con-hoja');
    ed = null; edicionRegla = null;
  }

  // ---------- Hoja 1: registro del día ----------
  const valorDe = (reg, c) => (c.tipo === 'uno' ? (reg[c.id] ? [reg[c.id]] : []) : (reg[c.id] || []));
  const cuenta = (reg, c) => {
    if (c.tipo === 'uno' || c.tipo === 'varios') return valorDe(reg, c).length;
    if (c.tipo === 'texto') return reg[c.id] ? 1 : 0;
    return reg[c.id] !== undefined ? 1 : 0;
  };

  // Categorías que se muestran según "Personalizar registro" (ajuste 'personal'), en el orden elegido.
  // Una categoría u opción OCULTA solo aparece si ese día ya tiene datos en ella (así nunca se esconde algo guardado).
  const cuentaU = (reg, u) => (u.tipo === 'medidas' ? u.campos.filter(c => cuenta(reg, c)).length : cuenta(reg, u.campo));
  function secciones(reg) {
    return Campos.unidadesEfectivas(E.ajustes.personal).filter(({ u, oculta }) => {
      if (u.solo === 'peri' && !E.ajustes.perimenopausia && !cuentaU(reg, u)) return false;   // categoría de perimenopausia solo con el modo activado
      return !oculta || cuentaU(reg, u) > 0;
    }).map(x => x.u);
  }
  function opcionesVisibles(u, reg) {
    const sel = valorDe(reg, u.campo);
    const lista = Campos.opcionesEfectivas(u, E.ajustes.personal).filter(o => !o.oculta || sel.includes(o.v));
    sel.forEach(v => { if (!lista.some(o => o.v === v)) lista.push({ v, t: v }); });   // valor guardado que ya no está en la lista (opción propia borrada): se ve para poder quitarlo
    return lista;
  }

  const chip = (c, o, sel) =>
    `<button type="button" class="chip" aria-pressed="${sel.includes(o.v)}" data-campo="${c.id}" data-valor="${esc(o.v)}">${o.icono ? Campos.icono(o.icono) : ''}${esc(o.v)}</button>`;

  // ---------- el dolor de 0 a 10: deslizador + carita ----------
  // Un <input type="range"> hace el trabajo difícil (arrastre, teclado, VoiceOver). La carita y el texto se calculan del valor.
  const NIVEL_DOLOR = v => (v === 0 ? 'Sin dolor' : v <= 3 ? 'Leve' : v <= 6 ? 'Moderado' : 'Intenso');
  function caraDolor(v) {
    // La boca es una curva: con 0 sonríe (el punto de control baja) y con 10 se tuerce hacia abajo (el punto de control sube).
    const cy = 38 - 1.2 * v, trazo = 'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"';
    const cejas = v >= 5 ? `<path d="M12 14l8 3M36 14l-8 3" ${trazo}/>` : '';
    const lagrima = v >= 9 ? '<path d="M35 25q3 4 0 6q-3-2 0-6z" fill="var(--fer)" stroke="none"/>' : '';
    return `<svg class="cara" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="color-mix(in srgb, var(--acc) ${v * 7}%, var(--hoja))" stroke="var(--acc)" stroke-width="2"/>
      <circle cx="17" cy="21" r="2.3" fill="currentColor"/><circle cx="31" cy="21" r="2.3" fill="currentColor"/>${cejas}
      <path d="M15 32Q24 ${cy.toFixed(1)} 33 32" ${trazo}/>${lagrima}</svg>`;
  }
  const dolorHtml = (c, v) => {
    const hay = v !== undefined;
    return `<div class="dolor" data-dolor="${c.id}">
      <div class="dolor-cab"><span class="cara-caja">${hay ? caraDolor(v) : '<svg class="cara" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--sw-off)" stroke-width="2" stroke-dasharray="4 4"/></svg>'}</span>
        <div class="dolor-num"><b>${hay ? v : '–'}</b><span>${hay ? NIVEL_DOLOR(v) : 'Sin anotar'}</span></div>
        <button type="button" class="dolor-quitar" data-quitar="${c.id}" ${hay ? '' : 'hidden'}>Quitar</button></div>
      <input type="range" class="dolor-rango${hay ? '' : ' sin-valor'}" min="${c.min}" max="${c.max}" step="1" value="${hay ? v : 0}" data-campo="${c.id}"
        aria-label="Dolor de ${c.min} a ${c.max}" aria-valuetext="${hay ? `${v} de ${c.max}, ${NIVEL_DOLOR(v).toLowerCase()}` : 'sin anotar'}">
      <div class="dolor-marcas" aria-hidden="true">${Array.from({ length: c.max - c.min + 1 }, (_, i) => `<span>${c.min + i}</span>`).join('')}</div>
      <p class="peq" style="margin:4px 0 0">Desliza para anotar. 0 = sin dolor · 10 = el peor dolor imaginable.</p></div>`;
  };
  function actualizarDolor(c) {
    const cont = $('campos').querySelector(`[data-dolor="${c.id}"]`);
    if (!cont) return;
    const v = ed.reg[c.id], hay = v !== undefined, rango = cont.querySelector('.dolor-rango');
    cont.querySelector('.cara-caja').innerHTML = hay ? caraDolor(v) : '<svg class="cara" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--sw-off)" stroke-width="2" stroke-dasharray="4 4"/></svg>';
    cont.querySelector('.dolor-num b').textContent = hay ? v : '–';
    cont.querySelector('.dolor-num span').textContent = hay ? NIVEL_DOLOR(v) : 'Sin anotar';
    cont.querySelector('.dolor-quitar').hidden = !hay;
    rango.classList.toggle('sin-valor', !hay);
    rango.value = hay ? v : 0;
    rango.setAttribute('aria-valuetext', hay ? `${v} de ${c.max}, ${NIVEL_DOLOR(v).toLowerCase()}` : 'sin anotar');
  }

  function pintarFormulario() {
    const reg = ed.reg, prefs = E.ajustes.personal;
    $('campos').innerHTML = secciones(reg).map(u => {
      const n = cuentaU(reg, u);
      const abre = n > 0 || Campos.estaAbierta(u, prefs);      // se abre sola si ese día ya tiene algo, o si así lo elegiste en Personalizar
      if (u.tipo === 'medidas') {
        const campos = Campos.opcionesEfectivas(u, prefs).filter(o => !o.oculta || reg[o.v] !== undefined).map(o => Campos.porId[o.v]);
        if (!campos.length) return '';
        const cuerpo = campos.map(c =>
          `<label class="campo">${esc(c.titulo)}<input type="text" inputmode="decimal" data-tipo="numero" data-campo="${c.id}" value="${reg[c.id] ?? ''}"><span class="err" data-err="${c.id}" hidden></span></label>`).join('');
        return `<details class="cat" data-cat="medidas"${abre ? ' open' : ''}><summary><span>${u.titulo}<span class="cuenta" ${n ? '' : 'hidden'}>${n}</span></span></summary><div class="cat-cuerpo">${cuerpo}</div></details>`;
      }
      const c = u.campo;
      let cuerpo;
      if (u.tipo === 'chips') {
        const sel = valorDe(reg, c);
        cuerpo = `<div class="chips">${opcionesVisibles(u, reg).map(o => chip(c, o, sel)).join('')}</div>`;
      } else if (u.tipo === 'escala') {
        cuerpo = dolorHtml(c, reg[c.id]);
      } else {
        cuerpo = `<label class="campo"><textarea rows="3" data-campo="${c.id}" aria-label="${esc(c.titulo)}">${esc(reg[c.id] || '')}</textarea></label>`;
      }
      return `<details class="cat" data-cat="${c.id}"${abre ? ' open' : ''}><summary><span>${esc(c.titulo)}<span class="cuenta" ${n ? '' : 'hidden'}>${n}</span></span></summary><div class="cat-cuerpo">${cuerpo}</div></details>`;
    }).join('');
  }

  // Actualiza el numerito de una categoría sin repintar todo (así no se cierran los desplegables)
  function actualizarCuenta(idCat) {
    const det = $('campos').querySelector(`details[data-cat="${idCat}"]`);
    if (!det) return;
    let n;
    if (idCat === 'medidas') n = Campos.CAMPOS.filter(c => c.tipo === 'numero' && cuenta(ed.reg, c)).length;
    else n = cuenta(ed.reg, Campos.porId[idCat]);
    const b = det.querySelector('.cuenta');
    b.textContent = n; b.hidden = !n;
  }

  async function abrir(fecha) {
    let reg;
    try { reg = await BD.leerDia(fecha); } catch (e) { E.avisar(E.FALLO); return; }
    const base = reg ? Campos.normalizarDia(reg).reg : { fecha };
    ed = { fecha, reg: base, errores: {} };
    $('hoja-titulo').textContent = E.diaLargo(fecha);
    $('err-hoja').hidden = true;
    pintarFormulario();
    $('campos').scrollTop = 0;
    mostrar('hoja');
  }

  // Tocar una opción cambia la copia (todavía NO se guarda)
  $('campos').addEventListener('click', ev => {
    const q = ev.target.closest('[data-quitar]');
    if (q && ed) { delete ed.reg[q.dataset.quitar]; actualizarDolor(Campos.porId[q.dataset.quitar]); actualizarCuenta(q.dataset.quitar); return; }
    const b = ev.target.closest('.chip');
    if (!b || !ed) return;
    const c = Campos.porId[b.dataset.campo], v = b.dataset.valor, reg = ed.reg;
    if (c.tipo === 'uno') {
      if (reg[c.id] === v) delete reg[c.id]; else reg[c.id] = v;
    } else {
      const l = reg[c.id] || [], i = l.indexOf(v);
      if (i >= 0) l.splice(i, 1); else l.push(v);
      if (l.length) reg[c.id] = l; else delete reg[c.id];
    }
    const sel = valorDe(reg, c);
    $('campos').querySelectorAll(`.chip[data-campo="${c.id}"]`).forEach(x => x.setAttribute('aria-pressed', String(sel.includes(x.dataset.valor))));
    actualizarCuenta(c.id);
  });

  // Números y notas: se validan mientras se escribe
  $('campos').addEventListener('input', ev => {
    const id = ev.target.dataset.campo;
    if (!id || !ed) return;
    const c = Campos.porId[id], reg = ed.reg, texto = ev.target.value.trim();
    if (c.tipo === 'escala') { reg[id] = Math.min(c.max, Math.max(c.min, Math.round(Number(ev.target.value)))); actualizarDolor(c); actualizarCuenta(id); return; }
    if (c.tipo === 'numero') {
      const aviso = $('campos').querySelector(`[data-err="${id}"]`);
      let msg = '';
      delete reg[id];
      if (texto) {
        const t = texto.replace(',', '.');
        if (!/^\d+(\.\d+)?$/.test(t)) msg = 'Escribe solo un número, por ejemplo 36,5';
        else {
          const n = parseFloat(t);
          if (n < c.min || n > c.max) msg = `Debe estar entre ${c.min} y ${c.max}`;
          else reg[id] = n;
        }
      }
      if (msg) ed.errores[id] = msg; else delete ed.errores[id];
      aviso.textContent = msg; aviso.hidden = !msg;
      ev.target.setAttribute('aria-invalid', String(!!msg));
      actualizarCuenta('medidas');
    } else {
      if (texto) reg[id] = ev.target.value; else delete reg[id];
      actualizarCuenta(id);
    }
  });

  // Tocar el deslizador sin moverlo (por ejemplo, justo en el 0) no dispara "input": se anota al levantar el dedo
  $('campos').addEventListener('pointerup', ev => {
    const r = ev.target.closest && ev.target.closest('.dolor-rango');
    if (!r || !ed) return;
    const c = Campos.porId[r.dataset.campo];
    if (ed.reg[c.id] === undefined) { ed.reg[c.id] = Math.round(Number(r.value)); actualizarDolor(c); actualizarCuenta(c.id); }
  });

  // GUARDAR: ahora sí se escribe en la base de datos. Un día vacío se borra para no acumular basura.
  $('guardar').addEventListener('click', async () => {
    if (!ed) return;
    if (Object.keys(ed.errores).length) {
      $('err-hoja').textContent = 'Corrige los números marcados en rojo antes de guardar.';
      $('err-hoja').hidden = false;
      const det = $('campos').querySelector('details[data-cat="medidas"]'); if (det) det.open = true;
      return;
    }
    const reg = ed.reg;
    const vacio = Object.keys(reg).every(k => k === 'fecha');
    try { if (vacio) await BD.borrarDia(reg.fecha); else await BD.guardarDia(reg); }
    catch (e) { cerrar(); E.avisar(E.FALLO); return; }
    cerrar();
    await E.refrescar();
  });

  $('borrar').addEventListener('click', async () => {
    if (!ed || !confirm('¿Borrar todo lo anotado este día?')) return;
    try { await BD.borrarDia(ed.fecha); } catch (e) { cerrar(); E.avisar(E.FALLO); return; }
    cerrar();
    await E.refrescar();
  });

  // ---------- Hoja 2: regla pasada, o editar una regla del Historial ----------
  //   abrirRegla()               -> regla nueva (de tal día a tal día)
  //   abrirRegla({ ini, fin })   -> editar o borrar una regla que ya existe
  const AYUDA_NUEVA = 'Elige el primer y el último día. Los días que ya tengan flujo anotado se respetan; los vacíos se rellenan con el flujo elegido.';
  const AYUDA_EDITAR = 'Cambia el primer o el último día. Los días que dejan de ser regla pierden solo la marca de regla: lo demás que anotaste se conserva.';
  function abrirRegla(periodo, sugerencia) {
    const h = E.hoy();
    edicionRegla = periodo || null;
    $('rp-inicio').max = h; $('rp-fin').max = h;
    $('rp-inicio').value = periodo ? periodo.ini : (sugerencia ? sugerencia.ini : ''); $('rp-fin').value = periodo ? periodo.fin : (sugerencia ? sugerencia.fin : '');
    $('rp-flujo').value = 'Medio';
    $('rp-titulo').textContent = periodo ? 'Editar regla' : 'Anotar una regla pasada';
    $('rp-ayuda').textContent = periodo ? AYUDA_EDITAR : AYUDA_NUEVA;
    $('rp-guardar').textContent = periodo ? 'Guardar cambios' : 'Guardar regla';
    $('rp-borrar').hidden = !periodo;
    $('rp-err').hidden = true;
    mostrar('hoja-regla');
  }

  // Devuelve el texto del error, o '' si todo está bien
  function validarRegla(ini, fin, hoy) {
    if (!Campos.fechaValida(ini)) return 'Elige el primer día de la regla.';
    if (!Campos.fechaValida(fin)) return 'Elige el último día de la regla.';
    if (ini > hoy || fin > hoy) return 'Las fechas no pueden ser futuras.';
    if (fin < ini) return 'El último día no puede ser anterior al primero.';
    if (E.dif(ini, fin) + 1 > 14) return 'Una regla de más de 14 días no es habitual: revisa las fechas.';
    return '';
  }
  E.validarRegla = validarRegla;

  $('rp-guardar').addEventListener('click', async () => {
    const ini = $('rp-inicio').value, fin = $('rp-fin').value, flujo = $('rp-flujo').value;
    const msg = validarRegla(ini, fin, E.hoy());
    $('rp-err').textContent = msg; $('rp-err').hidden = !msg;
    if (msg) return;
    const viejo = edicionRegla;
    try {
      if (viejo) {                                          // editar: quita la marca a los días que salen y la pone a los nuevos
        const op = Reglas.edicion(E.dias, viejo, { ini, fin }, flujo);
        await BD.aplicar(op.guardar, op.borrar);
      } else {
        const lista = [];
        for (let f = ini; f <= fin; f = E.suma(f, 1)) {
          const previo = E.dias[f];
          if (previo && previo.regla) continue;             // lo que ya estaba anotado se respeta
          lista.push({ ...(previo || { fecha: f }), regla: flujo });
        }
        if (lista.length) await BD.guardarVarios(lista);
      }
    } catch (e) { cerrar(); E.avisar(E.FALLO); return; }
    cerrar();
    await E.refrescar();
  });

  $('rp-borrar').addEventListener('click', async () => {
    const viejo = edicionRegla;
    if (!viejo) return;
    const r = Reglas.rachaDe(E.dias, viejo.ini, viejo.fin);
    if (!confirm(`¿Borrar la regla del ${E.corta(r.ini)} al ${E.corta(r.fin)}? Se quita la marca de regla de esos días; ánimo, síntomas, notas… se conservan.`)) return;
    try {
      const op = Reglas.edicion(E.dias, viejo, null, 'Medio');
      await BD.aplicar(op.guardar, op.borrar);
    } catch (e) { cerrar(); E.avisar(E.FALLO); return; }
    cerrar();
    await E.refrescar();
  });

  $('cerrar').onclick = cerrar;
  $('cerrar-regla').onclick = cerrar;
  $('rp-cancelar').onclick = cerrar;
  $('fondo').onclick = cerrar;
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && abierta()) cerrar(); });

  E.registro = { abrir, abrirRegla, mostrar, cerrar, abierta };
})();
