// calendario.js: pestaña "Calendario" con TRES niveles de zoom, como el calendario del iPhone:
//
//     Mes (dentro de la pestaña)  ──pellizcar / deslizar arriba o abajo / botón «⤢»──▶  Pantalla completa
//     Pantalla completa           ──pellizcar / botón «‹ 2026»─────────────────────────▶  Año (3 columnas × 4 filas)
//     Año                         ──tocar un mes / separar los dedos───────────────────▶  Pantalla completa
//     Pantalla completa           ──separar los dedos / ✕───────────────────────────────▶  Mes
//
// Deslizar HORIZONTALMENTE cambia de mes (en Mes y en Pantalla completa). Cada gesto tiene su botón visible.
// El nivel "Mes" vive en la pestaña; "Pantalla completa" y "Año" son una capa (#cal-pantalla) que tapa toda la app, también
// la barra de pestañas. Cada día lo dibuja E.botonDia o E.estadoDia (ui.js), que deciden colores, iconos y los extremos difuminados.
(() => {
  const { $, MESES } = E;
  const raiz = $('v-calendario');
  const h0 = new Date();
  const hoyA = () => new Date().getFullYear(), hoyM = () => new Date().getMonth();
  let ver = { a: h0.getFullYear(), m: h0.getMonth() };       // mes que se está viendo (m de 0 a 11)
  let modo = 'mes';                                           // 'mes' | 'completa' | 'anio'
  let abridor = null;                                         // botón que abrió la capa (para devolverle el foco)
  const mayus = t => t[0].toUpperCase() + t.slice(1);
  const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DSEM = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

  const pantalla = document.createElement('div');
  pantalla.id = 'cal-pantalla'; pantalla.className = 'cal-pantalla'; pantalla.hidden = true;
  pantalla.setAttribute('role', 'dialog'); pantalla.setAttribute('aria-modal', 'true');
  document.body.appendChild(pantalla);

  const huecosDe = (a, m) => (new Date(a, m, 1).getDay() + 6) % 7;       // la semana empieza en lunes
  const diasDe = (a, m) => new Date(a, m + 1, 0).getDate();

  // ---------- leyenda ----------
  function leyenda(clase) {
    const fertil = E.ajustes.fertil && !E.emb;
    return `<ul class="${clase}">
      <li><span class="sw regla"></span>Regla</li>
      <li><span class="sw prevista"></span>Prevista</li>
      ${fertil ? '<li><span class="sw fertil"></span>Fértil</li><li><span class="sw ovulacion"></span>Ovulación</li>' : ''}
      <li>${Campos.icono('protegida')}${Campos.icono('sinproteccion')}${Campos.icono('masturbacion')}<span class="sr-solo">Relaciones</span></li>
    </ul>`;
  }

  // ======================= NIVEL 1: MES (en la pestaña) =======================
  function pintarMes(anim) {
    const { a, m } = ver;
    let celdas = DSEM.map(d => `<span class="dsem">${d}</span>`).join('') + '<span></span>'.repeat(huecosDe(a, m));
    for (let d = 1; d <= diasDe(a, m); d++) celdas += E.botonDia(E.clave(a, m, d), d);
    const fertil = E.ajustes.fertil && !E.emb;
    raiz.innerHTML = `
      <h1>Calendario</h1>
      <div class="mes">
        <button class="nav" id="cal-ant" aria-label="Mes anterior">‹</button>
        <h2 id="titulo-mes" aria-live="polite"><button class="titulo-btn" id="cal-anio" aria-label="${mayus(MESES[m])} ${a}. Ver el año completo">${mayus(MESES[m])} ${a}</button></h2>
        <button class="nav" id="cal-sig" aria-label="Mes siguiente">›</button>
      </div>
      <div class="cuadricula${anim ? ' entra-' + anim : ''}" id="cuadricula">${celdas}</div>
      <div class="cal-vistas">
        <button class="pildora" id="cal-hoy">Ir a hoy</button>
        <button class="pildora" id="cal-completa" aria-label="Ver el mes a pantalla completa"><svg aria-hidden="true"><use href="#i-expandir"/></svg>Pantalla completa</button>
        <button class="pildora" id="cal-anio-b" aria-label="Ver todo el año"><svg aria-hidden="true"><use href="#i-anio"/></svg>Año</button>
      </div>
      <ul class="leyenda">
        <li><span class="sw regla"></span>Regla</li>
        <li><span class="sw prevista"></span>Regla prevista</li>
        ${fertil ? '<li><span class="sw fertil"></span>Ventana fértil</li><li><span class="sw ovulacion"></span>Ovulación</li>' : ''}
        <li>${Campos.icono('protegida')}Relaciones protegidas</li>
        <li>${Campos.icono('sinproteccion')}Sin protección</li>
        <li>${Campos.icono('masturbacion')}Masturbación</li>
      </ul>
      <p class="note" style="margin-top:12px">Los extremos de la regla prevista se difuminan: cuanto más borrosos, más margen de error tiene esa fecha. Las predicciones más lejanas se ven más tenues.</p>
      <div class="btns" style="margin-top:20px">
        <button class="btn" id="cal-regla">Anotar una regla pasada</button>
        <button class="btn" id="cal-varias">Añadir varias reglas de golpe</button>
      </div>
      <p class="note">Toca un día para anotar cómo te sientes. Desliza a los lados para cambiar de mes; pellizca o desliza hacia arriba o abajo para ver más.</p>`;
  }

  function mover(delta, anim) {
    const f = new Date(ver.a, ver.m + delta, 1);
    ver = { a: f.getFullYear(), m: f.getMonth() };
    pintar(anim);
  }

  // ======================= NIVEL 2: PANTALLA COMPLETA =======================
  function pintarCompleta(anim) {
    const { a, m } = ver, huecos = huecosDe(a, m), ultimo = diasDe(a, m), filas = Math.ceil((huecos + ultimo) / 7);
    let celdas = '<span class="celda vacia"></span>'.repeat(huecos);
    for (let d = 1; d <= ultimo; d++) celdas += E.botonDia(E.clave(a, m, d), d, '', 'celda');
    pantalla.className = 'cal-pantalla grande'; pantalla.setAttribute('aria-label', `Calendario de ${MESES[m]} de ${a} a pantalla completa`);
    pantalla.innerHTML = `
      <header class="cp-cab">
        <button class="cp-btn txt" id="cp-anio" aria-label="Ver todo el año ${a}">‹ ${a}</button>
        <button class="cp-btn" id="cp-cerrar" aria-label="Cerrar la pantalla completa">✕</button>
      </header>
      <div class="cp-mes">
        <button class="nav" id="cp-ant" aria-label="Mes anterior">‹</button>
        <h2 class="cp-tit" id="cp-titulo" aria-live="polite">${mayus(MESES[m])}</h2>
        <button class="nav" id="cp-sig" aria-label="Mes siguiente">›</button>
      </div>
      <div class="cp-dsem">${DSEM.map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cp-grid${anim ? ' entra-' + anim : ''}" id="cp-grid" style="--filas:${filas}">${celdas}</div>
      ${leyenda('cp-leyenda')}`;
  }

  // ======================= NIVEL 3: AÑO (3 columnas × 4 filas) =======================
  function miniMes(a, m) {
    const huecos = huecosDe(a, m), ultimo = diasDe(a, m);
    let c = '<i></i>'.repeat(huecos);
    for (let d = 1; d <= ultimo; d++) {
      const st = E.estadoDia(E.clave(a, m, d)), cl = ['c'];
      if (st.regla) cl.push('regla'); else if (st.marca) cl.push(st.marca);     // los corazones se sustituyen por colores…
      if (st.hoy) cl.push('hoy');
      if (st.anotado || st.iconos.length) cl.push('anotado');                    // …y un puntito si el día tiene algo anotado
      const estilo = st.marca && st.k > 1 ? ` style="--lejos:${E.lejos(st.k).toFixed(2)}"` : '';
      c += `<i class="${cl.join(' ')}"${estilo}>${d}</i>`;
    }
    const actual = a === hoyA() && m === hoyM();
    return `<button class="mini${actual ? ' actual' : ''}" data-a="${a}" data-m="${m}" aria-label="${mayus(MESES[m])} de ${a}"><span class="mini-t">${mayus(MESES[m])}</span><span class="mini-g">${c}</span></button>`;
  }
  const rangoAnios = () => {
    const claves = Object.keys(E.dias).sort(), primero = claves.length ? +claves[0].slice(0, 4) : hoyA();
    return [Math.min(hoyA() - 3, primero, ver.a), Math.max(hoyA() + 4, ver.a)];
  };
  function pintarAnio(conservarScroll, anioDestino) {
    const previo = pantalla.querySelector('.anio-scroll'), scroll = previo ? previo.scrollTop : 0;
    const [desde, hasta] = rangoAnios();
    let secs = '';
    for (let a = desde; a <= hasta; a++) {
      let minis = '';
      for (let m = 0; m < 12; m++) minis += miniMes(a, m);
      secs += `<section class="anio-sec" data-anio="${a}"><h3 class="anio-tit${a === hoyA() ? ' actual' : ''}">${a}</h3><div class="anio-grid">${minis}</div></section>`;
    }
    pantalla.className = 'cal-pantalla anio'; pantalla.setAttribute('aria-label', 'Calendario del año');
    pantalla.innerHTML = `
      <header class="cp-cab">
        <button class="cp-btn" id="cp-cerrar" aria-label="Cerrar el calendario del año">✕</button>
        <div class="anio-nav"><button class="nav" id="an-ant" aria-label="Año anterior">‹</button><span class="cp-tit" id="an-vis" aria-live="polite">${anioDestino || ver.a}</span><button class="nav" id="an-sig" aria-label="Año siguiente">›</button></div>
        <button class="cp-btn txt" id="an-hoy">Hoy</button>
      </header>
      <div class="anio-scroll" id="anio-scroll">${secs}</div>
      ${leyenda('cp-leyenda')}`;
    const sc = $('anio-scroll');
    if (conservarScroll && previo) sc.scrollTop = scroll; else irAAnio(anioDestino || ver.a, false);
  }
  function irAAnio(a, suave) {
    const sc = $('anio-scroll'), sec = sc && sc.querySelector(`[data-anio="${a}"]`);
    if (!sec) return;
    const top = sec.offsetTop - sc.offsetTop;
    if (suave && !sinMovimiento() && sc.scrollTo) sc.scrollTo({ top, behavior: 'smooth' }); else sc.scrollTop = top;
  }
  const anioVisible = () => {
    const sc = $('anio-scroll'); if (!sc) return ver.a;
    const secs = [...sc.querySelectorAll('.anio-sec')], tope = sc.getBoundingClientRect().top + 60;
    let vis = secs[0];
    secs.forEach(s => { if (s.getBoundingClientRect().top <= tope) vis = s; });
    return vis ? +vis.dataset.anio : ver.a;
  };

  // ======================= cambiar de nivel =======================
  function mostrarCapa() { pantalla.hidden = false; document.body.classList.add('con-pantalla'); }
  function abrirCompleta(fecha, desdeBoton) {
    if (fecha) ver = { a: fecha.a, m: fecha.m };
    if (desdeBoton) abridor = desdeBoton;
    modo = 'completa'; pintarCompleta(); mostrarCapa();
    if (!sinMovimiento()) { pantalla.classList.add('abre'); setTimeout(() => pantalla.classList.remove('abre'), 260); }
    const c = $('cp-cerrar'); if (c) c.focus({ preventScroll: true });
  }
  function abrirAnio(desdeBoton) {
    if (desdeBoton) abridor = desdeBoton;
    modo = 'anio'; pintarAnio(false); mostrarCapa();
    if (!sinMovimiento()) { pantalla.classList.add('abre'); setTimeout(() => pantalla.classList.remove('abre'), 260); }
    const c = $('cp-cerrar'); if (c) c.focus({ preventScroll: true });
  }
  function cerrarCapa() {
    modo = 'mes'; pantalla.hidden = true; pantalla.innerHTML = '';
    document.body.classList.remove('con-pantalla');
    pintarMes();
    if (abridor && document.contains(abridor)) abridor.focus({ preventScroll: true });
    else { const b = $('cal-completa'); if (b) b.focus({ preventScroll: true }); }
    abridor = null;
  }
  // Al separar los dedos en el año: se vuelve a la pantalla completa de un mes sensato (el que ya mirabas, o el actual)
  function mesDeReferencia(a) { return a === ver.a ? ver.m : a === hoyA() ? hoyM() : 0; }

  // ---------- pintar ----------
  function pintar(anim) {
    pintarMes(anim);
    if (modo === 'completa') pintarCompleta(anim);
    else if (modo === 'anio') pintarAnio(true);
  }

  // ---------- clics ----------
  raiz.addEventListener('click', e => {
    const dia = e.target.closest('.dia');
    if (dia) { E.registro.abrir(dia.dataset.fecha); return; }
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (id === 'cal-ant') mover(-1, 'izq');
    else if (id === 'cal-sig') mover(1, 'der');
    else if (id === 'cal-hoy') { ver = { a: hoyA(), m: hoyM() }; pintarMes(); }
    else if (id === 'cal-completa') abrirCompleta(null, e.target.closest('button'));
    else if (id === 'cal-anio' || id === 'cal-anio-b') abrirAnio(e.target.closest('button'));
    else if (id === 'cal-regla') E.registro.abrirRegla();
    else if (id === 'cal-varias') E.reglas.abrirVarias();
  });
  pantalla.addEventListener('click', e => {
    const celda = e.target.closest('.celda[data-fecha]');
    if (celda) { E.registro.abrir(celda.dataset.fecha); return; }
    const mini = e.target.closest('.mini');
    if (mini) { abrirCompleta({ a: +mini.dataset.a, m: +mini.dataset.m }); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cp-cerrar') cerrarCapa();
    else if (b.id === 'cp-anio') { ver = { a: ver.a, m: ver.m }; modo = 'anio'; pintarAnio(false); const c = $('cp-cerrar'); if (c) c.focus({ preventScroll: true }); }
    else if (b.id === 'cp-ant') mover(-1, 'izq');
    else if (b.id === 'cp-sig') mover(1, 'der');
    else if (b.id === 'an-ant' || b.id === 'an-sig') {
      const a = anioVisible() + (b.id === 'an-ant' ? -1 : 1);
      if ($('anio-scroll').querySelector(`[data-anio="${a}"]`)) { irAAnio(a, true); $('an-vis').textContent = a; }
    } else if (b.id === 'an-hoy') { ver = { a: hoyA(), m: hoyM() }; irAAnio(hoyA(), true); $('an-vis').textContent = hoyA(); }
  });
  // El año que se muestra arriba sigue al scroll
  pantalla.addEventListener('scroll', () => { const v = $('an-vis'); if (v && modo === 'anio') v.textContent = anioVisible(); }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modo !== 'mes' && !E.registro.abierta()) cerrarCapa();
  });

  // ---------- gestos ----------
  // Deslizar horizontal: la cuadrícula sigue al dedo; al soltar, o cambia de mes o vuelve a su sitio
  function rejillaActiva() { return modo === 'mes' ? $('cuadricula') : modo === 'completa' ? $('cp-grid') : null; }
  const deslizar = {
    mover: dx => {
      const g = rejillaActiva(); if (!g) return;
      g.style.transition = 'none'; g.style.transform = `translateX(${dx.toFixed(1)}px)`;
      g.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / (g.clientWidth || 300)));
    },
    soltar: (dx, cuenta) => {
      const g = rejillaActiva(); if (!g) return;
      if (cuenta) { mover(dx < 0 ? 1 : -1, dx < 0 ? 'der' : 'izq'); return; }
      g.style.transition = sinMovimiento() ? 'none' : 'transform .2s ease, opacity .2s ease';
      g.style.transform = ''; g.style.opacity = '';
    }
  };
  const enZona = e => (modo === 'mes' && !!e.target.closest('.cuadricula')) || (modo === 'completa' && !!e.target.closest('.cp-grid'));
  Gestos.enlazar(raiz, {
    horizontal: deslizar,
    vertical: () => { if (modo === 'mes') abrirCompleta(null, $('cal-completa')); },
    pellizco: dir => { if (modo === 'mes' && dir === 'dentro') abrirCompleta(null, $('cal-completa')); }
  }, { filtro: enZona });
  Gestos.enlazar(pantalla, {
    horizontal: deslizar,
    pellizco: dir => {
      if (modo === 'completa') { if (dir === 'dentro') { modo = 'anio'; pintarAnio(false); } else cerrarCapa(); }
      else if (modo === 'anio' && dir === 'fuera') { const a = anioVisible(); ver = { a, m: mesDeReferencia(a) }; modo = 'completa'; pintarCompleta(); }
    }
  }, { filtro: e => modo === 'completa' ? !!e.target.closest('.cp-grid') : modo === 'anio' ? !!e.target.closest('.anio-scroll') : false });

  // Tocar otra vez la pestaña Calendario: cierra la capa y vuelve al mes actual
  E.vistas.calendario = {
    pintar,
    raiz: () => { ver = { a: hoyA(), m: hoyM() }; if (modo !== 'mes') { modo = 'mes'; pantalla.hidden = true; pantalla.innerHTML = ''; document.body.classList.remove('con-pantalla'); } pintarMes(); window.scrollTo(0, 0); }
  };
  E.calendario = { nivel: () => modo, mes: () => ({ ...ver }), abrirCompleta, abrirAnio, cerrar: cerrarCapa };
})();
