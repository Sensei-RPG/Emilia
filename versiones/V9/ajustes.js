// ajustes.js: pestaña "Ajustes" organizada en VENTANAS (páginas).
//
//   Ajustes (índice)  ──toca "Ciclo"──▶  página Ciclo (solo sus ajustes)  ──‹ Ajustes──▶  índice
//
// Este archivo es el "router": sabe en qué página estás (una pila: [] = índice, [{p:'ciclo'}] = dentro de Ciclo)
// y dibuja el índice o la página. Cada página es un objeto registrado en E.paginas con esta forma:
//     { titulo, resumen(), html(arg), click(ev, arg), change(ev, arg), despues(arg) }   (todo opcional salvo titulo y html)
// Las de Ciclo, Modos, Datos y Acerca de están aquí (la exportación a CSV de Datos, en exportar.js); Copia de seguridad (copia.js) y Personalizar (personalizar.js)
// se registran desde sus propios archivos. Para añadir una página nueva basta con registrarla y añadirla a ORDEN.
(() => {
  const { $, esc, nDias } = E;
  const raiz = $('v-ajustes');
  const P = E.paginas;
  const VERSION_NUM = 9, VERSION = 'Emilia ' + VERSION_NUM;
  const ORDEN = ['ciclo', 'modos', 'personalizar', 'recordatorios', 'informe', 'calculo', 'copia', 'datos', 'acerca'];   // orden de las filas del índice
  let ruta = [];                                                                  // pila de páginas abiertas

  const actual = () => ruta[ruta.length - 1];
  const tituloDe = r => (typeof P[r.p].titulo === 'function' ? P[r.p].titulo(r.a) : P[r.p].titulo);

  // ---------- piezas de HTML comunes ----------
  const interruptor = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><button class="sw-btn" role="switch" aria-checked="${!!valor}" aria-label="${esc(titulo)}" data-sw="${clave}"></button></div>`;
  const numero = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><input type="text" inputmode="numeric" id="aj-${clave}" data-num="${clave}" placeholder="Auto" value="${valor ?? ''}" aria-label="${esc(titulo)}"></div>`;
  E.ajustesUI = { interruptor, numero };

  // ---------- el índice ----------
  function indice() {
    const t = E.ajustes.tema;
    const seg = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]
      .map(([v, n]) => `<button data-tema="${v}" aria-pressed="${t === v}">${n}</button>`).join('');
    const filas = ORDEN.map(id => {
      const res = P[id].resumen ? P[id].resumen() : '';
      return `<li><button class="fila-nav" data-ir="${id}"><span class="t">${esc(tituloDe({ p: id }))}</span><span class="res">${esc(res)}</span><span class="chev">›</span></button></li>`;
    }).join('');
    return `<h1>Ajustes</h1>
      <div class="bloque"><div class="t">Apariencia</div>
        <div class="seg" role="group" aria-label="Apariencia">${seg}</div>
        <p class="peq" style="margin:8px 0 0">«Automático» sigue el modo claro u oscuro de tu iPhone.</p></div>
      <ul class="lista-nav">${filas}</ul>
      <p class="note">${VERSION} · Tus datos se guardan solo en este iPhone.</p>`;
  }

  function pagina(r) {
    const previa = ruta.length > 1 ? tituloDe(ruta[ruta.length - 2]) : 'Ajustes';
    return `<div class="cab-pag"><button class="atras" data-atras>‹ ${esc(previa)}</button></div>
      <h1>${esc(tituloDe(r))}</h1>${P[r.p].html(r.a)}`;
  }

  // ---------- el router ----------
  function render() {
    const r = actual();
    raiz.innerHTML = r ? pagina(r) : indice();
    if (r && P[r.p].despues) P[r.p].despues(r.a);
  }
  // pintar() lo llama E.pintar() tras cualquier cambio de datos; no repinta si estás escribiendo en un campo
  function pintar() {
    if (raiz.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    render();
  }
  function ir(p, a) {
    if (P[p].abrir) P[p].abrir(a);                    // la página puede reiniciar su estado al entrar
    ruta.push({ p, a }); render(); window.scrollTo(0, 0);
  }
  function atras() { ruta.pop(); render(); window.scrollTo(0, 0); }
  // Lo que otras partes de la app pueden pedir al router (por ejemplo, el aviso de "haz una copia" de Hoy)
  E.ajustesAbrir = p => { ruta = []; ir(p); };
  E.ajustesPagina = () => (actual() ? actual().p : null);
  E.ajustesRepintar = render;                         // repinta sin la protección de "estás escribiendo"

  raiz.addEventListener('click', async e => {
    const nav = e.target.closest('[data-ir]');
    if (nav) { ir(nav.dataset.ir, nav.dataset.arg); return; }
    if (e.target.closest('[data-atras]')) { atras(); return; }
    const th = e.target.closest('.seg [data-tema]');   // OJO: <html> también lleva data-tema, por eso se acota al selector de apariencia
    if (th) { await E.guardarAjuste('tema', th.dataset.tema); return; }
    const sw = e.target.closest('[data-sw]');
    if (sw) { await E.guardarAjuste(sw.dataset.sw, !E.ajustes[sw.dataset.sw]); return; }
    const r = actual();
    if (r && P[r.p].click) await P[r.p].click(e, r.a);
  });
  raiz.addEventListener('change', async e => { const r = actual(); if (r && P[r.p].change) await P[r.p].change(e, r.a); });
  raiz.addEventListener('keydown', async e => { const r = actual(); if (r && P[r.p].tecla) await P[r.p].tecla(e, r.a); });

  // ---------- página: Ciclo ----------
  const LIMITES = {
    cicloManual: () => [18, E.ajustes.perimenopausia ? 120 : 60, 'La duración del ciclo'],
    reglaManual: () => [1, 10, 'La duración de la regla'],
    lutea: () => [8, 18, 'La fase lútea']
  };
  P.ciclo = {
    titulo: 'Ciclo',
    resumen: () => (E.ajustes.cicloManual || E.ajustes.reglaManual || E.ajustes.lutea !== 14 ? 'Valores propios' : 'Automático'),
    html: () => {
      const a = E.ajustes;
      return `${numero('cicloManual', 'Duración del ciclo (días)', 'Vacío = automática, calculada con tus datos.', a.cicloManual)}
        ${numero('reglaManual', 'Duración de la regla (días)', 'Vacío = automática.', a.reglaManual)}
        ${numero('lutea', 'Fase lútea (días)', 'Días entre la ovulación y la regla. Lo habitual es 14.', a.lutea)}
        ${interruptor('fertil', 'Mostrar ventana fértil', 'Si lo desactivas, se ocultan la ovulación, los días fértiles y la probabilidad.', a.fertil)}
        <p class="err" id="aj-err" role="alert" hidden></p>`;
    },
    change: async e => {
      const t = e.target;
      if (!t.dataset.num) return;
      const clave = t.dataset.num, [min, max, nombre] = LIMITES[clave](), texto = t.value.trim();
      const err = $('aj-err');
      let valor = null, problema = '';
      if (texto === '') { if (clave === 'lutea') valor = 14; }      // la fase lútea vacía vuelve a 14
      else if (!/^\d+$/.test(texto)) problema = `${nombre} debe ser un número entero.`;
      else { valor = parseInt(texto, 10); if (valor < min || valor > max) problema = `${nombre} debe estar entre ${min} y ${max}.`; }
      err.textContent = problema; err.hidden = !problema;
      if (problema) { t.setAttribute('aria-invalid', 'true'); return; }
      t.removeAttribute('aria-invalid');
      t.blur();
      await E.guardarAjuste(clave, valor);
    }
  };

  // ---------- página: Modos (perimenopausia y embarazo) ----------
  function tarjetaEmbarazo() {
    const a = E.ajustes;
    if (a.embarazo) {
      const m = E.emb;
      return `<div class="tarjeta"><h3>Modo embarazo activado</h3>
        <p>Última regla: <b>${E.diaLargo(a.embarazo.fur)}</b>${m && m.valido ? ` · semana ${m.semanas} + ${m.diasExtra}` : ''}.</p>
        <p class="peq">Mientras esté activo no se predicen reglas ni días fértiles. No sustituye al seguimiento médico.</p>
        <button class="btn peligro" data-acc="fin-emb" style="width:100%">Terminar modo embarazo</button></div>`;
    }
    if (!a.embVisible) return '';
    return `<div class="tarjeta"><h3>Modo embarazo</h3>
      <p class="peq">Calcula la semana y la fecha probable de parto a partir de la fecha de tu última regla (regla de Naegele).</p>
      <label class="campo">Primer día de tu última regla
        <input type="date" id="aj-fur" max="${E.hoy()}" min="${E.suma(E.hoy(), -300)}"></label>
      <p class="err" id="aj-fur-err" hidden></p>
      <button class="btn prim" data-acc="ini-emb" style="width:100%">Activar modo embarazo</button></div>`;
  }
  P.modos = {
    titulo: 'Modos',
    resumen: () => (E.ajustes.embarazo ? 'Embarazo' : E.ajustes.perimenopausia ? 'Perimenopausia' : 'Ninguno activo'),
    html: () => {
      const a = E.ajustes;
      // Un modo ya activado sigue visible aunque ocultes su opción, para que puedas desactivarlo
      return `${a.periVisible || a.perimenopausia ? interruptor('perimenopausia', 'Perimenopausia', 'Admite ciclos más largos e irregulares y añade síntomas propios al registro.', a.perimenopausia) : ''}
        ${tarjetaEmbarazo()}
        <h2 class="sec">Opciones visibles</h2>
        ${interruptor('embVisible', 'Mostrar el modo embarazo', 'Si ya está activado, seguirá visible hasta que lo termines.', a.embVisible)}
        ${interruptor('periVisible', 'Mostrar la perimenopausia', 'Si ya está activada, seguirá visible hasta que la desactives.', a.periVisible)}`;
    },
    click: async e => {
      const b = e.target.closest('[data-acc]');
      if (!b) return;
      if (b.dataset.acc === 'ini-emb') await iniciarEmbarazo();
      else if (b.dataset.acc === 'fin-emb') await terminarEmbarazo();
    }
  };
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

  // ---------- página: Datos (exportar en CSV y borrar todo) ----------
  // V9: la parte de exportar vive en exportar.js (E.exportarCSV): aquí solo se le pide su HTML y se le pasan los clics.
  P.datos = {
    titulo: 'Datos',
    resumen: () => '',
    abrir: () => { if (E.exportarCSV) E.exportarCSV.abrir(); },
    html: () => `<p class="peq">Todos tus datos están guardados solo en este iPhone, dentro de la app. Si borras el icono de Emilia o pulsas aquí, desaparecen. Haz antes una copia de seguridad si quieres conservarlos.</p>
      <p class="peq" id="pers"></p>
      ${E.exportarCSV ? E.exportarCSV.html() : ''}
      <h2 class="sec">Borrar datos</h2>
      <button class="btn peligro" data-acc="borrar" style="width:100%">Borrar todos mis datos</button>
      <p class="err" id="dt-err" hidden></p>`,
    despues: () => {
      if (navigator.storage && navigator.storage.persisted)
        navigator.storage.persisted().then(p => { const el = $('pers'); if (el) el.textContent = p ? 'Almacenamiento protegido contra borrado automático.' : 'Almacenamiento estándar del navegador.'; }).catch(() => {});
    },
    click: async e => {
      if (E.exportarCSV && await E.exportarCSV.click(e)) return;
      if (!e.target.closest('[data-acc=borrar]')) return;
      if (!confirm('¿Borrar TODOS tus datos de este iPhone? No se puede deshacer.')) return;
      if (!confirm('Última comprobación: se borrarán todos los días anotados y los ajustes. ¿Seguro?')) return;
      try { await BD.borrarTodo(); } catch (err) { const el = $('dt-err'); el.textContent = 'No se pudo borrar.'; el.hidden = false; return; }
      ruta = [];
      await E.refrescar();
      E.irA('hoy');
    }
  };

  // ---------- página: Acerca de (versión y actualización) ----------
  let estadoAct = { texto: '', hayNueva: false };
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  P.acerca = {
    titulo: 'Acerca de',
    resumen: () => VERSION,
    html: () => `<div class="bloque"><div class="t">${VERSION}</div>
        <p class="peq" style="margin:0">App privada para llevar tu ciclo. Sin cuentas, sin servidores: todo se queda en este iPhone.</p></div>
      <button class="btn" data-acc="buscar" style="width:100%">Buscar actualización</button>
      <p id="ac-estado" role="status" class="peq" style="margin-top:10px">${esc(estadoAct.texto)}</p>
      <button class="btn prim" data-acc="actualizar" style="width:100%" ${estadoAct.hayNueva ? '' : 'hidden'}>Actualizar ahora</button>`,
    click: async e => {
      const b = e.target.closest('[data-acc]');
      if (!b) return;
      if (b.dataset.acc === 'buscar') await buscarActualizacion();
      else if (b.dataset.acc === 'actualizar') await actualizarAhora();
    }
  };
  function estado(texto, hayNueva = false) {
    estadoAct = { texto, hayNueva };
    const el = $('ac-estado'); if (el) el.textContent = texto;
    const b = raiz.querySelector('[data-acc=actualizar]'); if (b) b.hidden = !hayNueva;
  }
  // Pide a la red el sw.js actual (sin caché) y mira qué versión declara: si es mayor que la de esta app, hay actualización.
  async function buscarActualizacion() {
    estado('Comprobando…');
    let txt;
    try {
      const r = await fetch('./sw.js?comprobar=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      txt = await r.text();
    } catch (err) { estado('No se pudo comprobar. ¿Tienes conexión a internet?'); return; }
    const m = /emilia-v(\d+)/.exec(txt);
    if (!m) { estado('No se pudo leer la versión publicada.'); return; }
    const nueva = parseInt(m[1], 10);
    if (nueva > VERSION_NUM) estado(`Hay una versión nueva: Emilia ${nueva}. Tus datos no se tocan.`, true);
    else estado(`Ya tienes la última versión (${VERSION}).`);
  }
  // Le dice al service worker que busque la versión nueva, espera a que se active y recarga la app
  async function actualizarAhora() {
    estado('Actualizando…', false);
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        const w = reg.installing || reg.waiting;
        if (w && w.state !== 'activated') await new Promise(res => { w.addEventListener('statechange', () => { if (w.state === 'activated') res(); }); setTimeout(res, 8000); });
      }
    } catch (err) { /* si falla, la recarga siguiente lo reintenta */ }
    location.reload();
  }

  E.vistas.ajustes = { pintar, raiz: () => { ruta = []; render(); window.scrollTo(0, 0); } };
})();
