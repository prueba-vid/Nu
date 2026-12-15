// Nu.js - Archivo principal actualizado con serialización completa de texturas y sincronización de animación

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

let history = [];
let historyIndex = -1;

init();
animate();

function notifyAnimationFrameUpdated() {
    if (window.AnimSystem && window.AnimSystem.isActive()) {
        window.AnimSystem.captureCurrentFrame();
    }
}

function init() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x222222);

    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 1000);
    camera.position.set(10, 15, 20);

    initLights(scene);
    initMap(scene, objects);

    particleManager = new ParticleSystemManager(scene);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.update();

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    window.addEventListener('resize', onWindowResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    setupHUD();
    saveState();
}

function onPointerDown(event) {
    const hudElement = document.getElementById('hud');
    const hudHeight = hudElement ? hudElement.offsetHeight : 300;
    if (event.clientY > window.innerHeight - hudHeight) return;

    const animTimeline = document.getElementById('anim-timeline-wrapper');
    if (animTimeline && !animTimeline.classList.contains('hidden')) {
        const rect = animTimeline.getBoundingClientRect();
        if (
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom
        ) {
            return;
        }
    }

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(objects, true);

    if (intersects.length > 0) {
        const intersect = intersects[0];

        let rootObject = intersect.object;
        while (rootObject.parent && rootObject.parent !== scene && objects.includes(rootObject.parent)) {
            rootObject = rootObject.parent;
        }
        if (!objects.includes(rootObject)) {
            rootObject = intersect.object;
            while (rootObject.parent && rootObject.parent !== scene) {
                if (objects.includes(rootObject)) break;
                rootObject = rootObject.parent;
            }
        }

        if (rootObject !== plane) {
            if (builderMode && !navigationMode) {
                if (currentShape === 'particle-trigger') {
                    const trig = particleManager.createInvisibleTrigger();
                    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                    trig.position.copy(targetPoint).floor().addScalar(0.5);
                    objects.push(trig);
                    selectCube(trig);
                    saveState();
                    notifyAnimationFrameUpdated();
                } else if (currentShape === 'particle-custom') {
                    const part = particleManager.createCustomParticleEmitter();
                    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                    part.position.copy(targetPoint).floor().addScalar(0.5);
                    objects.push(part);
                    selectCube(part);
                    saveState();
                    notifyAnimationFrameUpdated();
                } else if (activeCustomAsset) {
                    placeCustomAssetAtIntersection(intersect);
                } else {
                    const colorVal = document.getElementById('color-picker').value;
                    const opacityVal = parseFloat(document.getElementById('opacity-picker').value);
                    const newObj = createShapeMesh(currentShape, colorVal, opacityVal);

                    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                    newObj.position.copy(targetPoint).floor().addScalar(0.5);

                    scene.add(newObj);
                    objects.push(newObj);

                    selectCube(newObj);
                    saveState();
                    notifyAnimationFrameUpdated();
                }
            } else {
                selectCube(rootObject);
            }
        } else {
            if (navigationMode) return;

            if (currentShape === 'particle-trigger') {
                const trig = particleManager.createInvisibleTrigger();
                const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                trig.position.copy(targetPoint).floor().addScalar(0.5);
                objects.push(trig);
                selectCube(trig);
                saveState();
                notifyAnimationFrameUpdated();
            } else if (currentShape === 'particle-custom') {
                const part = particleManager.createCustomParticleEmitter();
                const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                part.position.copy(targetPoint).floor().addScalar(0.5);
                objects.push(part);
                selectCube(part);
                saveState();
                notifyAnimationFrameUpdated();
            } else if (activeCustomAsset) {
                placeCustomAssetAtIntersection(intersect);
            } else {
                const colorVal = document.getElementById('color-picker').value;
                const opacityVal = parseFloat(document.getElementById('opacity-picker').value);
                const newObj = createShapeMesh(currentShape, colorVal, opacityVal);

                const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
                newObj.position.copy(targetPoint).floor().addScalar(0.5);

                scene.add(newObj);
                objects.push(newObj);

                selectCube(newObj);
                saveState();
                notifyAnimationFrameUpdated();
            }
        }
    }
}

