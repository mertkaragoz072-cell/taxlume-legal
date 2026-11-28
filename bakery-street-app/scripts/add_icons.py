#!/usr/bin/env python3
"""Cuts product icons from a ChatGPT picture with several objects side by side on plain black and saves each as the game's 256 px icon
(transparent, centred, a little margin): assets/game/icons/<id>.webp. The ids are given left to right.
    python3 scripts/add_icons.py ~/Downloads/icons.png simit,latte,kurabiye,mocha
    node scripts/gen-assets.mjs
"""
import os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from add_equipment_tier import cut
from add_item_level import split_sheet

OUT = os.path.join(HERE, '..', 'assets', 'game', 'icons')
src, ids = sys.argv[1], sys.argv[2].split(',')
rgba = Image.fromarray(cut(np.array(Image.open(src).convert('RGB')), holes=True), 'RGBA')
for id_, part in zip(ids, split_sheet(rgba, len(ids))):
    box = part.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); obj = part.crop(box)
    k = 228 / max(obj.size); obj = obj.resize((max(1, round(obj.width * k)), max(1, round(obj.height * k))), Image.LANCZOS)
    c = Image.new('RGBA', (256, 256), (0, 0, 0, 0)); c.paste(obj, ((256 - obj.width) // 2, (256 - obj.height) // 2), obj)
    c.save(os.path.join(OUT, f'{id_}.webp'), 'WEBP', quality=92, method=6); print('wrote', id_)
