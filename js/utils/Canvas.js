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
  // 정적 그림은 픽셀을 한 번만 읽어 보관한다. 모바일에서 캔버스 자체를 WebGL에 올릴 때 빈 그림이 되는 경로를 피한다.
  const ctx = c.getContext('2d', { willReadFrequently: true });
  draw(ctx, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const t = new THREE.DataTexture(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), w, h);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = true;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 4;
  t.needsUpdate = true;
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
  }
  return t;
}