import { pick } from '../../../../js/utils/Random.js';
import { label } from './helpers.js';

export default class BooBubbles {
  constructor(scene, crowd, sound, count = 7) {
    this.crowd = crowd;
    this.sound = sound;
    this.items = Array.from({ length: count }, (_, i) => {
      const mesh = label(pick(['우우~', '우우우!', '우~']), 1.4, .7, 'rgba(255,255,255,.92)', '#222');
      scene.add(mesh);
      return { mesh, who: pick(crowd.members), age: i * .35 };
    });
  }

  update(dt, camera, onBoo = () => {}) {
    for (const o of this.items) {
      o.age += dt;
      if (o.age > 2) {
        o.age = 0;
        o.who = pick(this.crowd.members);
        this.sound.boo();
        onBoo();
      } // voice matches the new bubble
      o.mesh.position.copy(o.who.root.position).setY(2.3 + o.age * .6);
      o.mesh.scale.setScalar(Math.max(.001, Math.min(1, o.age * 5, (2 - o.age) * 3)));
      o.mesh.quaternion.copy(camera.quaternion);
    }
  }
}