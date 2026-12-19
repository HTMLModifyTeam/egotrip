import * as THREE from 'three';

/**
 * Creates an arched window outline with a semicircular top and straight sides.
 *
 * @param {number} cx - The horizontal center of the arch.
 * @param {number} y0 - The bottom Y coordinate.
 * @param {number} y1 - The Y coordinate where the semicircular top begins.
 * @param {number} w - The total width of the arch (also the semicircle's diameter).
 * @param {THREE.Path} path - The path to append the arch outline to.
 * @returns {THREE.Path} The updated path.
 */
export function archPath(cx, y0, y1, w, path) {
  const r = w / 2;
  path.moveTo(cx - r, y0);
  path.lineTo(cx + r, y0);
  path.lineTo(cx + r, y1);
  path.absarc(cx, y1, r, 0, Math.PI);
  path.lineTo(cx - r, y0);
  return path;
}