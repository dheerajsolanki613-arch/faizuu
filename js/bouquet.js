/* Thread-written lily bouquet, embedded in the page (starts when the last step is opened) */
(function () {
'use strict';
/* ==========================================================================
   Lily Point-Lines  ->  Pink Lily Bouquet
   Same renderer family as the original: seeded procedural point clouds + hair
   lines, baked lighting, one tiny shader. Everything is generated at start-up.
   ========================================================================== */
const TAU = Math.PI * 2;
const cv = document.getElementById('bqc');
const msgEl = document.getElementById('bqmsg');
const qs = new URLSearchParams(location.search);

/* ---- quality tier (mobile gets fewer points; points grow to keep coverage) ---- */
const R2A = 0.7548776662466927, R2B = 0.5698402909980532, fr1 = x => x - Math.floor(x);
const MOBILE = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) ||
               (window.matchMedia && matchMedia('(pointer:coarse)').matches);
let Q = MOBILE ? 0.72 : 1;
if (qs.has('q')) Q = Math.min(1.5, Math.max(0.25, parseFloat(qs.get('q')) || Q));
let PSCALE = 1 / Math.sqrt(Q), PSDRAW = PSCALE;   // PSDRAW = point scale of what is currently on screen
const N = x => Math.max(1, Math.round(x * Q));

/* ---- seeded RNG + math helpers (original helpers kept) ---- */
let _s = 20261206;
function rand() { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; }
const rnd = (a, b) => a + rand() * (b - a);
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lerp3 = (a, b, t) => mix3(a, b, t);
const shade = (c, s) => [Math.min(1, c[0] * s), Math.min(1, c[1] * s), Math.min(1, c[2] * s)];
const ZERO = [0, 0, 0];
const LIGHT = norm([-0.35, 0.55, 0.78]);
const HALF = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const diffuse = n => Math.max(0, dot(n, LIGHT));
const faceCam = n => n[2] < 0 ? [-n[0], -n[1], -n[2]] : n;

/* ---- growable vertex buffers: pos3 col3 vec3 seed tip | flow sway size ---- */
const STRIDE = 14;
function Buf() { this.a = new Float32Array(STRIDE * 32768); this.n = 0; }
const PTS = new Buf(), HAIR = new Buf(), CONN = new Buf();
const MOT = { fl: 0.006, sw: 0, sz: 1 };      // defaults for the object being built
function put(B, p, c, v, seed, tip, fl, sw, sz) {
  if ((B.n + 1) * STRIDE > B.a.length) { const b = new Float32Array(B.a.length * 2); b.set(B.a); B.a = b; }
  const a = B.a, o = B.n++ * STRIDE;
  a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2];
  a[o + 3] = c[0]; a[o + 4] = c[1]; a[o + 5] = c[2];
  a[o + 6] = v[0]; a[o + 7] = v[1]; a[o + 8] = v[2];
  a[o + 9] = seed; a[o + 10] = tip;
  a[o + 11] = fl === undefined ? MOT.fl : fl;
  a[o + 12] = sw === undefined ? MOT.sw : sw;
  a[o + 13] = sz === undefined ? MOT.sz : sz;
}
const pt = (p, c, fl, sw, sz) => put(PTS, p, c, ZERO, rand(), 0, fl, sw, sz);

/* local frame (original) – now also exposes its basis */
function frame(center, axis) {
  const Z = norm(axis);
  let X = cross([0, 1, 0], Z); if (Math.hypot(...X) < 1e-3) X = [1, 0, 0]; X = norm(X);
  const Y = cross(Z, X);
  return {
    X, Y, Z,
    pt: p => [center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]],
    dir: p => [X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]],
  };
}

/* ---- original petal surface (unchanged) ---- */
function petalSurface(o) {
  const N = 140, R = new Float32Array(N + 1), Zt = new Float32Array(N + 1), PH = new Float32Array(N + 1);
  let r = 0.03 * o.L, z = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N, ph = o.phi0 + o.a1 * u + o.a2 * u * u * u;
    R[i] = r; Zt[i] = z; PH[i] = ph;
    r += Math.sin(ph) * o.L / N; z += Math.cos(ph) * o.L / N;
  }
  const ca = Math.cos(o.az), sa = Math.sin(o.az);
  const width = u => o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.78)), 0.72);
  function pos(u, v) {
    const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0), t = f - i;
    const rr = R[i] + (R[i + 1] - R[i]) * t, zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t, ph = PH[i] + (PH[i + 1] - PH[i]) * t;
    const w = width(uc);
    const nr = -Math.cos(ph), nz = Math.sin(ph);
    const tw = o.tw * uc, ct = Math.cos(tw), st = Math.sin(tw);
    const off = w * (-o.k * v * v
      + o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, uc)
      + o.ruf * 0.5 * Math.sin(uc * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * uc
      - 0.10 * Math.exp(-(v * v) / 0.02));
    const sv = v * w;
    const sideAmt = sv * ct - off * st, nAmt = sv * st + off * ct;
    const rad = rr + nr * nAmt, zloc = zz + nz * nAmt, tang = sideAmt + o.bend * uc * uc * o.L;
    return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
  }
  function inner(u) { const i = Math.round(clamp(u, 0, 1) * N), ph = PH[i]; return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)]; }
  return { pos, width, inner };
}

/* ---- palette (pastel pinks, paper, ribbon, greens) ---- */
const C = {
  pale: [0.995, 0.915, 0.935], pink: [0.955, 0.58, 0.71], rose: [0.89, 0.34, 0.54], vein: [0.90, 0.40, 0.58], deep: [0.74, 0.14, 0.34],
  throat: [0.74, 0.82, 0.40], backPink: [0.95, 0.76, 0.82], backGreen: [0.80, 0.86, 0.66],
  leafD: [0.17, 0.38, 0.16], leafL: [0.42, 0.64, 0.30], stem: [0.40, 0.60, 0.29],
  paperW: [0.985, 0.965, 0.955], paperB: [0.975, 0.80, 0.845], paperBd: [0.95, 0.68, 0.75],
  satin: [0.965, 0.66, 0.765],
};
const depthShade = z => 0.80 + 0.20 * smooth(-0.15, 0.55, z);

/* ---- lily colouring ---- */
function lilyFront(u, v, av, ph) {
  const mid = 1 - smooth(0.30, 0.95, av);
  let c = mix3(C.pale, C.pink, 0.20 + 0.28 * mid);
  c = mix3(c, C.rose, mid * (1 - smooth(0.15, 0.95, u)) * 0.5);
  const f1 = Math.abs(Math.sin(Math.PI * (v * 3.5 + 0.35 * Math.sin(u * 6 + ph))));
  const vein = smooth(0.2, 0.0, f1) * (1 - smooth(0.45, 0.98, u)) * (1 - smooth(0.62, 1, av)) * 0.7;
  c = mix3(c, C.vein, vein);
  c = mix3(c, C.rose, smooth(0.07, 0.0, av) * (1 - smooth(0.45, 0.9, u)) * 0.55);
  c = mix3(c, C.pink, 0.2 * smooth(0.72, 1, u) * (1 - smooth(0.5, 1, av)));
  c = mix3(c, C.pale, smooth(0.80, 1.0, av) * 0.5);
  const th = (1 - smooth(0.04, 0.24, u)) * (1 - smooth(0.05, 0.34, av));
  return mix3(c, C.throat, th * 0.85);
}
function lilyBack(u, v, av) {
  let c = mix3([0.97, 0.80, 0.86], C.pale, smooth(0.5, 1, av) * 0.6);
  return mix3(c, C.backGreen, (1 - smooth(0, 0.3, av)) * (1 - smooth(0, 0.5, u)) * 0.8);
}
function leafColor(u, v, av, seed) {
  let c = mix3(C.leafD, C.leafL, 0.2 + 0.5 * u * (0.6 + 0.4 * Math.sin(seed + v * 3)));
  c = mix3(c, [0.62, 0.78, 0.46], smooth(0.09, 0.0, av) * 0.8);
  const f = Math.abs(Math.sin(Math.PI * (u * 13 - av * 2.4)));
  return mix3(c, [0.55, 0.72, 0.42], smooth(0.14, 0, f) * (1 - smooth(0.2, 0.95, av)) * 0.35);
}

function addPetal(fr, o, mode, nPts, nHair) {
  const S = petalSurface(o), seedV = rnd(0, TAU), isLily = mode === 'lily';
  const spots = [];
  if (isLily) for (let i = 0; i < 13; i++)
    spots.push([0.10 + 0.26 * Math.pow(rand(), 1.2), rnd(-0.42, 0.42), rnd(0.006, 0.011) * o.L]);
  const o1 = rand(), o2 = rand();
  for (let i = 0; i < nPts; i++) {
    const u = Math.pow(fr1(o1 + R2A * i), 0.85), v = fr1(o2 + R2B * i) * 2 - 1, av = Math.abs(v);
    const P = S.pos(u, v), e = 0.004;
    const Pu = S.pos(u + e, v), Pv = S.pos(u, v + e);
    let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
    const ni = S.inner(u); if (dot(nl, ni) < 0) nl = [-nl[0], -nl[1], -nl[2]];
    let n = fr.dir(nl);
    const W = fr.pt(P);
    const front = n[2] > 0; if (!front) n = [-n[0], -n[1], -n[2]];
    let c;
    if (!isLily) c = leafColor(u, v, av, seedV);
    else if (front) {
      c = lilyFront(u, v, av, seedV);
      for (let s = 0; s < spots.length; s++) {
        const sp = spots[s], du = (u - sp[0]) * o.L, dv = (v - sp[1]) * S.width(u);
        if (du * du * 0.5 + dv * dv < sp[2] * sp[2]) { c = mix3(c, C.deep, 0.85); break; }
      }
    } else c = lilyBack(u, v, av);
    const diff = diffuse(n);
    let sh = isLily ? (0.64 + 0.52 * diff) * (0.62 + 0.38 * smooth(0, 0.3, u)) * (0.93 + 0.14 * rand()) * depthShade(W[2])
                    : (0.40 + 0.75 * diff) * (0.9 + 0.2 * rand());
    if (rand() < 0.03) sh *= 1.16;
    put(PTS, W, shade(c, sh), ZERO, rand(), 0, MOT.fl * (0.4 + 0.9 * u), MOT.sw * u, 1);
  }
  for (let i = 0; i < nHair; i++) {
    const u = 0.06 + 0.94 * Math.pow(rand(), 0.8), v = rand() < 0.5 ? -1 : 1;
    const P = S.pos(u, v), Q2 = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.3);
    let d = norm(sub(Q2, P));
    d = norm([d[0] + rnd(-.45, .45), d[1] + rnd(-.45, .45), d[2] + rnd(-.45, .45)]);
    const len = o.L * rnd(0.02, 0.05) * (isLily ? 1 : 0.6);
    const W = fr.pt(P), V = fr.dir(d).map(x => x * len);
    const base = isLily ? [0.98, 0.82, 0.88] : [0.45, 0.6, 0.3], tip = isLily ? [1, 0.96, 0.97] : [0.7, 0.8, 0.55];
    const seed = rand();
    put(HAIR, W, base, V, seed, 0, 0.003, 0, 1); put(HAIR, W, tip, V, seed, 1, 0.003, 0, 1);
  }
}

function petalOpts(L, az, inner) {
  return {
    L: L * rnd(0.93, 1.05), W: L * (inner ? rnd(0.225, 0.255) : rnd(0.170, 0.195)), az,
    phi0: inner ? rnd(0.55, 0.8) : rnd(0.92, 1.12),
    a1: inner ? rnd(0.35, 0.6) : rnd(0.3, 0.5),
    a2: inner ? rnd(0.3, 0.9) : rnd(0.5, 1.1),
    tw: rnd(-0.6, 0.6), bend: rnd(-0.12, 0.12), k: rnd(0.24, 0.40),
    ruf: rnd(0.10, 0.20), fr: rnd(16, 26), ph: rnd(0, TAU),
  };
}

