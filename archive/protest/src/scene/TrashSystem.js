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
    this.tomato = [new THREE.IcosahedronGeometry(.2, 1), lambert('#df332d')];
    this.leaf = lambert('#398546');
    this.leafShape = new THREE.ConeGeometry(.055, .13, 5);
  }

  throwFrom(protester, target = null, tomato = false) {
    const [g, m] = tomato ? this.tomato : pick(this.kinds), mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    protester.handPosition(mesh.position);
    mesh.position.x += rand(-.08, .08);
    mesh.position.y += rand(-.03, .08);
    mesh.position.z += rand(-.06, .06);
    let v;
    if (target) {
      const flight = rand(.72, 1.3);
      const aim = target.clone().add(new THREE.Vector3(rand(-.8, .8), rand(1.05, 2.15), rand(-.45, .45)));
      v = aim.sub(mesh.position).divideScalar(flight);
      v.x += rand(-1.4, 1.4);
      v.z += rand(-1.25, 1.25);
      v.y += 4.9 * flight + rand(-.6, .9);
    } else {
      v = new THREE.Vector3(rand(-8.5, 8.5), rand(4.1, 10.5), rand(-13, -4.2));
    }
    if (tomato) {
      const leaf = new THREE.Mesh(this.leafShape, this.leaf);
      leaf.position.y = .17;
      mesh.add(leaf)
    }
    this.scene.add(mesh);
    this.items.push({ mesh, v, spin: rand(-8, 8), rest: false, target: !!target });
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