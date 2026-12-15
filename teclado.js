// teclado.js - Atajos de teclado independientes para PC con rotación orbital continua

document.addEventListener('DOMContentLoaded', () => {
    // Estado de las flechas presionadas para rotación continua en circunferencia
    const arrowKeys = {
        ArrowLeft: false,
        ArrowRight: false,
        ArrowUp: false,
        ArrowDown: false
    };

    const ORBIT_SPEED = 0.03; // Velocidad de giro en radianes por fotograma

    // Helper para disparar el clic del botón táctil correspondiente
    const triggerButton = (id, e) => {
        const btn = document.getElementById(id);
        if (btn) {
            if (e) e.preventDefault();
            btn.click();
        }
    };

    window.addEventListener('keydown', (e) => {
        // Evitar que los atajos se disparen si el usuario está escribiendo en un input o selector
        const tag = e.target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

        // Ignorar si se presionan combinaciones con Ctrl, Alt o Meta (Cmd)
        if (e.ctrlKey || e.altKey || e.metaKey) return;

        // Registrar flechas direccionales para movimiento orbital continuo
        if (e.key in arrowKeys) {
            e.preventDefault();
            arrowKeys[e.key] = true;
            return;
        }

        const key = e.key.toLowerCase();

        // --- Movimiento 1x (Paso 1.0) ---
        if (key === 'w') {
            triggerButton('m-fwd', e);   // Adelante
        } else if (key === 's') {
            triggerButton('m-back', e);  // Atrás
        } else if (key === 'a') {
            triggerButton('m-left', e);  // Izquierda (-X)
        } else if (key === 'd') {
            triggerButton('m-right', e); // Derecha (+X)
        } else if (e.code === 'Space' || e.key === ' ') {
            triggerButton('m-up', e);    // Subir 1x (+Y)
        } else if (key === 'x') {
            triggerButton('m-down', e);  // Bajar 1x (-Y)
        }

        // --- Deshacer y Regresar (Rehacer) con 1 y 2 ---
        else if (key === '1') {
            triggerButton('btn-undo', e); // 1 = Deshacer
        } else if (key === '2') {
            triggerButton('btn-redo', e); // 2 = Regresar (Rehacer)
        }

        // --- Modos de Inspección y Selección ---
        else if (key === 'b') {
            triggerButton('btn-toggle-nav', e);  // B = Modo Navegación / Inspección
        } else if (key === 'c') {
            triggerButton('btn-toggle-mode', e); // C = Modo Construir / Seleccionar
        }
    });

    window.addEventListener('keyup', (e) => {
        if (e.key in arrowKeys) {
            arrowKeys[e.key] = false;
        }
    });

    // Limpiar teclas si la ventana pierde el foco (evita que la cámara quede girando sola)
    window.addEventListener('blur', () => {
        Object.keys(arrowKeys).forEach(k => arrowKeys[k] = false);
    });

    // Bucle de animación independiente para rotar la cámara en circunferencia alrededor del objetivo
    function updateCameraOrbit() {
        requestAnimationFrame(updateCameraOrbit);

        const isRotating = arrowKeys.ArrowLeft || arrowKeys.ArrowRight || arrowKeys.ArrowUp || arrowKeys.ArrowDown;
        if (!isRotating || typeof camera === 'undefined' || typeof controls === 'undefined') return;

        // Vector desde el punto objetivo (controls.target) hacia la cámara
        const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);

        // Giro horizontal completo (360° sin límites) - Invertido a como estaba antes
        if (arrowKeys.ArrowLeft) {
            spherical.theta -= ORBIT_SPEED; // Gira en circunferencia hacia la izquierda
        }
        if (arrowKeys.ArrowRight) {
            spherical.theta += ORBIT_SPEED; // Gira en circunferencia hacia la derecha
        }

        // Giro vertical completo (360° o limitado según prefieras)
        if (arrowKeys.ArrowUp) {
            spherical.phi -= ORBIT_SPEED;
        }
        if (arrowKeys.ArrowDown) {
            spherical.phi += ORBIT_SPEED;
        }

        // Evitar inversión brusca en los polos exactos (0 y PI) para que Three.js no voltee la cámara de cabeza
        const EPS = 0.001;
        spherical.phi = Math.max(EPS, Math.min(Math.PI - EPS, spherical.phi));

        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
        controls.update();
    }

    updateCameraOrbit();
});

