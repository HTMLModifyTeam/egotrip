import * as THREE from 'three';
import { Person } from '../../../../js/objects/person.js';
import { pick, rand } from '../../../../js/utils/Random.js';

const SIDES = [['L', 1, 0], ['R', -1, .5]];

/** A pedestrian with two actions: "walk" (eyes ahead) and "watch" (walks on while looking at the protest). */
export class Walker extends Person {
  constructor(lane, x = rand(-25, 25)) {
    super({
      skin: pick(['#f6c9a2', '#e8b088', '#fbd9bd']),
      top: pick(['#8c6f5a', '#4d7c8a', '#c9584c', '#6b7f4e', '#4a4f6a']),
      pants: pick(['#22244a', '#3b3b3b', '#7a4222']),
      hair: pick(['short', 'bob', 'long', 'bun', 'side']), topStyle: pick(['tee', 'hoodie', 'jacket', 'shirt']),
      h: rand(.92, 1.05), seed: 1 + rand(0, 999) | 0
    });

    this.dir = Math.random() < .5 ? 1 : -1;
    this.speed = rand(.9, 1.5);
    this.gait = rand(0, 1);
    this.pace = 0;
    Object.assign(this.c, { groove: 0, jump: 0, bounce: 0, nod: 0 });
    this.root.position.set(x, 0, lane);
    this.root.rotation.y = this.dir * Math.PI / 2;
    this.setAction(Math.random() < .5 ? 'watch' : 'walk');
  }

  setAction(action) {
    this.action = action;
    this.timer = rand(2.5, 6);
    this.setBase(action === 'watch' ? pick(['wow', 'ask', 'disbelief']) : 'calm');
  }

  walk(dt, t) {
    if ((this.timer -= dt) < 0) this.setAction(this.action === 'walk' ? 'watch' : 'walk');
    const watching = this.action === 'watch', speed = this.speed * (watching ? .65 : 1), pos = this.root.position;
    pos.x += this.dir * speed * dt;
    if (Math.abs(pos.x) > 28) pos.x = -this.dir * 28;
    this.pace = speed * dt;
    this.gait = (this.gait + this.pace / (.8 * this.h)) % 1; // tied to distance so feet do not slide
    this.root.updateMatrixWorld(true);
    if (watching) this.c.look.set(THREE.MathUtils.clamp(pos.x, -4, 4), 1.5, 1);
    else this.local(0, 1.45 * this.h, 6, this.c.look);
    for (const [s, x, off] of SIDES) {
      const swing = Math.sin((this.gait + off) * Math.PI * 2);
      this.reach(s, this.local(x * .33, .8 * this.h, -swing * .22), this.local(x * 2, 1, -1.5), null, 'relax');
    }
    this.update(dt, t, 0);
  }

  updateLegs() {
    const h = this.h, step = .2 * h;
    for (const [s, x, off] of SIDES) {
      const bones = this.limbs[s], ph = (this.gait + off) % 1, k = (ph - .5) * 2;
      const planted = ph < .5;
      const fz = planted ? step * (1 - 4 * ph) : -step + 2 * step * k * k * (3 - 2 * k);
      const fy = this.P.ankle + (planted ? 0 : Math.sin(Math.PI * k) * .09);
      this.ik2(bones.thigh, bones.shin, this.local(x * .11 * this.w, fy, fz), this.local(x * .12, this.restW[bones.shin].y + .3, 1.5), this.P.thighLen, this.P.shinLen);
      this.bones[bones.foot].quaternion.setFromRotationMatrix(this.bones[bones.shin].matrixWorld).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(this.root.matrixWorld));
    }
  }
}
