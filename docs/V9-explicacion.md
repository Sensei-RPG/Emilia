# Emilia V9 · Cómo funciona por debajo

> Documento para aprender, escrito para alguien que está empezando. No hace falta saber programar para seguirlo:
> cada idea se explica con un ejemplo. Si algo no se entiende, es culpa de este documento, no tuya.
>
> Esta versión (la **noche de ensayo**) hace exactamente tres cosas que Yan aprobó:
> 1. Mover el **Historial de reglas** de la pantalla *Análisis* a *Ajustes › Cómo se calcula*.
> 2. Enseñar en *Hoy* **la fase del ciclo en palabras** («Día 22 · fase lútea»).
> 3. Un botón **Exportar datos (CSV)** en *Ajustes › Datos*.

---

## 0. Antes de nada: cómo está organizada la V9

### 0.1 Las carpetas
```
versiones/V8/   la versión anterior. INTOCABLE (no se ha modificado ni un byte).
versiones/V9/   la versión nueva: una copia de la V8 con los cambios de esta noche.
VERSION_ACTIVA  un archivo con una palabra. En esta rama pone V9.
pruebas/        las pruebas automáticas (no forman parte de la app).
herramientas/   los «guardianes» (reglas de privacidad y coherencia) y los scripts de publicación.
docs/           este documento.
```
**Por qué una carpeta por versión:** si algo sale mal, se vuelve a la anterior cambiando una palabra en `VERSION_ACTIVA`.
Nunca se «arregla encima» de una versión ya publicada.

### 0.2 Qué es `.en-curso`
Dentro de `versiones/V9/` hay un archivo **vacío** llamado `.en-curso`. Es una señal: «esta versión todavía se está
construyendo». El guardián de versiones antiguas deja modificar una carpeta solo si tiene ese archivo; una versión
cerrada (sin él) no se puede tocar. Cuando se dé por terminada la V9 se borra el archivo y queda congelada, como la V8.

### 0.3 Los dos números de versión (y por qué hay que subirlos)
- `sw.js` → `const CACHE = 'emilia-v9';`
- `ajustes.js` → `const VERSION_NUM = 9;`

El **service worker** (`sw.js`) es un «portero» que guarda una copia de todos los archivos de la app en el iPhone para
que funcione sin conexión. Cada vez que cambia la app hay que cambiar el nombre de esa «caja» (`emilia-v9`); si no, el
iPhone seguiría usando los archivos viejos. «Ajustes › Acerca de › Buscar actualización» lee ese número de `sw.js` en
internet y lo compara con `VERSION_NUM` de la app instalada: si el de internet es mayor, ofrece actualizar.
Un guardián comprueba que los dos números coinciden.

La lista `ARCHIVOS` de `sw.js` es la lista de lo que se guarda. **Si añades un archivo nuevo a la app, hay que añadirlo
también ahí** (y en `index.html` con su `<script>`). En esta versión se añadieron dos: `fase.js` y `exportar.js`.

### 0.4 El flujo de datos de la app (muy importante para entender todo lo demás)
```
 base de datos del iPhone ──E.cargar()──▶ E.dias, E.ajustes ──E.calcular()──▶ E.pred, E.hist, E.emb ──▶ cada pantalla dibuja
 (IndexedDB, solo en el móvil)             (los días anotados)                   (las predicciones)
```
- `E` es un objeto global (definido en `ui.js`) que guarda **el estado**: los días anotados (`E.dias`), los ajustes
  (`E.ajustes`) y lo que se calcula con ellos (`E.pred` = predicción, `E.hist` = historial de reglas y estadísticas).
- Cada pantalla es un archivo que **solo lee** `E` y dibuja HTML. Ninguna guarda datos «por su cuenta»: escribe en la base
  de datos y llama a `E.refrescar()`, que recarga todo y repinta todas las pantallas.
- `prediccion.js` es el «cerebro»: recibe los días y devuelve números. No toca la pantalla. **No se ha modificado.**

### 0.5 Qué es una «función pura» (la usaremos en las tareas 2 y 3)
Una función pura es como una calculadora: le das unos datos, te devuelve un resultado, y **nada más**. No lee la
pantalla, no guarda nada, no cambia lo que le diste, y si le das lo mismo dos veces responde lo mismo dos veces.
Eso las hace fáciles de probar: se les pasan datos inventados desde Node (sin navegador) y se mira la respuesta.
`Fase.de()` (tarea 2) y `Exportar.crearCSV()` (tarea 3) son funciones puras; la parte de «pintar» o «descargar» va aparte.

