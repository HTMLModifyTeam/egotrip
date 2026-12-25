import * as THREE from 'three';
const { clamp } = THREE.MathUtils;

export default class CameraRig {
  constructor(element) {
    this.camera = new THREE.PerspectiveCamera(45, 1, .1, 320);
    this.angle = 1.95;
    this.distance = 13;
    this.height = 5;
    const pointers = new Map(), zoom = d => this.distance = clamp(this.distance + d, 6, 40);
    const gap = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    element.style.touchAction = 'none';
    element.addEventListener('pointerdown', e => {
      element.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
    });
    element.addEventListener('pointermove', e => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const before = pointers.size === 2 ? gap() : 0;
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) return zoom((before - gap()) * .04);
      this.angle -= (e.clientX - prev.clientX) * .005;
      this.height = clamp(this.height + (e.clientY - prev.clientY) * .06, 2, 30); // drag down to look from above
    });
  
    for (const n of ['pointerup', 'pointercancel']) element.addEventListener(n, e => pointers.delete(e.pointerId));
    element.addEventListener('wheel', e => {
      e.preventDefault();
      zoom(e.deltaY * .012);
    }, { passive: false });
  }

  resize(w, h) {
    const c = this.camera;
    c.aspect = w / h;
    c.fov = c.aspect < 1 ? 70 : 45;
    c.updateProjectionMatrix();
  }

  update() {
    this.camera.position.set(Math.sin(this.angle) * this.distance, this.height, Math.cos(this.angle) * this.distance + 1);
    this.camera.lookAt(0, 1.4, 0);
  }
}