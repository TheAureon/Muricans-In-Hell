// On-screen display: speedometer, drift label, crosshair, help, start screen.
const KMH = 3.6; // 1 m/s = 3.6 km/h
import { PREFS } from '../core/prefs.js';

export class Hud {
  constructor() {
    document.getElementById('hud').innerHTML = `
      <div id="vignette"></div>
      <div id="flash"></div>
      <div id="speedlines"></div>
      <div id="speedo">
        <div class="sp-row"><div id="speed-num">0</div><div id="speed-unit">KM/H</div></div>
        <div id="speed-bar"><div id="speed-fill"></div></div>
      </div>
      <div id="drift">DRIFT!</div>
      <div id="airborne">AIR!</div>
      <div id="help" class="hidden">
        <div class="h-title">CONTROLS <small>H to show / hide</small></div>
        <div class="h-grid">
          <kbd>W S</kbd><span>gas · brake / reverse</span>
          <kbd>A D</kbd><span>steer</span>
          <kbd>SPACE</kbd><span>handbrake (drift!)</span>
          <kbd>MOUSE</kbd><span>aim · hold <b>CLICK</b> to fire</span>
          <kbd>RAM</kbd><span>demons at 40+ km/h</span>
          <kbd>E</kbd><span>grab scrap</span>
          <kbd>G</kbd><span>garage (at base)</span>
          <kbd>J</kbd><span>logbook (jobs)</span>
          <kbd>R</kbd><span>unstick</span>
          <kbd>ESC</kbd><span>pause &amp; settings</span>
        </div>
      </div>
      <div id="fps"></div>
      <div id="crosshair"></div>
      <div id="cabin-warn">⚠ CABIN CRITICAL ⚠<small>get to the garage (G) away from demons</small></div>
      <div id="prompt"></div>
      <div id="toasts"></div>
      <div id="souls"><span class="ico">✦</span> <b>0</b> <small>SOULS</small></div>
      <div id="killpill"><span class="ico">☠</span> <b id="kills">0</b> <small>KILLS</small></div>
      <button id="garage-btn" title="Garage (G)"><span class="gb-ico">🔧</span><span class="gb-txt">GARAGE<small>G</small></span></button>
      <button id="jobs-btn" title="Job board (J)"><span class="gb-ico">📋</span><span class="gb-txt">JOBS<small>J</small></span><i class="jb-new"></i></button>
      <div id="jobs"></div>
      <div id="jcompass"><span class="arrow">▲</span><span class="label"></span></div>
      <div id="compass"><span class="arrow">▲</span><span class="label"></span></div>
      <div id="bossbar"><div class="name"></div><div class="bar"><div class="fill"></div></div></div>
      <div id="victory"></div>
      <div id="banner"><b></b><small></small></div>
      <div id="lava-warn">🔥 ON LAVA 🔥<small></small></div>
      <div id="water-warn"><b></b><small></small></div>
      <div id="travel"><span></span></div>
      <div id="stats">
        <div class="dpm-title">DAMAGE / MINUTE</div>
        <div><span>GUN</span> <b id="dpm-gun">0</b></div>
        <div><span>RAM</span> <b id="dpm-ram">0</b></div>
      </div>
      <div id="splat"></div>
      <div id="hurt"></div>
      <div id="wrecked">WRECKED!<small>Doc is towing you back…</small></div>`;
    this.speedNum = document.getElementById('speed-num');
    this.speedo = document.getElementById('speedo');
    this.speedLines = document.getElementById('speedlines');
    this.flashEl = document.getElementById('flash');
    this.speedFill = document.getElementById('speed-fill');
    this.drift = document.getElementById('drift');
    this.air = document.getElementById('airborne');
    this.help = document.getElementById('help');
    this.fps = document.getElementById('fps');
    this.crosshair = document.getElementById('crosshair');
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.cabinWarn = document.getElementById('cabin-warn');
    this.prompt = document.getElementById('prompt');
    this.toasts = document.getElementById('toasts');
    this.kills = document.getElementById('kills');
    this.dpmGun = document.getElementById('dpm-gun');
    this.dpmRam = document.getElementById('dpm-ram');
    this.splatEl = document.getElementById('splat');
    this.hurt = document.getElementById('hurt');
    this.wrecked = document.getElementById('wrecked');
    this.statsTimer = 0;
    this.compass = document.getElementById('compass');
    this.bossEl = document.getElementById('bossbar');
    this.victoryEl = document.getElementById('victory');
    this.garageBtn = document.getElementById('garage-btn');
    this.jobsBtn = document.getElementById('jobs-btn');
    this.jobsEl = document.getElementById('jobs');
    this.jcompass = document.getElementById('jcompass');
  }

