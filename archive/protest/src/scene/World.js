import * as THREE from 'three';
import { lambert, label } from './helpers.js';
import { rand, pick } from '../../../../js/utils/Random.js';
import { Walker } from './Walker.js';

const UNIT = new THREE.BoxGeometry(1, 1, 1), MATS = new Map();
const mat = c => MATS.get(c) || MATS.set(c, lambert(c)).get(c);

export default class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9db4c8');
    this.scene.fog = new THREE.Fog('#9db4c8', 35, 70);
    this.hemi = new THREE.HemisphereLight('#fff', '#556', 1.8);
    this.scene.add(this.hemi);
    this.dayLength = 120;
    this.dayTime = .35; // seconds per day; 0 = midnight, .5 = noon
    this.lamps = [];
    const glowing = (color, emissive, more) => new THREE.MeshLambertMaterial({
      color,
      emissive,
      emissiveIntensity: 0,
      ...more
    });
    this.litWindow = glowing('#6a8790', '#ffc867');
    this.inside = glowing('#5b5148', '#ffd58c');
    this.glass = new THREE.MeshLambertMaterial({
      color: '#bfe9f5',
      transparent: true,
      opacity: .42
    });
    this.plaza = new THREE.PointLight('#ffe2b0', 0, 24, 1.2);
    this.plaza.position.set(0, 6, 0);
    this.scene.add(this.plaza);

    const sun = this.sun = new THREE.DirectionalLight('#fff1dc', 2);
    sun.position.set(8, 16, 12);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20
    });
    sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(sun);
    this.building = new THREE.Group();
    this.scene.add(this.building);
    this.box(this.scene, [100, .2, 100], '#929596', [0, -.1, 0]);
    this.makeStreet();
    this.makeCity();
    this.makeCars();
    this.makeWalkers();
    const b = (s, c, p) => this.box(this.building, s, c, p);
    b([16, 9, 4], '#cfcabf', [0, 4.5, -9]);
    b([17, .5, 4.6], '#55585f', [0, 9.2, -9]);
    for (let x = -6; x <= 6; x += 2.4)
      for (let y = 3.6; y < 7; y += 1.8) b([1.5, 1.1, .1], '#34495e', [x, y, -6.98]);
    b([2.6, 2.4, .1], '#22282f', [0, 1.2, -6.96]);
    b([5, .3, 1.6], '#55585f', [0, 2.7, -6.4]);
    for (let x = -8; x <= 8; x += 1.6) {
      b([1.4, .1, .1], '#e5b53a', [x, .9, -4.8]);
      b([.1, .9, .1], '#333', [x, .45, -4.8]);
    }
    const sign = label('게임물관리위원회', 9, 1.3, '#14315c', '#fff');
    sign.position.set(0, 8, -6.9);
    this.building.add(sign);
  }

  makeStreet() {
    this.box(this.scene, [100, .08, 8], '#454950', [0, .01, 8]);
    this.box(this.scene, [100, .12, .28], '#c6c2b8', [0, .02, 3.84]);
    this.box(this.scene, [100, .12, .28], '#c6c2b8', [0, .02, 12.16]);
    for (let x = -46; x <= 46; x += 5) this.box(this.scene, [2.6, .025, .13], '#eee5c8', [x, .065, 8]);
    // lamps stand on both curbs with their arms over the road; only the central ones cast real light
    for (const x of [-18, -6.5, 6.5, 18]) this.makeLamp(x, 4.2, -Math.PI / 2, x === -6.5 || x === 6.5);
    for (const x of [-24, -12, 0, 12, 24]) this.makeLamp(x, 11.8, Math.PI / 2, x === 0);
    this.box(this.scene, [100, .1, 4], '#aaa79d', [0, -.02, 2]);
    this.box(this.scene, [100, .1, 4], '#aaa79d', [0, -.02, 14]);
  }

  makeLamp(x, z, turn, lit) {
    const g = new THREE.Group(),
      metal = lambert('#30353a');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .18, 10), metal);
    base.position.y = .09;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.075, .12, 4.7, 10), metal);
    pole.position.y = 2.42;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, 1.05, 8), metal);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(.43, 4.55, 0);
    g.add(arm);
    const head = new THREE.Group();
    const hood = new THREE.Mesh(new THREE.BoxGeometry(.78, .24, .46), metal);
    hood.position.y = .12;
    head.add(hood);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(.59, .09, .31), new THREE.MeshBasicMaterial({
      color: '#fff0a8'
    }));
    bulb.position.y = -.035;
    head.add(bulb);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(.23, 10, 8), new THREE.MeshBasicMaterial({
      color: '#ffe6a0',
      transparent: true,
      opacity: .45
    }));
    halo.position.y = -.12;
    head.add(halo);
    head.position.set(.88, 4.38, 0);
    g.add(head);
    if (lit) {
      const glow = new THREE.PointLight('#ffd98a', 6, 9, 2);
      glow.position.set(.88, 4.15, 0);
      g.add(glow);
      this.lamps.push({
        glow
      });
    }
    this.lamps.push({
      bulb: bulb.material,
      halo: halo.material
    });
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    this.scene.add(g);
  }

  // Every lot faces the protest and stays clear of the road (z 4 to 12).
  makeCity() {
    this.blocks = [];
    for (let x = -30; x <= 30; x += 7.5) this.makeBuilding(x, 19.5, Math.PI, rand(5, 9)); // across the street
    for (let x = -30; x <= 30; x += 7.5) this.makeBuilding(x, -18, 0, rand(11, 19)); // skyline behind
    for (const side of [-1, 1]) for (const z of [-9, -1.5]) { // flanks
      this.makeBuilding(side * 15, z, -side * Math.PI / 2, rand(6, 11));
      this.makeBuilding(side * 24, z, -side * Math.PI / 2, rand(9, 15));
    }
    for (const x of [-22, -11, 11, 22]) this.makeTree(x, 15.6);
    for (const x of [-10.5, 10.5]) for (const z of [-4, 1.5]) this.makeTree(x, z);
  }

  makeBuilding(x, z, turn, h) {
    const g = new THREE.Group(), w = rand(5.6, 6.6), d = 5, f = d / 2;
    const wall = pick(['#d9cbb4', '#b9c7c9', '#e0b9a0', '#9fb0bd', '#d8d4cc', '#c3a89c', '#a9bda8']);
    const trim = pick(['#f1ebdd', '#6d6a66', '#8a7b6c']),
      accent = pick(['#d14a3e', '#254c78', '#3c7962', '#d7942d', '#874d78']);
    this.box(g, [w, h, d], wall, [0, h / 2, 0]);
    this.box(g, [w + .35, .3, d + .35], trim, [0, h + .15, 0]);
    if (Math.random() < .6) this.makeStore(g, w, f, accent);
    else this.makeEntrance(g, w, f, trim);
    for (let y = 4; y < h - .8; y += 1.9) {
      this.box(g, [w + .12, .1, d + .12], trim, [0, y - .9, 0]);
      for (let c = -1; c <= 1; c++) {
        this.box(g, [1.2, 1.2, .08], trim, [c * w * .3, y, f + .02]);
        const pane = this.box(g, [1.02, 1.02, .08], '#4a6272', [c * w * .3, y, f + .05]);
        if (Math.random() < .5) pane.material = this.litWindow;
        this.box(g, [1.35, .09, .25], trim, [c * w * .3, y - .65, f + .1]);
      }
    }
    this.box(g, [1.4, .7, 1.1], '#7b8083', [rand(-1.5, 1.5), h + .65, rand(-1, 1)]);
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    this.scene.add(g);
    this.blocks.push({
      group: g,
      bounds: new THREE.Box3().setFromObject(g)
    });
  }

  // two hinged glass doors with frames and handles, a lit room behind them
  makeDoors(g, x, f, frame) {
    this.box(g, [1.9, 2.05, .04], '#000', [x, 1.02, f + .02]).material = this.inside;
    for (const side of [-1, 1]) {
      const cx = x + side * .47;
      this.box(g, [.86, 1.9, .04], '#fff', [cx, .97, f + .12]).material = this.glass;
      for (const e of [-.43, .43]) this.box(g, [.07, 1.98, .1], frame, [cx + e, .99, f + .12]);
      for (const y of [.06, 1.96]) this.box(g, [.93, .09, .1], frame, [cx, y, f + .12]);
      this.box(g, [.06, .5, .08], '#e8d28a', [x + side * .14, 1.05, f + .2]);
    }
  }

  makeStore(g, w, f, accent) {
    this.box(g, [w + .08, 2.3, .03], '#4b4a4d', [0, 1.15, f]);
    this.makeDoors(g, w * .26, f, '#33363b');
    this.box(g, [w * .46, 1.5, .03], '#000', [-w * .22, 1.2, f + .03]).material = this.inside;
    this.box(g, [w * .46, 1.5, .04], '#fff', [-w * .22, 1.2, f + .1]).material = this.glass;
    for (let i = 0; i < 4; i++) this.box(g, [.3, rand(.3, .7), .03], pick(['#d14a3e', '#d7942d', '#3c7962']), [-w * .39 + i * w * .11, .8, f + .06]);
    for (let i = 0; i < 8; i++) this.box(g, [w / 8, .09, .9], i % 2 ? '#f6efe0' : accent, [-w / 2 + (i + .5) * w / 8, 2.25, f + .45]).rotation.x = .25;
    const sign = label(pick(['카페', '분식', '서점', '세탁소', '편의점', '문구', '치킨', 'PC방', '꽃집']), w * .6, .55, accent, '#fff6dd');
    sign.position.set(0, 2.8, f + .08);
    g.add(sign);
  }

  makeEntrance(g, w, f, trim) {
    this.box(g, [w + .08, 2.3, .03], '#9a938a', [0, 1.15, f]);
    this.makeDoors(g, 0, f, '#6d6a66');
    for (const x of [-1.15, 1.15]) this.box(g, [.3, 2.35, .25], trim, [x, 1.17, f + .1]);
    this.box(g, [3, .18, 1.1], trim, [0, 2.4, f + .5]);
    this.box(g, [2.6, .12, .8], '#bdb8ac', [0, .06, f + .5]);
    const plate = label(pick(['행복빌딩', '중앙타워', '미래오피스', '한빛빌라']), 2.2, .42, '#2d3036', '#f1ebdd');
    plate.position.set(0, 2.8, f + .08);
    g.add(plate);
  }

  makeTree(x, z) {
    this.box(this.scene, [.22, 1.5, .22], '#6e4a30', [x, .75, z]);
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.8, 1.05), 1), mat('#5f9457'));
    top.position.set(x, 2.1, z);
    top.castShadow = true;
    this.scene.add(top);
  }

  makeWalkers() {
    this.walkers = [3.75, 3.75, 3.75, 13.2, 13.2, 14.5, 14.5].map((lane, i) => new Walker(lane, -21 + i * 7));
    for (const p of this.walkers) this.scene.add(p.root);
    this.time = 0;
  }

  makeCars() {
    this.cars = [];
    for (let i = 0; i < 2; i++) this.spawnCar(-22 - i * 26);
  }

  spawnCar(x) {
    const g = new THREE.Group(),
      colors = ['#e64e3d', '#f2c14e', '#e9ecef', '#2f5bd8', '#36434d', '#43a982'];
    this.box(g, [2.9, .72, 1.35], pick(colors), [0, .62, 0]);
    this.box(g, [1.48, .72, 1.12], '#a9c5cf', [-.1, 1.24, 0]);
    const rubber = lambert('#25272b');
    for (const wx of [-.92, .92])
      for (const wz of [-.73, .73]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .15, 12), rubber);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, .35, wz);
        g.add(w);
      }
    for (const wz of [-.38, .38]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(.08, .18, .24), lambert('#fff1c4'));
      l.position.set(1.48, .65, wz);
      g.add(l);
    }
    g.position.set(x, 0, 6.4 + Math.random() * 3.2);
    this.scene.add(g);
    this.cars.push({
      mesh: g,
      speed: rand(5.5, 9)
    });
  }

  updateSky(dt) {
    this.dayTime = (this.dayTime + dt / this.dayLength) % 1;
    const angle = (this.dayTime - .25) * Math.PI * 2,
      height = Math.sin(angle);
    const day = THREE.MathUtils.smoothstep(height, -.2, .35),
      night = 1 - day,
      dusk = Math.max(0, 1 - Math.abs(height) / .35);
    this.scene.background.set('#111a36').lerp(new THREE.Color('#9db4c8'), day).lerp(new THREE.Color('#f09a6a'), dusk * .65);
    this.scene.fog.color.copy(this.scene.background);
    this.sun.position.set(Math.cos(angle) * 18, Math.max(3, height * 20), 10);
    this.sun.color.set('#fff1dc').lerp(new THREE.Color('#ff9a52'), dusk);
    this.sun.intensity = .15 + 1.85 * day;
    this.hemi.intensity = .65 + 1.15 * day;
    this.plaza.intensity = 14 * night;
    this.litWindow.emissiveIntensity = night;
    this.inside.emissiveIntensity = .9 * night;
    for (const l of this.lamps) {
      if (l.glow) l.glow.intensity = 14 * night;
      else {
        l.halo.opacity = .5 * night;
        l.bulb.color.set('#8d8a7c').lerp(new THREE.Color('#fff0a8'), night);
      }
    }
  }

  update(dt, camera) {
    this.updateSky(dt);
    this.time += dt;
    for (const p of this.walkers) p.walk(dt, this.time);
    if (camera) {
      // hide every city block that is near the camera or blocks any part of the protest
      const eye = camera.position,
        ray = new THREE.Ray(),
        hit = new THREE.Vector3(),
        target = new THREE.Vector3();
      const spots = [[-6, 1], [0, 1], [6, 1], [0, -5], [-6, 3.5], [6, 3.5]];
      for (const b of this.blocks) b.group.visible = b.bounds.distanceToPoint(eye) > 3 && !spots.some(([x, z]) => {
        ray.origin.copy(eye);
        ray.direction.copy(target.set(x, 1.2, z)).sub(eye).normalize();
        return ray.intersectBox(b.bounds, hit) && hit.distanceTo(eye) < eye.distanceTo(target);
      });
    }
    for (const c of this.cars) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 55) {
        c.mesh.position.x = -55 - Math.random() * 18;
        c.mesh.position.z = 6.4 + Math.random() * 3.2;
        c.speed = rand(5.5, 9);
      }
    }
  }

  box(parent, size, color, pos) {
    const m = new THREE.Mesh(UNIT, mat(color));
    m.scale.set(...size);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
}