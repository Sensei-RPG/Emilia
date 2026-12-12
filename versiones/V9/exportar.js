// exportar.js (V9): exportar tus datos como una hoja de cálculo (CSV) desde Ajustes › Datos.
//
//   días anotados (E.dias) ──▶ Exportar.crearCSV()  ──▶ texto CSV ──▶ archivo .csv ──▶ hoja de compartir / descarga
//                                (función PURA)                       (solo en el navegador, al final del archivo)
//
// Formato pensado para abrirlo con EXCEL EN ESPAÑOL:
//   · UTF-8 con BOM (un carácter invisible al principio que le dice a Excel «esto es UTF-8»; sin él las tildes salen mal).
//   · Separador de columnas: punto y coma «;» (el español usa la coma para los decimales, así que Excel espera «;»).
//   · Decimales con coma («36,5»), por el mismo motivo.
//   · Una fila por cada día anotado, en orden de fecha, y una columna por cada campo del registro (los de Campos.CAMPOS).
//   · Las listas (síntomas, ánimo…) van en una sola celda, unidas con « | ».
//   · Una celda se rodea de comillas si contiene «;», comillas, saltos de línea o espacios al principio o al final;
//     y las comillas de dentro se duplican (""), que es la regla estándar del CSV.
//
// PRIVACIDAD: el CSV NO va cifrado (es texto plano). Por eso la página avisa antes de crearlo.
// Este archivo no conecta con nada: todo ocurre en el iPhone.
const Exportar = (() => {
  const SEP = ';', EOL = '\r\n', BOM = '﻿', UNIR = ' | ';

  // Un valor del registro -> texto de la celda (todavía sin comillas)
  function celda(v) {
    if (v === undefined || v === null || v === '') return '';
    if (Array.isArray(v)) return v.filter(x => x !== undefined && x !== null && x !== '').map(String).join(UNIR);
    if (typeof v === 'number') return Number.isFinite(v) ? String(v).replace('.', ',') : '';   // 36.5 -> «36,5»; el 0 SÍ se escribe
    return String(v);
  }

  // Texto de la celda -> texto listo para el CSV (con comillas solo si hacen falta)
  function escapar(t) {
    t = String(t);
    return /[";\r\n]/.test(t) || /^\s|\s$/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }

  // Cabecera: la fecha y el título de cada campo. campos = Campos.CAMPOS (se pasa de fuera para que esta función no dependa de nada)
  const columnas = campos => [{ id: 'fecha', titulo: 'Fecha' }, ...campos.map(c => ({ id: c.id, titulo: c.titulo }))];

  // dias: lista de registros { fecha: 'AAAA-MM-DD', regla: 'Medio', sintomas: [...], ... } en cualquier orden.
  // Devuelve el CSV completo: BOM + cabecera + una fila por día + salto de línea final.
  function crearCSV(dias, campos) {
    const cols = columnas(campos || []);
    const lista = (Array.isArray(dias) ? dias : []).filter(d => d && typeof d.fecha === 'string')
      .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const filas = [cols.map(c => escapar(c.titulo)).join(SEP), ...lista.map(d => cols.map(c => escapar(celda(d[c.id]))).join(SEP))];
    return BOM + filas.join(EOL) + EOL;
  }

  return { crearCSV, celda, escapar, columnas, SEP, EOL, BOM, UNIR };
})();
if (typeof module !== 'undefined') module.exports = Exportar;   // para poder probarlo con Node

// ---------- el botón en Ajustes › Datos (solo en el navegador) ----------
// ajustes.js pinta la página «Datos» y, para esta parte, le pide el HTML y le pasa los clics a E.exportarCSV.
// El patrón de compartir/descargar es el mismo de copia.js y recordatorios.js (copiado aquí, sin tocar esos archivos).
if (typeof document !== 'undefined' && typeof E !== 'undefined') (() => {
  const { $, esc } = E;
  let mensaje = null, listo = null;       // mensaje { texto, tipo } y archivo preparado que no pudo compartirse a la primera

  const AVISO = 'El archivo CSV NO va cifrado: es un texto plano que cualquiera que lo tenga puede abrir y leer, con todo lo que has anotado (síntomas, notas, relaciones…). ¿Exportarlo de todas formas?';
  const nDias = () => Object.keys(E.dias).length;

  function descargar(archivo) {
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // En el iPhone abre la hoja de compartir (Guardar en Archivos, AirDrop...). Si no existe, descarga el archivo.
  // Devuelve 'ok', 'cancelado' o 'gesto' (Safari exige que el compartir salga justo de un toque; si tardó, se pide otro).
  async function entregar(texto, nombre) {
    const archivo = new File([texto], nombre, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: nombre }); return 'ok'; }
      catch (e) { return e && e.name === 'AbortError' ? 'cancelado' : 'gesto'; }
    }
    descargar(archivo);
    return 'ok';
  }
  const repintar = () => { if (E.ajustesPagina() === 'datos') E.ajustesRepintar(); };
  const decir = (texto, tipo = 'ok') => { mensaje = { texto, tipo }; repintar(); };

  async function exportar() {
    const n = nDias();
    if (!n) { decir('Todavía no hay días anotados que exportar.', 'error'); return; }
    if (!confirm(AVISO)) return;                      // el aviso de que NO va cifrado, antes de crear nada
    const texto = Exportar.crearCSV(Object.values(E.dias), Campos.CAMPOS), nombre = `Emilia-datos-${E.hoy()}.csv`;
    const r = await entregar(texto, nombre);
    if (r === 'gesto') { listo = { texto, nombre, n }; mensaje = null; repintar(); return; }
    listo = null;
    if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
    else decir(`Archivo creado con ${n} ${n === 1 ? 'día' : 'días'}. Recuerda: no va cifrado, guárdalo en un sitio privado.`);
  }

  function html() {
    const n = nDias();
    const msg = mensaje ? `<p class="msg ${mensaje.tipo === 'error' ? 'error' : ''}" role="${mensaje.tipo === 'error' ? 'alert' : 'status'}">${esc(mensaje.texto)}</p>` : '';
    const guardarListo = listo ? `<div class="tarjeta"><h3>Archivo listo</h3><p class="peq">${esc(listo.nombre)} está preparado. Pulsa para guardarlo.</p>
      <button class="btn prim" data-acc="guardar-csv" style="width:100%">Guardar archivo</button></div>` : '';
    return `<h2 class="sec">Exportar datos</h2>
      <p class="peq">Crea una hoja de cálculo (CSV) con una fila por cada día que has anotado y una columna por cada campo, para abrirla en Excel u otra hoja de cálculo. Las listas van en una sola celda, separadas con « | ».</p>
      <p class="peq"><b>Importante:</b> el CSV <b>NO va cifrado</b>. Cualquiera que tenga el archivo podrá leer todo lo que has anotado. Guárdalo en un sitio privado. Para una copia protegida con contraseña usa «Copia de seguridad».</p>
      <button class="btn" data-acc="exportar-csv" style="width:100%" ${n ? '' : 'disabled'}>Exportar datos (CSV)</button>
      ${n ? '' : '<p class="peq">Todavía no hay días anotados.</p>'}${guardarListo}${msg}`;
  }

  // Devuelve true si el clic era de esta parte (así ajustes.js sabe que no tiene que hacer nada más)
  async function click(e) {
    const b = e.target.closest('[data-acc=exportar-csv], [data-acc=guardar-csv]');
    if (!b) return false;
    if (b.dataset.acc === 'exportar-csv') await exportar();
    else if (listo) {
      const l = listo, r = await entregar(l.texto, l.nombre);
      if (r === 'ok') { listo = null; decir(`Archivo guardado con ${l.n} ${l.n === 1 ? 'día' : 'días'}. Recuerda: no va cifrado.`); }
      else if (r === 'cancelado') decir('Exportación cancelada: no se ha creado ningún archivo.', 'error');
      else decir('No se pudo abrir la hoja de compartir. Inténtalo de nuevo.', 'error');
    }
    return true;
  }

  E.exportarCSV = { html, click, abrir: () => { mensaje = null; listo = null; } };
})();