  // The jobs you've taken (right side), for this region.
  jobs(board) {
    const here = board.byStatus('active').filter((m) => board.here(m));
    const html = here.map((m) => {
      const who = board.giver(m);
      const goals = m.goals.map((g, i) => {
        const info = board.goalInfo(m, i);
        return `<li class="${info.done ? 'ok' : ''}">${info.done ? '✔' : '◇'} ${info.label} <b>${info.done ? '' : info.progress}</b></li>`;
      }).join('');
      return `<div class="j-job${m.id === board.tracked ? ' tracked' : ''}" style="--c:${who.color}"><div class="j-title"><span>${who.name}</span> ${m.title}</div><ul>${goals}</ul></div>`;
    }).join('');
    if (this.jobsEl.dataset.html !== html) { this.jobsEl.dataset.html = html; this.jobsEl.innerHTML = html; }
    const n = board.newCount;
    this.jobsBtn.classList.toggle('ready', n > 0);
    this.jobsBtn.querySelector('.jb-new').textContent = n > 0 ? n : '';
  }

  // Second arrow (under the main one) pointing at the tracked job's next spot.
  jobPointer(label, angle, color) {
    this.jcompass.style.display = label ? 'flex' : 'none';
    if (!label) return;
    this.jcompass.querySelector('.label').textContent = label;
    this.jcompass.style.setProperty('--c', color);
    this.jcompass.querySelector('.arrow').style.transform = `rotate(${angle}rad)`;
  }

  // Soul counter (top left). Pulses when it goes up.
  souls(n) {
    const el = this.soulsEl || (this.soulsEl = document.getElementById('souls'));
    const v = Math.floor(n);
    const b = el.querySelector('b');
    if (b.textContent !== String(v)) {
      if (v > Number(b.textContent)) { el.classList.remove('gain'); void el.offsetWidth; el.classList.add('gain'); }
      b.textContent = v;
    }
  }

  // Arrow at the top pointing to the objective (null to hide).
  objective(label, angle) {
    this.compass.style.display = label ? 'flex' : 'none';
    if (!label) return;
    this.compass.querySelector('.label').textContent = label;
    this.compass.querySelector('.arrow').style.transform = `rotate(${angle}rad)`;
  }

  // Boss health bar (null to hide).
  bossBar(name, frac = 1, enraged = false) {
    this.bossEl.classList.toggle('on', !!name);
    if (!name) return;
    this.bossEl.querySelector('.name').textContent = name.toUpperCase() + (enraged ? ' — ENRAGED' : '');
    this.bossEl.querySelector('.fill').style.width = `${Math.max(0, frac) * 100}%`;
    this.bossEl.classList.toggle('enraged', enraged);
  }

  victory(title, sub) {
    this.victoryEl.innerHTML = `${title}<br>CLEARED!<small>${sub}</small>`;
    this.victoryEl.classList.add('on');
    clearTimeout(this.victoryTimer);
    this.victoryTimer = setTimeout(() => this.victoryEl.classList.remove('on'), 9000);
  }

