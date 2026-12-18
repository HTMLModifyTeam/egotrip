import * as THREE from 'three';
import BaseScene from './BaseScene.js';
import { NOW } from '../data/data.js';
import { clamp } from '../utils/Math.js';
import { rand } from '../utils/Random.js';

const GRAVITY = 9.8;
const PAN_AT = 1.04;
const PAN_DUR = 0.76;
const BLOW_AT = 1.95;
const FIGHT_AT = 2.5;
const FALL_AT = 3.5;
const FALL_DUR = 0.65;
const GAME_OVER_AFTER = 5.9;
const EYE_FLOOR = 0.3;
const PUNCH_RATE = 3.2;
const PLAYER_START = new THREE.Vector3(0, 1.8, 1.55);
const MEGAPHONE_START = new THREE.Vector3(1.05, 0.89, -0.65);
const BLAST_LOOK = new THREE.Vector3(0, 1.25, -8);
const FORWARD = new THREE.Vector3(0, 0, -1);

const wobble = (t, speed, seed) =>
  Math.sin(t * speed + seed) * 0.5 +
  Math.sin(t * speed * 1.73 + seed * 2.1 + 2.1) * 0.3 +
  Math.sin(t * speed * 2.91 + seed * 3.7 + 4.3) * 0.2;

export default class MegaphoneScene extends BaseScene {
  constructor(options) {
    super();
    this.PLAYER = null;
    this.BAND = null;
    this.aimCamera = () => { };
    this.stopShow = () => { };
    this.prop = null;
    this.marker = null;
    this.blastRings = [];
    this.blastGroup = null;
    this.materials = null;
    this.geometries = null;
    this.crowdPhysics = [];
    this.blown = false;
    this.gameOver = false;
    this.blowT = 0;
    this.pickupT = 0;
    this.trauma = 0;
    this.kick = 0;
    this.fallAmount = 0;
    this.fallLanded = false;
    this.propDropped = false;
    this.propVelocity = new THREE.Vector3();
    this.propSpin = new THREE.Vector3();
    this.propLanded = false;
    this.punchCycles = [];
    this.anchor = new THREE.Vector3(PLAYER_START.x, 0, PLAYER_START.z);
    this.fallSide = 1;
    this.pickupFrom = new THREE.Vector3();
    this.cameraPanStart = new THREE.Quaternion();
    this.cameraPanTarget = new THREE.Quaternion();
    this.cameraLookHelper = new THREE.PerspectiveCamera();
    this.cameraBase = new THREE.Quaternion();
    this.cameraFallQuat = new THREE.Quaternion();
    this.cameraShakeQuat = new THREE.Quaternion();
    this.cameraEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.inject({
      PLAYER: null,
      BAND: null,
      aimCamera: () => { },
      stopShow: () => { }
    }, options);
  }

  canStart() {
    return super.canStart() && Boolean(this.PLAYER && this.BAND?.members?.length);
  }

