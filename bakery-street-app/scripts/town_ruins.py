#!/usr/bin/env python3
"""Town repair art: cuts the ruined patches the town square shows until each town project is finished.

  python3 scripts/town_ruins.py                       # makes the ruined look itself from assets/game/town-square.webp (a stand-in)
  python3 scripts/town_ruins.py --ruined art/x.png    # uses a painted ruined version of the same square (resized to 1024 x 1267)
  python3 scripts/town_ruins.py --preview out.png     # also writes the whole ruined square, for a look

Every project has a soft-edged mask on the square; the patch is the ruined picture inside that mask, saved as
assets/game/town/ruin-<id>.webp (transparent), and its place goes to src/data/town-ruins.js. The scene draws the patch over the
clean square while the project is unfinished, a little lighter with every donation, and fades it away when the project is done.
"""
import argparse, json, math, random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SQUARE = ROOT / 'assets/game/town-square.webp'
OUT = ROOT / 'assets/game/town'
W, H = 1024, 1267

# ---- where each project's ruin sits (picture pixels of the 1024 x 1267 square); ellipses and polygons, feathered ----------------------------
REGIONS = {
    'fountain': [('ell', 902, 965, 138, 160)],
    'garden': [('rect', 0, 905, 205, 1112), ('rect', 0, 1080, 250, 1267), ('rect', 0, 615, 165, 725), ('rect', 0, 845, 95, 945),
               ('rect', 828, 690, 1024, 835), ('rect', 925, 1095, 1024, 1267), ('rect', 300, 500, 380, 592), ('rect', 505, 500, 580, 592), ('rect', 735, 500, 805, 592)],
    'lamps': [('rect', 0, 172, 78, 642), ('rect', 42, 382, 88, 455), ('rect', 682, 400, 728, 480), ('rect', 820, 420, 852, 470), ('rect', 962, 368, 1024, 668)],
    'signs': [('rect', 0, 692, 158, 888), ('rect', 876, 636, 1012, 852), ('rect', 935, 428, 1012, 595), ('rect', 222, 500, 304, 588), ('rect', 640, 495, 730, 600)],
    'market': [('rect', 52, 158, 308, 598)],              # the two closed buildings (Town opens them; the scene shows them run-down until then)
    'bookshop': [('rect', 732, 158, 962, 602)],
    'plaza': [('poly', [(95, 650), (180, 600), (500, 588), (880, 600), (950, 640), (860, 760), (790, 840), (770, 1110), (740, 1267), (250, 1267), (215, 1120), (170, 900), (150, 760)])],
}
ORDER = ['fountain', 'garden', 'lamps', 'signs', 'market', 'bookshop', 'plaza']        # later masks give way to earlier ones (the plaza goes around the rest)
FEATHER = 14


def mask_of(regions, grow=0):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for r in regions:
        if r[0] == 'ell': _, cx, cy, rx, ry = r; d.ellipse([cx - rx - grow, cy - ry - grow, cx + rx + grow, cy + ry + grow], fill=255)
        elif r[0] == 'rect': _, x0, y0, x1, y1 = r; d.rectangle([x0 - grow, y0 - grow, x1 + grow, y1 + grow], fill=255)
        else: d.polygon(r[1], fill=255)
    return m


def masks():
    out, taken = {}, np.zeros((H, W), np.float32)
    for pid in ORDER:
        m = np.asarray(mask_of(REGIONS[pid]).filter(ImageFilter.GaussianBlur(FEATHER)), np.float32) / 255
        m = np.minimum(m, 1 - taken)                   # never twice over the same pixel
        taken = np.maximum(taken, m)
        out[pid] = m
    return out


