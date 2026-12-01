// Resolucion.js - Lógica modular para el manejo de resolución hasta 4K (3840x3840)

let currentResolution = 512;
const MAX_RESOLUTION = 3840;

function setupResolutionLogic(onResolutionChange) {
    const resSlider = document.getElementById('res-slider');
    const resLabel = document.getElementById('res-label');

    if (!resSlider || !resLabel) return;

    // Configuramos el rango del slider hasta 4K (3840)
    resSlider.max = MAX_RESOLUTION;
    resSlider.value = currentResolution;
    resLabel.innerText = `📐 Res: ${currentResolution}x${currentResolution}`;

    resSlider.addEventListener('input', (e) => {
        currentResolution = parseInt(e.target.value);
        resLabel.innerText = `📐 Res: ${currentResolution}x${currentResolution}`;

        if (typeof onResolutionChange === 'function') {
            onResolutionChange(currentResolution);
        }
    });

    resSlider.addEventListener('change', () => {
        if (typeof saveState === 'function') {
            saveState();
        }
    });
}