function addStamens(fr, L) {
  const base = rnd(0, TAU);
  for (let i = 0; i < 7; i++) {
    const pist = i === 6, a = pist ? rnd(0, TAU) : base + i * TAU / 6 + rnd(-.25, .25);
    const len = L * (pist ? 0.62 : rnd(0.40, 0.52)), spread = pist ? 0.10 : rnd(0.30, 0.48);
    const ca = Math.cos(a), sa = Math.sin(a);
    const at = t => { const r = spread * len * t * t, z = len * t * (1 - 0.15 * t); return [ca * r, sa * r, z]; };
    const nf = N(pist ? 150 : 110);
    for (let k = 0; k < nf; k++) {
      const t = (k + rand()) / nf, p = at(t), j = 0.0045 * L;
      const c = pist ? mix3([0.60, 0.78, 0.38], [0.70, 0.84, 0.50], t) : mix3([0.74, 0.84, 0.50], [0.92, 0.72, 0.56], t * t);
      pt(fr.pt([p[0] + rnd(-j, j), p[1] + rnd(-j, j), p[2] + rnd(-j, j)]), shade(c, rnd(0.85, 1.1)), 0.003, 0, 1);
    }
    const tip = at(1), t0 = at(0.96), ax = norm(sub(tip, t0));
    const side = norm(cross(ax, [ca, sa, 0.3]));
    const na = N(pist ? 90 : 120);
    for (let k = 0; k < na; k++) {
      const s = rnd(-1, 1), th = rnd(0, TAU), rr = (pist ? 0.02 : 0.017) * L * Math.sqrt(1 - s * s);
      const along = pist ? ax : side, o2 = cross(along, pist ? side : ax), hl = (pist ? 0.03 : 0.075) * L;
      const p = [0, 1, 2].map(q => tip[q] + along[q] * s * hl + (o2[q] * Math.cos(th) + (pist ? side[q] : ax[q]) * Math.sin(th)) * rr);
      const c = pist ? mix3([0.72, 0.42, 0.40], [0.85, 0.55, 0.52], rand()) : mix3([0.60, 0.20, 0.18], [0.90, 0.48, 0.36], rand());
      pt(fr.pt(p), c, 0.003, 0, 1);
    }
  }
}

function addLily(center, axis, L, opts = {}) {
  const fr = frame(center, axis), base = opts.roll !== undefined ? opts.roll : rnd(0, TAU);
  MOT.fl = 0.007; MOT.sw = 0; MOT.sz = 1;
  for (let k = 0; k < 2; k++) for (let i = 0; i < 3; i++) {
    const az = base + i * TAU / 3 + (k ? TAU / 6 : 0) + rnd(-.12, .12);
    addPetal(fr, petalOpts(L, az, k === 1), 'lily', N(k ? 6600 : 5400), N(110));
  }
  addStamens(fr, L);
}

/* leaf = the original petal surface in 'leaf' mode, bent toward a world-space hint */
function addLeaf(origin, axis, hint, L, W) {
  const fr = frame(origin, axis), back = [0, 0, -1];
  const az = Math.atan2(dot(back, fr.Y), dot(back, fr.X));            // blade faces the viewer, tip arches slightly away
  const tang = add(mul(fr.X, -Math.sin(az)), mul(fr.Y, Math.cos(az)));   // blade width direction
  const side = dot(tang, hint) >= 0 ? 1 : -1;                         // bend sideways toward the outward hint
  MOT.fl = 0.004; MOT.sw = 0.03; MOT.sz = 1;
  addPetal(fr, { L, W: L * (W || 0.21), az, phi0: rnd(0.10, 0.22), a1: rnd(0.12, 0.3), a2: rnd(0.15, 0.4), tw: rnd(-.3, .3), bend: side * rnd(0.16, 0.34), k: 0.45, ruf: 0.04, fr: 9, ph: rnd(0, TAU) },
    'leaf', N(2600 * L), N(50));
}

/* unopened bud: tapered oval, pointed tip, six darker seams */
function addBud(center, axis, L) {
  const fr = frame(center, axis), n = N(4200 * L), off = rnd(0, TAU);
  MOT.fl = 0.003; MOT.sw = 0.012; MOT.sz = 1;
  for (let i = 0; i < n; i++) {
    const s = rand(), th = rnd(0, TAU), rib = Math.cos(6 * th + off);
    const prof = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.75);
    const rad = 0.165 * L * prof * (1 + 0.045 * rib);
    const p = fr.pt([rad * Math.cos(th), rad * Math.sin(th), s * L]);
    let nn = fr.dir(norm([Math.cos(th), Math.sin(th), 0.25 - s * 0.5])); if (nn[2] < 0) nn = nn.map(x => -x);
    let c = mix3([0.62, 0.76, 0.30], [0.90, 0.93, 0.48], smooth(0.03, 0.45, s));
    c = mix3(c, [0.92, 0.95, 0.62], smooth(0.75, 1, s) * 0.4);
    if (rib < -0.86) c = mix3(c, [0.38, 0.54, 0.16], 0.65);
    const sh = (0.45 + 0.70 * diffuse(nn)) * rnd(0.92, 1.08) * depthShade(p[2]);
    put(PTS, p, shade(c, sh), ZERO, rand(), 0, 0.003 * (0.3 + s), 0.012 * s, 1);
  }
}

/* stem: quadratic Bezier tube with a proper moving frame (works for slanted stems) */
function addStem(a, ctrl, b, rad, dens) {
  const len = dist(a, ctrl) + dist(ctrl, b), n = N(len * (dens || 900));
  for (let i = 0; i < n; i++) {
    const t = (i + rand()) / n, m = 1 - t, th = rnd(0, TAU);
    const c = [0, 1, 2].map(q => m * m * a[q] + 2 * m * t * ctrl[q] + t * t * b[q]);
    const T = norm([0, 1, 2].map(q => 2 * m * (ctrl[q] - a[q]) + 2 * t * (b[q] - ctrl[q])));
    let N1 = cross(T, [0, 0, 1]); if (Math.hypot(...N1) < 0.2) N1 = cross(T, [1, 0, 0]); N1 = norm(N1);
    const N2 = cross(T, N1), nn = add(mul(N1, Math.cos(th)), mul(N2, Math.sin(th)));
    const p = add(c, mul(nn, rad));
    const sh = (0.35 + 0.75 * diffuse(faceCam(nn))) * rnd(0.85, 1.12);
    put(PTS, p, shade(C.stem, sh), ZERO, rand(), 0, 0.003, 0, 1);
  }
}

/* ---------------------------------------------------------------- ROSE ----
   Garden rose built from individually shaped petal meshes (no rings, no coils).
   ~35 petals are placed on a golden-angle spiral so neighbours overlap irregularly:
     centre  (7)  : small, tightly folded petals that curl over the axis
     middle (12)  : medium cupped petals, tips rolling gently outward
     outer  (16)  : broad rounded petals that open and flare, wavy rims, uneven openness
   Every petal is a smooth curved surface (centre-line profile + width law + cup +
   edge droop + rim ripple). Lighting is baked, including a contact-shadow pass so the
   edge of each petal casts a soft shadow onto the petal beneath it.               */
