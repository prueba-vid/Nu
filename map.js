// --- MAPA Y CONFIGURACIÓN CARTESIANA ---
let gridHelper, plane, axesGroup = null;

function initMap(scene, objects) {
    // Cuadrícula (Grid) de 50x50 celdas (tamaño total 50, con 50 divisiones de 1x1)
    gridHelper = new THREE.GridHelper(50, 50, 0x888888, 0x444444);
    gridHelper.position.y = 0.001; 
    scene.add(gridHelper);

    // Plano invisible de 50x50 para detectar clics en el suelo
    const planeGeo = new THREE.PlaneGeometry(50, 50);
    planeGeo.rotateX(-Math.PI / 2);
    plane = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ visible: false }));
    scene.add(plane);
    objects.push(plane);

    // Crear Indicadores de Ejes Cartesianos en el suelo
    createCartesianAxesLabels(scene);
}

// Función para generar textos estéticos en los ejes del plano
function createCartesianAxesLabels(scene) {
    axesGroup = new THREE.Group();

    // El offset se calcula como la mitad del tamaño (50 / 2 = 25) más un margen de separación (ej. 1.8)
    const offset = 26.8;
    const labels = [
        { text: "+X (Derecha)", x: offset, y: 0.1, z: 0, color: "#ff5555" }, // Rojo
        { text: "-X (Izquierda)", x: -offset, y: 0.1, z: 0, color: "#55ff55" }, // Verde
        { text: "+Z (Atrás)", x: 0, y: 0.1, z: offset, color: "#ffff55" }, // Amarillo
        { text: "-Z (Adelante)", x: 0, y: 0.1, z: -offset, color: "#5555ff" } // Azul
    ];

    labels.forEach(data => {
        const sprite = createTextSprite(data.text, data.color);
        sprite.position.set(data.x, data.y, data.z);
        axesGroup.add(sprite);
    });

    scene.add(axesGroup);
}

// Utilidad interna para crear sprites con texto nítido
function createTextSprite(message, color) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    context.font = 'Bold 28px Arial';
    
    const metrics = context.measureText(message);
    const textWidth = metrics.width;
    
    canvas.width = textWidth + 20;
    canvas.height = 48;
    
    context.font = 'Bold 28px Arial';
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(message, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.scale.set(2.5, 1.25, 1);
    return sprite;
}

