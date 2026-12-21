# Draws the app icons (supersampled for clean edges). Run: python3 sim/icons.py
from PIL import Image, ImageDraw
BG, CORAL, SKY, SAGE, MUST = '#F6F5F0', '#E77979', '#719FCB', '#78A995', '#E5BD69'

def draw(size, scale=0.80, out=None, bg=BG):
    S = size * 4                      # supersample
    im = Image.new('RGB', (S, S), bg)
    d = ImageDraw.Draw(im)
    # 3×3 grid inside the safe area: a Capture Loop of coral around a sky dot.
    span = S * scale
    o = (S - span) / 2
    pitch = span / 3
    c = lambda k: o + pitch * (k + 0.5)
    r = pitch * 0.30
    lw = pitch * 0.17
    ring = [(0, 0), (1, 0), (2, 0), (2, 1), (2, 2), (1, 2), (0, 2), (0, 1)]
    # soft fill inside the loop
    fill = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(fill).rectangle([c(0), c(0), c(2), c(2)], fill=(231, 121, 121, 34))
    im.paste(fill, (0, 0), fill)
    pts = [(c(x), c(y)) for x, y in ring] + [(c(0), c(0))]
    d.line(pts, fill=CORAL, width=int(lw), joint='curve')
    for x, y in ring:
        d.ellipse([c(x) - r, c(y) - r, c(x) + r, c(y) + r], fill=CORAL)
    # halo on the start dot, as in the game
    hr = r * 1.55
    d.ellipse([c(0) - hr, c(0) - hr, c(0) + hr, c(0) + hr], outline=CORAL, width=int(lw * 0.45))
    d.ellipse([c(0) - r, c(0) - r, c(0) + r, c(0) + r], fill=CORAL)
    d.ellipse([c(1) - r, c(1) - r, c(1) + r, c(1) + r], fill=SKY)
    im = im.resize((size, size), Image.LANCZOS)
    im.save(out)

base = 'icons/'
draw(1024, 0.74, base + 'icon-1024.png')
draw(512, 0.74, base + 'icon-512.png')
draw(192, 0.74, base + 'icon-192.png')
draw(180, 0.74, base + 'icon-180.png')     # apple-touch-icon: opaque, square; iOS rounds the corners
draw(512, 0.60, base + 'maskable-512.png')  # Android adaptive icons crop to a circle: keep the art in the safe zone
draw(32, 0.86, base + 'favicon-32.png')
