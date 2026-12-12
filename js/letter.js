/* Letter renderer: typewriter with cursor, natural pauses, skip, auto-scroll that yields to the reader */
(function () {
  'use strict';
  const el = document.getElementById('lt'), box = document.getElementById('paper'), skip = document.getElementById('skip'), next = document.getElementById('next');
  let chars = [], i = 0, buf = '', node, cur, timer, stick = true;
  box.addEventListener('scroll', () => { stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40; });
  function fin() { clearTimeout(timer); node.nodeValue = chars.join(''); cur.remove(); skip.hidden = true; next.hidden = false; }
  function tick() {
    if (i >= chars.length) return fin();
    const c = chars[i++]; buf += c; node.nodeValue = buf; if (stick) box.scrollTop = box.scrollHeight;
    let d = 32 + Math.random() * 34; if (',;:'.includes(c)) d += 130; if ('.!?\n'.includes(c)) d += 300;
    timer = setTimeout(tick, d);
  }
  skip.addEventListener('click', fin);
  next.addEventListener('click', () => window.Letter.onNext && window.Letter.onNext());
  window.Letter = {
    onNext: null,
    start(text) {
      if (window.CONFIG && CONFIG.LETTER_IMAGE) {
        const im = new Image(); im.alt = 'A handwritten letter for Faizuu'; im.className = 'lettimg';
        box.classList.add('imgmode'); el.textContent = ''; el.append(im); box.scrollTop = 0;
        im.onload = () => { skip.hidden = true; next.hidden = false; };
        im.onerror = () => { box.classList.remove('imgmode'); window.CONFIG.LETTER_IMAGE = ''; window.Letter.start(text); };
        im.src = CONFIG.LETTER_IMAGE; skip.hidden = true; next.hidden = true; return;
      }
      box.classList.remove('imgmode');
      chars = Array.from(text); i = 0; buf = ''; stick = true; el.textContent = '';
      node = document.createTextNode(''); cur = document.createElement('span'); cur.className = 'cursor'; el.append(node, cur);
      skip.hidden = false; next.hidden = true; tick();
    }
  };
})();
