# Emilia

Seguimiento del ciclo **privado y local**: sin cuenta, sin servidor y sin que ningún dato salga del dispositivo.
Es una PWA (web instalable) de uso personal, escrita en HTML + CSS + JavaScript puro, sin librerías.

Web publicada: https://sensei-rpg.github.io/Emilia/

## Cómo está ordenado este repositorio

| Carpeta o archivo | Qué es |
| --- | --- |
| `versiones/V8/`, `versiones/V9/`… | Una carpeta por versión de la app. **Las versiones ya publicadas no se tocan nunca**: si algo sale mal se vuelve a la anterior. |
| `VERSION_ACTIVA` | Un archivo con una sola palabra (`V8`). Es la versión que se publica en la web. Cambiar de versión = cambiar esa palabra. |
| `pruebas/` | Pruebas automáticas (solo desarrollo, no se publican). `node pruebas/ejecutar.js` las lanza todas. |
| `herramientas/` | Los guardianes (privacidad, coherencia, versiones antiguas) y los scripts de publicación. |
| `.github/workflows/` | Las dos recetas de los robots de GitHub: **Pruebas** y **Publicar**. |

## Cómo llega un cambio al iPhone

1. Se trabaja en una rama (nunca en `main`) y se abre un *pull request*.
2. El robot **Pruebas** lo comprueba: ✅ o ❌.
3. Si todo está en verde, el dueño pulsa **Merge**.
4. El robot **Publicar** repite las pruebas, copia la versión activa tal cual a GitHub Pages y descarga la web publicada para comprobar que es idéntica.
5. En el iPhone: Ajustes › Acerca de › Buscar actualización › Actualizar ahora.

## Reglas que vigilan los robots

- Ninguna conexión a otros dominios, CDN ni analíticas (la privacidad es la prioridad máxima).
- Ninguna copia de seguridad, captura ni PDF en el repositorio (es público).
- Una versión ya publicada no cambia. Para trabajar en una versión abierta se crea dentro de su carpeta un archivo vacío llamado `.en-curso`, y se borra al cerrarla.
- Si cambia la app, el número de caché de `sw.js` tiene que cambiar.
