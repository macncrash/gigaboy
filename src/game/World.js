import * as THREE from 'three';
import { POWERUPS, POWERUP_IDS } from '../data/powerups.js';
import { Spawner, disposeObject3D } from '../engine/Spawner.js';

// The World owns all scene geometry and simulation: an endlessly-scrolling
// street, houses with porch (target) and window (hazard) zones, the player
// vehicle, thrown deliveries, and moving hazards. Coordinates: the street runs
// along -Z (the player rides toward negative Z). X is lateral (lane) movement.

const LANE_HALF = 3.2; // how far left/right the player can steer
const SEGMENT = 10; // spacing between houses along Z
const STREET_W = 8;

// Every hazard kind. Levels pick a subset via shift.hazards; the default is all.
const HAZARD_KINDS_ALL = [
  'roomba',
  'servebot',
  'pothole',
  'bump',
  'prius',
  'sedan',
  'amazon',
  'minivan',
  'cybertruck',
  'drone',
  'karen',
  'ring',
];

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

// Deterministic pseudo-random in [0,1) from a seed — keeps house variation
// stable per run (and reproducible for fair leaderboards later).
function hashRand(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// Canvas asphalt texture with a dashed yellow center line and solid white edge
// lines, tiled along the road's length so markings stay world-fixed.
function roadTexture(roadLen) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#23262f';
  ctx.fillRect(0, 0, 64, 128);
  // subtle asphalt speckle
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 37) % 64, (i * 53) % 128, 2, 2);
  }
  // solid white edge lines
  ctx.fillStyle = '#d6d9e0';
  ctx.fillRect(5, 0, 3, 128);
  ctx.fillRect(56, 0, 3, 128);
  // dashed yellow center line
  ctx.fillStyle = '#f4c542';
  ctx.fillRect(30, 14, 4, 44);
  ctx.fillRect(30, 78, 4, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, roadLen / 8); // one tile per 8 world units
  tex.anisotropy = 4;
  return tex;
}

// A small helper for the two ground textures below.
function makeGroundTexture(roadLen, tile, paint) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  paint(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(roadLen / tile / 6, roadLen / tile);
  tex.anisotropy = 4;
  return tex;
}

// Mottled grass so lawns aren't a flat green slab.
function grassTexture(roadLen) {
  return makeGroundTexture(roadLen, 6, (ctx) => {
    ctx.fillStyle = '#2f9d4e';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 220; i++) {
      const g = (i * 2654435761) >>> 0;
      ctx.fillStyle = (g & 1 ? 'rgba(60,180,90,0.5)' : 'rgba(30,120,55,0.5)');
      ctx.fillRect(g % 64, (g >> 6) % 64, 1, 2);
    }
  });
}

