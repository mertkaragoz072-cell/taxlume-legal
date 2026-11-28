"""Brings a new picture into the light of the café: its brightness, contrast and colour (in YCbCr) are moved towards a reference picture that
already sits well in the room (the station's plain picture), with `strength` 0..1, then a hair of softness. Alpha is kept.
Used by add_equipment_tier.py; on its own:  python3 scripts/match_tone.py new.webp reference.webp out.webp [strength]"""
import sys
import numpy as np
from PIL import Image, ImageFilter

def stats(lab, m):
    v = lab[m]
    return v.mean(axis=0), v.std(axis=0) + 1e-3

def match(im, ref, strength=0.75, blur=0.55):
    a = np.array(im.convert('RGBA')); r = np.array(ref.convert('RGBA'))
    m, mr = a[:, :, 3] > 128, r[:, :, 3] > 128
    lab = np.array(Image.fromarray(a[:, :, :3]).convert('YCbCr')).astype(np.float32)
    labr = np.array(Image.fromarray(r[:, :, :3]).convert('YCbCr')).astype(np.float32)
    mu, sd = stats(lab, m); mur, sdr = stats(labr, mr)
    out = lab.copy()
    # L: contrast never raised, brightness moved most of the way; a/b: the colour cast moved, saturation only ever lowered
    k = np.minimum(1.0, sdr / sd)
    tgt = (lab - mu) * k + mur
    tgt[:, :, 0] = (lab[:, :, 0] - mu[0]) * k[0] + (mu[0] * 0.35 + mur[0] * 0.65)
    out = lab + (tgt - lab) * strength
    rgb = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'YCbCr').convert('RGB')
    if blur: rgb = rgb.filter(ImageFilter.GaussianBlur(blur))
    return Image.fromarray(np.dstack([np.array(rgb), a[:, :, 3]]), 'RGBA')

if __name__ == '__main__':
    s = float(sys.argv[4]) if len(sys.argv) > 4 else 0.75
    match(Image.open(sys.argv[1]), Image.open(sys.argv[2]), s).save(sys.argv[3], 'WEBP', quality=92, method=6)
