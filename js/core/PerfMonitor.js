export default class PerfMonitor {
  static STORAGE_KEY = 'egotrip.perf';
  static MAX_LEVEL = 3;
  static SAMPLE_WINDOW = 3;
  static MAX_SAMPLE_DT = 1;
  static STALL_DT = 0.1;
  static STALL_LIMIT = 3;
  static SLOW_AVG_DT = 0.026;
  static VERY_SLOW_AVG_DT = 0.045;
  static LEVELS = Object.freeze([
    Object.freeze({ maxPixelRatio: 1.75, shadowEvery: 2 }),
    Object.freeze({ maxPixelRatio: 1.4, shadowEvery: 3 }),
    Object.freeze({ maxPixelRatio: 1.15, shadowEvery: 5 }),
    Object.freeze({ maxPixelRatio: 1, shadowEvery: 8 })
  ]);

  level = 0;
  shadowEvery = PerfMonitor.LEVELS[0].shadowEvery;

  #game;
  #scene;
  #elapsed = 0;
  #frames = 0;
  #stalls = 0;
  #skipNext = false;

  constructor(game, scene) {
    this.#game = game;
    this.#scene = scene;
    document.addEventListener('visibilitychange', () => {
      this.#skipNext = true;
    });
  }

  tick(rawDt) {
    if (this.#shouldIgnore(rawDt)) {
      this.#resetSamples();
      this.#skipNext = false;
      return;
    }

    const { MAX_SAMPLE_DT, STALL_DT, SAMPLE_WINDOW } = PerfMonitor;
    this.#elapsed += Math.min(rawDt, MAX_SAMPLE_DT);
    this.#frames++;
    if (rawDt > STALL_DT) this.#stalls++;
    if (this.#elapsed < SAMPLE_WINDOW) return;

    const avgDt = this.#elapsed / this.#frames;
    const stalls = this.#stalls;
    this.#resetSamples();
    this.#evaluate(avgDt, stalls);
  }

  apply() {
    const { maxPixelRatio, shadowEvery } = PerfMonitor.LEVELS[this.level];
    const dpr = window.devicePixelRatio || 1;
    const { renderer, W, H } = this.#scene;
    renderer.setPixelRatio(Math.min(dpr, maxPixelRatio));
    renderer.setSize(W, H, false);
    this.shadowEvery = shadowEvery;
  }

  restore() {
    const saved = this.#readSavedLevel();
    if (saved < 1 || saved > PerfMonitor.MAX_LEVEL) return;
    this.level = saved;
    this.apply();
  }

  #shouldIgnore(rawDt) {
    return (this.#game.state !== 'play' || document.hidden || rawDt <= 0 || this.#skipNext);
  }

  #resetSamples() {
    this.#elapsed = 0;
    this.#frames = 0;
    this.#stalls = 0;
  }

  #evaluate(avgDt, stalls) {
    const { SLOW_AVG_DT, VERY_SLOW_AVG_DT, STALL_LIMIT, MAX_LEVEL } = PerfMonitor;
    const isSlow = avgDt > SLOW_AVG_DT || stalls >= STALL_LIMIT;
    if (!isSlow || this.level >= MAX_LEVEL) return;

    const step = avgDt > VERY_SLOW_AVG_DT ? 2 : 1;
    this.level = Math.min(MAX_LEVEL, this.level + step);
    this.apply();
    this.#saveLevel();
  }

  #readSavedLevel() {
    try {
      return Math.round(Number(sessionStorage.getItem(PerfMonitor.STORAGE_KEY)));
    } catch { return 0; }
  }

  #saveLevel() {
    try {
      sessionStorage.setItem(PerfMonitor.STORAGE_KEY, String(this.level));
    } catch { }
  }
}