---

## 1. Tarea 1 · El Historial pasa a «Cómo se calcula»

### 1.1 Qué se quería
En *Análisis* había al final una lista «Historial» con todas tus reglas (cada fila se podía tocar para editarla o borrarla).
Yan pidió quitarla de ahí y dejarla **solo** en *Ajustes › Cómo se calcula*, con el mismo comportamiento.

### 1.2 Cómo funciona por debajo
1. **`analisis.js`** tenía una función `historial()` que construía el HTML de la lista, una sección `<h2>Historial</h2>` en
   `pintar()` y un trozo del «oyente de clics» que, al tocar una fila (`[data-reg-ini]`), abría la hoja de edición.
   Se quitaron las tres cosas.
2. **`calculo.js`** (la página «Cómo se calcula») recibió esas mismas piezas:
   - `historial()`: igual que antes. Recorre `E.hist.lista` (las reglas detectadas por `prediccion.js`), de la más reciente
     a la más antigua, y dibuja una fila-botón por regla: fechas, duración y, a la derecha, «Ciclo de 28 días», «En curso»,
     «¿falta una regla?»… Máximo 36 filas.
   - Cada fila lleva `data-reg-ini` y `data-reg-fin` (las fechas de la regla guardadas en el propio botón) y un
     `aria-label` («Editar la regla del 5–9 mar») para los lectores de pantalla.
   - El **clic**: `calculo.js` ya tenía un manejador `click`; ahora, si lo tocado está dentro de un `[data-reg-ini]`,
     llama a `E.registro.abrirRegla({ ini, fin })`, la misma función que usaba Análisis (y que ya usan Hoy y el Calendario).
     Esa función abre la hoja «Editar regla»; al guardar, la app llama a `E.refrescar()` y la lista se actualiza sola.
3. **Dónde queda en la página:** una sección nueva «Historial de reglas» **entre «Resultado» y «Lo que Emilia NO usa»**.
   Se muestra **siempre**: aunque no haya datos («Todavía no hay reglas anotadas»), estés en modo embarazo, o la última regla
   sea de hace meses. Antes, la página «Cómo se calcula» terminaba pronto en esos casos con un solo párrafo; como editar
   una regla no depende de que haya predicción, el historial se añade también ahí.

### 1.3 Archivos tocados
`versiones/V9/analisis.js` (quitar), `versiones/V9/calculo.js` (añadir).
En pruebas: `pruebas/browser7v8.js` (aserciones movidas, ver abajo) y `pruebas/browser9a.js` (nueva).

### 1.4 Qué deberías ver
- **Análisis**: cuatro secciones (Duración de tus ciclos, Precisión, Temperatura basal, Lo más frecuente). Ya no hay «Historial».
- **Ajustes › Cómo se calcula**: al bajar, tras el recuadro «Resultado», una sección **Historial de reglas** con
  «Toca una regla para editarla o borrarla.» y las filas. Tocar una abre «Editar regla».
- La pantalla *Análisis* mantiene su botón «Cómo se calcula tu predicción», que te lleva directamente a esa página.

### 1.5 Las pruebas que hubo que actualizar (y por qué)
Las pruebas de la V8 comprobaban el historial **dentro de Análisis**. Al cambiar de sitio tuve que cambiar *dónde* se
mira, nunca *qué* se exige. Cada aserción tocada:

