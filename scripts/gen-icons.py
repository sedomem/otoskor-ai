#!/usr/bin/env python3
"""OtoSkor AI - ikon / splash uretici (Pillow).

Marka: koyu lacivert zemin (#101b22, uygulamanin --bg rengi), turuncudan yesile
giden "skor halkasi" + ortada arac silueti. Ciktilar repoya commit'lenir
(mobile/assets/**); CI bu betigi CALISTIRMAZ, yalnizca hazir dosyalari kopyalar.

Kullanim:  python3 scripts/gen-icons.py            (repo kokunden)
Gereksinim: pip install pillow
"""
import math
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "mobile", "assets")

NAVY = (16, 27, 34)        # #101B22
TRACK = (36, 58, 80)       # halka izi
ORANGE = (255, 122, 26)    # dusuk skor ucu
AMBER = (250, 190, 30)     # gradyan ortasi
GREEN = (34, 197, 94)      # yuksek skor ucu
CAR = (232, 244, 253)      # #e8f4fd (uygulamanin --tx rengi)
SS = 4                     # super-sampling


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def car_mask(size, cx, cy, width):
    """Arac silueti maskesi ('L'), 100x50 birim kutusundan olceklenir."""
    s = width / 100.0
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    ox, oy = cx - 50 * s, cy - 27 * s

    def P(x, y):
        return (ox + x * s, oy + y * s)

    body = [(4, 36), (4, 29), (10, 26.5), (25, 25.5), (35, 12), (40, 9.5), (62, 9.5),
            (68, 13), (78, 24.5), (92, 27.5), (97, 32), (97, 36)]
    d.polygon([P(*p) for p in body], fill=255)
    for wx in (24, 76):  # tekerlek yuvalari
        d.ellipse([P(wx - 9.6, 37 - 9.6), P(wx + 9.6, 37 + 9.6)], fill=0)
    for poly in ([(33, 24), (38, 13.8), (48, 13.8), (48, 24)],
                 [(51.5, 13.8), (61.5, 13.8), (67.5, 24), (51.5, 24)]):
        d.polygon([P(*p) for p in poly], fill=0)  # camlar
    for wx in (24, 76):  # tekerlekler + jant
        d.ellipse([P(wx - 7.6, 37 - 7.6), P(wx + 7.6, 37 + 7.6)], fill=255)
        d.ellipse([P(wx - 3, 37 - 3), P(wx + 3, 37 + 3)], fill=0)
    return m


def logo(size, diameter, mono=False):
    """size x size RGBA, ortada halka + arac. Zemin SAYDAM."""
    S = size * SS
    D = diameter * SS
    c = S / 2.0
    stroke = D * 0.085
    r = D / 2.0 - stroke / 2.0           # halka orta cizgisi yaricapi
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    bbox = [c - r - stroke / 2, c - r - stroke / 2, c + r + stroke / 2, c + r + stroke / 2]
    track = (255, 255, 255, 70) if mono else TRACK + (255,)
    d.ellipse(bbox, outline=track, width=int(stroke))
    sweep, step = 300.0, 0.5
    n = int(sweep / step)
    for i in range(n + 1):
        a0 = -90 + i * step
        t = i / n
        col = (255, 255, 255) if mono else (lerp(ORANGE, AMBER, t * 2) if t < 0.5 else lerp(AMBER, GREEN, (t - 0.5) * 2))
        d.arc(bbox, a0, a0 + step + 0.8, fill=col + (255,), width=int(stroke))
    for ang, col in ((-90, ORANGE), (-90 + sweep, GREEN)):  # yuvarlak uclar
        x = c + r * math.cos(math.radians(ang))
        y = c + r * math.sin(math.radians(ang))
        cc = (255, 255, 255) if mono else col
        d.ellipse([x - stroke / 2, y - stroke / 2, x + stroke / 2, y + stroke / 2], fill=cc + (255,))
    mask = car_mask(S, c, c + D * 0.005, D * 0.64)
    car = Image.new("RGBA", (S, S), ((255, 255, 255) if mono else CAR) + (255,))
    img.paste(car, (0, 0), mask)
    return img.resize((size, size), Image.LANCZOS)


def flat(size, diameter):
    """Opak (alfa yok) kare ikon: lacivert zemin + logo."""
    bg = Image.new("RGBA", (size, size), NAVY + (255,))
    bg.alpha_composite(logo(size, diameter))
    return bg.convert("RGB")


def rounded(img, radius_frac):
    s = img.size[0]
    m = Image.new("L", (s * SS, s * SS), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, s * SS - 1, s * SS - 1], radius=int(s * SS * radius_frac), fill=255)
    m = m.resize((s, s), Image.LANCZOS)
    out = img.convert("RGBA")
    out.putalpha(m)
    return out


def circle(img):
    s = img.size[0]
    m = Image.new("L", (s * SS, s * SS), 0)
    ImageDraw.Draw(m).ellipse([0, 0, s * SS - 1, s * SS - 1], fill=255)
    m = m.resize((s, s), Image.LANCZOS)
    out = img.convert("RGBA")
    out.putalpha(m)
    return out


def save(img, *parts):
    path = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    return path


def main():
    made = []
    # ---- Android: adaptive (108dp) + legacy (48dp) ----
    dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for name, k in dens.items():
        fg = int(round(108 * k))
        base = f"android-res/mipmap-{name}/"
        # on plan: guvenli bolge = merkezde 66dp daire -> halka capi ~%58
        made.append(save(logo(fg, int(fg * 0.58)), base + "ic_launcher_foreground.png"))
        made.append(save(logo(fg, int(fg * 0.58), mono=True), base + "ic_launcher_monochrome.png"))
        lg = int(round(48 * k))
        made.append(save(rounded(flat(lg, int(lg * 0.80)), 0.20), base + "ic_launcher.png"))
        made.append(save(circle(flat(lg, int(lg * 0.74))), base + "ic_launcher_round.png"))
    # ---- Android: splash logosu (drawable-nodpi) ----
    made.append(save(logo(512, 400), "android-res/drawable-nodpi/splash_logo.png"))
    # ---- Play Store 512x512 (32-bit PNG, Play kendi maskesini uygular) ----
    made.append(save(flat(512, 400), "store/play-icon-512.png"))
    # ---- iOS ----
    made.append(save(flat(1024, 760), "ios/AppIcon-512@2x.png"))   # 1024, alfa YOK
    sp = Image.new("RGB", (2732, 2732), NAVY)
    sp_logo = logo(2732, 640)
    sp.paste(sp_logo, (0, 0), sp_logo)
    for n in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        made.append(save(sp, "ios/" + n))
    # ---- onizleme ----
    prev = Image.new("RGB", (1024 + 20 + 512, 1024), (60, 60, 60))
    prev.paste(flat(1024, 760), (0, 0))
    prev.paste(rounded(flat(512, 400), 0.22).convert("RGB"), (1044, 0))
    prev.paste(circle(flat(512, 380)).convert("RGB"), (1044, 512))
    made.append(save(prev, "preview.png"))
    for p in made:
        print(os.path.relpath(p, ROOT))
    print(len(made), "dosya uretildi")


if __name__ == "__main__":
    sys.exit(main())
