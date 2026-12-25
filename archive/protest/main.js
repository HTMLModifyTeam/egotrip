import { ProtestApp } from './src/ProtestApp.js';

const app = new ProtestApp();
const btn = document.getElementById('snd');
const toggle = () => {
  const on = app.sound.toggle();
  btn.textContent = on ? '🔊' : '🔇';
  btn.setAttribute('aria-pressed', String(on));
};
btn.addEventListener('click', toggle);
document.getElementById('all').addEventListener('click', () => {
  if (!app.sound.on) toggle();
  app.throwAll();
});
toggle();
app.loop();