| Prueba (en `browser7v8.js`) | Antes | Ahora | Por qué |
|---|---|---|---|
| «secciones de Análisis» | lista de 5 secciones, la última «Historial» | lista de 4, sin «Historial» | el Historial ya no está en Análisis (es exactamente el cambio pedido) |
| «historial: 4 reglas, la más reciente "En curso"» | buscaba las filas en `#v-analisis` | abre Ajustes › Cómo se calcula y busca en `#v-ajustes ul.hist-r` | misma exigencia (4 filas, la primera «En curso», la segunda «Ciclo de 28 días») en el sitio nuevo |
| «un ciclo de 100 días se marca "¿falta una regla?"» | filas en Análisis | filas en Cómo se calcula | misma exigencia, sitio nuevo |
| «las reglas nuevas aparecen en el Historial» | `#v-analisis .hist-b` | `#v-ajustes .hist-b` tras abrir Cómo se calcula | idem |
| Sección 11 «Editar y borrar una regla desde el Historial» (selector `fila`) | abría Análisis | abre Cómo se calcula | idem; todas las comprobaciones de editar/borrar siguen exactamente igual |
| 320 px: «hoja Editar regla» | se llegaba desde Análisis | se llega desde Cómo se calcula | idem |
| Captura «editar regla» | desde Análisis | desde Cómo se calcula | idem |
| «análisis en vacío: mensaje de ayuda» | buscaba «Todavía no hay reglas anotadas» en Análisis (ese texto era del Historial) | busca el mensaje de ayuda que sigue en Análisis: «Con dos reglas anotadas aparecerá aquí la duración de tus ciclos» | el texto antiguo ya no existe en Análisis; el nuevo comprueba que sigue habiendo una ayuda cuando no hay datos. Además se añadió una aserción propia para el texto antiguo **en su sitio nuevo** (`browser9a.js`) |

Además, **por subir de versión** (no por la tarea): las pruebas tenían escrito a mano «Emilia 8», `emilia-v8` y «versión 9
publicada» (para simular una actualización). Ahora leen el número de `ajustes.js` (`NUM`) y simulan una versión `NUM + 1`.
Así no hay que volver a tocarlas en cada versión. Y las listas de archivos en caché ganaron `/fase.js` y `/exportar.js`
(20 → 22 `<script>`). Ninguna prueba se borró, se desactivó ni se debilitó. Se **añadieron** 5 aserciones a `browser7v8.js`
(306 → 311) y 5 archivos de prueba nuevos.

---

## 2. Tarea 2 · La fase del ciclo en palabras

### 2.1 Qué se quería
En *Hoy*, mostrar algo como **«Día 22 · fase lútea»** con una frase corta y prudente («suele», «puede»), sin diagnósticos
y **sin pedir datos nuevos**. Si no hay datos suficientes, no mostrarla.

### 2.2 Las fases, explicadas
Un ciclo empieza el primer día de la regla (día 1). Se suele dividir en cuatro fases:

| Fase | Cuándo (en esta app) |
|---|---|
| **Menstrual** | mientras dura la regla |
| **Folicular** | desde que acaba la regla hasta un día antes de la ovulación estimada |
| **Ovulatoria** | el día de la ovulación estimada, el anterior y el siguiente |
| **Lútea** | desde entonces hasta la próxima regla |

En un ciclo de 28 días con la ovulación estimada el día 15 (la fecha 14 días antes de la próxima regla), la app da así:
```
día:   1 2 3 4 5 6 │ 7 … 13 │ 14 15 16 │ 17 … 28
fase:  menstrual   │ folicular│ ovulatoria│ lútea
```
(El día 6 sigue siendo «menstrual» porque la app considera que sigues en regla hasta que pase un día sin anotarla.)

### 2.3 Cómo funciona por debajo
**`fase.js`** (archivo nuevo) contiene un único objeto, `Fase`, con la función `Fase.de(pred, opciones)`:

1. **Entrada**: `E.pred`, que ya calcula `prediccion.js` (no se pide nada nuevo), y dos opciones de Ajustes:
   `fertil` («Mostrar ventana fértil») y `perimenopausia`.
2. **¿Se muestra o no?** Devuelve `null` (= «no pintes nada») si:
   - el estado no es `normal` ni `enRegla` → así no sale en embarazo, sin datos, con la última regla muy antigua ni con
     retraso (en retraso el anillo ya explica «Retraso de N días»);
   - hay **menos de 1 ciclo completo** anotado (una sola regla) y el ciclo no está puesto a mano en Ajustes. Esta cifra
     mínima es la constante `MIN_CICLOS` (es una de las preguntas para Yan);
   - falta cualquier dato necesario (día del ciclo, fecha de la última regla o fecha de la ovulación estimada) o no es válido.
3. **El día de la ovulación**: sale de `pred.proxima.ovulacion` (una fecha). Se calcula cuántos días pasan desde el inicio
   de la última regla: `diaOv = (fecha de ovulación − último inicio) + 1`. Es **el mismo dato que ya usa el anillo** de
   Hoy; y si hay una señal medida (test de ovulación positivo o subida de temperatura), `prediccion.js` ya lo ha corregido.
