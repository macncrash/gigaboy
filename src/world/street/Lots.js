// Lots: streams the street plan row by row ahead of the rider and recycles it
// behind. Scenery draws everything through batches; Lots keeps the gameplay
// records (`street.lots`) and the porch pads.
//
// lot = { id, group, side, deliverable,
//         porch, mailbox, window,       world Vector3s (porch/mailbox null when not deliverable)
//         porchMesh (null: Throws draws the porch rings), used, missed, light,
//         model, span, slotZ,           added: building name, 1 | 2 slots, slot centre z
//         porchHalf, porchCenter,       added: porch deck half-extents {x, z} in world axes, deck centre
//         driveway, parcel }            added: driveway rectangle (plan unit.drive, world space) or null; the plan parcel
// `group` is an empty Group on the slot's lot line, facing the road; the
// building itself is batched.
import * as THREE from 'three';
import { lotRand } from '../../placeholders/house.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { CULL_BEHIND, FIRST_ROW_Z, HOUSE_SETBACK, MISSED_BEHIND, SEGMENT } from '../layout.js';
import { Plan, seedFor } from './plan.js';
import { features } from '../../game/features.js';

// The porch pad: the glowing delivery target. Geometry and material are
// shared (Throws recolours a delivered pad through uniqueMaterial).
let padGeo = null;
let padMat = null;
function pad(at) {
  if (!padGeo) {
    padGeo = new THREE.CircleGeometry(0.9, 24);
    padGeo.userData.gbShared = true;
    padMat = new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x1f8009, emissiveIntensity: 0.8, transparent: true, opacity: 0.85 });
    padMat.userData.gbShared = true;
  }
  const m = new THREE.Mesh(padGeo, padMat);
  m.rotation.x = -Math.PI / 2;
  m.position.copy(at);
  m.renderOrder = 1;
  return m;
}

export class Lots {
  constructor(root, assets, scenery) {
    this.root = root;
    this.assets = assets;
    this.scenery = scenery;
    this.lots = [];
    this.rows = [];
    this.index = 0; // next plan row to spawn
    this.nextZ = FIRST_ROW_Z;
    this.deliverSide = null;
    this.plan = null;
    this.session = 0;
    this._id = 0;
    this.placeholders = false;
    this.seedOverride = null; // harness: plan another street for the same level
  }

  /** level: { deliverSide, preset emit } — builds the plan for the shift. */
  begin(deliverSide, emit = 0, level = {}) {
    this.reset();
    this.emit = emit;
    this.deliverSide = deliverSide ?? null;
    this.index = 0;
    this.nextZ = FIRST_ROW_Z;
    const models = this.scenery.buildings();
    this.placeholders = models.length === 0;
    this.scenery.begin(emit, { twoSided: this.deliverSide == null });
    this.scenery.pz = 0;
    this.plan = new Plan({
      seed: this.seedOverride ?? seedFor(level),
      models,
      info: (n) => this.scenery.models.get(n),
      deliverSide: this.deliverSide,
      level,
      customersOnly: !!features.customersOnly,
    });
  }

  spawnRow() {
    const i = this.index++;
    const z = FIRST_ROW_Z - i * SEGMENT;
    this.nextZ = z - SEGMENT;
    if (this.placeholders) return this._placeholderRow(z, i);
    const row = { index: i, z, cullZ: z, items: [], lods: [], small: [], lots: [], groups: [] };
    const planRow = this.plan.row(i);
    for (const d of this.scenery.realize(this.plan, i, row, this.session)) {
      // Scenery's descriptor names its plan parcel and unit; older ones are
      // matched by position.
      const { parcel, unit } = d.parcel && d.unit ? d : this._unitOf(planRow, d);
      const group = new THREE.Group();
      group.matrixAutoUpdate = true;
      group.position.setFromMatrixPosition(d.frame);
      group.quaternion.setFromRotationMatrix(d.frame);
      group.updateMatrixWorld(true);
      this.root.add(group);
      const lot = {
        id: ++this._id,
        group,
        side: d.side,
        deliverable: d.deliverable,
        porch: d.porch,
        mailbox: d.mailbox,
        window: d.window,
        porchMesh: null, // Throws draws its own porch rings
        porchHalf: d.porchHalf,
        porchCenter: d.porchCenter,
        used: false,
        missed: false,
        light: null,
        model: d.model ?? null,
        span: d.span ?? 1,
        slotZ: d.z,
        // The entrance's driveway in world space ({ x: kerb x, z, z0, z1, x0, x1, clear }), or null.
        driveway: unit?.drive ? { x: unit.drive.x0, ...unit.drive } : null,
        parcel: parcel ?? null, // the plan's parcel (plain data: district, setback, scheme, ...)
      };
      // Mailbox bullseye: raise the (batched) flag; returns the slot's world position.
      if (d.raiseFlag) lot.raiseFlag = d.raiseFlag;
      row.lots.push(lot);
      row.groups.push(group);
      this.lots.push(lot);
    }
    this.rows.push(row);
  }

