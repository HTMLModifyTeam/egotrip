import { Vector3, Euler, MathUtils } from 'three';

const KEY_DIRECTIONS = Object.freeze({
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'up',
  ShiftLeft: 'down',
  ShiftRight: 'down'
});

const DIRECTION_VECTORS = Object.freeze({
  forward: [0, 0, -1],
  back: [0, 0, 1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0]
});

export default class ControllablePlayer {
  constructor({ SC, speed = 3.8, bounds = { x: 8, zMin: -12, zMax: 4 } }) {
    this.SC = SC;
    this.speed = speed;
    this.bounds = bounds;
    this.enabled = false;
    this.noclip = false;
    this.keys = new Set();
    this.buttons = new Set();
    this.anchor = new Vector3();
    this.offset = new Vector3();
    this.direction = new Vector3();
    this.forward = new Vector3();
    this.lookEuler = new Euler(0, 0, 0, 'YXZ');
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookPointerId = null;
    this.lookCanvas = null;
    this.previousCursor = '';
    this.lookSensitivity = 0.0025;
    this.pad = document.getElementById('playerPad');

    window.addEventListener('keydown', event => this.#onKeyDown(event), true);
    window.addEventListener('keyup', event => this.#onKeyUp(event), true);
    window.addEventListener('blur', () => this.#clearInput());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#clearInput();
    });

    this.pad?.querySelectorAll('[data-player-dir]').forEach(button => {
      const dir = button.dataset.playerDir;
      button.addEventListener('pointerdown', event => {
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        this.buttons.add(dir);
      });
      const release = event => {
        event.preventDefault();
        this.buttons.delete(dir);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.#clearInput();
    if (this.enabled && this.SC.camera) {
      this.anchor.copy(this.SC.camera.position);
      this.offset.set(0, 0, 0);
      this.#readCameraLook();
      this.#bindLook();
    } else this.#unbindLook();
    if (this.pad) this.pad.hidden = !this.enabled;
    return this.enabled;
  }

  setNoclip(enabled) {
    this.noclip = Boolean(enabled);
    this.#clearInput();
    this.pad?.querySelectorAll('[data-player-dir="up"], [data-player-dir="down"]').forEach(button => {
      button.hidden = !this.noclip;
    });
    return this.noclip;
  }

  capturePose() {
    if (!this.SC.camera) return null;
    return {
      position: this.SC.camera.position.clone(),
      quaternion: this.SC.camera.quaternion.clone()
    };
  }

  setPose({ position, quaternion, lookAt } = {}) {
    const camera = this.SC.camera;
    if (!camera) return;
    if (position) camera.position.copy(position);
    if (quaternion) camera.quaternion.copy(quaternion);
    if (lookAt) camera.lookAt(lookAt);
    this.anchor.copy(camera.position);
    this.offset.set(0, 0, 0);
    this.#readCameraLook();
  }

  update(dt) {
    if (!this.enabled || !this.SC.camera || dt <= 0) return;

    const active = new Set([...this.keys, ...this.buttons]);
    this.direction.set(0, 0, 0);
    for (const dir of active) {
      if ((dir === 'up' || dir === 'down') && !this.noclip) continue;
      const [x, y, z] = DIRECTION_VECTORS[dir] || [0, 0, 0];
      this.direction.x += x;
      this.direction.y += y;
      this.direction.z += z;
    }
    if (this.direction.lengthSq() === 0) return;

    const localX = this.direction.x;
    const localY = this.direction.y;
    const localZ = this.direction.z;
    const cos = Math.cos(this.lookYaw);
    const sin = Math.sin(this.lookYaw);
    if (this.noclip) {
      this.forward.set(0, 0, -1).applyQuaternion(this.SC.camera.quaternion);
      this.direction.copy(this.forward).multiplyScalar(-localZ);
      this.direction.x += localX * cos;
      this.direction.z += -localX * sin;
      this.direction.y += localY;
      this.direction.normalize().multiplyScalar(this.speed * Math.min(dt, 0.05));
      this.offset.add(this.direction);
    } else {
      this.direction.set(localX * cos + localZ * sin, 0, -localX * sin + localZ * cos).normalize().multiplyScalar(this.speed * Math.min(dt, 0.05));
      this.offset.x = MathUtils.clamp(this.offset.x + this.direction.x, -this.bounds.x, this.bounds.x);
      this.offset.z = MathUtils.clamp(this.offset.z + this.direction.z, this.bounds.zMin, this.bounds.zMax);
    }
    this.SC.camera.position.copy(this.anchor).add(this.offset);
  }

  #readCameraLook() {
    this.forward.set(0, 0, -1).applyQuaternion(this.SC.camera.quaternion);
    this.lookYaw = Math.atan2(-this.forward.x, -this.forward.z);
    this.lookPitch = Math.asin(MathUtils.clamp(this.forward.y, -1, 1));
  }

  #applyCameraLook() {
    this.lookEuler.set(this.lookPitch, this.lookYaw, 0);
    this.SC.camera.quaternion.setFromEuler(this.lookEuler);
  }

  #bindLook() {
    const canvas = this.SC.renderer?.domElement;
    if (!canvas || this.lookCanvas === canvas) return;
    this.#unbindLook();
    this.lookCanvas = canvas;
    this.previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', this.#onLookStart);
    canvas.addEventListener('pointermove', this.#onLookMove);
    canvas.addEventListener('pointerup', this.#onLookEnd);
    canvas.addEventListener('pointercancel', this.#onLookEnd);
    canvas.addEventListener('lostpointercapture', this.#onLookEnd);
  }

  #unbindLook() {
    if (!this.lookCanvas) return;
    this.lookCanvas.removeEventListener('pointerdown', this.#onLookStart);
    this.lookCanvas.removeEventListener('pointermove', this.#onLookMove);
    this.lookCanvas.removeEventListener('pointerup', this.#onLookEnd);
    this.lookCanvas.removeEventListener('pointercancel', this.#onLookEnd);
    this.lookCanvas.removeEventListener('lostpointercapture', this.#onLookEnd);
    this.lookCanvas.style.cursor = this.previousCursor;
    this.lookCanvas = null;
    this.lookPointerId = null;
  }

  #onLookStart = event => {
    if (!this.enabled || event.pointerType !== 'mouse' || event.button !== 0) return;
    event.preventDefault();
    this.lookPointerId = event.pointerId;
    this.lookCanvas.style.cursor = 'grabbing';
    this.lookCanvas.setPointerCapture(event.pointerId);
  };

  #onLookMove = event => {
    if (!this.enabled || event.pointerId !== this.lookPointerId) return;
    event.preventDefault();
    this.lookYaw -= event.movementX * this.lookSensitivity;
    this.lookPitch = MathUtils.clamp(this.lookPitch - event.movementY * this.lookSensitivity, -1.45, 1.45);
    this.#applyCameraLook();
  };

  #onLookEnd = event => {
    if (event.pointerId !== this.lookPointerId) return;
    this.lookPointerId = null;
    if (this.lookCanvas) this.lookCanvas.style.cursor = 'grab';
  };

  #onKeyDown(event) {
    const dir = KEY_DIRECTIONS[event.code];
    if (!this.enabled || !dir || ((dir === 'up' || dir === 'down') && !this.noclip)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.keys.add(dir);
  }

  #onKeyUp(event) {
    const dir = KEY_DIRECTIONS[event.code];
    if (!dir) return;
    this.keys.delete(dir);
    if (this.enabled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  #clearInput() {
    this.keys.clear();
    this.buttons.clear();
  }
}
