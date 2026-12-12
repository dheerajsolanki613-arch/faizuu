/* PAGE 2 - the secret locker */
(function () {
  'use strict';
  const { m4 } = G, p = m4.mulN, M = {}, S = { dial: 0, bolt: 0, door: 0, glow: 0, let: 0, shake: 0 };
  const PK = [.93, .58, .7], PK2 = [.97, .68, .78], RG = [.86, .56, .46], DK = [.32, .1, .16], IN = [.98, .82, .86];
  const L = window.Locker = {
    s: S, dim: .32, amb: .8, busy: false, onDone: null,
    init() { M.b = G.box(1, 1, 1); M.c = G.cyl(1, 1, 24); M.h = G.heart(); M.q = G.quad(1.7, 2.7); M.sh = G.quad(3.4, 1.4); },
    cam(asp) { G.cam.e = [APP.mx * .5, .2, Math.max(6.6, 1.5 / (.393 * asp))]; G.cam.c = [0, -.55, 0]; },
    wrong() { S.shake = 0; Anim.to(S, 'shake', 1, .55); },
    draw() {
      const t = APP.t, D = G.draw, sh = S.shake > 0 && S.shake < 1 ? Math.sin(S.shake * 28) * (1 - S.shake) * .06 : 0;
      const base = p(m4.Ry(APP.mx * .14 + sh), m4.Rx(APP.my * .05));
      const B = (q, z, o) => D(M.b, p(base, m4.T(...q), m4.S(...z)), o);
      D(M.sh, p(m4.T(0, -1.5, 0), m4.Rx(-1.5708)), { m: 5, a: .6 });
      B([0, 0, -.37], [1.8, 2.8, .06], { c: IN, m: 1 }); B([-.87, 0, 0], [.06, 2.8, .8], { c: PK, m: 1 }); B([.87, 0, 0], [.06, 2.8, .8], { c: PK, m: 1 });
      B([0, 1.37, 0], [1.8, .06, .8], { c: PK, m: 1 }); B([0, -1.37, 0], [1.8, .06, .8], { c: PK, m: 1 }); B([0, .35, -.02], [1.68, .04, .7], { c: IN });
      D(M.q, p(base, m4.T(0, 0, -.33)), { c: [1, .78, .85], m: 3, a: S.glow * .9 });
      B([0, .85 + S.let * .08, -.2], [.9, .9, .012], { c: [1, .96, .9] });
      for (const y of [-.9, 0, .9]) D(M.c, p(base, m4.T(-.91, y, .44), m4.S(.05, .3, .05)), { c: RG, m: 1 });
      const door = p(base, m4.T(-.9, 0, .44), m4.Ry(-Anim.e(S.door) * 1.95), m4.T(.9, 0, 0));
      const d = (q, z, o) => D(M.b, p(door, m4.T(...q), m4.S(...z)), o);
      d([0, 0, 0], [1.8, 2.8, .07], { c: PK, m: 1 }); d([0, 0, .045], [1.45, 2.4, .03], { c: PK2, m: 1 });
      for (let k = 0; k < 4; k++) d([0, 1.0 - k * .09, .065], [.8, .035, .01], { c: DK });
      D(M.c, p(door, m4.T(.62, -.1, .15), m4.S(.035, .5, .035)), { c: RG, m: 1 });
      for (const y of [.12, -.32]) D(M.c, p(door, m4.T(.62, y, .1), m4.Rx(1.5708), m4.S(.03, .12, .03)), { c: RG, m: 1 });
      d([0, .55, .07], [.85, .42, .03], { c: RG, m: 1 });
      d([0, .55, .09], [.65, .2, .01], { c: [.95, .78, .84], g: .7 + .3 * Math.sin(t * 3) });
      const da = Anim.e(S.dial) * 12.57;
      D(M.c, p(door, m4.T(0, -.45, .1), m4.Rx(1.5708), m4.Ry(da), m4.S(.22, .06, .22)), { c: RG, m: 1 });
      for (let k = 0; k < 8; k++) { const a = k * .7854 + da; D(M.b, p(door, m4.T(Math.cos(a) * .17, -.45 + Math.sin(a) * .17, .135), m4.Rz(a), m4.S(.05, .02, .02)), { c: DK }); }
      d([.55, -1.05, .06], [.6, .12, .04], { c: RG, m: 1 });
      D(M.c, p(door, m4.T(.62 - .3 * Anim.e(S.bolt), -1.05, .1), m4.Rz(1.5708), m4.S(.045, .4, .045)), { c: [.9, .86, .84], m: 1 });
      D(M.h, p(door, m4.T(0, -.95, .07), m4.S(.17, .17, .17)), { c: RG, m: 1 });
    },
    unlock() {
      const T = Anim.to.bind(Anim); T(S, 'dial', 1, 1.1); T(S, 'bolt', 1, .7, null, 1); T(S, 'door', 1, 2.2, null, 1.8); T(S, 'glow', 1, 1.6, null, 2.2);
      T(S, 'let', 1, 1.4, () => setTimeout(() => L.onDone && L.onDone(), 1200), 3); setTimeout(() => Fx.start([0, .4, .1]), 2600);
    }
  };
})();
