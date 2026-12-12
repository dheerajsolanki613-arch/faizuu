/* PAGE 1 - the royal envelope */
(function () {
  'use strict';
  const { m4 } = G, p = m4.mulN, M = {}, S = { seal: 0, rib: 0, flap: 0, let: 0, zoom: 0 };
  const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const LSLOT = [{ x: -.5, y: .3, r: -.1, s: .8, z: .018 }, { x: .5, y: .22, r: .09, s: .8, z: .018 }, { x: 0, y: -.32, r: .04, s: .7, z: .018 }];
  const PA = [.94, .62, .71], PB = [.96, .67, .75], PC = [.98, .73, .79], SLOT = [{ x: -.8, y: .2, r: .14, s: 1 }, { x: .82, y: .14, r: -.1, s: 1 }, { x: 0, y: .5, r: .05, s: .62 }, { x: -.76, y: -.44, r: -.09, s: .62 }, { x: .78, y: -.44, r: .1, s: .62 }];
  const E = window.Env = {
    s: S, dim: .5, amb: 1, busy: false, onDone: null,
    init() {
      M.body = G.box(2.4, 1.6, .08); M.tl = G.tri([-1.2, .8, 0], [-1.2, -.8, 0], [0, -.05, 0]); M.tr = G.tri([1.2, .8, 0], [1.2, -.8, 0], [0, -.05, 0]);
      M.tb = G.tri([-1.2, -.8, 0], [1.2, -.8, 0], [0, -.05, 0]); M.fl = G.tri([-1.2, 0, 0], [1.2, 0, 0], [0, -.95, 0]); M.ht = G.heart();
      M.rb = G.box(2.46, .2, .03); M.pe = G.sph(.04); M.lt = G.box(2.05, 1.25, .012); M.sh = G.quad(3.8, 1.5);
      M.fr = G.box(1, 1, .014); M.pic = G.quad(1, 1); M.lp = G.tor(.1, .028); M.kn = G.sph(.05);
    },
    cam(asp) { const d = Math.max(3.9, 3.8 / asp) * (1 - .5 * S.zoom); G.cam.e = [APP.mx * .4, .3 + S.zoom * .9, d]; G.cam.c = [0, .1 + S.zoom * .9, 0]; },
    draw() {
      const t = APP.t, D = G.draw, ez = Anim.e, fl = ez(S.flap);
      const base = p(m4.T(0, .1 + Math.sin(t * 1.1) * .03, 0), m4.Ry(APP.mx * .2 + Math.sin(t * .7) * .04), m4.Rx(-.12 + APP.my * .1));
      const W = l => p(base, l);
      D(M.sh, p(m4.T(0, -1.35, 0), m4.Rx(-1.5708)), { m: 5, a: .6 * (1 - S.zoom) });
      D(M.body, W(m4.id()), { c: PA });
      D(M.tl, W(m4.T(0, 0, .07)), { c: PB }); D(M.tr, W(m4.T(0, 0, .07)), { c: PB }); D(M.tb, W(m4.T(0, 0, .07)), { c: PC });
      const lt = ez(S.let);
      const LM = W(p(m4.T(0, lt * 1.35, .05 + .17 * sm(.2, .6, lt)), m4.S(1 + .12 * lt, 1 + .12 * lt, 1)));
      D(M.lt, LM, { c: [1, .96, .9] });
      const fm = W(p(m4.T(0, .8, .085), m4.Rx(-Math.PI * .985 * fl)));
      D(M.fl, fm, { c: PC });
      const pu = 1 + .2 * Math.sin(Math.min(1, S.seal * 1.6) * Math.PI);
      D(M.ht, p(fm, m4.T(0, -.66, .012), m4.S(.2 * pu, .2 * pu, .2 * pu)), { c: [.62, .07, .17], m: 6 });
      const rb = ez(S.rib), ra = 1 - sm(.6, 1, S.rib);
      if (ra > .01) {
        const rm = W(p(m4.T(-rb * 3.6, -.52, .105), m4.Rz(-rb * .35)));
        D(M.rb, rm, { c: [.99, .6, .71], m: 2, a: ra });
        for (const sg of [-1, 1]) D(M.lp, p(rm, m4.T(sg * .11, 0, .03), m4.Rz(sg * .55), m4.S(1, 1.25, .8)), { c: [1, .68, .78], m: 2, a: ra });
        D(M.kn, p(rm, m4.T(0, 0, .03)), { c: [1, .66, .76], m: 2, a: ra });
      }
      for (let i = 0; i < 9; i++) D(M.pe, W(m4.T(-.9 + i * .225, -.7, .1)), { c: [.98, .95, .93], m: 2 });
      const N = Photos.list.length, P = 2.4;
      const frames = (list, base_, off, fixed) => list.forEach((sl, i) => {
        /* the frames take turns; together they walk through every photo */
        const n = list.length, ph_ = (t + i * P / n) / P, k = Math.floor(ph_), u = ph_ - k;
        const im = fixed ? (Photos.top[i] || null) : N ? Photos.list[(n * k + i + off) % N] : null; let pw = .46, ph = .54;
        if (im) { const ar = im.w / im.h; pw = ar > .52 / .62 ? .52 : .62 * ar; ph = pw / ar; }
        const fx = fixed ? 1 : N > 2 ? Math.max(.03, u < .1 ? sm(0, .1, u) : u > .9 ? 1 - sm(.9, 1, u) : 1) : 1;
        const f = p(base_, m4.T(sl.x, sl.y, sl.z || .13), m4.Rz(sl.r), m4.S(fx * sl.s, sl.s, 1));
        D(M.fr, p(f, m4.T(0, -.04, 0), m4.S(pw + .09, ph + .17, 1)), { c: [1, .97, .94] });
        D(M.pic, p(f, m4.T(0, 0, .0085), m4.S(pw, ph, 1)), im && im.tex ? { m: 4, tex: im.tex } : { c: [.98, .86, .89] });
      });
      frames(SLOT, base, 0);
      /* photos on the letter paper itself, so they ride up with it when the envelope opens */
      const lk = sm(.55, .8, lt); if (lk > .01) frames(LSLOT.map(q => ({ ...q, s: q.s * lk })), LM, 5, Photos.top.length > 0);
    },
    tap() {
      if (E.busy) return; E.busy = true; const T = Anim.to.bind(Anim);
      T(S, 'seal', 1, 1); T(S, 'rib', 1, 1.5, null, .6); T(S, 'flap', 1, 2, null, 1.3); T(S, 'let', 1, 2, null, 2.9);
      T(S, 'zoom', 1, 1.5, () => E.onDone && E.onDone(), 4.6); setTimeout(() => Fx.start([0, .9, .4]), 2200);
    }
  };
})();