  // The plan's parcel and unit behind a lot descriptor from Scenery (matched
  // on side, model and the target's z: a parcel is realised with its row).
  _unitOf(planRow, d) {
    let best = null;
    let bestD = 0.75;
    for (const p of planRow.parcels[d.side] ?? []) {
      if (p.kind !== 'building' || (d.model && p.model !== d.model)) continue;
      for (const u of p.units) {
        const dz = Math.abs(u.porchZ - d.z);
        if (dz < bestD) [best, bestD] = [{ parcel: p, unit: u }, dz];
      }
    }
    return best ?? {};
  }

  // Stream rows in ahead of `pz`.
  stream(pz, ahead) {
    while (this.nextZ > pz - ahead) this.spawnRow();
  }

  // A deliverable house that slips behind you undelivered is a missed order.
  checkMissed(pz, onMissed) {
    for (const lot of this.lots) {
      if (!lot.deliverable || lot.used || lot.missed || lot.pending) continue;
      // Measured from the lot's own targets (they sit anywhere in the slot),
      // and never while a thrown order is still in the air on its way there.
      const z = lot.porch ? Math.min(lot.porch.z, lot.mailbox?.z ?? lot.porch.z) : lot.slotZ;
      if (z > pz + MISSED_BEHIND) {
        lot.missed = true;
        onMissed?.(lot);
      }
    }
  }

  cull(pz) {
    let n = 0;
    for (const row of this.rows) {
      if (row.cullZ > pz + CULL_BEHIND) {
        this._release(row);
        n++;
      } else break;
    }
    if (!n) return;
    this.rows.splice(0, n);
    this.lots = this.lots.filter((l) => !l.released);
  }

  updateLod(pz) {
    if (!this.placeholders) this.scenery.updateLod(this.rows, pz);
  }

  _release(row) {
    for (const lot of row.lots) lot.released = true;
    for (const g of row.groups) {
      this.root.remove(g);
      disposeObject3D(g); // a pad recoloured on delivery owns a material clone
    }
    if (row.placeholder) for (const o of row.placeholder) {
      this.root.remove(o);
      disposeObject3D(o);
    }
    this.scenery.release(row);
  }

  /** Debug/harness: restart streaming at plan row covering world z. */
  restartAt(z) {
    this.reset();
    this.session++;
    this.index = this.plan ? this.plan.indexAt(z) : Math.max(0, Math.round((FIRST_ROW_Z - z) / SEGMENT));
    this.nextZ = FIRST_ROW_Z - this.index * SEGMENT;
  }

  reset() {
    for (const row of this.rows) this._release(row);
    this.rows = [];
    this.lots = [];
    this.session++;
  }

  dispose() {
    this.reset();
    this.scenery.dispose();
  }

  // No building models loaded at all: the procedural placeholder houses.
  _placeholderRow(z, i) {
    const row = { index: i, z, cullZ: z, items: [], lods: [], small: [], lots: [], groups: [], placeholder: [] };
    for (const side of [-1, 1]) {
      const seed = i * 2 + (side > 0 ? 2 : 1);
      const r = lotRand(seed, side);
      const group = this.assets.instance('house_placeholder', { side, seed });
      const a = group.userData.gb.anchors;
      const deliverable = this.deliverSide == null || side === this.deliverSide;
      let porchMesh = null;
      if (deliverable) {
        porchMesh = pad(a.porch);
        group.add(porchMesh);
        const mb = this.assets.instance('prop_mailbox_a', { side, placeholder: true });
        mb.position.copy(a.mailbox);
        group.add(mb);
      }
      group.position.set(side * (HOUSE_SETBACK + r(1) * 0.9), 0, z + (r(2) - 0.5) * 2.6);
      group.rotation.y = (r(3) - 0.5) * 0.32;
      group.updateMatrixWorld(true);
      this.root.add(group);
      const world = (v) => group.localToWorld(v.clone());
      const lot = {
        id: ++this._id,
        group,
        side,
        deliverable,
        porch: deliverable ? world(a.porch) : null,
        mailbox: deliverable ? world(a.mailbox) : null,
        window: world(a.window),
        porchMesh,
        used: false,
        missed: false,
        light: null,
        model: null,
        span: 1,
        slotZ: z,
      };
      row.placeholder.push(group);
      row.lots.push(lot);
      this.lots.push(lot);
    }
    this.rows.push(row);
  }
}
