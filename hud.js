// Hud.js limpio - Gestiona exclusivamente la interfaz, paneles, pestañas y llamadas al módulo importador

function syncAnimFrameIfActive() {
    if (window.AnimSystem && window.AnimSystem.isActive()) {
        window.AnimSystem.captureCurrentFrame();
    }
}

function setupHUD() {
    const tabs = {
        create: { tab: document.getElementById('tab-create'), panel: document.getElementById('panel-create') },
        edit: { tab: document.getElementById('tab-edit'), panel: document.getElementById('panel-edit') },
        more: { tab: document.getElementById('tab-more'), panel: document.getElementById('panel-more') },
        custom: { tab: null, panel: document.getElementById('panel-custom') },
        particles: { tab: null, panel: document.getElementById('panel-particles') }
    };

    function switchTab(activeKey) {
        Object.keys(tabs).forEach(key => {
            const { tab, panel } = tabs[key];
            if (tab) tab.classList.toggle('active-tab', key === activeKey);
            if (panel) panel.classList.toggle('active', key === activeKey);
        });
    }

    Object.keys(tabs).forEach(key => {
        if (tabs[key].tab) tabs[key].tab.addEventListener('click', () => switchTab(key));
    });

    const bindClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
    };

    bindClick('btn-custom-extra', () => switchTab('custom'));
    bindClick('btn-particles-extra', () => switchTab('particles'));

    const setupDropdown = (toggleId, dropdownId) => {
        const btn = document.getElementById(toggleId);
        const dropdown = document.getElementById(dropdownId);
        if (btn && dropdown) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdown.classList.toggle('hidden');
            });
            document.addEventListener('pointerdown', (e) => {
                if (!dropdown.contains(e.target) && e.target !== btn) dropdown.classList.add('hidden');
            });
        }
    };
    setupDropdown('btn-settings-toggle', 'settings-dropdown');
    setupDropdown('btn-menu-toggle', 'tools-dropdown');

    bindClick('btn-edit-properties', () => {
        if (!selectedCube || selectedCube === plane) {
            alert("Selecciona un objeto primero para editar sus propiedades.");
            return;
        }

        const toolsDropdown = document.getElementById('tools-dropdown');
        if (toolsDropdown) toolsDropdown.classList.add('hidden');

        const particleDropdown = document.getElementById('particle-dropdown');
        const editObjectDropdown = document.getElementById('edit-object-dropdown');

        if (selectedCube.userData?.isParticleEmitter || selectedCube.userData?.isParticleTrigger) {
            if (editObjectDropdown) editObjectDropdown.classList.add('hidden');
            if (particleDropdown) particleDropdown.classList.toggle('hidden');
        } else {
            if (particleDropdown) particleDropdown.classList.add('hidden');
            if (editObjectDropdown) editObjectDropdown.classList.toggle('hidden');
        }
    });

    bindClick('btn-close-particle-menu', () => {
        const particleDropdown = document.getElementById('particle-dropdown');
        if (particleDropdown) particleDropdown.classList.add('hidden');
    });

    bindClick('btn-close-edit-menu', () => {
        const editObjectDropdown = document.getElementById('edit-object-dropdown');
        if (editObjectDropdown) editObjectDropdown.classList.add('hidden');
    });

    const objectTextureInput = document.getElementById('object-texture-input');
    if (objectTextureInput) {
        objectTextureInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (!selectedCube || selectedCube === plane) {
                alert("Selecciona un objeto de construcción primero.");
                objectTextureInput.value = '';
                return;
            }
            applyObjectTexture(file, selectedCube, plane, () => {
                saveState();
                syncAnimFrameIfActive();
            });
            objectTextureInput.value = '';
        });
    }

    bindClick('btn-object-projection', () => {
        if (!selectedCube || selectedCube === plane) {
            alert("Selecciona un objeto de construcción primero.");
            return;
        }

        if (selectedCube.material && selectedCube.material.map) {
            const texture = selectedCube.material.map;
            texture.magFilter = THREE.NearestFilter;
            texture.minFilter = THREE.NearestFilter;
            texture.generateMipmaps = false;
            texture.repeat.set(1, 1);
            selectedCube.material.needsUpdate = true;
            saveState();
            syncAnimFrameIfActive();
            alert("¡Proyección estilo bloque aplicada con éxito!");
        } else {
            alert("Primero asigna una imagen en 'Texture' antes de aplicar proyecciones.");
        }
    });

    const sliderPFlow = document.getElementById('slider-p-flow');
    const sliderPSpeed = document.getElementById('slider-p-speed');
    const sliderPLife = document.getElementById('slider-p-life');

    if (sliderPFlow) sliderPFlow.addEventListener('input', () => {
        if (selectedCube?.userData?.isParticleEmitter) {
            selectedCube.userData.flowRate = parseFloat(sliderPFlow.value);
            document.getElementById('p-flow-label').innerText = `🌊 Flujo: ${sliderPFlow.value} /s`;
            saveState();
            syncAnimFrameIfActive();
        }
    });

    if (sliderPSpeed) sliderPSpeed.addEventListener('input', () => {
        if (selectedCube?.userData?.isParticleEmitter) {
            selectedCube.userData.speed = parseFloat(sliderPSpeed.value);
            document.getElementById('p-speed-label').innerText = `⚡ Velocidad: ${parseFloat(sliderPSpeed.value).toFixed(1)}`;
            saveState();
            syncAnimFrameIfActive();
        }
    });

    if (sliderPLife) sliderPLife.addEventListener('input', () => {
        if (selectedCube?.userData?.isParticleEmitter) {
            selectedCube.userData.lifeTime = parseFloat(sliderPLife.value);
            document.getElementById('p-life-label').innerText = `⏳ Tiempo de vida: ${parseFloat(sliderPLife.value).toFixed(1)}s`;
            saveState();
            syncAnimFrameIfActive();
        }
    });

    ['sphere', 'cube', 'star'].forEach(shape => {
        bindClick(`btn-shape-${shape}`, () => {
            if (selectedCube?.userData?.isParticleEmitter) {
                selectedCube.userData.shape = shape;
                document.getElementById('p-shape-label').innerText = `🔷 Forma: ${shape.charAt(0).toUpperCase() + shape.slice(1)}`;
                saveState();
                syncAnimFrameIfActive();
            }
        });
    });

    if (typeof setupScaleLogic === 'function') {
        setupScaleLogic();
    }

    bindClick('btn-toggle-mode', () => {
        builderMode = !builderMode;
        const btn = document.getElementById('btn-toggle-mode');
        if (btn) {
            btn.innerText = builderMode ? '🏗️ Construir' : '👆 Seleccionar';
            btn.style.background = builderMode ? '#254' : '#542';
        }
    });

    bindClick('btn-toggle-nav', () => {
        navigationMode = !navigationMode;
        const btn = document.getElementById('btn-toggle-nav');
        if (btn) {
            btn.innerText = `🧭 Modo Navegación: ${navigationMode ? 'ON' : 'OFF'}`;
            btn.style.background = navigationMode ? '#254' : '#444';
        }
    });

    const shapeConfigs = {
        'builder-cube': 'cube',
        'builder-sphere': 'sphere',
        'builder-cylinder': 'cylinder',
        'builder-triangle': 'triangle',
        'builder-particle-trigger': 'particle-trigger',
        'builder-particle-custom': 'particle-custom'
    };

    Object.entries(shapeConfigs).forEach(([id, type]) => {
        bindClick(id, () => {
            currentShape = type;
            activeCustomAsset = null;
        });
    });

    const colorPicker = document.getElementById('color-picker');
    const opacityPicker = document.getElementById('opacity-picker');

    const updateMaterialColor = () => {
        if (!selectedCube) return;
        const opacityVal = parseFloat(opacityPicker.value);

        if (selectedCube.userData?.isParticleEmitter) {
            selectedCube.userData.color = parseInt(colorPicker.value.replace('#', '0x'));
            if (selectedCube.children[0]?.material) {
                selectedCube.children[0].material.color.set(colorPicker.value);
            }
        }

        if (selectedCube.material) {
            if (selectedCube.material.color && !selectedCube.material.map) {
                selectedCube.material.color.set(colorPicker.value);
            }
            selectedCube.material.transparent = opacityVal < 1;
            selectedCube.material.opacity = opacityVal;
            selectedCube.material.needsUpdate = true;
        }
        saveState();
        syncAnimFrameIfActive();
    };

    if (colorPicker) colorPicker.addEventListener('input', updateMaterialColor);
    if (opacityPicker) opacityPicker.addEventListener('input', updateMaterialColor);

    bindClick('btn-make-3d', () => {
        convertImageTo3DModule(selectedCube, currentResolution, scene, objects, (newObj) => {
            selectCube(newObj);
            saveState();
            syncAnimFrameIfActive();
        });
    });

    if (typeof setupResolutionLogic === 'function') {
        setupResolutionLogic((newRes) => {
            if (selectedCube && selectedCube.geometry instanceof THREE.PlaneGeometry && selectedCube.material?.map) {
                resizeSelectedImageModule(selectedCube, newRes);
            }
        });
    }

    bindClick('btn-delete-all', () => {
        if (confirm("¿Estás seguro de eliminar todos los objetos del mapa?")) {
            objects.forEach(o => {
                if (o !== plane) {
                    if (o.userData?.isParticleTrigger || o.userData?.isParticleEmitter) {
                        particleManager.removeEmitter(o);
                    } else {
                        scene.remove(o);
                    }
                }
            });
            objects = [plane];
            selectedCube = null;
            saveState();
            syncAnimFrameIfActive();
        }
    });

    function performCopy() {
        if (!selectedCube || selectedCube === plane) return false;

        const isParticle = selectedCube.userData && (selectedCube.userData.isParticleTrigger || selectedCube.userData.isParticleEmitter);
        const textureSrc = selectedCube.userData?.textureSrc || (selectedCube.material?.map?.image ? selectedCube.material.map.image.src : null);

        let geomType = 'cube';
        if (isParticle) geomType = selectedCube.userData.particleType === 'trigger' ? 'particle-trigger' : 'particle-custom';
        else if (selectedCube.geometry instanceof THREE.SphereGeometry) geomType = 'sphere';
        else if (selectedCube.geometry instanceof THREE.CylinderGeometry) geomType = 'cylinder';
        else if (selectedCube.geometry instanceof THREE.ConeGeometry) geomType = 'triangle';
        else if (selectedCube.material?.map) geomType = 'textured-mesh';

        copiedData = {
            geomType,
            pos: selectedCube.position.clone(),
            scale: selectedCube.scale.clone(),
            rot: selectedCube.rotation.clone(),
            color: selectedCube.material?.color ? selectedCube.material.color.getHex() : 0xffffff,
            opacity: selectedCube.material ? selectedCube.material.opacity : 1,
            particleData: isParticle ? JSON.parse(JSON.stringify(selectedCube.userData)) : null,
            textureSrc,
            heightOffset: 1 * selectedCube.scale.y
        };
        return true;
    }

    function createAndAddMesh(geo, mat, liftAmount) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(copiedData.pos);
        mesh.position.y += liftAmount;
        mesh.scale.copy(copiedData.scale);
        mesh.rotation.copy(copiedData.rot);
        scene.add(mesh);
        objects.push(mesh);
        selectCube(mesh);
        saveState();
        syncAnimFrameIfActive();
    }

    function performPaste() {
        if (!copiedData) return;
        const liftAmount = copiedData.heightOffset ?? 1;

        if (copiedData.geomType === 'particle-trigger' || copiedData.geomType === 'particle-custom') {
            const mesh = copiedData.geomType === 'particle-trigger' ? particleManager.createInvisibleTrigger() : particleManager.createCustomParticleEmitter();
            mesh.position.copy(copiedData.pos);
            mesh.position.y += liftAmount;
            mesh.scale.copy(copiedData.scale);
            mesh.rotation.copy(copiedData.rot);
            if (copiedData.particleData) {
                mesh.userData = JSON.parse(JSON.stringify(copiedData.particleData));
                mesh.userData.particles = [];
            }
            objects.push(mesh);
            selectCube(mesh);
            saveState();
            syncAnimFrameIfActive();
        } else if (copiedData.textureSrc) {
            new THREE.TextureLoader().load(copiedData.textureSrc, (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.generateMipmaps = false;
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;

                let geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
                if (copiedData.geomType === 'sphere') geo = new THREE.SphereGeometry(0.5, 32, 32);
                else if (copiedData.geomType === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
                else if (copiedData.geomType === 'triangle') geo = new THREE.ConeGeometry(0.5, 1, 4);

                const mat = new THREE.MeshBasicMaterial({
                    map: texture, side: THREE.DoubleSide,
                    transparent: copiedData.opacity < 1, opacity: copiedData.opacity
                });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.userData.textureSrc = copiedData.textureSrc;
                mesh.position.copy(copiedData.pos);
                mesh.position.y += liftAmount;
                mesh.scale.copy(copiedData.scale);
                mesh.rotation.copy(copiedData.rot);
                scene.add(mesh);
                objects.push(mesh);
                selectCube(mesh);
                saveState();
                syncAnimFrameIfActive();
            });
        } else {
            let geo;
            if (copiedData.geomType === 'sphere') geo = new THREE.SphereGeometry(0.5, 32, 32);
            else if (copiedData.geomType === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
            else if (copiedData.geomType === 'triangle') geo = new THREE.ConeGeometry(0.5, 1, 4);
            else geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

            const mat = new THREE.MeshLambertMaterial({
                color: copiedData.color, transparent: copiedData.opacity < 1,
                opacity: copiedData.opacity, side: THREE.DoubleSide
            });
            createAndAddMesh(geo, mat, liftAmount);
        }
    }

    bindClick('btn-copy', performCopy);
    bindClick('btn-paste', performPaste);
    bindClick('btn-copy-paste', () => { if (performCopy()) performPaste(); });

    bindClick('btn-delete', () => {
        if (selectedCube && selectedCube !== plane) {
            if (selectedCube.userData?.isParticleTrigger || selectedCube.userData?.isParticleEmitter) {
                particleManager.removeEmitter(selectedCube);
            } else {
                scene.remove(selectedCube);
            }
            objects.splice(objects.indexOf(selectedCube), 1);
            selectedCube = null;
            saveState();
            syncAnimFrameIfActive();
        }
    });

    if (typeof setupRotationLogic === 'function') setupRotationLogic();

    const movements = [
        ['m-up', 0, 1, 0], ['m-down', 0, -1, 0], ['m-left', -1, 0, 0], ['m-right', 1, 0, 0], ['m-fwd', 0, 0, -1], ['m-back', 0, 0, 1],
        ['mh-up', 0, 0.5, 0], ['mh-down', 0, -0.5, 0], ['mh-left', -0.5, 0, 0], ['mh-right', 0.5, 0, 0], ['mh-fwd', 0, 0, -0.5], ['mh-back', 0, 0, 0.5]
    ];
    movements.forEach(([id, x, y, z]) => setupMoveBtn(id, x, y, z));

    bindClick('btn-undo', () => {
        undo();
        syncAnimFrameIfActive();
    });
    bindClick('btn-redo', () => {
        redo();
        syncAnimFrameIfActive();
    });

    const fileImporter = document.getElementById('file-importer');
    if (fileImporter) {
        fileImporter.addEventListener('change', (e) => {
            handleFileImportModule(e, scene, objects, currentResolution, (importedObj) => {
                selectCube(importedObj);
                saveState();
                syncAnimFrameIfActive();
            });
        });
    }

    const customFileInput = document.getElementById('custom-file-input');
    if (customFileInput) {
        customFileInput.addEventListener('change', (e) => {
            handleCustomFileLoad(e, addCustomSlotUI);
        });
    }

    bindClick('exp-pixel-2d', () => exportPixelMap2D(objects));
    bindClick('exp-png', () => exportImage('image/png', 'png', renderer, scene, camera, currentResolution));
    bindClick('exp-obj', () => exportOBJ(scene, objects, selectedCube, clearSelectionEmissive));
    bindClick('exp-gltf', () => exportGLTF(scene, objects, selectedCube, clearSelectionEmissive));
}

function addCustomSlotUI(name, assetData) {
    const container = document.getElementById('custom-slots-container');
    const plusBtn = document.getElementById('btn-plus-slot');
    if (!container) return;

    const slot = document.createElement('button');
    slot.className = 'custom-slot-btn';
    slot.style.cssText = 'background: #234; border: 1px solid #48c; padding: 6px 10px; border-radius: 6px; font-size: 10px; max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
    slot.title = name;
    slot.innerText = '📁 ' + name;

    slot.addEventListener('click', () => {
        document.querySelectorAll('.custom-slot-btn').forEach(s => s.style.borderColor = '#48c');
        slot.style.borderColor = '#ff0';
        activeCustomAsset = assetData;
    });

    container.insertBefore(slot, plusBtn);
    slot.click();
}

function setupMoveBtn(id, x, y, z) {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener('click', () => {
            if (selectedCube && selectedCube !== plane) {
                selectedCube.position.add(new THREE.Vector3(x, y, z));
                saveState();
                syncAnimFrameIfActive();
            }
        });
    }
}

