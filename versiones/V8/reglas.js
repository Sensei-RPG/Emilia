// reglas.js: trabajar con reglas COMPLETAS (no día a día).
//   · parsear / diasAGuardar: "Añadir varias reglas" (escribes las fechas de inicio, una por línea)
//   · rachaDe / edicion:      editar o borrar una regla entera desde el Historial
// La parte de arriba son funciones puras (entran datos, salen datos): se prueban en Node sin navegador.
// La parte de abajo conecta esas funciones con la hoja "Añadir varias reglas".
const Reglas = (() => {
  const P = typeof Prediccion !== 'undefined' ? Prediccion : require('./prediccion.js');
  const C = typeof Campos !== 'undefined' ? Campos : require('./campos.js');
  const U = P.util;
  const MAX_FILAS = 200, DUR_MAX = 14, ANIO_MIN = 1990;
  const pad = n => String(n).padStart(2, '0');

  // Acepta 15/03/2026, 15-3-26, 15.03.2026 y 2026-03-15. Devuelve 'AAAA-MM-DD' o null.
  function leerFecha(t) {
    let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(t), a, mes, d;
    if (m) { a = +m[1]; mes = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/.exec(t))) { d = +m[1]; mes = +m[2]; a = m[3].length === 2 ? 2000 + +m[3] : +m[3]; }
    else return null;
    const f = `${a}-${pad(mes)}-${pad(d)}`;
    return C.fechaValida(f) && a >= ANIO_MIN ? f : null;
  }

  // Cada línea: "fecha" o "fecha duración". Devuelve una fila por línea con su resultado o su error.
  function parsear(texto, hoy, durDefecto) {
    const lineas = String(texto || '').split(/\r?\n/).map((t, i) => ({ n: i + 1, t: t.trim() })).filter(x => x.t);
    if (lineas.length > MAX_FILAS) return { filas: [], errores: 1, validas: 0, global: `Máximo ${MAX_FILAS} reglas de una vez.` };
    const filas = lineas.map(({ n, t }) => {
      const f = { linea: n, texto: t, ini: null, fin: null, dur: null, recortada: false, aviso: '', error: '' };
      const tok = t.split(/[\s,;]+/).filter(Boolean);
      if (tok.length > 2) { f.error = 'Demasiados datos: escribe la fecha y, si quieres, los días de duración.'; return f; }
      const ini = leerFecha(tok[0]);
      if (!ini) { f.error = 'Fecha no válida (por ejemplo 15/03/2026).'; return f; }
      let dur = durDefecto;
      if (tok[1] !== undefined) {
        if (!/^\d+$/.test(tok[1])) { f.error = 'La duración debe ser un número de días.'; return f; }
        dur = +tok[1];
      }
      if (!Number.isInteger(dur) || dur < 1 || dur > DUR_MAX) { f.error = `La duración debe estar entre 1 y ${DUR_MAX} días.`; return f; }
      if (ini > hoy) { f.error = 'La fecha es futura.'; return f; }
      f.ini = ini; f.dur = dur;
      let fin = U.aFecha(U.aNum(ini) + dur - 1);
      if (fin > hoy) { fin = hoy; f.recortada = true; f.dur = U.aNum(hoy) - U.aNum(ini) + 1; }   // una regla en curso llega hasta hoy
      f.fin = fin;
      return f;
    });
    // Reglas que se pisan entre sí (se miran ordenadas por fecha)
    const val = filas.filter(f => !f.error).sort((a, b) => (a.ini < b.ini ? -1 : a.ini > b.ini ? 1 : 0));
    for (let i = 1; i < val.length; i++) {
      if (val[i].ini <= val[i - 1].fin) val[i].error = `Se solapa con la regla de la línea ${val[i - 1].linea}.`;
      else if (U.aNum(val[i].ini) - U.aNum(val[i - 1].fin) <= 3) val[i].aviso = `Está a 3 días o menos de la línea ${val[i - 1].linea}: la app las contará como una sola regla.`;
    }
    return { filas, errores: filas.filter(f => f.error).length, validas: filas.filter(f => !f.error).length };
  }

  // Registros a guardar: los días sin regla anotada reciben el flujo; los que ya la tenían se respetan.
  function diasAGuardar(filas, dias, flujo) {
    const mapa = new Map();
    filas.filter(f => !f.error).forEach(f => {
      for (let n = U.aNum(f.ini); n <= U.aNum(f.fin); n++) {
        const fecha = U.aFecha(n), previo = dias[fecha];
        if (previo && previo.regla) continue;
        mapa.set(fecha, { ...(previo || { fecha }), regla: flujo });
      }
    });
    return [...mapa.values()];
  }

  // Una "regla" del historial puede incluir días de manchado pegados a ella (los separados por ≤3 días forman
  // una misma racha, igual que en prediccion.js). Esto devuelve el rango completo de la racha.
  function rachaDe(dias, ini, fin) {
    const marc = Object.values(dias).filter(d => d.regla).map(d => U.aNum(d.fecha));
    let lo = U.aNum(ini), hi = U.aNum(fin), cambio = true;
    while (cambio) {
      cambio = false;
      marc.forEach(n => {
        if (n < lo && lo - n <= 3) { lo = n; cambio = true; }
        if (n > hi && n - hi <= 3) { hi = n; cambio = true; }
      });
    }
    return { ini: U.aFecha(lo), fin: U.aFecha(hi) };
  }

  // Edita o borra una regla.  viejo = { ini, fin } del historial · nuevo = { ini, fin } o null para BORRAR · flujo para los días nuevos
  // Solo se quita/pone la marca de regla: ánimo, síntomas, notas... de esos días se conservan.
  // Un día que se queda sin nada se elimina. Devuelve { guardar: [registros], borrar: [fechas] }.
  function edicion(dias, viejo, nuevo, flujo) {
    const salida = new Map();                                       // fecha -> registro nuevo (o null = borrar)
    const get = f => (salida.has(f) ? salida.get(f) : (dias[f] ? { ...dias[f] } : null));
    const quitar = f => {
      const r = get(f);
      if (!r || !r.regla) return;
      delete r.regla;
      salida.set(f, Object.keys(r).every(k => k === 'fecha') ? null : r);
    };
    const poner = f => { const r = get(f) || { fecha: f }; if (r.regla) return; r.regla = flujo; salida.set(f, r); };   // si ya tenía regla, no se toca
    const recorrer = (a, b, fn) => { for (let n = U.aNum(a); n <= U.aNum(b); n++) fn(U.aFecha(n)); };
    if (nuevo === null) { const r = rachaDe(dias, viejo.ini, viejo.fin); recorrer(r.ini, r.fin, quitar); }
    else {
      recorrer(viejo.ini, viejo.fin, f => { if (f < nuevo.ini || f > nuevo.fin) quitar(f); });
      recorrer(nuevo.ini, nuevo.fin, poner);
    }
    const guardar = [], borrar = [];
    salida.forEach((r, f) => { if (r) guardar.push(r); else if (dias[f]) borrar.push(f); });
    return { guardar, borrar };
  }

  return { leerFecha, parsear, diasAGuardar, rachaDe, edicion, DUR_MAX };
})();
if (typeof module !== 'undefined') module.exports = Reglas;

