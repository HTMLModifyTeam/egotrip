import * as THREE from 'three';
import { glossMat, toonMat } from '../objects/Material.js';
import { canvasTex } from '../utils/Canvas.js';
import { mesh } from '../utils/GeomUtils.js';

// 모니터 웨지: 원점 = 바닥 중심, 경사면이 +z 를 향함(연주자 쪽). 검정 몸통 + 그릴 (그릴 텍스처는 인스턴스끼리 공유 → 병합 가능)
let _monGrilleTex = null;

export default function makeMonitor(w = 0.5, hBack = 0.3, d = 0.4) {
  const g = new THREE.Group();
  g.name = 'monitor';
  const black = glossMat('#24222b', 0.5, {
    outline: 0.0045
  });
  _monGrilleTex = _monGrilleTex || canvasTex(64, 64, (c, W) => {
    c.fillStyle = '#1b1a20';
    c.fillRect(0, 0, W, W);
    c.fillStyle = '#4a4650';
    for (let y = 4; y < W; y += 8)
      for (let x = 4; x < W; x += 8) {
        c.beginPath();
        c.arc(x, y, 2.2, 0, Math.PI * 2);
        c.fill();
      }
  }, [6, 4]);
  const grille = toonMat('#ffffff', {
    map: _monGrilleTex,
    outline: 0
  });
  // 사다리꼴 단면 (xz 로 그려 y 로 돌출 → 돌려 세움)
  const sh = new THREE.Shape();
  sh.moveTo(-d / 2, 0);
  sh.lineTo(d / 2, 0);
  sh.lineTo(d / 2, hBack);
  sh.lineTo(-d / 2 + 0.06, hBack * 0.3);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(-Math.PI / 2); // 돌출(z) → x, 단면 x → -z … 경사면이 +z 쪽
  geo.rotateY(Math.PI);
  g.add(mesh(geo, black, true, true));
  // 경사면 그릴 (앞쪽 윗면)
  const a = Math.atan2(hBack - hBack * 0.3, d - 0.06);
  const gp = new THREE.PlaneGeometry(w - 0.06, Math.hypot(hBack * 0.7, d - 0.06) - 0.06);
  gp.rotateX(-Math.PI / 2 + a);
  gp.translate(0, hBack * 0.65 + 0.012, 0.02 - 0.0);
  const gm = mesh(gp, grille, false);
  gm.position.z = 0.0;
  g.add(gm);
  g.add(mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 20, Math.PI).rotateX(-Math.PI / 2).rotateZ(0).translate(0, hBack + 0.004, -d / 2 + 0.08), black));
  return g;
}