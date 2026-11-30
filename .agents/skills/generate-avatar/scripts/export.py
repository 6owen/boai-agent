# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=11", "numpy>=2", "opencv-python-headless>=4.10"]
# ///
# [INPUT]: 上游固定版本、预设或通过官方 Skill 生成的几何定义。
# [OUTPUT]: 透明 PNG 和六个可循环播放的 WebP，验证通过后写入输出目录。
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


def clean_frame(path, size):
    with Image.open(path) as image:
        frame = np.array(image.convert('RGBA'))
    # Keep fine translucent fibers connected to the silhouette; discard faint GPU tile edges.
    core = np.uint8(frame[:, :, 3] > 76)
    radius = max(1, round(frame.shape[0] * 6 / 816))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1,) * 2)
    frame[cv2.dilate(core, kernel) == 0] = 0
    return Image.fromarray(frame).resize((size, size), Image.Resampling.LANCZOS)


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
    size, poster, fps = (816, 1024, 24) if args.hd else (128, 256, 15)
    render_size = size if args.hd else size * 2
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
    clean_frame(work / 'poster.png', poster).save(products / f'{key}-poster.png')
    for state, duration in DURATIONS.items():
        count = round(fps * duration)
        times = [round(i * duration * 1000 / count) for i in range(count + 1)]
        images = [clean_frame(work / f'{state}-{i}.png', size) for i in range(count)]
        result = products / f'{key}-{state}.webp'
        images[0].save(result, save_all=True, append_images=images[1:], loop=0,
                       duration=np.diff(times).tolist(), quality=95 if args.hd else 88, method=4)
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
    parser.add_argument('--hd', action='store_true', help='Original 1024 px poster and 816 px / 24 fps loops')
    parser.add_argument('--validate-only', action='store_true')
    args = parser.parse_args()
    args.upstream = args.upstream.resolve()
    revision = subprocess.check_output(['git', '-C', args.upstream, 'rev-parse', 'HEAD'], text=True).strip()
    if revision != REVISION:
        parser.error(f'This Fluffy adapter targets open-bot-avatar {REVISION}; found {revision}')
    if args.definition and not args.out and not args.validate_only:
        parser.error('Choose --out for a new avatar.')
    args.out = args.out or (ROOT / '.local/avatar-hd' if args.hd else AVATARS / 'motion')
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
