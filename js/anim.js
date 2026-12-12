/* Animation controller: tiny tween engine + particle-burst helper */
(function () {
  'use strict';
  const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const Anim = window.Anim = {
    list: [], e: ease,
    to(o, k, v, d, cb, delay) { this.list.push({ o, k, a: o[k], v, d, t: -(delay || 0), cb }); },
    update(dt) {
      for (const w of this.list) {
        w.t += dt; if (w.t < 0) continue;
        const u = Math.min(1, w.t / w.d); w.o[w.k] = w.a + (w.v - w.a) * ease(u);
        if (u >= 1) { w.done = true; if (w.cb) w.cb(); }
      }
      this.list = this.list.filter(w => !w.done);
    }
  };
  window.Fx = {
    start(e) { const f = APP.fx; f.e = e; f.on = true; f.age = 0; Anim.to(f, 'amt', 1, .8); },
    stop() { const f = APP.fx; Anim.to(f, 'amt', 0, 1, () => { f.on = false; }); }
  };
})();
