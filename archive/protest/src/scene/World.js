import * as THREE from 'three';
import { lambert, label } from './helpers.js';

export default class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9db4c8');
    this.scene.fog = new THREE.Fog('#9db4c8', 35, 70);
    this.scene.add(new THREE.HemisphereLight('#fff', '#556', 1.8));
    const sun = new THREE.DirectionalLight('#fff1dc', 2);
    sun.position.set(8, 16, 12);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20
    });
    sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(sun);
    this.building = new THREE.Group();
    this.scene.add(this.building);
    this.box(this.scene, [80, .2, 80], '#8d9097', [0, -.1, 0]);
    const b = (s, c, p) => this.box(this.building, s, c, p);
    b([16, 9, 4], '#cfcabf', [0, 4.5, -9]);
    b([17, .5, 4.6], '#55585f', [0, 9.2, -9]);
    for (let x = -6; x <= 6; x += 2.4)
      for (let y = 3.6; y < 7; y += 1.8) b([1.5, 1.1, .1], '#34495e', [x, y, -6.98]);
    b([2.6, 2.4, .1], '#22282f', [0, 1.2, -6.96]);
    b([5, .3, 1.6], '#55585f', [0, 2.7, -6.4]);
    for (let x = -8; x <= 8; x += 1.6) {
      b([1.4, .1, .1], '#e5b53a', [x, .9, -4.8]);
      b([.1, .9, .1], '#333', [x, .45, -4.8]);
    }
    const sign = label('게임물관리위원회', 9, 1.3, '#14315c', '#fff');
    sign.position.set(0, 8, -6.9);
    this.building.add(sign);
  }

  box(parent, size, color, pos) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), lambert(color));
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
  }
}