4. **La decisión** (el orden importa, se mira de arriba abajo):
   ```js
   if (pred.estado === 'enRegla') clave = 'menstrual';
   else if (fertil && Math.abs(dia - diaOv) <= 1) clave = 'ovulatoria';
   else if (dia < diaOv || (!fertil && dia === diaOv)) clave = 'folicular';
   else clave = 'lutea';
   ```
   `Math.abs(dia - diaOv) <= 1` significa «a un día o menos de la ovulación». Con «Mostrar ventana fértil»
   **desactivado** no existe la fase ovulatoria (la ovulación no se nombra en ningún sitio) y su día cuenta como folicular.
5. **Salida**: `{ clave, dia, nombre, titulo, lector, frase, aviso }`. Por ejemplo:
   `titulo: 'Día 22 · fase lútea'`, `lector: 'Día 22, fase lútea'`, `frase: 'En esta fase puede haber más cansancio…'`,
   `aviso: 'Es una estimación según tus ciclos, no un diagnóstico.'` El aviso cambia con pocos ciclos («es solo orientativo»)
   o en perimenopausia («los ciclos varían mucho»).

**Los textos** están todos juntos en el objeto `FASES` de `fase.js`, para revisarlos de un vistazo. Reglas que se
siguieron (y que una prueba vigila): todas usan «suele/puede», ninguna da órdenes, promete ni diagnostica, y ninguna
nombra la fertilidad ni el embarazo.

**`hoy.js`** tiene una función nueva, `tarjetaFase()`: llama a `Fase.de(E.pred, {...})`; si devuelve `null` no pinta
nada; si no, pinta una tarjeta (la misma clase `.tarjeta` que ya tienen las demás, así hereda modo oscuro y ancho de 320 px
sin CSS nuevo). Va **después de la tira de 7 días y antes de los «detalles»**. Se repinta sola cada vez que cambian los
datos (por ejemplo, al pulsar «Mi regla empezó hoy» pasa a «Día 1 · fase menstrual»).

### 2.4 Accesibilidad (lo que oye VoiceOver)
- La tarjeta es una `<section>` nombrada por su título (`aria-labelledby`), es decir, una «región» que VoiceOver anuncia.
- El título visible es «Día 22 · fase lútea», pero el punto medio «·» puede leerse raro; por eso el `<h3>` lleva
  `aria-label="Día 22, fase lútea"`, que es lo que se lee en voz alta.
- La letra pequeña es de 14 px como mínimo y el contraste del texto con el fondo es de al menos 4,5 : 1 en claro y en oscuro
  (una prueba lo calcula con la fórmula de contraste de la WCAG).

### 2.5 Archivos tocados
Nuevo: `versiones/V9/fase.js`. Editados: `hoy.js`, `index.html` (`<script src="fase.js">`), `sw.js` (lista de archivos).
Pruebas nuevas: `pruebas/unit9b.js` y `pruebas/browser9b.js`.

### 2.6 Qué deberías ver
Con al menos un ciclo completo anotado, en *Hoy*, bajo la tira de 7 días, una tarjeta con tres líneas:
título («Día 22 · fase lútea»), la frase y, más pequeño, el aviso. No aparece con retraso, en embarazo, sin datos o con una
sola regla anotada.

### 2.7 Pruebas
- **Node (`unit9b.js`, 35 comprobaciones)**: casos límite con objetos fabricados a mano (cada día de un ciclo, cada estado,
  datos inválidos, pureza, lenguaje prudente) **y** un ciclo real de 28 días recorrido día a día con la salida auténtica de
  `prediccion.js` (se comprueba que las fases solo avanzan: menstrual › folicular › ovulatoria › lútea, y que se ven las cuatro).
- **Navegador (`browser9b.js`, 25 comprobaciones)**: el ejemplo del encargo en pantalla, orden en la página, el árbol de
  accesibilidad, las 4 fases, ventana fértil desactivada, los casos en que no aparece, perimenopausia, actualización al
  anotar, modo claro/oscuro con cálculo de contraste y 320 px.

---

## 3. Tarea 3 · Exportar datos (CSV)

### 3.1 Qué se quería
En *Ajustes › Datos*, un botón **Exportar datos (CSV)**: una fila por día, una columna por cada campo del registro, listo
para **Excel en español**, avisando antes de que el CSV **no va cifrado**, reutilizando el patrón de compartir/descargar
de `copia.js` **sin modificar** `copia.js`.

