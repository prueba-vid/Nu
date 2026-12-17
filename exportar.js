// exportar.js - Exportación limpia con animación frame-por-frame compatible con glTF / Prisma3D

function cleanExportName(rawName, fallback = "Node") {
    const cleaned = String(rawName || '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/^_+|_+$/g, '');
    return cleaned || fallback;
}

function safeCloneForExport(sourceObj, targetName) {
    if (!sourceObj) return null;
    try {
        const clone = sourceObj.clone(true);
        const finalName = cleanExportName(targetName || sourceObj.name || "Node");
        clone.name = finalName;
        clone.userData = Object.assign({}, sourceObj.userData || {}, { animUid: finalName });

        let childCounter = 1;
        clone.traverse(child => {
            if (child === clone) return;
            const childBase = cleanExportName(child.name || `${finalName}_part_${childCounter++}`);
            child.name = `${finalName}_${childBase}`;
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material = child.material.map(m => (m ? m.clone() : m));
                } else {
                    child.material = child.material.clone();
                }
            }
        });

        if (clone.material) {
            if (Array.isArray(clone.material)) {
                clone.material = clone.material.map(m => (m ? m.clone() : m));
            } else {
                clone.material = clone.material.clone();
            }
        }
        return clone;
    } catch (err) {
        return null;
    }
}

function buildMeshFromFrameItem(item, fallbackIdx = 0) {
    const safeId = cleanExportName(item?.uid || item?.name || `anim_node_${fallbackIdx + 1}`);
    let mesh = null;

    try {
        if (item?.isImported && item.objectJson) {
            mesh = new THREE.ObjectLoader().parse(item.objectJson);
        } else if (item?.textureSrc && (item.isImage || item.isTexturedMesh)) {
            const geo = item.isImage
                ? new THREE.PlaneGeometry(item.geoWidth || 4, item.geoHeight || 4)
                : new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
            const mat = new THREE.MeshBasicMaterial({
                color: item.color ?? 0xffffff,
                transparent: (item.opacity ?? 1) < 1,
                opacity: item.opacity ?? 1,
                side: THREE.DoubleSide
            });
            mesh = new THREE.Mesh(geo, mat);
        } else {
            const colorHex = '#' + (item?.color ?? 0xffffff).toString(16).padStart(6, '0');
            mesh =
                typeof createShapeMesh === 'function'
                    ? createShapeMesh(item?.geomType || 'cube', colorHex, item?.opacity ?? 1)
                    : new THREE.Mesh(
                          new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
                          new THREE.MeshLambertMaterial({ color: item?.color ?? 0xffffff })
                      );
        }
    } catch (err) {
        mesh = new THREE.Mesh(
            new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
            new THREE.MeshLambertMaterial({ color: 0xffffff })
        );
    }

    if (mesh) {
        mesh.name = safeId;
        mesh.userData = Object.assign({}, mesh.userData || {}, { animUid: safeId });
        if (Array.isArray(item?.pos)) {
            mesh.position.set(Number(item.pos[0]) || 0, Number(item.pos[1]) || 0, Number(item.pos[2]) || 0);
        }
        if (Array.isArray(item?.rot)) {
            mesh.rotation.set(
                Number(item.rot[0]) || 0,
                Number(item.rot[1]) || 0,
                Number(item.rot[2]) || 0,
                item.rot[3] || 'XYZ'
            );
        }
        if (Array.isArray(item?.scale)) {
            const sx = Number(item.scale[0]) || 1;
            const sy = Number(item.scale[1]) || 1;
            const sz = Number(item.scale[2]) || 1;
            mesh.scale.set(
                Math.abs(sx) < 0.001 ? 0.001 : sx,
                Math.abs(sy) < 0.001 ? 0.001 : sy,
                Math.abs(sz) < 0.001 ? 0.001 : sz
            );
        }
    }

    return mesh;
}

