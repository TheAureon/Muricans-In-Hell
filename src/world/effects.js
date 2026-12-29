// Cheap visual effects. Everything uses fixed-size pools (no new objects
// created during play) so it stays fast.
import * as THREE from 'three';
import { terrain } from './terrain.js';

// ---------------- Dust puffs kicked up by the tires ----------------
export class Dust {
  constructor(scene, max = 220, color = 0xb8aaa0, opacity = 0.45) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      max
    );
    this.mesh.frustumCulled = false;
    this.parts = Array.from({ length: max }, () => ({ life: 0, maxLife: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1 }));
    this.next = 0;
    this.dummy = new THREE.Object3D();
    this.mesh.count = max;
    for (let i = 0; i < max; i++) this.#write(i, 0);
    scene.add(this.mesh);
  }

  spawn(pos, vel, size = 0.5, life = 0.9) {
    const p = this.parts[this.next];
    this.next = (this.next + 1) % this.max;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.size = size;
    p.life = p.maxLife = life;
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.parts[i];
      if (p.life <= 0) continue;
      any = true;
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 2.5);
      p.vel.y += dt * 1.5;
      const t = 1 - p.life / p.maxLife;
      this.#write(i, p.life > 0 ? p.size * (0.4 + t * 1.2) * (1 - t * t) : 0);
    }
    this.mesh.visible = any; // (nothing puffing: skip drawing the whole pool)
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  #write(i, scale) {
    const p = this.parts[i];
    this.dummy.position.copy(p.pos);
    this.dummy.scale.setScalar(Math.max(scale, 0.0001));
    this.dummy.rotation.set(i, i * 2, 0);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
  }
}

// A soft round dot (for embers and snow).
let _dot = null;
function dotTexture() {
  if (_dot) return _dot;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const g = cv.getContext('2d'), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.35, '#ffffffc0'); grad.addColorStop(1, '#fff0');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  return (_dot = new THREE.CanvasTexture(cv));
}

// ---------------- Glowing embers floating around the player ----------------
export class Embers {
  // (Ice Hell: { color, size, fall: true } makes it snow instead.)
  constructor(scene, count = 500, radius = 70, { color = 0xff7a30, size = 0.25, fall = false } = {}) {
    this.radius = radius;
    this.fall = fall;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * radius * 2;
      pos[i * 3 + 1] = Math.random() * 25;
      pos[i * 3 + 2] = (Math.random() - 0.5) * radius * 2;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Soft round glowing dots (not hard squares).
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({
      color, size: size * 1.8, fog: true, map: dotTexture(), transparent: true, depthWrite: false,
      blending: fall ? THREE.NormalBlending : THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt, center) {
    const p = this.geo.attributes.position;
    const R = this.radius;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i) + dt * (1 + (i % 5) * 0.4) * (this.fall ? -2.2 : 1), z = p.getZ(i);
      x += Math.sin(y * 0.5 + i) * dt * 0.6;
      // Wrap around the player so embers are always nearby.
      if (x - center.x > R) x -= 2 * R; else if (x - center.x < -R) x += 2 * R;
      if (z - center.z > R) z -= 2 * R; else if (z - center.z < -R) z += 2 * R;
      // (and up and down with the ground: hills!)
      if (y - center.y > 25) y -= 27; else if (y - center.y < -2) y += 27;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  }
}

// ---------------- Aim marker on the ground under the mouse ----------------
export class AimMarker {
  constructor(scene) {
    const ring = new THREE.RingGeometry(0.6, 0.85, 16);
    ring.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.8, depthWrite: false }));
    const dot = new THREE.CircleGeometry(0.15, 8);
    dot.rotateX(-Math.PI / 2);
    this.mesh.add(new THREE.Mesh(dot, this.mesh.material));
    scene.add(this.mesh);
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.point = new THREE.Vector3();
  }

  // Finds where the mouse points on the ground. Returns the aim point.
  update(camera, ndcX, ndcY, t) {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hit = terrain.raycast(this.raycaster.ray.origin, this.raycaster.ray.direction, 300);
    if (hit) this.point.copy(hit);
    if (!hit || hit.distanceTo(camera.position) > 300) {
      // Aiming at the sky: pick a point far along the mouse ray.
      this.raycaster.ray.at(300, this.point);
      this.mesh.visible = false;
    } else {
      this.mesh.visible = true;
      this.mesh.position.copy(this.point).setY(this.point.y + 0.08);
      this.mesh.rotation.y = t * 2;
    }
    return this.point;
  }
}
