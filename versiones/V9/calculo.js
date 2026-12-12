// calculo.js: página "Cómo se calcula" dentro de Ajustes. Transparencia total: enseña, paso a paso y con TUS números,
// de dónde sale cada fecha que ves en la app. Todo sale de E.pred.explicacion (lo rellena prediccion.js al calcular).
// V9: aquí vive también el HISTORIAL de reglas (antes estaba en la pestaña Análisis). Cada fila abre la regla para editarla o borrarla.
(() => {
  const { $, esc, nDias, num, corta } = E;

  const ETIQUETA = { valido: 'Se usa', largo: 'Se usa (lo confirmaste)', corto: 'No cuenta: menos de 18 días', hueco: 'No cuenta: ¿falta una regla?', revisado: 'No cuenta: demasiado largo' };

  function ciclos(ex) {
    if (!ex.ciclos.length) return '<p class="peq">Todavía no hay ciclos completos (hacen falta al menos 2 reglas anotadas).</p>';
    const usables = ex.ciclos.filter(c => c.estado === 'valido' || c.estado === 'largo');
    const desde = usables.length - ex.usados.length;                  // los últimos 6 usables son los que entran en la media
    const filas = ex.ciclos.map(c => {
      const sirve = c.estado === 'valido' || c.estado === 'largo';
      let etq = ETIQUETA[c.estado] || c.estado, peso = '';
      if (sirve) {
        const i = usables.indexOf(c) - desde;
        if (i >= 0) {
          const u = ex.usados[i];
          etq = `Pesa ${Math.round(u.peso / ex.usados.reduce((a, x) => a + x.peso, 0) * 100)} %${u.recortado ? ` · recortado a ${num(u.usado)}` : ''}`;
        } else etq = 'Demasiado antiguo: ya no entra en la media';
      }
      return `<li class="${sirve ? '' : 'sin'}"><span><b>${nDias(c.largo)}</b> <span class="peq">desde el ${corta(c.inicio)}</span></span><span class="peq">${esc(etq)}</span></li>`;
    }).join('');
    return `<ul class="hist calc">${filas}</ul>`;
  }

  // ---------- historial de reglas (movido desde Análisis en la V9) ----------
  // Cada regla es un botón: al tocarla se abre la hoja para editarla o borrarla entera (el clic se atiende más abajo).
  function historial() {
    const l = E.hist.lista.slice().reverse();
    if (!l.length) return '<p class="peq">Todavía no hay reglas anotadas.</p>';
    return `<p class="peq" style="margin:0 0 6px">Toca una regla para editarla o borrarla.</p><ul class="hist hist-r">${l.slice(0, 36).map(x => {
      const dcha = x.enCurso ? 'En curso' : x.valido ? `Ciclo de ${nDias(x.largoCiclo)}${x.estado === 'largo' ? ' · largo confirmado' : ''}`
        : x.hueco ? `${nDias(x.largoCiclo)} · ¿falta una regla?` : `${nDias(x.largoCiclo)} · no cuenta`;
      return `<li><button class="hist-b" data-reg-ini="${x.inicio}" data-reg-fin="${x.fin}" aria-label="Editar la regla del ${E.rango(x.inicio, x.fin)}"><span><b>${E.rango(x.inicio, x.fin)}</b><br><span class="peq">${nDias(x.duracion)} de regla</span></span><span class="d">${dcha}<span class="chev">›</span></span></button></li>`;
    }).join('')}</ul>${l.length > 36 ? '<p class="peq">Solo se muestran las 36 reglas más recientes.</p>' : ''}`;
  }
  // La sección entera (título + lista). Se enseña SIEMPRE, también en embarazo o sin predicción: editar una regla no depende de eso.
  const seccionHistorial = () => `<h2 class="sec">Historial de reglas</h2>${historial()}`;

  function html() {
    const p = E.pred;
    if (E.emb) return '<p class="peq">Con el modo embarazo activado no se predicen reglas ni días fértiles.</p>' + seccionHistorial();
    if (p.estado === 'sinDatos') return '<p class="peq">Todavía no hay ninguna regla anotada. Con una sola, la app ya parte de valores típicos (28 días de ciclo, 5 de regla, ovulación 14 días antes de la regla) y los va ajustando a ti.</p>' + seccionHistorial();
    if (p.estado === 'desactualizado') return '<p class="peq">Hace mucho que no hay una regla anotada, así que no se predice nada. Anota la última y se recupera todo.</p>' + seccionHistorial();
    const ex = p.explicacion, pr = p.proxima;
    const fuenteCiclo = {
      manual: `Tienes puesto a mano un ciclo de <b>${p.cicloEstimado} días</b> (Ajustes › Ciclo): manda sobre el cálculo.`,
      tuyos: `La media de tus últimos ${p.nCiclos} ciclos, con más peso a los recientes, da <b>${p.cicloEstimado} días</b>.`,
      mezcla: `Con solo ${p.nCiclos} ${p.nCiclos === 1 ? 'ciclo' : 'ciclos'}, tus datos se mezclan con el ciclo típico de 28 días (hasta tener 3 ciclos): <b>${p.cicloEstimado} días</b>.`,
      tipico: 'Aún no hay ciclos completos: se usa el valor típico de <b>28 días</b>.'
    }[ex.fuenteCiclo];
    const recorte = ex.usados.some(u => u.recortado)
      ? `<p class="peq">Un ciclo muy distinto del resto se <b>recorta</b> (mediana ${num(ex.mediana)} ± ${num(ex.limite)} días) para que uno raro no desvíe la predicción. En el margen sí cuenta entero.</p>` : '';
    const lut = { manual: `Fase lútea de <b>${ex.lutea} días</b>, puesta por ti en Ajustes.`, tuya: `Fase lútea de <b>${ex.lutea} días</b>: es la tuya, medida en ${ex.luteaMuestras} ciclos con test de ovulación o temperatura.`,
      estandar: `Fase lútea de <b>${ex.lutea} días</b> (valor estándar). Si anotas tests de ovulación o temperatura en al menos 2 ciclos, la app aprende la tuya.` }[ex.luteaFuente];
    const fuenteProx = ex.fuenteProxima === 'calendario'
      ? `La próxima regla sale del <b>calendario</b>: último inicio (${corta(p.ultimoInicio)}) + ${p.cicloEstimado} días.`
      : `La próxima regla se cuenta desde tu <b>${esc(ex.fuenteProxima)}</b>: ovulación + ${ex.lutea} días. Con una ovulación medida el margen baja a ±2 días.`;
    const sen = p.senal && (p.senal.lh || p.senal.temperatura || p.senal.moco)
      ? `<ul class="vista-previa">${p.senal.temperatura ? `<li>Temperatura: subida el ${corta(p.senal.temperatura.subida)} (3 días por encima de los 6 anteriores) → ovulación hacia el ${corta(p.senal.temperatura.fecha)}.</li>` : ''}${p.senal.lh ? `<li>Test positivo el ${corta(p.senal.lh.positivo)} → ovulación hacia el ${corta(p.senal.lh.fecha)}.</li>` : ''}${p.senal.moco ? `<li>Flujo «clara de huevo» hasta el ${corta(p.senal.moco.ultimo)}: señal débil (±2 días).</li>` : ''}</ul>`
      : '<p class="peq">Este ciclo no tiene tests de ovulación, temperatura ni flujo «clara de huevo» anotados, así que la ovulación es solo una estimación por calendario.</p>';
    return `<p class="peq">Aquí ves de dónde sale cada fecha. Nada se calcula en servidores: todo ocurre en tu iPhone, solo con lo que has anotado.</p>

      <h2 class="sec">1 · Tus ciclos</h2>${ciclos(ex)}
      <h2 class="sec">2 · Ciclo esperado</h2>
      <p>${fuenteCiclo}</p>${recorte}
      <h2 class="sec">3 · Margen de error</h2>
      <p>La variación entre tus ciclos es de <b>${num(ex.sd)} días</b> (desviación típica${p.nCiclos < 3 ? ', valor por defecto porque hay menos de 3 ciclos' : ''}), así que la próxima regla se da con un margen de <b>±${pr.margen} ${pr.margen === 1 ? 'día' : 'días'}</b>${ex.perimenopausia ? ' (más amplio por el modo perimenopausia)' : ''}. El margen crece con la distancia: a 6 meses vista llega a ±${p.predicciones[p.predicciones.length - 1].margen} días. Por eso las fechas lejanas se ven más tenues.</p>
      <h2 class="sec">4 · Ovulación y días fértiles</h2>
      <p>${lut} La ovulación se estima como la próxima regla menos esos días; la ventana fértil abarca los 5 días anteriores a la ovulación, el día de la ovulación y el siguiente.</p>
      <h2 class="sec">5 · Señales de este ciclo</h2>${sen}
      <p>${fuenteProx}</p>
      <h2 class="sec">Resultado</h2>
      <div class="bloque">
        <p style="margin:0 0 4px">Próxima regla: <b>${corta(pr.inicio)}</b> (${E.entre(pr.desde, pr.hasta)})</p>
        <p style="margin:0 0 4px">Duración de la regla: <b>${nDias(ex.duracion)}</b>${ex.duracionManual ? ' (puesta por ti)' : ex.nDuraciones ? ` (media de ${ex.nDuraciones} ${ex.nDuraciones === 1 ? 'regla' : 'reglas'})` : ' (valor típico)'}</p>
        ${E.ajustes.fertil ? `<p style="margin:0">Ovulación estimada: <b>${corta(pr.ovulacion)}</b> (±${pr.ovMargen}) · ventana fértil ${E.rango(pr.fertilDesde, pr.fertilHasta)}</p>` : ''}
      </div>
      ${seccionHistorial()}
      <h2 class="sec">Lo que Emilia NO usa</h2>
      <p class="peq">No usa tu edad, peso, altura ni ningún otro dato que no hayas anotado tú en el calendario. Los datos extra mejoran poco la predicción cuando ya existe tu propio historial, y no merece la pena pedirlos. Tampoco compara tus datos con los de nadie: no hay conexión con ningún servidor.</p>
      <p class="peq"><b>Importante:</b> son estimaciones estadísticas. No sirven como método anticonceptivo ni como diagnóstico.</p>
      <button class="btn" data-acc="analisis" style="width:100%">Ver la precisión con mis datos</button>`;
  }

  E.paginas.calculo = {
    titulo: 'Cómo se calcula',
    resumen: () => '',
    html,
    click: e => {
      const r = e.target.closest('[data-reg-ini]');
      if (r) { E.registro.abrirRegla({ ini: r.dataset.regIni, fin: r.dataset.regFin }); return; }
      if (e.target.closest('[data-acc=analisis]')) E.irA('analisis');
    }
  };
})();