  // Big title card across the top (e.g. arriving in a new region).
  banner(title, sub, seconds = 7) {
    const el = document.getElementById('banner');
    el.querySelector('b').textContent = title;
    el.querySelector('small').textContent = sub;
    el.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.remove('on'), seconds * 1000);
  }

  // Warning while driving on lava (text = how protected you are), null = off.
  lava(text) {
    const el = this.lavaEl || (this.lavaEl = document.getElementById('lava-warn'));
    el.classList.toggle('on', text != null);
    if (text != null && el.dataset.t !== text) { el.dataset.t = text; el.querySelector('small').textContent = text; }
  }

  // Water status (title + line), null = off. kind: 'sink' (danger) / 'float' / 'wade'
  water(title, text, kind = '') {
    const el = this.waterEl || (this.waterEl = document.getElementById('water-warn'));
    el.className = title ? `on ${kind}` : '';
    if (title && el.dataset.t !== title + text) {
      el.dataset.t = title + text;
      el.querySelector('b').textContent = title;
      el.querySelector('small').textContent = text;
    }
  }

  // Screen fades to fire while traveling to another region.
  travel(name, verb = 'ENTERING') {
    const el = document.getElementById('travel');
    el.querySelector('span').textContent = `${verb} ${name.toUpperCase()}…`;
    el.classList.add('on');
  }

  // Big "SPLAT!" popup; shows a combo count for chains of ram kills.
  splat(combo) {
    const words = ['SPLAT!', 'SPLAT!', 'DOUBLE SPLAT!', 'TRIPLE SPLAT!', 'MEGA SPLAT!', 'ULTRA SPLAT!', 'SPLATTACULAR!'];
    const el = this.splatEl;
    el.textContent = combo >= words.length ? `SPLATTACULAR x${combo}!` : words[combo];
    el.classList.remove('pop');
    void el.offsetWidth; // restart the animation
    el.classList.add('pop');
    el.style.fontSize = `${Math.min(40 + combo * 5, 72)}px`;
  }

  combat(car, stats) {
    // No health bar: the car's pieces ARE the health. Just warn when the cabin is nearly gone.
    this.cabinWarn.classList.toggle('on', !car.wrecked && car.cabinFrac < 0.35);
    this.hurt.style.opacity = car.hurtTimer > 0 ? Math.min(1, car.hurtTimer * 4) : 0;
    this.wrecked.classList.toggle('on', car.wrecked);
    this.kills.textContent = stats.kills.gun + stats.kills.ram;
    if ((this.statsTimer -= 1) <= 0) {
      this.statsTimer = 15;
      const d = stats.dpm();
      this.dpmGun.textContent = d.gun;
      this.dpmRam.textContent = d.ram;
    }
  }

  update(car, topSpeed, dt, mouse) {
    const kmh = car.speed * KMH;
    this.speedNum.textContent = Math.round(kmh);
    const frac = Math.min(1, car.speed / topSpeed);
    this.speedFill.style.width = `${frac * 100}%`;
    this.speedo.classList.toggle('red', frac > 0.9);
    // Speed lines at the edges of the screen when you're really moving.
    const lines = PREFS.speedLines ? Math.max(0, (frac - 0.55) / 0.45) : 0;
    this.speedLines.style.opacity = lines.toFixed(2);
    this.drift.classList.toggle('on', car.drifting);
    this.air.classList.toggle('on', !car.grounded);
    this.crosshair.style.transform = `translate(${mouse.x}px, ${mouse.y}px)`;

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime > 0.5) {
      this.fps.textContent = `${Math.round(this.fpsFrames / this.fpsTime)} FPS`;
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  }

  // A quick colored flash over the whole screen (big hits, jackpots, bosses).
  flash(color = '#fff', strength = 0.4) {
    const el = this.flashEl;
    el.style.background = `radial-gradient(ellipse at 50% 50%, ${color}00 20%, ${color} 120%)`;
    el.style.transition = 'none';
    el.style.opacity = strength;
    void el.offsetWidth;
    el.style.transition = 'opacity 0.35s ease-out';
    el.style.opacity = 0;
  }

  // Short message that floats up and fades (e.g. "+1 Machine Gun").
  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.toasts.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  setPrompt(text) {
    if (this.prompt.textContent !== text) this.prompt.textContent = text;
    this.prompt.classList.toggle('on', !!text);
  }

  toggleHelp() { clearTimeout(this.helpTimer); this.help.classList.toggle('hidden'); }

  // When you start driving: the controls card, which fades after a while.
  showControls(seconds = 25) {
    if (!PREFS.controls) return;
    this.help.classList.remove('hidden');
    clearTimeout(this.helpTimer);
    this.helpTimer = setTimeout(() => this.help.classList.add('hidden'), seconds * 1000);
  }

  // The corner garage button: lit up when you can use it (at the base).
  garageButton(available, hint) {
    const b = this.garageBtn;
    b.classList.toggle('ready', available);
    if (b.title !== hint) b.title = hint;
  }
}
