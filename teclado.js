// teclado.js - Atajos de teclado independientes para PC sin interferir con controles táctiles móviles

document.addEventListener('DOMContentLoaded', () => {
    window.addEventListener('keydown', (e) => {
        // Evitar que los atajos se disparen si el usuario está escribiendo en un input o selector
        const tag = e.target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

        // Ignorar si se presionan combinaciones con Ctrl, Alt o Meta (Cmd)
        if (e.ctrlKey || e.altKey || e.metaKey) return;

        const key = e.key.toLowerCase();

        // Helper para disparar el clic del botón táctil correspondiente sin duplicar lógica
        const triggerButton = (id) => {
            const btn = document.getElementById(id);
            if (btn) {
                e.preventDefault();
                btn.click();
            }
        };

        // --- Movimiento 1x (Paso 1.0) ---
        if (key === 'w') {
            triggerButton('m-fwd');   // Adelante
        } else if (key === 's') {
            triggerButton('m-back');  // Atrás
        } else if (key === 'a') {
            triggerButton('m-left');  // Izquierda (-X)
        } else if (key === 'd') {
            triggerButton('m-right'); // Derecha (+X)
        } else if (e.code === 'Space' || e.key === ' ') {
            triggerButton('m-up');    // Subir 1x (+Y)
        } else if (key === 'x') {
            triggerButton('m-down');  // Bajar 1x (-Y)
        }

        // --- Deshacer y Restablecer (Rehacer) ---
        else if (e.key === 'ArrowLeft') {
            triggerButton('btn-undo'); // Flecha izquierda = Deshacer
        } else if (e.key === 'ArrowRight') {
            triggerButton('btn-redo'); // Flecha derecha = Restablecer / Rehacer
        }

        // --- Modos de Inspección y Selección ---
        else if (key === 'b') {
            triggerButton('btn-toggle-nav');  // B = Modo Navegación / Inspección
        } else if (key === 'c') {
            triggerButton('btn-toggle-mode'); // C = Modo Construir / Seleccionar
        }
    });
});