const ROSE_PAL = {
  inner: [0.83, 0.47, 0.59],   // medium dusty pink
  mid:   [0.93, 0.60, 0.71],   // soft rose pink
  outer: [0.975, 0.76, 0.83],   // pale blush
  base:  [0.78, 0.38, 0.51],   // subtly deeper petal bases
  glow:  [1.00, 0.91, 0.91],   // warm pink-white highlight
};
function addRose(center, axis, R, o = {}) {
  const fr = frame(center, axis), tint = o.tint || 0;
  MOT.fl = 0.004; MOT.sw = 0; MOT.sz = 1;
  const NC = 7, NM = 12, NO = 16, NT = NC + NM + NO;
  const az0 = rnd(0, TAU), GA = 2.399963;
  const petals = [];
  for (let k = 0; k < NT; k++) {
    const stage = k < NC ? 0 : k < NC + NM ? 1 : 2;
    const s = stage === 0 ? k / NC : stage === 1 ? (k - NC) / NM : (k - NC - NM) / NO;   // 0..1 inside the stage
    const f = k / (NT - 1);
    const th = az0 + k * GA + rnd(-0.18, 0.18);
    let L, W, r0, z0, ta, tb, pw, cup, droop, rip, curlIn;
    if (stage === 0) {            // tightly folded centre
      L = R * (0.30 + 0.12 * s) * rnd(0.92, 1.08); W = L * rnd(0.62, 0.78);
      r0 = R * (0.012 + 0.020 * s); z0 = R * (0.16 + 0.04 * s);
      ta = rnd(-0.05, 0.12); tb = -(0.85 + 0.5 * s) + rnd(-0.15, 0.15); pw = 1.6;
      cup = -0.10; droop = 0.10; rip = 0.012; curlIn = 1;
    } else if (stage === 1) {     // cupped middle layers
      L = R * (0.46 + 0.20 * s) * rnd(0.92, 1.08); W = L * rnd(0.56, 0.68);
      r0 = R * (0.07 + 0.10 * s) * rnd(0.9, 1.1); z0 = R * (0.09 - 0.05 * s);
      ta = 0.10 + 0.22 * s + rnd(-0.06, 0.06); tb = 0.05 + 1.05 * s + rnd(-0.30, 0.30); pw = 1.9;
      cup = 0.0 + 0.10 * s; droop = 0.14; rip = 0.020; curlIn = 0;
    } else {                      // broad, open outer petals (some open much more than others)
      const open = rnd(0.0, 1.0);
      L = R * (0.62 + 0.14 * s) * rnd(0.94, 1.08); W = L * rnd(0.66, 0.84);
      r0 = R * (0.17 + 0.17 * s) * rnd(0.92, 1.08); z0 = R * (0.02 - 0.03 * s);
      ta = 0.28 + 0.30 * s + 0.25 * open; tb = 1.05 + 0.85 * s + 0.95 * open + rnd(-0.1, 0.1); pw = 2.2;
      cup = 0.16 + 0.08 * rand(); droop = 0.18; rip = 0.040 + 0.020 * rand(); curlIn = 0;
    }
    petals.push({
      stage, f, s, th, L, W, r0, z0, ta, tb, pw, cup, droop, rip, curlIn,
      fw: rnd(3.2, 5.2), ph: rnd(0, TAU), skew: rnd(-0.12, 0.12), notch: rnd(0.0, 0.05), ph2: rnd(0, TAU),
      jit: rnd(-0.035, 0.035), id: k,
    });
  }
  // ---- build every petal surface, sample it, keep points local for the shadow pass ----
  const NS = 40, P = [];          // P: sampled points {x,y,z, nx,ny,nz, id, c, u, v}
  petals.forEach(pt_ => {
    const { L, W, r0, z0, ta, tb, pw, th } = pt_;
    const rr = new Float32Array(NS + 1), zz = new Float32Array(NS + 1), tt = new Float32Array(NS + 1);
    const rMin = R * 0.008;
    let r = r0, z = z0;
    for (let i = 0; i <= NS; i++) {
      const a = i / NS, tau = ta + (tb - ta) * Math.pow(a, pw);
      rr[i] = r; zz[i] = z; tt[i] = tau;
      r = Math.max(rMin, r + Math.sin(tau) * L / NS); z += Math.cos(tau) * L / NS;
    }
    // width law: narrow claw at the base, widest at ~62 %, broad rounded top
    const wl = a => {
      let w;
      if (a < 0.62) w = 0.30 + 0.70 * Math.pow(smooth(0, 0.62, a), 0.75);
      else { const q = (a - 0.62) / 0.38; w = Math.sqrt(Math.max(0, 1 - q * q * (0.92 + pt_.notch))); }
      return W * w * (1 + 0.05 * Math.sin(a * 4.0 + pt_.ph2));
    };
    const pos = (a, b) => {
      a = clamp(a, 0, 1);
      const fi = a * NS, i = Math.min(NS - 1, fi | 0), t = fi - i;
      let pr = rr[i] + (rr[i + 1] - rr[i]) * t, pz = zz[i] + (zz[i + 1] - zz[i]) * t, tau = tt[i] + (tt[i + 1] - tt[i]) * t;
      const w = wl(a), sv = b * w + pt_.skew * a * W;
      const nr = -Math.cos(tau), nz = Math.sin(tau);                 // profile normal (points toward the axis side)
      const edge = b * b, rimM = smooth(0.35, 1.0, a);
      // lateral cup + edge droop, rim ripple along the normal
      const dn = -pt_.cup * edge * w * rimM * 0.9
               + pt_.rip * R * Math.sin(b * pt_.fw + pt_.ph + a * 2.2) * smooth(0.45, 1, a) * (0.4 + 0.6 * Math.abs(b))
               + pt_.rip * R * 0.5 * Math.sin(b * pt_.fw * 2.1 - pt_.ph2) * smooth(0.7, 1, a);
      pr += nr * dn * -1; pz += nz * dn * -1;
      pz -= pt_.droop * edge * w * smooth(0.55, 1, a) * 0.7;
      const rad = Math.max(pr, R * 0.01), span = Math.min(1.35, Math.abs(sv) / Math.max(rad, 0.55 * w + R * 0.02));
      const phi = th + Math.sign(sv) * span;
      return [rad * Math.cos(phi), rad * Math.sin(phi), pz];
    };
    // inverse-CDF table so points are spread evenly over the area (not crowded at the narrow base)
    const NT2 = 48, cdf = new Float32Array(NT2 + 1);
    for (let i = 1; i <= NT2; i++) { const a = (i - 0.5) / NT2, a2 = (i - 1) / NT2, a3 = i / NT2; cdf[i] = cdf[i - 1] + wl(a) * dist(pos(a2, 0), pos(a3, 0)); }
    const area = cdf[NT2] * 2 * 1.08;
    const np = N(Math.min(6500, area * 2.4 / (0.785 * 0.0108 * 0.0108 * 0.52)));
    const inv = x => { const tgt = x * cdf[NT2]; let lo = 0, hi = NT2; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] < tgt) lo = m; else hi = m; } return (lo + (tgt - cdf[lo]) / Math.max(1e-9, cdf[hi] - cdf[lo])) / NT2; };
    const q1 = rand(), q2 = rand(), ph = pt_.ph;
    const base = pt_.stage === 0 ? mix3(ROSE_PAL.inner, ROSE_PAL.mid, pt_.s * 0.35)
               : pt_.stage === 1 ? mix3(mix3(ROSE_PAL.inner, ROSE_PAL.mid, 0.45), ROSE_PAL.mid, pt_.s)
               : mix3(ROSE_PAL.mid, ROSE_PAL.outer, smooth(0.0, 0.75, pt_.s) * 0.95 + 0.05);
    const cT = mix3(base, [0.90, 0.58, 0.68], tint);
    for (let i = 0; i < np; i++) {
      const a = inv(fr1(q1 + R2A * i)), b = fr1(q2 + R2B * i) * 2 - 1, ab = Math.abs(b), e = 0.012;
      const p0 = pos(a, b), pa = pos(Math.min(1.2, a + e), b), pb = pos(a, b + e);
      let nl = norm(cross(sub(pa, p0), sub(pb, p0)));
      const wp = fr.pt(p0);
      let n = faceCam(fr.dir(nl));
      let c = [cT[0] + pt_.jit, cT[1] + pt_.jit * 0.6, cT[2] + pt_.jit * 0.6];
      const vein = smooth(0.12, 0.0, Math.abs(Math.sin(Math.PI * (b * 4 + 0.35 * Math.sin(a * 6 + ph))))) * (1 - smooth(0.5, 1, a));
      c = mix3(c, ROSE_PAL.base, vein * 0.10);
      c = mix3(c, ROSE_PAL.base, (1 - smooth(0.0, 0.42, a)) * 0.50);                          // deeper petal base
      c = mix3(c, ROSE_PAL.glow, smooth(0.90, 1.0, a) * 0.30 + smooth(0.86, 1.0, ab) * smooth(0.45, 0.9, a) * 0.16); // soft edge highlight, not an outline
      P.push({ p: p0, w: wp, n, c, id: pt_.id, a, b });
    }
  });
  // ---- contact-shadow / ambient-occlusion pass (local frame) ----
  const camL = [dot(fr.X, [0, 0, 1]), dot(fr.Y, [0, 0, 1]), dot(fr.Z, [0, 0, 1])];
  const lgtL = [dot(fr.X, LIGHT), dot(fr.Y, LIGHT), dot(fr.Z, LIGHT)];
  const dirO = norm([0.55 * lgtL[0] + 0.35 * camL[0], 0.55 * lgtL[1] + 0.35 * camL[1], 0.55 * lgtL[2] + 0.35 * camL[2] + 0.45]);
  const rmax = R * 0.20, cell = rmax, inv = 1 / cell, grid = new Map(), STEP = 12;
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const OX = [], OY = [], OZ = [], OI = [];
  for (let i = 0; i < P.length; i += STEP) {      // sparse occluder set keeps the pass fast
    const q = P[i].p, kk = key(Math.floor(q[0] * inv), Math.floor(q[1] * inv), Math.floor(q[2] * inv));
    let g = grid.get(kk); if (!g) { g = []; grid.set(kk, g); }
    g.push(OX.length); OX.push(q[0]); OY.push(q[1]); OZ.push(q[2]); OI.push(P[i].id);
  }
  const dens = Q, dx0 = dirO[0], dy0 = dirO[1], dz0 = dirO[2], rmax2 = rmax * rmax;
  for (let i = 0; i < P.length; i++) {
    const A = P[i], p = A.p, px = p[0], py = p[1], pz = p[2], kx = Math.floor(px * inv), ky = Math.floor(py * inv), kz = Math.floor(pz * inv);
    let occ = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const g = grid.get(key(kx + dx, ky + dy, kz + dz)); if (!g) continue;
      for (let m = 0; m < g.length; m++) {
        const j = g[m]; if (OI[j] === A.id) continue;
        const wx = OX[j] - px, wy = OY[j] - py, wz = OZ[j] - pz, d2 = wx * wx + wy * wy + wz * wz;
        if (d2 > rmax2 || d2 < 1e-12) continue;
        const d = Math.sqrt(d2), cs = (wx * dx0 + wy * dy0 + wz * dz0) / d;
        if (cs < 0.30) continue;
        const k = 1 - d / rmax; occ += k * k * (cs - 0.30);
      }
    }
    A.ao = Math.exp(-occ * 0.16 * (STEP / 2) / dens);
  }
  // ---- emit ----
  for (let i = 0; i < P.length; i++) {
    const A = P[i], n = A.n, diff = diffuse(n);
    const spec = Math.pow(Math.max(0, dot(n, HALF)), 26) * 0.22;
    let sh = (0.78 + 0.40 * diff) * (0.58 + 0.42 * A.ao) * (0.97 + 0.06 * rand()) * (0.94 + 0.06 * depthShade(A.w[2]));
    if (rand() < 0.012) sh *= 1.12;
    let c = mix3(A.c, [0.66, 0.27, 0.42], (1 - A.ao) * 0.55);   // shadows turn deeper rose, not grey
    c = mix3(c, ROSE_PAL.glow, clamp(spec));
    put(PTS, A.w, shade(c, sh), ZERO, rand(), 0, 0.004, 0, 0.92);
  }
}

/* --------------------------------------------------------------- PAPER ---- */
const PB = [0.14, -0.50, 0.0];                         // binding point (ribbon)
const SHEET_DEF = { cup: 0.08, roll: 0, fold: 0, arch: 0, pleat: 0.02, pf: 5, pp: 0, rl: 0, rr: 0, sf: 0.2,
  ru: [0.05, 0.04], rv: [0.05, 0.04], t: 0.1, tg: 0, tu: 0, lip: 0.35, dens: 1, dark: 1, rib: 0, flip: 0 };
const sheetList = [];
let RIB = null;                                         // ribbon plan (for soft shadow on paper)

function ribbonShadow(x, y) {
  if (!RIB) return 1;
  const sx = x - 0.018, sy = y + 0.03; let best = 9;
  for (let k = 0; k < RIB.poly.length; k++) {
    const q = RIB.poly[k], d = Math.hypot(sx - q[0], sy - q[1]) - q[2];
    if (d < best) best = d;
  }
  return 1 - 0.30 * smooth(0.06, -0.01, best);
}

function addSheet(S0) {
  const S = Object.assign({}, SHEET_DEF, S0);
  const m0 = lerp3(S.p00, S.p10, .5), m1 = lerp3(S.p01, S.p11, .5);
  const Vd = norm(sub(m1, m0)), Ud = norm(sub(lerp3(S.p10, S.p11, .5), lerp3(S.p00, S.p01, .5)));
  let N0 = norm(cross(Ud, Vd)); if (N0[2] < 0) N0 = mul(N0, -1); if (S.flip) N0 = mul(N0, -1);
  const bil = (u, v) => lerp3(lerp3(S.p00, S.p10, u), lerp3(S.p01, S.p11, u), v);
  const edgeRoll = (t, w) => Math.pow(smooth(1 - w, 1, t), 2);
  const pos = (u, v) => {
    const P = bil(u, v), su = Math.sin(Math.PI * u);
    const off = S.cup * su * Math.pow(v, 0.9)
      + S.roll * edgeRoll(v, S.fold + 0.12)
      + S.rl * edgeRoll(1 - u, S.sf) * smooth(0.05, 0.4, v) + S.rr * edgeRoll(u, S.sf) * smooth(0.05, 0.4, v)
      + S.pleat * v * Math.sin(u * S.pf + S.pp) * smooth(0.05, 0.5, v)
      + 0.010 * Math.sin(v * 7 + u * 5 + S.pp) * v;
    const ar = S.arch * su * v * v * v;
    return [P[0] + N0[0] * off + Vd[0] * ar, P[1] + N0[1] * off + Vd[1] * ar, P[2] + N0[2] * off + Vd[2] * ar];
  };
  const inside = (u, v) => {
    if (v > 1 - S.rv[0] && u < S.ru[0]) { const du = (S.ru[0] - u) / S.ru[0], dv = (v - (1 - S.rv[0])) / S.rv[0]; if (du * du + dv * dv > 1) return false; }
    if (v > 1 - S.rv[1] && u > 1 - S.ru[1]) { const du = (u - (1 - S.ru[1])) / S.ru[1], dv = (v - (1 - S.rv[1])) / S.rv[1]; if (du * du + dv * dv > 1) return false; }
    return true;
  };
  const sp = 0.0088 * S.dens / Math.sqrt(Q), nv = Math.max(2, Math.ceil(dist(m0, m1) * 1.12 / sp));
  const colA = mix3(C.paperW, C.paperB, S.t);
  for (let j = 0; j < nv; j++) {
    const vc = (j + 0.5) / nv, w = dist(bil(0, vc), bil(1, vc)), nu = Math.max(1, Math.ceil(w * 1.05 / sp));
    for (let i = 0; i < nu; i++) {
      const v = (j + rand()) / nv, u = (i + rand()) / nu; if (!inside(u, v)) continue;
      const P = pos(u, v), e = 0.004, Pu = pos(u + e, v), Pv = pos(u, v + e);
      const n = faceCam(norm(cross(sub(Pu, P), sub(Pv, P))));
      const tone = clamp(S.t + S.tg * (v - 0.5) + S.tu * (u - 0.5));
      let c = mix3(C.paperW, C.paperB, tone);
      let lip = 0;
      if (S.fold > 0 && v > 1 - S.fold) lip = 1;
      if (S.rl && u > 1 - S.sf * 0.6) lip = 1;
      if (S.rr && u < S.sf * 0.6) lip = 1;
      if (lip) { c = mix3(C.paperW, C.paperBd, S.lip); }
      let sh = (0.56 + 0.52 * Math.pow(diffuse(n) * 0.85 + 0.15, 0.9)) * S.dark;
      sh *= 0.66 + 0.34 * smooth(0.0, 0.32, v);                       // deeper toward the gathered base
      if (lip) sh *= 0.9 + 0.12 * Math.sin(Math.PI * clamp((v - (1 - S.fold)) / Math.max(S.fold, 1e-3)));
      if (v > 0.992 || u < 0.006 || u > 0.994) sh *= 0.93;
      if (S.fold > 0 && Math.abs(v - (1 - S.fold)) < 0.012) sh *= 0.86;   // fold crease              // crisp paper edge
      if (S.rib) sh *= ribbonShadow(P[0], P[1]);
      sh *= rnd(0.975, 1.025);
      put(PTS, P, shade(c, sh), ZERO, rand(), 0, 0.0025, 0, 1.55 * Math.sqrt(S.dens));
    }
  }
}

