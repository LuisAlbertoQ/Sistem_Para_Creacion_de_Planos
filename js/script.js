let generatedCanvases = [];
let selectedPattern = null;
let currentColor = 0;
let isDrawing = false;
let lastPaintCell = null;
let editorGrid = [];
let gridRows = 4;
let gridCols = 4;
let editorWidth = 400;
let editorHeight = 400;
let editorCell = 100;
let editorInitialized = false;
let isDownloading = false;
const usedNames = new Set();

// Escala interna del canvas del editor (bitmap 2x para trazos nítidos)
const EDITOR_SCALE = 2;
const PREVIEW_BOX = 120;
// Ningún lote puede medir menos de 2 celdas por lado (evita lotes 1x1)
const MIN_LOT_SIDE = 2;
const PLAN_MARGIN_RATIO = 0.07;
const OUTER_LINE_FACTOR = 1.7;

// Colores para los lotes
const lotColors = {
    0: '#ffffff', // Blanco (vacío)
    1: '#3498db', // Azul
    2: '#e74c3c', // Rojo
    3: '#2ecc71', // Verde
    4: '#f39c12', // Naranja
    5: '#9b59b6', // Púrpura
    6: '#1abc9c', // Turquesa
    7: '#e67e22', // Naranja oscuro
    8: '#34495e', // Gris oscuro
    9: '#7f8c8d', // Gris
    10: '#f1c40f', // Amarillo
    11: '#e84393', // Rosa
    12: '#00b894'  // Menta
};

// Tamaños de manzana usados por el generador BSP (filas x columnas)
const BSP_SIZES = [
    { rows: 6, cols: 6 },
    { rows: 6, cols: 7 },
    { rows: 7, cols: 6 },
    { rows: 7, cols: 7 },
    { rows: 8, cols: 7 },
    { rows: 7, cols: 8 },
    { rows: 8, cols: 8 },
    { rows: 6, cols: 8 },
    { rows: 8, cols: 6 }
];

// Patrones predefinidos
const lotPatterns = [
    {
        name: "2x2 Básico",
        grid: [
            [1, 1, 2, 2],
            [1, 1, 2, 2],
            [3, 3, 4, 4],
            [3, 3, 4, 4]
        ]
    },
    {
        name: "3x2 Horizontal",
        grid: [
            [1, 1, 2, 2, 3, 3],
            [1, 1, 2, 2, 3, 3],
            [4, 4, 5, 5, 6, 6],
            [4, 4, 5, 5, 6, 6]
        ]
    },
    {
        name: "Lote en L",
        grid: [
            [1, 1, 1, 2],
            [1, 1, 1, 2],
            [1, 1, 3, 3],
            [4, 4, 4, 4]
        ]
    },
    {
        name: "Irregular",
        grid: [
            [1, 1, 2, 3],
            [1, 1, 2, 3],
            [4, 5, 5, 3],
            [4, 6, 6, 6]
        ]
    }
];

/* ---------- Utilidades ---------- */

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Lee un entero, lo limita al rango y escribe el valor corregido en el input.
// Evita el RangeError de Array(NaN) cuando el campo se vacía.
function readIntInput(id, min, max, fallback) {
    const input = document.getElementById(id);
    if (!input) return fallback;
    const raw = Number.parseInt(input.value, 10);
    const value = Number.isFinite(raw) ? clamp(raw, min, max) : fallback;
    if (input.value !== String(value)) input.value = value;
    return value;
}

function readOutputOptions() {
    const sizeInput = document.getElementById('canvasSize');
    const scaleInput = document.getElementById('exportScale');
    const labelsInput = document.getElementById('showLabels');
    const size = Number.parseInt(sizeInput ? sizeInput.value : '', 10);
    const scale = Number.parseInt(scaleInput ? scaleInput.value : '', 10);
    return {
        size: Number.isFinite(size) ? clamp(size, 300, 1200) : 500,
        scale: Number.isFinite(scale) ? clamp(scale, 1, 3) : 2,
        showLabels: !!(labelsInput && labelsInput.checked)
    };
}

