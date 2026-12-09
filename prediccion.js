// prediccion.js: el "cerebro" de la app. Recibe los días anotados y devuelve números.
// No toca la pantalla ni la base de datos: entran datos, salen resultados (por eso es fácil de probar).
//
// Novedades de la V8 (todo sin pedirte ningún dato nuevo):
//   1. Estimador robusto: un ciclo raro ya no arrastra la media, y un hueco de anotación se detecta y se pregunta.
//   2. Señales del ciclo en curso: test de ovulación positivo, salto de temperatura basal o flujo "clara de huevo".
//   3. Rangos: cada predicción lleva su margen de error (y crece con la distancia).
//   4. Prueba de precisión: la app se "examina" con tu propio historial (precision()).
const Prediccion = (() => {
  const DEFECTO = { ciclo: 28, regla: 5, lutea: 14, incertidumbre: 3 };
  const PESO_ANTIGUEDAD = 0.8;  // cada ciclo anterior pesa un 80% de lo que pesa el siguiente más reciente
  const MAX_CICLOS = 6;         // la predicción solo mira los últimos 6 ciclos válidos
  const CICLO_MIN = 18;         // un "ciclo" más corto es casi seguro un error de anotación
  const HORIZONTE = 190;        // se predicen reglas hasta ~6 meses vista (para colorear el calendario)
  const MAX_PRED = 12;
  const HUECO_VECES = 1.6, HUECO_MIN = 35;   // un ciclo >= 1,6 veces tu ciclo típico (y de 35+ días) huele a regla sin anotar
  // Un ciclo más largo se considera un hueco de anotación. En perimenopausia los ciclos pueden alargarse mucho.
  const cicloMaxDe = opc => (opc && opc.perimenopausia ? 120 : 60);

  // Fechas: texto "AAAA-MM-DD" <-> número de día. Se cuenta en UTC para que el cambio de hora no desplace días.
  const aNum = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };
  const aFecha = n => { const x = new Date(n * 86400000); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`; };

  const mediana = v => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const desviacion = v => {
    if (v.length < 2) return null;
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1));
  };
  const acotar = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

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

  // Paso 2: cada par de reglas seguidas forma un "ciclo", y se decide si sirve para calcular:
  //   'valido'    ciclo normal
  //   'corto'     menos de 18 días: casi seguro un error de anotación (no cuenta)
  //   'hueco'     demasiado largo para ser tuyo: probablemente falta una regla por anotar (no cuenta y se te pregunta)
  //   'largo'     un hueco que TÚ confirmaste como ciclo largo auténtico (sí cuenta)
  //   'revisado'  más de 60 días y ya revisado: sigue sin contar, pero deja de preguntarse
  // huecosOk = lista de fechas de inicio de ciclo que la usuaria ya revisó.
  function clasificarCiclos(reglas, opc = {}) {
    const max = cicloMaxDe(opc), ok = new Set(opc.huecosOk || []);
    const lista = [];
    for (let i = 1; i < reglas.length; i++) {
      lista.push({ i: i - 1, inicio: aFecha(reglas[i - 1].inicio), siguiente: aFecha(reglas[i].inicio), largo: reglas[i].inicio - reglas[i - 1].inicio });
    }
    const plausibles = lista.filter(c => c.largo >= CICLO_MIN && c.largo <= max).map(c => c.largo);
    const tipico = plausibles.length >= 3 ? mediana(plausibles) : null;     // con menos de 3 ciclos no hay base para sospechar
    lista.forEach(c => {
      if (c.largo < CICLO_MIN) c.estado = 'corto';
      else if (c.largo > max) c.estado = ok.has(c.inicio) ? 'revisado' : 'hueco';
      else if (!opc.perimenopausia && tipico && c.largo >= HUECO_MIN && c.largo >= HUECO_VECES * tipico) c.estado = ok.has(c.inicio) ? 'largo' : 'hueco';
      else c.estado = 'valido';
      c.usable = c.estado === 'valido' || c.estado === 'largo';
      if (c.estado === 'hueco' || c.estado === 'revisado') {
        const base = tipico || DEFECTO.ciclo, k = Math.max(2, Math.round(c.largo / base));
        c.faltan = k - 1;                                                    // cuántas reglas parecen faltar
        c.sugerida = aFecha(reglas[c.i].inicio + Math.round(c.largo / k));   // dónde estaría la primera que falta
      }
    });
    return { lista, tipico };
  }

  // Paso 3: estimador robusto. Se "recortan" los ciclos que se alejan mucho de la mediana (a no más de
  // 2,5 desviaciones robustas, y nunca menos de 3 días de margen) y luego se hace la media ponderada
  // (los recientes pesan más). Así un ciclo raro suma algo, pero no manda.
  function estimar(rec) {
    const med = mediana(rec), mad = mediana(rec.map(l => Math.abs(l - med)));
    const lim = Math.max(3, 2.5 * 1.4826 * mad);
    let sumaPesos = 0, suma = 0, sumaBruta = 0;
    const filas = rec.map((l, i) => {
      const peso = Math.pow(PESO_ANTIGUEDAD, rec.length - 1 - i), usado = acotar(l, med - lim, med + lim);
      sumaPesos += peso; suma += peso * usado; sumaBruta += peso * l;
      return { largo: l, peso, usado, recortado: usado !== l };
    });
    return { med, lim, filas, sumaPesos, suma, sumaBruta };
  }

  // Paso 4: señales del ciclo en curso (de ini a hasta, ambos como número de día).
  //   LH (test de ovulación positivo): la ovulación llega ~24-36 h después del primer positivo -> día siguiente
  //   Temperatura basal "3 sobre 6": 3 días seguidos por encima de los 6 anteriores (el tercero al menos +0,2 °C):
  //     la ovulación fue el día anterior a la subida. Es una confirmación DESPUÉS de ocurrir.
  //   Flujo "clara de huevo": el último día de ese flujo suele estar a ±2 días de la ovulación (la señal más débil)
  function senales(mapa, ini, hasta) {
    const dia = n => mapa[aFecha(n)] || null;
    const out = { lh: null, temperatura: null, moco: null, ov: null };
    const pos = [];
    for (let n = ini + 5; n <= hasta; n++) { const d = dia(n); if (d && d.test_ovulacion === 'Positivo') pos.push(n); }
    if (pos.length) out.lh = { n: pos[0] + 1, fecha: aFecha(pos[0] + 1), positivo: aFecha(pos[0]), incert: 1 };

    const t = n => { const d = dia(n); return d && typeof d.temperatura === 'number' ? d.temperatura : null; };
    for (let i = ini + 6; i + 2 <= hasta; i++) {
      const prev = [];
      for (let k = i - 6; k < i; k++) { const v = t(k); if (v !== null) prev.push(v); }
      if (prev.length < 5) continue;                                         // hacen falta casi todos los días de referencia
      const base = Math.max(...prev), a = t(i), b = t(i + 1), c = t(i + 2);
      if (a !== null && b !== null && c !== null && a > base && b > base && c >= base + 0.2) {
        out.temperatura = { n: i - 1, fecha: aFecha(i - 1), subida: aFecha(i), incert: 1 };
        break;
      }
    }
    let ultimo = null;
    for (let n = ini + 5; n <= hasta; n++) { const d = dia(n); if (d && d.moco === 'Clara de huevo') ultimo = n; }
    if (ultimo !== null) out.moco = { n: ultimo + 1, fecha: aFecha(ultimo + 1), ultimo: aFecha(ultimo), incert: 2 };

    // La mejor señal manda: temperatura (confirmada) > test de ovulación > flujo
    if (out.temperatura) out.ov = { ...out.temperatura, fuente: 'temperatura', nivel: 'confirmada' };
    else if (out.lh) out.ov = { ...out.lh, fuente: 'test de ovulación', nivel: 'señal' };
    else if (out.moco) out.ov = { ...out.moco, fuente: 'flujo', nivel: 'indicio' };
    return out;
  }

  // Tu fase lútea REAL: en los ciclos pasados donde hay temperatura o test de ovulación, días entre la ovulación y la regla.
  // Se usa la mediana si hay al menos 2 ciclos medidos (la lútea de cada persona es bastante constante).
  function luteaPropia(mapa, reglas, cl) {
    const v = [];
    cl.lista.forEach(c => {
      if (!c.usable) return;
      const s = senales(mapa, reglas[c.i].inicio, reglas[c.i + 1].inicio - 1);
      if (!s.ov || s.ov.fuente === 'flujo') return;
      const lut = reglas[c.i + 1].inicio - s.ov.n;
      if (lut >= 8 && lut <= 18) v.push(lut);
    });
    return v.length >= 2 ? { valor: Math.round(mediana(v)), muestras: v.length } : null;
  }

  // opc (todo opcional): { ciclo, regla }  valores fijos puestos por la usuaria (si no, se calculan)
  //                      { lutea }          días entre ovulación y regla (14 = automática: se aprende de tus datos si puede)
  //                      { perimenopausia } márgenes más amplios y ciclos largos permitidos
  //                      { huecosOk }       huecos ya revisados · { sinSenales } ignora LH/temperatura/flujo (para la prueba)
  function calcular(dias, hoyFecha, opc = {}) {
    const hoy = aNum(hoyFecha);
    const reglas = detectarReglas(dias).filter(r => r.inicio <= hoy);
    if (!reglas.length) return { estado: 'sinDatos', nCiclos: 0, marcas: {}, detalle: {} };
    const ultima = reglas[reglas.length - 1];
    const diaCiclo = hoy - ultima.inicio + 1;
    if (diaCiclo > cicloMaxDe(opc)) {
      return { estado: 'desactualizado', nCiclos: 0, diaCiclo, diasSinRegla: hoy - ultima.fin, ultimoInicio: aFecha(ultima.inicio), marcas: {}, detalle: {} };
    }
    const mapa = {}; dias.forEach(d => { mapa[d.fecha] = d; });
    const cl = clasificarCiclos(reglas, opc);
    const rec = cl.lista.filter(c => c.usable).map(c => c.largo).slice(-MAX_CICLOS);   // del más antiguo al más reciente

    // Paso 5: ciclo esperado = media ponderada robusta + "prior" de 28 días cuando hay pocos datos
    const est = rec.length ? estimar(rec) : null;
    const pesoPrior = Math.max(0, 3 - rec.length) * 0.5;       // 0 ciclos: solo 28 · 1: mitad y mitad · 3 o más: solo tus datos
    const estimada = est ? (est.suma + pesoPrior * DEFECTO.ciclo) / (est.sumaPesos + pesoPrior) : DEFECTO.ciclo;
    const L = opc.ciclo ? Math.round(opc.ciclo) : Math.round(estimada);   // un valor fijo manda sobre el cálculo

    // Paso 6: incertidumbre = desviación típica de tus ciclos (3 días si hay menos de 3)
    const sd = rec.length >= 3 ? desviacion(rec) : DEFECTO.incertidumbre;
    const margen = opc.perimenopausia
      ? Math.min(14, Math.max(3, Math.round(sd * 1.5)))
      : Math.min(7, Math.max(1, Math.round(sd)));

    // Duración de la regla: media de las reglas ya terminadas (la que está en curso no cuenta)
    const enRegla = hoy - ultima.fin <= 1 && diaCiclo <= 10;
    const terminadas = (enRegla ? reglas.slice(0, -1) : reglas).slice(-MAX_CICLOS);
    const durs = terminadas.map(r => r.fin - r.inicio + 1);
    const duracion = opc.regla ? Math.round(opc.regla)
      : durs.length ? Math.min(9, Math.max(2, Math.round(durs.reduce((a, b) => a + b, 0) / durs.length))) : DEFECTO.regla;
    const sdDur = durs.length >= 3 ? Math.max(0.5, desviacion(durs)) : 1.5;

    // Paso 7: fase lútea (días ovulación -> regla). Manual si la cambiaste; si no, la tuya medida; si no, 14.
    const luteaManual = opc.lutea && opc.lutea !== DEFECTO.lutea;
    const propia = !opc.sinSenales && !luteaManual ? luteaPropia(mapa, reglas, cl) : null;
    const lutea = luteaManual ? opc.lutea : propia ? propia.valor : DEFECTO.lutea;

    // Paso 8: señales del ciclo en curso. Temperatura y test de ovulación fijan la ovulación y, con ella, la próxima regla.
    const sen = opc.sinSenales ? null : senales(mapa, ultima.inicio, hoy);
    const ov = sen && sen.ov;
    const fuerte = ov && (ov.fuente === 'temperatura' || ov.fuente === 'test de ovulación');

    let inicio1 = fuerte ? ov.n + lutea : ultima.inicio + L;
    const margen1 = fuerte ? 2 : margen;                        // contar desde la ovulación confirmada es más preciso
    let retraso = 0;
    if (inicio1 < hoy) { retraso = hoy - inicio1; inicio1 = hoy; }

    // Paso 9: próximas reglas hasta ~6 meses vista. El margen crece con la distancia: sqrt(margen1² + (k-1)·margen²)
    const predicciones = [];
    for (let k = 1; k <= MAX_PRED; k++) {
      const ini = inicio1 + (k - 1) * L;
      if (k > 1 && ini - hoy > HORIZONTE) break;
      const mk = Math.max(1, Math.round(Math.sqrt(margen1 ** 2 + (k - 1) * margen ** 2)));
      const mf = Math.max(1, Math.round(Math.sqrt(mk ** 2 + sdDur ** 2)));          // el último día suma la duda de cuánto dura
      let ovn = ini - lutea, ovMargen = Math.max(1, Math.round(Math.sqrt(mk ** 2 + 4)));
      if (k === 1 && ov) { ovn = ov.n; ovMargen = fuerte ? 1 : ov.incert; }         // con señal, la ovulación es la medida
      predicciones.push({
        k, inicio: aFecha(ini), margen: mk, margenFin: mf, desde: aFecha(ini - mk), hasta: aFecha(ini + mk),
        finRegla: aFecha(ini + duracion - 1), ovulacion: aFecha(ovn), ovMargen,
        fertilDesde: aFecha(ovn - 5), fertilHasta: aFecha(ovn + 1)                  // ventana fértil: 5 días antes + el día de ovulación + 1
      });
    }

    // Paso 10: qué días colorear en el calendario (desde hoy; la ovulación ya confirmada de este ciclo también)
    const marcas = {}, detalle = {};
    predicciones.forEach(p => {
      for (let n = aNum(p.fertilDesde); n <= aNum(p.fertilHasta); n++) if (n >= hoy) { marcas[aFecha(n)] = 'fertil'; detalle[aFecha(n)] = { k: p.k }; }
      if (aNum(p.ovulacion) >= hoy || (p.k === 1 && ov)) { marcas[p.ovulacion] = 'ovulacion'; detalle[p.ovulacion] = { k: p.k, nivel: p.k === 1 && ov ? ov.nivel : undefined }; }
    });
    predicciones.forEach(p => {
      const ini = aNum(p.inicio), fin = aNum(p.finRegla);
      for (let n = ini; n <= fin; n++) {
        if (n < hoy) continue;
        const f = aFecha(n), d = { k: p.k };
        if (n === ini) d.ini = p.margen;                  // el primer día lleva el margen de la fecha de inicio
        if (n === fin) d.fin = p.margenFin;               // el último, el de inicio + duración
        marcas[f] = 'prevista'; detalle[f] = d;
      }
    });

    return {
      estado: enRegla ? 'enRegla' : retraso > 0 ? 'retraso' : 'normal',
      diaCiclo, diaRegla: hoy - ultima.inicio + 1, cicloEstimado: L, margen, duracion, lutea,
      nCiclos: rec.length, retraso, ultimoInicio: aFecha(ultima.inicio),
      diasHastaRegla: inicio1 - hoy, proxima: predicciones[0], predicciones, marcas, detalle,
      senal: sen, ovulacionActual: ov || null,
      huecos: cl.lista.filter(c => c.estado === 'hueco'),
      explicacion: {
        ciclos: cl.lista.slice(-14).map(c => ({ inicio: c.inicio, largo: c.largo, estado: c.estado })),
        usados: est ? est.filas : [], mediana: est ? est.med : null, limite: est ? est.lim : null,
        sumaBruta: est ? est.sumaBruta / est.sumaPesos : null, pesoPrior, tipico: cl.tipico,
        fuenteCiclo: opc.ciclo ? 'manual' : rec.length >= 3 ? 'tuyos' : rec.length ? 'mezcla' : 'tipico',
        sd, sdDur, duracion, duracionManual: !!opc.regla, nDuraciones: durs.length,
        lutea, luteaFuente: luteaManual ? 'manual' : propia ? 'tuya' : 'estandar', luteaMuestras: propia ? propia.muestras : 0,
        fuenteProxima: fuerte ? ov.fuente : 'calendario', perimenopausia: !!opc.perimenopausia
      }
    };
  }

  // Probabilidad orientativa SOLO dentro de la ventana fértil estimada. Fuera de ella no se da ninguna
  // etiqueta, porque un "baja" se leería como "seguro" y un calendario estimado no puede asegurarlo.
  function probabilidad(pred, hoyFecha) {
    if (!pred || !pred.predicciones) return null;
    for (const p of pred.predicciones) {
      if (hoyFecha >= p.fertilDesde && hoyFecha <= p.fertilHasta) {
        const off = aNum(hoyFecha) - aNum(p.ovulacion);            // 0 = día de ovulación estimado
        return { nivel: off >= -2 && off <= 0 ? 'máxima' : 'alta', ovulacion: off === 0 };
      }
    }
    return null;
  }

  // Historial y estadísticas para la pantalla de Análisis (usa todos los ciclos válidos, no solo 6)
  function historial(dias, hoyFecha, opc = {}) {
    const hoy = aNum(hoyFecha);
    const reglas = detectarReglas(dias).filter(r => r.inicio <= hoy);
    const cl = clasificarCiclos(reglas, opc);
    const lista = reglas.map((r, i) => {
      const c = cl.lista[i];                                      // el ciclo que empieza en esta regla (si hay una siguiente)
      return { inicio: aFecha(r.inicio), fin: aFecha(r.fin), duracion: r.fin - r.inicio + 1,
        largoCiclo: c ? c.largo : null, valido: c ? c.usable : false, estado: c ? c.estado : 'enCurso',
        hueco: !!c && c.estado === 'hueco', faltan: c ? c.faltan : 0, sugerida: c ? c.sugerida : null, enCurso: !c };
    });
    const ciclos = lista.filter(x => x.valido).map(x => x.largoCiclo);
    const n = ciclos.length;
    const media = n ? ciclos.reduce((a, b) => a + b, 0) / n : null;
    const sd = desviacion(ciclos);
    // la regla en curso (la última, si acaba de empezar) no tiene aún su duración final
    const ultima = reglas[reglas.length - 1];
    const enRegla = ultima && hoy - ultima.fin <= 1 && hoy - ultima.inicio + 1 <= 10;
    const cerradas = (enRegla ? lista.slice(0, -1) : lista).map(x => x.duracion);
    const duracionMedia = cerradas.length ? cerradas.reduce((a, b) => a + b, 0) / cerradas.length : null;
    return { lista, n, media, sd, mediana: n ? mediana(ciclos) : null, min: n ? Math.min(...ciclos) : null, max: n ? Math.max(...ciclos) : null,
      duracionMedia, huecos: lista.filter(x => x.hueco) };
  }

  // ---------- Prueba de precisión (walk-forward) ----------
  // Para cada regla pasada: "¿qué habría predicho la app el día que empezó la ANTERIOR, solo con lo que sabía entonces?"
  // y se compara con lo que pasó de verdad. Se compara además con dos métodos tontos: "siempre 28 días" y "la media simple".
  function precision(dias, hoyFecha, opc = {}) {
    const hoy = aNum(hoyFecha);
    const reglas = detectarReglas(dias).filter(r => r.inicio <= hoy);
    const cl = clasificarCiclos(reglas, opc);
    const ordenados = dias.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const hasta = n => ordenados.filter(d => aNum(d.fecha) <= n);
    const filas = [], con = [];
    cl.lista.forEach((c, j) => {
      if (!c.usable) return;                                            // no se evalúa contra un ciclo dudoso
      const prev = cl.lista.slice(0, j).filter(x => x.usable).map(x => x.largo);
      if (prev.length < 2) return;                                       // se necesitan al menos 2 ciclos anteriores
      const inicio = reglas[c.i].inicio, real = reglas[c.i + 1].inicio;
      const p = calcular(hasta(inicio), aFecha(inicio), { ...opc, sinSenales: true });
      if (!p.proxima) return;
      const pred = aNum(p.proxima.inicio);
      const media = prev.reduce((a, b) => a + b, 0) / prev.length;
      filas.push({ inicio: aFecha(inicio), real: aFecha(real), predicho: p.proxima.inicio, error: pred - real,
        err28: inicio + DEFECTO.ciclo - real, errMedia: Math.round(inicio + media) - real });
      // ¿y con las señales del propio ciclo (LH / temperatura)? Se predice unos días después de la ovulación, sin ver el final
      const s = senales(Object.fromEntries(dias.map(d => [d.fecha, d])), inicio, real - 1);
      if (s.ov && s.ov.fuente !== 'flujo') {
        const corte = s.ov.n + 3;
        if (corte < real - 2) {
          const d2 = hasta(corte), con1 = calcular(d2, aFecha(corte), opc), sin1 = calcular(d2, aFecha(corte), { ...opc, sinSenales: true });
          if (con1.proxima && sin1.proxima && con1.estado !== 'desactualizado') {
            con.push({ inicio: aFecha(inicio), errCon: aNum(con1.proxima.inicio) - real, errSin: aNum(sin1.proxima.inicio) - real });
          }
        }
      }
    });
    const mae = a => (a.length ? a.reduce((x, y) => x + Math.abs(y), 0) / a.length : null);
    const dentro = (a, k) => a.filter(x => Math.abs(x) <= k).length;
    const e = filas.map(f => f.error), n = e.length;
    return {
      n, filas, mae: mae(e), sesgo: n ? e.reduce((a, b) => a + b, 0) / n : null,
      dentro1: dentro(e, 1), dentro2: dentro(e, 2), dentro3: dentro(e, 3),
      mae28: mae(filas.map(f => f.err28)), maeMedia: mae(filas.map(f => f.errMedia)),
      conSenales: { n: con.length, maeCon: mae(con.map(x => x.errCon)), maeSin: mae(con.map(x => x.errSin)) }
    };
  }

  // Embarazo: fecha probable de parto con la regla de Naegele (última regla + 280 días)
  function embarazo(fur, hoyFecha) {
    const d = aNum(hoyFecha) - aNum(fur);
    const semanas = Math.floor(d / 7);
    return {
      valido: d >= 0 && d <= 300, dias: d, semanas, diasExtra: ((d % 7) + 7) % 7,
      parto: aFecha(aNum(fur) + 280), faltan: 280 - d,
      trimestre: semanas < 14 ? 1 : semanas < 28 ? 2 : 3,
      progreso: Math.min(1, Math.max(0, d / 280))
    };
  }

  return { calcular, probabilidad, historial, precision, senales, embarazo, detectarReglas, clasificarCiclos, util: { aNum, aFecha, mediana, desviacion }, DEFECTO };
})();
if (typeof module !== 'undefined') module.exports = Prediccion;   // para poder probarlo con Node
