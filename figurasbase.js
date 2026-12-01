// Figurasbase.js - Manejo de geometrías y creación de formas 3D

function createShapeGeometry(shapeType) {
    if (shapeType === 'sphere') {
        return new THREE.SphereGeometry(0.5, 8, 8);
    } else if (shapeType === 'cylinder') {
        return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    } else if (shapeType === 'triangle') {
        return new THREE.ConeGeometry(0.5, 1, 3);
    } else {
        const boxGeo = new THREE.BoxGeometry(1, 1, 1);
        return boxGeo.toNonIndexed(); 
    }
}

function createShapeMesh(shapeType, colorVal, opacityVal) {
    const shapeGeo = createShapeGeometry(shapeType);
    const shapeMat = new THREE.MeshLambertMaterial({ 
        color: colorVal, 
        transparent: opacityVal < 1, 
        opacity: opacityVal,
        side: THREE.DoubleSide 
    });
    return new THREE.Mesh(shapeGeo, shapeMat);
}

function getGeometryType(geometry) {
    if (geometry instanceof THREE.SphereGeometry) return 'sphere';
    if (geometry instanceof THREE.CylinderGeometry) return 'cylinder';
    if (geometry instanceof THREE.ConeGeometry) return 'triangle';
    return 'cube';
}

