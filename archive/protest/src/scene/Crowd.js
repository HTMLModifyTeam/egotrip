import { rand } from '../../../../js/utils/Random.js';
import Protester from './Protester.js';

export default class Crowd {
  constructor(scene, rows = 3, cols = 6) {
    this.members = [];
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < cols; i++) {
        const p = new Protester((i - (cols - 1) / 2) * 1.7 + rand(-.2, .2) + (r % 2) * .7, -1 + r * 2 + rand(-.2, .2), (i + r * 2) % 4 === 1);
        scene.add(p.root);
        this.members.push(p);
      }
  }

  get throwers() {
    return this.members.filter(p => !p.holder);
  }

  update(dt, t, onThrow, lookAt = null) {
    for (const p of this.members) {
      if (lookAt) p.person.c.look.copy(lookAt).setY(1.6);
      if (p.update(dt, t)) onThrow(p);
    }
  }
}