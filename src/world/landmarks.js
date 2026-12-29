// LANDMARKS: things that make Hell look lived-in (by Infernal Petroleum).
// Scattered over every region, away from the start (and the race course):
//   OIL DERRICKS   tall steel towers with a gas flare burning on top
//   PUMPJACKS      nodding oil pumps (they move!)
//   PIPELINES      raised pipes on stilts between the derricks (drive under)
//   BILLBOARDS     company signs ("WE DRILL DEEPER")
//   BARREL FIRES   burning oil barrels
//   SMOKE          dark plumes rising from the flares and fires
//   GROUND CRACKS  glowing cracks in the ground (the region's glow color)
//   SCORCH MARKS   dark burnt patches
// Indoor / mirror-ceiling regions skip the tall stuff. Everything is drawn
// in a handful of batches, so it's cheap. Placement is the same every time.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { terrain } from './terrain.js';
import { makeRandom } from '../core/random.js';
import { litMaterial } from '../core/graphics.js';

const UP = new THREE.Vector3(0, 1, 0);
const FAR_FROM_START = 620; // big things stay out of the start area and Buck's race course

// A beam (thin box) from a to b.
function beam(a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.BoxGeometry(r, len, r);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function derrickGeometry() {
  const parts = [], H = 22, base = 3, top = 0.9;
  const corner = (sx, sz, y) => { const w = base + (top - base) * (y / H); return v(sx * w, y, sz * w); };
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of C) parts.push(beam(corner(sx, sz, 0), corner(sx, sz, H), 0.32));
  const levels = [0.4, 5, 10, 14.5, 18.5, H];
  for (let l = 0; l < levels.length; l++) {
    for (let i = 0; i < 4; i++) {
      const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
      parts.push(beam(corner(ax, az, levels[l]), corner(bx, bz, levels[l]), 0.18));
      if (l < levels.length - 1) parts.push(beam(corner(ax, az, levels[l]), corner(bx, bz, levels[l + 1]), 0.12)); // diagonal brace
    }
  }
  parts.push(new THREE.BoxGeometry(3.2, 0.3, 3.2).translate(0, H, 0)); // crow's nest
  parts.push(new THREE.BoxGeometry(1.2, 1.4, 1.2).translate(0, H + 0.85, 0)); // crown block
  parts.push(new THREE.BoxGeometry(8, 0.6, 8).translate(0, 0.3, 0)); // floor
  parts.push(new THREE.BoxGeometry(3, 2.6, 2.4).translate(5.2, 1.3, -2)); // doghouse
  // the flare stack beside it
  parts.push(new THREE.CylinderGeometry(0.28, 0.35, 14, 6).translate(7, 7, 3));
  parts.push(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 6).translate(7, 14, 3));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

function pumpjackBase() {
  return mergeGeometries([
    new THREE.BoxGeometry(1.6, 0.5, 7).translate(0, 0.25, 0),
    beam(v(-0.6, 0.5, 0.9), v(-0.15, 4.2, 0), 0.22), beam(v(0.6, 0.5, 0.9), v(0.15, 4.2, 0), 0.22), // samson post
    beam(v(-0.6, 0.5, -0.9), v(-0.15, 4.2, 0), 0.22), beam(v(0.6, 0.5, -0.9), v(0.15, 4.2, 0), 0.22),
    new THREE.BoxGeometry(1.4, 1.2, 1.6).translate(0, 1.1, -2.8), // gearbox
    new THREE.CylinderGeometry(0.12, 0.12, 3, 5).translate(0, 1.5, 3.4), // polished rod / wellhead
    new THREE.BoxGeometry(0.8, 0.8, 0.8).translate(0, 0.4, 3.4),
  ].map((g) => g.toNonIndexed()));
}
function pumpjackBeam() { // pivots at its origin (top of the samson post)
  return mergeGeometries([
    new THREE.BoxGeometry(0.45, 0.55, 6.4).translate(0, 0, 0.4),
    new THREE.BoxGeometry(0.6, 1.8, 0.9).translate(0, -0.55, 3.8), // horse head
    new THREE.BoxGeometry(0.9, 1.4, 1.2).translate(0, -0.6, -2.9), // counterweight
  ].map((g) => g.toNonIndexed()));
}

