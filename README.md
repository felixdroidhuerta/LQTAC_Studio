# Cinema Studio by LQTAC

Cinema Studio by LQTAC es el nuevo nombre del editor local LQTAC Studio. La versión 0.29.0 añade 10 transiciones nuevas, atenuación automática de la música bajo la voz y volumen final normalizado; la 0.28.0 añadió diagramas animados en lienzo vertical (flechas, trazos, marcas y contadores que entran paso a paso al ritmo de la voz) y amplía el MCP a 25 herramientas, con transcripción por palabra y una guía para asistentes. La 0.27.0 añadió Trayectoria (un clip recorre una ruta dibujada en pantalla, guiado por un punto como la cabeza de un pájaro), GIF animados con transparencia y la opción Bucle para repetir un clip sin crear eventos nuevos. La 0.26.0 añadió Qbit, un asistente opcional con IA local que pone transiciones, efectos y fundidos cuando se lo pides. La 0.25.0 tradujo el programa al inglés, francés, chino y japonés, añadió un tema claro, un imán para encajar los clips y los menús Ver y Opciones. La 0.24.1 añadió capas al editor de títulos y ordenó las plantillas por tipo, con las de los paquetes primero. La 0.24.0 añadió los paquetes de contenido instalables (marcos para la letra de los subtítulos, rótulos con imágenes, máscaras de transición y presets) firmados por LQTAC. La 0.23.0 permite que un asistente MCP (Claude o Codex) use todo el programa y grabe la pantalla entera o una zona, añade la selección de zona al grabador de pantalla y el giro en las máscaras de transición (ver más abajo). La 0.22.0 añadió títulos animados con plantillas, efectos especiales con estabilización, seguimiento de movimiento y rotoscopia, y grabación de voz sobre el proyecto (ver más abajo). La 0.21.0 añadió presets de efectos, un pack de audio y autotune con pista guía. La 0.20.0 añadió el croma por zonas con IA. La 0.19.2 incorporó la nueva identidad, Ayuda con manual local y Acerca de…, imágenes en pistas de vídeo, mejoras de envolventes y selección del timeline y un lanzador permanente para la barra de tareas.


Editor local de vídeo y audio para Windows. Incluye separación offline de canciones en Voz, Batería, Bajo y Otros, selector de pista/evento y resaltado del intervalo sobre las pistas, espacios de trabajo, mezclador, generadores, fuentes de Windows, FX, renderizado por tramos, captura y dos motores de subtítulos offline.

## Descargar el programa

