import * as THREE from 'three';
import { rand } from '../../../../js/utils/Random.js';

// ground, leaves, mountain snow and falling particles per season
const SEASONS = {
  봄: { ground: '#96a08f', leaf: '#f4a9c0', hill: '#6f8f78', snow: false, fall: '#ffc4d8', speed: .7 },
  여름: { ground: '#929596', leaf: '#3f8f45', hill: '#4f7a63', snow: false, fall: null, speed: 0 },
  가을: { ground: '#9c9286', leaf: '#d9772b', hill: '#96724f', snow: false, fall: '#e8872f', speed: 1 },
  겨울: { ground: '#d9dfe4', leaf: '#dfe8ec', hill: '#748499', snow: true, fall: '#ffffff', speed: 1.3 },
};
const noLine = { outlineParameters: { visible: false } };

/** Follows the real calendar (northern hemisphere). */
export const seasonOf = (date = new Date()) => ['겨울', '봄', '여름', '가을'][Math.floor(((date.getMonth() + 1) % 12) / 3)];

export default class Scenery {
  constructor(scene) {
    this.override = null; // set to '봄', '여름', '가을' or '겨울' to force a season
    this.season = null;
    this.ground = new THREE.MeshLambertMaterial();
    this.leaf = new THREE.MeshLambertMaterial();
    this.roofSnow = []; // house roofs add their snow layers here
    const far = new THREE.Mesh(new THREE.CircleGeometry(200, 64), this.ground);
    far.rotation.x = -Math.PI / 2; far.position.y = -.25; scene.add(far);

    // a ring of mountains behind everything; they ignore the near fog and get their own haze
    this.hill = new THREE.MeshLambertMaterial({ flatShading: true, fog: false, userData: noLine });
    this.cap = new THREE.MeshLambertMaterial({ color: '#f4f8fb', flatShading: true, fog: false, userData: noLine });
    this.caps = [];
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * Math.PI * 2 + rand(-.07, .07), r = rand(135, 160), h = rand(20, 46), w = rand(22, 34), sides = 7;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(w, h, sides), this.hill);
      peak.position.set(Math.sin(a) * r, h / 2 - .3, Math.cos(a) * r);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(w * .32, h * .32, sides), this.cap);
      cap.position.y = h * .34 + .06; peak.add(cap); this.caps.push(cap); scene.add(peak);
    }

    this.cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: .9, fog: false, userData: noLine });
    const puff = new THREE.IcosahedronGeometry(1, 1);
    this.clouds = Array.from({ length: 12 }, (_, i) => {
      const cloud = new THREE.Group();
      for (let n = 0; n < 5; n++) {
        const m = new THREE.Mesh(puff, this.cloudMat), s = rand(1.5, 3);
        m.scale.set(s * 1.4, s * .65, s); m.position.set((n - 2) * 2.1, rand(-.5, .6), rand(-1, 1)); cloud.add(m);
      }
      cloud.position.set(-80 + i * 14, rand(22, 33), rand(-65, 35));
      cloud.userData.speed = rand(.6, 1.6); scene.add(cloud);
      return cloud;
    });

    const count = 600, pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([rand(-30, 30), rand(0, 18), rand(-25, 30)], i * 3);
    const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.particles = new THREE.Points(shape, new THREE.PointsMaterial({ size: .13, userData: noLine }));
    this.particles.frustumCulled = false; scene.add(this.particles);
    this.time = 0;
    this.apply();
  }

  apply() {
    const name = this.override || seasonOf();
    if (name === this.season) return;
    this.season = name;
    const s = this.style = SEASONS[name];
    this.ground.color.set(s.ground);
    this.leaf.color.set(s.leaf);
    for (const m of this.caps) m.visible = s.snow || m.parent.geometry.parameters.height > 38; // tall peaks keep snow
    for (const m of this.roofSnow) m.visible = s.snow;
    this.particles.visible = !!s.fall;
    if (s.fall) this.particles.material.color.set(s.fall);
  }

  update(dt, sky) {
    this.time += dt;
    this.apply(); // the date can roll into a new season while this is running
    this.hill.color.set(this.style.hill).lerp(sky, .45);
    for (const c of this.clouds) if ((c.position.x += c.userData.speed * dt) > 85) c.position.x = -85;
    if (!this.particles.visible) return;
    const p = this.particles.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) - this.style.speed * dt;
      if (y < 0) y += 18;
      p.setXYZ(i, p.getX(i) + Math.sin(this.time + i) * .3 * dt, y, p.getZ(i));
    }
    p.needsUpdate = true;
  }
}