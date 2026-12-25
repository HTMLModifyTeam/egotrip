import * as THREE from 'three';
import { rand, pick } from '../../../../js/utils/Random.js';
import { label } from './helpers.js';

const skin = new THREE.MeshLambertMaterial({ color: '#efc39e' });
const shirt = new THREE.MeshLambertMaterial({ color: '#514b4a' });
const frame = new THREE.MeshLambertMaterial({ color: '#eee7da' });
const dark = new THREE.MeshLambertMaterial({ color: '#28272a' });

/** A neighbor who opens one street-facing window after the crowd has been loud for a while. */
export default class AngryPerson {
  constructor(scene, windows, sound) {
    this.windows = windows || [];
    this.sound = sound;
    this.delay = rand(5, 10);
    this.state = 'idle';
    this.current = null;
    this.noiseThreshold = 0.9;
    this.scene = scene;
  }

  prepare(entry) {
    if (entry.reaction) return entry.reaction;
    const g = entry.building;
    const x = entry.x, y = entry.y, z = entry.z;
    const group = new THREE.Group();
    g.add(group);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(.57, .62, .22), shirt);
    chest.position.set(x, y - .23, z + .08);
    group.add(chest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.23, 14, 12), skin);
    head.position.set(x, y + .2, z + .1);
    group.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.235, 14, 8, 0, Math.PI * 2, 0, Math.PI * .48), dark);
    hair.position.copy(head.position).add(new THREE.Vector3(0, .08, -.025));
    group.add(hair);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.17, .5, .19), shirt);
      arm.position.set(x + side * .36, y - .2, z + .07);
      arm.rotation.z = side * -.16;
      group.add(arm);
    }
    // A hinged panel visibly swings away from the pane.
    const hinge = new THREE.Group();
    hinge.position.set(x - .53, y, z + .25);
    g.add(hinge);
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.08, .09), frame);
    shutter.position.x = .52;
    hinge.add(shutter);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(.82, .86, .025), new THREE.MeshLambertMaterial({ color: '#78909b' }));
    inset.position.set(.52, 0, .06);
    hinge.add(inset);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), dark);
    handle.position.set(.87, 0, .09);
    hinge.add(handle);
    const bubble = label('시끄러워!', 1.8, .58, '#fff4de', '#a62c24');
    bubble.position.set(x, y + .9, z + .16);
    bubble.visible = false;
    g.add(bubble);
    entry.reaction = { group, hinge, bubble };
    group.visible = false;
    hinge.visible = false;
    return entry.reaction;
  }

  start() {
    if (!this.windows.length) return;
    const visible = this.windows.filter(w => w.building.visible);
    const entry = this.current = pick(visible.length ? visible : this.windows);
    const bits = this.prepare(entry);
    entry.pane.visible = false;
    bits.group.visible = true;
    bits.hinge.visible = true;
    bits.bubble.visible = true;
    bits.hinge.rotation.y = 0;
    this.state = 'opening';
    this.timer = .45;
    this.sound?.angry('시끄러워!', { noSound: true, pitch: rand(.6, 1.5), vol: 0.9 });
  }

  finish() {
    const entry = this.current;
    if (entry) {
      entry.pane.visible = true;
      entry.reaction.group.visible = false;
      entry.reaction.hinge.visible = false;
      entry.reaction.bubble.visible = false;
      entry.reaction.hinge.rotation.y = 0;
    }
    this.current = null;
    this.state = 'idle';
    this.delay = rand(5, 10);
  }

  /** time: World.dayTime (0 = midnight, .5 = noon). The neighbor only complains from 18:00 to 06:00. */
  update(dt, noise, time) {
    if (!this.windows.length) return;
    if (this.state === 'idle') {
      if (time >= .25 && time < .75) return; // quiet in the morning and daytime
      this.delay -= dt;
      if (this.delay <= 0 && noise >= this.noiseThreshold) this.start();
      return;
    }
    const entry = this.current;
    if (this.state === 'opening') {
      this.timer -= dt;
      const u = THREE.MathUtils.clamp(1 - this.timer / .45, 0, 1);
      entry.reaction.hinge.rotation.y = -1.25 * u * u * (3 - 2 * u);
      if (this.timer <= 0) {
        this.state = 'speaking';
        this.timer = 2.1;
      }
      return;
    }
    if (this.state === 'speaking') {
      if ((this.timer -= dt) <= 0) {
        this.state = 'closing';
        this.timer = .45;
      }
      return;
    }
    this.timer -= dt;
    const u = THREE.MathUtils.clamp(1 - this.timer / .45, 0, 1);
    entry.reaction.hinge.rotation.y = -1.25 * (1 - u * u * (3 - 2 * u));
    if (this.timer <= 0) this.finish();
  }
}