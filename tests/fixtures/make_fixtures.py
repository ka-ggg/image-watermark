#!/usr/bin/env python3
"""重新生成 E2E 图片素材（需要 Pillow）。

    python3 tests/fixtures/make_fixtures.py

示例图.jpg / exif-200x100.jpg 用 EXIF Orientation=6 写入：原始像素 600x400 / 200x100，
按 EXIF 转正后显示为 400x600 / 100x200。浏览器 E2E 用它验证导出自动转正且尺寸正确。
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
FONT_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(size):
    try:
        return ImageFont.truetype(FONT_PATH, size)
    except OSError:
        return ImageFont.load_default()


def gradient(w, h, c1, c2):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = x / w * 0.6 + y / h * 0.4
            px[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    d = ImageDraw.Draw(img)
    d.rectangle([w * 0.1, h * 0.15, w * 0.45, h * 0.55], outline=(255, 255, 255), width=max(2, w // 200))
    d.ellipse([w * 0.55, h * 0.4, w * 0.9, h * 0.85], fill=(255, 210, 90))
    d.line([(0, h * 0.85), (w, h * 0.85)], fill=(30, 40, 80), width=max(2, h // 150))
    return img


def exif_orientation(img, orientation=6):
    exif = img.getexif()
    exif[0x0112] = orientation
    return exif


def main():
    (HERE / "dup").mkdir(exist_ok=True)

    img = gradient(600, 400, (26, 92, 160), (240, 140, 70))
    ImageDraw.Draw(img).text((24, 24), "TOP", font=font(48), fill=(255, 255, 255))
    img.save(HERE / "示例图.jpg", quality=88, exif=exif_orientation(img, 6))

    gradient(800, 600, (40, 150, 120), (80, 60, 180)).save(HERE / "商品图.jpg", quality=86)
    gradient(640, 480, (200, 90, 70), (50, 120, 200)).save(HERE / "dup" / "商品图.jpg", quality=86)

    img4 = gradient(200, 100, (60, 60, 110), (220, 220, 100))
    img4.save(HERE / "exif-200x100.jpg", quality=88, exif=exif_orientation(img4, 6))

    gradient(3000, 2000, (30, 70, 140), (220, 150, 40)).save(HERE / "大图.jpg", quality=82)

    logo = Image.new("RGBA", (240, 160), (0, 0, 0, 0))
    d = ImageDraw.Draw(logo)
    d.ellipse([8, 8, 152, 152], fill=(24, 32, 56, 255), outline=(255, 210, 90, 255), width=8)
    d.text((43, 44), "KM", font=font(58), fill=(255, 210, 90, 255))
    d.rectangle([166, 38, 232, 122], fill=(255, 210, 90, 255))
    logo.save(HERE / "logo.png")

    (HERE / "corrupt.jpg").write_text("this is not a jpeg file\n", encoding="utf-8")
    (HERE / "empty.jpg").write_bytes(b"")


if __name__ == "__main__":
    main()
