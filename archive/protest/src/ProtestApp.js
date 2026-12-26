import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { initStyle } from '../../../js/core/toonStyle.js';
import { PEOPLE, NOW, STYLE } from '../../../js/data/data.js';
import { clamp } from '../../../js/utils/Math.js';
import SoundFX from './audio/SoundFX.js';
import { initPeopleMaterials } from './chars/materials.js';
import BooBubbles from './scene/BooBubbles.js';
import CameraRig from './scene/CameraRig.js';
import Crowd from './scene/Crowd.js';
import Official from './scene/Official.js';
import AngryPerson from './scene/AngryPerson.js';
import TrashSystem from './scene/TrashSystem.js';
import World from './scene/World.js';
import Intro from './scene/Intro.js';
import Player from './scene/Player.js';

export default class ProtestApp {
  constructor() {
    const r = this.renderer = new THREE.WebGLRenderer();
    r.shadowMap.enabled = true;
    r.autoClear = false;
    initStyle(r);

    this.effect = new OutlineEffect(r, {
      defaultThickness: 0.006,
      defaultColor: STYLE.outlineColor,
      defaultKeepAlive: true
    });

    document.body.prepend(r.domElement);
    initPeopleMaterials();
    this.sound = new SoundFX();
    this.world = new World();
    this.crowd = new Crowd(this.world.scene);
    this.trash = new TrashSystem(this.world.scene, this.sound);
    this.official = new Official(this.world.scene, this.sound);
    this.neighbor = new AngryPerson(this.world.scene, this.world.neighborWindows, this.sound);
    this.noise = 0;
    this.boos = new BooBubbles(this.world.scene, this.crowd, this.sound);
    this.view = new CameraRig(r.domElement);
    this.resize = () => {
      const { clientWidth: width, clientHeight: height } = r.domElement;
      if (!width || !height) return;
      r.setPixelRatio(Math.min(devicePixelRatio, 2));
      r.setSize(width, height, false);
      this.view.resize(width, height);
    };
    new ResizeObserver(this.resize).observe(r.domElement);
    this.resize();
    this.player = new Player(this.world.scene, this.view.camera, r.domElement);
    const toggleView = () => this.setFirstPerson(!this.player.active);
    this.viewButton = document.getElementById('view');
    if (this.viewButton) this.viewButton.onclick = toggleView;
    addEventListener('keydown', e => { if (e.code === 'KeyV' && !this.intro.active) toggleView(); });
    this.intro = new Intro(this.sound, () => this.setFirstPerson(false));
  }

  setFirstPerson(on) {
    this.player.setActive(on);
    this.world.firstPerson = on;
  }

  loop() {
    requestAnimationFrame(this.loop.bind(this));
    this.tick(true);
  }

  tick(draw) {
    const n = performance.now();
    let dt = (n - (NOW.last || n)) / 1000;
    NOW.last = n;
    dt = clamp(dt, 0, 0.1);
    NOW.dt = dt;
    NOW.t += dt;

    try {
      this.frame(dt);
    } catch (err) {
      this.errors = (this.errors || 0) + 1;
      if (this.errors <= 5) console.error(err);
    }
    if (draw) this.render();
  }

  frame(dt) {
    if (this.intro.active) return; // the story waits until the prologue is over
    const t = NOW.t;
    if (this.player.active) this.player.update(dt, this.crowd.members);
    else this.view.update();
    this.world.update(dt, this.view.camera);
    this.official.update(dt, t, this.view.camera, this.crowd.members);
    const target = this.official.active ? this.official.root.position : null;
    this.crowd.update(dt, t, p => {
      this.trash.throwFrom(p, target, this.official.active);
      this.noise = Math.min(5, this.noise + .18);
    }, target);
    this.trash.update(dt);
    this.noise = Math.max(0, this.noise - dt * .45);
    this.neighbor.update(dt, this.noise, this.world.dayTime);
    this.world.building.visible = this.view.camera.position.z > -6;
    this.boos.update(dt, this.view.camera, () => { this.noise = Math.min(5, this.noise + .24); });
  }

  render() {
    const R = this.renderer;
    R.clear();
    NOW.frame++;
    PEOPLE.drawing = true;
    try {
      this.effect.render(this.world.scene, this.view.camera);
      R.clearDepth();
    } finally {
      PEOPLE.drawing = false;
    }
  }

  throwAll() {
    const target = this.official.active ? this.official.root.position : null;
    for (const p of this.crowd.throwers) this.trash.throwFrom(p, target, this.official.active);
    this.noise = Math.min(5, this.noise + this.crowd.throwers.length * .18);
  }
}