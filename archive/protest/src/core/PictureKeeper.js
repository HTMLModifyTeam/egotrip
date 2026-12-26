const SLICE = 262144;
const CPU = { willReadFrequently: true };
const LITERAL = 0x80000000;
const TICK_MS = 150;
const WATCH_MS = 2500;
const PACK_DELAY = 11;
const PACK_RATIO = 0.75;
const PACK_BUDGET = 2;
const COPY_BUDGET = 3000000;
const MAX_AREA = 4300000;
const PROBE_SIZE = 300;
const PRUNE_EVERY = 200;
const DRAW_METHODS = ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData', 'reset'];
const TEXTURE_METHODS = ['texImage2D', 'texSubImage2D'];

function encode(data, out) {
  const n = data.length;
  let size = 0;
  let from = 0;
  let i = 0;
  while (i < n) {
    const value = data[i];
    let j = i + 1;
    while (j < n && data[j] === value) j++;
    const short = j - i < 3;
    if (short && j < n) {
      i = j;
      continue;
    }
    if (short) i = j;
    if (i > from) {
      if (out) {
        out[size] = LITERAL + i - from;
        out.set(data.subarray(from, i), size + 1);
      }
      size += 1 + i - from;
    }
    if (j > i) {
      if (out) {
        out[size] = j - i;
        out[size + 1] = value;
      }
      size += 2;
    }
    i = from = j;
  }
  return size;
}

function pack(data) {
  const size = encode(data);
  if (size > data.length * PACK_RATIO) return null;
  const out = new Uint32Array(size);
  encode(data, out);
  return out;
}

function unpack(chunks, width, height) {
  const data = new Uint32Array(width * height);
  let at = 0;
  for (const chunk of chunks) {
    const end = Math.min(at + SLICE, data.length);
    if (chunk.length === end - at) {
      data.set(chunk, at);
      at = end;
      continue;
    }
    let i = 0;
    while (i < chunk.length) {
      let count = chunk[i++];
      if (count < LITERAL) {
        data.fill(chunk[i++], at, at + count);
      } else {
        count -= LITERAL;
        data.set(chunk.subarray(i, i + count), at);
        i += count;
      }
      at += count;
    }
  }
  return new ImageData(new Uint8ClampedArray(data.buffer), width, height);
}

function findPaintedAlpha({ data }) {
  const n = data.length;
  const step = Math.max(1, Math.floor(n / 388)) * 4;
  for (let i = 3; i < n; i += step) if (data[i] > 127) return i;
  for (let i = 3; i < n; i += 4) if (data[i]) return i;
  return -1;
}

const hasSnapshot = (state) => Boolean(state && !state.off && (state.px || state.zip));

const forget = (state) => {
  state.px = state.zip = null;
};

export default class PictureKeeper {
  #native;
  #probe;
  #desk;
  #canvases = [];
  #due = [];
  #loose = new Set();
  #work = null;
  #beat = 1;
  #timer = 0;
  #usesWebGL = false;

  static install() {
    if (typeof window === 'undefined') return null;
    if (window.__pictures) return window.__pictures;
    if (!window.CanvasRenderingContext2D || !window.HTMLCanvasElement || !window.WeakRef) return null;
    const keeper = new PictureKeeper();
    if (!keeper.#start()) return null;
    window.__pictures = keeper;
    return keeper;
  }

  heal() {
    if (!this.#native) return;
    this.#canvases = this.#canvases.filter((ref) => {
      const canvas = ref.deref();
      if (!canvas) return false;
      this.#restore(canvas);
      return true;
    });
    this.#paintProbe();
  }

  flush(force = false) {
    const rest = [];
    let room = COPY_BUDGET;
    for (const state of this.#due) {
      const canvas = state.cv.deref();
      if (!canvas || state.off || !state.dirty) continue;
      const still = this.#beat - state.seen;
      if (!force && (room < 0 || still < this.#patience(state, canvas))) {
        if (still < 2) state.busy++;
        rest.push(state);
        continue;
      }
      room -= canvas.width * canvas.height;
      state.n++;
      state.busy = 0;
      this.#snapshot(state, canvas);
    }
    this.#due = rest;
  }

  pixels(state) {
    return state.px ?? unpack(state.zip, state.w, state.h);
  }

  list() {
    return this.#canvases.map((ref) => ref.deref()).filter(Boolean);
  }

  #start() {
    const proto = window.CanvasRenderingContext2D.prototype;
    this.#native = {
      getContext: window.HTMLCanvasElement.prototype.getContext,
      getImageData: proto.getImageData,
      putImageData: proto.putImageData,
      fillRect: proto.fillRect,
      drawImage: proto.drawImage,
    };
    this.#probe = this.#createTool(PROBE_SIZE);
    this.#desk = this.#createTool(1, CPU);
    if (!this.#probe || !this.#desk) return false;
    this.#paintProbe();
    this.#patchGetContext();
    this.#patchDrawing();
    this.#patchSize();
    this.#patchGetImageData();
    this.#patchTextures();
    this.#listen();
    return true;
  }

