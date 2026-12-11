// ui.js: estado compartido y utilidades. Todas las pantallas leen de E y se repintan con E.refrescar().
// Flujo de datos (igual que en la v4, ahora con varias pantallas):
//   base de datos --E.cargar()--> E.dias / E.ajustes --E.calcular()--> E.pred / E.hist / E.emb --> cada pantalla pinta
// Ninguna pantalla guarda datos "por su cuenta": escribe en BD y llama a E.refrescar().
const E = (() => {
  const U = Prediccion.util;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const FALLO = 'No se pudo acceder al almacenamiento del iPhone. Cierra la app del todo y vuelve a abrirla.';
  // Ajustes por defecto (lo que no esté guardado usa estos valores)
  const DEFECTO = {
    fertil: true,            // mostrar ventana fértil y ovulación
    embVisible: true,        // mostrar la opción de modo embarazo
    periVisible: true,       // mostrar la opción de modo perimenopausia
    cicloManual: null,       // duración fija del ciclo (null = automática)
    reglaManual: null,       // duración fija de la regla (null = automática)
    lutea: 14,               // días entre ovulación y regla
    embarazo: null,          // { fur: 'AAAA-MM-DD' } mientras dura el modo embarazo
    embarazos: [],           // historial de embarazos terminados
    perimenopausia: false,
    ultimaCopia: null,       // fecha de la última copia de seguridad
    tema: 'auto',            // 'auto' (el del iPhone), 'claro' u 'oscuro'
    personal: {},            // qué categorías/opciones del registro se ven, en qué orden y cuáles abren desplegadas (ver campos.js)
    huecosOk: [],            // huecos entre reglas que la usuaria ya revisó (fecha de inicio del ciclo): no se vuelven a preguntar
    recordatorios: { regla: true, ovulacion: true, hora: '09:00', titulos: 'neutro' }   // avisos del archivo de calendario (.ics)
  };

  // vistas: las 4 pestañas.  paginas: las "ventanas" dentro de Ajustes (cada archivo registra la suya).
  const e = { MESES, MES_CORTO, DEFECTO, FALLO, dias: {}, ajustes: { ...DEFECTO }, pred: null, hist: null, emb: null, vista: 'hoy', vistas: {}, paginas: {} };
  const pad = n => String(n).padStart(2, '0');

  e.$ = id => document.getElementById(id);
  e.esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Las fechas son texto "AAAA-MM-DD", sin hora ni zona horaria (así no se desplazan nunca). El mes va de 0 a 11.
  e.clave = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`;
  e.hoy = () => { const h = new Date(); return e.clave(h.getFullYear(), h.getMonth(), h.getDate()); };
  e.suma = (f, n) => U.aFecha(U.aNum(f) + n);
  e.dif = (f1, f2) => U.aNum(f2) - U.aNum(f1);
  e.partes = f => f.split('-').map(Number);
  e.corta = f => { const [, m, d] = e.partes(f); return `${d} ${MES_CORTO[m - 1]}`; };
  e.rango = (f1, f2) => {
    const [, m1, d1] = e.partes(f1), [, m2, d2] = e.partes(f2);
    return m1 === m2 ? `${d1}–${d2} ${MES_CORTO[m1 - 1]}` : `${e.corta(f1)} – ${e.corta(f2)}`;
  };
  // "entre el 2 y el 6 dic": un rango de fechas escrito en lenguaje normal (las predicciones son rangos, no un día exacto)
  e.entre = (f1, f2) => {
    const [, m1, d1] = e.partes(f1), [, m2, d2] = e.partes(f2);
    return m1 === m2 ? `entre el ${d1} y el ${d2} ${MES_CORTO[m1 - 1]}` : `entre el ${e.corta(f1)} y el ${e.corta(f2)}`;
  };
  e.nDias = n => `${n} ${n === 1 ? 'día' : 'días'}`;
  e.num = (x, dec = 1) => (Math.round(x * 10 ** dec) / 10 ** dec).toString().replace('.', ',');
  e.diaLargo = f => {
    const [a, m, d] = e.partes(f);
    const t = new Date(a, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return t[0].toUpperCase() + t.slice(1);
  };
  // Tema: 'auto' no pone nada (manda el iPhone); 'claro'/'oscuro' fuerzan los colores con <html data-tema="...">.
  // Además se copia en localStorage para que el script de index.html lo aplique ANTES de pintar y no haya parpadeo.
  e.aplicarTema = tema => {
    const t = tema === 'claro' || tema === 'oscuro' ? tema : 'auto';
    if (t === 'auto') document.documentElement.removeAttribute('data-tema'); else document.documentElement.dataset.tema = t;
    try { localStorage.setItem('emilia-tema', t); } catch (err) { /* sin almacenamiento: solo se pierde el anti-parpadeo */ }
  };
  e.avisar = texto => { const el = e.$('aviso'); el.textContent = texto; el.hidden = !texto; };

  // ---------- leer todo de la base de datos ----------
  e.cargar = async () => {
    let todos = [], aj = {};
    try { todos = await BD.listarTodos(); aj = await BD.todosAjustes(); e.avisar(''); } catch (err) { e.avisar(FALLO); }
    const migrar = [];
    e.dias = {};
    todos.forEach(r => {
      const n = Campos.normalizarDia(r);          // datos de versiones anteriores -> formato actual
      e.dias[r.fecha] = n.reg;
      if (n.cambio) migrar.push(n.reg);
    });
    e.ajustes = { ...DEFECTO, ...aj };
    e.aplicarTema(e.ajustes.tema);
    if (migrar.length) { try { await BD.guardarVarios(migrar); } catch (err) { /* se reintentará en la próxima carga */ } }
    e.calcular();
  };

  // ---------- calcular predicciones con lo que hay en memoria ----------
  let precisionCache = null;
  // La prueba de precisión es la parte más "pesada" (recalcula el pasado): se hace una vez por cambio de datos y solo si alguien la pide
  e.precision = () => precisionCache || (precisionCache = Prediccion.precision(Object.values(e.dias), e.hoy(), e.opc));
  e.calcular = () => {
    const aj = e.ajustes, hoy = e.hoy(), lista = Object.values(e.dias);
    const opc = { ciclo: aj.cicloManual || undefined, regla: aj.reglaManual || undefined, lutea: aj.lutea || 14, perimenopausia: !!aj.perimenopausia, huecosOk: aj.huecosOk || [] };
    e.opc = opc;
    precisionCache = null;
    e.hist = Prediccion.historial(lista, hoy, opc);
    e.emb = aj.embarazo ? Prediccion.embarazo(aj.embarazo.fur, hoy) : null;
    if (e.emb) {
      e.pred = { estado: 'embarazo', nCiclos: 0, marcas: {} };      // durante el embarazo no se predice la regla
    } else {
      const p = Prediccion.calcular(lista, hoy, opc);
      if (!aj.fertil && p.marcas) Object.keys(p.marcas).forEach(f => { if (p.marcas[f] !== 'prevista') delete p.marcas[f]; });
      e.pred = p;
    }
  };

  // Todo lo que hay que saber de un día para dibujarlo (lo usan el calendario en sus 3 tamaños y la tira semanal)
  e.estadoDia = f => {
    const r = e.dias[f], regla = !!(r && r.regla);
    const m = e.pred && e.pred.marcas && e.pred.marcas[f], det = e.pred && e.pred.detalle && e.pred.detalle[f];
    return {
      fecha: f, hoy: f === e.hoy(), regla, anotado: !!(r && Object.keys(r).some(k => k !== 'fecha' && k !== 'regla')),
      marca: m && !regla ? m : null,                        // predicción: fértil, ovulación o regla prevista (nunca sobre una regla anotada)
      k: det ? det.k : 0, ini: det && det.ini, fin: det && det.fin, nivel: det && det.nivel,
      iconos: r ? Campos.iconosDia(r) : []
    };
  };
  // Tamaño del "hueco" de un extremo de la regla prevista: más margen de error = más hueco (de 0,22 a 0,62 de la celda)
  e.hueco = m => Math.min(0.62, 0.14 + 0.08 * m);
  // Cuanto más lejos está la predicción, más tenue (1 = el próximo ciclo; mínimo 0,55)
  e.lejos = k => Math.max(0.55, 1 - 0.09 * (k - 1));
  e.estiloPrevista = st => {
    if (!st.marca || !st.k) return '';
    const v = [];
    if (st.k > 1) v.push(`--lejos:${e.lejos(st.k).toFixed(2)}`);
    if (st.marca === 'prevista' && st.ini) v.push(`--h-ini:${e.hueco(st.ini).toFixed(2)}`);
    if (st.marca === 'prevista' && st.fin) v.push(`--h-fin:${e.hueco(st.fin).toFixed(2)}`);
    return v.length ? ` style="${v.join(';')}"` : '';
  };

  // Clases CSS e iconos de un día (los usan el calendario y la tira semanal)
  e.botonDia = (f, texto, extraClases = '', base = 'dia') => {
    const st = e.estadoDia(f), r = e.dias[f], c = [base];
    if (st.hoy) c.push('hoy');
    if (st.regla) c.push('regla');
    if (st.anotado) c.push('anotado');
    if (st.marca) c.push(st.marca);
    if (st.marca === 'prevista' && st.ini) c.push('ext-ini');
    if (st.marca === 'prevista' && st.fin) c.push('ext-fin');
    const [, mes, d] = e.partes(f);
    const pred = st.marca === 'prevista' ? ', regla prevista' : st.marca === 'fertil' ? ', día fértil estimado' : st.marca === 'ovulacion' ? ', ovulación estimada' : '';
    const etiqueta = `${d} de ${MESES[mes - 1]}${r ? ', con datos' : ''}${st.iconos.length ? ', ' + st.iconos.map(i => Campos.ETIQUETA[i]).join(', ') : ''}${pred}`;
    return `<button class="${c.join(' ')} ${extraClases}" data-fecha="${f}" aria-label="${etiqueta}"${e.estiloPrevista(st)}><span class="n">${d}</span>` +
      (st.iconos.length ? `<span class="ics">${st.iconos.map(i => Campos.icono(i)).join('')}</span>` : '') + '</button>';
  };

  // ---------- repintar ----------
  e.pintar = () => { Object.values(e.vistas).forEach(v => v.pintar()); };
  let turno = 0;
  e.refrescar = async () => {
    const mio = ++turno;
    await e.cargar();
    if (mio !== turno) return;                         // llegó una carga más reciente: esta se descarta
    e.pintar();
  };
  e.guardarAjuste = async (clave, valor) => {
    try { await BD.setAjuste(clave, valor); } catch (err) { e.avisar(FALLO); return; }
    e.ajustes[clave] = valor;
    if (clave === 'tema') e.aplicarTema(valor);
    e.calcular();
    e.pintar();
  };

  // ---------- navegación entre pantallas ----------
  e.irA = vista => {
    e.vista = vista;
    document.querySelectorAll('.vista').forEach(s => { s.hidden = s.id !== 'v-' + vista; });
    document.querySelectorAll('.tab').forEach(b => {
      if (b.dataset.vista === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
  };
  return e;
})();
