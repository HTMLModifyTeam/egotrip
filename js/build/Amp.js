import * as THREE from 'three';
import { applyVertexColor, mergeVC } from '../utils/Vertex.js';
import { glossMat, metalMat, toonMat } from '../objects/Material.js';
import { canvasTex } from '../utils/Canvas.js';
import { cyl, mesh } from '../utils/GeomUtils.js';
import RBox from '../objects/RBox.js';

// 베이스 앰프 (콤보): 원점 = 바닥 중심, 앞면 +z. 크림 톨렉스 + 검정 그릴 + 크롬 손잡이·노브
export default function makeAmp(w = 0.62, h = 0.72, d = 0.42) {
  const g = new THREE.Group();
  g.name = 'amp';
  const tolex = toonMat('#f3e3bf', {
    outline: 0.0045
  });
  const black = glossMat('#1d1b22', 0.45, {
    outline: 0.0035
  });
  const chrome = metalMat('#dfe5ec', 0.2, {
    outline: 0.003
  });
  const grilleTex = canvasTex(128, 128, (c, W) => {
    c.fillStyle = '#1a1a22';
    c.fillRect(0, 0, W, W);
    c.strokeStyle = '#5a5248';
    c.lineWidth = 3;
    for (let i = -W; i < W * 2; i += 10) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + W, W);
      c.stroke();
      c.beginPath();
      c.moveTo(i, W);
      c.lineTo(i + W, 0);
      c.stroke();
    }
  }, [3, 3]);
  const grille = toonMat('#ffffff', {
    map: grilleTex,
    outline: 0
  });
  g.add(mesh(RBox.create(w, h, d, 0.03, 3).translate(0, h / 2, 0), tolex, true, true));
  g.add(mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.2).translate(0, h / 2 - 0.04, d / 2 + 0.001), grille, false));
  const K = [RBox.create(w - 0.06, 0.012, 0.01, 0.003, 1).translate(0, h - 0.08, d / 2 + 0.004), RBox.create(w - 0.06, 0.012, 0.01, 0.003, 1).translate(0, 0.06, d / 2 + 0.004)];
  for (const sx of [-1, 1]) K.push(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 0.5, 1).translate(sx * (w / 2 - 0.06), 0.012, d / 2 - 0.08), new THREE.SphereGeometry(0.02, 8, 6).scale(1, 0.5, 1).translate(sx * (w / 2 - 0.06), 0.012, -d / 2 + 0.08));
  K.push(RBox.create(w - 0.12, 0.05, d - 0.1, 0.01, 2).translate(0, h - 0.045, 0)); // 윗면 컨트롤 패널
  g.add(mesh(mergeVC(K.map(q => applyVertexColor(q, '#ffffff'))), black));
  const C = [];
  for (let i = 0; i < 6; i++) C.push(cyl("y", 0.013, 0.02, -w / 2 + 0.1 + i * 0.075, h - 0.01, 0.04, 10));
  C.push(new THREE.TorusGeometry(0.075, 0.009, 8, 20, Math.PI).translate(0, h + 0.005, -0.03)); // 손잡이
  g.add(mesh(mergeVC(C.map(q => applyVertexColor(q, '#ffffff'))), chrome));
  return g;
}