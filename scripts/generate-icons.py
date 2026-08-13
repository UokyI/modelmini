# -*- coding: utf-8 -*-
"""生成 ModelMini 应用图标：白色背景 + 黑色不规则四边形。

只在需要更新图标时运行一次，构建过程本身不依赖 Pillow。
用法：python scripts/generate-icons.py

产物：
  android/app/src/main/res/mipmap-*/ic_launcher.png          传统方形图标
  android/app/src/main/res/mipmap-*/ic_launcher_round.png    圆形图标
  android/app/src/main/res/mipmap-*/ic_launcher_foreground.png  自适应图标前景
  assets/logo.png                                            512px 通用 logo
"""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

WHITE = (255, 255, 255, 255)
BLACK = (17, 17, 17, 255)
TRANSPARENT = (0, 0, 0, 0)

# 抗锯齿：先按 SS 倍渲染，再 LANCZOS 缩小
SS = 8

# 不规则四边形（归一化坐标，非平行、非对称）
QUAD = [
    (0.20, 0.08),
    (0.90, 0.28),
    (0.72, 0.93),
    (0.08, 0.62),
]

# 传统图标各密度边长
LAUNCHER = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
# 自适应图标前景 108dp，安全区仅中心 66dp
FOREGROUND = {name: round(size * 108 / 48) for name, size in LAUNCHER.items()}
SAFE_RATIO = 66 / 108


def draw_quad(size, inset, background):
    """在 size×size 画布上画出四边形，inset 为图形占画布的比例。"""
    big = size * SS
    img = Image.new("RGBA", (big, big), background)
    margin = (1 - inset) / 2
    points = [
        ((margin + x * inset) * big, (margin + y * inset) * big)
        for x, y in QUAD
    ]
    ImageDraw.Draw(img).polygon(points, fill=BLACK)
    return img.resize((size, size), Image.LANCZOS)


def circular(img):
    """把方形图标裁成圆形（圆外透明）。"""
    size = img.width
    big = size * SS
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)
    out = img.copy()
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    print("生成:", os.path.relpath(path, ROOT), img.size, os.path.getsize(path), "字节")


for density, size in LAUNCHER.items():
    folder = os.path.join(RES, "mipmap-" + density)
    square = draw_quad(size, 0.72, WHITE)
    save(square, os.path.join(folder, "ic_launcher.png"))
    save(circular(square), os.path.join(folder, "ic_launcher_round.png"))

    # 前景层不带背景色，且必须收进安全区，否则会被系统裁掉
    fg_size = FOREGROUND[density]
    save(
        draw_quad(fg_size, 0.72 * SAFE_RATIO, TRANSPARENT),
        os.path.join(folder, "ic_launcher_foreground.png"),
    )

save(draw_quad(512, 0.72, WHITE), os.path.join(ROOT, "assets", "logo.png"))
print("完成")
