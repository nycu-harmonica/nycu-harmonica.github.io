#!/usr/bin/env python3
"""Pair every baseline shot with the same shot of the final version.

  compare.py BASELINE_DIR FINAL_DIR OUT_DIR

One webp per state and size: Before on the left, After on the right, shot under
identical conditions. Desktop at 1000 px per side, phone at 390, tablet at 620,
projection at 960. Long pages are cut at the same height on both sides.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WIDTHS = {'desktop': 1000, 'mobile': 390, 'tablet': 620, 'large': 320, 'screen': 960}
FONT = '/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc'
GAP, LABEL = 16, 40


def pair(before, after, out):
    width = WIDTHS[before.stem.rsplit('_', 1)[1]]
    images = []
    for path in (before, after):
        image = Image.open(path).convert('RGB')
        images.append(image.resize((width, round(image.height * width / image.width)), Image.LANCZOS))
    canvas = Image.new('RGB', (2 * width + 3 * GAP, max(i.height for i in images) + LABEL + GAP), '#8b8f94')
    draw, font = ImageDraw.Draw(canvas), ImageFont.truetype(FONT, 22)
    for index, (label, image) in enumerate(zip(('Before', 'After'), images)):
        x = GAP + index * (width + GAP)
        draw.text((x, 3), label, fill='#111111', font=font)
        canvas.paste(image, (x, LABEL))
    canvas.save(out / f'{before.stem}.webp', quality=78, method=5)


def main():
    baseline, final, out = map(Path, sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    shots = sorted(baseline.glob('*.png'))
    missing = [s.name for s in shots if not (final / s.name).exists()]
    if missing:
        raise SystemExit(f'missing in final set: {missing}')
    with ProcessPoolExecutor(6) as pool:
        list(pool.map(pair, shots, [final / s.name for s in shots], [out] * len(shots)))
    print(len(shots), 'pairs,', sum(f.stat().st_size for f in out.glob('*.webp')) // 1024, 'KB')


if __name__ == '__main__':
    main()
