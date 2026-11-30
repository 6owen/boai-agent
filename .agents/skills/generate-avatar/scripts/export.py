# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=11", "numpy>=2", "opencv-python-headless>=4.10"]
# ///
# [INPUT]: 上游固定版本、预设或通过官方 Skill 生成的几何定义。
# [OUTPUT]: 同一取景导出聊天、双倍密度选择器预览或高清归档使用的透明 PNG 与六态 WebP。
# [POS]: 仓库头像生成 Skill 的离线入口。
# [PROTOCOL]: 修改时同步 Header 与所属目录 .folder.md。
import argparse
import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from PIL import Image

from presets import AVATARS, ROOT, SKILL, prepare_preset, preset_files

REVISION = 'e10afe49d46da8ffcc6545f5d6e8ba1de4ea8c5d'
DURATIONS = {'idle': 3.6, 'thinking': 4.2, 'working': 5.4, 'waiting': 3.6, 'blocked': 3.6, 'done': 5.4}


def clean_frame(path):
    with Image.open(path) as image:
        frame = np.array(image.convert('RGBA'))
    # Keep fine translucent fibers connected to the silhouette; discard faint GPU tile edges.
    core = np.uint8(frame[:, :, 3] > 76)
    radius = max(1, round(frame.shape[0] / 2 * 6 / 816))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1,) * 2)
    frame[cv2.dilate(core, kernel) == 0] = 0
    return Image.fromarray(frame)


def subject_bounds(image):
    return image.getchannel('A').point(lambda alpha: 255 if alpha >= 32 else 0).getbbox()


def portrait_camera(poster, source):
    # Match the longest visible edge and the placement of the same preset in the personal picker.
    fill, target_x, target_y = .88, .5, .5
    if source:
        with Image.open(source) as original:
            left, top, right, bottom = subject_bounds(original.convert('RGBA'))
            fill = max((right - left) / original.width, (bottom - top) / original.height)
            target_x, target_y = (left + right) / (2 * original.width), (top + bottom) / (2 * original.height)
    left, top, right, bottom = subject_bounds(poster)
    side = max(right - left, bottom - top) / fill
    cx = (left + right) / 2 + (.5 - target_x) * side
    cy = (top + bottom) / 2 + (.5 - target_y) * side
    return cx / poster.width, cy / poster.height, side / poster.width


def frame_portrait(image, camera, size):
    cx, cy, side = (value * image.width for value in camera)
    bounds = image.getchannel('A').getbbox()
    if bounds:
        left, top, right, bottom = bounds
        # Keep the resting camera until an effect would cross its edge. Small poses never zoom in.
        side = max(side, 2 * max(cx - left, right - cx, cy - top, bottom - cy) / .98)
    half = side / 2
    box = tuple(round(n) for n in (cx - half, cy - half, cx + half, cy + half))
    return image.crop(box).resize((size, size), Image.Resampling.LANCZOS)


def verify_loop(path, duration, size):
    with Image.open(path) as image:
        if image.size != (size, size) or image.n_frames < 2 or image.info.get('loop') != 0:
            raise ValueError(f'Expected a looping animated WebP: {path}')
        elapsed = 0
        for index in range(image.n_frames):
            image.seek(index)
            image.load()
            elapsed += image.info['duration']
            alpha = image.convert('RGBA').getchannel('A')
            low, high = alpha.getextrema()
            if low != 0 or high == 0:
                raise ValueError(f'Missing visible artwork or transparency: {path} frame {index} (alpha {low}..{high})')
        if elapsed != round(duration * 1000):
            raise ValueError(f'Unexpected loop duration: {path} ({elapsed} ms)')