  #createTool(size, options) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return this.#native.getContext.call(canvas, '2d', options);
  }

  #paintProbe() {
    this.#native.fillRect.call(this.#probe, 0, 0, PROBE_SIZE, PROBE_SIZE);
  }

  #read(state, canvas, x, y, width, height) {
    const { getImageData, drawImage } = this.#native;
    if (state.cpu) return getImageData.call(state.c.deref(), x, y, width, height);
    const desk = this.#desk;
    desk.canvas.width = width;
    desk.canvas.height = height;
    drawImage.call(desk, canvas, x, y, width, height, 0, 0, width, height);
    const image = getImageData.call(desk, 0, 0, width, height);
    desk.canvas.width = desk.canvas.height = 1;
    return image;
  }

  #isBlank(state, canvas) {
    try {
      return !this.#read(state, canvas, state.at % state.w, Math.floor(state.at / state.w), 1, 1).data[3];
    } catch {
      return false;
    }
  }

  #wasWiped() {
    if (this.#native.getImageData.call(this.#probe, 9, 9, 1, 1).data[3]) return false;
    this.#paintProbe();
    return true;
  }

  #snapshot(state, canvas) {
    state.dirty = false;
    const { width, height } = canvas;
    if (!width || !height || width * height > MAX_AREA) {
      forget(state);
      return;
    }
    let image;
    try {
      image = this.#read(state, canvas, 0, 0, width, height);
    } catch {
      forget(state);
      state.off = true;
      this.#desk = this.#createTool(1, CPU);
      return;
    }
    const alpha = findPaintedAlpha(image);
    if (alpha < 0 && hasSnapshot(state) && this.#wasWiped()) {
      this.heal();
      return;
    }
    forget(state);
    if (alpha < 0) return;
    Object.assign(state, { px: image, at: (alpha - 3) / 4, w: width, h: height, born: this.#beat });
    if (!state.hard) this.#loose.add(state);
  }

  #restore(canvas) {
    const state = canvas.__pic;
    const context = state.c.deref();
    if (!context || !hasSnapshot(state) || canvas.width !== state.w || canvas.height !== state.h) return;
    try {
      const lost = state.dirty ? findPaintedAlpha(this.#read(state, canvas, 0, 0, state.w, state.h)) < 0 : this.#isBlank(state, canvas);
      if (lost) this.#native.putImageData.call(context, this.pixels(state), 0, 0);
    } catch (error) {
      console.warn('PictureKeeper: restore failed', error);
    }
  }

  #patience(state, canvas) {
    if (!state.n && !canvas.isConnected) return 1;
    if (state.busy > 40) return 12;
    return Math.min(3 + state.n * 2, 20);
  }

  #tick() {
    this.#beat++;
    this.flush();
    this.#compress();
    if (!this.#due.length && !this.#loose.size && !this.#work) {
      clearInterval(this.#timer);
      this.#timer = 0;
    }
  }

  #nextJob() {
    for (const state of this.#loose) {
      if (!state.px || !state.cv.deref()) {
        this.#loose.delete(state);
        continue;
      }
      if (this.#beat - state.born <= PACK_DELAY) continue;
      this.#loose.delete(state);
      return { state, px: state.px, data: new Uint32Array(state.px.data.buffer), at: 0, chunks: [], size: 0 };
    }
    return null;
  }

  #compress() {
    let room = PACK_BUDGET;
    while (room > 0) {
      this.#work ??= this.#nextJob();
      const job = this.#work;
      if (!job) return;
      if (job.state.px !== job.px) {
        this.#work = null;
        continue;
      }
      const slice = job.data.subarray(job.at, job.at + SLICE);
      const chunk = pack(slice) ?? slice.slice();
      job.chunks.push(chunk);
      job.size += chunk.length;
      job.at += SLICE;
      room -= Math.max(0.1, slice.length / SLICE);
      if (job.at < job.data.length) continue;
      if (job.size < job.data.length * PACK_RATIO) {
        job.state.zip = job.chunks;
        job.state.px = null;
      } else job.state.hard = true;
      this.#work = null;
    }
  }

  #touch(state) {
    state.seen = this.#beat;
    if (state.dirty) return;
    state.dirty = true;
    this.#due.push(state);
    this.#timer ||= setInterval(() => this.#tick(), TICK_MS);
  }

  #register(canvas, context) {
    const attributes = context.getContextAttributes?.();
    canvas.__pic = context.__pic = {
      cv: new WeakRef(canvas),
      c: new WeakRef(context),
      cpu: Boolean(attributes?.willReadFrequently),
      px: null,
      zip: null,
      at: 0,
      w: 0,
      h: 0,
      born: 0,
      n: 0,
      seen: 0,
      busy: 0,
      dirty: false,
      off: false,
      hard: false,
    };
    this.#canvases.push(new WeakRef(canvas));
    if (this.#canvases.length % PRUNE_EVERY === 0) {
      this.#canvases = this.#canvases.filter((ref) => ref.deref());
    }
  }

  #patchGetContext() {
    const keeper = this;
    const { getContext } = this.#native;
    window.HTMLCanvasElement.prototype.getContext = function (...args) {
      const [type, options] = args;
      if (type !== '2d') {
        if (/webgl/.test(type)) keeper.#usesWebGL = true;
        return getContext.apply(this, args);
      }
      if (this.__pic) return getContext.apply(this, args);
      const context = options || this.isConnected ? getContext.apply(this, args) : getContext.call(this, type, CPU);
      if (context) keeper.#register(this, context);
      return context;
    };
  }

  #patchDrawing() {
    const keeper = this;
    const proto = window.CanvasRenderingContext2D.prototype;
    for (const name of DRAW_METHODS) {
      const original = proto[name];
      if (!original) continue;
      proto[name] = function (...args) {
        const state = this.__pic;
        if (state && !state.off) keeper.#touch(state);
        return original.apply(this, args);
      };
    }
  }

  #patchSize() {
    const proto = window.HTMLCanvasElement.prototype;
    for (const name of ['width', 'height']) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, name);
      if (!descriptor?.set) continue;
      Object.defineProperty(proto, name, {
        configurable: true,
        enumerable: descriptor.enumerable,
        get: descriptor.get,
        set(value) {
          descriptor.set.call(this, value);
          if (this.__pic) forget(this.__pic);
        },
      });
    }
  }

  #patchGetImageData() {
    const keeper = this;
    const { getImageData } = this.#native;
    window.CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      const [x, y, width, height] = args;
      const state = this.__pic;
      const cached = args.length === 4 && hasSnapshot(state) && !state.dirty && !x && !y && width === state.w && height === state.h && keeper.#isBlank(state, this.canvas);
      if (!cached) return getImageData.apply(this, args);
      return state.px ? new ImageData(new Uint8ClampedArray(state.px.data), width, height) : keeper.pixels(state);
    };
  }

  #patchTextures() {
    const keeper = this;
    for (const context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!context) continue;
      for (const name of TEXTURE_METHODS) {
        const original = context.prototype[name];
        context.prototype[name] = function (...args) {
          const last = args.length - 1;
          const canvas = args[last];
          const state = canvas?.__pic;
          if (hasSnapshot(state) && !state.dirty && keeper.#isBlank(state, canvas)) {
            args[last] = keeper.pixels(state);
          }
          return original.apply(this, args);
        };
      }
    }
  }

  #listen() {
    const heal = () => this.heal();
    const look = () => {
      if (!document.hidden && this.#wasWiped()) this.heal();
    };
    window.addEventListener('webglcontextrestored', () => {
      this.heal();
      setTimeout(look, 1000);
    }, true);
    window.addEventListener('contextrestored', heal, true);
    window.addEventListener('pageshow', look);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flush(true);
      else look();
    });
    setInterval(() => {
      if (!this.#usesWebGL) look();
    }, WATCH_MS);
  }
}