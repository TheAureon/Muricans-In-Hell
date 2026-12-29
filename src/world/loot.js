// LOOT CRATES: supply crates with random loot. Four rarities:
//   COMMON (gray) · RARE (blue) · EPIC (purple) · LEGENDARY (gold)
// Some lie around each region (a new one turns up somewhere a while after
// you open one). Demons sometimes drop one when they die (big ones more
// often), bounties always drop an EPIC or better, bosses a LEGENDARY.
// Drive into a crate to smash it open. What's inside is random:
// souls, spare parts, repairs, a free part unlock, a paint job, or (the
// big one) a copy of a boss part you've salvaged.
import * as THREE from 'three';
import { SETTINGS } from '../settings.js';
import { REGIONS } from '../regions/index.js';
import { terrain } from './terrain.js';
import { pieceInfo } from '../vehicle/build.js';
import { PAINTS } from '../vehicle/paint.js';

export const RARITIES = ['common', 'rare', 'epic', 'legendary'];
export const RARITY = {
  common:    { name: 'COMMON',    color: 0xc8c8c8, css: '#d8d8d8', size: 0.9 },
  rare:      { name: 'RARE',      color: 0x3a9cff, css: '#4aa8ff', size: 1.0 },
  epic:      { name: 'EPIC',      color: 0xb050ff, css: '#c070ff', size: 1.1 },
  legendary: { name: 'LEGENDARY', color: 0xffb820, css: '#ffc830', size: 1.35 },
};
const OPEN_RADIUS = 3.6;
const BOSS_PARTS = () => Object.entries(SETTINGS.shop).filter(([, s]) => s.unlock === 'boss').map(([t]) => t);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Roll a rarity from a weights table, never below `min`.
export function rollRarity(weights, min = 'common') {
  const from = RARITIES.indexOf(min);
  const list = RARITIES.slice(from);
  let total = 0;
  for (const r of list) total += weights[r];
  let x = Math.random() * total;
  for (const r of list) if ((x -= weights[r]) < 0) return r;
  return list[list.length - 1];
}

