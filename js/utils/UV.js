import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merges geometries while preserving their UV coordinates for texture mapping.
 * Converts indexed geometries to non-indexed geometry and removes unused attributes.
 *
 * @param {THREE.BufferGeometry[]} list - An array of geometries to merge. Each geometry must have a UV attribute.
 * @returns {THREE.BufferGeometry|null} The merged geometry with preserved position, normal, and UV attributes, or `null` if merging fails.
 */
export function mergeUV(list) {
  return mergeGeometries(list.map(g => {
    let q = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(q.attributes))
      if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k);
    return q;
  }), false);
}