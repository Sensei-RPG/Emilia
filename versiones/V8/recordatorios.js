// recordatorios.js: avisos en el Calendario del iPhone mediante un archivo .ics (EXPERIMENTAL en la V8).
//
// Por qué un archivo y no notificaciones: una web app en iPhone solo recibe notificaciones si un servidor externo las envía,
// y eso rompería la norma de que nada sale del móvil. El archivo .ics es la vía 100 % local: tú lo importas al Calendario
// y es el propio iPhone quien avisa.
//
// Qué se crea (solo lo que elijas):
//   · Regla prevista: un aviso el DÍA ANTES del primer día previsto.
//   · Ovulación: un aviso el PROPIO DÍA de la ovulación estimada.
// Son una "foto" de las predicciones de hoy: si cambian, vuelve a exportar. Cada evento lleva un identificador fijo
// (emilia-regla-1…, emilia-ovulacion-1…) y un número de secuencia creciente para que el Calendario los ACTUALICE
// en vez de duplicarlos (esto último hay que comprobarlo en el iPhone).
//
// La parte de arriba son funciones puras (se prueban en Node); la de abajo es la página de Ajustes.
const Recordatorios = (() => {
  const CRLF = '\r\n';
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  const P = typeof Prediccion !== 'undefined' ? Prediccion : require('./prediccion.js');
  const U = P.util;

  // Texto del archivo: hay que "escapar" \ ; , y los saltos de línea (RFC 5545)
  const esc = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // Las líneas no pueden pasar de 75 BYTES: se parten y la continuación empieza con un espacio. Nunca se parte un carácter a la mitad.
  function plegar(linea) {
    const partes = [], octetos = c => (c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4);
    let actual = '', n = 0, limite = 75;
    for (const ch of linea) {
      const b = octetos(ch.codePointAt(0));
      if (n + b > limite) { partes.push(actual); actual = ''; n = 0; limite = 74; }   // la continuación gasta 1 byte en su espacio inicial
      actual += ch; n += b;
    }
    partes.push(actual);
    return partes.map((x, i) => (i ? ' ' + x : x)).join(CRLF);
  }
  const sinGuiones = f => f.replace(/-/g, '');
  const marca = d => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}T${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}${String(d.getUTCSeconds()).padStart(2, '0')}Z`;

  // Lista de avisos (sin formato de archivo) a partir de las predicciones.
  //   cfg = { regla: bool, ovulacion: bool, hora: 'HH:MM', titulos: 'neutro' | 'claro' }   ·   hoy = 'AAAA-MM-DD'
  function eventos(pred, cfg, hoy, fertil = true) {
    const out = [];
    if (!pred || !pred.predicciones || !pred.predicciones.length) return out;
    const hora = HORA.test(cfg.hora) ? cfg.hora : '09:00', neutro = cfg.titulos !== 'claro';
    const corta = f => { const [, m, d] = f.split('-').map(Number); return `${d} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1]}`; };
    pred.predicciones.forEach(p => {
      if (cfg.regla) {
        const dia = U.aFecha(U.aNum(p.inicio) - 1);
        if (dia >= hoy) out.push({
          uid: `emilia-regla-${p.k}@emilia.local`, fecha: dia, hora, tipo: 'regla',
          titulo: neutro ? 'Emilia' : 'Regla prevista mañana',
          notas: `Regla prevista para el ${corta(p.inicio)} (entre el ${corta(p.desde)} y el ${corta(p.hasta)}). Es una estimación, no una certeza.`
        });
      }
      if (cfg.ovulacion && fertil) {
        if (p.ovulacion >= hoy) out.push({
          uid: `emilia-ovulacion-${p.k}@emilia.local`, fecha: p.ovulacion, hora, tipo: 'ovulacion',
          titulo: neutro ? 'Emilia' : 'Ovulación estimada hoy',
          notas: `Ovulación estimada para hoy (±${p.ovMargen} ${p.ovMargen === 1 ? 'día' : 'días'}). Es una estimación y no sirve como método anticonceptivo.`
        });
      }
    });
    return out.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  }

  // Archivo .ics completo. 'ahora' es un Date (para DTSTAMP y SEQUENCE).
  function crearICS(lista, ahora = new Date()) {
    const sello = marca(ahora);
    const seq = Math.max(0, Math.floor((ahora.getTime() - Date.UTC(2026, 0, 1)) / 60000));   // minutos desde 2026-01-01: siempre crece
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Emilia//Recordatorios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Emilia'];
    lista.forEach(ev => {
      const ini = `${sinGuiones(ev.fecha)}T${ev.hora.replace(':', '')}00`;
      const [h, m] = ev.hora.split(':').map(Number), fm = h * 60 + m + 15;
      // el evento dura 15 min; si pasa de medianoche, el final cae en el día siguiente
      const diaFin = fm >= 1440 ? U.aFecha(U.aNum(ev.fecha) + 1) : ev.fecha;
      const fin = `${sinGuiones(diaFin)}T${String(Math.floor(fm / 60) % 24).padStart(2, '0')}${String(fm % 60).padStart(2, '0')}00`;
      L.push('BEGIN:VEVENT', `UID:${ev.uid}`, `DTSTAMP:${sello}`, `SEQUENCE:${seq}`,
        `DTSTART:${ini}`, `DTEND:${fin}`,                      // sin "Z": hora local flotante (suena a tu hora, vivas donde vivas)
        `SUMMARY:${esc(ev.titulo)}`, `DESCRIPTION:${esc(ev.notas)}`, 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.titulo)}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(plegar).join(CRLF) + CRLF;
  }

  return { eventos, crearICS, esc, plegar, HORA };
})();
if (typeof module !== 'undefined') module.exports = Recordatorios;

// ---------- página "Recordatorios" de Ajustes (solo en el navegador) ----------
if (typeof document !== 'undefined' && typeof E !== 'undefined') (() => {
  const { $, esc } = E;
  const raiz = $('v-ajustes');
  let mensaje = null, listo = null;       // mensaje { texto, tipo } y archivo preparado que no pudo compartirse a la primera

  const cfg = () => ({ ...E.DEFECTO.recordatorios, ...(E.ajustes.recordatorios || {}) });
  const guardar = c => E.guardarAjuste('recordatorios', c);
  const lista = () => Recordatorios.eventos(E.pred, cfg(), E.hoy(), E.ajustes.fertil && !E.emb);

  function descargar(archivo) {
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // 'ok' | 'cancelado' | 'gesto' (Safari exige que el compartir salga justo de un toque)
  async function entregar(texto, nombre) {
    const archivo = new File([texto], nombre, { type: 'text/calendar' });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: nombre }); return 'ok'; }
      catch (e) { return e && e.name === 'AbortError' ? 'cancelado' : 'gesto'; }
    }
    descargar(archivo);
    return 'ok';
  }
  const repintar = () => { if (E.ajustesPagina() === 'recordatorios') E.ajustesRepintar(); };
  const decir = (texto, tipo = 'ok') => { mensaje = { texto, tipo }; repintar(); };

  async function crear() {
    const ev = lista();
    if (!ev.length) { decir('No hay avisos que crear: activa al menos uno y comprueba que haya predicciones (anota alguna regla).', 'error'); return; }
    const texto = Recordatorios.crearICS(ev, new Date()), nombre = `Emilia-avisos-${E.hoy()}.ics`;
    const r = await entregar(texto, nombre);
    if (r === 'gesto') { listo = { texto, nombre }; mensaje = null; repintar(); return; }
    listo = null;
    if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
    else decir(`Archivo creado con ${ev.length} ${ev.length === 1 ? 'aviso' : 'avisos'}. Ábrelo desde Archivos y elige «Añadir todos».`);
  }

  const interruptor = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><button class="sw-btn" role="switch" aria-checked="${!!valor}" aria-label="${esc(titulo)}" data-rsw="${clave}"></button></div>`;

  function html() {
    const c = cfg(), ev = lista(), hay = !E.emb && E.pred && E.pred.predicciones;
    const prev = ev.slice(0, 6).map(x => `<li><span>${esc(E.diaLargo(x.fecha))} · ${x.hora}</span><b>${esc(x.titulo)}</b></li>`).join('');
    const msg = mensaje ? `<p class="msg ${mensaje.tipo === 'error' ? 'error' : ''}" role="${mensaje.tipo === 'error' ? 'alert' : 'status'}">${esc(mensaje.texto)}</p>` : '';
    const guardarListo = listo ? `<div class="tarjeta"><h3>Archivo listo</h3><p class="peq">${esc(listo.nombre)} está preparado. Pulsa para guardarlo.</p>
      <button class="btn prim" data-acc="guardar-listo" style="width:100%">Guardar archivo</button></div>` : '';
    return `<div class="tarjeta" style="margin-top:0"><h3>Prueba experimental</h3>
        <p class="peq" style="margin:0">Crea un archivo de calendario con avisos de tu regla y tu ovulación, y es el propio iPhone quien te avisa: nada sale de tu móvil. Si no te convence, simplemente no lo uses.</p></div>
      ${interruptor('regla', 'Regla prevista', 'Un aviso el día antes del primer día previsto.', c.regla)}
      ${interruptor('ovulacion', 'Ovulación estimada', 'Un aviso el propio día de la ovulación estimada.', c.ovulacion)}
      <div class="aj"><div>Hora del aviso<small>A esta hora suena el aviso.</small></div><input type="time" id="rc-hora" value="${esc(c.hora)}" aria-label="Hora del aviso"></div>
      <div class="bloque" style="margin-top:14px"><div class="t">Texto del aviso</div>
        <div class="seg" role="group" aria-label="Texto del aviso">
          <button data-tit="neutro" aria-pressed="${c.titulos !== 'claro'}">Neutro</button><button data-tit="claro" aria-pressed="${c.titulos === 'claro'}">Descriptivo</button></div>
        <p class="peq" style="margin:8px 0 0">${c.titulos === 'claro' ? 'El aviso dirá «Regla prevista mañana» u «Ovulación estimada hoy». Se verá así en la pantalla de bloqueo.' : 'El aviso solo dirá «Emilia»: en la pantalla de bloqueo nadie sabrá de qué trata. El detalle está dentro del evento.'}</p></div>
      <h2 class="sec">Próximos avisos</h2>
      ${hay && prev ? `<ul class="hist av">${prev}</ul>${ev.length > 6 ? `<p class="peq">Y ${ev.length - 6} más (hasta ~6 meses vista).</p>` : ''}` : '<p class="peq">No hay avisos que crear todavía: anota alguna regla o activa un aviso.</p>'}
      <button class="btn prim" data-acc="crear" style="width:100%;margin-top:12px" ${ev.length ? '' : 'disabled'}>Crear archivo de avisos (.ics)</button>
      ${guardarListo}${msg}
      <h2 class="sec">Cómo usarlo</h2>
      <ol class="peq pasos"><li>Pulsa el botón y guarda el archivo en Archivos (o ábrelo directamente si te lo ofrece).</li>
        <li>Abre el archivo y toca <b>Añadir todos</b>.</li>
        <li>Elige un calendario <b>«En mi iPhone»</b> (créalo si hace falta), no uno de iCloud: así estas fechas no se sincronizan con ningún servidor.</li></ol>
      <h2 class="sec">Límites</h2>
      <p class="peq">Es una foto de hoy: si tus predicciones cambian, vuelve a crear el archivo. Los avisos llevan un identificador fijo para que el Calendario los actualice en vez de duplicarlos, pero esto hay que comprobarlo en tu iPhone; si ves duplicados, borra el calendario «Emilia» y vuelve a importar. Los avisos que ya no valgan hay que borrarlos a mano en el Calendario.</p>`;
  }

  async function click(e) {
    let b;
    if ((b = e.target.closest('[data-rsw]'))) { const c = cfg(); c[b.dataset.rsw] = !c[b.dataset.rsw]; mensaje = null; await guardar(c); return; }
    if ((b = e.target.closest('[data-tit]'))) { const c = cfg(); c.titulos = b.dataset.tit; mensaje = null; await guardar(c); return; }
    if ((b = e.target.closest('[data-acc]'))) {
      if (b.dataset.acc === 'crear') await crear();
      else if (b.dataset.acc === 'guardar-listo' && listo) {
        const l = listo, r = await entregar(l.texto, l.nombre);
        if (r === 'ok') { listo = null; decir('Archivo guardado. Ábrelo y elige «Añadir todos».'); }
        else if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
        else decir('No se pudo abrir la hoja de compartir. Inténtalo de nuevo.', 'error');
      }
    }
  }
  async function change(e) {
    if (e.target.id !== 'rc-hora') return;
    const v = e.target.value;
    if (!Recordatorios.HORA.test(v)) { e.target.value = cfg().hora; return; }
    const c = cfg(); c.hora = v; mensaje = null; e.target.blur(); await guardar(c);
  }

  E.paginas.recordatorios = {
    titulo: 'Recordatorios',
    resumen: () => { const c = cfg(), n = (c.regla ? 1 : 0) + (c.ovulacion ? 1 : 0); return n ? `${n} ${n === 1 ? 'aviso' : 'avisos'} · prueba` : 'Desactivados'; },
    abrir: () => { mensaje = null; listo = null; },
    html, click, change
  };
  E.recordatorios = { eventos: lista };
})();
