# LQTAC Studio — guía de desarrollo y continuidad

## 0.30.0 · generador de sonidos y música · 28/12/2026

- **Modelo** (`dist/assets/sound-model.js`, UMD, sin dependencias): `types`, `presets`, `create`, `normalize`, `validate`, `render`, `anchor`, `encodeWav`, `readRecipe`. Lo usan la página, `sound-service.cjs`, `pack-format.cjs` y Pack Studio.
  - Receta: `{version:1,type,name,duration,seed,loop,params}`. `validate` rechaza campos y ajustes desconocidos o fuera de rango. El resultado solo depende de la receta (azar con semilla): no uses `Math.random` ahí.
  - Al cambiar cómo suena un tipo, cambian los sonidos de paquetes y proyectos que se vuelvan a generar. Para un cambio grande, añade un tipo nuevo.
  - El WAV lleva la receta en un bloque `lqsn` después de `data`; otros programas lo ignoran.
- **Interfaz:** `sound-panel.js` (`LQTACSoundPanel.mount`) es común a los dos programas y sintetiza en un Worker creado con Blob; necesita `worker-src blob:` en la CSP. `sound-controls.js` es la ventana de Cinema Studio (`#soundDialog`) y `CinemaAutomation.sounds`.
- **Proceso principal:** `sound-service.cjs` sintetiza en un `worker_thread` y guarda Mis sonidos en `userData/presets/my-sounds.json`. IPC: `soundGenerate`, `soundExport`, `soundRecipe`, `soundsLoad`, `soundsSave`.
- **Paquetes:** `content.sounds: [{id,name,recipe}]`. `pack-format.cjs` exporta `SOUNDS_VERSION`; Pack Studio lo usa para saber si las reglas admiten sonidos.
- **Añadir un tipo:** entrada en `types` con sus parámetros, al menos un sonido de fábrica, y sus textos en `dist/assets/i18n/*.js` (`verify-i18n.cjs` avisa de los que falten).
- **Portable:** `build-portable.ps1` ya copia `sound-service.cjs`. El 0.30.0 se montó sobre el portable publicado 0.29.0 (mismo Electron, FFmpeg y motores), sustituyendo solo los archivos de la aplicación que cambian y el manual.

## 0.29.0 · transiciones, rótulos y audio · 18/12/2026

- **Transiciones** (`dist/assets/transitions.js`): las nuevas se registran en `window.LQTACTransitionShaders` junto a `lumaMask`. Comparten `common` (`lqHash`, `lqNoise`, `lqFbm`, `lqEnds`). Cada una devuelve `lqEnds` en 0 y 1. Cuidado: `half` es palabra reservada en GLSL ES.
- **Capas:** en `renderTimelineAt`, el lienzo de transición toma `(toVideo.workCanvas||toVideo).style.zIndex`. Los generadores ponen el zIndex en su `workCanvas`, no en el lienzo `media`, y antes la transición quedaba con zIndex vacío (debajo de todo, también al exportar, que ordena por zIndex).
- **Rótulos:**
  - `title-motion.js` añade `sx`/`sy` al estado (escala por eje), combinados por producto. `decorate` escala por `st.scale*sx`, `st.scale*sy`.
  - Efectos nuevos: `expandX`, `expandY`, `zoomOut` y `flicker` (determinista).
  - `feather` en imágenes: lo valida `generator-model.js` (solo `type:'image'`, 0–0,5). `featheredImage` (generators.js) crea un lienzo de hasta 2048 px con máscara desenfocada `destination-in`, con caché por imagen y cantidad (4 como máximo).
  - `lqApply` conserva `asset` y `feather` en las imágenes.
- **Glow/Bloom** (`effects-video.js`): `halo()` usa 6 anillos × 8 muestras, peso `exp(-2,5 r²)`, giro y radio con ruido por `gl_FragCoord`, y normaliza ×1,25.
- **Atenuación** (`dist/assets/audio-ducking.js`, UMD):
  - Modelo: `validate`, `gainAt`, `expression`. Lo usan `project-io.cjs`, `mcp-edit.cjs` y `render-engine.cjs`; este último añade la expresión al `aeval` de cada clip, con `t` = tiempo del clip + inicio.
  - La parte de página define `window.lqtacDuckGain` (aplicado en `applyAudioWork`), el botón del menú de pista y el diálogo `#duckDialog`.
  - `projectSnapshot`/`restoreProject` serializan `track.dataset.duck`.
- **Volumen final:**
  - `startRender({loudness})` acepta −14, −16 o −23. Añade `loudnorm=I:TP=-1.5:LRA=11,aresample=48000,atrim=end=duración` tras el recorte del rango.
  - La opción llega desde `#renderLoudness` y desde `cinema_render.loudness` (mcp-tools → mcp-bridge → mcp-controls).
- **Pruebas:** `node` no basta para las de Electron. El `electron.exe` del portable arranca siempre su `resources/app`: para ejecutar `verify-*.cjs`, usa un Electron sin `resources/app`, por ejemplo una copia del runtime del portable con solo `default_app.asar`.

## Efectos especiales (packs 1–3) · 12/11/2026

**Registro.**
- Los efectos del Pack 1 son entradas nuevas de `LQTACEffects.creative`, en `effects-model.js`. De ahí salen el catálogo, el editor con curvas, el formulario, los valores por defecto, los rangos y la declaración de uniforms del sombreado (`uniform float clock,${...}`).
- Un sexto elemento en la tupla de un campo es la lista de opciones de un selector. Esos campos van en `videoStatic` (`particleType`, `mirrorMode`, `echoMode`): son enteros, no se pueden animar, se muestran como `select` en `effect-editor.js` y en `effects-controls.js`, y no aparecen en la lista de curvas.

**Sombreado** (`effects-video.js`):
- Funciones procedurales:
  - `particleLayer`: 3 capas en rejilla, una partícula por celda con `hash2`, y forma y velocidad según el tipo.
  - `flareAt`, `raysAt` (desenfoque radial de las luces altas, en modo trama), `leakAt` y `mirrored`.
- Las distorsiones (ojo de pez, remolino, ondas, calor) modifican `p` antes de muestrear la imagen. El espejo mezcla la muestra reflejada.
- La luz se calcula después del bloom. `lightA` y las partículas suben el alfa, para que se vean sobre fondos transparentes. Chispas y bokeh se suman; el resto se compone encima.
- **Estela:** la pasada principal se dibuja en `this.cur` (FBO). `echo()` combina con el historial de cada fuente (ping-pong; máximo de 6 fuentes en un `Map`):
  - modo estela: `max(cur, hist·decay)`;
  - modo desenfoque: `mix`.
  - El historial se reinicia si el tiempo retrocede o salta más de 0,3 s, y no acumula cuando se repite el mismo instante.
  - Los FBO se crean en la unidad de textura 5 para no crear un bucle con las texturas de la pasada principal.
- **Máscara dibujada:**
  - `LQTACEffects.maskAt(mask,t)` interpola el polígono.
  - Se rellena en un lienzo a media resolución con `ctx.filter` blur (`feather·alto`) y se sube a la unidad 6 (`shape`).
  - `shapeMode` 1 recorta el alfa; 2 mezcla original y procesado.

**Modelo.** `videoDefaults` incluye `stabilize: {smoothing 1–100, crop zoom|borders}` y `shapeMask: {mode cut|effects, invert, feather 0–0,2, keys [{time, points[[x,y]] 3–64}] ≤ 500}`.
- `slice()` divide también los fotogramas clave de la máscara.
- El formulario general conserva `stabilize` y `shapeMask`, igual que `chromaProMatte`.

**Pack 2.**
- `desktop/stabilize-service.cjs` hace dos pasadas de FFmpeg:
  - `vidstabdetect` (`result=transforms.trf` relativo: el `cwd` es una carpeta temporal, porque los dos puntos de las unidades de Windows rompen los argumentos);
  - `vidstabtransform` (`smoothing`, `optzoom`), seguido de `unsharp`, x264 crf 17 y AAC.
  - La copia se guarda en caché por hash del archivo y los ajustes, en `userData/stabilize-cache`.
- `clipPlaybackPath` usa `LQTACStabilize.path(clip)` cuando `LQTACStabilize.active(clip)`; la inversión tiene prioridad.
- `desktop/tracking-service.cjs`: FFmpeg decodifica desde `offset + start·rate`, con `setpts=/rate`, `fps=15` y escala de 480 px en gris, y envía los fotogramas a un worker con `tracking-core.cjs`.
- `tracking-core.cjs` (SAD de media cero):
  - imagen integral para las medias;
  - búsqueda gruesa con paso 2 en ±0,8 × el tamaño, y fina ±2 con paso 1;
  - ajuste por debajo del píxel con una parábola;
  - plantilla adaptativa: 80 % actual, 15 % nueva y 5 % la original.
- IPC: `prepare-stabilize`, `cancel-stabilize`, `track-motion` y `cancel-track` (validados con `recordingSender`), con los eventos de progreso `stabilize-progress` y `track-progress`.

**Interfaz.**
- `dist/assets/fx-tools.js` define `LQTACFxTools.{stabilize, tracking, frameSource, fit, decimate, saveFx, currentFx, titleKeys, applyToEffect}` y `LQTACStabilize`.
- `dist/assets/mask-editor.js` define `LQTACMask.{open, applyTrack, trackedMask}` y `LQTACFxTools.shapeMask`.
- Las claves `stabilize`, `tracking` y `shapeMask` del catálogo de vídeo se desvían a estos diálogos al principio de `openEffectEditor`.
- Seguimiento aplicado a un título: claves de composición = estado sin claves + desplazamiento × 1920/1080, en el tiempo del generador.
- Las curvas se reducen a 900 puntos como máximo (480 en la máscara).
- Sesiones de prueba: `window.trackingSession`, `window.maskSession`.
- **Seguimiento guardado:** `videoFx.tracking` = `{start, end, box, points[{time,x,y,score}] ≤ 20000, applied[ids]}`. Los ids son `fx:<efecto>`, `mask` y `title:<inicio>:<nombre>`. `slice()` lo recorta al dividir y el formulario general lo conserva.
- El servicio admite `end` (en segundos del clip, mayor que `start` + 0,05).
- En la ventana, `commit()` aplica o quita un destino y actualiza `applied` en un único paso de deshacer.
- Quitar un destino: borra las curvas X/Y del efecto; deja la máscara con solo su primer fotograma clave; o vacía las claves del título.
- `trackingSession` expone `setRange`, `setBox`, `seek`, `analyze`, `apply(id)`, `remove(id)`, `points`, `applied` y `range`.

**Formas en títulos.**
- `design-vendor.js` exporta además `Ellipse` y `Line`.
- El modelo admite los tipos `ellipse` y `line` (`x1..y2`) y `fill: null`.
- El efecto `draw` (`look` → `s.draw`): en formas, `decorate` dibuja el contorno con `strokeDashArray=[len·e, len]` y después el relleno con alfa e². En texto se comporta como un fundido.
- `pathLength`: rectángulo 2(w+h), elipse por la fórmula de Ramanujan, línea por hipotenusa.

**Pruebas:** `verify-vfx-pack1.cjs` (Electron), `verify-vfx-pack2.cjs` (Node: `node desktop\verify-vfx-pack2.cjs [imagen]`) y `verify-vfx-pack23-ui.cjs` (Electron).

## Títulos animados · 11/11/2026

**`dist/assets/title-motion.js`** (UMD, `LQTACTitleMotion`, también en Node) contiene:
- `easings` (linear, smooth, out, in, back, bounce, elastic).
- `effects`, `units` (letter, word, line, object) y `loops` (wave, pulse, shake).
- `look(effect,e,size)`, que devuelve `{alpha,dx,dy,scale,rotate,blur,reveal}`, y `combine`.
- `unitState(anim,index,count,t,total,size)`: la entrada empieza en `delay+index·stagger`. La salida termina en `total`: empieza en `total − span(out,count)`.
- `unitMap(lines,by)`: los espacios valen −1. En modo `object` todo es la unidad 0.
- `validate(anim)`.

**Modelo** (`generator-model.js`), objetos `textbox` y `rect`:
- `gradient {angle 0–360, stops[2–5] {offset ascendente, color}}`.
- `glow {color, size 0–200, strength entero 1–5}`.
- `anim {in, out, loop}`. Cada fase lleva `{effect, by, duration 0,02–60, stagger 0–10, delay, easing}`.
- `motion.easing` acepta los 7 suavizados (antes solo smooth/linear). Es compatible con los proyectos anteriores.

**Dibujo** (`generators.js`):
- `object(F,data)` guarda `o.lq = {gradient, glow, anim}` y `o.lqFill` (el color base; con degradado, `fill` es un `F.Gradient` en coordenadas de porcentaje). Después llama a `decorate(o)`.
- `decorate` envuelve:
  - `_render`, para el estado del objeto completo: alfa, desplazamiento, escala, giro, `ctx.filter` blur y recorte del barrido. Las pasadas de brillo usan `shadowBlur` con el zoom del lienzo.
  - `Textbox._renderChars`, para dibujar grafema a grafema con `__charBounds` de Fabric 6.7.1. El pivote es el centro de la palabra o línea.
- `draw()` llama a `animate(o,d,time,duration)` en cada fotograma. Las fases `by:'object'`, y todas las de los rectángulos, van a `__lqObject`; el resto, a `__lqChars[line][i]`.
- `serialize` escribe `fill` como color base y copia `gradient`, `glow` y `anim`.
- El bundle `design-vendor.js` exporta ahora `Gradient` (`tools/build-design-vendor.cjs`, misma versión de Fabric).

**Plantillas** (`title-templates.js`, `LQTACTitleTemplates`): `list` (id, nombre, categoría) y `build(id)`. Devuelve un generador completo y validado; son 12 diseños.

**Editor:**
- El selector `genTemplate` está en la cabecera.
- La pestaña «Efectos» (`anim` en `generator-layout.js`) usa `genIn*`, `genOut*` y `genLoop*`.
- La pestaña «Estilo» añade `genGradient*` y `genGlow*`.
- `lqFields()` y `lqApply()` leen y escriben `o.lq`. `genColor` ya no pisa el degradado.
- «Añadir forma» crea el rectángulo con `object()` para que se pueda animar.

**Crawl en perspectiva:**
- `motion.preset = 'crawl'` y `g.crawl {tilt 20–80, horizon 0–0,6, fade 0–1, stars, delay < duration}`.
- Opciones nuevas en los objetos:
  - `fixed` (booleano): el objeto queda fuera del plano.
  - `textAlign: 'justify-left'`.
  - `anim.out.end`: la salida termina en ese segundo en lugar de al final.
- `scene()` crea en modo crawl un lienzo transparente tan alto como el contenido no fijo (`entry.top/bottom`, máximo 16000 px).
- `drawCrawl()` deforma el lienzo fila a fila. Para la fila de pantalla `y`:
  - profundidad `s = (y − hY) / span`;
  - distancia en el plano `D·(1/s − 1)`, con `D = span / tan(tilt)`;
  - banda de origen `D/(s²·span)`;
  - anchura `1920·s`;
  - alfa `(s − fadeEnd)/fadeEnd`, con `fadeEnd = 0,04 + 0,25·fade`.
- El recorrido `P` va de 0 a `contenido + D·(1/fadeEnd − 1)` entre `delay` y `duration`.
- Los objetos fijos se dibujan después, planos, con un segundo `renderAll`. Las estrellas salen de una LCG con semilla fija.
- Editor: `genCrawl*` (visibles solo con el preset crawl), `genFixed` y `genOutEnd`.

**Pruebas:** `desktop/verify-titles.cjs` (Electron).

## Autotune · 11/11/2026

**Núcleo compartido** `dist/assets/autotune-core.js` (UMD: `module.exports` en Node, `globalThis.LQTACAutotune` en la página y en el worklet): escalas, `notes(key,scale)`, `nearest(midi,pcs)`, `detector(rate)` (YIN, ventana 32 ms, 65–1100 Hz, umbral 0,15, interpolación parabólica, silencio < 2e-5 de energía media), `corrector()` (histéresis de 0,15 st, límite ±2,5 st, retención de 80 ms en huecos, suavizado exponencial τ = speed·0,3 s) y `analyze(samples,rate,duration,settingsAt)`, con un valor por `HOP` = 10 ms.

**Modelo:** `autotune`, `autotuneKey` (0–11, entero, en `audioStatic`), `autotuneScale` (enum `autotuneScales`), `autotuneSpeed` y `autotuneAmount` (0–1, animables). `animatedAudio()` es verdadero con `autotune`.

**Render:** `effects-audio.cjs` decodifica el evento con `baseChain(segment)` (mismo recorte y velocidad que el grafo) + `highpass=60` a 16 kHz mono f32 por tubería y ejecuta `analyze` en un `worker_thread` (cancelable). `audio-automation.build(fx,segment,prefix,{autotuneCurve,autotuneHop})` reduce la curva a tramos lineales (error > 0,02 st o 50 pasos) y genera un fichero de comandos `rubberband@tune pitch 'pow(2,(…)/12)'`, con `formant=preserved:pitchq=quality:window=short`, después del compresor.

**Directo:** `audio-live-preview.js` carga `autotune-core.js` en el AudioWorklet antes de `audio-preview-worklet.js`. El worklet diezma a ~16 kHz, ejecuta YIN cada 10 ms y suma la corrección a los semitonos del desplazador (parámetros `autotune`, `autotuneKey`, `autotuneScale` como índice, `autotuneSpeed`, `autotuneAmount`). Sin núcleo cargado, el autotune se omite.

**Interfaz:** `autotuneSelects(prefix,value)` (global en `effects-controls.js`) da los selectores de tonalidad y escala del formulario (`fx-`) y del editor (`audio-`). En presets, `ownedKeys` incluye `autotuneKey` y `autotuneScale`.

### Pista guía

**Modelo:** `autotuneGuideTrack` (id de pista, `''` = sin guía, validado `^[A-Za-z0-9_ .·-]{0,64}$`), `autotuneGuideMode` (`notes` | `contour`), `autotuneGuideFallback` (`scale` | `none`), `autotuneGuideOffset` (−1…1 s) y `autotuneRange` (0,5…12 st, por defecto 2,5). Los dos numéricos están en `audioStatic`. `validate` exige ahora que los campos de texto por defecto sean cadenas.

**Núcleo:** `corrector().step(freq,o)` acepta `o.range`, `o.guide` (MIDI, 0 = guía en silencio, `undefined` = sin guía), `o.guideMode` y `o.fallback`. Con guía: nota entera (`notes`) o tono exacto (`contour`), plegada a la octava más cercana de la voz, limitada a ±range. `melody(samples,rate,duration)` da un MIDI por HOP con mediana de 5 tramas (se descartan tramas aisladas). `guidePieces(voice,clips)` devuelve los eventos de la guía que solapan la voz: `{filePath,at,skip,duration,offset,clipDuration,rate,reverse}` en segundos locales de la voz (máximo 200). `analyze(...,guide)` indexa la guía con `i - round(guideOffset/HOP)`.

**Resolución de la guía:** en la página, `audioGuidePieces(clip,trackId)` (en `index.html`) y `audioFxSegment(clip,fx)` añaden `segment.guide`. `audioFxCacheKey` y la preparación pasan el `fx` en uso, incluido el borrador del editor. En la exportación, `render-engine.cjs` resuelve `clip.autotuneGuide` **antes** de descartar eventos y pistas silenciados, para que una guía silenciada siga guiando.

**Render:** `effects-audio.cjs` valida las piezas (`checkGuide`), decodifica cada pieza (`atrim` del evento, `areverse` opcional, `atempo`, `atrim` del solape) a 16 kHz y la coloca en un búfer de la duración de la voz (`guideSamples`). El worker calcula `melody` y `analyze`. El hash de caché incluye tamaño y fecha de los ficheros guía. Sin piezas bajo la voz, la guía queda vacía y se aplica el comportamiento «donde la guía calla».

**Directo:** IPC `autotune-guide-melody(pieces,duration)` / `lqtacDesktop.autotuneGuideMelody`, que usa `guideMelody` con una caché en memoria de 8 entradas. El editor llama a `live.setGuide({melody,hop})`, y `Graph.clock` da el tiempo del clip. Parámetros del worklet: `autotuneRange`, `guideActive`, `guideMidi` (k-rate, actualizado en cada `update`), `guideMode` y `guideFallback`.

**Interfaz:** `autotuneGuideFields(prefix,value,clip)` y `audioGuideTracks(clip)` (globales en `effects-controls.js`) listan las pistas de audio distintas de la del clip. `ownedKeys` de autotune añade `autotuneRange`, `autotuneGuideMode` y `autotuneGuideFallback`; la pista y el desfase nunca forman parte de un preset. Hay 2 presets de guía (95 de fábrica en total).

## Pack de audio · 11/11/2026

**Modelo** (`effects-model.js`): claves nuevas `highpass`/`highpassHz`, `lowpass`/`lowpassHz`, `gate`/`gateDb`, `deesser`/`deesserAmount`, `pitch`/`pitchSemitones`/`pitchFormant`, `chorus`/`chorusDepth`/`chorusMix`, `tremolo`/`tremoloHz`/`tremoloDepth`, `lofi`/`lofiAmount`, `widen`/`widenAmount` y `convReverb`/`convSize`/`convMix`, y `pan`/`panPosition` (−1…1).
- Tras la prueba del portable: `audioStatic` queda solo con `convSize`. Chorus, trémolo y de-esser se animan con grafos propios en la vía por tramo (ver abajo).
- `audioStatic` lista los parámetros sin comandos FFmpeg; `validate` los rechaza en animación, y el límite de curvas es ahora el número de rangos.
- `creativeAudio(f)` comparte la cadena de tono, chorus, trémolo, lo-fi y ensanche.
- `animatedAudio()` (vía por tramo) es también verdadero con `convReverb` y con `deesser` activo (el de-esser se renderiza siempre como mezcla), porque necesita un grafo con varias entradas. `convolutionImpulse()` genera la respuesta para la escucha en directo.

**Grafo FFmpeg:**
- Tono: `rubberband@pitch` (comando `pitch=2^(s/12)`).
- Filtros: `highpass@hp` y `lowpass@lp` (comando `frequency`). Puerta: `agate@gate` (comando `threshold` en lineal).
- De-esser: `asplit` → seco `volume@dsDry=1-x` + `deesser=i=1` → `volume@dsWet=x` → `amix normalize=0`. El parámetro `i` de FFmpeg apenas cambia el resultado (medido) y no tiene comandos, así que la intensidad es la mezcla.
- Chorus animado: seco `volume@chDry=0.9/(1+0.7m)` + húmedo `chorus=0:0.9:…` (in_gain 0) → `volume@chWet=m`; mismos niveles que el chorus estático. Con profundidad animada se mezclan dos chorus (profundidad 1 y 4 ms) con `volume@chA=1-x` y `volume@chB=x`.
- Trémolo animado: `aeval` por muestra, ganancia `1-D(t)·(0.5-0.5·sin φ(t))`. φ es la integral exacta de la velocidad lineal por tramos (sin saltos de fase); los tramos se resuelven con un árbol `if(lt(t,…))` equilibrado.
- Panorámica: `stereotools@pan` (comando `balance_out`); en la cadena simple `stereotools=balance_out=x`.
- Lo-fi: `acrusher@crush` (comando `samples=1+19·x`; en este FFmpeg el parámetro `bits` no tiene efecto). Ensanche: `extrastereo@wide` (comando `m`).
- Sala: respuesta con `aevalsrc` (`random(0)` determinista y `exp(-6.9t/size)`), luego `lowpass` 7 kHz, `adelay` 12 ms y `afir` (`irfmt=mono:gtype=rms`). `volume@convWet` con compensación `1/(8.8·size^0.22)`, medida con ruido rosa.

**Caché:** `effects-audio.cjs` añade `settings` (todos los ajustes) al hash en la vía por tramo.

**Escucha en directo:** `audio-live-preview.js` añade biquads paso alto, paso bajo y peaking a 7 kHz (de-esser), un delay modulado (chorus), ganancia modulada (trémolo) y un ConvolverNode. El worklet añade puerta, lo-fi (sample-and-hold), ensanche M/S y cambio de tono (línea de retardo de 8192 muestras, dos cabezales con fundido Hann de 2048 muestras; parámetros `pitch`/`pitchSemitones`). Tras el worklet, un `StereoPannerNode` aplica la panorámica.

**Editor:** `audio-effect-editor.js` dibuja una curva por parámetro en todo efecto con más de uno (`multi`), cada una normalizada a su rango (`yOf`); la selección por clic excluye los parámetros fijos.

**IPC:** `audio-cache-info` y `audio-cache-clear` (solo `^[0-9a-f]{64}\.wav$`, salta los ficheros en uso); la interfaz está al final del panel FX.

## Presets de efectos · 11/11/2026

`dist/assets/effect-presets.js` (`LQTACPresets`) se monta con `mount(container,{kind,key,parameters,duration,draft,onApply})` en `openEffectEditor` (vídeo) y `openAnimatedAudioEditor` (audio).
- **Claves:** `ownedKeys` limita las claves que puede tocar cada efecto: sus `parameters`, más el interruptor del efecto en audio y `chroma`, `chromaColor`, `chromaZone` y `chromaMatteModel` en croma. La LUT es la propia tabla, y `chromaProMatte` nunca forma parte de un preset.
- **Aplicar:** `applyTo` trabaja sobre una copia, sustituye o elimina la animación de esos parámetros, valida con `LQTACEffects.validate` y solo entonces vuelca el resultado en el mismo objeto `draft`, para que los editores conserven la referencia.
- **Animación:** se guarda como `{t:0…1,value}` y se escala a la duración del clip.

**Formato:** `{id,name,kind,key,values,animation|null,created,version:1}`. El fichero (también el `.lqfx`) es `{format:'Cinema Studio presets',version:1,presets:[…]}`. Lo gestiona `desktop/presets-store.cjs` mediante el IPC `presets-load/save/export/import`: escritura atómica, máximo 2.000 presets y 8 MB. `build-portable.ps1` incluye `presets-store.cjs`.

## Croma por zonas e instalador IA pro · 11/11/2026

**Modelo:** `effects-model.js` añade `chromaZone` ('all'|'people'|'pro'), `chromaMatteModel` ('fast'|'detail'), `chromaProtect` [.05,.95] y `chromaMatteSoftness` [.01,.5], estos dos animables. Son valores por defecto, así que los LQTS antiguos se abren sin cambios.

**IA rápida:** `dist/assets/ai-matte.js` carga de forma diferida `vendor/mediapipe/vision_bundle.js` (IIFE `Vision`), el WASM SIMD y el modelo, leído con `fetch` sobre file:// y pasado como `modelAssetBuffer`. ImageSegmenter funciona en modo IMAGE (sin estado, así que admite saltos hacia atrás) y prueba primero el delegado GPU y después CPU. El fotograma se reduce a un lado máximo de 256 en un canvas auxiliar. Con el modelo multiclase la confianza de persona es 1 − fondo (índice 0). La máscara se guarda en caché por vídeo y currentTime.

En `effects-video.js` la máscara se sube como textura LUMINANCE en la unidad 2 (FLIP_Y como la imagen) y `keep=max(keyAlpha, smoothstep(protect±soft, matte))`. `LQTACAiMatte.prepareForProject()` se espera en Exportar y en Fotograma PNG. Mientras el modelo carga, la vista previa aplica el croma a todo el fotograma y se refresca al terminar.

**UI:** `chroma-zone-controls.js` (`LQTACChromaZone.mount`) se usa en el editor individual y en el formulario general. En el formulario general la zona y el modelo viajan en inputs ocultos `fx-chromaZone` y `fx-chromaMatteModel`.

**IA pro:** `desktop/ai-pro-service.cjs` expone el IPC `ai-pro-status/check/install/cancel/uninstall` y el evento `ai-pro-progress`. Contrato de publicación:
1. Release no draft llamada `ai-pro-vX.Y.Z` en `felixdroidhuerta/LQTAC_Studio`.
2. Asset `ai-pro-manifest.json` con `{version, package, size, sha256, minAppVersion?, engine?, notes?}`.
3. Asset ZIP con el nombre de `package`, que contiene `ai-pro.json` `{version, entry}` en su raíz.

Solo se admiten descargas https de github.com y githubusercontent.com. Se comprueba el espacio libre (tres veces el tamaño). La descarga va en streaming con SHA-256 y se descomprime con `tar.exe` de Windows. Se valida `ai-pro.json` y la entrada antes de activar, y el reemplazo es atómico con respaldo `.old`. La instalación no ejecuta nada. Destino: `ai-pro/` junto a `process.execPath` (empaquetado) o en la raíz del repositorio (desarrollo), excluido de Git.