/* cone skirt under the ribbon */
const CONE = { A: [0.16, -0.545, 0.03], D: norm([0.16, -1, -0.32]), H: 1.28, Rr: 0.72 };
const HM = { x0: -1.4, y0: -2.4, res: 0.02, nx: 160, ny: 130, z: null };
function conePos(h, phi) {
  const { A, D, H, Rr } = CONE, E1 = norm(cross([0, 0, 1], D)), E2 = cross(D, E1);
  let r = Rr * Math.pow(h, 0.85) * (1 + 0.06 * Math.sin(phi * 3 + 0.8) + 0.04 * Math.sin(phi * 5 + 2.1) * h);
  r *= 1 + 0.05 * h * Math.cos(phi * 6 + 1.3);
  const hl = h * H * (1 + 0.03 * Math.sin(phi * 2 + 0.4));
  return add(add(A, mul(D, hl)), add(mul(E1, r * Math.cos(phi)), mul(E2, r * Math.sin(phi))));
}
function addCone() {
  HM.z = new Float32Array(HM.nx * HM.ny).fill(-1e9);
  const sp = 0.0088 / Math.sqrt(Q), nh = Math.ceil(CONE.H / sp);
  const p0 = Math.PI / 2 - 2.0, p1 = Math.PI / 2 + 2.0;
  for (let j = 0; j < nh; j++) {
    const hc = 0.015 + 0.985 * (j + 0.5) / nh, rowLen = CONE.Rr * Math.pow(hc, 0.85) * (p1 - p0), nu = Math.max(1, Math.ceil(rowLen / sp));
    for (let i = 0; i < nu; i++) {
      const h = 0.015 + 0.985 * (j + rand()) / nh, phi = p0 + (p1 - p0) * (i + rand()) / nu, P = conePos(h, phi), e = 0.004;
      const Pa = conePos(Math.min(1, h + e), phi), Pb = conePos(h, phi + e);
      const n = faceCam(norm(cross(sub(Pa, P), sub(Pb, P))));
      const tone = clamp(0.14 + 0.45 * (1 + Math.cos(phi)) / 2 + 0.08 * Math.sin(phi * 4));
      let c = mix3(C.paperW, C.paperB, tone);
      let sh = (0.58 + 0.50 * Math.pow(diffuse(n) * 0.85 + 0.15, 0.9)) * (0.62 + 0.38 * smooth(0, 0.35, h));
      if (h > 0.985) sh *= 0.92;
      sh *= ribbonShadow(P[0], P[1]) * rnd(0.975, 1.025);
      put(PTS, P, shade(c, sh), ZERO, rand(), 0, 0.0025, 0, 1.8);
      const gx = ((P[0] - HM.x0) / HM.res) | 0, gy = ((P[1] - HM.y0) / HM.res) | 0;
      if (gx >= 0 && gx < HM.nx && gy >= 0 && gy < HM.ny && P[2] > HM.z[gy * HM.nx + gx]) HM.z[gy * HM.nx + gx] = P[2];
    }
  }
  // close pinholes in the height map (max-filter twice)
  for (let pass = 0; pass < 2; pass++) {
    const src = HM.z.slice();
    for (let y = 1; y < HM.ny - 1; y++) for (let x = 1; x < HM.nx - 1; x++) {
      let m = src[y * HM.nx + x];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = src[(y + dy) * HM.nx + x + dx]; if (v > m) m = v; }
      HM.z[y * HM.nx + x] = m;
    }
  }
}
function coneZ(x, y) {
  const gx = Math.round((x - HM.x0) / HM.res), gy = Math.round((y - HM.y0) / HM.res);
  if (gx < 0 || gx >= HM.nx || gy < 0 || gy >= HM.ny) return -1e9;
  return HM.z[gy * HM.nx + gx];
}

/* --------------------------------------------------------------- RIBBON --- */
const KNOT = [0.16, -0.535, 0.17];
function catmull(pts, steps) {
  const out = [], n = pts.length - 1;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps * n, k = Math.min(n - 1, f | 0), t = f - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(n, k + 2)], o = [0, 0, 0];
    for (let q = 0; q < 3; q++) { const a = p0[q], b = p1[q], c = p2[q], d = p3[q];
      o[q] = 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t); }
    out.push(o);
  }
  return out;
}
const rotAbout = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), k = cross(ax, v), d = dot(ax, v);
  return [v[0] * c + k[0] * s + ax[0] * d * (1 - c), v[1] * c + k[1] * s + ax[1] * d * (1 - c), v[2] * c + k[2] * s + ax[2] * d * (1 - c)]; };

function loopCurve(axisAng, Lx, Ly, lift, ph) {
  const ax = [Math.cos(axisAng), Math.sin(axisAng)], pts = [], NS = 64;
  for (let i = 0; i <= NS; i++) {
    const th = i / NS * TAU, a = Lx * 0.5 * (1 - Math.cos(th)), b = Ly * 0.5 * Math.sin(th) * Math.pow(0.5 * (1 - Math.cos(th)), 0.35);
    pts.push([KNOT[0] + ax[0] * a - ax[1] * b, KNOT[1] + ax[1] * a + ax[0] * b,
      KNOT[2] + 0.012 + lift * Math.sin(th / 2) + 0.022 * Math.sin(th * 2 + ph)]);
  }
  return pts;
}
function tailCtrl(xy) { return xy.map(p => [p[0], p[1], 0]); }

function buildRibbonPlan() {
  const loopR = loopCurve(0.20, 0.80, 0.42, 0.10, 0.5), loopL = loopCurve(Math.PI + 0.42, 0.74, 0.40, 0.09, 2.0);
  const tailL = catmull(tailCtrl([[0.15, -0.55], [0.10, -0.80], [-0.02, -1.15], [-0.12, -1.55], [-0.24, -1.98]]), 120);
  const tailR = catmull(tailCtrl([[0.19, -0.56], [0.28, -0.84], [0.48, -1.16], [0.76, -1.48], [1.06, -1.76]]), 120);
  const poly = [];
  [loopR, loopL].forEach(l => l.forEach((p, i) => { if (i % 3 === 0) poly.push([p[0], p[1], 0.085]); }));
  [tailL, tailR].forEach(l => l.forEach((p, i) => { if (i % 4 === 0) poly.push([p[0], p[1], 0.085]); }));
  poly.push([KNOT[0], KNOT[1], 0.1]);
  RIB = { loopR, loopL, tailL, tailR, poly };
}

function addBand(Cl, Wf, o) {
  const NP = Cl.length - 1, T = [], W = [], s = [0];
  for (let i = 0; i <= NP; i++) { T[i] = norm(sub(Cl[Math.min(NP, i + 1)], Cl[Math.max(0, i - 1)])); if (i) s[i] = s[i - 1] + dist(Cl[i], Cl[i - 1]); }
  for (let i = 0; i <= NP; i++) W[i] = Wf(i / NP, T[i]);
  const len = s[NP], sp = 0.0078 / Math.sqrt(Q), rows = Math.ceil(len / sp);
  let idx = 0;
  const nc = Math.max(2, Math.ceil(2 * o.w / sp));
  for (let r = 0; r < rows; r++) for (let c = 0; c < nc; c++) {
    const sr = (r + rand()) / rows * len; idx = 0; { let lo = 0, hi = NP - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m] <= sr) lo = m; else hi = m - 1; } idx = lo; }
    const f = clamp((sr - s[idx]) / Math.max(1e-6, s[idx + 1] - s[idx])), tt = sr / len;
    const P = lerp3(Cl[idx], Cl[idx + 1], f), Tg = norm(lerp3(T[idx], T[idx + 1], f)), Wd = norm(lerp3(W[idx], W[idx + 1], f));
    const w = o.w * (o.wf ? o.wf(tt) : 1);
    let Nf = norm(cross(Tg, Wd)); Nf = faceCam(Nf);
    {
      const v = ((c + rand()) / nc) * 2 - 1;
      if (o.notch && tt > 1 - o.notch * (1 - Math.abs(v))) continue;
      const cupH = o.cup * w * (1 - v * v);
      const p = add(add(P, mul(Wd, v * w)), mul(Nf, cupH));
      const n = norm(add(Nf, mul(Wd, 2 * o.cup * v)));
      const ndl = diffuse(n), spec = Math.pow(Math.max(0, dot(n, HALF)), 20), fres = Math.pow(1 - Math.max(0, n[2]), 2);
      let col = mix3(C.satin, [0.94, 0.56, 0.69], 0.25 * Math.abs(v));
      let sh = 0.64 + 0.46 * ndl + 0.07 * fres;
      if (Math.abs(v) > 0.9) sh *= 0.92;
      col = mix3(shade(col, sh), [1.0, 0.93, 0.95], clamp(spec * 0.42));
      put(PTS, p, col, ZERO, rand(), 0, o.fl, o.sw ? o.sw * tt * tt : 0, 1.3);
    }
  }
}

function addRibbon() {
  const R = RIB;
  MOT.fl = 0.003;
  const wLoop = 0.085;
  [[R.loopR, 0.95], [R.loopL, -1.0]].forEach(([cl, tw]) => {
    addBand(cl, (t, T) => { const w0 = norm(cross([0, 0, 1], T)); return rotAbout(w0, T, tw * (Math.sin(t * TAU) + 0.35 * Math.sin(t * TAU * 2 + 1))); },
      { w: wLoop, cup: 0.035, fl: 0.003, sw: 0 });
  });
  // tails: hug the cone, then hang free; z comes from the paper height-map
  [[R.tailL, -0.35, 0.00], [R.tailR, 0.30, 0.03]].forEach(([cl, tw, swing]) => {
    let last = KNOT[2] - 0.02;
    cl.forEach((p, i) => { const z = coneZ(p[0], p[1]); if (z > -1e8) last = Math.max(last * 0.0 + z + 0.03, i < 4 ? KNOT[2] - 0.03 : -1e9); p[2] = last; });
    for (let k = 0; k < 4; k++) for (let i = 1; i < cl.length - 1; i++) cl[i][2] = (cl[i - 1][2] + cl[i][2] * 2 + cl[i + 1][2]) / 4;
    cl.forEach((p, i) => { const z = coneZ(p[0], p[1]); if (z > -1e8 && p[2] < z + 0.026) p[2] = z + 0.026; });
    addBand(cl, (t, T) => rotAbout(norm(cross([0, 0, 1], T)), T, tw * Math.sin(t * 5) * t),
      { w: 0.092, cup: 0.03, notch: 0.075, fl: 0.002, sw: 0.035 });
  });
  // knot: small pillowed cushion
  const nk = N(900);
  for (let i = 0; i < nk; i++) {
    const u = rnd(-1, 1), v = rnd(-1, 1);
    const z = 0.05 * Math.pow(1 - u * u, 0.6) * Math.pow(1 - v * v, 0.45);
    const p = [KNOT[0] + 0.075 * u * (1 + 0.12 * v), KNOT[1] + 0.095 * v, KNOT[2] + 0.012 + z];
    const n = norm([u * 0.5, v * 0.45, 1]);
    let sh = 0.62 + 0.5 * diffuse(n) + 0.12 * Math.cos(u * 4);
    const spec = Math.pow(Math.max(0, dot(n, HALF)), 20);
    put(PTS, p, mix3(shade(mix3(C.satin, [0.92, 0.52, 0.66], 0.35), sh), [1, .93, .95], spec * 0.6), ZERO, rand(), 0, 0.002, 0, 1.3);
  }
}

/* ------------------------------------------------------- BABY'S BREATH --- */
function gypFlower(p, depth) {
  const k = rand() < 0.5 ? 5 : 4, r = rnd(0.0042, 0.0062), a0 = rnd(0, TAU), n = rnd(0.88, 1.0) * depthShade(p[2] + depth);
  const nx = [rnd(-.3, .3), rnd(-.3, .3), 1]; const u = norm(cross(nx, [0, 1, 0])), v = cross(nx, u);
  for (let i = 0; i < k; i++) {
    const a = a0 + i * TAU / k;
    const q = add(p, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r)));
    put(PTS, q, shade(mix3([1, 1, 0.99], [0.99, 0.97, 0.90], rand() * 0.5), n), ZERO, rand(), 0, 0.010, 0.012, 0.8);
  }
  put(PTS, p, shade([0.96, 0.90, 0.62], n), ZERO, rand(), 0, 0.010, 0.012, 0.75);
}
function gypLine(a, b, col, al) {
  put(CONN, a, col, ZERO, rand(), 0, 0.006, 0.01, 1); put(CONN, b, col, ZERO, rand(), 0, 0.006, 0.01, 1);
}
function gypBranch(P0, dir, len, level) {
  const segs = 3, pts = [P0]; let p = P0, d = dir;
  for (let s = 0; s < segs; s++) {
    d = norm(add(d, [rnd(-.3, .3), rnd(-.2, .3), rnd(-.3, .3)]));
    const q = add(p, mul(d, len / segs)); gypLine(p, q, [0.60, 0.70, 0.46]); pts.push(q); p = q;
  }
  if (level < 2) {
    const kids = level === 0 ? [[1, 2], [2, 2], [3, 3]] : [[2, 2], [3, 2]];
    for (const [pi, nk] of kids) for (let k = 0; k < nk; k++) {
      const nd = norm(add(d, [rnd(-.9, .9), rnd(-.5, .7), rnd(-.9, .9)]));
      gypBranch(pts[pi], nd, len * rnd(0.5, 0.62), level + 1);
    }
  }
  const nf = Math.max(2, Math.round((level === 2 ? 5 : 2) * Math.sqrt(Q) + 0.5));
  for (let i = 0; i < nf; i++) {
    const q = add(p, [rnd(-.03, .03), rnd(-.03, .03), rnd(-.03, .03)]);
    gypLine(p, q, [0.80, 0.86, 0.66]); gypFlower(q, 0);
  }
}
function addGypsophila(list) {
  for (const s of list) {
    const P0 = s.p, d = norm(s.d);
    // visible main stalk reaching back toward the bouquet's gathered centre
    const back = [PB[0] + rnd(-0.06, 0.06), PB[1] + 0.2 + rnd(0, 0.4), PB[2] + rnd(-0.1, 0.05)];
    const mid = lerp3(P0, back, 0.5); mid[2] += 0.05;
    let prev = back;
    for (let i = 1; i <= 8; i++) { const t = i / 8, m = 1 - t, q = [0, 1, 2].map(k => m * m * back[k] + 2 * m * t * mid[k] + t * t * P0[k]); gypLine(prev, q, [0.52, 0.64, 0.42]); prev = q; }
    gypBranch(P0, d, s.len || 0.30, 0);
  }
}

