import * as THREE from 'three';
import BaseScene from './BaseScene.js';
import { clamp01, lerp, lerpAngle, smooth01 } from '../utils/Math.js';

const WINDOW = new THREE.Vector3(7.43, 2.12, -7.2);
const AGENT_GOALS = [[2.15, 0, -5.4], [0.25, 0, -4.7], [-1.55, 0, -5.6]];
const BREAK_TIME = 0.28;
const LEAP_TIME = 0.9;
const LAND_TIME = 0.3;
const RUN_TIME = 0.95;

export default class FBIScene extends BaseScene {
  constructor(options) {
    super();
    this.agents = [];
    this.shards = [];
    this.shardGeo = null;
    this.shardMat = null;
    this.hole = null;
    this.crowdStarts = [];
    this.gameOver = false;
    this.PLAYER = null;
    this.playerWasEnabled = false;
    this.inject({ PLAYER: null, stopShow: () => {} }, options);
  }

  canStart() {
    return super.canStart() && Boolean(this.CROWD?.list?.length);
  }

  onStart() {
    this.clearScene();
    this.gameOver = false;
    this.crowdStarts = this.snapshotCrowd();
    this.resetCrowdActions();
    this.stopShow(true);
    this.playerWasEnabled = Boolean(this.PLAYER?.enabled);
    this.PLAYER?.setEnabled(false);
    if (this.UI?.el?.playerToggle) {
      this.UI.el.playerToggle.textContent = 'Player OFF';
      this.UI.el.playerToggle.setAttribute('aria-pressed', 'false');
    }
    this.hideUI(['fbi']);
    this.setMenu(false);
    this.makeWindowBreak();
    for (let i = 0; i < 3; i++) this.agents.push(this.makeAgent(i));
    for (const m of this.CROWD.list) {
      m.fbiFace = '';
      m.fbiStart = m.p.root.position.clone();
      m.fbiYaw = m.p.root.rotation.y;
    }
  }

