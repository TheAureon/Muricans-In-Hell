// The player's car: physics body + driving model + model animation.
//
// How the driving works (plain version):
//  - The car is one solid box in the physics world. It can bump into rocks.
//  - It can't tip over (no flips, by design), it only spins left/right.
//  - Each physics step we split its speed into "forward" and "sideways".
//      * Gas/brake change the forward part. Force / weight = acceleration,
//        so heavier cars are slower to speed up and stop.
//      * Tires fight the sideways part, but only up to a limit (tireGrip).
//        Turn hard at speed (or pull the handbrake) and the tires lose the
//        fight: that's a drift.
//  - Steering spins the car directly; weight makes that spin lazier.
import * as THREE from 'three';
import { clearAndDispose } from '../core/dispose.js';
import { SETTINGS } from '../settings.js';
import { createCarModel, CAR_DIMENSIONS, carLightMaterials } from './carModel.js';
import { Build, cellCenter, SECTION_CELLS, sectionCenter, pieceInfo, pieceStats, isSectionPiece } from './build.js';
import { makePieceModel } from './pieceModel.js';
import { PART_TYPES, createGunTurret } from './parts.js';
import { terrain } from '../world/terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const _aim = new THREE.Vector3();
const CHAR = new THREE.Color(0x1a1210);
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

// mesh -> the shared material it had before getting its own (charred) copy
const SHARED_MAT = new WeakMap();

