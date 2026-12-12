/* PAGE 3 - the grand gift */
(function () {
  'use strict';
  const { m4 } = G, p = m4.mulN, M = {}, S = { loose: 0, lid: 0, light: 0 };
  const PAP = [.95, .6, .7], RIB = [1, .76, .83];
  const Gf = window.Gift = {
    s: S, dim: .45, amb: 1, busy: false, onDone: null,
    init() { M.b = G.box(1, 1, 1); M.c = G.cyl(1, 1, 28); M.lp = G.tor(.3, .065, 28, 10); M.sp = G.sph(1, 14); M.q = G.quad(1, 1); M.sh = G.quad(3.6, 3.6); },
    cam(asp) { G.cam.e = [APP.mx * .5, 2.1, Math.max(6.4, 2.3 / (.393 * asp))]; G.cam.c = [0, .3, 0]; },
    draw() {
      const t = APP.t, D = G.draw, ez = Anim.e, lo = ez(S.loose), li = ez(S.lid), lg = ez(S.light);
      const base = p(m4.T(0, Math.sin(t * 1.2) * .04, 0), m4.Ry(t * .22 + APP.mx * .4), m4.Rx(APP.my * .08));
      const B = (M_, q, z, o) => D(M_, p(base, m4.T(...q), m4.S(...z)), o);
      D(M.sh, p(m4.T(0, -.56, 0), m4.Rx(-1.5708)), { m: 5, a: .65 });
      B(M.b, [0, 0, 0], [1.6, 1, 1.6], { c: PAP }); B(M.b, [0, 0, 0], [.27 * (1 - .95 * lo), 1.01, 1.62], { c: RIB, m: 2 }); B(M.b, [0, 0, 0], [1.62, 1.01, .27 * (1 - .95 * lo)], { c: RIB, m: 2 });
      D(M.q, p(base, m4.T(0, .506, 0), m4.Rx(-1.5708), m4.S(1.45, 1.45, 1)), { c: [.5, .16, .27] });
      const lid = p(base, m4.T(0, .5 + li * .25, -.86), m4.Rx(-li * 1.9), m4.T(0, .16, .86)), l = (q, z, o, M_) => D(M_ || M.b, p(lid, m4.T(...q), m4.S(...z)), o);
      l([0, 0, 0], [1.74, .32, 1.74], { c: PAP }); l([0, 0, 0], [.27, .33, 1.76], { c: RIB, m: 2 }); l([0, 0, 0], [1.76, .33, .27], { c: RIB, m: 2 });
      if (lo < .97) { const bs = 1 - lo * .7, by = .2 + lo * .25;
        for (let i = 0; i < 4; i++) D(M.lp, p(lid, m4.T(0, by, 0), m4.Ry(i * 1.5708 + .78), m4.T(.28 * bs, 0, 0), m4.Rz(.25 + lo * .8), m4.S(bs, bs * .85, bs * .8)), { c: [1, .68, .78], m: 2 });
        D(M.sp, p(lid, m4.T(0, by, 0), m4.S(.1 * bs, .1 * bs, .1 * bs)), { c: [1, .66, .76], m: 2 }); }
      D(M.q, p(base, m4.T(0, .52, 0), m4.Rx(-1.5708), m4.S(1.4, 1.4, 1)), { c: [1, .8, .85], m: 3, a: lg * .9 });
      D(M.c, p(m4.T(0, 2.5, 0), m4.S(.75, 4, .75)), { c: [1, .85, .9], m: 7, a: lg * .55 });
    },
    tap() {
      if (Gf.busy) return; Gf.busy = true; const T = Anim.to.bind(Anim);
      T(S, 'loose', 1, 1.4); T(S, 'lid', 1, 2, null, 1.1); T(S, 'light', 1, 1.6, null, 1.7); setTimeout(() => Fx.start([0, .6, 0]), 2000);
      setTimeout(() => Gf.onDone && Gf.onDone(), 4600);
    }
  };
})();
