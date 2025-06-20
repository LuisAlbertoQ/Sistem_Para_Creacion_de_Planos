let generatedCanvases = [];
let selectedPattern = null;
let currentColor = 0;
let isDrawing = false;
let editorGrid = [];
let gridRows = 4;
let gridCols = 4;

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
    8: '#34495e'  // Gris oscuro
};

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
        name: "Forma L",
        grid: [
            [1, 1, 1, 2],
            [1, 1, 1, 2],
            [1, 1, 1, 2],
            [3, 3, 3, 2]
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

function switchTab(tabName) {
    // Ocultar todos los contenidos
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    // Desactivar todas las pestañas
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Activar la pestaña seleccionada
    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
    
    // Inicializar el editor si se selecciona
    if (tabName === 'editor') {
        createGrid();
    }
}

function createGrid() {
    gridRows = parseInt(document.getElementById('gridRows').value);
    gridCols = parseInt(document.getElementById('gridCols').value);
    
    // Inicializar la grilla
    editorGrid = Array(gridRows).fill().map(() => Array(gridCols).fill(0));
    
    // Configurar el canvas del editor
    const canvas = document.getElementById('gridEditor');
    const ctx = canvas.getContext('2d');
    
    // Ajustar tamaño del canvas
    const container = canvas.parentElement;
    const maxSize = Math.min(400, window.innerWidth - 40);
    
    canvas.width = maxSize;
    canvas.height = maxSize;
    
    drawEditorGrid();
    updateGridInfo();
}

function drawEditorGrid() {
    const canvas = document.getElementById('gridEditor');
    const ctx = canvas.getContext('2d');
    const cellWidth = canvas.width / gridCols;
    const cellHeight = canvas.height / gridRows;
    
    // Limpiar canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Dibujar celdas
    for (let row = 0; row < gridRows; row++) {
        for (let col = 0; col < gridCols; col++) {
            const x = col * cellWidth;
            const y = row * cellHeight;
            
            // Color de fondo
            ctx.fillStyle = lotColors[editorGrid[row][col]];
            ctx.fillRect(x, y, cellWidth, cellHeight);
            
            // Borde
            ctx.strokeStyle = '#2c3e50';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, cellWidth, cellHeight);
        }
    }
}

function getCellFromPosition(x, y) {
    const canvas = document.getElementById('gridEditor');
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const canvasX = (x - rect.left) * scaleX;
    const canvasY = (y - rect.top) * scaleY;
    
    const cellWidth = canvas.width / gridCols;
    const cellHeight = canvas.height / gridRows;
    
    const col = Math.floor(canvasX / cellWidth);
    const row = Math.floor(canvasY / cellHeight);
    
    return { row, col };
}

function paintCell(row, col) {
    if (row >= 0 && row < gridRows && col >= 0 && col < gridCols) {
        editorGrid[row][col] = currentColor;
        drawEditorGrid();
        updateGridInfo();
    }
}

function updateGridInfo() {
    const uniqueLots = new Set();
    for (let row of editorGrid) {
        for (let cell of row) {
            if (cell > 0) uniqueLots.add(cell);
        }
    }
    document.getElementById('gridInfo').textContent = `Lotes creados: ${uniqueLots.size}`;
}

function clearGrid() {
    editorGrid = Array(gridRows).fill().map(() => Array(gridCols).fill(0));
    drawEditorGrid();
    updateGridInfo();
}

function generateFromEditor() {
    const lotCount = countLots(editorGrid);
    if (lotCount === 0) {
        alert('Por favor, dibuja al menos un lote antes de generar el plano');
        return;
    }
    
    const pattern = {
        name: `Diseño Manual (${lotCount} lotes)`,
        grid: editorGrid.map(row => [...row]) // Clonar la grilla
    };
    
    const canvasSize = 500; // Tamaño fijo para el editor
    const lineWidth = parseInt(document.getElementById('editorLineWidth').value);
    
    createCanvas(pattern, canvasSize, lineWidth);
}

// Funciones para manejar patrones predefinidos
function initializePatternPreviews() {
    const miniSize = 120;
    lotPatterns.forEach((pattern, index) => {
        const canvas = document.getElementById(`patternMini${index}`);
        canvas.width = miniSize;
        canvas.height = miniSize;
        
        const ctx = canvas.getContext('2d');
        const grid = pattern.grid;
        const rows = grid.length;
        const cols = grid[0].length;
        const cellWidth = miniSize / cols;
        const cellHeight = miniSize / rows;
        
        // Dibujar el fondo blanco
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, miniSize, miniSize);
        
        // Dibujar los lotes con colores semitransparentes
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const lotId = grid[row][col];
                if (lotId > 0) {
                    ctx.fillStyle = lotColors[lotId] + '80'; // 80 = 50% de opacidad
                    ctx.fillRect(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
                }
            }
        }
        
        // Dibujar las líneas de la cuadrícula
        ctx.strokeStyle = '#2c3e50';
        ctx.lineWidth = 2;
        
        // Dibujar bordes exteriores
        ctx.strokeRect(0, 0, miniSize, miniSize);
        
        // Dibujar líneas internas basadas en diferencias entre celdas
        ctx.beginPath();
        
        // Líneas verticales
        for (let col = 1; col < cols; col++) {
            for (let row = 0; row < rows; row++) {
                if (grid[row][col - 1] !== grid[row][col]) {
                    const x = col * cellWidth;
                    ctx.moveTo(x, row * cellHeight);
                    ctx.lineTo(x, (row + 1) * cellHeight);
                }
            }
        }
        
        // Líneas horizontales
        for (let row = 1; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                if (grid[row - 1][col] !== grid[row][col]) {
                    const y = row * cellHeight;
                    ctx.moveTo(col * cellWidth, y);
                    ctx.lineTo((col + 1) * cellWidth, y);
                }
            }
        }
        
        ctx.stroke();
    });
}

