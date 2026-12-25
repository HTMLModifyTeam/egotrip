import * as THREE from 'three';

/** Sun and moon in the sky, plus an on-screen day counter with their position on an arc. */
export class SkyClock {
  constructor(scene) {
    this.day = 1;
    this.last = null;
    const ball = (r, color) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color, fog: false }));
      scene.add(m);
      return m;
    };

    this.sun = ball(3, '#ffd34d');
    this.moon = ball(2.2, '#e8edff');
    this.hud = document.querySelector('.day-hud');
    this.dayText = document.getElementById('day-text');
    this.text = document.getElementById('time-text');
    this.progress = document.getElementById('day-progress');
  }

  update(time) {
    if (this.last !== null && time < this.last) this.day++; // passed midnight
    this.last = time;
    const a = (time - .25) * Math.PI * 2;
    this.sun.position.set(Math.cos(a) * 55, Math.sin(a) * 30, -55);
    this.moon.position.set(-Math.cos(a) * 55, -Math.sin(a) * 30, -55);
    const minutes = Math.floor(time * 144) * 10, pad = n => String(n).padStart(2, '0');
    this.dayText.textContent = `${this.day}일차 ${this.season || ''}`;
    this.text.textContent = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
    this.progress.style.width = `${time * 100}%`;
    this.hud.setAttribute('aria-label', `${this.day}일차, ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  }
}