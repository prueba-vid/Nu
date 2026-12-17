// Nu.js - Escena principal, selección, historial y sincronización de animación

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

function placeObjectAtIntersection(intersect) {
    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);

    if (currentShape === 'particle-trigger') {
        const trig = particleManager.createInvisibleTrigger();
        trig.position.copy(targetPoint).floor().addScalar(0.5);
        objects.push(trig);
        selectCube(trig);
        saveState();
        notifyAnimationFrameUpdated();
        return;
    }

    if (currentShape === 'particle-custom') {
        const part = particleManager.createCustomParticleEmitter();
        part.position.copy(targetPoint).floor().addScalar(0.5);
        objects.push(part);
        selectCube(part);
        saveState();
        notifyAnimationFrameUpdated();
        return;
    }

    if (activeCustomAsset) {
        placeCustomAssetAtIntersection(intersect);
        return;
    }

    const colorVal = document.getElementById('color-picker').value;
    const opacityVal = parseFloat(document.getElementById('opacity-picker').value);
    const newObj = createShapeMesh(currentShape, colorVal, opacityVal);
    newObj.position.copy(targetPoint).floor().addScalar(0.5);

    scene.add(newObj);
    objects.push(newObj);
    selectCube(newObj);
    saveState();
    notifyAnimationFrameUpdated();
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
    if (intersects.length === 0) return;

    const intersect = intersects[0];
    let rootObject = intersect.object;
    while (rootObject.parent && rootObject.parent !== scene && !objects.includes(rootObject)) {
        rootObject = rootObject.parent;
    }

    if (rootObject !== plane) {
        if (builderMode && !navigationMode) {
            placeObjectAtIntersection(intersect);
        } else {
            selectCube(rootObject);
        }
    } else if (!navigationMode) {
        placeObjectAtIntersection(intersect);
    }
}

