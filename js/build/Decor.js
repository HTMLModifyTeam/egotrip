import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STYLE } from '../data/data.js';
import { LAYOUT } from '../data/LAYOUT.js';
import { basicMat, toonMat } from '../objects/Material.js';
import RBox from '../objects/RBox.js';
import ArtAtlasTexture from '../textures/ArtAtlasTexture.js';
import { latheY } from '../utils/GeomUtils.js';
import { seeded } from '../utils/Random.js';
import { M4, V3 } from '../utils/Vector.js';
import { mergeVertexColors, toonVC } from '../utils/Vertex.js';
import { bar, glowPoints } from './Objects.js';

const CORD_COLOR = '#2a2630';
const STEM_COLOR = '#2d6b36';
const LEAF_COLORS = ['#2f8f4e', '#3fa85e', '#237a45', '#4cb86a'];
const POT_PROFILE = [
  [0.0001, 0],
  [0.2, 0],
  [0.24, 0.42],
  [0.27, 0.5],
  [0.25, 0.52],
  [0.21, 0.52],
  [0.21, 0.45],
  [0.0001, 0.45]
];
const PLANTS = [
  [-6.8, false, -13.0, 1.25, 10],
  [6.8, false, -12.4, 1.2, 10],
  [6.9, false, -4.4, 1.0, 9],
  [-6.9, false, -3.2, 0.95, 9],
  [-4.35, true, 1.35, 0.9, 8],
  [4.35, true, 1.55, 0.95, 8],
  [4.4, true, -3.2, 0.7, 7]
];

const STRING_LIGHTS = [
  { a: [0.1, 4.25, -5.3], b: [-0.1, 4.25, -5.3], sag: 0.55, step: 0.34, inset: 0.1 },
  { a: [0.1, 4.2, -8.6], b: [-0.1, 4.2, -8.6], sag: 0.6, step: 0.34, inset: 0.1 },
  { a: [0.1, 4.25, -11.8], b: [-0.1, 4.25, -11.8], sag: 0.55, step: 0.34, inset: 0.1 },
  { a: [0.3, 4.3, -4.2], b: [-0.3, 4.3, -13.6], sag: 0.75, step: 0.4, inset: 0.3 }
];

const TABLE_PENDANTS = [
  [-2.55, -7.95],
  [2.55, -7.95],
  [-3.85, -10.3],
  [3.85, -10.3],
  [0, -7.95]
];
const BAR_PENDANT_XS = [1.6, 3.3, 5.0];
const SHADE_PROFILE = shadeR => [
  [0.03, 0.2],
  [0.07, 0.17],
  [0.16, 0.08],
  [shadeR, 0.0],
  [shadeR - 0.01, -0.012],
  [0.14, 0.06],
  [0.06, 0.15],
  [0.025, 0.18]
];
const SPHERE_PENDANTS = [
  [-2.3, 3.75, -5.0, 0.22],
  [0.5, 3.95, -5.9, 0.19],
  [2.7, 3.65, -5.1, 0.24]
];

const FAN_BLADES = 4;
const FAN_BLADE_PITCH = 0.12;

const ART_INSET = 0.012;
const FRAME_OUTER = { margin: 0.08, thickness: 0.07, depth: 0.06, offset: 0.02 };
const FRAME_INNER = { margin: 0, thickness: 0.04, depth: 0.03, offset: 0.01 };
const GOLD = '#f2c14e';

const NEON_Z = 0.12;
const NEON_PINK = '#ff5fa8';
const NEON_YELLOW = '#ffe36b';
const TRUMPET = [
  [-0.5, 0.0],
  [-0.44, 0.035],
  [-0.3, 0.052],
  [0.05, 0.062],
  [0.27, 0.085],
  [0.4, 0.17],
  [0.5, 0.27],
  [0.5, -0.27],
  [0.4, -0.17],
  [0.27, -0.085],
  [0.05, -0.068],
  [-0.15, -0.08],
  [-0.34, -0.14],
  [-0.43, -0.06]
];
const VALVES = [-0.1, 0.0, 0.1];
const TUNING_SLIDE = [
  [-0.2, -0.08],
  [-0.22, -0.2],
  [-0.05, -0.2],
  [-0.03, -0.07]
];
const STARS = [
  [-6.4, 4.1, 0.22],
  [-5.5, 2.1, 0.17],
  [-1.1, 4.0, 0.25],
  [-0.35, 3.1, 0.15],
  [1.2, 4.15, 0.18],
  [3.3, 4.2, 0.22],
  [5.6, 4.1, 0.18],
  [6.9, 3.4, 0.14],
  [-2.1, 1.9, 0.14]
];

