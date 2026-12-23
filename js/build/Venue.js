import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT } from '../data/LAYOUT.js';
import { STYLE } from '../data/data.js';
import { basicMat, glossMat, metalMat, toonMat } from '../objects/Material.js';
import RBox from '../objects/RBox.js';
import HerringboneTexture from '../textures/HerringboneTexture.js';
import SkyTexture from '../textures/SkyTexture.js';
import { archPath } from '../utils/Utils.js';
import { M4 } from '../utils/Vector.js';
import { mergeVertexColors } from '../utils/Vertex.js';
import AudienceBuilder from './Audience.js';
import BucketFinisher from './BucketFinisher.js';
import DecorBuilder from './Decor.js';
import LightBuilder from './Light.js';
import StageBuilder from './Stage.js';

const SUN_DIR = new THREE.Vector3(0.95, -0.9, -0.55).normalize();

const WINDOW = { width: 1.5, sill: 1.15, top: 3.3 };
const WINDOWS_LEFT = [-5.6, -8.6, -11.6];
const WINDOWS_RIGHT = [-7.2, -10.6];
const GLASS_DEPTH = -0.28;

const WALL_OFFSET = 0.001;
const WAINSCOT_HEIGHT = 1.0;
const CHAIR_RAIL_Y = 1.0;
const FRIEZE_HEIGHT = 0.42;
const PANEL_STEP = 0.9;

const SHAFT_COLOR = '#fff0c0';
const PATCH_COLOR = '#ffe6a8';
const PATCH_SIZE = [WINDOW.width * 1.6, 2.6];
const PATCH_YAW = 0.5;
const SHAFT_OPACITY = 0.17;
const SHAFT_RENDER_ORDER = 6;

const BEAM_SPACING = 2.6;
const LONG_BEAM_XS = [-5.7, -1.9, 1.9, 5.7];
const CEILING_COLOR = '#fff6e4';

const KEPT_ATTRIBUTES = new Set(['position', 'normal', 'uv']);

function stripToBasic(geometry) {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const key of Object.keys(result.attributes)) {
    if (!KEPT_ATTRIBUTES.has(key)) result.deleteAttribute(key);
  }
  return result;
}

function createBuckets() {
  return {
    shell: [],
    wood: [],
    metal: [],
    dark: [],
    unlit: [],
    toon: [],
    lit: [],
    textured: {},
    glowS: [],
    glowB: []
  };
}

export default class VenueBuilder {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.night = !!options.night;
    this.room = LAYOUT.room;
    this.pal = STYLE.pal;

    const { x0, x1, zFront, zBack, h } = this.room;
    this.width = x1 - x0;
    this.depth = zBack - zFront;
    this.height = h;
    this.centerX = (x0 + x1) / 2;
    this.centerZ = (zFront + zBack) / 2;

    this.root = new THREE.Group();
    this.root.name = 'venue';
    scene.add(this.root);

    this.venue = {
      seats: [],
      standSpots: [],
      barSpots: [],
      bartender: null,
      sun: null,
      sunDir: SUN_DIR,
      lights: {},
      anim: {}
    };
    this.bk = this.venue._bk = createBuckets();
    this.mats = this.createMaterials();

