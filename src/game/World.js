import * as THREE from 'three';

// The World owns all scene geometry and simulation: an endlessly-scrolling
// street, houses with porch (target) and window (hazard) zones, the player
// vehicle, thrown deliveries, and moving hazards. Coordinates: the street runs
// along -Z (the player rides toward negative Z). X is lateral (lane) movement.

const LANE_HALF = 3.2; // how far left/right the player can steer
const SEGMENT = 10; // spacing between houses along Z
const STREET_W = 8;

// Ballistic constants shared by the throw solver. A fixed launch height and
// gravity give a constant flight time, so the solver only has to choose a
// horizontal velocity to land a delivery exactly on a target.
const GRAVITY = 22;
const THROW_VY = 7.5;
const THROW_Y0 = 1.4;
const LAND_Y = 0.24;
// Solve THROW_Y0 + THROW_VY t - ½g t² = LAND_Y for the positive root.
const FLIGHT_T =
  (THROW_VY + Math.sqrt(THROW_VY * THROW_VY + 2 * GRAVITY * (THROW_Y0 - LAND_Y))) / GRAVITY;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.deliveries = []; // active thrown projectiles
    this.houses = []; // { group, porchLocal, windowLocal, used }
    this.hazards = []; // { mesh, kind, radius, update(dt) }
    this.pickups = []; // restock crates the player rides through to refill ammo
    this.aimTarget = null; // the porch a Space-throw would hit right now
    this.lastTargetPorch = null; // world-space pos for HUD floating text
    this.slowFactor = 1; // Karen AoE slowdown multiplier

    this._lights();
    this._buildReticle();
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

  _buildReticle() {
    // A pulsing ring that hovers over the porch the next throw will hit, so the
    // keyboard player can see their aim without a mouse cursor.
    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.visible = false;
    this.scene.add(this.reticle);
  }

  build(vehicle) {
    this._reset();
    this.vehicle = vehicle;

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
    // How far a delivery can reach — scales with vehicle power + arm upgrade.
    this.throwRange = 5 + vehicle.power * 1.4 + (vehicle.rangeBonus || 0);
    this.distance = 0;
    this._nextHouseZ = -SEGMENT;
    this._nextHazardZ = -SEGMENT * 1.5;
    this._nextPickupZ = -SEGMENT * 2.2;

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

    return {
      group: g,
      side,
      porchLocal: porch.position.clone(),
      windowLocal: win.position.clone(),
      porchMesh: porch,
      used: false,
    };
  }

  porchWorld(h) {
    return h.group.position.clone().add(h.porchLocal);
  }

  windowWorld(h) {
    return h.group.position.clone().add(h.windowLocal);
  }

  // Auto-aimed throw (keyboard Space / tap): lob a delivery at the currently
  // targeted porch. Lands exactly if a porch is in range+window; otherwise it
  // falls short and misses, so timing and positioning still matter.
  throwAuto() {
    const start = new THREE.Vector3(this.player.position.x, THROW_Y0, this.player.position.z);
    let vx, vz;
    if (this.aimTarget) {
      const t = this.porchWorld(this.aimTarget);
      vx = (t.x - start.x) / FLIGHT_T;
      vz = (t.z - start.z) / FLIGHT_T;
    } else {
      // No valid target: lob forward at max range (will miss).
      vx = 0;
      vz = -this.throwRange / FLIGHT_T;
    }
    this._spawnProjectile(start, new THREE.Vector3(vx, THROW_VY, vz));
  }

  // Manual swipe throw (mobile): direction vector from the swipe.
  throwDelivery(dir, power) {
    const start = new THREE.Vector3(this.player.position.x, THROW_Y0, this.player.position.z);
    const speed = 9 + power * 2.5;
    const vel = new THREE.Vector3(dir.x * speed * 0.8, THROW_VY, dir.y * speed);
    this._spawnProjectile(start, vel);
  }

  _spawnProjectile(start, vel) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffae3f, emissive: 0x884400 })
    );
    mesh.position.copy(start);
    mesh.castShadow = true;
    this.root.add(mesh);
    this.deliveries.push({ mesh, vel: vel.clone(), life: 2.4 });
  }

  update(dt, { steer, boost }) {
    const events = [];

    // Karen slowdown (computed before movement so it applies this frame).
    this._updateSlow();
    const speed = this.playerSpeed * (boost ? 1.7 : 1) * this.slowFactor;

    // Forward auto-scroll + steering.
    this.player.position.z -= speed * dt;
    this.player.position.x += steer * 7 * dt;
    this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -LANE_HALF, LANE_HALF);
    this.player.rotation.z = THREE.MathUtils.lerp(this.player.rotation.z, -steer * 0.3, 0.2);
    this.distance = -this.player.position.z;

    // Stream in more houses/hazards ahead, recycle ones behind.
    while (this._nextHouseZ > this.player.position.z - 80) this._spawnHouseRow();
    this._cull();

    this._updateAim(dt);
    this._updateDeliveries(dt, events);
    this._updateHazards(dt, events);
    this._updatePickups(dt, events);

    return events;
  }

  // Pick the porch the next auto-throw would hit and park the reticle on it.
  _updateAim(dt) {
    const p = this.player.position;
    let best = null;
    let bestScore = Infinity;
    for (const h of this.houses) {
      if (h.used) continue;
      const porch = this.porchWorld(h);
      const dz = porch.z - p.z; // negative = ahead
      // Only target porches roughly alongside / just ahead of the player.
      if (dz > 2.5 || dz < -13) continue;
      const dist = Math.hypot(porch.x - p.x, porch.z - p.z);
      if (dist > this.throwRange) continue;
      // Prefer the nearest reachable porch.
      if (dist < bestScore) {
        bestScore = dist;
        best = h;
      }
    }
    this.aimTarget = best;

    if (best) {
      const porch = this.porchWorld(best);
      this.reticle.visible = true;
      this.reticle.position.set(porch.x, 0.06, porch.z);
      const s = 1 + Math.sin(this.distance * 2) * 0.08;
      this.reticle.scale.set(s, s, s);
      this.lastTargetPorch = porch.setY(0.3);
    } else {
      this.reticle.visible = false;
    }
  }

  _updateDeliveries(dt, events) {
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      const d = this.deliveries[i];
      d.vel.y -= GRAVITY * dt;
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
      const porch = this.porchWorld(h);
      if (porch.distanceTo(new THREE.Vector3(pos.x, porch.y, pos.z)) < 1.0) {
        h.used = true;
        this._markDelivered(h);
        return 'perfect';
      }
      const win = this.windowWorld(h);
      if (Math.abs(pos.x - win.x) < 1.0 && Math.abs(pos.z - win.z) < 1.2) {
        h.used = true;
        return 'window';
      }
    }
    return 'miss';
  }

  _markDelivered(h) {
    h.porchMesh.material.color.set(0x888888);
    h.porchMesh.material.emissive.set(0x222222);
  }

  _updateSlow() {
    let factor = 1;
    const p = this.player.position;
    for (const hz of this.hazards) {
      if (hz.kind !== 'karen') continue;
      if (hz.mesh.position.distanceTo(p) < hz.radius) factor = Math.min(factor, 0.45);
    }
    this.slowFactor = factor;
  }

  _updateHazards(dt, events) {
    // Spawn hazards periodically ahead of the player.
    if (this.player.position.z < this._nextHazardZ) {
      this._spawnHazard();
      this._nextHazardZ -= SEGMENT * (1.4 + Math.abs((this.distance * 0.0007) % 1.4));
    }
    const pp = this.player.position;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.update(dt);
      // Karen damages via slowdown only (handled in _updateSlow), not contact.
      if (hz.kind !== 'karen' && !hz.hit && hz.mesh.position.distanceTo(pp) < hz.radius + 0.7) {
        hz.hit = true;
        events.push({ type: 'hazard', label: hz.label });
      }
      if (hz.mesh.position.z > pp.z + 12) {
        this.root.remove(hz.mesh);
        if (hz.extra) for (const m of hz.extra) this.root.remove(m);
        this.hazards.splice(i, 1);
      }
    }
  }

  _spawnHazard() {
    const kinds = ['roomba', 'cybertruck', 'karen', 'ring', 'drone'];
    const kind = kinds[(this.hazards.length + Math.round(this.distance)) % kinds.length];
    const z = this.player.position.z - 40;

    if (kind === 'roomba') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16),
        new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x550000 })
      );
      mesh.position.set(((this.distance * 13) % 6) - 3, 0.2, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      let dir = 1;
      this.hazards.push({
        mesh,
        kind,
        radius: 0.45,
        label: 'ROOMBA!',
        update: (dt) => {
          mesh.position.x += dir * 2.2 * dt;
          if (Math.abs(mesh.position.x) > 3) dir *= -1;
          mesh.rotation.y += dt * 4;
        },
      });
    } else if (kind === 'cybertruck') {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.0, 3),
        new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 0.6, roughness: 0.3 })
      );
      const side = this.distance % 2 < 1 ? -1 : 1;
      mesh.position.set(side * 5, 0.5, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      let triggered = false;
      this.hazards.push({
        mesh,
        kind,
        radius: 1.4,
        label: 'CYBERTRUCK!',
        update: (dt) => {
          const dz = mesh.position.z - this.player.position.z;
          if (dz < 14 && dz > -2) triggered = true;
          if (triggered && Math.abs(mesh.position.x) > 0.5) {
            mesh.position.x -= side * 3.5 * dt;
          }
        },
      });
    } else if (kind === 'karen') {
      // Karen: stands on a lawn, projects an AoE slowdown bubble.
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.35, 0.7, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0xd14b4b, emissive: 0x3a0d0d })
      );
      body.position.y = 0.9;
      body.castShadow = true;
      g.add(body);
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(2.2, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0xff4d4d,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        })
      );
      bubble.position.y = 0.6;
      g.add(bubble);
      const side = this.distance % 2 < 1 ? -1 : 1;
      g.position.set(side * 3.2, 0, z);
      this.root.add(g);
      this.hazards.push({
        mesh: g,
        kind: 'karen',
        radius: 2.2,
        label: 'KAREN!',
        update: () => {},
      });
    } else if (kind === 'ring') {
      // Ring doorbell: a laser beam scans laterally across the street. Cross it
      // and the homeowner comes out to complain. Dodge by steering clear of the
      // beam's current position as you ride through.
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 2.2, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xff2d2d })
      );
      beam.position.set(0, 1.1, z);
      this.root.add(beam);
      // Fixed emitter pucks on the doorposts so the beam reads as a scan. They
      // live in root (not under the sweeping beam) and are cleaned up on cull.
      const pucks = [];
      for (const sx of [-1, 1]) {
        const puck = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x2244ff })
        );
        puck.position.set(sx * (LANE_HALF + 0.3), 0.9, z);
        this.root.add(puck);
        pucks.push(puck);
      }
      let t = 0;
      this.hazards.push({
        mesh: beam,
        kind: 'ring',
        radius: 0.7,
        label: 'RING CAM!',
        extra: pucks,
        update: (dt) => {
          t += dt;
          beam.position.x = Math.sin(t * 3) * LANE_HALF;
        },
      });
    } else {
      // Rival delivery drone: swoops in from ahead, descends, and drops a
      // competing package onto the road as a static obstacle in your path.
      const g = new THREE.Group();
      const drone = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.2, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x333a4d, emissive: 0x00aaff, emissiveIntensity: 0.4 })
      );
      drone.position.y = 0.3;
      g.add(drone);
      const pkg = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.45, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xc28f4a })
      );
      pkg.castShadow = true;
      g.add(pkg);
      const dropX = THREE.MathUtils.clamp(this.player.position.x, -LANE_HALF, LANE_HALF);
      g.position.set(dropX, 7, z);
      this.root.add(g);
      let dropped = false;
      this.hazards.push({
        mesh: g,
        kind: 'drone',
        radius: 0.55,
        label: 'DRONE DROP!',
        update: (dt) => {
          if (!dropped) {
            g.position.y = Math.max(0.3, g.position.y - 6 * dt); // swoop down
            if (g.position.y <= 0.32) {
              dropped = true; // package now rests on the road; drone flies off
            }
          } else {
            drone.position.y += 5 * dt; // drone ascends and departs
            drone.position.x += 3 * dt;
          }
        },
      });
    }
  }

  // Restock crates: glowing 🍔 boxes that sit in a lane on the road. Ride
  // through one to refill ammo to max (emits a 'reload' event for the HUD).
  _updatePickups(dt, events) {
    if (this.player.position.z < this._nextPickupZ) {
      this._spawnPickup();
      this._nextPickupZ -= SEGMENT * (2.0 + Math.abs((this.distance * 0.0009) % 1.5));
    }
    const pp = this.player.position;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.mesh.rotation.y += dt * 2;
      pk.mesh.position.y = 0.5 + Math.sin(this.distance * 1.5 + i) * 0.12; // bob
      if (!pk.taken && pk.mesh.position.distanceTo(pp) < 0.9) {
        pk.taken = true;
        events.push({ type: 'reload' });
      }
      if (pk.taken || pk.mesh.position.z > pp.z + 12) {
        this.root.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  _spawnPickup() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.6),
      new THREE.MeshStandardMaterial({
        color: 0xffae3f,
        emissive: 0xff7b00,
        emissiveIntensity: 0.6,
      })
    );
    box.castShadow = true;
    g.add(box);
    // A faint glow halo so the crate reads as a pickup, not a hazard.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.7, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.4, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.45;
    g.add(halo);
    // Place in a reachable lane, alternating sides so it isn't always centered.
    const lane = (((this.distance * 7) % (LANE_HALF * 2)) - LANE_HALF) * 0.85;
    g.position.set(lane, 0.5, this.player.position.z - 38);
    this.root.add(g);
    this.pickups.push({ mesh: g, taken: false });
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
    for (let i = this.root.children.length - 1; i >= 0; i--) {
      this.root.remove(this.root.children[i]);
    }
    this.deliveries = [];
    this.houses = [];
    this.hazards = [];
    this.pickups = [];
    this.aimTarget = null;
    this.lastTargetPorch = null;
    this.slowFactor = 1;
    if (this.reticle) this.reticle.visible = false;
  }
}
