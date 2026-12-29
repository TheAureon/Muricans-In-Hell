// PAUSE MENU (ESC while driving): resume, controls, settings, quit to the
// title. The game is frozen while it's open (main.js checks `open`).
import { settingsHTML, bindSettings } from './settingsPanel.js';

const KEYS = [
  ['W S', 'gas · brake / reverse'], ['A D', 'steer'], ['SPACE', 'handbrake (drift!)'],
  ['MOUSE', 'aim · hold CLICK to fire'], ['RAM', 'demons at 40+ km/h to splat them'],
  ['E', 'grab scrap that fell off your car'], ['G', 'garage (at base): build, buy, repair, paint'],
  ['J', 'logbook: jobs, stats, notes (TAB flips pages)'], ['F', 'teleport (on a pad) · Q picks where'],
  ['R', 'unstick'], ['BACKSPACE', 'back to the start'], ['WHEEL', 'zoom the camera'],
  ['H', 'show / hide the controls card'], ['M', 'mute'], ['ESC', 'pause'],
  ['C · T', 'dev / creative mode · tuning panel (for tinkerers)'],
];

export class PauseMenu {
  // onQuit: save what needs saving before the page goes back to the title.
  constructor({ audio, onQuit }) {
    this.audio = audio;
    this.onQuit = onQuit;
    this.open = false;
    const el = (this.el = document.createElement('div'));
    el.id = 'pause';
    el.innerHTML = `
      <div class="p-title">PAUSED</div>
      <div class="p-sub">Hell can wait.</div>
      <div class="p-col"></div>
      <div class="p-panel"></div>
      <div class="p-foot">↑ ↓ choose · ENTER select · ESC resume</div>`;
    document.body.appendChild(el);
    this.col = el.querySelector('.p-col');
    this.panel = el.querySelector('.p-panel');
    this.items = [
      { id: 'resume', label: 'RESUME' },
      { id: 'controls', label: 'CONTROLS' },
      { id: 'settings', label: 'SETTINGS' },
      { id: 'quit', label: 'QUIT TO TITLE' },
    ];
    this.col.innerHTML = this.items.map((it, i) => `<button class="t-btn" data-i="${i}"><span class="t-arrow">▶</span><span class="t-label">${it.label}</span></button>`).join('');
    this.buttons = [...this.col.querySelectorAll('.t-btn')];
    this.col.addEventListener('click', (e) => { const b = e.target.closest('.t-btn'); if (b) this.#choose(Number(b.dataset.i)); });
    this.col.addEventListener('mouseover', (e) => { const b = e.target.closest('.t-btn'); if (b) this.#select(Number(b.dataset.i)); });
    this.onKey = (e) => {
      if (!this.open) return;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.#select(this.sel + 1);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.#select(this.sel - 1);
      else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.#choose(this.sel); }
    };
    window.addEventListener('keydown', this.onKey);
  }

  toggle() { if (this.open) this.close(); else this.show(); }

  show() {
    if (this.open) return;
    this.open = true;
    this.confirmQuit = false;
    this.buttons[3].classList.remove('danger');
    this.buttons[3].querySelector('.t-label').textContent = 'QUIT TO TITLE';
    this.panel.classList.remove('on');
    this.panel.dataset.show = '';
    this.#select(0, true);
    this.el.classList.add('on');
    document.body.classList.add('paused');
    this.audio.select();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('on');
    document.body.classList.remove('paused');
    this.audio.tick();
  }

  #select(i, quiet = false) {
    const n = this.buttons.length;
    const next = ((i % n) + n) % n;
    if (next !== this.sel && !quiet) this.audio.tick();
    this.sel = next;
    this.buttons.forEach((b, k) => b.classList.toggle('sel', k === this.sel));
  }

  #choose(i) {
    const it = this.items[i];
    this.#select(i, true);
    if (it.id === 'resume') return this.close();
    this.audio.select();
    if (it.id === 'controls' || it.id === 'settings') {
      const again = this.panel.dataset.show === it.id && this.panel.classList.contains('on');
      this.panel.dataset.show = it.id;
      this.panel.innerHTML = it.id === 'controls'
        ? `<h3>CONTROLS</h3><div class="p-keys">${KEYS.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>`
        : settingsHTML({ inGame: true });
      if (it.id === 'settings') bindSettings(this.panel, { audio: this.audio, onQuality: () => this.onQuit?.() });
      this.panel.classList.toggle('on', !again);
    } else if (it.id === 'quit') {
      const b = this.buttons[i];
      if (!this.confirmQuit) {
        this.confirmQuit = true;
        b.classList.add('danger');
        b.querySelector('.t-label').textContent = 'SURE? (progress is saved)';
        return;
      }
      this.onQuit?.();
      try { sessionStorage.setItem('helldrive.toMenu', '1'); } catch { /* ignore */ }
      location.reload();
    }
  }
}
