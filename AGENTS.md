# AGENTS.md — Contexto para agentes de IA

Este archivo describe **qué es el proyecto, cómo está construido, qué reglas respetar y qué trampas evitar** antes de modificar código. Léelo completo antes de editar.

---

## 1. Qué es el proyecto

**Generador de Planos de Cuadra**: app web 100 % estática para diseñar y exportar planos de manzana/cuadra con lotes, como PNG. Es el complemento visual de un proyecto aparte de **detección de lotes**: aquí solo se generan imágenes, no anotaciones ni datasets.

- **Stack**: HTML5 + CSS3 + JavaScript (ES6) *vanilla*. **Sin** frameworks, dependencias, bundler, `package.json` ni build step.
- **Ejecución**: abrir `index.html` (funciona con `file://`) o servir la carpeta con cualquier servidor estático.
- **Idioma**: UI, comentarios y nombres visibles en **español**; identificadores de código en **inglés**.
- **Estado**: sin tests, linter ni CI. La verificación es manual en el navegador.

No introduzcas React/Vite/TypeScript ni módulos ES salvo petición explícita: rompería el modelo "abrir el HTML y listo".

---

## 2. Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `index.html` | UI completa: pestañas (`#generator`, `#editor`), controles, galería (`#patternMini0..3`), paleta (`.color-option`), opciones de salida compartidas (`#canvasSize`, `#exportScale`, `#showLabels`), resultados (`#canvasContainer`, `#resultsCount`) y descargas. |
| `css/styles.css` | Layout, pestañas, tarjetas de patrón, paleta, editor, tarjetas de planos y responsive. |
| `js/script.js` | Toda la lógica: utilidades, geometría, BSP, render, editor, descargas y eventos. |

Los `onclick` del HTML llaman funciones globales (`switchTab`, `generatePatterns`, `generateRandomPlan`, `selectPredefinedPattern`, `createGrid`, `clearGrid`, `generateFromEditor`, `downloadAllImages`, `clearPlans`). **Deben permanecer en el scope global.**

---

## 3. Modelo de datos

Un **patrón** es `{ name: string, grid: number[][] }`.

- `0` → celda vacía (blanco / borrador).
- `1..N` → ID de lote; se mapea a color con `getLotColor(id)`.

Invariantes:
- La grilla es **rectangular** y no vacía.
- El plano final se dibuja en blanco y negro; el color es solo ayuda visual en editor y miniaturas.
- Un ID = un lote, aunque sus celdas estén desconectadas (limitación conocida del editor).
- `lotColors` define 0–12; para IDs mayores, `getLotColor` genera un HSL determinista.

---

## 4. Flujo de render (lo más importante)

### a) Editor y miniaturas → con color
- `drawEditorGrid()` pinta cada celda con `getLotColor`, una cuadrícula suave y encima los **bordes de lote** (`collectBoundaryRuns`).
- `drawPatternPreview()` dibuja la miniatura en una caja de 120×120 **respetando la proporción** de la grilla (centrada, con relleno al 55 % de opacidad).

### b) Plano final → solo líneas
`renderPlan(canvas, pattern, options)`:
1. Calcula geometría con `computePlanGeometry` (celdas cuadradas, margen interior).
2. Fija el bitmap a `width × scale` y el ancho CSS a `width`.
3. Dibuja el **borde exterior** más grueso, dentro del área (sin recortes).
4. Dibuja las divisiones internas como **tramos continuos** con `lineCap: 'square'`.
5. Opcionalmente numera los lotes con `drawLotLabels`.
6. Devuelve `{ width, height, margin, cell, rows, cols, scale }`.

Si un cambio hace que el plano final muestre colores, todas las líneas internas o celdas deformadas, es un bug de diseño.

---

## 5. Referencia de funciones (`js/script.js`)

