import * as THREE from 'three';

// 회전체: pts = [[반지름, 높이], ...] (y축 기준)
export function latheY(pts, seg = 24, phiStart = 0, phiLen = Math.PI * 2) {
  return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(0.0001, p[0]), p[1])), seg, phiStart, phiLen);
}

/**
 * Rotation functions for aligning cylinder geometries along the specified axes.
 * @type {Object.<'x'|'y'|'z', (geometry: THREE.CylinderGeometry) => THREE.CylinderGeometry>}
 */
const CYLINDER_ROTATIONS = {
  x: geometry => geometry.rotateZ(Math.PI / 2),
  y: geometry => geometry,
  z: geometry => geometry.rotateX(Math.PI / 2)
};

/**
 * Creates a cylinder geometry aligned along the specified axis and positioned in 3D space.
 *
 * @param {'x'|'y'|'z'} axis - The axis along which the cylinder is aligned.
 * @param {Number} r - The radius of the cylinder's top face.
 * @param {Number} len - The length (height) of the cylinder.
 * @param {Number} x - The X-coordinate of the cylinder's position.
 * @param {Number} y - The Y-coordinate of the cylinder's position.
 * @param {Number} z - The Z-coordinate of the cylinder's position.
 * @param {Number} [rs=14] - The number of radial segments around the cylinder.
 * @param {Number} [r2=r] - The radius of the cylinder's bottom face.
 * @returns {THREE.CylinderGeometry} The rotated and translated cylinder geometry.
 * @throws {RangeError} If the specified axis is not `'x'`, `'y'`, or `'z'`.
 */
export function cyl(axis, r, len, x, y, z, rs = 14, r2 = r) {
  const rotate = CYLINDER_ROTATIONS[axis];
  if (!rotate) throw new RangeError(`cyl: axis must be 'x', 'y' or 'z', got '${axis}'`);
  return rotate(new THREE.CylinderGeometry(r, r2, len, rs)).translate(x, y, z);
}

export function mesh(geo, mat, cast = true, recv = false) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}