function placeCustomAssetAtIntersection(intersect) {
    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
    const asset = activeCustomAsset;

    if (asset.type === 'obj') {
        const loader = new THREE.OBJLoader();
        const obj = loader.parse(asset.data);
        obj.position.copy(targetPoint);
        scene.add(obj);
        objects.push(obj);
        selectCube(obj);
        saveState();
        notifyAnimationFrameUpdated();
    } else if (asset.type === 'gltf-text' || asset.type === 'glb-bin') {
        const loader = new THREE.GLTFLoader();
        loader.parse(asset.data, '', function (gltf) {
            const model = gltf.scene;
            model.position.copy(targetPoint);
            scene.add(model);
            objects.push(model);
            selectCube(model);
            saveState();
            notifyAnimationFrameUpdated();
        });
    } else if (asset.type === 'image') {
        const img = new Image();
        img.src = asset.data;
        img.onload = function () {
            const aspect = img.width / img.height;
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(asset.data, (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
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
                notifyAnimationFrameUpdated();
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
    if (obj.material && obj.material.emissive) {
        obj.material.emissive.setHex(0x333333);
        if (obj.material.color && !obj.material.map) {
            document.getElementById('color-picker').value = "#" + obj.material.color.getHexString();
        }
        if (obj.material.opacity !== undefined) {
            document.getElementById('opacity-picker').value = obj.material.opacity;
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
            document.getElementById('slider-p-flow').value = obj.userData.flowRate;
            document.getElementById('slider-p-speed').value = obj.userData.speed;
            document.getElementById('slider-p-life').value = obj.userData.lifeTime;
            document.getElementById('p-flow-label').innerText = `🌊 Flujo: ${obj.userData.flowRate} /s`;
            document.getElementById('p-speed-label').innerText = `⚡ Velocidad: ${obj.userData.speed.toFixed(1)}`;
            document.getElementById('p-life-label').innerText = `⏳ Tiempo de vida: ${obj.userData.lifeTime.toFixed(1)}s`;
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
    handleFileImportModule(event, scene, objects, currentResolution, (importedObj) => {
        selectCube(importedObj);
        saveState();
        notifyAnimationFrameUpdated();
    });
}

function convertImageTo3D() {
    const newGroup = convertImageTo3DModule(selectedCube, currentResolution, scene, objects, (group) => {
        selectCube(group);
        saveState();
        notifyAnimationFrameUpdated();
    });
    if (newGroup) {
        selectedCube = null;
    }
}

function saveState() {
    history = history.slice(0, historyIndex + 1);

    const snapshot = objects.filter(o => o !== plane).map(o => {
        let textureData = o.userData?.textureSrc || (o.material?.map && o.material.map.image ? o.material.map.image.src : null);
        let isImage = o.geometry instanceof THREE.PlaneGeometry && o.material && o.material.map;
        let isTexturedMesh = o.material && o.material.map && !isImage;

        let isParticle = o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter);
        let isCustomImport = (o instanceof THREE.Group || o.type === 'Group') || (!isImage && !isTexturedMesh && !isParticle && !(o.geometry instanceof THREE.BoxGeometry || o.geometry instanceof THREE.SphereGeometry || o.geometry instanceof THREE.CylinderGeometry || o.geometry instanceof THREE.ConeGeometry));

        let geomType = isImage ? 'image' : (isTexturedMesh ? 'textured-mesh' : (isParticle ? (o.userData.particleType === 'trigger' ? 'particle-trigger' : 'particle-custom') : (isCustomImport ? 'imported' : (typeof getGeometryType === 'function' ? getGeometryType(o.geometry) : 'cube'))));

        let clonedObjectJson = null;
        if (isCustomImport) {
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
            geoWidth: isImage ? o.geometry.parameters.width : 4,
            geoHeight: isImage ? o.geometry.parameters.height : 4,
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
    objects.forEach(o => {
        if (o !== plane) {
            if (o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter)) {
                particleManager.removeEmitter(o);
            } else {
                scene.remove(o);
            }
        }
    });
    objects = [plane];
    selectedCube = null;

    snapshot.forEach(data => {
        if (data.isParticle) {
            let mesh;
            if (data.geomType === 'particle-trigger') {
                mesh = particleManager.createInvisibleTrigger();
            } else {
                mesh = particleManager.createCustomParticleEmitter();
            }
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
                texture.colorSpace = THREE.SRGBColorSpace;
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
        } else if (data.isImported && data.objectJson) {
            const loader = new THREE.ObjectLoader();
            const loadedObj = loader.parse(data.objectJson);
            loadedObj.position.copy(data.pos);
            loadedObj.scale.copy(data.scale);
            loadedObj.rotation.copy(data.rot);
            scene.add(loadedObj);
            objects.push(loadedObj);
        } else {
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
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    if (particleManager) {
        particleManager.update(delta);
    }
    renderer.render(scene, camera);
}