  #makeAssets() {
    this.materials = {
      cone: new THREE.MeshStandardMaterial({ color: '#f0a628', roughness: 0.34, metalness: 0.08 }),
      rim: new THREE.MeshStandardMaterial({ color: '#ffe078', roughness: 0.25, metalness: 0.4 }),
      grip: new THREE.MeshStandardMaterial({ color: '#3c3548', roughness: 0.72 }),
      marker: new THREE.MeshBasicMaterial({ color: '#ffca40', transparent: true, opacity: 0.82, depthWrite: false }),
      wave: new THREE.MeshBasicMaterial({ color: '#ffe078', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    };
    this.geometries = {
      cone: new THREE.CylinderGeometry(0.11, 0.42, 0.76, 24, 1, true),
      rim: new THREE.TorusGeometry(0.415, 0.035, 8, 28),
      handle: new THREE.BoxGeometry(0.13, 0.42, 0.16),
      mouthpiece: new THREE.CylinderGeometry(0.06, 0.08, 0.2, 12),
      marker: new THREE.TorusGeometry(0.48, 0.035, 8, 32),
      wave: new THREE.TorusGeometry(1, 0.035, 8, 40)
    };
  }

  #makeMegaphone() {
    const group = new THREE.Group();
    const orient = new THREE.Group();
    orient.rotation.x = Math.PI / 2;
    group.add(orient);

    const cone = new THREE.Mesh(this.geometries.cone, this.materials.cone);
    cone.position.y = -0.06;
    orient.add(cone);
    const rim = new THREE.Mesh(this.geometries.rim, this.materials.rim);
    rim.position.y = -0.44;
    orient.add(rim);
    const handle = new THREE.Mesh(this.geometries.handle, this.materials.grip);
    handle.position.set(0, -0.08, 0.13);
    orient.add(handle);
    const mouthpiece = new THREE.Mesh(this.geometries.mouthpiece, this.materials.grip);
    mouthpiece.rotation.z = Math.PI / 2;
    mouthpiece.position.set(0, 0.39, 0);
    orient.add(mouthpiece);

    group.traverse(object => {
      if (object.isMesh) object.castShadow = true;
    });
    this.prop = group;
    this.SC.camera.add(group);
    group.position.set(0.34, -0.28, -0.72);
    group.rotation.set(0, 0, 0);
  }