function billboardTexture(lines, accent) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 224;
  const g = cv.getContext('2d');
  g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, 512, 224);
  g.fillStyle = accent; g.fillRect(0, 0, 512, 46); g.fillRect(0, 196, 512, 28);
  g.fillStyle = '#fff'; g.font = 'bold 30px Arial Black, Impact, sans-serif'; g.textAlign = 'center';
  g.fillText('INFERNAL PETROLEUM', 256, 35);
  g.fillStyle = '#1a1010';
  lines.forEach((l, i) => {
    let px = i ? 26 : 46;
    do g.font = `bold ${px}px Arial Black, Impact, sans-serif`; while (g.measureText(l).width > 470 && --px > 10); // (shrink to fit)
    g.fillText(l, 256, 100 + i * 44);
  });
  // grime
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(40,20,10,${Math.random() * 0.25})`; g.fillRect(Math.random() * 512, Math.random() * 224, 2 + Math.random() * 30, 1 + Math.random() * 6); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const SIGNS = [
  ['WE DRILL DEEPER', 'Proudly pumping since forever'],
  ['NOW HIRING', 'Damned souls welcome · no breaks'],
  ['SAFETY FIRST*', '*does not apply in Hell'],
  ['DAYS WITHOUT AN', 'INCIDENT:  0'],
  ['FUEL YOUR FURY', 'Premium brimstone blend'],
  ['TRESPASSERS', 'WILL BE REFINED'],
];

// Smoke: one big batch of soft dark puffs.
const SMOKE_MAX = 600;
function smokeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(0x231a18) }, scale: { value: 400 } }]),
    vertexShader: `
      attribute float size; attribute float alpha; varying float vAlpha; uniform float scale;
      #include <fog_pars_vertex>
      void main() {
        vAlpha = alpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / max(1.0, -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 color; varying float vAlpha;
      #include <fog_pars_fragment>
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(color, a);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true,
  });
}

