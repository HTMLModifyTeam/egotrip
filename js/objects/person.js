import * as THREE from 'three';
import { Rig } from './rig.js';
import { latheY } from '../utils/GeomUtils.js';
import { HAND_POSE, BONE, NOW, PEOPLE } from '../data/data.js';
import { FACES, FACE_DEF, PEOPLE_MAT } from '../data/faces.js';
import { clamp, damp, dampAngle, smooth01, smoothstep, lerp } from '../utils/Math.js';
import { seeded, rand } from '../utils/Random.js';
import { M4, V3 } from '../utils/Vector.js';
import { shadeHex, mixHex } from '../utils/ColorUtils.js';

export const PERSON_SIDES = Object.freeze(['L', 'R']);
const sideSign = s => (s === 'L' ? 1 : -1);
const personArm = () => ({
  mode: 'rest',
  target: new THREE.Vector3(),
  pole: new THREE.Vector3(),
  q: null,
  hand: 'relax',
  blend: 0,
  cur: new THREE.Vector3(),
  has: false,
  init: false
});

const G = {
  sph: (seg = 20, r = 12) => new THREE.SphereGeometry(1, seg, r),
  capSeg: 6,
  cap: (len, rad, seg = 12) => new THREE.CapsuleGeometry(rad, Math.max(0.001, len - 2 * rad), G.capSeg, seg),
  cyl: (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open),
  tor: (R, r, seg = 24, rs = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rs, seg, arc),
};

const _pv1 = new THREE.Vector3(), _pv2 = new THREE.Vector3(), _pv3 = new THREE.Vector3(), _pv4 = new THREE.Vector3(), _pv5 = new THREE.Vector3();
const _pq1 = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _pq3 = new THREE.Quaternion();
const _rm = new THREE.Matrix4();

const rotationOf = (matrix, out) => out.setFromRotationMatrix(_rm.extractRotation(matrix));

const headSurfaceZ = (x, y, R) => 0.98 * R * Math.sqrt(Math.max(0, 1 - (x / R) ** 2 - (y / (1.04 * R)) ** 2));

const LID_RADII = Object.freeze(new THREE.Vector3(1.08, 1.2, 0.66));
const LID_RADII_INV = Object.freeze(new THREE.Vector3(1 / LID_RADII.x, 1 / LID_RADII.y, 1 / LID_RADII.z));

const _lidM = new THREE.Matrix4(), _lidE = new THREE.Euler();

function poseLid(bone, angle, roll, scale) {
  bone.matrix.makeScale(LID_RADII.x * scale, LID_RADII.y * scale, LID_RADII.z * scale)
    .multiply(_lidM.makeRotationFromEuler(_lidE.set(angle, 0, roll)))
    .multiply(_lidM.makeScale(LID_RADII_INV.x, LID_RADII_INV.y, LID_RADII_INV.z))
    .setPosition(bone.position);
  bone.matrixWorldNeedsUpdate = true;
}

const HAIRLINE_ANGLE = 0.96;

const BROW_ANCHOR = Object.freeze({ x: 0.36, y: 0.36 });

const BROW_SHAPE = Object.freeze([
  [0.17, 0.372],
  [0.28, 0.402],
  [0.43, 0.41],
  [0.56, 0.366]
]);

function browGeometry(center, sx, R, radius, segments, sides) {
  const curve = new THREE.CatmullRomCurve3(BROW_SHAPE.map(([x, y]) => new THREE.Vector3(
    center.x + sx * x * R,
    center.y + y * R,
    center.z + headSurfaceZ(x * R, y * R, R) + radius * 0.9
  )));
  const taper = u => lerp(1.15, 0.55, u);
  const tube = new THREE.TubeGeometry(curve, segments, radius, sides, false);
  const p = tube.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, mid = curve.getPointAt(u);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(p, k).sub(mid).multiplyScalar(taper(u)).add(mid);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  const caps = [0, 1].map(u => {
    const r = radius * taper(u), end = curve.getPointAt(u);
    return new THREE.SphereGeometry(r, sides, 4).translate(end.x, end.y, end.z);
  });
  return [tube, ...caps];
}

function capBetween(a, b, rad, seg = 12) {
  const d = _pv1.copy(b).sub(a), len = d.length();
  const g = G.cap(len, rad, seg);
  const q = new THREE.Quaternion();
  if (len > 1e-6) q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return { g, m: new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)) };
}

function limbGeometry(a, b, ra, rb, segments, capSegments) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const points = [];
  for (const [radius, y, from] of [[ra, 0, -Math.PI / 2], [rb, len, 0]]) {
    for (let i = 0; i <= capSegments; i++) {
      const angle = from + (i / capSegments) * (Math.PI / 2);
      points.push(new THREE.Vector2(Math.max(1e-4, Math.cos(angle) * radius), y + Math.sin(angle) * radius));
    }
  }
  const g = new THREE.LatheGeometry(points, segments);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return g.translate(a.x, a.y, a.z);
}

function bendZ(g, k) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, p.getZ(i) - k * x * x);
  }
  g.computeVertexNormals();
  return g;
}

const LOD = Object.freeze([
  { seg: 18, sphereSeg: 24, capSeg: 6, headRows: 18 },
  { seg: 10, sphereSeg: 14, capSeg: 4, headRows: 13 },
  { seg: 8, sphereSeg: 12, capSeg: 3, headRows: 11 }
]);

const LIMB_BONES = ['lid', 'upper', 'fore', 'hand', 'fing', 'index', 'thumb', 'thigh', 'shin', 'foot', 'brow', 'eye', 'corner'];

const limbIndices = side => Object.fromEntries(LIMB_BONES.map(name => [name, BONE[name + side]]));

const PERSON_SYNC = THREE.Object3D.prototype.updateMatrixWorld;

const _ik = {
  S: new THREE.Vector3(),
  dv: new THREE.Vector3(),
  pp: new THREE.Vector3(),
  E: new THREE.Vector3(),
  Tc: new THREE.Vector3(),
  ax: new THREE.Vector3(),
  t: new THREE.Vector3(),
  X: new THREE.Vector3(),
  Y: new THREE.Vector3(),
  Z: new THREE.Vector3(),
  m: new THREE.Matrix4(),
  qw: new THREE.Quaternion(),
  qp: new THREE.Quaternion()
};

export class Person {
  constructor(look = {}, o = {}) {
    this.look = look;
    this.seated = !!o.seated;
    this.lod = o.lod || 0;
    const h = look.h || 1, w = look.w || 1, H = look.headScale || 1.72;
    this.h = h;
    this.w = w;
    this.H = H;
    this.root = new THREE.Group();
    this.root.name = look.name || 'person';
    this.makeBones();
    this.buildMesh();

    this.c = {
      look: new THREE.Vector3(0, 1.5, 5),
      lookW: 1,
      eyeOnly: false,
      twist: 0,
      lean: 0,
      side: 0,
      bounce: 0,
      groove: 0.3,
      nod: 0.25,
      sway: 0.2,
      phase: rand(0, 2),
      stand: this.seated ? 0 : 1,
      jump: 0,
      headTilt: 0,
      headShake: 0,
      headBang: 0,
      hipSway: 0,
      step: 0,
      disbelief: 0,
      kneel: 0,
      slump: 0,
      puff: 0,
    };
    this.disb = 0;
    this.s = {
      twist: 0,
      lean: 0,
      side: 0,
      stand: this.c.stand,
      yaw: 0,
      pitch: 0,
      roll: 0,
      jumpY: 0,
      nod: 0,
      bounceY: 0,
      kneel: 0,
      slump: 0,
      puff: 0
    };
    this.face = Object.assign({}, FACE_DEF, FACES.calm);
    this.faceT = Object.assign({}, FACE_DEF, FACES.calm);
    this.base = 'calm';
    this.curFace = 'calm';
    this.exUntil = 0;
    this.blink = 0;
    this.blinkT = rand(1, 4);
    this.arms = { L: personArm(), R: personArm() };
    this.handCur = {
      L: HAND_POSE.relax.slice(),
      R: HAND_POSE.relax.slice()
    };
    this.seatY = o.seatY ?? 0.46;
    this.feetFwd = o.feetFwd ?? 0.42;
    this.limbs = { L: limbIndices('L'), R: limbIndices('R') };
    PEOPLE.all.push(this);
  }

