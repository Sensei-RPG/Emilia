const Pdf = require(require('./entorno.js').ruta('pdf.js')); const fs = require('fs');
let ok = 0, mal = 0; const t = (n, c, x) => { if (c) ok++; else { mal++; console.log('FALLA:', n, x !== undefined ? JSON.stringify(x) : ''); } };
const ops = [
  { t: 't', x: 40, y: 60, s: 'Registro de ciclo menstrual (niña) – 5 € · ñandú ÁÉÍÓÚ ü ¿qué? ≤ 38 ≥ 24 😀', f: 'b', z: 14, c: '#222222' },
  { t: 't', x: 555, y: 80, s: 'Derecha', f: 'h', z: 10, c: '#444444', a: 'r' },
  { t: 't', x: 297, y: 100, s: 'Centrado', f: 'h', z: 10, c: '#444444', a: 'c' },
  { t: 'r', x: 40, y: 120, w: 100, h: 30, fill: '#2f7f86', line: '#000000', lw: 1 },
  { t: 'r', x: 150, y: 120, w: 100, h: 30, fill: null, line: '#c9822b', lw: 1 },
  { t: 'l', x1: 40, y1: 170, x2: 300, y2: 170, c: '#888888', lw: 0.5, dash: [3, 2] },
  { t: 'o', cx: 100, cy: 220, r: 20, fill: '#d15a5a', line: '#8f1d2c', lw: 1 },
  { t: 't', x: 40, y: 300, s: 'paréntesis ( ) \\ barra', f: 'h', z: 10, c: '#000000' },
];
const bytes = Pdf.crear([ops, [ops[0]]], { titulo: 'Prueba ñ', fecha: new Date(Date.UTC(2026, 11, 9, 12, 0, 0)) });
fs.writeFileSync('pdf8/prueba.pdf', bytes);
t('empieza %PDF', Buffer.from(bytes.slice(0, 5)).toString() === '%PDF-');
t('termina %%EOF', Buffer.from(bytes.slice(-6)).toString().trim() === '%%EOF');
t('ancho Hola', Math.round(Pdf.ancho('Hola', 'h', 10) * 1000) / 1000 === 20.56);
t('ancho negrita', Math.round(Pdf.ancho('Hola', 'b', 10) * 1000) / 1000 === 21.67);
t('limpiar emoji', Pdf.limpiar('a😀b') === 'a?b');
t('limpiar ≤', Pdf.limpiar('x ≤ 3') === 'x <= 3');
t('limpiar tilde suelta', Pdf.limpiar('é') === 'e');
const l = Pdf.partir('Este es un texto bastante largo que debe repartirse en varias líneas sin pasarse del ancho', 'h', 10, 150);
t('partir ≤ max', l.every(x => Pdf.ancho(x, 'h', 10) <= 150.001), l);
t('partir reconstruye', l.join(' ') === 'Este es un texto bastante largo que debe repartirse en varias líneas sin pasarse del ancho');
const larga = Pdf.partir('Supercalifragilisticoespialidosoextraordinariamentelargo', 'h', 10, 80);
t('palabra larga troceada', larga.length > 1 && larga.every(x => Pdf.ancho(x, 'h', 10) <= 80.001), larga);
t('salto fuerte', Pdf.partir('a\nb', 'h', 10, 100).length === 2);
const s = Pdf.svg(ops, 't');
t('svg bien formado', s.startsWith('<svg') && s.endsWith('</svg>') && (s.match(/<text/g) || []).length === 4);
fs.writeFileSync('pdf8/prueba.svg', s);
console.log(`pdf: ${ok} ok, ${mal} fallos, ${bytes.length} bytes`);
