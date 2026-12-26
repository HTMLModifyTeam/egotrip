export default class SoundFX {
  constructor() {
    this.ac = null;
    this.on = false;
    this.last = {};
  }

  env(node, t, a, d, v) {
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(.001, t + d);
    node.connect(g).connect(this.out);
  }

  filter(type, f, q) {
    const b = this.ac.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  burst(type, f, d, v, f2) {
    const s = this.ac.createBufferSource(), b = this.filter(type, f, 1), t = this.ac.currentTime;
    s.buffer = this.noise;
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    s.connect(b);
    this.env(b, t, .01, d, v);
    s.start(t, Math.random());
    s.stop(t + d);
  }

  ready(key, gap) {
    if (!this.on) return false;
    const t = this.ac.currentTime;
    if (t - (this.last[key] || 0) < gap) return false;
    this.last[key] = t;
    return true;
  }

  boo() {
    if (!this.ready('b', .2)) return;
    const t = this.ac.currentTime,
      d = 1.2 + Math.random(),
      f = 110 + Math.random() * 130,
      mix = this.filter('lowpass', 650, 3);
    this.env(mix, t, .25, d, .09);
    for (const k of [1, 1.012]) {
      const o = this.ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * k, t);
      o.frequency.linearRampToValueAtTime(f * k * .82, t + d);
      o.connect(mix);
      o.start(t);
      o.stop(t + d);
    }
  }

  // the official's furious "quiet!": three harsh barks, plus a spoken line where the browser has a Korean voice
  angry(line = '조용히 하세요!', opt = {}) {
    if (!this.on) return;
    const t = this.ac.currentTime;
    if (!opt.noSound) {
      [[0, 230], [.19, 260], [.38, 330]].forEach(([at, f]) => {
        const o = this.ac.createOscillator(),
          mix = this.filter('bandpass', 900, 1.2),
          s = t + at;
        o.type = 'square';
        o.frequency.setValueAtTime(f, s);
        o.frequency.exponentialRampToValueAtTime(f * .6, s + .17);
        o.connect(mix);
        this.env(mix, s, .015, .18, .5);
        o.start(s);
        o.stop(s + .2);
      });
    }

    if (window.speechSynthesis) {
      const say = new SpeechSynthesisUtterance(line);
      Object.assign(say, {
        lang: 'ko-KR',
        pitch: opt.pitch ?? .6,
        rate: opt.rate ?? 1.25,
        volume: opt.vol ?? 1
      });
      // the neighbor (noSound) must not cut off the official mid-sentence
      if (opt.noSound && speechSynthesis.speaking) return;
      speechSynthesis.cancel();
      speechSynthesis.speak(say);
    }
  }

  whoosh() {
    if (this.ready('w', .08)) this.burst('bandpass', 500, .3, .25, 2200);
  }

  thud() {
    if (this.ready('t', .05)) this.burst('lowpass', 300 + Math.random() * 900, .18, .6);
  }

  // prologue typing: its own small context, so it works while the game sound is still off
  typingBlocked() {
    if (!this.typeAc) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ac = this.typeAc = new AC(), length = Math.floor(ac.sampleRate * .03);
      this.tick = ac.createBuffer(1, length, ac.sampleRate);
      const data = this.tick.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
    }
    return this.typeAc.state !== 'running';
  }

  unlockTyping() {
    this.typeAc?.resume();
  }

  typeKey(char) {
    const ac = this.typeAc;
    if (!ac || ac.state !== 'running' || char === '\n') return;
    const t = ac.currentTime, space = char === ' ';
    const click = ac.createBufferSource(), filter = ac.createBiquadFilter(), loud = ac.createGain();
    click.buffer = this.tick;
    filter.type = 'bandpass';
    filter.frequency.value = (space ? 900 : 2200) + Math.random() * 1200; // each key sounds a little different
    loud.gain.value = .5 + Math.random() * .3;
    click.connect(filter).connect(loud).connect(ac.destination);
    click.start(t);
    const thump = ac.createOscillator(), soft = ac.createGain();
    thump.frequency.value = (space ? 90 : 150) + Math.random() * 40;
    soft.gain.setValueAtTime(.12, t);
    soft.gain.exponentialRampToValueAtTime(.001, t + .04);
    thump.connect(soft).connect(ac.destination);
    thump.start(t);
    thump.stop(t + .05);
  }

  stopTyping() {
    this.typeAc?.close();
    this.typeAc = null;
  }

  start() {
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
    this.out = ac.createDynamicsCompressor();
    this.out.connect(ac.destination);
    this.noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const a = this.noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = this.noise;
    s.loop = true;
    g.gain.value = .05;
    s.connect(this.filter('bandpass', 450, .8)).connect(g).connect(this.out);
    s.start();
    document.addEventListener('visibilitychange', () => this.on && (document.hidden ? ac.suspend() : ac.resume()));
  }

  toggle() {
    if (!this.ac) this.start();
    this.on = !this.on;
    if (this.on) this.ac.resume();
    else {
      this.ac.suspend();
      window.speechSynthesis?.cancel();
    }
    return this.on;
  }
}