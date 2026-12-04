/* Unmass image processing: runs in a Web Worker (or on the page as a fallback). */
(function () {
  const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
  const hasOff = typeof OffscreenCanvas !== 'undefined';
  const mk = (w, h) => {
    if (hasOff) return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  };
  const enc = (c, q = 0.88) => c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: q })
    : new Promise(r => c.toBlob(r, 'image/jpeg', q));
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  const ctl = (a, m, b) => ({ x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 });
  const bz = (a, c, b, t) => { const s = 1 - t; return { x: s * s * a.x + 2 * s * t * c.x + t * t * b.x, y: s * s * a.y + 2 * s * t * c.y + t * t * b.y }; };
  const K = ['tl', 'tm', 'tr', 'br', 'bm', 'bl'];

  let cache = { id: null, v: null };
  async function pixels(id, blob) {
    if (cache.id === id) return cache.v;
    const bm = await createImageBitmap(blob);
    const c = mk(bm.width, bm.height), x = ctx(c);
    x.drawImage(bm, 0, 0); if (bm.close) bm.close();
    cache = { id, v: { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data } };
    return cache.v;
  }

  /* least-squares quadratic with one round of outlier rejection; x normalised to 0..1 */
  function fitQ(xs, ys) {
    const solve = (X, Y) => {
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
      for (let i = 0; i < X.length; i++) { const x = X[i], y = Y[i], x2 = x * x; s0++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; t0 += y; t1 += x * y; t2 += x2 * y; }
      const M = [[s4, s3, s2], [s3, s2, s1], [s2, s1, s0]], T = [t2, t1, t0];
      const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const D = det(M); if (Math.abs(D) < 1e-9) return null;
      return [0, 1, 2].map(j => det(M.map((row, i) => row.map((v, k) => k === j ? T[i] : v))) / D);
    };
    let c = solve(xs, ys);
    const f = (c, x) => c[0] * x * x + c[1] * x + c[2];
    if (c) {
      const res = xs.map((x, i) => Math.abs(ys[i] - f(c, x)));
      const med = [...res].sort((a, b) => a - b)[res.length >> 1];
      const keep = xs.map((_, i) => res[i] <= Math.max(3, 2.5 * med));
      const X = xs.filter((_, i) => keep[i]), Y = ys.filter((_, i) => keep[i]);
      if (X.length >= 5) c = solve(X, Y) || c;
    }
    if (!c) { const m = ys.reduce((a, b) => a + b, 0) / ys.length; c = [0, 0, m]; }
    return x => f(c, x);
  }

  function detect(src, spread, info) {
    const w = 320, h = Math.max(24, Math.round(src.height * w / src.width));
    const c = mk(w, h), x = ctx(c); x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let i = 0; i < w * h; i++) { const v = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10 | 0; g[i] = v; hist[v]++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = w * h - wB; if (!wF) break; sB += i * hist[i]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; t = i; } }
    const skin = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; if (r > 85 && r > gg && r > b && r - Math.min(gg, b) > 28 && r - gg > 15) skin[i] = 1; }
    const B = i => g[i] > t && !skin[i] ? 1 : 0;
    const rowF = y => { let n = 0; for (let i = 0; i < w; i++) n += B(y * w + i); return n / w; };
    let y0 = 0; while (y0 < h - 1 && rowF(y0) < 0.25) y0++;
    let y1 = h - 1; while (y1 > y0 && rowF(y1) < 0.25) y1--;
    const colF = X => { let n = 0; for (let y = y0; y <= y1; y++) n += B(y * w + X); return n / (y1 - y0 + 1); };
    let x0 = 0; while (x0 < w - 1 && colF(x0) < 0.3) x0++;
    let x1 = w - 1; while (x1 > x0 && colF(x1) < 0.3) x1--;
    if (info) { info.found = !(x1 - x0 < w * 0.2 || y1 - y0 < h * 0.2); info.box = [x0 / w, y0 / h, x1 / w, y1 / h]; let lo = 0, hi = 0, nl = 0, nh = 0; for (let i = 0; i < w * h; i++) if (g[i] > t) { hi += g[i]; nh++; } else { lo += g[i]; nl++; } info.contrast = (nh ? hi / nh : 0) - (nl ? lo / nl : 0); }
    if (x1 - x0 < w * 0.2 || y1 - y0 < h * 0.2) { x0 = Math.round(w * 0.04); x1 = Math.round(w * 0.96); y0 = Math.round(h * 0.04); y1 = Math.round(h * 0.96); }
    let ranges = [[x0, x1, 'both']];
    if (spread) {
      let s = Math.round((x0 + x1) / 2), m = 1e12;
      for (let X = Math.round(x0 + (x1 - x0) * 0.38); X <= x0 + (x1 - x0) * 0.62; X++) {
        let v = 0; for (let y = y0; y <= y1; y++) v += g[y * w + X];
        if (v < m) { m = v; s = X; }
      }
      ranges = [[x0, s, 'L'], [s, x1, 'R']];
    }
    const span = (y1 - y0) * 0.3, hspan = (x1 - x0) * 0.25;
    const topAt = X => { X = Math.round(X); for (let y = Math.max(0, y0 - 14); y < y0 + span && y < h - 3; y++) if (B(y * w + X) && B((y + 1) * w + X) && B((y + 2) * w + X)) return y; return y0; };
    const botAt = X => { X = Math.round(X); for (let y = Math.min(h - 1, y1 + 14); y > y1 - span && y > 2; y--) if (B(y * w + X) && B((y - 1) * w + X) && B((y - 2) * w + X)) return y; return y1; };
    const leftAt = (Y, a) => { Y = Math.round(Y); for (let X = Math.max(0, a - 14); X < a + hspan && X < w - 3; X++) if (B(Y * w + X) && B(Y * w + X + 1) && B(Y * w + X + 2)) return X; return a; };
    const rightAt = (Y, b) => { Y = Math.round(Y); for (let X = Math.min(w - 1, b + 14); X > b - hspan && X > 2; X--) if (B(Y * w + X) && B(Y * w + X - 1) && B(Y * w + X - 2)) return X; return b; };
    const N = (px, py) => ({ x: Math.min(1, Math.max(0, px / w)), y: Math.min(1, Math.max(0, py / h)) });
    return ranges.map(([a, b, side]) => {
      const xs = [], ts = [], bs = [];
      for (let k = 0; k < 17; k++) { const X = a + (b - a) * (0.04 + 0.92 * k / 16); xs.push((X - a) / (b - a)); ts.push(topAt(X)); bs.push(botAt(X)); }
      const fT = fitQ(xs, ts), fB = fitQ(xs, bs);
      // side edges: sample many rows and fit a straight line, so a thumb near one corner cannot pull it out
      const line = (fn, e) => {
        const ys = [], xs2 = [];
        for (let k = 0; k < 11; k++) { const Y = y0 + (y1 - y0) * (0.1 + 0.8 * k / 10); ys.push(Y); xs2.push(fn(Y, e)); }
        const med = [...xs2].sort((p, q) => p - q)[5];
        const keep = xs2.map(v => Math.abs(v - med) <= Math.max(4, (x1 - x0) * 0.03));
        const Y = ys.filter((_, i) => keep[i]), X = xs2.filter((_, i) => keep[i]);
        const my = Y.reduce((p, q) => p + q, 0) / Y.length, mx = X.reduce((p, q) => p + q, 0) / X.length;
        let num = 0, den = 0; for (let i = 0; i < Y.length; i++) { num += (Y[i] - my) * (X[i] - mx); den += (Y[i] - my) ** 2; }
        const sl = den ? num / den : 0; return yy => mx + sl * (yy - my);
      };
      let lf = () => a, rf = () => b;
      if (side !== 'R') lf = line(leftAt, a);
      if (side !== 'L') rf = line(rightAt, b);
      const ty0 = fT(0), ty1 = fT(1), by0 = fB(0), by1 = fB(1);
      const ins = w * 0.006, tIn = h * 0.004;
      const la = lf(ty0) + (side !== 'R' ? ins : 0), lb = lf(by0) + (side !== 'R' ? ins : 0), ra = rf(ty1) - (side !== 'L' ? ins : 0), rb = rf(by1) - (side !== 'L' ? ins : 0);
      return {
        tl: N(la, fT(0) + tIn), tm: N((a + b) / 2, fT(0.5) + tIn), tr: N(ra, fT(1) + tIn),
        bl: N(lb, fB(0) - tIn), bm: N((a + b) / 2, fB(0.5) - tIn), br: N(rb, fB(1) - tIn)
      };
    });
  }

  async function importPhoto({ blob, spread, rot }) {
    const bm = await createImageBitmap(blob);
    const s = Math.min(1, 2600 / Math.max(bm.width, bm.height));
    const w = Math.round(bm.width * s), h = Math.round(bm.height * s);
    const r = (((rot || 0) % 360) + 360) % 360, sw = r % 180 ? h : w, sh = r % 180 ? w : h;
    const c = mk(sw, sh), x = ctx(c);
    x.translate(sw / 2, sh / 2); x.rotate(r * Math.PI / 180); x.drawImage(bm, -w / 2, -h / 2, w, h);
    if (bm.close) bm.close();
    const photo = await enc(c, 0.9);
    return { photo, sets: detect(c, spread), w: sw, h: sh };
  }

  function fingers(im) {
    const { width: W, height: H, data: d } = im, N = W * H;
    // 1. learn the paper's own colour from the bright middle of the page
    const ys = [];
    for (let y = (H * .2) | 0; y < H * .8; y += 3) for (let x = (W * .2) | 0; x < W * .8; x += 3) { const i = (y * W + x) * 4; ys.push(d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114); }
    ys.sort((a, b) => a - b); const cut = ys[(ys.length * .6) | 0];
    let pr = 0, pg = 0, pb = 0, pn = 0;
    for (let y = (H * .2) | 0; y < H * .8; y += 3) for (let x = (W * .2) | 0; x < W * .8; x += 3) { const i = (y * W + x) * 4, Y = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; if (Y >= cut) { pr += d[i]; pg += d[i + 1]; pb += d[i + 2]; pn++; } }
    if (!pn) return; pr /= pn; pg /= pn; pb /= pn;
    const cr = (r, g, b) => .5 * r - .419 * g - .081 * b, cb = (r, g, b) => -.169 * r - .331 * g + .5 * b;
    const pY = pr * .299 + pg * .587 + pb * .114, pCr = cr(pr, pg, pb), pCb = cb(pr, pg, pb);
    // 2. skin = clearly redder than this paper, and not brighter than it; only near the edges
    const m = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (x > W * .14 && x < W * .86 && y > H * .06 && y < H * .86) continue;
      const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], Y = r * .299 + g * .587 + b * .114;
      const dCr = cr(r, g, b) - pCr, dCb = cb(r, g, b) - pCb;
      if (Y > 50 && Y < pY - 6 && dCr > 9 && dCr - dCb > 16) m[y * W + x] = 1;
    }
    // 3. keep only big blobs that reach the photo's edge (a finger always comes from outside)
    const lab = new Int32Array(N), keep = new Uint8Array(N), st = []; let id = 0, any = false;
    for (let s0 = 0; s0 < N; s0++) {
      if (!m[s0] || lab[s0]) continue;
      id++; const px = []; let edge = false; st.push(s0); lab[s0] = id;
      while (st.length) {
        const p = st.pop(), x = p % W, y = (p / W) | 0; px.push(p);
        if (x < 2 || y < 2 || x > W - 3 || y > H - 3) edge = true;
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = id; st.push(p - 1); }
        if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = id; st.push(p + 1); }
        if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = id; st.push(p - W); }
        if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = id; st.push(p + W); }
      }
      if (edge && px.length > N * .0012) { any = true; for (const p of px) keep[p] = 1; }
    }
    if (!any) return;
    // 4. grow a little to catch the finger's rim and shadow, then paint with the paper colour
    const R = Math.max(4, Math.round(W * .008)), t = new Uint8Array(N);
    for (let y = 0; y < H; y++) { let c = 0; for (let x = -R; x < W; x++) { if (x + R < W && keep[y * W + x + R]) c++; if (x - R - 1 >= 0 && keep[y * W + x - R - 1]) c--; if (x >= 0 && c > 0) t[y * W + x] = 1; } }
    for (let x = 0; x < W; x++) { let c = 0; for (let y = -R; y < H; y++) { if (y + R < H && t[(y + R) * W + x]) c++; if (y - R - 1 >= 0 && t[(y - R - 1) * W + x]) c--; if (y >= 0 && c > 0) { const i = (y * W + x) * 4; d[i] = pr; d[i + 1] = pg; d[i + 2] = pb; } } }
  }

  function enhance(im, mode) {
    if (mode === 'raw') return;
    const { width: W, height: H, data: d } = im, Bk = 32, gw = Math.ceil(W / Bk), gh = Math.ceil(H / Bk);
    let a = new Float32Array(gw * gh);
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4, g = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10, k = ((y / Bk) | 0) * gw + ((x / Bk) | 0);
      if (g > a[k]) a[k] = g;
    }
    for (let p = 0; p < 2; p++) {
      const n = new Float32Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < gw && Y < gh) { s += a[Y * gw + X]; c++; } }
        n[y * gw + x] = s / c;
      }
      a = n;
    }
    const lo = mode === 'bw' ? 85 : 35, hi = mode === 'bw' ? 238 : 248, k = 255 / (hi - lo);
    for (let y = 0; y < H; y++) {
      const gy = Math.min(gh - 1, Math.max(0, y / Bk - 0.5)), y0 = gy | 0, y1 = Math.min(gh - 1, y0 + 1), fy = gy - y0;
      for (let x = 0; x < W; x++) {
        const gx = Math.min(gw - 1, Math.max(0, x / Bk - 0.5)), x0 = gx | 0, x1 = Math.min(gw - 1, x0 + 1), fx = gx - x0;
        const b = (a[y0 * gw + x0] * (1 - fx) + a[y0 * gw + x1] * fx) * (1 - fy) + (a[y1 * gw + x0] * (1 - fx) + a[y1 * gw + x1] * fx) * fy;
        const f = 255 / Math.max(b, 30), i = (y * W + x) * 4;
        if (mode === 'bw') { const g = ((d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10 * f - lo) * k; d[i] = d[i + 1] = d[i + 2] = g; }
        else for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * f - lo) * k;
      }
    }
  }

  // Straighten text lines: compare the ink profile of narrow vertical strips with the middle strip,
  // work out how far each line has bent up or down, and return a smooth vertical shift for every column.
  function lineField(im) {
    const { width: W, height: H, data: d } = im;
    if (W < 200 || H < 200) return null;
    // ink mask against the local background
    const Bk = 24, gw = Math.ceil(W / Bk), gh = Math.ceil(H / Bk), bg = new Float32Array(gw * gh), g = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, v = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10; g[y * W + x] = v; const k = ((y / Bk) | 0) * gw + ((x / Bk) | 0); if (v > bg[k]) bg[k] = v; }
    const S = 24, x0 = W * .06, sw = (W * .88) / S, prof = [];
    for (let s = 0; s < S; s++) {
      const p = new Float32Array(H), a = Math.round(x0 + s * sw), b = Math.round(x0 + (s + 1) * sw);
      for (let y = 0; y < H; y++) { let n = 0; const r = y * W, br = ((y / Bk) | 0) * gw; for (let x = a; x < b; x++) if (g[r + x] < bg[br + ((x / Bk) | 0)] * .66) n++; p[y] = n / (b - a); }
      const q = new Float32Array(H); for (let y = 1; y < H - 1; y++) q[y] = (p[y - 1] + p[y] * 2 + p[y + 1]) / 4;
      prof.push(q);
    }
    // line pitch from the autocorrelation of the middle strips
    const mid = new Float32Array(H); for (let s = S / 2 - 3; s < S / 2 + 3; s++) for (let y = 0; y < H; y++) mid[y] += prof[s][y];
    let mean = 0; for (let y = 0; y < H; y++) mean += mid[y]; mean /= H;
    let L = 0, best = -1e9, prev = 1e9, falling = true;
    for (let lag = 8; lag < Math.min(220, H / 4); lag++) {
      let c = 0; for (let y = 0; y + lag < H; y++) c += (mid[y] - mean) * (mid[y + lag] - mean);
      if (falling) { if (c > prev) falling = false; } else if (c > best) { best = c; L = lag; } else if (L && c < best * .7) break;
      prev = c;
    }
    if (!L || best <= 0) return null;
    const win = Math.round(L * 4), step = Math.max(4, Math.round(L)), maxd = Math.max(2, Math.round(L * .45));
    const nw = Math.max(1, Math.floor((H - win) / step) + 1), Dm = [], Cf = [];
    for (let s = 0; s < S; s++) { Dm.push(new Float32Array(nw)); Cf.push(new Float32Array(nw)); }
    const at = (p, y) => { if (y <= 0) return p[0]; if (y >= H - 1) return p[H - 1]; const i = y | 0, f = y - i; return p[i] * (1 - f) + p[i + 1] * f; };
    const c0 = S / 2 | 0;
    for (let w = 0; w < nw; w++) {
      const y0 = w * step;
      // reference: middle strip, unshifted
      let e0 = 0; for (let y = y0; y < y0 + win; y++) e0 += prof[c0][y];
      Cf[c0][w] = e0 > win * .02 ? 1 : 0;
      for (const dir of [-1, 1]) {
        let ref = c0;
        for (let s = c0 + dir; s >= 0 && s < S; s += dir) {
          const P = prof[s], R = prof[ref], dr = Dm[ref][w];
          let e = 0; for (let y = y0; y < y0 + win; y++) e += P[y];
          if (e < win * .02) { Dm[s][w] = dr; Cf[s][w] = 0; continue; }
          let bd = 0, bc = -1, cs = [];
          for (let dd = -maxd; dd <= maxd; dd++) {
            let c = 0; for (let y = y0; y < y0 + win; y++) c += at(R, y + dr) * at(P, y + dr + dd);
            cs.push(c); if (c > bc) { bc = c; bd = dd; }
          }
          const k = bd + maxd; let sub = 0;
          if (k > 0 && k < cs.length - 1) { const den = cs[k - 1] - 2 * cs[k] + cs[k + 1]; if (den < 0) sub = .5 * (cs[k - 1] - cs[k + 1]) / den; }
          let lo = 1e9; for (const c of cs) lo = Math.min(lo, c);
          const conf = bc > 0 ? (bc - lo) / bc : 0;
          if (conf < .25 || Math.abs(bd) >= maxd) { Dm[s][w] = dr; Cf[s][w] = 0; continue; }
          Dm[s][w] = dr + bd + sub; Cf[s][w] = conf; ref = s;
        }
      }
    }
    // fit a cubic across x for every window (weighted), then smooth along y
    const xs = []; for (let s = 0; s < S; s++) xs.push((x0 + (s + .5) * sw) / W * 2 - 1);
    const coef = [], good = [];
    for (let w = 0; w < nw; w++) {
      const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], B = [0, 0, 0, 0]; let n = 0;
      for (let s = 0; s < S; s++) { const wt = Cf[s][w]; if (!wt) continue; n++; const v = [1, xs[s], xs[s] ** 2, xs[s] ** 3]; for (let i = 0; i < 4; i++) { B[i] += wt * v[i] * Dm[s][w]; for (let j = 0; j < 4; j++) A[i][j] += wt * v[i] * v[j]; } }
      const ok = n >= S * .45; good.push(ok);
      if (!ok) { coef.push(null); continue; }
      for (let i = 0; i < 4; i++) A[i][i] += 1e-3;
      coef.push(solve4(A, B));
    }
    if (good.filter(Boolean).length < Math.max(2, nw * .3)) return null;
    // fill gaps from neighbours, then smooth
    for (let w = 0; w < nw; w++) if (!coef[w]) { let a = w - 1, b = w + 1; while (a >= 0 && !good[a]) a--; while (b < nw && !good[b]) b++; coef[w] = a >= 0 && b < nw ? coef[a].map((c, i) => (c + coef[b][i]) / 2) : (a >= 0 ? coef[a] : coef[b]).slice(); }
    const sm = coef.map((c, w) => c.map((_, i) => { let t = 0, n = 0; for (let k = -2; k <= 2; k++) { const q = coef[w + k]; if (q) { const wt = 3 - Math.abs(k); t += q[i] * wt; n += wt; } } return t / n; }));
    // remove the plain vertical offset of the middle so the page doesn't slide
    let maxAbs = 0;
    for (const c of sm) { for (let s = 0; s < S; s++) { const X = xs[s]; maxAbs = Math.max(maxAbs, Math.abs(c[0] + c[1] * X + c[2] * X * X + c[3] * X * X * X)); } }
    if (maxAbs > H * .08 || maxAbs < .6) return null;
    const cy = w => w * step + win / 2;
    return {
      col(x) {
        const X = x / W * 2 - 1, vals = sm.map(c => c[0] + c[1] * X + c[2] * X * X + c[3] * X * X * X);
        return y => {
          const t = (y - win / 2) / step;
          if (t <= 0) return vals[0]; if (t >= nw - 1) return vals[nw - 1];
          const i = t | 0, f = t - i; return vals[i] * (1 - f) + vals[i + 1] * f;
        };
      }
    };
  }
  function solve4(A, B) {
    const n = 4, M = A.map((r, i) => [...r, B[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; const v = M[c][c] || 1e-9;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / v; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / (r[i] || 1e-9));
  }

  async function render({ photoId, photo, pts, mode, finger, erase }) {
    const ph = await pixels(photoId, photo), P = {};
    for (const k of K) P[k] = { x: pts[k].x * ph.w, y: pts[k].y * ph.h };
    const cT = ctl(P.tl, P.tm, P.tr), cB = ctl(P.bl, P.bm, P.br);
    let lt = 0, lb = 0, pa = P.tl, pb = P.bl;
    for (let i = 1; i <= 32; i++) { const a = bz(P.tl, cT, P.tr, i / 32), b = bz(P.bl, cB, P.br, i / 32); lt += Math.hypot(a.x - pa.x, a.y - pa.y); lb += Math.hypot(b.x - pb.x, b.y - pb.y); pa = a; pb = b; }
    let W = (lt + lb) / 2, H = (Math.hypot(P.bl.x - P.tl.x, P.bl.y - P.tl.y) + Math.hypot(P.br.x - P.tr.x, P.br.y - P.tr.y)) / 2;
    const sc = Math.min(1.3, 1800 / Math.max(H, 1));
    W = Math.max(40, Math.round(W * sc)); H = Math.max(40, Math.round(H * sc));
    const d = ph.d, sw = ph.w, sh = ph.h, cols = [];
    for (let x = 0; x < W; x++) { const u = x / (W - 1); cols.push([bz(P.tl, cT, P.tr, u), bz(P.bl, cB, P.br, u)]); }
    const sample = field => {
      const out = new ImageData(W, H), o = out.data;
      for (let x = 0; x < W; x++) {
        const [a, b] = cols[x], fd = field && field.col(x);
        for (let y = 0; y < H; y++) {
          let v = (fd ? y + fd(y) : y) / (H - 1);
          let sx = a.x + (b.x - a.x) * v, sy = a.y + (b.y - a.y) * v, q = (y * W + x) * 4;
          if (v < -0.002 || v > 1.002) { o[q] = o[q + 1] = o[q + 2] = o[q + 3] = 255; continue; }
          sx = sx < 0 ? 0 : sx > sw - 1.001 ? sw - 1.001 : sx; sy = sy < 0 ? 0 : sy > sh - 1.001 ? sh - 1.001 : sy;
          const X = sx | 0, Y = sy | 0, fx = sx - X, fy = sy - Y, i = (Y * sw + X) * 4, j = i + sw * 4;
          for (let c = 0; c < 3; c++) { const t = d[i + c] + (d[i + 4 + c] - d[i + c]) * fx, bb = d[j + c] + (d[j + 4 + c] - d[j + c]) * fx; o[q + c] = t + (bb - t) * fy; }
          o[q + 3] = 255;
        }
      }
      return out;
    };
    let out = sample(null);
    try { const f = lineField(out); if (f) out = sample(f); } catch (e) {}
    if (finger) fingers(out);
    enhance(out, mode);
    const c = mk(W, H), x = ctx(c); x.putImageData(out, 0, 0);
    if (erase && erase.length) {
      x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round';
      for (const s of erase) {
        x.lineWidth = s.r * 2 * W; x.beginPath();
        s.p.forEach(([px, py], i) => i ? x.lineTo(px * W, py * H) : x.moveTo(px * W, py * H));
        if (s.p.length === 1) { x.arc(s.p[0][0] * W, s.p[0][1] * H, s.r * W, 0, 7); x.fill(); } else x.stroke();
      }
    }
    const out2 = await enc(c, 0.86);
    const tw = 260, th = Math.round(H * tw / W), tc = mk(tw, th); tc.getContext('2d').drawImage(c, 0, 0, tw, th);
    const thumb = await enc(tc, 0.8);
    // ink map 160x220 for spotting double shots
    const SW = 160, SH = 220, scv = mk(SW, SH), sx2 = ctx(scv); sx2.drawImage(c, 0, 0, SW, SH);
    const sd = sx2.getImageData(0, 0, SW, SH).data; let mean = 0;
    for (let i = 0; i < SW * SH; i++) mean += sd[i * 4 + 1];
    mean /= SW * SH;
    const sig = new Uint8Array(SW * SH / 8), thr = Math.min(170, mean * 0.8);
    for (let i = 0; i < SW * SH; i++) if (sd[i * 4 + 1] < thr) sig[i >> 3] |= 1 << (i & 7);
    return { out: out2, thumb, w: W, h: H, sig };
  }

  function live({ src, spread }) { const info = {}; const sets = detect(src, spread, info); return { sets, ...info }; }
  const api = { importPhoto, render, live, ping: async () => { try { return !!mk(2, 2).getContext('2d'); } catch (e) { return false; } } };
  if (inWorker) {
    self.onmessage = async e => {
      const { id, type, ...a } = e.data;
      try { const r = await api[type](a); self.postMessage({ id, ok: true, r }); }
      catch (err) { self.postMessage({ id, ok: false, err: String(err && err.message || err) }); }
    };
  } else {
    window.UnmassProc = api;
  }
})();