/* ===================================================== SCENE COMPOSITION == */
const LILIES = [
  { c: [-0.20, 1.00, 0.46], a: [-0.25, 0.38, 0.9], L: 0.74 },
  { c: [0.46, 0.66, 0.34], a: [0.48, 0.15, 0.86], L: 0.70 },
  { c: [-0.30, 0.17, 0.30], a: [-0.08, 0.32, 0.95], L: 0.74 },
];
const ROSES = [
  { c: [0.20, 1.62, 0.12], a: [0.15, 0.25, 0.95], R: 0.22 },
  { c: [0.54, 1.30, 0.20], a: [0.30, 0.20, 0.93], R: 0.28 },
  { c: [0.90, 0.96, 0.15], a: [0.55, 0.10, 0.83], R: 0.24, tint: 0.1 },
  { c: [-0.64, 1.32, 0.15], a: [-0.40, 0.30, 0.86], R: 0.26 },
  { c: [-0.84, 0.70, 0.12], a: [-0.50, 0.10, 0.86], R: 0.25, tint: 0.1 },
  { c: [-0.93, 0.27, 0.12], a: [-0.55, 0.08, 0.83], R: 0.23 },
  { c: [-0.60, -0.03, 0.12], a: [-0.40, 0.05, 0.91], R: 0.20, tint: 0.1 },
  { c: [1.00, 0.52, 0.12], a: [0.60, 0.08, 0.80], R: 0.23 },
  { c: [0.66, 0.10, 0.14], a: [0.45, 0.05, 0.89], R: 0.20, tint: 0.1 },
  { c: [-0.02, 1.70, 0.08], a: [0.0, 0.30, 0.95], R: 0.20 },
  { c: [0.80, 1.40, 0.10], a: [0.40, 0.25, 0.88], R: 0.19, tint: 0.1 },
  { c: [-0.26, 1.50, 0.02], a: [0.0, 0.30, 0.95], R: 0.18 },
];
const BUDS = [
  { b: [-0.13, 1.53, 0.06], a: [-0.04, 1, 0.05], L: 0.60 },
  { b: [-0.40, 1.52, 0.06], a: [-0.50, 0.85, 0.10], L: 0.44 },
  { b: [-0.80, 1.03, 0.08], a: [-0.72, 0.68, 0.12], L: 0.44 },
  { b: [-0.86, 0.84, 0.08], a: [-0.80, 0.58, 0.12], L: 0.42 },
  { b: [0.06, 1.50, 0.04], a: [0.02, 1, 0.1], L: 0.26 },
];
const LEAVES = [
  { o: [0.10, -0.36, 0.05], d: [-0.35, 0.9, 0.3], h: [-1, 0.2, 0.3], L: 0.60 },
  { o: [0.18, -0.34, 0.05], d: [0.5, 0.8, 0.3], h: [1, 0.2, 0.3], L: 0.58 },
  { o: [0.00, 0.30, 0.0], d: [-0.2, 1, 0.25], h: [-1, 0, 0.3], L: 0.85 },
  { o: [0.30, 0.50, 0.0], d: [0.45, 0.9, 0.2], h: [1, 0, 0.3], L: 0.80 },
  { o: [0.40, 1.00, 0.08], d: [0.25, 1, 0.4], h: [1, 0, 0.3], L: 0.40 },
  { o: [0.30, 1.40, 0.10], d: [0.3, 1, 0.3], h: [1, 0, 0.3], L: 0.28 },
  { o: [-0.36, 1.30, 0.10], d: [-0.3, 1, 0.3], h: [-1, 0, 0.3], L: 0.34 },
  { o: [0.10, 1.10, 0.05], d: [0.1, 1, 0.4], h: [-1, 0.2, 0.3], L: 0.46 },
  { o: [-0.10, -0.05, 0.0], d: [-1, 0.5, 0.3], h: [-0.4, -1, 0.3], L: 0.70 },
  { o: [0.30, -0.05, 0.0], d: [1, 0.35, 0.3], h: [0.4, -1, 0.3], L: 0.70 },
];
const GYP = [
  // left cloud
  { p: [-0.55, 0.45, 0.16], d: [-0.9, 0.35, 0.3] }, { p: [-0.60, 0.80, 0.12], d: [-0.8, 0.5, 0.3] },
  { p: [-0.45, 0.18, 0.20], d: [-0.9, -0.1, 0.3] }, { p: [-0.70, 0.55, 0.24], d: [-0.8, 0.0, 0.4] },
  { p: [-0.62, 0.30, 0.22], d: [-0.8, -0.35, 0.4] }, { p: [-0.80, 0.95, 0.12], d: [-0.7, 0.6, 0.3] },
  { p: [-0.45, 0.62, 0.20], d: [-0.6, 0.1, 0.6] }, { p: [-0.55, 0.05, 0.22], d: [-0.7, -0.5, 0.4] },
  // above left rose
  { p: [-0.45, 1.20, 0.10], d: [-0.4, 0.9, 0.2], len: 0.26 }, { p: [-0.70, 1.55, 0.06], d: [-0.4, 0.8, 0.3], len: 0.22 },
  // right cloud
  { p: [0.60, 0.70, 0.12], d: [0.9, 0.35, 0.3] }, { p: [0.62, 1.10, 0.10], d: [0.8, 0.5, 0.3] },
  { p: [0.55, 0.35, 0.16], d: [0.9, 0.0, 0.3] }, { p: [0.80, 0.55, 0.18], d: [0.8, -0.1, 0.4] },
  { p: [0.78, 1.25, 0.10], d: [0.6, 0.7, 0.3] }, { p: [0.70, 0.85, 0.20], d: [0.8, 0.2, 0.5] },
  { p: [0.62, 0.15, 0.20], d: [0.8, -0.35, 0.4] }, { p: [0.9, 0.2, 0.10], d: [0.8, -0.1, 0.3], len: 0.24 },
  // under the right lily and between flowers
  { p: [0.25, 0.02, 0.22], d: [0.5, -0.1, 0.5], len: 0.24 }, { p: [0.10, 0.05, 0.26], d: [0.3, -0.3, 0.6], len: 0.22 },
  { p: [0.34, 1.15, 0.10], d: [0.1, 0.9, 0.3], len: 0.26 }, { p: [-0.05, 1.30, 0.06], d: [0.1, 1, 0.2], len: 0.22 },
  { p: [0.32, 0.30, 0.22], d: [0.6, 0.1, 0.5], len: 0.24 }, { p: [-0.42, -0.10, 0.2], d: [-0.4, -0.6, 0.5], len: 0.22 },
  { p: [1.0, 0.7, 0.08], d: [0.9, 0.3, 0.2], len: 0.22 }, { p: [-0.98, 0.5, 0.08], d: [-0.9, 0.2, 0.2], len: 0.22 },
];

const SHEETS = [
  // soft backing sheet that closes every gap behind the flowers
  { p00: [0.0, -0.45, -0.45], p10: [0.30, -0.45, -0.45], p01: [-1.1, 1.58, -0.72], p11: [1.25, 1.60, -0.72], cup: 0.10, t: 0.3, tg: 0.2, dens: 1.5, dark: 0.82 },
  // left back sheets
  { p00: [-0.02, -0.45, -0.34], p10: [0.20, -0.45, -0.34], p01: [-1.50, 1.38, -0.42], p11: [-0.45, 1.62, -0.55], arch: 0.08, cup: 0.10, roll: 0.02, fold: 0.07, lip: 0.35, t: 0.0, dens: 1.25, dark: 0.90 },
  // left lower sheet: closes the wedge between the left back sheet and the front-left white sheet
  { p00: [-0.02, -0.45, -0.30], p10: [0.22, -0.45, -0.30], p01: [-1.60, -0.08, -0.26], p11: [-1.52, 1.30, -0.36], arch: 0.05, cup: 0.10, roll: 0.0, fold: 0.0, t: 0.05, tg: 0.1, dens: 1.25, dark: 0.90 },
  // right back sheets (stepped corners, as in the photograph)
  { p00: [0.15, -0.45, -0.34], p10: [0.35, -0.45, -0.34], p01: [0.15, 1.56, -0.50], p11: [0.98, 1.72, -0.50], arch: 0.10, cup: 0.08, roll: 0.02, fold: 0.07, lip: 0.35, t: 0.0, dens: 1.25, dark: 0.90 },
  { p00: [0.20, -0.45, -0.30], p10: [0.40, -0.45, -0.30], p01: [0.92, 1.52, -0.42], p11: [1.50, 1.38, -0.35], arch: 0.06, cup: 0.10, roll: 0.02, fold: 0.08, lip: 0.3, t: 0.5, dens: 1.2, dark: 0.95 },
  { p00: [0.25, -0.45, -0.26], p10: [0.45, -0.45, -0.26], p01: [1.22, 1.26, -0.30], p11: [1.64, 1.08, -0.20], arch: 0.05, cup: 0.10, roll: 0.02, fold: 0.08, lip: 0.4, t: 0.0, dens: 1.2, dark: 0.97 },
  // front-right blush sheet with the long rolled diagonal edge
  { p00: [0.18, -0.46, 0.06], p10: [0.46, -0.50, 0.08], p01: [1.57, 1.07, 0.12], p11: [1.32, 0.30, 0.16], cup: 0.16, rl: 0.05, sf: 0.14, roll: 0.03, fold: 0.07, lip: 0.5, t: 0.62, tg: 0.1, rib: 1, ru: [0.06, 0.12], rv: [0.05, 0.12] },
  // front-left white sheet curling around the left
  { p00: [0.02, -0.48, 0.06], p10: [0.14, -0.52, 0.08], p01: [-1.57, 0.02, 0.15], p11: [-1.42, -0.36, 0.12], cup: 0.18, rr: 0.05, sf: 0.2, roll: 0.04, fold: 0.18, lip: 0.5, t: 0.08, rib: 1, ru: [0.08, 0.10], rv: [0.10, 0.12] },
];

function composeStages() {
  const rj = (s) => rnd(-s, s);
  return [
    ['Folding the paper…', () => { buildRibbonPlan(); SHEETS.forEach(s => addSheet(s)); addCone(); }],
    ['Tying the ribbon…', () => addRibbon()],
    ['Gathering stems…', () => {
      MOT.fl = 0.003; MOT.sw = 0; MOT.sz = 1;
      const ends = () => [PB[0] + rj(0.05), PB[1] + 0.02, PB[2] + rj(0.05)];
      LILIES.forEach(f => { const ax = norm(f.a); addStem(sub(f.c, mul(ax, 0.04)), add(sub(f.c, mul(ax, 0.5)), [0, -0.2, -0.05]), ends(), 0.018, 650); });
      ROSES.forEach(f => { const ax = norm(f.a); addStem(sub(f.c, mul(ax, f.R * 0.5)), add(sub(f.c, mul(ax, 0.45)), [0, -0.25, -0.05]), ends(), 0.017); });
      BUDS.forEach(f => { const ax = norm(f.a); addStem(f.b, add(sub(f.b, mul(ax, 0.3)), [0, -0.3, -0.02]), ends(), 0.016); });
      LEAVES.forEach(f => addStem(f.o, add(lerp3(f.o, PB, 0.5), [0, 0.0, 0.02]), ends(), 0.009, 450));
    }],
    ['Arranging leaves…', () => LEAVES.forEach(f => addLeaf(f.o, f.d, norm(f.h), f.L))],
    ['Opening the lilies…', () => LILIES.forEach(f => addLily(f.c, f.a, f.L))],
    ...ROSES.map(f => ['Curling the roses…', () => addRose(f.c, f.a, f.R, f)]),
    ['Adding buds…', () => BUDS.forEach(f => addBud(f.b, f.a, f.L))],
    ['Sprinkling baby’s breath…', () => addGypsophila(GYP)],
  ];
}