### 3.2 Qué es un CSV y por qué cada detalle importa
Un CSV es un archivo de texto donde cada línea es una fila y las columnas se separan con un carácter. Todo se decide por
cómo lo abre **Excel configurado en español**:

| Decisión | Motivo |
|---|---|
| **UTF-8 con BOM** | El BOM son tres bytes invisibles al principio (`EF BB BF`) que le dicen a Excel «este texto está en UTF-8». Sin ellos, Excel supone otra codificación y las tildes salen como `Ã¡`. |
| **Separador `;` (punto y coma)** | En español la coma es el separador decimal (`36,5`); por eso Excel en español espera `;` entre columnas. |
| **Decimales con coma** (`36,5`) | Por lo mismo: con punto (`36.5`) Excel en español lo trataría como texto o como fecha. |
| **Una fila por día anotado**, de la más antigua a la más reciente | Es lo que guarda la app. Los días sin nada anotado no tienen registro y no salen (ver pregunta). |
| **Una columna por campo** | Salen de `Campos.CAMPOS` (la misma lista que usa el registro del día): si algún día se añade un campo, aparece solo. |
| **Listas unidas con ` \| `** | Los campos «de varias opciones» (síntomas, ánimo…) van en una sola celda: `Cólicos \| Hinchazón`. |
| **Comillas cuando hacen falta** | Una celda con `;`, comillas, saltos de línea o espacios al principio/final se rodea de comillas, y las comillas de dentro se **duplican** (`""`). Es la regla estándar de CSV; así una nota como `dijo "hola"; luego…` no rompe la tabla. |
| **Fin de línea CRLF** (`\r\n`) | Lo que espera el estándar CSV y Excel. |
| **El `0` se escribe** | `dolor: 0` es un dato (sin dolor), no «sin anotar». Solo `undefined`, `null`, `''` o listas vacías dan una celda vacía. |

### 3.3 Cómo funciona por debajo
**`exportar.js`** (archivo nuevo) tiene dos partes:

**(A) La parte pura**, `Exportar.crearCSV(dias, campos)`:
1. Se queda con los registros que tienen una `fecha` de texto, y los **ordena** por fecha (sin modificar la lista original).
2. La **cabecera** es «Fecha» + el título de cada campo.
3. Cada **fila**: para cada columna toma el valor del día (`celda()`), y lo escapa (`escapar()`):
   - `celda(valor)`: vacío → `''`; lista → elementos unidos con ` | `; número → texto con coma decimal; otra cosa → `String(valor)`.
   - `escapar(texto)`: si coincide con `/[";\r\n]/` o empieza/acaba en espacio → `"` + texto con `"` duplicadas + `"`.
4. Une todo: `BOM + filas.join('\r\n') + '\r\n'`.

`campos` (la lista de campos) se **pasa como argumento** en lugar de leerse de un global: así la función no depende de nada
y se prueba desde Node.

**(B) La parte de pantalla**, al final del archivo (solo se ejecuta en el navegador):
- `html()` pinta el bloque «Exportar datos» dentro de la página *Datos*: explicación, el **aviso en negrita de que NO va
  cifrado**, y el botón (desactivado si aún no hay días anotados). `ajustes.js` solo le pide ese HTML y le pasa los clics
  (`E.exportarCSV.html()` y `E.exportarCSV.click(e)`), igual que otras páginas hacen con sus archivos.
- Al pulsar el botón: **primero** un diálogo de confirmación con el aviso («El archivo CSV NO va cifrado…»). Si cancelas,
  no se crea nada. Si aceptas, se crea el texto con `Exportar.crearCSV(Object.values(E.dias), Campos.CAMPOS)`.
- **Entrega** (patrón copiado de `copia.js`, sin tocarlo): se crea un `File` `Emilia-datos-AAAA-MM-DD.csv` de tipo `text/csv` y
  1. si el móvil permite **compartir archivos** (`navigator.canShare`), abre la hoja de compartir del iPhone (Guardar en
     Archivos, AirDrop…);
  2. si no, lo **descarga** (crea un enlace temporal invisible y lo «pulsa»);
  3. caso especial de Safari: exige que compartir ocurra *justo* tras un toque; si el diálogo de confirmación tardó, Safari lo
     rechaza (`NotAllowedError`). En ese caso la página enseña «Archivo listo» con un botón «Guardar archivo»: el segundo toque
     sí es válido. Si cierras la hoja de compartir (`AbortError`), se dice «Exportación cancelada».
