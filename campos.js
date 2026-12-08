// campos.js: qué se puede anotar cada día y cómo se muestran las relaciones (iconos).
// Para añadir una opción o una categoría nueva basta con editar la lista CAMPOS de abajo.
const Campos = (() => {
  //  tipo 'uno'    -> se elige una opción
  //  tipo 'varios' -> se eligen varias
  //  tipo 'numero' -> se escribe un número (min/max validan)  · tipo 'texto' -> texto libre
  //  Una opción puede llevar icono: { v: 'Protegidas', icono: 'protegida' }
  //  solo: 'peri' -> la categoría solo aparece con el modo perimenopausia activado
  const CAMPOS = [
    { id: 'regla', titulo: 'Regla', tipo: 'uno', abierto: true,
      opciones: ['Manchado', 'Ligero', 'Medio', 'Abundante'] },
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

  return { CAMPOS, porId, total, normalizarDia, sanearDia, fechaValida, icono, iconosDia, ICONO_DE, ETIQUETA };
})();
if (typeof module !== 'undefined') module.exports = Campos;