function getBuildGroupAndAnimations(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const buildGroup = new THREE.Group();
    buildGroup.name = "SceneRoot";
    const animations = [];

    if (selectedCube && typeof clearSelectionEmissiveCallback === 'function') {
        clearSelectionEmissiveCallback(selectedCube);
    }

    const useFrameAnim = Boolean(
        window.AnimSystem &&
            (window.AnimSystem.isActive() ||
                (typeof window.AnimSystem.hasRecordedFrames === 'function' && window.AnimSystem.hasRecordedFrames()))
    );

    if (useFrameAnim) {
        const addedNames = new Set();
        const exportedNodeNames = [];

        const addUniqueNode = (mesh, desiredName) => {
            const cleanName = cleanExportName(desiredName);
            if (!mesh || !cleanName || addedNames.has(cleanName)) return;
            mesh.name = cleanName;
            buildGroup.add(mesh);
            addedNames.add(cleanName);
            exportedNodeNames.push(cleanName);
        };

        if (Array.isArray(objects)) {
            objects.forEach((obj, idx) => {
                if (typeof plane !== 'undefined' && obj === plane) return;
                const uid = cleanExportName(obj.userData?.animUid || obj.name || `anim_node_${idx + 1}`);
                const clone = safeCloneForExport(obj, uid);
                addUniqueNode(clone, uid);
            });
        }

        const framesList =
            typeof window.AnimSystem.getFramesSnapshot === 'function'
                ? window.AnimSystem.getFramesSnapshot()
                : [];

        if (Array.isArray(framesList)) {
            framesList.forEach((frameList, fIdx) => {
                (frameList || []).forEach((item, iIdx) => {
                    const safeId = cleanExportName(item?.uid || item?.name || `anim_node_${fIdx}_${iIdx}`);
                    if (!item || !safeId || addedNames.has(safeId)) return;
                    const meshFromFrame = buildMeshFromFrameItem(item, iIdx);
                    addUniqueNode(meshFromFrame, safeId);
                });
            });
        }

        if (typeof window.AnimSystem.buildGLTFAnimationClip === 'function') {
            const frameClip = window.AnimSystem.buildGLTFAnimationClip(exportedNodeNames);
            if (frameClip && Array.isArray(frameClip.tracks) && frameClip.tracks.length > 0) {
                animations.push(frameClip);
            }
        }

        buildGroup.updateMatrixWorld(true);
        return { buildGroup, animations };
    }

    const tracks = [];

    if (Array.isArray(objects)) {
        objects.forEach((obj, objIndex) => {
            if (typeof plane !== 'undefined' && obj === plane) return;
            const clone = safeCloneForExport(obj, obj.name || `Object_${objIndex}`);
            if (clone) buildGroup.add(clone);

            if (obj.userData && (obj.userData.isParticleTrigger || obj.userData.isParticleEmitter)) {
                if (Array.isArray(obj.userData.particles) && obj.userData.particles.length > 0) {
                    obj.userData.particles.forEach((p, pIndex) => {
                        if (!p.mesh) return;
                        const pName = cleanExportName(`Particle_${objIndex}_${pIndex}`);
                        const pMeshClone = safeCloneForExport(p.mesh, pName);
                        if (!pMeshClone) return;

                        buildGroup.add(pMeshClone);
                        const maxLife = p.maxLife || 1.5;
                        const loops = 5;
                        const times = [];
                        const positionValues = [];
                        const startPos = p.mesh.position;
                        const vel = p.velocity || new THREE.Vector3(0, 1, 0);

                        for (let l = 0; l < loops; l++) {
                            const t0 = l * maxLife;
                            times.push(t0, t0 + maxLife * 0.5, t0 + maxLife);
                            const midPos = startPos.clone().addScaledVector(vel, maxLife * 0.5);
                            const endPos = startPos.clone().addScaledVector(vel, maxLife);
                            positionValues.push(
                                startPos.x, startPos.y, startPos.z,
                                midPos.x, midPos.y, midPos.z,
                                endPos.x, endPos.y, endPos.z
                            );
                        }

                        tracks.push(new THREE.VectorKeyframeTrack(`${pName}.position`, times, positionValues));
                    });
                }
            }
        });
    }

    if (tracks.length > 0) {
        animations.push(new THREE.AnimationClip("ParticleLoopAnimation", -1, tracks));
    }

    buildGroup.updateMatrixWorld(true);
    return { buildGroup, animations };
}

