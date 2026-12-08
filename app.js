// app.js: el arranque. Conecta la barra de pestañas, carga los datos y pinta.
// Las pantallas viven en hoy.js, calendario.js, analisis.js y ajustes.js; el estado compartido en ui.js.
(() => {
  document.querySelectorAll('.tab').forEach(b => { b.onclick = () => E.irA(b.dataset.vista); });

  // Si la app se queda abierta y cambia el día (o vuelves a ella), se recalcula todo
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !E.registro.abierta()) E.refrescar();
  });

  // Service worker (modo sin conexión)
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

  E.irA('hoy');
  E.refrescar();
})();
