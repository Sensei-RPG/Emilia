const R = require(require('./entorno.js').ruta('recordatorios.js'));
const P = require(require('./entorno.js').ruta('prediccion.js'));
let ok = 0, mal = 0;
const t = (n, c, x) => { if (c) ok++; else { mal++; console.log('FALLA:', n, x !== undefined ? JSON.stringify(x) : ''); } };
const U = P.util;
// 5 ciclos de 28 días con regla de 5 días, empezando en 2026-01-05
const dias = [];
for (let c = 0; c < 6; c++) for (let d = 0; d < 5; d++) dias.push({ fecha: U.aFecha(U.aNum('2026-01-05') + c * 28 + d), regla: true });
const hoy = '2026-06-20';
const pred = P.calcular(dias, hoy, { lutea: 14 });
t('hay predicciones', pred.predicciones && pred.predicciones.length >= 5, pred.predicciones && pred.predicciones.length);
const p0 = pred.predicciones[0];
console.log('p0', JSON.stringify(p0));
const cfg = { regla: true, ovulacion: true, hora: '09:00', titulos: 'neutro' };
const ev = R.eventos(pred, cfg, hoy);
t('eventos > 0', ev.length > 0, ev.length);
t('todos >= hoy', ev.every(e => e.fecha >= hoy));
t('ordenados', ev.every((e, i) => !i || ev[i - 1].fecha <= e.fecha));
const reg = ev.filter(e => e.tipo === 'regla'), ov = ev.filter(e => e.tipo === 'ovulacion');
t('regla = día antes del inicio', reg[0].fecha === U.aFecha(U.aNum(pred.predicciones.find(p => U.aFecha(U.aNum(p.inicio) - 1) >= hoy).inicio) - 1));
t('ovulación = día de la ovulación', ov[0].fecha === pred.predicciones.find(p => p.ovulacion >= hoy).ovulacion);
t('título neutro', ev.every(e => e.titulo === 'Emilia'));
const claro = R.eventos(pred, { ...cfg, titulos: 'claro' }, hoy);
t('título claro regla', claro.find(e => e.tipo === 'regla').titulo === 'Regla prevista mañana');
t('título claro ov', claro.find(e => e.tipo === 'ovulacion').titulo === 'Ovulación estimada hoy');
t('solo regla', R.eventos(pred, { ...cfg, ovulacion: false }, hoy).every(e => e.tipo === 'regla'));
t('solo ovulación', R.eventos(pred, { ...cfg, regla: false }, hoy).every(e => e.tipo === 'ovulacion'));
t('ninguno', R.eventos(pred, { ...cfg, regla: false, ovulacion: false }, hoy).length === 0);
t('sin fértil: no ovulación', R.eventos(pred, cfg, hoy, false).every(e => e.tipo === 'regla'));
t('pred nula', R.eventos(null, cfg, hoy).length === 0);
t('pred sin predicciones', R.eventos({ predicciones: [] }, cfg, hoy).length === 0);
t('hora inválida → 09:00', R.eventos(pred, { ...cfg, hora: '25:99' }, hoy)[0].hora === '09:00');
t('UIDs únicos', new Set(ev.map(e => e.uid)).size === ev.length);
t('UID estable', R.eventos(pred, cfg, hoy).map(e => e.uid).join() === ev.map(e => e.uid).join());

