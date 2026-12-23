import * as THREE from 'three';
import { LAYOUT } from '../data/LAYOUT.js';
import { seeded } from '../utils/Random.js';
import { V3 } from '../utils/Vector.js';
import { clamp } from '../utils/Math.js';

const FOG = { color: '#f6e8d2', near: 16, far: 75 };
const HEMI = { sky: '#dfeeff', ground: '#c08a5a', intensity: 1.15 };
const SUN = {
  color: '#ffe0b0',
  intensity: 3.1,
  target: [-0.5, 1.0, -4.5],
  distance: 18,
  mapSize: 2048,
  frustum: { left: -9, right: 9, top: 8, bottom: -8, near: 2, far: 42 },
  bias: -0.0005,
  normalBias: 0.03,
  radius: 2
};

const SPOT_DISTANCE = 16;
const SPOT_DECAY = 2.0;
const SPOTS = {
  key: {
    color: '#ffd9a8',
    base: 48,
    gain: 34,
    pos: [0.2, 3.75, -1.2],
    aim: [0.0, 1.2, -2.8],
    angle: 0.62,
    penumbra: 0.6
  },
  pink: {
    color: '#ff6fb0',
    base: 34,
    gain: 50,
    pos: [-1.7, 4.2, -4.3],
    aim: [-1.7, 1.0, -1.9],
    angle: 0.42,
    penumbra: 0.7,
    sway: { x: [1.7, 0], z: [1.3, 0] }
  },
  blue: {
    color: '#6fa8ff',
    base: 34,
    gain: 50,
    pos: [1.8, 4.2, -4.3],
    aim: [1.9, 1.0, -1.4],
    angle: 0.42,
    penumbra: 0.7,
    sway: { x: [1.4, 1], z: [1.9, 0] }
  }
};
const SWAY_X = 0.7;
const SWAY_Z = 0.5;

const BAR_LIGHT = { color: '#ffb470', intensity: 26, distance: 7, decay: 2, x: 3.3, y: 2.4, zOffset: -0.6 };

const LENS_GLOW = { size: 0.9, sizeGain: 0.7, opacity: 0.75, opacityGain: 0.25 };

const FAN_SPEED = 3.2;

const RUMBLE_MAX = 1.4;
const RUMBLE_DECAY = 1.2;
const RUMBLE_EPSILON = 0.005;

const NEON_FLICKER_CHANCE = 0.25;
const NEON_BASE_GLOW = 0.5;

export default class LightBuilder {
  constructor(venue, scene, root, options = {}) {
    this.venue = venue;
    this.night = !!options.night;
    this.scene = scene;
    this.root = root;
    this.lights = venue.lights;
    this.anim = venue.anim;
    this.rnd = seeded(9);
    this.flick = 0;
    this.flickT = 0;
    this.shaking = false;
  }

  static build(VENUE, scene, root, options = {}) {
    return new LightBuilder(VENUE, scene, root, options).build();
  }

  buildAmbient() {
    const fog = this.night ? { color: '#171626', near: 16, far: 75 } : FOG;
    const hemiCfg = this.night ? { sky: '#101526', ground: '#17121c', intensity: 0.08 } : HEMI;
    this.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
    const hemi = new THREE.HemisphereLight(hemiCfg.sky, hemiCfg.ground, hemiCfg.intensity);
    this.scene.add(hemi);
    this.lights.hemi = hemi;
  }

  buildSun() {
    const sun = new THREE.DirectionalLight(this.night ? '#7d8dbb' : SUN.color,this.night ? 0 : SUN.intensity);
    const target = V3(...SUN.target);
    const direction = this.venue.sunDir.clone().normalize();

    sun.position.copy(target).addScaledVector(direction, -SUN.distance);
    sun.target.position.copy(target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SUN.mapSize, SUN.mapSize);
    Object.assign(sun.shadow.camera, SUN.frustum);
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = SUN.bias;
    sun.shadow.normalBias = SUN.normalBias;
    sun.shadow.radius = SUN.radius;

    this.scene.add(sun);
    this.scene.add(sun.target);
    this.venue.sun = sun;
    this.lights.sun = sun;
  }

  buildSpots() {
    for (const [name, cfg] of Object.entries(SPOTS)) {
      const spot = new THREE.SpotLight(cfg.color, this.night ? 0 : cfg.base, SPOT_DISTANCE, cfg.angle, cfg.penumbra, SPOT_DECAY);
      spot.position.set(...cfg.pos);
      spot.target.position.set(...cfg.aim);
      spot.userData.base = cfg.base;
      spot.userData.aim = V3(...cfg.aim);
      this.scene.add(spot);
      this.scene.add(spot.target);
      this.lights[name] = spot;
    }
  }

