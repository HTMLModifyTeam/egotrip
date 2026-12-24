import * as THREE from 'three';
import { BONE, NOW } from '../../../../js/data/data.js';
import { Person } from '../../../../js/objects/person.js';
import { pick, rand } from '../../../../js/utils/Random.js';
import { label, lambert } from './helpers.js';

const SLOGANS = ['검열 반대', '기준을 공개하라', '게임은 죄가 없다', '소통하라', '투명한 심의', '혐규 돌려내!'];

export default class Protester {
  constructor(x, z, holder) {
    const p = this.person = new Person({
      skin: pick(['#f6c9a2', '#e8b088', '#fbd9bd']),
      top: pick(['#ee4a2c', '#2f5bd8', '#13a08a', '#ffbf2e', '#7b3fb0', '#ff7aa8', '#3aa860']),
      pants: pick(['#22244a', '#3b3b3b', '#7a4222']),
      hairColor: pick(['#2a2018', '#4a2f1d', '#1d1a18']),
      hair: pick(['short', 'curly', 'bob', 'long', 'pony', 'bun']),
      topStyle: pick(['tee', 'hoodie', 'jacket', 'shirt']),
      glasses: Math.random() < .25 ? '#221a2b' : null,
      h: rand(.95, 1.06),
      seed: 1 + rand(0, 999) | 0
    });

    this.root = p.root;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = Math.PI + rand(-.2, .2);
    this.root.updateMatrixWorld(true);
    p.setBase(pick(['angry', 'angry', 'shout', 'stank']));
    p.c.look.set(x * .5, 2.5, -7);
    Object.assign(p.c, {
      bounce: .8,
      groove: .8,
      nod: .6,
      jump: holder ? 0 : rand(0, .5)
    });
    this.home = p.c.look.clone();
    this.facing = this.root.rotation.y;
    this.angry = false;
    this.holder = holder;
    this.period = rand(1.8, 3.5);
    this.clock = rand(0, 2);
    this.thrown = false;
    if (holder) this.addSign();
  }

  addSign() {
    this.sign = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.3, .06), lambert('#8a6a42'));
    stick.position.y = 2;
    const front = label(pick(SLOGANS), 1.4, .55, '#fff4de', '#b3161b');
    front.position.set(0, 2.85, .04);
    const back = front.clone();
    back.rotation.y = Math.PI;
    back.position.z = -.04;
    this.sign.add(stick, front, back);
    this.sign.position.z = .36;
    this.root.add(this.sign);
  }

  handPosition(out) {
    return this.person.bones[BONE.handR].getWorldPosition(out);
  }

  /** Returns true on the frame the protester lets go of the trash. */
  update(dt, t, target) {
    // when the official comes out, everyone turns to him and yells
    const who = this.person,
      turn = target ? Math.atan2(target.x - this.root.position.x, target.z - this.root.position.z) : this.facing;
    this.root.rotation.y += Math.atan2(Math.sin(turn - this.root.rotation.y), Math.cos(turn - this.root.rotation.y)) * Math.min(1, dt * 4);
    this.root.updateMatrixWorld(true);
    if (target) who.c.look.set(target.x, 1.6, target.z);
    else who.c.look.copy(this.home);
    if (!!target !== this.angry) {
      this.angry = !!target;
      who.setBase(target ? 'shout' : 'angry');
    }
    const p = this.person,
      wave = Math.sin(t * 7 + p.c.phase * 3),
      at = (...v) => p.local(...v);
    NOW.t = t;
    NOW.dt = dt;
    this.clock += dt;
    const u = this.clock / this.period;
    if (this.holder) {
      for (const [s, x] of [['L', .17], ['R', -.17]]) p.reach(s, at(x, 1.6 * p.h + wave * .07, .34), at(x * 5, 1, 0), null, 'grip');
      this.sign.rotation.z = Math.sin(t * 3 + this.period) * .12;
    } else {
      p.reach('L', at(.38, 1.6 + Math.abs(wave) * .22, .15), at(1, 1, -.3), null, 'fist');
      p.reach('R', u < .6 ? at(-.3, 1.05, .15) : u < .8 ? at(-.38, 1.7, -.3) : at(-.2, 1.5, .5), at(-1, 1, -.5), null, u < .87 ? 'grip' : 'spread');
    }
    p.update(dt, t, t * 2);
    const release = !this.holder && u > .83 && !this.thrown;
    if (release) this.thrown = true;
    if (u >= 1) {
      this.clock = 0;
      this.thrown = false;
    }
    return release;
  }
}