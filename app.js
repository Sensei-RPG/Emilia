// app.js: la pantalla (calendario y formulario del día).
// Regla de oro: la pantalla nunca guarda datos por su cuenta. Escribe en BD, lee de BD y se repinta.
(() => {
  const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const DIAS_SEMANA = ['L','M','X','J','V','S','D'];

  // Qué se puede anotar cada día. Para añadir un campo nuevo basta con añadir una línea aquí.
  //  tipo 'uno': se elige una opción · 'varios': se eligen varias · 'numero' y 'texto': se escribe
  const CAMPOS = [
    { id: 'regla',          titulo: 'Regla',                  tipo: 'uno',    opciones: ['Manchado','Ligero','Medio','Abundante'] },
    { id: 'animo',          titulo: 'Ánimo',                  tipo: 'varios', opciones: ['Feliz','Tranquilidad','Sensible','Irritabilidad','Ansiedad','Tristeza','Con energía','Cansancio'] },
    { id: 'sintomas',       titulo: 'Síntomas',               tipo: 'varios', opciones: ['Cólicos','Dolor de cabeza','Hinchazón','Pecho sensible','Acné','Náuseas','Dolor de espalda','Antojos','Insomnio'] },
    { id: 'moco',           titulo: 'Flujo vaginal',          tipo: 'uno',    opciones: ['Seco','Pegajoso','Cremoso','Acuoso','Clara de huevo'] },
    { id: 'sexo',           titulo: 'Relaciones sexuales',    tipo: 'uno',    opciones: ['Protegidas','Sin protección'] },
    { id: 'anticonceptivo', titulo: 'Anticonceptivo',         tipo: 'varios', opciones: ['Píldora tomada','Otro método'] },
    { id: 'temperatura',    titulo: 'Temperatura basal (°C)', tipo: 'numero' },
    { id: 'notas',          titulo: 'Notas',                  tipo: 'texto' }
  ];

  const FALLO = 'No se pudo acceder al almacenamiento del iPhone. Cierra la app del todo y vuelve a abrirla.';
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  // Las fechas son texto "AAAA-MM-DD", sin hora ni zona horaria (así no se desplazan nunca). El mes va de 0 a 11.
  const clave = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`;
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const ahora = new Date();
  let vista = { a: ahora.getFullYear(), m: ahora.getMonth() };  // mes que se está viendo
  let datosMes = {};      // registros del mes visible, por fecha
  let editando = null;    // día abierto en el formulario: { fecha, reg }
  let turno = 0;          // evita que una respuesta lenta pise a otra más reciente

  function avisar(texto) { $('aviso').textContent = texto; $('aviso').hidden = !texto; }

  // 1) LEER: pide a la base de datos los días del mes y luego pinta
  async function cargarMes() {
    const mio = ++turno;
    const { a, m } = vista;
    let lista = [];
    try {
      const ultimo = new Date(a, m + 1, 0).getDate();
      lista = await BD.listarRango(clave(a, m, 1), clave(a, m, ultimo));
      avisar('');
    } catch (e) { avisar(FALLO); }
    if (mio !== turno) return;
    datosMes = {};
    lista.forEach(r => { datosMes[r.fecha] = r; });
    pintarMes();
  }

  // 2) PINTAR: dibuja la cuadrícula del mes a partir de datosMes
  function pintarMes() {
    const { a, m } = vista;
    const h = new Date();
    const claveHoy = clave(h.getFullYear(), h.getMonth(), h.getDate());
    const huecos = (new Date(a, m, 1).getDay() + 6) % 7;      // la semana empieza en lunes
    const ultimo = new Date(a, m + 1, 0).getDate();
    $('titulo-mes').textContent = `${MESES[m][0].toUpperCase()}${MESES[m].slice(1)} ${a}`;

    let html = DIAS_SEMANA.map(d => `<span class="dsem">${d}</span>`).join('') + '<span></span>'.repeat(huecos);
    for (let d = 1; d <= ultimo; d++) {
      const f = clave(a, m, d);
      const r = datosMes[f];
      const clases = ['dia'];
      if (f === claveHoy) clases.push('hoy');
      if (r && r.regla) clases.push('regla');                                   // día con regla: círculo relleno
      if (r && Object.keys(r).some(k => k !== 'fecha' && k !== 'regla')) clases.push('anotado');  // otros datos: punto
      html += `<button class="${clases.join(' ')}" data-fecha="${f}" aria-label="${d} de ${MESES[m]}${r ? ', con datos' : ''}">${d}</button>`;
    }
    $('cuadricula').innerHTML = html;
  }

  // 3) ABRIR UN DÍA: lee su registro y dibuja el formulario
  async function abrirDia(fecha) {
    let reg;
    try { reg = await BD.leerDia(fecha); } catch (e) { avisar(FALLO); return; }
    editando = { fecha, reg: reg ? JSON.parse(JSON.stringify(reg)) : { fecha } };   // copia para editar
    const [a, m, d] = fecha.split('-').map(Number);
    const titulo = new Date(a, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    $('hoja-titulo').textContent = titulo[0].toUpperCase() + titulo.slice(1);
    pintarFormulario();
    $('campos').scrollTop = 0;
    $('fondo').hidden = false;
    $('hoja').hidden = false;
  }

  function cerrarHoja() { $('fondo').hidden = true; $('hoja').hidden = true; editando = null; }

  // El formulario se genera a partir de CAMPOS
  function pintarFormulario() {
    const reg = editando.reg;
    $('campos').innerHTML = CAMPOS.map(c => {
      if (c.tipo === 'uno' || c.tipo === 'varios') {
        const sel = c.tipo === 'uno' ? [reg[c.id]] : (reg[c.id] || []);
        const chips = c.opciones.map(o =>
          `<button type="button" class="chip" aria-pressed="${sel.includes(o)}" data-campo="${c.id}" data-valor="${o}">${o}</button>`).join('');
        return `<fieldset><legend>${c.titulo}</legend><div class="chips">${chips}</div></fieldset>`;
      }
      if (c.tipo === 'numero')
        return `<label class="campo">${c.titulo}<input type="text" inputmode="decimal" data-tipo="numero" data-campo="${c.id}" value="${reg[c.id] ?? ''}"></label>`;
      return `<label class="campo">${c.titulo}<textarea rows="3" data-campo="${c.id}">${esc(reg[c.id] || '')}</textarea></label>`;
    }).join('');
  }

  // Al tocar una opción: se cambia en la copia que se está editando (todavía NO se guarda en la base de datos)
  $('campos').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip || !editando) return;
    const campo = CAMPOS.find(c => c.id === chip.dataset.campo);
    const valor = chip.dataset.valor;
    const reg = editando.reg;
    if (campo.tipo === 'uno') {
      if (reg[campo.id] === valor) delete reg[campo.id]; else reg[campo.id] = valor;
    } else {
      const lista = reg[campo.id] || [];
      const i = lista.indexOf(valor);
      if (i >= 0) lista.splice(i, 1); else lista.push(valor);
      if (lista.length) reg[campo.id] = lista; else delete reg[campo.id];
    }
    const sel = campo.tipo === 'uno' ? [reg[campo.id]] : (reg[campo.id] || []);
    $('campos').querySelectorAll(`.chip[data-campo="${campo.id}"]`)
      .forEach(b => b.setAttribute('aria-pressed', String(sel.includes(b.dataset.valor))));
  });

  $('campos').addEventListener('input', e => {
    const id = e.target.dataset.campo;
    if (!id || !editando) return;
    const reg = editando.reg;
    const texto = e.target.value.trim();
    if (e.target.dataset.tipo === 'numero') {
      const n = parseFloat(texto.replace(',', '.'));
      if (isNaN(n)) delete reg[id]; else reg[id] = n;
    } else if (texto) reg[id] = e.target.value; else delete reg[id];
  });

  // 4) GUARDAR: ahora sí se escribe en la base de datos. Un día vacío se borra para no acumular basura.
  $('guardar').addEventListener('click', async () => {
    if (!editando) return;
    const reg = editando.reg;
    const vacio = Object.keys(reg).every(k => k === 'fecha');
    try { if (vacio) await BD.borrarDia(reg.fecha); else await BD.guardarDia(reg); }
    catch (e) { cerrarHoja(); avisar(FALLO); return; }
    cerrarHoja();
    await cargarMes();   // la pantalla se repinta leyendo de nuevo la base de datos
  });

  $('borrar').addEventListener('click', async () => {
    if (!editando || !confirm('¿Borrar todo lo anotado este día?')) return;
    try { await BD.borrarDia(editando.fecha); }
    catch (e) { cerrarHoja(); avisar(FALLO); return; }
    cerrarHoja();
    await cargarMes();
  });

  function moverMes(delta) {
    const f = new Date(vista.a, vista.m + delta, 1);
    vista = { a: f.getFullYear(), m: f.getMonth() };
    cargarMes();
  }
  $('ant').onclick = () => moverMes(-1);
  $('sig').onclick = () => moverMes(1);
  $('ir-hoy').onclick = () => { const h = new Date(); vista = { a: h.getFullYear(), m: h.getMonth() }; cargarMes(); };
  $('cuadricula').addEventListener('click', e => { const b = e.target.closest('.dia'); if (b) abrirDia(b.dataset.fecha); });
  $('cerrar').onclick = cerrarHoja;
  $('fondo').onclick = cerrarHoja;

  // Service worker (modo sin conexión), como en la fase 1
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

  cargarMes();
})();
