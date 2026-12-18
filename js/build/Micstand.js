import * as THREE from 'three';
import { glossMat, metalMat } from '../objects/Material.js';
import RBox from '../objects/RBox.js';
import { cyl, mesh } from '../utils/GeomUtils.js';
import { V3 } from '../utils/Vector.js';
import { applyVertexColor, mergeVC } from '../utils/Vertex.js';
import { bar, anchor } from './Objects.js';

// 마이크 스탠드: 원점 = 바닥 중심. 붐 암이 -z 쪽으로 뻗고 마이크 헤드가 끝에 (높이 ≈ 1.5)
export default function makeMicStand(h = 1.45, boom = 0.55) {
  const g = new THREE.Group();
  g.name = 'micStand';
  const black = glossMat('#23212a', 0.4, {
    outline: 0.0035
  });
  const chrome = metalMat('#dfe5ec', 0.15, {
    outline: 0.003
  });
  const grille = metalMat('#9aa3ad', 0.5, {
    outline: 0.003
  });
  const K = [],
    C = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 6;
    K.push(bar([0, 0.09, 0], [Math.cos(a) * 0.3, 0.012, Math.sin(a) * 0.3], 0.009, 8));
    K.push(new THREE.SphereGeometry(0.018, 8, 6).scale(1, 0.6, 1).translate(Math.cos(a) * 0.3, 0.01, Math.sin(a) * 0.3));
  }
  K.push(cyl("y", 0.015, h * 0.55, 0, h * 0.275, 0, 10));
  C.push(cyl("y", 0.011, h * 0.5, 0, h * 0.75, 0, 10));
  K.push(cyl("y", 0.022, 0.04, 0, h * 0.55, 0, 12));
  // 붐: 꼭대기 관절에서 -z 로 앞으로 살짝 내려감, 뒤쪽 균형추
  const top = V3(0, h, 0),
    tip = V3(0, h - 0.08, -boom);
  K.push(cyl("y", 0.024, 0.05, 0, h, 0, 12));
  C.push(bar(top.toArray(), tip.toArray(), 0.009, 8));
  K.push(bar(top.toArray(), [0, h + 0.03, 0.2], 0.009, 8));
  K.push(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1, 1.4).translate(0, h + 0.03, 0.2));
  // 마이크: 클립 + 몸통(검정) + 그릴(은회색 공)
  const mp = tip.clone().add(V3(0, -0.01, -0.03));
  K.push(RBox.create(0.03, 0.03, 0.05, 0.008, 2).translate(mp.x, mp.y + 0.01, mp.z + 0.02));
  K.push(cyl("z", 0.016, 0.13, mp.x, mp.y, mp.z - 0.05, 14, 0.019));
  g.add(mesh(mergeVC(K.map(q => applyVertexColor(q, '#ffffff'))), black));
  g.add(mesh(mergeVC(C.map(q => applyVertexColor(q, '#ffffff'))), chrome));
  g.add(mesh(new THREE.SphereGeometry(0.03, 16, 12).scale(1, 1, 1.15).translate(mp.x, mp.y, mp.z - 0.13), grille));
  anchor(g, 'mic', mp.x, mp.y, mp.z - 0.13);
  return g;
}