  makeWindowBreak() {
    this.hole = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.95),
      new THREE.MeshBasicMaterial({ color: '#26394b', transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false })
    );
    this.hole.position.copy(WINDOW);
    this.hole.rotation.y = Math.PI / 2;
    this.hole.visible = false;
    this.SC.scene.add(this.hole);
    this.shardGeo = new THREE.BufferGeometry();
    this.shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.18, 0, -0.12, -0.12, 0, 0.13, -0.1, 0], 3));
    this.shardMat = new THREE.MeshBasicMaterial({ color: '#bfeaff', transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(this.shardGeo, this.shardMat);
      mesh.scale.setScalar(0.3 + Math.random() * 0.8);
      mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
      mesh.visible = false;
      this.SC.scene.add(mesh);
      this.shards.push({
        mesh,
        seed: i,
        origin: new THREE.Vector3(WINDOW.x - 0.1, WINDOW.y + (Math.random() - 0.5) * 1.6, WINDOW.z + (Math.random() - 0.5) * 1.1),
        velocity: new THREE.Vector3(-0.7 - Math.random() * 2.8, 0.4 + Math.random() * 2.8, (Math.random() - 0.5) * 3)
      });
    }
  }

  makeAgent(index) {
    const root = new THREE.Group();
    root.name = 'fbi-agent-' + (index + 1);
    root.rotation.order = 'YXZ';
    const body = new THREE.Group();
    root.add(body);
    const uniform = new THREE.MeshStandardMaterial({ color: '#202b42', roughness: 0.78 });
    const pants = new THREE.MeshStandardMaterial({ color: '#182234', roughness: 0.85 });
    const skin = new THREE.MeshStandardMaterial({ color: '#d59d79', roughness: 0.9 });
    const gear = new THREE.MeshStandardMaterial({ color: '#30394a', roughness: 0.55, metalness: 0.3 });
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#f1c84c', metalness: 0.55, roughness: 0.32 });
    const add = (parent, geometry, material, position, scale) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      if (scale) mesh.scale.set(...scale);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const joint = (parent, position) => {
      const group = new THREE.Group();
      group.position.set(...position);
      parent.add(group);
      return group;
    };
    add(body, new THREE.CapsuleGeometry(0.22, 0.48, 4, 8), uniform, [0, 0.98, 0], [1, 1, 0.72]);
    add(body, new THREE.SphereGeometry(0.17, 12, 10), skin, [0, 1.58, 0.01]);
    add(body, new THREE.SphereGeometry(0.185, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), gear, [0, 1.61, 0.01]);
    add(body, new THREE.BoxGeometry(0.19, 0.08, 0.035), gear, [0, 1.57, 0.17]);
    add(body, new THREE.BoxGeometry(0.1, 0.11, 0.035), badgeMat, [0.11, 1.15, 0.17]);
    const arms = [];
    const legs = [];
    for (const side of [-1, 1]) {
      const arm = joint(body, [side * 0.3, 1.25, 0]);
      add(arm, new THREE.CapsuleGeometry(0.075, 0.38, 3, 7), uniform, [0, -0.23, 0], [1, 1, 0.82]);
      add(arm, new THREE.SphereGeometry(0.075, 8, 6), skin, [0, -0.5, 0]);
      arms.push({ arm, side });
      const hip = joint(body, [side * 0.12, 0.68, 0]);
      add(hip, new THREE.CapsuleGeometry(0.09, 0.17, 3, 7), pants, [0, -0.165, 0]);
      const knee = joint(hip, [0, -0.33, 0]);
      add(knee, new THREE.CapsuleGeometry(0.08, 0.19, 3, 7), pants, [0, -0.165, 0]);
      add(knee, new THREE.BoxGeometry(0.15, 0.1, 0.25), gear, [0, -0.3, 0.05]);
      legs.push({ hip, knee, side });
    }
    const weapon = joint(body, [0, 1.2, 0.47]);
    add(weapon, new THREE.BoxGeometry(0.075, 0.075, 0.48), gear, [0, 0, 0.18]);
    add(weapon, new THREE.BoxGeometry(0.065, 0.17, 0.08), gear, [0, -0.09, 0.02]);
    root.position.set(WINDOW.x, 0, WINDOW.z);
    root.visible = false;
    this.SC.scene.add(root);
    return { root, body, arms, legs, weapon, uniform, pants, skin, gear, badgeMat, startDelay: 0.4 + index * 0.45, goal: new THREE.Vector3(...AGENT_GOALS[index]), seed: index * 1.7 };
  }

  updateShards(age, dt) {
    const t = age - BREAK_TIME;
    if (this.hole) this.hole.visible = t >= 0;
    if (this.shardMat) this.shardMat.opacity = 0.82 * (1 - clamp01((t - 2.2) / 0.8));
    for (const s of this.shards) {
      s.mesh.visible = t >= 0 && t < 3;
      if (!s.mesh.visible) continue;
      const y = s.origin.y + s.velocity.y * t - 4.9 * t * t;
      const fall = (s.velocity.y + Math.sqrt(s.velocity.y * s.velocity.y + 19.6 * (s.origin.y - 0.03))) / 9.8;
      const flight = Math.min(t, fall);
      s.mesh.position.set(s.origin.x + s.velocity.x * flight, Math.max(0.03, y), s.origin.z + s.velocity.z * flight);
      if (t < fall) {
        s.mesh.rotation.x += dt * (3 + s.seed % 5);
        s.mesh.rotation.y += dt * (2 + s.seed % 7);
      } else s.mesh.rotation.x = -Math.PI / 2;
    }
  }

  updateAgents(age, t) {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const p = age - a.startDelay;
      a.root.visible = p > 0;
      if (p <= 0) continue;

      const leap = clamp01(p / LEAP_TIME);
      const run = clamp01((p - LEAP_TIME - LAND_TIME * 0.6) / RUN_TIME);
      const runEase = smooth01(run);
      const startX = WINDOW.x - 0.22;
      const landX = lerp(startX, a.goal.x, 0.45);
      const landZ = lerp(WINDOW.z, a.goal.z, 0.45);
      const x = leap < 1 ? lerp(startX, landX, leap) : lerp(landX, a.goal.x, runEase);
      const z = leap < 1 ? lerp(WINDOW.z, landZ, leap) : lerp(landZ, a.goal.z, runEase);
      const y = lerp(WINDOW.y - 0.9, 0, leap * leap) + Math.sin(leap * Math.PI) * 0.45;
      a.root.position.set(x, y, z);

      const air = leap < 1 ? Math.sin(leap * Math.PI) : 0;
      const land = Math.sin(clamp01((p - LEAP_TIME) / LAND_TIME) * Math.PI);
      const running = Math.sin(run * Math.PI);
      const aim = smooth01((run - 0.55) / 0.45);
      const stride = Math.sin(run * Math.PI * 6) * running;

      const list = this.CROWD.list;
      const target = list[(i * 5 + 1) % list.length]?.p.root.position;
      const aimYaw = Math.atan2((target?.x ?? 0) - x, (target?.z ?? -6) - z);
      const travelYaw = Math.atan2(a.goal.x - startX, a.goal.z - WINDOW.z);
      a.root.rotation.set(air * 0.45 + running * 0.18, lerpAngle(travelYaw, aimYaw, aim), 0);

      const crouch = Math.max(land * 0.9, aim * 0.35);
      a.body.position.y = -0.66 * (1 - Math.cos(crouch)) + Math.abs(stride) * 0.05 + aim * Math.sin(t * 2.4 + a.seed) * 0.008;

      for (const { hip, knee, side } of a.legs) {
        const swing = stride * side * 0.75;
        hip.rotation.x = -crouch - air * (side > 0 ? 1.25 : 0.35) + swing;
        knee.rotation.x = crouch * 2 + air * 1.3 + Math.max(0, -swing) + running * 0.25;
      }

      const ready = smooth01((p - LEAP_TIME) / 0.5);
      for (const { arm, side } of a.arms) {
        arm.rotation.x = lerp(-0.5 - air * 1.4, -1.45, ready);
        arm.rotation.z = lerp(side * 0.7, -side * 0.5, ready);
      }

      a.weapon.visible = ready > 0.8;
      a.weapon.rotation.x = aim * Math.sin(t * 2 + a.seed) * 0.025;
      a.weapon.rotation.y = aim * Math.sin(t * 1.3 + a.seed) * 0.12;
    }
  }

  updateCrowd(dt, t, age, beat) {
    const step = this.clampStep(dt);
    for (let i = 0; i < this.CROWD.list.length; i++) {
      const m = this.CROWD.list[i], p = m.p;
      if (!p?.root.visible) continue;
      const raise = smooth01((age - 1.5 - (i % 5) * 0.09) / 0.55);
      const target = this.agents[i % this.agents.length]?.root.position;
      if (target) {
        const faceYaw = Math.atan2(target.x - p.root.position.x, target.z - p.root.position.z);
        p.root.rotation.y = lerpAngle(m.fbiYaw ?? p.root.rotation.y, faceYaw, raise);
        p.root.updateMatrixWorld(true);
        p.c.look.set(target.x, 1.55, target.z);
      }
      p.c.stand = 1;
      p.c.groove = 0;
      p.c.step = age < 1.8 ? 0.08 : 0;
      p.c.lean = -0.08 * raise;
      p.c.side = 0;
      p.c.twist = 0;
      p.c.headShake = 0.04 * Math.sin(t * 4 + m.phase0) * raise;
      this.raiseHands(p, raise, t + m.phase0);
      const face = raise > 0.45 ? 'scream' : 'jawdrop';
      if (m.fbiFace !== face) {
        p.express(face, 0);
        m.fbiFace = face;
      }
      p.update(step, t, beat);
    }
  }

  raiseHands(p, raise, phase) {
    p.rest('L');
    p.rest('R');
    if (raise <= 0) return;
    const arc = Math.sin(raise * Math.PI) * 0.3;
    const tremble = Math.sin(phase * 11) * 0.012 * raise;
    for (const [hand, side] of [['L', 1], ['R', -1]]) {
      const x = side * lerp(0.3, 0.46, raise);
      const y = lerp(0.95, 2.02, raise) + tremble;
      const z = lerp(0.05, 0.14, raise) + arc;
      p.reach(hand, p.local(x, y, z), null, null, 'spread');
    }
  }

  onUpdate(dt, t, beat) {
    const age = this.elapsed(t);
    this.updateShards(age, dt);
    this.updateAgents(age, t);
    this.updateCrowd(dt, t, age, beat);
    if (age > 6.2 && !this.gameOver) {
      this.gameOver = true;
      const eyebrow = document.querySelector('.game-over-eyebrow');
      if (eyebrow) eyebrow.textContent = 'FBI RAID';
      this.showGameOver();
    }
  }

  onEnd() {
    if (this.playerWasEnabled) this.PLAYER?.setEnabled(true);
    for (const m of this.CROWD.list) {
      m.fbiFace = '';
      m.fbiYaw = null;
      m.p?.rest('L');
      m.p?.rest('R');
    }
    this.clearScene();
    this.restoreMenu();
  }

  clearScene() {
    for (const a of this.agents) {
      this.SC?.scene?.remove(a.root);
      a.root.traverse(o => {
        if (o.isMesh) o.geometry.dispose();
      });
      [a.uniform, a.pants, a.skin, a.gear, a.badgeMat].forEach(m => m.dispose());
    }
    this.agents.length = 0;
    if (this.hole) {
      this.SC?.scene?.remove(this.hole);
      this.hole.geometry.dispose();
      this.hole.material.dispose();
      this.hole = null;
    }
    for (const s of this.shards) this.SC?.scene?.remove(s.mesh);
    this.shards.length = 0;
    this.shardGeo?.dispose();
    this.shardMat?.dispose();
    this.shardGeo = this.shardMat = null;
  }
}
