/* Photo manager: loads CONFIG.PHOTOS, keeps true aspect ratio, makes GL textures when WebGL exists.
   Textures come from embedded data URIs (content/photos-data.js) so they work from file:// too; the gallery uses the full-size files. Missing files are skipped. */
window.Photos = {
  list: [], top: [],
  load() {
    const one = (src, i) => new Promise(res => {
      const im = new Image();
      im.onload = () => {
        let tex = null; try { if (G.gl) tex = G.tex(im); } catch (e) { console.info('Texture skipped for', src, e.message); }
        res({ src, w: im.naturalWidth, h: im.naturalHeight, cap: (CONFIG.CAPTIONS || [])[i] || '', tex });
      };
      im.onerror = () => { console.info('Photo not found, skipped:', src); res(null); };
      im.src = (window.PHOTO_DATA || {})[src] || src;
    });
    const top = Promise.all((CONFIG.LETTER_PICS || []).map(one)).then(a => { this.top = a.filter(Boolean); });
    return Promise.all([top, Promise.all((CONFIG.PHOTOS || []).map(one)).then(a => { this.list = a.filter(Boolean); })]).catch(e => console.error('Photos failed', e));
  }
};
