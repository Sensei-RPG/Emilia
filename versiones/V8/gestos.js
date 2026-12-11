// gestos.js: reconoce deslizar (horizontal y vertical) y pellizcar sobre un elemento.
//
// Cómo funciona por debajo (Pointer Events: un "puntero" por dedo, con el mismo código para dedo y ratón):
//   · Se guardan los dedos que tocan en un mapa (activos).
//   · UN dedo: cuando se mueve más de 10 px se decide la dirección: horizontal (|dx| > |dy|) o vertical.
//       Horizontal -> se avisa continuamente (mover) para que la cuadrícula siga al dedo, y al soltar se decide si "cuenta"
//                     (más de ~18 % del ancho, o un gesto rápido) o si vuelve a su sitio.
//       Vertical   -> al soltar, si recorrió 56 px o fue rápido, se avisa (vertical).
//   · DOS dedos: se mide la distancia entre ellos; si baja al 80 % de la inicial = pellizco hacia dentro ("desampliar"),
//       si sube al 125 % = hacia fuera ("ampliar"). Cada pellizco se avisa UNA vez (no encadena niveles).
//   · Safari de iPhone además avisa de los pellizcos con sus propios eventos (gesturechange): se usan también,
//       por si en algún caso Safari se queda él con los dos dedos.
//   · Tras un gesto, el "clic" que el navegador genera se descarta: así deslizar nunca pulsa un día por error.
// El elemento debe tener CSS touch-action: none (o pan-y si hay scroll vertical) para que el navegador no se quede con el gesto.
const Gestos = (() => {
  const MOV = 10, DENTRO = 0.8, FUERA = 1.25;

  // cb: { horizontal: { empezar(), mover(dx), soltar(dx, cuenta) }, vertical(dir: 'arriba'|'abajo'), pellizco(dir: 'dentro'|'fuera') }
  // op: { filtro(evento) -> ¿este toque empieza en la zona de gestos? }
  function enlazar(el, cb, op = {}) {
    const filtro = op.filtro || (() => true);
    const activos = new Map();
    let uno = null, pinza = null, suprimirHasta = 0, hechoSafari = false;

    const pellizcar = dir => { suprimirHasta = Date.now() + 500; if (cb.pellizco) cb.pellizco(dir); };

    el.addEventListener('pointerdown', e => {
      if (!filtro(e)) return;
      activos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activos.size === 1) uno = { x0: e.clientX, y0: e.clientY, t0: performance.now(), modo: null, dx: 0, dy: 0 };
      else if (activos.size === 2) {
        if (uno && uno.modo === 'h' && cb.horizontal && cb.horizontal.soltar) cb.horizontal.soltar(uno.dx, false);   // el primer dedo no era un deslizamiento
        uno = null;
        const [a, b] = [...activos.values()];
        pinza = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, hecho: false };
      }
    });

    el.addEventListener('pointermove', e => {
      const p = activos.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (activos.size >= 2 && pinza) {
        suprimirHasta = Date.now() + 500;
        const [a, b] = [...activos.values()], r = Math.hypot(a.x - b.x, a.y - b.y) / pinza.d0;
        if (!pinza.hecho && r <= DENTRO) { pinza.hecho = true; pellizcar('dentro'); }
        else if (!pinza.hecho && r >= FUERA) { pinza.hecho = true; pellizcar('fuera'); }
        return;
      }
      if (!uno) return;
      uno.dx = e.clientX - uno.x0; uno.dy = e.clientY - uno.y0;
      if (!uno.modo && (Math.abs(uno.dx) > MOV || Math.abs(uno.dy) > MOV)) {
        uno.modo = Math.abs(uno.dx) > Math.abs(uno.dy) * 1.1 ? 'h' : 'v';
        if (uno.modo === 'h' && !cb.horizontal) uno.modo = 'v';
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* el dedo ya terminó: no importa */ }
        if (uno.modo === 'h' && cb.horizontal.empezar) cb.horizontal.empezar();
      }
      if (uno.modo) suprimirHasta = Date.now() + 500;
      if (uno.modo === 'h') cb.horizontal.mover(uno.dx);
    });

    const fin = (e, cancelado) => {
      if (!activos.has(e.pointerId)) return;
      activos.delete(e.pointerId);
      if (uno && activos.size === 0) {
        const dt = Math.max(1, performance.now() - uno.t0), vx = uno.dx / dt, vy = uno.dy / dt;
        if (uno.modo === 'h') {
          const umbral = Math.max(48, (el.clientWidth || 300) * 0.18), rapido = Math.abs(vx) > 0.5 && Math.abs(uno.dx) > 24;
          cb.horizontal.soltar(uno.dx, !cancelado && (Math.abs(uno.dx) >= umbral || rapido));
        } else if (uno.modo === 'v' && !cancelado && cb.vertical) {
          if (Math.abs(uno.dy) >= 56 || (Math.abs(vy) > 0.4 && Math.abs(uno.dy) > 28)) cb.vertical(uno.dy < 0 ? 'arriba' : 'abajo');
        }
      }
      if (activos.size === 0) { uno = null; pinza = null; }
    };
    el.addEventListener('pointerup', e => fin(e, false));
    el.addEventListener('pointercancel', e => fin(e, true));

    // Safari (iPhone): eventos propios de pellizco
    if (typeof window !== 'undefined' && typeof window.GestureEvent !== 'undefined') {
      el.addEventListener('gesturestart', e => { if (filtro(e)) { e.preventDefault(); hechoSafari = false; } });
      el.addEventListener('gesturechange', e => {
        if (!filtro(e)) return;
        e.preventDefault();
        if (hechoSafari || (pinza && pinza.hecho)) return;
        if (e.scale <= DENTRO) { hechoSafari = true; if (pinza) pinza.hecho = true; pellizcar('dentro'); }
        else if (e.scale >= FUERA) { hechoSafari = true; if (pinza) pinza.hecho = true; pellizcar('fuera'); }
      });
      el.addEventListener('gestureend', () => { hechoSafari = false; });
    }

    // Solo se anula el clic que cae en la zona del gesto (la cuadrícula): los botones de alrededor responden al instante
    el.addEventListener('click', e => { if (Date.now() < suprimirHasta && filtro(e)) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  return { enlazar };
})();
if (typeof module !== 'undefined') module.exports = Gestos;