/* ============================================================ THREAD TEXT ===
   "Happy Birthday" written in twisted thread (3 strands) by a travelling needle.
   Stroke centre-lines were traced from a chancery script; they are drawn in writing order. */
const THREAD_DATA = {"Happy":{"w":1111,"h":469,"s":[[[55.0,322.0],[86.0,309.6],[121.0,301.6],[133.0,295.7],[144.0,287.0],[165.9,256.0],[180.7,218.0],[181.7,208.0],[178.9,203.7],[174.0,202.0],[161.0,205.0]],[[100.0,188.0],[109.3,169.0],[117.4,133.0],[123.9,121.0],[132.1,111.7],[146.0,101.8],[159.0,96.9],[176.0,93.8],[202.0,92.1],[207.0,94.3],[209.8,98.0],[209.6,110.0],[193.2,172.0],[190.6,190.9],[182.0,206.0]],[[111.0,170.0],[124.0,178.0]],[[191.0,194.0],[199.0,198.0],[291.0,196.0],[298.0,198.4],[302.6,205.0],[301.6,217.0],[287.4,275.0],[285.1,307.0],[292.0,312.1],[306.0,313.2],[340.0,309.8],[351.0,305.0]],[[212.0,97.0],[224.0,89.7],[243.0,85.0]],[[304.0,202.0],[330.3,117.0],[343.2,90.0],[354.1,73.0],[363.0,63.2],[371.0,58.1],[397.0,51.4],[417.0,43.0]],[[457.0,322.0],[469.0,298.0],[468.3,285.0],[465.9,281.1],[461.0,278.6],[449.0,281.4],[413.0,304.6],[390.0,310.0],[382.0,307.7],[378.4,298.0],[378.0,287.0],[381.4,253.0],[388.1,227.0],[403.3,194.0],[416.0,179.0],[427.0,170.4],[440.0,165.0],[458.0,162.0],[477.0,162.9],[488.9,165.9],[491.7,171.0],[489.6,191.0],[469.0,284.0]],[[470.0,302.0],[479.0,303.9],[498.0,298.9],[524.0,282.0],[531.0,272.0]],[[493.0,167.0],[518.0,158.0]],[[500.0,427.0],[516.0,421.0],[534.0,418.9],[542.0,411.9],[562.7,320.0],[568.7,308.0],[571.6,283.0],[585.3,219.0],[590.0,190.0],[589.7,185.0],[586.9,181.3],[577.0,179.2],[563.0,182.1],[547.0,189.1],[539.0,195.0]],[[543.0,415.0],[549.0,420.3],[554.0,422.0],[581.0,422.0],[601.0,418.0]],[[569.0,311.0],[597.0,315.7],[611.0,314.3],[630.0,309.2],[644.0,299.6],[655.7,288.0],[669.0,268.0],[678.9,244.0],[684.6,220.0],[687.6,185.0],[683.8,174.0],[677.0,168.3],[650.0,173.6],[609.0,198.1],[599.0,199.7],[590.0,193.0]],[[591.0,182.0],[607.0,160.0]],[[685.0,427.0],[701.0,421.0],[719.0,418.9],[727.0,411.9],[747.7,320.0],[753.7,308.0],[756.6,283.0],[770.3,219.0],[775.0,190.0],[774.7,185.0],[771.9,181.3],[762.0,179.2],[748.0,182.1],[732.0,189.1],[724.0,195.0]],[[728.0,415.0],[734.0,420.3],[739.0,422.0],[766.0,422.0],[786.0,418.0]],[[754.0,311.0],[782.0,315.7],[796.0,314.3],[815.0,309.2],[829.0,299.6],[840.7,288.0],[854.0,268.0],[863.9,244.0],[869.6,220.0],[872.6,185.0],[868.8,174.0],[862.0,168.3],[835.0,173.6],[794.0,198.1],[784.0,199.7],[775.0,193.0]],[[776.0,182.0],[792.0,160.0]],[[878.0,424.0],[901.0,415.3],[925.0,416.0],[954.0,412.0],[968.0,406.8],[979.0,399.0],[990.4,385.0],[1002.7,360.0],[1011.7,329.0],[1019.1,293.0],[1018.3,282.0],[1014.0,278.7],[1010.0,278.4],[1000.0,281.6],[967.0,301.6],[944.0,307.0],[934.3,305.1],[932.4,300.0],[936.4,266.0],[950.4,206.0],[952.7,182.1],[949.9,178.9],[945.0,178.0],[926.0,181.8],[911.0,189.0],[905.0,197.0]],[[954.0,180.0],[972.0,156.0]],[[1021.0,282.0],[1045.2,183.0],[1069.0,151.0]]]},"Birthday":{"w":1440,"h":469,"s":[[[74.0,216.0],[87.7,187.0],[90.6,165.0],[96.3,143.0],[110.4,121.3],[129.0,106.4],[147.0,97.4],[177.0,89.4],[197.0,87.4],[203.9,91.1],[206.6,98.0],[187.7,180.0],[188.7,190.0],[197.0,195.9],[237.0,194.8],[259.0,200.8],[274.1,213.0],[281.8,234.0],[275.3,263.0],[266.2,279.0],[253.0,293.2],[231.0,306.6],[211.0,312.6],[178.0,316.0],[126.0,313.0],[108.0,314.3],[79.0,324.0]],[[89.0,190.0],[105.0,201.0]],[[128.0,312.0],[136.0,297.0],[148.8,282.0],[163.8,257.0],[171.6,239.0],[183.9,194.0],[187.0,188.0]],[[208.0,93.0],[221.0,79.8],[231.0,66.0]],[[221.0,83.0],[254.0,85.6],[268.0,90.0],[283.2,103.0],[288.6,118.0],[284.8,139.0],[278.4,153.0],[264.0,170.7],[247.2,183.3],[240.0,195.0]],[[326.0,199.0],[332.0,191.8],[348.0,182.4],[367.0,178.0],[371.9,178.9],[374.7,182.1],[370.4,215.0],[357.6,271.0],[354.1,300.0],[356.3,305.1],[363.0,306.7],[383.0,302.4],[415.0,284.3],[422.0,276.0]],[[376.0,179.0],[390.0,160.0]],[[385.0,87.0],[397.0,90.6],[402.7,88.6],[409.0,66.0]],[[397.0,110.0],[398.0,91.0]],[[428.0,194.0],[432.2,188.7],[443.0,182.2],[461.0,176.6],[474.0,176.6],[487.0,185.3],[492.0,186.7],[500.0,184.8],[519.0,175.4],[541.0,169.7],[546.0,173.0],[551.0,192.0]],[[431.0,327.0],[446.6,310.0],[452.9,299.0],[473.9,219.0],[480.0,180.0]],[[481.0,179.0],[494.0,159.0]],[[544.0,168.0],[554.0,159.7],[564.0,155.0]],[[568.0,194.0],[591.0,188.0],[609.0,188.3],[615.2,194.0],[614.4,207.0],[601.0,268.0],[598.7,296.0],[603.2,305.3],[613.0,307.0],[633.0,302.6],[670.0,280.2],[676.0,273.0]],[[617.0,192.0],[623.2,178.0],[630.2,142.0],[651.0,114.0]],[[624.0,182.0],[632.0,186.9],[661.0,187.0],[688.0,181.0]],[[687.0,326.0],[701.8,308.0],[705.7,300.0],[727.9,209.0],[731.7,200.0],[733.6,185.0],[745.1,137.0],[752.7,112.0],[762.9,90.0],[775.7,72.0],[788.0,61.4],[798.0,57.1],[820.0,52.7],[847.0,42.0]],[[733.0,203.0],[740.0,206.7],[749.0,204.8],[789.0,181.2],[799.0,177.1],[814.0,175.0],[819.4,178.1],[817.3,205.0],[802.4,267.0],[799.2,298.0],[788.0,327.0]],[[800.0,302.0],[813.0,302.6],[830.0,297.8],[858.0,280.9],[866.0,272.0]],[[821.0,177.0],[834.0,160.0]],[[1047.0,271.0],[1038.0,281.8],[1013.0,298.4],[999.0,304.9],[987.0,307.0],[980.1,305.2],[977.3,301.0],[975.9,287.0],[972.0,282.7],[967.0,281.4],[956.0,284.8],[922.0,305.9],[903.0,310.7],[898.1,310.1],[895.1,307.7],[892.0,296.0],[894.8,264.0],[903.1,230.0],[909.6,213.0],[919.0,196.0],[932.0,181.0],[946.0,170.4],[957.0,165.8],[980.0,162.7],[995.0,166.3],[998.9,171.0],[996.4,197.0],[977.0,287.0]],[[1000.0,167.0],[1004.8,161.0],[1015.1,120.0],[1021.4,103.0],[1039.8,74.0],[1056.0,60.0],[1080.0,53.1],[1101.0,43.0]],[[1156.0,322.0],[1168.0,298.0],[1167.3,285.0],[1164.9,281.1],[1160.0,278.6],[1148.0,281.4],[1112.0,304.6],[1089.0,310.0],[1081.0,307.7],[1077.4,298.0],[1077.0,287.0],[1080.4,253.0],[1087.1,227.0],[1102.3,194.0],[1115.0,179.0],[1126.0,170.4],[1139.0,165.0],[1157.0,162.0],[1176.0,162.9],[1187.9,165.9],[1190.7,171.0],[1188.6,191.0],[1168.0,284.0]],[[1169.0,302.0],[1178.0,303.9],[1197.0,298.9],[1223.0,282.0],[1230.0,272.0]],[[1192.0,167.0],[1217.0,158.0]],[[1207.0,424.0],[1230.0,415.3],[1254.0,416.0],[1283.0,412.0],[1297.0,406.8],[1308.0,399.0],[1319.4,385.0],[1331.7,360.0],[1340.7,329.0],[1348.1,293.0],[1347.3,282.0],[1343.0,278.7],[1339.0,278.4],[1329.0,281.6],[1296.0,301.6],[1273.0,307.0],[1263.3,305.1],[1261.4,300.0],[1265.4,266.0],[1279.4,206.0],[1281.7,182.1],[1278.9,178.9],[1274.0,178.0],[1255.0,181.8],[1240.0,189.0],[1234.0,197.0]],[[1283.0,180.0],[1301.0,156.0]],[[1350.0,282.0],[1374.2,183.0],[1398.0,151.0]]]}};
const THRL = new Buf(), THRP = new Buf(), NDL = new Buf();
const TH = { strokes: [], total: 0, segTotal: 0, ready: false, travel: 0.35, vps: 6 };   // vps = line vertices per stitched segment
const THREAD_COLS = [[1.0, 0.80, 0.46], [1.0, 0.95, 0.88], [1.0, 0.62, 0.78]];
function crPoint(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return [0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3));
}
function buildThread() {
  THRL.n = 0; THRP.n = 0; TH.strokes = []; TH.total = 0; TH.segTotal = 0;
  const layout = [['Happy', 3.3, 3.5], ['Birthday', 3.3, 2.5]];     // word, width of the Birthday line (units), centre y
  const unit = layout[0][1] / THREAD_DATA.Birthday.w;                  // both words share one scale
  const R = 0.026, STEP = 0.0055, ZZ = 1.12, XS = 0.1;            // R = rope radius (was 0.0135: now ~2x thicker)
  const NSTR = 5, FAT = 0.0028;                                     // 5 twisted strands, each drawn as 2 parallel lines
  const coreSz = (2 * R * 0.92) / (0.0108 * PSCALE);                // solid rope core, same width on every device
  TH.vps = NSTR * 2 * 2;
  let seed = 7;
  for (const [word, , cy] of layout) {
    const d = THREAD_DATA[word], cx0 = d.w / 2, cy0 = d.h / 2;
    for (const raw of d.s) {
      const P = raw.map(([x, y]) => [(x - cx0) * unit + XS, cy - (y - cy0) * unit]);
      if (P.length < 2) continue;
      // dense catmull-rom resample
      const Q = [P[0]]; const ext = [P[0], ...P, P[P.length - 1]];
      for (let i = 1; i < ext.length - 2; i++) {
        const a = ext[i], b = ext[i + 1], n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
        for (let j = 1; j <= n; j++) Q.push(crPoint(ext[i - 1], a, b, ext[i + 2], j / n));
      }
      // re-space evenly
      const S = [Q[0]]; let acc = 0;
      for (let i = 1; i < Q.length; i++) { acc += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); if (acc >= STEP) { S.push(Q[i]); acc = 0; } }
      if (S.length < 3) continue;
      const st = { a: [S[0][0], S[0][1]], b: [S[S.length - 1][0], S[S.length - 1][1]], seg0: TH.segTotal, nseg: S.length - 1, len: 0 };
      const pos = [];
      let ph = rnd(0, TAU), len = 0;
      for (let i = 0; i < S.length; i++) {
        const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if (i > 0) { len += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]); }
        const pp = ph + len * 48;
        pos.push(Array.from({ length: NSTR }, (_, k) => { const q = pp + k * TAU / NSTR, o = R * 0.88 * Math.cos(q), z = R * Math.sin(q);
          return [S[i][0] - ty * o, S[i][1] + tx * o, ZZ + z, -ty, tx]; }));
      }
      st.len = len;
      for (let i = 0; i < S.length - 1; i++) {
        for (let k = 0; k < NSTR; k++) {
          const c = shade(THREAD_COLS[k % 3], 0.92 + 0.12 * Math.sin(i * 0.9 + k));
          for (const off of [-FAT, FAT]) {                               // two parallel lines per strand = thicker strand
            const a = pos[i][k], b = pos[i + 1][k];
            put(THRL, [a[0] + a[3] * off, a[1] + a[4] * off, a[2]], c, ZERO, rand(), 0, 0.0012, 0, 1);
            put(THRL, [b[0] + b[3] * off, b[1] + b[4] * off, b[2]], c, ZERO, rand(), 0, 0.0012, 0, 1);
          }
        }
        put(THRP, [S[i][0], S[i][1], ZZ], shade(THREAD_COLS[0], 0.8), ZERO, rand(), 0, 0.0012, 0, coreSz);
      }
      TH.segTotal += S.length - 1; TH.strokes.push(st);
    }
  }
  // timeline: drawing lengths + pen-up travel between strokes
  let u = 0;
  TH.strokes.forEach((s, i) => {
    s.t0 = u; u += s.len; s.t1 = u;
    const nx = TH.strokes[i + 1];
    if (nx) { s.travel = Math.min(0.6, Math.hypot(nx.a[0] - s.b[0], nx.a[1] - s.b[1]) * 0.35 + 0.08); u += s.travel; }
  });
  TH.total = u; TH.ready = true;
}
/* where is the needle / how many segments are stitched at progress p (0..1)? */
function threadState(p) {
  const D = clamp(p) * TH.total; let segs = 0, head = null, lift = 0;
  for (let i = 0; i < TH.strokes.length; i++) {
    const s = TH.strokes[i];
    if (D >= s.t1) { segs = s.seg0 + s.nseg; head = s.b; }
    if (D < s.t1) break;
  }
  for (let i = 0; i < TH.strokes.length; i++) {
    const s = TH.strokes[i];
    if (D >= s.t0 && D < s.t1) { const f = (D - s.t0) / s.len; segs = s.seg0 + Math.floor(f * s.nseg); head = s.cur ? head : head;
      // find position along stroke from buffer centre points (THRP carries centre-line)
      const fx = f * s.nseg, idx = Math.min(s.nseg - 1, Math.floor(fx)), fr = fx - idx, o = (s.seg0 + idx) * STRIDE, o2 = Math.min(s.seg0 + s.nseg - 1, s.seg0 + idx + 1) * STRIDE;
      head = [THRP.a[o] + (THRP.a[o2] - THRP.a[o]) * fr, THRP.a[o + 1] + (THRP.a[o2 + 1] - THRP.a[o + 1]) * fr]; break; }
    if (i + 1 < TH.strokes.length && D >= s.t1 && D < TH.strokes[i + 1].t0) {
      const nx = TH.strokes[i + 1], f = (D - s.t1) / (nx.t0 - s.t1), e = f * f * (3 - 2 * f);
      head = [s.b[0] + (nx.a[0] - s.b[0]) * e, s.b[1] + (nx.a[1] - s.b[1]) * e]; lift = Math.sin(f * Math.PI) * 0.09; segs = s.seg0 + s.nseg; break; }
  }
  if (D >= TH.total) { segs = TH.segTotal; }
  return { segs, head, lift, done: p >= 1 };
}
function fillNeedle(head, lift, t) {
  NDL.n = 0; if (!head) return;
  const z = 1.2 + lift, dir = norm([0.62, 0.78, 0]), L = 0.42, hx = head[0], hy = head[1];
  const tip = [hx, hy, z], eye = [hx + dir[0] * L, hy + dir[1] * L, z];
  const sil = [0.97, 0.97, 1.0], hi = [1, 1, 1];
  const nx = -dir[1] * 0.004, ny = dir[0] * 0.004;
  for (const [o, c] of [[-1, sil], [0, hi], [1, sil]]) { put(NDL, [tip[0] + nx * o, tip[1] + ny * o, z], c, ZERO, 0.5, 0, 0, 0, 1); put(NDL, [eye[0] + nx * o, eye[1] + ny * o, z], c, ZERO, 0.5, 0, 0, 0, 1); }
  // little eye of the needle + a trailing loose thread
  const ex = eye[0] - dir[0] * 0.04, ey = eye[1] - dir[1] * 0.04;
  put(NDL, [ex - ny * 6, ey + nx * 6, z], hi, ZERO, 0.5, 0, 0, 0, 1); put(NDL, [ex + ny * 6, ey - nx * 6, z], hi, ZERO, 0.5, 0, 0, 0, 1);
  let px = eye[0], py = eye[1];
  for (let i = 1; i <= 10; i++) { const f = i / 10, qx = eye[0] + f * 0.28 + Math.sin(t * 2 + f * 5) * 0.015 * f, qy = eye[1] + f * 0.12 - f * f * 0.34;
    put(NDL, [px, py, z], THREAD_COLS[0], ZERO, 0.5, 0, 0, 0, 1); put(NDL, [qx, qy, z], THREAD_COLS[0], ZERO, 0.5, 0, 0, 0, 1); px = qx; py = qy; }
  put(NDL, [hx, hy, 1.17], [1, 0.93, 0.7], ZERO, 0.5, 0, 0, 0, 1);       // gold glint at the point of the needle (POINT)
}