- Nada de esto usa red: el archivo se crea en la memoria del navegador. Una prueba vigila que ninguna petición salga de la app.

### 3.4 Archivos tocados
Nuevo: `versiones/V9/exportar.js`. Editados: `ajustes.js` (la página Datos: pide el bloque y reparte los clics, y un título
«Borrar datos» antes del botón rojo), `index.html`, `sw.js`. **No se tocó `copia.js`** (ni `cripto.js` ni `db.js`).
Pruebas nuevas: `pruebas/unit9c.js` y `pruebas/browser9c.js`.

### 3.5 Qué deberías ver
*Ajustes › Datos*: texto de siempre, luego **Exportar datos** (explicación + «Importante: el CSV NO va cifrado…» +
botón), y al final **Borrar datos** con el botón rojo. Al pulsar el botón sale el aviso; al aceptar, en el iPhone aparece
la hoja de compartir con `Emilia-datos-…csv`, y la página dice «Archivo creado con N días. Recuerda: no va cifrado…».

### 3.6 Pruebas
- **Node (`unit9c.js`, 33 comprobaciones)**: BOM (en texto y en bytes), cabecera, número de columnas, listas, decimales, el 0,
  vacíos (`null`, `undefined`, `NaN`, `Infinity`, listas vacías), orden, entradas raras sin error, **10 años de datos en
  menos de 2 s** y, sobre todo, una **prueba de ida y vuelta**: 28 textos difíciles (comillas, `;`, saltos de línea `\n` y
  `\r\n`, espacios, tildes, ñ, emoji, `|`, fórmulas tipo `=SUMA(…)`) se escriben en un CSV y se leen con un lector de CSV
  **escrito aparte** en la prueba (que a su vez se comprueba con un CSV escrito a mano). Debe salir exactamente lo que entró.
- **Navegador (`browser9c.js`, 28 comprobaciones)**: botón desactivado sin datos; el aviso en la página y en el diálogo;
  cancelar no crea nada; el archivo descargado (nombre, BOM en bytes, filas, columnas, notas con comillas/`;`/saltos/emoji
  exactas); la ruta de compartir (con `navigator.share` simulado: éxito, cancelar y el caso «hace falta otro toque»);
  «Borrar todos mis datos» sigue funcionando; **ninguna petición de red fuera de localhost**; 320 px y modo oscuro.

---

## 4. Las pruebas, en general

- **Node** (`unit*.js`, `test*.js`): ejecutan el código sin pantalla. Rápidas (milisegundos).
- **Navegador** (`browser*.js`): abren la app de verdad en Chromium con un iPhone simulado (390 × 844, táctil, español),
  con una base de datos vacía, siembran datos **inventados**, tocan botones y miran qué sale. Más lentas.
- `node pruebas/ejecutar.js` las lanza todas; con `EMILIA_DIR=<ruta absoluta>/versiones/V9` prueba otra carpeta.
- Los **guardianes** (`node herramientas/guardianes.js`) vigilan reglas: los archivos de `sw.js` existen y cuadran con
  `index.html`, los números de versión coinciden, ninguna conexión a otros dominios, ninguna copia de seguridad/captura/PDF
  en el repositorio y ninguna versión anterior modificada.

### Cifras de esta noche (en la nube; sin `qpdf`)
| | Antes (V8) | Después (V9) |
|---|---|---|
| Comprobaciones correctas, pruebas de Node | 300 | 368 (+35 de `unit9b`, +33 de `unit9c`) |
| Comprobaciones correctas, pruebas de navegador | 445 | 521 (+5 en `browser7v8`, +18 `browser9a`, +25 `browser9b`, +28 `browser9c`) |
| Total correctas | 745 | **889** |
| Fallos | 4 | 4 |

Los **4 fallos son los mismos antes y después** y tienen un único motivo: la herramienta `qpdf`, que valida PDF, no existe en
este entorno de la nube (`qpdf: not found`; `unit8d.js` 1, `testinforme.js` 2, `browser8a.js` 1). Esas comprobaciones
solo se verifican de verdad en GitHub, donde se instala `qpdf`. No son un fallo de esta versión.

---

