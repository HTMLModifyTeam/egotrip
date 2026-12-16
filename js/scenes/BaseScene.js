import { NOW } from '../data/data.js';

export default class BaseScene {
  static MAX_STEP = 0.1;
  static HIDDEN_UI = Object.freeze(['fight', 'endShow', 'nextSong', 'pause', 'hudMode', 'autoMode', 'special', 'finishHint', 'finBar', 'customMenu']);

  constructor() {
    if (new.target === BaseScene) throw new TypeError('BaseScene must be extended');
    this.on = false;
    this.t0 = 0;
  }

  inject(defaults, options) {
    Object.assign(this, { UI: null, SC: null, CROWD: null }, defaults, options);
  }

  canStart() {
    return !this.on && Boolean(this.UI.playing);
  }

  start() {
    if (!this.canStart()) return;
    this.on = true;
    this.t0 = NOW.t;
    this.onStart();
  }

  update(dt, t, beat) {
    if (this.on) this.onUpdate(dt, t, beat);
  }

  end(t = NOW.t) {
    this.onEnd(t);
    this.on = false;
  }

  onStart() { }

  onUpdate() { }

  onEnd() { }

  elapsed(t) {
    return t - this.t0;
  }

  clampStep(dt) {
    return Math.min(dt, BaseScene.MAX_STEP);
  }

  hideUI(extraIds = []) {
    for (const id of [...BaseScene.HIDDEN_UI, ...extraIds]) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    }
    document.getElementById('controls')?.classList.add('off');
    this.hideGameOver();
  }

  setMenu(visible) {
    this.UI.el.customMenu.style.display = visible ? 'flex' : 'none';
  }

  restoreMenu() {
    if (this.UI.playing) this.setMenu(true);
  }

  showGameOver() {
    document.getElementById('gameOver')?.classList.remove('hide');
  }

  hideGameOver() {
    document.getElementById('gameOver')?.classList.add('hide');
  }

  resetCrowdActions() {
    for (const m of this.CROWD.list) {
      m.act = null;
      m.pending = null;
    }
  }

  snapshotCrowd() {
    return this.CROWD.list.map(m => ({
      pos: m.p.root.position.clone(),
      yaw: m.p.root.rotation.y,
      visible: m.p.root.visible
    }));
  }

  discard(objects, disposeMaterials = true) {
    const resources = new Set();
    for (const object of objects) {
      object.traverse(o => {
        if (!(o.isMesh || o.isPoints)) return;
        resources.add(o.geometry);
        if (disposeMaterials) [].concat(o.material).forEach(m => resources.add(m));
      });
      object.removeFromParent();
    }
    resources.forEach(r => r.dispose());
  }
}