/* ================================================================ SHADERS == */
const VS = `
attribute vec3 aPos, aCol, aVec; attribute vec2 aSF; attribute vec3 aMo;
uniform mat3 uR; uniform float uT, uF, uAsp, uPs, uAlpha, uBias, uHair, uCx, uCy;
varying vec4 vC;
vec3 flow(vec3 p, float t){
  return vec3(
    sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
    sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
    sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
}
void main(){
  float s = aSF.x, tip = aSF.y;
  vec3 p = aPos;
  if (aMo.x > 0.0) {
    p += aMo.x * flow(p, uT);                                     // slow breathing (per-point amplitude)
    p += aMo.x * 0.3 * flow(p*3.7 + 4.0, uT*1.9);                 // finer ripple
    p += 0.00025 * clamp(aMo.x*150.0, 0.0, 1.0) * vec3(sin(uT*2.3 + s*90.0), cos(uT*2.9 + s*70.0), sin(uT*1.7 + s*50.0));
  }
  if (aMo.y > 0.0) p += aMo.y * vec3(sin(uT*0.75 + p.y*1.6 + p.x*0.8), 0.25*sin(uT*1.1 + p.x*2.0), cos(uT*0.62 + p.y*1.3));
  vec3 hv = aVec * uHair * (0.7 + 0.5*sin(uT*1.4 + s*40.0));
  hv += length(aVec) * 0.3 * vec3(sin(uT*2.1 + s*61.0), cos(uT*1.7 + s*47.0), sin(uT*1.3 + s*29.0));
  p += tip * hv;
  vec3 q = uR * p;
  float w = 6.0 - q.z;
  gl_Position = vec4((q.x - uCx)*uF/uAsp, (q.y - uCy)*uF, (-q.z*0.15 - uBias)*w, w);
  gl_PointSize = uPs * aMo.z * 6.0 / w;
  vC = vec4(aCol, uAlpha * (1.0 - 0.45*tip));
}`;
const FS = `precision mediump float; varying vec4 vC; uniform float uRound;
void main(){ if (uRound > 0.5) { vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard; } gl_FragColor = vC; }`;

/* ================================================================ RENDERER == */
let gl = null, prog, loc = {}, U = {}, GB = null, ready = false;
function showMsg(t, keep) { msgEl.textContent = t; msgEl.style.opacity = 1; msgEl.style.display = 'block'; if (!keep) { } }
function hideMsg() { msgEl.style.opacity = 0; setTimeout(() => { msgEl.style.display = 'none'; }, 700); }
function fail(t) { cancelAnimationFrame(rafId); showMsg(t, true); msgEl.style.opacity = 1; console.error(t); }

function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader compile: ' + gl.getShaderInfoLog(s));
  return s;
}
function initGL() {
  const opt = { antialias: !MOBILE, alpha: true, premultipliedAlpha: true, depth: true, powerPreference: 'high-performance' };
  gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
  if (!gl) throw new Error('WebGL is not available on this device or browser.');
  prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Program link: ' + gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  for (const n of ['aPos', 'aCol', 'aVec', 'aSF', 'aMo']) loc[n] = gl.getAttribLocation(prog, n);
  for (const n of ['uR', 'uT', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uCx', 'uCy', 'uRound']) U[n] = gl.getUniformLocation(prog, n);
  initPost();
  uploadBuffers();
}

/* ===================================================== SMOOTHING POST PASS ==
   The bouquet is a point cloud; rendered raw it looks stippled. We render into an offscreen
   target, then run a small edge-preserving filter that fills the gaps between points and
   blends their discs into continuous petals, leaves and paper (thin hairs / thread stay crisp). */
const VS_P = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;
const FS_P = `precision mediump float; varying vec2 uv; uniform sampler2D tx; uniform vec2 px;
void main(){
  vec4 c0 = texture2D(tx, uv);
  vec3 base = c0.a > 0.001 ? c0.rgb / c0.a : vec3(0.0);
  vec3 acc = vec3(0.0); float wa = 0.0, cov = 0.0, ws = 0.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec4 s = texture2D(tx, uv + vec2(float(i), float(j)) * px);
    float sp = exp(-float(i*i + j*j) / 3.8);
    vec3 sc = s.a > 0.001 ? s.rgb / s.a : vec3(0.0);
    vec3 dc = sc - base;
    float wr = c0.a > 0.5 ? exp(-dot(dc, dc) * 9.0) : 1.0;
    float w = sp * wr * s.a;
    acc += sc * w; wa += w; cov += sp * s.a; ws += sp;
  }
  vec3 col = wa > 0.0001 ? acc / wa : base;
  cov /= ws;
  float a = max(c0.a, smoothstep(0.24, 0.66, cov));
  vec3 oc = c0.a >= 0.5 ? mix(base, col, 0.94) : mix(base, col, smoothstep(0.3, 0.5, cov));
  gl_FragColor = vec4(oc * a, a);
}`;
let progP = null, locP = 0, UP = {}, quadVB = null, fbo = null, fboTex = null, fboDepth = null, fboW = 0, fboH = 0, usePost = true;
function initPost() {
  try {
    progP = gl.createProgram();
    gl.attachShader(progP, compile(gl.VERTEX_SHADER, VS_P)); gl.attachShader(progP, compile(gl.FRAGMENT_SHADER, FS_P));
    gl.linkProgram(progP); if (!gl.getProgramParameter(progP, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(progP));
    locP = gl.getAttribLocation(progP, 'p'); UP.tx = gl.getUniformLocation(progP, 'tx'); UP.px = gl.getUniformLocation(progP, 'px');
    quadVB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadVB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    fbo = null; fboW = fboH = 0; usePost = true;
  } catch (e) { console.warn('post pass off', e); usePost = false; }
}
function ensureFBO() {
  if (!usePost) return false;
  if (fbo && fboW === cv.width && fboH === cv.height) return true;
  if (fbo) { gl.deleteFramebuffer(fbo); gl.deleteTexture(fboTex); gl.deleteRenderbuffer(fboDepth); }
  fboTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, fboTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  fboDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, fboDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, cv.width, cv.height);
  fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fboDepth);
  fboW = cv.width; fboH = cv.height;
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { usePost = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return false; }
  return true;
}
function postPass() {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(progP);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboTex); gl.uniform1i(UP.tx, 0); gl.uniform2f(UP.px, 1 / cv.width, 1 / cv.height);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVB); gl.enableVertexAttribArray(locP); gl.vertexAttribPointer(locP, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
}

