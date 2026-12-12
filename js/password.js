/* Password system */
window.Pwd = {
  check: v => String(v).trim() === CONFIG.PASSWORD,
  oops: ['Oops, that\u2019s not the magic word, princess. Try again \u{1F380}', 'Hmm, the locker just giggled. Not quite right \u2728', 'Close, but the lock stays shy. Try once more \u{1F338}']
};
