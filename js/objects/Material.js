import * as THREE from 'three';
import { STYLE } from '../data/data.js';

// 외곽선 설정 (thickness는 화면 기준, 0이면 외곽선 없음)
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

// 금속: 나팔 안쪽까지 보이도록 기본 양면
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
// 광택 있는 비금속 (피아노 검정, 래커칠 나무)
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