import { canvasTex } from '../utils/Canvas.js';

export default class RugTexture {
  static #RED = '#8f1f2a';
  static #LATTICE = '#9c2c36';
  static #GOLD = '#c9962c';
  static #NAVY = '#1f2f6b';

  static create({ width = 1024, height = 640 } = {}) {
    return canvasTex(width, height, (g, w, h) => RugTexture.#paint(g, w, h));
  }

  static #paint(g, w, h) {
    g.fillStyle = RugTexture.#RED;
    g.fillRect(0, 0, w, h);
    RugTexture.#lattice(g, w, h);
    RugTexture.#borders(g, w, h);
    RugTexture.#borderDiamonds(g, w, h);
    RugTexture.#medallion(g, w / 2, h / 2);
    RugTexture.#corners(g, w, h);
  }

  static #lattice(g, w, h) {
    g.strokeStyle = RugTexture.#LATTICE;
    g.lineWidth = 2;
    for (let x = -h; x < w + h; x += 44) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + h, h);
      g.moveTo(x, h);
      g.lineTo(x + h, 0);
      g.stroke();
    }
  }

  static #borders(g, w, h) {
    const frame = (inset, color, lineWidth) => {
      g.strokeStyle = color;
      g.lineWidth = lineWidth;
      g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    };
    frame(16, RugTexture.#GOLD, 5);
    frame(34, RugTexture.#NAVY, 14);
    frame(50, RugTexture.#GOLD, 3);
  }

  static #borderDiamonds(g, w, h) {
    g.fillStyle = RugTexture.#GOLD;
    for (let x = 60; x < w - 40; x += 60) {
      for (const y of [41, h - 41]) {
        g.beginPath();
        g.moveTo(x, y - 5);
        g.lineTo(x + 5, y);
        g.lineTo(x, y + 5);
        g.lineTo(x - 5, y);
        g.fill();
      }
    }
  }

  static #ellipse(g, cx, cy, rx, ry, rotation = 0) {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, rotation, 0, Math.PI * 2);
  }

  static #medallion(g, cx, cy) {
    g.fillStyle = RugTexture.#NAVY;
    RugTexture.#ellipse(g, cx, cy, 150, 95);
    g.fill();
    g.strokeStyle = RugTexture.#GOLD;
    g.lineWidth = 4;
    RugTexture.#ellipse(g, cx, cy, 128, 78);
    g.stroke();
    g.fillStyle = RugTexture.#GOLD;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      RugTexture.#ellipse(g, cx + Math.cos(a) * 95, cy + Math.sin(a) * 56, 13, 7, a);
      g.fill();
    }
    g.fillStyle = RugTexture.#RED;
    RugTexture.#ellipse(g, cx, cy, 34, 20);
    g.fill();
    g.strokeStyle = RugTexture.#GOLD;
    g.lineWidth = 3;
    g.stroke();
  }

  static #corners(g, w, h) {
    const points = [[150, 130], [w - 150, 130], [150, h - 130], [w - 150, h - 130]];
    for (const [x, y] of points) {
      g.strokeStyle = RugTexture.#GOLD;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y - 26);
      g.lineTo(x + 26, y);
      g.lineTo(x, y + 26);
      g.lineTo(x - 26, y);
      g.closePath();
      g.stroke();
      g.fillStyle = RugTexture.#NAVY;
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
    }
  }
}
