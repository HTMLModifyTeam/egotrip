import { canvasTex } from '../utils/Canvas.js';
import { seeded } from '../utils/Random.js';

export default class PlankTexture {
  static #COLORS = ['#7a4421', '#6e3b1b', '#86502a', '#653518', '#7f4a26'];
  static #ROW = 32;

  static create({ base = '#6b3a1c', seed = 5, repeat = [4, 4] } = {}) {
    const rnd = seeded(seed);
    return canvasTex(512, 256, (g, w, h) => PlankTexture.#paint(g, w, h, rnd, base), repeat);
  }

  static #paint(g, w, h, rnd, base) {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += PlankTexture.#ROW) {
      let x = -rnd.range(0, 200);
      while (x < w) {
        const length = rnd.range(160, 320);
        PlankTexture.#paintBoard(g, rnd, x, y, length);
        x += length;
      }
    }
  }

  static #paintBoard(g, rnd, x, y, length) {
    g.fillStyle = rnd.pick(PlankTexture.#COLORS);
    g.fillRect(x + 2, y + 2, length - 4, 28);
    g.globalAlpha = 0.25;
    g.fillStyle = '#3d1f0c';
    for (let i = 0; i < 3; i++) g.fillRect(x + rnd.range(0, length), y + rnd.range(4, 28), rnd.range(30, 120), 1);
    g.globalAlpha = 1;
  }
}