export class Loot {
  // fx: { hud, audio, radio, jobs, souls, paints, progress, gore, lighting, chase, popups, onPaint }
  constructor(scene, region, fx) {
    this.scene = scene;
    this.region = region;
    this.fx = fx;
    this.crates = [];
    this.respawns = [];   // timers for world crates that were opened
    this.time = 0;
    this.scale = 1 + Math.max(0, REGIONS.indexOf(region)) * 0.25; // (more souls in later regions)
    // Shared looks
    this.boxGeo = new THREE.BoxGeometry(1, 0.8, 0.8);
    this.bandGeo = new THREE.BoxGeometry(1.04, 0.84, 0.12);
    this.lidGeo = new THREE.BoxGeometry(1.06, 0.1, 0.86);
    this.beamGeo = new THREE.CylinderGeometry(0.15, 0.5, 14, 6, 1, true);
    this.beamGeo.translate(0, 7, 0);
    this.wood = new THREE.MeshStandardMaterial({ color: 0x3a3330, roughness: 0.55, metalness: 0.5, flatShading: true }); // (a steel ammo crate)
    this.cornerGeo = new THREE.BoxGeometry(0.2, 0.86, 0.2);
    this.haloGeo = new THREE.RingGeometry(1.1, 1.35, 32);
    this.haloGeo.rotateX(-Math.PI / 2);
    // A soft glow behind the crate (a sprite that always faces you).
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#ffffffff'); grad.addColorStop(0.3, '#ffffff70'); grad.addColorStop(1, '#ffffff00');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    this.glowTex = new THREE.CanvasTexture(cv);
    this.mats = {};
    for (const r of RARITIES) {
      const c = RARITY[r].color;
      this.mats[r] = {
        band: new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.4, flatShading: true }),
        beam: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: r === 'legendary' ? 0.45 : 0.28, depthWrite: false, side: THREE.DoubleSide }),
        halo: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
        glow: new THREE.SpriteMaterial({ map: this.glowTex, color: c, transparent: true, opacity: r === 'common' ? 0.35 : 0.7, depthWrite: false, blending: THREE.AdditiveBlending }),
      };
    }
    for (let i = 0; i < SETTINGS.loot.worldCrates; i++) {
      const at = this.#spot(null);
      if (at) this.#make(at, rollRarity(SETTINGS.loot.weights.world), { world: true });
    }
  }

  // Drop a crate where a demon died (or a bounty, boss, event...).
  // min = the lowest rarity it can be.
  drop(pos, { min = 'common', weights = SETTINGS.loot.weights.drop } = {}) {
    const c = this.#make({ x: pos.x, z: pos.z }, rollRarity(weights, min), { life: SETTINGS.loot.dropLife });
    c.group.position.y = pos.y + 1.5; // (pops up out of the body, then falls)
    c.vy = 6;
    return c;
  }

  // A demon died: maybe it drops a crate.
  maybeDrop(d) {
    const L = SETTINGS.loot;
    if (Math.random() < (d.def.heavy ? L.dropChance.heavy : L.dropChance.normal)) this.drop(d.pos);
  }

  // A random spot for a world crate: solid ground, away from the base, the
  // boss arena and (if given) the car.
  #spot(carPos) {
    const R = this.region, half = R.terrain.size / 2 - 60;
    for (let tries = 0; tries < 400; tries++) {
      const x = (Math.random() * 2 - 1) * half, z = (Math.random() * 2 - 1) * half;
      if (Math.hypot(x, z) < 120) continue;
      if (carPos && Math.hypot(x - carPos.x, z - carPos.z) < 200) continue;
      if (!terrain.spawnable(x, z) || (terrain.depth?.(x, z) || 0) > 0.3 || (terrain.mud?.(x, z) || 0) > 0.3) continue;
      if (R.boss && Math.hypot(x - R.boss.arena.x, z - R.boss.arena.z) < R.boss.arena.radius + 30) continue;
      if (R.base && Math.abs(x - R.base.x) < R.base.half + 30 && Math.abs(z - R.base.z) < R.base.half + 30) continue;
      return { x, z };
    }
    return null;
  }

  #make(at, rarity, { world = false, life = Infinity } = {}) {
    const m = this.mats[rarity];
    const group = new THREE.Group();
    const box = new THREE.Mesh(this.boxGeo, this.wood);
    const b1 = new THREE.Mesh(this.bandGeo, m.band); b1.position.z = 0.22;
    const b2 = new THREE.Mesh(this.bandGeo, m.band); b2.position.z = -0.22;
    const lid = new THREE.Mesh(this.lidGeo, m.band); lid.position.y = 0.42;
    for (const o of [box, b1, b2, lid]) { o.castShadow = true; group.add(o); }
    for (const [x, z] of [[-0.48, -0.38], [0.48, -0.38], [-0.48, 0.38], [0.48, 0.38]]) { // steel corners
      const k = new THREE.Mesh(this.cornerGeo, this.wood); k.position.set(x, 0, z); group.add(k);
    }
    const glow = new THREE.Sprite(m.glow);
    glow.scale.setScalar(rarity === 'legendary' ? 4.5 : 3);
    glow.renderOrder = 2;
    group.add(glow);
    group.scale.setScalar(RARITY[rarity].size * 1.4);
    const beam = new THREE.Mesh(this.beamGeo, m.beam);
    const halo = new THREE.Mesh(this.haloGeo, m.halo);
    beam.add(halo);
    halo.position.y = 0.08;
    group.position.set(at.x, terrain.height(at.x, at.z) + 0.6, at.z);
    beam.position.set(at.x, terrain.height(at.x, at.z), at.z);
    this.scene.add(group, beam);
    const c = { group, beam, halo, rarity, world, life, vy: 0, landed: true, phase: Math.random() * 6 };
    this.crates.push(c);
    return c;
  }

  #remove(c) {
    this.scene.remove(c.group, c.beam);
    this.crates.splice(this.crates.indexOf(c), 1);
  }

  update(dt, car, playing) {
    this.time += dt;
    for (const r of [...this.respawns]) {
      if ((r.t -= dt) > 0) continue;
      this.respawns.splice(this.respawns.indexOf(r), 1);
      const at = this.#spot(car.currPos);
      if (at) this.#make(at, rollRarity(SETTINGS.loot.weights.world), { world: true });
    }
    const p = car.currPos;
    for (const c of [...this.crates]) {
      const g = c.group;
      const floor = terrain.height(g.position.x, g.position.z) + 0.6;
      if (c.vy || g.position.y > floor + 0.05) { // (falling)
        c.vy -= 22 * dt;
        g.position.y += c.vy * dt;
        if (g.position.y <= floor) { g.position.y = floor; c.vy = 0; }
      } else g.position.y = floor + Math.sin(this.time * 2 + c.phase) * 0.12;
      g.rotation.y += dt * (c.rarity === 'legendary' ? 1.6 : 0.7);
      c.beam.position.set(g.position.x, floor - 0.6, g.position.z);
      const pulse = 1 + Math.sin(this.time * 3 + c.phase) * 0.12;
      c.halo.scale.setScalar(RARITY[c.rarity].size * pulse);
      c.halo.rotation.y += dt;
      // Dropped crates don't last forever (they blink before they go).
      if ((c.life -= dt) <= 0) { this.#remove(c); continue; }
      const blink = c.life < 10 && Math.sin(this.time * 18) < 0;
      g.visible = c.beam.visible = !blink;
      if (playing && !car.wrecked && Math.hypot(p.x - g.position.x, p.z - g.position.z) < OPEN_RADIUS * RARITY[c.rarity].size
          && Math.abs(p.y - g.position.y) < 4) this.#open(c, car);
    }
  }

  // Smash it open and hand out what's inside.
  #open(c, car) {
    const fx = this.fx, R = RARITY[c.rarity], pos = c.group.position.clone();
    this.#remove(c);
    if (c.world) this.respawns.push({ t: SETTINGS.loot.respawnTime });
    fx.gore.explode(pos, new THREE.Vector3(car.vBefore.x * 0.4, 6, car.vBefore.z * 0.4), [0x7a5530, 0x5a3a20, R.color], 0.9);
    fx.audio.hit();
    fx.audio.chime();
    fx.lighting?.flash(pos, c.rarity === 'legendary' ? 2.5 : c.rarity === 'epic' ? 1.4 : 0.6);
    if (c.rarity === 'legendary') { fx.chase?.addShake(0.5); fx.audio.fanfare?.(); fx.hud.flash?.('#ffc830', 0.45); }
    else if (c.rarity === 'epic') { fx.audio.fanfare?.(); fx.hud.flash?.('#c070ff', 0.25); }

    const items = this.#roll(c.rarity, car);
    fx.popups?.add(pos.clone().setY(pos.y + 1.5), `${R.name}!`, { color: R.css, size: c.rarity === 'common' ? 24 : c.rarity === 'rare' ? 30 : 40, life: 1.6, rise: 3.5 });
    const text = items.join(' · ');
    if (c.rarity === 'epic' || c.rarity === 'legendary') fx.hud.banner(`${R.name} CRATE`, text, 6);
    else fx.hud.toast(`${R.name} crate: ${text}`);
    car.build.save();
    fx.jobs.emit('crate', { rarity: c.rarity });
    if (!this.toldAbout) { this.toldAbout = true; fx.radio.say?.('firstCrate'); }
  }

  // What's in the crate. Returns lines of text to show.
  #roll(rarity, car) {
    const fx = this.fx, out = [];
    const [lo, hi] = SETTINGS.loot.souls[rarity];
    const souls = Math.round(rnd(lo, hi) * this.scale / 5) * 5;
    const giveSouls = (n) => { fx.souls.burst(car.currPos.clone().setY(car.currPos.y + 2), n); out.push(`+${n} souls`); };
    const shop = Object.entries(SETTINGS.shop).filter(([, s]) => s.unlock !== 'boss');
    const owned = shop.filter(([t]) => fx.progress.isUnlocked(t)).map(([t]) => t);
    const locked = shop.filter(([t]) => !fx.progress.isUnlocked(t)).map(([t]) => t);
    const giveParts = (n, from = owned) => {
      const t = pick(from);
      car.build.give(t, n);
      const info = pieceInfo(t);
      out.push(`${info.icon} ${n}× ${info.name}`);
    };
    const repair = (all) => { car.heal(all ? 1e6 : 60); out.push(all ? '🔧 full repair' : '🔧 patched up'); };
    const damaged = car.cabinFrac < 0.9 || car.build.missing.size > 0;

    switch (rarity) {
      case 'common': {
        const r = Math.random();
        if (r < 0.5) giveSouls(souls);
        else if (r < 0.75 && damaged) { repair(false); giveSouls(Math.round(souls / 2)); }
        else giveParts(1 + (Math.random() < 0.4 ? 1 : 0));
        break;
      }
      case 'rare': {
        giveSouls(souls);
        if (Math.random() < 0.5) giveParts(2 + Math.floor(Math.random() * 2));
        else repair(true);
        break;
      }
      case 'epic': {
        giveSouls(souls);
        const r = Math.random();
        const paint = PAINTS.filter((p) => !p.secret && p.price > 0 && !fx.paints.has(p.id));
        if (r < 0.4 && locked.length) {
          const t = pick(locked);
          fx.progress.salvage(t);
          car.build.give(t, 2);
          const info = pieceInfo(t);
          out.push(`🔓 UNLOCKED ${info.icon} ${info.name} (+2)`);
        } else if (r < 0.65 && paint.length) {
          const p = pick(paint);
          fx.paints.give(p.id);
          fx.onPaint?.(p.id);
          out.push(`🎨 paint job: ${p.name}`);
        } else giveParts(3 + Math.floor(Math.random() * 3));
        break;
      }
      case 'legendary': {
        giveSouls(souls);
        const boss = BOSS_PARTS().filter((t) => fx.progress.unlocked.has(t) || fx.progress.creative);
        if (boss.length && Math.random() < 0.6) {
          const t = pick(boss);
          car.build.give(t, 1);
          const info = pieceInfo(t);
          out.push(`${info.icon} BOSS PART: ${info.name}`);
        } else if (locked.length) {
          const t = pick(locked);
          fx.progress.salvage(t);
          car.build.give(t, 3);
          const info = pieceInfo(t);
          out.push(`🔓 UNLOCKED ${info.icon} ${info.name} (+3)`);
        } else giveParts(6);
        repair(true);
        break;
      }
    }
    return out;
  }

  // Crates for the pointer / tests.
  get list() { return this.crates; }

  clearDrops() { for (const c of [...this.crates]) if (!c.world) this.#remove(c); }
}