  dispose() {
    const index = PEOPLE.all.indexOf(this);
    if (index !== -1) PEOPLE.all.splice(index, 1);
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
  makeBones() {
    const h = this.h, w = this.w, H = this.H;
    const R = 0.118 * H;
    this.R = R;
    const P = this.P = {
      hips: [0, 0.86 * h, 0],
      spine: [0, 0.13 * h, 0],
      chest: [0, 0.19 * h, 0],
      neck: [0, 0.19 * h, 0.0],
      head: [0, 0.06 * h, 0.01],
      clav: [0.045 * w, 0.13 * h, 0],
      upper: [0.15 * w, -0.02 * h, 0],
      upperLen: 0.27 * h,
      foreLen: 0.245 * h,
      handLen: 0.09 * h,
      thigh: [0.095 * w, -0.04 * h, 0],
      thighLen: 0.37 * h,
      shinLen: 0.37 * h,
      ankle: 0.08 * h,
    };
    const B = this.bones = [];
    const mk = (name, parent, pos) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(...pos);
      if (parent != null) B[parent].add(b);
      B.push(b);
      return b;
    };
    mk('root', null, [0, 0, 0]);
    mk('hips', 0, P.hips);
    mk('spine', 1, P.spine);
    mk('chest', 2, P.chest);
    mk('neck', 3, P.neck);
    mk('head', 4, P.head);
    const hc = this.headC = new THREE.Vector3(0, R * 0.78, 0.012);
    mk('jaw', 5, [0, hc.y - R * 0.35, hc.z + R * 0.2]);
    mk('browL', 5, [R * BROW_ANCHOR.x, hc.y + R * BROW_ANCHOR.y, hc.z + R * 0.88]);
    mk('browR', 5, [-R * BROW_ANCHOR.x, hc.y + R * BROW_ANCHOR.y, hc.z + R * 0.88]);
    const ey = hc.y + R * 0.06,
      ez = hc.z + R * 0.855;
    this.eyeP = {
      y: ey,
      z: ez,
      x: R * 0.36,
      r: R * 0.25
    };
    for (const lid of [mk('lidL', 5, [R * 0.36, ey, ez]), mk('lidR', 5, [-R * 0.36, ey, ez])]) {
      lid.updateMatrix();
      lid.matrixAutoUpdate = false;
    }
    mk('eyeL', 5, [R * 0.36, ey, ez]);
    mk('eyeR', 5, [-R * 0.36, ey, ez]);
    const my = hc.y - R * 0.43,
      mz = hc.z + R * 0.95;
    this.mouthP = {
      y: my,
      z: mz,
      w: R * 0.3
    };
    mk('mouth', 5, [0, my, mz]);
    mk('cornerL', 5, [R * 0.3, my, mz - R * 0.04]);
    mk('cornerR', 5, [-R * 0.3, my, mz - R * 0.04]);
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s);
      mk('clav' + s, 3, [P.clav[0] * sx, P.clav[1], P.clav[2]]);
      mk('upper' + s, B.length - 1, [P.upper[0] * sx, P.upper[1], 0]);
      mk('fore' + s, B.length - 1, [0, -P.upperLen, 0]);
      mk('hand' + s, B.length - 1, [0, -P.foreLen, 0]);
      const hb = B.length - 1;
      mk('fing' + s, hb, [sx * 0.0, -P.handLen * 0.62, 0.008 * h]);
      mk('index' + s, hb, [sx * 0.0, -P.handLen * 0.62, 0.036 * h]);
      mk('thumb' + s, hb, [-sx * 0.012, -P.handLen * 0.22, 0.032 * h]);
    }
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s);
      mk('thigh' + s, 1, [P.thigh[0] * sx, P.thigh[1], 0]);
      mk('shin' + s, B.length - 1, [0, -P.thighLen, 0]);
      mk('foot' + s, B.length - 1, [0, -P.shinLen, 0]);
    }
    this.teethBone = mk('teeth', BONE.head, [0, my, mz]);
    mk('mouthIn', BONE.mouth, [0, 0, 0]);
    mk('cornerInL', BONE.cornerL, [0, 0, 0]);
    mk('cornerInR', BONE.cornerR, [0, 0, 0]);
    mk('ballL', BONE.head, [R * 0.36, ey, ez]);
    mk('ballR', BONE.head, [-R * 0.36, ey, ez]);
    mk('tongue', BONE.head, [0, my, mz]);
    this.lowerLids = {};
    for (const s of PERSON_SIDES) {
      const lid = mk('lowerLid' + s, BONE.head, [sideSign(s) * R * 0.36, ey, ez]);
      lid.updateMatrix();
      lid.matrixAutoUpdate = false;
      this.lowerLids[s] = B.length - 1;
    }
    this.root.add(B[0]);
    B[0].updateMatrixWorld(true);
    this.restW = B.map(b => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
  }
  bp(i) {
    return this.restW[i].clone();
  }
  buildMesh() {
    try {
      this.buildMeshImpl();
    } finally {
      G.capSeg = 6;
    }
  }

  buildMeshImpl() {
    const L = this.look, h = this.h, w = this.w, R = this.R, rig = new Rig();
    const detail = LOD[this.lod] ?? LOD[LOD.length - 1],
      { seg, sphereSeg: sseg } = detail;
    G.capSeg = detail.capSeg;
    const capsule = (a, b, rad, color, bone, segments = seg, group) => {
      const c = capBetween(a, b, rad, segments);
      rig.add(c.g, color, bone, c.m, group);
    };
    const limb = (a, b, ra, rb, color, bone) => rig.add(limbGeometry(a, b, ra, rb, seg, detail.capSeg), color, bone);
    const skin = L.skin || '#f6c9a2',
      top = L.top || '#2f5bd8',
      pants = L.pants || '#22244a',
      shoes = L.shoes || '#2a1e1a';
    const hair = L.hairColor || '#2a2018', style = L.topStyle || 'tee';
    const sleeve = L.jacket || top;

    const Bn = BONE;
    const hipY = this.restW[Bn.hips].y,
      spY = this.restW[Bn.spine].y,
      chY = this.restW[Bn.chest].y,
      nkY = this.restW[Bn.neck].y;
    const torsoW = p => {
      const y = p.y;
      if (y < spY) {
        const t = smoothstep(hipY - 0.02, spY, y);
        return [[Bn.hips, 1 - t], [Bn.spine, t]];
      }
      if (y < chY) {
        const t = smoothstep(spY, chY + 0.02, y);
        return [[Bn.spine, 1 - t], [Bn.chest, t]];
      }
      const t = smoothstep(nkY - 0.03, nkY + 0.03, y);
      return [[Bn.chest, 1 - t], [Bn.neck, t]];
    };
    const belly = L.belly || 0,
      fem = !!L.fem;
    const prof = [
      [0.001, hipY - 0.1 * h],
      [0.13 * w, hipY - 0.09 * h],
      [(fem ? 0.172 : 0.16) * w, hipY - 0.03 * h],
      [(fem ? 0.15 : 0.155) * w + belly * 0.035, spY - 0.02 * h],
      [(fem ? 0.142 : 0.152) * w + belly * 0.07, spY + 0.05 * h],
      [(fem ? 0.165 : 0.172) * w + belly * 0.035, chY + 0.0 * h],
      [0.19 * w, chY + 0.08 * h],
      [0.185 * w, nkY - 0.06 * h],
      [0.12 * w, nkY - 0.015 * h],
      [0.06 * w, nkY + 0.005 * h],
      [0.001, nkY + 0.01 * h],
    ];
    const torso = latheY(prof, sseg);
    torso.scale(1, 1, 0.72);
    const isDress = style === 'dress';
    const stripe = L.stripe;
    const jacketed = style === 'jacket' || style === 'blazer';
    rig.add(torso, jacketed ? L.jacket || top : top, torsoW);
    const profR = y => {
      for (let i = 1; i < prof.length; i++)
        if (y <= prof[i][1]) return lerp(prof[i - 1][0], prof[i][0], (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]));
      return 0.001;
    };
    const band = (y0, y1, color, off = 0.006, arc = null) => {
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const y = lerp(y0, y1, k / 6);
        pts.push([profR(y) + off, y]);
      }
      const g = arc ? latheY(pts, sseg, arc[0], arc[1]) : latheY(pts, sseg);
      g.scale(1, 1, 0.72);
      rig.add(g, color, torsoW, null, 2);
    };
    if (stripe && !jacketed)
      for (let y = hipY + 0.02 * h; y < nkY - 0.1 * h; y += 0.075 * h) band(y, y + 0.032 * h, stripe);
    if (jacketed) {
      const vTop = nkY - 0.02 * h, vBot = chY - 0.06 * h;
      const vs = new THREE.BufferGeometry();
      const vz = (y, x) => Math.sqrt(Math.max(0, 1 - Math.pow(x / (profR(y) + 0.008), 2))) * (profR(y) + 0.008) * 0.72 + 0.001;
      const pos = [], idx = [];
      const N = 6;
      for (let k = 0; k <= N; k++) {
        const y = lerp(vBot, vTop, k / N), hw2 = lerp(0.004, 0.07 * w, k / N);
        for (const xx of [-hw2, 0, hw2]) pos.push(xx, y, vz(y, xx));
      }
      for (let k = 0; k < N; k++) {
        const a = k * 3;
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4);
      }
      vs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      vs.setIndex(idx);
      vs.computeVertexNormals();
      rig.add(vs, L.shirt || '#fff4de', torsoW, null, 2);
      for (const sx of [1, -1]) {
        const lp = [], li = [];
        for (let k = 0; k <= N; k++) {
          const u = k / N, y = lerp(vBot, vTop, u), inner = lerp(0.004, 0.07 * w, u);
          const outer = inner + w * (0.006 + 0.036 * Math.sin(u * Math.PI * 0.75));
          for (const x of [inner, outer]) lp.push(sx * x, y, vz(y, x) + 0.004);
        }
        for (let k = 0; k < N; k++) {
          const a = k * 2, quad = [[a, a + 1, a + 3], [a, a + 3, a + 2]];
          for (const [i, j, m] of quad) li.push(i, sx > 0 ? j : m, sx > 0 ? m : j);
        }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
        lg.setIndex(li);
        lg.computeVertexNormals();
        rig.add(lg, L.lapel || shadeHex(L.jacket || top, 0.85), torsoW, null, 2);
      }
      if (L.tie) {
        const tg = new THREE.BufferGeometry(),
          tp = [],
          ti = [];
        const knotY = vTop - 0.025 * h, tipY = vBot - 0.1 * h;
        const outline = [[tipY, 0], [tipY + 0.04, 0.03], [knotY - 0.02, 0.012], [knotY, 0.016], [vTop - 0.005, 0.006]];
        const rows = outline.slice(1).flatMap(([y1, x1], i) => {
          const [y0, x0] = outline[i];
          return [0, 0.25, 0.5, 0.75].map(t => [lerp(y0, y1, t), lerp(x0, x1, t)]);
        }).concat([outline[outline.length - 1]]);
        for (const [y, half] of rows)
          for (const x of [-half * w, 0, half * w]) tp.push(x, y, vz(y, x) + 0.007);
        for (let k = 0; k < rows.length - 1; k++) {
          const i = k * 3;
          ti.push(i, i + 1, i + 4, i, i + 4, i + 3, i + 1, i + 2, i + 5, i + 1, i + 5, i + 4);
        }
        tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
        tg.setIndex(ti);
        tg.computeVertexNormals();
        rig.add(tg, L.tie, torsoW, null, 2);
      }
    }
    if (!isDress) {
      rig.add(latheY([[0.001, hipY - 0.13 * h], [0.15 * w, hipY - 0.115 * h], [0.168 * w, hipY - 0.05 * h], [0.162 * w, hipY + 0.012 * h], [0.001, hipY + 0.014 * h]], sseg).scale(1, 1, 0.78), pants, Bn.hips);
      rig.add(G.tor(1, 0.06, sseg, 6).rotateX(Math.PI / 2), L.belt || '#2a1e1a', Bn.hips, M4([0, hipY + 0.005 * h, 0], 0, [0.163 * w, 0.18, 0.163 * w * 0.78]));
    } else {
      const waistY = hipY + 0.03 * h, hemY = hipY - 0.42 * h, rings = 12;
      const ring = i => {
        const u = i / rings;
        return [lerp(0.17, 0.235, u) * w + Math.sin(u * Math.PI) * 0.014 * w + belly * 0.035 * (1 - u), lerp(waistY, hemY, u)];
      };
      const outline = Array.from({ length: rings + 1 }, (_, i) => ring(i));
      const lining = outline.map(([r, y]) => [r - 0.006 * w, y]);
      const skirt = latheY([...lining, ...outline.reverse(), [0.001, waistY + 0.004 * h]], sseg);
      const skirtPos = skirt.attributes.position;
      for (let i = 0; i < skirtPos.count; i++) skirtPos.setZ(i, skirtPos.getZ(i) * lerp(0.73, 0.85, smoothstep(0, 0.14 * h, waistY - skirtPos.getY(i))));
      skirt.computeVertexNormals();
      const skirtW = p => {
        const follow = smoothstep(0.02 * h, 0.2 * h, hipY - p.y);
        const left = smoothstep(-0.09 * w, 0.09 * w, p.x);
        return [[Bn.hips, 1 - follow], [Bn.thighL, follow * left], [Bn.thighR, follow * (1 - left)]];
      };
      rig.add(skirt, L.dress || top, skirtW);
    }
    {
      const c = capBetween(V3(0, nkY - 0.04 * h, 0), V3(0, nkY + 0.1 * h, 0.01), 0.048 * w, seg);
      rig.add(c.g, skin, p => p.y < nkY + 0.03 ? [[Bn.neck, 1]] : [[Bn.neck, 0.6], [Bn.head, 0.4]], c.m);
    }
    if (style === 'shirt' || style === 'jacket' || style === 'blazer' || style === 'polo') rig.add(G.tor(1, 0.25, sseg, 6).rotateX(Math.PI / 2), L.shirt || (style === 'polo' ? top : '#fff4de'), Bn.chest, M4([0, nkY - 0.015 * h, 0.005], [0.12, 0, 0], [0.065 * w, 0.06 * w, 0.05]));
    if (style === 'hoodie') rig.add(G.tor(1, 0.35, sseg, 8).rotateX(Math.PI / 2), shadeHex(top, 0.9), Bn.chest, M4([0, nkY - 0.02 * h, -0.02], [0.3, 0, 0], [0.09 * w, 0.08 * w, 0.06]));
    const longSleeve = style === 'jacket' || style === 'blazer' || style === 'sweater' || style === 'hoodie' || style === 'shirt';
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s),
        iu = Bn['upper' + s],
        iff = Bn['fore' + s],
        ih = Bn['hand' + s];
      const sh = this.restW[iu],
        el = this.restW[iff],
        wr = this.restW[ih];
      const sleeveKind = longSleeve ? (style === 'shirt' ? 'rolled' : 'long') : (style === 'tank' || style === 'dress' || style === 'none') ? 'none' : 'short';
      const shoulderR = 0.058 * w, elbowR = 0.044 * w, wristR = 0.033 * w;
      const coveredUpper = sleeveKind === 'long' || sleeveKind === 'rolled';
      const upperPad = coveredUpper ? 0.005 : 0;
      limb(sh, el, shoulderR + upperPad, elbowR + upperPad, coveredUpper ? sleeve : skin, iu);
      if (sleeveKind === 'short') limb(sh, sh.clone().lerp(el, 0.5), shoulderR + 0.006, (shoulderR + elbowR) / 2 + 0.008, sleeve, iu);
      const coveredFore = sleeveKind === 'long';
      const forePad = coveredFore ? 0.005 : 0;
      limb(el, wr, elbowR + forePad, wristR + forePad, coveredFore ? sleeve : skin, iff);
      if (sleeveKind === 'rolled') limb(el, el.clone().lerp(wr, 0.25), elbowR + 0.009, elbowR + 0.006, sleeve, iff);
      if (sleeveKind === 'long') rig.add(G.tor(1, 0.3, seg, 6).rotateX(Math.PI / 2), L.cuff || shadeHex(sleeve, 0.85), iff, M4([wr.x, wr.y + 0.02 * h, wr.z], 0, [wristR + 0.008, wristR + 0.008, 0.03]));
      const hy = wr.y;
      rig.add(G.sph(seg, 10), skin, ih, M4([wr.x, hy - 0.04 * h, wr.z + 0.004], 0, [0.027 * w, 0.048 * h, 0.046 * h]));
      const fg = this.restW[Bn['fing' + s]], ix = this.restW[Bn['index' + s]], th = this.restW[Bn['thumb' + s]];
      rig.add(G.sph(seg, 10), skin, Bn['fing' + s], M4([fg.x, fg.y - 0.034 * h, fg.z - 0.01], 0, [0.024 * w, 0.042 * h, 0.036 * h]));
      capsule(V3(ix.x, ix.y + 0.006, ix.z - 0.002), V3(ix.x, ix.y - 0.062 * h, ix.z - 0.002), 0.0135 * h, skin, Bn['index' + s], 8);
      capsule(V3(th.x, th.y, th.z), V3(th.x - sx * 0.012, th.y - 0.044 * h, th.z + 0.02 * h), 0.014 * h, skin, Bn['thumb' + s], 8);
    }
    for (const s of PERSON_SIDES) {
      const it = Bn['thigh' + s], is = Bn['shin' + s], ifo = Bn['foot' + s];
      const hp = this.restW[it], kn = this.restW[is], an = this.restW[ifo];
      const legC = isDress ? skin : pants;
      limb(hp, kn, 0.088 * w, 0.062 * w, legC, it);
      limb(kn, an, 0.062 * w, 0.044 * w, isDress ? (L.tights || skin) : pants, is);
      if (!isDress) rig.add(G.tor(1, 0.35, seg, 6).rotateX(Math.PI / 2), shadeHex(pants, 0.82), is, M4([an.x, an.y + 0.02 * h, an.z], 0, [0.048 * w, 0.048 * w, 0.04]));
      rig.add(G.sph(seg, 10), shoes, ifo, M4([an.x, an.y - 0.045 * h, an.z + 0.055 * h], 0, [0.058 * w, 0.045 * h, 0.13 * h]), 0, (p) => p.y < an.y - 0.075 * h ? new THREE.Color(L.sole || '#f4ead8') : null);
    }
    const hb = Bn.head,
      hw = this.restW[hb],
      hc = hw.clone().add(this.headC);
    const headM = M4([hc.x, hc.y, hc.z], 0, [R * 1.0, R * 1.04, R * 0.98]);
    rig.add(G.sph(sseg, detail.headRows), skin, hb, headM);
    rig.add(G.sph(sseg, 12), skin, p => {
      const k = smoothstep(hc.y - R * 0.4, hc.y - R * 0.86, p.y);
      return [[Bn.jaw, k], [hb, 1 - k]];
    }, M4([hc.x, hc.y - R * 0.38, hc.z + R * 0.13], 0, [R * (L.jawW || 0.86), R * 0.66, R * 0.84]));
    for (const sx of [1, -1]) rig.add(G.sph(10, 8), shadeHex(skin, 0.94), hb, M4([hc.x + sx * R * 0.97, hc.y - R * 0.08, hc.z - R * 0.05], [0, sx * 0.3, 0], [R * 0.13, R * 0.22, R * 0.09]));
    const ns = L.nose || 1;
    rig.add(limbGeometry(V3(hc.x, hc.y + R * 0.03, hc.z + R * 0.92), V3(hc.x, hc.y - R * 0.14, hc.z + R * 0.98), R * 0.045 * ns, R * 0.08 * ns, 10, 4), shadeHex(skin, 0.98), hb);
    rig.add(G.sph(12, 10), shadeHex(skin, 0.97), hb, M4([hc.x, hc.y - R * 0.16, hc.z + R * 0.96], [0.2, 0, 0], [R * 0.12 * ns, R * 0.13 * ns, R * 0.13 * ns]));
    if (L.blush !== false)
      for (const sx of [1, -1]) rig.add(G.sph(10, 6), mixHex(skin, '#ff7a8a', 0.25), hb, M4([hc.x + sx * R * 0.55, hc.y - R * 0.3, hc.z + R * 0.74], [0, sx * 0.6, 0], [R * 0.16, R * 0.1, R * 0.05]), 1);
    const E = this.eyeP;
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s),
        ie = Bn['eye' + s],
        il = Bn['lid' + s];
      const ec = V3(hw.x + sx * E.x, hw.y + E.y, hw.z + E.z);
      rig.add(G.sph(14, 10), '#ffffff', Bn['ball' + s], M4([ec.x, ec.y, ec.z], 0, [E.r, E.r * 1.12, E.r * 0.5]), 1);
      rig.add(G.sph(12, 8), L.eye || '#2a1a14', ie, M4([ec.x, ec.y - E.r * 0.05, ec.z + E.r * 0.41], 0, [E.r * 0.58, E.r * 0.66, E.r * 0.18]), 1);
      rig.add(G.sph(8, 6), '#ffffff', ie, M4([ec.x + E.r * 0.2, ec.y + E.r * 0.2, ec.z + E.r * 0.575], 0, [E.r * 0.17, E.r * 0.17, E.r * 0.05]), 1);
      const lid = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      rig.add(lid, skin, il, M4([ec.x, ec.y, ec.z], 0, [E.r * LID_RADII.x, E.r * LID_RADII.y, E.r * LID_RADII.z]), 1);
      const lowerLid = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      rig.add(lowerLid, skin, this.lowerLids[s], M4([ec.x, ec.y, ec.z], 0, [E.r * LID_RADII.x, E.r * LID_RADII.y, E.r * LID_RADII.z]), 1);
      rig.add(G.tor(1, 0.08, 14, 5, Math.PI), L.lash || '#2a1a20', il, M4([ec.x, ec.y, ec.z], [Math.PI / 2, 0, 0], [E.r * LID_RADII.x * (fem ? 1.04 : 1), E.r * LID_RADII.z, E.r * (fem ? 1.6 : 1.1)]), 1);
      const ib = Bn['brow' + s];
      for (const part of browGeometry(hc, sx, R, R * (L.browT || 0.05), detail.capSeg * 2, detail.capSeg + 2))
        rig.add(part, L.browColor || hair, ib, null, 1);
    }
    {
      const mp = this.mouthP,
        mw = mp.w;
      const split = (ce, cl, cr) => p => {
        const t = smoothstep(mw * 0.25, mw * 0.95, Math.abs(p.x - hw.x));
        return p.x >= hw.x ? [[ce, 1 - t], [cl, t]] : [[ce, 1 - t], [cr, t]];
      };
      const m0 = [hw.x, hw.y + mp.y, hw.z + mp.z];
      rig.add(bendZ(G.sph(18, 10), 0.55), L.mouthColor || '#6a1824', split(Bn.mouth, Bn.cornerL, Bn.cornerR), M4(m0, [0.1, 0, 0], [mw, R * 0.16, R * 0.08]), 1);
      rig.add(bendZ(G.sph(18, 10), 0.55), '#2b0a13', split(Bn.mouthIn, Bn.cornerInL, Bn.cornerInR), M4([m0[0], m0[1], m0[2] + R * 0.016], [0.1, 0, 0], [mw * 0.86, R * 0.16 * 0.8, R * 0.08]), 2);
      rig.add(bendZ(G.sph(12, 6), 0.5), '#fffaf0', Bn.teeth, M4([m0[0], m0[1], m0[2] + R * 0.034], [0.1, 0, 0], [mw * 0.62, R * 0.05, R * 0.05]), 2);
      rig.add(bendZ(G.sph(12, 6), 0.5), '#e0566a', Bn.tongue, M4([m0[0], m0[1], m0[2] + R * 0.028], [0.1, 0, 0], [mw * 0.52, R * 0.075, R * 0.05]), 2);
    }
    if (L.mustache)
      for (const sx of [1, -1]) rig.add(bendZ(G.sph(10, 6), 0.4), L.beardColor || hair, hb, M4([hc.x + sx * R * 0.15, hc.y - R * 0.3, hc.z + R * 0.985], [0.15, sx * 0.25, sx * -0.28], [R * 0.17, R * 0.06, R * 0.06]));
    if (L.beard) {
      const ph0 = -Math.PI * 0.13,
        phL = Math.PI * 1.26;
      const bg = new THREE.SphereGeometry(1, sseg, 10, ph0, phL, Math.PI * 0.52, Math.PI * 0.48);
      {
        const bp = bg.attributes.position;
        for (let i = 0; i < bp.count; i++) {
          const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), rr = Math.hypot(x, z);
          if (rr < 1e-4) continue;
          let a = Math.atan2(z, -x);
          if (a < ph0 - 0.01) a += Math.PI * 2;
          const k = lerp(0.8, 1, smoothstep(0, 0.42, Math.min(a - ph0, ph0 + phL - a)));
          bp.setXYZ(i, x * k, y, z * k);
        }
        bg.computeVertexNormals();
      }
      rig.add(bg, L.beardColor || hair, () => [
        [Bn.jaw, 0.9],
        [hb, 0.1]
      ], M4([hc.x, hc.y - R * 0.34, hc.z + R * 0.13], [-0.32, 0, 0], [R * 0.93, R * 0.78, R * 0.93]));
    }
    if (L.goatee) rig.add(G.sph(12, 8), L.beardColor || hair, Bn.jaw, M4([hc.x, hc.y - R * 0.82, hc.z + R * 0.66], 0, [R * 0.17, R * 0.2, R * 0.14]));
    if (L.glasses && !L.movableGlasses) {
      for (const sx of [1, -1]) {
        rig.add(G.tor(1, 0.11, 18, 6), L.glasses, hb, M4([hw.x + sx * E.x, hw.y + E.y - E.r * 0.05, hw.z + E.z + E.r * 0.75], 0, [E.r * 1.4, E.r * 1.15, E.r]), 1);
        const y = hw.y + E.y;
        const hinge = V3(hw.x + sx * (E.x + E.r * 1.4), y, hw.z + E.z + E.r * 0.75);
        const temple = V3(hw.x + sx * R * 1.01, y, hw.z + E.z - R * 0.25);
        const ear = V3(hw.x + sx * R * 1.04, y - R * 0.08, hc.z - R * 0.08);
        for (const [from, to] of [[hinge, temple], [temple, ear]]) rig.add(limbGeometry(from, to, R * 0.03, R * 0.03, 6, 2), L.glasses, hb, null, 1);
      }
      rig.add(G.cap(R * 0.22, R * 0.03, 6), L.glasses, hb, M4([hw.x, hw.y + E.y + E.r * 0.15, hw.z + E.z + E.r * 0.7], [0, 0, Math.PI / 2]), 1);
    }
    this.buildHair(rig, hc, hb, R, hair, sseg);
    if (L.earring)
      for (const sx of [1, -1]) rig.add(G.tor(1, 0.25, 12, 6), L.earring, hb, M4([hc.x + sx * R * 0.99, hc.y - R * 0.36, hc.z - R * 0.02], [0, Math.PI / 2, 0], [R * 0.09, R * 0.09, R * 0.09]));
    const geo = rig.build();
    const mats = [PEOPLE_MAT.body, PEOPLE_MAT.face, PEOPLE_MAT.decal].filter((_, i) => rig.groupsUsed[i]);
    const mesh = this.mesh = new THREE.SkinnedMesh(geo, mats);
    mesh.frustumCulled = false;
    mesh.castShadow = !this.lod;
    mesh.receiveShadow = false;
    this.root.add(mesh);
    mesh.bind(new THREE.Skeleton(this.bones));
    const root = this.root, sk = mesh.skeleton, skUpdate = sk.update;
    this.dirty = true;
    this.skDirty = true;
    root.updateMatrixWorld = force => {
      if (PEOPLE.drawing) {
        if (!this.dirty) return;
        this.dirty = false;
      }
      PERSON_SYNC.call(root, force);
    };
    sk.update = () => {
      if (!this.skDirty) return;
      this.skDirty = false;
      skUpdate.call(sk);
    };
  }
  buildHair(rig, hc, hb, R, hair, sseg) {
    const L = this.look, st = L.hair || 'short', Bn = BONE;
    const cap = (k = 1.08, tilt = -0.5, theta = 0.56) => {
      const g = new THREE.SphereGeometry(1, sseg, 10, 0, Math.PI * 2, 0, Math.PI * theta);
      const hairlineTilt = Math.min(tilt, HAIRLINE_ANGLE - Math.PI * theta);
      rig.add(g, hair, hb, M4([hc.x, hc.y + R * 0.02, hc.z - R * 0.02], [hairlineTilt, 0, 0], [R * k, R * k * 1.02, R * k]));
    };
    switch (st) {
      case 'bald': {
        const N = Math.max(14, Math.round(sseg * 0.8)),
          M = 4,
          span = Math.PI * 1.22,
          pos = [],
          idx = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N,
            t = Math.abs(2 * u - 1),
            phi = Math.PI * 1.5 + (u - 0.5) * span;
          const end = t > 0.8 ? Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) : 1;
          const top = (L.hat ? 0.2 + 0.15 * t * t : 0.32 + 0.05 * t * t) * Math.PI,
            bot = (0.7 - 0.12 * t * t * (3 - 2 * t)) * Math.PI,
            mid = (top + bot) / 2,
            half = (bot - top) / 2 * end;
          for (let j = 0; j <= M; j++) {
            const th = mid + half * (2 * j / M - 1);
            pos.push(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
          }
        }
        for (let i = 0; i < N; i++)
          for (let j = 0; j < M; j++) {
            const a = i * (M + 1) + j,
              b = a + M + 1;
            idx.push(a, a + 1, b, b, a + 1, b + 1);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        rig.add(g, hair, hb, M4([hc.x, hc.y + R * 0.02, hc.z - R * 0.02], 0, [R * 1.06, R * 1.06 * 1.02, R * 1.06]));
        break;
      }
      case 'buzz':
        cap(1.035, -0.55, 0.55);
        break;
      case 'short':
        cap(1.09, -0.52, 0.56);
        rig.add(G.sph(14, 8), hair, hb, M4([hc.x + R * 0.25, hc.y + R * 0.72, hc.z + R * 0.5], [0.4, 0, -0.5], [R * 0.48, R * 0.2, R * 0.32]));
        break;
      case 'side':
        cap(1.08, -0.5, 0.57);
        rig.add(G.sph(14, 8), hair, hb, M4([hc.x - R * 0.3, hc.y + R * 0.75, hc.z + R * 0.42], [0.5, 0, 0.6], [R * 0.6, R * 0.22, R * 0.38]));
        break;
      case 'pomp':
        cap(1.07, -0.5, 0.55);
        rig.add(G.sph(16, 10), hair, hb, M4([hc.x, hc.y + R * 0.92, hc.z + R * 0.5], [0.5, 0, 0], [R * 0.62, R * 0.32, R * 0.5]));
        break;
      case 'afro': {
        const g = new THREE.SphereGeometry(1, 22, 16),
          p = g.attributes.position,
          v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          const n = 1 + 0.07 * Math.sin(v.x * 9 + v.y * 4) * Math.cos(v.z * 8 - v.y * 6);
          p.setXYZ(i, v.x * n, v.y * n, v.z * n);
        }
        g.computeVertexNormals();
        rig.add(g, hair, hb, M4([hc.x, hc.y + R * 0.75, hc.z - R * 0.36], 0, [R * 1.42, R * 1.12, R * 1.26]));
        break;
      }
      case 'curly': {
        cap(1.05, -0.52, 0.55);
        const r2 = seeded(this.look.seed || 7);
        for (let i = 0; i < 18; i++) {
          const a = r2.range(0, Math.PI * 2),
            b = r2.range(0.05, 1.25);
          const x = Math.sin(b) * Math.cos(a),
            y = Math.cos(b),
            z = Math.sin(b) * Math.sin(a);
          if (z > 0.55 && y < 0.55) continue;
          rig.add(G.sph(10, 6), hair, hb, M4([hc.x + x * R * 1.02, hc.y + y * R * 1.02 + R * 0.05, hc.z + z * R * 1.0 - R * 0.05], 0, [R * 0.3, R * 0.3, R * 0.3]));
        }
        break;
      }
      case 'bun':
        cap(1.06, -0.5, 0.57);
        rig.add(G.sph(16, 10), hair, hb, M4([hc.x, hc.y + R * 1.05, hc.z - R * 0.42], 0, [R * 0.44, R * 0.4, R * 0.44]));
        break;
      case 'pony':
        cap(1.07, -0.5, 0.57);
        rig.add(G.sph(12, 8), hair, hb, M4([hc.x, hc.y + R * 0.35, hc.z - R * 1.05], 0, [R * 0.22, R * 0.22, R * 0.22]));
        {
          const c = capBetween(V3(hc.x, hc.y + R * 0.3, hc.z - R * 1.12), V3(hc.x, hc.y - R * 1.0, hc.z - R * 1.3), R * 0.2, 10);
          rig.add(c.g, hair, hb, c.m);
        }
        break;
      case 'bob':
        cap(1.1, -0.46, 0.6);
        for (const sx of [1, -1]) rig.add(G.sph(14, 10), hair, hb, M4([hc.x + sx * R * 0.78, hc.y - R * 0.35, hc.z - R * 0.12], [0, 0, sx * 0.1], [R * 0.42, R * 0.78, R * 0.75]));
        rig.add(G.sph(16, 10), hair, hb, M4([hc.x, hc.y - R * 0.3, hc.z - R * 0.55], 0, [R * 0.95, R * 0.8, R * 0.6]));
        break;
      case 'long': {
        cap(1.1,   -0.46, 0.62);
        const drape = p => p.y < hc.y - R * 1.2 ? [[Bn.chest, 0.7], [hb, 0.3]] : [[hb, 1]];
        for (const sx of [1, -1]) rig.add(G.sph(14, 10), hair, drape, M4([hc.x + sx * R * 0.75, hc.y - R * 0.6, hc.z - R * 0.2], [0, 0, sx * 0.08], [R * 0.4, R * 1.25, R * 0.62]));
        rig.add(G.sph(16, 10), hair, drape, M4([hc.x, hc.y - R * 0.55, hc.z - R * 0.6], 0, [R * 1.0, R * 1.3, R * 0.55]));
        break;
      }
      case 'mohawk':
        cap(1.02, -0.55, 0.5);
        for (let i = 0; i < 6; i++) {
          const a = -0.4 + i * 0.3;
          rig.add(new THREE.ConeGeometry(1, 2, 8), hair, hb, M4([hc.x, hc.y + Math.cos(a) * R * 1.0, hc.z + Math.sin(a) * R * 1.0], [a, 0, 0], [R * 0.12, R * 0.22, R * 0.2]));
        }
        break;
    }
    const hat = L.hat,
      hcol = L.hatColor || '#22244a';
    if (hat === 'beret') rig.add(G.sph(18, 10), hcol, hb, M4([hc.x - R * 0.15, hc.y + R * 0.78, hc.z - R * 0.05], [0.15, 0, 0.32], [R * 1.08, R * 0.32, R * 1.0]));
    else if (hat === 'fedora') {
      rig.add(G.cyl(0.85, 1, 1, 18), hcol, hb, M4([hc.x, hc.y + R * 0.88, hc.z - R * 0.02], [-0.1, 0, 0], [R * 0.88, R * 0.5, R * 0.82]));
      rig.add(G.cyl(1, 1, 1, 22), hcol, hb, M4([hc.x, hc.y + R * 0.65, hc.z - R * 0.02], [-0.1, 0, 0], [R * 1.5, R * 0.05, R * 1.42]));
      rig.add(G.cyl(1, 1, 1, 18, true), L.hatBand || '#ee4a2c', hb, M4([hc.x, hc.y + R * 0.72, hc.z - R * 0.02], [-0.1, 0, 0], [R * 0.9, R * 0.1, R * 0.84]));
    } else if (hat === 'cap') {
      rig.add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hcol, hb, M4([hc.x, hc.y + R * 0.18, hc.z], [-0.2, 0, 0], [R * 1.1, R * 1.05, R * 1.08]));
      rig.add(G.cyl(1, 1, 1, 18), hcol, hb, M4([hc.x, hc.y + R * 0.38, hc.z + R * 0.98], [-0.15, 0, 0], [R * 0.7, R * 0.04, R * 0.55]));
    } else if (hat === 'beanie') {
      rig.add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hcol, hb, M4([hc.x, hc.y + R * 0.08, hc.z - R * 0.02], [-0.25, 0, 0], [R * 1.12, R * 1.18, R * 1.1]));
      rig.add(G.sph(10, 8), L.hatBand || '#fff4de', hb, M4([hc.x, hc.y + R * 1.25, hc.z - R * 0.3], 0, [R * 0.22, R * 0.22, R * 0.22]));
    }
  }
  express(k, dur = 1.5) {
    const E = FACES[k];
    if (!E) return;
    Object.assign(this.faceT, FACE_DEF, E);
    this.exUntil = dur > 0 ? NOW.t + dur : 0;
    this.curFace = k;
  }
  setBase(k) {
    if (this.base === k) return;
    this.base = k;
    if (!this.exUntil) {
      Object.assign(this.faceT, FACE_DEF, FACES[k] || FACES.calm);
      this.curFace = k;
    }
  }
  reach(side, target, pole = null, q = null, hand = null) {
    const A = this.arms[side];
    A.mode = 'ik';
    A.target.copy(target);
    A.q = q;
    if (pole) A.pole.copy(pole);
    else A.pole.set(0, 0, 0);
    A.has = !!pole;
    if (hand) A.hand = hand;
  }
  rest(side, hand = 'relax') {
    const A = this.arms[side];
    A.mode = 'rest';
    A.hand = hand;
    A.q = null;
    A.has = false;
  }

  local(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this.root.matrixWorld);
  }
  headWorld(out = new THREE.Vector3()) {
    this.bones[BONE.head].updateWorldMatrix(true, false);
    return out.copy(this.headC).applyMatrix4(this.bones[BONE.head].matrixWorld);
  }
  chestWorld(out = new THREE.Vector3()) {
    return this.bones[BONE.chest].getWorldPosition(out);
  }

  update(dt, t, beat) {
    const c = this.c,
      s = this.s,
      B = this.bones,
      Bn = BONE,
      h = this.h;
    if (this.exUntil && t > this.exUntil) {
      this.exUntil = 0;
      Object.assign(this.faceT, FACE_DEF, FACES[this.base] || FACES.calm);
      this.curFace = this.base;
    }
    for (const k in this.face) this.face[k] = damp(this.face[k], this.faceT[k], 12, dt);
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blink = 1;
      this.blinkT = rand(2, 5.5);
    }
    this.blink = Math.max(0, this.blink - dt * 7);
    const shock = clamp((this.face.pop - 1) / 0.15, 0, 1);
    this.disb = damp(this.disb, c.disbelief, 3.5, dt);
    s.stand = damp(s.stand, c.stand, 3.2, dt);
    s.twist = dampAngle(s.twist, c.twist, 4.5, dt);
    s.lean = damp(s.lean, c.lean, 4, dt);
    s.side = damp(s.side, c.side, 4, dt);
    const g = c.groove * (1 - 0.75 * shock);
    const ph = ((beat + c.phase) % 2 + 2) % 2;
    const pulse = Math.exp(-Math.pow((ph - 1.0) / 0.2, 2)) + 0.45 * Math.exp(-Math.pow(ph / 0.22, 2)) + 0.45 * Math.exp(-Math.pow((ph - 2) / 0.22, 2));
    const beatPh = ((beat + c.phase * 0.5) % 1 + 1) % 1;
    const bounce = c.bounce * g * (0.5 - 0.5 * Math.cos(beatPh * Math.PI * 2));
    const sway = Math.sin((beat + c.phase * 2) * Math.PI / 2) * c.sway * g;
    let jy = 0;
    if (c.jump > 0.01 && s.stand > 0.8) {
      const jp = ((beat + c.phase) % 1 + 1) % 1;
      jy = c.jump * (1 - shock) * Math.max(0, Math.sin(jp * Math.PI)) * 0.16;
    }
    s.jumpY = damp(s.jumpY, jy, 20, dt);
    const standH = this.restW[Bn.hips].y,
      sitH = this.seatY + 0.09 * h;
    const st = smooth01(s.stand);
    s.kneel = damp(s.kneel, c.kneel || 0, 4.2, dt);
    s.slump = damp(s.slump, c.slump || 0, 2.6, dt);
    const kn = smooth01(s.kneel), sl = smooth01(s.slump);
    let hipsY = lerp(sitH, standH - bounce * 0.07 - 0.015, st) + s.jumpY;
    let hipsZ = lerp(-0.06, 0, st);
    if (kn > 0.001) {
      hipsY = lerp(hipsY, 0.43 * h, kn);
      hipsZ = lerp(hipsZ, 0.02, kn);
    }
    if (sl > 0.001) {
      hipsY = lerp(hipsY, 0.13 * h, sl);
      hipsZ = lerp(hipsZ, 0.34, sl);
    }
    B[Bn.hips].position.set(Math.sin(sway * 1.2) * 0.02 * st + c.hipSway * 0.03 * Math.sin(beat * Math.PI), hipsY, hipsZ);
    s.puff = damp(s.puff, c.puff || 0, c.puff > s.puff ? 0.9 : 9, dt);
    B[Bn.head].scale.setScalar(1 + s.puff * 0.3);
    B[Bn.hips].rotation.set(0, sway * 0.12 * st, sway * 0.08 * st + c.hipSway * 0.05 * Math.sin(beat * Math.PI));
    const bang = c.headBang * (1 - shock);
    const lean = s.lean + (1 - st) * 0.05 + bounce * 0.04 + bang * 0.25 * Math.max(0, Math.sin(beat * Math.PI * 2)) - shock * 0.07;
    B[Bn.spine].rotation.set(lean * 0.45, s.twist * 0.45, s.side * 0.5 - sway * 0.06);
    B[Bn.chest].rotation.set(lean * 0.55, s.twist * 0.55, s.side * 0.5 + sway * 0.1);
    B[Bn.neck].updateWorldMatrix(true, false);
    B[Bn.clavL].updateWorldMatrix(false, false);
    B[Bn.clavR].updateWorldMatrix(false, false);
    const hp = _pv1.setFromMatrixPosition(B[Bn.neck].matrixWorld);
    const rel = _pv2.copy(c.look).sub(hp);
    rotationOf(B[Bn.chest].matrixWorld, _pq1).invert();
    rel.applyQuaternion(_pq1);
    let yaw = Math.atan2(rel.x, rel.z),
      pitch = -Math.atan2(rel.y, Math.hypot(rel.x, rel.z));
    yaw = clamp(yaw, -1.35, 1.35) * c.lookW;
    pitch = clamp(pitch, -0.7, 0.55) * c.lookW;
    if (c.eyeOnly) {
      yaw *= 0.25;
      pitch *= 0.25;
    }
    s.yaw = damp(s.yaw, yaw, 7, dt);
    s.pitch = damp(s.pitch, pitch, 7, dt);
    const nod = pulse * c.nod * g * 0.22 + bang * 0.5 * Math.pow(Math.max(0, Math.sin(beat * Math.PI * 2)), 2);
    const shake = (c.headShake ? Math.sin(t * 13) * 0.22 * c.headShake : 0) + (this.disb > 0.01 ? Math.sin(t * 4.3 + c.phase * 2.7) * 0.32 * this.disb : 0);
    s.roll = damp(s.roll, c.headTilt + sway * 0.25, 5, dt);
    B[Bn.neck].rotation.set(s.pitch * 0.35 + nod * 0.35 - shock * 0.03, s.yaw * 0.4 + shake * 0.4, s.roll * 0.4);
    B[Bn.head].rotation.set(s.pitch * 0.65 + nod * 0.65 - shock * 0.07, s.yaw * 0.6 + shake * 0.6, s.roll * 0.6);
    this.updateLegs(st, c);
    this.updateArm('L', dt);
    this.updateArm('R', dt);
    this.updateFace(t);
    this.dirty = true;
    this.skDirty = true;
  }

  updateLegs(st, c) {
    const B = this.bones, h = this.h;
    const kn = smooth01(this.s.kneel), sl = smooth01(this.s.slump);
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s), bones = this.limbs[s];
      const stepK = c.step ? Math.max(0, Math.sin(NOW.t * 6 + (s === 'L' ? 0 : Math.PI))) * 0.05 * c.step : 0;
      const fx = sx * lerp(0.13, 0.11, st) * this.w;
      let fz = lerp(this.feetFwd, 0.0, st);
      let fy = this.P.ankle + this.s.jumpY * (st > 0.8 ? 0.8 : 0) + stepK;
      if (kn > 0.001) {
        fz = lerp(fz, -0.36 * h, kn);
        fy = lerp(fy, 0.06 * h, kn);
      }
      if (sl > 0.001) {
        fz = lerp(fz, 0.98, sl);
        fy = lerp(fy, 0.06 * h, sl);
      }
      const tgt = this.local(fx, fy, fz, _pv3);
      const pole = this.local(fx * 1.1, this.restW[bones.shin].y + 0.3, 1.5, _pv4);
      this.ik2(bones.thigh, bones.shin, tgt, pole, this.P.thighLen, this.P.shinLen);
      rotationOf(B[bones.shin].matrixWorld, _pq2).invert();
      rotationOf(this.root.matrixWorld, _pq3);
      B[bones.foot].quaternion.copy(_pq2.multiply(_pq3));
    }
  }

  updateArm(side, dt) {
    const A = this.arms[side],
      B = this.bones,
      bones = this.limbs[side],
      sx = sideSign(side);
    const { upper: iu, fore: iff, hand: ih } = bones;
    const hp = HAND_POSE[A.hand] || HAND_POSE.relax, hc = this.handCur[side];
    for (let k = 0; k < 3; k++) hc[k] = damp(hc[k], hp[k], 14, dt);
    B[bones.fing].rotation.set(0, 0, -sx * hc[0]);
    B[bones.index].rotation.set(0, 0, -sx * hc[1]);
    B[bones.thumb].rotation.set(hc[2] * 0.25, sx * hc[2] * 0.5, -sx * hc[2] * 0.7);
    let tgt;
    if (A.mode === 'ik') tgt = A.target;
    else {
      const st = this.s.stand;
      tgt = this.local(sx * lerp(0.11, 0.2, st) * this.w, lerp(this.seatY + 0.17, 0.82 * this.h, st), lerp(0.25, 0.04, st), _pv5);
    }
    if (!A.init) {
      A.cur.copy(tgt);
      A.init = true;
    }
    A.cur.lerp(tgt, 1 - Math.exp(-dt * (A.mode === 'ik' ? 22 : 8)));
    const pole = A.has ? A.pole : this.local(sx * 0.7, 0.9, -0.6, _pv4);
    this.ik2(iu, iff, A.cur, pole, this.P.upperLen, this.P.foreLen, true);
    if (A.q) {
      rotationOf(B[iff].matrixWorld, _pq2).invert();
      B[ih].quaternion.copy(_pq2.multiply(_pq3.copy(A.q)));
    } else B[ih].rotation.set(0.15, 0, 0);
  }

  ik2(i1, i2, target, pole, L1, L2, arm = false) {
    const B = this.bones,
      b1 = B[i1],
      b2 = B[i2],
      K = _ik;
    const S = K.S.copy(b1.position).applyMatrix4(b1.parent.matrixWorld);
    const sc = this.root.scale.x || 1;
    L1 *= sc;
    L2 *= sc;
    const dv = K.dv.copy(target).sub(S);
    let d = dv.length();
    const dmin = Math.abs(L1 - L2) + 1e-3,
      dmax = L1 + L2 - 1e-3;
    d = clamp(d, dmin, dmax);
    const dir = dv.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d),
      hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pp = K.pp.copy(pole).sub(S);
    pp.addScaledVector(dir, -pp.dot(dir));
    if (pp.lengthSq() < 1e-8) pp.set(0, 0, 1).addScaledVector(dir, -dir.z);
    pp.normalize();
    const E = K.E.copy(S).addScaledVector(dir, a).addScaledVector(pp, hh);
    const Tc = K.Tc.copy(S).addScaledVector(dir, d);
    const ax = K.ax.subVectors(E, S).cross(K.t.subVectors(Tc, E));
    if (ax.lengthSq() < 1e-10) ax.copy(dir).cross(pp);
    ax.normalize();
    if (arm) ax.negate();
    this.ikBone(b1, S, E, ax);
    b1.updateWorldMatrix(false, false);
    this.ikBone(b2, E, Tc, ax);
    b2.updateWorldMatrix(false, false);
  }

  ikBone(bone, from, to, ax) {
    const K = _ik,
      Y = K.Y.subVectors(from, to).normalize();
    const X = K.X.copy(ax).addScaledVector(Y, -ax.dot(Y)).normalize();
    const Z = K.Z.crossVectors(X, Y);
    K.qw.setFromRotationMatrix(K.m.makeBasis(X, Y, Z));
    rotationOf(bone.parent.matrixWorld, K.qp);
    bone.quaternion.copy(K.qp.invert().multiply(K.qw));
  }

  updateFace(t) {
    const B = this.bones, Bn = BONE, f = this.face, R = this.R, hw = this.restW[Bn.head];
    const pop = clamp(f.pop, 0.9, 1.3);
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s), b = B[this.limbs[s].brow], r0 = this.restW[this.limbs[s].brow];
      const up = f.brow + sx * f.skew * 0.6, low = sx * f.skew < 0;
      const dy = up * R * 0.12 + (pop - 1) * R * 0.5;
      const ax = R * BROW_ANCHOR.x, ay = R * BROW_ANCHOR.y;
      const dz = headSurfaceZ(ax, ay + dy, R) - headSurfaceZ(ax, ay, R) + Math.max(0, -dy) * 0.5 + (pop - 1) * R * 0.12;
      b.position.set(r0.x - hw.x, r0.y - hw.y + dy, r0.z - hw.z + dz);
      b.rotation.set(0, 0, -sx * (f.browIn - (low ? Math.abs(f.skew) * 0.9 : 0)) * 0.3);
    }
    const lid = clamp(f.lid + this.blink * 1.3, -0.7, 1.05);
    const cheer = clamp(f.smile, 0, 1);
    const closed = smooth01(clamp(lid / 0.85, 0, 1)), widened = Math.max(0, -lid);
    const meet = 0.38 - cheer * 0.66;
    const upperAng = lerp(-0.52 - widened * 0.29, meet, closed);
    const lowerAng = lerp(0.95 - cheer * 0.3 + widened * 0.25, meet, closed);
    for (const s of PERSON_SIDES) {
      const roll = -sideSign(s) * 0.08;
      poseLid(B[this.limbs[s].lid], upperAng, roll, pop);
      poseLid(B[this.lowerLids[s]], lowerAng, roll, pop);
    }
    B[Bn.ballL].scale.setScalar(pop);
    B[Bn.ballR].scale.setScalar(pop);
    const hb = B[Bn.head];
    hb.updateWorldMatrix(true, false);
    const ep = _pv1.setFromMatrixPosition(hb.matrixWorld);
    const d = _pv2.copy(this.c.look).sub(ep);
    rotationOf(hb.matrixWorld, _pq1).invert();
    d.applyQuaternion(_pq1);
    let ey = clamp(Math.atan2(d.x, d.z), -0.5, 0.5), epc = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.35, 0.3);
    const quake = clamp((0.8 - f.pupil) / 0.3, 0, 1);
    if (quake > 0.05) {
      ey += Math.sin(t * 47 + this.c.phase * 9) * Math.sin(t * 13.3) * 0.075 * quake;
      epc += Math.sin(t * 39 + this.c.phase * 5) * 0.03 * quake;
    }
    const ps = pop * clamp(f.pupil, 0.4, 1.1);
    for (const s of PERSON_SIDES) {
      const eb = B[this.limbs[s].eye];
      eb.rotation.set(epc, ey, 0);
      eb.scale.set(ps, ps, pop);
    }
    const mp = this.mouthP, open = clamp(f.open, 0, 2), wd = f.width, sm = f.smile;
    const sy = 0.12 + open, hh0 = R * 0.16 * 0.12, hh = R * 0.16 * sy, drop = hh - hh0, cy = mp.y - drop;
    const tilt = 0.1 + drop / R * 0.55;
    const mb = B[Bn.mouth];
    mb.position.set(0, cy, mp.z + drop * 0.06);
    mb.rotation.set(tilt - 0.1, 0, 0);
    mb.scale.set(1 + wd * 0.35, sy, 1);
    for (const s of PERSON_SIDES) {
      const sx = sideSign(s), cb = B[this.limbs[s].corner];
      cb.position.set(sx * mp.w * (1 + wd * 0.45 - open * 0.07), cy + sm * R * 0.11, mp.z - R * 0.04 - drop * 0.12);
      cb.scale.set(1, 0.25 + open * 0.55, 1);
    }
    const gate = smoothstep(0.1, 0.42, open) + 1e-4;
    B[Bn.mouthIn].scale.set(1, gate, 1);
    B[Bn.cornerInL].scale.set(1, gate, 1);
    B[Bn.cornerInR].scale.set(1, gate, 1);
    const tk = smoothstep(0.16, 0.5, open) + 1e-4,
      inH = hh * 0.8 * gate,
      sinT = Math.sin(tilt - 0.1);
    const tb = B[Bn.teeth],
      tg = B[Bn.tongue],
      wx = 1 + wd * 0.3;
    tb.position.set(0, cy + inH - R * 0.05 * tk * 0.9, mp.z + drop * 0.06 + inH * sinT);
    tb.scale.set(wx * tk, tk, tk);
    const tgk = smoothstep(0.35, 0.9, open) + 1e-4;
    tg.position.set(0, cy - inH + R * 0.075 * tgk * 0.75, mp.z + drop * 0.06 - inH * sinT);
    tg.scale.set(wx * tgk, tgk, tgk);
    const jr = this.restW[Bn.jaw], jd = drop * 1.1;
    B[Bn.jaw].position.set(jr.x - hw.x, jr.y - hw.y - jd, jr.z - hw.z - jd * 0.18);
    B[Bn.jaw].rotation.set(open * 0.08, 0, 0);
  }
}
