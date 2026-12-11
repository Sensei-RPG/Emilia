// informe.js: el "Informe para el médico" (PDF opcional).
//
// Tres capas, de abajo arriba:
//   1. datos(...)    Resume tus días anotados en cifras (ciclos, sangrado, dolor, síntomas…). Función pura: se prueba en Node.
//   2. dibujar(...)  Convierte esas cifras en órdenes de dibujo repartidas en páginas A4 (pdf.js las vuelve PDF o SVG).
//   3. La página de Ajustes: eliges periodo y qué incluir, ves la vista previa y creas el PDF. Todo ocurre en tu iPhone.
//
// Principios: todo es opcional y lo mínimo viene activado; el nombre y las notas solo viven en memoria (no se guardan);
// nada de diagnósticos (se compara con rangos de referencia y se dice "dentro/fuera del rango", nada más);
// y lo que no se pudo medir bien (posible registro incompleto) se muestra APARTE, sin mezclarlo con las cifras.
const Informe = (() => {
  const P = typeof Prediccion !== 'undefined' ? Prediccion : require('./prediccion.js');
  const PDF = typeof Pdf !== 'undefined' ? Pdf : require('./pdf.js');
  const U = P.util;

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const FLUJOS = ['Manchado', 'Ligero', 'Medio', 'Abundante'];
  // Rangos de referencia FIGO 2018 (mujeres en edad reproductiva, no embarazadas)
  const REF = { cicloMin: 24, cicloMax: 38, variacion: 9, duracion: 8 };
  const MAX_REGLAS_TIRA = 12;
  const DEFECTO_INCLUIR = { cifras: true, grafico: true, tira: true, entre: true, detalles: true, sintomas: true,
    anticonceptivo: false, tests: false, temperatura: false, animo: false, relaciones: false, notasDias: false };

  const pad = n => String(n).padStart(2, '0');
  const f1 = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
  const fCorta = f => `${+f.slice(8)} ${MESES[+f.slice(5, 7) - 1]}`;
  const fLarga = f => `${fCorta(f)} ${f.slice(0, 4)}`;
  const menosDias = (f, n) => U.aFecha(U.aNum(f) - n);
  function menosMeses(f, n) {
    let [y, m, d] = f.split('-').map(Number);
    m -= n; while (m < 1) { m += 12; y--; }
    const dm = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${y}-${pad(m)}-${pad(Math.min(d, dm))}`;
  }
  const media = v => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const tieneDatos = r => r && Object.keys(r).some(k => k !== 'fecha');
  const contar = (lista, clave) => { const m = {}; lista.forEach(r => (r[clave] || []).forEach(o => { m[o] = (m[o] || 0) + 1; })); return m; };
  const top = (m, n, quitar = []) => Object.entries(m).filter(([k]) => !quitar.includes(k)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([nombre, dias]) => ({ nombre, dias }));

  // ============ 1. DATOS ============
  // dias: lista de registros diarios · hoy: 'AAAA-MM-DD' · opc: opciones de Prediccion · cfg: { meses: 6 | 12 | 24 | 0 (todo) }
  function datos(dias, hoy, opc = {}, cfg = {}) {
    const todos = dias.filter(d => d.fecha <= hoy && tieneDatos(d)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const primera = todos.length ? todos[0].fecha : hoy;
    const ventana = cfg.meses ? menosMeses(hoy, cfg.meses) : primera;
    const ini = ventana > primera ? ventana : primera;
    const enVentana = f => f >= ini && f <= hoy;
    const reg = todos.filter(d => enVentana(d.fecha));
    const mapa = {}; todos.forEach(d => { mapa[d.fecha] = d; });
    const nDiasPeriodo = U.aNum(hoy) - U.aNum(ini) + 1;

    const H = P.historial(todos, hoy, opc);
    const lista = H.lista;
    const ultima = lista[lista.length - 1];
    const enRegla = !!(ultima && ultima.enCurso && U.aNum(hoy) - U.aNum(ultima.fin) <= 1 && U.aNum(hoy) - U.aNum(ultima.inicio) + 1 <= 10);
    const reglas = lista.filter(x => x.inicio >= ini);                         // reglas que empiezan dentro del periodo
    const cerradas = reglas.filter(x => !(x.enCurso && enRegla));
    const usables = reglas.filter(x => x.valido);
    const largos = usables.map(x => x.largoCiclo);
    const sd = U.desviacion(largos);
    const duraciones = cerradas.map(x => x.duracion);
    const fuera = largos.filter(l => l < REF.cicloMin || l > REF.cicloMax).length;
    const incompletos = reglas.filter(x => ['hueco', 'revisado', 'corto'].includes(x.estado)).map(x => ({
      inicio: x.inicio, siguiente: U.aFecha(U.aNum(x.inicio) + x.largoCiclo), largo: x.largoCiclo, estado: x.estado, faltan: x.faltan || 0 }));

    // intervalos de regla de TODO el historial (para decidir qué es "manchado fuera de la regla" sin efectos de borde)
    const intervalos = lista.map(x => [U.aNum(x.inicio), U.aNum(x.fin)]);
    const dentroRegla = f => { const n = U.aNum(f); return intervalos.some(([a, b]) => n >= a && n <= b); };
    const cercaRegla = f => { const n = U.aNum(f); return intervalos.some(([a, b]) => n >= a - 3 && n <= b + 3); };
    const diasRegla = reg.filter(r => dentroRegla(r.fecha));

    // tira de sangrado: un cuadrado por día de cada regla
    const tira = reglas.slice(-MAX_REGLAS_TIRA).map(x => {
      const fl = [];
      for (let n = U.aNum(x.inicio); n <= U.aNum(x.fin); n++) { const r = mapa[U.aFecha(n)]; fl.push(r && FLUJOS.includes(r.regla) ? r.regla : null); }
      return { inicio: x.inicio, fin: x.fin, duracion: x.duracion, largoCiclo: x.largoCiclo, estado: x.estado, enCurso: x.enCurso && enRegla, flujos: fl };
    });
    const cuentaFlujo = {}; FLUJOS.forEach(k => { cuentaFlujo[k] = 0; });
    diasRegla.forEach(r => { if (FLUJOS.includes(r.regla)) cuentaFlujo[r.regla]++; });

    // manchado fuera de la regla: días "Manchado" a más de 3 días de cualquier regla, agrupados en episodios
    const sueltos = reg.filter(r => r.regla === 'Manchado' && !cercaRegla(r.fecha)).map(r => r.fecha);
    const episodios = [];
    sueltos.forEach(f => {
      const e = episodios[episodios.length - 1];
      if (e && U.aNum(f) - U.aNum(e.hasta) <= 1) { e.hasta = f; e.dias++; } else episodios.push({ desde: f, hasta: f, dias: 1 });
    });

    // detalles del sangrado y dolor
    const sang = contar(reg, 'sangrado');
    const detallesSangrado = Object.entries(sang).map(([nombre, dias]) => ({ nombre, dias,
      reglas: reglas.filter(x => reg.some(r => r.fecha >= x.inicio && r.fecha <= x.fin && (r.sangrado || []).includes(nombre))).length }))
      .sort((a, b) => b.dias - a.dias);
    const dolores = reg.filter(r => Number.isInteger(r.dolor));
    const durante = dolores.filter(r => dentroRegla(r.fecha)).map(r => r.dolor), fueraR = dolores.filter(r => !dentroRegla(r.fecha)).map(r => r.dolor);
    const dolor = dolores.length ? { dias: dolores.length, media: media(dolores.map(r => r.dolor)), max: Math.max(...dolores.map(r => r.dolor)),
      intensos: dolores.filter(r => r.dolor >= 7).length, mediaDurante: media(durante), nDurante: durante.length, mediaFuera: media(fueraR), nFuera: fueraR.length } : null;

    // síntomas: en general, la semana antes de la regla y durante la regla
    const grupo = rs => {
      const con = rs.filter(r => (r.sintomas || []).length);
      return { dias: con.length, top: top(contar(con, 'sintomas'), 8, ['Todo bien']) };
    };
    const antesF = new Set(), duranteF = new Set();
    reglas.forEach(x => {
      for (let k = 1; k <= 7; k++) antesF.add(menosDias(x.inicio, k));
      for (let n = U.aNum(x.inicio); n <= U.aNum(x.fin); n++) duranteF.add(U.aFecha(n));
    });
    const sintomas = { general: grupo(reg), antes: grupo(reg.filter(r => antesF.has(r.fecha) && !duranteF.has(r.fecha))), durante: grupo(reg.filter(r => duranteF.has(r.fecha))) };

    // bloques opcionales
    const temps = reg.filter(r => typeof r.temperatura === 'number').map(r => r.temperatura);
    const tests = {
      ovPos: reg.filter(r => r.test_ovulacion === 'Positivo').map(r => r.fecha),
      ovTenue: reg.filter(r => r.test_ovulacion === 'Línea tenue').length,
      ovNeg: reg.filter(r => r.test_ovulacion === 'Negativo').length,
      emb: reg.filter(r => r.test_embarazo).map(r => ({ fecha: r.fecha, res: r.test_embarazo }))
    };
    const rel = { protegidas: reg.filter(r => (r.sexo || []).includes('Protegidas')).length, sinProteccion: reg.filter(r => (r.sexo || []).includes('Sin protección')).length };
    const notasDias = reg.filter(r => typeof r.notas === 'string' && r.notas.trim()).map(r => ({ fecha: r.fecha, texto: r.notas.trim() }));

    return {
      hoy, ini, nDiasPeriodo, diasConDatos: reg.length, cobertura: nDiasPeriodo ? reg.length / nDiasPeriodo : 0,
      reglas, nReglas: reglas.length, usables: usables.length, largos,
      cicloMedio: media(largos), cicloMin: largos.length ? Math.min(...largos) : null, cicloMax: largos.length ? Math.max(...largos) : null,
      sd, variacion: largos.length ? Math.max(...largos) - Math.min(...largos) : null, fueraCiclo: fuera,
      duracionMedia: media(duraciones), duracionMin: duraciones.length ? Math.min(...duraciones) : null, duracionMax: duraciones.length ? Math.max(...duraciones) : null,
      nDuraciones: duraciones.length, largasRegla: duraciones.filter(d => d > REF.duracion).length,
      ciclosGrafico: usables.map(x => ({ inicio: x.inicio, largo: x.largoCiclo })), incompletos,
      tira, tiraRecortada: reglas.length > MAX_REGLAS_TIRA, cuentaFlujo, diasReglaConFlujo: diasRegla.filter(r => FLUJOS.includes(r.regla)).length,
      entre: { dias: sueltos.length, episodios },
      detallesSangrado, dolor, sintomas,
      anticonceptivo: top(contar(reg, 'anticonceptivo'), 10), animo: top(contar(reg, 'animo'), 8),
      temperatura: temps.length ? { dias: temps.length, media: media(temps), min: Math.min(...temps), max: Math.max(...temps) } : null,
      tests, relaciones: rel, notasDias
    };
  }

  // ============ 2. DIBUJO ============
  const INK = '#1f2933', MUTED = '#5b6770', LINEA = '#d5dbdf', ACENTO = '#2f7f86', ALERTA = '#b8691a', BANDA = '#e6f0f1';
  const COLOR_FLUJO = { Manchado: '#f4d6d6', Ligero: '#e8a3a3', Medio: '#cf5f5f', Abundante: '#8e1f2f' };
  const { w: W, h: H } = PDF.A4;
  const M = 40, CW = W - 2 * M;

  // cfg: { nombre, notas, incluir: {...}, meses, perimenopausia, generado: Date|'AAAA-MM-DD' }
  function dibujar(D, cfg = {}) {
    const inc = { ...DEFECTO_INCLUIR, ...(cfg.incluir || {}) };
    const pags = [[]];
    const TOPN = 56, BOT = H - 52;
    let y = 40;
    const add = o => pags[pags.length - 1].push(o);
    const nueva = () => { pags.push([]); y = TOPN; };
    const necesita = h => { if (y + h > BOT) nueva(); };
    const T = (x, yy, s, o = {}) => add({ t: 't', x, y: yy, s, f: o.f || 'h', z: o.z || 9, c: o.c || INK, a: o.a || 'l' });
    const R = (x, yy, w, h, fill, line, lw) => add({ t: 'r', x, y: yy, w, h, fill: fill || null, line: line || null, lw: lw || 0.5 });
    const L = (x1, y1, x2, y2, c, lw, dash) => add({ t: 'l', x1, y1, x2, y2, c: c || LINEA, lw: lw || 0.5, dash });

    function parrafo(texto, o = {}) {
      const z = o.z || 9, f = o.f || 'h', ancho = o.ancho || CW, x = o.x === undefined ? M : o.x, lh = z * 1.42;
      PDF.partir(texto, f, z, ancho).forEach(l => { necesita(lh); T(x, y + z, l, { z, f, c: o.c || INK }); y += lh; });
      y += o.despues === undefined ? 3 : o.despues;
    }
    function seccion(titulo, reserva = 80) {
      necesita(reserva); y += 8;
      T(M, y + 11, titulo, { f: 'b', z: 11.5, c: ACENTO }); y += 16;
      L(M, y, M + CW, y); y += 8;
    }

    // ---- cabecera de la primera página ----
    T(M, y + 20, 'Registro de ciclo menstrual', { f: 'b', z: 20 }); y += 28;
    T(M, y + 10, 'Resumen para la consulta médica', { z: 10.5, c: MUTED }); y += 20;
    const info = [];
    if (cfg.nombre && cfg.nombre.trim()) info.push(['Nombre', cfg.nombre.trim()]);
    info.push(['Periodo', `${fLarga(D.ini)} – ${fLarga(D.hoy)}${cfg.meses ? ` (últimos ${cfg.meses} meses)` : ' (todo el historial)'}`]);
    info.push(['Datos', `${D.diasConDatos} de ${D.nDiasPeriodo} días con algún dato anotado (${Math.round(D.cobertura * 100)} %)`]);
    const gen = typeof cfg.generado === 'string' ? cfg.generado : D.hoy;
    info.push(['Generado', `${fLarga(gen)} con Emilia`]);
    info.forEach(([k, v]) => { T(M, y + 9, k, { f: 'b', z: 9, c: MUTED }); PDF.partir(v, 'h', 9, CW - 60).forEach((l, i) => { T(M + 60, y + 9 + i * 12.5, l, { z: 9 }); }); y += 12.5 * Math.max(1, PDF.partir(v, 'h', 9, CW - 60).length); });
    y += 4;

    // ---- notas de la usuaria ----
    if (cfg.notas && cfg.notas.trim()) {
      seccion('Lo que quiero comentar', 70);
      parrafo(cfg.notas.trim(), { z: 9.5 });
    }

    // ---- cifras clave ----
    if (inc.cifras) {
      seccion('Cifras clave', 150);
      const col = [M, M + 150, M + 285, M + 365];
      const fila = (celdas, o = {}) => {
        necesita(15);
        celdas.forEach((c, i) => T(col[i], y + 9, c, { z: 8.5, f: o.f || (i === 0 ? 'h' : 'h'), c: o.c || INK }));
        y += 15; if (!o.sinLinea) L(M, y - 3, M + CW, y - 3, '#eceff1');
      };
      fila(['', 'En tus datos', 'Referencia', 'Frente a la referencia'], { f: 'b', c: MUTED });
      const dentro = 'Dentro del rango de referencia', fueraT = 'Fuera del rango de referencia';
      if (D.usables) {
        fila(['Ciclos analizados', `${D.usables} (de ${D.nReglas} reglas anotadas)`, '', '']);
        fila(['Duración media del ciclo', `${f1(D.cicloMedio)} días (${D.cicloMin}–${D.cicloMax})`, `${REF.cicloMin}–${REF.cicloMax} días`, D.cicloMedio >= REF.cicloMin && D.cicloMedio <= REF.cicloMax ? dentro : fueraT]);
        fila(['Ciclos fuera de 24–38 días', `${D.fueraCiclo} de ${D.usables}`, '', D.fueraCiclo ? 'Ver gráfico' : '']);
        fila(['Variación entre ciclos', `${D.variacion} ${D.variacion === 1 ? 'día' : 'días'}`, `hasta ${REF.variacion} días`, D.usables >= 2 ? (D.variacion <= REF.variacion ? dentro : fueraT) : 'Hace falta más de un ciclo']);
      } else fila(['Ciclos analizados', 'Todavía ninguno completo', '', '']);
      if (D.nDuraciones) fila(['Duración de la regla', `${f1(D.duracionMedia)} días (${D.duracionMin}–${D.duracionMax})`, `hasta ${REF.duracion} días`,
        D.largasRegla ? `Fuera del rango (${D.largasRegla} de ${D.nDuraciones} reglas)` : dentro]);
      y += 2;
      parrafo(`Variación = diferencia entre el ciclo más largo y el más corto. Referencia: FIGO 2018 (Federación Internacional de Ginecología y Obstetricia) para mujeres en edad reproductiva que no están embarazadas. «Fuera del rango de referencia» no es un diagnóstico: solo señala lo que conviene comentar con un profesional.`, { z: 7.5, c: MUTED });
      if (D.usables < 3) parrafo(`Hay pocos ciclos completos (${D.usables}): las cifras son orientativas.`, { z: 8, c: ALERTA, f: 'b' });
      if (cfg.perimenopausia) parrafo('Modo perimenopausia activado: en esta etapa los ciclos largos o irregulares pueden ser esperables.', { z: 8, c: MUTED });
    }

    // ---- gráfico de ciclos ----
    if (inc.grafico && D.ciclosGrafico.length) {
      const alto = 120, eje = 26, x0 = M + eje, ancho = CW - eje;
      seccion('Duración de cada ciclo', alto + 90);
      const tope = Math.max(45, Math.ceil((Math.max(...D.ciclosGrafico.map(c => c.largo)) + 4) / 5) * 5);
      const base = y + 12 + alto, py = v => base - (v / tope) * alto;
      R(x0, py(REF.cicloMax), ancho, py(REF.cicloMin) - py(REF.cicloMax), BANDA);
      for (let v = 0; v <= tope; v += 10) { L(x0, py(v), x0 + ancho, py(v), LINEA, 0.4); T(x0 - 4, py(v) + 2.5, String(v), { z: 7, c: MUTED, a: 'r' }); }
      T(x0 + ancho - 3, py(REF.cicloMax) + 9, 'Rango de referencia: 24–38 días', { z: 7, c: MUTED, a: 'r' });
      T(M, y + 8, 'días', { z: 7, c: MUTED });
      const n = D.ciclosGrafico.length, paso = ancho / n, bw = Math.min(26, paso * 0.68);
      D.ciclosGrafico.forEach((c, i) => {
        const cx = x0 + paso * (i + 0.5), fuera = c.largo < REF.cicloMin || c.largo > REF.cicloMax;
        R(cx - bw / 2, py(c.largo), bw, base - py(c.largo), fuera ? ALERTA : ACENTO);
        T(cx, py(c.largo) - 3, `${c.largo}${fuera ? '*' : ''}`, { z: 7.5, f: fuera ? 'b' : 'h', a: 'c' });
        const m = +c.inicio.slice(5, 7) - 1;
        T(cx, base + 10, MESES[m], { z: 6.5, c: MUTED, a: 'c' });
        if (i === 0 || m === 0) T(cx, base + 18, c.inicio.slice(0, 4), { z: 6.5, c: MUTED, a: 'c' });
      });
      L(x0, base, x0 + ancho, base, MUTED, 0.6);
      y = base + 24;
      parrafo('Cada barra es un ciclo (de un primer día de regla al siguiente), colocado bajo el mes en que empezó.' + (D.fueraCiclo ? ' * = fuera del rango de referencia.' : ''), { z: 7.5, c: MUTED });
    }

    // ---- tira de sangrado ----
    if (inc.tira && D.tira.length) {
      seccion('Sangrado de cada regla', Math.min(260, 50 + 15 * D.tira.length));
      necesita(18);
      let lx = M;
      [...FLUJOS, 'Sin anotar'].forEach(k => {
        R(lx, y, 9, 9, k === 'Sin anotar' ? null : COLOR_FLUJO[k], k === 'Sin anotar' ? '#9aa5ad' : null, 0.6);
        T(lx + 12, y + 7.5, k, { z: 7.5, c: MUTED }); lx += 14 + PDF.ancho(k, 'h', 7.5) + 12;
      });
      y += 16;
      D.tira.forEach(r => {
        necesita(15);
        T(M, y + 9, fLarga(r.inicio), { z: 8, f: 'b' });
        const max = 14;
        r.flujos.slice(0, max).forEach((fl, i) => R(M + 72 + i * 13, y + 1, 11, 11, fl ? COLOR_FLUJO[fl] : null, fl ? null : '#9aa5ad', 0.6));
        let tx = M + 72 + Math.min(r.flujos.length, max) * 13 + 4;
        if (r.flujos.length > max) { T(tx, y + 9, '…', { z: 8 }); tx += 10; }
        T(tx + 4, y + 9, `${r.duracion} ${r.duracion === 1 ? 'día' : 'días'}${r.enCurso ? ' (en curso)' : ''}`, { z: 8 });
        const extra = r.largoCiclo ? `ciclo de ${r.largoCiclo} días${['hueco', 'revisado', 'corto'].includes(r.estado) ? ' (posible registro incompleto)' : ''}` : '';
        if (extra) T(M + CW, y + 9, extra, { z: 7.5, c: ['hueco', 'revisado', 'corto'].includes(r.estado) ? ALERTA : MUTED, a: 'r' });
        y += 15;
      });
      if (D.tiraRecortada) parrafo(`Se muestran las últimas ${MAX_REGLAS_TIRA} reglas del periodo.`, { z: 7.5, c: MUTED });
      const tot = D.diasReglaConFlujo;
      if (tot) {
        y += 4; necesita(40);
        T(M, y + 9, `Días de regla según intensidad anotada (${tot} días con intensidad):`, { z: 8.5, f: 'b' }); y += 14;
        barras(FLUJOS.map(k => ({ nombre: k, dias: D.cuentaFlujo[k], color: COLOR_FLUJO[k] })), { total: tot });
      }
    }

    // ---- manchado fuera de la regla ----
    if (inc.entre) {
      seccion('Manchado fuera de la regla', 50);
      if (!D.entre.dias) parrafo('No hay manchado anotado fuera de la regla en este periodo.');
      else {
        parrafo(`${D.entre.episodios.length} ${D.entre.episodios.length === 1 ? 'episodio' : 'episodios'} (${D.entre.dias} ${D.entre.dias === 1 ? 'día' : 'días'} en total), a más de 3 días de cualquier regla anotada:`, { despues: 2 });
        D.entre.episodios.slice(-10).forEach(e => parrafo(`•  ${e.desde === e.hasta ? fCorta(e.desde) : `${fCorta(e.desde)} – ${fCorta(e.hasta)}`} (${e.dias} ${e.dias === 1 ? 'día' : 'días'})`, { x: M + 8, despues: 0 }));
        if (D.entre.episodios.length > 10) parrafo(`Se muestran los últimos 10 de ${D.entre.episodios.length}.`, { z: 7.5, c: MUTED });
      }
    }

    // ---- detalles del sangrado y dolor ----
    if (inc.detalles && (D.detallesSangrado.length || D.dolor)) {
      seccion('Detalles del sangrado y dolor', 80);
      if (D.detallesSangrado.length) {
        parrafo('Detalles anotados sobre el sangrado (días en que aparecen):', { f: 'b', z: 8.5, despues: 3 });
        barras(D.detallesSangrado.map(d => ({ nombre: d.nombre, dias: d.dias, extra: `en ${d.reglas} de ${D.nReglas} reglas`, color: ACENTO })), {});
      }
      if (D.dolor) {
        const d = D.dolor;
        y += 4;
        parrafo('Dolor (escala de 0 a 10):', { f: 'b', z: 8.5, despues: 2 });
        parrafo(`Anotado en ${d.dias} ${d.dias === 1 ? 'día' : 'días'}: media ${f1(d.media)}, máximo ${d.max}. Días con dolor intenso (7–10): ${d.intensos}.`, { despues: 1 });
        const partes = [];
        if (d.nDurante) partes.push(`durante la regla: media ${f1(d.mediaDurante)} (${d.nDurante} ${d.nDurante === 1 ? 'día' : 'días'})`);
        if (d.nFuera) partes.push(`fuera de la regla: media ${f1(d.mediaFuera)} (${d.nFuera} ${d.nFuera === 1 ? 'día' : 'días'})`);
        if (partes.length) parrafo(partes.join('; ').replace(/^./, c => c.toUpperCase()) + '.');
      }
    }

    // ---- síntomas ----
    if (inc.sintomas && D.sintomas.general.dias) {
      seccion('Síntomas anotados', 90);
      [['En todo el periodo', D.sintomas.general], ['Durante la regla', D.sintomas.durante], ['En los 7 días anteriores a la regla', D.sintomas.antes]].forEach(([t, g]) => {
        if (!g.dias) return;
        necesita(40);
        T(M, y + 9, `${t} (${g.dias} ${g.dias === 1 ? 'día' : 'días'} con síntomas anotados):`, { z: 8.5, f: 'b' }); y += 14;
        if (!g.top.length) { parrafo('Solo se anotó «Todo bien».', { z: 8.5, c: MUTED }); return; }
        barras(g.top.map(s => ({ nombre: s.nombre, dias: s.dias, color: ACENTO })), { total: g.dias });
        y += 3;
      });
    }

    // ---- bloques opcionales ----
    if (inc.anticonceptivo && D.anticonceptivo.length) {
      seccion('Anticonceptivos anotados', 60);
      barras(D.anticonceptivo.map(a => ({ nombre: a.nombre, dias: a.dias, color: ACENTO })), {});
    }
    if (inc.tests) {
      seccion('Tests', 60);
      const t = D.tests;
      parrafo(`Test de ovulación: ${t.ovPos.length} ${t.ovPos.length === 1 ? 'positivo' : 'positivos'}${t.ovPos.length ? ` (${t.ovPos.slice(-8).map(fCorta).join(', ')})` : ''}, ${t.ovTenue} con línea tenue, ${t.ovNeg} ${t.ovNeg === 1 ? 'negativo' : 'negativos'}.`);
      if (t.emb.length) parrafo(`Test de embarazo: ${t.emb.slice(-8).map(e => `${fCorta(e.fecha)} ${e.res.toLowerCase()}`).join('; ')}.`);
      else parrafo('Test de embarazo: ninguno anotado.');
    }
    if (inc.temperatura && D.temperatura) {
      seccion('Temperatura basal', 50);
      const t = D.temperatura;
      parrafo(`${t.dias} ${t.dias === 1 ? 'medición' : 'mediciones'}: media ${f1(t.media)} °C, mínima ${f1(t.min)} °C, máxima ${f1(t.max)} °C.`);
    }
    if (inc.animo && D.animo.length) {
      seccion('Estado de ánimo anotado', 60);
      barras(D.animo.map(a => ({ nombre: a.nombre, dias: a.dias, color: ACENTO })), {});
    }
    if (inc.relaciones) {
      seccion('Relaciones sexuales', 50);
      parrafo(`Días con relaciones protegidas: ${D.relaciones.protegidas}. Días con relaciones sin protección: ${D.relaciones.sinProteccion}.`);
    }
    if (inc.notasDias && D.notasDias.length) {
      seccion('Notas de los días', 60);
      D.notasDias.slice(-25).forEach(n => parrafo(`${fCorta(n.fecha)}: ${n.texto.length > 220 ? n.texto.slice(0, 217) + '...' : n.texto}`, { z: 8.5, despues: 2 }));
      if (D.notasDias.length > 25) parrafo(`Se muestran las últimas 25 de ${D.notasDias.length}.`, { z: 7.5, c: MUTED });
    }

    // ---- posible registro incompleto (siempre aparte de las cifras) ----
    if (D.incompletos.length) {
      seccion('Posible registro incompleto (no incluido en las cifras)', 70);
      D.incompletos.forEach(c => {
        const txt = c.estado === 'corto' ? 'demasiado corto para ser un ciclo: posible error de anotación'
          : c.estado === 'revisado' ? 'más de 60 días entre reglas: no se incluye en las cifras'
          : `posible regla sin anotar${c.faltan > 1 ? ` (podrían faltar ${c.faltan})` : ''}`;
        parrafo(`•  Entre el ${fCorta(c.inicio)} y el ${fCorta(c.siguiente)} pasaron ${c.largo} días: ${txt}.`, { x: M + 8, despues: 1 });
      });
    }

    // ---- cuándo consultar y límites (siempre) ----
    seccion('Cuándo conviene consultar', 110);
    parrafo('Según el CDC (EE. UU.) y el NHS (Reino Unido), conviene hablar con un profesional sanitario si ocurre alguno de estos casos:', { z: 8.5, despues: 2 });
    [
      'La regla dura más de 7 días.',
      'Hay que cambiar la compresa o el tampón en menos de 2 horas, o se empapan cada hora durante varias horas seguidas.',
      'Hace falta usar dos protecciones a la vez, o cambiarlas durante la noche.',
      'Hay coágulos del tamaño de una moneda de 25 centavos de dólar (unos 2,4 cm) o mayores.',
      'El dolor es tan fuerte que afecta a la vida diaria, o hay dolor constante en la parte baja del abdomen durante la regla.',
      'Cansancio, falta de energía o falta de aire junto con reglas abundantes.',
      'La regla se detiene y te preocupa.'
    ].forEach(t => parrafo(`•  ${t}`, { x: M + 8, z: 8.5, despues: 1 }));
    y += 4;
    parrafo('Límites de este informe: son datos anotados por la propia persona en la app Emilia, pueden faltar días y no se han revisado por ningún profesional. No incluye las predicciones de la app. No es un diagnóstico ni sustituye a una consulta médica.', { z: 7.5, c: MUTED });

    // ---- cabecera y pie de cada página ----
    const nPag = pags.length;
    pags.forEach((ops, i) => {
      const push = o => ops.push(o);
      if (i > 0) {
        push({ t: 't', x: M, y: 30, s: `Registro de ciclo menstrual${cfg.nombre && cfg.nombre.trim() ? ' · ' + cfg.nombre.trim() : ''} · ${fCorta(D.ini)} – ${fLarga(D.hoy)}`, f: 'h', z: 8, c: MUTED, a: 'l' });
        push({ t: 'l', x1: M, y1: 36, x2: M + CW, y2: 36, c: LINEA, lw: 0.5 });
      }
      push({ t: 'l', x1: M, y1: H - 40, x2: M + CW, y2: H - 40, c: LINEA, lw: 0.5 });
      push({ t: 't', x: M, y: H - 28, s: 'Emilia · Datos anotados por la propia persona. No es un diagnóstico.', f: 'h', z: 7.5, c: MUTED, a: 'l' });
      push({ t: 't', x: M + CW, y: H - 28, s: `Página ${i + 1} de ${nPag}`, f: 'h', z: 7.5, c: MUTED, a: 'r' });
    });
    return pags;

    // barras horizontales: etiqueta · barra proporcional · "n días" (· porcentaje si hay total · texto extra)
    function barras(items, o) {
      const max = Math.max(1, ...items.map(i => i.dias)), anchoBarra = 170, xb = M + 150;
      items.forEach(it => {
        necesita(13);
        T(M, y + 8.5, PDF.partir(it.nombre, 'h', 8.5, 145)[0], { z: 8.5 });
        const w = Math.max(1.5, (it.dias / max) * anchoBarra);
        R(xb, y + 1.5, w, 8, it.color || ACENTO);
        const pct = o.total ? ` (${Math.round(it.dias / o.total * 100)} %)` : '';
        T(xb + w + 5, y + 8.5, `${it.dias} ${it.dias === 1 ? 'día' : 'días'}${pct}${it.extra ? ' · ' + it.extra : ''}`, { z: 8, c: MUTED });
        y += 13;
      });
    }
  }

  // Todo junto: de los días al archivo PDF y a la vista previa
  function generar(dias, hoy, opc, cfg) {
    const D = datos(dias, hoy, opc, cfg);
    const paginas = dibujar(D, cfg);
    return { D, paginas, svgs: paginas.map((p, i) => PDF.svg(p, `Página ${i + 1} de ${paginas.length} del informe`)), pdf: () => PDF.crear(paginas, { titulo: 'Registro de ciclo menstrual', fecha: new Date() }) };
  }

  return { datos, dibujar, generar, DEFECTO_INCLUIR, REF, menosMeses };
})();
if (typeof module !== 'undefined') module.exports = Informe;

// ---------- página "Informe para el médico" de Ajustes (solo en el navegador) ----------
if (typeof document !== 'undefined' && typeof E !== 'undefined') (() => {
  const { $, esc } = E;
  const raiz = $('v-ajustes');
  // Estado SOLO en memoria: el nombre y las notas nunca se guardan; al salir de la app se olvidan.
  const est = { meses: 12, incluir: { ...Informe.DEFECTO_INCLUIR }, nombre: '', notas: '', ampliar: false, mensaje: null, listo: null };
  let temporizador = null;

  const SECCIONES = [
    ['cifras', 'Cifras clave', 'Duración del ciclo, variación y duración de la regla, frente a los rangos de referencia.'],
    ['grafico', 'Gráfico de duración de los ciclos', 'Una barra por ciclo.'],
    ['tira', 'Sangrado de cada regla', 'Intensidad día a día y duración.'],
    ['entre', 'Manchado fuera de la regla', 'Episodios de manchado entre reglas.'],
    ['detalles', 'Detalles del sangrado y dolor', 'Coágulos, cambios de protección y dolor de 0 a 10.'],
    ['sintomas', 'Síntomas', 'En general, durante la regla y la semana anterior.']
  ];
  const OPCIONALES = [
    ['anticonceptivo', 'Anticonceptivos', 'Métodos anotados.'],
    ['tests', 'Tests de ovulación y de embarazo', 'Resultados anotados.'],
    ['temperatura', 'Temperatura basal', 'Resumen de las mediciones.'],
    ['animo', 'Estado de ánimo', 'Lo que más has anotado.'],
    ['relaciones', 'Relaciones sexuales', 'Solo cuántos días con y sin protección.'],
    ['notasDias', 'Notas de los días', 'El texto que escribiste en cada día (las últimas 25).']
  ];
  const cfg = () => ({ meses: est.meses, incluir: est.incluir, nombre: est.nombre, notas: est.notas, perimenopausia: !!E.ajustes.perimenopausia, generado: E.hoy() });
  const generar = () => Informe.generar(Object.values(E.dias), E.hoy(), E.opc || {}, cfg());

  function descargar(archivo) {
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function entregar(archivo) {            // 'ok' | 'cancelado' | 'gesto' (Safari pide que compartir salga justo de un toque)
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: archivo.name }); return 'ok'; }
      catch (e) { return e && e.name === 'AbortError' ? 'cancelado' : 'gesto'; }
    }
    descargar(archivo);
    return 'ok';
  }
  const repintar = () => { if (E.ajustesPagina() === 'informe') E.ajustesRepintar(); };
  const decir = (texto, tipo = 'ok') => { est.mensaje = { texto, tipo }; repintar(); };

  const interruptor = (clave, titulo, ayuda, valor) =>
    `<div class="aj"><div>${titulo}<small>${ayuda}</small></div><button class="sw-btn" role="switch" aria-checked="${!!valor}" aria-label="${esc(titulo)}" data-isw="${clave}"></button></div>`;

  function vistaPrevia(g) {
    return g.svgs.map(s => `<div class="inf-hoja">${s}</div>`).join('');
  }

  function html() {
    const g = generar(), D = g.D, hay = D.diasConDatos > 0;
    const seg = [[6, '6 meses'], [12, '12 meses'], [24, '24 meses'], [0, 'Todo']].map(([v, n]) => `<button data-iper="${v}" aria-pressed="${est.meses === v}">${n}</button>`).join('');
    const msg = est.mensaje ? `<p class="msg ${est.mensaje.tipo === 'error' ? 'error' : ''}" role="${est.mensaje.tipo === 'error' ? 'alert' : 'status'}">${esc(est.mensaje.texto)}</p>` : '';
    const listo = est.listo ? `<div class="tarjeta"><h3>Archivo listo</h3><p class="peq">${esc(est.listo.name)} está preparado. Pulsa para guardarlo.</p>
      <button class="btn prim" data-acc="guardar-listo" style="width:100%">Guardar archivo</button></div>` : '';
    return `<div class="tarjeta" style="margin-top:0"><h3>Para llevar a la consulta</h3>
        <p class="peq" style="margin:0">Crea un PDF con el resumen de tus ciclos para enseñárselo a tu médico o médica. Todo es opcional: eliges qué incluir y ves cómo queda antes de crearlo. El PDF se hace en tu iPhone y no se envía a ningún sitio; lo que hagas con él después ya es cosa tuya.</p></div>
      <div class="bloque"><div class="t">Periodo</div><div class="seg cuatro" role="group" aria-label="Periodo del informe">${seg}</div>
        <p class="peq" style="margin:8px 0 0">${hay ? `${D.diasConDatos} días con datos · ${D.usables} ${D.usables === 1 ? 'ciclo completo' : 'ciclos completos'}.` : 'No hay datos en este periodo.'}</p></div>
      <div class="bloque"><div class="t">Tu nombre (opcional)</div>
        <input type="text" id="inf-nombre" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Déjalo vacío para no poner nombre" value="${esc(est.nombre)}" aria-label="Tu nombre, opcional">
        <p class="peq" style="margin:6px 0 0">No se guarda en la app: lo tendrás que escribir cada vez.</p></div>
      <h2 class="sec">Qué incluir</h2>
      ${SECCIONES.map(([k, t, a]) => interruptor(k, t, a, est.incluir[k])).join('')}
      <h2 class="sec">Opcional <small class="peq">(apagado por defecto)</small></h2>
      ${OPCIONALES.map(([k, t, a]) => interruptor(k, t, a, est.incluir[k])).join('')}
      <h2 class="sec">Notas para tu médico</h2>
      <textarea id="inf-notas" maxlength="800" rows="4" placeholder="Algo que quieras comentar en la consulta (opcional)" aria-label="Notas para tu médico, opcional">${esc(est.notas)}</textarea>
      <p class="peq" style="margin:6px 0 0">Tampoco se guardan. Salen en el informe, en la primera página.</p>
      <h2 class="sec">Vista previa</h2>
      <div class="inf-barra"><span class="peq">${g.paginas.length} ${g.paginas.length === 1 ? 'página' : 'páginas'}</span>
        <button class="btn" data-acc="ampliar" aria-pressed="${est.ampliar}">${est.ampliar ? 'Reducir' : 'Ampliar'}</button></div>
      <div class="inf-prev${est.ampliar ? ' grande' : ''}" id="inf-prev" tabindex="0" aria-label="Vista previa del informe">${vistaPrevia(g)}</div>
      <button class="btn prim" data-acc="crear" style="width:100%;margin-top:12px" ${hay ? '' : 'disabled'}>Crear PDF</button>
      ${listo}${msg}
      <h2 class="sec">Límites</h2>
      <p class="peq">Son tus datos tal como los anotaste: si faltan días, faltan en el informe. Compara con rangos de referencia (FIGO 2018) pero no diagnostica nada; «fuera del rango» solo indica qué conviene comentar. La app no ha sido revisada por ningún profesional sanitario.</p>`;
  }

  // Se llama al escribir en el nombre o en las notas: solo refresca la vista previa (repintar todo quitaría el foco del campo)
  function refrescarPrevia() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      const cont = $('inf-prev');
      if (!cont || E.ajustesPagina() !== 'informe') return;
      cont.innerHTML = vistaPrevia(generar());
    }, 300);
  }
  raiz.addEventListener('input', e => {
    if (E.ajustesPagina() !== 'informe') return;
    if (e.target.id === 'inf-nombre') { est.nombre = e.target.value; refrescarPrevia(); }
    else if (e.target.id === 'inf-notas') { est.notas = e.target.value; refrescarPrevia(); }
  });

  async function crear() {
    const g = generar();
    if (!g.D.diasConDatos) { decir('No hay datos en este periodo para crear el informe.', 'error'); return; }
    const archivo = new File([g.pdf()], `Emilia-informe-${E.hoy()}.pdf`, { type: 'application/pdf' });
    const r = await entregar(archivo);
    if (r === 'gesto') { est.listo = archivo; est.mensaje = null; repintar(); return; }
    est.listo = null;
    if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
    else decir(`PDF creado (${g.paginas.length} ${g.paginas.length === 1 ? 'página' : 'páginas'}).`);
  }

  async function click(e) {
    let b;
    if ((b = e.target.closest('[data-iper]'))) { est.meses = +b.dataset.iper; est.mensaje = null; est.listo = null; repintar(); return; }
    if ((b = e.target.closest('[data-isw]'))) { est.incluir[b.dataset.isw] = !est.incluir[b.dataset.isw]; est.mensaje = null; est.listo = null; repintar(); return; }
    if ((b = e.target.closest('[data-acc]'))) {
      if (b.dataset.acc === 'ampliar') { est.ampliar = !est.ampliar; repintar(); }
      else if (b.dataset.acc === 'crear') await crear();
      else if (b.dataset.acc === 'guardar-listo' && est.listo) {
        const r = await entregar(est.listo);
        if (r === 'ok') { est.listo = null; decir('Archivo guardado.'); }
        else if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
        else decir('No se pudo abrir la hoja de compartir. Inténtalo de nuevo.', 'error');
      }
    }
  }

  E.paginas.informe = {
    titulo: 'Informe para el médico',
    resumen: () => 'PDF opcional',
    abrir: () => { est.nombre = ''; est.notas = ''; est.mensaje = null; est.listo = null; est.ampliar = false; },
    html, click
  };
  E.informe = { generar };
})();