function getFileName(defaultExt) {
    const userInput = prompt("Escribe el nombre para tu archivo:", "mi_modelo_3d");
    if (userInput === null) return null;
    let fileName = userInput.trim();
    if (fileName === "") fileName = "modelo_" + Date.now();
    const extWithDot = '.' + defaultExt.toLowerCase();
    if (fileName.toLowerCase().endsWith(extWithDot)) {
        fileName = fileName.slice(0, -extWithDot.length);
    }
    return fileName + '.' + defaultExt;
}

function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }, 1000);
}

function downloadFile(content, filename, contentType) {
    triggerBlobDownload(new Blob([content], { type: contentType }), filename);
}

function exportPixelMap2D(objects) {
    const fileName = getFileName('png');
    if (!fileName) return;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let hasVoxels = false;

    objects.forEach(obj => {
        if (typeof plane !== 'undefined' && obj !== plane && !(obj.geometry instanceof THREE.PlaneGeometry)) {
            hasVoxels = true;
            const x = Math.round(obj.position.x);
            const z = Math.round(obj.position.z);
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (z < minZ) minZ = z;
            if (z > maxZ) maxZ = z;
        }
    });

    if (!hasVoxels) {
        alert("No hay objetos para exportar en Matriz 2D.");
        return;
    }

    const width = (maxX - minX) + 1;
    const height = (maxZ - minZ) + 1;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    objects.forEach(obj => {
        if (typeof plane !== 'undefined' && obj !== plane && !(obj.geometry instanceof THREE.PlaneGeometry)) {
            const px = Math.round(obj.position.x) - minX;
            const py = (height - 1) - (Math.round(obj.position.z) - minZ);
            ctx.fillStyle = obj.material && obj.material.color ? "#" + obj.material.color.getHexString() : "#ffffff";
            ctx.globalAlpha = obj.material && obj.material.opacity !== undefined ? obj.material.opacity : 1;
            ctx.fillRect(px, py, 1, 1);
        }
    });

    canvas.toBlob(blob => {
        if (blob) triggerBlobDownload(blob, fileName);
    });
}

function exportImage(format, extension, renderer, scene, camera, currentResolution) {
    const fileName = getFileName(extension);
    if (!fileName) return;

    try {
        const originalSize = new THREE.Vector2();
        renderer.getSize(originalSize);
        const maxDim = Math.min(currentResolution || 1024, 2048);

        renderer.setSize(maxDim, maxDim, false);
        renderer.render(scene, camera);
        const dataURL = renderer.domElement.toDataURL(format);

        renderer.setSize(originalSize.x, originalSize.y, false);
        renderer.render(scene, camera);

        const link = document.createElement('a');
        link.href = dataURL;
        link.download = fileName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => document.body.removeChild(link), 1000);
    } catch (err) {
        console.error("Error al exportar imagen:", err);
        alert("No se pudo exportar la imagen.");
    }
}

function exportOBJ(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const fileName = getFileName('obj');
    if (!fileName) return;

    try {
        if (typeof THREE.OBJExporter === 'undefined') {
            alert("OBJExporter no está cargado.");
            return;
        }
        const { buildGroup } = getBuildGroupAndAnimations(scene, objects, selectedCube, clearSelectionEmissiveCallback);
        const exporter = new THREE.OBJExporter();
        downloadFile(exporter.parse(buildGroup), fileName, 'model/obj');
    } catch (err) {
        console.error("Error al exportar OBJ:", err);
        alert("Error al exportar OBJ: " + err.message);
    }
}

function exportGLTF(scene, objects, selectedCube, clearSelectionEmissiveCallback) {
    const fileName = getFileName('gltf');
    if (!fileName) return;

    try {
        if (typeof THREE.GLTFExporter === 'undefined') {
            alert("GLTFExporter no está cargado.");
            return;
        }
        const { buildGroup, animations } = getBuildGroupAndAnimations(
            scene,
            objects,
            selectedCube,
            clearSelectionEmissiveCallback
        );

        const exporter = new THREE.GLTFExporter();
        const options = {
            binary: false,
            animations: Array.isArray(animations) ? animations : []
        };

        exporter.parse(
            buildGroup,
            function (gltf) {
                const output = typeof gltf === 'string' ? gltf : JSON.stringify(gltf, null, 2);
                downloadFile(output, fileName, 'model/gltf+json');
            },
            options
        );
    } catch (err) {
        console.error("Error al exportar GLTF:", err);
        alert("Error al exportar GLTF: " + err.message);
    }
}

