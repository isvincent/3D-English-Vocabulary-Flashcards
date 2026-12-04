"""產生 PWA 圖示（需要 Pillow：pip install pillow）

執行：python tools/make_icons.py
輸出：icons/icon-192.png、icon-512.png、maskable-512.png、apple-touch-icon.png、favicon-32.png
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
OUT.mkdir(exist_ok=True)

SS = 1024  # 先以高解析度繪製再縮小，邊緣較平滑
SKY = (56, 189, 248)
INDIGO = (79, 70, 229)
NAVY = (15, 23, 42)


def load_font(size):
    for name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "Arial Bold.ttf"):
        for base in ("C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu", "/Library/Fonts", ""):
            try:
                return ImageFont.truetype(str(Path(base) / name) if base else name, size)
            except OSError:
                continue
    return ImageFont.load_default()


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(SKY[i] + (INDIGO[i] - SKY[i]) * t) for i in range(3))
    return img


def draw_art(canvas, scale):
    """在 canvas 中央繪製 3D 翻轉單字卡圖樣；scale 控制內容大小（maskable 需留安全區）"""
    size = canvas.size[0]
    cx, cy = size / 2, size / 2
    cw, ch = size * 0.62 * scale, size * 0.42 * scale

    # 後方卡片（傾斜、半透明，營造 3D 層次）
    back = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    bd = ImageDraw.Draw(back)
    bd.rounded_rectangle(
        [cx - cw / 2 + size * 0.06 * scale, cy - ch / 2 - size * 0.10 * scale,
         cx + cw / 2 + size * 0.06 * scale, cy + ch / 2 - size * 0.10 * scale],
        radius=size * 0.05 * scale, fill=(255, 255, 255, 90))
    back = back.rotate(8, resample=Image.BICUBIC, center=(cx, cy))
    canvas.alpha_composite(back)

    # 陰影
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([cx - cw / 2, cy - ch / 2 + size * 0.05 * scale, cx + cw / 2, cy + ch / 2 + size * 0.05 * scale],
                         radius=size * 0.05 * scale, fill=(15, 23, 42, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(size * 0.025))
    shadow = shadow.rotate(-6, resample=Image.BICUBIC, center=(cx, cy))
    canvas.alpha_composite(shadow)

    # 前方主卡
    front = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    fd = ImageDraw.Draw(front)
    fd.rounded_rectangle([cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2],
                         radius=size * 0.05 * scale, fill=(255, 255, 255, 255))
    font = load_font(int(size * 0.17 * scale))
    fd.text((cx, cy - size * 0.01 * scale), "ABC", font=font, fill=NAVY, anchor="mm")
    # 底部音波線
    bar_w = cw * 0.5
    fd.rounded_rectangle([cx - bar_w / 2, cy + ch * 0.28, cx + bar_w / 2, cy + ch * 0.28 + size * 0.022 * scale],
                         radius=size * 0.011 * scale, fill=SKY)
    front = front.rotate(-6, resample=Image.BICUBIC, center=(cx, cy))
    canvas.alpha_composite(front)

    # 3D 徽章
    r = size * 0.115 * scale
    bx, by = cx + cw / 2 - r * 0.2, cy - ch / 2 - r * 0.1
    badge = ImageDraw.Draw(canvas)
    badge.ellipse([bx - r, by - r, bx + r, by + r], fill=(251, 191, 36, 255), outline=(255, 255, 255, 255),
                  width=max(2, int(size * 0.012 * scale)))
    badge.text((bx, by), "3D", font=load_font(int(r * 0.95)), fill=NAVY, anchor="mm")


def make(full_bleed, scale, corner):
    bg = gradient(SS).convert("RGBA")
    canvas = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
    if full_bleed:
        canvas.alpha_composite(bg)
    else:
        mask = Image.new("L", (SS, SS), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, SS - 1, SS - 1], radius=int(SS * corner), fill=255)
        canvas.paste(bg, (0, 0), mask)
    draw_art(canvas, scale)
    return canvas


def save(img, name, px, flatten=False):
    out = img.resize((px, px), Image.LANCZOS)
    if flatten:
        flat = Image.new("RGB", out.size, NAVY)
        flat.paste(out, (0, 0), out)
        out = flat
    out.save(OUT / name, optimize=True)
    print("✔", name)


if __name__ == "__main__":
    standard = make(full_bleed=False, scale=1.0, corner=0.22)
    maskable = make(full_bleed=True, scale=0.78, corner=0)   # 內容縮在 80% 安全區內
    apple = make(full_bleed=True, scale=0.92, corner=0)      # iOS 會自動裁圓角，需不透明

    save(standard, "icon-192.png", 192)
    save(standard, "icon-512.png", 512)
    save(standard, "favicon-32.png", 32)
    save(maskable, "maskable-512.png", 512)
    save(maskable, "maskable-192.png", 192)
    save(apple, "apple-touch-icon.png", 180, flatten=True)