function getLotColor(id) {
    if (!id) return '#ffffff';
    if (lotColors[id]) return lotColors[id];
    const hue = Math.round((id * 137.508) % 360);
    return `hsl(${hue}, 62%, 52%)`;
}

function sanitizeFileName(name) {
    return String(name)
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
}

// Geometría del plano: celdas cuadradas, margen interior y dimensiones
// proporcionales a la grilla (una manzana 4x6 no se dibuja cuadrada).
function computePlanGeometry(rows, cols, size) {
    const maxDim = Math.max(rows, cols);
    const baseMargin = Math.max(8, Math.round(size * PLAN_MARGIN_RATIO));
    const cell = Math.max(4, Math.floor((size - baseMargin * 2) / maxDim));
    // Ajusta el margen para que el lado mayor mida exactamente `size`.
    const margin = Math.max(8, Math.floor((size - cell * maxDim) / 2));
    return {
        margin,
        cell,
        width: cell * cols + margin * 2,
        height: cell * rows + margin * 2
    };
}

// Devuelve los tramos continuos de borde entre lotes distintos.
// Se dibujan como líneas largas para que las esquinas no queden con muescas.
function collectBoundaryRuns(grid) {
    const rows = grid.length;
    const cols = grid[0] ? grid[0].length : 0;
    const vertical = [];
    const horizontal = [];

    for (let c = 1; c < cols; c++) {
        let r = 0;
        while (r < rows) {
            if (grid[r][c - 1] !== grid[r][c]) {
                let end = r;
                while (end + 1 < rows && grid[end + 1][c - 1] !== grid[end + 1][c]) end++;
                vertical.push({ c, from: r, to: end });
                r = end + 1;
            } else {
                r++;
            }
        }
    }

    for (let r = 1; r < rows; r++) {
        let c = 0;
        while (c < cols) {
            if (grid[r - 1][c] !== grid[r][c]) {
                let end = c;
                while (end + 1 < cols && grid[r - 1][end + 1] !== grid[r][end + 1]) end++;
                horizontal.push({ r, from: c, to: end });
                c = end + 1;
            } else {
                c++;
            }
        }
    }

    return { vertical, horizontal };
}

function switchTab(tabName, element) {
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });

    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
        tab.setAttribute('aria-selected', 'false');
    });

    const panel = document.getElementById(tabName);
    if (panel) panel.classList.add('active');

    const target = element || document.querySelector(`.tab[data-tab="${tabName}"]`);
    if (target) {
        target.classList.add('active');
        target.setAttribute('aria-selected', 'true');
    }

    // El editor solo se crea la primera vez; al volver se conserva el dibujo.
    if (tabName === 'editor') {
        if (!editorInitialized) {
            createGrid();
        } else {
            resizeEditorCanvas();
            drawEditorGrid();
            updateGridInfo();
        }
    }
}

function resizeMatrix(grid, rows, cols) {
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (grid[r] && grid[r][c]) || 0)
    );
}

function computeEditorGeometry(rows, cols) {
    const maxSize = Math.min(420, Math.max(220, window.innerWidth - 90));
    const maxDim = Math.max(rows, cols);
    const cell = Math.max(18, Math.min(80, Math.floor(maxSize / maxDim)));
    return { cell, width: cell * cols, height: cell * rows };
}

function resizeEditorCanvas() {
    const canvas = document.getElementById('gridEditor');
    if (!canvas) return;
    const geo = computeEditorGeometry(gridRows, gridCols);
    editorCell = geo.cell;
    editorWidth = geo.width;
    editorHeight = geo.height;
    canvas.width = editorWidth * EDITOR_SCALE;
    canvas.height = editorHeight * EDITOR_SCALE;
    canvas.style.width = `${editorWidth}px`;
}

function createGrid() {
    gridRows = readIntInput('gridRows', 3, 10, gridRows || 4);
    gridCols = readIntInput('gridCols', 3, 10, gridCols || 4);
    // Conserva lo dibujado al cambiar de tamaño (recorta o rellena con ceros).
    editorGrid = resizeMatrix(editorGrid, gridRows, gridCols);
    editorInitialized = true;
    resizeEditorCanvas();
    drawEditorGrid();
    updateGridInfo();
}

