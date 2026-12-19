import * as THREE from 'three';
import RBox from '../objects/RBox.js';
import { LAYOUT } from '../data/LAYOUT.js';
import { STYLE } from '../data/data.js';
import { seeded } from '../utils/Random.js';
import { M4, V3 } from '../utils/Vector.js';
import { bar } from './Objects.js';
import { mergeVertexColors, toonVC } from '../utils/Vertex.js';
import { glossMat } from '../objects/Material.js';

const TABLE_TOP = 0.7675;
const SEAT_Y = 0.47;
const CHAIR_RADIUS = 0.19;
const CHAIR_BACK_ARC = Math.PI * 0.7;
const GLASS_COLOR = '#f0f6ff';
const BOTTLE_COLORS = ['#2f9a5a', '#d84a33', '#f0b23a', '#7a46b8', '#3c8de0', '#e8d87a', '#a53a22', '#1f9c8a', '#ff7aa8', '#ffffff'];
const CAP_COLORS = ['#f2c14e', '#22222a', '#c9452f'];
const STOOL_COLORS = ['#c93a44', '#13a08a', '#2f5bd8'];
const DARK_METAL = '#22222a';
const DARK_TOP = '#2a2a33';

const TABLE_ROWS = [
  [-7.95, [-5.1, -2.55, 0, 2.55, 5.1]],
  [-10.3, [-3.85, -1.3, 1.3, 3.85]],
  [-12.0, [-5.3, 5.3]]
];

const FRONT_ROWS = [
  [-5.0, [-4.55, -3.25, -1.95, -0.65, 0.65, 1.95, 3.25, 4.55]],
  [-6.15, [-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9, -5.1]]
];

const SHELF_HEIGHTS = [1.55, 2.05, 2.55];
const SHELF_THICKNESS = 0.045;

export default class AudienceBuilder {
  constructor(venue, add) {
    this.venue = venue;
    this.add = add;
    this.crowd = LAYOUT.crowd;
    this.zFront = LAYOUT.room.zFront;
    this.pal = STYLE.pal;
    this.rnd = seeded(42);
    this.stageCenter = V3(0, 0, -2.6);
    this.furn = [];
    this.glass = [];
    this.candleGlow = [];
  }

  static build(VENUE, add) {
    return new AudienceBuilder(VENUE, add).build();
  }

  yawTo(x, z) {
    return Math.atan2(this.stageCenter.x - x, this.stageCenter.z - z);
  }

