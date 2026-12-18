import * as THREE from 'three';
import { canvasTex } from '../utils/Canvas.js';

export default class CurtainTexture {
  static create({ dark = '#8e1a2a', light = '#d8415a', folds = 8, repeat = [14, 1] } = {}) {
    const from = new THREE.Color(dark);
    const to = new THREE.Color(light);
    const mixed = new THREE.Color();
    return canvasTex(256, 64, (g, w, h) => {
      for (let x = 0; x < w; x++) {
        const t = (Math.sin((x / w) * Math.PI * 2 * folds) + 1) / 2;
        mixed.copy(from).lerp(to, t * 0.9);
        g.fillStyle = `#${mixed.getHexString()}`;
        g.fillRect(x, 0, 1, h);
      }
    }, repeat);
  }
}
