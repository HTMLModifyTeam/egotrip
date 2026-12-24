import * as THREE from 'three';
import { PEOPLE_MAT } from '../../../../js/data/faces.js';
import { STYLE } from '../../../../js/data/data.js';
import { toonVC } from '../../../../js/utils/Vertex.js';

export function initPeopleMaterials() {
  PEOPLE_MAT.body = toonVC({ outline: 0.0055 });
  PEOPLE_MAT.face = toonVC({ outline: 0.0026, soft: true });
  PEOPLE_MAT.decal = toonVC({ outline: 0  });
}
const cache = new Map();

function line(w) {
  if (!cache.has(w)) {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(...STYLE.outlineColor),
      side: THREE.BackSide,
      visible: w > 0
    });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec3 on=vec3(normal);
  #ifdef USE_SKINNING
  on=vec4(skinMatrix*vec4(on,0.0)).xyz;
  #endif
  vec2 od=(projectionMatrix*vec4(normalize(normalMatrix*on),0.0)).xy;
  gl_Position.xy+=od/max(length(od),1e-4)*${w.toFixed(4)}*gl_Position.w;`)
    };
    m.customProgramCacheKey = () => 'o' + w;
    cache.set(w, m)
  }
  return cache.get(w)
}

export function addOutline(p) {
  const o = new THREE.SkinnedMesh(p.mesh.geometry, p.mesh.material.map(m => line(m.userData.outline)));
  o.frustumCulled = false;
  p.root.add(o);
  o.bind(p.mesh.skeleton, p.mesh.bindMatrix)
}