export class Landmarks {
  // keepClear(x, z): true where scenery mustn't go (from createGround).
  constructor(scene, physics, region, keepClear) {
    this.scene = scene;
    this.time = 0;
    const p = region.palette;
    const rand = makeRandom(region.id.length * 31337 + 7);
    const half = region.terrain.size / 2 - 60;
    const tall = !region.indoor && !region.noSky;
    const { RAPIER, world } = physics;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const taken = []; // { x, z, r } spots already used
    const flat = (x, z, r) => {
      const h = terrain.height(x, z);
      return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => Math.abs(terrain.height(x + dx, z + dz) - h) < Math.max(1.2, r * (terrain.canyon ? 0.2 : 0.12)));
    };
    // Canyon regions: the canyon floor is the road, so big things stand up
    // on the cliff tops (on the skyline), and only small ones down by the walls.
    const canyon = terrain.canyon, plateauY = (region.canyon?.wall ?? 0) * 0.8;
    const onPlateau = (x, z) => !terrain.spawnable(x, z) && !canyon.pit(x, z) && terrain.height(x, z) > plateauY;
    const byWall = (x, z) => terrain.spawnable(x, z) && [[14, 0], [-14, 0], [0, 14], [0, -14]].some(([dx, dz]) => !terrain.spawnable(x + dx, z + dz));
    const placeable = (x, z, big) => !canyon ? true : big ? onPlateau(x, z) : byWall(x, z);
    const okAt = (x, z, r, far, big) => Math.hypot(x, z) > far && !keepClear(x, z) && placeable(x, z, big) && !terrain.wet(x, z, r)
      && terrain.mud(x, z) < 0.2 && terrain.depth(x, z) === 0 && flat(x, z, r) && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
    const spots = (n, r, far = FAR_FROM_START, spread = 0, big = true) => {
      const out = [];
      for (let tries = 0; tries < n * (canyon ? 400 : 60) && out.length < n; tries++) {
        const x = rand.range(-half, half), z = rand.range(-half, half);
        if (!okAt(x, z, r, canyon && big ? 150 : far, big)) continue;
        if (spread && out.some((o) => Math.hypot(o.x - x, o.z - z) < spread)) continue;
        out.push({ x, z, y: terrain.height(x, z), a: rand() * Math.PI * 2 });
        taken.push({ x, z, r });
      }
      return out;
    };
    const cyl = (x, y, z, h, r) => world.createCollider(RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z), body);
    const box = (x, y, z, hx, hy, hz, a) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y + hy, z)
      .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }), body);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    const at = (x, y, z, a, s = 1) => m4.compose(v(x, y, z), q.setFromAxisAngle(UP, a), sc.setScalar(s)).clone();
    const steel = litMaterial({ color: p.metal ?? 0x2e2826, flatShading: true, roughness: 0.7, metalness: 0.45 });
    const rust = litMaterial({ color: 0x5a3020, flatShading: true, roughness: 0.9 });
    const instanced = (geo, mat, mats, shadows = true) => {
      if (!mats.length) return null;
      const m = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach((mm, i) => m.setMatrixAt(i, mm));
      m.castShadow = m.receiveShadow = shadows;
      m.computeBoundingSphere();
      scene.add(m);
      return m;
    };
    const turn = (lx, lz, a) => [lx * Math.cos(a) + lz * Math.sin(a), -lx * Math.sin(a) + lz * Math.cos(a)];

    // Flames (flares and barrel fires): flickering cones, one batch.
    this.flames = [];
    this.smokers = []; // { x, y, z, rate, size, acc }

    // ---- Oil derricks + their flares ----
    const derricks = tall ? spots(12, 12, FAR_FROM_START, 380) : [];
    instanced(derrickGeometry(), steel, derricks.map((d) => at(d.x, d.y, d.z, d.a)));
    for (const d of derricks) {
      box(d.x, d.y, d.z, 3.2, 11, 3.2, d.a);
      const [fx, fz] = turn(7, 3, d.a);
      cyl(d.x + fx, d.y, d.z + fz, 14, 0.5);
      this.flames.push({ x: d.x + fx, y: d.y + 14.3, z: d.z + fz, s: 2.2, ph: rand() * 9 });
      this.smokers.push({ x: d.x + fx, y: d.y + 17, z: d.z + fz, rate: 5, size: 7, acc: 0 });
    }

    // ---- Pipelines between nearby derricks ----
    const sup = [], pipes = [];
    const pairs = [];
    for (const a of derricks) {
      const b = derricks.filter((o) => o !== a).sort((m, n) => Math.hypot(m.x - a.x, m.z - a.z) - Math.hypot(n.x - a.x, n.z - a.z))[0];
      if (b && Math.hypot(b.x - a.x, b.z - a.z) < 750 && !pairs.some(([m, n]) => (m === b && n === a))) pairs.push([a, b]);
    }
    for (const [a, b] of pairs) {
      const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(len / 18), ang = Math.atan2(b.x - a.x, b.z - a.z);
      let prev = null;
      for (let i = 1; i < n; i++) {
        const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        const ok = Math.hypot(x, z) > FAR_FROM_START - 100 && !keepClear(x, z) && placeable(x, z, true) && !terrain.wet(x, z, 2) && terrain.depth(x, z) === 0;
        if (!ok) { prev = null; continue; }
        const y = terrain.height(x, z);
        sup.push(at(x, y, z, ang));
        const [ox, oz] = turn(1.8, 0, ang);
        cyl(x + ox, y, z + oz, 5, 0.25); cyl(x - ox, y, z - oz, 5, 0.25);
        const top = v(x, y + 5.3, z);
        if (prev) {
          const d = new THREE.Vector3().subVectors(top, prev), L = d.length();
          for (const off of [-0.6, 0.6]) {
            const [px, pz] = turn(off, 0, ang);
            pipes.push(new THREE.Matrix4().compose(v((top.x + prev.x) / 2 + px, (top.y + prev.y) / 2, (top.z + prev.z) / 2 + pz),
              new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), v(1, L, 1)));
          }
        }
        prev = top;
      }
    }
    const supportGeo = mergeGeometries([beam(v(-1.8, 0, 0), v(-1.8, 5, 0), 0.35), beam(v(1.8, 0, 0), v(1.8, 5, 0), 0.35), beam(v(-2.2, 4.9, 0), v(2.2, 4.9, 0), 0.4)].map((g) => g.toNonIndexed()));
    instanced(supportGeo, steel, sup);
    instanced(new THREE.CylinderGeometry(0.42, 0.42, 1, 8), rust, pipes);

    // ---- Pumpjacks (the walking beams nod) ----
    const jacks = spots(tall ? 22 : 14, 6, FAR_FROM_START, 120);
    instanced(pumpjackBase(), steel, jacks.map((j) => at(j.x, j.y, j.z, j.a)));
    this.jacks = jacks.map((j) => ({ ...j, ph: rand() * 6, speed: 1.1 + rand() * 0.5 }));
    this.jackBeams = instanced(pumpjackBeam(), litMaterial({ color: p.accent ?? 0x8a2a18, flatShading: true, roughness: 0.6, metalness: 0.3 }), this.jacks.map((j) => at(j.x, j.y + 4.3, j.z, j.a)));
    for (const j of jacks) box(j.x, j.y, j.z, 1, 2, 3.8, j.a);

    // ---- Billboards ----
    const boards = spots(9, 8, FAR_FROM_START, 300);
    this.boards = boards;
    const accents = ['#b81818', '#1a1a1a', '#d06010'];
    const postGeo = mergeGeometries([beam(v(-3.6, 0, 0), v(-3.6, 9, 0), 0.4), beam(v(3.6, 0, 0), v(3.6, 9, 0), 0.4),
      new THREE.BoxGeometry(9.6, 4.6, 0.3).translate(0, 6.6, -0.2)].map((g) => g.toNonIndexed()));
    instanced(postGeo, steel, boards.map((b) => at(b.x, b.y, b.z, b.a)));
    const faceGeo = new THREE.PlaneGeometry(9.2, 4.2);
    boards.forEach((b, i) => {
      const tex = billboardTexture(SIGNS[i % SIGNS.length], accents[i % accents.length]);
      const face = new THREE.Mesh(faceGeo, litMaterial({ map: tex, roughness: 0.9, emissive: 0x2a2218, emissiveMap: tex }));
      face.position.set(b.x, b.y + 6.6, b.z).add(v(Math.sin(b.a) * 0.26, 0, Math.cos(b.a) * 0.26)); // (in front of the posts)
      face.rotation.y = b.a;
      face.castShadow = true;
      scene.add(face);
      const [ox, oz] = turn(3.6, 0, b.a);
      cyl(b.x + ox, b.y, b.z + oz, 9, 0.3); cyl(b.x - ox, b.y, b.z - oz, 9, 0.3);
    });

    // ---- Burning oil barrels ----
    const fires = spots(36, 3, 260, 60, false);
    const barrelGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.2, 8).translate(0, 0.6, 0);
    const barrels = [];
    for (const f of fires) {
      for (let k = 0; k < 3; k++) {
        const [bx, bz] = turn(Math.cos(k * 2.1) * 0.9, Math.sin(k * 2.1) * 0.9, f.a);
        const tip = k === 2 && rand() < 0.5;
        barrels.push(new THREE.Matrix4().compose(v(f.x + bx, f.y + (tip ? 0.45 : 0), f.z + bz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(tip ? Math.PI / 2 : 0, f.a + k, 0)), v(1, 1, 1)));
      }
      cyl(f.x, f.y, f.z, 1.2, 1.5);
      this.flames.push({ x: f.x, y: f.y + 1.1, z: f.z, s: 1.3, ph: rand() * 9 });
      this.smokers.push({ x: f.x, y: f.y + 3, z: f.z, rate: 2.5, size: 4, acc: 0 });
    }
    instanced(barrelGeo, rust, barrels);

    const flameGeo = new THREE.ConeGeometry(0.5, 2.2, 6).translate(0, 1.1, 0);
    this.flameMesh = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffa040, fog: true }), Math.max(1, this.flames.length));
    this.flameCore = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfff0a0, fog: true }), Math.max(1, this.flames.length));
    this.flameMesh.count = this.flameCore.count = this.flames.length;
    this.flameMesh.frustumCulled = this.flameCore.frustumCulled = false;
    scene.add(this.flameMesh, this.flameCore);

    // ---- Glowing cracks + scorch marks (flat on the ground) ----
    const crackPts = [];
    let cx = 0, cz = 0;
    for (let i = 0; i <= 9; i++) { crackPts.push([cx, cz]); cx += 1.1; cz += (Math.sin(i * 2.7) + (i % 3 - 1) * 0.6) * 0.5; }
    const crackGeo = new THREE.BufferGeometry();
    const verts = [];
    for (let i = 0; i < crackPts.length - 1; i++) {
      const [ax, az] = crackPts[i], [bx, bz] = crackPts[i + 1];
      const wa = 0.08 + Math.sin((i / 9) * Math.PI) * 0.28, wb = 0.08 + Math.sin(((i + 1) / 9) * Math.PI) * 0.28;
      verts.push(ax, 0, az - wa, bx, 0, bz - wb, bx, 0, bz + wb, ax, 0, az - wa, bx, 0, bz + wb, ax, 0, az + wa);
    }
    crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    crackGeo.translate(-5, 0.07, 0);
    const cracks = [], scorch = [];
    const glow = p.lava ?? 0xff5a1a;
    for (let k = 0; k < 70; k++) { // crack fields
      const x0 = rand.range(-half, half), z0 = rand.range(-half, half);
      if (Math.hypot(x0, z0) < 120 || keepClear(x0, z0) || !terrain.spawnable(x0, z0) || terrain.wet(x0, z0, 4)) continue;
      const n = 3 + Math.floor(rand() * 7);
      for (let i = 0; i < n; i++) {
        const x = x0 + rand.range(-14, 14), z = z0 + rand.range(-14, 14);
        if (keepClear(x, z) || !terrain.spawnable(x, z) || terrain.wet(x, z, 2) || !flat(x, z, 5)) continue;
        cracks.push(at(x, terrain.height(x, z), z, rand() * 6.3, 0.6 + rand() * 1.1));
      }
      if (rand() < 0.7 && flat(x0, z0, 6)) scorch.push(at(x0, terrain.height(x0, z0) + 0.05, z0, rand() * 6.3, 5 + rand() * 8));
    }
    for (let k = 0; k < 260; k++) {
      const x = rand.range(-half, half), z = rand.range(-half, half);
      if (Math.hypot(x, z) < 90 || keepClear(x, z) || !terrain.spawnable(x, z) || terrain.wet(x, z, 3) || !flat(x, z, 4)) continue;
      scorch.push(at(x, terrain.height(x, z) + 0.05, z, rand() * 6.3, 2 + rand() * 6));
    }
    instanced(crackGeo, new THREE.MeshBasicMaterial({ color: glow, fog: true, side: THREE.DoubleSide }), cracks, false);
    const scorchGeo = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    instanced(scorchGeo, new THREE.MeshBasicMaterial({ color: 0x0a0605, transparent: true, opacity: 0.4, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2 }), scorch, false);

    // ---- Smoke ----
    const sg = new THREE.BufferGeometry();
    this.smoke = Array.from({ length: SMOKE_MAX }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 }));
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX * 3), 3));
    sg.setAttribute('size', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX), 1));
    sg.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX), 1));
    this.smokeMat = smokeMaterial();
    this.smokePts = new THREE.Points(sg, this.smokeMat);
    this.smokePts.frustumCulled = false;
    this.smokePts.renderOrder = 3;
    scene.add(this.smokePts);
    this.nextPuff = 0;
    this.counts = { derricks: derricks.length, pipes: pipes.length / 2, jacks: jacks.length, boards: boards.length, fires: fires.length, cracks: cracks.length, scorch: scorch.length };
  }

  update(dt, camPos) {
    this.time += dt;
    const t = this.time, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    // flames flicker
    this.flames.forEach((f, i) => {
      const k = 0.8 + Math.sin(t * 13 + f.ph) * 0.12 + Math.sin(t * 29 + f.ph * 2) * 0.08;
      q.setFromAxisAngle(UP, t * 2 + f.ph);
      m.compose(pos.set(f.x, f.y, f.z), q, s.set(f.s * (0.9 + 0.1 * k), f.s * k * 1.2, f.s * (0.9 + 0.1 * k)));
      this.flameMesh.setMatrixAt(i, m);
      m.compose(pos.set(f.x, f.y, f.z), q, s.set(f.s * 0.5, f.s * k * 0.75, f.s * 0.5));
      this.flameCore.setMatrixAt(i, m);
    });
    this.flameMesh.instanceMatrix.needsUpdate = this.flameCore.instanceMatrix.needsUpdate = true;
    // pumpjacks nod
    if (this.jackBeams) {
      const e = new THREE.Euler();
      this.jacks.forEach((j, i) => {
        e.set(Math.sin(t * j.speed + j.ph) * 0.32, j.a, 0, 'YXZ');
        m.compose(pos.set(j.x, j.y + 4.3, j.z), q.setFromEuler(e), s.set(1, 1, 1));
        this.jackBeams.setMatrixAt(i, m);
      });
      this.jackBeams.instanceMatrix.needsUpdate = true;
    }
    // smoke: puffs from emitters near you
    const g = this.smokePts.geometry, P = g.attributes.position, S = g.attributes.size, A = g.attributes.alpha;
    for (const e of this.smokers) {
      if (camPos && Math.hypot(e.x - camPos.x, e.z - camPos.z) > 700) continue;
      e.acc += dt * e.rate;
      while (e.acc >= 1) {
        e.acc -= 1;
        const i = this.nextPuff, pf = this.smoke[i];
        this.nextPuff = (i + 1) % SMOKE_MAX;
        pf.life = 0; pf.max = 5 + Math.random() * 4; pf.size = e.size;
        pf.vx = 0.8 + Math.random() * 0.8; pf.vy = 2.5 + Math.random() * 1.5; pf.vz = (Math.random() - 0.5) * 0.8;
        P.setXYZ(i, e.x + (Math.random() - 0.5), e.y, e.z + (Math.random() - 0.5));
      }
    }
    for (let i = 0; i < SMOKE_MAX; i++) {
      const pf = this.smoke[i];
      if (pf.life >= pf.max) { if (A.getX(i) !== 0) A.setX(i, 0); continue; }
      pf.life += dt;
      const k = pf.life / pf.max;
      P.setXYZ(i, P.getX(i) + pf.vx * dt, P.getY(i) + pf.vy * dt * (1 - k * 0.5), P.getZ(i) + pf.vz * dt);
      S.setX(i, pf.size * (0.6 + k * 2.2));
      A.setX(i, Math.min(1, k * 6) * (1 - k) * 0.55);
    }
    P.needsUpdate = S.needsUpdate = A.needsUpdate = true;
    this.smokeMat.uniforms.scale.value = window.innerHeight * 0.6;
  }
}
