// pdf.js: un escritor de PDF "a mano" (sin librerías) + una vista previa SVG que sale de las MISMAS órdenes de dibujo.
//
// Idea: el informe no dibuja directamente. Va anotando "órdenes" (escribe este texto aquí, dibuja este rectángulo allí),
// y luego esas órdenes se convierten a dos formatos:
//   · PDF  → el archivo que compartes (A4, letra Helvetica estándar: no hace falta incrustar tipografías).
//   · SVG  → la vista previa que ves en pantalla (así lo que ves es lo que se imprime).
//
// Coordenadas: en puntos (1 pt = 1/72 pulgada), con el origen ARRIBA a la izquierda y la y creciendo hacia abajo.
// (El PDF real tiene el origen abajo a la izquierda: se da la vuelta al escribirlo.)
//
// Orden = { t: 't', x, y, s, f: 'h'|'b', z, c, a }          texto (y = línea base; f: normal o negrita; a: 'l' 'c' 'r')
//         { t: 'r', x, y, w, h, fill, line, lw }              rectángulo
//         { t: 'l', x1, y1, x2, y2, c, lw, dash }             línea (dash = [raya, hueco])
//         { t: 'o', cx, cy, r, fill, line, lw }               círculo
// Colores como '#rrggbb'.
//
// Letra: el PDF usa las fuentes estándar Helvetica y Helvetica-Bold con codificación WinAnsi (CP1252), que cubre el español.
// Lo que no cabe en CP1252 (≤, ≥, emojis…) se sustituye por algo parecido antes de dibujar. Para repartir el texto
// en líneas hay que saber cuánto mide cada letra: de ahí las dos tablas de anchos (en milésimas de la letra), de los códigos 32 a 255.
const Pdf = (() => {
  const A4 = { w: 595.28, h: 841.89 };
  const ANCHO = {
    h: [
    278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,
    584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,
    667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,
    278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,
    0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,
    584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,
    667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,
    556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500
    ],
    b: [
    278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,
    584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,
    667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,
    333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,
    0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,
    584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,
    667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,
    556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556
    ]
  };

  // Unicode → byte de CP1252 para los caracteres del bloque 0x80–0x9F (el resto de 0x20–0xFF coincide con Unicode)
  const ESPECIALES = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94,
    0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
  const SUSTITUTOS = { '≤': '<=', '≥': '>=', '≈': '~', '→': '->', '←': '<-', '×': 'x', '−': '-', '·': '·', '\u00A0': ' ', '\u2009': ' ',
    '\u202F': ' ', '✓': '', '✔': '', '✗': 'x', '\t': ' ', '‑': '-', '≠': '!=', '±': '±' };

  // Deja solo caracteres que el PDF sabe escribir
  function limpiar(s) {
    let out = '';
    for (const ch of String(s)) {
      if (SUSTITUTOS[ch] !== undefined) { out += SUSTITUTOS[ch]; continue; }
      const c = ch.codePointAt(0);
      if (c >= 32 && c <= 126) out += ch;
      else if (c >= 160 && c <= 255) out += ch;
      else if (ESPECIALES[c] !== undefined) out += ch;
      else if (c === 10) out += '\n';
      else if (c >= 0x300 && c <= 0x36F) continue;     // marcas de acento sueltas: se ignoran
      else out += '?';
    }
    return out;
  }
  const byteDe = ch => { const c = ch.codePointAt(0); if (ESPECIALES[c] !== undefined) return ESPECIALES[c]; return c; };
  const ancho = (s, f, z) => {
    const t = ANCHO[f === 'b' ? 'b' : 'h'];
    let n = 0;
    for (const ch of limpiar(s)) { if (ch === '\n') continue; const i = byteDe(ch) - 32; n += i >= 0 && i < t.length ? t[i] : 0; }
    return n * z / 1000;
  };

  // Reparte un texto en líneas que quepan en 'max' puntos (salta de línea en las palabras; \n fuerza un salto)
  function partir(texto, f, z, max) {
    const lineas = [];
    String(limpiar(texto)).split('\n').forEach(parrafo => {
      let linea = '';
      parrafo.split(' ').forEach(pal => {
        const prueba = linea ? linea + ' ' + pal : pal;
        if (ancho(prueba, f, z) <= max || !linea) {
          if (!linea && ancho(pal, f, z) > max) {          // palabra más larga que la línea: se trocea por letras
            let trozo = '';
            for (const ch of pal) { if (ancho(trozo + ch, f, z) > max && trozo) { lineas.push(trozo); trozo = ''; } trozo += ch; }
            linea = trozo;
          } else linea = prueba;
        } else { lineas.push(linea); linea = pal; }
      });
      lineas.push(linea);
    });
    return lineas;
  }

  // ---------- PDF ----------
  const num = v => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? '0' : String(r); };
  const rgb = hex => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '0 0 0';
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => (x / 255).toFixed(3)).join(' ');
  };
  const escPdf = s => {
    let out = '';
    for (const ch of s) {
      const b = byteDe(ch);
      if (ch === '\\' || ch === '(' || ch === ')') out += '\\' + ch;
      else if (b < 32 || b > 126) out += '\\' + b.toString(8).padStart(3, '0');
      else out += ch;
    }
    return out;
  };
  const posX = (o, w) => (o.a === 'c' ? o.x - w / 2 : o.a === 'r' ? o.x - w : o.x);

  function contenido(ops, H) {
    const L = [];
    ops.forEach(o => {
      if (o.t === 't') {
        const s = limpiar(o.s).replace(/\n/g, ' ');
        if (!s.trim()) return;
        const w = ancho(s, o.f, o.z);
        L.push(`q ${rgb(o.c)} rg BT /${o.f === 'b' ? 'F2' : 'F1'} ${num(o.z)} Tf 1 0 0 1 ${num(posX(o, w))} ${num(H - o.y)} Tm (${escPdf(s)}) Tj ET Q`);
      } else if (o.t === 'r') {
        const op = o.fill && o.line ? 'B' : o.fill ? 'f' : 'S';
        L.push(`q ${o.fill ? rgb(o.fill) + ' rg ' : ''}${o.line ? rgb(o.line) + ' RG ' + num(o.lw || 0.5) + ' w ' : ''}${num(o.x)} ${num(H - o.y - o.h)} ${num(o.w)} ${num(o.h)} re ${op} Q`);
      } else if (o.t === 'l') {
        L.push(`q ${rgb(o.c)} RG ${num(o.lw || 0.5)} w ${o.dash ? `[${o.dash.map(num).join(' ')}] 0 d ` : ''}${num(o.x1)} ${num(H - o.y1)} m ${num(o.x2)} ${num(H - o.y2)} l S Q`);
      } else if (o.t === 'o') {
        const k = 0.5523 * o.r, x = o.cx, y = H - o.cy, r = o.r, op = o.fill && o.line ? 'B' : o.fill ? 'f' : 'S';
        L.push(`q ${o.fill ? rgb(o.fill) + ' rg ' : ''}${o.line ? rgb(o.line) + ' RG ' + num(o.lw || 0.5) + ' w ' : ''}` +
          `${num(x + r)} ${num(y)} m ${num(x + r)} ${num(y + k)} ${num(x + k)} ${num(y + r)} ${num(x)} ${num(y + r)} c ` +
          `${num(x - k)} ${num(y + r)} ${num(x - r)} ${num(y + k)} ${num(x - r)} ${num(y)} c ` +
          `${num(x - r)} ${num(y - k)} ${num(x - k)} ${num(y - r)} ${num(x)} ${num(y - r)} c ` +
          `${num(x + k)} ${num(y - r)} ${num(x + r)} ${num(y - k)} ${num(x + r)} ${num(y)} c ${op} Q`);
      }
    });
    return L.join('\n');
  }

  // Devuelve el archivo como Uint8Array. paginas = [ [ordenes de la pág. 1], [pág. 2], ... ]
  function crear(paginas, meta = {}) {
    const { w: W, h: H } = A4;
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';       // la 2.ª línea (bytes altos) avisa a los programas de que es binario
    const desp = [];
    const objeto = (n, cuerpo) => { desp[n] = out.length; out += `${n} 0 obj\n${cuerpo}\nendobj\n`; };
    const nPag = paginas.length, ids = paginas.map((_, i) => 6 + 2 * i);
    const fecha = meta.fecha instanceof Date ? meta.fecha : new Date();
    const d2 = n => String(n).padStart(2, '0');
    const sello = `D:${fecha.getUTCFullYear()}${d2(fecha.getUTCMonth() + 1)}${d2(fecha.getUTCDate())}${d2(fecha.getUTCHours())}${d2(fecha.getUTCMinutes())}${d2(fecha.getUTCSeconds())}Z`;
    objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
    objeto(2, `<< /Type /Pages /Kids [${ids.map(i => i + ' 0 R').join(' ')}] /Count ${nPag} >>`);
    objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objeto(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objeto(5, `<< /Title (${escPdf(limpiar(meta.titulo || 'Registro de ciclo menstrual'))}) /Producer (Emilia) /Creator (Emilia) /CreationDate (${sello}) >>`);
    paginas.forEach((ops, i) => {
      const flujo = contenido(ops, H);
      objeto(6 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + 2 * i} 0 R >>`);
      objeto(7 + 2 * i, `<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`);
    });
    const total = 6 + 2 * nPag, xref = out.length;
    out += `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let n = 1; n < total; n++) out += `${String(desp[n]).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;    // cada carácter del texto es exactamente 1 byte
    return bytes;
  }

  // ---------- vista previa SVG de una página ----------
  const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function svg(ops, titulo = '') {
    const { w: W, h: H } = A4;
    const p = ops.map(o => {
      if (o.t === 't') {
        const s = limpiar(o.s).replace(/\n/g, ' ');
        if (!s.trim()) return '';
        const x = posX(o, ancho(s, o.f, o.z));
        return `<text x="${num(x)}" y="${num(o.y)}" font-size="${num(o.z)}" font-weight="${o.f === 'b' ? 700 : 400}" fill="${o.c || '#000'}" xml:space="preserve">${xml(s)}</text>`;
      }
      const f = o.fill || 'none', l = o.line || 'none', lw = o.lw || 0.5;
      if (o.t === 'r') return `<rect x="${num(o.x)}" y="${num(o.y)}" width="${num(o.w)}" height="${num(o.h)}" fill="${f}" stroke="${l}" stroke-width="${lw}"/>`;
      if (o.t === 'o') return `<circle cx="${num(o.cx)}" cy="${num(o.cy)}" r="${num(o.r)}" fill="${f}" stroke="${l}" stroke-width="${lw}"/>`;
      if (o.t === 'l') return `<line x1="${num(o.x1)}" y1="${num(o.y1)}" x2="${num(o.x2)}" y2="${num(o.y2)}" stroke="${o.c || '#000'}" stroke-width="${lw}"${o.dash ? ` stroke-dasharray="${o.dash.map(num).join(' ')}"` : ''}/>`;
      return '';
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xml(titulo)}" font-family="Helvetica, Arial, 'Liberation Sans', sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${p}</svg>`;
  }

  return { A4, ancho, partir, limpiar, crear, svg };
})();
if (typeof module !== 'undefined') module.exports = Pdf;
