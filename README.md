# Faizuu - interactive birthday experience
Open `index.html` in Chrome/Edge/Firefox (works from the file system; no build step, no dependencies).
For a phone, host the folder anywhere static (GitHub Pages, Netlify) or run `python3 -m http.server` and open it on the same Wi-Fi.
Video page (between envelope photos and locker): `REEL` in `content/config.js` (clips live in `media/reel/`).
Edit `content/config.js` for the letter, photo list, captions, password and final message. Photos go in `photos/`.
`reference/lily-original.html` is your untouched original. The lily geometry in `js/bg.js` is copied from it verbatim.

## Changing photos
Envelope photos: `PHOTOS` in `content/config.js` (they take turns on the two envelope frames); run `python3 tools/make-photo-data.py` after changing them. Gift-box gallery: edit `GALLERY` (images or videos in `media/`).
