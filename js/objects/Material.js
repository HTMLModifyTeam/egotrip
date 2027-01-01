import * as THREE from 'three';
import { STYLE } from '../data/data.js';
import { PEOPLE_MAT } from '../data/faces.js';
import { toonVC } from '../utils/Vertex.js';

/**
 * Configures an outline for a material.
 *
 * @param {THREE.Material} mat - The material to configure.
 * @param {number} [thickness=0.006] - The outline thickness.
 * @param {THREE.ColorRepresentation} [color=STYLE.outlineColor] - The outline color.
 * @returns {THREE.Material} The configured material.
 */
export function outline(mat, thickness = 0.006, color = STYLE.outlineColor) {
  mat.userData.outlineParameters = {
    thickness: thickness || 0.0001,
    color,
    alpha: 1,
    visible: thickness > 0,
    keepAlive: true
  };
  return mat;
}

/**
 * Initializes the materials used by character models.
 *
 * Configures body, face, and decal materials.
 *
 * @returns {void}
 */
export function initPeopleMaterials() {
  PEOPLE_MAT.body = toonVC({ outline: 0.0055 });
  PEOPLE_MAT.face = toonVC({ outline: 0.0026, soft: true });
  PEOPLE_MAT.decal = toonVC({ outline: 0 });
}

/**
 * Creates a toon-shaded material with an optional outline.
 *
 * @param {THREE.ColorRepresentation} color - The base material color.
 * @param {Object} [o={}] - Material configuration options.
 * @param {boolean} [o.soft=false] - Whether to use the soft toon gradient.
 * @param {THREE.Side} [o.side=THREE.FrontSide] - The material's side rendering mode.
 * @param {THREE.Texture} [o.map] - The diffuse texture.
 * @param {boolean} [o.transparent=false] - Whether transparency is enabled.
 * @param {number} [o.opacity=1] - The material opacity.
 * @param {THREE.ColorRepresentation} [o.emissive] - The emissive color.
 * @param {number} [o.emissiveIntensity=1] - The emissive intensity.
 * @param {number} [o.outline=0.006] - The outline thickness.
 * @returns {THREE.Material} The configured toon material.
 */
export function toonMat(color, o = {}) {
  const m = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: o.soft ? STYLE.gradSoft : STYLE.grad,
    side: o.side || THREE.FrontSide,
    map: o.map || null,
    transparent: !!o.transparent,
    opacity: o.opacity == null ? 1 : o.opacity
  });
  if (o.emissive) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity == null ? 1 : o.emissiveIntensity;
  }
  return outline(m, o.outline == null ? 0.006 : o.outline);
}

/**
 * Creates a metallic standard material.
 *
 * Uses environment mapping and double-sided rendering by default.
 *
 * @param {THREE.ColorRepresentation} color - The base material color.
 * @param {number} [rough=0.22] - The material roughness.
 * @param {Object} [o={}] - Material configuration options.
 * @param {number} [o.env=1.35] - Environment map intensity.
 * @param {THREE.Side} [o.side=THREE.DoubleSide] - The material's side rendering mode.
 * @param {boolean} [o.vc=false] - Whether vertex colors are enabled.
 * @param {number} [o.outline=0.005] - The outline thickness.
 * @returns {THREE.Material} The configured metallic material.
 */
export function metalMat(color, rough = 0.22, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: 1,
    roughness: rough,
    envMap: STYLE.env,
    envMapIntensity: o.env == null ? 1.35 : o.env,
    side: o.side || THREE.DoubleSide,
    vertexColors: !!o.vc
  });
  return outline(m, o.outline == null ? 0.005 : o.outline);
}

/**
 * Creates a glossy non-metallic standard material.
 *
 * Suitable for materials such as piano black and lacquered wood.
 *
 * @param {THREE.ColorRepresentation} color - The base material color.
 * @param {number} [rough=0.18] - The material roughness.
 * @param {Object} [o={}] - Material configuration options.
 * @param {number} [o.env=0.9] - Environment map intensity.
 * @param {THREE.Side} [o.side=THREE.FrontSide] - The material's side rendering mode.
 * @param {boolean} [o.vc=false] - Whether vertex colors are enabled.
 * @param {number} [o.outline=0.006] - The outline thickness.
 * @returns {THREE.Material} The configured glossy material.
 */
export function glossMat(color, rough = 0.18, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: 0,
    roughness: rough,
    envMap: STYLE.env,
    envMapIntensity: o.env == null ? 0.9 : o.env,
    side: o.side || THREE.FrontSide,
    vertexColors: !!o.vc
  });
  return outline(m, o.outline == null ? 0.006 : o.outline);
}

/**
 * Creates an unlit basic material with an optional outline.
 *
 * @param {THREE.ColorRepresentation} color - The base material color.
 * @param {Object} [o={}] - Material configuration options.
 * @param {boolean} [o.transparent=false] - Whether transparency is enabled.
 * @param {number} [o.opacity=1] - The material opacity.
 * @param {THREE.Side} [o.side=THREE.FrontSide] - The material's side rendering mode.
 * @param {boolean} [o.depthWrite=true] - Whether rendering updates the depth buffer.
 * @param {boolean} [o.additive=false] - Whether additive blending is enabled.
 * @param {THREE.Texture} [o.map] - The diffuse texture.
 * @param {boolean} [o.vc=false] - Whether vertex colors are enabled.
 * @param {boolean} [o.fog=true] - Whether the material is affected by fog.
 * @param {number} [o.outline=0] - The outline thickness.
 * @returns {THREE.Material} The configured basic material.
 */
export function basicMat(color, o = {}) {
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: !!o.transparent,
    opacity: o.opacity == null ? 1 : o.opacity,
    side: o.side || THREE.FrontSide,
    depthWrite: o.depthWrite == null ? true : o.depthWrite,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    map: o.map || null,
    vertexColors: !!o.vc,
    fog: o.fog == null ? true : o.fog
  });

  return outline(m, o.outline || 0);
}