// ---------- hoja "Añadir varias reglas" (solo en el navegador) ----------
if (typeof document !== 'undefined' && typeof E !== 'undefined') (() => {
  const { $, esc } = E;
  const larga = f => { const [a, m, d] = E.partes(f); return `${d} ${E.MES_CORTO[m - 1]} ${a}`; };

  function abrir() {
    $('vr-texto').value = ''; $('vr-dur').value = '5'; $('vr-flujo').value = 'Medio';
    actualizar();
    E.registro.mostrar('hoja-varias');
  }

  // Recalcula la vista previa cada vez que cambias algo
  function actualizar() {
    const durTxt = $('vr-dur').value.trim(), err = $('vr-err');
    const durOk = /^\d+$/.test(durTxt) && +durTxt >= 1 && +durTxt <= Reglas.DUR_MAX;
    err.hidden = durOk;
    err.textContent = durOk ? '' : `La duración habitual debe estar entre 1 y ${Reglas.DUR_MAX} días.`;
    if (!durOk) { $('vr-prev').innerHTML = ''; $('vr-guardar').disabled = true; return; }
    const r = Reglas.parsear($('vr-texto').value, E.hoy(), +durTxt);
    let h = '';
    if (r.global) h = `<li class="err">${esc(r.global)}</li>`;
    r.filas.forEach(f => {
      if (f.error) h += `<li class="err">Línea ${f.linea}: ${esc(f.error)}</li>`;
      else h += `<li>${larga(f.ini)} → ${larga(f.fin)} (${E.nDias(f.dur)}${f.recortada ? ', hasta hoy' : ''})${f.aviso ? `<br><span class="peq">${esc(f.aviso)}</span>` : ''}</li>`;
    });
    $('vr-prev').innerHTML = r.filas.length || r.global
      ? `<p class="peq" style="margin:0 0 4px">${r.validas} ${r.validas === 1 ? 'regla lista' : 'reglas listas'}${r.errores ? ` · ${r.errores} con error` : ''}</p><ul class="vista-previa">${h}</ul>` : '';
    $('vr-guardar').disabled = !(r.validas > 0 && r.errores === 0 && !r.global);
  }

  $('vr-texto').addEventListener('input', actualizar);
  $('vr-dur').addEventListener('input', actualizar);
  $('vr-guardar').addEventListener('click', async () => {
    const r = Reglas.parsear($('vr-texto').value, E.hoy(), +$('vr-dur').value);
    if (!r.validas || r.errores) return;
    const lista = Reglas.diasAGuardar(r.filas, E.dias, $('vr-flujo').value);
    try { if (lista.length) await BD.guardarVarios(lista); } catch (e) { E.registro.cerrar(); E.avisar(E.FALLO); return; }
    E.registro.cerrar();
    await E.refrescar();
  });
  $('cerrar-varias').onclick = () => E.registro.cerrar();
  $('vr-cancelar').onclick = () => E.registro.cerrar();

  E.reglas = { abrirVarias: abrir };
})();