# ---- the stand-in ruined look: worn colours, a dry fountain, dead lamps, wilted flowers, cracked and weedy stones ---------------------------
def ruin_from_clean(img, seed=7):
    rng = random.Random(seed)
    a = np.asarray(img.convert('RGB'), np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    mk = {k: v for k, v in masks().items()}

    def blend(dst, src, m):
        return dst * (1 - m[..., None]) + src * m[..., None]

    # everything that is broken is also worn: less colour, a dusty brown cast, a little darker
    worn = lum[..., None] * 0.6 + a * 0.4
    worn = worn * np.array([0.86, 0.8, 0.72]) + np.array([14, 10, 4])
    out = a.copy()
    # fountain: the water is gone (blue -> dry stone with mud), the spout too
    blue = np.clip((b - r - 18) / 45, 0, 1) * (g > r * 1.05)
    mud = np.stack([lum * 0.55 + 70, lum * 0.5 + 58, lum * 0.42 + 44], -1)
    fw = blend(worn, mud, blue)
    sp = np.zeros((H, W), np.float32); sp[825:895, 935:1000] = 1                                 # the spout: no water rising
    fw = blend(fw, mud * 1.05, sp * np.clip((lum - 170) / 50, 0, 1))
    out = blend(out, fw, mk['fountain'])
    # lamps: dark, broken glass instead of warm light
    warm = np.clip((r - b - 70) / 60, 0, 1) * np.clip((lum - 150) / 60, 0, 1)
    dead = np.stack([lum * 0.25 + 45, lum * 0.25 + 48, lum * 0.25 + 52], -1)
    out = blend(out, blend(worn * 0.85, dead, warm), mk['lamps'])
    # garden: flowers and leaves wilted to brown, the bench grey and old
    sat = (np.max(a, -1) - np.min(a, -1)) / 255
    dry = np.stack([lum * 0.5 + 75, lum * 0.42 + 55, lum * 0.3 + 30], -1)
    out = blend(out, blend(worn, dry, np.clip(sat * 1.6, 0, 1)), mk['garden'])
    # the closed buildings: faded, dusty, the warm light gone from every window
    shut = blend(worn * 0.8, dead, np.clip((r - b - 60) / 60, 0, 1) * np.clip((lum - 130) / 60, 0, 1))
    out = blend(out, shut, np.maximum(mk['market'], mk['bookshop']))
    # signs and the plaza: worn
    out = blend(out, worn * 0.92, mk['signs'])
    out = blend(out, worn * 0.94, mk['plaza'])
    res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(res, 'RGBA')

    def crack(x, y, n, ang, step=(10, 22), width=3):
        pts = [(x, y)]
        for _ in range(n):
            ang += rng.uniform(-0.7, 0.7); s = rng.uniform(*step)
            x += math.cos(ang) * s; y += math.sin(ang) * s * 0.55; pts.append((x, y))
            if rng.random() < 0.2: crack(x, y, max(2, n // 3), ang + rng.choice([-1, 1]) * 1.1, step, max(1, width - 1))
        d.line(pts, fill=(62, 44, 32, 210), width=width, joint='curve')
        return pts

    def weeds(x, y, k=1.0):
        for _ in range(rng.randint(3, 6)):
            dx = rng.uniform(-10, 10) * k; h = rng.uniform(10, 24) * k
            d.line([(x + dx, y), (x + dx * 1.6 + rng.uniform(-6, 6), y - h)], fill=(96, 112, 52, 235), width=max(2, int(3 * k)))
        d.ellipse([x - 9 * k, y - 4 * k, x + 9 * k, y + 4 * k], fill=(88, 98, 50, 160))

    def hole(x, y, s):
        pts = [(x + math.cos(t) * s * rng.uniform(0.7, 1.15), y + math.sin(t) * s * 0.55 * rng.uniform(0.7, 1.15)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
        d.polygon(pts, fill=(92, 70, 52, 235)); d.line(pts + [pts[0]], fill=(60, 42, 30, 240), width=3)
        for _ in range(3): rx, ry = x + rng.uniform(-s, s), y + rng.uniform(-s, s) * 0.5; rs = rng.uniform(4, 8); d.ellipse([rx - rs, ry - rs * 0.7, rx + rs, ry + rs * 0.7], fill=(150, 128, 104, 255), outline=(80, 60, 44, 255))

    # plaza: cracks, missing stones, weeds, puddles of dust
    for x, y in [(260, 700), (420, 960), (650, 720), (560, 1130), (330, 1180), (700, 980), (470, 650), (300, 860)]: crack(x, y, rng.randint(6, 11), rng.uniform(0, 6.28))
    for x, y, s in [(360, 760, 26), (610, 900, 32), (300, 1040, 30), (520, 1210, 34), (690, 1160, 26), (760, 690, 22), (440, 1090, 22)]: hole(x, y, s)
    for _ in range(26): weeds(rng.uniform(180, 760), rng.uniform(640, 1250), rng.uniform(0.8, 1.3))
    # fountain: a cracked basin, moss, a broken edge
    for x, y in [(850, 1010), (980, 1040), (930, 900), (880, 1070)]: crack(x, y, 5, rng.uniform(0, 6.28), (8, 14), 3)
    for x, y in [(830, 1050), (990, 1080), (950, 1000)]: weeds(x, y, 1.1)
    d.polygon([(965, 1062), (1005, 1050), (1012, 1090), (975, 1098)], fill=(110, 92, 74, 255)); d.line([(965, 1062), (1005, 1050), (1012, 1090)], fill=(60, 42, 30, 255), width=3)
    # garden: a broken bench slat, weeds in the beds
    d.polygon([(55, 985), (150, 1000), (146, 1012), (52, 996)], fill=(70, 54, 42, 255))
    d.line([(150, 1001), (170, 1030)], fill=(96, 74, 54, 255), width=9)
    for x, y in [(60, 1160), (170, 1210), (40, 690), (900, 780), (980, 1180), (120, 650)]: weeds(x, y, 1.3)
    # lamps: cracked glass
    for x, y in [(36, 245), (705, 440), (1000, 205), (66, 415)]: d.line([(x - 10, y - 14), (x + 3, y), (x - 6, y + 14)], fill=(30, 30, 34, 255), width=3); d.line([(x + 3, y), (x + 13, y - 8)], fill=(30, 30, 34, 255), width=2)
    # closed buildings: boards over the doors and windows, a torn awning, cobwebs, a KAPALI plank
    def plank(x0, y0, x1, y1, w=16):
        ang = math.atan2(y1 - y0, x1 - x0); nx, ny = -math.sin(ang) * w / 2, math.cos(ang) * w / 2
        poly = [(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)]
        d.polygon(poly, fill=(128, 92, 60, 255)); d.line(poly + [poly[0]], fill=(66, 44, 28, 255), width=3)
        d.line([(x0 + nx * 0.2, y0 + ny * 0.2), (x1 + nx * 0.2, y1 + ny * 0.2)], fill=(104, 74, 48, 255), width=2)
        for t in (0.08, 0.92): cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t; d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(48, 40, 36, 255))
    def awning(x0, x1, y):
        for i in range(5):
            cx = rng.uniform(x0 + 15, x1 - 15); w = rng.uniform(14, 26)
            d.polygon([(cx - w, y), (cx + w, y), (cx + rng.uniform(-6, 6), y - rng.uniform(22, 40))], fill=(78, 58, 42, 255))
    def web(x, y, k, flip=1):
        for a in np.linspace(0, math.pi / 2, 5): d.line([(x, y), (x + flip * math.cos(a) * 38 * k, y + math.sin(a) * 38 * k)], fill=(235, 230, 220, 170), width=1)
        for rr in (12, 22, 32): d.arc([x - rr * k, y - rr * k, x + rr * k, y + rr * k], 0 if flip > 0 else 90, 90 if flip > 0 else 180, fill=(235, 230, 220, 160), width=1)
    try: from PIL import ImageFont; font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 17)
    except Exception: font = None
    def closed(cx, cy):
        d.line([(cx - 28, cy - 30), (cx, cy - 46), (cx + 28, cy - 30)], fill=(60, 44, 32, 255), width=2)
        d.rounded_rectangle([cx - 44, cy - 30, cx + 44, cy - 2], 4, fill=(176, 136, 92, 255), outline=(70, 48, 30, 255), width=3)
        if font: d.text((cx, cy - 16), 'KAPALI', fill=(70, 38, 26, 255), font=font, anchor='mm')
    # market: door, shelf window, upper window, awning
    plank(206, 440, 282, 560); plank(206, 560, 282, 440); plank(94, 452, 198, 446); plank(94, 492, 198, 500)
    plank(162, 226, 224, 248, 12); awning(78, 304, 420); web(98, 430, 0.9); web(300, 430, 0.9, -1); closed(244, 436)
    # bookshop: shelves, door, upper window, awning
    plank(764, 455, 826, 448); plank(764, 515, 826, 522); plank(818, 440, 868, 565); plank(868, 440, 818, 565)
    plank(858, 450, 936, 458); plank(858, 500, 936, 492); plank(834, 228, 892, 246, 12); awning(738, 958, 420); web(766, 430, 0.9); web(956, 430, 0.9, -1); closed(844, 436)
    for x, y in [(70, 290), (900, 290), (300, 300), (760, 300)]: crack(x, y, 3, rng.uniform(0, 6.28), (8, 12), 2)
    # signs: torn notes, a scrape
    d.polygon([(30, 760), (70, 752), (64, 800), (40, 808)], fill=(150, 128, 104, 255))
    for x, y in [(60, 830), (940, 700), (965, 520)]: crack(x, y, 3, 0.4, (8, 12), 2)
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ruined', help='a painted ruined version of the town square')
    ap.add_argument('--preview', help='write the whole ruined square here')
    o = ap.parse_args()
    clean = Image.open(SQUARE).convert('RGB')
    ruined = Image.open(o.ruined).convert('RGB').resize((W, H), Image.LANCZOS) if o.ruined else ruin_from_clean(clean)
    OUT.mkdir(parents=True, exist_ok=True)
    places = {}
    for pid, m in masks().items():
        alpha = (m * 255).astype(np.uint8)
        ys, xs = np.nonzero(alpha > 3)
        x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
        rgba = np.dstack([np.asarray(ruined), alpha])[y0:y1, x0:x1]
        Image.fromarray(rgba, 'RGBA').save(OUT / f'ruin-{pid}.webp', quality=88, method=6)
        places[pid] = [x0, y0, x1 - x0, y1 - y0]
    if o.preview:
        full = clean.copy()
        for pid, (x, y, w, h) in places.items(): full.paste(Image.open(OUT / f'ruin-{pid}.webp'), (x, y), Image.open(OUT / f'ruin-{pid}.webp'))
        full.save(o.preview)
    js = ROOT / 'src/data/town-ruins.js'
    js.write_text('// Generated by scripts/town_ruins.py — where each town project\'s ruined patch sits on the town square: [x, y, w, h] in picture pixels.\n'
                  f'export const TOWN_RUINS = {json.dumps(places)};\n')
    print('patches:', places)


if __name__ == '__main__':
    main()
