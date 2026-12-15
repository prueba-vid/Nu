// rendervi.js - Sistema de animación frame-por-frame, línea de tiempo y reproducción

(function () {
    const AnimSystem = {
        enabled: false,
        playing: false,
        carryPreviousFrame: true, // Botón bajo ⚙️: pone fotograma anterior en el siguiente
        fps: 24,
        totalFrames: 24,
        currentFrame: 0, // 0-indexed (0 .. totalFrames - 1)
        frames: [], // Array de snapshots por frame
        playTimer: null,
        lastStepTime: 0,
        isLoadingFrame: false
    };

    function serializeSceneObjects() {
        if (typeof objects === 'undefined' || typeof plane === 'undefined') return [];

        return objects
            .filter(o => o !== plane)
            .map((o, idx) => {
                const textureData =
                    o.userData?.textureSrc ||
                    (o.material?.map && o.material.map.image ? o.material.map.image.src : null);
                const isImage = Boolean(o.geometry instanceof THREE.PlaneGeometry && o.material && o.material.map);
                const isTexturedMesh = Boolean(o.material && o.material.map && !isImage);
                const isParticle = Boolean(
                    o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter)
                );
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
                else if (isParticle) {
                    geomType = o.userData.particleType === 'trigger' ? 'particle-trigger' : 'particle-custom';
                } else if (isCustomImport) geomType = 'imported';
                else if (typeof getGeometryType === 'function') geomType = getGeometryType(o.geometry);

                return {
                    uid: o.userData?.animUid || `anim_obj_${idx}_${o.uuid.slice(0, 6)}`,
                    name: o.name || `${geomType}_${idx}`,
                    geomType,
                    pos: [o.position.x, o.position.y, o.position.z],
                    rot: [o.rotation.x, o.rotation.y, o.rotation.z, o.rotation.order || 'XYZ'],
                    scale: [o.scale.x, o.scale.y, o.scale.z],
                    color: o.material && o.material.color ? o.material.color.getHex() : 0xffffff,
                    opacity: o.material && o.material.opacity !== undefined ? o.material.opacity : 1,
                    isImage,
                    isTexturedMesh,
                    isParticle,
                    particleData: isParticle ? JSON.parse(JSON.stringify({ ...o.userData, particles: [] })) : null,
                    textureSrc: textureData,
                    geoWidth: isImage && o.geometry.parameters ? o.geometry.parameters.width : 4,
                    geoHeight: isImage && o.geometry.parameters ? o.geometry.parameters.height : 4,
                    isImported: isCustomImport,
                    objectJson: isCustomImport ? o.toJSON() : null
                };
            });
    }

    function ensureFramesLength(newLength) {
        const safeLen = Math.max(1, parseInt(newLength, 10) || 24);
        AnimSystem.totalFrames = safeLen;

        while (AnimSystem.frames.length < safeLen) {
            const idx = AnimSystem.frames.length;
            if (AnimSystem.carryPreviousFrame && idx > 0) {
                AnimSystem.frames.push(JSON.parse(JSON.stringify(AnimSystem.frames[idx - 1])));
            } else {
                AnimSystem.frames.push([]);
            }
        }

        if (AnimSystem.frames.length > safeLen) {
            AnimSystem.frames.length = safeLen;
        }

        if (AnimSystem.currentFrame >= safeLen) {
            AnimSystem.currentFrame = safeLen - 1;
        }
    }

    function applyFrameSnapshot(snapshot, onComplete) {
        if (typeof scene === 'undefined' || typeof objects === 'undefined' || typeof plane === 'undefined') {
            if (onComplete) onComplete();
            return;
        }

        AnimSystem.isLoadingFrame = true;

        objects.forEach(o => {
            if (o !== plane) {
                if (o.userData && (o.userData.isParticleTrigger || o.userData.isParticleEmitter)) {
                    if (typeof particleManager !== 'undefined' && particleManager) {
                        particleManager.removeEmitter(o);
                    }
                } else {
                    scene.remove(o);
                }
            }
        });

        objects = [plane];
        if (typeof selectedCube !== 'undefined') {
            selectedCube = null;
        }

        const list = Array.isArray(snapshot) ? snapshot : [];
        if (list.length === 0) {
            AnimSystem.isLoadingFrame = false;
            if (onComplete) onComplete();
            return;
        }

        let pending = list.length;
        const doneOne = () => {
            pending -= 1;
            if (pending <= 0) {
                AnimSystem.isLoadingFrame = false;
                if (onComplete) onComplete();
            }
        };

        list.forEach((data, i) => {
            const uid = data.uid || `anim_obj_${i}`;
            const applyTransform = (mesh) => {
                mesh.name = data.name || uid;
                mesh.userData = mesh.userData || {};
                mesh.userData.animUid = uid;
                mesh.position.set(data.pos[0], data.pos[1], data.pos[2]);
                mesh.rotation.set(data.rot[0], data.rot[1], data.rot[2], data.rot[3] || 'XYZ');
                mesh.scale.set(data.scale[0], data.scale[1], data.scale[2]);
            };

            if (data.isParticle && typeof particleManager !== 'undefined' && particleManager) {
                const mesh =
                    data.geomType === 'particle-trigger'
                        ? particleManager.createInvisibleTrigger()
                        : particleManager.createCustomParticleEmitter();
                if (data.particleData) {
                    mesh.userData = JSON.parse(JSON.stringify(data.particleData));
                    mesh.userData.particles = [];
                }
                applyTransform(mesh);
                objects.push(mesh);
                doneOne();
            } else if (data.textureSrc && (data.isImage || data.isTexturedMesh)) {
                const loader = new THREE.TextureLoader();
                loader.load(
                    data.textureSrc,
                    texture => {
                        texture.colorSpace = THREE.SRGBColorSpace;
                        texture.generateMipmaps = false;
                        texture.minFilter = THREE.NearestFilter;
                        texture.magFilter = THREE.NearestFilter;

                        let geo;
                        if (data.isImage) {
                            geo = new THREE.PlaneGeometry(data.geoWidth || 4, data.geoHeight || 4);
                        } else if (data.geomType === 'sphere') {
                            geo = new THREE.SphereGeometry(0.5, 32, 32);
                        } else if (data.geomType === 'cylinder') {
                            geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
                        } else if (data.geomType === 'triangle') {
                            geo = new THREE.ConeGeometry(0.5, 1, 4);
                        } else {
                            geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
                        }

                        const mat = new THREE.MeshBasicMaterial({
                            map: texture,
                            side: THREE.DoubleSide,
                            transparent: data.opacity < 1,
                            opacity: data.opacity ?? 1
                        });
                        const mesh = new THREE.Mesh(geo, mat);
                        mesh.userData.textureSrc = data.textureSrc;
                        applyTransform(mesh);
                        scene.add(mesh);
                        objects.push(mesh);
                        doneOne();
                    },
                    undefined,
                    () => doneOne()
                );
            } else if (data.isImported && data.objectJson) {
                const loader = new THREE.ObjectLoader();
                const loadedObj = loader.parse(data.objectJson);
                applyTransform(loadedObj);
                scene.add(loadedObj);
                objects.push(loadedObj);
                doneOne();
            } else {
                const colorHex = '#' + (data.color ?? 0xffffff).toString(16).padStart(6, '0');
                const mesh =
                    typeof createShapeMesh === 'function'
                        ? createShapeMesh(data.geomType || 'cube', colorHex, data.opacity ?? 1)
                        : new THREE.Mesh(
                              new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
                              new THREE.MeshLambertMaterial({ color: data.color ?? 0xffffff })
                          );
                applyTransform(mesh);
                scene.add(mesh);
                objects.push(mesh);
                doneOne();
            }
        });
    }

    function captureCurrentFrame() {
        if (!AnimSystem.enabled || AnimSystem.isLoadingFrame) return;
        ensureFramesLength(AnimSystem.totalFrames);
        const snap = serializeSceneObjects();
        AnimSystem.frames[AnimSystem.currentFrame] = snap;

        // Si está activado arrastrar/copiar el fotograma anterior al siguiente, propagar hacia adelante si el siguiente está vacío
        if (AnimSystem.carryPreviousFrame) {
            for (let i = AnimSystem.currentFrame + 1; i < AnimSystem.frames.length; i++) {
                if (!AnimSystem.frames[i] || AnimSystem.frames[i].length === 0) {
                    AnimSystem.frames[i] = JSON.parse(JSON.stringify(snap));
                }
            }
        }
    }

    function goToFrame(index, { saveBeforeLeave = true, propagateIfEmpty = true } = {}) {
        ensureFramesLength(AnimSystem.totalFrames);
        const target = Math.max(0, Math.min(AnimSystem.totalFrames - 1, index));

        if (saveBeforeLeave && !AnimSystem.isLoadingFrame && !AnimSystem.playing) {
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
        }

        const prevIndex = AnimSystem.currentFrame;
        AnimSystem.currentFrame = target;

        if (
            propagateIfEmpty &&
            AnimSystem.carryPreviousFrame &&
            target > prevIndex &&
            (!AnimSystem.frames[target] || AnimSystem.frames[target].length === 0) &&
            AnimSystem.frames[prevIndex] &&
            AnimSystem.frames[prevIndex].length > 0
        ) {
            AnimSystem.frames[target] = JSON.parse(JSON.stringify(AnimSystem.frames[prevIndex]));
        }

        applyFrameSnapshot(AnimSystem.frames[AnimSystem.currentFrame], () => {
            renderTimelineUI();
        });
        renderTimelineUI();
    }

    function stopPlayback() {
        AnimSystem.playing = false;
        if (AnimSystem.playTimer) {
            cancelAnimationFrame(AnimSystem.playTimer);
            AnimSystem.playTimer = null;
        }
        renderTimelineUI();
    }

    function togglePlayback() {
        if (!AnimSystem.enabled) return;
        if (AnimSystem.playing) {
            stopPlayback();
            return;
        }

        // Guardar cambios del frame actual antes de reproducir
        AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
        AnimSystem.playing = true;
        AnimSystem.lastStepTime = performance.now();
        renderTimelineUI();

        const step = now => {
            if (!AnimSystem.playing) return;
            const intervalMs = 1000 / Math.max(10, Math.min(90, AnimSystem.fps));
            if (now - AnimSystem.lastStepTime >= intervalMs) {
                AnimSystem.lastStepTime = now - ((now - AnimSystem.lastStepTime) % intervalMs);
                const nextFrame = (AnimSystem.currentFrame + 1) % AnimSystem.totalFrames;
                AnimSystem.currentFrame = nextFrame;
                applyFrameSnapshot(AnimSystem.frames[nextFrame], () => {
                    renderTimelineUI();
                });
                renderTimelineUI();
            }
            AnimSystem.playTimer = requestAnimationFrame(step);
        };

        AnimSystem.playTimer = requestAnimationFrame(step);
    }

    function setFPS(newFps) {
        const clamped = Math.max(10, Math.min(90, parseInt(newFps, 10) || 24));
        AnimSystem.fps = clamped;
        renderTimelineUI();
    }

    function setTotalFrames(newTotal) {
        const clamped = Math.max(1, Math.min(300, parseInt(newTotal, 10) || 24));
        if (!AnimSystem.isLoadingFrame) {
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
        }
        ensureFramesLength(clamped);
        renderTimelineUI();
    }

    function setEnabled(active) {
        AnimSystem.enabled = Boolean(active);
        const wrapper = document.getElementById('anim-timeline-wrapper');
        const modeBtn = document.getElementById('btn-anim-mode');

        if (modeBtn) {
            modeBtn.classList.toggle('anim-btn-active', AnimSystem.enabled);
            modeBtn.title = AnimSystem.enabled ? 'Desactivar Modo Animación' : 'Activar Modo Animación';
        }

        if (AnimSystem.enabled) {
            ensureFramesLength(AnimSystem.totalFrames);
            const currentSnap = serializeSceneObjects();
            if (!AnimSystem.frames[AnimSystem.currentFrame] || AnimSystem.frames[AnimSystem.currentFrame].length === 0) {
                AnimSystem.frames[AnimSystem.currentFrame] = currentSnap;
            }
            if (wrapper) wrapper.classList.remove('hidden');
            renderTimelineUI();
        } else {
            stopPlayback();
            if (wrapper) wrapper.classList.add('hidden');
        }
    }

    function toggleCarryPreviousFrame() {
        AnimSystem.carryPreviousFrame = !AnimSystem.carryPreviousFrame;
        if (AnimSystem.carryPreviousFrame && AnimSystem.enabled) {
            captureCurrentFrame();
        }
        renderTimelineUI();
    }

    function renderTimelineUI() {
        const wrapper = document.getElementById('anim-timeline-wrapper');
        if (!wrapper) return;

        const framesTrack = document.getElementById('anim-frames-track');
        const infoLabel = document.getElementById('anim-info-label');
        const fpsInput = document.getElementById('anim-fps-slider');
        const fpsValue = document.getElementById('anim-fps-value');
        const framesInput = document.getElementById('anim-total-frames');
        const playBtn = document.getElementById('btn-anim-play');
        const carryBtn = document.getElementById('btn-carry-prev-frame');

        if (carryBtn) {
            carryBtn.classList.toggle('anim-btn-active', AnimSystem.carryPreviousFrame);
            carryBtn.title = AnimSystem.carryPreviousFrame
                ? 'Fotograma anterior en siguiente: ACTIVADO'
                : 'Fotograma anterior en siguiente: DESACTIVADO';
        }

        if (fpsInput) fpsInput.value = AnimSystem.fps;
        if (fpsValue) fpsValue.textContent = `${AnimSystem.fps} FPS`;
        if (framesInput) framesInput.value = AnimSystem.totalFrames;

        document.querySelectorAll('.anim-fps-preset').forEach(btn => {
            const presetFps = parseInt(btn.dataset.fps, 10);
            btn.classList.toggle('active-preset', presetFps === AnimSystem.fps);
        });

        if (playBtn) {
            playBtn.innerHTML = AnimSystem.playing ? '⏹️ Detener Animación' : '▶️ Reproducir Animación';
            playBtn.classList.toggle('playing', AnimSystem.playing);
        }

        const durationSec = (AnimSystem.totalFrames / AnimSystem.fps).toFixed(2);
        if (infoLabel) {
            infoLabel.textContent = `Frame ${AnimSystem.currentFrame + 1}/${AnimSystem.totalFrames} · ${AnimSystem.fps} FPS · Duración: ${durationSec}s`;
        }

        if (!framesTrack) return;
        framesTrack.innerHTML = '';

        for (let i = 0; i < AnimSystem.totalFrames; i++) {
            const seg = document.createElement('button');
            seg.type = 'button';
            seg.className = 'anim-frame-segment';
            if (i === AnimSystem.currentFrame) seg.classList.add('current-frame');
            if (AnimSystem.frames[i] && AnimSystem.frames[i].length > 0) seg.classList.add('has-content');
            seg.textContent = `${i + 1}`;
            seg.title = `Ir al frame ${i + 1} (${((i + 1) / AnimSystem.fps).toFixed(2)}s)`;

            seg.addEventListener('click', () => {
                stopPlayback();
                goToFrame(i, { saveBeforeLeave: true, propagateIfEmpty: true });
            });

            framesTrack.appendChild(seg);

            // Indicador amarillo pequeño al final de cada segundo (cada `fps` frames)
            const frameNumber = i + 1;
            if (frameNumber % AnimSystem.fps === 0 && frameNumber < AnimSystem.totalFrames) {
                const secMarker = document.createElement('div');
                secMarker.className = 'anim-second-indicator';
                secMarker.title = `Fin de segundo (${frameNumber / AnimSystem.fps}s) -> Siguiente segundo`;
                framesTrack.appendChild(secMarker);
            }
        }

        const activeEl = framesTrack.querySelector('.anim-frame-segment.current-frame');
        if (activeEl) {
            activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }

    function buildGLTFAnimationClip() {
        if (!AnimSystem.enabled || !AnimSystem.frames || AnimSystem.frames.length === 0) {
            return null;
        }

        // Asegurar que el frame actual esté guardado
        if (!AnimSystem.playing && !AnimSystem.isLoadingFrame) {
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
        }

        const totalFrames = AnimSystem.totalFrames;
        const fps = AnimSystem.fps;
        const duration = totalFrames / fps;

        // Recolectar todos los UIDs presentes en cualquier frame
        const allUids = [];
        const uidSet = new Set();
        AnimSystem.frames.forEach(frameList => {
            (frameList || []).forEach(item => {
                if (item.uid && !uidSet.has(item.uid)) {
                    uidSet.add(item.uid);
                    allUids.push(item.uid);
                }
            });
        });

        if (allUids.length === 0) return null;

        const tracks = [];
        const times = [];
        for (let f = 0; f < totalFrames; f++) {
            times.push(f / fps);
        }

        allUids.forEach(uid => {
            const posValues = [];
            const quatValues = [];
            const scaleValues = [];

            let lastKnown = null;
            for (let f = 0; f < totalFrames; f++) {
                const found = (AnimSystem.frames[f] || []).find(item => item.uid === uid);
                if (found) {
                    lastKnown = found;
                    posValues.push(found.pos[0], found.pos[1], found.pos[2]);

                    const euler = new THREE.Euler(
                        found.rot[0],
                        found.rot[1],
                        found.rot[2],
                        found.rot[3] || 'XYZ'
                    );
                    const q = new THREE.Quaternion().setFromEuler(euler);
                    quatValues.push(q.x, q.y, q.z, q.w);

                    scaleValues.push(found.scale[0], found.scale[1], found.scale[2]);
                } else if (lastKnown) {
                    // Si el objeto no existe en este frame, mantener última posición/rotación y escala 0 para ocultarlo limpiamente
                    posValues.push(lastKnown.pos[0], lastKnown.pos[1], lastKnown.pos[2]);
                    const euler = new THREE.Euler(
                        lastKnown.rot[0],
                        lastKnown.rot[1],
                        lastKnown.rot[2],
                        lastKnown.rot[3] || 'XYZ'
                    );
                    const q = new THREE.Quaternion().setFromEuler(euler);
                    quatValues.push(q.x, q.y, q.z, q.w);
                    scaleValues.push(0.0001, 0.0001, 0.0001);
                } else {
                    posValues.push(0, 0, 0);
                    quatValues.push(0, 0, 0, 1);
                    scaleValues.push(0.0001, 0.0001, 0.0001);
                }
            }

            tracks.push(new THREE.VectorKeyframeTrack(`${uid}.position`, times, posValues));
            tracks.push(new THREE.QuaternionKeyframeTrack(`${uid}.quaternion`, times, quatValues));
            tracks.push(new THREE.VectorKeyframeTrack(`${uid}.scale`, times, scaleValues));
        });

        return new THREE.AnimationClip('FrameAnimation', duration, tracks);
    }

    function bindUI() {
        const animBtn = document.getElementById('btn-anim-mode');
        if (animBtn) {
            animBtn.addEventListener('click', () => {
                setEnabled(!AnimSystem.enabled);
            });
        }

        const carryBtn = document.getElementById('btn-carry-prev-frame');
        if (carryBtn) {
            carryBtn.addEventListener('click', () => {
                toggleCarryPreviousFrame();
            });
        }

        const playBtn = document.getElementById('btn-anim-play');
        if (playBtn) {
            playBtn.addEventListener('click', () => {
                togglePlayback();
            });
        }

        const fpsSlider = document.getElementById('anim-fps-slider');
        if (fpsSlider) {
            fpsSlider.addEventListener('input', e => {
                setFPS(parseInt(e.target.value, 10));
            });
        }

        document.querySelectorAll('.anim-fps-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                const fps = parseInt(btn.dataset.fps, 10);
                setFPS(fps);
            });
        });

        const totalFramesInput = document.getElementById('anim-total-frames');
        if (totalFramesInput) {
            totalFramesInput.addEventListener('change', e => {
                setTotalFrames(parseInt(e.target.value, 10));
            });
        }

        const addFrameBtn = document.getElementById('btn-anim-add-frame');
        if (addFrameBtn) {
            addFrameBtn.addEventListener('click', () => {
                stopPlayback();
                setTotalFrames(AnimSystem.totalFrames + 1);
                goToFrame(AnimSystem.totalFrames - 1, { saveBeforeLeave: true, propagateIfEmpty: true });
            });
        }

        const remFrameBtn = document.getElementById('btn-anim-remove-frame');
        if (remFrameBtn) {
            remFrameBtn.addEventListener('click', () => {
                stopPlayback();
                if (AnimSystem.totalFrames > 1) {
                    setTotalFrames(AnimSystem.totalFrames - 1);
                }
            });
        }

        renderTimelineUI();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindUI);
    } else {
        bindUI();
    }

    window.AnimSystem = {
        isActive: () => AnimSystem.enabled,
        getFPS: () => AnimSystem.fps,
        getTotalFrames: () => AnimSystem.totalFrames,
        getDuration: () => AnimSystem.totalFrames / AnimSystem.fps,
        setEnabled,
        togglePlayback,
        stopPlayback,
        goToFrame,
        setFPS,
        setTotalFrames,
        captureCurrentFrame,
        buildGLTFAnimationClip
    };
})();