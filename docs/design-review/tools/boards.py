#!/usr/bin/env python3
"""Lay one captured set out as boards, one row of shots per page, grouped by interface.

  boards.py SET_DIR OUT_DIR

Desktop shots are scaled to 900 px wide, phone shots to 390 px (1 CSS px = 1 px),
tablet shots to 560 px and projection shots to 1200 px. Originals stay beside
the boards for zooming in.
"""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
WIDTHS = {'desktop': 900, 'mobile': 390, 'tablet': 560, 'large': 320, 'screen': 1200}
FONT = '/usr/share/fonts/noto-cjk/NotoSansCJK-Medium.ttc'
GAP, LABEL, LIMIT = 20, 32, 1970  # viewers downscale anything above 2000 px


def board(name, ids, shots, out):
    tiles = []
    for state in ids:
        for size in WIDTHS:
            path = shots / f'{state}_{size}.png'
            if path.exists():
                image = Image.open(path).convert('RGB')
                width = WIDTHS[size]
                tiles.append((f'{state}  {size}', image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)))
    rows, row, used = [], [], 0
    for tile in tiles:
        if row and used + GAP + tile[1].width > LIMIT:
            rows.append(row)
            row, used = [], 0
        row.append(tile)
        used += tile[1].width + GAP
    if not row:
        return f'{name} 0'
    rows.append(row)
    font = ImageFont.truetype(FONT, 20)
    for page, r in enumerate(rows, 1):
        canvas = Image.new('RGB', (sum(t[1].width + GAP for t in r) + GAP, max(t[1].height for t in r) + LABEL + 2 * GAP), '#8b8f94')
        draw, x = ImageDraw.Draw(canvas), GAP
        for label, image in r:
            draw.text((x, GAP - 8), label, fill='#111111', font=font)
            canvas.paste(image, (x, GAP + LABEL))
            x += image.width + GAP
        canvas.save(out / f'{name}-{page}.jpg', quality=86, subsampling=0)  # all boards must fit one model request
    return f'{name} {len(rows)}'


def main():
    shots, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    boards = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import {{BOARDS}} from '{HERE}/states.mjs'; console.log(JSON.stringify(BOARDS))"]))
    with ProcessPoolExecutor(6) as pool:
        for line in pool.map(board, boards, boards.values(), [shots] * len(boards), [out] * len(boards)):
            print(line)


if __name__ == '__main__':
    main()