  buildBarLight() {
    const cfg = BAR_LIGHT;
    const light = new THREE.PointLight(cfg.color, this.night ? 0 : cfg.intensity, cfg.distance, cfg.decay);
    light.position.set(cfg.x, cfg.y, LAYOUT.crowd.barZ + cfg.zOffset);
    this.scene.add(light);
    this.lights.bar = light;
  }

  setMood(heat, t = 0) {
    const h = clamp(heat, 0, 1);
    const keyScale = this.venue.keyK == null ? 1 : this.venue.keyK;

    for (const [name, cfg] of Object.entries(SPOTS)) {
      const spot = this.lights[name];
      const scale = name === 'key' ? keyScale : 1;
      spot.intensity = this.night ? 0 : (cfg.base + cfg.gain * h) * scale;

      if (cfg.sway) {
        const aim = spot.userData.aim;
        const [fx, px] = cfg.sway.x;
        const [fz, pz] = cfg.sway.z;
        spot.target.position.set(aim.x + Math.sin(t * fx + px) * SWAY_X * h, aim.y, aim.z + Math.cos(t * fz + pz) * SWAY_Z * h);
      }
    }

    const lens = this.anim.lensGlow;
    if (lens) {
      lens.material.size = LENS_GLOW.size + LENS_GLOW.sizeGain * h;
      lens.material.opacity = LENS_GLOW.opacity + LENS_GLOW.opacityGain * h;
    }
  }

  rumble(amount) {
    this.anim.rumble = Math.min(RUMBLE_MAX, (this.anim.rumble || 0) + amount);
  }

  getGlassMesh() {
    const A = this.anim;
    if (!A.glassMesh) A.glassMesh = this.root.getObjectByName('glasses');
    return A.glassMesh;
  }

  updateFan(dt) {
    if (this.anim.fan) this.anim.fan.rotation.y += dt * FAN_SPEED;
  }

  updateRumble(dt, t) {
    const A = this.anim;

    if (A.rumble > RUMBLE_EPSILON) {
      A.rumble = Math.max(0, A.rumble - dt * RUMBLE_DECAY);
      const r = A.rumble;
      const glass = this.getGlassMesh();

      if (glass) glass.position.set( Math.sin(t * 61) * 0.008 * r, Math.abs(Math.sin(t * 47)) * 0.018 * r, Math.sin(t * 53 + 1) * 0.008 * r);
      if (A.pendA) A.pendA.position.x = Math.sin(t * 37) * 0.012 * r;
      if (A.pendB) A.pendB.position.x = Math.sin(t * 41 + 1) * 0.012 * r;
      this.shaking = true;
    } else if (this.shaking) {
      this.shaking = false;
      A.rumble = 0;
      const glass = this.getGlassMesh();
      if (glass) glass.position.set(0, 0, 0);
      if (A.pendA) A.pendA.position.x = 0;
      if (A.pendB) A.pendB.position.x = 0;
    }
  }

  updatePendants(t) {
    const { pendA, pendB } = this.anim;
    if (pendA) {
      pendA.rotation.z = Math.sin(t * 0.8) * 0.012;
      pendA.rotation.x = Math.sin(t * 0.63 + 1.2) * 0.008;
    }
    if (pendB) pendB.rotation.z = Math.sin(t * 0.95 + 2.0) * 0.015;
  }

  updateNeon(dt, t) {
    const neon = this.anim.neon;
    if (!neon) return;

    this.flickT -= dt;
    if (this.flickT <= 0) {
      this.flick = this.rnd.chance(NEON_FLICKER_CHANCE) ? this.rnd.range(0.35, 0.7) : 1;
      this.flickT = this.flick < 1 ? this.rnd.range(0.04, 0.12) : this.rnd.range(0.8, 3.5);
    }

    const k = this.flick * (0.94 + 0.06 * Math.sin(t * 23));
    neon.mat.color.setScalar(k);
    neon.glow.material.opacity = NEON_BASE_GLOW * k;
  }

  updateSmallGlow(t) {
    const glow = this.anim.glowSmall;
    if (glow) glow.material.opacity = 0.78 + 0.06 * Math.sin(t * 2.6) + 0.03 * Math.sin(t * 9.1);
  }

  update(dt, t) {
    this.updateFan(dt);
    this.updateRumble(dt, t);
    this.updatePendants(t);
    this.updateNeon(dt, t);
    this.updateSmallGlow(t);
  }

  build() {
    this.buildAmbient();
    this.buildSun();
    this.buildSpots();
    this.buildBarLight();

    this.venue.setMood = (heat, t) => this.setMood(heat, t);
    this.venue.rumble = amount => this.rumble(amount);
    this.venue.update = (dt, t) => this.update(dt, t);

    this.setMood(0, 0);
    return this;
  }
}