"""Draws ChatSaathi app icons and splash image from the logo geometry used in the web apps (Logo.tsx).
# Usage (from mobile/): python scripts/generate-icons.py assets android/app/src/main/res
#   -> rewrites assets/*.png, the Android launcher icons, notification icon and splash drawables,
#      and writes icon-preview.png (git-ignored)

Logo (40x40 viewBox): green gradient tile (#189d72 -> #0b634b), white speech bubble with a tail,
three dots inside (green, green, saffron).
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(sys.argv[1])
SS = 4  # supersampling factor for smooth edges

GREEN_LIGHT = (0x18, 0x9D, 0x72)
GREEN_DARK = (0x0B, 0x63, 0x4B)
DOT_GREEN = (0x0E, 0x7C, 0x5D)
SAFFRON = (0xF6, 0xAD, 0x2F)
WHITE = (255, 255, 255)

# Bubble geometry in logo units (from Logo.tsx): body x 8.5..31.5, y 12.5..26.5, radius 2.5;
# tail from (14, 26.5) down to (14, 31) and back to (20.5, 26.5); dots at y 19.5, x 15/20/25, r 1.8.
GLYPH_X0, GLYPH_Y0, GLYPH_W, GLYPH_H = 8.5, 12.5, 23.0, 18.5


def gradient(size):
    """Diagonal gradient, top-left light to bottom-right dark."""
    n = 256
    small = Image.new('RGB', (n, n))
    px = small.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * (n - 1))
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(GREEN_LIGHT, GREEN_DARK))
    return small.resize((size, size), Image.BICUBIC)


def draw_glyph(img, cx, cy, glyph_width, dots=True, bubble=WHITE, holes=False):
    """Draws the bubble centred on (cx, cy). holes=True punches the dots out (for monochrome icons)."""
    s = glyph_width / GLYPH_W
    big = Image.new('L', (img.width * SS, img.height * SS), 0)
    d = ImageDraw.Draw(big)
    ox = (cx - glyph_width / 2) * SS
    oy = (cy - GLYPH_H * s / 2) * SS
    k = s * SS

    def P(x, y):
        return (ox + (x - GLYPH_X0) * k, oy + (y - GLYPH_Y0) * k)

    d.rounded_rectangle([P(8.5, 12.5), P(31.5, 26.5)], radius=2.5 * k, fill=255)
    d.polygon([P(14, 26.0), P(20.5, 26.0), P(14, 31)], fill=255)
    if holes:
        for x in (15, 20, 25):
            (px, py) = P(x, 19.5)
            r = 1.8 * k
            d.ellipse([px - r, py - r, px + r, py + r], fill=0)
    mask = big.resize(img.size, Image.LANCZOS)
    img.paste(Image.new(img.mode, img.size, bubble if img.mode == 'RGB' else bubble + (255,)), (0, 0), mask)

    if dots and not holes:
        dot_layer = Image.new('RGBA', (img.width * SS, img.height * SS), (0, 0, 0, 0))
        dd = ImageDraw.Draw(dot_layer)
        for x, color in ((15, DOT_GREEN), (20, DOT_GREEN), (25, SAFFRON)):
            (px, py) = P(x, 19.5)
            r = 1.8 * k
            dd.ellipse([px - r, py - r, px + r, py + r], fill=color + (255,))
        dot_layer = dot_layer.resize(img.size, Image.LANCZOS)
        if img.mode == 'RGB':
            img.paste(dot_layer, (0, 0), dot_layer)
        else:
            img.alpha_composite(dot_layer)


def tile(size, radius_ratio=11 / 40):
    """Rounded gradient tile with a soft drop shadow area left transparent."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    mask = Image.new('L', (size * SS, size * SS), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * SS - 1, size * SS - 1], radius=size * SS * radius_ratio, fill=255)
    img.paste(gradient(size), (0, 0), mask.resize((size, size), Image.LANCZOS))
    return img


def glyph_centre_y(size, glyph_width):
    # The bubble's tail makes it bottom-heavy; centre the body (not the full glyph) visually.
    s = glyph_width / GLYPH_W
    return size / 2 + (GLYPH_H - 14.0) * s / 4


OUT.mkdir(parents=True, exist_ok=True)

# 1) iOS / default icon: full-bleed square, no transparency (the OS applies its own mask).
icon = gradient(1024)
draw_glyph(icon, 512, glyph_centre_y(1024, 600), 600)
icon.save(OUT / 'icon.png')

# 2) Android adaptive icon: background layer + foreground glyph inside the 66% safe zone.
gradient(1024).save(OUT / 'android-icon-background.png')
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
draw_glyph(fg, 512, glyph_centre_y(1024, 500), 500)
fg.save(OUT / 'android-icon-foreground.png')

# 3) Android 13+ themed (monochrome) icon: white silhouette, dots punched out.
mono = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
draw_glyph(mono, 512, glyph_centre_y(1024, 500), 500, holes=True)
mono.save(OUT / 'android-icon-monochrome.png')

# 3b) Android notification (status bar) icon: 96x96 white silhouette on transparent, glyph filling the canvas.
note = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
draw_glyph(note, 512, glyph_centre_y(1024, 860), 860, holes=True)
note.resize((96, 96), Image.LANCZOS).save(OUT / 'notification-icon.png')

