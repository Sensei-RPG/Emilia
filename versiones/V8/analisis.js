// analisis.js: pestaña "Análisis". Estadísticas, gráfica de ciclos, historial, temperatura basal y lo más frecuente.
// Solo lee E.hist y E.dias (ya calculados). Las gráficas son SVG dibujado a mano: sin librerías.
(() => {
  const { $, esc, nDias, num } = E;
  const raiz = $('v-analisis');
  // Barra con la punta redondeada y la base recta. Todo son NÚMEROS (si fueran texto, "22"+"117" daría "22117").
  const redondeaArriba = (r, x, y, w, h) => {
    const f = n => Math.round(n * 10) / 10, b = y + h;
    return h <= r ? `M${f(x)} ${f(b)}V${f(y)}H${f(x + w)}V${f(b)}Z`
      : `M${f(x)} ${f(b)}V${f(y + r)}a${r} ${r} 0 0 1 ${r} ${-r}H${f(x + w - r)}a${r} ${r} 0 0 1 ${r} ${r}V${f(b)}Z`;
  };

  // ---------- gráfica de barras: longitud de cada ciclo ----------
  function graficaCiclos() {
    const h = E.hist, ciclos = h.lista.filter(x => x.valido).slice(-12);
    if (!ciclos.length) return '<p class="peq">Con dos reglas anotadas aparecerá aquí la duración de tus ciclos.</p>';
    const L = 28, R = 336, T = 14, B = 140, W = R - L;
    const max = Math.max(...ciclos.map(c => c.largoCiclo));
    const yMax = Math.max(10, Math.ceil(max / 10) * 10);
    const y = v => B - (v / yMax) * (B - T);
    const banda = W / ciclos.length, ancho = Math.min(24, banda - 6);
    const iMax = ciclos.findIndex(c => c.largoCiclo === max);
    let s = '';
    [0, yMax / 2, yMax].forEach(v => {
      s += `<line class="g-eje" x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    });
    if (h.media) s += `<line class="g-media" x1="${L}" x2="${R}" y1="${y(h.media).toFixed(1)}" y2="${y(h.media).toFixed(1)}"/>`;
    ciclos.forEach((c, i) => {
      const cx = L + banda * i + banda / 2, x = cx - ancho / 2, top = y(c.largoCiclo);
      const lec = `Ciclo del ${E.corta(c.inicio)}: ${nDias(c.largoCiclo)}`;
      s += `<path class="g-barra" d="${redondeaArriba(4, x, top, ancho, B - top)}"/>`;
      if (i === ciclos.length - 1 || i === iMax)                         // solo se etiqueta el último y el más largo
        s += `<text x="${cx.toFixed(1)}" y="${(top - 4).toFixed(1)}" text-anchor="middle">${c.largoCiclo}</text>`;
      if (ciclos.length <= 8 || i % 2 === ciclos.length % 2)
        s += `<text x="${cx.toFixed(1)}" y="${B + 16}" text-anchor="middle">${E.MES_CORTO[+c.inicio.slice(5, 7) - 1]}</text>`;
      s += `<rect class="hit" x="${(cx - banda / 2).toFixed(1)}" y="${T}" width="${banda.toFixed(1)}" height="${B - T + 22}" fill="transparent" data-g="ciclos" data-lec="${esc(lec)}"/>`;
    });
    return `<svg class="grafica" viewBox="0 0 340 168" role="img" aria-label="Duración de tus últimos ${ciclos.length} ciclos en días">${s}</svg>
      <p class="peq g-lectura" id="lec-ciclos" aria-live="polite">${h.media ? 'La línea marca tu media. ' : ''}Toca una barra para ver el detalle.</p>`;
  }

  // ---------- línea: temperatura basal ----------
  function graficaTemperatura() {
    const hoy = E.hoy(), desde = E.suma(hoy, -120);
    const pts = Object.values(E.dias).filter(r => typeof r.temperatura === 'number' && r.fecha >= desde && r.fecha <= hoy)
      .sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map(r => ({ f: r.fecha, v: r.temperatura }));
    if (pts.length < 3) return '<p class="peq">Anota tu temperatura basal al menos 3 días y aparecerá aquí la curva.</p>';
    const L = 36, R = 330, T = 14, B = 130, W = R - L;
    const vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs);
    const yMin = Math.floor((mn - 0.1) * 10) / 10, yMax = Math.ceil((mx + 0.1) * 10) / 10;
    const y = v => B - ((v - yMin) / (yMax - yMin)) * (B - T);
    const n0 = E.dif(pts[0].f, pts[0].f), span = Math.max(1, E.dif(pts[0].f, pts[pts.length - 1].f));
    const x = f => L + (E.dif(pts[0].f, f) / span) * W;
    let s = '';
    [yMin, (yMin + yMax) / 2, yMax].forEach(v => {
      s += `<line class="g-eje" x1="${L}" x2="${R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${num(v)}</text>`;
    });
    s += `<path class="g-linea" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.f).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')}"/>`;
    pts.forEach((p, i) => {
      const ultimo = i === pts.length - 1;
      if (pts.length <= 45 || ultimo) s += `<circle class="g-punto" cx="${x(p.f).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"/>`;
      if (ultimo) s += `<text x="${x(p.f).toFixed(1)}" y="${(y(p.v) - 9).toFixed(1)}" text-anchor="end">${num(p.v)}</text>`;
      s += `<circle cx="${x(p.f).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="12" fill="transparent" data-g="temp" data-lec="${esc(E.corta(p.f) + ': ' + num(p.v) + ' °C')}"/>`;
    });
    s += `<text x="${L}" y="${B + 18}" text-anchor="start">${E.corta(pts[0].f)}</text><text x="${R}" y="${B + 18}" text-anchor="end">${E.corta(pts[pts.length - 1].f)}</text>`;
    const tabla = pts.slice(-30).reverse().map(p => `<li><span>${E.corta(p.f)}</span><b>${num(p.v)} °C</b></li>`).join('');
    return `<svg class="grafica" viewBox="0 0 340 152" role="img" aria-label="Temperatura basal de los últimos días, de ${num(mn)} a ${num(mx)} grados">${s}</svg>
      <p class="peq g-lectura" id="lec-temp" aria-live="polite">Toca un punto para ver el valor.</p>
      <details class="tabla"><summary class="peq">Ver los datos en lista</summary><ul class="hist">${tabla}</ul></details>`;
  }

  // ---------- lo más frecuente (últimos 90 días) ----------
  function frecuentes() {
    const hoy = E.hoy(), desde = E.suma(hoy, -90);
    const rec = Object.values(E.dias).filter(r => r.fecha >= desde && r.fecha <= hoy);
    const bloque = (titulo, id) => {
      const cont = {};
      rec.forEach(r => { const v = r[id]; (Array.isArray(v) ? v : v ? [v] : []).forEach(x => { cont[x] = (cont[x] || 0) + 1; }); });
      const top = Object.entries(cont).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5);
      if (!top.length) return '';
      const m = top[0][1];
      return `<h3 class="peq" style="margin:12px 0 4px">${titulo}</h3><ul class="frec">${top.map(([k, n]) =>
        `<li><span class="t">${esc(k)}</span><span class="b"><i style="width:${Math.round(n / m * 100)}%"></i></span><span class="v">${n}</span></li>`).join('')}</ul>`;
    };
    const t = bloque('Ánimo', 'animo') + bloque('Síntomas', 'sintomas') + bloque('Detalles del sangrado', 'sangrado') + bloque('Flujo vaginal', 'moco');
    return t || '<p class="peq">Anota ánimo, síntomas o flujo y aquí verás lo que más se repite.</p>';
  }

  // ---------- precisión de las predicciones (la app se "examina" con tu historial) ----------
  function precision() {
    const r = E.precision(), d = x => `${num(x)} ${x === 1 ? 'día' : 'días'}`;
    if (!r.n) return '<p class="peq">Cuando tengas unos 4 ciclos anotados, aquí verás cuánto se habría equivocado la app con tus propios datos.</p>';
    const fiable = r.n >= 6 ? '' : `<p class="peq">Solo hay ${r.n} ${r.n === 1 ? 'ciclo' : 'ciclos'} para la prueba: el resultado todavía es poco fiable.</p>`;
    const filas = [['Emilia', r.mae, true], ['Media simple de tus ciclos', r.maeMedia], ['Siempre 28 días', r.mae28]]
      .map(([t, v, ours]) => `<li><span class="t">${t}</span><span class="b"><i style="width:${Math.max(4, Math.round(v / Math.max(r.mae, r.maeMedia, r.mae28, 0.1) * 100))}%${ours ? '' : ';opacity:.45'}"></i></span><span class="v">${num(v)}</span></li>`).join('');
    const sen = r.conSenales.n >= 1
      ? `<p class="peq">En ${r.conSenales.n} ${r.conSenales.n === 1 ? 'ciclo' : 'ciclos'} con test de ovulación o temperatura, predecir la regla a mitad de ciclo tuvo un error de <b>${d(r.conSenales.maeCon)}</b> usando esas señales, frente a <b>${d(r.conSenales.maeSin)}</b> sin ellas.</p>` : '';
    return `<p style="margin:0 0 4px"><b>Error medio: ${d(r.mae)}</b></p>
      <p class="peq" style="margin:0 0 8px">Acertó con un margen de ±2 días en ${r.dentro2} de ${r.n} ciclos (±1 día en ${r.dentro1}). Se mide prediciendo cada regla pasada solo con lo que sabías entonces.</p>
      <ul class="frec">${filas}</ul><p class="peq" style="margin:-6px 0 8px">Días de error medio (menos es mejor).</p>
      ${sen}${fiable}
      <button class="btn" data-acc="calculo" style="width:100%;margin-top:6px">Cómo se calcula tu predicción</button>`;
  }

  // ---------- historial ----------
  function historial() {
    const l = E.hist.lista.slice().reverse();
    if (!l.length) return '<p class="peq">Todavía no hay reglas anotadas.</p>';
    // Cada regla es un botón: al tocarla se abre la hoja para editarla o borrarla entera
    return `<p class="peq" style="margin:0 0 6px">Toca una regla para editarla o borrarla.</p><ul class="hist hist-r">${l.slice(0, 36).map(x => {
      const dcha = x.enCurso ? 'En curso' : x.valido ? `Ciclo de ${nDias(x.largoCiclo)}${x.estado === 'largo' ? ' · largo confirmado' : ''}`
        : x.hueco ? `${nDias(x.largoCiclo)} · ¿falta una regla?` : `${nDias(x.largoCiclo)} · no cuenta`;
      return `<li><button class="hist-b" data-reg-ini="${x.inicio}" data-reg-fin="${x.fin}" aria-label="Editar la regla del ${E.rango(x.inicio, x.fin)}"><span><b>${E.rango(x.inicio, x.fin)}</b><br><span class="peq">${nDias(x.duracion)} de regla</span></span><span class="d">${dcha}<span class="chev">›</span></span></button></li>`;
    }).join('')}</ul>${l.length > 36 ? '<p class="peq">Solo se muestran las 36 reglas más recientes.</p>' : ''}`;
  }

  function pintar() {
    const h = E.hist;
    const stats = [
      [h.media !== null ? nDias(Math.round(h.media * 10) / 10).replace('.', ',') : '–', 'Ciclo medio'],
      [h.sd !== null ? `±${num(h.sd)} días` : '–', 'Variación entre ciclos'],
      [h.n ? `${h.min}–${h.max} días` : '–', 'Más corto – más largo'],
      [h.duracionMedia !== null ? nDias(Math.round(h.duracionMedia * 10) / 10).replace('.', ',') : '–', 'Duración de la regla']
    ];
    raiz.innerHTML = `
      <h1>Análisis</h1>
      <div class="stats">${stats.map(([v, t]) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`).join('')}</div>
      <p class="peq" style="margin-top:8px">${h.n} ${h.n === 1 ? 'ciclo válido' : 'ciclos válidos'}. Los ciclos de menos de 18 días o con huecos en los datos no se cuentan.</p>
      <h2 class="sec">Duración de tus ciclos</h2>
      <div class="tarjeta" style="margin-top:0">${graficaCiclos()}</div>
      <h2 class="sec">Precisión de las predicciones</h2>
      <div class="tarjeta" style="margin-top:0">${precision()}</div>
      <h2 class="sec">Temperatura basal</h2>
      <div class="tarjeta" style="margin-top:0">${graficaTemperatura()}</div>
      <h2 class="sec">Lo más frecuente · últimos 90 días</h2>
      <div class="tarjeta" style="margin-top:0">${frecuentes()}</div>
      <h2 class="sec">Historial</h2>
      ${historial()}`;
  }

  // Tocar una barra o un punto muestra su valor justo debajo de la gráfica
  raiz.addEventListener('click', e => {
    const r = e.target.closest('[data-reg-ini]');
    if (r) { E.registro.abrirRegla({ ini: r.dataset.regIni, fin: r.dataset.regFin }); return; }
    if (e.target.closest('[data-acc=calculo]')) { E.irA('ajustes'); E.ajustesAbrir('calculo'); return; }
    const t = e.target.closest('[data-g]');
    if (!t) return;
    const el = $(t.dataset.g === 'ciclos' ? 'lec-ciclos' : 'lec-temp');
    if (el) el.textContent = t.dataset.lec;
  });

  E.vistas.analisis = { pintar };
})();