function selectPredefinedPattern(index) {
    // Quitar selección anterior
    document.querySelectorAll('.pattern-card').forEach(card => {
        card.classList.remove('selected');
    });
    
    // Seleccionar nuevo patrón
    document.querySelectorAll('.pattern-card')[index].classList.add('selected');
    selectedPattern = lotPatterns[index];
    
    // Resaltar el canvas seleccionado
    const canvas = document.getElementById(`patternMini${index}`);
    canvas.style.borderColor = '#e74c3c';
    canvas.style.boxShadow = '0 0 10px rgba(231, 76, 60, 0.3)';
}

function drawGridPattern(canvas, grid, lineWidth = 3) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    
    // Limpiar canvas
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, size, size);
    
    const rows = grid.length;
    const cols = grid[0].length;
    const cellWidth = size / cols;
    const cellHeight = size / rows;
    
    // Configurar líneas
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = lineWidth;
    
    // Dibujar borde exterior
    ctx.strokeRect(0, 0, size, size);
    
    // Dibujar líneas internas basadas en diferencias entre celdas
    ctx.beginPath();
    
    // Líneas verticales
    for (let col = 1; col < cols; col++) {
        for (let row = 0; row < rows; row++) {
            if (grid[row][col - 1] !== grid[row][col]) {
                const x = col * cellWidth;
                const y1 = row * cellHeight;
                const y2 = (row + 1) * cellHeight;
                ctx.moveTo(x, y1);
                ctx.lineTo(x, y2);
            }
        }
    }
    
    // Líneas horizontales
    for (let row = 1; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            if (grid[row - 1][col] !== grid[row][col]) {
                const y = row * cellHeight;
                const x1 = col * cellWidth;
                const x2 = (col + 1) * cellWidth;
                ctx.moveTo(x1, y);
                ctx.lineTo(x2, y);
            }
        }
    }
    
    ctx.stroke();
}

function generateRandomGrid() {
    const sizes = [
        { rows: 4, cols: 4 },
        { rows: 3, cols: 4 },
        { rows: 4, cols: 3 },
        { rows: 5, cols: 4 },
        { rows: 4, cols: 5 }
    ];
    
    const size = sizes[Math.floor(Math.random() * sizes.length)];
    const grid = Array(size.rows).fill().map(() => Array(size.cols).fill(0));
    
    let lotId = 1;
    const visited = Array(size.rows).fill().map(() => Array(size.cols).fill(false));
    
    for (let row = 0; row < size.rows; row++) {
        for (let col = 0; col < size.cols; col++) {
            if (!visited[row][col]) {
                const lotTypes = [
                    { w: 1, h: 1, prob: 0.3 },
                    { w: 2, h: 1, prob: 0.3 },
                    { w: 1, h: 2, prob: 0.3 },
                    { w: 2, h: 2, prob: 0.1 }
                ];
                
                const rand = Math.random();
                let cumProb = 0;
                let selectedLot = lotTypes[0];
                
                for (const lotType of lotTypes) {
                    cumProb += lotType.prob;
                    if (rand <= cumProb) {
                        selectedLot = lotType;
                        break;
                    }
                }
                
                const canFit = row + selectedLot.h <= size.rows && 
                              col + selectedLot.w <= size.cols &&
                              canPlaceLot(grid, visited, row, col, selectedLot.w, selectedLot.h);
                
                if (canFit) {
                    placeLot(grid, visited, row, col, selectedLot.w, selectedLot.h, lotId);
                } else {
                    placeLot(grid, visited, row, col, 1, 1, lotId);
                }
                
                lotId++;
            }
        }
    }
    
    return grid;
}

function canPlaceLot(grid, visited, startRow, startCol, width, height) {
    for (let r = startRow; r < startRow + height; r++) {
        for (let c = startCol; c < startCol + width; c++) {
            if (visited[r][c]) return false;
        }
    }
    return true;
}

