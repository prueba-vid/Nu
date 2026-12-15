// importer.js - Módulo de importación, conversión a 3D y gestión de archivos

function handleFileImportModule(event, scene, objects, currentResolution, onImportSuccess) {
    const file = event.target.files[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    const reader = new FileReader();

    if (fileName.endsWith('.obj')) {
        reader.readAsText(file);
        reader.onload = function (e) {
            const loader = new THREE.OBJLoader();
            const obj = loader.parse(e.target.result);
            scene.add(obj);
            obj.position.set(0, 1, 0);
            objects.push(obj);
            if (onImportSuccess) onImportSuccess(obj);
        };
    } else if (fileName.endsWith('.gltf') || fileName.endsWith('.glb') || fileName.endsWith('.json')) {
        if (fileName.endsWith('.gltf') || fileName.endsWith('.json')) {
            reader.readAsText(file);
            reader.onload = function (e) {
                const loader = new THREE.GLTFLoader();
                loader.parse(
                    e.target.result,
                    '',
                    function (gltf) {
                        const model = gltf.scene;
                        scene.add(model);
                        model.position.set(0, 1, 0);
                        objects.push(model);
                        if (onImportSuccess) onImportSuccess(model);
                    },
                    function (err) {
                        console.error('Error al parsear glTF/JSON:', err);
                        alert('No se pudo importar el archivo glTF/JSON.');
                    }
                );
            };
        } else {
            reader.readAsArrayBuffer(file);
            reader.onload = function (e) {
                const loader = new THREE.GLTFLoader();
                loader.parse(
                    e.target.result,
                    '',
                    function (gltf) {
                        const model = gltf.scene;
                        scene.add(model);
                        model.position.set(0, 1, 0);
                        objects.push(model);
                        if (onImportSuccess) onImportSuccess(model);
                    },
                    function (err) {
                        console.error('Error al parsear GLB:', err);
                        alert('No se pudo importar el archivo GLB.');
                    }
                );
            };
        }
    } else if (file.type.startsWith('image/')) {
        reader.readAsDataURL(file);
        reader.onload = function (e) {
            const img = new Image();
            img.src = e.target.result;
            img.onload = function () {
                const aspect = img.width / img.height;
                let canvasWidth = currentResolution;
                let canvasHeight = currentResolution;

                if (aspect > 1) {
                    canvasHeight = Math.round(currentResolution / aspect);
                } else {
                    canvasWidth = Math.round(currentResolution * aspect);
                }

                const canvas = document.createElement('canvas');
                canvas.width = canvasWidth;
                canvas.height = canvasHeight;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);

                const resizedDataUrl = canvas.toDataURL('image/png');

                const textureLoader = new THREE.TextureLoader();
                textureLoader.load(resizedDataUrl, (texture) => {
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
                        map: texture,
                        side: THREE.DoubleSide,
                        transparent: true
                    });
                    const imageMesh = new THREE.Mesh(planeGeo, planeMat);
                    imageMesh.userData.textureSrc = resizedDataUrl;

                    imageMesh.position.set(0, 2, 0);
                    scene.add(imageMesh);
                    objects.push(imageMesh);
                    if (onImportSuccess) onImportSuccess(imageMesh);
                });
            };
        };
    }
    event.target.value = '';
}

function resizeSelectedImageModule(selectedCube, newResolution) {
    if (!selectedCube || !(selectedCube.geometry instanceof THREE.PlaneGeometry) || !selectedCube.material || !selectedCube.material.map) {
        return;
    }

    const texture = selectedCube.material.map;
    const img = texture.image;
    if (!img) return;

    const aspect = img.width / img.height;
    let canvasWidth = newResolution;
    let canvasHeight = newResolution;

    if (aspect > 1) {
        canvasHeight = Math.round(newResolution / aspect);
    } else {
        canvasWidth = Math.round(newResolution * aspect);
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);

    const resizedDataUrl = canvas.toDataURL('image/png');

    const textureLoader = new THREE.TextureLoader();
    textureLoader.load(resizedDataUrl, (newTexture) => {
        newTexture.colorSpace = THREE.SRGBColorSpace;
        newTexture.generateMipmaps = false;
        newTexture.minFilter = THREE.NearestFilter;
        newTexture.magFilter = THREE.NearestFilter;

        selectedCube.material.map = newTexture;
        selectedCube.material.needsUpdate = true;
    });
}