def export_avatar(args, work, key, source):
    if source:
        definition, color, coat, finish = prepare_preset(key, source, work)
    else:
        definition = json.loads(args.definition.read_text())
        key, color, coat, finish = definition['id'], args.color, None, None
    candidate = work / 'definition.json'
    candidate.write_text(json.dumps(definition))
    validated = subprocess.check_output([
        'node', args.upstream / 'packages/core/scripts/avatar-validate.ts', candidate, '--strict',
    ], text=True)
    if args.validate_only:
        return
    size, poster, render_size, fps, quality = 128, 256, 256, 15, 88
    if args.preview:
        size, poster, render_size, quality = 384, 512, 512, 81
    elif args.hd:
        size, poster, render_size, fps, quality = 816, 1024, 816, 24, 95
    frames = [dict(file='poster.png', state='idle', time=0, duration=DURATIONS['idle'], size=poster, still=True)]
    for state, duration in DURATIONS.items():
        count = round(fps * duration)
        for i in range(count):
            frames.append(dict(file=f'{state}-{i}.png', state=state, time=i * duration / count,
                               duration=duration, size=render_size, still=False))
    job = dict(definition=json.loads(validated), color=color, print=str(coat) if coat else None,
               finish=str(finish) if finish else None, frames=frames)
    (work / 'job.json').write_text(json.dumps(job))
    subprocess.run(['node', SKILL / 'scripts/capture.mjs', args.upstream, work], check=True)

    products = work / 'products'
    products.mkdir()
    portrait = clean_frame(work / 'poster.png')
    camera = portrait_camera(portrait, source)
    frame_portrait(portrait, camera, poster).save(products / f'{key}-poster.png')
    for state, duration in DURATIONS.items():
        count = round(fps * duration)
        times = [round(i * duration * 1000 / count) for i in range(count + 1)]
        images = [frame_portrait(clean_frame(work / f'{state}-{i}.png'), camera, size) for i in range(count)]
        result = products / f'{key}-{state}.webp'
        images[0].save(result, save_all=True, append_images=images[1:], loop=0,
                       duration=np.diff(times).tolist(), quality=quality, method=4)
        verify_loop(result, duration, size)
    for path in products.iterdir():
        path.replace(args.out / path.name)


def main():
    parser = argparse.ArgumentParser(description='Export Fluffy portraits and six state loops.')
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument('--preset', action='append', choices=preset_files())
    target.add_argument('--all', action='store_true')
    target.add_argument('--definition', type=Path)
    parser.add_argument('--upstream', type=Path, default=Path(os.environ.get('AVATAR_REPO', ROOT / '.local/open-bot-avatar')))
    parser.add_argument('--out', type=Path)
    parser.add_argument('--color', default='#6C9FC2', help='Base color for a new definition')
    profile = parser.add_mutually_exclusive_group()
    profile.add_argument('--preview', action='store_true', help='Employee picker: 512 px poster and 384 px / 15 fps loops')
    profile.add_argument('--hd', action='store_true', help='Original 1024 px poster and 816 px / 24 fps loops')
    parser.add_argument('--validate-only', action='store_true')
    args = parser.parse_args()
    args.upstream = args.upstream.resolve()
    revision = subprocess.check_output(['git', '-C', args.upstream, 'rev-parse', 'HEAD'], text=True).strip()
    if revision != REVISION:
        parser.error(f'This Fluffy adapter targets open-bot-avatar {REVISION}; found {revision}')
    if args.definition and not args.out and not args.validate_only:
        parser.error('Choose --out for a new avatar.')
    if args.out is None:
        args.out = ROOT / '.local/avatar-hd' if args.hd else AVATARS / ('preview' if args.preview else 'motion')
    presets = preset_files()
    jobs = [(None, None)] if args.definition else [(key, presets[key]) for key in (presets if args.all else args.preset)]
    if not args.validate_only:
        args.out.mkdir(parents=True, exist_ok=True)
    for key, source in jobs:
        print(f'Processing {key or args.definition}', flush=True)
        # Same filesystem as the output makes individual file replacement atomic.
        with TemporaryDirectory(dir=None if args.validate_only else args.out, prefix='.avatar-') as temp:
            export_avatar(args, Path(temp), key, source)


if __name__ == '__main__':
    main()
