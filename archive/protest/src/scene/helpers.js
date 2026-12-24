import * as THREE from 'three';

export const lambert = color => new THREE.MeshLambertMaterial({ color });

export function label(text, w, h, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512 * h / w;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${c.height * .6}px sans-serif`;
  g.fillText(text, 256, c.height / 2, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }))
}