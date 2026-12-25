#!/usr/bin/env python3
"""Replace personal names and blur faces in an exported source tree or a data dir.

  deidentify.py source SRC_DIR     (data/*.yaml, CSV/JSON snapshots, photos in static/images)
  deidentify.py data DATA_DIR      (frozen API fixtures and cached remote images)

Runs only on throw-away copies under the review workspace, never on the repo.
Names come from data/concert1151.yaml of the repo and are recombined character by
character with a fixed seed, so before and after show the same fictional people
in the same typeface and line lengths. Needs opencv, pillow and pyyaml.
"""
import random
import re
import sys
from pathlib import Path

import os
os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")
import cv2
import numpy as np
import yaml
from PIL import Image

REPO = Path(__file__).resolve().parents[3]
MODEL = Path('/tmp/bmhc-review/yunet.onnx')
EXTRA = {'毛哥EM': '攝影社員 A', '陳Q老師': '指導老師 A', '小E老師': '小 A 老師', '雙木林': '校友 A'}
# A person named in the public chronology; read from the data so the name is not repeated here.
CHRONOLOGY = re.compile(r'社課由(\w{3})指導')
SUFFIX = re.compile(r'(老師|教授)$')
PHOTO_DIRS = ('images/home', 'images/1151/collage', 'images/portal-history', 'images/portal-welcome')


def collect(node, found):
    if isinstance(node, dict):
        for key, value in node.items():
            if key in ('names', 'performers') and isinstance(value, list):
                found.update(str(v) for v in value)
            elif key == 'people':
                found.update(str(p['name']) for p in value)
            elif key == 'label' and isinstance(value, str):
                found.add(value)
            else:
                collect(value, found)
    elif isinstance(node, list):
        for item in node:
            collect(item, found)


def mapping():
    found = set()
    collect(yaml.safe_load((REPO / 'data/concert1151.yaml').read_text()), found)
    names = sorted({SUFFIX.sub('', n) for n in found if re.fullmatch(r'[\u4e00-\u9fff]{3}(老師|教授)?', n)} - {'匿名學', '雙木林'})
    rng = random.Random(1151)
    pools = [[n[i] for n in names] for i in range(3)]
    while True:
        for pool in pools:
            rng.shuffle(pool)
        fakes = [''.join(chars) for chars in zip(*pools)]
        if len(set(fakes)) == len(names) and not set(fakes) & set(names):
            break
    coaches = CHRONOLOGY.findall((REPO / 'static/data/chronology_events.csv').read_text(encoding='utf-8'))
    return {**EXTRA, **dict(zip(names, fakes)), **{name: '指導老師 B' for name in coaches}}


def rename(path, names):
    text = path.read_text(encoding='utf-8')
    pattern = re.compile('|'.join(sorted(map(re.escape, names), key=len, reverse=True)))
    changed = pattern.sub(lambda m: names[m.group(0)], text)
    if changed != text:
        path.write_text(changed, encoding='utf-8')


def blur_faces(path):
    source = Image.open(path)
    alpha = source.getchannel('A') if source.mode == 'RGBA' else None
    if alpha is not None:  # detect on grey, keep the cut-out edge
        backdrop = Image.new('RGBA', source.size, '#808080')
        source = Image.alpha_composite(backdrop, source)
    image = cv2.cvtColor(np.array(source.convert('RGB')), cv2.COLOR_RGB2BGR)
    height, width = image.shape[:2]
    boxes = []
    for scale in (1.0, 2.0) if max(width, height) < 1300 else (0.5, 1.0):
        view = cv2.resize(image, None, fx=scale, fy=scale)
        detector = cv2.FaceDetectorYN.create(str(MODEL), '', (view.shape[1], view.shape[0]), 0.45, 0.3, 5000)
        _, faces = detector.detect(view)
        for face in faces if faces is not None else []:
            boxes.append([v / scale for v in face[:4]])
    for x, y, w, h in boxes:
        x0, y0 = max(0, int(x - w * .15)), max(0, int(y - h * .15))
        x1, y1 = min(width, int(x + w * 1.15)), min(height, int(y + h * 1.15))
        if x1 - x0 < 3 or y1 - y0 < 3:
            continue
        patch = image[y0:y1, x0:x1]
        blurred = cv2.GaussianBlur(patch, (0, 0), max(2.0, (x1 - x0) / 5))
        mask = np.zeros(patch.shape[:2], np.float32)
        cv2.ellipse(mask, (patch.shape[1] // 2, patch.shape[0] // 2), (patch.shape[1] // 2, patch.shape[0] // 2), 0, 0, 360, 1, -1)
        mask = cv2.GaussianBlur(mask, (0, 0), max(1.0, (x1 - x0) / 18))[..., None]
        image[y0:y1, x0:x1] = (blurred * mask + patch * (1 - mask)).astype(np.uint8)
    if boxes:
        result = Image.fromarray(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
        if alpha is not None:
            result.putalpha(alpha)
        result.save(path, quality=88)
    return len(boxes)


def main():
    mode, root = sys.argv[1], Path(sys.argv[2])
    if root.resolve() == REPO:
        raise SystemExit('refusing to rewrite the repo itself')
    names = mapping()
    if mode == 'source':
        texts = [*root.glob('data/**/*.yaml'), *root.glob('data/**/*.json'), *root.glob('static/data/*.csv'), *root.glob('content/**/*.md')]
        photos = [p for d in PHOTO_DIRS for p in (root / 'static' / d).glob('*.*')]
    else:
        texts = [*root.glob('*.json'), *root.glob('*.har'), *root.glob('gviz/*')]
        photos = [p for d in ('assets', 'remote') for p in (root / d).rglob('*') if p.is_file()]
    for path in texts:
        rename(path, names)
    faces = {}
    for path in photos:
        try:
            faces[path.name] = blur_faces(path)
        except Exception as error:  # not an image
            print('skipped', path.name, error)
    print(f'{mode}: {len(names)} names mapped, {sum(faces.values())} faces blurred in {len(photos)} photos')


if __name__ == '__main__':
    main()
