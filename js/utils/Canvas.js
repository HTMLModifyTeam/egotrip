import * as THREE from 'three';

/**
 * Creates a {@link THREE.CanvasTexture} by drawing onto an HTML canvas.
 *
 * @param {Number} w - The width of the canvas in pixels.
 * @param {Number} h - The height of the canvas in pixels.
 * @param {(ctx: CanvasRenderingContext2D, w: Number, h: Number) => void} draw - A callback used to draw onto the canvas.
 * @param {[Number, Number]} [rep] - Optional texture repeat values for the horizontal (X) and vertical (Y) axes. Enables {@link THREE.RepeatWrapping} when provided.
 * @returns {THREE.CanvasTexture} The generated canvas texture with sRGB color space and anisotropic filtering.
 */
export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.anisotropy = 4;
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
  }
  return t;
}