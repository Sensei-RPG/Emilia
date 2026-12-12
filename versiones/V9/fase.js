// fase.js (V9): en qué fase del ciclo estás, dicho en palabras.   Ejemplo: «Día 22 · fase lútea».
//
// Es una FUNCIÓN PURA: recibe lo que ya calcula prediccion.js (E.pred) y devuelve un texto. No lee la pantalla,
// no toca la base de datos, no pide ningún dato nuevo y no guarda nada. Por eso se puede probar con Node.
//
//   Fase.de(E.pred, { fertil, perimenopausia })  ->  null  (no hay datos suficientes: no se enseña nada)
//                                                 ->  { clave, dia, nombre, titulo, lector, frase, aviso }
//
// Las cuatro fases (el día 1 del ciclo es el primer día de la regla):
//   menstrual   mientras dura la regla (E.pred.estado === 'enRegla')
//   folicular   desde que acaba la regla hasta unos días antes de la ovulación estimada
//   ovulatoria  el día de la ovulación estimada y el anterior y el siguiente (solo si «Mostrar ventana fértil» está activado)
//   lútea       desde entonces hasta la próxima regla
// El día de la ovulación sale de pred.proxima.ovulacion: es el MISMO dato que ya usan el anillo y los detalles de Hoy
// (y si hay una señal medida, como un test positivo o la temperatura, ya viene corregido).
//
// Lenguaje: siempre de estimación («suele», «puede»). Nada de diagnósticos ni de afirmaciones médicas.
const Fase = (() => {
  // Con menos ciclos completos que estos no se enseña la fase (no hay base para estimarla).
  // Un ciclo propio puesto a mano en Ajustes › Ciclo también vale como base.
  const MIN_CICLOS = 1;

  // Los textos viven aquí, juntos, para poder revisarlos de un vistazo. Ninguno nombra la fertilidad ni el embarazo.
  const FASES = {
    menstrual: { nombre: 'fase menstrual', frase: 'Durante la regla suele haber menos energía y puede haber molestias. Cada cuerpo es distinto.' },
    folicular: { nombre: 'fase folicular', frase: 'Tras la regla, la energía suele ir subiendo poco a poco. Cada cuerpo es distinto.' },
    ovulatoria: { nombre: 'fase ovulatoria', frase: 'Hacia estos días suele situarse la ovulación. Es solo una estimación y puede adelantarse o retrasarse.' },
    lutea: { nombre: 'fase lútea', frase: 'En esta fase puede haber más cansancio, hinchazón o cambios de ánimo, sobre todo hacia el final. Cada cuerpo es distinto.' }
  };

  // Fecha 'AAAA-MM-DD' -> número de día (en UTC, para que el cambio de hora no desplace nada)
  const aNum = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };
  const esFecha = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f);

  function de(pred, opc = {}) {
    // 1) Solo hay fase en un día «normal» o de regla. En embarazo, sin datos, con la regla muy atrasada
    //    o con retraso no se dice nada (Hoy ya explica esas situaciones con sus propias palabras).
    if (!pred || (pred.estado !== 'normal' && pred.estado !== 'enRegla')) return null;
    const dia = pred.diaCiclo;
    if (!Number.isInteger(dia) || dia < 1) return null;

    // 2) ¿Hay datos suficientes? Al menos un ciclo completo anotado, o un ciclo puesto a mano.
    const manual = !!(pred.explicacion && pred.explicacion.fuenteCiclo === 'manual');
    if (!(pred.nCiclos >= MIN_CICLOS) && !manual) return null;

    // 3) Necesito el día del ciclo en que se estima la ovulación; si falta cualquier dato, mejor no decir nada.
    const prox = pred.proxima;
    if (!esFecha(pred.ultimoInicio) || !prox || !esFecha(prox.ovulacion)) return null;
    const diaOv = aNum(prox.ovulacion) - aNum(pred.ultimoInicio) + 1;     // día del ciclo de la ovulación estimada
    if (!Number.isFinite(diaOv)) return null;

    // 4) Elegir la fase. El orden importa: primero la regla, luego la ovulación, luego antes y después de ella.
    const fertil = opc.fertil !== false;                                   // si no se dice nada, se asume activado (como en la app)
    let clave;
    if (pred.estado === 'enRegla') clave = 'menstrual';
    else if (fertil && Math.abs(dia - diaOv) <= 1) clave = 'ovulatoria';
    else if (dia < diaOv || (!fertil && dia === diaOv)) clave = 'folicular';
    else clave = 'lutea';
    // Con «Mostrar ventana fértil» desactivado la ovulación no se nombra en ningún sitio, y el día de la
    // ovulación cuenta como folicular (no existe la fase ovulatoria).

    // 5) Un aviso corto y honesto según lo fiable que sea la estimación
    const aviso = opc.perimenopausia ? 'En la perimenopausia los ciclos varían mucho: tómalo solo como orientación.'
      : pred.nCiclos < 3 ? 'Con pocos ciclos anotados es solo orientativo, y no es un diagnóstico.'
        : 'Es una estimación según tus ciclos, no un diagnóstico.';

    const f = FASES[clave];
    return {
      clave, dia, nombre: f.nombre, frase: f.frase, aviso,
      titulo: `Día ${dia} · ${f.nombre}`,       // lo que se ve
      lector: `Día ${dia}, ${f.nombre}`         // lo que lee VoiceOver (sin el punto medio «·»)
    };
  }

  return { de, FASES, MIN_CICLOS };
})();
if (typeof module !== 'undefined') module.exports = Fase;   // para poder probarlo con Node