function drawEditorGrid() {
    const canvas = document.getElementById('gridEditor');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(EDITOR_SCALE, 0, 0, EDITOR_SCALE, 0, 0);
    ctx.clearRect(0, 0, editorWidth, editorHeight);

    for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
            ctx.fillStyle = getLotColor((editorGrid[r] && editorGrid[r][c]) || 0);
            ctx.fillRect(c * editorCell, r * editorCell, editorCell, editorCell);
        }
    }

    // Cuadrícula suave de referencia
    ctx.strokeStyle = 'rgba(44, 62, 80, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < gridCols; c++) {
        const x = c * editorCell;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, editorHeight);
    }
    for (let r = 1; r < gridRows; r++) {
        const y = r * editorCell;
        ctx.moveTo(0, y);
        ctx.lineTo(editorWidth, y);
    }
    ctx.stroke();

    // Bordes de lotes, más marcados que la cuadrícula
    const runs = collectBoundaryRuns(editorGrid);
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = 2;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (const run of runs.vertical) {
        const x = run.c * editorCell;
        ctx.moveTo(x, run.from * editorCell);
        ctx.lineTo(x, (run.to + 1) * editorCell);
    }
    for (const run of runs.horizontal) {
        const y = run.r * editorCell;
        ctx.moveTo(run.from * editorCell, y);
        ctx.lineTo((run.to + 1) * editorCell, y);
    }
    ctx.stroke();
}

function getCellFromPosition(clientX, clientY) {
    const canvas = document.getElementById('gridEditor');
    const rect = canvas.getBoundingClientRect();
    // clientWidth/clientHeight excluyen el borde CSS, así el mapeo no se corre.
    const cssWidth = canvas.clientWidth || rect.width || 1;
    const cssHeight = canvas.clientHeight || rect.height || 1;
    const x = (clientX - rect.left - canvas.clientLeft) * (editorWidth / cssWidth);
    const y = (clientY - rect.top - canvas.clientTop) * (editorHeight / cssHeight);

    if (x < 0 || y < 0 || x >= editorWidth || y >= editorHeight) {
        return { row: -1, col: -1 };
    }
    return {
        row: clamp(Math.floor(y / editorCell), 0, gridRows - 1),
        col: clamp(Math.floor(x / editorCell), 0, gridCols - 1)
    };
}

function paintCells(cells) {
    let changed = false;
    for (const cell of cells) {
        const { row, col } = cell;
        if (row < 0 || row >= gridRows || col < 0 || col >= gridCols) continue;
        if (editorGrid[row][col] !== currentColor) {
            editorGrid[row][col] = currentColor;
            changed = true;
        }
    }
    if (changed) {
        drawEditorGrid();
        updateGridInfo();
    }
}

// Bresenham entre dos celdas: evita huecos al arrastrar rápido.
function cellLine(from, to) {
    const cells = [];
    let x0 = from.col;
    let y0 = from.row;
    const x1 = to.col;
    const y1 = to.row;
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;

    for (;;) {
        cells.push({ row: y0, col: x0 });
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
            err += dy;
            x0 += sx;
        }
        if (e2 <= dx) {
            err += dx;
            y0 += sy;
        }
    }
    return cells;
}

function paintAt(clientX, clientY) {
    const cell = getCellFromPosition(clientX, clientY);
    if (cell.row < 0) {
        lastPaintCell = null;
        return;
    }
    if (isDrawing && lastPaintCell &&
        (lastPaintCell.row !== cell.row || lastPaintCell.col !== cell.col)) {
        paintCells(cellLine(lastPaintCell, cell));
    } else {
        paintCells([cell]);
    }
    lastPaintCell = cell;
}

function beginPaint(clientX, clientY) {
    isDrawing = true;
    lastPaintCell = null;
    paintAt(clientX, clientY);
}

function movePaint(clientX, clientY) {
    if (!isDrawing) return;
    paintAt(clientX, clientY);
}

function endPaint() {
    isDrawing = false;
    lastPaintCell = null;
}

