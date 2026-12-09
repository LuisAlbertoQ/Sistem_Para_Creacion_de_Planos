# 🏘️ Generador de Planos de Cuadra

Aplicación web estática para **generar planos de cuadra / manzana con lotes** y descargarlos como PNG. Está pensada como complemento de un proyecto de detección de lotes: produce planos limpios, con lotes de tamaños y formas variadas, listos para usar como referencia visual.

Tiene dos modos de trabajo:

1. **Generador automático**: crea manzanas con lotes mediante partición BSP (tamaños variados, lotes en L/T) y patrones predefinidos.
2. **Editor manual**: pinta una grilla celda por celda para diseñar tu propia distribución.

No requiere instalación, dependencias ni build: es HTML, CSS y JavaScript puro que corre en el navegador.

---

## ✨ Características

### Generador automático
- **Manzanas realistas**: partición BSP con área mínima de 2×2 celdas, sin lotes 1×1, y fusión ocasional de lotes vecinos para obtener formas en **L** y **T**.
- **Tamaños variados**: entre 4 y 12 lotes por manzana (media ~7), en bloques de 6×6 a 8×8 celdas.
- **Proporciones correctas**: una manzana 4×6 se dibuja 4:6, no deformada en un cuadrado.
- **Grosor de línea** de 1 a 8 px con **jerarquía**: el borde exterior es más grueso que las divisiones internas.
- **Márgenes interiores** y trazos continuos sin muescas en las esquinas.
- **Patrones predefinidos** con vista previa en miniatura (incluye un lote en L real).
- **Numeración de lotes** opcional.
- **Resolución de exportación** 1×, 2× o 3× (el PNG se guarda a mayor tamaño que la vista en pantalla).

### Editor manual
- Grilla de **3 a 10 filas** y **3 a 10 columnas**, con **13 opciones** de color (borrador + 12 lotes).
- Pintado con **clic y arrastre** (mouse) y **soporte táctil**.
- **Interpolación de trazo**: no quedan huecos al arrastrar rápido.
- **El dibujo se conserva** al cambiar de pestaña, al redimensionar la ventana y al cambiar filas/columnas (se recorta o rellena lo que corresponda).
- Contador en vivo de **lotes y celdas pintadas**.
- Bordes de lote resaltados sobre una cuadrícula suave de referencia.

### Salida
- Los planos se muestran como **dibujos de líneas** sobre fondo blanco, con margen y marco.
- **Clic en un plano** o su botón **⬇ Descargar PNG** para descargarlo individualmente.
- **Descargar todos** con nombres únicos y escalonado para evitar bloqueos del navegador.
- **Limpiar planos** para vaciar la galería.

---

## 🚀 Cómo usarlo

### Opción 1: abrir el archivo directamente
Abre `index.html` en cualquier navegador moderno. Funciona desde el sistema de archivos (`file://`).

### Opción 2: servidor local
```bash
python -m http.server 8000
# o
npx serve .
```
Luego visita `http://localhost:8000`.

### Flujo típico
1. Elige **tamaño del plano** y **resolución PNG** en las opciones de salida.
2. En **Generador Automático**, ajusta el grosor y cuántos planos aleatorios quieres.
3. (Opcional) Selecciona un patrón predefinido; la casilla decide si se incluye en la tanda.
4. Pulsa **🎲 Generar Patrones**.
5. Descarga el plano que te guste o usa **Descargar todos**.
6. Para dibujar a mano, ve a **✏️ Editor Manual**, define filas/columnas, pinta los lotes y pulsa **🎨 Generar Plano**.

---

## 🗂️ Estructura del proyecto

```
creadorplanos/
├── index.html        # UI: pestañas, controles, galería, opciones de salida y resultados
├── css/
│   └── styles.css    # Estilos: layout, pestañas, paleta, miniaturas y tarjetas de planos
└── js/
    └── script.js     # Lógica: BSP, render en canvas, editor y descargas
```

Sin `package.json`, sin bundler, sin framework. Las funciones se invocan desde atributos `onclick`, así que deben permanecer globales.

---

## 🧠 Cómo funciona

### Modelo de datos
Un patrón es `{ name, grid }`, donde `grid[row][col]` es un entero:

- `0` = celda vacía (blanco / borrador).
- `1..N` = identificador de lote.

El color **solo se usa como identificador visual** en el editor y las miniaturas. El plano final se dibuja en blanco y negro. Los IDs por encima de 12 reciben un color generado automáticamente (HSL).

### Generación BSP
1. Se elige un bloque de 6×6 a 8×8 celdas.
2. Se divide recursivamente el rectángulo más conveniente (elegido al azar ponderado por área) hasta llegar a 6-12 lotes.
3. Cada corte deja ambos lados con al menos 2 celdas, así que **no hay lotes 1×1**.
4. Con probabilidad ~55 % se fusionan uno o dos pares de rectángulos que comparten un borde parcial, generando lotes en **L/T**.
5. Los lotes se renumeran en orden de lectura (izquierda→derecha, arriba→abajo).

Propiedades verificadas sobre 20.000 manzanas: 0 celdas sin cubrir, 0 lotes desconectados, 0 lotes con huecos, área mínima 4 celdas y ~9 % de lotes no rectangulares.

### Render del plano
- El canvas se dimensiona de forma proporcional a la grilla; el lado mayor mide el tamaño elegido.
- Se dibuja un **margen interior** (~7 %).
- El **borde exterior** se traza con un grosor 1,7× el de las divisiones internas.
- Las divisiones se agrupan en **tramos continuos** (`collectBoundaryRuns`) y se dibujan con `lineCap: square`, lo que evita muescas en las esquinas.
- El bitmap se genera a la **escala de exportación** y se muestra al tamaño lógico, así que se ve nítido en pantallas retina.

---

## ⚠️ Limitaciones conocidas

- **Sin persistencia**: recargar la página pierde el dibujo del editor.
- **El editor admite hasta 12 IDs de lote** (la paleta tiene 12 colores + borrador); el generador también se mantiene por debajo de ese límite.
- **No exporta dataset**: no genera JSON de anotaciones, manifiesto, seeds ni ZIP. Eso corresponde al proyecto del detector.
- **Un lote es un ID, no una región conexa**: si pintas el mismo color en dos zonas separadas, se cuentan como un solo lote y no se dibuja división entre ellas.
- **El tamaño es aproximado**: el lado mayor mide el valor elegido (o 1 px menos por redondeo); el otro lado depende de la proporción de la grilla.
- Los planos son PNG raster; no hay exportación a SVG/PDF ni escala métrica.

---

## 🛠️ Desarrollo

- Abre `AGENTS.md` para el contexto técnico, las convenciones y las trampas del código.
- No hay tests automatizados; la verificación es manual en el navegador (checklist en `AGENTS.md`).
- Al añadir un patrón predefinido hay que tocar **dos** sitios: el array `lotPatterns` en `js/script.js` y la tarjeta/canvas en `index.html`.

---

## 📄 Licencia

Proyecto personal sin licencia definida. Consulta al autor antes de reutilizarlo.
