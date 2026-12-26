import * as THREE from 'three';
import { lambert } from './helpers.js';

const EYE = 1.6, SPEED = 3.6;
const KEYS = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** First-person player with visible arms. PC: WASD + mouse drag. Phone: joystick + swipe. */
export default class Player {
  constructor(scene, camera, element) {
    this.camera = camera;
    this.active = false;
    this.position = new THREE.Vector3(0, EYE, 4);
    this.yaw = 0; // 0 looks toward the committee building
    this.pitch = 0;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.walk = 0;
    scene.add(camera); // the arms are children of the camera
    this.arms = [-1, 1].map(side => {
      const arm = new THREE.Group();
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .36, 4, 10), lambert('#2f5bd8'));
      sleeve.rotation.x = Math.PI / 2;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.07, 14, 10), lambert('#f1c7a3'));
      hand.position.z = -.28;
      hand.scale.set(1, .85, 1.15);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .05, 3, 8), lambert('#f1c7a3'));
      thumb.position.set(-side * .055, .035, -.29);
      thumb.rotation.x = Math.PI / 2.6;
      arm.add(sleeve, hand, thumb);
      arm.rotation.set(.3, side * .2, 0);
      arm.visible = false;
      camera.add(arm);
      return { side, arm };
    });
    addEventListener('keydown', e => { if (KEYS[e.code] && this.active) { this.keys.add(e.code); e.preventDefault(); } });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.bindLook(element);
    this.bindStick(document.getElementById('joystick'), document.getElementById('joystick-knob'));
  }

  bindLook(element) {
    let id = null, x = 0, y = 0;
    element.addEventListener('pointerdown', e => { if (id === null) { id = e.pointerId; x = e.clientX; y = e.clientY; } });
    element.addEventListener('pointermove', e => {
      if (e.pointerId !== id || !this.active) return;
      this.yaw -= (e.clientX - x) * .005;
      this.pitch = THREE.MathUtils.clamp(this.pitch - (e.clientY - y) * .004, -1, 1);
      x = e.clientX; y = e.clientY;
    });
    for (const n of ['pointerup', 'pointercancel']) element.addEventListener(n, e => { if (e.pointerId === id) id = null; });
  }

  bindStick(base, knob) {
    this.base = base;
    if (!base) return;
    let id = null;
    const move = e => {
      const r = base.getBoundingClientRect(), max = r.width / 2;
      let x = e.clientX - r.left - max, y = e.clientY - r.top - max;
      const k = Math.min(1, max / (Math.hypot(x, y) || 1));
      x *= k; y *= k;
      this.stick.x = x / max; this.stick.y = -y / max;
      knob.style.transform = `translate(${x}px, ${y}px)`;
    };
    this.releaseStick = () => { id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    base.addEventListener('pointerdown', e => { id = e.pointerId; base.setPointerCapture(id); move(e); });
    base.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) base.addEventListener(n, this.releaseStick);
  }

  setActive(on) {
    this.active = on;
    this.keys.clear();
    this.releaseStick?.();
    if (this.base) this.base.hidden = !on;
    for (const { arm } of this.arms) arm.visible = on;
  }

  update(dt, people = []) {
    if (!this.active) return;
    let x = this.stick.x, f = this.stick.y;
    for (const code of this.keys) { x += KEYS[code][0]; f += KEYS[code][1]; }
    const length = Math.max(1, Math.hypot(x, f));
    x /= length; f /= length;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), p = this.position;
    p.x += (x * cos - f * sin) * SPEED * dt;
    p.z += (-x * sin - f * cos) * SPEED * dt;
    for (const other of people) { // do not walk through protesters
      const q = other.root.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
      if (d > .001 && d < .6) { p.x = q.x + dx / d * .6; p.z = q.z + dz / d * .6; }
    }
    // stay on the street: barrier in front, buildings at the sides and across the road
    p.z = THREE.MathUtils.clamp(p.z, -4.3, 16);
    const side = p.z < 3.2 ? 11.3 : 28;
    p.x = THREE.MathUtils.clamp(p.x, -side, side);

    const moving = Math.hypot(x, f);
    this.walk += dt * moving * 9;
    this.camera.position.set(p.x, EYE + Math.sin(this.walk * 2) * .025 * moving, p.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // keep both arms on screen, also on a narrow phone
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * .55 * this.camera.aspect;
    for (const { side: s, arm } of this.arms) {
      const swing = Math.sin(this.walk + (s > 0 ? Math.PI : 0)) * moving;
      arm.position.set(s * Math.min(.33, half * .7), -.27 + Math.abs(swing) * .025, -.5 + swing * .07);
    }
  }
}