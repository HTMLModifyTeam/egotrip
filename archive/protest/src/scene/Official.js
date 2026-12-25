import { Person } from '../../../../js/objects/person.js';
import { rand } from '../../../../js/utils/Random.js';
import { label } from './helpers.js';

const HOME = -7.2, SPOT = -5.35; // doorway, and just behind the barrier (z -4.8)
const LINES = ['조용히 하세요!', '검토 중입니다!', '규정대로 했습니다!', '당장 해산하세요!', '쓰레기 던지지 마세요!', '민원은 서면으로!', '답변은 추후에!', '업무 방해입니다!', '경찰 부른다!'];
const PANIC = ['으악! 그만!', '내 양복!', '점심 먹고 올게요!', '담당자가 없어요!'];
const PHASES = [
  ['enter', 1.8],
  ['shush', 1.1],
  ['scold', 2.4],
  ['scare', 1.2],
  ['flee', 1.1]
];
const FACE = {
  enter: 'angry',
  shush: 'focus',
  scold: 'shout',
  scare: 'gasp',
  flee: 'scream'
};

export default class Official {
  constructor(scene, sound) {
    this.sound = sound;
    const p = this.person = new Person({
      name: 'committee official',
      skin: '#efc59e',
      top: '#243653',
      jacket: '#243653',
      shirt: '#f2ead8',
      tie: '#b63732',
      topStyle: 'blazer',
      pants: '#282b36',
      shoes: '#242126',
      hair: 'short',
      hairColor: '#28201b',
      glasses: '#26242a',
      h: 1.02
    }, { lod: 1 });
    this.root = p.root;
    scene.add(this.root);
    const bubble = text => {
      const m = label(text, 3.4, .7, '#fff4de', '#14315c');
      m.visible = false;
      this.root.add(m);
      return { text, m };
    };
    this.lines = LINES.map(bubble);
    this.panic = PANIC.map(bubble);
    this.line = null;
    this.gait = 0;
    this.walking = false;
    const legs = p.updateLegs.bind(p);
    p.updateLegs = (st, c) => this.walking ? this.stride() : legs(st, c);
    this.rest(rand(3, 7));
  }

  rest(delay) {
    this.delay = delay;
    this.phase = null;
    this.active = false;
    this.walking = false;
    this.root.visible = false;
    if (this.line) this.line.m.visible = false;
  }

  enter(name) {
    this.phase = name;
    this.time = 0;
    this.person.setBase(FACE[name]);
    if (name === 'scold') this.say(this.lines);
    else if (name === 'scare') this.say(this.panic);
    else if (name !== 'flee') this.say(null);
  }

  say(list) {
    if (this.line) this.line.m.visible = false;
    if (!list) return;
    const choices = list.filter(l => l.text !== this.last); // never the same line twice in a row
    this.line = choices[Math.random() * choices.length | 0];
    this.last = this.line.text;
    this.line.m.visible = true;
    this.sound?.angry(this.line.text);
  }

  stride() {
    const p = this.person, h = p.h;
    for (const [s, x, off] of [['L', 1, 0], ['R', -1, .5]]) {
      const bones = p.limbs[s], ph = (this.gait + off) % 1, k = (ph - .5) * 2;
      const z = ph < .5 ? .2 * h * (1 - 4 * ph) : .2 * h * (-1 + 2 * k * k * (3 - 2 * k));
      const y = p.P.ankle + (ph < .5 ? 0 : Math.sin(Math.PI * k) * .1);
      p.ik2(bones.thigh, bones.shin, p.local(x * .11 * p.w, y, z), p.local(x * .12, p.restW[bones.shin].y + .3, 1.5), p.P.thighLen, p.P.shinLen);
      p.bones[bones.foot].quaternion.setFromRotationMatrix(p.bones[bones.shin].matrixWorld).invert().multiply(p.root.quaternion.clone());
    }
  }
  arm(side, x, y, z, hand) {
    const p = this.person, sx = side === 'L' ? 1 : -1;
    p.reach(side, p.local(sx * x, y * p.h, z), p.local(sx * 2, .9, -1), null, hand);
  }
  update(dt, t, camera, protesters = []) {
    if (!this.phase) {
      if ((this.delay -= dt) > 0) return;
      this.root.position.set(0, 0, HOME);
      this.root.visible = this.active = true;
      this.enter('enter');
    }

    let i = PHASES.findIndex(([n]) => n === this.phase);
    this.time += dt;
    if (this.time >= PHASES[i][1]) {
      if (++i === PHASES.length) return this.rest(rand(6, 18)); // comes back after a random pause
      this.enter(PHASES[i][0]);
    }
    const name = this.phase,
      u = this.time / PHASES[i][1],
      p = this.person,
      c = p.c,
      ease = u * u * (3 - 2 * u);
    const back = SPOT - .35; // stumbles one step backwards when scared
    const z = name === 'enter' ? HOME + (SPOT - HOME) * ease : name === 'flee' ? back + (HOME - back) * u * u : name === 'scare' ? SPOT + (back - SPOT) * Math.min(1, u * 3) : SPOT;
    this.walking = name === 'enter' || name === 'flee';
    if (this.walking) this.gait = (this.gait + Math.abs(z - this.root.position.z) / (.8 * p.h)) % 1;
    this.root.position.set(0, name === 'scare' ? Math.sin(Math.min(1, u * 3) * Math.PI) * .15 : 0, z);
    this.root.rotation.y = name === 'flee' ? Math.PI : 0;
    this.root.updateMatrixWorld(true);
    Object.assign(c, {
      step: 0,
      bounce: this.walking ? .2 : .1,
      groove: .2,
      jump: 0,
      nod: name === 'scold' ? 1 : 0,
      headShake: name === 'shush' ? .35 : 0,
      lean: name === 'scold' ? .3 : name === 'scare' ? -.55 : name === 'flee' ? .4 : 0
    });
    const swing = Math.sin(this.gait * Math.PI * 2);
    if (name === 'enter') {
      this.arm('L', .34, .82, -swing * .25, 'fist');
      this.arm('R', .34, .82, swing * .25, 'fist');
    } else if (name === 'shush') {
      this.arm('R', .03, 1.42, .3, 'point');
      this.arm('L', .3, .9, .02, 'fist');
    } else if (name === 'scold') {
      const jab = Math.abs(Math.sin(this.time * 9));
      this.arm('R', .2, 1.2 + jab * .15, .35 + jab * .18, 'point');
      this.arm('L', .3, .9, .02, 'fist');
    } else if (name === 'scare') {
      this.arm('L', .24, 1.6, .22, 'spread');
      this.arm('R', .24, 1.6, .22, 'spread');
    } else {
      const flail = Math.sin(t * 22) * .2;
      this.arm('L', .42, 1.55 + flail, 0, 'spread');
      this.arm('R', .42, 1.55 - flail, 0, 'spread');
    }
    if (protesters.length) c.look.set(protesters.reduce((a, q) => a + q.root.position.x, 0) / protesters.length, 1.55, 1.5);
    else c.look.set(0, 1.55, 1.5);
    if (name === 'flee') c.look.set(0, 1.5, HOME - 3);
    p.update(dt, t, t * 2);
    if (this.line) {
      const m = this.line.m;
      m.position.set(0, 2.55 + Math.sin(t * 25) * .03, 0);
      m.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
    }
  }
}