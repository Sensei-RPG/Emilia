// arrastrar.js: reordenar una lista (<ul> con <li data-id="...">) arrastrando con el dedo.
//
// Dos maneras de empezar a arrastrar, como pediste:
//   · tocar el ASA (≡) y mover: empieza al instante
//   · mantener pulsada CUALQUIER parte de la fila ~0,35 s sin moverla: la fila "se levanta" y ya puedes arrastrar
// Si el dedo se mueve ANTES de que pase ese tiempo, se entiende que quieres hacer scroll y no se arrastra nada.
//
// Cómo funciona por debajo:
//   - La fila que arrastras sigue al dedo con un transform (translateY): no se mueve en el documento, solo "se dibuja" desplazada.
//   - Cuando su centro pasa por encima/debajo del centro de una vecina, se intercambian en el DOM (la vecina salta a su sitio
//     con una pequeña animación) y la fila arrastrada sigue pegada al dedo.
//   - Al soltar se lee el orden final de los <li> y se avisa con onSoltar(ids). Quien llama guarda y repinta.
//   - Cerca del borde de la pantalla la página se desplaza sola (auto-scroll) para poder llegar a filas lejanas.
// Teclado y lector de pantalla: el asa admite ArrowUp / ArrowDown (onMover).
const Arrastrar = (() => {
  const RETARDO = 350;          // ms de pulsación larga
  const TOLERANCIA = 10;        // px que puede moverse el dedo mientras se espera sin que cuente como scroll
  const BORDE_SUP = 70, BORDE_INF = 140;   // px desde el borde de la pantalla donde empieza el auto-scroll (abajo hay barra de pestañas)
  const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // opciones: { onSoltar(ids), onMover(id, delta), idDe(li) }
  function activar(ul, opciones) {
    const idDe = opciones.idDe || (li => li.dataset.id);
    let espera = null;      // pulsación larga pendiente: { timer, x, y, li, id }
    let arr = null;         // arrastre en curso: { li, orden, agarre, y, raf }
    let ignorarClic = 0;

    const filas = () => [...ul.children].filter(x => x.matches('li[data-id]'));

    function mover() {
      if (!arr) return;
      const li = arr.li, caja = ul.getBoundingClientRect();
      const altoFila = li.offsetHeight;
      // posición visual deseada de la fila: la del dedo menos el punto por donde se agarró (limitada a la lista)
      let top = arr.y - arr.agarre - caja.top;
      top = Math.max(-4, Math.min(ul.offsetHeight - altoFila + 4, top));
      // ¿cruzó el centro de una vecina?  (offsetTop NO incluye transforms, por eso sirve para saber su hueco real)
      const centro = top + altoFila / 2;
      let sig = li.nextElementSibling, ant = li.previousElementSibling;
      while (sig && sig.matches('li[data-id]') && centro > sig.offsetTop + sig.offsetHeight / 2) {
        intercambiar(sig, () => ul.insertBefore(sig, li)); sig = li.nextElementSibling;
      }
      while (ant && ant.matches('li[data-id]') && centro < ant.offsetTop + ant.offsetHeight / 2) {
        intercambiar(ant, () => ul.insertBefore(ant, li.nextSibling)); ant = li.previousElementSibling;
      }
      li.style.transform = `translateY(${(top - li.offsetTop).toFixed(1)}px)`;
    }
    // Mueve una vecina de sitio con animación FLIP: se mide dónde estaba, se coloca y se anima desde donde estaba hasta su sitio
    function intercambiar(el, hacer) {
      const antes = el.getBoundingClientRect().top;
      hacer();
      if (sinMovimiento()) return;
      const dif = antes - el.getBoundingClientRect().top;
      if (!dif) return;
      el.style.transition = 'none'; el.style.transform = `translateY(${dif}px)`;
      requestAnimationFrame(() => { el.style.transition = 'transform .16s ease'; el.style.transform = ''; });
      setTimeout(() => { el.style.transition = ''; }, 220);
    }

    // Bucle de animación: auto-scroll y seguir al dedo
    function bucle() {
      if (!arr) return;
      let v = 0;
      if (arr.y < BORDE_SUP) v = -Math.ceil(((BORDE_SUP - arr.y) / BORDE_SUP) * 16);
      else if (arr.y > window.innerHeight - BORDE_INF) v = Math.ceil(((arr.y - (window.innerHeight - BORDE_INF)) / BORDE_INF) * 16);
      if (v) window.scrollBy(0, v);
      mover();
      arr.raf = requestAnimationFrame(bucle);
    }

    function empezar(li, y) {
      limpiarEspera();
      const caja = li.getBoundingClientRect();
      arr = { li, orden: filas().map(idDe), agarre: y - caja.top, y, raf: 0 };
      li.classList.add('arrastrando'); ul.classList.add('en-arrastre');
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* no pasa nada si el móvil no lo permite */ } }
      document.addEventListener('pointermove', alMover, true);
      document.addEventListener('pointerup', alSoltar, true);
      document.addEventListener('pointercancel', alCancelar, true);
      document.addEventListener('keydown', alTecla, true);
      document.addEventListener('touchmove', evitarScroll, { passive: false, capture: true });
      arr.raf = requestAnimationFrame(bucle);
    }
    // iOS: mientras arrastras no debe moverse la página con el dedo
    function evitarScroll(e) { if (arr && e.cancelable) e.preventDefault(); }

    function terminar() {
      if (!arr) return null;
      cancelAnimationFrame(arr.raf);
      const { li, orden } = arr; arr = null;
      li.classList.remove('arrastrando'); ul.classList.remove('en-arrastre'); li.style.transform = '';
      document.removeEventListener('pointermove', alMover, true);
      document.removeEventListener('pointerup', alSoltar, true);
      document.removeEventListener('pointercancel', alCancelar, true);
      document.removeEventListener('keydown', alTecla, true);
      document.removeEventListener('touchmove', evitarScroll, { capture: true });
      ignorarClic = Date.now() + 400;                       // el "clic" que el navegador genera al levantar el dedo no debe pulsar nada
      return orden;
    }
    function alMover(e) {
      if (!arr) return;
      arr.y = e.clientY;
      if (e.cancelable) e.preventDefault();
    }
    function alSoltar() {
      const antes = terminar();
      if (!antes) return;
      const ahora = filas().map(idDe);
      if (ahora.join('\u0001') !== antes.join('\u0001')) opciones.onSoltar(ahora);
    }
    function alCancelar() {                                  // el sistema se quedó con el gesto: se deja todo como estaba
      const antes = terminar();
      if (antes) { const m = new Map(filas().map(li => [idDe(li), li])); antes.forEach(id => ul.appendChild(m.get(id))); }
    }
    function alTecla(e) { if (e.key === 'Escape') { e.preventDefault(); alCancelar(); } }

    function limpiarEspera() { if (espera) { clearTimeout(espera.timer); espera = null; } }

    ul.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const li = e.target.closest('li[data-id]');
      if (!li || !ul.contains(li) || arr) return;
      if (e.target.closest('input, textarea, select')) return;
      if (e.target.closest('.asa')) { e.preventDefault(); empezar(li, e.clientY); return; }   // el asa: al instante
      limpiarEspera();
      espera = { x: e.clientX, y: e.clientY, li, timer: setTimeout(() => { const l = espera && espera.li, y = espera && espera.y; if (l) empezar(l, y); }, RETARDO) };
    });
    ul.addEventListener('pointermove', e => {
      if (espera && (Math.abs(e.clientX - espera.x) > TOLERANCIA || Math.abs(e.clientY - espera.y) > TOLERANCIA)) limpiarEspera();   // era scroll
      else if (espera) { espera.y = e.clientY; }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => ul.addEventListener(t, () => { if (!arr) limpiarEspera(); }));
    ul.addEventListener('contextmenu', e => e.preventDefault());           // la pulsación larga no debe abrir menús del sistema
    ul.addEventListener('click', e => {                                     // tras arrastrar, el clic que sobra se descarta
      if (Date.now() < ignorarClic) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    // Teclado / VoiceOver: ArrowUp y ArrowDown en el asa
    ul.addEventListener('keydown', e => {
      const asa = e.target.closest && e.target.closest('.asa');
      if (!asa || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      if (opciones.onMover) opciones.onMover(idDe(asa.closest('li')), e.key === 'ArrowUp' ? -1 : 1);
    });

    return () => { limpiarEspera(); if (arr) alCancelar(); };
  }

  return { activar };
})();
if (typeof module !== 'undefined') module.exports = Arrastrar;
