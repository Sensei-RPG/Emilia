// campos.js: qué se puede anotar cada día y cómo se muestran las relaciones (iconos).
// Para añadir una opción o una categoría nueva basta con editar la lista CAMPOS de abajo.
const Campos = (() => {
  //  tipo 'uno'    -> se elige una opción
  //  tipo 'varios' -> se eligen varias
  //  tipo 'numero' -> se escribe un número (min/max validan)  · tipo 'texto' -> texto libre
  //  tipo 'escala' -> un número entero de min a max con deslizador (el dolor de 0 a 10)
  //  Una opción puede llevar icono: { v: 'Protegidas', icono: 'protegida' }
  //  solo: 'peri' -> la categoría solo aparece con el modo perimenopausia activado
  const CAMPOS = [
    { id: 'regla', titulo: 'Regla', tipo: 'uno', abierto: true,
      opciones: ['Manchado', 'Ligero', 'Medio', 'Abundante'] },
    // V8: detalles que usan los médicos para valorar si un sangrado es abundante (coágulos y cuánto dura una protección)
    { id: 'sangrado', titulo: 'Detalles del sangrado', tipo: 'varios', opciones: [
      'Coágulos pequeños', 'Coágulos grandes', 'Cambio cada 1–2 horas', 'Cambio cada 3–4 horas', 'Doble protección', 'Cambio por la noche'] },
    { id: 'sexo', titulo: 'Relaciones y deseo', tipo: 'varios', opciones: [
      { v: 'Protegidas', icono: 'protegida' }, { v: 'Sin protección', icono: 'sinproteccion' },
      { v: 'Masturbación', icono: 'masturbacion' }, 'Deseo alto', 'Deseo bajo'] },
    // Orden de más a menos usado
    { id: 'anticonceptivo', titulo: 'Anticonceptivo', tipo: 'varios', opciones: [
      'Condón', 'Píldora', 'DIU', 'Implante', 'Anillo', 'Parche', 'Inyección',
      'Píldora de emergencia', 'Marcha atrás', 'Otro método'] },
    { id: 'animo', titulo: 'Ánimo', tipo: 'varios', opciones: [
      'Feliz', 'Tranquilidad', 'Con energía', 'Juguetona', 'Cambios de humor', 'Sensible', 'Irritabilidad',
      'Ansiedad', 'Tristeza', 'Desánimo', 'Culpa', 'Pensamientos obsesivos', 'Cansancio', 'Apatía',
      'Confusión', 'Autocrítica'] },
    { id: 'sintomas', titulo: 'Síntomas', tipo: 'varios', opciones: [
      'Todo bien', 'Cólicos', 'Dolor de cabeza', 'Migraña', 'Hinchazón', 'Pecho sensible', 'Acné',
      'Náuseas', 'Dolor de espalda', 'Antojos', 'Insomnio', 'Dolor abdominal', 'Fatiga', 'Mareos',
      'Picor vaginal', 'Sequedad vaginal', 'Escalofríos', 'Fiebre'] },
    // tipo 'escala' = un número entero de min a max que se elige con un deslizador (V8)
    { id: 'dolor', titulo: 'Dolor', tipo: 'escala', min: 0, max: 10 },
    { id: 'moco', titulo: 'Flujo vaginal', tipo: 'uno', opciones: [
      'Seco', 'Pegajoso', 'Cremoso', 'Acuoso', 'Clara de huevo', 'Inusual', 'Grumoso blanco', 'Grisáceo'] },
    { id: 'digestion', titulo: 'Digestión', tipo: 'varios', opciones: [
      'Normal', 'Estreñimiento', 'Diarrea', 'Gases', 'Acidez'] },
    { id: 'actividad', titulo: 'Actividad física', tipo: 'varios', opciones: [
      'No hice ejercicio', 'Caminar', 'Correr', 'Gimnasio', 'Yoga', 'Ciclismo', 'Natación',
      'Baile o aeróbic', 'Deportes de equipo'] },
    { id: 'test_ovulacion', titulo: 'Test de ovulación', tipo: 'uno', opciones: ['Negativo', 'Línea tenue', 'Positivo'] },
    { id: 'test_embarazo', titulo: 'Test de embarazo', tipo: 'uno', opciones: ['Negativo', 'Línea tenue', 'Positivo'] },
    { id: 'peri', titulo: 'Perimenopausia', tipo: 'varios', solo: 'peri', opciones: [
      'Sofocos', 'Sudores nocturnos', 'Palpitaciones', 'Niebla mental', 'Dolor articular',
      'Problemas de sueño', 'Menos deseo sexual', 'Sequedad vaginal', 'Piel o pelo secos'] },
    { id: 'otros', titulo: 'Otros', tipo: 'varios', opciones: [
      'Viaje', 'Estrés', 'Enfermedad o lesión', 'Alcohol', 'Cambio de rutina'] },
    // Los campos numéricos consecutivos se agrupan en una sola sección "Medidas y hábitos"
    { id: 'temperatura', titulo: 'Temperatura basal (°C)', tipo: 'numero', min: 34, max: 42 },
    { id: 'agua', titulo: 'Agua (vasos)', tipo: 'numero', min: 0, max: 30 },
    { id: 'sueno', titulo: 'Sueño (horas)', tipo: 'numero', min: 0, max: 24 },
    { id: 'peso', titulo: 'Peso (kg)', tipo: 'numero', min: 20, max: 300 },
    { id: 'notas', titulo: 'Notas', tipo: 'texto' }
  ];

  // Las opciones se normalizan a objetos { v, icono? }
  CAMPOS.forEach(c => { if (c.opciones) c.opciones = c.opciones.map(o => (typeof o === 'string' ? { v: o } : o)); });
  const porId = {}; CAMPOS.forEach(c => { porId[c.id] = c; });
  const total = CAMPOS.reduce((n, c) => n + (c.opciones ? c.opciones.length : 0), 0);

  // ---------- migración de datos de versiones anteriores ----------
  // v4/v5 guardaban "sexo" como texto suelto y "Píldora tomada" en anticonceptivo.
  function normalizarDia(reg) {
    const r = JSON.parse(JSON.stringify(reg));
    let cambio = false;
    if (typeof r.sexo === 'string') { r.sexo = [r.sexo]; cambio = true; }
    if (Array.isArray(r.anticonceptivo) && r.anticonceptivo.includes('Píldora tomada')) {
      r.anticonceptivo = [...new Set(r.anticonceptivo.map(x => (x === 'Píldora tomada' ? 'Píldora' : x)))];
      cambio = true;
    }
    return { reg: r, cambio };
  }

  // ---------- limpieza de datos que vienen de fuera (copia de seguridad) ----------
  const FECHA = /^\d{4}-\d{2}-\d{2}$/;
  function fechaValida(f) {
    if (typeof f !== 'string' || !FECHA.test(f)) return false;
    const [a, m, d] = f.split('-').map(Number);
    const x = new Date(Date.UTC(a, m - 1, d));
    return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
  }
  // Devuelve un registro limpio (solo campos conocidos y con el tipo correcto) o null si no vale
  function sanearDia(reg) {
    if (!reg || typeof reg !== 'object' || !fechaValida(reg.fecha)) return null;
    const n = normalizarDia(reg).reg;
    const out = { fecha: n.fecha };
    const texto = (t, max) => typeof t === 'string' && t.length > 0 && t.length <= max;
    CAMPOS.forEach(c => {
      const v = n[c.id];
      if (v === undefined || v === null) return;
      if (c.tipo === 'uno' && texto(v, 40)) out[c.id] = v;
      else if (c.tipo === 'varios' && Array.isArray(v)) {
        const l = v.filter(x => texto(x, 40)).slice(0, 40);
        if (l.length) out[c.id] = l;
      } else if (c.tipo === 'numero' && typeof v === 'number' && isFinite(v) && v >= c.min && v <= c.max) out[c.id] = v;
      else if (c.tipo === 'escala' && Number.isInteger(v) && v >= c.min && v <= c.max) out[c.id] = v;
      else if (c.tipo === 'texto' && texto(v, 5000)) out[c.id] = v;
    });
    return out;
  }

  // ---------- iconos de las relaciones ----------
  // Los dibujos (símbolos SVG) están en index.html; aquí solo se elige cuál mostrar.
  const ICONO_DE = { 'Protegidas': 'protegida', 'Sin protección': 'sinproteccion', 'Masturbación': 'masturbacion' };
  const ETIQUETA = { protegida: 'Relaciones protegidas', sinproteccion: 'Relaciones sin protección', masturbacion: 'Masturbación' };
  const icono = (id, clase = '') => `<svg class="ic ${clase}" aria-hidden="true" focusable="false"><use href="#i-${id}"/></svg>`;
  // Iconos que lleva un día en el calendario (en el orden de la lista de opciones)
  function iconosDia(reg) {
    const s = Array.isArray(reg.sexo) ? reg.sexo : (typeof reg.sexo === 'string' ? [reg.sexo] : []);
    return porId.sexo.opciones.map(o => o.v).filter(v => s.includes(v) && ICONO_DE[v]).map(v => ICONO_DE[v]);
  }

  // ---------- personalizar el registro (V7) ----------
  // Las preferencias de la usuaria (qué se ve y en qué orden) se guardan en UN ajuste llamado "personal":
  //   { ordenCats: [ids], catsOcultas: [ids], abiertas: { idCat: true|false }, opcOrden: { idCat: [valores] },
  //     opcOcultas: { idCat: [valores] }, opcPropias: { idCat: [textos] } }
  // Ocultar NO borra datos: un día que ya tiene algo en una categoría u opción oculta lo sigue mostrando.

  // "Unidades" = lo que la usuaria ve como categorías. Los campos numéricos forman una sola: "Medidas y hábitos".
  const UNIDADES = [];
  CAMPOS.forEach(c => {
    if (c.tipo === 'numero') {
      let m = UNIDADES.find(u => u.id === 'medidas');
      if (!m) { m = { id: 'medidas', titulo: 'Medidas y hábitos', tipo: 'medidas', campos: [] }; UNIDADES.push(m); }
      m.campos.push(c);
    } else UNIDADES.push({ id: c.id, titulo: c.titulo, tipo: c.tipo === 'texto' ? 'texto' : c.tipo === 'escala' ? 'escala' : 'chips', campo: c, solo: c.solo, fija: c.id === 'regla' });
  });
  const unidadPorId = {}; UNIDADES.forEach(u => { unidadPorId[u.id] = u; });
  // 'Regla' no se oculta ni se cambia: la app la usa para calcular tu ciclo
  const puedeAnadir = u => u.tipo === 'chips' && !u.fija;
  const tieneOpciones = u => (u.tipo === 'chips' && !u.fija) || u.tipo === 'medidas';
  const MAX_PROPIAS = 30, MAX_TEXTO = 30;

  // ¿La categoría aparece ABIERTA al anotar un día? Es una preferencia por categoría (prefs.abiertas[id] = true/false).
  // Sin preferencia manda el valor de fábrica (solo 'Regla' viene abierta). 'Cerrada' no es 'oculta': sigue ahí, plegada,
  // y se abre sola si ese día ya tiene algo anotado en ella.
  function estaAbierta(u, prefs) {
    const a = prefs && prefs.abiertas;
    if (a && typeof a[u.id] === 'boolean') return a[u.id];
    return !!(u.campo && u.campo.abierto);
  }

  const textos = x => (Array.isArray(x) ? x.filter(s => typeof s === 'string' && s.length > 0 && s.length <= 40) : []);
  // Ordena 'base' según 'orden' (los que no estén en 'orden' se añaden al final, en su orden normal)
  function ordenar(base, orden) {
    const existe = new Set(base), out = [];
    textos(orden).forEach(k => { if (existe.has(k) && !out.includes(k)) out.push(k); });
    base.forEach(k => { if (!out.includes(k)) out.push(k); });
    return out;
  }

  // Todas las categorías, ya ordenadas, con su estado: [{ u, oculta }]
  function unidadesEfectivas(prefs) {
    const p = prefs || {}, ocultas = new Set(textos(p.catsOcultas));
    return ordenar(UNIDADES.map(u => u.id), p.ordenCats).map(id => ({ u: unidadPorId[id], oculta: !unidadPorId[id].fija && ocultas.has(id) }));
  }

  // Opciones de una categoría, ordenadas e incluyendo las ocultas y las propias: [{ v, t, icono?, propia?, oculta }]
  function opcionesEfectivas(u, prefs) {
    const p = prefs || {};
    let base;
    if (u.tipo === 'medidas') base = u.campos.map(c => ({ v: c.id, t: c.titulo }));
    else if (u.tipo === 'chips') {
      base = u.campo.opciones.map(o => ({ v: o.v, t: o.v, icono: o.icono }));
      if (puedeAnadir(u)) textos(p.opcPropias && p.opcPropias[u.id]).forEach(v => { if (!base.some(o => o.v === v)) base.push({ v, t: v, propia: true }); });
    } else return [];
    const ocultas = new Set(u.fija ? [] : textos(p.opcOcultas && p.opcOcultas[u.id]));
    const porV = {}; base.forEach(o => { porV[o.v] = o; });
    return ordenar(base.map(o => o.v), p.opcOrden && p.opcOrden[u.id]).map(v => ({ ...porV[v], oculta: ocultas.has(v) }));
  }

  // '' si el texto sirve como opción propia nueva; si no, el motivo
  function validarPropia(texto, u, prefs) {
    const t = typeof texto === 'string' ? texto.trim() : '';
    if (!puedeAnadir(u)) return 'En esta categoría no se pueden añadir opciones.';
    if (!t) return 'Escribe el nombre de la opción.';
    if (t.length > MAX_TEXTO) return `Máximo ${MAX_TEXTO} caracteres.`;
    const propias = textos(prefs && prefs.opcPropias && prefs.opcPropias[u.id]);
    if (propias.length >= MAX_PROPIAS) return `Máximo ${MAX_PROPIAS} opciones propias por categoría.`;
    if (opcionesEfectivas(u, prefs).some(o => o.v.toLowerCase() === t.toLowerCase())) return 'Ya existe una opción con ese nombre.';
    return '';
  }

  // Limpia unas preferencias que vienen de fuera (copia de seguridad): solo ids conocidos, textos válidos
  function sanearPrefs(x) {
    const a = x && typeof x === 'object' ? x : {}, out = {};
    const ids = textos(a.ordenCats).filter(id => unidadPorId[id]);
    if (ids.length) out.ordenCats = [...new Set(ids)];
    const co = textos(a.catsOcultas).filter(id => unidadPorId[id] && !unidadPorId[id].fija);
    if (co.length) out.catsOcultas = [...new Set(co)];
    if (a.abiertas && typeof a.abiertas === 'object') {
      const ab = {};
      Object.keys(a.abiertas).forEach(id => { if (unidadPorId[id] && typeof a.abiertas[id] === 'boolean') ab[id] = a.abiertas[id]; });
      if (Object.keys(ab).length) out.abiertas = ab;
    }
    ['opcOrden', 'opcOcultas', 'opcPropias'].forEach(k => {
      const src = a[k];
      if (!src || typeof src !== 'object') return;
      const res = {};
      Object.keys(src).forEach(id => {
        const u = unidadPorId[id];
        if (!u || !tieneOpciones(u) || (k === 'opcPropias' && !puedeAnadir(u))) return;
        let l = textos(src[id]).slice(0, 100);
        if (k === 'opcPropias') l = l.filter(t => t.length <= MAX_TEXTO && t.trim() === t).slice(0, MAX_PROPIAS);
        l = [...new Set(l)];
        if (l.length) res[id] = l;
      });
      if (Object.keys(res).length) out[k] = res;
    });
    return out;
  }

  return { CAMPOS, porId, total, normalizarDia, sanearDia, fechaValida, icono, iconosDia, ICONO_DE, ETIQUETA,
    UNIDADES, unidadPorId, puedeAnadir, tieneOpciones, unidadesEfectivas, opcionesEfectivas, validarPropia, sanearPrefs, estaAbierta };
})();
if (typeof module !== 'undefined') module.exports = Campos;
