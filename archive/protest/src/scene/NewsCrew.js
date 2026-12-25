import * as THREE from 'three';
import { pick, rand } from '../../../../js/utils/Random.js';
import { label, lambert } from './helpers.js';
import { Walker } from './Walker.js';

const LANE = 6.2, CURB = 4.95, PARK = 11; // the near lane drives toward -x
const DOOR = new THREE.Vector3(PARK, 0, 4.1);
const NEWS = ['현장에 나와 있습니다!', '시민들이 모였습니다!', '위원회는 답이 없습니다!', '쓰레기가 쌓이고 있습니다!', '지금까지 현장이었습니다!'];

/** A reporter or cameraman: walks like a pedestrian, but holds a prop while working. */
class Member extends Walker {
  constructor(role, spot) {
    super(3.2);
    this.role = role;
    this.spot = spot;
    this.speed = 1.5;
    this.working = false;
    this.setBase('calm');
    this.prop = new THREE.Group();
    const part = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, lambert(color)); m.position.set(x, y, z); this.prop.add(m); return m; };
    if (role === 'reporter') {
      part(new THREE.CylinderGeometry(.025, .025, .22, 8), '#222222', 0, 0, 0);
      part(new THREE.SphereGeometry(.06, 10, 8), '#d8231c', 0, .14, 0);
      this.prop.position.set(-.1, 1.3 * this.h, .3);
    } else {
      part(new THREE.BoxGeometry(.22, .24, .46), '#2a2d33', 0, 0, 0);
      part(new THREE.CylinderGeometry(.08, .08, .16, 12), '#111111', 0, 0, .3).rotation.x = Math.PI / 2;
      this.rec = part(new THREE.SphereGeometry(.035, 8, 6), '#ff2a1f', 0, .16, .12);
      this.prop.position.set(-.24, 1.62 * this.h, .14);
    }
    this.root.add(this.prop);
    this.root.visible = false;
  }

  /** Walks to a point; returns true on arrival. */
  goTo(point, dt, t) {
    const there = this.moveTo(point, dt);
    this.gait = (this.gait + this.pace / (.8 * this.h)) % 1;
    this.act(dt, t, null);
    return there;
  }

  act(dt, t, facing) {
    if (facing) { this.pace = 0; this.gait = 0; this.root.rotation.y = Math.atan2(facing.x - this.root.position.x, facing.z - this.root.position.z); }
    this.root.updateMatrixWorld(true);
    if (facing) this.c.look.set(facing.x, 1.55, facing.z);
    else this.local(0, 1.45 * this.h, 6, this.c.look);
    this.pose(dt, t);
  }

  pose(dt, t) {
    const p = this.prop.position, at = (x, y, z) => this.local(x, y, z);
    if (this.role === 'reporter') {
      this.reach('R', at(p.x, p.y - .04, p.z), at(-2, .9, -1), null, 'grip');
      this.reach('L', at(.32, .85 * this.h, .05), at(2, 1, -1.5), null, 'relax');
    } else {
      this.reach('R', at(p.x - .08, p.y - .14, p.z), at(-2, .9, -1), null, 'grip');
      this.reach('L', at(p.x + .12, p.y - .1, p.z + .24), at(2, .9, -1), null, 'grip');
    }
    this.update(dt, t, 0);
  }
}

/** Random event: a news van parks, two people report a few times, then drive away. */
export default class NewsCrew {
  constructor(scene) {
    this.van = this.makeVan();
    scene.add(this.van);
    this.crew = [new Member('reporter', new THREE.Vector3(9.3, 0, 2.6)), new Member('camera', new THREE.Vector3(9.3, 0, .3))];
    for (const m of this.crew) scene.add(m.root);
    this.lines = NEWS.map(text => { const m = label(text, 3.2, .62, '#ffffff', '#14315c'); m.visible = false; scene.add(m); return m; });
    this.line = null;
    this.rest(rand(15, 40));
  }