function mkbuf(B) {
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, B.a.subarray(0, B.n * STRIDE), gl.STATIC_DRAW); return { b, n: B.n };
}
function uploadBuffers() {
  if (GB) { for (const k of ['pts', 'hair', 'conn', 'thrl', 'thrp', 'ndl']) gl.deleteBuffer(GB[k].b); }
  GB = { pts: mkbuf(PTS), hair: mkbuf(HAIR), conn: mkbuf(CONN), thrl: mkbuf(THRL), thrp: mkbuf(THRP) };
  const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, STRIDE * 4 * 64, gl.DYNAMIC_DRAW); GB.ndl = { b: nb, n: 0 };
}
function bindBuf(o) {
  gl.bindBuffer(gl.ARRAY_BUFFER, o.b); const S = STRIDE * 4;
  gl.enableVertexAttribArray(loc.aPos); gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, S, 0);
  gl.enableVertexAttribArray(loc.aCol); gl.vertexAttribPointer(loc.aCol, 3, gl.FLOAT, false, S, 12);
  gl.enableVertexAttribArray(loc.aVec); gl.vertexAttribPointer(loc.aVec, 3, gl.FLOAT, false, S, 24);
  gl.enableVertexAttribArray(loc.aSF); gl.vertexAttribPointer(loc.aSF, 2, gl.FLOAT, false, S, 36);
  gl.enableVertexAttribArray(loc.aMo); gl.vertexAttribPointer(loc.aMo, 3, gl.FLOAT, false, S, 44);
}

/* ---- camera: rotation matrix + auto-fit so the whole bouquet is always inside ---- */
const Rm = new Float32Array(9);
function rotMat(ay, ax, out) {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  out[0] = cy; out[1] = sx * sy; out[2] = -cx * sy; out[3] = 0; out[4] = cx; out[5] = sx; out[6] = sy; out[7] = -sx * cy; out[8] = cx * cy;
}
const BIAS_YAW = -0.05, YAW_RANGE = 0.20, PITCH_RANGE = 0.10;
const FIT = { cx: 0, cy: 0, mx: 1, my: 1 };
function computeFit() {
  const R = new Float32Array(9);
  const ext = (ay, ax, cx, cy) => {
    rotMat(ay, ax, R); let mnx = 9, mxx = -9, mny = 9, mxy = -9, ax_ = 0, ay_ = 0;
    for (const B of [PTS, THRP]) {
      const A = B.a, n = B.n, step = Math.max(1, (n / 45000) | 0);
      for (let i = 0; i < n; i += step) {
        const o = i * STRIDE, x = A[o], y = A[o + 1], z = A[o + 2];
        const qx = R[0] * x + R[3] * y + R[6] * z, qy = R[1] * x + R[4] * y + R[7] * z, qz = R[2] * x + R[5] * y + R[8] * z, w = 6 - qz;
        const X = (qx - cx) / w, Y = (qy - cy) / w;
        if (X < mnx) mnx = X; if (X > mxx) mxx = X; if (Y < mny) mny = Y; if (Y > mxy) mxy = Y;
        ax_ = Math.max(ax_, Math.abs(X)); ay_ = Math.max(ay_, Math.abs(Y));
      }
    }
    return { mnx, mxx, mny, mxy, ax: ax_, ay: ay_ };
  };
  let cx = 0, cy = 0;
  for (let k = 0; k < 4; k++) { const e = ext(BIAS_YAW, 0, cx, cy); cx += (e.mxx + e.mnx) / 2 * 5.8; cy += (e.mxy + e.mny) / 2 * 5.8; }
  let mx = 0, my = 0;
  for (const [dy, dx] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const e = ext(BIAS_YAW + dy * (YAW_RANGE + 0.05), dx * (PITCH_RANGE + 0.03), cx, cy); mx = Math.max(mx, e.ax); my = Math.max(my, e.ay);
  }
  FIT.cx = cx; FIT.cy = cy; FIT.mx = mx + 0.004; FIT.my = my + 0.004;
}

let W = 1, H = 1, DPR = 1, dprCap = MOBILE ? 2 : 2;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, dprCap);
  W = Math.max(1, innerWidth); H = Math.max(1, innerHeight);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  if (gl) gl.viewport(0, 0, cv.width, cv.height);
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));

/* ---- interaction: mouse parallax (original) + touch drag ---- */
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
let dragging = false;
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && !dragging) return;
  mouse.tx = clamp(e.clientX / W * 2 - 1, -1, 1); mouse.ty = clamp(e.clientY / H * 2 - 1, -1, 1);
});
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { dragging = true; mouse.tx = clamp(e.clientX / W * 2 - 1, -1, 1); mouse.ty = clamp(e.clientY / H * 2 - 1, -1, 1); } });
const release = e => { if (e.pointerType === 'touch') { dragging = false; mouse.tx = 0; mouse.ty = 0; } };
addEventListener('pointerup', release); addEventListener('pointercancel', release);
let builtAt = -1, wTime = 0, TW = qs.has('tw') ? parseFloat(qs.get('tw')) : -1;
let paused = false, t = 0, last = performance.now(), rafId = 0, slowAcc = 0, slowN = 0;
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; cancelAnimationFrame(rafId);  });
cv.addEventListener('webglcontextrestored', () => { try { initGL(); resize(); ready = true; rafId = requestAnimationFrame(frameLoop); } catch (err) { fail(err.message); } });

let active = true, fadeIn = 1;
function frameLoop(now) {
  rafId = requestAnimationFrame(frameLoop);
  if (!ready || !active) { last = now; return; }
  const raw = (now - last) / 1000; const dt = Math.min(0.05, raw); last = now; if (!paused) t += dt;
  // adaptive resolution: if the device struggles, quietly lower the pixel ratio
  if (!paused && raw < 0.5) { slowAcc += raw; if (++slowN === 90) { if (slowAcc / 90 > 0.034 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.5); resize(); } slowAcc = 0; slowN = 0; } }
  const ease = 1 - Math.exp(-dt * 3.2); mouse.x += (mouse.tx - mouse.x) * ease; mouse.y += (mouse.ty - mouse.y) * ease;
  const ay = BIAS_YAW + Math.sin(t * 0.23) * 0.05 + mouse.x * YAW_RANGE, ax = Math.sin(t * 0.17 + 1) * 0.025 + mouse.y * PITCH_RANGE;
  rotMat(ay, ax, Rm);
  const asp = cv.width / cv.height, F = Math.min(0.93 * asp / FIT.mx, 0.93 / FIT.my);
  const ppu = F / 6 * cv.height / 2;                               // device pixels per world unit
  const post = ensureFBO();
  gl.bindFramebuffer(gl.FRAMEBUFFER, post ? fbo : null); gl.viewport(0, 0, cv.width, cv.height);
  gl.depthMask(true);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  gl.uniformMatrix3fv(U.uR, false, Rm);
  gl.uniform1f(U.uT, t); gl.uniform1f(U.uAsp, asp); gl.uniform1f(U.uF, F);
  gl.uniform1f(U.uCx, FIT.cx); gl.uniform1f(U.uCy, FIT.cy);
  gl.uniform1f(U.uPs, Math.max(1.6, ppu * 0.0108 * PSDRAW));
  gl.uniform1f(U.uHair, 1.0 + 0.45 * Math.sin(t * 0.55));

  gl.disable(gl.BLEND); gl.depthMask(true);
  gl.uniform1f(U.uAlpha, 1); gl.uniform1f(U.uBias, 0); gl.uniform1f(U.uRound, 1);
  fadeIn = Math.min(1, fadeIn + dt / 0.9);
  bindBuf(GB.pts); gl.drawArrays(gl.POINTS, 0, GB.pts.n);

  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false); gl.uniform1f(U.uRound, 0);
  gl.uniform1f(U.uAlpha, 0.55 * fadeIn); gl.uniform1f(U.uBias, 0.002);
  bindBuf(GB.conn); gl.drawArrays(gl.LINES, 0, GB.conn.n);
  gl.uniform1f(U.uAlpha, 0.7 * fadeIn); gl.uniform1f(U.uBias, 0.004);
  bindBuf(GB.hair); gl.drawArrays(gl.LINES, 0, GB.hair.n);

  /* ---- thread lettering: written once the bouquet is fully built ---- */
  if (TH.ready && builtAt >= 0) {
    if (!paused) wTime += dt;
    const delay = 1.4, dur = Math.min(11, 4 + TH.total * 0.5);
    const lin = clamp((wTime - delay) / dur), p = TW >= 0 ? TW : lin * lin * (3 - 2 * lin) * 0.35 + lin * 0.65, st = threadState(p < 0.0005 ? 0 : p);
    gl.enable(gl.DEPTH_TEST);
    if (st.segs > 0) {
      gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(U.uRound, 1); gl.uniform1f(U.uAlpha, 1); gl.uniform1f(U.uBias, 0.003);
      bindBuf(GB.thrp); gl.drawArrays(gl.POINTS, 0, st.segs);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(U.uRound, 0);
      const glow = st.done ? 0.9 + 0.1 * Math.sin(t * 2.2) : 1;
      gl.uniform1f(U.uAlpha, 0.95 * glow); gl.uniform1f(U.uBias, 0.006);
      bindBuf(GB.thrl); gl.drawArrays(gl.LINES, 0, st.segs * TH.vps);
    }
    if (!st.done && st.head && p > 0.0005 || (p > 0 && !st.done)) {
      fillNeedle(st.head, st.lift, t);
      gl.bindBuffer(gl.ARRAY_BUFFER, GB.ndl.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, NDL.a.subarray(0, NDL.n * STRIDE));
      gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(U.uRound, 0); gl.uniform1f(U.uAlpha, 1); gl.uniform1f(U.uBias, 0.01);
      bindBuf(GB.ndl); gl.drawArrays(gl.LINES, 0, NDL.n - 1);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(U.uRound, 1);
      gl.uniform1f(U.uPs, Math.max(3.2, ppu * 0.0108 * PSDRAW * 1.6)); gl.drawArrays(gl.POINTS, NDL.n - 1, 1);
    }
  }
  if (post) postPass();
}

/* ================================================================== START == */
const tick = () => new Promise(r => setTimeout(r, 16));
const Q_FULL = Q;
function resetBuild() { PTS.n = 0; HAIR.n = 0; CONN.n = 0; _s = 20261206; }
async function main() {
  try {
    resize();
    buildThread();
    initGLShellOnly();
    // pass 1 — instant, low-detail bouquet (same layout) so something beautiful is on screen at once
    if (Q_FULL > 0.3) {
      Q = 0.08; PSCALE = 1 / Math.sqrt(Q); resetBuild();
      for (const [, fn] of composeStages()) fn();
      PSDRAW = PSCALE; uploadBuffers(); computeFit(); resize(); ready = true;
      rafId = requestAnimationFrame(frameLoop);
      await tick();
    }
    // pass 2 — full detail, built in small slices behind the preview, then swapped in
    Q = Q_FULL; PSCALE = 1 / Math.sqrt(Q); resetBuild();
    for (const [, fn] of composeStages()) { await tick(); fn(); }
    uploadBuffers(); PSDRAW = PSCALE; builtAt = t; fadeIn = 0;
    if (!ready) { computeFit(); resize(); ready = true; rafId = requestAnimationFrame(frameLoop); }
    window.__bouquet = { thread: TH.segTotal, points: PTS.n, lines: HAIR.n + CONN.n, quality: Q };
  } catch (err) { fail('Sorry — the bouquet could not be drawn. ' + err.message); }
}
function initGLShellOnly() { initGL(); }

let started = false;
window.Bouquet = {
  start() { if (started) { active = true; return; } started = true; active = true; showMsg('Arranging the bouquet…', true); main().then(() => { if (ready) hideMsg(); }); },
  stop() { active = false; }
};
})();