function updateGridInfo() {
    const ids = new Set();
    let painted = 0;
    for (const row of editorGrid) {
        for (const cell of row) {
            if (cell > 0) {
                ids.add(cell);
                painted++;
            }
        }
    }
    const info = document.getElementById('gridInfo');
    if (info) {
        info.textContent = `Lotes creados: ${ids.size} · Celdas pintadas: ${painted}`;
    }
}

function clearGrid() {
    editorGrid = Array.from({ length: gridRows }, () => Array(gridCols).fill(0));
    drawEditorGrid();
    updateGridInfo();
}

function generateFromEditor() {
    const lotCount = countLots(editorGrid);
    if (lotCount === 0) {
        alert('Dibuja al menos un lote antes de generar el plano.');
        return;
    }

    const pattern = {
        name: `Diseño manual (${lotsLabel(lotCount)})`,
        grid: editorGrid.map(row => [...row]) // Clonar la grilla
    };

    const options = readOutputOptions();
    options.lineWidth = readIntInput('editorLineWidth', 1, 8, 3);
    createCanvas(pattern, options);
    revealResults();
}

// Funciones para manejar patrones predefinidos
function drawPatternPreview(canvas, grid) {
    const rows = grid.length;
    const cols = grid[0].length;
    const scale = 2;
    const box = PREVIEW_BOX;
    const maxDim = Math.max(rows, cols);
    const cell = Math.max(4, Math.floor((box - 16) / maxDim));
    const width = cell * cols;
    const height = cell * rows;
    const ox = (box - width) / 2;
    const oy = (box - height) / 2;

    canvas.width = box * scale;
    canvas.height = box * scale;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, box, box);

    // Relleno suave por lote (sin deformar la proporción de la grilla)
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const id = grid[r][c];
            if (!id) continue;
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = getLotColor(id);
            ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        }
    }
    ctx.globalAlpha = 1;

    // Bordes entre lotes
    const runs = collectBoundaryRuns(grid);
    const frame = 1;
    const leftEdge = ox + frame;
    const rightEdge = ox + width - frame;
    const topEdge = oy + frame;
    const bottomEdge = oy + height - frame;
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = 2;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (const run of runs.vertical) {
        const x = ox + run.c * cell;
        const from = run.from === 0 ? topEdge : oy + run.from * cell;
        const to = run.to === rows - 1 ? bottomEdge : oy + (run.to + 1) * cell;
        ctx.moveTo(x, from);
        ctx.lineTo(x, to);
    }
    for (const run of runs.horizontal) {
        const y = oy + run.r * cell;
        const from = run.from === 0 ? leftEdge : ox + run.from * cell;
        const to = run.to === cols - 1 ? rightEdge : ox + (run.to + 1) * cell;
        ctx.moveTo(from, y);
        ctx.lineTo(to, y);
    }
    ctx.stroke();

    ctx.strokeRect(ox + frame, oy + frame, width - frame * 2, height - frame * 2);
}

function initializePatternPreviews() {
    lotPatterns.forEach((pattern, index) => {
        const canvas = document.getElementById(`patternMini${index}`);
        if (!canvas) return; // robustez si falta la miniatura en el HTML
        drawPatternPreview(canvas, pattern.grid);
    });
}

function selectPredefinedPattern(index) {
    document.querySelectorAll('.pattern-card').forEach((card, i) => {
        const active = i === index;
        card.classList.toggle('selected', active);
        card.setAttribute('aria-pressed', String(active));
    });
    selectedPattern = lotPatterns[index] || null;
}

