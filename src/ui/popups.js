// Floating words in the 3D world: "CRIT!", "LUCKY x3", "+250 souls"...
// They pop up at a spot in the world, float up and fade out.
import * as THREE from 'three';

const MAX = 24;
const _v = new THREE.Vector3();

export class Popups {
  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'popups';
    document.body.appendChild(this.root);
    this.list = [];
  }

  // pos: world position. color: CSS color. size: font size in px.
  add(pos, text, { color = '#fff', size = 26, life = 1.1, rise = 2.5 } = {}) {
    if (this.list.length >= MAX) this.#drop(this.list[0]);
    const el = document.createElement('div');
    el.className = 'pop3d';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${size}px`;
    this.root.appendChild(el);
    this.list.push({ el, pos: pos.clone(), t: 0, life, rise, drift: (Math.random() - 0.5) * 1.5 });
  }

  update(dt, camera) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const p of [...this.list]) {
      p.t += dt;
      if (p.t >= p.life) { this.#drop(p); continue; }
      const k = p.t / p.life;
      _v.copy(p.pos);
      _v.y += p.rise * (1 - (1 - k) ** 2);
      _v.x += p.drift * k;
      _v.project(camera);
      if (_v.z > 1) { p.el.style.opacity = 0; continue; } // (behind the camera)
      const pop = k < 0.12 ? 0.6 + k / 0.12 * 0.6 : 1.2 - Math.min(0.2, (k - 0.12) * 2);
      p.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w}px, ${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%) scale(${pop})`;
      p.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
  }

  clear() { for (const p of [...this.list]) this.#drop(p); }

  #drop(p) {
    p.el.remove();
    this.list.splice(this.list.indexOf(p), 1);
  }
}