**Motor IA pro 1.0.0 (release ai-pro-v1.0.0):** `desktop/ai-pro-worker.py` usa SAM 2 en el commit 2b90b9f (Apache 2.0) y el modelo `sam2.1_hiera_tiny.pt` (SHA-256 7402e0d8…be69, verificado en cada ejecución). Bloquea los sockets. Funcionamiento:
- `info` imprime la versión.
- `analyze --frames DIR --prompts JSON --output DIR --models DIR --threads N --size 512` emite progreso en líneas JSON (`load`, `prompt`, `track`, `done`). Propaga hacia delante y, si el primer punto no está en el fotograma 0, también hacia atrás. Escribe `NNNNN.png` en L (unión de objetos, sigmoid·255) y `result.json`.
- Con 512 px internos sobrescribe `image_size` y los `feat_sizes` RoPE de memory attention (`size/16`). A 1024 px eran 6 s por fotograma en este equipo y a 512 px son unos 0,9–1,2 s. Sin extensión CUDA y `apply_postprocessing=False`.

Construcción: `tools/build-ai-pro.ps1` (guardado con BOM, porque PowerShell 5 lee sin BOM como ANSI) usa el venv `tmp/ai-pro-build/venv`, con Python 3.12, torch 2.5.1+cpu, torchvision 0.20.1+cpu, SAM 2 instalado desde el ZIP del commit con `SAM2_BUILD_CUDA=0` y PyInstaller 6.16.0. Ejecuta PyInstaller en modo onedir, recoge las licencias (`collect-stems-licenses.py` admite ahora el motor y el modelo como argumentos) y genera en `tmp/ai-pro-build/release` el ZIP y `ai-pro-manifest.json` sin BOM. Publicación: `gh release create ai-pro-vX.Y.Z --latest=false manifest zip`, para que el portable siga siendo la release «Latest».

En la app, `ai-pro-service.analyze` extrae los fotogramas del clip con FFmpeg, con el mismo mapeo que la timeline (`-ss offset -t dur·rate`, `setpts/rate`, fps elegidos y 360 px de alto). Guarda en caché por hash (ruta, tamaño, fecha, tramo, fps, puntos y versión del motor) en `userData/ai-pro-cache/<id>`. `ai-pro-mask-info` devuelve la URL file:// de la carpeta.

`ai-matte.js` (`proMask` y `prepareFrame`) carga las máscaras con fetch y las decodifica a luminancia en una LRU de 240 fotogramas. Mientras carga reutiliza el fotograma vecino. La exportación (vídeo y PNG) espera la máscara exacta antes de capturar. `chroma-zone-controls.js` añade la ventana «Marcar y analizar» y guarda la estimación de segundos por fotograma en localStorage.

**Pendiente:** máscaras manuales animadas, placa limpia y aceleración por GPU (DirectML) del motor pro.

## Publicación portable 0.18.0 · 27/10/2026

Paquete Windows x64 con motor/modelo Demucs y ambos motores ASR incluidos. Manual actualizado de 29 páginas, 27 enlaces de índice y 29 marcadores, con capturas reales de origen/resultados de separación y tramo iluminado. PDF renderizado completo y revisado visualmente, incluidos los capítulos nuevos. Ningún audio personal se incluye en código ni portable.

Validación empaquetada satisfactoria en lqtac-portable-check-28104: UI, APIs, fuentes, generadores, modelos, codecs y hashes del runtime. Separación real usando stems/FFmpeg del paquete en lqtac-stems-check-22000: duración/offset/rate, cuatro pistas agrupadas, original intacto, mute, undo/redo, LQTS y cancelación. Selector de medios válido comprobado en lqtac-stems-sources-8508. ZIP de 1.405.749.171 bytes; SHA-256 en RELEASE-0.18.0-SHA256SUMS.txt. build-portable valida el hash completo del modelo y el hash del worker frente al manifiesto antes de copiar el motor.

## Selector de orígenes de separación · 27/10/2026

La apertura deja de depender de target(): Herramientas habilita el comando con studioReady y todos los accesos abren el diálogo incluso sin selección. Nuevo IPC stems-sources, validado con recordingSender, llama a stems-service.sources(project): valida LQTS, filtra eventos audio con filePath/duración positiva <=1800 y confirma fs.stat().isFile(), cacheando comprobaciones por ruta. Devuelve pistas/índices/nombres y eventos elegibles sin tocar el proyecto.

Dos selectores enlazados mantienen en la sesión el clip DOM, trackIndex y clipIndex elegidos y su snapshot de apertura. Se preselecciona el audio actual o agrupado si figura en la lista; en otro caso, primer origen válido. La elección alimenta tanto la petición al motor como el mute del evento original correcto. Selectores se bloquean durante trabajo y después de insertar. Falta de orígenes muestra literalmente «Aún no hay pistas a procesar en este proyecto», sin habilitar procesamiento ni descarga. Falta de runtime conserva su aviso específico cuando sí hay medios elegibles. Se conserva separación por evento, no mezcla de toda la pista.

Verificado con verify-stems-sources.cjs (lqtac-stems-sources-32196): apertura vacía y aviso exacto, comando disponible sin selección, filtrado de pistas vacías/medios ausentes/eventos largos, cambio pista/evento, índices enviados al motor y preselección. Separación real con nuevo flujo satisfactoria en lqtac-stems-check-26572: cuatro salidas, mute, agrupación, undo/redo, LQTS y cancelación. Revisión visual de estados vacío y completado. Cambios locales sin publicación ni actualización del portable.

## Acceso directo a separación desde Ventanas · 27/10/2026

stems-controls añade #stemsDock inmediatamente después de subtitleDock y abre inicialmente su sección colapsable para visibilidad. Invoca el mismo diálogo open() que Herramientas y Audio. stopPropagation evita que el manejador delegado de navegación oculte el mezclador/panel actual cuando se abre el modal; no marca un panel diferente como activo. Sin origen seleccionado conserva el aviso existente. No modifica proyectos ni requiere nuevo motor.

## Resaltado residual en Herramientas · 27/10/2026

El comando de stems se añade después de construir los menús. Su antiguo pointerenter ocultaba submenús pero dejaba aria-expanded=true en el padre (Subtítulos/FX), conservando el fondo activo. menu-controls delega ahora pointerover y focusin de los comandos directos para cerrar submenús y restablecer sus atributos, incluidos comandos dinámicos; se retira el listener parcial de stems. Verificación aislada satisfactoria: transiciones desde Subtítulos/FX audio/FX vídeo, foco por teclado y apertura del diálogo de separación (.openai/check-menu-hover.cjs, proceso 32292). Cambio local sin publicación.

## Resaltado de tramo sobre pistas · 27/10/2026

timeline-tools.refreshRange sincroniza la clase range-highlight-active y dos variables CSS de porcentaje en #tracks con el mismo renderRange que la regla. Cada .track::after dibuja una banda translúcida y bordes a z-index 5, por encima de los clips y debajo de envolventes/cabezal (6/7). pointer-events:none conserva selección, arrastre, recorte y menús de los eventos. No crea nodos por pista ni necesita observers adicionales: pistas añadidas o reordenadas heredan el intervalo, y su ancho se adapta al zoom/scroll. Restauración LQTS usa refreshTimelineScale/refreshRange existentes. Clear elimina clase y variables. No hay cambio de esquema ni de render-engine.

Prueba dedicada verify-range-highlight.cjs: contraste de píxel real sobre onda, geometría frente a la regla, zoom/scroll, pistas nuevas, espacio Audio, restauración, Ctrl+Supr, arrastre del extremo y hit testing de clips.

Resultado satisfactorio lqtac-range-highlight-24548 y revisión visual del intervalo 10–25 s sobre ondas reales. Cambio local sin publicación ni nuevo portable.

## Separación de instrumentos · 27/10/2026 · prueba local

`stems-service.cjs` aísla el evento de audio y retima su envolvente de pista, respetando offset/rate/reverse/fades/FX/gain/pan mediante render-engine. Descarta renderRange del proyecto y fuerza el origen a t=0 para preparación. FFmpeg convierte a WAV float estéreo 44,1 kHz; `stems-worker.py`, empaquetado con PyInstaller en stems/bin/lqtac-stems.exe, ejecuta Demucs 4.0.1 htdemucs en CPU. Torch/torchaudio 2.5.1+cpu, numpy 1.26.4, soundfile 0.13.1. Repo/modelo local explícito, SHA-256 completo fijado y sockets bloqueados en el worker. Se usan segmentos 7,5 s con overlap .25, shifts=0 y hasta 4 hilos desde el servicio. No CUDA ni descarga en runtime.

La primera evaluación usa Demucs directamente para reducir alcance y dependencias; Audio Separator queda como posible backend posterior, no se presenta como integrado. Peso oficial 955717e8-8726e21a.th: SHA-256 8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4. Avisos MIT y dependencias en stems/licenses y bin/licenses; bin/runtime-manifest.json conserva versiones y hash del worker. tools/setup-stems.ps1 reproduce el entorno y tools/collect-stems-licenses.py recoge avisos. Binarios y pesos están excluidos de Git, igual que ASR.

El residual entre mezcla y suma estimada se añade a other; un único factor común reduce picos de stems si superan .98. PCM24 mantiene niveles relativos. Cancelación mata solo procesos de esa operación y no inserta nada. Una carpeta única por trabajo evita sobrescrituras; se valida manifiesto de cuatro nombres fijos, duración y recursos de salida. IPC con recordingSender y bloqueo por grabación/exportación. Límite inicial 30 min.

Frontend stems-controls registra Herramientas/espacio Audio, selección de clip de audio (o grupo AV), progreso, cancelación y previews individuales. Inserta cuatro pistas/medios con groupId nuevo mediante un historyCheckpoint; mute solo del evento original. Conserva esquema LQTS actual. La compilación portable futura exige copiar stems y stems-service junto a los recursos offline; no sustituir la release histórica 0.17.0. El ZIP de motor es únicamente una medición local, no una nueva release.

Modelo probado sobre un fragmento local de 12 s, 27,73 s CPU y error máximo de suma PCM24 4,62e-7 (reportes privados .openai). Tamaño motor/modelo/avisos 504.557.700 bytes; ZIP independiente 220.979.379 bytes. verify-stems.cjs prueba separación real sobre fixture sintético sin dependencias personales, duración con trim/rate, agrupación, original intacto/silenciado, undo/redo, LQTS y cancelación/limpieza; prueba inicial satisfactoria lqtac-stems-check-31492. La calidad perceptiva del aislamiento aún requiere evaluación del usuario.

Validación final con worker empaquetado y diálogo compacto de escuchas: lqtac-stems-check-21832 (4 s de evento editado, 13,64 s de motor CPU); regresión de espacios satisfactoria lqtac-workspaces-28688. Se conserva un montaje de escucha de 12 s con la muestra original y cuatro resultados en Pruebas/Separacion_Demucs_12s, excluido de Git por contener audio personal. Solo documentación/código local; no se publica ni altera ningún portable histórico.

## Publicación portable 0.17.0

Windows x64: espacios de trabajo, ordenación por arrastre de pista, propiedades contextuales y manual ilustrado actualizado (26 páginas). Paquete autosuficiente con FFmpeg y ambos motores/modelos ASR. Verificación de ejecución sobre el código empaquetado: lqtac-portable-check-15300, con hash idéntico del ejecutable Electron, recursos incluidos, fuentes, composición, modelos ASR y nuevas APIs de espacios. Verificación del ZIP: CRC completo de 1197 entradas, comparación de los tres módulos nuevos y del manual contra las fuentes. Archivo de 1.181.521.758 bytes; SHA-256 en desktop/RELEASE-0.17.0-SHA256SUMS.txt. Las pruebas de espacios pasan con WAV sintético generado por el propio test (lqtac-workspaces-14652), sin depender de medios personales.

## Espacios de trabajo · prototipo funcional local

`dist/assets/workspaces.js` se carga después de event-properties-menu. Cuatro modos con geometría propia y distribución inicial de altura útil superior/inferior: Montaje 50/50, Audio 38/62, Color y Texto 66/34, sujeta a mínimos. Audio ensancha filas/cabeceras juntas y reduce monitor (mínimo 260 px para preservar transporte); Color/Text priorizan preview. El monitor usa flex para evitar que la altura mínima previa desborde el separador. Se conservan IDs/nodos de timeline y sus eventos.

La geometría y el scroll vertical por modo viven solo en memoria de sesión, fuera de projectSnapshot e historial. El arrastre del separador registra la proporción, cambiar de espacio la restaura, resize la adapta, Restablecer vuelve al preset y cada inicio vuelve a Montaje. LQTACWorkspaces expone activate/current/reset para navegación y verificación. El rail reemplaza Editor por Montaje y retira Transiciones (permanece en Ventanas); las entradas Ayuda/Ajustes previas no forman parte de estos cuatro modos.

Audio incorpora mezclador real sobre dataset.gain/pan/mute/solo de cada pista de audio. Cada gesto de deslizador crea un checkpoint; el refresco detecta pistas restauradas y sincroniza el estado tras deshacer. Los picos usan AnalyserNode en rama paralela desde graph.merge, guardados en WeakMap externo para no romper la limpieza Object.values(graph). No hay nueva conexión a destination ni duplicación de audio; son picos aproximados por pista, no true peak/LUFS.

Color muestrea canvases/vídeos visibles del monitor a 128x72, con z-index y opacidad, cada ~450 ms. Histograma RGB con escala logarítmica: aproximación visual, no validación colorimétrica ni representación certificada de todas las capas HTML. Reutiliza openEffectEditor y los borradores/curvas existentes. Texto reutiliza generadores, editor de subtítulos y sus módulos; no crea un segundo modelo de títulos. Los cambios de modo se bloquean en exportación, historial ocupado, efectos, modales y gestos de separación/reordenación.

`desktop/verify-workspaces.cjs` comprueba geometrías distintas, proyecto/historial inalterados al navegar, volumen y undo, medidor con señal real y salida de prueba silenciada, apertura de editores, navegación independiente de paneles, proporciones/reset y ventanas de 1600/1200 px. Cambios locales sin publicación ni nuevo portable.

Resultado final satisfactorio: lqtac-workspaces-5932, con revisión visual de las cuatro distribuciones y ajuste del transporte/mezclador a 1200 px. Regresiones correctas: lqtac-context-properties-19568 y lqtac-track-order-19216. Guía de uso ampliada en docs/manual/Espacios_de_trabajo.md; el PDF de la primera edición conserva sus capturas originales hasta la próxima revisión de maquetación.

## Propiedades del evento en menú contextual · 25/10/2026

`event-properties-menu.js` retira el inspector permanente del layout y añade «Propiedades del evento…» al menú contextual del clip. Vídeo/audio abren workDialog sin el antiguo fieldset PAN; subtítulos abren su editor. El menú se ajusta al borde inferior después de actualizar sus entradas. El ancho superior queda repartido entre biblioteca y monitor, sin cambiar la proporción vertical del timeline.

El DOM antiguo del inspector permanece hidden/inert y sin espacio en la cuadrícula porque selección, importación y módulos existentes aún referencian sus IDs. FX/PAN e informe VEGAS siguen accesibles en FX y Proyecto respectivamente; sus nodos fueron trasladados fuera del inspector por los módulos anteriores. No se eliminan estos accesos ni se cambia el esquema de proyecto. El rail de iconos se conserva sin cambios: solo Transiciones tiene una acción conectada; Editor, Audio, Color y Texto son entradas de la maqueta sin implementación.

Validación: `verify-event-properties-menu.cjs`, resultado correcto lqtac-context-properties-16328. Propiedades de vídeo/audio/subtítulos, aplicación y deshacer, ocultación en menú de pista, límites del menú y distribución a 1600 y 1200 px, preservando accesos PAN e informe VEGAS. No publicado ni empaquetado.

## Reordenación de pistas · 25/10/2026

`dist/assets/track-order.js`, cargado después de timeline-tools, delega pointerdown desde los nombres de cabecera. El gesto usa umbral vertical de 5 px, captura del puntero, indicador de inserción, etiqueta flotante y autoscroll con requestAnimationFrame. La previsualización no cambia el DOM del proyecto: al soltar registra un solo historyCheckpoint y mueve los nodos de cabecera y pista como pareja. No reconstruye clips ni pierde identidades en WeakMap, selección, grupos o envolventes; renderTimelineAt actualiza la prioridad visual según el orden existente. projectSnapshot/restoreProject ya serializan el orden de tracks, sin cambio de esquema LQTS.

Se bloquea el inicio durante exportación, recuperación de historial, procesamiento de efectos y modales. Escape, blur y pointercancel limpian captura/listeners/RAF sin edición; un clic o una inserción sin cambio tampoco toca el historial. Los eventos delegados permiten usar también pistas nuevas o restauradas. Prueba específica: `desktop/verify-track-order.cjs` (arrastre, cabeceras, conservación de estado, historial, persistencia y autoscroll). No se ha publicado ni generado portable para este cambio.

Validación satisfactoria: lqtac-track-order-20604. Gestos de puntero arriba/abajo, identidad y selección de clips, igualdad del estado por pista, Mute sobre la cabecera reordenada, Ctrl+Z/Ctrl+Y, apertura LQTS, Escape, pointercancel, clic sin cambio y autoscroll hasta el final (933 px) con 20 pistas. El manual incorpora el gesto en la página 6; la revisión PDF se guarda con sufijo revision_1 para preservar la primera edición abierta en el visor.

## Publicación portable 0.16.0

Paquete Windows x64 de los cambios actuales de títulos/fuentes/audio directo y render por tramos. Runtime empaquetado validado en lqtac-portable-check-11896, incluyendo fuentes locales, editor compacto, clic en curvas y composición generada. ZIP verificado por CRC completo y SHA-256. Motores ASR incluidos y comprobados por hash. Ver desktop/RELEASE-0.16.0.md y RELEASE-SHA256SUMS.txt.

## Creación y arrastre en curvas de títulos · 25/10/2026

Se corrige la ausencia de onpointerdown de genCurve: antes Keyframes.install(timeline:true) solo retimaba puntos existentes y el fallback de creación era inexistente. Generators instala ahora un gesto propio antes del helper compartido, con timeline:false para que el helper lo delegue y conserve selección, retimado preciso, menús de borrado y teclado.

Clic crea un key completo muestreando el estado actual y sustituyendo el parámetro de la curva elegida. Hit test selecciona un key existente; drag usa deltas de píxeles CSS para tiempo y valor, respetando límites y evitando saltos al pulsar cerca de un nodo. PointerId/capture, Escape, pointercancel, blur y close limpian listeners; cancelación restaura la copia previa del borrador. La creación contextual en espacio libre vive dentro del dialog/top layer; sobre un nodo se conserva el menú compartido de eliminar. Menú y curva son accesibles con foco; Suprimir no elimina clips del proyecto. La geometría de curvas y el esquema de claves no cambian.

Cache de escenas Fabric identifica solo fondo/objetos: mover puntos no reconstruye el diseño estático en cada pointermove; el reloj y los transforms se evalúan con el g actual en draw. verify-generator-curves.cjs verifica cuatro parámetros, desplazamiento temporal/vertical, alpha real .8 frente a .2, menús, Delete, Escape rollback y LQTS. Ejecución final correcta lqtac-generator-curves-22036; regresiones en lqtac-generator-layout-18980 y lqtac-generators-live-22264 (contextmenu usa tolerancia de píxel porque MouseEvent cuantiza clientX/Y). No se ha publicado ni creado portable con esta corrección.

## Distribución compacta del editor de títulos · 25/10/2026

`generator-layout.js` es una capa de distribución que mueve los controles existentes por ID antes de crear el Canvas de Fabric. No duplica campos, handlers ni lógica de guardado. `generators.js` monta la capa, finaliza la colocación de herramientas de puntos, adjunta el Canvas al abrir y libera el ResizeObserver al cerrar. Se carga antes de generators.js y se empaqueta automáticamente con dist.

Diálogo con cinco filas (cabecera, cuerpo flexible, timeline, estado, pie), sin overflow global. El cuerpo contiene un único espacio de visor, alternando Diseño/Resultado animado, y un inspector con pestañas Texto/Estilo/Animación/Lienzo; solo el inspector desplaza sus propiedades. Timeline y botones de guardado quedan fuera del scroll. La ayuda de puntos se conserva en details de Animación. Pestañas con roles ARIA, selección y teclado; interacción con puntos muestra las propiedades de animación. Los controles de posición/escala/opacidad forman dos columnas para reducir altura.

ResizeObserver calcula el tamaño 16:9 que cabe en el visor, llama setDimensions y setZoom(ancho/1920), y recalcula calcOffset incluso al alternar una vista oculta. Los objetos conservan coordenadas 1920×1080; la animación continúa en Canvas separado 1920×1080 con tamaño CSS adaptado. No se modifica el esquema ni el compositor.

`verify-generator-layout.cjs`: IDs únicos de todas las herramientas anteriores, cinco viewports entre 1540×900 y 800×600, ausencia de overflow global/horizontal, visor y timeline/pie dentro del diálogo, scroll lateral independiente, selección por pestañas, arrastre de objeto con delta equivalente en coordenadas de fuente tras resize, texto/puntos y save LQTS. El test reduce únicamente el mínimo de su ventana Electron para simular tamaños pequeños; no cambia el mínimo de la aplicación. Ejecución final correcta lqtac-generator-layout-17240. Regresiones completas de generadores/render/audio en lqtac-generators-live-24604 y fuentes en lqtac-fonts-17048. Capturas de Diseño/Animación inspeccionadas visualmente.

## Fuentes locales compartidas · 25/10/2026

Runtime: font-model.js valida nombres de familia imprimibles (hasta 200 caracteres) y escapa familias para CSS/Canvas; system-fonts.js implementa búsqueda, muestra, refresco y preservación de fuentes ausentes. Se carga antes de subtitle-model.js. Generadores y subtítulos ya no validan contra una lista de cuatro familias; el nombre se guarda aunque no exista en este equipo. La validación sintáctica se comparte entre renderer y Node para guardar/reabrir/renderizar sin depender del catálogo del ordenador que guardó el documento.

IPC system-fonts, protegido con recordingSender, enumera mediante desktop/assets/windows-fonts.ps1: InstalledFontCollection de System.Drawing y familias físicas de WPF cuando están disponibles. Se excluyen las familias compuestas WPF sin GlyphTypeface. Proceso PowerShell oculto, sin perfiles, con timeout 15 s y límite de salida 16 MB. Sin instalar/copiar fuentes ni tocar el registro. Escaneo diferido al abrir el selector, caché 120 s e in-flight compartido; Actualizar fuerza otro escaneo. Los recursos assets y dist se incluyen ya en el portable por el script de build.

Fabric conserva el nombre original del objeto, pero utiliza una declaración CSS de familia escapada al medir/dibujar. El bundle exporta cache para invalidar métricas y escenas cuando se actualiza el catálogo; los textbox del editor recalculan dimensiones. La muestra de fuentes usa la familia seleccionada, sin cambiar la tipografía de los nombres en el desplegable (las fuentes de símbolos seguirían siendo ilegibles ahí). SubtitleModel dibuja con la familia escapada y fallback Segoe UI/sans-serif, conservando karaoke y sus mediciones de palabras.

verify-system-fonts.cjs: catálogo real de 276 familias, Impact fuera de las listas antiguas, diferencia de alpha rasterizada en Canvas para generador y subtítulos, búsqueda, nombre ausente conservado con aviso, refresco, validaciones, guardado/reapertura y composición. Ejecución final correcta lqtac-fonts-6456; regresiones de generadores/audio en lqtac-generators-live-20916 y karaoke (incluido MP4 codificado) en lqtac-karaoke-26688. Sin embedding: un LQTS trasladado puede cambiar de aspecto si la fuente no está instalada; el aviso aparece al abrir su selector. No se ha publicado ni creado portable con estos cambios.

## Vistas independientes, títulos generados y audio directo · 25/10/2026

Runtime nuevo: `generator-model.js` (esquema UMD), `generators.js` (edición/composición), `workspace-panels.js`, `audio-live-preview.js` y `audio-preview-worklet.js`. `tools/build-design-vendor.cjs` genera el bundle local con Fabric **6.7.1** y Motion Canvas Core **3.17.2**, fijados en desktop/package.json/pnpm-lock.yaml. Se usa esbuild **0.25.12** solo al desarrollar. Scripts nativos canvas deshabilitados: no son necesarios para el renderer Chromium. Licencias MIT y manifiesto de entradas en dist/THIRD-PARTY. El portable copia todo dist y no requiere npm, Node externo, CDN ni conexión.

Se integra Canvas/StaticCanvas/Textbox/Rect/Shadow de Fabric y `linear`/`easeInOutCubic` de Motion Canvas Core. No se incorpora su servidor Vite, Player, editor de programación ni Scene2D: el reloj es el del timeline LQTAC, muestreado determinísticamente en tiempo de fuente. Los presets LQTAC usan esas funciones de interpolación. No confundir esta integración con soporte de proyectos arbitrarios de Motion Canvas.

`generator` es metadato opcional en medios de biblioteca y clips vídeo: versión propia 1, tipo, duración, fondo, objetos restringidos a texto/rectángulo, preset y puntos X/Y/escala/opacidad. Se rechazan URLs, imágenes y objetos Fabric arbitrarios; nombres de fuente y geometría se validan. El diseño editable se serializa en LQTS. No tiene filePath ni genera pista de audio ficticia. El render nativo excluye generadores de las comprobaciones de medios físicos; su composición llega por el conducto PNG de vídeo existente. Se conservan tiempos originales, offset, rate y reverse. Insertar desde biblioteca crea un clip real y el split conserva el diseño en ambos fragmentos. Las transiciones consumen sus canvas como fuentes; FX y Pan/Crop usan un adaptador Canvas con seek/clock/eventos sin codificar una copia de vídeo. Cache LRU de hasta 8 escenas Fabric, carga diferida del vendor y composición compartida entre monitor/captura de fotograma/exportación.

`workspace-panels.js` intercepta solo Project Media/Explorer/Generadores para impedir que los delegados legados los redirijan a la biblioteca. Mantiene los botones de dock y los módulos FX/Subtítulos/Proyecto existentes. browse-media-folder usa recordingSender, diálogo de carpeta o ruta absoluta, lectura no recursiva y un máximo de 5000 entradas compatibles; no importa nada hasta una acción explícita. No usa un file picker web ni acceso remoto.

Audio: MediaElementSource → tres peaking EQ (120/1000/8000 Hz, Q=1) → DynamicsCompressor → eco sin feedback y seis taps de reverb → AudioWorklet de expansión/normalización RMS/limitación → analyser → salida. Parámetros se evalúan por tiempo local y suavizan en AudioParams. Es una audición aproximada, identificada en la UI; FFmpeg exacto sigue siendo la referencia y se prepara al aplicar/comparar. El bypass original evita duplicar efectos al escuchar proxies exactos. La inicialización se espera antes de preparar; cierre sincrónico idempotente + guardas de close evitan que un close nativo atrasado destruya un editor recién abierto. Los controles de puntos se limpian al cerrar.

Pruebas nuevas `verify-generators-live.cjs`: red HTTP/HTTPS bloqueada, vistas distintas, Explorer real, edición Fabric/contorno/sombra, puntos movibles, fade por píxeles alpha, LQTS sin faltantes, MP4 real de un título sin fuente externa, FX/PAN y split; EQ medido por RMS, bypass, worklet offline, siete editores en sucesión rápida y contextos liberados. Ejecución final correcta lqtac-generators-live-23900, incluyendo arrastre real de la biblioteca a pista y píxeles no vacíos en las cinco plantillas. `verify-audio-editor.cjs` pasa en lqtac-audio-editor-test-1520; sus muestras se ajustan al rango automático actual (sin dos segundos vacíos al principio), no se cambia el motor de exportación para este test. Regresiones adicionales correctas: lqtac-menus-test-12884, lqtac-project-test-180 y lqtac-point-test-14096. No se ha publicado ni generado portable con esta entrega.

## Quitar rango y fin de render · 25/10/2026

`timeline-tools.js`: menú contextual propio sobre la selección en la regla (sin acciones destructivas de pista), acción Quitar selección y Ctrl+Supr en captura de window. Sustituye Ctrl+Esc, reservado por Windows. El handler consume Ctrl+Supr incluso sin rango para impedir que Supr borre los clips seleccionados; conserva la edición nativa de texto fuera de renderDialog. El atajo permite renderDialog inactivo, respeta los demás editores y no interrumpe exportaciones. La limpieza termina primero el drag activo para evitar que su handler Escape restaure el rango anterior; mantiene clips/historia intactos y actualiza checkbox, campos y banda visual.

Tras `renderFinish` correcto, la UI cierra renderDialog y abre renderCompleteDialog, con ruta insertada mediante textContent y Aceptar. Conserva el status de archivo guardado y restaura cabezal/controles en finally. Cancelación y errores conservan la ventana original y no muestran éxito. `verify-timeline-tools.cjs` valida exportación MP4 real, aviso/cierre, contexto, Ctrl+Supr (incluido drag y renderDialog), cancelación y destino inexistente; ejecución correcta lqtac-timeline-tools-19796. Los ENOENT del fixture de fallo son deliberados.

## Navegación, pistas y rango de exportación · 25/10/2026

Runtime nuevo: `dist/assets/render-range-model.js` (UMD compartido) y `timeline-tools.js` (se carga después de los menús y grabadores). `renderRange: {start,end}` es opcional en LQTS y se valida en `project-io.cjs`. `bounds` filtra eventos muteados y pistas deshabilitadas por Mute/Solo; sin rango usa min(inicio)/max(fin) de eventos activos. Rechaza rango inválido, proyecto sin eventos activos o selección sin eventos activos.

