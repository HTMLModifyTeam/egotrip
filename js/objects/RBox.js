import * as THREE from 'three';

const EPSILON = 1e-4;
const CURVE_SEGMENTS = 5;
const BEVEL_SIZE_RATIO = 0.9;

export default class RBox {
  static #cache = new Map();

  static #key(w, h, d, r, seg) {
    return `${w}|${h}|${d}|${r}|${seg}`;
  }

  static #outline(w, h, r) {
    const x = -w / 2;
    const y = -h / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r);
    shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    return shape;
  }

  static create(w, h, d, r = 0.02, seg = 3) {
    return new RBox().init(w, h, d, r, seg);
  }

  init(w, h, d, r = 0.02, seg = 3) {
    const key = RBox.#key(w, h, d, r, seg);
    let cached = RBox.#cache.get(key);
    if (!cached) {
      cached = this.make(w, h, d, r, seg);
      RBox.#cache.set(key, cached);
    }
    return cached.clone();
  }

  make(w, h, d, r, seg) {
    const radius = Math.max(0, Math.min(r, w / 2 - EPSILON, h / 2 - EPSILON));
    const bevel = Math.min(radius, d / 3);
    const depth = Math.max(EPSILON, d - 2 * bevel);
    const geometry = new THREE.ExtrudeGeometry(RBox.#outline(w, h, radius), {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * BEVEL_SIZE_RATIO,
      bevelSegments: seg,
      curveSegments: CURVE_SEGMENTS
    });
    geometry.translate(0, 0, -(d - 2 * bevel) / 2);
    return geometry;
  }

  static clear() {
    for (const geometry of RBox.#cache.values()) geometry.dispose();
    RBox.#cache.clear();
  }
}