// Concrete sidewalk with expansion-joint seams across it.
function sidewalkTexture(roadLen) {
  return makeGroundTexture(roadLen, 2, (ctx) => {
    ctx.fillStyle = '#b7bcc4';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 37) % 64, (i * 53) % 64, 2, 2);
    ctx.fillStyle = '#8f959d';
    ctx.fillRect(0, 0, 64, 2); // seam line each tile
  });
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.deliveries = []; // active thrown projectiles
    this.houses = []; // { group, porchLocal, windowLocal, used }
    this.trains = []; // active railroad crossings
    // Hazards + restock crates + power-up pickups all stream via engine Spawners
    // (created in build()). Collision stays game-specific (see _collide* below).
    this._hazardSpawner = null;
    this._pickupSpawner = null;
    this._boostSpawner = null;
    this.lastTargetPorch = null; // predicted-landing world pos for HUD text
    this.slowFactor = 1; // Karen AoE slowdown multiplier

    this._lights();
    this._buildReticle();
  }

  _lights() {
    // Hemisphere fill (warm sky / cool ground bounce) gives instant depth and
    // a dusk mood without per-face shading work.
    const hemi = new THREE.HemisphereLight(0xffb27a, 0x2a1d4a, 0.85);
    this.scene.add(hemi);
    // Low warm key light for long sunset shadows.
    const sun = new THREE.DirectionalLight(0xffd9a0, 1.25);
    sun.position.set(14, 16, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34;
    sun.shadow.camera.bottom = -34;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    // A faint cool rim from the opposite side so shadowed faces aren't black.
    const rim = new THREE.DirectionalLight(0x6a7cff, 0.35);
    rim.position.set(-12, 8, -6);
    this.scene.add(rim);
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

  build(vehicle, speedScale = 1, deliverSide = null, hazardKinds = null, invertSteer = false, trains = false) {
    this._reset();
    this.vehicle = vehicle;
    this.deliverSide = deliverSide; // null = both sides; ±1 = one-sided level
    this.hazardKinds = hazardKinds && hazardKinds.length ? hazardKinds : HAZARD_KINDS_ALL;
    this.invertSteer = !!invertSteer; // mirrored-controls levels
    this.trainsEnabled = !!trains; // railroad-crossing set-pieces

    // Road: a long textured strip with painted lane markings. The texture is
    // world-fixed so riding forward gives free motion parallax. 800 units is
    // plenty for any single shift; lawns/curbs mirror it.
    const ROAD_LEN = 800;
    const ROAD_MID = -ROAD_LEN / 2 + 20;
    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(STREET_W, ROAD_LEN),
      new THREE.MeshStandardMaterial({ map: roadTexture(ROAD_LEN), roughness: 0.95 })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.z = ROAD_MID;
    street.receiveShadow = true;
    this.root.add(street);

    for (const side of [-1, 1]) {
      const lawn = new THREE.Mesh(
        new THREE.PlaneGeometry(11, ROAD_LEN),
        new THREE.MeshStandardMaterial({ map: grassTexture(ROAD_LEN), roughness: 1 })
      );
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.set(side * 9.5, -0.02, ROAD_MID);
      lawn.receiveShadow = true;
      this.root.add(lawn);
      // Concrete curb between road and lawn.
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.18, ROAD_LEN),
        new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.9 })
      );
      curb.position.set(side * (STREET_W / 2 + 0.2), 0.08, ROAD_MID);
      curb.receiveShadow = true;
      this.root.add(curb);
      // Sidewalk strip between the curb and the lawn.
      const walk = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, ROAD_LEN),
        new THREE.MeshStandardMaterial({ map: sidewalkTexture(ROAD_LEN), roughness: 0.95 })
      );
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(side * 5.3, 0.0, ROAD_MID);
      walk.receiveShadow = true;
      this.root.add(walk);
    }

    // Player vehicle.
    this.player = this._buildPlayer(vehicle.color);
    this.root.add(this.player);
    // Base ride speed, scaled by the level's difficulty (Level 1 = 0.5).
    this.playerSpeed = (3.2 + vehicle.speed * 0.75) * speedScale;
    // Fixed throw geometry. The burger always arcs out toward the delivery
    // side with a constant lateral reach + slight forward lead, so aiming is
    // about lane position and timing (Paperboy-style), not auto-snapping.
    // Reach is matched to where porches sit (a touch more for stronger arms);
    // it is NOT inflated by the arm upgrade — that made aiming harder.
    this.throwReach = 3.3 + vehicle.power * 0.15;
    this.throwLead = 1.6; // how far ahead of the rider it lands
    // How forgiving a landing is. The arm upgrade widens this (easier to hit).
    this.catchRadius = 1.3 + (vehicle.catchBonus || 0);
    this.distance = 0;
    this.hopVel = 0; // vertical bounce when hitting a bump/pothole
    this._houseIndex = 0;
    this._nextHouseZ = -SEGMENT;
    this._nextTrainZ = -SEGMENT * 5.0; // first railroad crossing
    this._boostIndex = 0;

    // Hazard / crate / power-up streams, all on the generic engine Spawner.
    this._hazardSpawner = new Spawner({
      root: this.root,
      firstZ: -SEGMENT * 0.8, // first hazard appears early in the run
      // Denser, constant threat: a hazard roughly every ~1 house row.
      cadence: () => SEGMENT * (0.85 + Math.abs((this.distance * 0.0007) % 0.7)),
      spawn: () => this._spawnHazardItem(),
    });
    this._pickupSpawner = new Spawner({
      root: this.root,
      firstZ: -SEGMENT * 1.4, // first crate after you've spent some ammo
      // Scarcer crates so ammo is a real constraint: ~every 2.5-3.3 house rows.
      cadence: () => SEGMENT * (2.5 + Math.abs((this.distance * 0.0009) % 0.8)),
      spawn: () => this._spawnPickupItem(),
    });
    this._boostSpawner = new Spawner({
      root: this.root,
      firstZ: -SEGMENT * 3.0, // first power-up a bit into the run
      cadence: () => SEGMENT * (3.5 + Math.abs((this.distance * 0.001) % 1.5)),
      spawn: () => this._spawnBoostItem(),
    });

    // Seed the first stretch of houses.
    for (let i = 0; i < 8; i++) this._spawnHouseRow();
  }

  _buildPlayer(color) {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      metalness: 0.3,
      roughness: 0.5,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.8 });

    // Two wheels. Torus is born in the XY plane (axle along Z); bake a Y-spin
    // into the geometry so the axle runs along X and the wheel rolls forward
    // along Z. mesh.rotation.x then spins it about that axle.
    const wheelGeo = new THREE.TorusGeometry(0.34, 0.1, 10, 18).rotateY(Math.PI / 2);
    this.wheels = [];
    // Rear wheel (+Z) is fixed; front wheel (-Z) lives on the steering pivot.
    const rear = new THREE.Mesh(wheelGeo, tireMat);
    rear.position.set(0, 0.34, 0.62);
    rear.castShadow = true;
    g.add(rear);
    this.wheels.push(rear);

    // Deck / frame.
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 1.3), frameMat);
    deck.position.y = 0.5;
    deck.castShadow = true;
    g.add(deck);

    // Steering assembly: front wheel + handlebars on a pivot that turns with
    // the rider's steering (the front of the bike faces -Z).
    const steer = new THREE.Group();
    steer.position.set(0, 0, -0.6);
    g.add(steer);
    this.steerPivot = steer;

    const front = new THREE.Mesh(wheelGeo, tireMat);
    front.position.set(0, 0.34, 0);
    front.castShadow = true;
    steer.add(front);
    this.wheels.push(front);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), frameMat);
    stem.position.set(0, 0.85, 0);
    steer.add(stem);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.6, 8), tireMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.15, 0);
    steer.add(bar);

    // Rider: torso + helmet, leaning forward into the ride (toward -Z).
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.5, 4, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.7 })
    );
    torso.position.set(0, 1.05, 0.1);
    torso.rotation.x = -0.45;
    torso.castShadow = true;
    g.add(torso);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 14, 12),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2 })
    );
    helmet.position.set(0, 1.45, -0.15);
    helmet.castShadow = true;
    g.add(helmet);
    // Thermal delivery bag on the back (+Z).
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.4, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xd23f3f, roughness: 0.6 })
    );
    bag.position.set(0, 1.0, 0.45);
    bag.castShadow = true;
    g.add(bag);

    // Shield bubble (shown only while the Shield power-up is active).
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x6ad1ff,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    this.shieldBubble.position.y = 0.9;
    this.shieldBubble.visible = false;
    g.add(this.shieldBubble);

    g.position.set(0, 0, 0);
    return g;
  }

  _spawnHouseRow() {
    for (const side of [-1, 1]) {
      const z = this._nextHouseZ;
      const seed = (this._houseIndex = (this._houseIndex || 0) + 1);
      const r = (k) => hashRand(seed * 7.13 + k * 3.7 + (side > 0 ? 50 : 0));
      const house = this._buildHouse(side, r);
      // Vary setback, lateral jitter, and orientation so the street isn't a
      // perfect grid. Setback is bounded so porches stay reachable.
      const setback = 7.0 + r(1) * 0.9;
      const zJitter = (r(2) - 0.5) * 2.6;
      house.group.position.set(side * setback, 0, z + zJitter);
      house.group.rotation.y = (r(3) - 0.5) * 0.32;
      house.group.updateMatrixWorld(true); // so localToWorld targets are correct
      this.root.add(house.group);
      this.houses.push(house);

      // A streetlight on the sidewalk, alternating sides down the street, so the
      // road is lit at dusk without spawning real (expensive) lights. NOTE:
      // _houseIndex is odd for side -1 (processed first) and even for side +1,
      // so the reachable remainders are 3 (left) and 2 (right).
      if (this._houseIndex % 4 === (side > 0 ? 2 : 3)) {
        const light = this._buildStreetlight();
        light.position.set(side * 5.6, 0, z);
        light.rotation.y = side > 0 ? 0 : Math.PI; // arm reaches over the road
        this.root.add(light);
        house.light = light; // culled with its row
      }
    }
    this._nextHouseZ -= SEGMENT;
  }

  _buildHouse(side, r) {
    const g = new THREE.Group();
    // A spread of warm, saturated suburban pastels keyed off the house seed.
    const hue = r(11);
    const wallColor = new THREE.Color().setHSL(hue, 0.45, 0.55 + r(12) * 0.18);
    const roofColor = new THREE.Color().setHSL((hue + 0.5) % 1, 0.4, 0.3);

    // Varied footprint and height.
    const bw = 3.6 + r(4) * 1.0;
    const bd = 3.6 + r(5) * 0.8;
    const bh = 2.1 + r(6) * 0.8;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 })
    );
    body.position.y = bh / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roofH = 1.2 + r(7) * 0.9;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(bw * 0.82, roofH, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9, flatShading: true })
    );
    roof.position.y = bh + roofH / 2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    // Brick chimney.
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.8, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x7a4636, roughness: 1 })
    );
    chimney.position.set(side * bw * 0.22, bh + roofH * 0.55, bd * 0.2);
    chimney.castShadow = true;
    g.add(chimney);

    const wallX = bw / 2; // street-facing wall offset

    // Concrete driveway running from the house out toward the road.
    const drive = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xb0b4bc, roughness: 0.95 })
    );
    drive.rotation.x = -Math.PI / 2;
    drive.position.set(-side * (wallX + 1.6), 0.005, 0.6 + r(8) * 0.6);
    drive.receiveShadow = true;
    g.add(drive);

    // Front door on the street-facing wall.
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, Math.min(1.3, bh * 0.6), 0.8),
      new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 })
    );
    door.position.set(-side * (wallX + 0.02), 0.6, -0.4 + r(8) * 0.8);
    g.add(door);

    // A tree on the front lawn, jittered (mix of pine + deciduous).
    const tree = this._buildTree(r(18) < 0.4, r(19) * 997);
    tree.position.set(-side * (1.2 + r(9) * 1.0), 0, -3.2 + r(10) * 1.4);
    tree.scale.setScalar(0.85 + r(13) * 0.4);
    g.add(tree);
    // A hedge/bush tucked against the wall.
    const bush = this._buildBush();
    bush.position.set(-side * (wallX - 0.2), 0, -1.3 + r(20) * 2.0);
    bush.scale.setScalar(0.8 + r(21) * 0.5);
    g.add(bush);

    // Window (breakable hazard zone) facing the street.
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshStandardMaterial({
        color: 0x8fd8ff,
        emissive: 0x3a6680,
        emissiveIntensity: 0.5,
      })
    );
    win.position.set(-side * (wallX + 0.01), bh * 0.58, 0.9);
    win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(win);

    // One-sided levels (Paperboy-style): only houses on the active side are
    // deliverable. The other side still renders for a full street, but has no
    // glowing porch pad and is skipped by aiming and landing resolution.
    const deliverable = this.deliverSide == null || side === this.deliverSide;

    let porch = null;
    let mailboxLocal = null;
    if (deliverable) {
      // The mat (main target) — a glowing pad in front of the door.
      porch = new THREE.Mesh(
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
      // Varied drop spot: differing setback and along-street offset per house.
      porch.position.set(-side * (1.4 + r(14) * 0.5), 0.02, 1.0 + r(15) * 1.3);
      g.add(porch);

      // The mailbox (bonus target) — out by the curb, a tighter throw.
      const mb = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3326 })
      );
      post.position.y = 0.35;
      mb.add(post);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.28, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x2b6fb0, emissive: 0x123a5c, emissiveIntensity: 0.4 })
      );
      box.position.y = 0.74;
      box.castShadow = true;
      mb.add(box);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.18, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xff3b3b })
      );
      flag.position.set(-side * 0.26, 0.82, 0);
      mb.add(flag);
      mb.position.set(-side * (2.9 + r(16) * 0.5), 0, 0.4 + r(17) * 0.9);
      g.add(mb);
      mailboxLocal = mb.position.clone();
    }

    return {
      group: g,
      side,
      deliverable,
      porchLocal: porch ? porch.position.clone() : null,
      mailboxLocal,
      windowLocal: win.position.clone(),
      porchMesh: porch,
      used: false,
    };
  }

  _buildTree(pine = false, seed = 0) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 1.0, 7),
      new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.9 })
    );
    trunk.position.y = 0.5;
    trunk.castShadow = true;
    t.add(trunk);
    if (pine) {
      // Conifer: stacked cones (flat-shaded for crisp facets).
      const needleMat = new THREE.MeshStandardMaterial({ color: 0x1f6d3a, roughness: 1, flatShading: true });
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.7 - i * 0.16, 0.8, 7), needleMat);
        c.position.y = 1.1 + i * 0.55;
        c.castShadow = true;
        t.add(c);
      }
    } else {
      // Deciduous: two stacked foliage blobs. Slight hue variation per seed.
      const leaf = new THREE.Color().setHSL(0.32 + hashRand(seed) * 0.05, 0.5, 0.32);
      const leafMat = new THREE.MeshStandardMaterial({ color: leaf, roughness: 1, flatShading: true });
      const f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), leafMat);
      f1.position.y = 1.25;
      f1.castShadow = true;
      t.add(f1);
      const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), leafMat);
      f2.position.set(0.25, 1.7, 0.1);
      f2.castShadow = true;
      t.add(f2);
    }
    return t;
  }

  // A low rounded hedge/bush.
  _buildBush() {
    const b = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x2a7a3e, roughness: 1, flatShading: true })
    );
    b.scale.set(1, 0.6, 1);
    b.position.y = 0.24;
    b.castShadow = true;
    return b;
  }

  // A curbside streetlight: pole + arm + a glowing (fake-emissive) lamp head.
  _buildStreetlight() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.7, metalness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.0, 8), mat);
    pole.position.y = 2.0;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.09), mat);
    arm.position.set(-0.5, 3.9, 0);
    g.add(arm);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.16, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffdf8a, emissiveIntensity: 1.3 })
    );
    lamp.position.set(-0.95, 3.82, 0);
    g.add(lamp);
    // Warm pool of light on the ground beneath the lamp.
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.3, 20),
      new THREE.MeshBasicMaterial({ color: 0xffdf8a, transparent: true, opacity: 0.14, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-0.95, 0.03, 0);
    g.add(pool);
    return g;
  }

  // Angular stainless wedge with four wheels and a light bar.
  _buildCybertruck() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: 0xc2c7d0,
      metalness: 0.75,
      roughness: 0.35,
      flatShading: true,
    });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 3.0), steel);
    lower.position.y = 0.55;
    lower.castShadow = true;
    g.add(lower);
    // Sloped cab: a 3-sided prism gives the iconic wedge silhouette.
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.66, 3), steel);
    cab.rotation.set(0, Math.PI / 2, Math.PI / 2);
    cab.scale.set(1, 1, 0.62);
    cab.position.set(0, 1.05, -0.1);
    cab.castShadow = true;
    g.add(cab);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12).rotateZ(Math.PI / 2);
    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-1.0, 1.0]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.position.set(wx, 0.32, wz);
        g.add(w);
      }
    }
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.1, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8 })
    );
    bar.position.set(0, 0.7, 1.5);
    g.add(bar);
    return g;
  }

  // A cartoon "manager" figure: dress, head, bob haircut, raised phone arm.
  _buildKaren() {
    const g = new THREE.Group();
    const dress = new THREE.Mesh(
      new THREE.ConeGeometry(0.5, 1.1, 12),
      new THREE.MeshStandardMaterial({ color: 0xd14b4b, roughness: 0.7 })
    );
    dress.position.y = 0.55;
    dress.castShadow = true;
    g.add(dress);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2c9a0 })
    );
    head.position.y = 1.32;
    head.castShadow = true;
    g.add(head);
    // Signature angular blonde bob.
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: 0xe8d089, flatShading: true })
    );
    hair.position.y = 1.42;
    g.add(hair);
    // Raised arm holding a phone (demanding the manager).
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.07, 0.4, 4, 6),
      new THREE.MeshStandardMaterial({ color: 0xf2c9a0 })
    );
    arm.position.set(0.34, 1.15, 0.1);
    arm.rotation.z = -0.9;
    g.add(arm);
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.18, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x224488, emissiveIntensity: 0.6 })
    );
    phone.position.set(0.5, 1.4, 0.12);
    g.add(phone);
    return g;
  }

  // Generic car (faces +Z): lower body + cabin with a glass band + 4 wheels.
  _buildCar({ color, w = 1.5, l = 3, bodyH = 0.6, roofColor, roofL = 1.8, roofH = 0.6 }) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, l), bodyMat);
    body.position.y = 0.34 + bodyH / 2;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, roofH, roofL),
      new THREE.MeshStandardMaterial({ color: roofColor ?? color, metalness: 0.3, roughness: 0.5 })
    );
    roof.position.set(0, 0.34 + bodyH + roofH / 2, -0.1);
    roof.castShadow = true;
    g.add(roof);
    // Dark glass band just under the roofline.
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, roofH * 0.7, roofL * 1.02),
      new THREE.MeshStandardMaterial({ color: 0x10141c, metalness: 0.6, roughness: 0.2 })
    );
    glass.position.set(0, 0.34 + bodyH + roofH * 0.35, -0.1);
    g.add(glass);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
    const wGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12).rotateZ(Math.PI / 2);
    for (const wx of [-(w / 2 - 0.05), w / 2 - 0.05]) {
      for (const wz of [-(l / 2 - 0.6), l / 2 - 0.6]) {
        const wh = new THREE.Mesh(wGeo, wheelMat);
        wh.position.set(wx, 0.3, wz);
        g.add(wh);
      }
    }
    // Headlights up front (+Z).
    for (const hx of [-w / 3, w / 3]) {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.12, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xfff4cc, emissive: 0xfff4cc, emissiveIntensity: 0.7 })
      );
      hl.position.set(hx, 0.45, l / 2 + 0.02);
      g.add(hl);
    }
    return g;
  }

  // Amazon box truck (faces +Z): blue cab + big brown cargo box + roof flasher.
  _buildAmazonTruck() {
    const g = new THREE.Group();
    // Amazon-blue van (like the real Rivian delivery vans).
    const blue = new THREE.MeshStandardMaterial({ color: 0x2f72bf, metalness: 0.3, roughness: 0.5 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 1.0), blue);
    cab.position.set(0, 0.95, 1.1);
    cab.castShadow = true;
    g.add(cab);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.7, 2.2), blue);
    cargo.position.set(0, 1.25, -0.5);
    cargo.castShadow = true;
    g.add(cargo);
    // White panel with the signature curved "smile" arrow.
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.9, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.7 })
    );
    panel.position.set(0, 1.25, -0.5);
    panel.scale.z = 0.99;
    g.add(panel);
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.05, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xff9900, emissive: 0xff9900, emissiveIntensity: 0.4 })
    );
    // Lay the half-ring flat against the +X side panel, opening upward (a smile).
    smile.rotation.set(0, Math.PI / 2, Math.PI);
    smile.position.set(0.89, 1.05, -0.5);
    g.add(smile);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
    const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12).rotateZ(Math.PI / 2);
    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-1.1, 0.9]) {
        const wh = new THREE.Mesh(wGeo, wheelMat);
        wh.position.set(wx, 0.36, wz);
        g.add(wh);
      }
    }
    // Hazard flasher on the roof (animated by the spawner).
    const flasher = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.14, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xffaa22, emissiveIntensity: 0.4 })
    );
    flasher.position.set(0, 2.18, -0.5);
    g.add(flasher);
    g.userData.flasher = flasher;
    return g;
  }

  // Rival sidewalk delivery bot (Serve/Starship-style): cream box on six little
  // wheels, camera-eye "face", a cargo lid, and an orange safety flag.
  _buildServeBot() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeae6dd, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 1.0), bodyMat);
    body.position.y = 0.42;
    body.castShadow = true;
    g.add(body);
    // Cargo lid.
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x44494f, roughness: 0.7 })
    );
    lid.position.y = 0.7;
    g.add(lid);
    // Camera-eye face panel on the front (+Z) with two glowing eyes.
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.26, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x10141c })
    );
    face.position.set(0, 0.5, 0.51);
    g.add(face);
    for (const ex of [-0.13, 0.13]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x6ad1ff, emissive: 0x6ad1ff, emissiveIntensity: 0.8 })
      );
      eye.position.set(ex, 0.5, 0.53);
      g.add(eye);
    }
    // Six little wheels.
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181d });
    const wGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10).rotateZ(Math.PI / 2);
    for (const wx of [-0.36, 0.36]) {
      for (const wz of [-0.34, 0, 0.34]) {
        const wh = new THREE.Mesh(wGeo, wheelMat);
        wh.position.set(wx, 0.13, wz);
        g.add(wh);
      }
    }
    // Orange safety flag on a thin pole.
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    pole.position.set(-0.28, 0.95, -0.3);
    g.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xff7a18, emissive: 0xff7a18, emissiveIntensity: 0.3 })
    );
    flag.position.set(-0.17, 1.3, -0.3);
    g.add(flag);
    g.userData.flag = flag;
    return g;
  }

  // World positions honor the house's rotation/jitter via localToWorld.
  porchWorld(h) {
    return h.group.localToWorld(h.porchLocal.clone());
  }

  windowWorld(h) {
    return h.group.localToWorld(h.windowLocal.clone());
  }

  mailboxWorld(h) {
    return h.group.localToWorld(h.mailboxLocal.clone());
  }

  // The side a throw flies toward: the level's delivery side, or (on two-sided
  // levels) whichever way the rider is currently steering.
  _throwSide(steerSign = 0) {
    if (this.deliverSide) return this.deliverSide;
    return steerSign < 0 ? -1 : 1;
  }

  // Directional throw (keyboard Space / tap). Fixed trajectory out toward the
  // delivery side — it lands wherever the rider's lane + timing put it, NOT on
  // a snapped target. The landing marker shows exactly where it will go.
  throwAuto(steerSign = 0) {
    // Game passes the raw input sign; mirror it on inverted-controls levels.
    // (predictedLanding already receives the flipped steer from update().)
    if (this.invertSteer) steerSign = -steerSign;
    const start = new THREE.Vector3(this.player.position.x, THROW_Y0, this.player.position.z);
    const side = this._throwSide(steerSign);
    const vx = (side * this.throwReach) / FLIGHT_T;
    const vz = -this.throwLead / FLIGHT_T;
    this._spawnProjectile(start, new THREE.Vector3(vx, THROW_VY, vz));
  }

  // Where a throw launched right now would land (used for the aim marker).
  predictedLanding(steerSign = 0) {
    const side = this._throwSide(steerSign);
    return new THREE.Vector3(
      this.player.position.x + side * this.throwReach,
      0.06,
      this.player.position.z - this.throwLead
    );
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

  update(dt, { steer, boost, brake, shield, magnet }) {
    const events = [];
    // Mirrored-controls levels: flip steering for everything downstream
    // (movement, handlebars, throw side, aim marker).
    if (this.invertSteer) steer = -steer;
    // Power-up visuals/state driven from Game each frame.
    this._magnet = !!magnet;
    if (this.shieldBubble) {
      this.shieldBubble.visible = !!shield;
      this.shieldBubble.rotation.y += dt * 1.5;
    }

    // Karen slowdown (computed before movement so it applies this frame).
    this._updateSlow();
    // Swerving costs forward progress (you have to crank the bars to turn), and
    // braking nearly stops you. Boost is a strong burst.
    const steerSlow = 1 - 0.45 * Math.abs(steer);
    const brakeMult = brake ? 0.12 : 1;
    const speed =
      this.playerSpeed * (boost ? 1.85 : 1) * this.slowFactor * steerSlow * brakeMult;

    // Forward auto-scroll + steering.
    this.player.position.z -= speed * dt;
    this.player.position.x += steer * 7 * dt;
    this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -LANE_HALF, LANE_HALF);
    this.player.rotation.z = THREE.MathUtils.lerp(this.player.rotation.z, -steer * 0.32, 0.2);
    // Turn the handlebars + front wheel into the steer.
    if (this.steerPivot)
      this.steerPivot.rotation.y = THREE.MathUtils.lerp(this.steerPivot.rotation.y, -steer * 0.5, 0.25);
    for (const w of this.wheels) w.rotation.x += speed * dt * 1.6; // roll forward
    // Vertical hop physics (bumps/potholes launch the bike a little).
    if (this.hopVel !== 0 || this.player.position.y > 0) {
      this.player.position.y += this.hopVel * dt;
      this.hopVel -= 26 * dt;
      if (this.player.position.y <= 0) {
        this.player.position.y = 0;
        this.hopVel = 0;
      }
    }
    this.distance = -this.player.position.z;

    // Stream in more houses/hazards ahead, recycle ones behind.
    while (this._nextHouseZ > this.player.position.z - 80) this._spawnHouseRow();
    // A deliverable house that slips behind you undelivered is a missed order.
    for (const h of this.houses) {
      if (h.deliverable && !h.used && !h.missed && h.group.position.z > this.player.position.z + 5) {
        h.missed = true;
        events.push({ type: 'missed' });
      }
    }
    this._cull();

    this._updatePrediction(steer);
    this._updateDeliveries(dt, events);
    const pz = this.player.position.z;
    this._hazardSpawner.update(dt, pz);
    this._collideHazards(events);
    this._pickupSpawner.update(dt, pz);
    this._collidePickups(events);
    this._boostSpawner.update(dt, pz);
    this._collideBoosts(events);
    if (this.trainsEnabled) this._updateTrains(dt, events);

    return events;
  }

  // Park the aim marker where a throw launched now would land, and tint it
  // green when it's over a deliverable mat/mailbox so the player can line up.
  _updatePrediction(steer) {
    const land = this.predictedLanding(steer);
    this.reticle.visible = true;
    this.reticle.position.set(land.x, 0.06, land.z);
    // Reticle grows with the catch radius so a bigger landing zone is visible.
    const s = this.catchRadius * (1 + Math.sin(this.distance * 2) * 0.06);
    this.reticle.scale.set(s, s, s);

    const onTarget = this._landingTarget(land) !== 'miss';
    this.reticle.material.color.set(onTarget ? 0x39ff14 : 0xffffff);
    this.reticle.material.opacity = onTarget ? 1 : 0.55;
    this.lastTargetPorch = land.clone().setY(0.3);
  }

  // Classify a ground point against nearby deliverable houses (shared by the
  // aim marker and actual landing resolution).
  _landingTarget(pos) {
    for (const h of this.houses) {
      if (h.used || !h.deliverable) continue;
      if (h.mailboxLocal) {
        const mb = this.mailboxWorld(h);
        if (Math.hypot(pos.x - mb.x, pos.z - mb.z) < 0.6) return 'bonus';
      }
      const porch = this.porchWorld(h);
      if (Math.hypot(pos.x - porch.x, pos.z - porch.z) < this.catchRadius) return 'perfect';
      const win = this.windowWorld(h);
      if (Math.abs(pos.x - win.x) < 0.9 && Math.abs(pos.z - win.z) < 1.1) return 'window';
    }
    return 'miss';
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
        if (result !== 'miss') {
          events.push({ type: 'delivery', result, at: d.mesh.position.clone() });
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
      if (h.used || !h.deliverable) continue;
      if (h.mailboxLocal) {
        const mb = this.mailboxWorld(h);
        if (Math.hypot(pos.x - mb.x, pos.z - mb.z) < 0.6) {
          h.used = true;
          this._markDelivered(h);
          return 'bonus'; // bullseye in the mailbox
        }
      }
      const porch = this.porchWorld(h);
      if (Math.hypot(pos.x - porch.x, pos.z - porch.z) < this.catchRadius) {
        h.used = true;
        this._markDelivered(h);
        return 'perfect';
      }
      const win = this.windowWorld(h);
      if (Math.abs(pos.x - win.x) < 0.9 && Math.abs(pos.z - win.z) < 1.1) {
        h.used = true;
        return 'window';
      }
    }
    return 'miss';
  }

  _markDelivered(h) {
    if (h.porchMesh) {
      h.porchMesh.material.color.set(0x888888);
      h.porchMesh.material.emissive.set(0x222222);
    }
  }

  _updateSlow() {
    let factor = 1;
    const p = this.player.position;
    for (const hz of this._hazardSpawner.items) {
      if (hz.kind !== 'karen') continue;
      if (hz.mesh.position.distanceTo(p) < hz.radius) factor = Math.min(factor, 0.45);
    }
    this.slowFactor = factor;
  }

  // Collision pass over the hazard stream (spawning/ticking/culling is the
  // engine Spawner's job). Each hazard collides at most once (hz.hit).
  _collideHazards(events) {
    const pp = this.player.position;
    for (const hz of this._hazardSpawner.items) {
      // Speed bumps span the whole road — collide on a Z-band regardless of lane.
      const bandHit = hz.kind === 'bump' && !hz.hit && Math.abs(hz.mesh.position.z - pp.z) < 0.7;
      // Karen damages via slowdown only (handled in _updateSlow), not contact.
      const pointHit =
        hz.kind !== 'karen' &&
        hz.kind !== 'bump' &&
        !hz.hit &&
        hz.mesh.position.distanceTo(pp) < hz.radius + 0.7;
      if (bandHit || pointHit) {
        hz.hit = true;
        // Road-surface hazards launch the bike into a hop.
        if (hz.kind === 'bump' || hz.kind === 'pothole') this.hopVel = 5;
        events.push({ type: 'hazard', label: hz.label, kind: hz.kind });
      }
    }
  }

  // Builds one hazard as a Spawner item (returns it). Kind cycles deterministically.
  _spawnHazardItem() {
    const kinds = this.hazardKinds;
    const kind = kinds[(this._hazardSpawner.items.length + Math.round(this.distance)) % kinds.length];
    // Placed close enough ahead that they're actually reached within a level.
    const z = this.player.position.z - 30;
    const side = this.distance % 2 < 1 ? -1 : 1; // which side this one favors

    if (kind === 'roomba') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16),
        new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x550000 })
      );
      mesh.position.set(((this.distance * 13) % 6) - 3, 0.2, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      let dir = 1;
      return ({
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
    } else if (kind === 'servebot') {
      // Rival sidewalk delivery bot trundling slowly across the road.
      const mesh = this._buildServeBot();
      mesh.position.set(side * 6, 0, z);
      mesh.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; // face its travel dir
      this.root.add(mesh);
      const flag = mesh.userData.flag;
      // Cross at a rate tied to the ride speed so the bot is reliably mid-road
      // when the player arrives — on slow levels a fixed rate let it finish
      // crossing and leave the lane before the (slow) player ever reached it.
      const cross = 0.2 * this.playerSpeed;
      let t = 0;
      return ({
        mesh,
        kind,
        radius: 0.6,
        label: 'SERVE BOT!',
        update: (dt) => {
          t += dt;
          mesh.position.x -= side * cross * dt; // crawl across the road
          mesh.position.y = Math.abs(Math.sin(t * 9)) * 0.03; // little trundle bob
          if (flag) flag.rotation.z = Math.sin(t * 5) * 0.25; // flag wobble
        },
      });
    } else if (kind === 'pothole') {
      // A dodgeable crater on the road. Clip it and the bike hops + you take a
      // small ding and your aim is thrown off.
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.6, 16),
        new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(((this.distance * 17) % 6) - 3, 0.03, z);
      this.root.add(mesh);
      // A rough rim so it reads as a pothole, not a shadow.
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.72, 12),
        new THREE.MeshStandardMaterial({ color: 0x3a3a3f, roughness: 1, side: THREE.DoubleSide })
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.copy(mesh.position).setY(0.02);
      this.root.add(rim);
      return ({ mesh, kind, radius: 0.55, label: 'POTHOLE!', extra: [rim], update: () => {} });
    } else if (kind === 'bump') {
      // Full-width speed bump: you hop over it and lose a beat. No dodging.
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(STREET_W, 0.3, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xe0b020, emissive: 0x3a2c00, emissiveIntensity: 0.35 })
      );
      mesh.position.set(0, 0.15, z);
      mesh.castShadow = true;
      this.root.add(mesh);
      // Black hazard stripes on top.
      const stripes = [];
      for (let sx = -3; sx <= 3; sx += 1.2) {
        const st = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.34, 0.62),
          new THREE.MeshStandardMaterial({ color: 0x18181c })
        );
        st.position.set(sx, 0.16, z);
        this.root.add(st);
        stripes.push(st);
      }
      return ({ mesh, kind, radius: 0.5, label: 'BUMP!', extra: stripes, update: () => {} });
    } else if (kind === 'cybertruck') {
      // Parked in a driveway, then pulls out and barrels the WRONG WAY down the
      // street straight at you.
      const mesh = this._buildCybertruck();
      mesh.position.set(side * 5.2, 0, z);
      mesh.rotation.y = -side * (Math.PI / 2); // parked, nose toward the street
      this.root.add(mesh);
      let state = 'parked';
      let vz = 0;
      return ({
        mesh,
        kind,
        radius: 1.2,
        label: 'CYBERTRUCK!',
        update: (dt) => {
          const dz = mesh.position.z - this.player.position.z; // <0 = ahead
          if (state === 'parked' && dz > -18) state = 'pulling';
          if (state === 'pulling') {
            mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, side * 1.8, 3 * dt);
            mesh.rotation.y = THREE.MathUtils.lerp(mesh.rotation.y, 0, 4 * dt); // face down-street
            if (Math.abs(mesh.position.x - side * 1.8) < 0.25) state = 'driving';
          } else if (state === 'driving') {
            vz = Math.min(vz + 7 * dt, 9); // accelerate toward the player (+z)
            mesh.position.z += vz * dt;
          }
        },
      });
    } else if (kind === 'prius') {
      // Smug Prius reversing out of a driveway, nosing into your lane.
      const mesh = this._buildCar({
        color: 0x9fc6d8,
        w: 1.4,
        l: 2.6,
        bodyH: 0.5,
        roofColor: 0x6f93a6,
        roofL: 1.5,
        roofH: 0.5,
      });
      mesh.position.set(side * 5.2, 0, z);
      mesh.rotation.y = side * (Math.PI / 2);
      this.root.add(mesh);
      let backing = false;
      return ({
        mesh,
        kind,
        radius: 0.95,
        label: 'PRIUS!',
        update: (dt) => {
          const dz = mesh.position.z - this.player.position.z;
          if (dz > -15) backing = true;
          if (backing && Math.abs(mesh.position.x) > 1.3) {
            mesh.position.x -= side * 2.2 * dt; // reverse into the street, then sit
          }
        },
      });
    } else if (kind === 'minivan') {
      // Soccer mom coming home — oncoming traffic in a road lane.
      const mesh = this._buildCar({
        color: 0xb9c0c9,
        w: 1.5,
        l: 3.0,
        bodyH: 0.7,
        roofColor: 0x8a9bb0,
        roofL: 2.1,
        roofH: 0.72,
      });
      mesh.position.set(side * 1.8, 0, z - 6);
      // faces +z (toward the player) by default
      this.root.add(mesh);
      let vz = 4.5;
      return ({
        mesh,
        kind,
        radius: 1.0,
        label: 'MINIVAN!',
        update: (dt) => {
          mesh.position.z += vz * dt; // drives toward the player
        },
      });
    } else if (kind === 'sedan') {
      // Reckless driver: oncoming car that WEAVES across lanes. The weave is
      // wide and steady so it's telegraphed and dodgeable.
      const mesh = this._buildCar({
        color: 0xc0392b,
        w: 1.5,
        l: 3.0,
        bodyH: 0.62,
        roofColor: 0x7d241a,
        roofL: 1.7,
        roofH: 0.6,
      });
      mesh.position.set(0, 0, z - 8);
      this.root.add(mesh);
      let vz = 5;
      let t = 0;
      return ({
        mesh,
        kind,
        radius: 1.0,
        label: 'SWERVING CAR!',
        update: (dt) => {
          t += dt;
          mesh.position.z += vz * dt; // oncoming
          mesh.position.x = Math.sin(t * 1.6) * 2.6; // weave across lanes
          mesh.rotation.y = Math.cos(t * 1.6) * 0.25; // nose into the weave
        },
      });
    } else if (kind === 'amazon') {
      // Amazon truck double-parked, blocking part of the lane.
      const mesh = this._buildAmazonTruck();
      mesh.position.set(side * 2.4, 0, z);
      mesh.rotation.y = 0;
      this.root.add(mesh);
      let t = 0;
      const flasher = mesh.userData.flasher;
      return ({
        mesh,
        kind,
        radius: 1.3,
        label: 'BLOCKED!',
        update: (dt) => {
          t += dt;
          if (flasher) flasher.material.emissiveIntensity = 0.3 + (Math.sin(t * 8) > 0 ? 0.9 : 0);
        },
      });
    } else if (kind === 'karen') {
      // Karen: stands on a lawn, projects an AoE slowdown bubble.
      const g = this._buildKaren();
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
      g.position.set(side * 3.2, 0, z);
      g.rotation.y = side > 0 ? -0.5 : 0.5; // angle toward the street
      this.root.add(g);
      let t = 0;
      return ({
        mesh: g,
        kind: 'karen',
        radius: 2.2,
        label: 'KAREN!',
        update: (dt) => {
          t += dt;
          bubble.scale.setScalar(1 + Math.sin(t * 4) * 0.05); // pulsing aura
        },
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
      return ({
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
      const drone = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.16, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x2b3140, emissive: 0x00aaff, emissiveIntensity: 0.4, metalness: 0.5 })
      );
      drone.add(hull);
      const rotors = [];
      const armMat = new THREE.MeshStandardMaterial({ color: 0x1a1d26 });
      const rotorMat = new THREE.MeshStandardMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.6 });
      for (const [ax, az] of [[0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 6), armMat);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(ax * 0.6, 0, az * 0.6);
        arm.lookAt(0, 0, 0);
        drone.add(arm);
        const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.06), rotorMat);
        rotor.position.set(ax, 0.12, az);
        drone.add(rotor);
        rotors.push(rotor);
      }
      // A blinking red nav light so it's easy to spot in the air.
      const navLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2222 })
      );
      navLight.position.set(0, -0.12, 0.3);
      drone.add(navLight);
      drone.position.y = 0;
      drone.scale.setScalar(1.5); // bigger so it reads from the iso camera
      g.add(drone);
      // A package it's carrying (slung underneath) until it drops.
      const carried = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.4, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xc28f4a, roughness: 0.8 })
      );
      carried.position.y = -0.55;
      carried.castShadow = true;
      drone.add(carried);

      // Flies IN from well ahead at altitude (visible + in the way), descends
      // slowly to hover height, drops the package, then climbs and zooms off.
      const droplaneX = THREE.MathUtils.clamp(this.player.position.x, -2.6, 2.6);
      g.position.set(droplaneX, 3.2, z + 4);
      this.root.add(g);
      let dropped = false;
      let blink = 0;
      return ({
        mesh: g,
        kind: 'drone',
        radius: 0.95, // a real mid-air obstacle while low
        label: 'DRONE!',
        update: (dt) => {
          for (const r of rotors) r.rotation.y += dt * 40; // spinning blades
          blink += dt;
          navLight.visible = Math.sin(blink * 10) > 0;
          const dz = g.position.z - this.player.position.z;
          if (!dropped) {
            g.position.z += 1.3 * dt; // drift toward the rider
            g.position.y = Math.max(1.3, g.position.y - 0.7 * dt); // settle slowly
            g.position.x = THREE.MathUtils.lerp(g.position.x, this.player.position.x, 0.6 * dt);
            if (g.position.y <= 1.34 && dz > -3) {
              dropped = true;
              carried.visible = false;
              this._dropPackage(g.position.x, 1.1, g.position.z);
            }
          } else {
            g.position.y += 3.5 * dt; // climb away
            g.position.z += 7 * dt; // zoom off behind
          }
        },
      });
    }
  }

  // A package falling from a drone, becoming a static road obstacle.
  _dropPackage(x, y, z) {
    const pkg = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.45, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xc28f4a, roughness: 0.8 })
    );
    pkg.position.set(x, y, z);
    pkg.castShadow = true;
    this.root.add(pkg);
    let vy = 0;
    // Add straight into the live hazard stream (the Spawner will tick + cull it).
    this._hazardSpawner.items.push({
      mesh: pkg,
      kind: 'package',
      radius: 0.5,
      label: 'PACKAGE!',
      update: (dt) => {
        if (pkg.position.y > 0.28) {
          vy -= 22 * dt;
          pkg.position.y = Math.max(0.28, pkg.position.y + vy * dt);
          pkg.rotation.y += dt * 3;
        }
      },
    });
  }

  // Riding through a restock crate refills ammo (emits a 'reload' event). The
  // crate stream itself is driven by the engine Spawner; this is just collision.
  _collidePickups(events) {
    const pp = this.player.position;
    for (const pk of this._pickupSpawner.items) {
      if (!pk.dead && pk.mesh.position.distanceTo(pp) < 0.95) {
        pk.dead = true;
        events.push({ type: 'reload' });
      }
    }
  }

  // Magnet power-up: ease a nearby pickup toward the rider. The range is kept
  // under a lane-width so you still have to be roughly in the pickup's lane
  // (it assists aim, it doesn't auto-vacuum the whole road).
  _magnetPull(mesh, pp, dt) {
    if (!this._magnet) return;
    const dx = pp.x - mesh.position.x;
    const dz = pp.z - mesh.position.z;
    if (Math.hypot(dx, dz) < 3.4) {
      mesh.position.x += dx * Math.min(1, 2.2 * dt);
      mesh.position.z += dz * Math.min(1, 2.2 * dt);
    }
  }

  // Build a restock crate as a Spawner item: it bobs, spins, and is drawn in by
  // the magnet power-up. Collection is handled in _collidePickups.
  _spawnPickupItem() {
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
    g.position.set(lane, 0.5, this.player.position.z - 26);
    this.root.add(g);
    const phase = Math.random() * Math.PI * 2;
    return {
      mesh: g,
      dead: false,
      update: (dt) => {
        g.rotation.y += dt * 2;
        g.position.y = 0.5 + Math.sin(this.distance * 1.5 + phase) * 0.12; // bob
        this._magnetPull(g, this.player.position, dt);
      },
    };
  }

  // Riding through a power-up pickup emits a 'powerup' event. The stream is
  // driven by the engine Spawner; this is just collision. (Magnet intentionally
  // does NOT pull power-ups — see _spawnPickupItem — to avoid self-chaining.)
  _collideBoosts(events) {
    const pp = this.player.position;
    for (const b of this._boostSpawner.items) {
      if (!b.dead && b.mesh.position.distanceTo(pp) < 1.1) {
        b.dead = true;
        events.push({ type: 'powerup', id: b.id });
      }
    }
  }

  // Build a power-up pickup (energy drink / star / double-tips) as a Spawner item.
  _spawnBoostItem() {
    const id = POWERUP_IDS[this._boostIndex++ % POWERUP_IDS.length];
    const def = POWERUPS[id];
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.color,
      emissiveIntensity: 0.7,
      metalness: 0.3,
      roughness: 0.4,
    });
    let body;
    if (id === 'energy') body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.7, 14), mat);
    else if (id === 'star') body = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
    else body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), mat);
    body.castShadow = true;
    g.add(body);
    // Bright halo so power-ups pop against the road.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.5;
    g.add(halo);
    const lane = (((this.distance * 11) % (LANE_HALF * 2)) - LANE_HALF) * 0.8;
    g.position.set(lane, 0.6, this.player.position.z - 30);
    this.root.add(g);
    const phase = Math.random() * Math.PI * 2;
    return {
      mesh: g,
      id,
      dead: false,
      update: (dt) => {
        g.rotation.y += dt * 2.4;
        g.position.y = 0.6 + Math.sin(this.distance * 1.5 + phase) * 0.14;
      },
    };
  }

  // Railroad crossings: when you approach, the lights flash, the booms drop, and
  // a train barrels across. The tracks are LETHAL the whole time the gates are
  // down — so you must BRAKE and wait for it to pass (uses the brake key).
  _updateTrains(dt, events) {
    if (this.player.position.z < this._nextTrainZ) {
      this._spawnTrainCrossing();
      this._nextTrainZ -= SEGMENT * (6 + Math.abs((this.distance * 0.001) % 3));
    }
    const pz = this.player.position.z;
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const c = this.trains[i];
      const dz = pz - c.railZ; // >0 approaching, ~0 on the tracks, <0 passed

      if (c.state === 'idle' && dz < 13 && dz > 0) {
        c.state = 'down';
        c.t = 0;
        events.push({ type: 'trainwarn' });
      }

      if (c.state === 'down') {
        c.t += dt;
        // Booms DROP from raised (vertical) to horizontal across the road (~0.6s).
        const drop = Math.min(1, c.t / 0.6);
        for (const g of c.gates) {
          const raised = -g.side * (Math.PI / 2);
          const lowered = -g.side * 0.08; // nearly flat across the road
          g.boom.rotation.z = raised + (lowered - raised) * drop;
        }
        // Flash the warning lights.
        const on = Math.sin(c.t * 12) > 0;
        for (const L of c.lights) L.material.emissiveIntensity = on ? 1.1 : 0.08;
        // The train sweeps across the road (from +X to -X) mid-window.
        if (c.t > 0.7) c.train.position.x = 18 - (c.t - 0.7) * 13;
        // Lethal on the track band while the gates are down. Fire once per
        // band-ENTRY: a shield can absorb one crossing and pop, but a rider who
        // leaves and re-enters the band is hit again.
        const inBand = Math.abs(dz) < 1.4;
        if (inBand && !c.wasInBand) {
          events.push({ type: 'hazard', kind: 'train', label: 'TRAIN!' });
        }
        c.wasInBand = inBand;
        if (c.t > 3.8) {
          c.state = 'clear';
          for (const g of c.gates) g.boom.rotation.z = -g.side * (Math.PI / 2); // raise booms
          for (const L of c.lights) L.material.emissiveIntensity = 0.08;
        }
      }

      if (c.group.position.z > pz + 14) {
        this.root.remove(c.group);
        this.trains.splice(i, 1);
      }
    }
  }

  _spawnTrainCrossing() {
    const g = new THREE.Group();
    const railZ = this.player.position.z - 34;
    g.position.set(0, 0, railZ);
    this.root.add(g);

    // Two steel rails + ties spanning the road and shoulders.
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 0.7, roughness: 0.4 });
    for (const dz of [-0.55, 0.55]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(22, 0.08, 0.1), railMat);
      rail.position.set(0, 0.06, dz);
      g.add(rail);
    }
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
    for (let tx = -10; tx <= 10; tx += 1.0) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 1.5), tieMat);
      tie.position.set(tx, 0.04, 0);
      g.add(tie);
    }

    // Crossbuck posts + flashing red lights + drop booms on each shoulder.
    const gates = [];
    const lights = [];
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })
      );
      post.position.set(side * 5.4, 1.2, 0);
      g.add(post);
      const lightMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 0.08 });
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lightMat);
      light.position.set(side * 5.4, 2.4, 0);
      g.add(light);
      lights.push(light);
      // Boom: pivots at the post, extends toward the road; starts raised (up).
      const boomPivot = new THREE.Group();
      boomPivot.position.set(side * 5.4, 2.0, 0);
      const boom = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.12, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0x661100, emissiveIntensity: 0.3 })
      );
      boom.position.set(-side * 1.3, 0, 0); // extends toward the road from the post
      boomPivot.add(boom);
      boomPivot.rotation.z = -side * (Math.PI / 2); // raised: arm points UP
      g.add(boomPivot);
      gates.push({ boom: boomPivot, side });
    }

    // The train (a few cars), parked off to the +X side, ready to sweep across.
    const train = this._buildTrain();
    train.position.set(18, 0.9, 0);
    g.add(train);

    this.trains.push({ group: g, railZ, gates, lights, train, state: 'idle', t: 0, wasInBand: false });
  }

  _buildTrain() {
    const t = new THREE.Group();
    const carMat = new THREE.MeshStandardMaterial({ color: 0x394a63, metalness: 0.4, roughness: 0.5 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x10141c, emissive: 0x223044, emissiveIntensity: 0.4 });
    for (let i = 0; i < 4; i++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.7, 1.5), carMat);
      car.position.set(i * 3.2, 0, 0);
      car.castShadow = true;
      t.add(car);
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.5, 1.3), winMat);
      win.position.set(i * 3.2, 0.4, 0);
      t.add(win);
    }
    return t;
  }

  _cull() {
    const pz = this.player.position.z;
    this.houses = this.houses.filter((h) => {
      if (h.group.position.z > pz + 16) {
        this.root.remove(h.group);
        disposeObject3D(h.group); // free GPU buffers, not just the scene ref
        if (h.light) {
          this.root.remove(h.light);
          disposeObject3D(h.light);
        }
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
    this.trains = [];
    this._hazardSpawner?.clear(); // meshes already gone above; clears stale refs
    this._pickupSpawner?.clear();
    this._boostSpawner?.clear();
    this.lastTargetPorch = null;
    this.slowFactor = 1;
    if (this.reticle) this.reticle.visible = false;
  }
}
