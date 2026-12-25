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
    const el = (css, parent) => {
      const d = document.createElement('div');
      d.style.cssText = css;
      parent?.appendChild(d);
      return d;
    };
    this.hud = el('position:fixed;top:calc(12px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);width:210px;padding:9px 13px 10px;box-sizing:border-box;border:1px solid rgba(255,255,255,.28);border-radius:12px;background:rgba(20,30,60,.76);box-shadow:0 6px 20px rgba(12,20,38,.2);backdrop-filter:blur(8px);color:#fff;font:600 12px/1.2 system-ui,sans-serif;pointer-events:none;z-index:3', document.body);
    const row = el('display:flex;align-items:baseline;justify-content:space-between;gap:12px', this.hud);
    this.dayText = el('font-size:12px;letter-spacing:.04em;color:#cbd8ee', row);
    this.text = el('font:700 17px/1 ui-monospace,monospace;letter-spacing:.04em;font-variant-numeric:tabular-nums', row);
    this.track = el('height:3px;margin-top:8px;border-radius:5px;background:rgba(255,255,255,.2);overflow:hidden', this.hud);
    this.progress = el('height:100%;width:0;background:linear-gradient(90deg,#ffd34d,#ffad68);border-radius:5px', this.track);

    const link = document.createElement('a');
    link.href = 'https://aaffffffffff123-lang.github.io/arcade/';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = '혐규를 후원하세요';
    link.style.cssText = 'position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));padding:10px 14px;border-radius:10px;background:#ffbf2e;color:#221a2b;font:700 14px system-ui,sans-serif;text-decoration:none;z-index:4';
    document.body?.appendChild(link);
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