// particulas.js - Módulo de objetos de partículas y triggers de flujo constante

class ParticleSystemManager {
    constructor(scene) {
        this.scene = scene;
        this.activeEmitters = [];
    }

    // Crea un Trigger Invisible que expulsa partículas constantemente con un ciclo de vida corto
    createInvisibleTrigger() {
        const group = new THREE.Group();
        group.userData = {
            isParticleTrigger: true,
            particleType: 'trigger',
            flowRate: 10,       // Cantidad de partículas por segundo
            particleLife: 1.5,  // Tiempo de vida en segundos
            speed: 2.0,
            color: 0x00ffff,
            size: 0.15,
            particles: []
        };

        // Caja delimitadora invisible para raycasting y selección en el editor
        const helperGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
        const helperMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, wireframe: true, transparent: true, opacity: 0.2 });
        const mesh = new THREE.Mesh(helperGeo, helperMat);
        mesh.userData = group.userData;
        group.add(mesh);

        group.position.set(0, 1, 0);
        this.scene.add(group);
        this.activeEmitters.push(group);
        return group;
    }

    // Crea una Partícula Personalizable con propiedades editables (forma, flujo, tiempo, velocidad, etc.)
    createCustomParticleEmitter() {
        const group = new THREE.Group();
        group.userData = {
            isParticleEmitter: true,
            particleType: 'custom',
            shape: 'sphere',      // 'sphere', 'cube', 'star'
            flowRate: 15,         // Flujo
            lifeTime: 2.0,        // Tiempo de vida
            speed: 3.0,           // Velocidade
            size: 0.2,            // Tamaño
            color: 0xff55ff,      // Color inicial
            particles: []
        };

        // Mesh principal visible para editar
        const coreGeo = new THREE.DodecahedronGeometry(0.4);
        const coreMat = new THREE.MeshStandardMaterial({ color: 0xff55ff, emissive: 0x331133, roughness: 0.3 });
        const mesh = new THREE.Mesh(coreGeo, coreMat);
        mesh.userData = group.userData;
        group.add(mesh);

        group.position.set(0, 1, 0);
        this.scene.add(group);
        this.activeEmitters.push(group);
        return group;
    }

    // Actualiza el flujo constante de partículas de todos los emisores activos (evitando lag mediante reciclaje)
    update(delta) {
        this.activeEmitters.forEach(emitter => {
            const data = emitter.userData;
            if (!data) return;

            // Inicializar acumulador de tiempo si no existe
            if (!data.timeAcc) data.timeAcc = 0;
            data.timeAcc += delta;

            const spawnInterval = 1 / data.flowRate;
            if (data.timeAcc >= spawnInterval) {
                data.timeAcc = 0;
                this.spawnSingleParticle(emitter);
            }

            // Actualizar partículas existentes (movimiento, opacidad y expiración)
            for (let i = data.particles.length - 1; i >= 0; i--) {
                const p = data.particles[i];
                p.lifeElapsed += delta;

                if (p.lifeElapsed >= p.maxLife) {
                    this.scene.remove(p.mesh);
                    if (p.mesh.geometry) p.mesh.geometry.dispose();
                    if (p.mesh.material) p.mesh.material.dispose();
                    data.particles.splice(i, 1);
                } else {
                    // Movimiento y desvanecimiento progresivo
                    p.mesh.position.addScaledVector(p.velocity, delta);
                    const lifeProgress = p.lifeElapsed / p.maxLife;
                    if (p.mesh.material) {
                        p.mesh.material.opacity = Math.max(0, 1 - lifeProgress);
                        p.mesh.material.transparent = true;
                    }
                }
            }
        });
    }

    spawnSingleParticle(emitter) {
        const data = emitter.userData;
        let geo;

        const shape = data.shape || 'sphere';
        const size = data.size || 0.15;

        if (shape === 'cube') {
            geo = new THREE.BoxGeometry(size, size, size);
        } else if (shape === 'star' || shape === 'triangle') {
            geo = new THREE.ConeGeometry(size * 0.8, size * 1.5, 4);
        } else {
            geo = new THREE.SphereGeometry(size, 6, 6);
        }

        const mat = new THREE.MeshBasicMaterial({
            color: data.color || 0x00ffff,
            transparent: true,
            opacity: 1.0
        });

        const pMesh = new THREE.Mesh(geo, mat);
        
        // Posición mundial del emisor
        pMesh.position.copy(emitter.position);
        
        // Dirección aleatoria de expulsión
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;
        const speed = data.speed || 2.0;
        
        const velocity = new THREE.Vector3(
            Math.cos(phi) * Math.cos(theta),
            Math.sin(phi) + 0.5, // Impulso ascendente leve
            Math.cos(phi) * Math.sin(theta)
        ).normalize().multiplyScalar(speed);

        this.scene.add(pMesh);
        data.particles.push({
            mesh: pMesh,
            velocity: velocity,
            lifeElapsed: 0,
            maxLife: data.lifeTime || 1.5
        });

        // Límite estricto de partículas por emisor para evitar lag extremo
        if (data.particles.length > 50) {
            const oldP = data.particles.shift();
            this.scene.remove(oldP.mesh);
            if (oldP.mesh.geometry) oldP.mesh.geometry.dispose();
            if (oldP.mesh.material) oldP.mesh.material.dispose();
        }
    }

    removeEmitter(emitter) {
        const index = this.activeEmitters.indexOf(emitter);
        if (index !== -1) {
            const data = emitter.userData;
            if (data && data.particles) {
                data.particles.forEach(p => {
                    this.scene.remove(p.mesh);
                    if (p.mesh.geometry) p.mesh.geometry.dispose();
                    if (p.mesh.material) p.mesh.material.dispose();
                });
            }
            this.scene.remove(emitter);
            this.activeEmitters.splice(index, 1);
        }
    }
}