### Utilidades
| Función | Qué hace |
|---|---|
| `clamp(v, min, max)` | Limita un número. |
| `randomInt(min, max)` | Entero aleatorio inclusivo. |
| `readIntInput(id, min, max, fallback)` | Lee un input numérico, lo limita y **escribe el valor corregido**. Evita el crash por `NaN`. |
| `readOutputOptions()` | Lee `#canvasSize`, `#exportScale` y `#showLabels`. |
| `getLotColor(id)` | Color del lote (paleta fija o HSL generado). |
| `sanitizeFileName(name)` | Nombre de archivo seguro (sin `\ / : * ? " < > |`). |
| `lotsLabel(n)` | "1 lote" / "N lotes". |
| `uniquePlanName(name)` | Evita nombres repetidos en la galería; registra en `usedNames`. |

### Geometría y render
| Función | Qué hace |
|---|---|
| `computePlanGeometry(rows, cols, size)` | Celda entera, margen ~7 % y lado mayor ≈ `size`. |
| `collectBoundaryRuns(grid)` | Tramos verticales/horizontales de borde entre IDs distintos. |
| `drawLotLabels(ctx, grid, geo, ox, oy)` | Número de lote en el centroide de sus celdas. |
| `renderPlan(canvas, pattern, options)` | Render completo del plano (ver §4b). |
| `drawPatternPreview(canvas, grid)` | Miniatura coloreada 2×, sin deformar. |
| `initializePatternPreviews()` | Dibuja `lotPatterns` en `#patternMini{i}`; omite canvases ausentes. |
| `selectPredefinedPattern(index)` | Marca `.selected`, actualiza `aria-pressed` y `selectedPattern`. |

### Generador BSP
| Función | Qué hace |
|---|---|
| `chooseBspSize()` | Elige un bloque de `BSP_SIZES` (6×6 … 8×8). |
| `bspSplitRect(rect)` | Corta por el eje más largo dejando ≥ `MIN_LOT_SIDE` por lado. |
| `bspPartition(rows, cols, targetLots)` | Divide hasta el objetivo eligiendo rectángulos ponderados por área. |
| `rectsToGrid(rects, rows, cols)` | Convierte rectángulos en grilla; **ID = índice + 1**. |
| `sharesPartialEdge(a, b)` | Detecta si dos rectángulos comparten un borde parcial (no el lado completo). |
| `mergeSomeLots(grid, rects, maxMerges)` | Fusiona pares para crear lotes en L/T; usa `keepIndex + 1` como ID. |
| `renumberLots(grid)` | Renumera por orden de lectura; **debe ejecutarse al final**. |
| `generateRandomGrid()` | Manzana aleatoria completa (BSP + fusiones + renumeración). |
| `countLots(grid)` | Cuenta IDs únicos `> 0`. |

### Generación y galería
| Función | Qué hace |
|---|---|
| `generateRandomPlan()` | Limpia la galería y crea un plano BSP. |
| `generatePatterns()` | Limpia y crea el predefinido (si `#includeSelected`) + `#numPatterns` aleatorios. |
| `clearContainer()` | Vacía la galería, resetea `usedNames` y actualiza el estado. |
| `createCanvas(pattern, options)` | Crea tarjeta, renderiza, añade botón de descarga y registra en `generatedCanvases`. |
| `updateResults()` | Única función que actualiza contador y botón de descarga. |
| `revealResults()` | Hace scroll a los resultados solo si están por debajo del viewport. |

### Editor
| Función | Qué hace |
|---|---|
| `resizeMatrix(grid, rows, cols)` | Copia la intersección y rellena con 0. |
| `computeEditorGeometry(rows, cols)` | Celda de 18-80 px y canvas proporcional. |
| `resizeEditorCanvas()` | Ajusta bitmap (`EDITOR_SCALE = 2`) y ancho CSS; **no toca `editorGrid`**. |
| `createGrid()` | Lee filas/columnas con `readIntInput`, conserva el dibujo y redibuja. |
| `drawEditorGrid()` | Render del editor (relleno + cuadrícula + bordes de lote). |
| `getCellFromPosition(clientX, clientY)` | Puntero → celda usando `clientWidth/clientLeft` (no `rect.width`, que incluye el borde). |
| `paintCells(cells)` | Asigna `currentColor` y redibuja solo si algo cambió. |
| `cellLine(from, to)` | Bresenham entre celdas para no dejar huecos. |
| `paintAt` / `beginPaint` / `movePaint` / `endPaint` | Máquina de estado del trazo (mouse y touch). |
| `updateGridInfo()` | "Lotes creados: N · Celdas pintadas: M". |
| `clearGrid()` | Vacía la grilla del editor. |
| `generateFromEditor()` | Valida ≥1 lote, clona la grilla y crea el plano con las opciones de salida. |

