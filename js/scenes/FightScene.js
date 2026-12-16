import * as THREE from 'three';
import { clamp01, lerpAngle, smooth01 } from '../utils/Math.js';
import { rand } from '../utils/Random.js';
import { V3 } from '../utils/Vector.js';
import BaseScene from './BaseScene.js';

const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  const u = Math.min(1, Math.max(0, x)) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

export default class FightScene extends BaseScene {
  static T = Object.freeze({
    handEnter: 0.5,
    handExit: 1.0,
    handExitDur: 0.35,
    shock: 1.05,
    rushDur: 2.1,
    gameOver: 5.0,
    booEvery: 1.5,
    shock_face_fade: 1.15,
    recoilDur: 0.25,
    recoilDist: 0.14
  });
  static HAND_DIST = 0.62;
  static HAND_SCALE = 0.78;
  static SKIN = '#f1b892';
  static SLEEVE = '#d23b4f';
  static CUFF = '#fff6e6';

  #target = new THREE.Vector3();
  #base = new THREE.Vector3();

  constructor(o) {
    super();
    this.fall = 0;
    this.booUntil = 0;
    this.gameOver = false;
    this.hand = null;
    this.ballGeo = null;

    this.inject({
      ME: null,
      AE: null,
      BAND: null,
      VOWEL: null,
      stare: (m, dur, face = 'awe', turn = 1) => null,
      stopShow: (b) => null,
      capsuleBetween: (a, b, r, mat) => null,
      toonMat: (b) => null,
      aimCamera: () => null,
      voiceBlip: (when, o) => null
    }, o);
  }

  reset() {
    this.gameOver = false;
    this.booUntil = 0;
    for (const m of this.CROWD.list) {
      m.fightStart = null;
      m.fightFace = '';
      m.fightDelay = null;
    }
    this.hideGameOver();
  }

  setupHand() {
    this.disposeHand();

    const g = new THREE.Group();
    g.name = 'fight-hand';
    g.scale.setScalar(FightScene.HAND_SCALE);
    g.rotation.set(0, 0, -0.16);
    g.visible = false;

    const F = FightScene;
    const skin = this.toonMat(F.SKIN), sleeve = this.toonMat(F.SLEEVE), cuff = this.toonMat(F.CUFF);
    this.ballGeo = new THREE.SphereGeometry(1, 16, 12);

    const ball = (x, y, z, sx, sy, sz, mat = skin) => {
      const m = new THREE.Mesh(this.ballGeo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      g.add(m);
    };
    const seg = (a, b, r = 0.018, mat = skin) => g.add(this.capsuleBetween(V3(...a), V3(...b), r, mat));

    seg([0.10, -0.31, 0.02], [-0.015, -0.07, 0.015], 0.047, sleeve);
    seg([0.015, -0.11, 0.005], [-0.01, -0.055, 0.005], 0.045, cuff);
    ball(0, 0.005, 0, 0.087, 0.105, 0.035);

    seg([-0.008, 0.066, -0.002], [-0.009, 0.15, -0.012], 0.021);
    seg([-0.009, 0.15, -0.012], [-0.01, 0.245, -0.02], 0.018);
    ball(-0.01, 0.244, -0.02, 0.018, 0.02, 0.017);

    for (const x of [-0.052, 0.032, 0.061]) {
      const y = x > 0.05 ? 0.045 : 0.055;
      seg([x, y, -0.002], [x * 1.02, y - 0.035, -0.025], 0.017);
      seg([x * 1.02, y - 0.035, -0.025], [x * 0.72, y - 0.052, -0.035], 0.016);
      ball(x * 0.72, y - 0.052, -0.035, 0.016, 0.016, 0.014);
    }

    seg([0.069, -0.005, -0.002], [0.078, 0.038, -0.025], 0.021);
    seg([0.078, 0.038, -0.025], [0.031, 0.029, -0.045], 0.019);
    ball(0.031, 0.029, -0.045, 0.019, 0.018, 0.014);

    this.SC.vmScene.add(g);
    this.hand = this.ME.fightHand = g;
    return g;
  }

  updateHand(t) {
    const g = this.hand;
    if (!g) return;
    if (!this.on) {
      g.visible = false;
      return;
    }

    const T = FightScene.T, d = FightScene.HAND_DIST;
    const age = Math.max(0, this.elapsed(t));
    const hy = Math.tan(this.SC.vmCam.fov * Math.PI / 360) * d;
    const hx = hy * this.SC.vmCam.aspect;
    const enterLin = clamp01(age / T.handEnter);
    const enter = easeOutBack(enterLin);
    const exitLin = smooth01((age - T.handExit) / T.handExitDur);
    const exit = exitLin * exitLin;

    this.ME.hold.visible = false;
    if (this.ME.hold2) this.ME.hold2.visible = false;
    if (this.ME.mpRig) this.ME.mpRig.visible = false;

    g.visible = exitLin < 1;
    if (!g.visible) return;

    const settle = enterLin * (1 - exitLin);
    const wob = Math.sin(age * 11) * 0.04 * settle;
    const bob = Math.sin(age * 7.5) * hy * 0.012 * settle;

    g.position.set(hx * 0.22 + (1 - enter) * hx * 0.75 + wob * 0.15, -hy * 0.02 - (1 - enter) * hy * 1.1 - exit * hy * 1.1 + bob, -d);
    g.rotation.set(-(1 - enterLin) * 0.35 + exit * 0.4, wob * 0.5, -0.16 + wob);
  }

  disposeHand() {
    const g = this.hand;
    if (!g) return;
    this.discard([g], false);
    this.hand = this.ME.fightHand = null;
    this.ballGeo = null;
  }

  #prep(m, start) {
    const me = this.CROWD.me;
    const dx = start.x - me.x, dz = start.z - me.z;
    const dist = Math.hypot(dx, dz) || 1;
    const wild = m.wild ?? 0.5;
    m.fightDelay = Math.min(0.4, dist * 0.03) + (1 - wild) * 0.25;
    m.fightAwayX = dx / dist;
    m.fightAwayZ = dz / dist;
    m.fightAngle = Math.atan2(dx, dz) + (wild - 0.5) * 0.6;
    m.fightRadius = 0.55 + wild * 0.9;
  }

