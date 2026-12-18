import * as THREE from 'three';
import { STYLE } from '../data/data.js';
import { LAYOUT } from '../data/LAYOUT.js';
import { toonMat } from '../objects/Material.js';
import RBox from '../objects/RBox.js';
import CurtainTexture from '../textures/CurtainTexture.js';
import PlankTexture from '../textures/PlankTexture.js';
import RugTexture from '../textures/RugTexture.js';
import { seeded } from '../utils/Random.js';
import { mergeUV } from '../utils/UV.js';
import { V3 } from '../utils/Vector.js';
import makeAmp from './Amp.js';
import makeMicStand from './Micstand.js';
import makeMonitor from './Monitor.js';
import { bar, glowPoints } from './Objects.js';

const RUG_SIZE = { w: 6.2, d: 3.3, r: 0.45 };
const RUG_CENTER = { x: -0.3, z: -2.45 };
const CURTAIN_WIDTH = 10.4;
const CURTAIN_SEGMENTS = 120;
const CANOPY_WIDTH = 10.6;
const HEADER_WIDTH = 10.6;
const TRUSS_WIDTH = 9.0;
const GOLD = '#c9962c';
const GOLD_LIGHT = '#f2c14e';

const CANOPY_DOWNLIGHTS = [
  [-3.2, -2.6], [0, -2.6], [3.2, -2.6],
  [-3.2, 0.2], [0, 0.2], [3.2, 0.2]
];

const STAGE_PROPS = {
  amp: { x: -2.55, z: -2.35, ry: 0.55 },
  monitors: [
    { x: -2.4, z: -3.55, ry: 0.15 },
    { x: 1.95, z: -3.55, ry: -0.1 },
    { x: 3.7, z: -3.45, ry: -0.35 }
  ],
  mic: { x: 1.2, z: -3.42, ry: 0.6 }
};

const STAGE_FIXTURES = [
  { x: -3.5, color: '#ffd27a', aim: [-1.75, 1.2, -1.75] },
  { x: -1.7, color: '#ff79b4', aim: [-1.0, 1.3, -3.0] },
  { x: 0.1, color: '#fff1d8', aim: [0.3, 1.4, -3.0] },
  { x: 1.8, color: '#7cb3ff', aim: [2.0, 1.2, -1.6] },
  { x: 3.5, color: '#ffb15c', aim: [1.1, 1.5, -3.2] }
];

/**
 * 소품 그룹(makeAmp 등)을 재질 종류별 버킷에 굽기 — 텍스처 메시는 map 별로 따로 모음
 * @param {THREE.Group} group 
 * @param {*} BK 
 */
function _bakeInto(group, BK) {
  group.updateMatrixWorld(true);
  group.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (m.map) {
      const key = m.map.uuid;
      (BK.textured[key] = BK.textured[key] || {
        mat: m,
        geos: []
      }).geos.push(g);
      return;
    }
    const col = m.color ? '#' + m.color.getHexString() : '#ffffff';
    if (m.isMeshBasicMaterial) BK.unlit.push([g, col]);
    else if (m.isMeshStandardMaterial && m.metalness >= 0.5) BK.metal.push([g, col]);
    else if (m.isMeshStandardMaterial) BK.dark.push([g, col]);
    else BK.toon.push([g, col]);
  });
}

export default class StageBuilder {
  constructor(VENUE, root, add) {
    this.VENUE = VENUE;
    this.root = root;
    this.add = add;
    this.stage = LAYOUT.stage;
    this.riser = LAYOUT.riser;
    this.room = LAYOUT.room;
    this.y = LAYOUT.stageY;
    this.pal = STYLE.pal;
    this.cx = (this.stage.x0 + this.stage.x1) / 2;
    this.cz = (this.stage.zFront + this.stage.zBack) / 2;
    this.width = this.stage.x1 - this.stage.x0;
    this.depth = this.stage.zBack - this.stage.zFront;
  }

  static build(VENUE, root, add) {
    return new StageBuilder(VENUE, root, add).build();
  }

