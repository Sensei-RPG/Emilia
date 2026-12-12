// hoy.js: pestaña "Hoy". Anillo del ciclo, titular, botones rápidos, tira de 7 días, fase del ciclo (V9) y detalles.
// Todo se calcula a partir de E.pred / E.hist / E.emb (ya calculados en ui.js): aquí solo se dibuja.
(() => {
  const { $, esc, nDias, corta, rango } = E;
  const raiz = $('v-hoy');

  // ---------- el anillo ----------
  // Un círculo = un ciclo. El día d ocupa el trozo entre (d-1)/L y d/L de la vuelta, empezando arriba.
  const pt = (f, r) => { const a = f * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
  const arco = (f1, f2, r = 84) => {
    f2 = Math.min(f2, 0.9999); f1 = Math.max(0, f1);
    if (f2 <= f1) return '';
    const [x1, y1] = pt(f1, r), [x2, y2] = pt(f2, r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${f2 - f1 > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const trazo = (clase, d) => d ? `<path class="${clase}" d="${d}" fill="none" stroke-width="14"/>` : '';

  function anilloSVG(p) {
    let dentro = '', desc = 'Anillo del ciclo';
    const fondo = '<circle class="arco-fondo" cx="100" cy="100" r="84" fill="none" stroke-width="14"/>';
    if (E.emb && E.emb.valido) {
      dentro = trazo('arco-prog', arco(0, E.emb.progreso));
      desc = `Embarazo: ${Math.round(E.emb.progreso * 100)} % del camino`;
    } else if (p.cicloEstimado) {
      const L = p.cicloEstimado, d = p.diaCiclo;
      dentro += trazo('arco-regla', arco(0, p.duracion / L));
      if (E.ajustes.fertil) {
        const ov = L + 1 - p.lutea;                                  // día del ciclo en que se estima la ovulación
        dentro += trazo('arco-fertil', arco((ov - 6) / L, (ov + 1) / L));
        const [ox, oy] = pt((ov - 0.5) / L, 84);
        dentro += `<circle class="punto-ov" cx="${ox.toFixed(2)}" cy="${oy.toFixed(2)}" r="6"/>`;
      }
      const [hx, hy] = pt(Math.min(d - 0.5, L - 0.3) / L, 84);       // en retraso, el marcador se queda al final
      dentro += `<circle class="marca-hoy" cx="${hx.toFixed(2)}" cy="${hy.toFixed(2)}" r="9"/>`;
      desc = `Día ${d} de un ciclo estimado de ${L} días`;
    }
    return `<svg viewBox="0 0 200 200" role="img" aria-label="${desc}">${fondo}${dentro}</svg>`;
  }

  // ---------- textos del centro del anillo ----------
  function textos() {
    const p = E.pred, peri = E.ajustes.perimenopausia;
    if (p.estado === 'embarazo') {
      const m = E.emb;
      if (!m.valido) return ['Embarazo', 'La fecha de tu última regla no es válida. Revísala en Ajustes.'];
      return [`Semana ${m.semanas} + ${m.diasExtra}`, m.faltan >= 0 ? `Faltan ${nDias(m.faltan)} para la fecha probable` : `Han pasado ${nDias(-m.faltan)} de la fecha probable`];
    }
    if (p.estado === 'sinDatos') return ['Anota tu primera regla', 'Pulsa «Mi regla empezó hoy» o anota una regla pasada desde el calendario.'];
    const sinRegla = () => {
      const u = E.hist.lista[E.hist.lista.length - 1];
      return u ? E.dif(u.fin, E.hoy()) : p.diasSinRegla;
    };
    if (p.estado === 'desactualizado') {
      if (peri) return [`Llevas ${nDias(p.diasSinRegla)} sin regla`, 'En la perimenopausia es habitual. Anótala cuando vuelva.'];
      return ['Hace tiempo que no anotas una regla', 'Anota la última para recuperar las predicciones.'];
    }
    if (p.estado === 'enRegla') return [`Día ${p.diaRegla} de tu regla`, `Próxima regla: ${corta(p.proxima.inicio)} (${E.entre(p.proxima.desde, p.proxima.hasta)})`];
    if (p.estado === 'retraso') {
      if (peri) return [`Llevas ${nDias(sinRegla())} sin regla`, 'Los ciclos pueden alargarse. Si te baja, anótala.'];
      return [`Retraso de ${nDias(p.retraso)}`, 'Si ya te ha bajado, anótalo y las predicciones se actualizan.'];
    }
    if (p.diasHastaRegla === 0) return ['Tu regla debería llegar hoy', `Puede llegar ${E.entre(p.proxima.desde, p.proxima.hasta)}`];
    return [p.diasHastaRegla === 1 ? 'Próxima regla mañana' : `Próxima regla en ${nDias(p.diasHastaRegla)}`, `${corta(p.proxima.inicio)} (${E.entre(p.proxima.desde, p.proxima.hasta)})`];
  }

  // ---------- tira de 7 días ----------
  function semana() {
    const hoy = E.hoy();
    let h = '';
    for (let i = -3; i <= 3; i++) {
      const f = E.suma(hoy, i), [a, m, d] = E.partes(f);
      const letra = ['L', 'M', 'X', 'J', 'V', 'S', 'D'][(new Date(a, m - 1, d).getDay() + 6) % 7];
      h += `<div class="col"><span class="dsem">${letra}</span>${E.botonDia(f)}</div>`;
    }
    return `<div class="semana">${h}</div>`;
  }

  // ---------- avisos de copia de seguridad ----------
  function bannerCopia() {
    if (!Object.keys(E.dias).length) return '';                      // sin datos no hay nada que perder
    const u = E.ajustes.ultimaCopia;
    if (!u) return '<div class="banner">Aún no has hecho ninguna copia de seguridad.<button data-acc="copia">Hacer copia</button></div>';
    const n = E.dif(u.slice(0, 10), E.hoy());
    return n > 30 ? `<div class="banner">Hace ${nDias(n)} de tu última copia de seguridad.<button data-acc="copia">Hacer copia</button></div>` : '';
  }

  // ¿Falta una regla por anotar? Si entre dos reglas hay un hueco mucho más largo que tu ciclo normal, se pregunta (la última sospecha)
  function bannerHueco() {
    const lista = (E.hist.huecos || []).filter(h => E.dif(h.inicio, E.hoy()) <= 400);
    const h = lista[lista.length - 1];
    if (!h || E.emb) return '';
    const sig = E.suma(h.inicio, h.largoCiclo), faltan = h.faltan || 1;
    const max = E.ajustes.perimenopausia ? 120 : 60;
    return `<div class="banner hueco" role="group" aria-label="Posible regla sin anotar">
      <div>Entre tu regla del <b>${corta(h.inicio)}</b> y la del <b>${corta(sig)}</b> pasaron ${nDias(h.largoCiclo)}. ¿Se te olvidó anotar ${faltan === 1 ? 'una regla' : 'alguna regla'}? Mientras tanto ese ciclo no cuenta para calcular.</div>
      <div class="banner-btns"><button data-acc="hueco-anotar" data-ini="${h.sugerida}">Anotar la que falta</button>
        <button data-acc="hueco-ok" data-ini="${h.inicio}">${h.largoCiclo <= max ? 'Fue un ciclo largo' : 'No, ignorar'}</button></div></div>`;
  }

  // ---------- tarjetas ----------
  function tarjetaSenales() {
    const p = E.pred, s = p.senal;
    if (!s || !E.ajustes.fertil || E.emb) return '';
    const hoy = E.hoy(), l = [];
    if (s.temperatura) l.push(`Tu temperatura subió el ${corta(s.temperatura.subida)}: la ovulación se confirma <b>después</b> de ocurrir, y fue hacia el ${corta(s.temperatura.fecha)}.`);
    if (s.lh) l.push(`Test de ovulación positivo el ${corta(s.lh.positivo)}: la ovulación suele llegar en 24-36 horas, hacia el ${corta(s.lh.fecha)}.`);
    if (s.moco && E.dif(s.moco.ultimo, hoy) <= 3) l.push('Anotaste flujo de «clara de huevo» hace poco: suele coincidir con los días más fértiles.');
    if (!l.length) return '';
    return `<div class="tarjeta"><h3>Señales de este ciclo</h3>${l.map(t => `<p>${t}</p>`).join('')}
      <p class="peq">Estas señales ajustan la ovulación y, con temperatura o test, también la próxima regla.</p></div>`;
  }
  function tarjetaPeri() {
    if (!E.ajustes.perimenopausia) return '';
    const cont = {};
    for (let i = 0; i < 30; i++) {
      const r = E.dias[E.suma(E.hoy(), -i)];
      if (r && r.peri) r.peri.forEach(s => { cont[s] = (cont[s] || 0) + 1; });
    }
    const top = Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const cuerpo = top.length
      ? `<p>Últimos 30 días: ${top.map(([s, n]) => `${esc(s.toLowerCase())} (${n})`).join(', ')}.</p>`
      : '<p class="peq">Anota tus síntomas en el registro del día y aquí verás los más frecuentes.</p>';
    const meno = E.pred.estado === 'desactualizado' && E.pred.diasSinRegla >= 365
      ? '<p>Llevas más de 12 meses sin regla. Suele considerarse menopausia: es buen momento para comentarlo con tu médica o médico.</p>' : '';
    return `<div class="tarjeta"><h3>Perimenopausia</h3>${cuerpo}${meno}</div>`;
  }

  // V9: la fase del ciclo en palabras («Día 22 · fase lútea») con una frase prudente. Fase.de() decide si hay datos
  // suficientes: si devuelve null no se pinta nada. El título lleva aria-label sin el «·» para que VoiceOver lo lea bien.
  function tarjetaFase() {
    const f = Fase.de(E.pred, { fertil: E.ajustes.fertil, perimenopausia: E.ajustes.perimenopausia });
    if (!f) return '';
    return `<section class="tarjeta tarjeta-fase" data-fase="${f.clave}" aria-labelledby="fase-titulo">
      <h3 id="fase-titulo" aria-label="${esc(f.lector)}">${esc(f.titulo)}</h3>
      <p>${esc(f.frase)}</p>
      <p class="peq">${esc(f.aviso)}</p></section>`;
  }

  function tarjetaEmbarazo() {
    const m = E.emb;
    if (!m || !m.valido) return '';
    return `<div class="tarjeta"><h3>Embarazo</h3>
      <p>Trimestre ${m.trimestre} · ${m.semanas} semanas y ${nDias(m.diasExtra)}.</p>
      <p>Fecha probable de parto: <b>${E.diaLargo(m.parto)}</b>.</p>
      <p class="peq">Cálculo orientativo con la fecha de tu última regla (regla de Naegele). No sustituye el seguimiento médico.</p></div>`;
  }

  function detalles(p) {
    if (!p.cicloEstimado) return '';
    const hoy = E.hoy(), filas = [['Día del ciclo', p.diaCiclo]];
    filas.push(['Próxima regla', p.estado === 'retraso' ? 'Esperada hoy' : `${corta(p.proxima.inicio)} · ${E.entre(p.proxima.desde, p.proxima.hasta)}`]);
    if (E.ajustes.fertil) {
      const ov = p.ovulacionActual;
      if (ov && ov.nivel === 'confirmada') filas.push(['Ovulación', `${corta(ov.fecha)} · confirmada con tu temperatura`]);
      else if (ov && ov.fuente === 'test de ovulación') filas.push(['Ovulación estimada', `${corta(ov.fecha)} · según tu test de ovulación`]);
      const fer = p.predicciones.find(x => x.fertilHasta >= hoy);
      if (fer) {
        if (!ov || ov.nivel === 'indicio') filas.push(['Ovulación estimada', `${corta(fer.ovulacion)} (±${nDias(fer.ovMargen)})`]);
        filas.push(['Ventana fértil', rango(fer.fertilDesde, fer.fertilHasta)]);
      }
    }
    filas.push(['Duración de la regla', nDias(p.duracion)]);
    return `<dl class="detalles">${filas.map(([k, v]) => `<div class="fila"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }

  function pintar() {
    const p = E.pred, hoy = E.hoy();
    const [titulo, sub] = textos();
    const botones = [];
    if (p.estado !== 'embarazo') {
      if (p.estado === 'enRegla') botones.push('<button class="btn prim" data-acc="fin">Hoy fue mi último día de regla</button>');
      else botones.push('<button class="btn prim" data-acc="inicio">Mi regla empezó hoy</button>');
    }
    botones.push('<button class="btn" data-acc="dia">Anotar mi día</button>');

    let prob = '';
    if (E.ajustes.fertil && p.estado !== 'embarazo') {
      const pr = Prediccion.probabilidad(p, hoy);
      if (pr) prob = `<p style="text-align:center;margin:0 0 12px">Probabilidad de embarazo hoy: <span class="etq">${pr.nivel}</span></p>`;
    }

    const base = p.nCiclos === 0 ? 'los valores típicos (28 días)' : p.nCiclos === 1 ? '1 ciclo anotado' : `${p.nCiclos} ciclos anotados`;
    const nota = p.estado === 'sinDatos' || p.estado === 'embarazo' ? ''
      : `<p class="note">Estimación basada en ${base}${p.nCiclos < 3 ? '. Con pocos ciclos es solo orientativa' : ''}. Son estimaciones y no sirven como método anticonceptivo.</p>`;

    raiz.innerHTML = `
      <h1>Emilia</h1>
      ${bannerCopia()}${bannerHueco()}
      <p class="fecha-hoy">${E.diaLargo(hoy)}</p>
      <div class="anillo">${anilloSVG(p)}
        <div class="anillo-centro" aria-live="polite"><div class="anillo-titulo">${esc(titulo)}</div><div class="anillo-sub">${esc(sub)}</div></div>
      </div>
      ${prob}
      <div class="btns">${botones.join('')}</div>
      ${semana()}
      ${tarjetaFase()}${tarjetaEmbarazo()}${tarjetaPeri()}${tarjetaSenales()}
      ${detalles(p)}${nota}`;
  }

  // ---------- botones ----------
  async function guardarLista(lista) {
    try { if (lista.length) await BD.guardarVarios(lista); } catch (e) { E.avisar(E.FALLO); return; }
    await E.refrescar();
  }
  raiz.addEventListener('click', e => {
    const dia = e.target.closest('.dia');
    if (dia) { E.registro.abrir(dia.dataset.fecha); return; }
    const b = e.target.closest('[data-acc]');
    if (!b) return;
    const acc = b.dataset.acc, hoy = E.hoy();
    if (acc === 'dia') E.registro.abrir(hoy);
    else if (acc === 'copia') { E.irA('ajustes'); E.ajustesAbrir('copia'); }
    else if (acc === 'hueco-anotar') {
      const ini = b.dataset.ini;
      E.registro.abrirRegla(null, { ini, fin: E.suma(ini, Math.max(0, Math.round(E.pred.duracion || 5) - 1)) });
    } else if (acc === 'hueco-ok') {
      E.guardarAjuste('huecosOk', [...new Set([...(E.ajustes.huecosOk || []), b.dataset.ini])].slice(-200));
    }
    else if (acc === 'inicio') {
      const previo = E.dias[hoy];
      const flujo = previo && previo.regla && previo.regla !== 'Manchado' ? previo.regla : 'Medio';
      guardarLista([{ ...(previo || { fecha: hoy }), regla: flujo }]);
    } else if (acc === 'fin') {
      // rellena con flujo "Medio" los días sin anotar desde el primer día de esta regla hasta hoy
      const lista = [];
      for (let f = E.pred.ultimoInicio; f <= hoy; f = E.suma(f, 1)) {
        const previo = E.dias[f];
        if (previo && previo.regla) continue;
        lista.push({ ...(previo || { fecha: f }), regla: 'Medio' });
      }
      guardarLista(lista);
    }
  });

  E.vistas.hoy = { pintar };
})();