    this.add = (geometry, material, cast = false, receive = false, name) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      if (name) mesh.name = name;
      this.root.add(mesh);
      return mesh;
    };
  }

  createMaterials() {
    const { pal } = this;
    return {
      matWalnut: glossMat('#ffffff', 0.45, { vc: true, outline: 0.003, env: 0.35 }),
      matBrass: metalMat(pal.brass, 0.25, { outline: 0.003 }),
      matBrassVC: metalMat('#ffffff', 0.28, {
        vc: true,
        outline: 0.003,
        side: THREE.FrontSide
      }),
      cream: pal.cream,
      wal: pal.walnut,
      walD: pal.walnutDark
    };
  }

  buildFloor() {
    const geometry = new THREE.PlaneGeometry(this.width, this.depth).rotateX(-Math.PI / 2).translate(this.centerX, 0, this.centerZ);
    this.add(geometry, toonMat('#ffffff', {
      map: HerringboneTexture.create(),
      outline: 0,
      soft: true
    }), false, true, 'floor');
  }

  buildSideWall(x, windows, isLeft) {
    const { zFront, zBack } = this.room;
    const { sill, top, width } = WINDOW;
    const sign = isLeft ? -1 : 1;
    const u0 = Math.min(sign * zFront, sign * zBack);
    const u1 = Math.max(sign * zFront, sign * zBack);
    const shape = new THREE.Shape();

    shape.moveTo(u0, 0);
    shape.lineTo(u1, 0);
    shape.lineTo(u1, this.height);
    shape.lineTo(u0, this.height);
    shape.closePath();

    for (const z of windows) {
      const hole = new THREE.Path();
      archPath(sign * z, sill, top, width, hole);
      shape.holes.push(hole);
    }

    return new THREE.ShapeGeometry(shape, 12).rotateY(isLeft ? Math.PI / 2 : -Math.PI / 2).translate(x, 0, 0);
  }

  buildWalls() {
    const { x0, x1, zFront, zBack } = this.room;
    const { width, height, centerX } = this;
    const walls = [
      new THREE.PlaneGeometry(width, height).translate(centerX, height / 2, zFront + WALL_OFFSET),
      new THREE.PlaneGeometry(width, height).rotateY(Math.PI).translate(centerX, height / 2, zBack - WALL_OFFSET),
      this.buildSideWall(x0 + WALL_OFFSET, WINDOWS_LEFT, true),
      this.buildSideWall(x1 - WALL_OFFSET, WINDOWS_RIGHT, false)
    ];

    for (const geometry of walls) this.bk.shell.push([geometry, this.pal.cobalt]);
  }

  buildWallRun(length, matrix, trim) {
    const { cream, wal, walD } = this.mats;
    const frieze0 = this.height - FRIEZE_HEIGHT;
    const piece = (w, h, d, radius, segments, x, y, z, color) => {
      trim.push([RBox.create(w, h, d, radius, segments).translate(x, y, z), color, matrix]);
    };

    piece(length, WAINSCOT_HEIGHT, 0.06, 0.012, 2, 0, WAINSCOT_HEIGHT / 2, 0.03, wal);
    piece(length, 0.07, 0.1, 0.012, 2, 0, CHAIR_RAIL_Y + 0.035, 0.05, cream);
    piece(length, FRIEZE_HEIGHT, 0.05, 0.012, 2, 0, frieze0 + FRIEZE_HEIGHT / 2, 0.025, cream);
    piece(length, 0.06, 0.1, 0.012, 2, 0, frieze0 - 0.03, 0.05, cream);
    piece(length, 0.08, 0.04, 0.01, 1, 0, 0.04, 0.05, walD);

    for (let u = -length / 2 + 0.55; u < length / 2 - 0.4; u += PANEL_STEP) {
      piece(0.62, 0.03, 0.03, 0.008, 1, u, 0.78, 0.075, walD);
      piece(0.62, 0.03, 0.03, 0.008, 1, u, 0.22, 0.075, walD);
      piece(0.03, 0.59, 0.03, 0.008, 1, u - 0.295, 0.5, 0.075, walD);
      piece(0.03, 0.59, 0.03, 0.008, 1, u + 0.295, 0.5, 0.075, walD);
    }
  }

  buildTrim() {
    const { x0, x1, zFront, zBack } = this.room;
    const { width, depth, centerX, centerZ } = this;
    const trim = [];

    this.buildWallRun(width, M4([centerX, 0, zFront], [0, 0, 0]), trim);
    this.buildWallRun(width, M4([centerX, 0, zBack], [0, Math.PI, 0]), trim);
    this.buildWallRun(depth, M4([x0, 0, centerZ], [0, Math.PI / 2, 0]), trim);
    this.buildWallRun(depth, M4([x1, 0, centerZ], [0, -Math.PI / 2, 0]), trim);

    this.bk.wood.push(...trim);
  }

  buildWindow(x, z, faceSign, frames, glassParts) {
    const { cream, walD } = this.mats;
    const { width, sill, top } = WINDOW;
    const matrix = M4([x, 0, z], [0, faceSign > 0 ? Math.PI / 2 : -Math.PI / 2, 0]);
    const r = width / 2;
    const rise = top - sill;
    const midY = (top + sill) / 2;
    const piece = (geometry, color) => frames.push([geometry, color, matrix]);

    piece(RBox.create(0.09, rise, 0.14, 0.015, 2).translate(-r - 0.03, midY, 0.05), cream);
    piece(RBox.create(0.09, rise, 0.14, 0.015, 2).translate(r + 0.03, midY, 0.05), cream);
    piece(new THREE.TorusGeometry(r + 0.03, 0.05, 8, 24, Math.PI).translate(0, top, 0.05), cream);
    piece(RBox.create(width + 0.5, 0.08, 0.3, 0.015, 2).translate(0, sill - 0.04, 0.12), cream);
    piece(RBox.create(width + 0.3, 0.06, 0.08, 0.01, 1).translate(0, sill - 0.11, 0.04), walD);

    piece(RBox.create(0.035, rise, 0.035, 0.008, 1).translate(0, midY, -0.1), cream);
    piece(RBox.create(width, 0.035, 0.035, 0.008, 1).translate(0, sill + rise * 0.42, -0.1), cream);
    piece(RBox.create(width, 0.035, 0.035, 0.008, 1).translate(0, sill + rise * 0.78, -0.1), cream);
    piece(RBox.create(0.035, r, 0.035, 0.008, 1).translate(0, top + r / 2, -0.1), cream);

    piece(RBox.create(0.04, rise, 0.3, 0.005, 1).translate(-r - 0.02, midY, -0.15), cream);
    piece(RBox.create(0.04, rise, 0.3, 0.005, 1).translate(r + 0.02, midY, -0.15), cream);

    const glassWidth = width + 0.02;
    const shape = new THREE.Shape();
    archPath(0, sill, top, glassWidth, shape);

    const glass = new THREE.ShapeGeometry(shape, 16);
    const uv = glass.attributes.uv;
    const glassHeight = rise + glassWidth / 2;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) + glassWidth / 2) / glassWidth, (uv.getY(i) - sill) / glassHeight);
    }
    glass.translate(0, 0, GLASS_DEPTH);
    glass.applyMatrix4(matrix);
    glassParts.push(glass);
  }

  buildWindows() {
    const { x0, x1 } = this.room;
    const frames = [];
    const glassParts = [];

    for (const z of WINDOWS_LEFT) this.buildWindow(x0, z, 1, frames, glassParts);
    for (const z of WINDOWS_RIGHT) this.buildWindow(x1, z, -1, frames, glassParts);

    this.bk.wood.push(...frames);

    const skyMaterial = basicMat('#ffffff', {
      map: SkyTexture.create({ night: this.night }),
      side: THREE.DoubleSide,
      fog: false
    });
    this.add(mergeGeometries(glassParts.map(stripToBasic), false), skyMaterial, false, false, 'sky');
  }

  floorPoint(corner) {
    const t = corner[1] / -SUN_DIR.y;
    return [corner[0] + SUN_DIR.x * t, 0.005, corner[2] + SUN_DIR.z * t];
  }

  buildShaft(z) {
    const { x0 } = this.room;
    const { sill, top, width } = WINDOW;
    const r = width / 2;
    const corners = [
      [x0, sill, z + r],
      [x0, top + r, z + r],
      [x0, top + r, z - r],
      [x0, sill, z - r]
    ];
    const floor = corners.map(corner => this.floorPoint(corner));
    const positions = [];

    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      positions.push(...corners[i], ...floor[i], ...floor[j]);
      positions.push(...corners[i], ...floor[j], ...corners[j]);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();

    return {
      geometry,
      centerX: floor.reduce((sum, p) => sum + p[0], 0) / floor.length,
      centerZ: floor.reduce((sum, p) => sum + p[2], 0) / floor.length
    };
  }

  buildSunlight() {
    const parts = [];

    for (const z of WINDOWS_LEFT) {
      const shaft = this.buildShaft(z);
      const patch = new THREE.PlaneGeometry(...PATCH_SIZE).rotateX(-Math.PI / 2).rotateY(PATCH_YAW).translate(shaft.centerX, 0.012, shaft.centerZ);

      parts.push([shaft.geometry, SHAFT_COLOR]);
      parts.push([patch, PATCH_COLOR]);
      parts.push([patch.clone().translate(0, 0.004, 0), PATCH_COLOR]);
    }

    const mesh = this.add(mergeVertexColors(parts), basicMat('#ffffff', {
      vc: true,
      transparent: true,
      opacity: SHAFT_OPACITY,
      additive: true,
      depthWrite: false,
      side: THREE.DoubleSide
    }), false, false, 'sunlight');
    mesh.renderOrder = SHAFT_RENDER_ORDER;
  }

  buildCeiling() {
    const { x0, x1, zFront, zBack } = this.room;
    const { width, depth, height, centerX, centerZ } = this;
    const { cream, wal } = this.mats;
    const beams = [];

    this.bk.shell.push([
      new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2).translate(centerX, height, centerZ),
      CEILING_COLOR
    ]);

    for (let z = zBack - 1.3; z > zFront; z -= BEAM_SPACING) {
      beams.push([RBox.create(width, 0.3, 0.22, 0.03, 2).translate(centerX, height - 0.15, z), wal]);
    }
    for (const x of LONG_BEAM_XS) {
      beams.push([RBox.create(0.16, 0.2, depth, 0.03, 2).translate(x, height - 0.4, centerZ), wal]);
    }

    beams.push(
      [RBox.create(width, 0.12, 0.12, 0.02, 1).translate(centerX, height - 0.06, zFront + 0.06), cream],
      [RBox.create(width, 0.12, 0.12, 0.02, 1).translate(centerX, height - 0.06, zBack - 0.06), cream],
      [RBox.create(0.12, 0.12, depth, 0.02, 1).translate(x0 + 0.06, height - 0.06, centerZ), cream],
      [RBox.create(0.12, 0.12, depth, 0.02, 1).translate(x1 - 0.06, height - 0.06, centerZ), cream]
    );

    this.bk.wood.push(...beams);
  }

  buildContents() {
    const { venue, root, scene, add } = this;

    venue.root = root;
    venue._mats = this.mats;

    StageBuilder.build(venue, root, add);
    AudienceBuilder.build(venue, add);
    DecorBuilder.build(venue, root, add);
    LightBuilder.build(venue, scene, root, { night: this.night });
    BucketFinisher.build(venue, root, add);
  }

  build() {
    this.buildFloor();
    this.buildWalls();
    this.buildTrim();
    this.buildWindows();
    if (!this.night) this.buildSunlight();
    this.buildCeiling();
    this.buildContents();
    if (this.night) {
      for (const name of ['lit', 'glowSmall', 'glowBig', 'neon', 'neonGlow', 'lensGlow']) {
        const fixture = this.root.getObjectByName(name);
        if (fixture) fixture.visible = false;
      }
    }
    return this.venue;
  }

  static build(scene, options = {}) {
    return new VenueBuilder(scene, options).build();
  }
}