const ahora = new Date(Date.UTC(2026, 5, 20, 8, 30, 15));
const ics = R.crearICS(ev, ahora);
const lineas = ics.split('\r\n');
t('termina en CRLF', ics.endsWith('\r\n'));
t('sin LF suelto', !/[^\r]\n/.test(ics));
t('BEGIN/END', lineas[0] === 'BEGIN:VCALENDAR' && lineas[lineas.length - 2] === 'END:VCALENDAR');
const cuenta = s => lineas.filter(l => l === s).length;
t('VEVENT balanceados', cuenta('BEGIN:VEVENT') === ev.length && cuenta('END:VEVENT') === ev.length);
t('VALARM balanceados', cuenta('BEGIN:VALARM') === ev.length && cuenta('END:VALARM') === ev.length);
t('líneas ≤ 75 bytes', lineas.every(l => Buffer.byteLength(l) <= 75), lineas.filter(l => Buffer.byteLength(l) > 75));
t('DTSTAMP', ics.includes('DTSTAMP:20260620T083015Z'));
t('DTSTART flotante', /DTSTART:\d{8}T090000\r\n/.test(ics) && !/DTSTART:\d{8}T\d{6}Z/.test(ics));
t('DTEND +15 min', /DTEND:\d{8}T091500\r\n/.test(ics));
t('TRIGGER', ics.includes('TRIGGER:PT0S'));
t('SEQUENCE crece', (() => { const a = +R.crearICS(ev, new Date(Date.UTC(2026, 5, 20))).match(/SEQUENCE:(\d+)/)[1], b = +R.crearICS(ev, new Date(Date.UTC(2026, 5, 21))).match(/SEQUENCE:(\d+)/)[1]; return b > a; })());
t('PRODID/VERSION', ics.includes('VERSION:2.0') && ics.includes('PRODID:'));
t('X-WR-CALNAME', ics.includes('X-WR-CALNAME:Emilia'));
// desplegar y comprobar que las propiedades son válidas
const desplegado = ics.replace(/\r\n /g, '').split('\r\n').filter(Boolean);
t('todas las líneas con NOMBRE:valor', desplegado.every(l => /^[A-Z][A-Z-]*(;[^:]*)*:/.test(l)), desplegado.filter(l => !/^[A-Z][A-Z-]*(;[^:]*)*:/.test(l)));
// escapado y plegado
t('esc , ; \\ salto', R.esc('a,b;c\\d\ne') === 'a\\,b\\;c\\\\d\\ne', R.esc('a,b;c\\d\ne'));
const larga = 'DESCRIPTION:' + 'ñáéíóú€'.repeat(30);
const plg = R.plegar(larga);
t('plegado ≤75 bytes', plg.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
t('plegado reversible', plg.replace(/\r\n /g, '') === larga);
t('plegado no parte caracteres', !plg.includes('�'));
const emoji = 'SUMMARY:' + '😀'.repeat(40);
t('plegado emoji', R.plegar(emoji).replace(/\r\n /g, '') === emoji && R.plegar(emoji).split('\r\n').every(l => Buffer.byteLength(l) <= 75));
t('corta no se pliega', R.plegar('SUMMARY:Emilia') === 'SUMMARY:Emilia');
// medianoche: hora 23:50 → fin 00:05 mismo día (formato válido; el fin cae antes del inicio) -> comprobar que no genera 24xx
const nocturno = R.crearICS([{ uid: 'x@emilia.local', fecha: '2026-07-01', hora: '23:55', tipo: 'regla', titulo: 'Emilia', notas: 'n' }], ahora);
console.log(nocturno.split('\r\n').filter(l => /DT(START|END)/.test(l)));
console.log(`\nrecordatorios: ${ok} ok, ${mal} fallos`);
console.log(ics.split('\r\n').slice(0, 24).join('\n'));
{
  const n = R.crearICS([{ uid: 'x@emilia.local', fecha: '2026-07-01', hora: '23:55', tipo: 'regla', titulo: 'Emilia', notas: 'n' }], ahora);
  t('medianoche: fin al día siguiente', n.includes('DTSTART:20260701T235500') && n.includes('DTEND:20260702T001000'));
  const n2 = R.crearICS([{ uid: 'x@emilia.local', fecha: '2026-12-31', hora: '23:50', tipo: 'regla', titulo: 'Emilia', notas: 'n' }], ahora);
  t('fin de año', n2.includes('DTEND:20270101T000500'));
  console.log(`final: ${ok} ok, ${mal} fallos`);
}