### Descargas
| Función | Qué hace |
|---|---|
| `downloadCanvas(canvas, name)` | `toDataURL('image/png')` → `<a download>` → `click()`; el bitmap ya está a escala. |
| `downloadAllImages()` | Descarga escalonada cada 300 ms con `isDownloading` como guarda y nombres `Plano_01_...`. |
| `clearPlans()` | Limpia la galería desde el botón. |

### Eventos
`switchTab(tabName, element)`, `setupEditorEvents()`, `selectColor(option)`, `setupKeyboardSelection()`, `setupRangeLabels()`, `setupResizeHandler()`. Se inicializan en `DOMContentLoaded` junto con la paleta, las miniaturas, el patrón 0 y `updateResults()`.

---

## 6. Convenciones

- **4 espacios** de indentación, comillas simples en JS.
- Funciones con `function nombre()` (no arrow a nivel superior) para que sigan siendo accesibles desde `onclick`.
- Nombres de código en inglés; textos de UI y comentarios en español.
- Colores del plano: `#1f2933` para trazos, fondo `#ffffff`.
- Un solo lugar para cada cosa: `updateResults` para contadores, `getLotColor` para colores, `readOutputOptions` para opciones de salida.
- No meter lógica en `index.html` más allá de los `onclick` existentes.

---

## 7. Trampas e invariantes (leer antes de "arreglar")

1. **No llames `createGrid()` al cambiar de pestaña**: reinicia el dibujo. `switchTab` usa `editorInitialized` y solo llama `createGrid` la primera vez.
2. **`createGrid()` conserva datos** vía `resizeMatrix`; si cambias su comportamiento, mantén la conservación o pide confirmación.
3. **El handler de `resize` solo reescala**: `resizeEditorCanvas()` + `drawEditorGrid()`, nunca `createGrid()`.
4. **`height` del canvas**: JS fija solo `style.width`; el CSS usa `height: auto` y la proporción intrínseca de los atributos. Si fijas `style.height`, rompes la proporción al responder.
5. **Mapeo puntero→celda**: usa `clientWidth/clientHeight` y `clientLeft/clientTop`. `getBoundingClientRect().width` incluye el borde de 3 px y desplaza el cálculo.
6. **`renderPlan` asume grilla rectangular y no vacía**; `collectBoundaryRuns` también. No lo llames con `editorGrid` antes de inicializar.
7. **BSP**: `MIN_LOT_SIDE = 2` es lo que garantiza que no haya lotes 1×1. Si lo bajas a 1, vuelve el mosaico.
8. **Fusiones**: solo pares que comparten un **borde parcial**; fusionar lados completos crea rectángulos (no L/T) y reutilizar un rectángulo ya fusionado puede producir formas inválidas. Por eso `used` bloquea ambos índices.
9. **IDs en fusiones**: `mergeSomeLots` usa `keepIndex + 1` porque `rectsToGrid` asigna `index + 1`. Si cambias la asignación, actualiza ambos.
10. **`renumberLots` al final**: si fusionas después de renumerar, quedan IDs huérfanos o no contiguos.
11. **`readIntInput` para todo input numérico**: vaciar `#gridRows` producía `Array(NaN)` → `RangeError`. No vuelvas a usar `parseInt` directo.
12. **La paleta se sincroniza desde `lotColors`** al cargar; los `style` inline del HTML son solo respaldo. Si añades un color, añade también el `.color-option` con su `data-color`.
13. **`#canvasSize` y `#exportScale` son compartidos** por generador y editor; no los dupliques dentro de las pestañas.
14. **`includeSelected`**: el total es `numPatterns + 1` cuando está marcado. No cambies la etiqueta sin cambiar la lógica.
15. **`updateResults` es la única fuente** del contador y del estado del botón; llámalo tras crear/limpiar planos.
16. **Descargas**: el bitmap está a `scale ×`; no escales el canvas al descargar. `downloadAllImages` captura `items` y `total` antes de los timers para que `clearPlans` no deje el botón bloqueado.
17. **Miniaturas**: `initializePatternPreviews` omite canvases ausentes, pero para que un patrón nuevo se vea hay que añadir su `.pattern-card` y `<canvas id="patternMiniN">`.
18. **Editor vs plano**: el editor dibuja todas las celdas; el plano solo los bordes entre IDs distintos. No unifiques ambos renders.
19. **Un ID no garantiza conectividad**: el editor permite pintar el mismo color en zonas separadas y se cuenta como un lote.
20. **Sin persistencia**: no hay `localStorage`. Si lo añades, versiona la clave y valida la forma del `grid`.

