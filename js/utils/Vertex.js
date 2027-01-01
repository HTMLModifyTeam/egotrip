import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import glowTexture from '../textures/GlowTexture.js';
import { outline } from '../objects/Material.js';
import { STYLE } from '../data/data.js';

/**
 * Merges multiple buffer geometries into a single geometry.
 *
 * @param {THREE.BufferGeometry[]} list - An array of geometries to merge. All geometries must have compatible attributes.
 * @returns {THREE.BufferGeometry|null} The merged geometry, or `null` if merging fails.
 */
export function mergeVC(list) {
  return mergeGeometries(list, false);
}

/**
 * Creates a particle point cloud with glowing, colored points.
 *
 * Each item provides a color and an array of vertex positions.
 * The resulting points use additive blending for a glowing effect.
 *
 * @param {{color: THREE.ColorRepresentation, pos: number[] | Float32Array}[]} items - An array of particle data containing a color and flattened XYZ position coordinates.
 * @param {Number} size - The size of each particle point.
 * @param {Number} [opacity=0.85] - The opacity of the particle material, ranging from 0 (transparent) to 1 (opaque).
 * @returns {THREE.Points} A point cloud with vertex colors and a glowing texture.
 */
export function glowPointsVC(items, size, opacity = 0.85) {
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  for (const it of items) {
    c.set(it.color);
    for (let i = 0; i < it.pos.length; i += 3) {
      pos.push(it.pos[i], it.pos[i + 1], it.pos[i + 2]);
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({
    map: glowTexture(),
    vertexColors: true,
    size,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  return new THREE.Points(geo, m);
}

/**
 * Creates a toon material with vertex colors and an optional outline.
 *
 * @param {Object} [o={}] - Material configuration options.
 * @param {boolean} [o.soft=false] - Whether to use the soft toon gradient.
 * @param {THREE.Side} [o.side=THREE.FrontSide] - The material's side rendering mode.
 * @param {THREE.ColorRepresentation} [o.emissive] - The emissive color.
 * @param {number} [o.emissiveIntensity=1] - The emissive intensity.
 * @param {number} [o.outline=0.006] - The outline thickness.
 * @returns {THREE.Material} The configured toon material with an outline.
 */
export function toonVC(o = {}) {
  const m = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: o.soft ? STYLE.gradSoft : STYLE.grad,
    side: o.side || THREE.FrontSide
  });
  if (o.emissive) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity == null ? 1 : o.emissiveIntensity;
  }
  return outline(m, o.outline == null ? 0.006 : o.outline);
}

// 꼭짓점 색을 입힌 복제본 (병합용). uv는 지움
export function applyVertexColor(geo, color, m) {
  let g = geo.index ? geo.toNonIndexed() : new THREE.BufferGeometry().copy(geo);
  if (m) g.applyMatrix4(m);
  for (const k of Object.keys(g.attributes))
    if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = color instanceof THREE.Color ? color : new THREE.Color(color),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/**
 * Applies vertex colors to multiple geometries and merges them into one geometry.
 *
 * @param {Array<[THREE.BufferGeometry, THREE.ColorRepresentation, THREE.Matrix4?]>} parts
 * An array of geometry parts, each containing a geometry, color, and optional transformation matrix.
 * @returns {THREE.BufferGeometry} The merged geometry with vertex colors.
 */
export function mergeVertexColors(parts) {
  return mergeVC(parts.map(p => applyVertexColor(p[0], p[1], p[2])));
}