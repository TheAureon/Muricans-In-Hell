// The SETTINGS page, used by both the title menu and the pause menu.
import { PREFS, setPref } from '../core/prefs.js';
import { GFX, QUALITY_LEVELS, QUALITY_ORDER, setQuality } from '../core/graphics.js';

const SLIDERS = [
  ['volume', 'Volume'],
  ['shake', 'Screen shake'],
];
const TOGGLES = [
  ['controls', 'Controls card', 'Show the keys when you start driving'],
  ['speedLines', 'Speed lines', 'Streaks at the edges when you go fast'],
  ['fps', 'FPS counter', 'Frames per second, top left'],
  ['combatStats', 'Damage stats', 'The DAMAGE / MINUTE box'],
];

export function settingsHTML({ inGame = false } = {}) {
  return `
  <div class="set">
    <h3>SETTINGS</h3>
    ${SLIDERS.map(([k, label]) => `
      <label class="set-row"><span>${label}</span>
        <input type="range" min="0" max="100" step="5" data-k="${k}" value="${Math.round(PREFS[k] * 100)}">
        <b class="set-val" data-v="${k}">${Math.round(PREFS[k] * 100)}%</b></label>`).join('')}
    ${TOGGLES.map(([k, label, sub]) => `
      <button class="set-row set-tog ${PREFS[k] ? 'on' : ''}" data-t="${k}"><span>${label}<small>${sub}</small></span><i></i></button>`).join('')}
    <div class="set-row set-gfx"><span>Graphics<small>${inGame ? 'Changing it restarts the game (your progress is saved)' : 'Changing it restarts the game'}</small></span>
      <div class="set-seg">${QUALITY_ORDER.map((q) => `<button data-q="${q}" class="${q === GFX.name ? 'on' : ''}">${QUALITY_LEVELS[q].label}</button>`).join('')}</div>
    </div>
  </div>`;
}

// Wire up a settings page that's in `root`. audio: to hear the volume change.
export function bindSettings(root, { audio, onQuality } = {}) {
  root.querySelectorAll('input[type=range]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = Number(inp.value) / 100;
      setPref(inp.dataset.k, v);
      root.querySelector(`[data-v="${inp.dataset.k}"]`).textContent = `${inp.value}%`;
      if (inp.dataset.k === 'volume') audio?.tick?.();
    });
    inp.addEventListener('keydown', (e) => e.stopPropagation()); // (arrow keys move the slider, not the menu)
  });
  root.querySelectorAll('.set-tog').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const k = b.dataset.t;
    setPref(k, !PREFS[k]);
    b.classList.toggle('on', PREFS[k]);
    audio?.tick?.();
  }));
  root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (b.dataset.q === GFX.name) return;
    setQuality(b.dataset.q);
    root.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
    audio?.select?.();
    onQuality?.(b.dataset.q);
    try { sessionStorage.setItem('helldrive.toMenu', '1'); } catch { /* ignore */ }
    setTimeout(() => location.reload(), 250);
  }));
}
