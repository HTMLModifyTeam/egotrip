import * as THREE from 'three';
import { pick, rand } from '../../../../js/utils/Random.js';
import { label, lambert } from './helpers.js';
import poster from './Posters.js';
import banner from './Banners.js';
import billboard from './Billboards.js';
import Scenery from './Scenery.js';
import NewsCrew from './NewsCrew.js';
import { SkyClock } from './SkyClock.js';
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
    this.clock = new SkyClock(this.scene);
    this.scenery = new Scenery(this.scene);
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
    this.box(this.scene, [100, .2, 100], '#929596', [0, -.1, 0]).material = this.scenery.ground;
    this.makeStreet();
    this.makeCity();
    this.makeCars();
    this.makeWalkers();
    this.news = new NewsCrew(this.scene);
    const b = (s, c, p) => this.box(this.building, s, c, p);
    b([16, 9, 4], '#cfcabf', [0, 4.5, -9]);
    b([17, .5, 4.6], '#55585f', [0, 9.2, -9]);
    for (let x = -6; x <= 6; x += 2.4)
      for (let y = 3.6; y < 7; y += 1.8) b([1.5, 1.1, .1], '#34495e', [x, y, -6.98]);
    b([2.6, 2.4, .1], '#22282f', [0, 1.2, -6.96]);
    b([5, .3, 1.6], '#55585f', [0, 2.7, -6.4]);
    this.makeBarrier(this.building);
    const sign = label('게임물관리위원회', 9, 1.3, '#14315c', '#fff');
    sign.position.set(0, 8, -6.9);
    this.building.add(sign);
    for (const x of [-7, -5.8, -4.3, -2.4, 2.4, 4.1, 5.5, 6.9]) {
      const p = poster(Math.random() < .7 ? 'protest' : undefined, .95);
      p.position.set(x, 1.9, -6.95);
      this.building.add(p);
    }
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
    for (const x of [-27, -16.5, 16.5, 27]) this.makeAdTower(x, 15.7);
    this.doors = [];
    this.neighborWindows = [];
    for (let x = -30; x <= 30; x += 7.5) this.makeBuilding(x, 19.5, Math.PI); // across the street
    for (let x = -30; x <= 30; x += 7.5) this.makeBuilding(x, -18, 0); // skyline behind
    for (const side of [-1, 1]) for (const z of [-9, -1.5]) { // flanks
      this.makeBuilding(side * 15, z, -side * Math.PI / 2);
      this.makeBuilding(side * 24, z, -side * Math.PI / 2);
    }
    for (const x of [-22, -11, 11, 22]) this.makeTree(x, 15.6);
    for (const x of [-10.5, 10.5]) for (const z of [-4, 1.5]) this.makeTree(x, z);
  }

  makeBuilding(x, z, turn) {
    if (Math.random() < .24) return this.makeHouse(x, z, turn);
    const floors = 1 + Math.floor(Math.random() * 10),
      h = 3.2 + (floors - 1) * 1.9,
      roll = Math.random();
    if (roll < .15) return this.makeUnfinished(x, z, turn, floors);
    const g = new THREE.Group(),
      w = rand(5.6, 6.6),
      d = 5,
      f = d / 2;
    const wall = pick(['#d9cbb4', '#b9c7c9', '#e0b9a0', '#9fb0bd', '#d8d4cc', '#c3a89c', '#a9bda8']);
    const trim = pick(['#f1ebdd', '#6d6a66', '#8a7b6c']),
      accent = pick(['#d14a3e', '#254c78', '#3c7962', '#d7942d', '#874d78']);
    const rent = g.userData.rent = roll < .32;
    this.box(g, [w, h, d], wall, [0, h / 2, 0]);
    this.box(g, [w + .35, .3, d + .35], trim, [0, h + .15, 0]);
    if (Math.random() < .6) this.makeStore(g, w, f, accent);
    else this.makeEntrance(g, w, f, trim);
    for (let y = 4; y < h - .8; y += 1.9) {
      this.box(g, [w + .12, .1, d + .12], trim, [0, y - .9, 0]);
      for (let c = -1; c <= 1; c++) {
        this.box(g, [1.2, 1.2, .08], trim, [c * w * .3, y, f + .02]);
        const pane = this.box(g, [1.02, 1.02, .08], '#4a6272', [c * w * .3, y, f + .05]);
        if (!rent) {
          if (Math.random() < .5) pane.material = this.litWindow;
          if ((Math.abs(turn) > 1 || Math.abs(turn) < .01) && Math.random() < .24) this.neighborWindows.push({ building: g, pane, x: c * w * .3, y, z: f + .05 });
        }
        this.box(g, [1.35, .09, .25], trim, [c * w * .3, y - .65, f + .1]);
      }
    }

    if (rent) {
      const banner = label('임대 010-0000-0000', w * .85, .7, '#ffe36b', '#c0261c');
      banner.position.set(0, floors > 1 ? 3.6 : 2.3, f + .3);
      g.add(banner);
    }

    for (const side of [-1, 1])
      for (let i = 0, n = Math.floor(rand(0, 4)); i < n; i++) { // side walls
        const p = poster(undefined, rand(.8, 1.1));
        p.position.set(side * (w / 2 + .03), rand(1.2, 1.9), -1.6 + i * 1.5);
        p.rotation.y = side * Math.PI / 2;
        g.add(p);
      }
    this.addRoof(g, w, d, h + .3, rent);
    if (!rent) for (let n = 0; n < floors - 1; n++) if (Math.random() < .3) { // banners hang between floors
      const sheet = banner(w * .85, g.userData.kind);
      sheet.position.set(0, 4.95 + n * 1.9, f + .2);
      g.add(sheet);
    }
    this.addAircons(g, w, d, h);
    this.place(g, x, z, turn);
  }

  // outdoor AC units hung at random spots: between front windows and anywhere on the side walls
  addAircons(g, w, d, h) {
    this.fan ||= new THREE.CylinderGeometry(.19, .19, .04, 14);
    const count = Math.floor(rand(2, 4 + h / 3));
    for (let i = 0; i < count; i++) {
      const unit = new THREE.Group(), front = h > 5 && Math.random() < .5;
      this.box(unit, [.6, .46, .3], '#dcdedb', [0, 0, .15]);
      this.box(unit, [.68, .05, .34], '#55585f', [0, -.27, .16]); // bracket
      this.box(unit, [.05, rand(.3, .8), .05], '#c9c6bd', [.34, -.4, .03]); // pipe
      const fan = new THREE.Mesh(this.fan, mat('#3c4146'));
      fan.rotation.x = Math.PI / 2; fan.position.set(-.08, 0, .31); unit.add(fan);
      if (front) {
        const floors = Math.round((h - 3.2) / 1.9);
        unit.position.set(pick([-1, 1]) * pick([w * .15, w / 2 - .36]), 3.6 + Math.floor(rand(0, floors)) * 1.9 + rand(-.1, .3), d / 2);
      } else {
        const side = pick([-1, 1]);
        unit.position.set(side * w / 2, rand(2.6, Math.max(2.7, h - .4)), rand(-d / 2 + .4, d / 2 - .4));
        unit.rotation.y = side * Math.PI / 2;
      }
      g.add(unit);
    }
  }

  place(g, x, z, turn) {
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    this.scene.add(g);
    const door = g.userData.door;
    if (door) {
      g.updateMatrixWorld(true);
      this.doors.push({ inside: g.localToWorld(new THREE.Vector3(door.x, 0, door.z - .2)), front: g.localToWorld(new THREE.Vector3(door.x, 0, door.z + 1.4)) });
    }
    this.blocks.push({
      group: g,
      bounds: new THREE.Box3().setFromObject(g)
    });
  }

  // two hinged glass doors with frames and handles, a lit room behind them
  makeDoors(g, x, f, frame) {
    if (!g.userData.rent) g.userData.door = { x, z: f }; // pedestrians can use it
    this.room(g, [1.9, 2.05, .04], [x, 1.02, f + .02]);
    for (const side of [-1, 1]) {
      const cx = x + side * .47;
      this.box(g, [.86, 1.9, .04], '#fff', [cx, .97, f + .12]).material = this.glass;
      for (const e of [-.43, .43]) this.box(g, [.07, 1.98, .1], frame, [cx + e, .99, f + .12]);
      for (const y of [.06, 1.96]) this.box(g, [.93, .09, .1], frame, [cx, y, f + .12]);
      this.box(g, [.06, .5, .08], '#e8d28a', [x + side * .14, 1.05, f + .2]);
    }
  }

  // vacant (rent) buildings keep a dark room day and night
  room(g, size, pos) {
    const m = this.box(g, size, '#2b2a2e', pos);
    if (!g.userData.rent) m.material = this.inside;
  }
  makeStore(g, w, f, accent) {
    this.box(g, [w + .08, 2.3, .03], '#4b4a4d', [0, 1.15, f]);
    this.makeDoors(g, w * .26, f, '#33363b');
    this.room(g, [w * .46, 1.5, .03], [-w * .22, 1.2, f + .03]);
    this.box(g, [w * .46, 1.5, .04], '#fff', [-w * .22, 1.2, f + .1]).material = this.glass;
    for (let i = 0; i < 4; i++) this.box(g, [.3, rand(.3, .7), .03], pick(['#d14a3e', '#d7942d', '#3c7962']), [-w * .39 + i * w * .11, .8, f + .06]);
    for (let i = 0; i < 8; i++) this.box(g, [w / 8, .09, .9], i % 2 ? '#f6efe0' : accent, [-w / 2 + (i + .5) * w / 8, 2.25, f + .45]).rotation.x = .25;
    if (g.userData.rent) return;
    const shop = pick(['카페', '분식', '서점', '세탁소', '편의점', '문구', '치킨', 'PC방', '꽃집']);
    g.userData.kind = ['카페', '분식', '치킨'].includes(shop) ? 'food' : 'store';
    const sign = label(shop, w * .6, .55, accent, '#fff6dd');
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
    for (const x of [-2.1, 2.1])
      if (Math.random() < .7) {
        const p = poster(undefined, .85);
        p.position.set(x, 1.35, f + .06);
        g.add(p);
      }
  }

  // bare concrete frame with rebar, scaffolding and safety netting; never lit
  makeUnfinished(x, z, turn, floors) {
    const g = new THREE.Group(),
      h = floors * 2.2;
    for (let n = 0; n <= floors; n++) this.box(g, [6, .22, 5], '#a5a39d', [0, n * 2.2 + .11, 0]);
    for (const px of [-2.75, 0, 2.75])
      for (const pz of [-2.25, 2.25]) {
        this.box(g, [.35, h, .35], '#918f89', [px, h / 2, pz]);
        this.box(g, [.05, .9, .05], '#7a4a32', [px, h + .65, pz]);
      }
    for (let px = -3; px <= 3; px += 1.5) this.box(g, [.07, h, .07], '#c28a2c', [px, h / 2, 2.85]);
    for (let y = 1.6; y < h; y += 2.2) this.box(g, [6.1, .08, .5], '#8a6a42', [0, y, 2.75]);
    this.box(g, [2.4, Math.min(h, 4), .04], '#3f7d5c', [-1.7, h - Math.min(h, 4) / 2, 2.92]);
    const sign = label('공사중', 2.6, .7, '#ffbf2e', '#221a2b');
    sign.position.set(1.2, 1.3, 2.97);
    g.add(sign);
    this.place(g, x, z, turn);
  }

  // a low family house: gable roof, one wooden door, chimney, fence
  makeHouse(x, z, turn) {
    const g = new THREE.Group(), w = rand(4, 5.2), d = 4, f = d / 2, h = rand(2.4, 3.1);
    const wall = pick(['#f1e3c6', '#d98e73', '#c7d9c0', '#b8cbe0', '#efe9df']);
    const roof = pick(['#a5412f', '#3d5a73', '#5b4636', '#3f6b52']);
    this.box(g, [w, h, d], wall, [0, h / 2, 0]);
    const slope = .55, half = (d / 2 + .35) / Math.cos(slope), top = h + Math.tan(slope) * (d / 2 + .35) / 2;
    for (const side of [-1, 1]) {
      const board = this.box(g, [w + .5, .18, half], roof, [0, top, side * (d / 2 + .35) / 2]);
      board.rotation.x = side * slope;
      const snow = this.box(g, [w + .54, .08, half], '#f7fbff', [0, top + .14, side * (d / 2 + .35) / 2]);
      snow.rotation.x = side * slope;
      this.scenery.roofSnow.push(snow);
      snow.visible = this.scenery.style.snow;
    }
    for (let i = 1; i <= 4; i++) // stepped gable walls under the roof
      this.box(g, [w, .3, d * (1 - i * .2)], wall, [0, h + (i - 1) * .3 + .15, 0]);
    this.box(g, [.45, 1.4, .45], '#8a5a48', [w * .28, h + 1, -.6]);
    this.box(g, [.95, 1.8, .08], '#6b4a35', [-w * .22, .9, f + .05]);
    this.box(g, [.07, .12, .1], '#e8d28a', [-w * .22 + .3, .9, f + .1]);
    this.box(g, [1.3, 1, .08], '#f1ebdd', [w * .2, 1.4, f + .03]);
    const pane = this.box(g, [1.12, .84, .08], '#4a6272', [w * .2, 1.4, f + .06]);
    if (Math.random() < .7) pane.material = this.litWindow;
    for (let px = -w / 2; px <= w / 2; px += .4)
      if (Math.abs(px + w * .22) > .8) this.box(g, [.1, .6, .06], '#f4efe2', [px, .3, f + .8]);
    this.place(g, x, z, turn);
  }

  // rooftop: any mix of railing, stair door, cooling fans and a billboard
  addRoof(g, w, d, y, rent) {
    this.fanShape ||= new THREE.CylinderGeometry(.34, .34, .06, 16);
    if (Math.random() < .65) {
      for (const h of [.35, .65]) {
        for (const z of [-d / 2, d / 2]) this.box(g, [w, .05, .05], '#4b5056', [0, y + h, z]);
        for (const x of [-w / 2, w / 2]) this.box(g, [.05, .05, d], '#4b5056', [x, y + h, 0]);
      }
      for (let i = 0; i <= 4; i++) for (const z of [-d / 2, d / 2]) this.box(g, [.07, .7, .07], '#4b5056', [-w / 2 + i * w / 4, y + .35, z]);
    }
    if (Math.random() < .55) { // stair hut with a door
      const x = pick([-1, 1]) * (w / 2 - 1), z = -d / 2 + 1;
      this.box(g, [1.5, 1.7, 1.4], '#b8b2a8', [x, y + .85, z]);
      this.box(g, [1.65, .12, 1.55], '#55585f', [x, y + 1.76, z]);
      this.box(g, [.7, 1.3, .06], '#3d5a73', [x, y + .65, z + .72]);
      this.box(g, [.07, .1, .08], '#e8d28a', [x + .22, y + .65, z + .77]);
    }
    if (Math.random() < .6) for (let i = 0, n = 1 + Math.floor(rand(0, 3)); i < n; i++) { // cooling fans
      const x = -1.5 + i * 1.3, z = rand(-.3, .5);
      this.box(g, [1, .55, 1], '#9aa0a4', [x, y + .28, z]);
      const rim = new THREE.Mesh(this.fanShape, mat('#30353a'));
      rim.position.set(x, y + .58, z); g.add(rim);
      for (const turn of [0, Math.PI / 2]) this.box(g, [.6, .03, .1], '#c6cbd0', [x, y + .63, z]).rotation.y = turn + .5;
    }
    if (Math.random() < .4) {
      const width = w * .9, z = d / 2 - .35, mid = y + .75 + width / 4;
      for (const x of [-width * .35, width * .35]) this.box(g, [.14, .8, .14], '#3a3f45', [x, y + .4, z]);
      this.box(g, [width + .2, width / 2 + .2, .12], '#2c3036', [0, mid, z]);
      const face = billboard(width, rent); face.position.set(0, mid, z + .08); g.add(face);
    }
  }

  // tall two-sided billboard on a pole across the street
  makeAdTower(x, z) {
    this.box(this.scene, [.3, 5, .3], '#4b5056', [x, 2.5, z]);
    this.box(this.scene, [4.4, 2.3, .16], '#2c3036', [x, 6, z]);
    for (const side of [-1, 1]) {
      const face = billboard(4.2);
      face.position.set(x, 6, z + side * .09);
      face.rotation.y = side < 0 ? Math.PI : 0;
      this.scene.add(face);
    }
  }

  // police barricades: striped boards on A-frame feet, blinking lamps, cones and a warning sign
  makeBarrier(g) {
    this.blinker = new THREE.MeshBasicMaterial({ color: '#ffb000' });
    const cone = new THREE.ConeGeometry(.17, .5, 12), orange = mat('#ef5b25');
    for (let i = 0; i < 10; i++) {
      const x = -7.2 + i * 1.6, z = -4.8;
      for (const side of [-.62, .62]) {
        this.box(g, [.09, 1, .09], '#3a3f45', [x + side, .5, z]);
        this.box(g, [.14, .07, .65], '#3a3f45', [x + side, .04, z]);
      }
      for (let n = 0; n < 6; n++) this.box(g, [.235, .28, .09], n % 2 ? '#f4f4f0' : '#d8231c', [x - .59 + n * .235, .9, z + .03]);
      this.box(g, [1.35, .08, .07], '#f2c14e', [x, .45, z]);
      if (i % 2) this.box(g, [.14, .14, .14], '#000', [x, 1.13, z]).material = this.blinker;
      if (i === 2 || i === 7) {
        const warn = label('접근 금지', 1.1, .34, '#ffd34d', '#221a2b'); warn.position.set(x, .62, z + .12); g.add(warn);
      }
    }
    for (const x of [-8.3, -4, 4, 8.3]) {
      const c = new THREE.Mesh(cone, orange); c.position.set(x, .25, -4.3); c.castShadow = true; g.add(c);
      this.box(g, [.42, .05, .42], '#2c3036', [x, .025, -4.3]);
    }
  }

  makeTree(x, z) {
    this.box(this.scene, [.22, 1.5, .22], '#6e4a30', [x, .75, z]);
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.8, 1.05), 1), this.scenery.leaf);
    top.position.set(x, 2.1, z);
    top.castShadow = true;
    this.scene.add(top);
  }

  makeWalkers() {
    this.walkers = [3.75, 3.75, 3.75, 13.2, 13.2, 14.5, 14.5].map((lane, i) => new Walker(lane, -21 + i * 7));
    for (const p of this.walkers) {
      // only doors on the walker's own side of the road
      p.doors = this.doors.filter(d => p.lane < 5 ? d.front.z > -5 && d.front.z < 4 : d.front.z > 12);
      this.scene.add(p.root);
    }
    this.time = 0;
  }

  makeCars() {
    this.cars = [];
    // shared by every car; no outline around lamps or light beams
    const noLine = { outlineParameters: { visible: false } };
    const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, userData: noLine });
    this.headMat = new THREE.MeshBasicMaterial({ color: '#8f8c80', userData: noLine });
    this.tailMat = new THREE.MeshBasicMaterial({ color: '#7a1c18', userData: noLine });
    this.beamMat = glow('#ffe9a8', 0);
    this.spotMat = glow('#ffe9a8', 0);
    this.beamShape = new THREE.ConeGeometry(.5, 3.6, 14, 1, true);
    this.spotShape = new THREE.CircleGeometry(1, 24);
    this.carLights = [];
    for (let i = 0; i < 6; i++) this.spawnCar(-45 + i * 17 + rand(-4, 4));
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
      const l = new THREE.Mesh(new THREE.BoxGeometry(.08, .18, .24), this.headMat);
      l.position.set(1.48, .65, wz);
      g.add(l);
      const beam = new THREE.Mesh(this.beamShape, this.beamMat);
      beam.rotation.z = Math.PI / 2; // narrow end at the lamp
      beam.position.set(3.3, .58, wz);
      g.add(beam);
      this.carLights.push(beam);
    }
    const spot = new THREE.Mesh(this.spotShape, this.spotMat); // light on the asphalt
    spot.rotation.x = -Math.PI / 2; spot.scale.set(2.1, .95, 1); spot.position.set(4.4, .09, 0);
    g.add(spot);
    this.carLights.push(spot);
  
    const dir = this.cars.length % 2 ? 1 : -1,
      lane = dir > 0 ? 9.8 : 6.2; // keep right
    g.position.set(x, 0, lane);
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    for (const wz of [-.45, .45]) this.box(g, [.06, .16, .22], '#d8231c', [-1.47, .68, wz]).material = this.tailMat;
    this.scene.add(g);
    this.cars.push({
      mesh: g,
      speed: rand(5, 8),
      dir
    });
  }

  updateSky(dt) {
    this.dayTime = (this.dayTime + dt / this.dayLength) % 1;
    this.clock.update(this.dayTime);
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
    // car lamps come on at dusk
    const lamp = THREE.MathUtils.smoothstep(night, .35, .75);
    this.headMat.color.set('#8f8c80').lerp(new THREE.Color('#fffbe0'), lamp);
    this.tailMat.color.set('#7a1c18').lerp(new THREE.Color('#ff3b2f'), lamp);
    this.beamMat.opacity = .16 * lamp;
    this.spotMat.opacity = .3 * lamp;
    for (const part of this.carLights) part.visible = lamp > 0;
    for (const l of this.lamps) {
      if (l.glow) l.glow.intensity = 14 * night;
      else {
        l.halo.opacity = .5 * night;
        l.bulb.color.set('#8d8a7c').lerp(new THREE.Color('#fff0a8'), night);
      }
    }
  }

  update(dt, camera) {
    this.updateWorld(dt, camera);
    // the orbit view hides blocks in the way; on foot every building stays
    if (this.firstPerson) for (const b of this.blocks) b.group.visible = true;
  }

  updateWorld(dt, camera) {
    this.updateSky(dt);
    this.blinker.color.set(this.time % 1 < .5 ? '#ffb000' : '#5a4300');
    this.news.update(dt, this.time, this.cars, camera);
    this.scenery.update(dt, this.scene.background);
    this.clock.season = this.scenery.season;
    this.time += dt;
    for (const p of this.walkers) p.walk(dt, this.time, this.walkers);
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
      const p = c.mesh.position;
      let speed = c.speed;
      for (const o of this.cars) { // never leave the lane: brake behind the car in front
        const gap = (o.mesh.position.x - p.x) * c.dir;
        if (o !== c && o.dir === c.dir && gap > 0 && gap < 7) speed = Math.min(speed, gap < 3.8 ? 0 : o.speed);
      }
      const van = this.news.inLane; // brake for the news van
      if (van && c.dir < 0 && p.x > van.position.x && p.x - van.position.x < 7) speed = Math.min(speed, p.x - van.position.x < 3.8 ? 0 : 1.5);
      p.x += c.dir * speed * dt;
      if (p.x * c.dir > 55) { // re-enter from the far end, behind any car already waiting there
        const rear = Math.min(-55, ...this.cars.filter(o => o !== c && o.dir === c.dir).map(o => o.mesh.position.x * c.dir - 8));
        p.x = c.dir * (rear - rand(0, 12));
        c.speed = rand(5, 8);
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