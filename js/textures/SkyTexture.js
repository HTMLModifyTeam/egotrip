import { canvasTex } from '../utils/Canvas.js';
import { seeded } from '../utils/Random.js';

export default class SkyTexture {
  static #GRADIENT = [[0, '#4f9ff0'], [0.45, '#9fd0fb'], [0.72, '#ffe3b0'], [1, '#ffb470']];
  static #BUILDINGS = ['#d98e62', '#c96f55', '#e4ad7d', '#b8604c', '#c77a4a'];

  static create({ seed = 3, night = false } = {}) {
    const rnd = seeded(seed);
    return canvasTex(256, 512, (g, w, h) => night ? SkyTexture.#paintNight(g, w, h, rnd) : SkyTexture.#paint(g, w, h, rnd));
  }

  static #paintNight(g, w, h, rnd) {
    const gradient = g.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#080f27');
    gradient.addColorStop(0.55, '#172344');
    gradient.addColorStop(1, '#59354a');
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd.range(0, w), y = rnd.range(16, h * 0.68), r = rnd.range(0.45, 1.35);
      g.fillStyle = rnd.pick(['rgba(255,255,255,.85)', 'rgba(185,210,255,.8)', 'rgba(255,220,164,.75)']);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#fff1c8';
    g.beginPath(); g.arc(w * 0.73, h * 0.28, 19, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#172344';
    g.beginPath(); g.arc(w * 0.76, h * 0.25, 17, 0, Math.PI * 2); g.fill();
    for (let x = 0; x < w;) {
      const bw = rnd.range(20, 45), bh = rnd.range(h * 0.1, h * 0.25);
      g.fillStyle = rnd.pick(['#11172a', '#171a31', '#202039', '#28213b']);
      g.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 8; wy < h - 5; wy += 15) {
        for (let wx = x + 4; wx < x + bw - 4; wx += 9) {
          if (rnd() > 0.45) {
            g.fillStyle = rnd.pick(['rgba(255,204,117,.82)', 'rgba(123,177,255,.65)', 'rgba(255,239,190,.7)']);
            g.fillRect(wx, wy, 4, 6);
          }
        }
      }
      x += bw - rnd.range(1, 5);
    }
  }

  static #paint(g, w, h, rnd) {
    SkyTexture.#gradient(g, w, h);
    SkyTexture.#clouds(g, w, h, rnd);
    SkyTexture.#skyline(g, w, h, rnd);
    SkyTexture.#sun(g, w, h);
  }

  static #gradient(g, w, h) {
    const gradient = g.createLinearGradient(0, 0, 0, h);
    for (const [stop, color] of SkyTexture.#GRADIENT) gradient.addColorStop(stop, color);
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
  }

  static #clouds(g, w, h, rnd) {
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 7; i++) {
      const x = rnd.range(0, w);
      const y = rnd.range(h * 0.08, h * 0.5);
      const s = rnd.range(0.7, 1.3);
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(x + k * 13 * s, y + rnd.range(-5, 5), rnd.range(9, 18) * s, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  static #skyline(g, w, h, rnd) {
    for (let x = 0; x < w; x += rnd.range(22, 44)) {
      const bh = rnd.range(h * 0.1, h * 0.26);
      const bw = rnd.range(22, 46);
      g.fillStyle = rnd.pick(SkyTexture.#BUILDINGS);
      g.fillRect(x, h - bh, bw, bh);
      g.fillStyle = 'rgba(255,240,200,.75)';
      for (let y = h - bh + 8; y < h - 6; y += 15) {
        for (let wx = x + 4; wx < x + bw - 6; wx += 9) g.fillRect(wx, y, 4, 6);
      }
    }
  }

  static #sun(g, w, h) {
    g.fillStyle = '#fff2c4';
    g.beginPath();
    g.arc(w * 0.72, h * 0.6, 26, 0, Math.PI * 2);
    g.fill();
  }
}