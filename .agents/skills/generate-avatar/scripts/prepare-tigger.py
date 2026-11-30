# [INPUT]: BOAI 原始 avatar-cat 图标和历史小老虎的材质映射。
# [OUTPUT]: 可重建的虎纹、白口鼻、圆墨镜和鼻部光滑掩码，以及与贴图配准的轮廓。
# [POS]: 离线头像生成 Skill 的小老虎原稿处理脚本。
# [PROTOCOL]: 修改时同步 Header 与所属目录 .folder.md。
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from presets import ROOT, contour_path


def prepare(output):
    image = np.array(Image.open(ROOT / 'resources/app-icons/avatar-cat.png').convert('RGBA'))
    rgb = image[:, :, :3]
    raw = np.uint8((rgb.min(2) < 240) & (image[:, :, 3] == 255))

    def outline(mask):
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        return max(contours, key=cv2.contourArea)

    mask = np.zeros_like(raw)
    cv2.drawContours(mask, [outline(raw)], 0, 1, -1)
    smoothed = cv2.GaussianBlur(mask.astype('float32'), (0, 0), 1.8)
    contour = outline(np.uint8(smoothed > .50))
    contour = np.roll(contour, -np.argmin(contour[:, 0, 1]), axis=0)
    if cv2.contourArea(contour, oriented=True) < 0:
        contour = np.concatenate((contour[:1], contour[:0:-1]))
    definition = dict(version=1, id='tigger', name='Tigger', body={'path': contour_path(contour, 56)},
                      eyes=dict(x=50, y=44.5, spacing=22.5, scale=1))

    red, _, blue = rgb.transpose(2, 0, 1).astype('float32')
    brown = np.clip((177 - red) / 60, 0, 1)
    cream = np.clip((blue / np.maximum(1, red) - .30) / .26, 0, 1) * np.clip((red - 105) / 68, 0, 1)
    coverage = np.maximum(brown, cream) * mask
    inner = cv2.erode(mask, np.ones((7, 7), np.uint8))
    _, labels = cv2.distanceTransformWithLabels(1 - inner, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    palette = np.zeros((labels.max() + 1, 4), np.uint8)
    palette[labels[inner > 0]] = np.dstack((rgb, np.uint8(255 * coverage)))[inner > 0]

    x, y = np.meshgrid(np.arange(512), np.arange(512))
    lenses = ((x - 206)**2 + (y - 231)**2 < 31**2) | ((x - 307)**2 + (y - 231)**2 < 31**2)
    bridge = (x >= 164) & (x <= 348) & (y >= 217) & (y <= 235)
    nose = (x >= 239) & (x <= 274) & (y >= 236) & (y <= 264)
    finish = np.clip((176 - red.astype(float)) / 47, 0, 1) * (lenses | bridge | nose)

    output.mkdir(parents=True, exist_ok=True)
    (output / 'tigger.json').write_text(json.dumps(definition, indent=2) + '\n')
    Image.fromarray(palette[labels]).save(output / 'print.png')
    Image.fromarray(np.uint8(255 * finish)).save(output / 'finish.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Rebuild the three Tigger master assets.')
    parser.add_argument('output', type=Path)
    prepare(parser.parse_args().output)