# 4) Splash image: the rounded logo tile with a soft glow, on a transparent background.
splash = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
glow = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([132, 132, 892, 892], fill=(0x18, 0x9D, 0x72, 70))
splash.alpha_composite(glow.filter(ImageFilter.GaussianBlur(90)))
t = tile(640)
draw_glyph(t, 320, glyph_centre_y(640, 372), 372)
splash.alpha_composite(t, (192, 192))
splash.save(OUT / 'splash-icon.png')

# 5) Web favicon: small rounded tile.
fav = tile(192)
draw_glyph(fav, 96, glyph_centre_y(192, 120), 120)
fav.resize((48, 48), Image.LANCZOS).save(OUT / 'favicon.png')

# Preview sheet for review (not used by the app).
sheet = Image.new('RGB', (1500, 560), (244, 247, 245))
sheet.paste(icon.resize((220, 220), Image.LANCZOS), (40, 60))
mask_ios = Image.new('L', (220 * SS, 220 * SS), 0)
ImageDraw.Draw(mask_ios).rounded_rectangle([0, 0, 220 * SS - 1, 220 * SS - 1], radius=50 * SS, fill=255)
sheet.paste(icon.resize((220, 220), Image.LANCZOS), (300, 60), mask_ios.resize((220, 220), Image.LANCZOS))
adaptive = Image.alpha_composite(gradient(1024).convert('RGBA'), fg).resize((220, 220), Image.LANCZOS)
circle = Image.new('L', (220 * SS, 220 * SS), 0)
ImageDraw.Draw(circle).ellipse([0, 0, 220 * SS - 1, 220 * SS - 1], fill=255)
sheet.paste(adaptive, (560, 60), circle.resize((220, 220), Image.LANCZOS))
themed = Image.new('RGBA', (220, 220), (0xD4, 0xF4, 0xE5, 255))
mono_small = mono.resize((220, 220), Image.LANCZOS)
tinted = Image.new('RGBA', (220, 220), (0x0A, 0x4E, 0x3C, 255))
themed.paste(tinted, (0, 0), mono_small)
sheet.paste(themed, (820, 60), circle.resize((220, 220), Image.LANCZOS))
splash_bg = Image.new('RGBA', (300, 520), (0x0A, 0x14, 0x11, 255))
sp = splash.resize((240, 240), Image.LANCZOS)
splash_bg.alpha_composite(sp, (30, 120))
sheet.paste(splash_bg.convert('RGB'), (1140, 20))
sheet.save(OUT.parent / "icon-preview.png")  # review only; not used by the app
print('wrote', ', '.join(p.name for p in sorted(OUT.glob('*.png'))))

# 6) Android resources (bare React Native project).
if len(sys.argv) > 2:
    RES = Path(sys.argv[2])
    DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

    def save(img, folder, name, px):
        d = RES / folder
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob(Path(name).stem + '.*'):
            old.unlink()
        img.resize((px, px), Image.LANCZOS).save(d / name)

    circle_mask = Image.new('L', (1024 * SS, 1024 * SS), 0)
    ImageDraw.Draw(circle_mask).ellipse([0, 0, 1024 * SS - 1, 1024 * SS - 1], fill=255)
    circle_mask = circle_mask.resize((1024, 1024), Image.LANCZOS)
    legacy = tile(1024, radius_ratio=0.22)
    draw_glyph(legacy, 512, glyph_centre_y(1024, 600), 600)
    rnd = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    rnd.paste(icon.convert('RGBA'), (0, 0), circle_mask)
    bg = gradient(1024).convert('RGBA')
    for dname, k in DENSITIES.items():
        # Launcher icons: 48dp legacy/round, 108dp adaptive layers.
        save(legacy, f'mipmap-{dname}', 'ic_launcher.png', round(48 * k))
        save(rnd, f'mipmap-{dname}', 'ic_launcher_round.png', round(48 * k))
        save(fg, f'mipmap-{dname}', 'ic_launcher_foreground.png', round(108 * k))
        save(bg, f'mipmap-{dname}', 'ic_launcher_background.png', round(108 * k))
        save(mono, f'mipmap-{dname}', 'ic_launcher_monochrome.png', round(108 * k))
        # Status-bar notification icon: 24dp white silhouette.
        save(note, f'drawable-{dname}', 'ic_notification.png', round(24 * k))
    adaptive = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
'''
    (RES / 'mipmap-anydpi-v26').mkdir(parents=True, exist_ok=True)
    for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        (RES / 'mipmap-anydpi-v26' / name).write_text(adaptive, encoding='utf-8')

    # Launch screen logo (pre-Android 12) and Android 12+ splash icon (logo inside the 2/3 safe circle).
    logo = tile(640)
    draw_glyph(logo, 320, glyph_centre_y(640, 372), 372)
    (RES / 'drawable-xxxhdpi').mkdir(parents=True, exist_ok=True)
    logo.save(RES / 'drawable-xxxhdpi' / 'splash_logo.png')
    a12 = Image.new('RGBA', (1152, 1152), (0, 0, 0, 0))  # 288dp at xxxhdpi
    a12.alpha_composite(logo.resize((560, 560), Image.LANCZOS), (296, 296))
    a12.save(RES / 'drawable-xxxhdpi' / 'splash_icon.png')
    print('wrote Android resources to', RES)
