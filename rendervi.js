// rendervi.js - Sistema de animación frame-por-frame compatible con glTF / Prisma3D

(function () {
    const AnimSystem = {
        enabled: false,
        playing: false,
        carryPreviousFrame: true,
        fps: 24,
        totalFrames: 24,
        currentFrame: 0,
        frames: [],
        editedFrames: new Set(),
        rafId: null,
        lastStepTime: 0,
        isLoadingFrame: false,
        uidCounter: 1
    };

    function sanitizeUid(rawId, fallbackIndex = 0) {
        const cleaned = String(rawId || '')
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .replace(/^_+|_+$/g, '');
        return cleaned || `anim_node_${fallbackIndex + 1}`;
    }

    function getOrAssignUid(obj, fallbackIndex = 0) {
        if (!obj.userData) obj.userData = {};
        if (!obj.userData.animUid) {
            obj.userData.animUid = sanitizeUid(`anim_node_${AnimSystem.uidCounter++}_${fallbackIndex}`, fallbackIndex);
        } else {
            obj.userData.animUid = sanitizeUid(obj.userData.animUid, fallbackIndex);
        }
        obj.name = obj.userData.animUid;
        return obj.userData.animUid;
    }

    function safeNum(val, fallback = 0) {
        const n = Number(val);
        return Number.isFinite(n) ? n : fallback;
    }

    function safeScale(val, fallback = 1) {
        const n = safeNum(val, fallback);
        if (Math.abs(n) < 0.001) {
            return n < 0 ? -0.001 : 0.001;
        }
        return n;
    }

    function cloneSnapshot(snap) {
        return JSON.parse(JSON.stringify(snap || []));
    }

    function serializeSceneObjects() {
        if (typeof objects === 'undefined' || typeof plane === 'undefined') return [];

        return objects
            .filter(o => o !== plane)
            .map((o, idx) => {
                const uid = getOrAssignUid(o, idx);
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
                    uid,
                    name: uid,
                    geomType,
                    pos: [safeNum(o.position?.x, 0), safeNum(o.position?.y, 0), safeNum(o.position?.z, 0)],
                    rot: [
                        safeNum(o.rotation?.x, 0),
                        safeNum(o.rotation?.y, 0),
                        safeNum(o.rotation?.z, 0),
                        o.rotation?.order || 'XYZ'
                    ],
                    scale: [
                        safeScale(o.scale?.x, 1),
                        safeScale(o.scale?.y, 1),
                        safeScale(o.scale?.z, 1)
                    ],
                    color: o.material && o.material.color ? o.material.color.getHex() : 0xffffff,
                    opacity: o.material && o.material.opacity !== undefined ? safeNum(o.material.opacity, 1) : 1,
                    isImage,
                    isTexturedMesh,
                    isParticle,
                    particleData: isParticle ? JSON.parse(JSON.stringify({ ...o.userData, particles: [] })) : null,
                    textureSrc: textureData,
                    geoWidth: isImage && o.geometry.parameters ? safeNum(o.geometry.parameters.width, 4) : 4,
                    geoHeight: isImage && o.geometry.parameters ? safeNum(o.geometry.parameters.height, 4) : 4,
                    isImported: isCustomImport,
                    objectJson: isCustomImport ? o.toJSON() : null
                };
            });
    }

    function propagateForwardFrom(sourceFrameIndex) {
        if (!AnimSystem.carryPreviousFrame) return;
        const sourceSnap = AnimSystem.frames[sourceFrameIndex];
        if (!Array.isArray(sourceSnap)) return;

        for (let i = sourceFrameIndex + 1; i < AnimSystem.totalFrames; i++) {
            if (AnimSystem.editedFrames.has(i)) break;
            AnimSystem.frames[i] = cloneSnapshot(sourceSnap);
        }
    }

    function ensureFramesLength(newLength) {
        const safeLen = Math.max(1, Math.min(300, parseInt(newLength, 10) || 24));
        AnimSystem.totalFrames = safeLen;

        while (AnimSystem.frames.length < safeLen) {
            const idx = AnimSystem.frames.length;
            if (AnimSystem.carryPreviousFrame && idx > 0) {
                AnimSystem.frames.push(cloneSnapshot(AnimSystem.frames[idx - 1]));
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
            const uid = sanitizeUid(data.uid || `anim_node_${AnimSystem.uidCounter++}_${i}`, i);
            const applyTransform = mesh => {
                mesh.name = uid;
                mesh.userData = mesh.userData || {};
                mesh.userData.animUid = uid;
                mesh.position.set(
                    safeNum(data.pos?.[0], 0),
                    safeNum(data.pos?.[1], 0),
                    safeNum(data.pos?.[2], 0)
                );
                mesh.rotation.set(
                    safeNum(data.rot?.[0], 0),
                    safeNum(data.rot?.[1], 0),
                    safeNum(data.rot?.[2], 0),
                    data.rot?.[3] || 'XYZ'
                );
                mesh.scale.set(
                    safeScale(data.scale?.[0], 1),
                    safeScale(data.scale?.[1], 1),
                    safeScale(data.scale?.[2], 1)
                );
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
        if (!AnimSystem.enabled || AnimSystem.isLoadingFrame || AnimSystem.playing) return;
        ensureFramesLength(AnimSystem.totalFrames);
        AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
        AnimSystem.editedFrames.add(AnimSystem.currentFrame);
        propagateForwardFrom(AnimSystem.currentFrame);
        renderTimelineUI();
    }

    function goToFrame(index, { saveBeforeLeave = true, propagateIfEmpty = true } = {}) {
        ensureFramesLength(AnimSystem.totalFrames);
        const target = Math.max(0, Math.min(AnimSystem.totalFrames - 1, index));

        if (saveBeforeLeave && !AnimSystem.isLoadingFrame && !AnimSystem.playing) {
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
            if (AnimSystem.carryPreviousFrame && AnimSystem.editedFrames.has(AnimSystem.currentFrame)) {
                propagateForwardFrom(AnimSystem.currentFrame);
            }
        }

        const prevIndex = AnimSystem.currentFrame;
        AnimSystem.currentFrame = target;

        if (
            propagateIfEmpty &&
            AnimSystem.carryPreviousFrame &&
            target > prevIndex &&
            !AnimSystem.editedFrames.has(target) &&
            Array.isArray(AnimSystem.frames[prevIndex])
        ) {
            AnimSystem.frames[target] = cloneSnapshot(AnimSystem.frames[prevIndex]);
        }

        applyFrameSnapshot(AnimSystem.frames[AnimSystem.currentFrame], renderTimelineUI);
        renderTimelineUI();
    }

    function stopPlayback() {
        AnimSystem.playing = false;
        if (AnimSystem.rafId) {
            cancelAnimationFrame(AnimSystem.rafId);
            AnimSystem.rafId = null;
        }
        renderTimelineUI();
    }

    function togglePlayback() {
        if (!AnimSystem.enabled) return;
        if (AnimSystem.playing) {
            stopPlayback();
            return;
        }

        if (!AnimSystem.isLoadingFrame) {
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
            if (AnimSystem.carryPreviousFrame && AnimSystem.editedFrames.has(AnimSystem.currentFrame)) {
                propagateForwardFrom(AnimSystem.currentFrame);
            }
        }

        AnimSystem.playing = true;
        AnimSystem.lastStepTime = performance.now();
        renderTimelineUI();

        const step = now => {
            if (!AnimSystem.playing) return;
            const intervalMs = 1000 / Math.max(10, Math.min(90, AnimSystem.fps));
            if (now - AnimSystem.lastStepTime >= intervalMs) {
                AnimSystem.lastStepTime = now - ((now - AnimSystem.lastStepTime) % intervalMs);
                AnimSystem.currentFrame = (AnimSystem.currentFrame + 1) % AnimSystem.totalFrames;
                applyFrameSnapshot(AnimSystem.frames[AnimSystem.currentFrame], renderTimelineUI);
                renderTimelineUI();
            }
            AnimSystem.rafId = requestAnimationFrame(step);
        };

        AnimSystem.rafId = requestAnimationFrame(step);
    }

    function setFPS(newFps) {
        AnimSystem.fps = Math.max(10, Math.min(90, parseInt(newFps, 10) || 24));
        renderTimelineUI();
    }

    function setTotalFrames(newTotal) {
        const clamped = Math.max(1, Math.min(300, parseInt(newTotal, 10) || 24));
        if (!AnimSystem.isLoadingFrame && !AnimSystem.playing) {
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
            AnimSystem.frames[AnimSystem.currentFrame] = currentSnap;
            if (AnimSystem.carryPreviousFrame && currentSnap.length > 0) {
                for (let i = AnimSystem.currentFrame + 1; i < AnimSystem.totalFrames; i++) {
                    if (!AnimSystem.editedFrames.has(i)) {
                        AnimSystem.frames[i] = cloneSnapshot(currentSnap);
                    }
                }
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
            btn.classList.toggle('active-preset', parseInt(btn.dataset.fps, 10) === AnimSystem.fps);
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

            const frameNumber = i + 1;
            if (frameNumber % AnimSystem.fps === 0 && frameNumber < AnimSystem.totalFrames) {
                const secMarker = document.createElement('div');
                secMarker.className = 'anim-second-indicator';
                framesTrack.appendChild(secMarker);
            }
        }

        const activeEl = framesTrack.querySelector('.anim-frame-segment.current-frame');
        if (activeEl) {
            activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }

    function getAllFramesSnapshot() {
        if (!AnimSystem.isLoadingFrame && !AnimSystem.playing) {
            ensureFramesLength(AnimSystem.totalFrames);
            AnimSystem.frames[AnimSystem.currentFrame] = serializeSceneObjects();
            if (AnimSystem.carryPreviousFrame && AnimSystem.editedFrames.has(AnimSystem.currentFrame)) {
                propagateForwardFrom(AnimSystem.currentFrame);
            }
        }
        return AnimSystem.frames;
    }

    function hasAnyRecordedAnimation() {
        return AnimSystem.frames.some(frameList => Array.isArray(frameList) && frameList.length > 0);
    }

    function buildGLTFAnimationClip(targetNodeNames = null) {
        const framesList = getAllFramesSnapshot();
        if (!Array.isArray(framesList) || framesList.length === 0) return null;

        const numFrames = Math.max(1, framesList.length);
        const fps = Math.max(1, AnimSystem.fps || 24);
        const frameStep = 1 / fps;
        const duration = numFrames * frameStep;

        const uidSet = new Set();
        const uids = [];

        if (Array.isArray(targetNodeNames) && targetNodeNames.length > 0) {
            targetNodeNames.forEach((name, idx) => {
                const clean = sanitizeUid(name, idx);
                if (!uidSet.has(clean)) {
                    uidSet.add(clean);
                    uids.push(clean);
                }
            });
        }

        framesList.forEach((frameList, fIdx) => {
            (frameList || []).forEach((item, iIdx) => {
                const uid = sanitizeUid(item?.uid || item?.name || `anim_node_${fIdx}_${iIdx}`, iIdx);
                if (!uidSet.has(uid)) {
                    uidSet.add(uid);
                    uids.push(uid);
                }
            });
        });

        if (uids.length === 0) return null;

        // Tiempos exactos de cada frame; si solo hay 1 frame, añadimos el cierre del intervalo para que dure 1 frame
        const times = [];
        for (let f = 0; f < numFrames; f++) {
            times.push(Number((f * frameStep).toFixed(6)));
        }
        if (numFrames === 1) {
            times.push(Number(frameStep.toFixed(6)));
        }

        const tracks = [];

        uids.forEach(uid => {
            const posValues = [];
            const quatValues = [];
            const scaleValues = [];

            let fallbackItem = null;
            for (let f = 0; f < numFrames; f++) {
                const found = (framesList[f] || []).find(
                    item => sanitizeUid(item?.uid || item?.name, 0) === uid
                );
                if (found) {
                    fallbackItem = found;
                    break;
                }
            }

            const pushSampleForFrame = frameIdx => {
                const presentItem = (framesList[frameIdx] || []).find(
                    item => sanitizeUid(item?.uid || item?.name, 0) === uid
                );

                if (presentItem) {
                    const px = safeNum(presentItem.pos?.[0], 0);
                    const py = safeNum(presentItem.pos?.[1], 0);
                    const pz = safeNum(presentItem.pos?.[2], 0);
                    posValues.push(px, py, pz);

                    const euler = new THREE.Euler(
                        safeNum(presentItem.rot?.[0], 0),
                        safeNum(presentItem.rot?.[1], 0),
                        safeNum(presentItem.rot?.[2], 0),
                        presentItem.rot?.[3] || 'XYZ'
                    );
                    const q = new THREE.Quaternion().setFromEuler(euler).normalize();
                    quatValues.push(
                        safeNum(q.x, 0),
                        safeNum(q.y, 0),
                        safeNum(q.z, 0),
                        safeNum(q.w, 1)
                    );

                    scaleValues.push(
                        safeScale(presentItem.scale?.[0], 1),
                        safeScale(presentItem.scale?.[1], 1),
                        safeScale(presentItem.scale?.[2], 1)
                    );
                } else {
                    // Objeto ausente en este frame: conserva su posición base pero se contrae a 0.001 para no mostrarse
                    const basePos = fallbackItem?.pos || [0, 0, 0];
                    posValues.push(safeNum(basePos[0], 0), safeNum(basePos[1], 0), safeNum(basePos[2], 0));
                    quatValues.push(0, 0, 0, 1);
                    scaleValues.push(0.001, 0.001, 0.001);
                }
            };

            for (let f = 0; f < numFrames; f++) {
                pushSampleForFrame(f);
            }
            if (numFrames === 1) {
                pushSampleForFrame(0);
            }

            tracks.push(new THREE.VectorKeyframeTrack(`${uid}.position`, times, posValues));
            tracks.push(new THREE.QuaternionKeyframeTrack(`${uid}.quaternion`, times, quatValues));
            tracks.push(new THREE.VectorKeyframeTrack(`${uid}.scale`, times, scaleValues));
        });

        return new THREE.AnimationClip('FrameAnimation', duration, tracks);
    }

    function bindUI() {
        const animBtn = document.getElementById('btn-anim-mode');
        if (animBtn) animBtn.addEventListener('click', () => setEnabled(!AnimSystem.enabled));

        const carryBtn = document.getElementById('btn-carry-prev-frame');
        if (carryBtn) carryBtn.addEventListener('click', toggleCarryPreviousFrame);

        const playBtn = document.getElementById('btn-anim-play');
        if (playBtn) playBtn.addEventListener('click', togglePlayback);

        const fpsSlider = document.getElementById('anim-fps-slider');
        if (fpsSlider) fpsSlider.addEventListener('input', e => setFPS(parseInt(e.target.value, 10)));

        document.querySelectorAll('.anim-fps-preset').forEach(btn => {
            btn.addEventListener('click', () => setFPS(parseInt(btn.dataset.fps, 10)));
        });

        const totalFramesInput = document.getElementById('anim-total-frames');
        if (totalFramesInput) totalFramesInput.addEventListener('change', e => setTotalFrames(parseInt(e.target.value, 10)));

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
                if (AnimSystem.totalFrames > 1) setTotalFrames(AnimSystem.totalFrames - 1);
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
        hasRecordedFrames: hasAnyRecordedAnimation,
        getFPS: () => AnimSystem.fps,
        getTotalFrames: () => AnimSystem.totalFrames,
        getDuration: () => AnimSystem.totalFrames / AnimSystem.fps,
        getFramesSnapshot: getAllFramesSnapshot,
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