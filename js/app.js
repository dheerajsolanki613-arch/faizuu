/* App controller: stage flow, render loop, input, fallback */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), cv = $('gl');
  const Sc = { env: Env, locker: Locker, letter: Locker, gift: Gift, gallery: Gift, epics: Env, reel: Env };
  let bqOpen = false, stage = 'env', raf = 0, last = 0, lost = false, W = 0, H = 0;
  const layer = (id, on) => $(id).classList.toggle('on', on);
  const go = cb => { const f = $('fade'); f.classList.add('on'); setTimeout(() => { cb(); f.classList.remove('on'); }, 950); };
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, APP.low ? 1.5 : 2); if (innerWidth === W && innerHeight === H && cv.width) return;
    W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); G.px = Math.max(1, cv.height / 900 * dpr * .8);
    if (G.gl) G.gl.viewport(0, 0, cv.width, cv.height);
  }
  function render() {
    const gl = G.gl, sc = Sc[stage]; resize(); const asp = cv.width / cv.height;
    APP.dim += (sc.dim - APP.dim) * .04;
    gl.depthMask(true); gl.clearColor(.17, .05, .11, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    Bg.draw(APP.t, APP.mx, APP.my, asp, cv.width, cv.height, APP.dim);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    G.begin(); sc.cam(asp); G.setVP(asp); sc.draw(); G.particles(sc.amb);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; APP.t += dt;
    APP.mx += (APP.tx - APP.mx) * .05; APP.my += (APP.ty - APP.my) * .05;
    Anim.update(dt); if (APP.fx.on) APP.fx.age += dt;
    if (G.gl && !lost && !bqOpen) render();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => location.reload());
  addEventListener('pointermove', e => { APP.tx = e.clientX / innerWidth * 2 - 1; APP.ty = e.clientY / innerHeight * 2 - 1; });
  cv.addEventListener('pointerdown', () => { if (stage === 'env') { $('sEnv').classList.add('opening'); Env.tap(); } else if (stage === 'gift') { $('sGift').classList.add('opening'); Gift.tap(); } });

  /* envelope opened -> show every envelope photo properly; the person moves on to the locker with a button */
  Env.onDone = () => {
    const box = $('pics2'); box.textContent = '';
    [...Photos.top, ...Photos.list].forEach((ph, i) => {
      const f = document.createElement('figure'); f.className = 'p s' + (i % 4); f.style.animationDelay = (.2 + Math.min(i, 8) * .35) + 's';
      const im = new Image(); im.src = ph.src; im.alt = ph.cap || 'Faizuu'; im.loading = 'lazy'; f.append(im);
      if (ph.cap) { const c = document.createElement('figcaption'); c.textContent = ph.cap; f.append(c); }
      box.append(f);
    });
    $('gal2').scrollTop = 0; layer('sEnv', false); stage = 'epics'; layer('sEPics', true);
  };
  /* envelope photos -> video page -> locker */
  let reelBuilt = false, reelMuted = true, io = null;
  function buildReel() {
    if (reelBuilt) return; reelBuilt = true; const box = $('vids'); box.textContent = '';
    io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
      const v = e.target; if (e.isIntersecting) { v.muted = reelMuted; v.play && v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } else v.pause();
    }), { root: $('gal3'), threshold: .6 }) : null;
    (CONFIG.REEL || []).forEach((src, i) => {
      const f = document.createElement('figure'); f.className = 'p s' + (i % 4); f.style.animationDelay = (.2 + Math.min(i, 5) * .3) + 's';
      const v = document.createElement('video'); v.src = src; v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.controls = true; v.preload = 'metadata';
      f.append(v); box.append(f); if (io) io.observe(v); else { v.autoplay = true; }
    });
  }
  const reelVids = () => [...document.querySelectorAll('#vids video')];
  $('snd').addEventListener('click', () => {
    reelMuted = !reelMuted; reelVids().forEach(v => { v.muted = reelMuted; });
    $('snd').innerHTML = reelMuted ? 'Sound off &#128263;' : 'Sound on &#128266;';
  });
  $('toReel').addEventListener('click', () => go(() => { buildReel(); $('gal3').scrollTop = 0; layer('sEPics', false); stage = 'reel'; layer('sReel', true); }));
  $('toLock').addEventListener('click', () => go(() => { reelVids().forEach(v => v.pause()); Fx.stop(); layer('sReel', false); stage = 'locker'; layer('sLock', true); }));
  $('pf').addEventListener('submit', e => {
    e.preventDefault(); if (Locker.busy) return; const pw = $('pw'), msg = $('msg');
    if (Pwd.check(pw.value)) { Locker.busy = true; pw.blur(); msg.textContent = ''; layer('sLock', false); Locker.unlock(); }
    else {
      msg.textContent = Pwd.oops[Math.floor(Math.random() * Pwd.oops.length)]; pw.value = ''; Locker.wrong();
      pw.classList.remove('shake'); void pw.offsetWidth; pw.classList.add('shake'); if (navigator.vibrate) navigator.vibrate(40);
    }
  });
  Locker.onDone = () => { stage = 'letter'; layer('sLetter', true); Letter.start(CONFIG.LETTER); };
  Letter.onNext = () => go(() => { Fx.stop(); layer('sLetter', false); stage = 'gift'; layer('sGift', true); });
  Gift.onDone = () => {
    const pics = $('pics'); pics.textContent = '';
    const items = CONFIG.GALLERY || Photos.list.map(ph => ({ type: 'image', src: ph.src, cap: ph.cap }));
    items.forEach((it, i) => {
      const f = document.createElement('figure'); f.className = 'p s' + (i % 4); f.style.animationDelay = (.25 + i * .5) + 's';
      let el;
      if (it.type === 'video') {
        el = document.createElement('video'); el.src = it.src; el.muted = true; el.loop = true; el.autoplay = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.controls = true; el.preload = 'auto';
        el.play && el.play().catch(() => {});
      } else { el = new Image(); el.src = it.src; el.alt = it.cap || 'Faizuu'; el.loading = 'lazy'; }
      f.append(el);
      if (it.cap) { const c = document.createElement('figcaption'); c.textContent = it.cap; f.append(c); }
      pics.append(f);
    });
    $('final').textContent = CONFIG.FINAL; layer('sGift', false); stage = 'gallery'; layer('sGal', true);
  };

  /* final step: the thread-written bouquet (separate page, loaded only when asked for) */
  $('toBq').addEventListener('click', () => go(() => {
    bqOpen = true; if (window.Bouquet) window.Bouquet.start(); layer('sGal', false); layer('sBq', true);
  }));
  $('bqBack').addEventListener('click', () => go(() => { bqOpen = false; if (window.Bouquet) window.Bouquet.stop(); layer('sBq', false); layer('sGal', true); }));

  async function boot() {
    let ok = false;
    try { ok = G.init(cv); if (ok) { Bg.init(G.gl, APP.low); G.pInit(); Env.init(); Locker.init(); Gift.init(); } }
    catch (err) { console.error('WebGL setup failed, using fallback:', err); G.gl = null; ok = false; }
    if (!ok) document.body.classList.add('nogl');
    await Photos.load(); resize(); last = performance.now(); raf = requestAnimationFrame(frame);
    layer('sEnv', true); $('veil').classList.add('off');
  }
  addEventListener('load', () => setTimeout(boot, 60));
})();
