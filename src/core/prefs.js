// PLAYER SETTINGS: sound volume, screen shake, what the HUD shows.
// Set in SETTINGS (title menu or the pause menu, ESC). Kept in the browser,
// and never wiped by NEW RUN. (The game's balance numbers are in settings.js.)
const KEY = 'helldrive.prefs';

const DEFAULTS = {
  volume: 0.8,       // 0..1, everything
  shake: 1,          // 0..1, how much the camera shakes
  controls: true,    // show the controls card when you start driving (it fades)
  fps: false,        // frames-per-second counter
  combatStats: false, // the DAMAGE / MINUTE box
  speedLines: true,  // streaks at the edge of the screen when you're fast
};

export const PREFS = { ...DEFAULTS };
try { Object.assign(PREFS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* defaults */ }

const listeners = [];
export function onPrefs(fn) { listeners.push(fn); fn(PREFS); }

export function setPref(key, value) {
  PREFS[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(PREFS)); } catch { /* ignore */ }
  for (const fn of listeners) fn(PREFS);
}

// Body classes the CSS uses to show/hide bits of the HUD.
onPrefs((p) => {
  document.body.classList.toggle('show-fps', !!p.fps);
  document.body.classList.toggle('show-combat', !!p.combatStats);
});