`render-engine.startRender` acepta `range` (null = automático; omitido = rango del proyecto), devuelve `startSeconds` y duración. Excluye eventos silenciados o fuera del rango antes de comprobar medios y preparar proxies/FX. Conserva los tiempos originales de clips, FX, fundidos y envolventes; recorta la mezcla final con atrim y resetea PTS. La UI entrega fotogramas en `startSeconds + frame/fps`; no desplaza destructivamente el montaje. El destino continúa protegido contra sobrescritura de cualquier medio del proyecto, incluso silenciado.

La regla es sticky dentro del viewport; la flecha/contador viven en `#rulerPlayhead` dentro de la regla, separados de la línea vertical. `ensureTimelinePlayhead` reconstruye el marcador tras rehacer la regla y mantiene los ticks en su coordenada exacta. Las cabeceras conservan prioridad visual al desplazarse horizontalmente. Borrado contextual de pista: checkpoint único, elimina la fila/cabecera, detiene reproducción, limpia selección y vuelve a componer; los archivos nunca se borran. La navegación por teclado y el rango no añaden pasos a deshacer. Secciones details conservan los botones y handlers existentes, incluyendo los grabadores que antes se retiraban del dock.

Pruebas: `verify-timeline-tools.cjs` comprueba límites automáticos/seleccionados, Mute/Solo, WAV con segundo tono correcto y duración, MP4 desde el botón real de render/IPC con píxeles de ambos cortes, sticky con 23 filas, teclado, borrar/deshacer, LQTS y arrastre de rango con zoom. `verify-project.cjs` se adapta a la nueva ubicación del grip y pasa con exportación/cancelación/recorte/fades previos; `verify-layout.cjs` pasa entre 1120 y 1540 px y zoom 100/400 %. Ejecuciones correctas: lqtac-timeline-tools-17680, lqtac-project-test-14740, lqtac-layout-test-16760 y lqtac-menus-test-20532 (incluye PNG/GIF y comandos de Insertar/Herramientas). No se ha publicado ni generado otro portable para estos cambios.

## Fotogramas y ondas de fuente en el timeline · 25/10/2026

Nuevos archivos de runtime: `desktop/media-visuals.cjs`, `dist/assets/timeline-visual-model.js` y `timeline-visuals.js`. Main/preload exponen timelineFrame, timelineWaveform y cancelTimelineVisual únicamente al renderer local comprobado con recordingSender. build-portable incluye media-visuals; dist ya se copia completo. Se utiliza exclusivamente FFmpeg local existente; no hay paquetes, descargas ni servicios nuevos. Son cambios locales sin nuevo ZIP/release.

Native: miniaturas JPEG 160×90, aspecto completo con letterbox, muestreo por tiempo y fallback cerca del final del stream. Cada imagen se cachea por ruta/stat/tiempo (1 µs), exclusión del extremo en reproducción inversa y versión 2, con temporal propio/rename. La extracción conserva el preroll del GOP y selecciona el último fotograma anterior o igual al instante solicitado (estrictamente anterior para el extremo inverso); actualiza un JPEG temporal con passthrough, sin acumular fotogramas completos en RAM. El fallback conserva el instante objetivo para no saltar al siguiente fotograma en cortes cortos o al final del stream. Audio: tiles de 15 s; FFmpeg entrega PCM f32le estéreo a 48 kHz por stdout. Se reducen incrementalmente a min/max de ambos canales por cada 48 muestras (1 ms), sin sumar L+R para evitar cancelación de contrafase. Nunca se carga el audio completo en RAM. Se persisten pares Float32 y metadata por tile (aprox. 120 KB por 15 s de audio analizado); cacheKey incluye ruta, tamaño y mtime. Rangos visibles se agregan a un máximo de 2048 columnas y se reutilizan al hacer zoom. La conversión mono→estéreo emplea la matriz estándar de FFmpeg; no se interpretan estas amplitudes como medición calibrada de entrada/dB.

Máximo dos procesos de análisis simultáneos, peticiones deduplicadas y cancelación al salir. Al quedar obsoleta una petición de onda, se cancelan los tiles restantes sin matar el tile compartido que ya se está calculando; este puede aprovecharse en otra vista. Un archivo sin stream de audio produce hasAudio=false, no una onda decorativa. Archivos ausentes/errores se muestran como análisis no disponible. Las salidas se escriben exclusivamente dentro de userData/timeline-visuals; no se crean ni modifican SFK o sidecars junto al original. La caché de disco no tiene limpieza automática en este cambio; es regenerable y no forma parte del LQTS.

Renderer: canvases sin eventos de puntero ocupan solo la anchura visible de cada clip, con DPR limitado a 2. Las pistas siguen midiendo 62 px; los eventos con medios usan 54 px dentro de esa fila, cabecera de nombre y cuerpo de imagen/onda. Se mantienen primer nodo de texto, handles de fade/recorte, badges de velocidad/inversión y marcas de repetición. Se eliminan las rayas CSS ficticias. Las ondas son envolventes min/max de fuente con raíz cuadrada visual fija para hacer legibles señales suaves; no cambian el audio ni aplican FX/envolventes. Las miniaturas tampoco renderizan FX/PAN: son referencias de contenido de la fuente.

`timeline-visual-model` mapea tiempo de clip a tiempo físico del original, incluyendo sourceOffset, rate y reverse. No lee del derivado invertido ni dispara su preparación: para imágenes/ondas invierte el orden del muestreo original. Esto permite reutilizar caché entre repeticiones y sentidos de reproducción. Se toma en cuenta el borde cian del evento al calcular el área útil y no se crean canvases de miles de píxeles correspondientes a partes ocultas.

Invalidación por atributos de edición, scroll y ResizeObserver; no por cada avance del playhead. Observer ignora los nodos de dibujo/estado para evitar ciclos. Dos trabajos frontend concurrentes y cola con comprobación de generación descartan vistas antiguas; thumbnails se pintan progresivamente. LRU de 256 respuestas y 192 imágenes decodificadas; WeakMap por clip y liberación de canvases al salir de pantalla. Refoco invalida la caché RAM y reintenta archivos que hayan cambiado; disco se valida con stat. Nada se añade a la historia ni al snapshot del proyecto. Capas de edición no entran en captureProjectFrame/render.

`verify-timeline-visuals.cjs`: genera MP4 con rojo/azul y dos ventanas de tono de amplitud variable, WAV de grabación, WebM/Opus, estéreo en contrafase y vídeo sin audio. Verifica píxeles JPEG, silencio/amplitudes de picos reales, reuse de tiles al variar resolución, cancelación obsoleta, mapper temporal, fotogramas rojo/azul en canvas, ondas WAV, ausencia de rayas CSS, primer nodo de texto y pointer-events:none, historia intacta, cambios por zoom/recorte/rate/reverse y píxeles de onda reflejados. Guarda/reabre LQTS sin artefactos UI, comprueba liberar/rehacer vistas fuera de pantalla y captura el timeline con fotogramas móviles y ondas para inspección visual. La última ejecución pasó en lqtac-visuals-test-24444, incluyendo comprobación exacta del fotograma retenido en cortes, extremo inverso y final del stream.

Prioridad de captura: media-visuals permite suspender nuevos procesos y reanudar la cola. Main llama syncVisualPriority durante elección de destino, inicio, finish y abort de micrófono/cámara/pantalla, conservando exclusión mientras haya toma pendiente. Antes de comenzar se da hasta 1,5 s al proceso visual que ya estuviera activo para terminar; no se espera a trabajos aún en cola. La lectura de caché no requiere procesos y continúa disponible. cancel/render-process-gone/closed cancela análisis y evita procesos huérfanos; los identificadores de consultas incluyen sesión del renderer para no colisionar al recargar. No se cambia el motor de grabación. En una primera regresión de cámara sintética muy corta reapareció el fallo intermitente «No se han recibido fotogramas» ya observado en pruebas anteriores; tras priorizar la captura, pasan completas cámara (lqtac-camera-test-21480), micrófono (lqtac-microphone-test-21180) y visualizaciones (lqtac-visuals-test-21608), sin relajar sus validaciones.

Los nombres de clip usan text-indent en lugar de padding horizontal mínimo: un evento muy corto no se dibuja artificialmente más ancho que su duración por el margen del título. Las respuestas antiguas se invalidan sin conservar metadatos de onda anteriores si falta el nuevo medio. Las regresiones verify-repeat, verify-stretch, verify-reverse y verify-work pasan con las capas visuales activas; las vistas no entran en los cuadros de exportación.

## Reproducción invertida · 25/10/2026 · cambios locales

Se añade `reverse?: boolean` a los eventos LQTS (solo media; no subtítulo), validado en project-io y conservado en createTimelineClip, snapshot, clipboard, split y restauración. sourceOffset sigue siendo el límite inferior del rango **en el archivo original**, con duraciónFuente=durationSeconds*playbackRate. Las rutas originales no se sustituyen al editar ni guardar. El badge de velocidad muestra también ⏪.

Menú contextual: contextClip guarda el nodo exacto pulsado, independientemente del primer miembro de la selección. Invertir clip cambia solo ese nodo. Invertir grupo refleja start respecto a [minStart,maxEnd] y cambia la dirección de cada media, preservando pistas, gaps, IDs de grupo y duraciones. Dos aplicaciones restauran el estado inicial. Los subtítulos se recolocan con el grupo pero no invierten texto o karaoke. FX/fades/PAN siguen en el tiempo del evento; esto invierte la fuente antes de los efectos, no un render previamente compuesto del grupo. No es una composición anidada ni inversión de las envolventes de pista.

`desktop/reverse-media.cjs`: preparación offline de rangos de fuente en caché por hash de ruta/stat/kind/offset/span. Audio: chunks de 15 s, areverse, PCM f32le 48 kHz estéreo. Si un evento de audio apunta a un medio sin stream de audio se genera silencio, como en la mezcla normal. Vídeo: consulta FPS nominal con showinfo; normaliza a [1,120], cuantiza límites a fotogramas de fuente y usa chunks de aproximadamente 0,5 s alineados a esa rejilla, filtro reverse y H.264 CRF16/preset fast/2 threads/yuv420p. Conserva dimensiones salvo padding de un píxel para tamaños impares. No conserva HDR, alfa de vídeo ni identidad binaria del original; VFR se normaliza al FPS nominal. La precisión visual es de fotograma, no subfotograma. La cuantización se aplica una vez al rango completo, evitando añadir error en cada chunk.

Los chunks se generan de final a principio y se concatenan sin recodificación adicional. Cola serial, deduplicación de peticiones, progreso, cancelación de procesos y temporales en carpeta propia con prefijo/comprobación de padre antes de borrado. Escritura a nombre final solo al terminar; revalida stat del origen para no publicar un derivado de un archivo modificado durante el trabajo. Cancelar invalida la cola pendiente y mata el proceso actual. La caché puede crecer: no hay limpieza automática de proyectos/medios ni de esta caché implementada en este cambio.

Caché de derivado versión 2: el manifiesto concat especifica las duraciones de los bloques de vídeo. Esto conserva los pequeños márgenes de contenedor aunque el stream de imagen termine antes que el audio. Un bloque vacío de cola recupera el fotograma anterior. Se prueban explícitamente ventana subfotograma, duración pedida 2,05 s sobre vídeo de 2 s y ventana en su margen final. La suite actual completa pasa en lqtac-reverse-test-23616. También pasan las regresiones independientes de editores de audio, FX y PAN/Crop; no se relajaron sus comprobaciones.

`reverse-controls.js`: modal de preparación con workspace inert e historyBusy; prepara todos los rangos que pasarán a invertidos antes del único checkpoint. Rollback de flags/posiciones/historial ante excepción posterior al checkpoint. La caché de renderer es de promesas por rango, con eliminación de rechazos. Main añade IPC restringido al renderer local y preload mínimo; cancelación en render/FX y before-quit. `build-portable.ps1` incluye reverse-media.cjs; dist ya se copia entero. No se ha generado ni publicado un portable nuevo.

Playback: `clipPlaybackPath`, `clipPlaybackOffset` y clipLocalTime resuelven el derivado y tiempo relativo a cero. Los FX de audio reciben reverse en el segmento; main invierte primero y prepara FX desde offset cero. La clave de caché incluye el rango también para FX estáticos invertidos. Los editores individuales de vídeo, PAN y audio usan esas mismas fuentes, incluso al omitir filtros. El render de audio resuelve cada rango invertido antes de la automatización/atempo; el render de vídeo sigue consumiendo los cuadros del compositor, que usa el derivado. El proyecto serializado nunca contiene esas rutas temporales.

Edición posterior: trim/repeat usan un offset virtual en el archivo completo invertido (sourceDuration - sourceOffset - sourceSpan) y convierten cada rango resultante otra vez al límite inferior de fuente original. Split conserva reverse y asigna al fragmento izquierdo el rango superior de origen, al derecho el inferior. Ctrl-stretch conserva sourceSpan; el cambio de rate con duración fija desde Propiedades mantiene el límite superior del rango invertido y comprueba disponibilidad hacia atrás.

`verify-reverse.cjs` pasó íntegro en lqtac-reverse-test-6416: menú real (incluido clic sobre audio cuyo vídeo ya estaba seleccionado), badge, historia/toggle, grupo manual con posiciones reflejadas, LQTS con referencias originales, vídeo azul→rojo y audio 880→440 Hz tras invertir fuente rojo/440→azul/880, WAV y MP4 decodificados, editores FX/PAN/audio, recorte/split/repeat/velocidad, EQ animado a 2×, cancelación sin alterar montaje, preparación en caché nueva y rango menor que un fotograma. La cancelación intencionada puede escribir «Inversión cancelada» en el log IPC, sin alerta de error para el usuario. verify-repeat, verify-stretch y verify-work pasan como regresiones.

## Repeticiones por extensión normal · 25/10/2026

Se implementan como **eventos físicos consecutivos**, no como un evento con duración fuera de su fuente. Esto reutiliza el playback, FX, PAN, fades, edición, guardado y render actuales y mantiene la validación sourceOffset + duration * rate <= sourceDuration. No se cambia el formato base de LQTS ni se añade dependencia offline.

`work-model.js/repeatRanges` divide un intervalo extendido en fragmentos dentro del medio: la fase se calcula con módulo positivo, incluida la extensión negativa desde el borde izquierdo. Cada rango tiene inicio/duración, sourceOffset y desplazamiento local para recortar FX. En extensión derecha se recupera primero el resto de fuente y luego se vuelve a cero. Mantiene rate, no estira tiempo. Tolerancia de 0,1 µs en fronteras para evitar fragmentos extra por aritmética de coma flotante. Límite de 10 000 rangos, además de la cuota de eventos comprobada por UI.

`beginClipTrim` conserva los datasets iniciales, copias provisionales y una única entrada de historia. Crea/elimina copias según el arrastre usando cloneNode + nuevo bind de eventos/tiradores y copia explícita de máscaras. No utiliza createTimelineClip en cada pointermove para evitar selección/toasts/recálculos intermedios. Recalcula fades/FX/PAN por fragmento, transiciones y geometría. El preview se actualiza al finalizar, evitando decenas de procesados de audio animado durante el gesto. Cada índice de copia recibe groupId propio, compartido por los miembros A/V correspondientes; el original conserva su grupo. Para parejas media con misma fuente, inicio, offset y velocidad se usa la duración común menor del contenedor. Los grupos de fuentes distintas conservan su propio ciclo y el desplazamiento de borde compartido; no se tratan como una composición anidada única.

`repeatIndex` es una propiedad opcional de cada evento (entero seguro positivo), añadida a createTimelineClip, projectSnapshot y validateProject. `drawClipRepeat` muestra borde cian y numeración DOM; no afecta a las capas de exportación. El estado antiguo sin esta propiedad sigue funcionando. No hay referencias externas ni formato de medio nuevo. Las copias creadas tienen fuentes/rangos válidos por sí mismas y pueden moverse, recortarse o eliminarse por separado. Ctrl/Ctrl+Alt tienen prioridad en pointerdown y siguen entrando exclusivamente en beginClipStretch.

`desktop/verify-repeat.cjs`: genera MP4 de ensayo con audio de 440 Hz, simula los handlers reales de borde y prueba 2+2+1 s en ambos tracks, fase de reproducción, grupos independientes, marcas, historia, cancelación, retorno de arrastre, recorte de última copia, borde izquierdo con ciclo inicial parcial, recuperación de fuente antes de repetir y velocidad existente 2×. Guarda/reabre LQTS, compara píxeles de las tres repeticiones con FX/PAN, decodifica WAV de 5 s sin repeticiones mudas y codifica MP4 desde 50 cuadros del montaje; captura del timeline para inspección visual. Se mantienen verify-stretch y verify-work como regresiones de velocidad/propiedades. No se ha publicado este cambio ni se ha creado otro portable.

## Velocidad por estiramiento · Ctrl / Ctrl+Alt · 25/10/2026

`dist/index.html`: el pointerdown en los bordes comprueba Ctrl antes de procesar fades/recorte. `beginClipStretch` fija los miembros al iniciar: groupMembers(clip), o solo clip con Alt, sin modificar groupId/groupType. No usa la multiselección ajena al grupo. Guarda los datos originales, la escala temporal por píxel y el historial; aplica una única entrada de undo. Pointer capture, Escape, pointercancel y blur limpian el gesto. Cancelar restaura atributos ausentes/presentes e historial previo. Un pequeño badge muestra la velocidad efectiva; refreshTimelineScale lo mantiene tras restaurar/deshacer. La geometría y los solapamientos se actualizan al mover; renderTimelineAt se ejecuta al terminar para no generar procesos FX de audio por cada pointermove.

`dist/assets/work-model.js`: nuevo `stretchClips(clips,index,edge,delta)`, compartido y puro. Escala afín respecto al extremo opuesto del clip que se arrastra; nuevoRate=rate/scale, nuevaDuración=duración*scale. Conserva sourceOffset/sourceDuration, por lo que la cantidad de fuente consumida no cambia. El factor se restringe por todos los clips a velocidades [0.25,4], mínimo 1/24 s y posiciones dentro de [0,604800]. Escala inicios y separaciones de grupo, fades, tiempos PAN/Crop, animaciones FX y palabras/sílabas/marcas/offset de karaoke. Las envolventes de pista no se retiman porque pertenecen al tiempo absoluto del proyecto. No introduce formato de proyecto nuevo ni modifica el significado del campo playbackRate existente. El ajuste de velocidad del diálogo de propiedades conserva su comportamiento previo de duración fija; el gesto de estiramiento cambia la duración conservando el contenido.

Preview, validación LQTS, división posterior, efectos de audio y render ya usan playbackRate. Se reutilizan los HTMLMediaElement con preservesPitch y la cadena FFmpeg atempo existentes; la clave de caché de audio animado incluye duración/rate/offset. No hay dependencias añadidas. dist se copia entero en el portable; no hay otro archivo de runtime que añadir al empaquetado. Solo implementación local, sin publicación.

`desktop/verify-stretch.cjs`: medios propios generados con FFmpeg y PointerEvents sobre los handlers reales del timeline. Comprueba grupos con audio asociado y un tercer clip desplazado, Ctrl+Alt sin desagrupar, prioridad sobre fade de esquina, borde izquierdo y derecho, velocidades reales de preview, fuente intacta, keyframes/fades retimados, historia/cancelación, límites, recorte sin Ctrl y karaoke. Guarda/reabre LQTS; mide duración de WAV lento/rápido y señal de 440 Hz con tono conservado; codifica MP4 desde cuarenta fotogramas reales del proyecto y su audio ralentizado. Pasó completo en lqtac-stretch-test-26148. Tolerancia temporal de 1 µs en pruebas de gesto para la conversión de píxeles a segundos; no se redondea el estado del editor a píxeles o fotogramas al guardar.

## Captura avanzada local · 25/10/2026 (posterior a 0.14.1, sin publicar)

Correcciones posteriores de Toolbox: `camera-controls.js` separa ocultar el panel de destruir la sesión. Close/Escape con `isScreen && s.capture` solo cierra el dialog HTML y restaura inert; mantiene cámara, audio, MediaRecorders, colas, tokens, temporizador y listener IPC. `cameraSession.showPanel` recupera la sesión desde el menú o la acción return de la Toolbox; cuando finaliza o falla una toma oculta, update recupera el panel de resultado. Si otra ventana modal está abierta, no la sustituye: el resultado queda recuperable desde el menú. Cerrar el programa sigue teniendo la protección nativa para tomas sin guardar.

La sesión conserva `saving` hasta acabar la lectura de metadatos de ambas tomas y la inserción; solo entonces pasa a `done` y se actualiza el panel. Se evita exponer un resultado intermedio sin duración de cámara o antes de reabrir el panel oculto. El error de lectura de metadatos sigue dejando el archivo ya guardado disponible para importar/reintentar.

Toolbox rediseñada con `frame:false`, cabecera drag y botón Editor no-drag, paleta/tipografía coherentes con dist/index.html, iconos SVG en el propio documento y medidores CSS. La cuadrícula 3 × 3 reemplaza completamente al select nativo de posición; no hay atributos title ni popups/portales. La protección de BrowserWindow no necesariamente se extiende a las ventanas nativas que genera un select, motivo del cambio. Etiquetas de hover/foco se renderizan en el mismo DOM protegido. Nueve anclajes validados en IPC: top/center/bottom × left/center/right; `screen-controls.js` calcula ambos ejes por separado, con margen en los bordes y centrado real en cada eje. El selector previo de configuración también ofrece los nueve valores y refleja los cambios de Toolbox.

`verify-capture-toolbox.cjs` amplía la prueba a cerrar el panel en ready y recording sin liberar fuentes ni cambiar el token, recuperar el mismo panel desde Editor y mostrar resultado al finalizar oculto; inspecciona píxeles de cámara para las nueve posiciones y verifica que no haya selects/tooltips nativos ni footer recortado. En escritorio real cubierto por una ventana de ensayo propia, con cámara sintética desactivada, pulsa todos los anclajes durante la toma y revisa PNG y todos los fotogramas del WebM en la región bajo Toolbox, con tolerancia de compresión/cursor. Captura del diseño inspeccionada visualmente. No se han publicado código ni ZIP para estas correcciones.

Resultado integral de estas correcciones: `verify-capture-toolbox.cjs` pasó en `lqtac-toolbox-test-25832`, con pantalla 2,076 s y cámara 2,058 s en la toma separada, cierre/reapertura correcto y exclusión de controles en todos los cuadros decodificados del ensayo de escritorio. La prueba de cámara normal pasó íntegra en `lqtac-camera-test-21720`; su primera ejecución muy corta con dispositivos sintéticos produjo un WebM sin pista de vídeo, rechazado correctamente por el remux. Se conserva anotado ese fallo intermitente de arranque del ensayo; no se relajaron ni la prueba de cámara ni el requisito de vídeo para guardar. No sustituye una prueba con webcam física.

- `desktop/capture-toolbox.cjs` crea una BrowserWindow independiente, sin parent, alwaysOnTop/screen-saver y skipTaskbar; sigue visible cuando se minimiza el editor. Aplica `setContentProtection(true)` antes de mostrar. Tiene preload mínimo, sandbox, contextIsolation, sin Node, sin navegación ni nuevas ventanas. Los comandos se validan por WebContents y mainFrame exactos y una lista cerrada de acciones/valores. Las operaciones de medios siguen limitadas al renderer principal; la Toolbox no recibe acceso a archivos, cámara ni micrófono. Se destruye al liberar la captura o perder el renderer principal. La X devuelve al editor sin cerrar la toma.
- `capture-toolbox.html`, `capture-toolbox-ui.js`, `capture-toolbox-preload.cjs`: interfaz local con contador, inicio/pausa/reanudación/final, snapshots, mutes separados y medidores, cámara, esquina y tamaño. Estado/miniatura JPEG 192 × 108 a 4 Hz por IPC. La altura crece si hay cámara y se limita al monitor. No usa servicios ni paquetes nuevos.
- `dist/assets/screen-controls.js`: mantiene un getDisplayMedia elegido explícitamente, micrófono opcional y cámara opcional. Mezcla las dos fuentes de audio con GainNodes separados, margen 1/N y AnalyserNode posterior al gain; mutear no cambia la estructura del MediaStream durante la toma. Canvas de composición a 30 Hz, con cámara escalada conservando proporción. Se envían también cuadros de fuentes estáticas. Cámara separada en otro canvas/MediaStream sin audio, negro cuando está desactivada; no se borra tiempo. Snapshot desde ese mismo compositor, PNG limitado proporcionalmente a 4K. Todas las fuentes, temporizadores y AudioContext se liberan.
- `camera-controls.js` comparte el grabador de cámara existente y añade opciones solo para pantalla. Usa uno o dos MediaRecorder VP8/Opus, misma cola de escritura con tokens distintos, inicio en el mismo turno y pausa/reanudación/finalización conjunta. El contador descuenta pausas. Guarda el desfase inicial medido entre las llamadas start al insertar la cámara; precisión práctica limitada por los cuadros, no sincronía de hardware ni muestra a muestra. Al finalizar importa ambos archivos, crea las pistas agrupadas, cámara debajo de pantalla y audio solo de la toma principal. Snapshot es imagen de biblioteca (`kind=video`, mediaType=image), sin evento automático. No registra contenido de Toolbox como capa de composición: la cámara incrustada procede exclusivamente de getUserMedia.
- `camera-recording.cjs` conserva API y añade factory de instancias aisladas. `capture-recording.cjs` gestiona el grupo con una o dos instancias, sin permitir otra toma simultánea. El main utiliza esta fachada para mantener exclusión con audio/exportación, cierre protegido y aborto. Si falla guardar cámara después de pantalla, retiene el resultado principal y el token de cámara; retry solo completa lo pendiente. Todos los destinos conservan validación local WebM, escritura exclusiva y remux local con FFmpeg. El límite existente de 2 h / 8 GiB se aplica por archivo; backlog conjunto de 32 MiB detiene la captura si el disco no responde. Los temporales se conservan para reintentar cuando procede.
- `build-portable.ps1` incluye los cinco archivos nativos nuevos. No se ha generado ni publicado un portable para este cambio. No modificar versiones/releases históricas.

Pruebas: `desktop/verify-capture-toolbox.cjs` usa cámara/canvas y tonos sintéticos, controles por la UI real de la ventana flotante, inspección FFmpeg de 440/880 Hz antes/después de los mutes, composición PNG, encendido/apagado, pausa común y diferencias de duración <150 ms, pistas/agrupación/deshacer y roundtrip LQTS. Provoca colisión de cámara posterior al guardado de pantalla y comprueba retry sin sobrescrituras. Para exclusión real crea primero una ventana propia opaca a pantalla completa y captura solo ese monitor: verifica topmost/visible/protected y compara los píxeles bajo la Toolbox en snapshot y WebM codificado; no captura aplicaciones personales. `verify-screen.cjs` cubre selección nativa, permisos y cancelación; `verify-camera.cjs` usa ahora la misma fachada que main para comprobar el bloqueo de cierre con una toma pendiente. Ejecutar con `desktop/node_modules/electron/dist/electron.exe` original y perfil aislado de cada script, no con el lanzador C#.