function placeLot(grid, visited, startRow, startCol, width, height, lotId) {
    for (let r = startRow; r < startRow + height; r++) {
        for (let c = startCol; c < startCol + width; c++) {
            grid[r][c] = lotId;
            visited[r][c] = true;
        }
    }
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

function generateCustomPattern() {
    clearContainer();
    const grid = generateRandomGrid();
    const lotCount = countLots(grid);
    const pattern = {
        name: `Patrón ${lotCount} lotes`,
        grid: grid
    };
    
    const canvasSize = parseInt(document.getElementById('canvasSize').value);
    const lineWidth = parseInt(document.getElementById('lineWidth').value);
    
    createCanvas(pattern, canvasSize, lineWidth);
}

function generatePatterns() {
    clearContainer();
    
    const canvasSize = parseInt(document.getElementById('canvasSize').value);
    const lineWidth = parseInt(document.getElementById('lineWidth').value);
    const numPatterns = parseInt(document.getElementById('numPatterns').value);
    
    // Generar el patrón seleccionado primero
    if (selectedPattern) {
        createCanvas(selectedPattern, canvasSize, lineWidth);
    }
    
    // Generar patrones aleatorios adicionales
    for (let i = 0; i < numPatterns; i++) {
        const grid = generateRandomGrid();
        const lotCount = countLots(grid);
        const pattern = {
            name: `Patrón ${lotCount} lotes`,
            grid: grid
        };
        createCanvas(pattern, canvasSize, lineWidth);
    }
}

function clearContainer() {
    const container = document.getElementById('canvasContainer');
    container.innerHTML = '';
    generatedCanvases = [];
}

function createCanvas(pattern, size, lineWidth) {
    const container = document.getElementById('canvasContainer');
    
    const wrapper = document.createElement('div');
    wrapper.className = 'canvas-wrapper';
    
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    
    const info = document.createElement('div');
    info.className = 'canvas-info';
    info.textContent = pattern.name;
    
    drawGridPattern(canvas, pattern.grid, lineWidth);
    
    canvas.onclick = () => downloadCanvas(canvas, pattern.name);
    
    wrapper.appendChild(canvas);
    wrapper.appendChild(info);
    container.appendChild(wrapper);
    
    generatedCanvases.push({canvas, name: pattern.name});
}

function downloadCanvas(canvas, name) {
    const link = document.createElement('a');
    link.download = `${name.replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}

function downloadAllImages() {
    if (generatedCanvases.length === 0) {
        alert('No hay planos generados para descargar');
        return;
    }
    
    generatedCanvases.forEach((item, index) => {
        setTimeout(() => {
            downloadCanvas(item.canvas, `Plano_${index + 1}_${item.name}`);
        }, index * 300);
    });
}

// Manejo de eventos táctiles para el editor
function setupTouchEvents() {
    const canvas = document.getElementById('gridEditor');
    
    function handleTouch(e) {
        e.preventDefault();
        const touch = e.touches[0] || e.changedTouches[0];
        const { row, col } = getCellFromPosition(touch.clientX, touch.clientY);
        paintCell(row, col);
    }
    
    canvas.addEventListener('touchstart', (e) => {
        isDrawing = true;
        handleTouch(e);
    });
    
    canvas.addEventListener('touchmove', (e) => {
        if (isDrawing) {
            handleTouch(e);
        }
    });
    
    canvas.addEventListener('touchend', () => {
        isDrawing = false;
    });
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    // Inicializar controles
    document.getElementById('lineWidth').addEventListener('input', (e) => {
        document.getElementById('lineWidthValue').textContent = e.target.value + 'px';
    });
    
    const editorLineWidth = document.getElementById('editorLineWidth');
    if (editorLineWidth) {
        editorLineWidth.addEventListener('input', (e) => {
            document.getElementById('editorLineWidthValue').textContent = e.target.value + 'px';
        });
    }
    
    // Event listeners para la paleta de colores
    document.querySelectorAll('.color-option').forEach(option => {
        option.addEventListener('click', () => {
            document.querySelectorAll('.color-option').forEach(opt => 
                opt.classList.remove('selected'));
            option.classList.add('selected');
            currentColor = parseInt(option.dataset.color);
        });
    });
    
    // Inicializar patrones predefinidos
    initializePatternPreviews();
    selectPredefinedPattern(0); // Seleccionar el primer patrón por defecto
    
    // Configurar eventos táctiles
    setupTouchEvents();
    
    // Configurar eventos del editor
    const canvas = document.getElementById('gridEditor');
    
    canvas.addEventListener('mousedown', (e) => {
        isDrawing = true;
        const { row, col } = getCellFromPosition(e.clientX, e.clientY);
        paintCell(row, col);
    });
    
    canvas.addEventListener('mousemove', (e) => {
        if (isDrawing) {
            const { row, col } = getCellFromPosition(e.clientX, e.clientY);
            paintCell(row, col);
        }
    });
    
    canvas.addEventListener('mouseup', () => {
        isDrawing = false;
    });
    
    canvas.addEventListener('mouseleave', () => {
        isDrawing = false;
    });
    
    // Redimensionamiento de ventana
    window.addEventListener('resize', () => {
        if (document.getElementById('editor').classList.contains('active')) {
            createGrid();
        }
    });
});