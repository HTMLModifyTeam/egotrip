import * as THREE from 'three';
import { randomLook } from '../data/Look.js';
import { Person } from '../../../../js/objects/person.js';
import { pick, rand } from '../../../../js/utils/Random.js';

const SIDES = [['L', 1, 0], ['R', -1, .5]];

/** A pedestrian with two actions: "walk" (eyes ahead) and "watch" (walks on while looking at the protest). */
export class Walker extends Person {
  constructor(lane, x = rand(-25, 25)) {
    super(randomLook());
    this.dir = Math.random() < .5 ? 1 : -1;
    this.speed = rand(.9, 1.5);
    this.gait = rand(0, 1);
    this.pace = 0;
    Object.assign(this.c, { groove: 0, jump: 0, bounce: 0, nod: 0 });
    this.lane = lane;
    this.root.position.set(x, 0, lane);
    this.root.rotation.y = this.dir * Math.PI / 2;
    this.setAction(Math.random() < .5 ? 'watch' : 'walk');
  }

  setAction(action) {
    this.action = action;
    this.timer = rand(2.5, 6);
    this.setBase(action === 'watch' ? pick(['wow', 'ask', 'disbelief']) : 'calm');
  }

  walk(dt, t, others = []) {
    if ((this.timer -= dt) < 0) this.setAction(this.action === 'walk' ? 'watch' : 'walk');
    const watching = this.action === 'watch', speed = this.speed * (watching ? .65 : 1), pos = this.root.position;
    pos.x += this.dir * speed * dt;
    if (Math.abs(pos.x) > 28) pos.x = -this.dir * 28;
    // someone close ahead: step to the right, then return to the lane
    const near = others.some(o => o !== this && Math.abs(o.root.position.z - pos.z) < .75 && (o.root.position.x - pos.x) * this.dir > 0 && Math.abs(o.root.position.x - pos.x) < 2);
    const lo = this.lane < 5 ? 3.15 : this.lane - .6, hi = this.lane < 5 ? 3.9 : this.lane + .6;
    const goal = near ? THREE.MathUtils.clamp(this.lane + this.dir * .7, lo, hi) : this.lane;
    pos.z += (goal - pos.z) * Math.min(1, dt * 3);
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