const SCONCE_INSET = 0.005;

export default class DecorBuilder {
  constructor(venue, root, add) {
    this.venue = venue;
    this.root = root;
    this.add = add;
    this.bk = venue._bk;
    this.mats = venue._mats;
    this.room = LAYOUT.room;
    this.height = this.room.h;
    this.stageY = LAYOUT.stageY;
    this.barZ = LAYOUT.crowd.barZ;
    this.pal = STYLE.pal;
    this.rnd = seeded(77);
  }

  static build(VENUE, root, add) {
    return new DecorBuilder(VENUE, root, add).build();
  }

  cyl(radiusTop, radiusBottom, height, segments, x, y, z) {
    return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments).translate(x, y, z);
  }

  buildPlant(x, y, z, s, count, pots, leaves) {
    const baseY = y + 0.42 * s;

    pots.push([latheY(POT_PROFILE, 20).scale(s, s, s).translate(x, y, z), '#d9683a']);
    pots.push([this.cyl(0.2 * s, 0.2 * s, 0.03, 16, x, y + 0.45 * s, z), '#3b2a1c']);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + this.rnd.range(-0.25, 0.25);
      const h = this.rnd.range(0.55, 1.25) * s;
      const lean = this.rnd.range(0.25, 0.55);
      const color = this.rnd.pick(LEAF_COLORS);
      const droop = this.rnd.range(0.15, 0.5);
      const tipX = x + Math.cos(angle) * lean * h;
      const tipY = baseY + h;
      const tipZ = z + Math.sin(angle) * lean * h;

      leaves.push([bar([x, baseY, z], [tipX, tipY, tipZ], 0.014 * s, 6), STEM_COLOR]);

      const leaf = new THREE.SphereGeometry(0.3 * s, 12, 8).scale(1.7, 0.1, 0.9).translate(0.51 * s, 0, 0).rotateZ(-droop).rotateY(-angle).translate(tipX, tipY, tipZ);
      leaves.push([leaf, color]);
    }
  }

  buildPlants() {
    const pots = [];
    const leaves = [];

    for (const [x, onStage, z, s, count] of PLANTS) {
      this.buildPlant(x, onStage ? this.stageY : 0, z, s, count, pots, leaves);
    }

    this.bk.toon.push(...pots);
    this.add(mergeVertexColors(leaves), toonVC({
      outline: 0.003,
      side: THREE.DoubleSide
    }), true, false, 'leaves');
  }

  buildStringLights() {
    const wires = [];
    const bulbs = [];
    const bulbPos = [];
    const { x0, x1 } = this.room;

    for (const { a, b, sag, step, inset } of STRING_LIGHTS) {
      const start = V3(x0 + inset, a[1], a[2]);
      const end = V3(x1 - inset, b[1], b[2]);
      const segments = 24;
      const points = [];

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const p = start.clone().lerp(end, t);
        p.y -= sag * 4 * t * (1 - t);
        points.push(p);
      }

      const curve = new THREE.CatmullRomCurve3(points);
      wires.push(new THREE.TubeGeometry(curve, 48, 0.008, 5, false));

      const count = Math.floor(curve.getLength() / step);
      for (let i = 1; i < count; i++) {
        const p = curve.getPointAt(i / count);
        bulbs.push(new THREE.SphereGeometry(0.03, 8, 6).translate(p.x, p.y - 0.05, p.z));
        bulbs.push(this.cyl(0.012, 0.014, 0.04, 6, p.x, p.y - 0.015, p.z));
        bulbPos.push(p.x, p.y - 0.05, p.z);
      }
    }

    for (const geometry of wires) this.bk.dark.push([geometry, CORD_COLOR]);
    for (const geometry of bulbs) this.bk.unlit.push([geometry, '#fff3cc']);
    this.bk.glowS.push({ pos: bulbPos, color: '#ffd890' });
  }

  buildPendantGroup(positions, name, shadeR, dropY) {
    const { height, pal } = this;
    const cord = height - dropY;
    const group = new THREE.Group();
    const parts = [];
    const glow = [];

    group.name = name;
    group.position.set(0, height, 0);
    this.root.add(group);

    for (const [x, z] of positions) {
      parts.push([this.cyl(0.006, 0.006, cord, 6, x, -cord / 2, z), CORD_COLOR]);
      parts.push([this.cyl(0.06, 0.08, 0.05, 12, x, -0.025, z), pal.brassDark]);
      parts.push([latheY(SHADE_PROFILE(shadeR), 28).translate(x, -cord - 0.2, z), pal.brass]);
      this.bk.lit.push([new THREE.SphereGeometry(0.055, 12, 8).translate(x, dropY - 0.06, z), '#fff4d6']);
      glow.push(x, dropY - 0.07, z);
    }

    group.add(new THREE.Mesh(mergeVertexColors(parts), this.mats.matBrassVC));
    this.bk.glowB.push({ pos: glow, color: '#ffd9a0' });
    return group;
  }

  buildSpherePendants() {
    const { height, pal } = this;
    const glow = [];

    for (const [x, y, z, r] of SPHERE_PENDANTS) {
      this.bk.dark.push([this.cyl(0.006, 0.006, height - y, 6, x, y + (height - y) / 2, z), CORD_COLOR]);
      this.bk.metal.push([this.cyl(0.05, 0.07, 0.05, 12, x, height - 0.025, z), pal.brassDark]);
      this.bk.metal.push([this.cyl(0.05, 0.06, 0.07, 12, x, y + 0.02, z), pal.brass]);
      this.bk.lit.push([new THREE.SphereGeometry(r, 24, 16).translate(x, y - r + 0.02, z), '#fff3d8']);
      glow.push(x, y - r + 0.02, z);
    }

    this.bk.glowB.push({ pos: glow, color: '#ffe0a8' });
  }

  buildPendants() {
    const barPendants = BAR_PENDANT_XS.map(x => [x, this.barZ - 0.06]);

    this.venue.anim.pendA = this.buildPendantGroup(TABLE_PENDANTS, 'pendantsTables', 0.26, 2.3);
    this.venue.anim.pendB = this.buildPendantGroup(barPendants, 'pendantsBar', 0.18, 2.55);
    this.buildSpherePendants();
  }

  buildFan() {
    const { pal, height } = this;
    const fan = new THREE.Group();

    fan.name = 'fan';
    fan.position.set(0, height - 0.5, -8.6);
    this.root.add(fan);

    const parts = [
      [this.cyl(0.05, 0.05, 0.5, 10, 0, 0.25, 0), pal.brassDark],
      [this.cyl(0.17, 0.2, 0.2, 20, 0, 0, 0), pal.brassDark],
      [new THREE.SphereGeometry(0.1, 12, 8).scale(1, 0.6, 1).translate(0, -0.1, 0), pal.brass]
    ];

    for (let i = 0; i < FAN_BLADES; i++) {
      const blade = RBox.create(1.1, 0.025, 0.2, 0.03, 2).rotateX(FAN_BLADE_PITCH).translate(0.72, -0.08, 0).rotateY((i * Math.PI * 2) / FAN_BLADES);
      parts.push([blade, pal.walnut]);
    }

    fan.add(new THREE.Mesh(mergeVertexColors(parts), this.mats.matBrassVC));
    this.venue.anim.fan = fan;
  }

  addFrameBars(matrix, w, h, spec, color, frames) {
    const { thickness: t, depth, offset } = spec;
    const horizontal = () => RBox.create(w + 2 * t, t, depth, 0.006, 1);
    const vertical = () => RBox.create(t, h, depth, 0.006, 1);

    frames.push([horizontal().translate(0, h / 2 + t / 2, offset), color, matrix]);
    frames.push([horizontal().translate(0, -h / 2 - t / 2, offset), color, matrix]);
    frames.push([vertical().translate(w / 2 + t / 2, 0, offset), color, matrix]);
    frames.push([vertical().translate(-w / 2 - t / 2, 0, offset), color, matrix]);
  }

  buildArt() {
    const { room, pal } = this;
    const left = room.x0 + ART_INSET;
    const right = room.x1 - ART_INSET;
    const back = room.zFront + ART_INSET;
    const half = Math.PI / 2;
    const atlas = ArtAtlasTexture.create();
    const artGeometries = [];
    const frames = [];

    const placements = [
      [0, 0.95, 1.15, [left, 2.35, -7.1], half],
      [1, 0.95, 1.15, [left, 2.35, -10.1], half],
      [2, 1.3, 0.95, [right, 2.4, -4.9], -half],
      [3, 0.9, 1.15, [right, 2.35, -8.9], -half],
      [0, 1.0, 1.2, [right, 2.4, -12.9], -half],
      [1, 1.1, 1.35, [-6.3, 2.45, back], 0],
      [3, 1.25, 1.0, [-0.95, 2.4, back], 0]
    ];

    for (const [index, w, h, pos, rotY] of placements) {
      const matrix = M4(pos, [0, rotY, 0]);
      const plane = new THREE.PlaneGeometry(w, h);
      const uv = plane.attributes.uv;

      for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / 4);
      plane.applyMatrix4(matrix);
      artGeometries.push(plane);

      this.addFrameBars(matrix, w + FRAME_OUTER.margin, h + FRAME_OUTER.margin, FRAME_OUTER, pal.walnutDark, frames);
      this.addFrameBars(matrix, w, h, FRAME_INNER, GOLD, frames);
    }

    const cleaned = artGeometries.map(geometry => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      for (const key of Object.keys(g.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
      }
      return g;
    });

    this.add(mergeGeometries(cleaned, false), toonMat('#ffffff', {
      map: atlas,
      outline: 0,
      soft: true
    }), false, false, 'art');
    this.bk.wood.push(...frames);
  }

  neonPath(points, cx, cy, scale, closed, list, color, radius = 0.022, tension = closed ? 0.5 : 0.3) {
    const z = this.room.zFront + NEON_Z;
    const vectors = points.map(p => V3(cx + p[0] * scale, cy + p[1] * scale, z));
    const curve = new THREE.CatmullRomCurve3(vectors, closed, 'catmullrom', tension);

    list.push([new THREE.TubeGeometry(curve, vectors.length * 6, radius, 6, closed), color]);

    const count = Math.max(2, Math.floor(curve.getLength() / 0.18));
    for (let i = 0; i < count; i++) {
      const p = curve.getPointAt(i / count);
      this.neonGlow.push(p.x, p.y, p.z + 0.02);
    }
  }

  starPoints(points = 5, innerRatio = 0.42) {
    const result = [];
    for (let i = 0; i < points * 2; i++) {
      const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? innerRatio : 1;
      result.push([Math.cos(angle) * r, Math.sin(angle) * r]);
    }
    return result;
  }

  buildNeon() {
    const pink = [];
    const yellow = [];
    const cx = -3.5;
    const cy = 3.15;
    const scale = 2.6;

    this.neonGlow = [];

    this.neonPath(TRUMPET, cx, cy, scale, true, pink, NEON_PINK);
    for (const vx of VALVES) {
      this.neonPath([[vx, 0.06], [vx, 0.2], [vx + 0.035, 0.22]], cx, cy, scale, false, pink, NEON_PINK, 0.02);
    }
    this.neonPath(TUNING_SLIDE, cx, cy, scale, false, pink, NEON_PINK, 0.018);

    const star = this.starPoints();
    for (const [x, y, s] of STARS) {
      this.neonPath(star, x, y, s, true, yellow, NEON_YELLOW, 0.016, 0);
    }

    const material = basicMat('#ffffff', { vc: true });
    this.add(mergeVertexColors(pink.concat(yellow)), material, false, false, 'neon');

    const glow = glowPoints(this.neonGlow, '#ff9ccc', 0.55, 0.5);
    glow.name = 'neonGlow';
    this.root.add(glow);
    this.venue.anim.neon = { mat: material, glow };
  }

  buildSconce(x, y, z, rotY, sconce, sconceGlow) {
    const { pal } = this;
    const matrix = M4([x, y, z], [0, rotY, 0]);

    sconce.push([RBox.create(0.12, 0.3, 0.03, 0.01, 1).translate(0, 0, 0.015), pal.brassDark, matrix]);
    sconce.push([bar([0, -0.08, 0.02], [0, 0.03, 0.16], 0.012, 8), pal.brass, matrix]);
    sconce.push([latheY([
      [0.03, 0],
      [0.11, 0.2],
      [0.105, 0.21],
      [0.04, 0.02]
    ], 16).translate(0, 0.02, 0.16), pal.cream, matrix]);
    sconceGlow.push(x, y + 0.1, z + 0.2 * Math.cos(rotY));
  }

  buildSconces() {
    const { zFront, zBack } = this.room;
    const front = zFront + SCONCE_INSET;
    const rear = zBack - SCONCE_INSET;
    const sconce = [];
    const sconceGlow = [];

    for (const x of [0.15, 6.6, -7.2]) this.buildSconce(x, 2.7, front, 0, sconce, sconceGlow);
    for (const x of [-5.9, 5.9]) this.buildSconce(x, 2.9, rear, Math.PI, sconce, sconceGlow);

    this.bk.metal.push(...sconce);
    this.bk.glowB.push({ pos: sconceGlow, color: '#ffd9a0' });
  }

  build() {
    this.buildPlants();
    this.buildStringLights();
    this.buildPendants();
    this.buildFan();
    this.buildArt();
    this.buildNeon();
    this.buildSconces();
    return this;
  }
}