function drawLotLabels(ctx, grid, geo, ox, oy) {
    const acc = new Map();
    for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid[r].length; c++) {
            const id = grid[r][c];
            if (!id) continue;
            const item = acc.get(id) || { n: 0, r: 0, c: 0 };
            item.n++;
            item.r += r;
            item.c += c;
            acc.set(id, item);
        }
    }

    const fontSize = Math.max(9, Math.round(geo.cell * 0.36));
    ctx.fillStyle = '#1f2933';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`;

    for (const [id, item] of acc) {
        const x = ox + (item.c / item.n + 0.5) * geo.cell;
        const y = oy + (item.r / item.n + 0.5) * geo.cell;
        ctx.fillText(String(id), x, y);
    }
}

// Renderiza un plano: celdas cuadradas, margen interior, borde exterior
// más grueso que las divisiones y trazos continuos sin muescas.
function renderPlan(canvas, pattern, options) {
    const grid = pattern.grid;
    const rows = grid.length;
    const cols = grid[0].length;
    const size = options.size || 500;
    const scale = options.scale || 1;
    const lineWidth = options.lineWidth || 3;
    const geo = computePlanGeometry(rows, cols, size);
    const outerWidth = Math.max(lineWidth + 1, Math.round(lineWidth * OUTER_LINE_FACTOR));

    canvas.width = geo.width * scale;
    canvas.height = geo.height * scale;
    canvas.style.width = `${geo.width}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, geo.width, geo.height);

    const ox = geo.margin;
    const oy = geo.margin;
    const gridWidth = geo.cell * cols;
    const gridHeight = geo.cell * rows;

    // Borde exterior, dentro del área del plano para que no se recorte
    ctx.strokeStyle = '#1f2933';
    ctx.lineWidth = outerWidth;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'square';
    const inset = outerWidth / 2;
    ctx.strokeRect(ox + inset, oy + inset, gridWidth - outerWidth, gridHeight - outerWidth);

    // Divisiones internas. Los tramos que llegan al marco se recortan a su
    // eje para que el remate cuadrado no sobresalga por fuera del borde.
    const runs = collectBoundaryRuns(grid);
    const leftEdge = ox + inset;
    const rightEdge = ox + gridWidth - inset;
    const topEdge = oy + inset;
    const bottomEdge = oy + gridHeight - inset;

    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (const run of runs.vertical) {
        const x = ox + run.c * geo.cell;
        const from = run.from === 0 ? topEdge : oy + run.from * geo.cell;
        const to = run.to === rows - 1 ? bottomEdge : oy + (run.to + 1) * geo.cell;
        ctx.moveTo(x, from);
        ctx.lineTo(x, to);
    }
    for (const run of runs.horizontal) {
        const y = oy + run.r * geo.cell;
        const from = run.from === 0 ? leftEdge : ox + run.from * geo.cell;
        const to = run.to === cols - 1 ? rightEdge : ox + (run.to + 1) * geo.cell;
        ctx.moveTo(from, y);
        ctx.lineTo(to, y);
    }
    ctx.stroke();

    if (options.showLabels) {
        drawLotLabels(ctx, grid, geo, ox, oy);
    }

    return {
        width: geo.width,
        height: geo.height,
        margin: geo.margin,
        cell: geo.cell,
        rows,
        cols,
        scale
    };
}

/* ---------- Generador BSP ---------- */

function chooseBspSize() {
    return BSP_SIZES[randomInt(0, BSP_SIZES.length - 1)];
}

function bspSplitRect(rect) {
    const canVertical = rect.w >= MIN_LOT_SIDE * 2;
    const canHorizontal = rect.h >= MIN_LOT_SIDE * 2;
    if (!canVertical && !canHorizontal) return null;

    let vertical;
    if (canVertical && canHorizontal) {
        if (rect.w > rect.h) vertical = true;
        else if (rect.h > rect.w) vertical = false;
        else vertical = Math.random() < 0.5;
    } else {
        vertical = canVertical;
    }

    if (vertical) {
        const cut = randomInt(MIN_LOT_SIDE, rect.w - MIN_LOT_SIDE);
        return [
            { r: rect.r, c: rect.c, h: rect.h, w: cut },
            { r: rect.r, c: rect.c + cut, h: rect.h, w: rect.w - cut }
        ];
    }

    const cut = randomInt(MIN_LOT_SIDE, rect.h - MIN_LOT_SIDE);
    return [
        { r: rect.r, c: rect.c, h: cut, w: rect.w },
        { r: rect.r + cut, c: rect.c, h: rect.h - cut, w: rect.w }
    ];
}

