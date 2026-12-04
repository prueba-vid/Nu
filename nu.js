// Nu.js - Archivo principal seguro para localhost y navegador

let scene, camera, renderer, controls;
let objects = [];
let selectedCube = null;
let raycaster, mouse;

let currentShape = 'cube';
let activeCustomAsset = null;
let copiedData = null;
let navigationMode = false;
let builderMode = true;
let particleManager = null;
let clock = new THREE.Clock();

if (typeof currentResolution === 'undefined') {
    var currentResolution = 512;
}

let history = [];
let historyIndex = -1;

window.addEventListener('DOMContentLoaded', () => {
    init();
    animate();
});

function getFloorPlane() {
    return typeof plane !== 'undefined' ? plane : null;
}

function init() {
    const container = document.getElementById('canvas-container') || document.body;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x222222);

    const width = window.innerWidth || 800;
    const height = window.innerHeight || 600;

    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(10, 15, 20);

    if (typeof initLights === 'function') {
        initLights(scene);
    } else {
        const ambient = new THREE.AmbientLight(0xffffff, 0.8);
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(10, 20, 10);
        scene.add(ambient, dirLight);
    }

    if (typeof initMap === 'function') {
        initMap(scene, objects);
    }

    if (typeof ParticleSystemManager === 'function') {
        particleManager = new ParticleSystemManager(scene);
    }

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    if (typeof THREE.OrbitControls === 'function') {
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 0, 0);
        controls.update();
    }

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    window.addEventListener('resize', onWindowResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    if (typeof setupHUD === 'function') {
        setupHUD();
    }
    saveState();
}

function getColorValue() {
    const el = document.getElementById('color-picker');
    return el ? el.value : '#ff0000';
}

function getOpacityValue() {
    const el = document.getElementById('opacity-picker');
    const val = el ? parseFloat(el.value) : 1;
    return Number.isNaN(val) ? 1 : val;
}

