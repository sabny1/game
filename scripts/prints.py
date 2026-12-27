"""Takes the prints off the three pictures of T-shirts that the owner of the project drew, and
writes public/prints/*.webp: left as it goes on white and blue cloth, right as it goes on black cloth.

    python scripts/prints.py <folder with 8.webp, 9.png and 10.png>

The pictures are screenshots, so the prints are only as sharp as those. The one with the
newspaper had a play button over it, which is worked out of the colours again.
"""
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SOURCE = sys.argv[1].rstrip("/\\") + "/"
TALL, WIDE, UP = 768, 640, 4


def read(name):
    return cv2.imread(SOURCE + name).astype(np.float32)


def without_play(img):
    """The button is a grey glass triangle: a mix of 70% of what is under it and 30% of its own colour."""
    x, y, w, h, s = 290, 660, 160, 210, 8
    corners = (np.array([(322.5, 692), (400, 738), (322.5, 789)]) - [x, y]) * s
    mask = np.zeros((h * s, w * s), np.uint8)
    cv2.fillPoly(mask, [corners.astype(np.int32)], 255)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (49, 49)))
    mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    part = img[y:y + h, x:x + w]
    a = mask[..., None] * 0.3
    clean = np.clip((part - a * 200) / (1 - a), 0, 255).astype(np.uint8)
    # A hair of the edge is left.
    solid = (mask > 0.5).astype(np.uint8)
    edge = cv2.morphologyEx(solid, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
    img[y:y + h, x:x + w] = cv2.inpaint(clean, edge, 2, cv2.INPAINT_TELEA)
    return img


# ---- The name on two of the prints. The owner had it changed to that of the shop. ----
NAME, FONTS = "BASELO", "C:/Windows/Fonts/"
chance = np.random.default_rng(7)


def lettering(font, size, gap):
    """The name in white on black, cropped to the letters."""
    f = ImageFont.truetype(FONTS + font, size)
    img = Image.new("L", (size * 9, size * 2))
    draw, x = ImageDraw.Draw(img), size
    for letter in NAME:
        draw.text((x, size // 4), letter, 255, f)
        x += f.getlength(letter) + gap
    return np.array(img.crop(img.getbbox())).astype(np.float32) / 255


def specks(h, w, size, much):
    """Worn spots: 1 where the ink is gone."""
    noise = cv2.resize(chance.random((h // size + 2, w // size + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    patches = cv2.resize(chance.random((5, 9)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    return np.clip((noise * 0.75 + patches * 0.35 - (1 - much)) * 9, 0, 1)


def poster_name(img):
    """Pink and heavy with a black edge, wavy like the old one and in its place. Works at five times the size."""
    x0, y0, w, h, s = 255, 545, 240, 82, 5
    part = cv2.resize(img[y0:y0 + h, x0:x0 + w], None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC).clip(0, 255)
    wipe = np.zeros((h * s, w * s), np.uint8)
    cv2.fillPoly(wipe, [np.array([(20, 20), (1140, 30), (1125, 200), (1075, 303), (840, 303), (640, 268), (470, 262), (385, 280), (300, 296), (200, 350), (130, 392), (90, 392), (20, 385)])], 1)
    part[wipe > 0] = (247, 245, 244)
    flat = lettering("ariblk.ttf", 260, -14)
    fh, fw = flat.shape
    # Top and bottom of the old name, from its left to its right.
    xs, top, foot = [70, 250, 420, 600, 800, 980, 1125], [64, 112, 146, 118, 82, 88, 98], [348, 300, 250, 236, 262, 282, 288]
    gx, gy = np.meshgrid(np.arange(w * s, dtype=np.float32), np.arange(h * s, dtype=np.float32))
    a, b = np.interp(gx, xs, top), np.interp(gx, xs, foot)
    a, b = [cv2.GaussianBlur(v.astype(np.float32), (0, 0), 28, borderType=cv2.BORDER_REPLICATE) for v in (a, b)]
    v = (gy - a) / (b - a)
    lean = (0.5 - v) * 46
    u = (gx - lean - xs[0]) / (xs[-1] - xs[0])
    face = cv2.remap(flat, (u * fw).astype(np.float32), (v * fh).astype(np.float32), cv2.INTER_LINEAR, borderValue=0)
    edge = cv2.GaussianBlur(cv2.dilate(face, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (43, 43))), (0, 0), 2)
    face = cv2.erode(face, np.ones((5, 5)))
    worn = specks(h * s, w * s, 4, 0.27)
    for _ in range(9):
        p, q = [(int(chance.integers(60, 1080)), int(chance.integers(60, 300))) for _ in range(2)]
        cv2.line(worn, p, q, 0.75, 1, cv2.LINE_AA)
    white, pink, black = [np.array(c, np.float32) for c in ((247, 245, 244), (141, 70, 184), (22, 20, 20))]
    ink = black + (pink - black) * face[..., None]
    ink = ink + (white - ink) * (worn * (0.35 + 0.4 * face))[..., None]
    part = part + (ink - part) * edge[..., None]
    img[y0:y0 + h, x0:x0 + w] = cv2.resize(part, (w, h), interpolation=cv2.INTER_AREA)
    # Kept sharp for later: the picture itself is too small for it.
    return img, (x0, y0, w, h, part)


def fine_name(ink, cover):
    """Thin and tall with smudges, over the star. On the finished light half."""
    rows = int(0.128 * TALL)
    flat = lettering("BOD_R.TTF", 150, 26)
    h, w = 56, 420
    flat = cv2.resize(flat, (w, h), interpolation=cv2.INTER_AREA)
    flat *= 1 - 0.75 * specks(h, w, 4, 0.2)
    mark = np.zeros((rows, WIDE), np.float32)
    x, y = (WIDE - w) // 2, 16
    mark[y:y + h, x:x + w] = flat
    smoke = cv2.blur(mark, (31, 3)) * cv2.resize(chance.random((3, 40)).astype(np.float32), (WIDE, rows), interpolation=cv2.INTER_CUBIC) * 0.55
    ink, cover = ink.copy(), cover.copy()
    ink[:rows], cover[:rows] = (20, 18, 18), np.clip(np.maximum(mark, smoke), 0, 1)
    return ink, cover


# ---- From the picture to the print ----

def cut(img, box, cloth, near, letters=0, full=90, sharp=None):
    """Colour and cover of the print in `box`. Whatever hangs together with the cloth around it is cloth, and above `letters` every bit of cloth is."""
    x0, y0, x1, y1 = box
    part = cv2.resize(img[y0:y1, x0:x1], None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC).clip(0, 255)
    if sharp:
        x, y, w, h, own = sharp
        x, y, own = (x - x0) * UP, (y - y0) * UP, cv2.resize(own, (w * UP, h * UP), interpolation=cv2.INTER_AREA)
        cx, cy = max(0, -x), max(0, -y)
        there = part[y + cy:y + h * UP, x + cx:x + w * UP]
        there[:] = own[cy:cy + there.shape[0], cx:cx + there.shape[1]]
    away = np.abs(part - cloth).max(2)
    bare = (away < near).astype(np.uint8)
    _, labels = cv2.connectedComponents(bare, connectivity=4)
    rim = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    outside = (np.isin(labels, rim) & (bare > 0)).astype(np.uint8)
    top = max(0, letters - y0) * UP
    outside[:top] = bare[:top]
    outside = cv2.dilate(outside, np.ones((3, 3), np.uint8))
    # Along the edge a pixel is part ink, part cloth.
    grey = 1 - np.clip((part.max(2) - part.min(2) - 14) / 26, 0, 1)
    ends = full + (max(full, 215 if cloth[0] > 128 else full) - full) * grey
    thin = np.clip((away - near * 0.5) / (ends - near * 0.5), 0, 1)
    band = cv2.dilate(outside, np.ones((9, 9), np.uint8)) > 0
    cover = np.where(band, thin, 1.0)
    cover = np.where(outside > 0, np.minimum(cover, thin), cover)
    cover[:top] = thin[:top]
    c = np.maximum(cover, 0.05)[..., None]
    ink = np.clip((part - (1 - c) * cloth) / c, 0, 255)
    return ink, cover.astype(np.float32)


def place(ink, cover):
    """In the middle of the picture, as large as it goes."""
    h, w = cover.shape
    s = min((WIDE - 32) / w, (TALL - 32) / h)
    size = (round(w * s), round(h * s))
    how = cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC
    soft = cv2.resize(ink * cover[..., None], size, interpolation=how)
    c = cv2.resize(cover, size, interpolation=how).clip(0, 1)
    out_c, out = np.zeros((TALL, WIDE), np.float32), np.zeros((TALL, WIDE, 3), np.float32)
    x, y = (WIDE - size[0]) // 2, (TALL - size[1]) // 2
    out_c[y:y + size[1], x:x + size[0]] = c
    out[y:y + size[1], x:x + size[0]] = soft / np.maximum(c, 0.004)[..., None]
    print("  covers", round(size[0] / WIDE, 3), "x", round(size[1] / TALL, 3))
    return out.clip(0, 255), out_c


def white_writing(ink, cover, down_to):
    """Black writing would be lost on black cloth."""
    rows = int(down_to * TALL)
    ink = ink.copy()
    ink[:rows] = 255 - ink[:rows]
    return ink, cover


def spread(ink, cover):
    """Colour under the clear parts, so that smaller versions have no dark edge."""
    out, have = ink.copy(), (cover > 0.3).astype(np.float32)
    acc, w = out * have[..., None], have.copy()
    for _ in range(6):
        acc, w = cv2.blur(acc, (9, 9)), cv2.blur(w, (9, 9))
        fill = acc / np.maximum(w, 1e-4)[..., None]
        out = np.where((cover > 0.3)[..., None], out, np.where((w > 1e-3)[..., None], fill, out))
    return out


def save(name, light, dark):
    halves = [np.dstack([spread(*half), half[1] * 255]) for half in (light, dark)]
    img = np.hstack(halves).clip(0, 255).astype(np.uint8)
    cv2.imwrite(f"public/prints/{name}.webp", img, [cv2.IMWRITE_WEBP_QUALITY, 88])


img = read("8.webp")
print("smoking")
# The head is one piece; its smoke is as black as the cloth. On light cloth all of it stays.
ink, cover = cut(img, (258, 826, 608, 1220), np.array([9, 9, 9], np.float32), 22, letters=955)
smoke = place(ink, cover)
save("smoking", smoke, smoke)

print("news")
img = without_play(read("9.png"))
news = place(*cut(img, (256, 506, 498, 866), np.array([248, 246, 245], np.float32), 13, letters=548, full=62))
news = fine_name(*news)
save("news", news, white_writing(*news, 0.1))

print("dream")
# Only sold in white, so whatever is white in it is simply cloth.
img, sharp = poster_name(read("10.png"))
box = (222, 547, 538, 903)
dream = place(*cut(img, box, np.array([248, 246, 245], np.float32), 18, letters=box[3], full=130, sharp=sharp))
save("dream", dream, dream)
