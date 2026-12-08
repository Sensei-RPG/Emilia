// prediccion.js: el "cerebro" de la app. Recibe los días anotados y devuelve predicciones.
// No toca la pantalla ni la base de datos: entran datos, salen números (por eso es fácil de probar).
const Prediccion = (() => {
  const DEFECTO = { ciclo: 28, regla: 5, lutea: 14, incertidumbre: 3 };
  const PESO_ANTIGUEDAD = 0.8;  // cada ciclo anterior pesa un 80% de lo que pesa el siguiente más reciente
  const MAX_CICLOS = 6;         // solo se miran los últimos 6 ciclos válidos
  const CICLO_MIN = 18, CICLO_MAX = 60;   // fuera de este rango se considera un hueco de anotación, no un ciclo

  // Fechas: texto "AAAA-MM-DD" <-> número de día. Se cuenta en UTC para que el cambio de hora no desplace días.
  const aNum = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };
  const aFecha = n => { const x = new Date(n * 86400000); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`; };

  // Paso 1: de los días anotados a "reglas" (inicio y fin).
  // Días de regla separados por 3 días o menos forman una misma regla (a veces se olvida anotar un día).
  // El "Manchado" no cuenta como inicio ni como fin, y una racha solo de manchado se ignora.
  function detectarReglas(dias) {
    const marcados = dias.filter(d => d.regla).map(d => ({ n: aNum(d.fecha), flujo: d.regla })).sort((a, b) => a.n - b.n);
    const rachas = [];
    let racha = [];
    marcados.forEach(d => {
      if (racha.length && d.n - racha[racha.length - 1].n > 3) { rachas.push(racha); racha = []; }
      racha.push(d);
    });
    if (racha.length) rachas.push(racha);
    return rachas.map(r => r.filter(d => d.flujo !== 'Manchado')).filter(r => r.length)
      .map(r => ({ inicio: r[0].n, fin: r[r.length - 1].n }));
  }

  function calcular(dias, hoyFecha) {
    const hoy = aNum(hoyFecha);
    const reglas = detectarReglas(dias).filter(r => r.inicio <= hoy);
    if (!reglas.length) return { estado: 'sinDatos', nCiclos: 0, marcas: {} };
    const ultima = reglas[reglas.length - 1];
    const diaCiclo = hoy - ultima.inicio + 1;
    if (diaCiclo > CICLO_MAX) return { estado: 'desactualizado', nCiclos: 0, diaCiclo, marcas: {} };

    // Paso 2: longitudes de ciclo = días entre inicios de reglas consecutivas
    const ciclos = [];
    for (let i = 1; i < reglas.length; i++) {
      const l = reglas[i].inicio - reglas[i - 1].inicio;
      if (l >= CICLO_MIN && l <= CICLO_MAX) ciclos.push(l);
    }
    const rec = ciclos.slice(-MAX_CICLOS);                       // del más antiguo al más reciente

    // Paso 3: media ponderada (los ciclos recientes pesan más) + "prior" de 28 días cuando hay pocos datos
    let sumaPesos = 0, suma = 0;
    rec.forEach((l, i) => { const p = Math.pow(PESO_ANTIGUEDAD, rec.length - 1 - i); sumaPesos += p; suma += p * l; });
    const pesoPrior = Math.max(0, 3 - rec.length) * 0.5;         // 0 ciclos: solo 28 · 1: mitad y mitad · 3 o más: solo tus datos
    const estimada = (suma + pesoPrior * DEFECTO.ciclo) / (sumaPesos + pesoPrior);
    const L = Math.round(estimada);

    // Paso 4: incertidumbre = desviación típica de tus ciclos (3 días si hay menos de 3)
    let sd = DEFECTO.incertidumbre;
    if (rec.length >= 3) {
      const media = rec.reduce((a, b) => a + b, 0) / rec.length;
      sd = Math.sqrt(rec.reduce((a, l) => a + (l - media) ** 2, 0) / (rec.length - 1));
    }
    const margen = Math.min(7, Math.max(1, Math.round(sd)));

    // Duración de la regla: media de las reglas ya terminadas (la que está en curso no cuenta)
    const enRegla = hoy - ultima.fin <= 1 && diaCiclo <= 10;
    const terminadas = (enRegla ? reglas.slice(0, -1) : reglas).slice(-MAX_CICLOS);
    const duracion = terminadas.length
      ? Math.min(9, Math.max(2, Math.round(terminadas.reduce((a, r) => a + (r.fin - r.inicio + 1), 0) / terminadas.length)))
      : DEFECTO.regla;

    // Paso 5: próximas reglas. Si ya pasó la fecha prevista sin anotar nada, se espera "hoy" y hay retraso.
    let inicio1 = ultima.inicio + L;
    let retraso = 0;
    if (inicio1 < hoy) { retraso = hoy - inicio1; inicio1 = hoy; }
    const predicciones = [1, 2, 3].map(k => {
      const ini = inicio1 + (k - 1) * L;
      const ov = ini - DEFECTO.lutea;                            // la ovulación llega ~14 días antes de la regla
      return {
        inicio: aFecha(ini), margen: Math.max(1, Math.round(margen * Math.sqrt(k))),
        finRegla: aFecha(ini + duracion - 1), ovulacion: aFecha(ov),
        fertilDesde: aFecha(ov - 5), fertilHasta: aFecha(ov + 1)   // ventana fértil: 5 días antes + el día de ovulación + 1
      };
    });

    // Paso 6: qué días colorear en el calendario (solo desde hoy; el pasado ya es historia)
    const marcas = {};
    predicciones.forEach(p => {
      for (let n = aNum(p.fertilDesde); n <= aNum(p.fertilHasta); n++) if (n >= hoy) marcas[aFecha(n)] = 'fertil';
      if (aNum(p.ovulacion) >= hoy) marcas[p.ovulacion] = 'ovulacion';
    });
    predicciones.forEach(p => {
      for (let n = aNum(p.inicio); n <= aNum(p.finRegla); n++) if (n >= hoy) marcas[aFecha(n)] = 'prevista';
    });

    return {
      estado: enRegla ? 'enRegla' : retraso > 0 ? 'retraso' : 'normal',
      diaCiclo, diaRegla: hoy - ultima.inicio + 1, cicloEstimado: L, margen, duracion,
      nCiclos: rec.length, retraso, ultimoInicio: aFecha(ultima.inicio),
      diasHastaRegla: inicio1 - hoy, proxima: predicciones[0], predicciones, marcas
    };
  }

  return { calcular };
})();
if (typeof module !== 'undefined') module.exports = Prediccion;   // para poder probarlo con Node
