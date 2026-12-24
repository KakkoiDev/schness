/**
 * Registers the service worker, and moves a page to a new release as soon as one is installed.
 * A classic script, first in the head, that imports nothing: it still runs when the rest of the page cannot start.
 */
if ('serviceWorker' in navigator) {
  const wasControlled = Boolean(navigator.serviceWorker.controller), isMatch = location.pathname.endsWith('/game.html');
  let touched = false, broken = false, replaced = false;
  // A match, or anything the visitor has started, is only given up when the page does not work.
  const move = () => { if (replaced && (broken || !(touched || isMatch))) location.reload(); };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { touched = true; }, { once: true, capture: true });
  // Capture also hears a script or style sheet that failed to load.
  window.addEventListener('error', () => { broken = true; move(); }, { capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { replaced = wasControlled; move(); });
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}
