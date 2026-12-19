import { canvasTex } from '../utils/Canvas.js';
import { seeded } from '../utils/Random.js';

export default class ArtAtlasTexture {
  static #CELL_WIDTH = 256;
  static #HEIGHT = 320;
  static #PALETTES = [
    ['#f2b531', '#e2452b', '#2346b8', '#fbf1dc', '#11806f'],
    ['#ff8a5b', '#1c1f33', '#f6e3c4', '#3aa6b9', '#f2b531'],
    ['#2346b8', '#fbf1dc', '#e2452b', '#1c1f33', '#9bc53d'],
    ['#7b3fb0', '#ffe36b', '#ff7aa8', '#fff4de', '#13a08a']
  ];

  static create({ seed = 21 } = {}) {
    const rnd = seeded(seed);
    const { PALETTES, CELL_WIDTH, HEIGHT } = ArtAtlasTexture;
    return canvasTex(CELL_WIDTH * PALETTES.length, HEIGHT, (g) => {
      PALETTES.forEach((palette, index) => ArtAtlasTexture.#paintCell(g, rnd, palette, index));
    });
  }

  static get PALETTES() {
    return ArtAtlasTexture.#PALETTES;
  }

  static get CELL_WIDTH() {
    return ArtAtlasTexture.#CELL_WIDTH;
  }

  static get HEIGHT() {
    return ArtAtlasTexture.#HEIGHT;
  }

  /**
   * @param {CanvasRenderingContext2D} g 
   * @param {*} rnd 
   * @param {string[]} palette 
   * @param {Number} index 
   */
  static #paintCell(g, rnd, palette, index) {
    const W = ArtAtlasTexture.#CELL_WIDTH;
    const H = ArtAtlasTexture.#HEIGHT;
    const x0 = index * W;
    g.save();
    g.beginPath();
    g.rect(x0, 0, W, H);
    g.clip();
    g.fillStyle = palette[3];
    g.fillRect(x0, 0, W, H);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = palette[i % 5];
      ArtAtlasTexture.#shape(g, rnd, i % 3, x0, W, H);
    }
    ArtAtlasTexture.#wave(g, palette[1], x0, H, index);
    g.restore();
  }

  static #shape(g, rnd, kind, x0, W, H) {
    if (kind === 0) {
      g.beginPath();
      g.arc(x0 + rnd.range(0, W), rnd.range(0, H), rnd.range(18, 80), 0, Math.PI * 2);
      g.fill();
    } else if (kind === 1) {
      rnd.range(18, 80);
      g.fillRect(x0 + rnd.range(-20, 220), rnd.range(-20, H - 40), rnd.range(40, 150), rnd.range(14, 60));
    } else {
      rnd.range(18, 80);
      g.beginPath();
      g.moveTo(x0 + rnd.range(0, W), rnd.range(0, H));
      g.lineTo(x0 + rnd.range(0, W), rnd.range(0, H));
      g.lineTo(x0 + rnd.range(0, W), rnd.range(0, H));
      g.fill();
    }
  }

  static #wave(g, color, x0, H, phase) {
    g.strokeStyle = color;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x0 + 20, H * 0.72);
    for (let x = 20; x < 240; x += 18) g.lineTo(x0 + x, H * 0.72 + Math.sin(x / 16 + phase) * 20);
    g.stroke();
  }
}
