// exportar.js - Exportación con animación frame-por-frame exacta y bucle de partículas para GLTF

function getBuildGroupAndAnimations(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const buildGroup = new THREE.Group();
    buildGroup.name = "SceneRoot";
    const animations = [];

    if (selectedCube && typeof clearSelectionEmissiveCallback === 'function') {
        clearSelectionEmissiveCallback(selectedCube);
    }

    const animActive = Boolean(window.AnimSystem && window.AnimSystem.isActive());

    if (animActive) {
        // Reunir todos los objetos conocidos en los frames de animación para que cada uid exista en buildGroup
        const addedUids = new Set();

        const addMeshToGroup = (sourceObj, uid) => {
            if (!sourceObj || addedUids.has(uid)) return;
            const clone = sourceObj.clone();
            clone.name = uid;
            buildGroup.add(clone);
            addedUids.add(uid);
        };

        objects.forEach((obj, idx) => {
            if (obj !== plane) {
                const uid = obj.userData?.animUid || `anim_obj_${idx}_${obj.uuid.slice(0, 6)}`;
                addMeshToGroup(obj, uid);
            }
        });

        // Si algún objeto apareció en otro frame y no está en escena actualmente, reconstruirlo desde su snapshot
        if (Array.isArray(window.AnimSystem._rawFrames)) {
            window.AnimSystem._rawFrames.forEach(frameList => {
                (frameList || []).forEach(item => {
                    if (!item.uid || addedUids.has(item.uid)) return;
                    let fallbackMesh;
                    if (item.isImported && item.objectJson) {
                        fallbackMesh = new THREE.ObjectLoader().parse(item.objectJson);
                    } else {
                        const colorHex = '#' + (item.color ?? 0xffffff).toString(16).padStart(6, '0');
                        fallbackMesh =
                            typeof createShapeMesh === 'function'
                                ? createShapeMesh(item.geomType || 'cube', colorHex, item.opacity ?? 1)
                                : new THREE.Mesh(
                                      new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
                                      new THREE.MeshLambertMaterial({ color: item.color ?? 0xffffff })
                                  );
                    }
                    fallbackMesh.name = item.uid;
                    buildGroup.add(fallbackMesh);
                    addedUids.add(item.uid);
                });
            });
        }

        const frameClip = window.AnimSystem.buildGLTFAnimationClip();
        if (frameClip) {
            animations.push(frameClip);
        }

        return { buildGroup, animations };
    }

    const tracks = [];
    let maxParticleLife = 1.5;

    objects.forEach((obj, objIndex) => {
        if (obj !== plane) {
            const clone = obj.clone();
            buildGroup.add(clone);

            if (obj.userData && (obj.userData.isParticleTrigger || obj.userData.isParticleEmitter)) {
                if (obj.userData.particles && obj.userData.particles.length > 0) {
                    obj.userData.particles.forEach((p, pIndex) => {
                        if (p.mesh) {
                            const pMeshClone = p.mesh.clone();
                            const pName = `Particle_${objIndex}_${pIndex}`;
                            pMeshClone.name = pName;
                            buildGroup.add(pMeshClone);

                            const maxLife = p.maxLife || 1.5;
                            if (maxLife > maxParticleLife) maxParticleLife = maxLife;

                            const loops = 5;
                            const times = [];
                            const positionValues = [];

                            const startPos = p.mesh.position;
                            const vel = p.velocity || new THREE.Vector3(0, 1, 0);

                            for (let l = 0; l < loops; l++) {
                                const timeOffset = l * maxLife;
                                times.push(timeOffset, timeOffset + (maxLife * 0.5), timeOffset + maxLife);

                                const midPos = startPos.clone().addScaledVector(vel, maxLife * 0.5);
                                const endPos = startPos.clone().addScaledVector(vel, maxLife);

                                positionValues.push(
                                    startPos.x, startPos.y, startPos.z,
                                    midPos.x, midPos.y, midPos.z,
                                    endPos.x, endPos.y, endPos.z
                                );
                            }

                            const trackName = `${pName}.position`;
                            const posTrack = new THREE.VectorKeyframeTrack(trackName, times, positionValues);
                            tracks.push(posTrack);
                        }
                    });
                }
            }
        }
    });

    if (tracks.length > 0) {
        const clip = new THREE.AnimationClip("ParticleLoopAnimation", -1, tracks);
        animations.push(clip);
    }

    return { buildGroup, animations };
}