// Divide el bloque en rectángulos eligiendo uno al azar ponderado por área.
function bspPartition(rows, cols, targetLots) {
    const rects = [{ r: 0, c: 0, h: rows, w: cols }];
    let guard = 0;

    while (rects.length < targetLots && guard++ < 500) {
        const candidates = [];
        let totalArea = 0;
        for (let i = 0; i < rects.length; i++) {
            const rect = rects[i];
            if (rect.w >= MIN_LOT_SIDE * 2 || rect.h >= MIN_LOT_SIDE * 2) {
                const area = rect.w * rect.h;
                candidates.push({ index: i, area });
                totalArea += area;
            }
        }
        if (!candidates.length) break;

        let pick = Math.random() * totalArea;
        let chosen = candidates[candidates.length - 1].index;
        for (const candidate of candidates) {
            pick -= candidate.area;
            if (pick <= 0) {
                chosen = candidate.index;
                break;
            }
        }

        const parts = bspSplitRect(rects[chosen]);
        if (!parts) break;
        rects.splice(chosen, 1, parts[0], parts[1]);
    }

    return rects;
}

function rectsToGrid(rects, rows, cols) {
    const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
    rects.forEach((rect, index) => {
        const id = index + 1;
        for (let r = rect.r; r < rect.r + rect.h; r++) {
            for (let c = rect.c; c < rect.c + rect.w; c++) {
                grid[r][c] = id;
            }
        }
    });
    return grid;
}

// Dos rectángulos que comparten un tramo de borde (no el lado completo)
// se pueden unir para formar un lote en L o en T.
function sharesPartialEdge(a, b) {
    const verticalTouch = a.c + a.w === b.c || b.c + b.w === a.c;
    if (verticalTouch) {
        const overlap = Math.min(a.r + a.h, b.r + b.h) - Math.max(a.r, b.r);
        const sameSpan = a.r === b.r && a.h === b.h;
        if (overlap > 0 && !sameSpan) return true;
    }
    const horizontalTouch = a.r + a.h === b.r || b.r + b.h === a.r;
    if (horizontalTouch) {
        const overlap = Math.min(a.c + a.w, b.c + b.w) - Math.max(a.c, b.c);
        const sameSpan = a.c === b.c && a.w === b.w;
        if (overlap > 0 && !sameSpan) return true;
    }
    return false;
}

function mergeSomeLots(grid, rects, maxMerges) {
    const used = new Set();
    let merges = 0;
    let attempts = 0;

    while (merges < maxMerges && attempts++ < 40) {
        const pairs = [];
        for (let i = 0; i < rects.length; i++) {
            if (used.has(i)) continue;
            for (let j = i + 1; j < rects.length; j++) {
                if (used.has(j)) continue;
                if (sharesPartialEdge(rects[i], rects[j])) pairs.push([i, j]);
            }
        }
        if (!pairs.length) break;

        const [keepIndex, dropIndex] = pairs[randomInt(0, pairs.length - 1)];
        const keepId = keepIndex + 1;
        const drop = rects[dropIndex];
        for (let r = drop.r; r < drop.r + drop.h; r++) {
            for (let c = drop.c; c < drop.c + drop.w; c++) {
                grid[r][c] = keepId;
            }
        }
        used.add(keepIndex);
        used.add(dropIndex);
        merges++;
    }

    return merges;
}

// Renumera por orden de aparición (lectura izquierda→derecha, arriba→abajo).
function renumberLots(grid) {
    const map = new Map();
    let next = 1;
    for (const row of grid) {
        for (const id of row) {
            if (id > 0 && !map.has(id)) map.set(id, next++);
        }
    }
    return grid.map(row => row.map(id => (id > 0 ? map.get(id) : 0)));
}

function generateRandomGrid() {
    const size = chooseBspSize();
    const area = size.rows * size.cols;
    const maxLots = Math.max(4, Math.floor(area / (MIN_LOT_SIDE * MIN_LOT_SIDE)));
    const target = randomInt(Math.min(6, maxLots), Math.min(12, maxLots));

    const rects = bspPartition(size.rows, size.cols, target);
    const grid = rectsToGrid(rects, size.rows, size.cols);

    // A veces se fusionan dos rectángulos vecinos para obtener lotes en L/T.
    if (rects.length >= 4 && Math.random() < 0.55) {
        const maxMerges = Math.max(1, Math.min(2, Math.floor(rects.length / 4)));
        mergeSomeLots(grid, rects, maxMerges);
    }

    return renumberLots(grid);
}

