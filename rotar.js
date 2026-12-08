// rotar.js

function setupRotationLogic() {
    // Lógica de las ruedas deslizantes de rotación con exclusividad mutua
    const wheelContainer1 = document.getElementById('wheel-container-1');
    const wheelContainer2 = document.getElementById('wheel-container-2');
    const btnRotImg = document.getElementById('btn-rot-img');
    const btnRotVert = document.getElementById('btn-rot-vert');

    if (btnRotImg && wheelContainer1 && wheelContainer2) {
        btnRotImg.addEventListener('click', () => {
            const isOpen = wheelContainer1.style.display !== 'none';
            wheelContainer1.style.display = isOpen ? 'none' : 'flex';
            wheelContainer2.style.display = 'none'; // Exclusividad
        });
    }

    if (btnRotVert && wheelContainer1 && wheelContainer2) {
        btnRotVert.addEventListener('click', () => {
            const isOpen = wheelContainer2.style.display !== 'none';
            wheelContainer2.style.display = isOpen ? 'none' : 'flex';
            wheelContainer1.style.display = 'none'; // Exclusividad
        });
    }

    // Rueda 1: Rotación horizontal (de un lado a otro / Eje Y mundial)
    setupRotationWheel('wheel-track-1', 'wheel-knob-1', (angleDelta) => {
        if (selectedCube) {
            selectedCube.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), angleDelta);
            saveState();
        }
    });

    // Rueda 2: Rotación vertical (de abajo hacia arriba / Eje X mundial)
    setupRotationWheel('wheel-track-2', 'wheel-knob-2', (angleDelta) => {
        if (selectedCube) {
            selectedCube.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), angleDelta);
            saveState();
        }
    });
}

function setupRotationWheel(trackId, knobId, onRotate) {
    const track = document.getElementById(trackId);
    const knob = document.getElementById(knobId);
    if (!track || !knob) return;

    let isDragging = false;
    let currentAngle = 0;

    function handleInteraction(clientX, clientY) {
        const rect = track.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = clientX - centerX;
        const dy = clientY - centerY;
        const rad = Math.atan2(dy, dx);
        
        let angleDelta = rad - currentAngle;
        
        // Normalización correcta para evitar saltos y bloqueos al dar la vuelta completa
        if (angleDelta > Math.PI) {
            angleDelta -= Math.PI * 2;
        } else if (angleDelta < -Math.PI) {
            angleDelta += Math.PI * 2;
        }

        if (angleDelta !== 0) {
            onRotate(angleDelta);
        }
        currentAngle = rad;

        const radius = rect.width / 2 - 11;
        const knobX = Math.cos(rad) * radius;
        const knobY = Math.sin(rad) * radius;
        knob.style.transform = `translate(${knobX}px, ${knobY}px)`;
    }

    track.addEventListener('pointerdown', (e) => {
        isDragging = true;
        track.setPointerCapture(e.pointerId);
        const rect = track.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        currentAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX);
        handleInteraction(e.clientX, e.clientY);
    });

    track.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        handleInteraction(e.clientX, e.clientY);
    });

    const stopDrag = (e) => {
        if (isDragging) {
            isDragging = false;
            try {
                track.releasePointerCapture(e.pointerId);
            } catch (err) {}
        }
    };

    track.addEventListener('pointerup', stopDrag);
    track.addEventListener('pointercancel', stopDrag);
}

