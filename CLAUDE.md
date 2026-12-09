# CLAUDE.md

Las instrucciones y el contexto de este proyecto para agentes de IA están en **[AGENTS.md](./AGENTS.md)**. Léelo antes de tocar cualquier archivo.

Resumen mínimo (el detalle está en `AGENTS.md`):

- App **estática**: `index.html` + `css/styles.css` + `js/script.js`. Sin framework, sin dependencias, sin build. No lo conviertas en un proyecto con bundler salvo petición explícita.
- Toda la lógica vive en `js/script.js`; las funciones llamadas desde `onclick` deben seguir siendo **globales**.
- Modelo de datos: matriz de enteros `grid[row][col]` (`0` = vacío, `1..N` = ID de lote). El **plano final se dibuja solo con líneas**; el color es ayuda visual del editor y las miniaturas.
- Generación con **BSP**: `MIN_LOT_SIDE = 2` garantiza que no haya lotes 1×1; las fusiones crean lotes en L/T. No rompas esos invariantes.
- El editor **conserva el dibujo** al cambiar de pestaña o redimensionar; no llames `createGrid()` en esos casos.
- UI y comentarios en **español**; identificadores en inglés. Indentación de 4 espacios.
- Antes de dar un cambio por terminado, ejecuta el checklist de verificación manual de `AGENTS.md` §9.