  #removeProp() {
    if (this.prop) this.prop.removeFromParent();
    if (this.marker) this.marker.removeFromParent();
    if (this.blastGroup) this.blastGroup.removeFromParent();
    for (const ring of this.blastRings) ring.mesh.material.dispose();
    this.prop = this.marker = this.blastGroup = null;
    this.blastRings.length = 0;
    if (this.geometries) Object.values(this.geometries).forEach(geometry => geometry.dispose());
    if (this.materials) Object.values(this.materials).forEach(material => material.dispose());
    this.geometries = this.materials = null;
  }

  onStart() {
    this.blown = false;
    this.gameOver = false;
    this.blowT = 0;
    this.pickupT = 0;
    this.trauma = 0;
    this.kick = 0;
    this.fallAmount = 0;
    this.fallLanded = false;
    this.propDropped = false;
    this.propLanded = false;
    this.fallSide = Math.random() < 0.5 ? -1 : 1;
    this.punchCycles.length = 0;
    this.crowdPhysics.length = 0;

    this.#removeProp();
    this.#makeAssets();
    this.PLAYER.setEnabled(false);
    this.UI.el.playerToggle.textContent = 'Player OFF';
    this.UI.el.playerToggle.setAttribute('aria-pressed', 'false');
    this.aimCamera();
    this.SC.camera.position.copy(PLAYER_START);
    this.SC.camera.lookAt(MEGAPHONE_START);
    this.cameraPanStart.copy(this.SC.camera.quaternion);
    this.cameraLookHelper.position.copy(this.SC.camera.position);
    this.cameraLookHelper.lookAt(BLAST_LOOK);
    this.cameraPanTarget.copy(this.cameraLookHelper.quaternion);
    this.#makeMegaphone();
    this.hideUI();
    this.resetCrowdActions();
    for (const member of this.CROWD.list) {
      member.megaFace = '';
      member.riotHit = -Infinity;
    }
  }

  #addTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
    this.kick = Math.min(0.14, this.kick + amount * 0.12);
  }

  #dropProp() {
    if (this.propDropped || !this.prop) return;
    this.propDropped = true;
    this.SC.scene.attach(this.prop);
    this.propVelocity.set(rand(-1.2, 1.2), rand(1.6, 2.6), rand(0.6, 1.8));
    this.propSpin.set(rand(-6, 6), rand(-5, 5), rand(-6, 6));
  }

  #updateProp(dt) {
    if (!this.propDropped || !this.prop || this.propLanded) return;
    this.propVelocity.y -= GRAVITY * dt;
    this.prop.position.addScaledVector(this.propVelocity, dt);
    this.prop.rotation.x += this.propSpin.x * dt;
    this.prop.rotation.y += this.propSpin.y * dt;
    this.prop.rotation.z += this.propSpin.z * dt;
    if (this.prop.position.y <= 0.2) {
      this.prop.position.y = 0.2;
      if (Math.abs(this.propVelocity.y) > 1) {
        this.propVelocity.y *= -0.35;
        this.propVelocity.x *= 0.6;
        this.propVelocity.z *= 0.6;
        this.propSpin.multiplyScalar(0.5);
      } else {
        this.propLanded = true;
      }
    }
  }

  #animateCamera(age, dt, t) {
    const camera = this.SC.camera;
    const k = clamp((age - PAN_AT) / PAN_DUR, 0, 1);
    const eased = k * k * (3 - 2 * k);
    this.cameraBase.slerpQuaternions(this.cameraPanStart, this.cameraPanTarget, eased);

    const fightAge = this.blown ? t - this.blowT : 0;
    const fallK = clamp((fightAge - FALL_AT) / FALL_DUR, 0, 1);
    const fall = fallK * fallK;
    this.fallAmount = fall;

    if (fallK >= 1 && !this.fallLanded) {
      this.fallLanded = true;
      this.trauma = 1;
      this.kick = 0.14;
    }

    const sinceLand = Math.max(0, fightAge - FALL_AT - FALL_DUR);
    const bounce = this.fallLanded ? Math.exp(-sinceLand * 7) * Math.abs(Math.sin(sinceLand * 14)) * 0.09 : 0;
    const settle = this.fallLanded ? 1 - Math.exp(-sinceLand * 5) : 0;

    this.trauma = Math.max(0, this.trauma - dt * (this.fallLanded ? 0.55 : 1.5));
    this.kick = Math.max(0, this.kick - dt * 0.35);
    const power = this.trauma * this.trauma;

    const shakeX = wobble(t, 34, 1.3) * 0.07 * power;
    const shakeY = wobble(t, 29, 4.1) * 0.06 * power;
    const shakeZ = wobble(t, 31, 7.7) * 0.05 * power;

    camera.position.set(
      PLAYER_START.x + shakeX + this.fallSide * 0.38 * fall,
      PLAYER_START.y + (EYE_FLOOR - PLAYER_START.y) * fall + shakeY + bounce,
      PLAYER_START.z + shakeZ + 0.22 * fall
    );

    this.cameraEuler.set(
      -0.55 * fall - this.kick - 0.12 * settle,
      this.fallSide * 0.35 * fall,
      this.fallSide * (1.2 * fall + 0.25 * settle),
      'YXZ'
    );
    this.cameraFallQuat.setFromEuler(this.cameraEuler);

    this.cameraEuler.set(
      wobble(t, 37, 2.2) * 0.1 * power,
      wobble(t, 33, 5.9) * 0.12 * power,
      wobble(t, 41, 8.4) * 0.2 * power,
      'YXZ'
    );
    this.cameraShakeQuat.setFromEuler(this.cameraEuler);

    camera.quaternion.copy(this.cameraBase).multiply(this.cameraFallQuat).multiply(this.cameraShakeQuat);
  }

  #gameOver() {
    if (this.gameOver) return;
    this.gameOver = true;
    this.stopShow(true);
    const eyebrow = document.querySelector('.game-over-eyebrow');
    if (eyebrow) eyebrow.textContent = 'THE BAND GOT YOU';
    this.showGameOver();
  }

  #blow() {
    this.blown = true;
    this.blowT = NOW.t;

    const camera = this.SC.camera;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const horizontal = new THREE.Vector3(direction.x, 0, direction.z).normalize();
    if (horizontal.lengthSq() < 0.001) horizontal.set(0, 0, -1);

    this.blastGroup = new THREE.Group();
    this.blastGroup.position.copy(camera.position).addScaledVector(direction, 0.55);
    this.blastGroup.quaternion.setFromUnitVectors(FORWARD, direction);
    this.SC.scene.add(this.blastGroup);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(this.geometries.wave, this.materials.wave.clone());
      ring.scale.setScalar(0.22 + i * 0.12);
      this.blastGroup.add(ring);
      this.blastRings.push({ mesh: ring, delay: i * 0.11 });
    }

    this.#addTrauma(0.6);

    this.crowdPhysics.length = 0;
    for (const member of this.CROWD.list) {
      const person = member.p;
      if (!person?.root.visible) continue;
      const origin = person.root.position.clone();
      const away = origin.clone().sub(camera.position).setY(0);
      if (away.lengthSq() < 0.01) away.set(horizontal.x, 0, horizontal.z);
      away.normalize();
      const toward = Math.max(0, away.dot(horizontal));
      const velocity = horizontal.clone().multiplyScalar(2.2 + toward * 3.8 + rand(0, 2.5));
      velocity.addScaledVector(away, 1.2 + rand(0, 2.8));
      velocity.y = 4.8 + rand(0, 4.7);
      this.crowdPhysics.push({
        member,
        person,
        floor: origin.y,
        velocity,
        spin: new THREE.Vector3(rand(-7, 7), rand(-6, 6), rand(-7, 7)),
        landed: false,
        anim: 0,
        seed: rand(0, Math.PI * 2)
      });
      person.c.stand = 1;
      person.c.groove = 0;
      person.c.slump = 0;
      person.express('jawdrop', 0);
    }
  }

  #updateBlast(dt, t, beat) {
    const age = t - this.blowT;
    for (const ring of this.blastRings) {
      const k = clamp((age - ring.delay) / 0.72, 0, 1);
      ring.mesh.scale.setScalar(0.22 + k * (2.8 + ring.delay));
      ring.mesh.material.opacity = 0.82 * (1 - k);
    }
    for (const state of this.crowdPhysics) {
      const { person, member } = state;
      const root = person.root;
      state.anim += dt;
      if (!state.landed) {
        state.velocity.y -= GRAVITY * dt;
        root.position.addScaledVector(state.velocity, dt);
        root.rotation.x += state.spin.x * dt;
        root.rotation.y += state.spin.y * dt;
        root.rotation.z += state.spin.z * dt;
        if (root.position.y <= state.floor) {
          root.position.y = state.floor;
          if (Math.abs(state.velocity.y) > 1.4) {
            state.velocity.y *= -0.23;
            state.velocity.x *= 0.58;
            state.velocity.z *= 0.58;
            state.spin.multiplyScalar(0.55);
          } else {
            state.velocity.y = 0;
            state.landed = true;
            state.spin.multiplyScalar(0.18);
          }
        }
      } else {
        root.position.x += state.velocity.x * dt * 0.3;
        root.position.z += state.velocity.z * dt * 0.3;
        root.rotation.x += state.spin.x * dt * 0.15;
        root.rotation.z += state.spin.z * dt * 0.15;
        state.velocity.x *= Math.exp(-dt * 2);
        state.velocity.z *= Math.exp(-dt * 2);
        state.spin.multiplyScalar(Math.exp(-dt * 2.5));
      }

      person.c.look.copy(this.SC.camera.position);
      person.c.stand = state.landed ? 0 : 1;
      person.c.slump = state.landed ? 1 : 0;
      person.c.lean = state.landed ? 0.65 : Math.sin(t * 8 + state.seed) * 0.28;
      person.c.side = Math.sin(t * 7 + state.seed) * (state.landed ? 0.2 : 0.45);
      person.c.twist = Math.cos(t * 6 + state.seed) * 0.36;
      person.c.step = 0;
      person.c.headShake = state.landed ? 0 : 0.6;
      if (!state.landed) {
        root.updateMatrixWorld(true);
        person.reach('L', person.local(-0.6, 1.0, 0.2), null, null, 'fist');
        person.reach('R', person.local(0.6, 1.0, 0.2), null, null, 'fist');
      } else {
        person.rest('L');
        person.rest('R');
      }
      if (state.anim >= (member.far ? 0.075 : 0.033)) {
        person.update(state.anim, t, beat);
        state.anim = 0;
      }
    }
  }

  #updateBand(dt, t, beat) {
    const age = t - this.blowT;
    const camera = this.SC.camera.position;
    const count = this.BAND.members.length;
    const fighting = age >= FIGHT_AT;
    const downed = this.fallAmount;
    for (let i = 0; i < count; i++) {
      const person = this.BAND.members[i];
      const root = person.root;
      if (!root.visible) continue;
      const angle = (i / count) * Math.PI * 2 + 0.4 + (fighting ? Math.sin(t * 1.3 + i) * 0.12 : 0);
      const radius = fighting ? 0.82 + (i % 2) * 0.26 : 1.35 + (i % 2) * 0.32;
      const targetX = this.anchor.x + Math.cos(angle) * radius;
      const targetZ = this.anchor.z + Math.sin(angle) * radius;
      const speed = age < 0.65 ? 0 : age < FIGHT_AT ? 2.8 : fighting ? 3.6 : 0.35;
      const dx = targetX - root.position.x;
      const dz = targetZ - root.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > radius * 0.8) {
        const step = Math.min(distance, speed * dt);
        root.position.x += dx / (distance || 1) * step;
        root.position.z += dz / (distance || 1) * step;
      }
      root.rotation.y = Math.atan2(this.anchor.x - root.position.x, this.anchor.z - root.position.z);
      root.updateMatrixWorld(true);
      person.c.look.copy(camera);
      person.c.stand = 1;
      person.c.groove = 0;
      person.c.step = age > 0.65 && age < FIGHT_AT + 0.1 ? 0.75 : fighting ? 0.35 + downed * 0.65 : 0;
      person.c.headShake = age > 0.65 ? 0.24 + (fighting ? 0.2 : 0) : 0;
      person.express(age > 0.65 ? 'angry' : 'disbelief', 0);

      if (fighting) {
        const cycle = t * PUNCH_RATE + i * 0.8;
        const phase = cycle % 1;
        const swing = Math.sin(phase * Math.PI);
        const hand = Math.floor(cycle) % 2 ? 'L' : 'R';
        const side = hand === 'R' ? 1 : -1;
        const index = Math.floor(cycle);
        if (this.punchCycles[i] !== undefined && this.punchCycles[i] !== index) {
          this.#addTrauma(0.18 + rand(0, 0.12));
          this.#dropProp();
        }
        this.punchCycles[i] = index;
        const windup = phase < 0.3 ? phase / 0.3 : 0;
        const strike = Math.max(0, swing);
        const height = 1.3 - downed * 0.6;
        person.c.lean = 0.2 + strike * 0.38 + downed * 0.25 - windup * 0.1;
        person.c.twist = side * (strike * 0.45 - windup * 0.25);
        person.c.side = Math.sin(t * 9 + i) * 0.12;
        person.rest(hand === 'L' ? 'R' : 'L');
        person.reach(hand, person.local(side * (0.34 - strike * 0.14), height + strike * 0.05, 0.2 + strike * 0.7), null, null, 'fist');
      } else {
        person.c.lean = age > 0.65 ? 0.28 + Math.sin(t * 13 + i) * 0.08 : -0.12;
        person.c.twist = 0;
        person.rest('L');
        person.rest('R');
      }
      person.update(dt, t, beat);
    }
  }

  onUpdate(dt, t, beat) {
    if (this.gameOver) return;
    const age = this.elapsed(t);
    if (!this.blown && age >= BLOW_AT) this.#blow();
    if (age >= PAN_AT) this.#animateCamera(age, dt, t);
    if (!this.blown) return;
    this.#updateBlast(dt, t, beat);
    this.#updateBand(dt, t, beat);
    this.#updateProp(dt);
    if (t - this.blowT >= GAME_OVER_AFTER) this.#gameOver();
  }
}