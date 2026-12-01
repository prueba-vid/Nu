// escala.js - Módulo de control y gestión de la escala de los objetos

function setupScaleLogic() {
    const scaleAxes = ['x', 'y', 'z'];
    const scaleElements = scaleAxes.reduce((acc, axis) => {
        acc[axis] = {
            slider: document.getElementById(`slider-scale-${axis}`),
            label: document.getElementById(`scale-${axis}-label`)
        };
        return acc;
    }, {});

    const icons = { x: '↔️ Escala X', y: '↕️ Escala Y', z: '↖️ Escala Z' };

    function onScaleInputChange() {
        if (!selectedCube || selectedCube === plane) return;
        const vals = {};
        scaleAxes.forEach(axis => {
            vals[axis] = parseFloat(scaleElements[axis].slider.value);
            scaleElements[axis].label.innerText = `${icons[axis]} (${vals[axis].toFixed(2)}x)`;
        });
        selectedCube.scale.set(vals.x, vals.y, vals.z);
        saveState();
    }

    scaleAxes.forEach(axis => {
        if (scaleElements[axis].slider) {
            scaleElements[axis].slider.addEventListener('input', onScaleInputChange);
        }
    });

    const resetBtn = document.getElementById('btn-scale-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (!selectedCube || selectedCube === plane) return;
            selectedCube.scale.set(1, 1, 1);
            scaleAxes.forEach(axis => {
                if (scaleElements[axis].slider) scaleElements[axis].slider.value = 1;
                scaleElements[axis].label.innerText = `${icons[axis]} (1.00x)`;
            });
            saveState();
        });
    }

    // Lógica para los botones de aumento infinito (+x, +y, +z)
    scaleAxes.forEach(axis => {
        const plusBtn = document.getElementById(`btn-scale-plus-${axis}`);
        if (plusBtn) {
            plusBtn.addEventListener('click', () => {
                if (!selectedCube || selectedCube === plane) return;
                
                // Multiplica la escala actual en cada toque para permitir un crecimiento libre e infinito
                selectedCube.scale[axis] *= 1.5;
                const currentVal = selectedCube.scale[axis];

                if (scaleElements[axis].slider) {
                    const maxSlider = parseFloat(scaleElements[axis].slider.max);
                    // Si supera el límite de la barra, la barra se queda al máximo visualmente
                    scaleElements[axis].slider.value = currentVal <= maxSlider ? currentVal : maxSlider;
                }
                if (scaleElements[axis].label) {
                    scaleElements[axis].label.innerText = `${icons[axis]} (${currentVal.toFixed(2)}x)`;
                }
                saveState();
            });
        }
    });
}

function updateScaleSlidersFromSelection(obj) {
    const scaleAxes = ['x', 'y', 'z'];
    const icons = { x: '↔️ Escala X', y: '↕️ Escala Y', z: '↖️ Escala Z' };

    const scaleElements = scaleAxes.reduce((acc, axis) => {
        acc[axis] = {
            slider: document.getElementById(`slider-scale-${axis}`),
            label: document.getElementById(`scale-${axis}-label`)
        };
        return acc;
    }, {});

    if (obj && obj.scale) {
        scaleAxes.forEach(axis => {
            const val = obj.scale[axis];
            if (scaleElements[axis].slider) {
                const maxSlider = parseFloat(scaleElements[axis].slider.max);
                scaleElements[axis].slider.value = val <= maxSlider ? val : maxSlider;
            }
            if (scaleElements[axis].label) {
                scaleElements[axis].label.innerText = `${icons[axis]} (${val.toFixed(2)}x)`;
            }
        });
    }
}