## 5. Lo que NO se ha podido probar (con honestidad)
- **El tacto real del iPhone**: las pruebas simulan un iPhone en Chromium (tamaño, táctil, español), pero no es Safari de
  verdad: no se sienten los toques, el teclado, los gestos ni el rendimiento reales.
- **VoiceOver**: se comprueba el *árbol de accesibilidad* (qué nombre y qué rol tiene cada cosa) y que el título de la fase se lea
  «Día 22, fase lútea». Pero no se ha escuchado a VoiceOver leyéndolo en un iPhone.
- **Excel real**: el CSV se ha validado con un lector de CSV independiente y comprobando los bytes (BOM, `;`, comas
  decimales, comillas), **no abriéndolo en Excel**. Si tu Excel no está en español, puede que no separe las columnas
  solo: usa *Datos › Obtener datos › Desde texto/CSV* y elige el separador `;`.
- **La hoja de compartir de iOS**: en el navegador de pruebas se **simula** `navigator.share` (éxito, cancelar, «hace falta otro
  toque»). Cómo se comporta Safari con `text/csv` y con el aviso previo hay que verlo en tu iPhone.
- **`qpdf`** (validación de PDF): solo en GitHub.
- **La actualización en el iPhone**: tras el *Merge*, Ajustes › Acerca de › Buscar actualización debería ofrecer «Emilia 9»;
  eso solo se confirma en el móvil.

---

## 6. Preguntas de producto que quedan abiertas (no las he decidido yo)
1. **¿Cuántos ciclos hacen falta para enseñar la fase?** Ahora basta **1 ciclo completo** (2 reglas anotadas) o un ciclo puesto
   a mano; con menos de 3 ciclos el aviso dice «solo orientativo». ¿Lo subimos a 3, como hace la app para calcular el margen?
2. **Con «Mostrar ventana fértil» desactivado**, la tarjeta sigue saliendo (folicular/lútea, sin nombrar la ovulación).
   ¿Prefieres que desaparezca del todo en ese caso?
3. **Con retraso** la tarjeta no sale. ¿Quieres algo como «Día 32 · fase lútea (con retraso)»?
4. **CSV y fórmulas**: si una nota empieza por `=`, `+`, `-` o `@`, Excel puede interpretarla como una fórmula. Es lo que
   recomienda neutralizar la seguridad web (anteponiendo un apóstrofo), pero eso **cambia** el dato exportado. Como los datos
   son tuyos y el CSV es para ti, no lo he hecho: ¿lo quieres?
5. **CSV: «una fila por día»** se ha entendido como una fila por **cada día anotado** (los días sin registro no salen).
   ¿Prefieres una fila por cada día del calendario, con las vacías incluidas?
6. **Dónde vive el Historial**: ahora está al final de *Cómo se calcula* (tras «Resultado»). Desde *Análisis* se llega con
   «Cómo se calcula tu predicción». ¿Lo quieres como página propia en Ajustes (más fácil de encontrar) o con un acceso directo
   desde Análisis?
7. **Las pruebas siguen la versión activa**: con `VERSION_ACTIVA=V9`, las pruebas compartidas están escritas para la V9 (por
   ejemplo, esperan el historial en su sitio nuevo). La V8 ya no las pasaría, y es lo previsto: la V8 es historia. ¿Te parece bien?

---

## 7. Glosario
- **PWA**: web instalable que se comporta como una app.
- **Service worker (`sw.js`)**: guarda los archivos de la app en el móvil para funcionar sin conexión.
- **Caché**: «caja» de archivos guardados; `emilia-v9` es el nombre de la de esta versión.
- **IndexedDB**: la base de datos del navegador donde se guardan tus días. Solo existe en tu iPhone.
- **Función pura**: calculadora sin efectos secundarios (ver 0.5).
- **BOM**: tres bytes invisibles al inicio de un archivo que indican «esto es UTF-8».
- **CSV**: texto con filas y columnas separadas por un carácter (aquí `;`).
- **`aria-label`**: texto que leen los lectores de pantalla (VoiceOver) en lugar del texto visible.
- **Árbol de accesibilidad**: la versión de la página que «ve» un lector de pantalla (qué es cada cosa y cómo se llama).
- **Guardián**: comprobación automática de una regla del proyecto (privacidad, coherencia…).
- **PR (pull request)**: la propuesta de cambios que revisas en GitHub; el **Merge** es lo que la publica.
