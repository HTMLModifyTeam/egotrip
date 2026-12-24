import { ProtestApp } from './src/ProtestApp.js';

const app = new ProtestApp()
const btn = document.getElementById('snd');
const toggle = () => btn.textContent = app.sound.toggle() ? '소리 끄기' : '소리 켜기';
btn.onclick = toggle;
document.getElementById('all').onclick = () => {
  if (!app.sound.ac) toggle();
  app.throwAll();
};
app.loop();