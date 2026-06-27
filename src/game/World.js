import * as THREE from 'three';

// The World owns all scene geometry and simulation: an endlessly-scrolling
// street, houses with porch (target) and window (hazard) zones, the player
// vehicle, thrown deliveries, and moving hazards. Coordinates: the street runs
// along -Z (the player rides toward negative Z). X is lateral (lane) movement.

const LANE_HALF = 3.2; // how far left/right the player can steer
const SEGMENT = 10; // spacing between houses along Z
const STREET_W = 8;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.deliveries = []; // active thrown projectiles
    this.houses = []; // { group, porch:Vector3, windowBox, used }
    this.hazards = []; // { mesh, kind, update(dt) }
    this.lastTargetPorch = null;

    this._lights();
  }

  _lights() {
    const amb = new THREE.AmbientLight(0x8899ff, 0.6);
    this.scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff0dd, 1.1);
    sun.position.set(10, 20, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    this.scene.add(sun);
  }

  build(vehicle) {
    this._reset();

    // Ground / street.
    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(STREET_W, 400),
      new THREE.MeshStandardMaterial({ color: 0x2a2f3d })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.z = -150;
    street.receiveShadow = true;
    this.root.add(street);

    // Sidewalks + lawns on both sides.
    for (const side of [-1, 1]) {
      const lawn = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 400),
        new THREE.MeshStandardMaterial({ color: 0x1f7a3d })
      );
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.set(side * 9, -0.01, -150);
      lawn.receiveShadow = true;
      this.root.add(lawn);
    }

    // Player vehicle: a simple stylized rider so the scaffold renders cleanly.
    this.player = this._buildPlayer(vehicle.color);
    this.root.add(this.player);
    this.playerSpeed = 6 + vehicle.speed * 1.4;
    this.distance = 0;
    this._nextHouseZ = -SEGMENT;
    this._nextHazardZ = -SEGMENT * 1.5;

    // Seed the first stretch of houses.
    for (let i = 0; i < 8; i++) this._spawnHouseRow();
  }

  _buildPlayer(color) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.5, 1.6),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })
    );
    body.position.y = 0.6;
    body.castShadow = true;
    g.add(body);
    const rider = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.5, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4c79a })
    );
    rider.position.y = 1.25;
    rider.castShadow = true;
    g.add(rider);
    g.position.set(0, 0, 0);
    return g;
  }

  _spawnHouseRow() {
    for (const side of [-1, 1]) {
      const z = this._nextHouseZ;
      const house = this._buildHouse(side);
      house.group.position.set(side * 7.5, 0, z);
      this.root.add(house.group);
      this.houses.push(house);
    }
    this._nextHouseZ -= SEGMENT;
  }

  _buildHouse(side) {
    const g = new THREE.Group();
    const hue = 0.05 + Math.abs((this._nextHouseZ * 0.013) % 0.6);
    const wallColor = new THREE.Color().setHSL(hue, 0.35, 0.5);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4, 2.4, 4),
      new THREE.MeshStandardMaterial({ color: wallColor })
    );
    body.position.y = 1.2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.2, 1.6, 4),
      new THREE.MeshStandardMaterial({ color: 0x553322 })
    );
    roof.position.y = 3.2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    // Window (breakable hazard zone) facing the street.
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshStandardMaterial({
        color: 0x8fd8ff,
        emissive: 0x3a6680,
        emissiveIntensity: 0.5,
      })
    );
    win.position.set(-side * 2.01, 1.4, 0.9);
    win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(win);

    // Porch (delivery target) — a glowing pad in front of the house.
    const porch = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 24),
      new THREE.MeshStandardMaterial({
        color: 0x39ff14,
        emissive: 0x1f8009,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.85,
      })
    );
    porch.rotation.x = -Math.PI / 2;
    porch.position.set(-side * 1.6, 0.02, 1.6);
    g.add(porch);

    const porchWorld = new THREE.Vector3();
    return {
      group: g,
      side,
      porchLocal: porch.position.clone(),
      windowLocal: win.position.clone(),
      _porchWorld: porchWorld,
      used: false,
    };
  }

  throwDelivery(dir, power) {
    const start = this.player.position.clone();
    start.y = 1.4;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffae3f, emissive: 0x884400 })
    );
    mesh.position.copy(start);
    mesh.castShadow = true;
    this.root.add(mesh);

    // Map swipe vector (screen) to ground velocity. Up-swipe (dir.y<0) throws
    // forward (-Z); horizontal component throws sideways toward houses.
    const speed = 9 + power * 2.5;
    const vel = new THREE.Vector3(dir.x * speed * 0.8, 7, dir.y * speed);
    this.deliveries.push({ mesh, vel, life: 2.2 });
  }

  update(dt, { steer, boost }) {
    const events = [];
    const speed = this.playerSpeed * (boost ? 1.7 : 1);

    // Forward auto-scroll + steering.
    this.player.position.z -= speed * dt;
    this.player.position.x += steer * 7 * dt;
    this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -LANE_HALF, LANE_HALF);
    this.player.rotation.z = THREE.MathUtils.lerp(this.player.rotation.z, -steer * 0.3, 0.2);
    this.distance = -this.player.position.z;

    // Stream in more houses/hazards ahead, recycle ones behind.
    while (this._nextHouseZ > this.player.position.z - 80) this._spawnHouseRow();
    this._cull();

    // Track which porch is "current" for HUD aiming hints.
    this._updateTargetPorch();

    this._updateDeliveries(dt, events);
    this._updateHazards(dt, events);

    return events;
  }

  _updateTargetPorch() {
    let best = null;
    let bestZ = -Infinity;
    const pz = this.player.position.z;
    for (const h of this.houses) {
      if (h.used) continue;
      const wz = h.group.position.z + h.porchLocal.z;
      // The next porch just ahead of the player.
      if (wz < pz && wz > bestZ) {
        bestZ = wz;
        best = h;
      }
    }
    if (best) {
      this.lastTargetPorch = best.group.position
        .clone()
        .add(best.porchLocal)
        .setY(0.3);
    }
  }

  _updateDeliveries(dt, events) {
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      const d = this.deliveries[i];
      d.vel.y -= 22 * dt; // gravity
      d.mesh.position.addScaledVector(d.vel, dt);
      d.life -= dt;

      const landed = d.mesh.position.y <= 0.22;
      if (landed || d.life <= 0) {
        const result = landed ? this._resolveLanding(d.mesh.position) : 'miss';
        if (result === 'perfect' || result === 'window') {
          events.push({ type: 'delivery', result });
        }
        this.root.remove(d.mesh);
        d.mesh.geometry.dispose();
        d.mesh.material.dispose();
        this.deliveries.splice(i, 1);
      }
    }
  }

  _resolveLanding(pos) {
    for (const h of this.houses) {
      if (h.used) continue;
      const porch = h.group.position.clone().add(h.porchLocal);
      if (porch.distanceTo(new THREE.Vector3(pos.x, porch.y, pos.z)) < 1.0) {
        h.used = true;
        this._markDelivered(h);
        return 'perfect';
      }
      const win = h.group.position.clone().add(h.windowLocal);
      if (Math.abs(pos.x - win.x) < 1.0 && Math.abs(pos.z - win.z) < 1.2) {
        h.used = true;
        return 'window';
      }
    }
    return 'miss';
  }

  _markDelivered(h) {
    // Recolor the porch pad to show it's satisfied.
    h.group.children.forEach((c) => {
      if (c.geometry?.type === 'CircleGeometry') {
        c.material.color.set(0x888888);
        c.material.emissive.set(0x222222);
      }
    });
  }

  _updateHazards(dt, events) {
    // Spawn hazards periodically ahead of the player.
    if (this.player.position.z < this._nextHazardZ) {
      this._spawnHazard();
      this._nextHazardZ -= SEGMENT * (1.5 + Math.abs((this.distance * 0.0007) % 1.5));
    }
    const pp = this.player.position;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.update(dt);
      // Collision with player.
      if (!hz.hit && hz.mesh.position.distanceTo(pp) < hz.radius + 0.7) {
        hz.hit = true;
        events.push({ type: 'hazard', label: hz.label });
      }
      if (hz.mesh.position.z > pp.z + 12) {
        this.root.remove(hz.mesh);
        this.hazards.splice(i, 1);
      }
    }
  }

  _spawnHazard() {
    const kinds = ['roomba', 'cybertruck'];
    const kind = kinds[(this.hazards.length + Math.round(this.distance)) % kinds.length];
    const z = this.player.position.z - 40;

    if (kind === 'roomba') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16),
        new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x550000 })
      );
      mesh.position.set((((this.distance * 13) % 6) - 3), 0.2, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      let dir = 1;
      const hz = {
        mesh,
        kind,
        radius: 0.45,
        label: 'ROOMBA!',
        update: (dt) => {
          mesh.position.x += dir * 2.2 * dt;
          if (Math.abs(mesh.position.x) > 3) dir *= -1;
          mesh.rotation.y += dt * 4;
        },
      };
      this.hazards.push(hz);
    } else {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.0, 3),
        new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 0.6, roughness: 0.3 })
      );
      const side = this.distance % 2 < 1 ? -1 : 1;
      mesh.position.set(side * 5, 0.5, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      let triggered = false;
      const hz = {
        mesh,
        kind,
        radius: 1.4,
        label: 'CYBERTRUCK!',
        update: (dt) => {
          // Silently backs out into the street as the player approaches.
          const dz = mesh.position.z - this.player.position.z;
          if (dz < 14 && dz > -2) triggered = true;
          if (triggered && Math.abs(mesh.position.x) > 0.5) {
            mesh.position.x -= side * 3.5 * dt;
          }
        },
      };
      this.hazards.push(hz);
    }
  }

  _cull() {
    const pz = this.player.position.z;
    this.houses = this.houses.filter((h) => {
      if (h.group.position.z > pz + 16) {
        this.root.remove(h.group);
        return false;
      }
      return true;
    });
  }

  _reset() {
    // Remove dynamic children but keep lights (lights live on scene, not root).
    for (let i = this.root.children.length - 1; i >= 0; i--) {
      this.root.remove(this.root.children[i]);
    }
    this.deliveries = [];
    this.houses = [];
    this.hazards = [];
    this.lastTargetPorch = null;
  }
}