function onPointerDown(event) {
    if (!renderer || !renderer.domElement || !camera) return;

    if (window.innerWidth > window.innerHeight) {
        if (event.clientX > window.innerWidth - 400) return;
    } else {
        if (event.clientY > window.innerHeight - 300) return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const floorPlane = getFloorPlane();
    const targets = objects.length > 0 ? objects : (floorPlane ? [floorPlane] : []);
    const intersects = raycaster.intersectObjects(targets, true);

    if (intersects.length === 0) return;

    const intersect = intersects[0];
    let rootObject = intersect.object;

    while (rootObject.parent && rootObject.parent !== scene) {
        if (objects.includes(rootObject)) break;
        rootObject = rootObject.parent;
    }

    const placeAtNormal = () => {
        const normal = intersect.face ? intersect.face.normal : new THREE.Vector3(0, 1, 0);
        const targetPoint = intersect.point.clone().addScaledVector(normal, 0.5);

        if (currentShape === 'particle-trigger' && particleManager && typeof particleManager.createInvisibleTrigger === 'function') {
            const trig = particleManager.createInvisibleTrigger();
            trig.position.copy(targetPoint).floor().addScalar(0.5);
            objects.push(trig);
            selectCube(trig);
            saveState();
            return;
        }

        if (currentShape === 'particle-custom' && particleManager && typeof particleManager.createCustomParticleEmitter === 'function') {
            const part = particleManager.createCustomParticleEmitter();
            part.position.copy(targetPoint).floor().addScalar(0.5);
            objects.push(part);
            selectCube(part);
            saveState();
            return;
        }

        if (activeCustomAsset) {
            placeCustomAssetAtIntersection(intersect);
            return;
        }

        if (typeof createShapeMesh === 'function') {
            const colorVal = getColorValue();
            const opacityVal = getOpacityValue();
            const newObj = createShapeMesh(currentShape, colorVal, opacityVal);
            newObj.position.copy(targetPoint).floor().addScalar(0.5);
            scene.add(newObj);
            objects.push(newObj);
            selectCube(newObj);
            saveState();
        }
    };

    if (floorPlane && rootObject !== floorPlane) {
        if (builderMode && !navigationMode) {
            placeAtNormal();
        } else {
            selectCube(rootObject);
        }
    } else {
        if (navigationMode) return;
        placeAtNormal();
    }
}

function placeCustomAssetAtIntersection(intersect) {
    const normal = intersect.face ? intersect.face.normal : new THREE.Vector3(0, 1, 0);
    const targetPoint = intersect.point.clone().addScaledVector(normal, 0.5);
    const asset = activeCustomAsset;

    if (asset.type === 'obj' && typeof THREE.OBJLoader === 'function') {
        const loader = new THREE.OBJLoader();
        const obj = loader.parse(asset.data);
        obj.position.copy(targetPoint);
        scene.add(obj);
        objects.push(obj);
        selectCube(obj);
        saveState();
    } else if ((asset.type === 'gltf-text' || asset.type === 'glb-bin') && typeof THREE.GLTFLoader === 'function') {
        const loader = new THREE.GLTFLoader();
        loader.parse(asset.data, '', function (gltf) {
            const model = gltf.scene;
            model.position.copy(targetPoint);
            scene.add(model);
            objects.push(model);
            selectCube(model);
            saveState();
        });
    } else if (asset.type === 'image') {
        const img = new Image();
        img.src = asset.data;
        img.onload = function () {
            const aspect = (img.width && img.height) ? (img.width / img.height) : 1;
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(asset.data, (texture) => {
                if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;

                let planeWidth = 4;
                let planeHeight = 4;
                if (aspect > 1) {
                    planeHeight = 4 / aspect;
                } else {
                    planeWidth = 4 * aspect;
                }

                const planeGeo = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const planeMat = new THREE.MeshBasicMaterial({
                    map: texture, side: THREE.DoubleSide, transparent: true
                });
                const imageMesh = new THREE.Mesh(planeGeo, planeMat);
                imageMesh.userData.textureSrc = asset.data;

                imageMesh.position.copy(targetPoint);
                scene.add(imageMesh);
                objects.push(imageMesh);
                selectCube(imageMesh);
                saveState();
            });
        };
    }
}

function clearSelectionEmissive(obj) {
    if (!obj) return;
    if (obj.material && obj.material.emissive) {
        obj.material.emissive.setHex(0x000000);
    }
    if (obj.children && obj.children.length > 0) {
        obj.traverse((child) => {
            if (child.material && child.material.emissive) {
                child.material.emissive.setHex(0x000000);
            }
        });
    }
}

function applySelectionEmissive(obj) {
    if (!obj) return;
    const colorPicker = document.getElementById('color-picker');
    const opacityPicker = document.getElementById('opacity-picker');

    if (obj.material && obj.material.emissive) {
        obj.material.emissive.setHex(0x333333);
        if (obj.material.color && !obj.material.map && colorPicker) {
            colorPicker.value = "#" + obj.material.color.getHexString();
        }
        if (obj.material.opacity !== undefined && opacityPicker) {
            opacityPicker.value = obj.material.opacity;
        }
    }
    if (obj.children && obj.children.length > 0) {
        obj.traverse((child) => {
            if (child.material && child.material.emissive) {
                child.material.emissive.setHex(0x333333);
            }
        });
    }
    if (typeof updateScaleSlidersFromSelection === 'function') {
        updateScaleSlidersFromSelection(obj);
    }

    const particleDropdown = document.getElementById('particle-dropdown');
    const editObjectDropdown = document.getElementById('edit-object-dropdown');

    if (particleDropdown) particleDropdown.classList.add('hidden');
    if (editObjectDropdown) editObjectDropdown.classList.add('hidden');

    if (obj.userData && (obj.userData.particleType === 'custom' || obj.userData.particleType === 'trigger')) {
        if (particleDropdown && obj.userData.particleType === 'custom') {
            const flowEl = document.getElementById('slider-p-flow');
            const speedEl = document.getElementById('slider-p-speed');
            const lifeEl = document.getElementById('slider-p-life');
            if (flowEl) flowEl.value = obj.userData.flowRate;
            if (speedEl) speedEl.value = obj.userData.speed;
            if (lifeEl) lifeEl.value = obj.userData.lifeTime;

            const flowLabel = document.getElementById('p-flow-label');
            const speedLabel = document.getElementById('p-speed-label');
            const lifeLabel = document.getElementById('p-life-label');
            if (flowLabel) flowLabel.innerText = `🌊 Flujo: ${obj.userData.flowRate} /s`;
            if (speedLabel) speedLabel.innerText = `⚡ Velocidad: ${Number(obj.userData.speed).toFixed(1)}`;
            if (lifeLabel) lifeLabel.innerText = `⏳ Tiempo de vida: ${Number(obj.userData.lifeTime).toFixed(1)}s`;
        }
    }
}

function selectCube(cube) {
    if (selectedCube) {
        clearSelectionEmissive(selectedCube);
    }
    selectedCube = cube;
    if (selectedCube) {
        applySelectionEmissive(selectedCube);
    }
}

function handleFileImport(event) {
    if (typeof handleFileImportModule === 'function') {
        handleFileImportModule(event, scene, objects, currentResolution, (importedObj) => {
            selectCube(importedObj);
            saveState();
        });
    }
}

function convertImageTo3D() {
    if (typeof convertImageTo3DModule === 'function') {
        const newGroup = convertImageTo3DModule(selectedCube, currentResolution, scene, objects, (group) => {
            selectCube(group);
            saveState();
        });
        if (newGroup) {
            selectedCube = null;
        }
    }
}

function saveState() {
    const floorPlane = getFloorPlane();
    history = history.slice(0, historyIndex + 1);

    const snapshot = objects.filter(o => o !== floorPlane).map(o => {
        let textureData = o.userData?.textureSrc || (o.material?.map && o.material.map.image ? o.material.map.image.src : null);
        let isImage = o.geometry instanceof THREE.PlaneGeometry && o.material && o.material.map;
        let isTexturedMesh = o.material && o.material.map && !isImage;

        let isParticle = o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter);
        let isCustomImport = (o instanceof THREE.Group || o.type === 'Group') || (!isImage && !isTexturedMesh && !isParticle && !(o.geometry instanceof THREE.BoxGeometry || o.geometry instanceof THREE.SphereGeometry || o.geometry instanceof THREE.CylinderGeometry || o.geometry instanceof THREE.ConeGeometry));

        let geomType = isImage ? 'image' : (isTexturedMesh ? 'textured-mesh' : (isParticle ? (o.userData.particleType === 'trigger' ? 'particle-trigger' : 'particle-custom') : (isCustomImport ? 'imported' : (typeof getGeometryType === 'function' ? getGeometryType(o.geometry) : 'cube'))));

        let clonedObjectJson = null;
        if (isCustomImport && typeof o.toJSON === 'function') {
            clonedObjectJson = o.toJSON();
        }

        return {
            geomType: geomType,
            pos: o.position.clone(),
            scale: o.scale.clone(),
            rot: o.rotation.clone(),
            color: o.material && o.material.color ? o.material.color.getHex() : 0xffffff,
            opacity: o.material ? o.material.opacity : 1,
            isImage: isImage,
            isTexturedMesh: isTexturedMesh,
            isParticle: isParticle,
            particleData: isParticle ? JSON.parse(JSON.stringify(o.userData)) : null,
            textureSrc: textureData,
            geoWidth: isImage && o.geometry.parameters ? o.geometry.parameters.width : 4,
            geoHeight: isImage && o.geometry.parameters ? o.geometry.parameters.height : 4,
            isImported: isCustomImport,
            objectJson: clonedObjectJson
        };
    });

    history.push(snapshot);
    historyIndex++;
}

