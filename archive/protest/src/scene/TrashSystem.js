import * as THREE from 'three';
import { lambert } from './helpers.js';
import { pick, rand } from '../../../../js/utils/Random.js';

export default class TrashSystem {
  constructor(scene, sound, max = 220) {
    Object.assign(this, {
      scene,
      sound,
      max,
      items: []
    });
    // shared geometry and material: nothing is allocated on the GPU per throw
    this.kinds = [
      [new THREE.IcosahedronGeometry(.17, 0), '#f2f0e8'],
      [new THREE.CylinderGeometry(.09, .09, .28, 10), '#d63b3b'],
      [new THREE.IcosahedronGeometry(.3, 1), '#20242a'],
      [new THREE.BoxGeometry(.3, .22, .25), '#a9804f'],
      [new THREE.CylinderGeometry(.07, .1, .4, 8), '#4fae6a']
    ].map(([g, c]) => [g, lambert(c)]);
  }

  throwFrom(protester) {
    const [g, m] = pick(this.kinds), mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    protester.handPosition(mesh.position);
    const time = rand(1, 1.5), v = new THREE.Vector3(rand(-7, 7), rand(.5, 6.5), -6.9).sub(mesh.position).divideScalar(time);
    v.y += 4.9 * time;
    this.scene.add(mesh);
    this.items.push({
      mesh,
      v,
      spin: rand(-8, 8),
      rest: false
    });
    this.sound.whoosh();
    if (this.items.length > this.max) this.scene.remove(this.items.shift().mesh);
  }

  update(dt) {
    for (const o of this.items) {
      if (o.rest) continue;
      const q = o.mesh.position,
        v = o.v;
      v.y -= 9.8 * dt;
      q.addScaledVector(v, dt);
      o.mesh.rotation.x += o.spin * dt;
      o.mesh.rotation.z += o.spin * dt * .7;
      // only bounce off the wall when actually hitting it, below the roof
      if (q.z < -6.85 && v.z < 0 && Math.abs(q.x) < 8 && q.y < 9) {
        q.z = -6.85;
        v.set(v.x * .2, 0, rand(.5, 2));
        this.sound.thud();
      }
      if (q.y < .14) {
        q.y = .14;
        if (Math.abs(v.y) < 2) o.rest = true;
        else v.set(v.x * .4, -v.y * .3, v.z * .4);
      }
    }
  }
}