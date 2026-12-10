#!/usr/bin/env python3
"""Run after changing photos: python3 tools/make-photo-data.py
Embeds small copies of every photo in content/photos-data.js so WebGL can use them when index.html is opened straight from disk."""
import base64, io, json, re, pathlib
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
cfg = (root / 'content/config.js').read_text(encoding='utf-8')
files = re.findall(r"'(photos/[^']+)'", cfg)
data = {}
for f in files:
    im = Image.open(root / f).convert('RGB'); im.thumbnail((640, 640)); b = io.BytesIO(); im.save(b, 'JPEG', quality=80)
    data[f] = 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
(root / 'content/photos-data.js').write_text('window.PHOTO_DATA=' + json.dumps(data) + ';', encoding='utf-8')
print('embedded', len(data), 'photos')
