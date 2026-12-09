// Lots: the rows of houses down both sides of the street. Each lot is a
// house with porch (target), mailbox (bonus) and window (penalty) zones.
//
// lot = { id, group, side, deliverable, porch, mailbox, window (world Vector3s;
//         porch/mailbox null when not deliverable), porchMesh, used, missed, light }
import * as THREE from 'three';
import { lotRand } from '../../placeholders/house.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { CULL_BEHIND, FIRST_ROW_Z, HOUSE_SETBACK, KERB_H, LOD_NEAR, LOT_LINE, MISSED_BEHIND, SEGMENT } from '../layout.js';
import { ROOFS, SCHEMES, litGlass, pick } from './Scenery.js';

export class Lots {
  constructor(root, assets, scenery) {
    this.root = root;
    this.assets = assets;
    this.scenery = scenery;
    this.lots = [];
    this.houses = [];
    this.index = 0;
    this.nextZ = FIRST_ROW_Z;
    this.deliverSide = null;
  }

  // emit: 0..1 from the mood preset — above 0.5 some windows are lit.
  begin(deliverSide, emit = 0) {
    this.reset();
    this.emit = emit;
    this.deliverSide = deliverSide ?? null;
    this.index = 0;
    this.nextZ = FIRST_ROW_Z;
    // model houses; none loaded -> placeholders. Two-slot buildings (apartments,
    // rowhouse blocks: assets.info(n).lots === 2) wait for the street generator that can place them.
    this.houses = this.assets.list('house_').filter((n) => (this.assets.info(n)?.lots ?? 1) === 1);
  }

  // The porch pad: the glowing delivery target in front of the door.
  _pad(at) {
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 24),
      new THREE.MeshStandardMaterial({
        color: 0x39ff14,
        emissive: 0x1f8009,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.85,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.copy(at);
    return pad;
  }

  // A model house on the STYLE cross-section: origin on the lot line, front
  // (+Z local) turned to face the road, targets taken from the model's anchors.
  _spawnModel(side, z, seed, r, deliverable) {
    const [A, B] = pick(SCHEMES, r(40));
    const group = this.assets.instance(pick(this.houses, r(41)), { paint: { A, B, C: pick(ROOFS, r(42)) } });
    const { anchors: a, nodes } = group.userData.gb;
    const { near } = this.scenery.dressHouse(group, r, { trim: B, index: seed });
    if (this.emit > 0.5 && r(43) < 0.65) {
      nodes.window_pane?.traverse((o) => {
        if (o.isMesh) o.material = litGlass();
      });
    }
    let porchMesh = null;
    if (deliverable) {
      porchMesh = this._pad(a.porch);
      porchMesh.position.y += 0.03;
      group.add(porchMesh);
      const mb = this.assets.instance('prop_mailbox_a', { side, paint: { B } });
      mb.position.copy(a.mailbox);
      group.add(mb);
    }
    group.position.set(side * LOT_LINE, KERB_H, z);
    group.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.updateMatrixWorld(true);
    this.root.add(group);
    const world = (v) => group.localToWorld(v.clone());
    return {
      id: seed,
      group,
      side,
      deliverable,
      porch: deliverable ? world(a.porch) : null,
      mailbox: deliverable ? world(a.mailbox) : null,
      window: world(a.window),
      porchMesh,
      used: false,
      missed: false,
      light: this.scenery.rowLight(side, z, this.index),
      lod: { near, lod0: nodes.lod0, lod1: nodes.lod1, isNear: true },
    };
  }

  // Full detail near the rider, lod1 and no small dressing further out.
  updateLod(pz) {
    for (const lot of this.lots) {
      const l = lot.lod;
      if (!l) continue;
      const isNear = pz - lot.group.position.z < LOD_NEAR;
      if (isNear === l.isNear) continue;
      l.isNear = isNear;
      l.near.visible = isNear;
      if (l.lod0 && l.lod1) {
        l.lod0.visible = isNear;
        l.lod1.visible = !isNear;
      }
    }
  }

  spawnRow() {
    for (const side of [-1, 1]) {
      const z = this.nextZ;
      const seed = ++this.index;
      const r = lotRand(seed, side);
      if (this.houses.length) {
        const ok = this.deliverSide == null || side === this.deliverSide;
        this.lots.push(this._spawnModel(side, z, seed, r, ok));
        continue;
      }
      const group = this.assets.instance('house_placeholder', { side, seed });
      const a = group.userData.gb.anchors;
      this.scenery.dressLot(group, side, r, Math.abs(a.front_wall.x));

      // One-sided levels (Paperboy-style): only houses on the active side are
      // deliverable. The other side still renders for a full street, but has
      // no glowing porch pad and is skipped by aiming and landing resolution.
      const deliverable = this.deliverSide == null || side === this.deliverSide;
      let porchMesh = null;
      if (deliverable) {
        porchMesh = this._pad(a.porch);
        group.add(porchMesh);
        const mb = this.assets.instance('prop_mailbox_a', { side });
        mb.position.copy(a.mailbox);
        group.add(mb);
      }

      // Vary setback, lateral jitter, and orientation so the street isn't a
      // perfect grid. Setback is bounded so porches stay reachable.
      const setback = HOUSE_SETBACK + r(1) * 0.9;
      const zJitter = (r(2) - 0.5) * 2.6;
      group.position.set(side * setback, 0, z + zJitter);
      group.rotation.y = (r(3) - 0.5) * 0.32;
      group.updateMatrixWorld(true); // so localToWorld targets are correct
      this.root.add(group);

      const world = (v) => group.localToWorld(v.clone());
      const lot = {
        id: seed,
        group,
        side,
        deliverable,
        porch: deliverable ? world(a.porch) : null,
        mailbox: deliverable ? world(a.mailbox) : null,
        window: world(a.window),
        porchMesh,
        used: false,
        missed: false,
        light: this.scenery.rowLight(side, z, this.index),
      };
      this.lots.push(lot);
    }
    this.nextZ -= SEGMENT;
  }

  // Stream rows in ahead of `pz`.
  stream(pz, ahead) {
    while (this.nextZ > pz - ahead) this.spawnRow();
  }

  // A deliverable house that slips behind you undelivered is a missed order.
  checkMissed(pz, onMissed) {
    for (const lot of this.lots) {
      if (lot.deliverable && !lot.used && !lot.missed && lot.group.position.z > pz + MISSED_BEHIND) {
        lot.missed = true;
        onMissed?.(lot);
      }
    }
  }

  cull(pz) {
    this.lots = this.lots.filter((lot) => {
      if (lot.group.position.z > pz + CULL_BEHIND) {
        this._release(lot);
        return false;
      }
      return true;
    });
  }

  _release(lot) {
    this.root.remove(lot.group);
    disposeObject3D(lot.group); // free GPU buffers, not just the scene ref
    this.scenery.release(lot.light);
  }

  reset() {
    for (const lot of this.lots) this._release(lot);
    this.lots = [];
  }

  dispose() {
    this.reset();
  }
}
