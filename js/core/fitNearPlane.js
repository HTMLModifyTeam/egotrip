export function fitNearPlane(renderer, opts) {
  if (!renderer || renderer.__nearFit) return renderer;
  const options = opts || {};
  const KEEP = options.keep || 0.8,
    MARGIN = 0.08,
    LEAF = 16,
    MAX_TRIS = 3000000;
  const state = renderer.__nearFit = {
    last: 0,
    on: true
  };
  state.of = c => cams.get(c);

  const PN = new Float64Array(5);
  const PL = new Float64Array(20);
  const CA = new Float64Array(64);
  const CB = new Float64Array(64);
  const CV = new Float64Array(24);

  const M = new Float64Array(16);
  const MI = new Float64Array(16);
  const P0 = new Float64Array(16);

  const trees = new WeakMap(),
    itrees = new WeakMap(),
    cams = new WeakMap();
  let best = Infinity;

  const versionOf = pos => pos.isInterleavedBufferAttribute ? pos.data.version : pos.version;
  const maxScaleSq = (a, q = 0) => Math.max(
    a[q] * a[q] + a[q + 1] * a[q + 1] + a[q + 2] * a[q + 2],
    a[q + 4] * a[q + 4] + a[q + 5] * a[q + 5] + a[q + 6] * a[q + 6],
    a[q + 8] * a[q + 8] + a[q + 9] * a[q + 9] + a[q + 10] * a[q + 10]
  );
  const later = cb => window.requestIdleCallback
    ? requestIdleCallback(cb, { timeout: 60 })
    : setTimeout(cb, 16);

  function putPoint(k, m, x, y, z) {
    CA[3 * k] = m[0] * x + m[4] * y + m[8] * z + m[12];
    CA[3 * k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    CA[3 * k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }

  function putVertex(k, m, pos, v) {
    putPoint(k, m, pos.getX(v), pos.getY(v), pos.getZ(v));
  }

  function mulInto(o, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4],
        b1 = b[c * 4 + 1],
        b2 = b[c * 4 + 2],
        b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
  }
  const PP = new Float64Array(16);

  function planes(P) {
    PP.set(P);
    const k = 1 + MARGIN,
      w = [P[3], P[7], P[11], P[15]],
      x = [P[0], P[4], P[8], P[12]],
      y = [P[1], P[5], P[9], P[13]];
    for (let i = 0; i < 4; i++) {
      PL[i] = k * w[i] + x[i];
      PL[4 + i] = k * w[i] - x[i];
      PL[8 + i] = k * w[i] + y[i];
      PL[12 + i] = k * w[i] - y[i];
    }
    PL[16] = 0;
    PL[17] = 0;
    PL[18] = -1;
    PL[19] = -1e-6;
    for (let p = 0; p < 5; p++) PN[p] = Math.sqrt(PL[4 * p] * PL[4 * p] + PL[4 * p + 1] * PL[4 * p + 1] + PL[4 * p + 2] * PL[4 * p + 2]);
  }
  function sphereMay(V, x, y, z, r) {
    const vx = V[0] * x + V[4] * y + V[8] * z + V[12],
      vy = V[1] * x + V[5] * y + V[9] * z + V[13],
      vz = V[2] * x + V[6] * y + V[10] * z + V[14];
    if (-vz - r >= best) return false;
    for (let p = 0; p < 16; p += 4)
      if (PL[p] * vx + PL[p + 1] * vy + PL[p + 2] * vz + PL[p + 3] < -r * PN[p >> 2]) return false;
    return true;
  }

  function clipMin(n) {
    let src = CA,
      dst = CB;
    for (let p = 0; p < 20; p += 4) {
      const a = PL[p],
        b = PL[p + 1],
        c = PL[p + 2],
        e = PL[p + 3];
      let m = 0,
        j = 3 * (n - 1);
      let px = src[j],
        py = src[j + 1],
        pz = src[j + 2],
        pd = a * px + b * py + c * pz + e;
      for (let i = 0; i < n; i++) {
        const x = src[3 * i],
          y = src[3 * i + 1],
          z = src[3 * i + 2],
          d = a * x + b * y + c * z + e;
        if ((d >= 0) !== (pd >= 0)) {
          const t = pd / (pd - d);
          dst[3 * m] = px + (x - px) * t;
          dst[3 * m + 1] = py + (y - py) * t;
          dst[3 * m + 2] = pz + (z - pz) * t;
          m++;
        }
        if (d >= 0) {
          dst[3 * m] = x;
          dst[3 * m + 1] = y;
          dst[3 * m + 2] = z;
          m++;
        }
        px = x;
        py = y;
        pz = z;
        pd = d;
      }
      n = m;
      if (!n) return Infinity;
      const t = src;
      src = dst;
      dst = t;
    }
    let r = Infinity;
    for (let i = 0; i < n; i++) {
      const d = -src[3 * i + 2];
      if (d < r) r = d;
    }
    return r;
  }
  const FACES = [0, 2, 6, 4, 1, 3, 7, 5, 0, 1, 5, 4, 2, 3, 7, 6, 0, 1, 3, 2, 4, 5, 7, 6];
  function boxMin(m, b, o) {
    let all = true,
      dmin = Infinity;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? b[o + 3] : b[o],
        y = i & 2 ? b[o + 4] : b[o + 1],
        z = i & 4 ? b[o + 5] : b[o + 2];
      const vx = m[0] * x + m[4] * y + m[8] * z + m[12],
        vy = m[1] * x + m[5] * y + m[9] * z + m[13],
        vz = m[2] * x + m[6] * y + m[10] * z + m[14];
      CV[3 * i] = vx;
      CV[3 * i + 1] = vy;
      CV[3 * i + 2] = vz;
      if (-vz < dmin) dmin = -vz;
    }
    if (dmin >= best) return Infinity;
    for (let p = 0; p < 20; p += 4) {
      let inside = 0;
      for (let i = 0; i < 8; i++)
        if (PL[p] * CV[3 * i] + PL[p + 1] * CV[3 * i + 1] + PL[p + 2] * CV[3 * i + 2] + PL[p + 3] >= 0) inside++;
      if (!inside) return Infinity;
      if (inside < 8) all = false;
    }
    if (all) return dmin;
    if (dmin > 0) {
      const dx = CV[21] - CV[0],
        dy = CV[22] - CV[1],
        dz = CV[23] - CV[2];
      if (dx * dx + dy * dy + dz * dz < 0.0625 * dmin * dmin) return dmin;
    }
    const ox = CV[0],
      oy = CV[1],
      oz = CV[2];
    const ax = CV[3] - ox,
      ay = CV[4] - oy,
      az = CV[5] - oz,
      bx = CV[6] - ox,
      by = CV[7] - oy,
      bz = CV[8] - oz,
      cx = CV[12] - ox,
      cy = CV[13] - oy,
      cz = CV[14] - oz;
    const nx = by * cz - bz * cy,
      ny = bz * cx - bx * cz,
      nz = bx * cy - by * cx,
      vol = ax * nx + ay * ny + az * nz;
    if (Math.abs(vol) > 1e-12) {
      const px = -ox,
        py = -oy,
        pz = -oz;
      const u = (px * nx + py * ny + pz * nz) / vol;
      const v = (ax * (py * cz - pz * cy) + ay * (pz * cx - px * cz) + az * (px * cy - py * cx)) / vol;
      const w = (ax * (by * pz - bz * py) + ay * (bz * px - bx * pz) + az * (bx * py - by * px)) / vol;
      if (u > -1e-3 && u < 1.001 && v > -1e-3 && v < 1.001 && w > -1e-3 && w < 1.001) return 0;
    }
    let r = Infinity;
    for (let f = 0; f < 24; f += 4) {
      for (let k = 0; k < 4; k++) {
        const c = FACES[f + k];
        CA[3 * k] = CV[3 * c];
        CA[3 * k + 1] = CV[3 * c + 1];
        CA[3 * k + 2] = CV[3 * c + 2];
      }
      const d = clipMin(4);
      if (d < r) r = d;
    }
    return r;
  }

  function tree(g) {
    const pos = g.attributes.position;
    return cached(trees, g, versionOf(pos), t => {
      const idx = g.index,
        n = Math.floor((idx ? idx.count : pos.count) / 3);
      const ia = idx ? idx.array : null,
        pa = pos.isInterleavedBufferAttribute ? pos.data.array : pos.array;
      const ps = pos.isInterleavedBufferAttribute ? pos.data.stride : pos.itemSize,
        po = pos.isInterleavedBufferAttribute ? pos.offset : 0;
      const raw = !pos.normalized && pa instanceof Float32Array;
      t.pos = pos;
      t.idx = idx;
      return [n, (tb, i) => {
        let x0 = Infinity,
          y0 = Infinity,
          z0 = Infinity,
          x1 = -Infinity,
          y1 = -Infinity,
          z1 = -Infinity;
        for (let k = 0; k < 3; k++) {
          const v = ia ? ia[3 * i + k] : 3 * i + k;
          const x = raw ? pa[v * ps + po] : pos.getX(v),
            y = raw ? pa[v * ps + po + 1] : pos.getY(v),
            z = raw ? pa[v * ps + po + 2] : pos.getZ(v);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (z < z0) z0 = z;
          if (z > z1) z1 = z;
        }
        tb[6 * i] = x0;
        tb[6 * i + 1] = y0;
        tb[6 * i + 2] = z0;
        tb[6 * i + 3] = x1;
        tb[6 * i + 4] = y1;
        tb[6 * i + 5] = z1;
      }];
    });
  }

  function instTree(o, b) {
    const im = o.instanceMatrix,
      a = im.array;
    return cached(itrees, o, im.version * 1e6 + o.count, () => {
      b = Float64Array.from(b);
      return [o.count, (tb, i) => {
        const q = 16 * i;
        let x0 = Infinity,
          y0 = Infinity,
          z0 = Infinity,
          x1 = -Infinity,
          y1 = -Infinity,
          z1 = -Infinity;
        for (let k = 0; k < 8; k++) {
          const x = k & 1 ? b[3] : b[0],
            y = k & 2 ? b[4] : b[1],
            z = k & 4 ? b[5] : b[2];
          const wx = a[q] * x + a[q + 4] * y + a[q + 8] * z + a[q + 12],
            wy = a[q + 1] * x + a[q + 5] * y + a[q + 9] * z + a[q + 13],
            wz = a[q + 2] * x + a[q + 6] * y + a[q + 10] * z + a[q + 14];
          if (wx < x0) x0 = wx;
          if (wx > x1) x1 = wx;
          if (wy < y0) y0 = wy;
          if (wy > y1) y1 = wy;
          if (wz < z0) z0 = wz;
          if (wz > z1) z1 = wz;
        }
        tb[6 * i] = x0;
        tb[6 * i + 1] = y0;
        tb[6 * i + 2] = z0;
        tb[6 * i + 3] = x1;
        tb[6 * i + 4] = y1;
        tb[6 * i + 5] = z1;
      }];
    });
  }
  function cached(map, key, ver, setup) {
    let t = map.get(key);
    if (t && t.ver === ver && t.root) return t;
    const now = performance.now();
    if (t) {
      if (t.ver === ver) {
        if (t.job || t.big || now - t.at < 1000) return null;
      } else {
        const quick = now - t.at < 1000;
        t.ver = ver;
        t.at = now;
        t.root = null;
        if (t.job) t.job.cancel = true;
        t.job = null;
        if (quick) return null;
      }
    } else map.set(key, t = {
      ver,
      at: now,
      root: null,
      job: null,
      big: false
    });
    const [n, fill] = setup(t);
    build(t, n, fill);
    return t.root ? t : null;
  }

  function build(t, n, fill) {
    if (!n || n > MAX_TRIS) {
      t.big = true;
      return;
    }
    const job = t.job = {
      cancel: false
    };
    const tb = new Float32Array(6 * n),
      tri = new Int32Array(n),
      boxes = [],
      kids = [],
      todo = [];
    let made = 0;

    function step(deadline) {
      while (made < n) {
        for (const e = Math.min(n, made + 4000); made < e; made++) {
          fill(tb, made);
          tri[made] = made;
        }
        if (made === n) todo.push(0, n, -1);
        if (performance.now() > deadline) return false;
      }
      while (todo.length) {
        const p = todo.pop(),
          hi = todo.pop(),
          lo = todo.pop(),
          id = kids.length / 3;
        if (p >= 0) kids[3 * (p >> 1) + (p & 1)] = id;
        let x0 = Infinity,
          y0 = Infinity,
          z0 = Infinity,
          x1 = -Infinity,
          y1 = -Infinity,
          z1 = -Infinity;
        let c0x = Infinity,
          c0y = Infinity,
          c0z = Infinity,
          c1x = -Infinity,
          c1y = -Infinity,
          c1z = -Infinity;
        for (let i = lo; i < hi; i++) {
          const q = 6 * tri[i];
          if (tb[q] < x0) x0 = tb[q];
          if (tb[q + 1] < y0) y0 = tb[q + 1];
          if (tb[q + 2] < z0) z0 = tb[q + 2];
          if (tb[q + 3] > x1) x1 = tb[q + 3];
          if (tb[q + 4] > y1) y1 = tb[q + 4];
          if (tb[q + 5] > z1) z1 = tb[q + 5];
          const cx = tb[q] + tb[q + 3],
            cy = tb[q + 1] + tb[q + 4],
            cz = tb[q + 2] + tb[q + 5];
          if (cx < c0x) c0x = cx;
          if (cx > c1x) c1x = cx;
          if (cy < c0y) c0y = cy;
          if (cy > c1y) c1y = cy;
          if (cz < c0z) c0z = cz;
          if (cz > c1z) c1z = cz;
        }
        boxes.push(x0, y0, z0, x1, y1, z1);
        kids.push(-1, lo, hi);
        if (hi - lo > LEAF) {
          const a = c1x - c0x >= c1y - c0y && c1x - c0x >= c1z - c0z ? 0 : (c1y - c0y >= c1z - c0z ? 1 : 2);
          const mid = a === 0 ? (c0x + c1x) / 2 : a === 1 ? (c0y + c1y) / 2 : (c0z + c1z) / 2;
          let i = lo,
            j = hi - 1;
          while (i <= j) {
            const q = 6 * tri[i];
            if (tb[q + a] + tb[q + 3 + a] < mid) i++;
            else {
              const s = tri[i];
              tri[i] = tri[j];
              tri[j] = s;
              j--;
            }
          }
          if (i === lo || i === hi) i = (lo + hi) >> 1;
          kids[3 * id] = -2;
          todo.push(lo, i, 2 * id, i, hi, 2 * id + 1);
        }
        if (performance.now() > deadline) return false;
      }
      return true;
    }
    const finish = () => {
      t.boxes = new Float32Array(boxes);
      t.kids = new Int32Array(kids);
      t.tri = tri;
      t.root = true;
      t.job = null;
    };
    if (n <= 4000) {
      step(Infinity);
      finish();
      return;
    }
    const run = () => {
      if (job.cancel) return;
      if (step(performance.now() + 10)) finish();
      else later(run);
    };
    later(run);
  }
  const stack = new Int32Array(256);

  function trisMin(m, t) {
    const pos = t.pos,
      idx = t.idx;
    let sp = 0;
    stack[sp++] = 0;
    while (sp) {
      const id = stack[--sp],
        r = boxMin(m, t.boxes, 6 * id);
      if (r >= best) continue;
      const a = t.kids[3 * id];
      if (a !== -1) {
        stack[sp++] = a;
        stack[sp++] = t.kids[3 * id + 1];
        continue;
      }
      if (r > 0) {
        best = r;
        continue;
      }
      for (let i = t.kids[3 * id + 1], e = t.kids[3 * id + 2]; i < e; i++) {
        const tr = t.tri[i];
        for (let k = 0; k < 3; k++) putVertex(k, m, pos, idx ? idx.getX(3 * tr + k) : 3 * tr + k);
        const d = clipMin(3);
        if (d < best) best = d;
      }
    }
  }

  function vertsMin(m, g, segs, r) {
    const pos = g.attributes.position,
      idx = g.index,
      n = idx ? idx.count : pos.count;
    if (n > MAX_TRIS * 3) {
      best = r;
      return;
    }
    const at = i => idx ? idx.getX(i) : i;
    if (!segs) {
      for (let i = 0; i < n; i++) {
        putVertex(0, m, pos, at(i));
        const d = clipMin(1);
        if (d < best) best = d;
      }
      return;
    }
    const step = segs === 2 ? 2 : 1;
    for (let i = 0; i + 1 < n; i += step) {
      putVertex(0, m, pos, at(i));
      putVertex(1, m, pos, at(i + 1));
      const d = clipMin(2);
      if (d < best) best = d;
    }
  }
  const BOX = new Float64Array(6),
    live = new WeakMap();

  function geomBox(o, g) {
    const pos = g.attributes.position,
      ver = versionOf(pos);
    let b = g.boundingBox;
    if (!b) {
      g.computeBoundingBox();
      b = g.boundingBox;
      live.set(g, {
        ver,
        box: null
      });
    }
    const L = live.get(g);
    if (o.frustumCulled === false || (L ? L.ver !== ver || L.box : ver > 0)) {
      let c = L;
      if (!c) live.set(g, c = {
        ver: -1,
        box: null
      });
      if (c.ver !== ver || !c.box) {
        const bx = c.box || (c.box = new Float64Array(6)),
          n = pos.count;
        bx[0] = bx[1] = bx[2] = Infinity;
        bx[3] = bx[4] = bx[5] = -Infinity;
        for (let i = 0; i < n; i++) {
          const x = pos.getX(i),
            y = pos.getY(i),
            z = pos.getZ(i);
          if (x < bx[0]) bx[0] = x;
          if (x > bx[3]) bx[3] = x;
          if (y < bx[1]) bx[1] = y;
          if (y > bx[4]) bx[4] = y;
          if (z < bx[2]) bx[2] = z;
          if (z > bx[5]) bx[5] = z;
        }
        c.ver = ver;
      }
      return c.box[0] <= c.box[3] ? c.box : null;
    }
    if (!b || b.isEmpty()) return null;
    BOX[0] = b.min.x;
    BOX[1] = b.min.y;
    BOX[2] = b.min.z;
    BOX[3] = b.max.x;
    BOX[4] = b.max.y;
    BOX[5] = b.max.z;
    return BOX;
  }

  function shows(o, cam) {
    if (!cam.layers.test(o.layers)) return false;
    const mt = o.material;
    if (Array.isArray(mt)) return mt.some(x => x && x.visible !== false);
    return !!mt && mt.visible !== false;
  }

  function visit(o, V) {
    if (o.isSprite) {
      const e = o.matrixWorld.elements;
      const x = V[0] * e[12] + V[4] * e[13] + V[8] * e[14] + V[12],
        y = V[1] * e[12] + V[5] * e[13] + V[9] * e[14] + V[13],
        z = V[2] * e[12] + V[6] * e[13] + V[10] * e[14] + V[14];
      if (-z >= best) return;
      const sx = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]),
        sy = Math.sqrt(e[4] * e[4] + e[5] * e[5] + e[6] * e[6]),
        c = o.center;
      const r = Math.max(sx, sy) * (0.75 + (c ? Math.abs(c.x - 0.5) + Math.abs(c.y - 0.5) : 0));
      for (let k = 0; k < 4; k++) {
        CA[3 * k] = x + (k & 1 ? r : -r);
        CA[3 * k + 1] = y + (k & 2 ? r : -r);
        CA[3 * k + 2] = z;
      }
      const d = clipMin(4);
      if (d < best) best = d;
      return;
    }
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position) return;
    if (g.isInstancedBufferGeometry && !o.isInstancedMesh && o.frustumCulled === false) return;
    if (o.isSkinnedMesh) {
      best = Math.min(best, skinMin(o, V));
      return;
    }
    const b = geomBox(o, g);
    if (!b) return;
    const cx = (b[0] + b[3]) / 2,
      cy = (b[1] + b[4]) / 2,
      cz = (b[2] + b[5]) / 2,
      ex = b[3] - b[0],
      ey = b[4] - b[1],
      ez = b[5] - b[2],
      hr = Math.sqrt(ex * ex + ey * ey + ez * ez) / 2;
    const e = o.matrixWorld.elements;
    if (o.isInstancedMesh) {
      mulInto(M, V, e);
      const it = instTree(o, b);
      if (it) return instMin(o, g, b, it);
      const a = o.instanceMatrix.array,
        os = Math.sqrt(maxScaleSq(e));
      for (let i = 0; i < o.count; i++) {
        const q = 16 * i;
        const ix = a[q] * cx + a[q + 4] * cy + a[q + 8] * cz + a[q + 12],
          iy = a[q + 1] * cx + a[q + 5] * cy + a[q + 9] * cz + a[q + 13],
          iz = a[q + 2] * cx + a[q + 6] * cy + a[q + 10] * cz + a[q + 14];
        if (!sphereMay(M, ix, iy, iz, hr * os * Math.sqrt(maxScaleSq(a, q)))) continue;
        one(g, b, a, i);
      }
      return;
    }
    const sc = Math.sqrt(maxScaleSq(e));
    if (!sphereMay(V, e[0] * cx + e[4] * cy + e[8] * cz + e[12], e[1] * cx + e[5] * cy + e[9] * cz + e[13], e[2] * cx + e[6] * cy + e[10] * cz + e[14], hr * sc)) return;
    mulInto(M, V, e);
    const r = boxMin(M, b, 0);
    if (r >= best) return;
    if (o.isPoints) return vertsMin(M, g, 0, r);
    if (o.isLine) return vertsMin(M, g, o.isLineSegments ? 2 : 1, r);
    const t = tree(g);
    if (t) trisMin(M, t);
    else best = r;
  }

  function one(g, b, a, i) {
    for (let k = 0; k < 16; k++) P0[k] = a[16 * i + k];
    mulInto(MI, M, P0);
    const r = boxMin(MI, b, 0);
    if (r >= best) return;
    const t = tree(g);
    if (t) trisMin(MI, t);
    else best = r;
  }
  const istack = new Int32Array(256);

  function instMin(o, g, b, t) {
    const a = o.instanceMatrix.array;
    let sp = 0;
    istack[sp++] = 0;
    while (sp) {
      const id = istack[--sp],
        r = boxMin(M, t.boxes, 6 * id);
      if (r >= best) continue;
      const k = t.kids[3 * id];
      if (k !== -1) {
        istack[sp++] = k;
        istack[sp++] = t.kids[3 * id + 1];
        continue;
      }
      for (let i = t.kids[3 * id + 1], e = t.kids[3 * id + 2]; i < e; i++) {
        const n = t.tri[i];
        if (n < o.count) one(g, b, a, n);
      }
    }
  }
  const skins = new WeakMap(),
    T1 = new Float64Array(16),
    T2 = new Float64Array(16);

  function skinMin(o, V) {
    const g = o.geometry,
      sk = o.skeleton,
      pos = g.attributes.position,
      si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight;
    if (!sk || !si || !sw) return 0;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const e = o.matrixWorld.elements,
      R = 2 * g.boundingSphere.radius * Math.sqrt(maxScaleSq(e));
    let near = Infinity;
    for (const bone of sk.bones)
      if (bone) {
        const be = bone.matrixWorld.elements;
        near = Math.min(near, -(V[2] * be[12] + V[6] * be[13] + V[10] * be[14] + V[14]));
      }
    if (near - R >= best) return Infinity;
    let c = skins.get(o);
    if (!c || c.K.length !== 16 * sk.bones.length) skins.set(o, c = {
      K: new Float64Array(16 * sk.bones.length)
    });
    mulInto(M, V, o.matrixWorld.elements);
    mulInto(MI, M, o.bindMatrixInverse.elements);
    for (let b = 0; b < sk.bones.length; b++) {
      const bone = sk.bones[b];
      if (!bone) continue;
      mulInto(T1, bone.matrixWorld.elements, sk.boneInverses[b].elements);
      mulInto(T2, T1, o.bindMatrix.elements);
      mulInto(c.K.subarray(16 * b, 16 * b + 16), MI, T2);
    }
    const K = c.K,
      n = pos.count,
      step = Math.max(1, Math.ceil(n / 1500));
    let r = Infinity;
    for (let v = 0; v < n; v += step) {
      const x = pos.getX(v),
        y = pos.getY(v),
        z = pos.getZ(v);
      const w0 = sw.getX(v),
        w1 = sw.getY(v),
        w2 = sw.getZ(v),
        w3 = sw.getW(v),
        ws = w0 + w1 + w2 + w3 || 1;
      let ox = 0,
        oy = 0,
        oz = 0;
      for (let k = 0; k < 4; k++) {
        const w = (k === 0 ? w0 : k === 1 ? w1 : k === 2 ? w2 : w3) / ws;
        if (!w) continue;
        const q = 16 * (k === 0 ? si.getX(v) : k === 1 ? si.getY(v) : k === 2 ? si.getZ(v) : si.getW(v));
        ox += w * (K[q] * x + K[q + 4] * y + K[q + 8] * z + K[q + 12]);
        oy += w * (K[q + 1] * x + K[q + 5] * y + K[q + 9] * z + K[q + 13]);
        oz += w * (K[q + 2] * x + K[q + 6] * y + K[q + 10] * z + K[q + 14]);
      }
      const d = -oz;
      if (d >= r) continue;
      const xc = PP[0] * ox + PP[4] * oy + PP[8] * oz + PP[12],
        yc = PP[1] * ox + PP[5] * oy + PP[9] * oz + PP[13],
        wc = PP[3] * ox + PP[7] * oy + PP[11] * oz + PP[15];
      if (wc > 0 && Math.abs(xc) <= 1.25 * wc && Math.abs(yc) <= 1.25 * wc) r = d;
    }
    return r < Infinity ? r * 0.85 : Infinity;
  }

  function measure(cam, scenes, c) {
    const V = cam.matrixWorldInverse.elements;
    planes(cam.projectionMatrix.elements);
    best = Infinity;
    let lead = null;
    const look = o => {
      if (!(best > 0 && (o.isMesh || o.isLine || o.isPoints || o.isSprite) && shows(o, cam))) return;
      const before = best;
      visit(o, V);
      if (best < before) lead = o;
    };
    const prev = c.lead;
    if (prev && prev.visible) {
      let p = prev,
        inScene = false;
      while (p) {
        if (!p.visible) break;
        if (scenes.has(p)) {
          inScene = true;
          break;
        }
        p = p.parent;
      }
      if (inScene) look(prev);
    }
    for (const s of scenes) s.traverseVisible(look);
    c.lead = lead || prev;
    return best;
  }

  function standard(cam) {
    const p = cam.projectionMatrix.elements;
    for (let k = 0; k < 16; k++) P0[k] = p[k];
    cam.updateProjectionMatrix();
    let same = true;
    for (let k = 0; k < 16; k++)
      if (Math.abs(p[k] - P0[k]) > 1e-6 * (1 + Math.abs(P0[k]))) {
        same = false;
        break;
      }
    if (!same) {
      for (let k = 0; k < 16; k++) p[k] = P0[k];
      if (cam.projectionMatrixInverse) cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    return same;
  }
  const newCamera = shared => ({
    stamp: -1,
    near: 0,
    found: 0,
    scenes: new Set(),
    prev: new Set(),
    frames: 0,
    shared
  });
  const targets = new Map();
  let depthNow = 0;
  const frameStamp = () => document.timeline && document.timeline.currentTime != null ? document.timeline.currentTime : performance.now();
  const targetRec = () => {
    const k = renderer.getRenderTarget();
    let t = targets.get(k);
    if (!t) targets.set(k, t = {
      cam: null,
      stamp: -1,
      cleared: false
    });
    return t;
  };
  for (const m of ['clear', 'clearDepth']) {
    const f = renderer[m];
    if (typeof f !== 'function') continue;
    renderer[m] = function() {
      if (!depthNow && (m === 'clearDepth' || arguments[1] !== false)) targetRec().cleared = true;
      return f.apply(this, arguments);
    };
  }
  const render = renderer.render;
  const renderNested = (context, args) => {
    depthNow++;
    try {
      return render.apply(context, args);
    } finally {
      depthNow--;
    }
  };
  renderer.render = function(scene, camera) {
    if (depthNow || !scene || !camera) return render.apply(this, arguments);
    const stamp = frameStamp(),
      rec = targetRec();
    if (!(this.autoClear && this.autoClearDepth) && !rec.cleared && rec.cam && rec.cam !== camera && rec.stamp === stamp) {
      const other = cams.get(rec.cam);
      if (other) other.shared = true;
      else cams.set(rec.cam, newCamera(true));
    }
    rec.cam = camera;
    rec.stamp = stamp;
    rec.cleared = false;
    const onScreen = this.getRenderTarget() === null;
    if (!state.on || !camera.isPerspectiveCamera || !(onScreen || options.targets)) {
      return renderNested(this, arguments);
    }
    let c = cams.get(camera);
    if (!c) cams.set(camera, c = newCamera(false));
    const own = Object.hasOwn(scene, 'onBeforeRender'),
      hook = scene.onBeforeRender;
    let gameNear = camera.near, changed = false;
    scene.onBeforeRender = function(r, s, cam) {
      if (hook) hook.apply(this, arguments);
      if (cam !== camera) return;
      gameNear = camera.near;
      if (c.stamp !== stamp) {
        c.prev = c.scenes;
        c.scenes = new Set();
        c.stamp = stamp;
        c.frames++;
        c.near = -1;
      }
      const fresh = !c.scenes.has(scene);
      c.scenes.add(scene);
      if (c.shared || c.frames < 3 || !standard(camera)) return;
      if (c.near < 0 || fresh && !c.prev.has(scene)) {
        const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
        const moved = c.at ? Math.sqrt((e[12] - c.at[0]) ** 2 + (e[13] - c.at[1]) ** 2 + (e[14] - c.at[2]) ** 2) : Infinity;
        const turned = c.at ? -(e[8] * c.at[3] + e[9] * c.at[4] + e[10] * c.at[5]) / Math.sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]) : -1;
        if (c.cost > 0.3 && !c.skipped && c.found > 0 && turned > 0.9994 && c.at[6] === p[0] && c.at[7] === p[5] && c.at[8] === p[8] && c.at[9] === p[9]) {
          c.skipped = true;
          c.near = Math.max(0, c.found - moved) * KEEP * 0.9;
        } else {
          c.skipped = false;
          const list = new Set(c.prev);
          for (const x of c.scenes) list.add(x);
          const t0 = performance.now();
          const d = measure(camera, list, c);
          c.cost = performance.now() - t0;
          const n = Math.sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]) || 1;
          c.at = [e[12], e[13], e[14], -e[8] / n, -e[9] / n, -e[10] / n, p[0], p[5], p[8], p[9]];
          c.found = d < Infinity ? d : 0;
          c.near = d < Infinity ? Math.min(d * KEEP, camera.far * 0.5) : 0;
        }
      }
      const n = Math.max(gameNear, c.near);
      state.last = n;
      if (n !== gameNear) {
        camera.near = n;
        camera.updateProjectionMatrix();
        changed = true;
      }
    };
    try {
      return renderNested(this, arguments);
    } finally {
      if (own) scene.onBeforeRender = hook;
      else delete scene.onBeforeRender;
      if (changed) {
        camera.near = gameNear;
        camera.updateProjectionMatrix();
      }
    }
  };
  return renderer;
}