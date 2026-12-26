import ProtestApp from './src/ProtestApp.js';
import PictureKeeper from './src/core/PictureKeeper.js';

PictureKeeper.install();

const preventZoom = (event) => {
  if (!event.touches || event.touches.length > 1) event.preventDefault();
};
['gesturestart', 'gesturechange', 'touchmove'].forEach((type) => {
  document.addEventListener(type, preventZoom, { passive: false });
});

const app = new ProtestApp();
const btn = document.getElementById('snd');
const toggle = () => {
  const on = app.sound.toggle();
  btn.textContent = on ? '🔊' : '🔇';
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
  btn.title = on ? '소리 끄기' : '소리 켜기';
};
btn.addEventListener('click', toggle);
document.getElementById('all').addEventListener('click', () => {
  if (!app.sound.on) toggle();
  app.throwAll();
});
toggle();
app.loop();