  cyl(radiusTop, radiusBottom, height, segments, x, y, z) {
    return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments).translate(x, y, z);
  }

  ring(radius, tube, x, y, z, segments = 20) {
    return new THREE.TorusGeometry(radius, tube, 8, segments).rotateX(Math.PI / 2).translate(x, y, z);
  }

  addFurniture(geometry, color, matrix) {
    this.furn.push(matrix ? [geometry, color, matrix] : [geometry, color]);
  }

  addGlass(geometry, color) {
    this.glass.push([geometry, color]);
  }

  buildTable(x, z) {
    this.addFurniture(this.cyl(0.4, 0.4, 0.035, 28, x, 0.75, z), '#f6efe3');
    this.addFurniture(this.ring(0.39, 0.016, x, 0.735, z, 36), this.pal.brassDark);
    this.addFurniture(this.cyl(0.035, 0.035, 0.71, 10, x, 0.375, z), DARK_METAL);
    this.addFurniture(this.cyl(0.2, 0.26, 0.04, 20, x, 0.02, z), DARK_METAL);
    this.addGlass(this.cyl(0.035, 0.03, 0.06, 12, x, TABLE_TOP + 0.03, z), '#ffd9a0');
    this.addGlass(this.cyl(0.012, 0.012, 0.02, 8, x, TABLE_TOP + 0.07, z), '#fff1c0');
    this.candleGlow.push(x, TABLE_TOP + 0.095, z);
  }

  buildChair(x, z, yaw) {
    const matrix = M4([x, 0, z], [0, yaw, 0]);
    const wood = this.pal.walnut;
    const woodDark = this.pal.walnutDark;
    const backAngle = Math.PI / 2 - CHAIR_BACK_ARC / 2;

    this.addFurniture(this.cyl(0.21, 0.19, 0.045, 20, 0, 0.45, 0), wood, matrix);

    for (const [dx, dz] of [[0.15, 0.15], [-0.15, 0.15], [0.15, -0.15], [-0.15, -0.15]]) {
      this.addFurniture(this.cyl(0.016, 0.02, 0.45, 8, dx * 1.05, 0.225, dz * 1.05), woodDark, matrix);
    }

    const backArc = (tube, y, color) => {
      const geometry = new THREE.TorusGeometry(CHAIR_RADIUS, tube, 8, 20, CHAIR_BACK_ARC)
        .rotateZ(backAngle)
        .rotateX(-Math.PI / 2)
        .translate(0, y, 0);
      this.addFurniture(geometry, color, matrix);
    };

    backArc(0.018, 0.77, woodDark);
    backArc(0.014, 0.64, wood);

    for (const side of [-1, 1]) {
      const angle = Math.PI / 2 + (side * CHAIR_BACK_ARC) / 2;
      const px = CHAIR_RADIUS * Math.cos(angle);
      const pz = -CHAIR_RADIUS * Math.sin(angle);
      this.addFurniture(this.cyl(0.016, 0.016, 0.31, 8, px, SEAT_Y + 0.155, pz), woodDark, matrix);
    }
  }

  buildStemmedBase(x, z) {
    this.addGlass(this.cyl(0.03, 0.03, 0.006, 12, x, TABLE_TOP + 0.003, z), GLASS_COLOR);
    this.addGlass(this.cyl(0.005, 0.005, 0.055, 6, x, TABLE_TOP + 0.0335, z), GLASS_COLOR);
  }

  buildDrink(x, z, kind) {
    const t = TABLE_TOP;
    if (kind === 0) {
      this.buildStemmedBase(x, z);
      this.addGlass(new THREE.ConeGeometry(0.055, 0.07, 16).rotateX(Math.PI).translate(x, t + 0.096, z), GLASS_COLOR);
      this.addGlass(new THREE.ConeGeometry(0.045, 0.045, 16).rotateX(Math.PI).translate(x, t + 0.108, z), this.rnd.pick(['#ff7aa8', '#7fe0c4', '#ffe36b']));
    } else if (kind === 1) {
      this.addGlass(this.cyl(0.036, 0.03, 0.09, 14, x, t + 0.045, z), GLASS_COLOR);
      this.addGlass(this.cyl(0.033, 0.028, 0.055, 14, x, t + 0.0325, z), this.rnd.pick(['#e9a23b', '#c9452f', '#b8702a']));
    } else if (kind === 2) {
      this.buildStemmedBase(x, z);
      this.addGlass(new THREE.SphereGeometry(0.04, 14, 10).scale(1, 1.15, 1).translate(x, t + 0.097, z), GLASS_COLOR);
      this.addGlass(new THREE.SphereGeometry(0.036, 14, 10).scale(1, 0.7, 1).translate(x, t + 0.083, z), '#9b1c3a');
    } else {
      this.addGlass(this.cyl(0.04, 0.034, 0.15, 14, x, t + 0.075, z), GLASS_COLOR);
      this.addGlass(this.cyl(0.037, 0.031, 0.11, 14, x, t + 0.06, z), '#f3b53a');
      this.addGlass(this.cyl(0.038, 0.038, 0.025, 14, x, t + 0.1275, z), '#fff8ea');
    }
  }

  buildTables() {
    for (const [z, xs] of TABLE_ROWS) {
      for (const x of xs) {
        this.buildTable(x, z);
        for (const a of [-0.62, 0.62]) {
          const chairX = x + Math.sin(a) * 0.62;
          const chairZ = z - Math.cos(a) * 0.62;
          const yaw = this.yawTo(chairX, chairZ) + a * 0.25;
          this.buildChair(chairX, chairZ, yaw);
          this.venue.seats.push({
            pos: V3(chairX, 0, chairZ),
            yaw,
            seatY: SEAT_Y,
            table: V3(x, 0.77, z)
          });
        }
        this.buildDrink(x - 0.17, z + 0.08, this.rnd.int(0, 3));
        this.buildDrink(x + 0.19, z - 0.05, this.rnd.int(0, 3));
      }
    }
  }

  buildFrontSeats() {
    for (const [baseZ, xs] of FRONT_ROWS) {
      for (const baseX of xs) {
        const x = baseX + this.rnd.range(-0.08, 0.08);
        const z = baseZ + this.rnd.range(-0.12, 0.12);
        const yaw = this.yawTo(baseX, baseZ);
        this.buildChair(x, z, yaw);
        this.venue.standSpots.push({
          pos: V3(x, 0, z),
          yaw,
          seatY: SEAT_Y
        });
      }
    }
  }

  buildBarCounter() {
    const { pal, zFront } = this;
    const bx0 = 0.5;
    const bx1 = 6.1;
    const width = bx1 - bx0;
    const centerX = (bx0 + bx1) / 2;
    const depth = 0.66;
    const centerZ = this.crowd.barZ - 0.1;
    const frontZ = centerZ + depth / 2;

    this.bar = { bx0, bx1, width, centerX, depth, centerZ, frontZ };

    this.addFurniture(RBox.create(width, 1.05, depth, 0.03, 3).translate(centerX, 0.525, centerZ), pal.walnut);

    for (let x = bx0 + 0.25; x < bx1 - 0.1; x += 0.46) {
      this.addFurniture(RBox.create(0.3, 0.8, 0.03, 0.01, 1).translate(x, 0.55, frontZ + 0.01), pal.walnutDark);
    }

    this.addFurniture(RBox.create(width + 0.2, 0.07, depth + 0.26, 0.02, 2).translate(centerX, 1.085, centerZ + 0.04), DARK_TOP);

    const brass = [
      new THREE.CylinderGeometry(0.025, 0.025, width - 0.2, 12).rotateZ(Math.PI / 2).translate(centerX, 0.22, frontZ + 0.2),
      new THREE.CylinderGeometry(0.016, 0.016, width + 0.2, 10).rotateZ(Math.PI / 2).translate(centerX, 1.125, frontZ + 0.17)
    ];

    for (let x = bx0 + 0.5; x < bx1; x += 1.6) {
      brass.push(bar([x, 0.22, frontZ + 0.2], [x, 0.0, frontZ + 0.05], 0.014, 8));
    }

    for (const geometry of brass) this.venue._bk.metal.push([geometry, pal.brass]);
  }

  buildBackBar() {
    const { pal, zFront } = this;
    const { bx0, bx1, width, centerX } = this.bar;
    const wallZ = zFront + 0.26;
    this.wallZ = wallZ;

    this.addFurniture(RBox.create(width + 0.3, 1.0, 0.5, 0.02, 2).translate(centerX, 0.5, wallZ), pal.walnut);
    this.addFurniture(RBox.create(width + 0.5, 0.08, 0.6, 0.015, 1).translate(centerX, 1.04, wallZ), DARK_TOP);

    for (const sx of [bx0 - 0.1, bx1 + 0.1]) {
      this.addFurniture(RBox.create(0.22, 2.3, 0.4, 0.02, 2).translate(sx, 2.15, wallZ), pal.walnut);
    }

    for (const y of SHELF_HEIGHTS) {
      this.addFurniture(RBox.create(width, SHELF_THICKNESS, 0.34, 0.01, 1).translate(centerX, y, wallZ), pal.walnutDark);
    }

    this.addFurniture(RBox.create(width + 0.6, 0.32, 0.5, 0.03, 2).translate(centerX, 3.42, wallZ), pal.walnut);
    this.addFurniture(RBox.create(width + 0.7, 0.06, 0.56, 0.01, 1).translate(centerX, 3.6, wallZ), pal.brassDark);

    this.venue._bk.unlit.push([
      new THREE.PlaneGeometry(width - 0.05, 2.2).translate(centerX, 2.2, zFront + 0.08),
      '#fff0c8'
    ]);
  }

  buildBottles() {
    const { bx0, bx1 } = this.bar;
    const z = this.wallZ + 0.02;
    const bottles = [];

    for (const shelfY of SHELF_HEIGHTS) {
      const baseY = shelfY + SHELF_THICKNESS / 2;
      for (let x = bx0 + 0.12; x < bx1 - 0.08; x += this.rnd.range(0.14, 0.2)) {
        const h = this.rnd.range(0.22, 0.34);
        const r = this.rnd.range(0.035, 0.05);
        const color = this.rnd.pick(BOTTLE_COLORS);
        const kind = this.rnd.int(0, 2);
        let topY;

        if (kind === 0) {
          bottles.push([this.cyl(r, r, h, 12, x, baseY + h / 2, z), color]);
          bottles.push([this.cyl(r * 0.35, r * 0.6, 0.09, 10, x, baseY + h + 0.045, z), color]);
          topY = baseY + h + 0.09;
        } else if (kind === 1) {
          const neckHeight = h * 0.6;
          const neckBottom = baseY + r * 2.2;
          bottles.push([new THREE.SphereGeometry(r * 1.15, 12, 10).scale(1, 1.2, 1).translate(x, baseY + r * 1.38, z), color]);
          bottles.push([this.cyl(r * 0.3, r * 0.4, neckHeight, 10, x, neckBottom + neckHeight / 2, z), color]);
          topY = neckBottom + neckHeight;
        } else {
          bottles.push([RBox.create(r * 1.8, h, r * 1.2, r * 0.3, 2).translate(x, baseY + h / 2, z), color]);
          bottles.push([this.cyl(r * 0.35, r * 0.5, 0.07, 10, x, baseY + h + 0.035, z), color]);
          topY = baseY + h + 0.07;
        }

        bottles.push([this.cyl(r * 0.42, r * 0.42, 0.025, 10, x, topY + 0.0125, z), this.rnd.pick(CAP_COLORS)]);
      }
    }

    this.add(mergeVertexColors(bottles), toonVC({
      outline: 0.0025,
      emissive: '#5a4a3a',
      emissiveIntensity: 0.55
    }), false, false, 'bottles');
  }

  buildStools() {
    const chrome = [];
    const z = this.bar.frontZ + 0.6;

    for (const x of [1.35, 2.45, 3.55, 4.65]) {
      const yaw = this.yawTo(x, z) * 0.6;
      chrome.push(
        this.cyl(0.022, 0.022, 0.66, 10, x, 0.36, z),
        this.cyl(0.2, 0.24, 0.025, 20, x, 0.012, z),
        this.ring(0.17, 0.012, x, 0.26, z)
      );
      this.addFurniture(this.cyl(0.19, 0.17, 0.09, 22, x, 0.74, z), this.rnd.pick(STOOL_COLORS));
      this.venue.barSpots.push({
        pos: V3(x, 0, z),
        yaw,
        stoolY: 0.785
      });
    }

    for (const geometry of chrome) this.venue._bk.metal.push([geometry, '#dfe5ec']);

    this.venue.bartender = {
      pos: V3(3.1, 0, this.zFront + 0.75),
      yaw: 0
    };
  }

  buildBanquette() {
    const { zFront } = this;
    const velvet = '#b3202c';

    this.addFurniture(RBox.create(6.0, 0.45, 0.6, 0.06, 3).translate(-4.0, 0.225, zFront + 0.45), velvet);
    this.addFurniture(RBox.create(6.0, 0.9, 0.18, 0.06, 3).translate(-4.0, 0.75, zFront + 0.2), velvet);

    for (let x = -6.6; x < -1.5; x += 0.75) {
      this.addFurniture(new THREE.SphereGeometry(0.06, 8, 6).translate(x, 0.85, zFront + 0.3), '#8e1a2a');
    }

    this.buildTable(-5.2, zFront + 1.25);
    this.buildTable(-2.8, zFront + 1.25);
    this.buildDrink(-5.0, zFront + 1.2, 3);
    this.buildDrink(-3.0, zFront + 1.3, 0);
  }

  flush() {
    this.venue._bk.wood.push(...this.furn);
    this.add(mergeVertexColors(this.glass), glossMat('#ffffff', 0.12, {
      vc: true,
      outline: 0.0022,
      env: 1.0
    }), false, false, 'glasses');
    this.venue._bk.glowS.push({
      pos: this.candleGlow,
      color: '#ffc070'
    });
  }

  build() {
    this.buildTables();
    this.buildFrontSeats();
    this.buildBarCounter();
    this.buildBackBar();
    this.buildBottles();
    this.buildStools();
    this.buildBanquette();
    this.flush();
    return this;
  }
}