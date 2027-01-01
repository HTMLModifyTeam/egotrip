import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAX_INFLUENCES = 4;
const GROUP_COUNT = 3;
const ROOT_BONE = 0;
const KEPT_ATTRIBUTES = new Set(['position', 'normal']);

export class Rig {
  constructor() {
    this.parts = Array.from({ length: GROUP_COUNT }, () => []);
    this.groupsUsed = Array(GROUP_COUNT).fill(false);
  }

  add(geo, color, bone, m = null, group = 0, tint = null) {
    const list = this.parts[group];
    if (!list) throw new Error(`Rig.add: unknown group ${group}`);

    const part = this.#prepare(geo, m);
    this.#paint(part, color, tint);
    this.#skin(part, bone);
    list.push(part);
  }

  build() {
    this.groupsUsed = this.parts.map(list => list.length > 0);
    const groups = this.parts.filter(list => list.length).map(list => this.#merge(list, false));
    if (!groups.length) throw new Error('Rig.build: no parts were added');

    const geometry = this.#merge(groups, true);
    for (const part of [...this.parts.flat(), ...groups]) part.dispose();
    for (const list of this.parts) list.length = 0;
    return geometry;
  }

  #prepare(geo, matrix) {
    for (const name of Object.keys(geo.attributes))
      if (!KEPT_ATTRIBUTES.has(name)) geo.deleteAttribute(name);

    const part = geo.index ? geo : mergeVertices(geo);
    if (part !== geo) geo.dispose();

    if (matrix) {
      part.applyMatrix4(matrix);
      if (matrix.determinant() < 0) this.#flipWinding(part);
    }
    if (!part.attributes.normal) part.computeVertexNormals();
    return part;
  }

  #flipWinding(geo) {
    const index = geo.index;
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, second);
    }
  }

  #paint(geo, color, tint) {
    const position = geo.attributes.position;
    const base = new THREE.Color(color);
    const scratch = new THREE.Color(), point = new THREE.Vector3();
    const colors = new Float32Array(position.count * 3);

    for (let i = 0; i < position.count; i++) {
      const picked = tint ? tint(point.fromBufferAttribute(position, i), scratch.copy(base)) || base : base;
      picked.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  #skin(geo, bone) {
    const position = geo.attributes.position;
    const indices = new Uint16Array(position.count * MAX_INFLUENCES);
    const weights = new Float32Array(position.count * MAX_INFLUENCES);
    const point = new THREE.Vector3();
    const rigid = typeof bone === 'number' ? [[bone, 1]] : null;

    for (let i = 0; i < position.count; i++) {
      const influences = rigid || this.#strongest(bone(point.fromBufferAttribute(position, i)));
      const total = influences.reduce((sum, [, weight]) => sum + weight, 0);
      const offset = i * MAX_INFLUENCES;

      influences.forEach(([index, weight], k) => {
        indices[offset + k] = index;
        weights[offset + k] = weight / total;
      });
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(indices, MAX_INFLUENCES));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, MAX_INFLUENCES));
  }

  #strongest(influences) {
    const active = influences.filter(([, weight]) => weight > 0);
    if (!active.length) return [[ROOT_BONE, 1]];
    if (active.length <= MAX_INFLUENCES) return active;
    return active.sort((a, b) => b[1] - a[1]).slice(0, MAX_INFLUENCES);
  }

  #merge(list, useGroups) {
    const merged = mergeGeometries(list, useGroups);
    if (!merged) throw new Error('Rig.build: could not merge geometries, check that their attributes match');
    return merged;
  }
}
