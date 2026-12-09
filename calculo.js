// calculo.js: página "Cómo se calcula" dentro de Ajustes. Transparencia total: enseña, paso a paso y con TUS números,
// de dónde sale cada fecha que ves en la app. Todo sale de E.pred.explicacion (lo rellena prediccion.js al calcular).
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

  function html() {
    const p = E.pred;
    if (E.emb) return '<p class="peq">Con el modo embarazo activado no se predicen reglas ni días fértiles.</p>';
    if (p.estado === 'sinDatos') return '<p class="peq">Todavía no hay ninguna regla anotada. Con una sola, la app ya parte de valores típicos (28 días de ciclo, 5 de regla, ovulación 14 días antes de la regla) y los va ajustando a ti.</p>';
    if (p.estado === 'desactualizado') return '<p class="peq">Hace mucho que no hay una regla anotada, así que no se predice nada. Anota la última y se recupera todo.</p>';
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
      <h2 class="sec">Lo que Emilia NO usa</h2>
      <p class="peq">No usa tu edad, peso, altura ni ningún otro dato que no hayas anotado tú en el calendario. Los datos extra mejoran poco la predicción cuando ya existe tu propio historial, y no merece la pena pedirlos. Tampoco compara tus datos con los de nadie: no hay conexión con ningún servidor.</p>
      <p class="peq"><b>Importante:</b> son estimaciones estadísticas. No sirven como método anticonceptivo ni como diagnóstico.</p>
      <button class="btn" data-acc="analisis" style="width:100%">Ver la precisión con mis datos</button>`;
  }

  E.paginas.calculo = {
    titulo: 'Cómo se calcula',
    resumen: () => '',
    html,
    click: e => { if (e.target.closest('[data-acc=analisis]')) E.irA('analisis'); }
  };
})();
