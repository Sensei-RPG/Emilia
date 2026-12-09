// calendario.js: pestaña "Calendario". Cuadrícula del mes + leyenda.
// Cada celda la dibuja E.botonDia (en ui.js), que decide colores y los iconos de corazón.
(() => {
  const { $, MESES } = E;
  const raiz = $('v-calendario');
  const h0 = new Date();
  let ver = { a: h0.getFullYear(), m: h0.getMonth() };       // mes que se está viendo (m de 0 a 11)

  function pintar() {
    const { a, m } = ver;
    const huecos = (new Date(a, m, 1).getDay() + 6) % 7;      // la semana empieza en lunes
    const ultimo = new Date(a, m + 1, 0).getDate();
    let celdas = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span class="dsem">${d}</span>`).join('') + '<span></span>'.repeat(huecos);
    for (let d = 1; d <= ultimo; d++) celdas += E.botonDia(E.clave(a, m, d), d);

    const fertil = E.ajustes.fertil && !E.emb;
    raiz.innerHTML = `
      <h1>Calendario</h1>
      <div class="mes">
        <button class="nav" id="cal-ant" aria-label="Mes anterior">‹</button>
        <h2 id="titulo-mes" aria-live="polite">${MESES[m][0].toUpperCase()}${MESES[m].slice(1)} ${a}</h2>
        <button class="nav" id="cal-sig" aria-label="Mes siguiente">›</button>
      </div>
      <div class="cuadricula" id="cuadricula">${celdas}</div>
      <button class="ir-hoy" id="cal-hoy">Ir a hoy</button>
      <ul class="leyenda">
        <li><span class="sw regla"></span>Regla</li>
        <li><span class="sw prevista"></span>Regla prevista</li>
        ${fertil ? '<li><span class="sw fertil"></span>Ventana fértil</li><li><span class="sw ovulacion"></span>Ovulación</li>' : ''}
        <li>${Campos.icono('protegida')}Relaciones protegidas</li>
        <li>${Campos.icono('sinproteccion')}Sin protección</li>
        <li>${Campos.icono('masturbacion')}Masturbación</li>
      </ul>
      <div class="btns" style="margin-top:20px">
        <button class="btn" id="cal-regla">Anotar una regla pasada</button>
        <button class="btn" id="cal-varias">Añadir varias reglas de golpe</button>
      </div>
      <p class="note">Toca un día para anotar cómo te sientes.</p>`;
  }

  function mover(delta) {
    const f = new Date(ver.a, ver.m + delta, 1);
    ver = { a: f.getFullYear(), m: f.getMonth() };
    pintar();
  }

  raiz.addEventListener('click', e => {
    const dia = e.target.closest('.dia');
    if (dia) { E.registro.abrir(dia.dataset.fecha); return; }
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (id === 'cal-ant') mover(-1);
    else if (id === 'cal-sig') mover(1);
    else if (id === 'cal-hoy') { const h = new Date(); ver = { a: h.getFullYear(), m: h.getMonth() }; pintar(); }
    else if (id === 'cal-regla') E.registro.abrirRegla();
    else if (id === 'cal-varias') E.reglas.abrirVarias();
  });

  E.vistas.calendario = { pintar };
})();
