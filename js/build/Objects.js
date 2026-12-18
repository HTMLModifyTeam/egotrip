import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import glowTexture from '../textures/GlowTexture.js';
import { V3 } from '../utils/Vector.js';

// 전구·점 조명용 Points (한 번의 드로우콜로 여러 개의 빛 번짐)
export function glowPoints(positions, color, size, opacity = 0.9) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const m = new THREE.PointsMaterial({
    map: glowTexture(),
    color: new THREE.Color(color),
    size,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  return new THREE.Points(geo, m);
}

// 두 점을 잇는 막대 (양 끝에 살짝 두꺼운 플랜지 선택)
export function bar(a, b, r, rs = 10, flange = 0) {
  const A = V3(...a);
  const B = V3(...b);
  const d = B.clone().sub(A);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, rs);
  const list = [g];
  if (flange) {
    list.push(new THREE.CylinderGeometry(r * 1.7, r * 1.7, flange, rs).translate(0, len / 2 - flange / 2, 0));
    list.push(new THREE.CylinderGeometry(r * 1.7, r * 1.7, flange, rs).translate(0, -len / 2 + flange / 2, 0));
  }
  const geo = mergeGeometries(list.map(q => q.toNonIndexed()), false);
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize());
  geo.applyQuaternion(q);
  geo.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return geo;
}

// 비어 있는 기준점 (손 위치·연주 지점 등)
export function anchor(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Object3D();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}