function convertImageTo3DModule(selectedCube, currentResolution, scene, objects, onConvertSuccess) {
    if (!selectedCube || !(selectedCube.geometry instanceof THREE.PlaneGeometry) || !selectedCube.material || !selectedCube.material.map) {
        alert("Por favor selecciona una imagen o foto importada primero.");
        return null;
    }

    const texture = selectedCube.material.map;
    const img = texture.image;
    if (!img) return null;

    const sampleSize = Math.min(Math.max(Math.floor(currentResolution / 8), 16), 64);

    const aspect = img.width / img.height;
    let gridW = sampleSize;
    let gridH = sampleSize;
    if (aspect > 1) {
        gridH = Math.max(Math.round(sampleSize / aspect), 8);
    } else {
        gridW = Math.max(Math.round(sampleSize * aspect), 8);
    }

    const canvas = document.createElement('canvas');
    canvas.width = gridW;
    canvas.height = gridH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, 0, 0, gridW, gridH);
    const imgData = ctx.getImageData(0, 0, gridW, gridH).data;

    const origPos = selectedCube.position.clone();
    const origRot = selectedCube.rotation.clone();

    scene.remove(selectedCube);
    objects.splice(objects.indexOf(selectedCube), 1);

    const group3D = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1 / (gridW / 4), 1 / (gridH / 4), 0.2);

    for (let y = 0; y < gridH; y++) {
        for (let x = 0; x < gridW; x++) {
            const idx = (y * gridW + x) * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];
            const a = imgData[idx + 3];

            if (a < 50) continue;

            const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
            const depthVal = Math.max(Math.round(brightness * 3), 1);

            for (let d = 0; d < depthVal; d++) {
                const mat = new THREE.MeshLambertMaterial({
                    color: new THREE.Color(`rgb(${r},${g},${b})`),
                    transparent: a < 255,
                    opacity: a / 255
                });
                const cube = new THREE.Mesh(boxGeo, mat);

                const posX = (x - gridW / 2) * (4 / gridW);
                const posY = ((gridH - 1 - y) - gridH / 2) * (4 / gridH);
                const posZ = -d * 0.2;

                cube.position.set(posX, posY, posZ);
                group3D.add(cube);
            }
        }
    }

    group3D.position.copy(origPos);
    group3D.rotation.copy(origRot);

    scene.add(group3D);
    objects.push(group3D);

    if (onConvertSuccess) onConvertSuccess(group3D);
    return group3D;
}

function handleCustomFileLoad(e, addCustomSlotUICallback) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.obj')) {
        reader.readAsText(file);
        reader.onload = ev => addCustomSlotUICallback(file.name, { type: 'obj', data: ev.target.result });
    } else if (fileName.endsWith('.gltf') || fileName.endsWith('.glb') || fileName.endsWith('.json')) {
        if (fileName.endsWith('.gltf') || fileName.endsWith('.json')) {
            reader.readAsText(file);
            reader.onload = ev => addCustomSlotUICallback(file.name, { type: 'gltf-text', data: ev.target.result });
        } else {
            reader.readAsArrayBuffer(file);
            reader.onload = ev => addCustomSlotUICallback(file.name, { type: 'glb-bin', data: ev.target.result });
        }
    } else if (file.type.startsWith('image/')) {
        reader.readAsDataURL(file);
        reader.onload = ev => addCustomSlotUICallback(file.name, { type: 'image', data: ev.target.result });
    }
    e.target.value = '';
}

function applyObjectTexture(file, selectedCube, plane, saveStateCallback) {
    if (!file || !selectedCube || selectedCube === plane) return;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(event.target.result, (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.repeat.set(1, 1);
            texture.generateMipmaps = false;
            texture.minFilter = THREE.NearestFilter;
            texture.magFilter = THREE.NearestFilter;

            const opacityVal = selectedCube.material ? (selectedCube.material.opacity ?? 1) : 1;

            const newMat = new THREE.MeshBasicMaterial({
                map: texture,
                transparent: opacityVal < 1,
                opacity: opacityVal,
                side: THREE.DoubleSide
            });

            selectedCube.material = newMat;
            selectedCube.userData.textureSrc = event.target.result;
            if (saveStateCallback) saveStateCallback();
        });
    };
}