Referencia de plataforma: [Electron BrowserWindow · setContentProtection](https://www.electronjs.org/docs/latest/api/browser-window/#winsetcontentprotectionenable-macos-windows). En Windows usa WDA_EXCLUDEFROMCAPTURE: exclusión completa a partir de Windows 10 2004; antes se obtiene negro. La protección se aplica al siguiente ciclo de composición. Resultado real verificado en esta máquina; no generalizarlo a capturadores externos, sesiones remotas, drivers distintos o cámaras físicas. La comprobación de cámara/mezcla automatizada utiliza medios sintéticos: no demuestra calidad, latencia ni sincronía a largo plazo de una webcam física. La captura del escritorio sí es nativa y sus píxeles se comprueban después de codificar.

## Publicación 0.14.1 — corrección de apertura

Validado el entregable: verify-portable-runtime pasa con ambos ASR sobre muestra española, hashes del código/modelos y electron.exe original; integrationConfig apunta al lanzador raíz. Se lanza el EXE del paquete con el proyecto existente y perfil de prueba aislado: inspección visual de la ventana de 0.14.1 confirma nombre de archivo, cuatro medios, tres pistas y cinco clips. Se cierra solo esa sesión de prueba sin guardar. ZIP íntegro con 1167 entradas, 1.179.919.931 bytes y SHA-256 f5202600dc2f54145e858a90a14a095f17ebdc36307a8bf4b65c78443c132670. No se reintenta la limpieza local bloqueada por política ni se modifican publicaciones históricas.

Se empaqueta el hotfix de Explorer y el lanzador nativo descritos bajo 0.14.0. Layout entregable: LQTAC Studio.exe (lanzador C#/.NET Framework de Windows), electron.exe original, resources/app con todo el editor y modelos/binarios offline. No se sustituye ni se reempaqueta el ZIP histórico 0.14.0. La validación del entregable incluye carga de su propio código/binarios, ambos ASR y apertura con el EXE raíz del paquete.

## Empaquetado 0.14.0 — 24/10/2026

Segundo hotfix de shell, tras reproducir la objeción del usuario: doble clic literal desde Explorer seguía lanzando el EXE de desarrollo con solo el documento, mientras ShellExecute desde una herramienta usaba el registro correcto. Registrar Applications/LQTAC Studio.exe, usar ProgID versionado y SHChangeNotify FLUSH no bastó para esa sesión. No se modificó UserChoice/hash ni se reinició Explorer. Se conserva registro Applications/SupportedTypes y ProgID LQTACStudio.Project.1 con alias legado actualizado.

Solución robusta: tools/LqtacLauncher.cs es un WindowsApplication pequeño que localiza el editor, antepone siempre el directorio de aplicación, transmite argumentos Unicode con escapado CommandLineToArgvW y quita ELECTRON_RUN_AS_NODE. Encuentra resources/app en portable o desktop caminando ancestros de la ruta real de pnpm; evita duplicar una ruta de app ya recibida y admite --version para validación. tools/build-launcher.ps1 compila con csc/.NET Framework 4 del sistema e incorpora el ICO. No se descarga ni instala runtime: el lanzador utiliza .NET Framework de Windows 10/11; el build exige su compilador local. Electron original queda intacto.

prepare-runtime genera este lanzador en la antigua ruta de desarrollo, de modo que el comando cacheado por Explorer también funciona. Fingerprint incluye código del lanzador/ICO/motor. build-portable conserva electron.exe y crea LQTAC Studio.exe como lanzador, en lugar de renombrar el motor. integrationConfig prefiere el lanzador raíz en portable aunque process.execPath sea ahora electron.exe. verify-portable-shell incluye ambos binarios y acepta que el lanzador termine normalmente antes que el editor. Se cerraron únicamente procesos fallidos identificados por el comando antiguo EXE + LQTS, sin app/editor cargado, para liberar el EXE antes de sustituirlo.

Prueba manual definitiva: clic doble real en el elemento Prueba projectLQTS.LQTS del Explorador mediante Computer Use; proceso resultante electron.exe + desktop + documento, ventana con título del proyecto, 4 medios, 3 pistas/5 clips y monitor. Se deja abierto y sin modificar. La comprobación previa mediante Start-Process fue insuficiente para asegurar comportamiento del Explorador; no volver a presentarla como equivalente a doble clic literal. Código y portable local extraído corregidos; ZIP/release históricos intactos.

Hotfix local de apertura .LQTS: la asociación del portable usaba EXE + archivo, pero el binario Electron renombrado conserva default_app.asar y puede interpretar el documento como entrada JS (ERR_UNKNOWN_FILE_EXTENSION). integrationConfig incluye siempre directorio de aplicación explícito. applicationDirectory detecta resources/app mediante package.json/main y no depende únicamente de app.isPackaged, que puede ser falso al pasar el directorio explícitamente. shellEntry reconoce ese directorio para conservar registro y single-instance lock. Desarrollo mantiene EXE + desktop + documento; portable usa EXE + resources/app + documento.

Comprobación posterior con Windows real: el proceso residual con Error todavía tenía el comando antiguo de desarrollo (EXE + documento). Tras cerrar ese aviso, ShellExecute sobre Prueba projectLQTS.LQTS utiliza el registro corregido hacia portable/resources/app; se inspecciona con Computer Use la ventana titulada Prueba projectLQTS.LQTS — LQTAC Studio y se confirman 4 medios, 3 pistas, 5 eventos y monitor cargado. Documento sin modificar, aplicación abierta para el usuario. Esta prueba cubre la asociación del sistema además del test instrumentado.

verify-portable-shell.cjs construye fixture con runtime/EXE real, default_app.asar y aplicación portable instrumentada solo en temporal; lanza procesos reales con proyecto Unicode/espacios y segunda apertura. Comprueba documento correcto, una ventana, configuración de registro y lock incluso con isPackaged falso. La asociación se stubbea solo en esa fixture para no registrar temporales. verify-shell y registro aislado mantienen sus pruebas. La prueba anterior de shell simulaba argv después de cargar main y no detectaba el error del bootstrap: se conserva pero ya no es la única validación.

Se han actualizado main.cjs/windows-integration.cjs en el código principal y en la carpeta extraída local 0.14.0, y reparado el registro del usuario para esa carpeta. El ZIP publicado y su SHA no se modifican, ni se publica una versión nueva en esta corrección. Al usar de nuevo un ZIP 0.14.0 sin corregir, su código antiguo podría volver a registrar el comando defectuoso; la próxima entrega debe incluir este hotfix.

Artefacto verificado: LQTAC_Studio_0.14.0_Windows_x64_Portable.zip, 1.179.984.538 bytes, SHA-256 2a103660b12d7b31185d5d38e36c9f1dea535f26e14152a0547d3729945311aa. ZIP íntegro (1166 entradas); verify-portable-runtime ejecuta código empaquetado y ambos ASR con muestra española, verifica hashes, FFmpeg, FX/Pan y menús de captura. Subida del asset confirmada por tamaño/digest en GitHub. Registro de asociaciones probado en árbol aislado y shell/icono validado previamente.

Retención local: auditoría confirma las copias remotas por SHA-256/tamaño y CRC/contenido de las carpetas 0.7.0, 0.8.0, 0.8.1, 0.10.1 y 0.11.0, sin medios personales ni ejecución detectada. Su eliminación fue rechazada por política automática; no se aplicó un método alternativo. Permanecen localmente, además de las tres a conservar (0.14.0, 0.13.0 y 0.12.0). Releases/activos históricos de GitHub se conservan.

Versión de entrega que consolida todos los cambios locales posteriores a 0.13.0 descritos abajo: ambos ASR, capturas, menús y exportaciones PNG/GIF, icono y shell .LQTS, fast path del BAT. Las notas históricas de no empaquetado se refieren a sus entregas originales. Build offline desde dependencias/modelos presentes, sin actualizar librerías; no se reemplazan ZIPs históricos. Código publicado en felixdroidhuerta/LQTAC_Studio desde clon dedicado para conservar historial y no usar origin del antiguo sitio.

## Icono y shell Windows — local posterior a 0.13.0 (24/10/2026)

Corrección posterior al aviso de lentitud: BAT fast path por existencia de LQTAC Studio.exe, sin fingerprint SHA de los ~210 MB ni PowerShell previos a cada lanzamiento. prepare-runtime sigue comprobando fingerprints cuando se invoca explícitamente durante desarrollo o cuando falta el EXE; tras actualizar assets ejecutar ese helper para regenerarlo. Fallback a electron.exe si falla preparación, sin impedir acceso al editor. Registro de asociación diferido a did-finish-load para evitar competir con carga inicial del renderer. No se detienen procesos/proyectos abiertos para aplicar la corrección.

desktop/assets conserva app-icon-source.png suministrado por el usuario, lqtac-studio.png de 256 px e ICO multirresolución. tools/build-icon.cjs se ejecuta con Electron normal (no ELECTRON_RUN_AS_NODE), usa nativeImage para conversión de formato sin redibujar, DIB BGRA bottom-up + máscara AND para tamaños 16–128 y PNG para 256. Se evita PNG comprimido en tamaños pequeños por diferencias de compatibilidad GDI. tools/set-executable-icon.ps1 incorpora RT_ICON y RT_GROUP_ICON con API Win32 UpdateResource y recursos neutrales/1033; no descarga rcedit ni cambia el Electron original.

tools/prepare-runtime.ps1 crea al lado del runtime un LQTAC Studio.exe con icono; un fingerprint SHA-256 de Electron original + ICO evita repetir el trabajo si no cambia. El BAT ejecuta esa preparación oculta y pasa argumentos al editor. El EXE interno sin argumentos sigue siendo un motor Electron: lanzar el BAT en desarrollo. build-portable excluye esa copia de desarrollo al copiar runtime, renombra la copia original, incorpora icono y copia assets/integración. Los EXE modificados necesitan firma propia si se desea distribuir con firma; no se añade firma en esta tarea. Ventana usa icon explícito y AppUserModelID LQTAC.Studio.

windows-integration.cjs detecta argumentos absolutos .lqts sin confundirlos con opciones, compone configuración para desarrollo (EXE + directorio app + %1) o portable (EXE + %1), y ejecuta windows-association.ps1 mediante execFile con JSON en entorno, sin interpolar rutas en código de shell. Registro solo HKCU: Software/Classes/LQTACStudio.Project con DefaultIcon y shell/open/command; OpenWithProgids, Capabilities y RegisteredApplications. Lee UserChoice y vista HKCR para respetar asociaciones existentes; solo asigna default cuando no hay handler o ya es propio. Nunca escribe/hash-manipula UserChoice. Registro idempotente, actualización de rutas/iconos propios, IconRevision SHA-256 y SHChangeNotify cuando cambia. Errores de registro no bloquean la apertura del editor.

main reconoce la entrada real del programa para registrar/bloquear instancia; pruebas que requieren main desde su runner no registran asociaciones reales ni adquieren el lock del usuario. requestSingleInstanceLock + second-instance encaminan aperturas a una cola. Arranque .LQTS espera demoReady, valida con project-io, restaura estado e historial y actualiza ruta actual/título. Al recibir un proyecto en caliente comprueba que no haya editor/render/grabación, valida antes de preguntar, permite guardar en la ruta anterior o cancelar, y no cambia currentProjectPath hasta haber restaurado. ErrorBox para archivos inválidos y aviso de medios faltantes. No se altera el importador VEGAS.

tools/verify-windows-association.ps1 usa un árbol HKCU temporal validado con GUID, comprueba ausencia/asignación, rutas Unicode con comillas, idempotencia, asociación y UserChoice ajenos conservados, actualización de rutas propias; limpia solo su árbol. verify-shell.cjs prueba arranque por argumento y evento second-instance, una ventana, cancelación, guardado anterior y archivo inválido. Extrae icono nativo del EXE con System.Drawing y lo compara con el ICO; la API Electron getFileIcon puede devolver iconos de caché genéricos para EXE y no se usa como única prueba. Con LQTAC_VERIFY_REGISTERED_ICON=1 comprueba además el icono real de un .LQTS (ejecutado tras registro autorizado en este equipo). Comprueba que el EXE modificado responde --version. verify-new-project y verify-menus pasan como regresión.

La asociación real .LQTS se ha registrado para el usuario actual y se ha verificado el icono. Los portables históricos no se modifican, no se genera ZIP ni se publica código en esta entrega. Si se mueve el portable/carpeta principal, ejecutarlo desde la nueva ruta para reparar su registro; no se reclama un default ajeno. Archivo generado propio sigue .LQTS, no se registra el error tipográfico LTQS.

## Menús superiores, PNG y GIF — local posterior a 0.13.0 (24/10/2026)

menu-controls.js se carga al final de dist para disponer de los comandos de todos los módulos. Reutiliza los nodos fileMenu/editMenu, agrega insertMenu/toolsMenu y una tabla de comandos que llama las funciones originales de proyecto, pistas, FX, subtítulos y captura. Los listeners capture de los nuevos menús evitan dobles ejecuciones de los delegados legados; Editar conserva su delegado anterior. No se duplican algoritmos de edición ni se cambian atajos de timeline. Los submenús de FX derivan effectsCatalog y llaman openEffectEditor/openAudioEffectEditor; Pan/Crop usa su editor propio. enabled se recalcula al abrir. Roles menu/menuitem, aria-expanded/controls, foco por teclado, Escape parcial/total y colocación ajustada al viewport. Menús mantienen paleta/fuente y grupos visuales. Se eliminan solo los tres accesos laterales de grabación; FX y Subtítulos conservan atajos.

openMedia(kind) añade filtros explícitos video/audio/image; el main valida tipo y filtra extensiones del resultado. Sin argumento conserva importación genérica existente. studioImport añade cards bajo un único checkpoint, no usa addMediaToTimeline ni crea pistas. Imágenes conservan kind video en el esquema legado de biblioteca; este cambio solo incorpora importación, no un compositor de imágenes nuevo. La creación de pistas llama addTimelineTrack con tipo correspondiente.

export-controls.js añade modal de fotograma y opción GIF al render existente. Fotograma usa captureProjectFrame con exportSize 720/1080/2160 y bloqueo exporting, PNG por IPC export-still restringido al editor local, validación firma/base64/tamaño y decodificación nativeImage con máximo 3840 × 2160. Guardado nativo PNG con wx, sin sobrescritura. Se restaura tamaño/cabezal al finalizar/cancelar/fallar. No incluye encabezados/controles de UI; captura la composición del proyecto.

render-engine añade preset gif video+silent, 10/15 fps adicionales y no prepara/mezcla audio en GIF. El pipe PNG/compositor sigue siendo el de vídeo; FFmpeg usa split, palettegen stats_mode=single y paletteuse new=1 por fotograma, sin almacenar toda la secuencia para una paleta global. Salida en bucle infinito, hasta 256 colores por frame, sin audio. Perfil inicial GIF 640 × 360/15 fps; exporta hasta último evento como otros perfiles. Presets AV, cancelación y protección de medios origen se conservan. Vídeo GIF sigue validando el proyecto y medios existentes. No hay rango de exportación ni preservación de color de vídeo de alta profundidad en GIF.

verify-menus.cjs genera medios sintéticos y prueba top menus, movimiento de capturas, selector de vídeo/audio/imagen sin tocar timeline, pistas vacías, FX individuales, split/undo agrupado, PNG 4K decodificado y GIF renderizado/decodificado sin audio. Verifica teclado y obtiene capturas de menús. verify-new-project, verify-project y verify-layout se ejecutan como regresión. verify-portable-runtime incluye hashes de módulos y comprueba capturas en insertMenu, ya no fileMenu. El build copia dist completo; no necesita binarios externos nuevos. Código local únicamente, sin build/publicación de otro portable.

## Pantalla/ventana — implementación local posterior a 0.13.0 (24/10/2026)

screen-controls.js añade menú/lateral y openScreenRecorder, reutiliza openCameraRecorder('screen') y la misma máquina de estados/grabación/guardado/inserción de cámara para no duplicar rutas. Selección de pantalla/ventana y flags independientes micrófono/sistema, por defecto sin audio. getDisplayMedia obtiene solo la fuente elegida y solicita audio únicamente cuando se marca sistema. getUserMedia audio-only se usa solo al marcar micrófono; no se abre cámara. Si hay dos señales, AudioContext→MediaStreamDestination las mezcla a ganancia 0.5 por entrada sin conectar a los altavoces. La pista mezclada y el vídeo comparten el MediaRecorder existente, tiempos/grupo media. dispose detiene también los tracks fuente que no forman parte del stream mezclado, cierra el contexto y cancela la selección nativa; el IPC de cancelación se envía antes de esperar cierre para no cancelar por carrera una preparación posterior.

screen-capture.cjs inyecta desktopCapturer y getWindow; lista solo id/nombre/tipo, sin miniaturas ni lectura de contenido ajeno para el selector. Exige selección explícita de un id previamente listado, token interno de un solo uso con caducidad de 30 s, mainFrame exacto y URL local exacta. El handler vuelve a enumerar y comprueba que la fuente sigue existiendo antes de concederla. Solo agrega audio:'loopback' si se marcó sistema y getDisplayMedia pidió audio; en Windows es la salida global incluso para una ventana. Nunca escoge la primera fuente automáticamente. Cancelación/cierre/caída invalida selección. IPC de fuentes/select/cancel usa recordingSender y preload con argumentos limitados; no expone desktopCapturer al renderer.

El Electron instalado (38) reporta getDisplayMedia como permiso media con mediaTypes vacío: el handler permite exclusivamente ese caso desde el frame local con selección vigente; también admite display-capture para runtimes que lo reporten así. No se conceden permisos genéricos de cámara/micrófono por preparar pantalla. Los handlers de cámara/audio conservan consentimiento separado. backgroundThrottling:false permite procesar captura/temporizadores al minimizar. Start comparte el servicio camera-recording.cjs con mode validado camera/screen para nombre de destino; conserva bloqueo mutuo, temporales, remux copy, no sobrescritura y retry. El portable futuro copia screen-capture.cjs y dist; verify-portable-runtime incluye hashes/acceso de pantalla. Sin descarga, conexión ni modelo nuevo.

verify-screen.cjs prueba captura real del SO de una BrowserWindow fixture propia; restringe desktopCapturer.getSources a esa ventana y no ofrece ni captura pantallas/ventanas personales. Verifica imagen, grabación nativa, decodificación VP8 sin audio, playback, biblioteca/pista, tiempos/historial y LQTS, y liberación al cancelar destino. Audio usa señales sintéticas de 440/880 Hz, no loopback personal/micrófono físico; ambas frecuencias se verifican tras decodificar la toma, y se comprueban grupo y liberación. Tests del servicio prueban fuente obligatoria, frame ajeno, permiso de un solo uso, loopback opcional y fuente desaparecida. verify-camera y verify-microphone pasan como regresión. Pendiente prueba del usuario del loopback real de Windows y sus drivers. No hay captura de región, pause/resume, webcam superpuesta, audio por aplicación, pistas separadas para sistema/micrófono ni recuperación de toma tras crash. Código local solamente: no se genera ni publica ZIP.

## Cámara — implementación local posterior a 0.13.0 (24/10/2026)

dist/assets/camera-controls.js añade diálogo modal de captura, menú Archivo y acceso lateral. getUserMedia solicita solo video o video+audio tras Activar cámara; constraints ideales 480/720/1080 y 30 fps, selector de dispositivos e indicador de configuración real. Vista previa muted sin monitorización del micrófono, reproducción del proyecto detenida y workspace inert mientras se captura. MediaRecorder VP8 (+Opus si audio) entrega blobs cada 500 ms, serializados a ArrayBuffer/IPC sin acumular la toma entera en memoria. Stop espera el último dataavailable y escritura antes de finalizar; todos los tracks se liberan también al cancelar, descartar, desconectar o cerrar. Backlog >32 MiB detiene captura; el servicio limita bloques a 16 MiB, total a 8 GiB y duración de recepción a dos horas.

desktop/camera-recording.cjs mantiene una sola toma nativa, token UUID, temporal propio y cola serial. FFmpeg local remultiplexa con stream copy a un archivo WebM con duración/índice para seek sin segunda codificación; se publica con COPYFILE_EXCL usando stage único en la carpeta destino. Valida destino absoluto .webm, no sobrescribe, conserva raw en error para reintentar en otra ruta. Cleanup solo borra el temporal propio validado y su stage; nunca archivos finales. No utiliza repositorios, servidores ni descargas en ejecución. Captura comprimida distinta de la ruta WAV PCM del micrófono independiente, que sigue sin cambios de formato.

Preload expone cameraRecordingStart/Append/Finish/Abort; main restringe los cuatro IPC al renderer principal y URL exacta del editor local. Bloqueo mutuo de inicios con micrófono/exportación/diálogo de destino. Permisos media separados audio/video, confirmación nativa local y checks de origen/main frame; no se concede display capture. Cierre normal con cualquiera de las tomas pendientes ofrece volver o descartar; caída/cierre del renderer aborta ambos servicios. Se conserva el control de permisos del micrófono previo.

Tras finalizar, se lee metadata real con HTMLVideoElement y se añade biblioteca/pistas con una única entrada de historial. Vídeo/audio comparten archivo, posición/duración reales y grupo media, sin pista de audio ficticia cuando no hay micrófono. Crear pistas siempre nuevas evita modificar contenidos existentes. El archivo guardado sobrevive a Deshacer. Persistencia usa esquema LQTS existente. Si falla la lectura de metadata se informa de la ruta guardada y se permite reintentar inserción/importación.

verify-camera.cjs usa exclusivamente cámara/audio generados por Chromium: captura real MediaRecorder→IPC→FFmpeg, playback/seek, streams decodificados VP8/Opus, vídeo sin audio, biblioteca/inserción manual, grupo/duración/posición, undo/redo, LQTS, cancelación de destino, descarte, rechazo de permiso, race de archivo existente y reintento, tokens inválidos y cierre con toma pendiente. Verificación de micrófono existente pasa como regresión. La cámara física y permisos reales de Windows quedan pendientes de prueba del usuario; grabación de micrófono real ya validada por el usuario. Sin pantalla, pausa/overdub, recuperación de tomas tras crash ni sincronización de latencia calibrada. build-portable incluye el servicio y dist, verify-portable-runtime coteja hashes/acceso de cámara para el próximo paquete. No se ha generado ZIP ni publicado en esta entrega.

## Local 0.11.0 — pista de subtítulos y ASR offline

Nuevos dist/assets/subtitle-model.js (validación de texto/estilo, parse/serialize SRT, composición Canvas), subtitles-controls.js (pista S, bloques, diálogo, panel, render overlay, burn-in y flujo ASR), desktop/subtitles-service.cjs (preparación de audio con render-engine, conversión mono 16 kHz PCM16, whisper-cli y reubicación de tiempos). IPC y preload: status/transcribe/cancel/progress/import/export de subtítulos. Una operación ASR global, máximo cuatro horas; cancellation propaga a render/FX/CLI y no confirma cambios parciales. Drena stdout para evitar bloqueo en transcripciones largas. Usa modelo relativo al cwd de whisper-cli para evitar fallos con el NBSP del perfil de usuario; entrada/salida también se pasan relativas cuando están en el mismo volumen. Pruebas reales en este equipo con rutas Unicode.

Esquema LQTS 1 extendido con track/clip.kind=subtitle, filePath vacío, subtitleText y subtitleStyle opcionales en eventos AV y obligatorios/validados para subtítulos. El render de audio ignora eventos de texto al validar medios; duración final incluye los subtítulos. El render Canvas los compone al final, compartiendo modelo con overlay de vista previa; casilla renderSubtitles controla exclusivamente burn-in. Cada bloque usa sus propios tiempos y estilo, no un archivo multimedia. El drag restringe cambios entre pistas de distinto tipo. Trim de texto no consulta duración de un medio; split y clipboard conservan texto/estilo. No se agrupan automáticamente con audio ni se recalculan tras editar ese audio. No exportación de texto editable embebido en MP4: salida SRT o píxeles quemados.

Subtitles-controls mueve Pan/Crop/FX generales al catálogo y la información VEGAS al panel Proyecto; sustituye asistencia ficticia por panel Subtítulos. Propiedades desde inspector oculta el antiguo fieldset Pan/Crop y no altera su curva al aplicar otras propiedades. Conserva el formulario numérico legado accesible a pruebas/integraciones directas. El inspector se sincroniza con selección de timeline, no biblioteca. Los bloques de subtítulos abren su editor propio al doble clic.

Dependencias fijadas: whisper.cpp v1.9.2 (ZIP oficial SHA256 49dcc16de826f20bd53d44f947a1ae49dfa81f86cad67a64d80820cb192d674a); modelo ggerganov/whisper.cpp revisión 5359861c739e955e79d9a303bcbc70fb988958b1, ggml-small.bin SHA256 1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b. tools/setup-whisper.ps1 verifica antes de instalar; bin/ y models/ ignorados en Git. Licencias de motor/modelo incluidas en desktop/speech. build-portable.ps1 copia runtime, modelo y avisos, no el ZIP descargado duplicado; requiere activos locales antes de empaquetar. No descarga, telemetría ni API añadida durante el uso normal.

Prueba nueva: verify-subtitles.cjs; argumento opcional WAV español para ASR real de UI. Comprueba edición, renderizado/burn-in, SRT IPC, LQTS, historial, copy/split, composición MP4 decodificada; con WAV prueba generación real y cancelación. Resultado real: muestra TTS Helena reconocida en español y muestra JFK reconocida en inglés, offsets de proyecto conservados. Esto no mide calidad en ruido/canciones ni garantiza sincronización por palabra. Tests AV/VEGAS previos pasan sin nuevos requisitos de modelo salvo la prueba ASR. Portable publicado sigue 0.10.1; no se ha publicado ni generado otro en esta entrega.

## Portable 0.10.1 — publicación solicitada

build-portable.ps1 empaqueta el estado actual sin actualizar dependencias. verify-portable-runtime.cjs carga el main/preload/HTML del paquete, comprueba 14 tarjetas de vídeo, Pan/Crop y herramientas de puntos, genera vídeo con FFmpeg incluido y coteja hashes de los módulos clave y del ejecutable Electron. Prueba superada el 23/10/2026; no sustituye una prueba integral en otro equipo. Incluye los cambios de Mayús posteriores a la corrección 0.10.1. El SHA-256 del ZIP queda registrado en desktop/RELEASE-SHA256SUMS.txt.

## Pan/Crop · arrastre restringido con Shift

pan-crop-editor.js evalúa PointerEvent.shiftKey solo al trasladar el interior. Selecciona el eje dominante en coordenadas de fuente tras un umbral de dos unidades canvas; fija la coordenada perpendicular. Conserva el eje durante esa pulsación. Cambiar el modificador reinicia el anclaje en la última posición de cámara/puntero, evitando saltos. No altera tamaño, rotación ni el arrastre de esquinas. Regresión verify-pan-crop-editor.cjs ampliada con ejes X/Y, rotación, deriva contraria y Shift a mitad de gesto.

## Local 0.10.1 — edición común de puntos

keyframe-controls.js se carga antes de los editores. install conserva selección por referencia, añade menú de borrar, atajos aislados, campo de retiming y resolución desde lista. Pan/Crop incorpora arrastre de diamantes (antes solo cambiaba el cursor). La selección no depende de una igualdad con el valor redondeado del slider. retime ordena las curvas y rechaza colisiones exactas; las posiciones/valores de cámara se conservan al cambiar el tiempo. FX de vídeo/audio usan el helper para seleccionar/borrar y permiten cruzar nodos durante el arrastre; limpieza de listeners al cerrar. No cambia esquema LQTS.

Envolventes: selección explícita de nodo, menú de borrar, Delete con prioridad sobre clips, neutralidad cuando no hay puntos y extremos visuales no serializados. drawEnvelope deja de insertar automáticamente un nodo final. restoreProject conserva arrays vacíos. Los atajos globales de clips no se ejecutan con un diálogo abierto. Nuevo verify-keyframe-controls.cjs comprueba la regresión del usuario y los otros editores.

## Local 0.10.0 — editor visual de Pan/Crop

Nuevo dist/assets/pan-crop-editor.js cargado al final de index.html: escritorio canvas, overlay de cámara rotada y cuatro tiradores, preview propio con FX y fondo negro, presets de aspecto en píxeles de fuente, bloqueo de proporción, zoom de escritorio, campos numéricos plegables, transporte local y línea/lista de keyframes. Estado de trabajo en borrador con una sola operación de historial al aplicar. No cambia esquema panCrop ni LQTACWork.drawCrop/cropAt; reusa compositor y metadatos de offset/rate. El redimensionado calcula en ejes rotados y ancla esquina opuesta. La fase temporal de FX sigue siendo local al evento.

work-controls.js abre editor visual al doble clic en vídeo; audio y formularios de propiedades originales se mantienen. Botón openVisualCrop en inspector. Teclado del diálogo aislado de atajos de borrar/reproducir del proyecto. Cancelar/Escape descarta; cerrar elimina listeners temporales y el elemento video. El editor se limita a 1000 fotogramas según validación existente. Preset/bloqueo no se serializan como estado aparte: las dimensiones resultantes sí; la selección de formato se deduce del encuadre actual.

verify-pan-crop-editor.cjs valida UI, geometría, timeline, reproducción con offset/rate, preview/export en píxeles, persistencia e historial. La conversión VEGAS mantiene sus restricciones previas: disponer de editor de rotación no amplía el mapeo certificado del puente. Fuentes 0.10.0; portable publicado 0.8.1 sin cambios.

## Local 0.9.0 — seis efectos creativos

effects-model.js exporta creative: definición central de seis grupos, etiquetas, defaults y rangos. Amplía dinámicamente videoDefaults/ranges.video (16 parámetros nuevos); el límite de claves de animación deriva del número real de parámetros. Proyectos previos toman intensidades cero. effects-controls.js amplía catálogo y formulario general, evitando campos ausentes al serializar todos los defaults. effect-editor.js reutiliza editor/curvas para cada grupo.

effects-video.js implementa distorsión CRT/VHS/glitch, separación RGB, halos glow/bloom y textura de película en el shader original. uniform clock recibe tiempo del evento desde draw(source,fx,time), igual en monitor/editor/captura exportada. No usa Date, Math.random ni servicios externos. Patrón fijo a tiempo dado; reinicia fase procedural al recortar/dividir. Se conserva alfa, CRT recorta exterior curvado, radios en píxeles de fuente, glow/bloom aproximados con muestras limitadas. No efectos de audio nuevos, plugins externos, orden editable ni garantías 4K/HDR.

Prueba nueva desktop/verify-creative-effects.cjs: píxeles, neutralidad, determinismo, variación temporal, alfa, catálogo/editores, formulario general, keyframes, undo/redo, captura de exportación y LQTS en disco. Versión de fuentes 0.9.0; no se ha generado ni publicado un nuevo portable en esta entrega. El portable de GitHub sigue en 0.8.1. Consultar FUNCIONAMIENTO.md para uso y límites.

## Catálogo FX y siguiente fase

Botón lateral renombrado de Video FX a FX en dist/index.html; effects-controls.js y verify-effects.cjs usan el nuevo nombre. README actualizado. Aceptación del usuario de fase 1 el 23/10/2026. La fase 2 está pendiente de concretar; no marcar propuestas de efectos avanzados como implementadas.

## Actualización local 0.8.1 — curvas múltiples de EQ

audio-effect-editor.js dibuja simultáneamente bass/mid/treble con colores, grosores/trazos y leyenda seleccionable. Hit testing prioriza nodos cercanos y luego curvas, con desempate por banda activa. El arrastre conserva la banda capturada y no altera las otras curvas. No cambia el modelo ni el DSP. verify-audio-editor.cjs comprueba tres controles de leyenda, selección automática de medios y arrastre independiente.

## Actualización local 0.8.0 — efectos de audio con keyframes

Aceptación expresa del editor de vídeo 0.7.0 por el usuario el 23/10/2026. Nuevo audio-effect-editor.js: borrador por efecto, onda, transporte independiente, bypass original y curvas editables. Once parámetros numéricos admiten audioFx.animation={parametro:[{time,value},...]}; tiempos relativos al evento, interpolación lineal y validación compartida. Los interruptores de filtros no se animan. Guardado, historial y copia conservan curvas; trim/split usan effects-model.slice para preservar valores de frontera.

desktop/audio-automation.cjs genera un grafo FFmpeg con comandos asendcmd por etapa, bloques de 256 muestras a 48 kHz y expresiones interpoladas; los filtros pueden añadir su propio buffering. effects-audio.cjs prepara/cancela y cachea WAV float estéreo, con hash de fuente, parámetros y segmento. waveform extrae picos del WAV sin cargarlo completo. IPC de onda restringido a effects-cache. Escucha, monitor y render reutilizan el resultado. Para automatización se recorta offset/duración y aplica velocidad antes de FX; el WAV preparado se reproduce desde cero a velocidad 1. Los metadatos originales permanecen intactos; render-engine ajusta únicamente su copia del evento para evitar aplicar offset/velocidad dos veces.

Modo estático conserva el procesamiento de fuente completa anterior. Por ello no se promete equivalencia bit a bit al activar animación ni continuidad de memoria DSP al cortar. Normalización dinámica: loudnorm base y ganancia relativa al objetivo; no es medición/normalización adaptativa instantánea. Reverb es ambiente multitap, no convolución. Retardo animado puede alterar tono. Preparar escucha tras cada cambio; no se promete DSP en vivo. El editor escucha el evento antes de la mezcla de pistas.

Pruebas nuevas: desktop/verify-audio-animation.cjs (EQ medida y filtros decodificados), desktop/verify-audio-editor.cjs (UI, escucha/búsqueda, mezcla/exportación medida con offset y rate, persistencia, undo/redo, split/copy). build-portable.ps1 incluye audio-automation.cjs y los nuevos assets. No requiere repositorios ni conexión. La compatibilidad VEGAS mantiene sus límites existentes; no se traducen plugins VEGAS a estos filtros.

## Actualización local 0.7.0 — editor de efecto y keyframes

Nuevo `dist/assets/effect-editor.js`, cargado después de effects-controls: las tarjetas del catálogo abren una ventana individual. Para vídeo, usa un elemento video dedicado, una previsualización canvas propia, controles del filtro elegido y una curva editable. Los cambios viven en un borrador; solo Aplicar registra historial y reemplaza clip.dataset.videoFx. La reproducción del proyecto no avanza al previsualizar este clip.

`videoFx.animation` es un objeto con curvas por nombre de parámetro numérico: por ejemplo `{ "saturation": [{"time":0,"value":1},{"time":5,"value":0}] }`. Cada curva tiene hasta 1000 puntos ordenados, valores dentro de effects-model.ranges.video y tiempos relativos al evento, no mayores que su duración. LQTACEffects.at interpola; slice recalcula fronteras de recortes/divisiones. effects-video.draw recibe el tiempo local y comparte evaluación con captura de exportación. LQTS, copiado e historial conservan las curvas.

Audio: ventana individual con preparación de caché y escucha/seek de fragmento, pero sin curvas todavía. Booleanos/color de croma y LUT tampoco están animados. No inventar equivalencia con automatización/curvas Vegas: la interpolación FX actual es lineal. Nueva prueba verify-effect-editor.cjs; pruebas de controles/puente desactivan background throttling para verificar capturas aunque la ventana de pruebas no esté en primer plano.

## Actualización local 0.6.0 — 23/10/2026: efectos por evento

Corrección local 0.6.1: effects-controls.js añade effectsPanel como hijo de side-panel. La pestaña Video FX oculta los hermanos y muestra 15 tarjetas, aunque no haya selección. Cada tarjeta resuelve un evento del tipo apropiado y abre openClipEffects; el resto de pestañas oculta effectsPanel. verify-effects.cjs verifica el clic real de la pestaña y tarjeta, no solo la llamada directa al diálogo.

La entrega añade `dist/assets/effects-model.js` (defaults, rangos, validación compartida, parser .cube y filtros FFmpeg), `effects-video.js` (shader WebGL propio) y `effects-controls.js` (diálogo modal). `desktop/effects-audio.cjs` prepara cachés WAV locales con FFmpeg, desduplica trabajos y permite cancelarlos. El empaquetador copia este módulo y todos los assets. No se han incorporado glfx, PixiJS, Tuna, Tone.js, Airwindows ni RNNoise; se usa el FFmpeg existente y código propio.

El esquema LQTS 1 admite ahora `clip.videoFx` y `clip.audioFx`, validados por project-io. Se restauran, copian y dividen con el evento. Las LUT son valores JSON integrados, no paths externos. Los valores originales de LQTS sin estos campos equivalen a efectos desactivados. Las versiones antiguas pueden ignorar estos campos y perderlos al guardar: no abrir/reescribir montajes con FX en versiones previas.

Preview: clipEffectsState cachea el JSON del dataset; el vídeo se procesa antes de drawCrop. El audio resuelve effectsAudioPath por IPC a una fuente procesada, sin alterar filePath ni los tiempos originales. Exportación: captura el mismo compositor de vídeo y render-engine prepara/reutiliza la misma caché para audio antes de sus filtros temporales y de ganancia.

La caché se identifica por SHA-256 de ruta, tamaño/mtime y lista de filtros. Está en userData/effects-cache, no en Git ni LQTS. Se procesa la fuente completa, incluida la referencia de normalización; los tails no amplían el montaje. El usuario cancela preparación desde el diálogo; al salir se detienen hijos de este servicio. Pendiente purga/cuotas/progreso porcentual y tratamiento de modificaciones externas de la fuente durante una sesión.

Límites de esta primera tanda: normalización de una pasada aproximada, reverb de multieco, blur de nueve muestras, LUT 8 bits, orden fijo, sin automatización FX ni cadenas de pista/bus. Consultar FUNCIONAMIENTO.md. La incorporación al puente VEGAS de efectos homónimos no es automática: no equivalen a plugins/curvas Vegas ni certifican sus parámetros. Nueva prueba: ejecutar verify-effects.cjs con Electron. Prueba píxeles, alfa, LUT, audio procesado, interfaz, historial, serialización, copia/división y exportación.

Actualizado: 23-10-2026. Código: **0.5.3**. Proyecto privado: https://github.com/felixdroidhuerta/LQTAC_Studio.

Estado vigente: ver la sección final «Transporte del reproductor — 0.5.3». Ya existe un puente estructural inicial; las secciones de 0.3.4 se conservan como contexto histórico. No declarar lectura binaria universal ni compatibilidad audiovisual completa con VEG.

## 1. Objetivo y condiciones del producto

- Editor de vídeo/audio local para Windows, con ejecutable portable, utilizable sin conexión. No convertirlo en un sitio web ni depender de repositorios, servicios o códecs descargados en tiempo de ejecución.
- Interfaz inspirada en la distribución de VEGAS: timeline inicialmente en la mitad inferior, separador ajustable, herramientas a la izquierda, biblioteca en mosaico y monitor sin dominar la ventana. Mantener colores, tipografías y marca LQTAC.
- Edición no destructiva. Vídeo/audio separados pero agrupados al importar MP4. Las transiciones duran lo que dura el solapamiento.
- Compatibilidad VEGAS prioritaria, pero debe demostrarse con proyectos reales y declarar las pérdidas. La conversión inicial mediante VEGAS puede requerir ese programa; el LQTS resultante debe funcionar después sin VEGAS y sin Internet.
- Actualizar `FUNCIONAMIENTO.md` con cada función, sus límites y pruebas. Separar comprobación técnica de aceptación del usuario.

## 2. Arquitectura y mapa de archivos

| Archivo | Responsabilidad |
| --- | --- |
| `dist/index.html` | Fuente principal de interfaz y lógica de edición. HTML/CSS y JavaScript inline, sin React ni fase de compilación. Aunque se llame dist, actualmente se edita directamente. |
| `dist/assets/transitions.js` | Compositor WebGL, catálogo y máscara de luminancia; admite opacidad individual de los dos vídeos. La máscara acepta `options.rotation` (grados totales, limitado a ±1440), aplicado como `maskRotation·progress` después del movimiento y con la proporción corregida. |
| `dist/assets/transition-shaders.js` | Shaders de transiciones incorporados localmente. |
| `desktop/main.cjs` | Electron: ventana, diálogos de archivos, IPC, rutas locales, duración nativa, proyectos y trabajos de exportación. |
| `desktop/preload.cjs` | API `window.lqtacDesktop` mediante contextBridge/IPC. |
| `desktop/project-io.cjs` | Validación, lectura y escritura de LQTS; rutas relativas, alternativa absoluta y detección de medios ausentes. |
| `desktop/render-engine.cjs` | Proceso FFmpeg, perfiles, mezcla de audio, entrada PNG por tubería, cancelación y salida temporal. |
| `desktop/veg-parser.cjs` | Inspección heurística de cadenas UTF-16 de VEG/VF. No reconstruye eventos. |
| `desktop/verify-project.cjs` | Pruebas Electron con medios sintéticos, persistencia, exportación y edición. |
| `desktop/verify-playback.cjs` | Pruebas de reproducción con medios reales y rutas específicas del equipo original. No es portable sin adaptar fixtures. |
| `desktop/build-portable.ps1` | Genera carpeta Windows x64 y ZIP con Electron, aplicación, FFmpeg, licencias, Shapes y manual. |
| `desktop/portable-package.json` | Manifest del paquete final; mantener versión alineada con desktop/package.json. |
| `Shapes/` | Máscaras de ejemplo, incluida la marca negra sobre blanco. |
| `FUNCIONAMIENTO.md` | Manual funcional y registro de validación. |
| `desktop/EXPORTACION.md` | Procedencia y licencias del motor de exportación. |

Stack comprobado en el equipo original: Electron 38.8.6 (manifest `^38.2.0`), ffmpeg-static 5.3.0, binario FFmpeg 6.1.1 Windows x64. El lockfile determina las resoluciones; no actualizar dependencias automáticamente al retomar el proyecto. Herramienta utilizada: pnpm 11.25.0. Node y pnpm son solo requisitos de desarrollo, no del portable.

La ventana tiene contextIsolation=true, nodeIntegration=false y sandbox=false. No introducir contenido remoto o ejecución de scripts procedentes de proyectos. Pendiente endurecer CSP, validación IPC y superficie de acceso a archivos antes de una distribución amplia. Un JSON válido no es garantía de seguridad ni de fidelidad.

### Estado y reproducción

El modelo de edición vive principalmente en el DOM: `.track` y `.clip`, con datos temporales en dataset. Las posiciones CSS son porcentajes derivados, no tiempos maestros. Los segundos reales son `startSeconds`, `durationSeconds` y `sourceOffsetSeconds`.

En `dist/index.html`, localizar por nombre:

- `projectSnapshot()` / `restoreProject()`: serializar y recuperar el montaje.
- `clipTiming()` / `clipLocalTime()`: tiempos de proyecto y posición dentro de la fuente.
- `refreshTimelineScale()`: ajustar la escala visual sin acortar eventos.
- `renderTimelineAt()`: reproducir simultáneamente los eventos activos; vídeo en videoPool y audio en timelineAudioPool.
- `clipFadeGain()` / `eventGain()` / `envelopeValue()`: fades individuales, solapamientos y automatización de pista.
- `transitionMasks` y `envelopePoints`: WeakMaps ligados a elementos DOM; hay que serializar sus valores, no los nodos.
- `historyCheckpoint()` / `navigateHistory()`: historial de snapshots, sin persistencia entre sesiones.
- `captureProjectFrame()`: búsqueda de fotograma y composición para exportar.

La vista previa usa elementos multimedia Chromium y WebGL, no MLT. El audio de los elementos de vídeo está silenciado para no duplicar las pistas de audio separadas. La exportación genera fotogramas PNG secuencialmente y los entrega a FFmpeg con control de escritura; el audio se mezcla con filtros FFmpeg. No es un motor de audio de precisión de muestra ni una exportación acelerada garantizada.

## 3. Arranque en un equipo nuevo

1. Clonar el repositorio privado con una cuenta autorizada. No sustituir un checkout con cambios ajenos.
2. Usar Windows x64 con Node compatible con pnpm 11, pnpm y PowerShell. La instalación inicial de dependencias requiere red o un almacén/cache previamente preparado.
3. Desde la raíz del clon:

```powershell
Set-Location desktop
pnpm install --frozen-lockfile
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
pnpm start
```

`pnpm-workspace.yaml` permite los scripts de instalación de Electron y ffmpeg-static. Comprobar que existen `desktop/node_modules/electron/dist/electron.exe` y `desktop/node_modules/ffmpeg-static/ffmpeg.exe`. No desactivar indiscriminadamente las políticas de seguridad del equipo si la instalación falla.

También se puede usar `LQTAC Video.bat` desde un checkout con las dependencias instaladas. El ZIP automático **Source code** de GitHub no contiene el motor; no confundirlo con un portable listo para ejecutar.

Para generar un portable desde la raíz:

```powershell
.\desktop\build-portable.ps1
```

El script devuelve la ruta del ZIP y exige una carpeta de salida nueva. El usuario final debe extraer el paquete completo y abrir `LQTAC Studio.exe`. No copiar solo el EXE. El portable incluye FFmpeg en `resources/app/desktop/codecs` y sus avisos originales; revisar obligaciones GPL y fuentes correspondientes antes de distribución pública/comercial. Los shaders mantienen sus licencias MIT en `dist/THIRD-PARTY`.

Las rutas de demo en main.cjs y de pruebas reales pertenecen al equipo original: que no existan en otro equipo no implica compatibilidad VEGAS ni debe provocar que se inventen medios. No subir canciones/proyectos personales como fixtures sin autorización.

## 4. Estado funcional de 0.3.4

Implementado y comprobado técnicamente:

- Importación de medios locales; timeline multipista; crear pistas; zoom/desplazamiento; selección múltiple y por recuadro.
- Arrastrar eventos entre pistas, eliminar, agrupar/desagrupar y mantener parejas de vídeo/audio.
- Recorte por extremos con desplazamiento dentro de la fuente; división con S en el cabezal.
- Ctrl+C/V; Ctrl+Z/Y y Ctrl+Mayús+Z; menú Editar y botones de historial.
- Envolventes de pista de volumen/opacidad con puntos y segmentos editables.
- Fade-in/out individual por tiradores superiores, independiente del grupo, con efecto en vista previa y exportación.
- Fundidos por solapamiento y transiciones WebGL; máscara PNG integrada con movimiento, blur, suavidad e inversión.
- Cabezal arrastrable desde flecha, contador y regla; pausa y búsqueda de posición con vista previa.
- Archivo → Guardar/Abrir LQTS. Exportar MP4/H.264/AAC, WebM/VP9/Opus, WAV PCM24, MP3, FLAC y M4A/AAC.

Límites importantes para el importador:

- No hay apertura fiel de VEG, relocalización interactiva de medios perdidos, recolector de medios ni guardado automático.
- Los botones/controles visibles no equivalen todos a funciones implementadas: no asumir soporte de mute/solo, buses, plugins, inspector completo o efectos por ver sus etiquetas.
- El reloj/contador y varios cálculos usan 24 fps. Las salidas permiten 24, 25 o 30 fps; escribir otro valor en `fps` del JSON no implementa soporte integral de 23.976/29.97/50/60 ni drop-frame.
- Ganancia de envolvente 0..1, interpolación lineal. No se representan niveles superiores a unidad, curvas Vegas arbitrarias ni mezcla/buses/multicanal completos.
- La transición se asocia al evento entrante, no a un objeto independiente por cada pareja de solapamiento. Más de dos eventos superpuestos en la misma pista y cortes dentro de una transición necesitan especial validación.
- Sin modelo completo para velocidad, reversa, loop, varias tomas/streams, imagen fija, generadores, pan/crop, track motion, nesting o OFX/VST. Detectar y reportar; no importar silenciosamente como vídeo normal.
- Codecs de vista previa dependen de Chromium. Que FFmpeg pueda decodificar una fuente no garantiza que el monitor pueda reproducirla.
- Exportaciones cortas y reproducción real comprobadas; falta certificar proyectos largos, memoria, latencia, color, sincronismo a nivel de muestra y funcionamiento integral en otro equipo desconectado.

## 5. Contrato LQTS actual (versión de esquema 1)

JSON UTF-8. `format` debe ser `LQTAC Studio` y `version` debe ser 1. No confundir la versión de esquema con la versión de aplicación 0.3.4.

Ejemplo de estructura compatible con el validador actual (los medios son ilustrativos y deben existir para reproducir):

```json
{
  "format": "LQTAC Studio",
  "version": 1,
  "name": "Prueba puente VEGAS",
  "fps": 24,
  "time": 0,
  "zoom": 1,
  "zoomStart": 0,
  "library": [
    {"name": "clip.mp4", "kind": "video", "filePath": "Media/clip.mp4"}
  ],
  "tracks": [
    {
      "id": "V1", "name": "Vídeo", "kind": "video", "role": "video",
      "envelopeVisible": false,
      "envelope": [{"time": 0, "value": 1}],
      "clips": [
        {
          "name": "clip", "kind": "video", "filePath": "Media/clip.mp4",
          "startSeconds": 1, "durationSeconds": 3,
          "sourceOffsetSeconds": 2, "sourceDurationSeconds": 30,
          "fadeInSeconds": 0.25, "fadeOutSeconds": 0.5,
          "groupId": "vegas-group-1", "groupType": "media", "transition": "fade"
        }
      ]
    },
    {
      "id": "A1", "name": "Audio del vídeo", "kind": "audio", "role": "video-audio",
      "envelopeVisible": false,
      "envelope": [{"time": 0, "value": 1}],
      "clips": [
        {
          "name": "clip audio", "kind": "audio", "filePath": "Media/clip.mp4",
          "startSeconds": 1, "durationSeconds": 3,
          "sourceOffsetSeconds": 2, "sourceDurationSeconds": 30,
          "fadeInSeconds": 0, "fadeOutSeconds": 0,
          "groupId": "vegas-group-1", "groupType": "media", "transition": "fade"
        }
      ]
    }
  ]
}
```

Reglas de implementación:

- Todas las duraciones/posiciones están en segundos numéricos, nunca en porcentajes CSS ni cadenas de timecode. Inicio no negativo y duración positiva.
- `sourceOffsetSeconds` es el inicio del fragmento dentro del archivo, no su posición en el timeline. `sourceDurationSeconds` es la duración completa conocida, no la longitud recortada. No inventarla si no se conoce.
- Las pistas y eventos son arrays; mantener orden y IDs únicos. El orden de pistas afecta a la composición. Grupos conservan relaciones, no fuerzan igualdad de tiempos de eventos que ya eran distintos.
- Cada evento de vídeo y audio debe salir de su evento/toma real en VEGAS. No regenerar audio automáticamente para un vídeo que lo tenía eliminado o silenciado.
- Envolventes pertenecen a la pista; `time` es absoluto dentro del proyecto y `value` está entre 0 y 1. Los fades pertenecen al evento y duran entre 0 y su longitud.
- `transition` permite fade, wipeLeft, wipeRight, circleopen, pixelize, crosswarp y lumaMask. No mapear plugins por semejanza de nombre.
- `mask` contiene `dataUrl` PNG, name, softness, invert, motion, amount y blur; se decodifica a canvas al restaurar. No intentar serializar el canvas ni depender solo de la ruta en userData.
- project-io guarda rutas relativas al LQTS con `originalPath` absoluto alternativo; al abrir prueba ambas y devuelve `missing`. Los medios no van incrustados. Los paths de Windows deben escaparse mediante un serializador JSON, no concatenación de cadenas.
- Validador actual: máximo 200 pistas, 10 000 eventos, extremo de evento hasta 604 800 segundos, archivo de entrada hasta 100 MB y máscara codificada hasta 24 MB. No es un esquema JSON formal completo: ampliar validación al implementar el puente.
- Los campos desconocidos no constituyen soporte: `projectSnapshot()` no los conserva necesariamente al guardar. Procedencia, informe de pérdidas y parámetros VEGAS sin representar deben mantenerse en un sidecar separado o en una ampliación de esquema con lector/escritor y pruebas de round-trip.

## 6. Compatibilidad VEGAS: diagnóstico y estrategia

### Situación real

`veg-parser.cjs` escanea cadenas UTF-16LE e identifica extensiones, referencias y posibles nombres. Comprueba una cabecera RIFF, pero **no interpreta la estructura de eventos, posiciones, tomas o parámetros**. Ni las pistas deducidas ni la lista de efectos prueban reconstrucción del montaje. XML/EDL/FCPXML tampoco tienen ahora un importador completo: la interfaz contiene inspección parcial, no una ruta fiable de intercambio.

Los `.SFK` son cachés de picos de audio para dibujar ondas y mostrar niveles; no contienen los cortes/ajustes del montaje. No se necesitan como fuente de configuración. Preservarlos si acompañan al material del usuario, pero el puente no debe depender de ellos. La información de edición está en el proyecto; los vídeos/audios originales siguen siendo necesarios. Fuentes oficiales: [proyectos VEGAS](https://help.magix-hub.com/video/vegas/23/en/content/topics/3-projects/projects.htm) y [picos SFK](https://help.magix-hub.com/video/vegas/23/en/content/topics/4-media/insertaudiotrack.htm).

### Enfoque recomendado, todavía pendiente

Desarrollar un exportador C# que se ejecute dentro de **VEGAS Pro** y consulte su API para producir un LQTS y un informe de compatibilidad. No intentar reconstruir tiempos buscando cadenas binarias. VEGAS es necesario para esta conversión inicial; LQTAC no debe necesitarlo después.

La documentación oficial describe scripts C# con `EntryPoint.FromVegas(Vegas vegas)` y el namespace `ScriptPortal.Vegas`. La edición exacta instalada debe soportar scripting: no asumir que Movie Studio lo ofrece. Verificar versión/build y API local antes de implementar. [FAQ oficial](https://help.magix-hub.com/video/vegas/22/en/content/topics/external/vegasscriptfaq.html).

Puntos de partida del mapeo, a confirmar con la API de esa instalación:

| API VEGAS | Destino |
| --- | --- |
| Project.Tracks / Events | tracks / clips en orden |
| Start / Length | startSeconds / durationSeconds |
| ActiveTake.Offset / MediaPath | sourceOffsetSeconds / filePath |
| Timecode.ToMilliseconds()/1000 | segundos numéricos |
| FadeIn.Length / FadeOut.Length | fades, si la curva es compatible |
| Group | groupId estable |
| PlaybackRate / SourceStreamIndex | detectar incompatibilidades, no ignorar |

Referencia: [API oficial VEGAS Pro 22](https://help.magix-hub.com/video/vegas/22/en/content/topics/external/vegasscriptapi.html). Inspeccionar también las envolventes, medios offline, propiedades de proyecto y de toma. El API disponible no garantiza acceso a todos los parámetros de plugins.

### Secuencia de trabajo en el equipo con VEGAS

1. Registrar edición, versión/build, Windows, GPU y versión de las bibliotecas API. Confirmar que el proyecto de prueba abre sin medios ausentes; usar una copia del VEG, nunca sobrescribirlo.
2. Crear una rama de trabajo, por ejemplo `feature/vegas-lqts-bridge`. Propuesta de archivos futuros: `tools/vegas/ExportLqtac.cs`, README de ejecución, fixtures sintéticos y pruebas del contrato. Esos archivos **no existen en esta entrega**.
3. Crear en VEGAS un proyecto pequeño de 24 fps con MP4 H.264/AAC y WAV. Empezar por un evento, después dos pistas, recorte, hueco, grupo y solapamiento. Guardar capturas, lista de tiempos y un render de referencia.
4. Crear primero un script de diagnóstico de solo lectura: enumerar pistas, eventos, toma activa, streams, grupos, offsets, duraciones y propiedades que no se pueden representar. Ejecutarlo mediante el menú de scripting de VEGAS (Herramientas → Scripting → Ejecutar script, según idioma/versión). Cargar scripts confiables: tienen permisos amplios sobre el equipo.
5. Implementar serialización JSON UTF-8 con números independientes de la cultura regional: no generar `1,25` como valor JSON. Escribir a un archivo nuevo mediante temporal y reemplazo. No modificar la sesión VEGAS ni sus medios, no guardar cambios sobre el VEG y no empaquetar DLL de VEGAS en LQTAC.
6. Empezar con modo **estricto**: exportar solo el subconjunto soportado y detenerse con diagnóstico si hay características no representables. Un modo aproximado debe requerir aceptación y producir avisos por pista/evento, nunca sustituir silenciosamente.
7. Mapear campos compatibles al contrato anterior; desduplicar biblioteca pero conservar eventos distintos que usan el mismo archivo. Resolver paths relativos a la ubicación del proyecto y preparar relocalización si se mueve el paquete.
8. Resolver el doble fade: VEGAS puede describir fades ligados al solapamiento que LQTAC ya calcula automáticamente. No copiar ambos como fades individuales adicionales sin distinguir su origen, pues produciría una atenuación doble. Verificar con un tono y dos colores.
9. Abrir el LQTS mediante Archivo → Abrir, validar con project-io, reproducir, guardar/reabrir y exportar. Comparar con VEGAS. Ampliar modelo/renderizador antes de aceptar características que solo caben como metadatos.
10. Ejecutar el LQTS convertido en otro Windows sin VEGAS y sin conexión, con los medios presentes. Entregar evidencia y tabla de compatibilidad, no solo un diálogo de apertura exitoso.

### Matriz mínima de aceptación del puente

| Característica de entrada | Tratamiento inicial |
| --- | --- |
| Medios presentes, pistas AV, eventos a velocidad normal, offsets y grupos | Implementar y comparar tiempos/streams exactos |
| Huecos y varios usos del mismo archivo | Conservar, sin concatenar ni duplicar audio |
| Fade lineal y fundido simple por solapamiento | Implementar evitando doble ganancia |
| Envolvente lineal entre 0 y 1 | Mapear a pista si la semántica coincide |
| Curvas no lineales, volumen >0 dB, ganancia de evento o bus | Ampliar modelo o reportar pérdida/bloquear |
| Mute/solo, paneo, buses y canales múltiples | No están resueltos por controles visuales; ampliar antes de importar fielmente |
| 23.976/29.97/50/60 fps, drop-frame, dimensiones/color no representados | Ampliar metadatos, contador y render; no redondear silenciosamente |
| Velocidad/reversa/loop, varias tomas, subclips y selección de streams | Detectar y rechazar en modo estricto hasta implementarlos |
| Pan/crop, motion, máscaras VEGAS, nesting, títulos/generadores, OFX/VST | Reportar incompatibilidad; posible render intermedio solo con consentimiento y marcado como no editable |
| Archivo ausente o codec que Chromium no reproduce | Diagnóstico/relocalización; transcodificar solo a copia con autorización |

Informe propuesto: archivo `.compatibility.json` junto al LQTS con versión/build de VEGAS y del exportador, fecha, proyecto fuente, FPS/dimensiones, IDs origen/destino, referencias de medios, características soportadas, pérdidas y errores. No guardar credenciales ni distribuir rutas personales innecesarias. Si se añade importación del informe en LQTAC, preservar el informe en guardados posteriores.

## 7. Verificación y criterio de finalización

Desde desktop, con dependencias instaladas y ELECTRON_RUN_AS_NODE eliminado:

```powershell
.\node_modules\electron\dist\electron.exe .\verify-project.cjs
.\node_modules\electron\dist\electron.exe .\verify-playback.cjs
```

El primer test genera fuentes AV y archivos temporales bajo la carpeta temporal del sistema, usa un userData propio por proceso, simula diálogos y termina con código 0 solo si sus comprobaciones pasan. El segundo requiere adaptar las rutas de los dos MP4 reales antes de usarlo en otro equipo. No versionar las salidas temporales ni los logs.

Estado de las últimas pruebas en el equipo original: round-trip LQTS con grupos/envolventes/máscara, seis salidas decodificadas, cancelación sin sobrescribir destino existente, recortes, división, copiar/pegar, historial, fades y cabezal con zoom/desplazamiento. Reproducción breve comprobada con archivos de 135 y 261 segundos. Esto **no es una prueba del puente VEGAS**, que sigue pendiente.

Para cerrar el puente: añadir fixtures sintéticos sin derechos de terceros, un VEG de referencia, dump esperado y LQTS esperado; comparar estructura y medios, tiempos con tolerancia declarada de como máximo un fotograma (sin ocultar redondeos), audio y fotogramas antes/durante/después de cada corte. Documentar desviaciones perceptuales/color/audio y comprobar sincronía sin deriva. Probar rutas Unicode, espacios, unidades cambiadas, medios ausentes y guardar/reabrir tras convertir. Mantener un proyecto con funciones deliberadamente no soportadas para comprobar que se bloquean o avisan correctamente.

Prioridades: (1) diagnóstico de solo lectura y subconjunto de eventos, (2) fuentes/offsets/grupos y pruebas, (3) resolver FPS, doble fade y envolventes, (4) ampliaciones explícitas y pérdidas, (5) prueba offline sin VEGAS. No prometer lectura binaria universal ni escritura de vuelta a VEGAS.

## 8. Repositorio y distribución

Versionar fuentes, lockfile, pruebas, Shapes, manuales y licencias. Excluir node_modules, ejecutables/FFmpeg descargados, portables/ZIP, logs, cachés, proyectos personales y renders. Subir código a main no actualiza automáticamente una Release ni sus Assets. La última Release publicada conocida es 0.2.0; el código de esta entrega es 0.3.4. Consultar Releases antes de afirmar que hay un portable nuevo publicado.

No confundir un remoto del entorno de trabajo con GitHub: verificar destino antes de push y no reemplazar remotos ajenos. Mantener cambios del usuario; usar commits normales y no force-push. No crear una Release sin la solicitud correspondiente. Para nuevos módulos, actualizar build-portable.ps1: un require que funcione en desarrollo puede fallar en el portable si falta copiar el archivo.

## Puente VEGAS: diagnóstico inicial en este equipo — 22/10/2026

Implementado `tools/vegas/DiagnoseLqtac.cs` y su configuración. Ejecutado dentro de VEGAS Pro 22 build 250 sobre la sesión abierta: 5 pistas, 19 eventos, duración 250,270 s, 1920×1080 a 24 fps y audio 48 kHz. Versión corregida: cero errores de lectura; IsModified=false antes y después. Medios del pool presentes y online.

`tools/vegas/summarize-diagnostic.cjs` genera un inventario local de compatibilidad. Diferencias detectadas: 2 eventos con velocidad alterada, 1 pista silenciada, 3 pistas con cadenas de efectos de audio activas, 16 extremos de fade con curvas no lineales y ganancia de evento distinta de unidad (registrada en ambos extremos). No se han convertido ni renderizado los medios. No se ha generado un LQTS ni validado fidelidad audiovisual.

La documentación anterior que indica que el diagnóstico no existe queda actualizada por esta sección. El exportador C# a LQTS y la compatibilidad completa siguen pendientes. Los informes personales se excluyen de Git bajo tools/vegas/diagnostics/. Ver tools/vegas/README.md para ejecución y límites. Prueba técnica, pendiente de aceptación del usuario.


## Herramientas de pistas y eventos — 0.4.0 (22/10/2026)

Se han incorporado controles reales a partir del inventario del proyecto abierto en VEGAS Pro 22 build 250. No se migra todavía el VEG. Plugins externos y efectos de pista/evento quedan fuera de esta fase por acuerdo del usuario.

### Pistas

- **M** silencia la pista y **S** activa solo entre pistas del mismo tipo (audio o vídeo); M tiene prioridad. Un solo de audio no oculta vídeo. Se aplican en vista previa y exportación.
- **⚙** en la cabecera, o doble clic en el nombre: renombrar, cambiar ganancia (audio 0–4; 1 es nivel original), opacidad (vídeo 0–1), balance estéreo de audio (−1 izquierda, 0 centro, +1 derecha) y subir/bajar la pista. El orden modifica las capas de vídeo.
- El paneo implementado es balance estéreo: centro conserva L/R; los extremos silencian el canal opuesto. Las fuentes mono se convierten a estéreo. No equivale todavía a todas las leyes/modos de paneo de VEGAS ni a paneo surround.

### Eventos y Pan/Crop

- Doble clic en un evento, o **Propiedades / Pan-Crop** en el inspector: nombre, silencio individual, ganancia/opacidad y velocidad 0,25–4. Los cambios se aplican al evento elegido, incluso si está agrupado.
- La velocidad conserva la duración del evento y altera la posición recorrida dentro de la fuente. Si requiere material fuera del archivo, se rechaza y se pide recortar el evento o reducir la velocidad. Audio con preservación de tono mediante Chromium en vista previa y atempo en exportación; no son el mismo algoritmo ni una garantía de equivalencia con VEGAS. Sin velocidad negativa ni loop de fuente.
- En vídeo, Pan/Crop permite centro X/Y, ancho/alto del encuadre y rotación. Coordenadas proporcionales a la fuente: centro 0,5/0,5, tamaño 1/1 para fuente completa; tamaños menores acercan la imagen.
- Aplicar guarda un fotograma clave en el tiempo indicado dentro del evento. Elegir uno existente para editarlo; marcar eliminar para quitarlo; restablecer vacía todos. Interpolación lineal entre fotogramas; antes/después se conserva el valor del extremo. No se importan curvas Bézier, máscaras o movimiento 3D.
- Pan/Crop usa el mismo compositor Canvas en monitor, transiciones y exportación. Al dividir se conserva la continuidad y se desplazan los fotogramas del fragmento derecho. Al recortar se conservan los límites interpolados; no se conserva el historial de fotogramas fuera del recorte.
- Recorte y división calculan offsets de fuente teniendo en cuenta la velocidad. Los campos nuevos se guardan en LQTS y se conservan en copiar/pegar y deshacer/rehacer.

### Validación y límites

`desktop/verify-project.cjs`: regresión de proyectos, edición y seis exportaciones superada. `desktop/verify-work.cjs`: persistencia/validación, botones M, solo por tipo, balance y ganancias de vista previa, cambios mediante formulario y deshacer, orden de pistas, división a velocidad 2× con offsets correctos, continuidad de Pan/Crop, píxeles de encuadre e interpolación y captura de fotograma transformado. Audio exportado medido por canales: derecha silenciosa al panear totalmente a izquierda y pista adicional silenciada; velocidad 2× y duración de salida comprobadas. Se distingue esta prueba técnica de la aceptación visual/auditiva del usuario, todavía pendiente.

LQTS mantiene esquema 1 con campos opcionales de pista `mute`, `solo`, `gain`, `pan` y de evento `mute`, `gain`, `playbackRate`, `panCrop`. Proyectos anteriores toman valores neutros. Versiones antiguas de LQTAC no conocen estos campos y pueden perderlos al guardar: abrir con 0.4.0 o posterior.

Persisten como trabajo del puente: exportador y mapeo desde VEGAS, curvas exactas de fades/solapamientos (evitar doble fade), leyes de paneo, selección de streams, buses, comprobación perceptual y sincronismo. Los efectos externos no se convierten y deberán identificarse en el informe de pérdidas. No se afirma compatibilidad integral por disponer de estos controles.


## Puente operativo VEGAS → LQTAC — 0.5.0 (22/10/2026)

Esta sección describe el estado vigente y sustituye las indicaciones anteriores que decían que no existía exportador. La lectura binaria universal de VEG sigue sin estar implementada: VEGAS realiza una exportación estructural inicial mediante su API.

### Abrir un VEG

1. En VEGAS, abrir el VEG con sus medios y guardar los cambios pendientes. Ejecutar `tools/vegas/ExportLqtac.cs` desde Herramientas → Creación de secuencias de comandos → Ejecutar secuencia de comandos.
2. El script crea un archivo nuevo `nombre.veg.FECHA-ID.lqtac.json` junto al VEG. No sobrescribe el VEG ni los medios. Calibra las curvas en una copia temporal de la sesión; la sesión original permanece sin modificaciones. Conservar el JSON junto al VEG.
3. En LQTAC, pulsar **Abrir proyecto VEGAS** y seleccionar el VEG original. Se comprueba su SHA-256 contra el puente y se reconstruye el montaje. Si el VEG cambia, volver a exportar el puente; un puente obsoleto se rechaza.
4. Revisar el informe de importación y guardar como LQTS. El LQTS conserva el informe y ya no necesita VEGAS; sigue necesitando los medios originales.

El instalador `tools/vegas/install-menu.ps1` añade el exportador a Documentos\Vegas Script Menu sin sobrescribir scripts diferentes. En VEGAS, volver a explorar la carpeta de secuencias de comandos; aparecerá **LQTAC Export Bridge**. Se ha instalado en este equipo. Si se actualiza el exportador, actualizar también la copia del menú.

### Mapeo y límites

- Pistas, orden, eventos independientes de vídeo/audio, fuentes, toma activa, inicio, longitud, offset, velocidad y grupos: se conservan. Los segundos no se redondean a milisegundos al ajustar la escala visual.
- Mute/solo por tipo, ganancia de pista y evento, opacidad, balance estéreo y envolventes lineales 0–1. Paneo no centrado con una ley distinta de Balance se bloquea; no se aproxima a otra ley.
- Pan/Crop rectangular sin rotación, con coordenadas proporcionales y keyframes lineales. Rotación, polígonos/reflejos, máscaras y curvas de movimiento no verificadas se bloquean en el importador aunque el editor tenga controles generales de rotación.
- Curvas Linear/Fast/Slow/Smooth/Sharp/None contrastadas con 257 muestras de Envelope.ValueAt del motor VEGAS. Fórmulas verificadas con error máximo 0,000002 en amplitud: Lineal p; Fast 1−(1−p)²; Slow p²; Smooth p²(3−2p); Sharp ((2p−1)³+1)/2; None mantiene el primer valor hasta el extremo. Esta calibración no certifica por sí sola todos los fades ni el motor audiovisual completo.
- Los eventos importados desactivan el fundido automático de LQTAC. La mezcla de vídeo por pista utiliza curvas de entrada y recíprocas en el solapamiento, sin multiplicar un segundo fade. Se conserva la precedencia por orden para eventos que empiezan a la vez. Más de dos eventos simultáneos y solapamientos complejos se bloquean.
- El audio exportado evalúa ganancias por muestra mediante aeval y posiciona eventos con retrasos en muestras a 48 kHz. Se omite el limitador automático al exportar montajes procedentes del puente. No hay todavía comparación de audio completa con un render de VEGAS.
- Plugins de pista, evento, medio y bus omitidos por acuerdo del usuario, siempre identificados en el informe. Transiciones de plugin, surround, buses con automatización, tomas/streams ambiguos, normalización, cambios de tono, loops que exceden la fuente, otros FPS y características no representables se bloquean.
- Alcance inicial de vídeo: 24 fps, progresivo, píxel cuadrado, composición SrcAlpha sin jerarquías/movimiento de pista. El informe conserva propiedades originales de vídeo/audio y advertencias de remuestreo. La equivalencia de color y la interpolación de cuadros de VEGAS todavía no están certificadas.

### Evidencia en este equipo

VEGAS Pro 22 build 250: puente exportado con cero errores de API e IsModified=false antes/después. Proyecto real del usuario: 5 pistas, 19 eventos, 250,2700547 s. Abierto por la vía IPC de importación; estructura y tiempos numéricos conservados al restaurar y guardar/reabrir. Se ha generado una copia local LQTS bajo tools/vegas/diagnostics/, excluida de Git.

`desktop/verify-vegas.cjs` comprueba un fixture sintético AV con nombres Unicode, tiempos fraccionarios, grupos, velocidad y curvas; apertura de VEG con JSON compañero, guardado/reapertura con informe, rechazo de VEG modificado y funciones incompatibles, exportación de audio decodificada y captura por el compositor. El argumento opcional del puente real comprueba todos sus tiempos y cinco fotogramas.

Capturas de VEGAS mediante `CaptureReference.cs`: 0, 4,5, 13,5, 58 y 77 s. Comparación RGB reducida a 64×36: MAE entre 4,72 y 7,99 sobre 255; umbral de regresión local 15. No es igualdad píxel a píxel ni certificación perceptual. La prueba detectó y permitió corregir un fotograma saliente negro: seeked podía preceder a la publicación de la imagen GPU; la captura espera dos ciclos de presentación antes de componer. La captura restaura el cursor original de VEGAS y no modifica la sesión.

Para ejecutar la prueba sintética: desde desktop, eliminar ELECTRON_RUN_AS_NODE y ejecutar Electron con verify-vegas.cjs. Las pruebas personales y sus imágenes permanecen en temporales o en diagnostics, excluidas de Git. La aceptación visual/auditiva y la validación completa de proyectos largos siguen pendientes.


Comprobación final 0.5.0: verify-project.cjs, verify-work.cjs y verify-vegas.cjs terminan con código 0. Los seis formatos de exportación se decodifican correctamente. aeval declara/reafirma el layout estéreo para la compatibilidad con AAC de FFmpeg 6.1.1. El montaje real se ha abierto en una instancia de revisión con perfil temporal independiente; no se ha cerrado la sesión anterior de trabajo del usuario. No se ha creado Release ni actualizado dependencias.

## Conversión VEGAS integrada — 0.5.1 (22/10/2026)

En LQTAC, pulsar «Abrir proyecto VEGAS» y seleccionar el archivo guardado. No hace falta iniciar VEGAS ni ejecutar scripts manualmente: si falta un puente o su SHA-256 está desactualizado, desktop/vegas-automation.cjs detecta VEGAS en Program Files/VEGAS (prioriza la versión más reciente), inicia /OPEN y /SCRIPT con argumentos separados sin shell, y espera la respuesta. Se sigue necesitando VEGAS Pro instalado; no se ha implementado lectura binaria independiente. Un puente válido se abre sin iniciar VEGAS.

El exportador y su .config se incluyen en el portable. La automatización genera un script propio en una carpeta temporal única, verifica la ruta del proyecto abierto y escribe la señal de finalización de forma atómica. El puente permanece junto al VEG y se valida contra sus bytes antes de importar. No se guarda ni se modifica el VEG, ni se cierra o sustituye la sesión de trabajo ya abierta. Se lee la copia guardada en disco: los cambios pendientes en otra sesión no se convierten. La interfaz indica la espera y evita aperturas repetidas desde el botón. Fallos de lanzamiento/API y espera de tres minutos se comunican sin sustituir el montaje actual. No se mata VEGAS al vencer el plazo; puede haber diálogos de licencia o medios pendientes. En ese caso resolverlos y volver a abrir el VEG. Los temporales sin señal de éxito se conservan para permitir que una carga tardía termine.

Prueba real del flujo automático con VEGAS Pro 22 build 250: 5 pistas y 19 eventos, cero errores de importación, sesión original abierta y sin cambios. desktop/verify-vegas-automation.cjs comprueba con lanzador simulado regeneración, reutilización sin arranque, rutas Unicode, fallo de arranque, timeout y recuperación del bloqueo. Los límites audiovisuales y de mapeo de 0.5.0 siguen vigentes. No se han actualizado dependencias ni creado Release.

Referencia de los argumentos: https://help.magix-hub.com/video/vegas/22/de/content/topics/11-autoscript/scripting_in_vegas.htm

## Alineación de pistas al abrir proyectos — 0.5.2 (23/10/2026)

Corregida la pérdida de la regla de tiempos al restaurar un montaje LQTS o VEGAS, también al deshacer/rehacer: se conserva una única regla y se actualizan sus marcas con la duración. Las cabeceras y los eventos vuelven a empezar en la misma fila, sin el desfase de 24 píxeles. La creación de pistas durante la restauración no desplaza la vista a la última pista; al terminar se muestra el comienzo vertical de la timeline y se recuperan el zoom y la posición horizontal del proyecto. Los medidores de las cabeceras iniciales quedan anclados a su propia fila. En ventanas de hasta 1280 píxeles, biblioteca y monitor ocupan columnas independientes; antes el diseño compacto los superponía.

La prueba desktop/verify-layout.cjs abre repetidamente montajes de 18 pistas en anchos de 1120, 1180, 1250 y 1540 píxeles y niveles de zoom del 100 % y 400 %, comprueba que la regla sigue visible y que todas las filas coinciden con sus cabeceras. Se guarda una captura en la carpeta temporal de la prueba. No se cambian medios, tiempos ni el formato LQTS.

## Transporte del reproductor — 0.5.3 (23/10/2026)

Corregido el icono de retroceder: los caracteres se dividían en dos líneas dentro del botón. Retroceder y avanzar usan ahora iconos SVG locales centrados y botones de tamaño fijo, con etiquetas y ayudas que indican su función de restar/sumar un segundo. La barra ajusta la información secundaria con puntos suspensivos para conservar los controles visibles en monitores estrechos.

Nuevo botón «Reproducir desde el inicio»: lleva el cabezal a cero y comienza la reproducción, tanto si estaba pausada como si estaba reproduciendo. El botón habitual mantiene reproducir/pausar desde la posición actual y actualiza su etiqueta accesible. La prueba verify-layout.cjs comprueba los controles sin saltos de línea en cuatro anchos, retroceso con límite en cero, avance, reproducción desde cero, pausa, continuación y reinicio durante la reproducción.


## Publicación del portable 0.5.3 (23/10/2026)

Publicación solicitada por el usuario: Release de prueba v0.5.3-portable, ZIP LQTAC_Studio_0.5.3_Windows_x64_Portable.zip y SHA256SUMS.txt. Construido con build-portable.ps1 sin actualizar dependencias. El README apunta a esta descarga. Fuentes, binarios y script VEGAS del paquete cotejados mediante hashes; sin node_modules, diagnósticos ni proyectos personales. La prueba sobre una extracción independiente usa un punto de entrada temporal de comprobación y ejecuta el main original: arranque, regla/alineación, reproducción desde el inicio, módulos del puente y generación de audio con FFmpeg incluido superados. No sustituye una validación integral en otro equipo.

ZIP: 168841022 bytes. SHA-256: 14656fddd7b78936053396530ded5909a392821116806ca63b976a3b95b3a63e.
# Detección de fuentes de subtítulos: corrección

## Captura de micrófono — implementación local posterior a 0.13.0

microphone-controls.js añade diálogo y accesos Archivo/lateral. getUserMedia audio-only se solicita tras acción explícita. microphone-pcm.js genera un módulo AudioWorklet desde un Blob local: recopila Float32 mono por bloques de 4096 muestras, conserva la cola final al detener y deja salidas de audio en cero. Grafo: MediaStream → Gain → Analyser → AudioWorklet → destino silencioso; no mezcla ni monitoriza el proyecto. El medidor/ganancia operan sobre la señal grabada. No depende de temporizadores del renderer para el muestreo, no usa MediaRecorder/Opus ni descarga módulos.

audio-recording.cjs gestiona un único token de toma, cola ordenada de muestras, validación de Float32/rangos/límites, temporales mkdtemp propios y conversión FFmpeg f32le→PCM24 mono48k. IPC solo acepta al renderer local principal. El usuario elige la ruta con diálogo nativo; se rechazan destinos existentes y la publicación del WAV usa COPYFILE_EXCL, sin sobrescritura si aparece una colisión. Los fallos conservan la toma temporal para retry en otra ruta. Abort espera escritura/encoder, mata proceso si procede y limpia solo temporales de esta toma; no borra el destino final. El WAV se valida leyendo RIFF/fmt/data para calcular duración real, sin valores genéricos de 15 s.

Los permission handlers permiten audio y, tras la incorporación del grabador de cámara descrito al inicio, vídeo desde el índice local principal con confirmación por sesión; pantalla sigue pendiente. Cerrar la ventana con toma nativa pendiente pide confirmación y render-process-gone cancela la toma. El renderer desconecta puerto/nodos/contexto y detiene todos los tracks al guardar/descartar/cancelar, incluidos los fallos de getUserMedia. Build-portable copia el nuevo servicio; dist incluye los dos scripts. No se modifica un ZIP histórico ni se publica nada en esta tarea.

verify-microphone.cjs usa Chromium con dispositivo/audio de prueba, nunca el micrófono físico: valida PCM sin pérdida y silencio de salida del worklet; grabación real del grafo→IPC→FFmpeg; WAV decodificado no silencioso, ganancia50 %, formato mono48k24 y duración real; biblioteca/timeline/posición y Ctrl+Z/Y; persistencia LQTS; cancelación de ruta, descarte, permiso denegado, inserción manual posterior; PCM/tokens inválidos, colisión de archivos y retry conservador; cierre de aplicación protegido. Se inspecciona el diálogo mediante captura. Falta prueba del usuario con hardware real y sus permisos de Windows.

Voz de estudio (0.22.0): desktop/voice-studio.cjs mide el tramo del clip (audio-automation.baseChain, 48 kHz estéreo; mono se duplica con pan porque el upmix de FFmpeg baja 3 dB) y, en la misma pasada, ebur128 (I, LRA, pico). Por tramos de 2048 muestras guarda el nivel RMS y la potencia por bandas (FFT propia). El suelo de ruido es el percentil 10 del nivel; los tramos con voz superan max(suelo+10, p95−30, −70). Mide el tono como niveles de 1/3 de octava relativos a 1 kHz, comparados con LTASS (Byrne 1994). Las sibilantes se miden como el p95 de 5–9 kHz menos la mediana de 100–8000 Hz, calibradas con voz real: unos −14 normal, −7 silbante y −22 apagada; una voz principal de estudio ya acabada da −10, así que el de-esser entra por encima de −9. Recortes: rachas de 3 o más muestras ≥ 0,989. recommend(m,perfil) devuelve solo las claves MANAGED más un informe {status ok/fix/warn/info,title,detail}. Perfiles podcast, video y song.
Efectos nuevos en effects-model:
- declip → adeclip.
- voiceDeep y voiceDeepDb (estático, 6–100; 100 = sin límite) → DeepFilterNet3 antes de la cadena FFmpeg. El binario es desktop/assets/deepfilter/deep-filter.exe: deep-filter-0.5.6-x86_64-pc-windows-msvc.exe de la release oficial Rikorose/DeepFilterNet v0.5.6, sha256 75e11fa16445f560cb6b021521ddb89e89270d13b83089705d98776f58fd7915, licencia MIT o Apache-2.0 (LICENSE-*.txt al lado). Lleva el modelo dentro.
  - effects-audio.deepClean decodifica la fuente entera a 48 kHz estéreo float, la corta en trozos de 300 s (LQTAC_DEEP_PIECE para pruebas) que empiezan 2 s antes y llevan 0,2 s de silencio al final (deep-filter -D recorta la anticipación del modelo), ejecuta deep-filter -D -a <dB> y une los trozos en Node por índice de muestra. El concat de FFmpeg con inpoint desplazaba 640 muestras por costura.
  - La copia (s16 estéreo) se cachea como <hash>-dfn.wav por archivo, tamaño, fecha y límite. prepare la usa como entrada de FFmpeg y del análisis de autotune; el límite entra en el hash de la caché final. Medido: 60 s en unos 8 s; en las uniones, diferencia de −36 a −54 dB frente a una pasada continua.
  - Voz de estudio: measure añade echo.fall (percentil 95 de lo que cae el nivel en 2 tramos ≈ 85 ms, en tramos 20 dB o más sobre el ruido). Si snr ≥ 30 y fall < 14, hay eco. Calibración con la toma de micrófono: 23,3 dB (seca); con una sala sintética de RT60 0,9 s, 9,2 dB. Una sala de 0,4 s mezclada al 35 % no se distingue de la voz seca, así que solo se detecta el eco fuerte.
  - recommend: en voz hablada con ruido, voiceDeep con 100 dB (eco o snr < 20), 40 (snr < 30) o 24; ya no propone RNNoise. En Canción, el ruido sigue con afftdn y el eco usa voiceDeep a 18 dB con aviso. Prueba: verify-deepfilter.cjs (Node).
- voiceAi y voiceAiAmount (estático) → arnndn=m=rnnoise-sh.rnnn:mix. El modelo está en desktop/assets/rnnoise/sh.rnnn, de GregorR/rnnoise-models (somnolent-hogwash; según su README, sin copyright). effects-audio.prepare lo copia al directorio de caché, que es el cwd de FFmpeg, porque las opciones de filtro no admiten bien rutas de Windows.
- Bandas EQ lowMid (300 Hz) y presence (4500 Hz): lista compartida eqBands en effects-model, audio-automation, audio-live-preview, el editor animado y el panel de efectos.
Encajar con la música (0.22.0): analyze(filePath,segment,{tracks:[{id,label,pieces}],voiceGain,tuning,reference}). Las piezas tienen la forma de las de la pista guía del autotune más gain (pista × clip). La UI las calcula con LQTACVoiceStudio.backingPieces, sin eventos ni pistas silenciados. Hay un máximo de 64 piezas y 12 pistas.
- Base: un pase de FFmpeg con mixGraph (atrim/atempo/areverse/volume/adelay → amix normalize=0, apad/atrim a la duración de la voz) hacia el mismo analyser + ebur128.
- compareMix: solo usa los tramos con voz en los que la base suena (> −60 dBFS); si son menos del 30 %, la base cuenta como silent.
  - delta y relBand son la mediana de la diferencia voz − base de densidad por banda, con la ganancia de la voz aplicada.
  - backTone es el tono de la base respecto a 1 kHz.
- Calibración con «Navidad entre amigos»: la voz principal de estudio sobre sus stems da delta +4,4 dB y enmascaramiento de presencia de unos 0,4 dB, y de ahí sale STYLES (+6 / +4,5 / +3).
  - El enmascaramiento se calcula como relSpeech − relBand.presence − la presencia que ya propuso la propia voz.
  - Por encima de 3 dB, la presencia de la voz sube (x−3)·0,5 dB y se propone backingCut con el mismo valor negativo.
  - El volumen pasa a targetLufs = LUFS de la voz + estilo − delta, limitado a −30…−10, con un aviso si se sale.
- Afinación (tuning): se decodifica a 16 kHz mono la voz y cada pista por separado; pitchReport corre en un worker.
  - core.melody de la voz da las notas cantadas: rachas de 80 ms o más, con su mediana.
  - harmony() saca de la suma de las pistas el croma (FFT 8192, 65–2100 Hz, normalizado por tramo) y la afinación (media circular de los picos respecto a La 440). detectKey usa Krumhansl–Kessler; el margen se mide contra la mejor tonalidad con notas distintas, no contra su relativa.
  - Para cada pista se calcula guideScore: cobertura, coincidencia de clase de altura a menos de 0,6 st y score. La pista es guía si score ≥ 0,5 y coincidencia ≥ 0,7.
  - Calibración: la voz de estudio da 7,9 cents de mediana y la toma de micrófono 26.
  - recommend solo devuelve las claves TUNE_KEYS cuando propone autotune. Con pista guía usa range 2,5; sin ella, range 1. Si la base no está a 440 y hay guía, usa el modo contour.
- Voz de referencia: se mide con el mismo voicePass (hasta 600 s), y su tono sustituye a LTASS como objetivo. El de-esser usa su sibilancia + 2 (entre −12 y −6). Si su LRA es más de 3 por debajo de la de la voz, el ratio sube 1. Sin base, se usan sus LUFS.
- La UI añade las opciones vsTracks, vsStyle, vsTune, vsRefPick y vsCut. Cambiar pistas, afinación o referencia invalida el análisis; estilo y destino solo recalculan. El recorte de la base prepara cada evento con prepareAudioEffects antes del historyCheckpoint único (backingFx: presencia sumada a sus efectos, o efectos nuevos si estaban desactivados; se salta los que tienen una curva de presencia).
- IPC nuevo: voice-studio-reference (diálogo de archivo). Pruebas: verify-voice-match.cjs (Node, canción sintética en Sol mayor) y verify-voice-studio.cjs (base que tapa 2,5–5 kHz, recorte y deshacer).
IPC: voice-studio-analyze (resuelve el reverse igual que prepare-audio-effects), voice-studio-recommend y voice-studio-cancel. La UI está en dist/assets/voice-studio.js (window.LQTACVoiceStudio), con el botón data-action="voice-studio" en el menú de clip, solo para clips de audio. Escuchar o aplicar prepara la copia con prepareAudioEffects y la guarda en effectAudioCache; aplicar hace un único historyCheckpoint. Prueba: verify-voice-studio.cjs.

Puntos de envolvente (0.22.0): drawEnvelope dibuja los puntos como span HTML (.envelope-handle-hit 14 px con .envelope-handle 7 px dentro) posicionados en % sobre .envelope-layer, no como circle del SVG: el SVG usa viewBox 640x46 con preserveAspectRatio none y se estira al ancho de la pista, por lo que los círculos salían como elipses enormes al hacer zoom. La línea sigue en el SVG (vector-effect non-scaling-stroke). verify-envelope-menu.cjs comprueba que el punto mide 7x7 px también con la pista 6 veces más ancha.

Copiar/pegar efectos (0.22.0): botones copy-fx/paste-fx en clipContextMenu (index.html). fxClipboard={kind,name,duration,fx:{video?,audio}} con copia profunda de clipEffectsState; vídeo copia videoFx+audioFx, audio solo audioFx; subtítulos ocultan las opciones (también el menú de pista). Pegar actúa sobre selectedTimelineClips del mismo kind, reescala animation proporcionalmente a la duración destino (como los presets), conserva del destino CLIP_BOUND_FX (stabilize, shapeMask, tracking, chromaProMatte) y si chromaZone 'pro' queda sin análisis pasa a 'people'. Valida todo antes de un único historyCheckpoint. window.LQTACClipFx {copy,paste,clipboard}. Prueba: verify-clip-fx-copy.cjs (Electron): reescalado a 2 s, sustitución, multi-clip, un undo, tipo distinto bloqueado, datos ligados al clip y menú de pista.

Grabar sobre el proyecto (0.22.0): casillas #micFromCursor y #micPlayProject más #micLatency (ms), guardadas en localStorage 'lqtac.micOptions'. startTimelinePlayback(fromStart, at) acepta una posición fija que no se recoloca por rango ni por final de proyecto. start() tras elegir ruta llama startTimelinePlayback(false,posición), espera a que timelineTime avance (máx. 8 s) y entonces envía 'start' al worklet; s.startedAt=timelineTime real y s.takeAt=startedAt−latencia. insert() usa s.takeAt; si es negativo coloca en 0 con sourceOffsetSeconds=−takeAt. haltProject() para la reproducción y vuelve el cursor a s.playFrom en stop/discard/close/errores. verify-microphone.cjs añade cuatro tomas sobre una base: cursor+reproducción+50 ms, posición escrita, compensación que recorta y sin reproducción, más las preferencias guardadas.

Roadmap acordado: cámara implementada en la fase siguiente descrita al inicio; pantalla con audio opcional, autoguardado/recuperación y mezclador con medidores de pista/máster pendientes. No se incluyen en esta fase pausa de toma, grabación multipista simultánea, overdub sincronizado ni ajuste de latencia. Los temporales de una caída brusca no tienen un flujo de recuperación soportado todavía. El usuario ha validado la grabación real de micrófono el 24/10/2026.

## Empaquetado local 0.13.0 — comparación de peso

Resultado medido: ZIP 0.12.0 = 628469244 bytes (628,47 MB / 599,35 MiB). ZIP local 0.13.0 = 1177942111 bytes (1177,94 MB / 1123,37 MiB). Incremento = 549472867 bytes (549,47 MB / 524,02 MiB), +87,43 %. Dentro del ZIP nuevo los recursos del modelo Faster comprimen a 445908106 bytes y su runtime/avisos/documentación a 103229468 bytes; el resto del incremento corresponde principalmente a metadatos ZIP. Carpeta extraída: 1690244267 bytes en 1052 archivos. SHA-256 e94a639493bfa63d09c8195340435fcfe63eab4bb30f8a9212a7efde571ed7d3. verify-portable-runtime confirma ambos motores ejecutando reconocimiento español desde el paquete, hashes de modelos/UI, motor por defecto y funciones de karaoke/proyecto. No se ha subido a GitHub.

Nuevo portable sin sobrescribir históricos y sin publicación remota. Mantiene las dos familias Small en sus formatos respectivos (GGML y CT2) y el runtime Faster congelado. La medición se compara con el ZIP publicado 0.12.0 de 628469244 bytes. No se modifican VAD ni parámetros de reconocimiento en este empaquetado. verify-portable-runtime valida versión contra portable-package.json, hashes de recursos y modelos, rutas internas y ejecución del motor predeterminado.

## Selección de motor ASR — desarrollo posterior a 0.12.0

subtitles-service.status devuelve engines y defaultEngine=faster-int8; conserva exe/model de whisper.cpp como campos heredados. transcribe recibe engine=faster-int8|whisper-cpp (omitirlo selecciona Faster), valida disponibilidad antes de preparar audio y mantiene la mezcla temporal, FX, offsets, duración, origen y cancelación compartidos. No hay fallback silencioso. Faster usa su EXE onedir y un modelo CT2 Small local; whisper.cpp conserva su invocación original. El worker fuerza CPU INT8, 1 worker, hasta 8 hilos, beam/best_of 5, temperatura 0 sin VAD ni word_timestamps. Exporta SRT; el servicio conserva la conversión a tiempos absolutos. stdout JSONL comunica progreso sin exponer la letra y se analiza con búfer acotado.

tools/setup-faster-whisper.ps1 produce el motor Windows x64 con PyInstaller 6.16.0, faster-whisper 1.2.1, CTranslate2 4.8.3 y PyAV 16.1.0. Fija y verifica cuatro hashes del modelo Systran, permite reutilizar solo modelo verificado/entorno de desarrollo y no sobrescribe motores existentes. collect-faster-licenses.py conserva avisos disponibles y manifiesto de versiones/hash fuente. bin y models de Faster se excluyen de Git; build-portable.ps1 exige el motor principal y copia toda la carpeta faster, incluidos DLL, Python congelado, recursos, modelo y licencias. El usuario no necesita el Python ni el venv de construcción. No se publica ni sustituye un portable durante esta implementación.

La UI ofrece selector explícito, Faster por defecto en cada apertura, estado de disponibilidad, bloqueo durante reconocimiento y nombre de pista con motor utilizado. verify-subtitle-engines.cjs verifica reconocimiento español real por UI/IPC con ambos motores, origen de timeline, etiquetas, selección, cancelación con el worker activo, motor inexistente/no instalado y alternativa disponible. La selección no se guarda dentro del proyecto ni se utiliza para cambiar el comportamiento de Karaoke.

Validación adicional: copia independiente del motor y modelo en una carpeta temporal sin Python en PATH, con PYTHONHOME/PYTHONPATH vacíos, audio con «ñ» en el nombre y language=auto transcrita correctamente. verify-subtitles.cjs pasa también reconocimiento español por el motor predeterminado, cancelación, audio en pista heredada de vídeo, SRT/LQTS y píxeles de subtítulos en MP4 real. El build comprueba recursos Faster y que worker_sha256 corresponda al fuente actual antes de incluir el EXE, para no empaquetar una compilación obsoleta.

## Snapshot de publicación 0.12.0 — 24/10/2026

Validación del respaldo: verify-new-project, verify-karaoke-partial, verify-track-karaoke-sync, verify-karaoke-syllables, verify-project, verify-work, verify-vegas y verify-layout completados. verify-portable-runtime confirma recursos/código con SHA-256, versión 0.12.0, Nuevo proyecto, modelo silábico y continuación parcial empaquetados, FFmpeg local, modelo Small esperado y transcripción española offline real con el motor incluido. ZIP: 628469244 bytes; SHA-256 b43191167a02ecb6e7f09218651cbd2ba46af077e79f1a79ff5412c3e96ebba8. No es una prueba física en un segundo equipo.

Respaldo solicitado antes de cualquier cambio de motor ASR. Incluye todas las funciones locales de Nuevo proyecto y Karaoke por palabras/sílabas, edición de segmentos, aplicación parcial y reanudación LQTS. Las referencias históricas a cambios «locales sin publicar» de las secciones siguientes quedan incluidas en esta publicación. Se conserva whisper.cpp v1.9.2 y ggml-small.bin verificado; faster-whisper solo fue comparado documentalmente, no instalado. El ZIP incluye Electron, FFmpeg, motor/modelo Whisper, Shapes, recursos y manual. El código fuente no incluye modelos ni node_modules: se preparan con las instrucciones existentes.

## Karaoke — implementación local, sin nueva publicación

### Sincronización continua de pista

#### Unidades silábicas

El sincronizador añade options {mode: word|syllable, parts: bloques → palabras → segmentos}. flatten/plan/checkpoint/resume reciben estas opciones; los checkpoints v1 sin mode siguen interpretándose como word y conservan su huella anterior. En modo syllable cada marca corresponde a un segmento del texto original. La sugerencia splitSyllables es una heurística local conservadora orientada al español, corregible manualmente; validateParts exige concatenación exacta por palabra. No usa dependencias, red ni reconocimiento automático del canto.

subtitleStyle.karaoke.syllables {parts,marks} guarda límites y tiempos canónicos completos o parciales. Al completar un bloque también se agregan sus tiempos por palabra en words. progress usa las marcas silábicas y los anchos de prefijos medidos por Canvas para recortar el resaltado dentro de cada palabra; el texto original y sus saltos de línea se mantienen. El renderer compartido cubre monitor y exportación. El editor individual conserva syllables cuando solo cambia estilo; editar tiempos/palabras allí los sustituye por su edición de palabras y hace obsoleta la continuación anterior.

El selector y la separación trabajan en borrador, pausan escucha al cambiar y piden confirmación si hay marcas. La separación editada sin validar bloquea escuchar/aplicar para no usar límites antiguos inadvertidamente. Los metadatos silábicos se validan al abrir/guardar LQTS y forman parte de la huella de continuación. verify-karaoke-syllables.cjs prueba sugerencia y división manual para el canto, rechazo de cambios de texto, teclado, aplicación parcial dentro de palabra, reapertura LQTS, cambio de modo cancelado, completar/undo/redo y evolución del color dentro de una misma palabra en MP4 realmente codificado.

track-karaoke-sync.js añade un menú contextmenu a K y un diálogo modal de sincronización global. Conserva referencias y copia de los eventos subtitle; aplana palabras según startSeconds mediante karaoke-sync-model.js. Las marcas keydown/keyup de Space usan timelineTime (el reloj del reproductor real), no un temporizador independiente. Ignora repeat; captura Space para no activar el transporte general; suspende marcado al pausar/buscar/blur y limpia listeners/rAF/inert al cerrar. La letra visible es una ventana acotada alrededor del cursor, no un DOM de miles de palabras.

El modelo puro plan valida marcas, orden, duraciones, límite de una semana y compensación ±1 segundo antes de modificar. Acepta cualquier prefijo no vacío de palabras confirmadas. Los bloques completos se recomponen con tiempos relativos y offset cero; el último bloque parcial conserva sus words originales y guarda syncMarks canónicas, ampliando sus límites si hace falta. progress usa syncMarks mientras existen y no resalta palabras pendientes del bloque parcial. Los bloques no empezados quedan intactos.

Cada aplicación crea un único checkpoint de historial y guarda track.karaokeSync {version:1, order, marks, signature}. order conserva el orden original de la letra aunque los primeros clips se retimen más allá de los pendientes. marks son tiempos absolutos ya compensados; signature es una huella de consistencia de texto/intervalos/datos de tiempos de los bloques (no criptográfica). resume comprueba forma y huella antes de retomar el prefijo. Cambios de texto/tiempos invalidan continuación sin borrar efectos; cambios solo de modo/color no. El checkpoint y syncMarks se validan y persisten en LQTS, incluyendo undo/redo. Restore desactiva explícitamente la herencia K de createTimelineClip para no modificar bloques pendientes al abrir el archivo. El editor individual conserva syncMarks si solo cambia estilo, pero las descarta al cambiar palabras o tiempos.

verify-karaoke-partial.cjs cubre aplicación desde una palabra, bloque incompleto, render confirmado, pendientes intactos, guardado/reapertura real de LQTS y continuación dentro de bloque, orden estable tras retiming, sucesivas aplicaciones hasta completar sin duplicar compensación, undo/redo y metadatos inválidos/obsoletos. La escucha se retoma un segundo antes de la última marca. Solo lo aplicado y posteriormente guardado a LQTS sobrevive al cierre; el borrador no tiene autoguardado.

verify-track-karaoke-sync.cjs prueba menú derecho, audio local real, retención/liberación de Espacio y repeat, paso continuo entre tres bloques, repetición de palabra, pérdida de foco, cancelación sin mutar, compensación, aplicación atómica, undo/redo y persistencia LQTS. También valida rechazo de marcas incompletas, solapadas o desplazadas a tiempo negativo.

Botón K de pista: cabecera exclusiva de subtitle, adyacente a M, acción delegada que no abre propiedades. subtitle-model.karaokeStyle activa/desactiva conservando words/color/offset y lastMode. toggleTrackKaraoke prepara y valida todos los estilos antes de modificar, registra una sola entrada de historial y renderiza. syncTrackKaraoke deriva estado true/false/mixed de los clips; karaokeEnabled boolean opcional de pista persiste el valor por defecto para nuevos bloques sin configuración propia, incluso con pista vacía. Restaurar no sobreescribe estilos explícitos. verify-track-karaoke.cjs comprueba 120 bloques, ajustes manuales intactos, alternancia, Ctrl+Z/Y, cabeceras, herencia y persistencia LQTS.

- subtitleStyle.karaoke opcional: {mode: normal|word|progressive, color: hexadecimal, offset: segundos, words: [{start,end}]}. Tiempos canónicos relativos al origen del texto; offset conserva la fase al recortar/dividir. No cambia la versión base del contenedor LQTS. Los proyectos antiguos sin karaoke siguen funcionando; aplicaciones antiguas ignorarán el efecto.
- subtitle-model valida cantidad de palabras, colores, orden, duración y límites; exporta seedWords, progress y shiftedStyle. draw recibe tiempo absoluto y dibuja el texto pendiente más un relleno recortado por palabra. Misma función Canvas para editor, monitor y captura de exportación. Sin dependencias externas ni servicio online.
- karaoke-editor.js amplía el editor existente con modo/color, escucha del proyecto, seek, marcado de entradas, tabla y barras de tiempos con drag de segmento y extremos. Mantiene borrador hasta Aplicar y detiene escucha al cerrar; cancelar descarta cambios. Las palabras se distribuyen uniformemente como guía y se resetean cuando cambia la secuencia del texto. No hay alineador forzado ni detección automática de notas/compás/canto.
- beginClipTrim toma una copia inicial del estilo y aplica shiftedStyle(delta) solo al extremo inicial; splitSelectedClips desplaza el estilo de la mitad derecha. La persistencia y copiar/pegar aprovechan subtitleStyle existente. SRT degrada deliberadamente a subtítulo normal.
- verify-karaoke.cjs valida modelo, controles, escucha real de pista local, marcado, drag, historial, recorte/división, persistencia LQTS y evolución de píxeles coloreados en MP4 real. verify-subtitles y verify-new-project pasan como regresiones. El portable 0.11.0 publicado no incluye todavía Karaoke ni Nuevo proyecto.

## Nuevo proyecto

Archivo/Nuevo y Ctrl+N ejecutan newLqts: confirmación nativa de tres opciones mediante confirm-new-project, guardado cancelable con resultado booleano, restoreProject de un documento vacío y reset-project-path para desligar el archivo anterior. Reutiliza la limpieza de reproductores y composición existente y reinicia historial/clipboard. verify-new-project.cjs valida cancelación, cancelación del guardado, guardar antes de limpiar, pistas/biblioteca/cabezal vacíos, primer guardado en ruta distinta sin alterar el documento anterior, menú y atajo. Cambio local posterior a la publicación 0.11.0; no está incluido en ese portable histórico.

Validación de publicación 0.11.0: verify-project, verify-work, verify-vegas y verify-layout completados. verify-subtitles incluye transcripción española real offline en pistas de audio y pistas mixtas heredadas. verify-portable-runtime comprueba hashes del código empaquetado, FFmpeg local, modelo Whisper small con SHA-256 esperado y transcripción real usando exclusivamente el motor del portable.

La inserción de audio independiente ya no conserva un destino de tipo vídeo. La enumeración de fuentes y subtitles-service filtran por clip.kind audio y filePath, conservando los índices originales para la selección individual. Esto permite recuperar pistas mixtas heredadas sin modificar el proyecto: la copia temporal de reconocimiento se normaliza a audio y descarta eventos no sonoros y envolventes de opacidad. verify-subtitles.cjs cubre reconocimiento real de voz en pista de audio y pista heredada de vídeo, selección e inserción de audio independiente.

## Publicación portable 0.15.0

Paquete completo Windows x64 con los dos motores ASR offline, Toolbox, controles de velocidad/repetición/inversión y vistas reales del timeline. Validación del runtime empaquetado: lqtac-portable-check-4136; hashes de módulos nuevos comparados con fuente y CRC del ZIP íntegro.


### Renderizado horizontal, vertical y cuadrado
El selector de resolución muestra dimensiones y proporción, agrupadas por orientación. MP4, WebM y GIF admiten 16:9 (640×360, 1280×720, 1920×1080), 9:16 (360×640, 720×1280, 1080×1920), 4:5 (1080×1350), 1:1 (1080×1080), 4:3 (1440×1080) y 3:4 (1080×1440). El motor valida parejas de dimensiones completas. Se conserva el encuadre Pan/Crop del proyecto; cambiar resolución no reencuadra automáticamente cada clip.
Validación: desktop/verify-render-formats.cjs prueba la composición y codificación/decodificación real en cuatro proporciones, las diez etiquetas y el rechazo de dimensiones no admitidas.

### Icono de cámara
Arte maestro: desktop/assets/app-icon-source.png. Conversión mediante tools/build-icon.cjs a lqtac-studio.ico y lqtac-studio.png; estos nombres mantienen las referencias existentes del lanzador, BrowserWindow y asociación LQTS. No modifica portables históricos.
El PNG maestro conserva alfa real. build-icon.cjs propaga transparencia al canal alfa y máscara AND del ICO multirresolución.

Windows taskbar: BrowserWindow.setAppDetails usa taskbarDetails(integrationConfig), AppUserModelID LQTAC.Studio y relaunchCommand al lanzador con ruta de aplicación. prepare-runtime y build-portable incorporan el ICO al motor además del launcher. Validación: verify-taskbar-icon.cjs abre la aplicación y comprueba que Windows acepta los metadatos. No se alteran los anclajes del usuario ni portables históricos.


### Cinema Studio by LQTAC 0.19.0
Nueva identidad de aplicación y lanzador Cinema Studio.exe, símbolo de pistas y reproducción con alfa. Ayuda > Manual de usuario abre el PDF local de versión más reciente; Ayuda > Acerca de… muestra nombre, descripción y versión desde los metadatos. Se conservan el esquema LQTS (format LQTAC Studio), AppUserModelID LQTAC.Studio y el perfil local previo para mantener proyectos, ajustes e identidad de Windows. Los nuevos portables incluyen branding.cjs y el manual de Cinema Studio. La caché de anclajes antiguos de Windows puede requerir volver a anclar.

Validación 0.19.0: verify-branding.cjs comprueba la cabecera, identidad de Windows, versión del proceso, apertura/cierre de Acerca de…, y que el manual seleccionado desde Ayuda es Cinema Studio 0.19.0. Manual de 30 páginas revisado con portada nueva y capturas de la interfaz y Acerca de…. Conservado lanzador local LQTAC Studio.exe como alias con nuevo icono para accesos previos. No se ha sustituido ningún portable histórico.
Marca gráfica de firma: dist/assets/lqtac-wordmark.png, referencia visual suministrada por el usuario sin Solutions. Se conserva el icono de Cinema Studio para EXE y barra de tareas.
Ajustada jerarquía visual de la firma LQTAC en cabecera, Acerca de y manual; marca gráfica y proporciones conservadas.

Validación portable 0.19.0: verify-portable-branding.cjs comprueba metadatos, identidad Windows estable, relanzamiento a Cinema Studio.exe, tamaño de firma (44/64px), Acerca de y PDF local del paquete. verify-portable-runtime.cjs actualizado al nuevo nombre del ejecutable y superado. Informe de integridad local .openai/cinema019-portable-verified.json.


### 0.19.1: icono de barra de tareas
Cinema Studio usa AppUserModelID LQTAC.CinemaStudio, independiente del identificador heredado. El icono de relanzamiento se copia a brand-icons dentro del perfil con nombre SHA-256 de su contenido para evitar reutilizar la ruta de un icono anterior. El perfil y los proyectos se conservan. Los anclajes antiguos de otras versiones deben sustituirse por el de la versión corregida.
Menu.setApplicationMenu(null) antes de crear la ventana y mainWindow.removeMenu() evitan el menú estándar de Electron, incluso mediante Alt. Verificación específica verify-no-native-menu.cjs superada.

### Lanzador estable independiente de versión

`tools/CinemaStudioStableLauncher.cs` genera un WinExe con el icono oficial. Instalado como `Documentos\Cinema Studio\Cinema Studio.exe`, enumera solo carpetas hermanas `Cinema_Studio_*_Windows_x64_Portable`, lee `resources/app/package.json` y elige la versión `System.Version` más alta. `current-portable.txt` cubre ubicaciones renombradas; una ruta apuntada antigua nunca gana a una versión superior encontrada. Los argumentos, incluidos proyectos LQTS, se reenvían con escapado Windows. `--resolve-file` existe exclusivamente para verificación sin abrir la interfaz.

`windows-integration.ensureStableLauncher` copia el binario incluido, actualiza el puntero al portable que arranca y devuelve su ruta. `taskbarDetails` usa ese ejecutable sin incluir `appDirectory`, de modo que el comando anclado no contiene `0.19.1`, `0.19.2` ni versiones futuras. Si la preparación falla, se conserva el relanzamiento directo anterior. El build recompila el binario antes de copiar `desktop/assets`.

`desktop/verify-stable-launcher.cjs` valida selección 0.19.1/0.19.2/0.20.0, puntero renombrado 0.21.0, recuperación cuando desaparece, autocopia, hash, AppUserModelID y comando sin versión. Windows exige desanclar una vez cualquier entrada Taskband antigua; no se modifica directamente ese registro binario no documentado.


### Imágenes fijas en pistas de vídeo (0.19.2)
Arrastra PNG, JPG/JPEG, BMP, WebP, TIF/TIFF desde Windows, Explorer o la biblioteca a una pista de vídeo. Se inserta un clip fijo de 5 segundos, ajustable por sus extremos, y se añade el archivo a Project Media si aún no existe. Se mantiene la referencia al original. Admite previsualización, FX, Pan/Crop, guardado LQTS y renderizado. TIFF usa el primer fotograma decodificado con FFmpeg local. La operación se deshace junto con el alta en biblioteca. Validado con verify-still-images.cjs mediante arrastre de archivo local y biblioteca, deduplicación, PNG/TIFF, reproducción, LQTS y MP4.

### Acceso contextual a envolventes

El menú contextual de un clip conserva simultáneamente `contextClip` y su `contextTrack`. Esto devuelve el acceso directo a la envolvente sin interferir con Propiedades del evento, invertir, agrupar, desagrupar, eliminar evento ni eliminar pista. El botón se muestra solo para pistas `video` y `audio`, con textos **Añadir/Ocultar línea de transparencia** y **Añadir/Ocultar línea de volumen**. Sigue disponible al pulsar en la zona vacía o en la cabecera de la pista. `subtitle` queda excluido.

No cambia el modelo LQTS ni el motor de composición: `envelopeVisible` y `envelope` continúan guardándose por pista, y `envelopeValue` sigue alimentando opacidad y ganancia reales. `desktop/verify-envelope-menu.cjs` valida menú desde clips de vídeo/audio, exclusión de subtítulos, alternancia desde pista y persistencia de puntos. Regresiones superadas: `verify-event-properties-menu.cjs` y `verify-timeline-tools.cjs`.

El menú compartido incorpora `add-envelope-point` y guarda `contextEnvelopeTime` a partir de la coordenada de apertura. `addEnvelopePointAt` crea o selecciona el punto, conserva el valor interpolado, muestra la envolvente y registra una única entrada de historial. Se ofrece desde eventos y espacio libre de pistas audio/vídeo, pero no desde cabeceras ni subtítulos.

`drawEnvelope` separa representación e interacción: círculo visible de radio 3, `envelope-handle-hit` transparente de radio 8 y `envelope-line-hit` de 14 px. El hover usa cursor SVG cian y realce amarillo de la línea mediante `:has`, sin alterar el color funcional en reposo. `verify-envelope-menu.cjs` usa eventos nativos de ratón para validar menú en cualquier punto, alta con línea oculta, tiempo, tamaños, cursor, hover, arrastre de puntos/segmentos y persistencia.

### Estado dinámico del timeline

Se sustituyen los textos fijos `Selección: 00:12` y `Zoom: 78%` por nodos de estado enlazados a `timelineTime`, `selectedTimelineClips`, `lqtacRenderRange`, `timelineZoom` y la herramienta Snap. `renderTimelineTime` actualiza el código de tiempo, `applyTimelineSelection` calcula el intervalo de los eventos seleccionados, `refreshRange` da prioridad al tramo de render y `updateTimelineViewport` publica el zoom real. No cambia el formato LQTS.

`desktop/verify-timeline-status.cjs` valida posición por cabezal y transporte, duración de selección, tramo de render, zoom por control y estado Snap tanto desde fuente como desde portable.

La regla distingue el gesto por umbral de cuatro píxeles: clic sin arrastre ejecuta `renderTimelineAt(anchor)`; arrastre crea `lqtacRenderRange` sin exigir Mayús. Los tiradores `data-bound` conservan su ajuste y el cabezal se excluye del manejador de rango para mantener su arrastre independiente. `verify-timeline-status.cjs` cubre clic y arrastre sin modificador; `verify-timeline-tools.cjs` conserva selección, cancelación, render, Ctrl+Supr, historial y persistencia.

`#rangeEndPlayhead` representa el punto de salida con color ámbar, etiqueta de fotogramas y un `data-bound=end` ampliado para arrastre. La línea derecha del tramo usa el mismo color; el relleno y el inicio permanecen cian. `activePlaybackRange` limita `startTimelinePlayback` y `advanceTimeline`: reinicia en `range.start` cuando procede y detiene exactamente en `range.end`. El render continúa usando el mismo `lqtacRenderRange`, sin duplicar estado ni cambiar LQTS. La prueba verifica arrastre del segundo cabezal, reproducción desde inicio, parada en salida, render activo y retirada del marcador al limpiar el tramo.
# Integración MCP local · 0.22.0

Los botones de `#mcpDialog` tienen colores de fondo y texto explícitos en `mcp-controls.js` para evitar el fondo claro nativo con texto heredado claro.

Se añaden `desktop/mcp-tools.cjs`, `mcp-server.cjs`, `mcp-bridge.cjs`, `mcp-edit.cjs` y `dist/assets/mcp-controls.js`. Transporte MCP stdio con el Node incluido en Electron; puente privado autenticado en loopback, habilitación persistente por usuario y contrato cerrado de 16 herramientas. Los clientes no ejecutan JavaScript arbitrario. Edición por snapshots validados, revisión de contenido y un único checkpoint de historial por lote. Render usa el compositor original mediante un ticket de destino de un solo uso y el motor FFmpeg existente. Durante render se bloquea la edición interactiva. Trabajos y cancelación se consultan por herramientas MCP.

`build-portable.ps1` incluye los cuatro módulos y `Cinema Studio MCP.bat`; `dist` incorpora automáticamente el adaptador visual. Documentación completa, configuración, operaciones y límites: [docs/MCP.md](docs/MCP.md). Prueba E2E con cliente stdio y medios generados: `desktop/verify-mcp.cjs`, con argumento opcional de portable.

## Corrección de alfa en el monitor · 17/11/2026

En `dist/index.html`, `.preview-media` tenía `background:#000`. Cada `workCanvas` del monitor usa esa clase y su fondo CSS negro cubría las pistas inferiores incluso cuando los píxeles del PNG o del efecto Croma eran transparentes. La captura MCP del montaje compone los canvases por píxel y por eso mostraba el resultado correcto; la discrepancia era exclusiva del monitor en vivo. Se cambió el fondo de `.preview-media` a `transparent` en la fuente y en la copia local del portable 0.22.0. El monitor base conserva su fondo negro.

Validación manual con «Dulce Navidad» a 1,22 s: antes se veía el título sobre negro; al silenciar V2 aparecía V1; tras reiniciar el portable con el cambio se ven simultáneamente título y plaza de Aranjuez. El PNG en V2 tiene alfa RGBA y coincide por SHA-256 con el asset original. No cambia el proyecto LQTS ni el motor de exportación.

## Destello puntual con haz y selección visual · 17/11/2026

`effects-model.js` añade `flareBeam` (0–2) y `flareBeamLength` (0,1–1,5), ambos con valores iniciales compatibles con los proyectos previos. `effects-video.js` suma brazos horizontales, verticales y diagonales al destello existente, centrados en `flareX/Y`, con atenuación radial. El alfa de la luz resultante continúa pasando por `lightA`, de modo que el haz funciona sobre PNG transparentes.

`effect-editor.js` muestra un selector visual para Destello de lente y Rayos de luz. Invierte la transformación de `LQTACWork.drawCrop` para convertir el clic sobre la vista previa a coordenadas de la fuente, incluyendo zoom, traslación y giro de Pan/Crop. El selector escribe X/Y del destello y del origen de rayos juntos; las curvas existentes reciben un punto en el tiempo actual. El editor de Destello también expone controles de Rayos de luz. `effect-presets.js` añade **Estrella con haz puntual**.

`desktop/verify-vfx-pack1.cjs` supera la prueba de efecto visible, límites de parámetros, controles del editor y selección del punto. Validación manual: cruz sobre la estrella del PNG, destello y haz visibles durante el movimiento Pan/Crop en «Dulce Navidad», con V1 visible debajo. El efecto no rastrea objetos que se muevan dentro de la fuente; se animan las coordenadas para esos casos. El cambio está copiado a la instalación local del portable 0.22.0.


# MCP ampliado y zona de captura · 0.23.0

- **Zona de captura:** `LQTACScreenCapture.normalizeRegion` (fracciones 0–1, `null` = fuente completa). `prepare({…,region})` recorta en el canvas compositor (`drawImage` con rectángulo de origen; tamaños pares ≥ 16 px), de modo que el `MediaRecorder`, los snapshots y la cámara integrada usan la zona. La captura expone `setRegion`, `region()` y `fullFrame()`. En `camera-controls.js`: `showRegion`, `setRegion` (solo con estado `ready`) y `pickRegion` (overlay `.region-picker` dentro de `#cameraDialog`; `oncancel` cierra primero el selector). `s.region` sobrevive a `release()` y se reaplica al preparar.
- **Automatización de grabación:** `s.automation.start/control` dentro de `openCameraRecorder` y `window.LQTACRecorderAutomation` (status/start/control). El destino `.webm` llega como `automationTicket` en `cameraRecordingStart`; `main.cjs` lo canjea con `takeRecordingTicket` (un uso, 120 s) en lugar de `cameraDestination()`. Tras `stop` se cierra el panel si la toma se guardó.
- **Acceso a la interfaz:** `dist/assets/automation-ui.js` amplía `window.CinemaAutomation` con `uiSnapshot`, `uiAction`, `recordStatus`, `recordStart`, `recordControl` y `devices`. Refs: `command:<id>` (studioCommands), `#id`, `ui:N` (`data-ui-ref`), `clip:<pista>:<índice>`, `track:<pista>`, `css:<selector>`. `BLOCKED` = `#mcpDialog,#cameraDialog,#microphoneDialog,[data-capture],[data-mcp-control]` (los docks de grabación llevan ahora `data-capture`). Durante cada acción, `confirm/alert/prompt` se sustituyen y se restauran al terminar.
- **Diálogos nativos:** `main.cjs` envuelve `dialog.showOpenDialog/showSaveDialog/showMessageBox`; `automationDialogAnswers` guarda respuestas de un uso (60 s) que el bridge encola (`queueDialog`) antes de `uiAction` y borra (`clearDialogs`) al terminar. Los cuadros cuyo título empieza por «Permitir» nunca se contestan.
- **Bridge:** nuevas opciones `authorizeRecording`, `queueDialog`, `clearDialogs`, `captureSources` (desktopCapturer + `screen.getAllDisplays()` → `pixelWidth/pixelHeight`) y `captureThumbnail`. `recordingAllowed` se guarda en `settings.json` (`{enabled,recording}`) y se cambia por IPC `mcp-recording` (solo desde el panel). Las herramientas `cinema_ui_*` y `cinema_record_control` no pasan por `idle()`; `cinema_record_start` sí. `cinema_status` añade `recordingAllowed` y `recording`.
- **Servidor stdio:** acepta llamadas tras `initialize` aunque aún no haya llegado `notifications/initialized`, y responde con listas vacías a `resources/list`, `resources/templates/list` y `prompts/list`. `serverInfo.version` 1.1.0.
- **Clientes:** `desktop/mcp-clients.cjs` genera el comando de Claude Code, el JSON para Claude Desktop/.mcp.json (`type: stdio`) y el TOML de Codex (cadenas literales para rutas de Windows). `mcp-enable` escribe `mcp-client.json`, `codex-config.toml` y `claude-code.txt`. Añadido a la lista de `build-portable.ps1`.
- Pruebas: `verify-mcp.cjs`, `verify-screen-region.cjs`. Ver `docs/MCP.md`.

# Paquetes de contenido · 0.24.0

- **Formato (`desktop/pack-format.cjs`):** un `.lqpack` es un JSON UTF-8:

  ```
  {format:'LQTAC Pack',formatVersion:1,manifest,files:{ruta:base64},signature:{key,algorithm:'ed25519',value}}
  ```

  - **Bytes firmados:** `'LQTAC Pack v1\n' + canonical(manifest) + '\n'`, seguido de una línea `ruta sha256` por archivo, ordenadas por ruta.
  - **`verify()`:** comprueba la clave (`signature.key` son los 16 primeros caracteres hexadecimales del SHA-256 del SPKI DER), luego la firma Ed25519 y después llama a `validateManifest()`.
- **Manifiesto:** `id` (por ejemplo `lqtac.navidad`), `name`, `version` (x.y.z), `author`, `description`, `minAppVersion`, `cover` y `content`, que contiene `subtitleFrames`, `titles`, `images`, `masks` y `presets`.
  - **Archivos:** solo PNG o JPEG; se comprueban la cabecera y el tamaño (hasta 8192 px), y los marcos tienen que ser PNG. Las rutas no admiten `..` y todos los archivos tienen que estar referenciados.
  - **Validación del contenido:** los rótulos se validan con `generator-model.js` y los estilos con `subtitle-model.js`; las máscaras y los presets, con sus rangos.
  - **Límites:** 20 MB por archivo, 200 MB por paquete y 500 elementos por lista.
- **Claves:** `desktop/pack-keys.cjs` contiene las claves públicas de confianza. La privada nunca está en el repositorio. En desarrollo (`!app.isPackaged`) se acepta además `LQTAC_PACK_TEST_PUBLIC_KEY` para las pruebas.
- **Almacén (`desktop/packs-store.cjs`):**
  - Estructura: `userData/packs/<id>/{manifest.json,install.json,files/…}`, más `packs/state.json` con la lista `disabled`.
  - La instalación verifica antes de escribir, escribe en una carpeta temporal y la intercambia por la anterior.
  - `asset(id,file)` devuelve una data URL, para que el lienzo de exportación no quede «tainted».
- **IPC (`main.cjs`, `preload.cjs`):**
  - `packs-list`.
  - `packs-install`: con selector o con ruta. Pide confirmación nativa con un resumen y la versión; si falla, muestra el error y lo devuelve como `{error}`.
  - `packs-remove` (con confirmación), `packs-enable` y `pack-asset`.
  - Evento `packs-changed`.
  - Apertura desde el shell: `windowsIntegration.packArgument` en el arranque y en `second-instance`, que llama a `queueShellPack`.
  - `windows-association.ps1` registra `.lqpack` → `LQTACStudio.Pack.1`, sin pisar una elección del usuario.
- **Editor (`dist/assets/packs.js`):**
  - `window.LQTACPacks` expone `refresh`, `ready`, `list`, `frame`, `frameDefinition`, `frameOptions`, `templateOptions`, `imageOptions`, `buildTitle`, `imageSync`, `imageFor`, `preload`, `presets`, `masks`, `onChange` y `open`.
  - Las imágenes de los marcos activos se decodifican al cargar, porque el dibujo de subtítulos es síncrono.
  - Las máscaras de paquete se cargan inyectando el archivo en `#maskFileInput`, así siguen el camino normal (`save-transition-mask`).
  - Menú: Opciones → Paquetes… (`data-packs="open"`).
- **Subtítulos:** `subtitleStyle.frame = {pack,id,opacity?}`, validado en `subtitle-model.js`. `draw()`:
  1. resuelve el marco con `LQTACPacks.frame`;
  2. calcula el bloque de texto: ancho máximo de línea y alto desde `y−(n−1)·1.2f−1.02f` hasta `y+0.06f` (`textBaseline` es bottom);
  3. añade `padding` en em, o usa `width` si `fit` es `'wide'`;
  4. pinta un nine-slice con esquinas de `slice·alto/1080·scale`, limitadas al tamaño del marco.

  `fade` atenúa marco y texto al principio y al final del bloque. En `subtitles-controls.js`, `#subFrameRow` (con `#subFrame` y `#subFrameOpacity`) es una fila propia que se coloca tras `#subPreview` después de `installKaraokeEditor`, porque este pliega la rejilla de estilo en un `<details>`; `#subApplyAll` es la casilla de toda la pista. En `packs.js`, `openWorkControls` se envuelve para las pistas de subtítulos: añade `#trackFrameBox` (`#trackFrame`, `#trackFrameOpacity`, `#trackFrameStyle`) y, tras el submit original (mismo `historyCheckpoint`), aplica el marco a todos los bloques solo si se cambió algo; «Varios marcos · no cambiar» deja la pista como está; este último copia font, size, color, outline, stroke, x, y y frame, y conserva texto, tiempos y karaoke.
- **Rótulos:** nuevo objeto `{type:'image',asset:'<pack>:<ruta>',left,top,width,height,…}` (patrón `ASSET` en `generator-model.js`).
  - El Fabric incluido no trae clase de imagen. `imageObject()` es un `Rect` con `lq.asset` y un `_render` que pinta `LQTACPacks.imageSync(asset)`, o un rectángulo discontinuo si falta el paquete.
  - `serialize()` lo vuelve a escribir como `image`.
  - `scene()` y `edit()` precargan las imágenes. La plantilla solo espera si contiene imágenes, para que el resto se siga aplicando de forma síncrona.
  - Selector `#genAddImage` en la barra de objetos.
- **Presets:** `effect-presets.js` añade el grupo «Paquetes» (`p:<índice>`) con `LQTACPacks.presets(kind,key)`.
- **Creación:** los paquetes se generan con una herramienta privada de LQTAC, fuera de este repositorio, que usa `pack-format.cjs#build` y los mismos validadores del código fuente.
- **Pruebas:** `verify-pack-format.cjs` (Node) y `verify-packs.cjs` (Electron).
- **Empaquetado:** `build-portable.ps1` copia `pack-format.cjs`, `pack-keys.cjs` y `packs-store.cjs`.

## Cierre seguro del render ante EPERM · 18/11/2026

`desktop/render-engine.cjs#commitOutput` reintenta cinco veces el `rename` del archivo `.lqtac-render-*` al destino ante `EPERM`, `EACCES` o `EBUSY` (esperas de 300, 600, 900 y 1200 ms). Si el destino aún existe y está bloqueado, mueve el render terminado a un nombre único `- render <uuid-corto>` en la misma carpeta y devuelve esa ruta a la interfaz. Si falla también esa operación, el temporal terminado no se borra y el error indica dónde está. La limpieza del temporal sigue aplicándose a cancelaciones y fallos de FFmpeg. El filtro temporal se retira en todos los casos.

Origen del cambio: en «Dulce Navidad», `render-finish` falló al renombrar un MP4 temporal sobre un `Dulce Navidad.mp4` preexistente. En el diagnóstico posterior, el destino aceptó apertura exclusiva y la carpeta aceptó creación y renombrado, lo que indica un bloqueo transitorio o ya liberado; no se identificó el proceso que lo tuvo abierto. El código anterior borraba el temporal después del error. `desktop/verify-render-commit.cjs` prueba reintento, nombre alternativo y conservación del archivo al fallar el renombrado. La copia local del portable 0.24.0 se actualizó; el proceso abierto requiere reinicio para cargarla.


# Capas en el editor de títulos · 0.24.1

- `dist/assets/generators.js` (dentro de `edit`): `#genLayersBox` contiene `#genLayers` (`li.gen-layer` en orden inverso a `design.getObjects()`) y los botones `#genLayerFront/Up/Down/Back`. `moveLayer` usa `design.moveObjectTo` de Fabric 6; `serialize(design)` ya conserva el orden de `getObjects()`, así que no hay formato nuevo. `renderLayers` se repinta con `object:added/removed`, `selection:*` y `text:changed`. Atajos en `keydown` del diálogo (`code` BracketLeft/BracketRight con Ctrl, Mayús para extremos), ignorados en campos y en edición de texto.
- `dist/assets/generator-layout.js`: pestaña `layers` («Capas»); `mount` acepta ids sin `<label>` (`closest('label')||q(id)`); rejilla de pestañas a 3 columnas.
- `dist/assets/packs.js`: `LQTACPacks.imageName(asset)` para el nombre de la imagen en Capas. `templateOptions(accept)` filtra por `generator.type` y se inserta justo después de «— Aplicar una plantilla —».
- Filtro de plantillas en `edit`: `family(type)` agrupa `title`, `text` y `poster` como «title»; `lower-third` y `credits` van aparte. Las de serie se clasifican por `LQTACTitleTemplates.build(id).type` y sus grupos llevan «· de serie».
- Pruebas: `desktop/verify-title-layers.cjs`; `verify-packs.cjs` comprueba el orden de la lista de plantillas y el nombre de capa de una imagen de paquete.
# Reproducción de timeline (20/11/2026)

`dist/index.html` ya no condiciona el avance de `timelineTime` a que todos los elementos activos tengan `readyState >= 2`, no estén buscando y no estén pausados. Se intenta reanudar cada elemento listo, mientras el reloj sigue avanzando. Se aplicó el mismo cambio al portable 0.24.1 en uso y se verificó con una portada generada seguida por una captura webm.

Menús Ver/Opciones y preferencias (0.25.0, 20/11/2026):
- **dist/assets/app-options.js** (se carga el último, tras packs.js) monta:
  - Los menús Ver y Opciones. viewMenu y optionsMenu se crean en menu-controls.js y se registran en studioMenus y topMenus, así que heredan teclado, cierre y studioRefresh.
  - Los botones del monitor (#monitorSafe, #monitorQuality, #monitorFull), ⚙ (#timelineSettingsButton), ⚙ y ? de la barra lateral, #prefsDialog, #cacheDialog y el estado de guardado (#saveStatus).
- **Preferencias:** localStorage 'lqtac.prefs', validadas contra listas cerradas: autosave, previewScale, safeAreas, trackSize, visuals, timeFormat, follow. Las casillas con ✓ se rotulan en enabled() de studioCommand, que studioRefresh llama al abrir el menú.
- **Calidad:** LQTACVideoEffects.draw(source,fx,time,scale). Con scale < 1 dibuja la fuente en un canvas reducido y escala blur, glowRadius y bloomRadius. Solo la llamada del monitor en index.html pasa window.LQTACPreviewScale, y nunca cuando hay exportSize (PNG/GIF). Los editores llaman sin escala.
- **Miniaturas:** LQTACTimelineVisuals.setEnabled(bool); con false, scan quita la clase media-visual y los lienzos.
- **Formato del tiempo:** renderTimelineTime lee window.LQTACTimeFormat ('timecode' o 'seconds'). Altura de pistas: body[data-track-size=compact|large]; grande usa los mismos valores que el espacio Audio.
- **Pantalla completa:** monitor.requestFullscreen(). main.cjs concede el permiso 'fullscreen' solo a la página propia; los manejadores de permisos lo negaban.
- **Estado de guardado:**
  - restoreProject emite 'lqtac-project-restored' y saveLqts 'lqtac-project-saved'.
  - IPC project-path devuelve currentProjectPath.
  - La firma es JSON de projectSnapshot sin time, zoom ni zoomStart.
  - El autoguardado llama a saveProject(snapshot,false) solo si hay ruta, para que nunca abra el diálogo.
- **Caché:** audio-cache-info devuelve también directory, y audioCacheFiles cuenta los <hash>-dfn.wav.
- **Menús movidos:**
  - Separar clip pasa a Editar; Importar SRT, a Archivo; Voz de estudio se añade a Herramientas con data-tool=voice-studio, y stems-controls inserta Separar instrumentos justo detrás.
  - Control MCP y Paquetes pasan a optionsMenu, y los mensajes dicen ahora Opciones →.
- **Pruebas:** verify-app-options.cjs (Electron); verify-menus.cjs prueba Separar clip desde Editar.
- **Imán:** LQTACSnap.adjust(edges,delta,exclude,pxPerSecond,bypass) en app-options.js devuelve el delta corregido y muestra .snap-guide dentro de #tracks.
  - Se reengancha si restoreProject vacía #tracks.
  - Objetivos: inicios y finales de clips no excluidos, timelineTime, 0 y lqtacRenderRange.start/end. Umbral de 8 px.
  - index.html lo llama al mover un evento o un grupo (con los bordes de todos los clips que se mueven, en segundos) y en beginClipTrim (con el borde que se recorta; excluye el grupo y sus repeticiones). Alt lo salta, y stop/finish llaman a LQTACSnap.clear().
  - prefs.snap viene activado por defecto; el texto #timelineStatusSnap ya refleja el estado real.

Tema claro (0.25.0): dist/assets/theme.js se carga en <head>, justo después de la hoja principal, y aplica el tema antes del primer pintado. Lee prefs.theme de localStorage 'lqtac.prefs'.
- No hay una segunda hoja de estilos: en claro recorre document.styleSheets y reescribe cada color de cada declaración, incluidas las variables de :root.
  - Pasa el color a HSL e invierte la luminosidad.
  - Superficies oscuras → L 0,83–0,99 con poca saturación. Textos y acentos claros → L 0,12–0,36, conservando la saturación de los acentos.
  - Los negros de sombras (box-shadow, text-shadow, filter) no cambian.
- Los estilos en línea con color (renderDialog.style.cssText…) se reescriben igual. Un MutationObserver (style añadidos o cambiados y atributo style) cubre lo que crean los módulos después.
- Guarda los valores originales y, al volver a oscuro, los restaura exactamente.
- No toca los selectores de contenido (KEEP: monitor-screen, preview-media, ::backdrop, overlays del monitor, .clip y clip-visual, stage, swatch, scope) ni los elementos dentro de .monitor-screen, .clip, canvas, video o img, ni los marcados con [data-theme-keep].
- Los colores que se dibujan en canvas no cambian.
- API: LQTACTheme.set('light'|'dark'), current y el evento 'lqtac-theme'. app-options.js añade la preferencia theme (Apariencia en Preferencias y en el menú Ver).
- Prueba en verify-app-options.cjs: luminancia de fondo y texto, monitor y clips intactos, diálogo en línea, vuelta exacta a oscuro y recarga.

Idioma (0.25.0, primera tanda): dist/assets/i18n.js se carga en <head>, después de theme.js, junto con los diccionarios dist/assets/i18n/{en,fr,zh,ja}.js, que llaman a LQTACI18n.add(lang,{español:traducción}).
- **El español sigue siendo el texto del código.** Al terminar DOMContentLoaded (cuando todos los módulos ya han buscado sus elementos), se traducen los nodos de texto y title, aria-label y placeholder. Un MutationObserver traduce lo que se escriba después: toasts, menús rotulados, estados.
- **Plantillas con números:** si no hay coincidencia exacta, los números pasan a {0}, {1}…, se busca la plantilla y se reponen los números. Las entradas marcadas con «✓ » se traducen sin la marca y la conservan.
- **Lo que no se traduce:** script, style, textarea, contenteditable, .clip, #projectName y [data-i18n-skip].
- **El código sigue leyendo español:** con un idioma distinto del español se sobrescriben los getters de CharacterData.data, Node.nodeValue y Node.textContent, Element.getAttribute y las propiedades title, ariaLabel y placeholder. Devuelven el texto español de origen (guardado en WeakMaps), así que comparaciones como textContent==='Herramientas' o el atributo title siguen funcionando. Las escrituras no cambian.
  - Los selectores por atributo traducido no funcionan después de traducir. Por eso Deshacer y Rehacer usan #undoButton y #redoButton.
  - Las pruebas que quieran ver el texto en pantalla deben leer innerText o Attr.value.
- **Cambio en vivo:** se recorre de nuevo el documento desde el origen recordado; el español restaura exactamente el texto original.
- **Avisos y fuentes:** alert, confirm y prompt traducen su mensaje. En zh y ja se usan Microsoft YaHei UI y Yu Gothic UI/Meiryo UI sin espaciado de letras.
- LQTACI18n.missing recoge las cadenas sin traducción vistas, con los números como #, para preparar las tandas siguientes. Las claves de esta tanda (516) se extrajeron del DOM de la ventana principal al cargar.
- **Prueba:** verify-i18n.cjs (Electron).
  - Diccionarios con las mismas claves y los mismos marcadores.
  - Cambio en vivo a los cuatro idiomas: menús, tooltip, encabezados y plantilla «{0} elementos».
  - Los nombres de clips y del proyecto no se tocan, y el código sigue leyendo en español.
  - Toast y entradas marcadas con ✓.
  - Vuelta exacta al español y francés después de recargar.
- Segunda tanda: las claves (356) se obtuvieron abriendo cada editor en inglés con desktop scratch i18n-extract2 y leyendo LQTACI18n.missing, que guarda las cadenas como plantillas {0}. Se quitaron los nombres de fuentes; .system-font-picker, #genFont y #subFont están en SKIP. Las claves con {*} (texto libre: nombres de archivo, clip o carpeta) se convierten en expresiones regulares en LQTACI18n.add, y el texto libre se traduce a su vez si tiene clave. Ejemplos: «Evento seleccionado · {*}», «Guardado también en {*}», «{*} · {0} s · inicio {1} s». Diccionarios: 876 claves por idioma.
- Tercera tanda: dist/assets/i18n-core.js reúne las reglas de búsqueda (exacta, ✓, plantillas {0}, {*} con varios huecos, que pueden estar vacíos y se traducen a su vez, "Prefijo: detalle" y quitar el prefijo "Error invoking remote method"). Lo usan i18n.js en la ventana y desktop/i18n-main.cjs en el proceso principal. i18n-main carga los diccionarios con vm.runInNewContext, recibe el idioma por IPC set-language (lqtacDesktop.setLanguage, que llama i18n.js al arrancar y al cambiar) y envuelve los dialog.show* y showErrorBox: title, message, detail, buttons, buttonLabel, checkboxLabel, nameFieldLabel y filters[].name. build-portable.ps1 copia i18n-main.cjs. Las claves de la tercera tanda se extrajeron de los literales del código (también las plantillas anidadas; las interpolaciones pasan a {*}), sin incluir los mcp-*.cjs, que lee el asistente.

# Corrección de reproducción del timeline · 0.24.1

En `dist/index.html`, `advanceTimeline` deja de esperar indefinidamente a que todos los medios activos estén simultáneamente listos, sin búsqueda y reproduciéndose. Reintenta `play()` de los medios listos y mantiene el avance del reloj. Validado en el portable 0.24.1 con un título generado en V3 (0–8 s), captura webm en V1 desde 8 s y audio en A1; el cabezal superó 10 s.


# Asistente Qbit · 0.26.0

Módulo opcional con IA local (Ayuda › Asistente Qbit…).
- **desktop/qbit-actions.cjs:** el vocabulario cerrado. Contiene las instrucciones del modelo con ejemplos, un esquema JSON (gramática de llama.cpp) cuyos enums son las refs reales, los efectos de effects-model.js y las transiciones del catálogo, y el campo obligatorio intent (editar/pregunta/aclarar/fuera_de_tema). interpret() fuerza la respuesta fuera de tema y solo deja acciones con intent «editar». normalize() resuelve en código «entre X y Y» (el clip que entra) y el nombre de la transición, y descarta acciones ajenas. plan() convierte las acciones en operaciones de cinema_edit validadas (rangos, duración de fundidos y transiciones, desplazamiento de lo posterior con includeGroup y audio agrupado).
- **desktop/qbit-service.cjs:** arranca llama-server (127.0.0.1, puerto libre, -c 8192 -np 1) desde <raíz>/qbit (la carpeta del ejecutable en el portable y la del repo en desarrollo), precalienta la caché del prompt antes de habilitar el panel y aplica las propuestas con cinema_edit/cinema_history del puente MCP; funciona aunque el MCP esté desactivado, porque enabled solo controla el HTTP. Guarda el PID en %TEMP% para cerrar un motor huérfano en el siguiente arranque. El instalador usa publicaciones qbit-vX.Y.Z con qbit-manifest.json y el ZIP en partes (GitHub limita cada archivo a 2 GiB); solo descarga de github.com/githubusercontent.com y comprueba el SHA-256 de cada parte y del total.
- **dist/assets/qbit-assistant.js:** el panel. El avatar es dist/assets/qbit-spritesheet.webp (8×11 poses de 192×208). CinemaAutomation.selection() da las refs seleccionadas.
- **tools/build-qbit.ps1 -Version X.Y.Z:** genera las partes y el manifiesto desde <repo>/qbit (gitignored). La carpeta licenses del módulo debe contener la licencia del motor y la del modelo.
- **Modelo:** Qwen3-4B Q4_K_M (Apache 2.0, uso comercial permitido), del repositorio oficial Qwen/Qwen3-4B-GGUF. Se piden las respuestas con chat_template_kwargs.enable_thinking=false: con razonamiento tardaba unos 80 s y fallaba más. Qwen2.5-3B, el de las primeras pruebas, se descartó por su licencia de investigación (solo uso no comercial).
- **Botón de la barra lateral:** qbit-assistant.js lo inserta antes de #railManual (el «?», que app-options.js renombra a Manual de usuario). Usa dist/assets/qbit-button.png (112 px, mostrado a 28) y se marca .active mientras el panel está abierto.
- **Pruebas:** verify-qbit.cjs [--model], verify-qbit-installer.cjs (Node simple) y verify-qbit-ui.cjs (Electron; necesita el módulo en <repo>/qbit).

## Trayectoria (motion path)

- **dist/assets/motion-path.js** (`LQTACMotion`, UMD, también se usa desde Node):
  - `validate`, `at(motion,t,w,h)` → `{x,y,rotation,flipX,scale,anchor}`, `draw(ctx,layer,w,h,motion,t)`, `shift` y `stretch`.
  - Usa una tabla de longitud de arco (64 muestras por tramo) cacheada por ruta y tamaño. La orientación flip usa una banda muerta de ±8° precalculada a lo largo de la ruta.
- **index.html:**
  - `clipMotionPath(clip)` y `drawClipLayer(ctx,source,w,h,clip,local)` sustituyen a `drawCrop` en el compositor de clips, en el fundido VEGAS y en `generators.js`. Con trayectoria, la capa recortada se pinta en un lienzo intermedio por clip (`motionLayers`).
  - Persistencia: `dataset.motionPath`, en `restoreProject` y en el snapshot.
  - Edición: dividir, recortar y repetir llaman a `LQTACMotion.shift`; estirar usa `work-model.stretchClips`.
- **desktop:** `project-io.cjs` valida `clip.motionPath` (solo en clips de vídeo); `mcp-edit.cjs` admite la clave; `mcp-tools.cjs` documenta el formato.
- **dist/assets/motion-path-editor.js** (`openMotionPathEditor(clip)`, `motionPathSession` para pruebas): el fondo es `captureProjectFrame` a 960×540 con `window.motionPathDraft={clip,motion}`, que `drawClipLayer` usa en lugar de `dataset.motionPath` mientras el diálogo está abierto (`motion:null` = objeto en reposo para marcar la zona de peso). Las capturas se encadenan (una en curso, se repite si hubo cambios). Menú en `menu-controls.js`; textos en los cuatro diccionarios i18n.
- **GIF animado:** `desktop/gif-media.cjs` (`isGif`, `prepare`, `duration`) convierte con FFmpeg a WebM VP9 `yuva420p` en `userData/gif-cache` (clave sha256 de ruta, tamaño y mtime). `main.cjs` lo usa en `media-file-url` (devuelve la URL del WebM) y `media-duration`; `gif` está en `mediaExtensions`, el filtro de vídeo de `open-media` y `mediaFormats` de `index.html`. El renderer no cambia: todo pasa por `mediaUrlForTimeline`. Prueba: `electron desktop\verify-gif-media.cjs [carpetaSalida]`.
- **Prueba del editor:** `electron desktop\verify-motion-editor.cjs [carpetaSalida]`.
- **Prueba:** `electron desktop\verify-motion-path.cjs [carpetaSalida]`. Usa `Documents\LQTAC Pack Studio\paquetes\colegio-litterator\images\pose-vuelo.png` si existe.
- **Diseño completo y fases siguientes:** `docs/DISENO-TRAYECTORIA.md`.

## Bucle de clip (loop)

- Modelo: `clip.loop:true` (LQTS) ↔ `dataset.loop='true'`. Solo vídeo hacia delante con `sourceDurationSeconds` conocido; `project-io.cjs` lo valida y, con bucle, omite la comprobación `offset + duración·rate ≤ sourceDuration`.
- Reloj: `clipLoopSource(clip)` devuelve la duración del medio si el bucle está activo; `clipLocalTime` aplica `loopPhase` (módulo). El `<video>` del pool lleva `media.loop=true` y la deriva se mide de forma circular para no re-buscar en cada vuelta. `timeline-visual-model.sourceTime` aplica el mismo módulo a las miniaturas.
- Estirado (`beginClipTrim`): con `s.loop` se usa un único rango (sin `LQTACWork.repeatRanges`) y sin límite de material; el borde izquierdo recalcula `sourceOffsetSeconds` con `loopPhase`. `splitSelectedClips` conserva `loop` y fase.
- Menú: `data-action="loop-clip"` → `toggleClipLoop` (`window.LQTACLoop`). Al desactivar, `splitLoopIntoRepeats` materializa repeticiones (`repeatIndex`, fx/panCrop/trayectoria troceados). `LQTACReverse.invert` rechaza clips en bucle.
- El render de vídeo usa los fotogramas del renderer (`captureProjectFrame`), así que hereda el bucle sin cambios en `render-engine.cjs`. El audio no admite bucle.