---

## 8. Recetas

### Añadir un patrón predefinido
1. Añade el objeto a `lotPatterns` en `js/script.js` (grilla rectangular, IDs `1..12`).
2. En `index.html`, añade una `.pattern-card` con `onclick="selectPredefinedPattern(N)"`, `<canvas id="patternMiniN">` y el nombre. `N` debe ser el índice exacto.
3. Verifica en el navegador que la miniatura respeta la proporción y que no hay errores de consola.

### Añadir un color de lote
1. Añade la entrada en `lotColors` (`13: '#...'`).
2. Añade el `.color-option` con `data-color="13"` en `index.html` (el fondo se sincroniza solo al cargar).
3. Comprueba que al pintar se actualiza `currentColor` y el contador.

### Ajustar el generador
- Tamaños de manzana: `BSP_SIZES`.
- Rango de lotes: `randomInt(...)` en `generateRandomGrid`.
- Proporción de L/T: el `0.55` y `maxMerges` en `generateRandomGrid`.
- Área mínima: `MIN_LOT_SIDE`.

### Ajustar el dibujo
- Margen: `PLAN_MARGIN_RATIO` y el cálculo de `margin` en `computePlanGeometry`.
- Grosor del marco: `OUTER_LINE_FACTOR`.
- Color de trazo: `renderPlan` y `drawEditorGrid`.

---

## 9. Verificación manual (obligatoria tras cambios)

Abre `index.html` con la consola abierta:

1. Carga → 0 errores; 4 miniaturas; patrón 0 seleccionado; botón de descarga deshabilitado.
2. **Generar Patrones** → `numPatterns + 1` planos; líneas sobre blanco, sin colores; tamaños proporcionales; marco más grueso que las divisiones.
3. Cambia tamaño (400/800) y resolución (1×/3×) → el tamaño lógico y el PNG cambian; el PNG mide `scale ×`.
4. Activa **Numerar lotes** → los números aparecen centrados y no se salen de los lotes.
5. Clic en un plano y en **⬇ Descargar PNG** → descarga un PNG con nombre único.
6. **Descargar todos** → descarga escalonada; el botón se deshabilita y se rehabilita al final.
7. **Limpiar planos** → galería vacía y contador en 0.
8. Editor: cambia filas/columnas → conserva lo pintado en la intersección; pinta con clic y arrastre rápido → no quedan huecos.
9. Vacía el campo **Filas** y sal del input → vuelve a 4, sin errores en consola.
10. Pinta, cambia a Generador y vuelve → el dibujo sigue ahí. Redimensiona la ventana → sigue ahí.
11. **Generar Plano** con grilla vacía → alerta; con lotes → añade un plano con las opciones de salida.
12. Viewport móvil (DevTools) → el pintado táctil funciona, el canvas no se sale del contenedor y no hay scroll horizontal.

---

## 10. Qué NO hacer

- No convertir el proyecto a framework ni añadir build sin pedido explícito.
- No renombrar funciones globales usadas en `onclick` sin actualizar `index.html`.
- No cambiar el formato del `grid` sin migrar BSP, render, editor y previews a la vez.
- No colorear el plano final: la salida esperada son líneas.
- No volver a introducir lotes 1×1 ni cuadrículas completas en el plano.
- No añadir exportación de dataset (COCO/YOLO/ZIP): pertenece al otro proyecto.
- No commitear PNGs descargados ni artefactos temporales.
