import { rand } from '../../../../js/utils/Random.js';
import Protester from './Protester.js';

const AREA = { x: 8, front: -3.2, back: 3, gap: 1.05 };
export default class Crowd {
  constructor(scene, count = Math.round(rand(20, 26))) {
    // random clusters around a few "leaders", never closer than AREA.gap
    const hubs = [[0, -1.5], [-4.5, .5], [4.5, .5]], spots = [];
    for (let tries = 0; spots.length < count && tries < 3000; tries++) {
      const [hx, hz] = hubs[spots.length % hubs.length], a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 4;
      const x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r * .8;
      if (Math.abs(x) <= AREA.x && z >= AREA.front && z <= AREA.back && spots.every(s => Math.hypot(s[0] - x, s[1] - z) >= AREA.gap)) spots.push([x, z]);
    }
    // the rear third can hold signs more often, so they do not hide the throwers
    this.members = spots.map(([x, z]) => new Protester(x, z, Math.random() < (z > .8 ? .55 : .15)));
    for (const p of this.members) scene.add(p.root);
  }

  get throwers() {
    return this.members.filter(p => !p.holder);
  }

  update(dt, t, onThrow, target = null) {
    for (const p of this.members) if (p.update(dt, t, target)) onThrow(p);
  }
}