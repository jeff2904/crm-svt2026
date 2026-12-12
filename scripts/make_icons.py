from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, math

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "icons")
os.makedirs(OUT, exist_ok=True)

BASE = 1024
INDIGO = (79, 70, 229)
VIOLET = (109, 40, 217)
DEEP = (30, 27, 75)

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def make_icon(size, maskable=False):
    scale = 4
    W = size * scale
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    # gradient background
    grad = Image.new("RGB", (W, W), INDIGO)
    gd = ImageDraw.Draw(grad)
    for y in range(W):
        t = y / (W - 1)
        c = lerp(INDIGO, VIOLET, t)
        gd.line([(0, y), (W, y)], fill=c)
    # radial glow
    glow = Image.new("L", (W, W), 0)
    gdd = ImageDraw.Draw(glow)
    gdd.ellipse([-W * 0.35, -W * 0.45, W * 0.85, W * 0.55], fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(W * 0.12))
    white = Image.new("RGB", (W, W), (255, 255, 255))
    grad = Image.composite(white, grad, glow.point(lambda v: int(v * 0.55)))

    radius = int(W * 0.22)
    mask = Image.new("L", (W, W), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, W - 1, W - 1], radius=radius, fill=255)
    img.paste(grad, (0, 0), mask)

    draw = ImageDraw.Draw(img)
    # inner hairline
    m = int(W * 0.035)
    draw.rounded_rectangle([m, m, W - m, W - m], radius=int(radius * 0.86), outline=(255, 255, 255, 38), width=max(2, int(W * 0.006)))

    # Monogram S
    font_path = None
    for cand in [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\calibrib.ttf"]:
        if os.path.exists(cand):
            font_path = cand
            break
    letter = "S"
    fs = int(W * 0.56)
    font = ImageFont.truetype(font_path, fs) if font_path else ImageFont.load_default()
    bbox = draw.textbbox((0, 0), letter, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (W - tw) / 2 - bbox[0]
    ty = (W - th) / 2 - bbox[1] - W * 0.035
    # soft shadow
    shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.text((tx, ty + W * 0.018), letter, font=font, fill=(20, 16, 60, 90))
    shadow = shadow.filter(ImageFilter.GaussianBlur(W * 0.012))
    img.alpha_composite(shadow)
    draw.text((tx, ty), letter, font=font, fill=(255, 255, 255, 255))

    # circuit nodes under the S (wrench-energy motif)
    cy = int(W * 0.795)
    cx = W // 2
    node_r = W * 0.019
    span = W * 0.20
    draw.line([(cx - span * 0.55, cy), (cx + span * 0.55, cy)], fill=(255, 255, 255, 110), width=max(2, int(W * 0.008)))
    for dx, col in [(-span * 0.55, (167, 243, 208, 255)), (0, (255, 255, 255, 255)), (span * 0.55, (147, 197, 253, 255))]:
        draw.ellipse([cx + dx - node_r, cy - node_r, cx + dx + node_r, cy + node_r], fill=col)

    if maskable:
        # safe zone: shrink artwork into 80% canvas and add background bleed
        inner = img.resize((int(W * 0.78), int(W * 0.78)), Image.LANCZOS)
        bg = Image.new("RGBA", (W, W), INDIGO)
        bd = ImageDraw.Draw(bg)
        for y in range(W):
            bd.line([(0, y), (W, y)], fill=lerp(INDIGO, VIOLET, y / (W - 1)))
        off = (W - inner.width) // 2
        bg.alpha_composite(inner, (off, off))
        img = bg

    return img.resize((size, size), Image.LANCZOS)

for s in (192, 512):
    make_icon(s).save(os.path.join(OUT, f"icon-{s}.png"))
make_icon(512, maskable=True).save(os.path.join(OUT, "maskable-512.png"))
make_icon(180).save(os.path.join(OUT, "apple-touch-icon.png"))
make_icon(64).save(os.path.join(OUT, "icon-64.png"))
print("icons written to", OUT)