Para un equipo nuevo, abre [Releases](https://github.com/felixdroidhuerta/LQTAC_Studio/releases/tag/v0.29.0-portable) y descarga **Cinema_Studio_0.29.0_Windows_x64_Portable.zip** dentro de Assets.

Extrae todo el ZIP y abre **Cinema Studio.exe**. El motor y sus bibliotecas están incluidos; no requiere Node, pnpm ni Internet en el equipo destino. La carpeta Shapes junto al ejecutable contiene la máscara LQTAC de ejemplo.

En Windows se prepara el lanzador permanente **Documentos\Cinema Studio\Cinema Studio.exe**, que abre el portable extraído más reciente. Para corregir un anclaje antiguo, desancla una vez el icono anterior, abre el lanzador permanente y ancla el icono activo.

Los archivos automáticos **Source code** contienen únicamente fuentes y no el motor de escritorio.

El portable incluye **Manual de usuario.pdf**. Las fuentes de la guía y sus capturas están en `docs/manual`; el PDF de esta versión se conserva también en `output/pdf`.

La versión local añade pista de subtítulos editable, Whisper small multilingüe offline, importación/exportación SRT e incrustación en vídeo. Acceso desde la pestaña «Subtítulos». El modelo y runtime están instalados en este equipo; para preparar otro entorno de desarrollo ejecutar tools/setup-whisper.ps1. El empaquetado incluye ambos y sus licencias; no requiere descargas durante el uso.

## Funciones actuales

**Novedad 0.30.0 · Generador de sonidos y música** (en el código; el portable publicado más reciente es el 0.29.0)**:**
- **Insertar › Generar medios › Generador de sonidos y música…:** 64 sonidos listos para usar de 22 tipos (barridos, golpes, láseres, máquina del tiempo, escáner de luz, clics, campanas, fuego, lluvia, viento, proyector, música en 8 estilos…), sintetizados en el equipo, sin conexión ni grabaciones de terceros.
- **Ajustes y variaciones:** tono, duración, reverberación, panorama y más, con onda y escucha. «Otra variación» da un sonido distinto con el mismo carácter.
- **Al montaje:** el punto fuerte del sonido cae justo en el corte, y la duración se ajusta al tramo o al montaje. El clip se puede volver a editar después.
- **Paquetes con sonidos:** Pack Studio puede incluir sonidos en un `.lqpack`.
- **MCP con 27 herramientas:** `cinema_sounds` y `cinema_sound`.

**Novedad 0.29.0 · Transiciones, rótulos y audio:**
- **10 transiciones nuevas:** destello blanco y dorado, fundido a negro, puerta de luz, desenfoque, zoom de luz, barridos arriba y abajo, mancha de tinta y película quemada.
- **Corrección:** las transiciones hacia un rótulo ya no quedan ocultas bajo las pistas inferiores.
- **Rótulos:** efectos «Abrir en horizontal/vertical», «Alejar» y «Parpadeo de luz», y bordes suaves en imágenes.
- **Glow y Bloom** sin copias fantasma en textos.
- **Atenuación automática** de la música bajo la voz y **volumen final** normalizado (−14, −16 o −23 LUFS) al renderizar.


**Novedad 0.28.0 · Diagramas animados y vídeo vertical:**
- **Lienzo a medida:** el editor de títulos trabaja en cualquier tamaño (pestaña Lienzo), también vertical 9:16 para redes.
- **Flechas y trazos:** objetos de trazo libre (rectas y curvas), «Añadir flecha» y punta de flecha al inicio, al final o en ambos extremos. El efecto de dibujado los traza poco a poco.
- **Contadores:** un texto con `{n}` cuenta hasta su cifra durante la animación.
- **Sincronía con la voz:** la transcripción guarda el tiempo de cada palabra, para que cada paso del diagrama entre cuando se dice.
- **MCP con 25 herramientas:** `cinema_transcript` busca frases y tiempos en la transcripción, `cinema_guide` da al asistente la guía de uso, y un rótulo con diseño completo se inserta sin crear un paquete.
- Manual de usuario con la página «Diagramas animados y vídeo vertical».

**Novedad 0.27.0 · Trayectoria, GIF animados y Bucle** (la 0.27.1 añade Trayectoria al panel FX, junto a Pan/Crop)**:**
- **Trayectoria:** Herramientas › Efectos de vídeo › Trayectoria · ruta de movimiento… (o el botón **Trayectoria · ruta**). Marcas una zona de peso en el objeto (por ejemplo, la cabeza de un pájaro) y dibujas la ruta con curvas; el objeto la recorre a velocidad uniforme, gira con ella o se voltea al ir a la izquierda, y el cuerpo sigue a la cabeza con inercia. La ruta puede entrar y salir de cuadro, tiene aceleración, bucle y tamaño inicial/final, y se ve igual en la vista previa y en la exportación.
- **GIF animados con transparencia:** se importan como cualquier vídeo y conservan el fondo transparente sobre las pistas de abajo.
- **Bucle:** botón derecho sobre un clip de vídeo o GIF › **Bucle**. Al estirar el clip se alarga el mismo evento y el medio se repite, en lugar de crear copias pegadas. Cada vuelta queda marcada en el clip, y al quitar el bucle se convierte en repeticiones normales sin perder duración.
- Manual de usuario nuevo de 44 páginas, con todo lo añadido de la 0.20 a la 0.27.

**Novedad 0.26.0 · asistente Qbit (opcional):**
- **Ayuda › Asistente Qbit…** o el botón Q de la barra lateral abren un panel flotante con Qbit. Le pides en español cosas como «fundido de 1 s entre el clip 1 y el 2», «dale aire de película antigua al seleccionado» o «quita el ruido del audio del clip 3» y te enseña lo que va a cambiar. No toca nada hasta que pulsas **Aplicar**, y Ctrl+Z lo deshace.
- Solo hace cosas del programa: transiciones, efectos de vídeo y audio, fundidos, quitar efectos y deshacer/rehacer. Si le preguntas otra cosa, responde que solo ayuda con Cinema Studio.
- Funciona en tu equipo, sin conexión y sin enviar nada fuera (llama.cpp en CPU con el modelo Qwen3-4B, licencia Apache 2.0). No viene en el ZIP: la primera vez el panel ofrece descargarlo (unos 2,5 GB) desde las Releases de este repositorio (etiqueta qbit-vX.Y.Z), con comprobación SHA-256. Se instala en la carpeta qbit junto al ejecutable, así que viaja con el portable si lo copias.

**Novedad 0.25.0 · idiomas, tema claro, imán y menús:**
- **Idioma:** Opciones › Preferencias › Apariencia › Idioma cambia al momento entre español, inglés, francés, chino y japonés, sin cerrar el proyecto. Se traducen los menús, los editores, los mensajes y las ventanas de abrir y guardar de Windows. Los nombres de clips, pistas y archivos no se tocan, y el manual PDF sigue en español.
- **Tema claro** en grises y azul claro. El monitor sigue oscuro.
- **Imán (botón ⌗):** al mover o recortar, los clips se pegan a otros clips, al cabezal y a las marcas. Con Alt se colocan libres.
- **Menús Ver y Opciones:** Herramientas queda agrupada con separadores. Safe Areas, Calidad y pantalla completa funcionan en el monitor. Nuevos ajustes de la línea de tiempo y Preferencias, con autoguardado y el estado de guardado real.

Ver FUNCIONAMIENTO.md.

**Novedad 0.24.1 · capas en el editor de títulos:** la pestaña **Capas** lista los objetos del título de arriba abajo; se seleccionan desde la lista y se ordenan con Al frente, Subir, Bajar y Al fondo (también Ctrl+[ y Ctrl+], con Mayús para ir al fondo o al frente). Así una imagen de paquete puede quedar detrás del texto. La lista Plantilla muestra solo las del tipo que editas (rótulos, títulos o créditos): primero las de los paquetes y después las de serie. Ver FUNCIONAMIENTO.md.

**Novedad 0.24.0 · paquetes de contenido:** Opciones → Paquetes… instala archivos `.lqpack` (también con doble clic). Cada paquete puede traer marcos para colocar la letra de los subtítulos, plantillas de rótulos con imágenes, imágenes sueltas para tus diseños, máscaras de transición y presets de efectos. Solo se instalan paquetes oficiales firmados por LQTAC; nunca contienen código y siguen instalados al actualizar el programa. Los subtítulos tienen la opción **Marco** y pueden aplicar su estilo a toda la pista. Ver FUNCIONAMIENTO.md.

**Novedad 0.23.0 · MCP completo y grabación por zonas:** el control MCP local pasa de 16 a 23 herramientas. Lee la interfaz y usa cualquier menú, diálogo o control, y contesta los selectores nativos. Con un permiso propio (desactivado por defecto) graba pantallas o ventanas, enteras o por zonas. El panel genera la configuración para Claude Code, Claude Desktop y Codex. El grabador de pantalla permite elegir la zona arrastrando sobre la imagen, y las máscaras de transición pueden girar. Ver docs/MCP.md y FUNCIONAMIENTO.md.

**Novedad 0.22.0 · títulos, VFX y grabación:** 14 plantillas de títulos con efectos por letra, palabra o línea, degradados, resplandor y crawl galáctico en perspectiva; 11 efectos especiales animables (partículas, destellos, rayos, fugas de luz, distorsiones, espejo, eco); estabilización de imagen, seguimiento de movimiento con tramo de inicio y fin aplicable a efectos, máscaras y títulos, y máscara dibujada animada; el grabador de micrófono puede reproducir el proyecto mientras grabas, desde el cursor y con compensación de latencia. Ver FUNCIONAMIENTO.md.

**Novedad 0.21.0 · audio y presets:** barra de presets en cada editor de efectos (95 de fábrica, propios con animación, exportables en .lqfx); paso alto y bajo, puerta de ruido, de-esser, cambio de tono, chorus, trémolo, lo-fi, ensanche estéreo, reverb de sala y panorámica, todos animables; autotune por escala o siguiendo la melodía de una pista guía. Ver FUNCIONAMIENTO.md.

**Novedad 0.20.0 · croma por zonas:** el croma puede actuar en todo el fotograma, solo fuera de las personas (IA rápida incluida, en directo) o fuera de los objetos que marques con clics (IA precisa, módulo opcional que se descarga desde la release ai-pro-v1.0.0 y requiere análisis previo). Ver FUNCIONAMIENTO.md.

Icono propio del programa y de proyectos .LQTS. Al iniciar se comprueba/registra la asociación de Windows por usuario cuando no existe y se actualizan rutas propias, respetando otros programas predeterminados. El lanzador incluido en 0.14.1 corrige la apertura por doble clic, tanto inicial como en la ventana existente con confirmación de guardado. En desarrollo usar LQTAC Video.bat.

Menús reorganizados: Archivo para proyecto/render/exportación (PNG hasta 4K, GIF animado y SRT), Insertar para biblioteca/pistas/grabaciones y Herramientas para división, efectos de vídeo/audio y subtítulos. Las importaciones por tipo solo alimentan la biblioteca. GIF usa el montaje completo, sin audio; se recomienda baja resolución/fps para proyectos cortos.

Grabación de micrófono, cámara y pantalla/ventana desde Insertar. Captura de pantalla sin audio o con micrófono/sistema/ambos, vista previa y WebM local, biblioteca e inserción de vídeo/audio agrupados. El audio del sistema es global; ambas entradas se mezclan si se habilitan juntas. WAV independiente PCM24 mono48k conserva su formato sin pérdida. Todo offline. Pantalla probada con ventana propia y mezcla sintética; pendiente validar loopback real. Cámara probada con dispositivos simulados. Consultar FUNCIONAMIENTO.md.

Al generar subtítulos se puede elegir Faster Whisper INT8 (seleccionado inicialmente) o Whisper.cpp. Ambos tienen motor/modelo incluidos; las pistas indican cuál se utilizó. Desarrollo de Faster: tools/setup-faster-whisper.ps1; uso y límites en FUNCIONAMIENTO.md.

El sincronizador Karaoke permite elegir Palabras o Sílabas. La división silábica sugerida se puede corregir antes de marcar con Espacio; admite aplicación parcial y continuación guardada en LQTS. El resaltado silábico se ve dentro de la palabra, sin cambiar la letra ni añadir guiones al vídeo. Incluido en el portable 0.12.0.

K de la pista de subtítulos: activación masiva y menú con botón derecho → «Sincronizar letra completa…». Escucha la canción y mantén/suelta Espacio por unidad para sincronizar todos los bloques seguidos. Puedes aplicar desde una palabra o sílaba y continuar después, también a mitad de una frase. Guarda LQTS para conservar el progreso al cerrar; música/vídeo no se desplazan.

Archivo → Nuevo proyecto (Ctrl+N) y subtítulos Karaoke por palabra o relleno progresivo, con tiempos editables, escucha del proyecto y exportación del resaltado. El reparto inicial es orientativo; no detecta automáticamente la sincronización del canto. Consulta FUNCIONAMIENTO.md.

- Timeline multipista, selección por recuadro y grupos de vídeo/audio.
- Creación de pistas, desplazamiento y zoom.
- Cabezal arrastrable desde la flecha, el contador o la regla, con actualización de vista previa.
- Recorte no destructivo desde ambos extremos y división con S en el cabezal, manteniendo vídeo/audio agrupados.
- Copiar/pegar clips con Ctrl+C/V y deshacer/rehacer ediciones con Ctrl+Z/Y, también desde Editar y los botones de la cabecera.
- Envolventes de volumen y opacidad con puntos editables.
- Fade-in y fade-out independientes por clip, arrastrando los tiradores superiores, con efecto real en vista previa y exportación.
- Transiciones WebGL locales, muestras y duración por solapamiento.
- Máscara de luminancia con zoom, travelling, temblor, blur, suavidad e inversión; configuración flotante.
- Archivo → Guardar/Abrir proyectos `.LQTS`, con biblioteca, tiempos, grupos, envolventes y máscaras integradas.
- Renderizado offline: vídeo MP4/H.264 y WebM/VP9; audio WAV, MP3, FLAC y M4A/AAC.
- Efectos por clip de vídeo y audio con editor individual, previsualización/escucha y parámetros animados. El ecualizador muestra tres curvas simultáneas con colores y puntos independientes. Selecciona un evento y pulsa «Efectos de vídeo / audio» o «FX». Ver uso y límites en FUNCIONAMIENTO.md.
- Editor individual de filtros con vista previa del clip y curvas de animación para parámetros numéricos de vídeo: por ejemplo, desaturación gradual. El audio dispone de escucha individual con ajuste fijo.

Consulta [FUNCIONAMIENTO.md](FUNCIONAMIENTO.md) para el uso, las pruebas y los límites actuales. La compatibilidad fiel con VEGAS sigue pendiente; esta versión no debe considerarse un editor terminado.

Para retomar el desarrollo, arquitectura, formato LQTS y plan de implementación del puente desde un equipo con VEGAS Pro, consulta [developer.md](developer.md). Las descargas de código fuente no incluyen motores ni modelo de voz: usa el ZIP portable para ejecutar el programa.

## Desarrollo y paquete portátil

El código de escritorio está en desktop y la interfaz en dist. Las dependencias se instalan en el equipo de desarrollo mediante pnpm. Ejecutar desktop/build-portable.ps1 genera un ZIP con el motor instalado, recursos, Shapes y manual para distribuir sin instalación en el equipo destino.

Los shaders externos conservan sus autores y licencia en dist/THIRD-PARTY. El portable incluye FFmpeg como proceso independiente y sus avisos/licencias en resources/app/desktop/codecs. No se descargan efectos ni códecs durante el uso. Consulta desktop/EXPORTACION.md para los componentes y fuentes.


Versión 0.4.0: controles reales de mute/solo, volumen/opacidad, balance estéreo, orden de pistas, velocidad de evento y Pan/Crop con fotogramas clave. Uso y límites en FUNCIONAMIENTO.md. El exportador VEGAS sigue pendiente.


Versión 0.5.0: apertura de VEG con puente estructural exportado desde VEGAS, curvas calibradas, mezcla de solapamientos y persistencia del informe de compatibilidad. Instrucciones y límites en la sección «Puente operativo VEGAS → LQTAC» de FUNCIONAMIENTO.md.

Versión 0.5.1: «Abrir proyecto VEGAS» inicia automáticamente VEGAS Pro si falta un puente válido. No hace falta abrir VEGAS ni ejecutar el script a mano. Requiere VEGAS instalado en la ruta habitual de Program Files/VEGAS y medios accesibles. Convierte la copia guardada del VEG; los cambios sin guardar en otra sesión no se incluyen. Un puente vigente se reutiliza sin iniciar VEGAS.
