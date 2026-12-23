# Pizarra narrada

Clases en video sin avatar: una pizarra que se va escribiendo y dibujando justo cuando la voz lo nombra, subtítulos,
y clips reales (propios o de stock con licencia) donde hace falta ver algo de verdad.

## Cómo se hace una clase

1. **Guion** (`lecciones/<clase>.json`): título, curso, voz y escenas. Cada escena tiene su texto hablado (`voz`) y lo
   que se ve. `cuando` es la frase de la voz en la que aparece cada cosa.
   - `portada`: ícono 3D de la plataforma (`public/iconos/`, en grupos: cursos, agro y fungi; ver `ICONOS_GRUPOS` en `src/server/estudio.ts`), curso, título y subtítulo. Se ve completa desde el primer cuadro.
   - `flujo`: tres cajas con flechas (`pasos`) y una `nota`.
   - `lista`: hasta 4 puntos numerados con su detalle a mano.
   - `clip`: un video real a pantalla completa (`archivo`, dentro de la carpeta de recursos), con su `rotulo` y su `credito`.
   - `comparar`: «antes» y «después», con cada parte del «después» marcada con su color.
   - `cierre`: título, texto, etiquetas e ícono.
   - `dibujo`: una pizarra que se dibuja a mano, con un lápiz que sigue la punta del trazo. Sus `piezas` son trazos
     SVG (`trazo`: `x`, `y`, `w`, `h`, `vb`, `paths`, con `relleno` opcional que se pinta al terminar), imágenes
     (`img`: `icono:<nombre>`, `marca` o `recurso:<archivo>`) y textos a mano (`texto`). Cada una sale cuando la voz dice
     su `cuando` (`mas` corre el momento en segundos); `desde0` la deja completa en el primer cuadro. Ningún trazo se
     queda a medias: termina antes de que acabe la escena, y `pausa` alarga la escena si hace falta.
     La lección puede traer su propia `marca` (ruta relativa a la lección), por ejemplo el logo de la plataforma que explica.
2. **Voz** (ElevenLabs, voz del catálogo, con el tiempo de cada letra). Cobra solo las escenas que cambiaron:

   ```bash
   NODE_USE_ENV_PROXY=1 node herramientas/pizarra/voz.mjs herramientas/pizarra/lecciones/prompt-4-partes.json salida/voz
   ```

   Necesita `ELEVENLABS_API_KEY` (en la nube de Claude la pone el proxy). Una clase de 1 minuto gasta unos 800 caracteres.
3. **Video** (Chromium de Playwright + ffmpeg). Con `--solo-muestras` saca una imagen por escena para revisar el diseño
   en segundos, sin armar el video:

   ```bash
   node herramientas/pizarra/render.mjs herramientas/pizarra/lecciones/prompt-4-partes.json salida/voz <recursos> salida/clase.mp4
   ```

   `<recursos>` es la carpeta con los clips (`stock/…`). Los clips de stock no se suben al repositorio.
4. **Subir** el MP4 a Bunny desde el súper admin («Subir video» en la clase) y publicar el curso.

Salida: MP4 1920×1080, 30 cuadros por segundo, voz normalizada (−16 LUFS), sin cuadros negros al inicio.

Letras: Caveat y Montserrat (Google Fonts, licencia OFL), en `fuentes/`.