function getFileName(defaultExt) {
    const userInput = prompt("Escribe el nombre para tu archivo:", "mi_modelo_3d");
    if (userInput === null) return null;
    let fileName = userInput.trim();
    if (fileName === "") fileName = "modelo_" + Date.now();
    if (fileName.toLowerCase().endsWith('.' + defaultExt.toLowerCase())) {
        fileName = fileName.substring(0, fileName.length - (defaultExt.length + 1));
    }
    return fileName + '.' + defaultExt;
}

function downloadFile(content, filename, contentType) {
    const blob = new Blob([content], { type: contentType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
}

function exportPixelMap2D(objects) {
    const fileName = getFileName('png');
    if (!fileName) return;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let hasVoxels = false;

    objects.forEach(obj => {
        if (obj !== plane && !(obj.geometry instanceof THREE.PlaneGeometry)) {
            hasVoxels = true;
            const x = Math.round(obj.position.x);
            const z = Math.round(obj.position.z);
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (z < minZ) minZ = z;
            if (z > maxZ) maxZ = z;
        }
    });

    if (!hasVoxels) return;

    const width = (maxX - minX) + 1;
    const height = (maxZ - minZ) + 1;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, width, height);

    objects.forEach(obj => {
        if (obj !== plane && !(obj.geometry instanceof THREE.PlaneGeometry)) {
            const x = Math.round(obj.position.x) - minX;
            const z = Math.round(obj.position.z) - minZ;
            const px = x;
            const py = (height - 1) - z;

            const hexColor = obj.material && obj.material.color ? "#" + obj.material.color.getHexString() : "#ffffff";
            const alpha = obj.material && obj.material.opacity !== undefined ? obj.material.opacity : 1;

            ctx.fillStyle = hexColor;
            ctx.globalAlpha = alpha;
            ctx.fillRect(px, py, 1, 1);
        }
    });

    canvas.toBlob((blob) => {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = URL.createObjectURL(blob);
        link.click();
    });
}

function exportImage(format, extension, renderer, scene, camera, currentResolution) {
    const fileName = getFileName(extension);
    if (!fileName) return;

    const originalSize = new THREE.Vector2();
    renderer.getSize(originalSize);

    renderer.setSize(currentResolution, currentResolution);
    renderer.render(scene, camera);
    const dataURL = renderer.domElement.toDataURL(format);

    renderer.setSize(originalSize.x, originalSize.y);
    renderer.render(scene, camera);

    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataURL;
    link.click();
}

function exportOBJ(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const fileName = getFileName('obj');
    if (!fileName) return;
    const { buildGroup } = getBuildGroupAndAnimations(scene, objects, selectedCube, clearSelectionEmissiveCallback);
    const exporter = new THREE.OBJExporter();
    const result = exporter.parse(buildGroup);
    downloadFile(result, fileName, 'model/obj');
}

function exportGLTF(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const fileName = getFileName('gltf');
    if (!fileName) return;

    const { buildGroup, animations } = getBuildGroupAndAnimations(scene, objects, selectedCube, clearSelectionEmissiveCallback);
    const exporter = new THREE.GLTFExporter();

    const options = {
        binary: false,
        animations: animations
    };

    exporter.parse(
        buildGroup,
        function (gltf) {
            const output = JSON.stringify(gltf, null, 2);
            downloadFile(output, fileName, 'model/gltf+json');
        },
        options
    );
}

