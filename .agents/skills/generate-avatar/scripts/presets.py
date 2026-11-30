# [INPUT]: 原有透明头像、应用图标清单及小老虎的原始轮廓和材质。
# [OUTPUT]: 与 Fluffy 正面贴图对齐的几何定义、底色和材质路径。
# [POS]: 仓库头像生成 Skill 的预设输入。
# [PROTOCOL]: 修改时同步 Header 与所属目录 .folder.md。
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

SKILL = Path(__file__).resolve().parents[1]
ROOT = SKILL.parents[2]
AVATARS = ROOT / 'apps/electron/src/renderer/assets/avatars'
ASSETS = SKILL / 'assets'
# Midpoints of the eyes on the existing square artwork (percent of the original).
EYES = {
    'owl': (49, 42), 'fox': (47, 43), 'rabbit': (43, 57), 'bear': (48, 46),
    'panda': (53, 28), 'koala': (50, 37), 'frog': (49, 39), 'penguin': (47, 46),
    'hamster': (41, 48), 'dog': (52, 39), 'robot': (48, 43), 'mint-cap': (52, 45),
    'coral-headphones': (52, 40), 'purple-star': (49, 50), 'yellow-square': (51, 41),
    'blue-moon': (32, 41), 'red-mushroom': (51, 42), 'mint-ring': (51, 29),
    'pink-beret': (51, 41), 'purple-scarf': (52, 32),
}


def preset_files():
    manifest = json.loads((ROOT / 'packages/shared/src/appearance/app-icon-manifest.json').read_text())
    return {entry['avatarId']: AVATARS / entry['file'] for entry in manifest['icons'] if 'avatarId' in entry}


def contour_path(contour, count):
    points = contour[:, 0, :]
    points = np.vstack((points, points[0]))
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    samples = np.linspace(0, distances[-1], count, endpoint=False)
    vertices = np.stack([np.interp(samples, distances, axis) for axis in points.T], axis=1)
    vertices = (vertices - 256) * .222 + 50
    tangent = (np.roll(vertices, -1, axis=0) - np.roll(vertices, 1, axis=0)) / 6

    def xy(point):
        return ' '.join(f'{n:.2f}'.rstrip('0').rstrip('.') for n in point)

    segments = ['M' + xy(vertices[0])]
    for i, point in enumerate(vertices):
        j = (i + 1) % count
        segments.append('C' + ' '.join((xy(point + tangent[i]), xy(vertices[j] - tangent[j]), xy(vertices[j]))))
    return ''.join(segments) + 'Z'


def prepare_preset(preset, original, work):
    if preset == 'cat':
        return json.loads((ASSETS / 'tigger.json').read_text()), '#EF871B', ASSETS / 'print.png', ASSETS / 'finish.png'

    image = Image.open(original).convert('RGBA')
    bounds = image.getchannel('A').getbbox()
    crop = image.crop(bounds)
    scale = 356 / max(crop.size)
    resized = crop.resize(tuple(round(v * scale) for v in crop.size), Image.Resampling.LANCZOS)
    offset = ((512 - resized.width) // 2, (512 - resized.height) // 2)
    tile = Image.new('RGBA', (512, 512))
    tile.paste(resized, offset)
    rgba = np.asarray(tile)
    alpha = rgba[:, :, 3]
    mask = np.uint8(cv2.GaussianBlur(alpha, (0, 0), 2) > 100)
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    outer = max(range(len(contours)), key=lambda i: cv2.contourArea(contours[i]))
    path = contour_path(contours[outer], 44 if preset == 'bear' else 56)
    for i, contour in enumerate(contours):
        if hierarchy[0, i, 3] == outer and cv2.contourArea(contour) >= 900:
            path += contour_path(contour, 16)

    # Continue opaque colors past the silhouette so rotating and fur sampling never pick up a black fringe.
    solid = alpha > 180
    _, labels = cv2.distanceTransformWithLabels(np.uint8(~solid), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    palette = np.zeros((labels.max() + 1, 3), dtype=np.uint8)
    palette[labels[solid]] = rgba[solid, :3]
    coat = work / 'print.png'
    Image.fromarray(palette[labels]).save(coat)
    color = '#' + ''.join(f'{int(v):02x}' for v in np.median(rgba[solid, :3], axis=0))

    eye = (np.array(EYES[preset]) / 100 * image.size - bounds[:2]) * scale + offset
    x, y = np.round((eye - 256) * .222 + 50, 2).tolist()
    definition = dict(version=1, id=preset, name=original.stem,
                      body={'path': path}, eyes=dict(x=x, y=y, spacing=13, scale=1))
    return definition, color, coat, None
