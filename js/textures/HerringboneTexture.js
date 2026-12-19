import { canvasTex } from '../utils/Canvas.js';
import { seeded } from '../utils/Random.js';

export default class HerringboneTexture {
  static #BASE = '#8a4a22';
  static #COLORS = ['#a35a2b', '#b4683a', '#9a5327', '#c0773f', '#8f4c25', '#ad6334', '#b86f3c'];
  static #LENGTH = 128;
  static #THICKNESS = 32;

  static create({ seed = 11, size = 512, repeat = [6, 7] } = {}) {
    const rnd = seeded(seed);
    return canvasTex(size, size, (g, w, h) => HerringboneTexture.#paint(g, w, h, rnd), repeat);
  }

  static #paint(g, w, h, rnd) {
    const L = HerringboneTexture.#LENGTH;
    const T = HerringboneTexture.#THICKNESS;
    g.fillStyle = HerringboneTexture.#BASE;
    g.fillRect(0, 0, w, h);
    for (let y = -L; y < h + L; y += T * 2) {
      for (let x = -L; x < w + L; x += L) {
        for (let k = 0; k < 2; k++) {
          HerringboneTexture.#paintPlank(g, rnd, x + k * T * 2, y + k * T * 2, k ? -Math.PI / 4 : Math.PI / 4);
        }
      }
    }
  }

  static #paintPlank(g, rnd, x, y, angle) {
    const L = HerringboneTexture.#LENGTH;
    const T = HerringboneTexture.#THICKNESS;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = rnd.pick(HerringboneTexture.#COLORS);
    g.fillRect(0, 0, L * 0.985, T * 0.94);
    g.globalAlpha = 0.22;
    g.fillStyle = '#5a2c12';
    for (let i = 0; i < 4; i++) g.fillRect(rnd.range(0, L), rnd.range(2, T - 2), rnd.range(14, 50), 1.2);
    g.globalAlpha = 0.16;
    g.fillStyle = '#ffd9a8';
    g.fillRect(0, 1, L * 0.98, 2);
    g.restore();
    g.globalAlpha = 1;
  }
}