function undo() {
    if (historyIndex > 0) {
        historyIndex--;
        loadState(history[historyIndex]);
    }
}

function redo() {
    if (historyIndex < history.length - 1) {
        historyIndex++;
        loadState(history[historyIndex]);
    }
}

function loadState(snapshot) {
    const floorPlane = getFloorPlane();
    objects.forEach(o => {
        if (o !== floorPlane) {
            if (o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter) && particleManager && typeof particleManager.removeEmitter === 'function') {
                particleManager.removeEmitter(o);
            } else {
                scene.remove(o);
            }
        }
    });
    objects = floorPlane ? [floorPlane] : [];
    selectedCube = null;

    snapshot.forEach(data => {
        if (data.isParticle && particleManager) {
            let mesh = data.geomType === 'particle-trigger'
                ? particleManager.createInvisibleTrigger()
                : particleManager.createCustomParticleEmitter();
            mesh.position.copy(data.pos);
            mesh.scale.copy(data.scale);
            mesh.rotation.copy(data.rot);
            if (data.particleData) {
                mesh.userData = JSON.parse(JSON.stringify(data.particleData));
                mesh.userData.particles = [];
            }
            objects.push(mesh);
        } else if (data.textureSrc && (data.isImage || data.isTexturedMesh)) {
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(data.textureSrc, (texture) => {
                if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;

                let geo;
                if (data.isImage) {
                    geo = new THREE.PlaneGeometry(data.geoWidth, data.geoHeight);
                } else {
                    if (data.geomType === 'sphere') geo = new THREE.SphereGeometry(0.5, 32, 32);
                    else if (data.geomType === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
                    else if (data.geomType === 'triangle') geo = new THREE.ConeGeometry(0.5, 1, 4);
                    else geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
                }

                const mat = new THREE.MeshBasicMaterial({
                    map: texture, side: THREE.DoubleSide, transparent: data.opacity < 1,
                    opacity: data.opacity
                });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.userData.textureSrc = data.textureSrc;
                mesh.position.copy(data.pos);
                mesh.scale.copy(data.scale);
                mesh.rotation.copy(data.rot);
                scene.add(mesh);
                objects.push(mesh);
            });
        } else if (data.isImported && data.objectJson && typeof THREE.ObjectLoader === 'function') {
            const loader = new THREE.ObjectLoader();
            const loadedObj = loader.parse(data.objectJson);
            loadedObj.position.copy(data.pos);
            loadedObj.scale.copy(data.scale);
            loadedObj.rotation.copy(data.rot);
            scene.add(loadedObj);
            objects.push(loadedObj);
        } else if (typeof createShapeMesh === 'function') {
            const mesh = createShapeMesh(data.geomType, data.color, data.opacity);
            mesh.position.copy(data.pos);
            mesh.scale.copy(data.scale);
            mesh.rotation.copy(data.rot);
            scene.add(mesh);
            objects.push(mesh);
        }
    });
}

function onWindowResize() {
    if (!camera || !renderer) return;
    const width = window.innerWidth || 800;
    const height = window.innerHeight || 600;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock ? clock.getDelta() : 0.016;
    if (particleManager && typeof particleManager.update === 'function') {
        particleManager.update(delta);
    }
    if (renderer && scene && camera) {
        renderer.render(scene, camera);
    }
}