export class Car {
  constructor(scene, physics, spawn = new THREE.Vector3(0, 1, 0)) {
    const { RAPIER, world } = physics;
    this.RAPIER = RAPIER;
    this.world = world;
    this.spawn = spawn.clone();

    // --- Physics body ---
    const d = CAR_DIMENSIONS;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spawn.x, spawn.y, spawn.z)
        .enabledRotations(false, true, false) // only spin around the vertical axis: no flipping
        .setCcdEnabled(true)                  // don't tunnel through things at high speed
        .setCanSleep(false)
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(d.halfWidth - 0.1, d.halfHeight - 0.1, d.halfLength - 0.1, 0.1)
        .setMass(SETTINGS.car.mass)
        .setFriction(0)        // the driving model handles tire grip itself...
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min) // ...so never scrape the ground
        .setRestitution(0.15),
      this.body
    );
    this.appliedMass = SETTINGS.car.mass;
    this.groundRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

    // --- Model ---
    this.model = createCarModel();
    scene.add(this.model.root);

    // --- State (read by camera, HUD, audio, effects) ---
    this.steer = 0;             // smoothed steering (-1..1)
    this.forwardSpeed = 0;      // m/s, negative when reversing
    this.sidewaysSpeed = 0;     // m/s of sliding
    this.speed = 0;             // overall m/s
    this.grounded = true;
    this.drifting = false;
    this.throttle = 0;
    this.handbrake = false;
    this.longAccel = 0;         // m/s² forward/back (for body pitch)
    this.yawRate = 0;

    // For smooth rendering between physics steps
    this.prevPos = new THREE.Vector3().copy(spawn);
    this.currPos = new THREE.Vector3().copy(spawn);
    this.prevRot = new THREE.Quaternion();
    this.currRot = new THREE.Quaternion();
    this.tilt = new THREE.Quaternion(); // leans the model with the hills (looks only)
    this.slipping = 0;                  // 0..1: sliding back down a too-steep slope

    // Visual wobble springs
    this.roll = { x: 0, v: 0 };
    this.pitch = { x: 0, v: 0 };
    this.heave = { x: 0, v: 0 };  // suspension bounce (landings, bumps)
    this.wasGrounded = true;
    this.lastThrottle = 0;
    this.backfire = 0;            // > 0 = flames out of the exhaust (read by main)
    this.braking = false;
    this.clock = 0;
    this.wheelSpin = 0;

    // Damage: there's no health bar. Every body section and part has its
    // own hit points; pieces break off when they run out. Lose the cabin
    // and you're wrecked.
    this.wrecked = false;
    this.hurtTimer = 0;      // > 0 right after taking damage (for screen flash)
    this.onDetach = null;    // called with the pieces that fall off (to spawn scrap)
    this.vBefore = new THREE.Vector3();

    // Guns: the built-in roof gun, plus any Machine Gun parts.
    this.mainTurret = { parts: this.model.turret, yaw: 0, pitch: 0, recoil: 0, recoilDist: 0.25, weapon: 'gun', cooldown: 0 };
    this.turrets = [this.mainTurret];

    // Bolt-on parts (the builder). Restores your last build if there is one.
    this.build = new Build();
    this.build.restore();
    this.savedBuild = this.build.snapshot(); // (the build as you last left the garage)
    this.partsGroup = new THREE.Group();
    this.model.body.add(this.partsGroup);
    this.partColliders = [];
    this.boosterFlames = [];
    this.partObjects = new Map(); // part cell key -> [3D objects]
    this.saws = [];
    this.fans = [];
    this.jetFlames = [];
    // Fire: pieces that are burning (piece id -> { t: seconds left, dps }).
    this.burns = new Map();
    this.onLava = 0;      // 0..1: how much of the car is over lava right now
    this.water = 'dry';   // 'dry' / 'shallow' / 'float' (on Pontoons) / 'sink' (engine flooding)
    this.mud = 0;         // 0..1: how muddy it is under the car (Blood Swamp)
    this.ice = 0;         // 0..1: how icy it is under the car (Ice Hell)
    this.cold = 0;        // 0..1: how frozen the engine is (Ice Hell)
    this.stuck = 0;       // 0..1: how hard the mud has hold of it (heavy builds)
    this.floodTimer = 0;
    this.hazards = null;  // set by main (lava rivers / pools)
    this.setTier(0);
  }

  // Switch chassis tier (0 car ... 3 tank): new look, numbers and main gun.
  setTier(index) {
    this.tierIndex = index;
    this.build.tier = SETTINGS.chassisTiers[index];
    this.model.setTier(index);
    this.mainTurret.weapon = this.build.tier.id === 'tank' ? 'cannon' : 'gun';
    this.build.repairAll();
    this.burns?.clear();
    this.applyBuild();
  }

  // (Re)create part models + collision shapes from this.build.
  applyBuild() {
    const RAPIER = this.RAPIER;
    for (const c of this.partColliders) this.world.removeCollider(c, false);
    this.partColliders = [];
    clearAndDispose(this.partsGroup);
    this.partObjects.clear();
    this.turrets = [];
    this.boosterFlames = [];
    this.saws = [];
    this.fans = [];
    this.jetFlames = [];
    const up = new THREE.Vector3(0, 1, 0);

    // Body sections: hide the ones that fell off
    for (const [id, g] of Object.entries(this.model.sections)) g.visible = !this.build.missing.has(id);
    if (!this.build.missing.has('cabin')) this.turrets.push(this.mainTurret);

    // The car's footprint for demon collisions: wheels + whatever is still attached.
    const bounds = { minX: -1.15, maxX: 1.15, minZ: -1.8, maxZ: 1.8, maxY: 1.5 };
    const grow = (x, y, z, n = null, reach = 0.25) => {
      bounds.minX = Math.min(bounds.minX, x - 0.25 + (n ? Math.min(0, n.x) * reach : 0));
      bounds.maxX = Math.max(bounds.maxX, x + 0.25 + (n ? Math.max(0, n.x) * reach : 0));
      bounds.minZ = Math.min(bounds.minZ, z - 0.25 + (n ? Math.min(0, n.z) * reach : 0));
      bounds.maxZ = Math.max(bounds.maxZ, z + 0.25 + (n ? Math.max(0, n.z) * reach : 0));
      bounds.maxY = Math.max(bounds.maxY, y + 0.75);
    };
    for (const [id, cells] of Object.entries(SECTION_CELLS)) {
      if (this.build.missing.has(id)) continue;
      for (const c of cells) { const p = cellCenter(...c); grow(p.x, p.y, p.z); }
    }
    if (!this.build.missing.has('bumper')) bounds.maxZ = Math.max(bounds.maxZ, 2.8); // bumper spikes

    for (const p of this.build.list()) {
      const def = PART_TYPES[p.type];
      const c = cellCenter(p.i, p.j, p.k);
      const n = new THREE.Vector3(...p.normal);
      const g = makePieceModel(p);
      this.partsGroup.add(g);
      const objs = [g];
      if (g.userData.flame) this.boosterFlames.push(g.userData.flame);
      if (g.userData.saw) this.saws.push(g.userData.saw);
      if (g.userData.fan) this.fans.push(g.userData.fan);
      if (g.userData.jetFlame) this.jetFlames.push(g.userData.jetFlame);
      if (def?.isGun) {
        const t = createGunTurret(def.weapon || 'gun');
        t.group.position.set(c.x + n.x * 0.12, c.y + n.y * 0.12 + 0.05, c.z + n.z * 0.12);
        this.partsGroup.add(t.group);
        this.turrets.push({ parts: t, yaw: 0, pitch: 0, recoil: 0, recoilDist: def.weapon === 'cannon' ? 0.3 : 0.15, weapon: def.weapon || 'gun', cooldown: 0 });
        objs.push(t.group);
      }
      this.partObjects.set(p.key, objs);
      // Solid shapes (one per cell) so parts bump into rocks too.
      const st = pieceStats(p.type);
      for (const cell of p.cells) {
        const cc = cellCenter(...cell);
        this.partColliders.push(this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.24, 0.24, 0.24)
            .setTranslation(cc.x, cc.y, cc.z)
            .setMass(st.mass / p.cells.length)
            .setFriction(0)
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
            .setRestitution(0.15),
          this.body
        ));
        // Spikes and plows poke out further.
        grow(cc.x, cc.y, cc.z, isSectionPiece(p.type) ? null : n, 0.25 + (st.ramBonus ? 0.3 : 0));
      }
    }
    this.localBounds = bounds;
    this.stats = this.build.stats();
    this.#refreshAllTints();
  }

  // ------------------------------------------------------------ damage
  // Every damageable piece: { id, kind: 'part'|'section', key, hp, maxHp, center (car space) }
  pieces() {
    const list = [];
    for (const [id, cells] of Object.entries(SECTION_CELLS)) {
      if (this.build.missing.has(id)) continue;
      list.push({ id: 's:' + id, kind: 'section', key: id, hp: this.build.sectionHp[id], maxHp: this.build.sectionMaxHp(id),
        center: sectionCenter(id), cells: cells.map((c) => cellCenter(...c)) });
    }
    for (const p of this.build.list()) {
      const cells = p.cells.map((c) => cellCenter(...c));
      const center = { x: 0, y: 0, z: 0 };
      for (const c of cells) { center.x += c.x / cells.length; center.y += c.y / cells.length; center.z += c.z / cells.length; }
      list.push({ id: 'p:' + p.key, kind: 'part', key: p.key, hp: p.hp, maxHp: pieceStats(p.type).hp, center, cells });
    }
    return list;
  }

  // A harpy grabs a bolted-on part and rips it right off (if there are
  // any; otherwise it's just a hit). Returns true if something came off.
  grabPart(worldPoint, fallbackDamage) {
    if (SETTINGS.dev.noDamage || this.invulnerable) return false; // (nothing comes off an invincible car)
    const parts = this.pieces().filter((pc) => pc.kind === 'part');
    if (!parts.length) { this.takeDamage(fallbackDamage, worldPoint); return false; }
    const pc = parts[Math.floor(Math.random() * parts.length)];
    this.damagePiece(pc, pc.hp + 1);
    return true;
  }

  // Something hit the car at this world position: the nearest piece takes it.
  takeDamage(amount, worldPoint) {
    if (this.wrecked) return;
    const best = this.nearestPiece(worldPoint);
    if (best) this.damagePiece(best, amount);
  }

  nearestPiece(worldPoint) {
    const local = this.model.body.worldToLocal(worldPoint.clone());
    let best = null, bestD = Infinity;
    for (const pc of this.pieces()) {
      // The cabin is inside everything else: outer pieces shield it.
      const shield = pc.key === 'cabin' ? 2.2 : 1;
      for (const c of pc.cells) {
        const d = ((c.x - local.x) ** 2 + (c.y - local.y) ** 2 * 0.5 + (c.z - local.z) ** 2) * shield;
        if (d < bestD) { bestD = d; best = pc; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------ fire
  // Set one piece burning: it takes `dps` damage per second for `seconds`.
  ignite(pieceId, dps, seconds) {
    if (this.wrecked || dps <= 0) return;
    const b = this.burns.get(pieceId);
    if (b) { b.t = Math.max(b.t, seconds); b.dps = Math.max(b.dps, dps); }
    else this.burns.set(pieceId, { t: seconds, dps });
  }

  // Fire attack at a world point (fire imp claws, magma punches...): the
  // nearest piece catches fire. A tougher chassis resists heat.
  igniteAt(worldPoint, dps, seconds) {
    const pc = this.nearestPiece(worldPoint);
    if (pc) this.ignite(pc.id, dps * (1 - (this.build.tier.heatResist || 0)), seconds);
  }

  // How well protected from lava: 0 = not at all, 1 = immune.
  get fanShield() { return Math.min(1, (this.stats?.fans || 0) * SETTINGS.lava.fanShield); }
  get heatShield() { return 1 - (1 - (this.build.tier.heatResist || 0)) * (1 - this.fanShield); }

  #updateFire(dt) {
    if (this.wrecked) { this.burns.clear(); return; }
    // On lava: everything touching the ground catches (or keeps) fire.
    if (this.onLava > 0 && this.grounded) {
      const heat = 1 - this.heatShield;
      if (heat > 0) {
        for (const pc of this.pieces()) {
          if (pc.cells.some((c) => c.y < 0.3)) this.ignite(pc.id, SETTINGS.lava.burnDps * heat, SETTINGS.lava.afterBurn);
        }
      }
    }
    if (!this.burns.size) return;
    const byId = new Map(this.pieces().map((pc) => [pc.id, pc]));
    for (const [id, b] of [...this.burns]) {
      const pc = byId.get(id);
      b.t -= dt;
      if (!pc || b.t <= 0) { this.burns.delete(id); continue; }
      this.damagePiece(pc, b.dps * dt, true);
      if (this.wrecked) { this.burns.clear(); return; }
    }
  }

  // World positions of burning pieces (for the flames).
  burningPoints() {
    const out = [];
    if (!this.burns.size) return out;
    for (const pc of this.pieces()) {
      if (!this.burns.has(pc.id)) continue;
      const c = pc.cells[Math.floor(Math.random() * pc.cells.length)];
      out.push(this.model.body.localToWorld(new THREE.Vector3(c.x, c.y + 0.1, c.z)));
    }
    return out;
  }

  // Hit from a direction (car space, pointing from the car toward what it hit):
  // the outermost pieces on that side share the damage.
  // Damage the front layer wipes out carries on to the layer behind it.
  takeSideDamage(amount, localDir) {
    let left = amount;
    for (let layer = 0; layer < 4 && left > 1 && !this.wrecked; layer++) {
      const ps = this.pieces();
      const reach = (pc) => Math.max(...pc.cells.map((c) => c.x * localDir.x + c.z * localDir.z));
      const top = Math.max(...ps.map(reach));
      const front = ps.filter((pc) => reach(pc) > top - 0.6);
      const share = left / front.length;
      left = 0;
      for (const pc of front) {
        left += Math.max(0, share - pc.hp);
        this.damagePiece(pc, share);
      }
    }
  }

  #regen(hp) {
    const b = this.build;
    for (const id of Object.keys(b.sectionHp)) {
      if (b.missing.has(id)) continue;
      const max = b.sectionMaxHp(id);
      if (b.sectionHp[id] < max) { b.sectionHp[id] = Math.min(max, b.sectionHp[id] + hp); this.#tint([this.model.sections[id]], b.sectionHp[id] / max); }
    }
    for (const p of b.list()) {
      const max = pieceStats(p.type).hp;
      if (p.hp < max) { p.hp = Math.min(max, p.hp + hp); this.#tint(this.partObjects.get(p.key), p.hp / max); }
    }
  }

  // Heal everything still attached by `hp` (a loot crate's repair kit).
  heal(hp) { if (!this.wrecked) this.#regen(hp); }

  // quiet = no red screen flash (for slow burns).
  damagePiece(pc, amount, quiet = false) {
    if (SETTINGS.dev.noDamage || this.invulnerable) return; // dev mode / title-screen demo: invincible
    if (!quiet) this.hurtTimer = 0.25;
    amount *= 1 - (this.stats?.armor || 0); // (Mirror Shard and co.)
    if (pc.kind === 'part') {
      const p = this.build.parts.get(pc.key);
      if (!p) return;
      p.hp -= amount;
      if (p.hp <= 0) return this.#detach(this.build.breakPart(pc.key));
      this.#tint(this.partObjects.get(pc.key), p.hp / pc.maxHp);
    } else {
      this.build.sectionHp[pc.key] -= amount;
      const frac = this.build.sectionHp[pc.key] / pc.maxHp;
      if (frac <= 0) {
        if (pc.key === 'cabin') { this.wrecked = true; return; }
        return this.#detach(this.build.breakSection(pc.key));
      }
      this.#tint([this.model.sections[pc.key]], frac);
    }
  }

  // Pieces fell off: hand them to the scrap system, then rebuild the car.
  #detach(dropped) {
    if (!dropped.length) return;
    this.model.root.updateMatrixWorld(true);
    const lv = this.body.linvel();
    const out = [];
    for (const d of dropped) {
      // Whatever falls off drops as that actual piece (a nose drops a nose).
      if (d.section) {
        out.push({ objects: [this.model.sections[d.section]], item: { type: d.section, count: 1, label: pieceInfo(d.section).name } });
      } else {
        out.push({ objects: this.partObjects.get(d.key) || [], item: { type: d.type, count: 1, label: pieceInfo(d.type).name } });
      }
    }
    // Fling them outward from the car
    for (const o of out) {
      const wp = o.objects.length ? new THREE.Box3().setFromObject(o.objects[0]).getCenter(new THREE.Vector3()) : this.currPos.clone();
      const away = wp.sub(this.currPos).setY(0).normalize().multiplyScalar(4);
      o.push = new THREE.Vector3(lv.x * 0.6 + away.x, 0, lv.z * 0.6 + away.z);
    }
    this.onDetach?.(out);
    this.applyBuild();
  }

  // Charred look: lerp each piece's colors toward black as it gets hurt.
  #tint(objects, frac) {
    const dark = Math.min(1, Math.max(0, 1 - frac)) * 0.8;
    for (const o of objects || []) {
      o.traverse((m) => {
        if (!m.isMesh || !m.material.color || m.material.transparent) return;
        if (!m.userData.ownMat) { SHARED_MAT.set(m, m.material); m.material = m.material.clone(); m.userData.ownMat = true; m.userData.base = m.material.color.clone(); }
        m.material.color.copy(m.userData.base).lerp(CHAR, dark);
      });
    }
  }

  // New paint job: the shared materials changed color, so redo the damaged
  // pieces' own copies from them.
  repaint() {
    const fix = (m) => {
      if (!m.isMesh || !m.userData.ownMat || !SHARED_MAT.has(m)) return;
      m.material.dispose();
      m.material = SHARED_MAT.get(m);
      SHARED_MAT.delete(m);
      m.userData.ownMat = false;
    };
    this.model.root.traverse(fix);
    this.partsGroup.traverse(fix);
    this.#refreshAllTints();
  }

  #refreshAllTints() {
    for (const pc of this.pieces()) {
      const objs = pc.kind === 'part' ? this.partObjects.get(pc.key) : [this.model.sections[pc.key]];
      this.#tint(objs, pc.hp / pc.maxHp);
    }
  }

  // World positions of badly damaged pieces (for smoke + sparks).
  smokingPoints(below) {
    const out = [];
    for (const pc of this.pieces()) {
      if (pc.hp / pc.maxHp < below) out.push({ pos: this.model.body.localToWorld(new THREE.Vector3(pc.center.x, pc.center.y + 0.2, pc.center.z)), frac: pc.hp / pc.maxHp });
    }
    return out;
  }

  get cabinFrac() { return this.build.sectionHp.cabin / this.build.sectionMaxHp('cabin'); }

  // After each physics step: a big sudden loss of speed means we hit something.
  afterStep() {
    this.#followGround();
    const v = this.body.linvel();
    const dx = this.vBefore.x - v.x, dz = this.vBefore.z - v.z;
    const lost = Math.hypot(dx, dz);
    const D = SETTINGS.damage;
    this.lastCrash = null; // (read by demons/boss to see if you rammed them)
    if (lost > 3 && !this.wrecked) {
      const dir = new THREE.Vector3(dx, 0, dz).normalize().applyQuaternion(this.currRot.clone().invert());
      this.lastCrash = { lost, localDir: dir, soften: 1 };
    }
  }

  // Hills are a height map, not a physics shape: keep the car on top of
  // them. Going over a crest fast, the ground drops away faster than you
  // fall, so you fly. (On flat ground this changes nothing.)
  // How high the car's middle sits here: on the ground, or on the water
  // surface if it floats.
  #restHeight(x, z) {
    const ground = terrain.height(x, z) - this.stuck * SETTINGS.mud.sink; // (sunk into the mud)
    if (terrain.waterLevel == null || this.floatShield < 1) return ground + CAR_DIMENSIONS.halfHeight;
    return Math.max(ground, terrain.waterLevel - SETTINGS.water.floatDraft) + CAR_DIMENSIONS.halfHeight;
  }

  // 0..1: how much grip the Spiked Tires give back on ice.
  get spikeShield() { return Math.min(1, (this.stats?.spikeTires || 0) * SETTINGS.ice.spikeBonus); }
  // 0..1: how much of the freezing the Heaters block.
  get heatShieldCold() { return Math.min(0.95, (this.stats?.heaters || 0) * SETTINGS.cold.heaterShield); }
  // Something icy hit you (Frost Wraiths, the Warden's breath).
  chill(amount) { if (terrain.iceLevel != null && !SETTINGS.dev.noDamage) this.cold = Math.min(1, this.cold + amount * (1 - this.heatShieldCold)); }

  // 0..1: how much the Mud Tires cut the mud's grip on you.
  get mudShield() { return Math.min(1, (this.stats?.mudTires || 0) * SETTINGS.mud.tireBonus); }

  // 0..1: how well the car floats (1 = floats). Pontoons, unless it's on treads.
  get floatShield() { return this.build.tier.sinks ? 0 : Math.min(1, (this.stats?.pontoons || 0) * SETTINGS.water.pontoonFloat); }

  // Sunk in deep water: the engine floods and the low parts take damage
  // (one Pontoon halves it).
  #updateFlood(dt) {
    if (this.water !== 'sink' || this.wrecked) { this.floodTimer = 0; return; }
    this.floodTimer += dt;
    if (this.floodTimer < 0.25) return;
    const dmg = SETTINGS.water.floodDps * (1 - this.floatShield) * this.floodTimer;
    this.floodTimer = 0;
    if (dmg <= 0) return;
    for (const pc of this.pieces()) {
      if (pc.cells.some((c) => c.y < 0.3)) this.damagePiece(pc, dmg, true);
      if (this.wrecked) return;
    }
  }

  #followGround() {
    const t = this.body.translation();
    const rest = this.#restHeight(t.x, t.z);
    if (t.y >= rest) return;
    const lv = this.body.linvel();
    const g = terrain.gradient(t.x, t.z);
    const climb = g.x * lv.x + g.z * lv.z; // moving uphill = rising
    this.body.setTranslation({ x: t.x, y: rest, z: t.z }, true);
    this.body.setLinvel({ x: lv.x, y: Math.max(lv.y, climb), z: lv.z }, true);
    this.currPos.y = rest;
  }

  // Apply crash damage AFTER demons had a chance to score the ram (so your
  // plows still count), and softened if you smashed straight through.
  applyCrashDamage() {
    const c = this.lastCrash, D = SETTINGS.damage;
    if (!c || this.wrecked || c.lost <= D.crashMinSpeed) return;
    this.takeSideDamage((c.lost - D.crashMinSpeed) * D.crashDamage * c.soften, c.localDir);
    this.crashed = c.lost;
  }

  get totalMass() { return this.stats.mass; }

  // Runs at a fixed 60 times per second, before the physics world steps.
  fixedUpdate(input, dt) {
    const S = SETTINGS;
    if (this.wrecked) input = WRECKED_INPUT;
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    if (this.appliedMass !== S.car.mass) {
      this.collider.setMass(S.car.mass);
      this.appliedMass = S.car.mass;
    }
    this.world.gravity = { x: 0, y: -S.car.gravity, z: 0 };

    // Weight, power and balance from the build (cheap to recompute).
    this.stats = this.build.stats();
    const mass = this.stats.mass;
    // Ice Hell: slippery ice under you, and a freezing engine.
    const tp = this.body.translation();
    this.ice = terrain.ice(tp.x, tp.z);
    const iceK = this.ice * (1 - this.spikeShield); // how much the ice actually affects you
    if (terrain.iceLevel != null && !this.wrecked && (terrain.coldEverywhere || this.ice > 0.05 || this.cold > 0)) {
      const C = S.cold;
      const sp = Math.hypot(this.body.linvel().x, this.body.linvel().z);
      const freezing = terrain.coldEverywhere || this.ice > 0.05 ? 1 : 0; // (off the ice in the Throne: it only thaws)
      this.cold += C.buildup * freezing * (1 - this.heatShieldCold) * dt - C.warmup * Math.max(1 - freezing, Math.min(1, sp / this.stats.topSpeed)) * dt;
      this.cold = THREE.MathUtils.clamp(this.cold, 0, 1);
    } else this.cold = 0;
    const topSpeed = this.stats.topSpeed * (1 - this.cold * S.cold.topSpeed);
    const power = this.stats.enginePower * (1 - this.cold * S.cold.power) * (1 - iceK * (1 - S.ice.traction));
    // Nose-heavy = understeer (turns less); tail-heavy = oversteer (rear grip drops).
    const bal = this.stats.balance * S.build.balanceEffect;
    const balTurn = bal > 0 ? 1 - 0.3 * bal : 1 - 0.1 * bal;
    const balGrip = bal < 0 ? 1 + 0.35 * bal : 1;
    const t = this.body.translation();
    const r = this.body.rotation();
    const lv = this.body.linvel();
    _q.set(r.x, r.y, r.z, r.w);
    _fwd.set(0, 0, 1).applyQuaternion(_q).setY(0).normalize();
    _right.crossVectors(_fwd, UP); // points to the car's right
    _v.set(lv.x, lv.y, lv.z);

    let vf = _v.dot(_fwd);
    let vs = _v.dot(_right);

    // Safety net: the car must never tip over. If anything ever nudged it
    // off level, snap it back upright (keeping the direction it faces).
    if (Math.abs(r.x) > 1e-4 || Math.abs(r.z) > 1e-4) {
      const yaw = Math.atan2(_fwd.x, _fwd.z);
      this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
      const av = this.body.angvel();
      this.body.setAngvel({ x: 0, y: av.y, z: 0 }, true);
    }

    // Are the wheels touching something? Check under the middle AND under
    // each wheel, so a car half on a rock still has grip and can drive off.
    let hit = false, lava = 0;
    for (const [wx, wz] of WHEEL_SPOTS) {
      const ox = t.x + _right.x * -wx + _fwd.x * wz, oz = t.z + _right.z * -wx + _fwd.z * wz;
      if (this.hazards?.lavaAt(ox, oz)) lava++;
      if (hit) continue;
      this.groundRay.origin = { x: ox, y: t.y, z: oz };
      if (this.world.castRay(this.groundRay, CAR_DIMENSIONS.halfHeight + 0.35, true, undefined, undefined, undefined, this.body)) hit = true;
    }
    this.onLava = lava / WHEEL_SPOTS.length;
    // Resting on something (not rising or falling) also counts as grounded.
    this.restingSteps = Math.abs(lv.y) < 0.4 ? (this.restingSteps || 0) + 1 : 0;
    const onHill = t.y - CAR_DIMENSIONS.halfHeight <= terrain.height(t.x, t.z) + 0.15;
    this.grounded = hit || onHill || this.restingSteps > 20;
    // Water: wade, float (Pontoons) or sink to the bottom.
    const depth = terrain.depth(t.x, t.z);
    this.water = depth < 0.05 ? 'dry' : depth < S.water.deep ? 'shallow' : this.floatShield >= 1 ? 'float' : 'sink';
    if (this.water === 'float' && t.y <= this.#restHeight(t.x, t.z) + 0.15) this.grounded = true; // (riding the water)
    // Blood-mud: grabs heavy builds (Mud Tires help).
    this.mud = terrain.mud(t.x, t.z);
    if (this.mud > 0.05) {
      const M = S.mud;
      const heavy = THREE.MathUtils.clamp((mass - M.lightMass) / (M.heavyMass - M.lightMass), 0, 1);
      this.stuck = this.mud * heavy * (1 - this.mudShield);
    } else this.stuck = 0;
    if (this.stuck > 0 && t.y <= this.#restHeight(t.x, t.z) + 0.2) this.grounded = true; // (sunk in, still touching)

    // Smooth steering input (no instant full lock)
    const steerTarget = input.steer;
    const steerStep = S.steering.steerSpeed * dt;
    this.steer += THREE.MathUtils.clamp(steerTarget - this.steer, -steerStep, steerStep);

    this.throttle = input.throttle;
    this.handbrake = input.handbrake;
    const weightFactor = Math.pow(S.steering.referenceMass / mass, S.steering.weightTurnPenalty);
    const prevVf = vf;

    if (this.grounded) {
      // ---------- Forward / backward ----------
      const g = S.car.gravity;
      const th = this.throttle;
      const brakeDv = (S.car.brakePower / mass) * dt * (1 - iceK * (1 - S.ice.brake));
      if (th > 0) {
        if (vf < -0.5) vf = approach(vf, 0, brakeDv);
        else {
          const r = Math.min(Math.max(vf, 0) / topSpeed, 1);
          vf += (power * (1 - r * r) / mass) * dt;
        }
      } else if (th < 0) {
        if (vf > 0.5) vf = approach(vf, 0, brakeDv);
        else {
          const r = Math.min(Math.max(-vf, 0) / S.car.reverseSpeed, 1);
          vf -= (power * 0.7 * (1 - r * r) / mass) * dt;
        }
      } else {
        // Coasting: engine braking, plus a tiny constant so the car fully stops.
        vf = approach(vf, 0, (Math.abs(vf) * S.car.coastSlowdown + 0.6) * dt * (1 - iceK * (1 - S.ice.coast)));
      }
      // Rolling resistance grows with weight (heavy builds lose top speed).
      vf = approach(vf, 0, S.car.rollingResistance * g * (mass / S.steering.referenceMass) * dt);
      if (this.handbrake) vf = approach(vf, 0, Math.abs(vf) * S.grip.handbrakeDrag * dt + 2 * dt);
      // Hills: uphill slows you down, downhill speeds you up. Too steep for
      // your tires (treads climb much steeper) and you slide back down.
      let slideX = 0, slideZ = 0;
      this.slipping = 0;
      if (!terrain.flat && this.water !== 'float') {
        const g = terrain.gradient(t.x, t.z);
        const along = g.x * _fwd.x + g.z * _fwd.z; // rise per meter, going forward
        vf -= S.car.gravity * (along / Math.sqrt(1 + along * along)) * S.slopes.pull * dt;
        const gl = Math.hypot(g.x, g.z);
        const steep = Math.atan(gl);
        const maxClimb = THREE.MathUtils.degToRad(this.build.tier.maxClimb ?? 20);
        if (steep > maxClimb && gl > 1e-4) {
          this.slipping = Math.min(1, (steep - maxClimb) / 0.12);
          if (along > 0 && vf > 0) vf = approach(vf, 0, (power / mass) * 1.3 * this.slipping * dt); // wheels spin
          const k = S.car.gravity * Math.sin(steep) * S.slopes.slide * this.slipping * dt;
          slideX = (-g.x / gl) * k; slideZ = (-g.z / gl) * k;
        }
      }
      // Water slows you: wading, paddling on Pontoons, or crawling along the bottom.
      if (this.water !== 'dry') {
        const W = S.water;
        const cap = topSpeed * (this.water === 'shallow' ? W.shallowSpeed : this.water === 'float' ? W.floatSpeed : W.sinkSpeed);
        if (Math.abs(vf) > cap) vf = approach(vf, Math.sign(vf) * cap, 25 * dt);
      }
      // Blood-mud: the heavier you are, the slower you get.
      if (this.mud > 0.05) {
        const M = S.mud;
        const k = (1 - this.mud * M.drag * (1 - this.mudShield)) * THREE.MathUtils.lerp(1, M.stuckSpeed, this.stuck);
        const cap = topSpeed * k;
        if (Math.abs(vf) > cap) vf = approach(vf, Math.sign(vf) * cap, 20 * dt);
      }
      // Lava is thick: it bogs you down (Hover Fans blow it away).
      if (this.onLava > 0) {
        const cap = topSpeed * THREE.MathUtils.lerp(S.lava.speedFactor, 1, this.fanShield);
        if (Math.abs(vf) > cap) vf = approach(vf, Math.sign(vf) * cap, 30 * this.onLava * dt);
      }

      // ---------- Sideways grip ----------
      const T = this.build.tier; // treads grip much harder than tires
      const grip = S.grip.tireGrip * balGrip * T.grip * (this.handbrake ? S.grip.handbrakeGrip : 1) * (this.water === 'float' ? S.water.floatGrip : 1) * (this.mud > 0.05 ? THREE.MathUtils.lerp(1, S.mud.grip, this.mud) : 1) * THREE.MathUtils.lerp(1, S.ice.grip, iceK);
      const maxDv = grip * dt;
      const correction = THREE.MathUtils.clamp(-vs, -maxDv, maxDv);
      vs += correction;
      // While sliding, turn some of the lost sideways speed into forward speed
      // so drifts keep their momentum instead of scrubbing to a halt.
      if (Math.abs(vs) > 0.5 && vf > 1 && vf < topSpeed) {
        vf += Math.abs(correction) * S.grip.driftCarry;
      }

      // ---------- Steering (spin) ----------
      // Treads can spin on the spot; wheels need to be rolling to turn.
      const lowSpeed = T.turnInPlace ? 1 : Math.min(Math.hypot(vf, vs) / S.steering.fullSteerSpeed, 1);
      const highSpeed = 1 - S.steering.highSpeedReduction * Math.min(Math.hypot(vf, vs) / topSpeed, 1);
      const dir = vf >= -0.3 ? 1 : -1; // steering flips when reversing, like a real car
      const hbBoost = this.handbrake ? 1.3 : 1;
      // When the car is already sliding a lot, the tires can't turn it as hard.
      // This keeps drifts from turning into spin-outs.
      const slideLimit = this.handbrake ? 1 : 1 - Math.min(Math.abs(vs) / 25, 0.5);
      const targetYaw = -this.steer * S.steering.turnRate * lowSpeed * highSpeed * weightFactor * dir * hbBoost * slideLimit * balTurn * T.turn;
      const av = this.body.angvel();
      const resp = 1 - Math.exp(-10 * weightFactor * dt);
      const yaw = av.y + (targetYaw - av.y) * resp;
      this.body.setAngvel({ x: 0, y: yaw, z: 0 }, true);

      _v.copy(_fwd).multiplyScalar(vf).addScaledVector(_right, vs);
      this.body.setLinvel({ x: _v.x + slideX, y: lv.y, z: _v.z + slideZ }, true);
    } else if (this.stats.jets && !this.wrecked) {
      // In the air with Jump Jets: thrust, lift and air steering.
      const J = S.jets, n = this.stats.jets;
      const push = this.throttle > 0 ? J.thrust * n * dt : 0;
      this.body.setLinvel({ x: lv.x + _fwd.x * push, y: lv.y + S.car.gravity * Math.min(0.6, J.lift * n) * dt, z: lv.z + _fwd.z * push }, true);
      this.body.setAngvel({ x: 0, y: -this.steer * J.steer * Math.min(2, n) , z: 0 }, true);
      this.jetsFiring = this.throttle > 0;
    }
    if (this.grounded || !this.stats.jets) this.jetsFiring = false;
    // Harpy Wings: glide down instead of dropping like a rock.
    if (!this.grounded && this.stats.glide && !this.wrecked) {
      const v = this.body.linvel();
      if (v.y < -this.stats.glide) this.body.setLinvel({ x: v.x, y: -this.stats.glide, z: v.z }, true);
    }
    // Self-repair (Bog Heart, Devil's Contract): everything still attached heals.
    if (this.stats.regen && !this.wrecked && (this.regenT = (this.regenT || 0) + dt) > 0.25) { this.#regen(this.stats.regen * this.regenT); this.regenT = 0; }

    this.forwardSpeed = vf;
    this.sidewaysSpeed = vs;
    this.speed = Math.hypot(vf, vs);
    this.longAccel = (vf - prevVf) / dt;
    this.yawRate = this.body.angvel().y;
    this.drifting = this.grounded && Math.abs(vs) > S.grip.driftThreshold;
    this.#updateFire(dt);
    this.#updateFlood(dt);
    const after = this.body.linvel();
    this.vBefore.set(after.x, after.y, after.z); // to spot crashes after the physics step
  }

  // After physics step: remember where we were and where we are now.
  capture() {
    this.prevPos.copy(this.currPos);
    this.prevRot.copy(this.currRot);
    const t = this.body.translation();
    const r = this.body.rotation();
    this.currPos.set(t.x, t.y, t.z);
    this.currRot.set(r.x, r.y, r.z, r.w);
  }

  // A sudden change in speed (e.g. plowing through a demon).
  nudge(dx, dz) {
    const v = this.body.linvel();
    this.body.setLinvel({ x: v.x + dx, y: v.y, z: v.z + dz }, true);
  }

  // Back in one piece with your last garage build. Spare parts you were
  // carrying stay in your stock.
  // Wrecked = start the whole run over: a complete stock car (every body
  // piece back), no bolted-on parts, and just the starting kit in stock.
  // keepBuild: back with whatever was still bolted on when you crashed, all
  // repaired. Parts and body sections you lost STAY lost. Otherwise: the
  // stock car and the starting kit.
  respawn(keepBuild = false) {
    if (keepBuild) this.build.load(this.build.snapshot()); // (load repairs everything)
    else this.build.load({ parts: [], missing: [], inventory: { ...SETTINGS.build.startingKit } });
    this.savedBuild = this.build.snapshot();
    this.build.save();
    this.wrecked = false;
    this.burns.clear();
    this.cold = 0;
    this.applyBuild();
    this.reset(true);
  }

  // Put the car back upright at the start (or where it is), stopped.
  reset(toSpawn = false) {
    const p = toSpawn ? this.spawn : this.currPos;
    this.body.setTranslation({ x: p.x, y: terrain.height(p.x, p.z) + 1, z: p.z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (toSpawn) this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.vBefore.set(0, 0, 0);
    this.capture();
    this.capture();
  }

  // Runs every rendered frame. alpha = how far we are between physics steps.
  render(alpha, dt, aimPoint) {
    const S = SETTINGS;
    const root = this.model.root;
    root.position.lerpVectors(this.prevPos, this.currPos, alpha);
    root.quaternion.slerpQuaternions(this.prevRot, this.currRot, alpha);
    // Lean the whole model with the hill under it (physics stays level).
    if (!terrain.flat) {
      const g = terrain.gradient(root.position.x, root.position.z);
      _v.set(-g.x, 1, -g.z).normalize();
      _q.setFromUnitVectors(UP, this.grounded && this.water !== 'float' ? _v : UP);
      this.tilt.slerp(_q, 1 - Math.exp(-10 * dt));
      root.quaternion.premultiply(this.tilt);
    }

    // --- Body lean (spring) ---
    const corner = THREE.MathUtils.clamp(this.yawRate * this.forwardSpeed / 30, -1, 1);
    const rollTarget = corner * THREE.MathUtils.degToRad(S.body.roll);
    const pitchTarget = -THREE.MathUtils.clamp(this.longAccel / 25, -1, 1) * THREE.MathUtils.degToRad(S.body.pitch);
    spring(this.roll, this.grounded ? rollTarget : 0, S.body.stiffness, dt);
    spring(this.pitch, this.grounded ? pitchTarget : 0, S.body.stiffness, dt);

    // --- Suspension: bounce on landing, little bumps at speed, engine shake at idle ---
    this.clock += dt;
    if (this.grounded && !this.wasGrounded) this.heave.v -= Math.min(6, Math.abs(this.vBefore.y) * 0.6 + 1.5);
    this.wasGrounded = this.grounded;
    if (this.grounded && this.speed > 5 && Math.random() < dt * this.speed * 0.15) this.heave.v += (Math.random() - 0.5) * 0.8;
    spring(this.heave, 0, 9, dt);
    const idle = this.speed < 1.5 && !this.wrecked ? 1 : 0;
    const rumble = Math.sin(this.clock * 70) * 0.006 * idle;
    this.model.body.position.y = THREE.MathUtils.clamp(this.heave.x, -0.15, 0.12) + rumble;
    const bob = this.water === 'float' ? 1 : 0; // bobbing on the water
    this.model.body.position.y += Math.sin(this.clock * 2.1) * 0.06 * bob;
    this.model.body.rotation.set(this.pitch.x + rumble * 0.4 + Math.sin(this.clock * 1.7) * 0.025 * bob, 0,
      this.roll.x + Math.sin(this.clock * 53) * 0.004 * idle + Math.sin(this.clock * 1.3) * 0.04 * bob);

    // --- Brake lights flare when braking; exhaust backfires when you lift off ---
    this.braking = !this.wrecked && ((this.throttle < 0 && this.forwardSpeed > 0.5) || (this.handbrake && this.speed > 2));
    const L = carLightMaterials();
    L.tail.emissiveIntensity += ((this.braking ? 4 : 1.2) - L.tail.emissiveIntensity) * Math.min(1, dt * 15);
    if (this.lastThrottle > 0 && this.throttle <= 0 && this.forwardSpeed > 14 && Math.random() < 0.7) this.backfire = 0.25;
    this.lastThrottle = this.throttle;
    this.backfire = Math.max(0, this.backfire - dt);

    // --- Wheels: spin with speed, front wheels turn with steering ---
    this.wheelSpin += (this.forwardSpeed / CAR_DIMENSIONS.wheelRadius) * dt;
    for (const w of this.model.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      if (w.front) w.steer.rotation.y = -this.steer * 0.5;
    }

    // --- Every gun aims at the mouse point ---
    const k = 1 - Math.exp(-S.turret.turnSpeed * dt);
    for (const t of this.turrets) {
      const tp = t.parts;
      if (aimPoint) {
        const local = tp.yaw.parent.worldToLocal(_aim.copy(aimPoint));
        const targetYaw = Math.atan2(local.x, local.z);
        const targetPitch = THREE.MathUtils.clamp(Math.atan2(local.y + 0.4, Math.hypot(local.x, local.z)), -0.25, 0.6);
        t.yaw += wrapAngle(targetYaw - t.yaw) * k;
        t.pitch += (targetPitch - t.pitch) * k;
      }
      tp.yaw.rotation.y = t.yaw;
      tp.pitch.rotation.x = -t.pitch;
      t.recoil = Math.max(0, t.recoil - dt * 6);
      tp.barrels.position.z = -t.recoil * t.recoilDist;
      if (tp.flash.visible) {
        tp.flash.material.opacity -= dt * 20;
        if (tp.flash.material.opacity <= 0) tp.flash.visible = false;
      }
    }

    // --- Saw blades spin, tread rollers roll ---
    for (const s of this.saws) s.rotation.z += dt * 25;
    for (const f of this.fans) f.rotation.y += dt * 30;
    for (const f of this.jetFlames) { f.visible = !!this.jetsFiring; f.scale.y = 0.8 + Math.random() * 0.5; }
    for (const t of this.model.treads) if (t.group.visible) for (const r of t.rollers) r.rotation.x = this.wheelSpin;

    // --- Booster flames flicker when on the gas ---
    const on = this.throttle > 0 && !this.wrecked;
    for (const f of this.boosterFlames) {
      f.visible = on;
      f.scale.set(1, 0.7 + Math.random() * 0.6, 1);
    }
  }

  // Teleporter field: mend every piece a bit (rate = fraction of full hp
  // per second) and put out fires. Returns true while still mending.
  healStep(dt, rate = 0.4) {
    let mending = false;
    for (const [id, hp] of Object.entries(this.build.sectionHp)) {
      const max = this.build.sectionMaxHp(id);
      if (this.build.missing.has(id) || hp >= max) continue;
      this.build.sectionHp[id] = Math.min(max, hp + max * rate * dt);
      mending = true;
    }
    for (const p of this.build.list()) {
      const max = pieceStats(p.type).hp;
      if (p.hp >= max) continue;
      p.hp = Math.min(max, p.hp + max * rate * dt);
      mending = true;
    }
    this.burns.clear();
    this.cold = Math.max(0, this.cold - dt * 0.5); // (the field thaws you out)
    if (mending) this.#refreshAllTints();
    return mending;
  }

  // World positions of the exhaust pipes (none if the tail fell off).
  exhaustPoints() {
    if (this.build.missing.has('tail')) return [];
    return [-0.45, 0.45].map((x) => this.model.body.localToWorld(new THREE.Vector3(x, -0.1, -2.5)));
  }

  // Muzzle flash + recoil on one gun.
  fireVisual(t) {
    t.recoil = 1;
    const f = t.parts.flash;
    f.visible = true;
    f.material.opacity = 0.95;
    f.rotation.z = Math.random() * Math.PI;
  }

  get position() { return this.model.root.position; }
  get heading() { return _fwd.set(0, 0, 1).applyQuaternion(this.model.root.quaternion).setY(0).normalize(); }
  muzzleWorld(t) { return t.parts.muzzle.getWorldPosition(new THREE.Vector3()); }
}

const WRECKED_INPUT = { throttle: 0, steer: 0, handbrake: true };
// Where to check for ground under the car: middle + the four wheels (x, z).
const WHEEL_SPOTS = [[0, 0], [0.95, 1.35], [-0.95, 1.35], [0.95, -1.35], [-0.95, -1.35]];

function approach(v, target, step) {
  return v > target ? Math.max(v - step, target) : Math.min(v + step, target);
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// A slightly bouncy spring for the body wobble.
function spring(s, target, stiffness, dt) {
  const k = stiffness * stiffness;
  const damping = 2 * stiffness * 0.45; // < 1 means it overshoots a little
  s.v += ((target - s.x) * k - s.v * damping) * dt;
  s.x += s.v * dt;
}