  static #roundedRectShape(w, h, r) {
    const hw = w / 2;
    const hh = h / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return shape;
  }

  static #starGeometry(radius) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const r = i % 2 ? radius * 0.45 : radius;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i) shape.lineTo(x, y);
      else shape.moveTo(x, y);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  }

  static #railAlongX(radius, length, segments, x, y, z) {
    return new THREE.CylinderGeometry(radius, radius, length, segments).rotateZ(Math.PI / 2).translate(x, y, z);
  }

  static #railAlongZ(radius, length, segments, x, y, z) {
    return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2).translate(x, y, z);
  }

  build() {
    this.#buildDeck();
    this.#buildRug();
    this.#buildCurtain();
    this.#buildCanopy();
    this.#buildHeader();
    this.#placeProps();
    this.#buildLights();
    return this;
  }

  #buildDeck() {
    const { VENUE, add, stage, riser, y, pal, cx, cz, width, depth } = this;

    const plank = toonMat('#ffffff', { map: PlankTexture.create(), outline: 0, soft: true });
    const deck = new THREE.BoxGeometry(width, y, depth).translate(cx, y / 2, cz);
    const step = new THREE.BoxGeometry(riser.w, riser.h, riser.d).translate(riser.x, y + riser.h / 2, riser.z);
    add(mergeUV([deck, step]), plank, true, true, 'stage');

    const face = [[
      RBox.create(width, y - 0.04, 0.06, 0.01, 1).translate(cx, y / 2 - 0.02, stage.zFront - 0.02),
      pal.walnutDark
    ]];
    for (let x = stage.x0 + 0.6; x < stage.x1; x += 1.2) {
      face.push([
        RBox.create(0.9, y - 0.16, 0.025, 0.008, 1).translate(x, y / 2 - 0.02, stage.zFront - 0.055),
        pal.walnut
      ]);
    }
    VENUE._bk.wood.push(...face);

    const brass = [
      StageBuilder.#railAlongX(0.028, width, 12, cx, y, stage.zFront),
      StageBuilder.#railAlongZ(0.02, depth, 10, stage.x0, y, cz),
      StageBuilder.#railAlongZ(0.02, depth, 10, stage.x1, y, cz),
      StageBuilder.#railAlongX(0.022, riser.w, 10, riser.x, y + riser.h, riser.z - riser.d / 2),
      StageBuilder.#railAlongZ(0.018, riser.d, 10, riser.x - riser.w / 2, y + riser.h, riser.z),
      StageBuilder.#railAlongZ(0.018, riser.d, 10, riser.x + riser.w / 2, y + riser.h, riser.z)
    ];
    for (const geometry of brass) VENUE._bk.metal.push([geometry, pal.brass]);
  }

  #buildRug() {
    const { w, d, r } = RUG_SIZE;
    const geometry = new THREE.ShapeGeometry(StageBuilder.#roundedRectShape(w, d, r), 8);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / d + 0.5);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(RUG_CENTER.x, this.y + 0.008, RUG_CENTER.z);
    this.add(geometry, toonMat('#ffffff', { map: RugTexture.create(), outline: 0, soft: true }), false, true, 'rug');
  }

  #buildCurtain() {
    const { VENUE, room, y } = this;
    const height = room.h - 0.55 - y;
    const geometry = new THREE.PlaneGeometry(CURTAIN_WIDTH, height, CURTAIN_SEGMENTS, 1);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(position.getX(i) * 7.5) * 0.07);
    geometry.computeVertexNormals();
    geometry.translate(0, y + height / 2, room.zBack - 0.22);
    this.add(geometry, toonMat('#ffffff', { map: CurtainTexture.create(), outline: 0 }), false, true, 'curtain');

    const valance = [[
      RBox.create(CURTAIN_WIDTH + 0.3, 0.42, 0.26, 0.04, 3).translate(0, room.h - 0.5, room.zBack - 0.25),
      GOLD
    ]];
    for (let x = -CURTAIN_WIDTH / 2; x <= CURTAIN_WIDTH / 2; x += 0.65) {
      valance.push([
        new THREE.SphereGeometry(0.07, 10, 8).translate(x, room.h - 0.74, room.zBack - 0.22),
        GOLD_LIGHT
      ]);
    }
    VENUE._bk.metal.push(...valance);
  }

  #buildCanopy() {
    const { VENUE, stage, room, pal } = this;
    const z0 = stage.zFront - 0.05;
    const z1 = room.zBack;
    const depth = z1 - z0;
    const centerZ = (z0 + z1) / 2;
    const y = room.h - 0.015;
    const half = CANOPY_WIDTH / 2;

    VENUE._bk.shell.push([
      new THREE.PlaneGeometry(CANOPY_WIDTH, depth).rotateX(Math.PI / 2).translate(0, y, centerZ),
      '#2a4fc4'
    ]);

    const trim = [
      RBox.create(CANOPY_WIDTH + 0.2, 0.1, 0.12, 0.02, 1).translate(0, y - 0.03, z0),
      RBox.create(0.12, 0.1, depth, 0.02, 1).translate(-half, y - 0.03, centerZ),
      RBox.create(0.12, 0.1, depth, 0.02, 1).translate(half, y - 0.03, centerZ)
    ];
    for (const z of [z0 + 1.6, z0 + 3.6, z0 + 5.6]) {
      trim.push(RBox.create(CANOPY_WIDTH, 0.06, 0.08, 0.015, 1).translate(0, y - 0.02, z));
    }
    for (const geometry of trim) VENUE._bk.metal.push([geometry, pal.brass]);

    const rng = seeded(31);
    const starColors = ['#ffd54a', '#ffe9a0', '#f2b531'];
    for (let i = 0; i < 34; i++) {
      const star = StageBuilder.#starGeometry(rng.range(0.05, 0.13)).translate(
        rng.range(-half + 0.4, half - 0.4),
        y - 0.012,
        rng.range(z0 + 0.3, z1 - 0.3)
      );
      VENUE._bk.unlit.push([star, rng.pick(starColors)]);
    }

    const glowPositions = [];
    for (const [x, z] of CANOPY_DOWNLIGHTS) {
      VENUE._bk.unlit.push([new THREE.CylinderGeometry(0.14, 0.14, 0.03, 16).translate(x, y - 0.01, z), '#fff6dc']);
      VENUE._bk.metal.push([new THREE.TorusGeometry(0.15, 0.015, 6, 20).rotateX(Math.PI / 2).translate(x, y - 0.02, z), GOLD]);
      glowPositions.push(x, y - 0.06, z);
    }
    VENUE._bk.glowB.push({ pos: glowPositions, color: '#ffe6b8' });
  }

  #buildHeader() {
    const { VENUE, stage, room, y: stageY, pal } = this;
    const z = stage.zFront - 0.05;
    const beamBottom = room.h - 0.62;
    const width = HEADER_WIDTH;

    const wood = [
      [RBox.create(width, 0.62, 0.34, 0.04, 3).translate(0, beamBottom + 0.31, z), pal.walnutDark],
      [RBox.create(width - 0.5, 0.34, 0.06, 0.02, 2).translate(0, beamBottom + 0.33, z + 0.19), pal.walnut]
    ];
    for (let x = -width / 2 + 0.6; x < width / 2 - 0.3; x += 1.2) {
      wood.push([RBox.create(0.9, 0.22, 0.04, 0.015, 1).translate(x, beamBottom + 0.33, z + 0.23), GOLD]);
    }
    for (const side of [-1, 1]) {
      const columnX = side * (width / 2 - 0.17);
      wood.push([RBox.create(0.34, beamBottom - stageY, 0.34, 0.04, 3).translate(columnX, (beamBottom + stageY) / 2, z), pal.walnutDark]);
      wood.push([RBox.create(0.42, 0.12, 0.42, 0.02, 2).translate(columnX, stageY + 0.06, z), pal.walnut]);
      wood.push([RBox.create(0.42, 0.12, 0.42, 0.02, 2).translate(columnX, beamBottom - 0.06, z), pal.walnut]);
    }
    VENUE._bk.wood.push(...wood);

    VENUE._bk.metal.push(
      [RBox.create(width + 0.1, 0.07, 0.4, 0.02, 2).translate(0, beamBottom - 0.035, z), pal.brass],
      [RBox.create(width + 0.1, 0.06, 0.4, 0.02, 2).translate(0, beamBottom + 0.62, z), pal.brass]
    );

    const marquee = [];
    for (let x = -width / 2 + 0.45; x <= width / 2 - 0.4; x += 0.42) {
      VENUE._bk.unlit.push([new THREE.SphereGeometry(0.045, 10, 8).translate(x, beamBottom - 0.11, z + 0.1), '#fff2cc']);
      marquee.push(x, beamBottom - 0.11, z + 0.1);
    }
    VENUE._bk.glowS.push({ pos: marquee, color: '#ffd890' });
  }

  #placeProps() {
    const place = (object, { x, z, ry }) => {
      object.position.set(x, this.y, z);
      object.rotation.y = ry;
      _bakeInto(object, this.VENUE._bk);
    };
    place(makeAmp(), STAGE_PROPS.amp);
    for (const spec of STAGE_PROPS.monitors) place(makeMonitor(), spec);
    place(makeMicStand(1.58, 0.36), STAGE_PROPS.mic);
  }

  #buildLights() {
    const { VENUE, root, stage, room } = this;
    const z = stage.zFront - 0.42;
    const y = room.h - 0.3;
    const chrome = [];
    const dark = [];
    const lensPositions = [];

    for (const dz of [-0.11, 0.11]) chrome.push(StageBuilder.#railAlongX(0.022, TRUSS_WIDTH, 8, 0, y, z + dz));
    for (let x = -TRUSS_WIDTH / 2 + 0.3; x < TRUSS_WIDTH / 2; x += 0.9) {
      chrome.push(StageBuilder.#railAlongZ(0.012, 0.22, 6, x, y, z));
    }
    for (const x of [-3.6, 0, 3.6]) {
      chrome.push(new THREE.CylinderGeometry(0.02, 0.02, room.h - y, 8).translate(x, (room.h + y) / 2, z));
    }

    VENUE.fixtures = [];
    for (const { x, color, aim } of STAGE_FIXTURES) {
      const pos = V3(x, y - 0.3, z);
      const dir = V3(...aim).sub(pos).normalize();
      const orientation = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().negate());
      dark.push(bar([x, y - 0.02, z], [x, y - 0.17, z], 0.018, 8));
      dark.push(new THREE.CylinderGeometry(0.09, 0.075, 0.28, 16).applyQuaternion(orientation).translate(pos.x, pos.y, pos.z));
      dark.push(new THREE.TorusGeometry(0.11, 0.011, 6, 16, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(pos.x, pos.y + 0.02, pos.z));
      const lens = pos.clone().addScaledVector(dir, 0.15);
      lensPositions.push(lens.x, lens.y, lens.z);
      VENUE.fixtures.push({ pos, dir, col: color });
    }

    for (const geometry of chrome) VENUE._bk.dark.push([geometry, '#3a3238']);
    for (const geometry of dark) VENUE._bk.dark.push([geometry, '#2a2830']);

    const forward = V3(0, 0, 1);
    for (const { pos, dir, col } of VENUE.fixtures) {
      const disc = new THREE.CircleGeometry(0.076, 20)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(forward, dir))
        .translate(pos.x + dir.x * 0.141, pos.y + dir.y * 0.141, pos.z + dir.z * 0.141);
      VENUE._bk.unlit.push([disc, col]);
    }

    const lensGlow = glowPoints(lensPositions, '#ffe9c0', 0.9, 0.75);
    lensGlow.name = 'lensGlow';
    root.add(lensGlow);
    VENUE.anim.lensGlow = lensGlow;
  }
}