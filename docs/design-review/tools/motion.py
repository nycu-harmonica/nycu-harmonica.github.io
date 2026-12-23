#!/usr/bin/env python3
"""Turn motion.mjs recordings into filmstrips and a playable video per flow.

  motion.py RECORDING_DIR OUT_DIR

One PNG per flow: for every marked action a pair of rows, normal motion above and
reduced motion below, sampled at the same milliseconds after the action.
"""
import bisect
import json
import sys
from pathlib import Path

import cv2
from PIL import Image, ImageDraw, ImageFont

TIMES = [0, 50, 100, 160, 240, 400, 900, 1600, 2600, 3500, 4800]
FONT = '/usr/share/fonts/noto-cjk/NotoSansCJK-Medium.ttc'


def frame(folder, meta, moment):
    index = max(0, bisect.bisect_right(meta['frames'], moment) - 1)
    return Image.open(folder / f'{index:04d}.jpg').convert('RGB')


def main():
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    font = ImageFont.truetype(FONT, 18)
    for name in sorted({p.parent.name.split('--')[0] for p in source.glob('*/frames.json')}):
        folders = {mode: source / f'{name}--{mode}' for mode in ('normal', 'reduced')}
        metas = {mode: json.loads((f / 'frames.json').read_text()) for mode, f in folders.items()}
        rows = []
        for step, mark in enumerate(metas['normal']['marks']):
            ends = [m['marks'][step + 1]['t'] if step + 1 < len(m['marks']) else max(m['end'], m['frames'][-1] + 400) for m in metas.values()]
            span = min(end - m['marks'][step]['t'] for end, m in zip(ends, metas.values()))
            times = [t for t in TIMES if t <= span]
            for mode, label in (('normal', '一般'), ('reduced', '減少動態')):
                start = metas[mode]['marks'][step]['t']
                rows.append((f"{mark['label']}｜{label}", [(t, frame(folders[mode], metas[mode], start + t)) for t in times]))
        if not rows:
            continue
        sample = rows[0][1][0][1]
        columns = max(len(shots) for _, shots in rows)
        width = min(190 if sample.width < sample.height else 420, (1970 - 8) // columns - 8)
        height = round(sample.height * width / sample.width)
        canvas = Image.new('RGB', (columns * (width + 8) + 8, len(rows) * (height + 58) + 8), '#8b8f94')
        draw = ImageDraw.Draw(canvas)
        for r, (label, shots) in enumerate(rows):
            y = 8 + r * (height + 58)
            draw.text((8, y - 4), label, fill='#111111', font=font)
            for c, (t, shot) in enumerate(shots):
                x = 8 + c * (width + 8)
                draw.text((x, y + 20), f'{t} ms', fill='#111111', font=font)
                canvas.paste(shot.resize((width, height), Image.LANCZOS), (x, y + 46))
        canvas.quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(out / f'{name}.png', optimize=True)
        for mode, folder in folders.items():
            stamps = metas[mode]['frames']
            # Resample the variable-rate screencast to 25 fps.
            first = cv2.imread(str(folder / '0000.jpg'))
            video = cv2.VideoWriter(str(out / f'{name}--{mode}.webm'), cv2.VideoWriter_fourcc(*'VP80'), 25, (first.shape[1], first.shape[0]))
            for tick in range(0, int(stamps[-1] - stamps[0]) + 400, 40):
                shot = cv2.imread(str(folder / f'{max(0, bisect.bisect_right(stamps, stamps[0] + tick) - 1):04d}.jpg'))
                video.write(shot if shot.shape == first.shape else cv2.resize(shot, (first.shape[1], first.shape[0])))
            video.release()
        print(name, canvas.size)


if __name__ == '__main__':
    main()