function countLots(grid) {
    const uniqueLots = new Set();
    for (let row of grid) {
        for (let cell of row) {
            if (cell > 0) uniqueLots.add(cell);
        }
    }
    return uniqueLots.size;
}

function lotsLabel(count) {
    return `${count} ${count === 1 ? 'lote' : 'lotes'}`;
}

function uniquePlanName(name) {
    let candidate = name;
    let suffix = 2;
    while (usedNames.has(candidate)) {
        candidate = `${name} (${suffix++})`;
    }
    usedNames.add(candidate);
    return candidate;
}

function generateRandomPlan() {
    clearContainer();
    const grid = generateRandomGrid();
    const pattern = {
        name: `Manzana ${lotsLabel(countLots(grid))}`,
        grid
    };
    const options = readOutputOptions();
    options.lineWidth = readIntInput('lineWidth', 1, 8, 3);
    createCanvas(pattern, options);
    revealResults();
}

function generatePatterns() {
    const options = readOutputOptions();
    options.lineWidth = readIntInput('lineWidth', 1, 8, 3);
    const count = readIntInput('numPatterns', 1, 12, 6);
    const includeSelectedInput = document.getElementById('includeSelected');
    const includeSelected = includeSelectedInput ? includeSelectedInput.checked : true;

    clearContainer();

    if (includeSelected && selectedPattern) {
        createCanvas({ name: selectedPattern.name, grid: selectedPattern.grid }, options);
    }

    for (let i = 0; i < count; i++) {
        const grid = generateRandomGrid();
        createCanvas({ name: `Manzana ${lotsLabel(countLots(grid))}`, grid }, options);
    }

    revealResults();
}

function clearContainer() {
    const container = document.getElementById('canvasContainer');
    if (container) container.innerHTML = '';
    generatedCanvases = [];
    usedNames.clear();
    updateResults();
}

function updateResults() {
    const count = generatedCanvases.length;
    const countLabel = document.getElementById('resultsCount');
    if (countLabel) {
        countLabel.textContent = count === 1 ? '1 plano' : `${count} planos`;
    }
    const button = document.getElementById('downloadAll');
    if (button) {
        button.disabled = count === 0 || isDownloading;
        button.textContent = count > 0 ? `📥 Descargar todos (${count})` : '📥 Descargar todos';
    }
}