  updateCrowd(dt, t, beat) {
    const T = FightScene.T;
    const me = this.CROWD.me;
    const age = this.elapsed(t);
    const step = this.clampStep(dt);
    const turnK = Math.min(1, dt * 2);
    const recoil = T.recoilDist * smooth01(age / T.recoilDur);

    for (const m of this.CROWD.list) {
      const p = m.p;
      if (!p.root.visible) continue;

      const start = m.fightStart ??= p.root.position.clone();
      if (m.fightDelay == null) this.#prep(m, start);

      const local = age - T.shock - m.fightDelay;
      const shocked = local < 0;
      const mood = shocked ? 'shock' : 'angry';
      const lin = smooth01(local / T.rushDur);
      const rush = lin * Math.sqrt(lin);

      if (m.fightFace !== mood || (!shocked && t - (m.fightFaceT ?? 0) > 0.5)) {
        p.express(shocked ? 'jawdrop' : 'angry', 0);
        m.fightFace = mood;
        m.fightFaceT = t;
      }

      this.#base.set(start.x + m.fightAwayX * recoil, start.y, start.z + m.fightAwayZ * recoil);
      if (shocked) {
        p.root.position.copy(this.#base);
      } else {
        this.#target.set(
          me.x + Math.sin(m.fightAngle) * m.fightRadius,
          start.y,
          me.z + Math.cos(m.fightAngle) * m.fightRadius
        );
        p.root.position.lerpVectors(this.#base, this.#target, rush);
        p.root.position.y = start.y + Math.abs(Math.sin(t * 13 + m.phase0)) * 0.07 * Math.sin(Math.PI * lin);
      }

      const yaw = Math.atan2(me.x - p.root.position.x, me.z - p.root.position.z);
      p.root.rotation.y = lerpAngle(p.root.rotation.y, yaw, turnK);

      const c = p.c;
      c.stand = 1;
      c.lean = shocked ? -0.08 * smooth01(age / T.recoilDur) : 0.4 + rush * 0.3;
      c.headTilt = shocked ? 0 : Math.sin(t * 9 + m.phase0) * 0.2;
      c.headShake = shocked ? Math.sin(t * 38 + m.phase0) * 0.04 : Math.sin(t * 18 + m.phase0) * 0.28;
      c.step = shocked ? 0 : 0.5 + rush * 0.5;
      c.look.copy(me);
      p.update(step, t, beat);
    }

    if (age > T.shock && !this.gameOver) {
      this.#boo(t, smooth01((age - T.shock) / T.rushDur));
    }
    this.aimCamera();

    if (age > T.gameOver && !this.gameOver) {
      this.gameOver = true;
      this.showGameOver();
    }
  }

  #boo(t, intensity = 1) {
    if (t <= this.booUntil || !this.AE.decoded || !this.AE.ctx) return;
    this.booUntil = t + FightScene.T.booEvery;
    const now = this.AE.ctx.currentTime;
    const n = 4 + Math.round(intensity * 4);
    const gain = 0.6 + intensity * 0.6;
    for (let i = 0; i < n; i++) {
      this.voiceBlip(now + rand(0, 0.8), {
        dur: rand(0.45, 0.8), f0: rand(115, 205), fem: false,
        v0: this.VOWEL.u, v1: this.VOWEL.u, vol: rand(0.07, 0.14) * gain,
        att: 0.07, hold: 0.7,
        curve: [[0, 1.05], [0.28, 0.94], [1, 0.72]],
        rough: 0.18, pan: rand(-0.9, 0.9)
      });
    }
  }

  onStart() {
    this.booUntil = 0;
    this.gameOver = false;

    this.stopShow();
    this.hideUI();
    this.#freezeCrowd();
    for (const m of this.BAND.members) this.stare(m, 4.8, 'jawdrop', 0.9);
    this.aimCamera();
  }

  #freezeCrowd() {
    this.resetCrowdActions();
    for (const m of this.CROWD.list) {
      m.fightStart = m.p.root.position.clone();
      this.#prep(m, m.fightStart);
      m.fightFace = 'shock';
      m.p.express('jawdrop', FightScene.T.shock_face_fade);
      const c = m.p.c;
      c.stand = 1;
      c.step = 0;
      c.lean = 0;
    }
  }
}