function placeCustomAssetAtIntersection(intersect) {
    const targetPoint = intersect.point.clone().addScaledVector(intersect.face.normal, 0.5);
    const asset = activeCustomAsset;

    if (asset.type === 'obj') {
        const obj = new THREE.OBJLoader().parse(asset.data);
        obj.position.copy(targetPoint);
        scene.add(obj);
        objects.push(obj);
        selectCube(obj);
        saveState();
        notifyAnimationFrameUpdated();
    } else if (asset.type === 'gltf-text' || asset.type === 'glb-bin') {
        new THREE.GLTFLoader().parse(asset.data, '', function (gltf) {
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
            new THREE.TextureLoader().load(asset.data, texture => {
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;

                const planeWidth = aspect > 1 ? 4 : 4 * aspect;
                const planeHeight = aspect > 1 ? 4 / aspect : 4;
                const imageMesh = new THREE.Mesh(
                    new THREE.PlaneGeometry(planeWidth, planeHeight),
                    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true })
                );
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
    obj.traverse(child => {
        if (child.material && child.material.emissive) {
            child.material.emissive.setHex(0x000000);
        }
    });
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
    obj.traverse(child => {
        if (child.material && child.material.emissive) {
            child.material.emissive.setHex(0x333333);
        }
    });

    if (typeof updateScaleSlidersFromSelection === 'function') {
        updateScaleSlidersFromSelection(obj);
    }

    const particleDropdown = document.getElementById('particle-dropdown');
    const editObjectDropdown = document.getElementById('edit-object-dropdown');
    if (particleDropdown) particleDropdown.classList.add('hidden');
    if (editObjectDropdown) editObjectDropdown.classList.add('hidden');

    if (particleDropdown && obj.userData?.particleType === 'custom') {
        document.getElementById('slider-p-flow').value = obj.userData.flowRate;
        document.getElementById('slider-p-speed').value = obj.userData.speed;
        document.getElementById('slider-p-life').value = obj.userData.lifeTime;
        document.getElementById('p-flow-label').innerText = `🌊 Flujo: ${obj.userData.flowRate} /s`;
        document.getElementById('p-speed-label').innerText = `⚡ Velocidad: ${obj.userData.speed.toFixed(1)}`;
        document.getElementById('p-life-label').innerText = `⏳ Tiempo de vida: ${obj.userData.lifeTime.toFixed(1)}s`;
    }
}

function selectCube(cube) {
    if (selectedCube) clearSelectionEmissive(selectedCube);
    selectedCube = cube;
    if (selectedCube) applySelectionEmissive(selectedCube);
}

function handleFileImport(event) {
    handleFileImportModule(event, scene, objects, currentResolution, importedObj => {
        selectCube(importedObj);
        saveState();
        notifyAnimationFrameUpdated();
    });
}

function convertImageTo3D() {
    const newGroup = convertImageTo3DModule(selectedCube, currentResolution, scene, objects, group => {
        selectCube(group);
        saveState();
        notifyAnimationFrameUpdated();
    });
    if (newGroup) selectedCube = null;
}

function saveState() {
    history = history.slice(0, historyIndex + 1);

    const snapshot = objects.filter(o => o !== plane).map(o => {
        const textureData =
            o.userData?.textureSrc ||
            (o.material?.map && o.material.map.image ? o.material.map.image.src : null);
        const isImage = Boolean(o.geometry instanceof THREE.PlaneGeometry && o.material && o.material.map);
        const isTexturedMesh = Boolean(o.material && o.material.map && !isImage);
        const isParticle = Boolean(o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter));
        const isCustomImport = Boolean(
            o instanceof THREE.Group ||
                o.type === 'Group' ||
                (!isImage &&
                    !isTexturedMesh &&
                    !isParticle &&
                    !(
                        o.geometry instanceof THREE.BoxGeometry ||
                        o.geometry instanceof THREE.SphereGeometry ||
                        o.geometry instanceof THREE.CylinderGeometry ||
                        o.geometry instanceof THREE.ConeGeometry
                    ))
        );

        let geomType = 'cube';
        if (isImage) geomType = 'image';
        else if (isTexturedMesh) geomType = 'textured-mesh';
        else if (isParticle) geomType = o.userData.particleType === 'trigger' ? 'particle-trigger' : 'particle-custom';
        else if (isCustomImport) geomType = 'imported';
        else if (typeof getGeometryType === 'function') geomType = getGeometryType(o.geometry);

        return {
            uid: o.userData?.animUid || o.name || null,
            geomType,
            pos: o.position.clone(),
            scale: o.scale.clone(),
            rot: o.rotation.clone(),
            color: o.material && o.material.color ? o.material.color.getHex() : 0xffffff,
            opacity: o.material ? o.material.opacity : 1,
            isImage,
            isTexturedMesh,
            isParticle,
            particleData: isParticle ? JSON.parse(JSON.stringify(o.userData)) : null,
            textureSrc: textureData,
            geoWidth: isImage ? o.geometry.parameters.width : 4,
            geoHeight: isImage ? o.geometry.parameters.height : 4,
            isImported: isCustomImport,
            objectJson: isCustomImport ? o.toJSON() : null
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
        let mesh = null;
        if (data.isParticle) {
            mesh =
                data.geomType === 'particle-trigger'
                    ? particleManager.createInvisibleTrigger()
                    : particleManager.createCustomParticleEmitter();
            if (data.particleData) {
                mesh.userData = JSON.parse(JSON.stringify(data.particleData));
                mesh.userData.particles = [];
            }
        } else if (data.textureSrc && (data.isImage || data.isTexturedMesh)) {
            new THREE.TextureLoader().load(data.textureSrc, texture => {
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;

                let geo;
                if (data.isImage) geo = new THREE.PlaneGeometry(data.geoWidth, data.geoHeight);
                else if (data.geomType === 'sphere') geo = new THREE.SphereGeometry(0.5, 32, 32);
                else if (data.geomType === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
                else if (data.geomType === 'triangle') geo = new THREE.ConeGeometry(0.5, 1, 4);
                else geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

                const texMesh = new THREE.Mesh(
                    geo,
                    new THREE.MeshBasicMaterial({
                        map: texture,
                        side: THREE.DoubleSide,
                        transparent: data.opacity < 1,
                        opacity: data.opacity
                    })
                );
                texMesh.userData.textureSrc = data.textureSrc;
                if (data.uid) {
                    texMesh.userData.animUid = data.uid;
                    texMesh.name = data.uid;
                }
                texMesh.position.copy(data.pos);
                texMesh.scale.copy(data.scale);
                texMesh.rotation.copy(data.rot);
                scene.add(texMesh);
                objects.push(texMesh);
            });
            return;
        } else if (data.isImported && data.objectJson) {
            mesh = new THREE.ObjectLoader().parse(data.objectJson);
        } else {
            mesh = createShapeMesh(data.geomType, data.color, data.opacity);
        }

        if (mesh) {
            if (data.uid) {
                mesh.userData = mesh.userData || {};
                mesh.userData.animUid = data.uid;
                mesh.name = data.uid;
            }
            mesh.position.copy(data.pos);
            mesh.scale.copy(data.scale);
            mesh.rotation.copy(data.rot);
            if (!data.isParticle) scene.add(mesh);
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
    if (particleManager) particleManager.update(delta);
    renderer.render(scene, camera);
}