function revealResults() {
    const container = document.getElementById('canvasContainer');
    if (!container || !container.firstElementChild) return;
    const rect = container.getBoundingClientRect();
    if (rect.top > window.innerHeight - 140) {
        container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function createCanvas(pattern, options) {
    const container = document.getElementById('canvasContainer');
    if (!container) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'canvas-wrapper';

    const canvas = document.createElement('canvas');
    const meta = renderPlan(canvas, pattern, options);
    const name = uniquePlanName(pattern.name);

    const info = document.createElement('div');
    info.className = 'canvas-info';
    info.textContent = name;

    const sizeLabel = document.createElement('span');
    sizeLabel.className = 'canvas-size';
    sizeLabel.textContent =
        `${meta.width} × ${meta.height} px · PNG ${meta.width * meta.scale} × ${meta.height * meta.scale}`;
    info.appendChild(sizeLabel);

    const actions = document.createElement('div');
    actions.className = 'canvas-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'canvas-download';
    button.textContent = '⬇ Descargar PNG';
    button.addEventListener('click', event => {
        event.stopPropagation();
        downloadCanvas(canvas, name);
    });
    actions.appendChild(button);

    canvas.title = 'Clic para descargar PNG';
    canvas.addEventListener('click', () => downloadCanvas(canvas, name));

    wrapper.appendChild(canvas);
    wrapper.appendChild(info);
    wrapper.appendChild(actions);
    container.appendChild(wrapper);

    generatedCanvases.push({ canvas, name, meta });
    updateResults();
}

function downloadCanvas(canvas, name) {
    const link = document.createElement('a');
    link.download = `${sanitizeFileName(name)}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
}

function downloadAllImages() {
    if (!generatedCanvases.length) {
        alert('Todavía no hay planos generados.');
        return;
    }
    if (isDownloading) return;

    isDownloading = true;
    updateResults();

    const items = generatedCanvases.slice();
    const total = items.length;

    items.forEach((item, index) => {
        window.setTimeout(() => {
            downloadCanvas(item.canvas, `Plano_${String(index + 1).padStart(2, '0')}_${item.name}`);
            if (index === total - 1) {
                isDownloading = false;
                updateResults();
            }
        }, index * 300);
    });
}

function clearPlans() {
    if (!generatedCanvases.length) return;
    clearContainer();
}

// Eventos del editor (mouse + táctil)
function setupEditorEvents() {
    const canvas = document.getElementById('gridEditor');
    if (!canvas) return;

    canvas.addEventListener('mousedown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        beginPaint(event.clientX, event.clientY);
    });

    canvas.addEventListener('mousemove', event => {
        movePaint(event.clientX, event.clientY);
    });

    window.addEventListener('mouseup', endPaint);

    canvas.addEventListener('mouseleave', () => {
        // Evita un trazo largo al volver a entrar al canvas
        lastPaintCell = null;
    });

    canvas.addEventListener('contextmenu', event => event.preventDefault());

    canvas.addEventListener('touchstart', event => {
        event.preventDefault();
        const touch = event.touches[0];
        if (touch) beginPaint(touch.clientX, touch.clientY);
    }, { passive: false });

    canvas.addEventListener('touchmove', event => {
        if (!isDrawing) return;
        event.preventDefault();
        const touch = event.touches[0];
        if (touch) movePaint(touch.clientX, touch.clientY);
    }, { passive: false });

    canvas.addEventListener('touchend', endPaint);
    canvas.addEventListener('touchcancel', endPaint);
}

function selectColor(option) {
    document.querySelectorAll('.color-option').forEach(opt => {
        const active = opt === option;
        opt.classList.toggle('selected', active);
        opt.setAttribute('aria-pressed', String(active));
    });
    currentColor = Number.parseInt(option.dataset.color, 10) || 0;
}

function setupKeyboardSelection() {
    document.querySelectorAll('.pattern-card').forEach((card, index) => {
        card.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                selectPredefinedPattern(index);
            }
        });
    });

    document.querySelectorAll('.color-option').forEach(option => {
        option.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                selectColor(option);
            }
        });
    });
}

function setupRangeLabels() {
    const lineWidth = document.getElementById('lineWidth');
    if (lineWidth) {
        lineWidth.addEventListener('input', event => {
            const label = document.getElementById('lineWidthValue');
            if (label) label.textContent = `${event.target.value}px`;
        });
    }

    const editorLineWidth = document.getElementById('editorLineWidth');
    if (editorLineWidth) {
        editorLineWidth.addEventListener('input', event => {
            const label = document.getElementById('editorLineWidthValue');
            if (label) label.textContent = `${event.target.value}px`;
        });
    }
}

function setupResizeHandler() {
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            const editorTab = document.getElementById('editor');
            if (!editorTab || !editorTab.classList.contains('active')) return;
            // Solo se reescala el canvas; la grilla dibujada se conserva.
            resizeEditorCanvas();
            drawEditorGrid();
        }, 150);
    });
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    setupRangeLabels();
    setupEditorEvents();
    setupKeyboardSelection();
    setupResizeHandler();

    // Paleta: colores derivados de lotColors (fuente única de verdad)
    document.querySelectorAll('.color-option').forEach(option => {
        const id = Number.parseInt(option.dataset.color, 10) || 0;
        option.style.background = getLotColor(id);
        option.addEventListener('click', () => selectColor(option));
    });

    initializePatternPreviews();
    selectPredefinedPattern(0);
    updateResults();
});