  makeVan() {
    const g = new THREE.Group();
    const box = (size, color, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), lambert(color)); m.position.set(...pos); m.castShadow = true; g.add(m); return m; };
    box([2.7, 1.35, 1.45], '#f2f4f6', [.35, 1.05, 0]);
    box([.9, .95, 1.4], '#f2f4f6', [-1.4, .85, 0]);
    box([.06, .45, 1.2], '#4a6272', [-1.87, 1.05, 0]);
    box([3.6, .18, 1.47], '#c0261c', [-.1, .66, 0]);
    box([.1, .5, .1], '#55585f', [.9, 1.95, 0]);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3), lambert('#c9ced4'));
    dish.position.set(.9, 1.9, 0); dish.rotation.x = Math.PI + .6; g.add(dish);
    const wheel = new THREE.CylinderGeometry(.32, .32, .16, 12), rubber = lambert('#25272b');
    for (const x of [-1.3, 1.1]) for (const z of [-.74, .74]) {
      const w = new THREE.Mesh(wheel, rubber); w.rotation.x = Math.PI / 2; w.position.set(x, .34, z); g.add(w);
    }
    for (const side of [-1, 1]) {
      const sign = label('뉴스 취재', 2.2, .55, '#14315c', '#ffffff');
      sign.position.set(.35, 1.3, side * .735); sign.rotation.y = side < 0 ? Math.PI : 0; g.add(sign);
    }
    return g;
  }

  rest(delay) {
    this.state = 'away';
    this.timer = delay;
    this.van.visible = false;
  }

  /** The van while it is still on the driving lane, so cars can brake for it. */
  get inLane() {
    return this.van.visible && this.van.position.z > LANE - .8 ? this.van : null;
  }

  say(mesh) {
    if (this.line) this.line.visible = false;
    this.line = mesh;
    if (mesh) mesh.visible = true;
    this.crew[0].setBase(mesh ? 'shout' : 'calm');
  }

  update(dt, t, cars, camera) {
    const van = this.van.position, [reporter, camera2] = this.crew;
    this.timer -= dt;
    // a car just ahead in the same lane makes the van wait
    const blocked = van.z > LANE - .8 && cars.some(c => c.dir < 0 && Math.abs(c.mesh.position.z - van.z) < 1 && van.x - c.mesh.position.x > 0 && van.x - c.mesh.position.x < 4);
    if (this.state === 'away') {
      if (this.timer > 0 || cars.some(c => c.dir < 0 && Math.abs(c.mesh.position.x - 45) < 8)) return;
      van.set(45, 0, LANE); this.van.visible = true; this.state = 'arriving';
    } else if (this.state === 'arriving') {
      if (!blocked) van.x = Math.max(PARK, van.x - Math.max(1.5, Math.min(7, (van.x - PARK) * .8)) * dt);
      van.z = THREE.MathUtils.lerp(CURB, LANE, THREE.MathUtils.clamp((van.x - PARK) / 7, 0, 1)); // pull over
      if (van.x > PARK) return;
      for (const m of this.crew) { m.root.position.copy(DOOR); m.root.visible = true; }
      this.state = 'setup';
    } else if (this.state === 'setup') {
      const ready = this.crew.map(m => m.goTo(m.spot, dt, t));
      if (ready.every(Boolean)) { this.state = 'reporting'; this.left = Math.floor(rand(2, 5)); this.timer = rand(1, 3); }
    } else if (this.state === 'reporting') {
      reporter.act(dt, t, camera2.root.position);
      camera2.act(dt, t, reporter.root.position);
      camera2.rec.visible = !!this.line && t % 1 < .6;
      if (this.timer <= 0) {
        if (this.line) { // finished a report: pause for a random while, or pack up
          this.say(null);
          if (--this.left <= 0) this.state = 'packing';
          else this.timer = rand(2, 9);
        } else { this.say(pick(this.lines)); this.timer = 3.2; }
      }
      if (this.line) {
        this.line.position.copy(reporter.root.position).setY(2.6);
        if (camera) this.line.quaternion.copy(camera.quaternion);
      }
    } else if (this.state === 'packing') {
      const boarded = this.crew.map(m => {
        if (!m.root.visible) return true;
        if (m.goTo(DOOR, dt, t)) m.root.visible = false;
        return !m.root.visible;
      });
      if (boarded.every(Boolean)) this.state = 'leaving';
    } else {
      // pull out only when the lane is clear
      const waiting = van.z < LANE - .8 && cars.some(c => c.dir < 0 && c.mesh.position.x > van.x - 3 && c.mesh.position.x < van.x + 9);
      if (waiting) return;
      van.z = Math.min(LANE, van.z + 1.2 * dt);
      if (!blocked) van.x -= Math.min(7, 2 + (PARK - van.x) * .6) * dt;
      if (van.x < -55) this.rest(rand(50, 120));
    }
  }
}
