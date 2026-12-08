// registro.js: las dos hojas que suben desde abajo.
//   1) Registro de un día: se genera a partir de la lista Campos.CAMPOS (categorías desplegables).
//   2) "Anotar regla pasada": de tal día a tal día, con validación.
// Regla de oro de siempre: lo que se toca se cambia en una COPIA (ed.reg); solo "Guardar" escribe en la base de datos.
(() => {
  const { $, esc } = E;
  let ed = null;            // día abierto: { fecha, reg, errores: { id: texto } }

  const abierta = () => !$('hoja').hidden || !$('hoja-regla').hidden;
  function mostrar(idHoja) {
    $('fondo').hidden = false; $(idHoja).hidden = false;
    document.body.classList.add('con-hoja');
  }
  function cerrar() {
    $('fondo').hidden = true; $('hoja').hidden = true; $('hoja-regla').hidden = true;
    document.body.classList.remove('con-hoja');
    ed = null;
  }

  // ---------- Hoja 1: registro del día ----------
  const valorDe = (reg, c) => (c.tipo === 'uno' ? (reg[c.id] ? [reg[c.id]] : []) : (reg[c.id] || []));
  const cuenta = (reg, c) => {
    if (c.tipo === 'uno' || c.tipo === 'varios') return valorDe(reg, c).length;
    if (c.tipo === 'texto') return reg[c.id] ? 1 : 0;
    return reg[c.id] !== undefined ? 1 : 0;
  };

  // Lista de secciones a mostrar. Los campos numéricos seguidos se agrupan en "Medidas y hábitos".
  function secciones(reg) {
    const out = [];
    Campos.CAMPOS.forEach(c => {
      if (c.solo === 'peri' && !E.ajustes.perimenopausia && !cuenta(reg, c)) return;   // categoría oculta salvo modo perimenopausia
      if (c.tipo === 'numero') {
        const ult = out[out.length - 1];
        if (ult && ult.grupo) ult.campos.push(c); else out.push({ grupo: true, titulo: 'Medidas y hábitos', campos: [c] });
      } else out.push(c);
    });
    return out;
  }

  const chip = (c, o, sel) =>
    `<button type="button" class="chip" aria-pressed="${sel.includes(o.v)}" data-campo="${c.id}" data-valor="${esc(o.v)}">${o.icono ? Campos.icono(o.icono) : ''}${esc(o.v)}</button>`;

  function pintarFormulario() {
    const reg = ed.reg;
    $('campos').innerHTML = secciones(reg).map(s => {
      if (s.grupo) {
        const n = s.campos.filter(c => cuenta(reg, c)).length;
        const cuerpo = s.campos.map(c =>
          `<label class="campo">${esc(c.titulo)}<input type="text" inputmode="decimal" data-tipo="numero" data-campo="${c.id}" value="${reg[c.id] ?? ''}"><span class="err" data-err="${c.id}" hidden></span></label>`).join('');
        return `<details class="cat" data-cat="medidas"${n ? ' open' : ''}><summary><span>${s.titulo}<span class="cuenta" ${n ? '' : 'hidden'}>${n}</span></span></summary><div class="cat-cuerpo">${cuerpo}</div></details>`;
      }
      const n = cuenta(reg, s);
      let cuerpo;
      if (s.tipo === 'uno' || s.tipo === 'varios') {
        const sel = valorDe(reg, s);
        cuerpo = `<div class="chips">${s.opciones.map(o => chip(s, o, sel)).join('')}</div>`;
      } else {
        cuerpo = `<label class="campo"><textarea rows="3" data-campo="${s.id}" aria-label="${esc(s.titulo)}">${esc(reg[s.id] || '')}</textarea></label>`;
      }
      return `<details class="cat" data-cat="${s.id}"${n || s.abierto ? ' open' : ''}><summary><span>${esc(s.titulo)}<span class="cuenta" ${n ? '' : 'hidden'}>${n}</span></span></summary><div class="cat-cuerpo">${cuerpo}</div></details>`;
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

  // ---------- Hoja 2: regla pasada ----------
  function abrirRegla() {
    const h = E.hoy();
    $('rp-inicio').max = h; $('rp-fin').max = h;
    $('rp-inicio').value = ''; $('rp-fin').value = '';
    $('rp-flujo').value = 'Medio';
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
    const lista = [];
    for (let f = ini; f <= fin; f = E.suma(f, 1)) {
      const previo = E.dias[f];
      if (previo && previo.regla) continue;               // lo que ya estaba anotado se respeta
      lista.push({ ...(previo || { fecha: f }), regla: flujo });
    }
    try { if (lista.length) await BD.guardarVarios(lista); } catch (e) { cerrar(); E.avisar(E.FALLO); return; }
    cerrar();
    await E.refrescar();
  });

  $('cerrar').onclick = cerrar;
  $('cerrar-regla').onclick = cerrar;
  $('rp-cancelar').onclick = cerrar;
  $('fondo').onclick = cerrar;
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && abierta()) cerrar(); });

  E.registro = { abrir, abrirRegla, cerrar, abierta };
})();
