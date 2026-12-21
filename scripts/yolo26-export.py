# Exports the YOLO26 nano models the Lab uses, as ONNX files for ONNX Runtime
# Web: the four it offers as a second model in Naming the whole picture, Finding
# objects, Cutting out a person and Tracking a body, and the depth model that
# Guessing distance from one camera runs on its own.
#
# Input: Ultralytics' own weights, from the v8.4.0 release of ultralytics/assets
# (AGPL-3.0, like the ultralytics package itself). Ultralytics downloads them:
# https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n-cls.pt
# and the same address for yolo26n.pt, yolo26n-seg.pt, yolo26n-pose.pt and
# yolo26n-depth.pt.
#
# What it does: Ultralytics' own ONNX export, in 32-bit floats, with a fixed
# input size (224 for the classifier, 512 for depth, 640 for the rest)
# and, for boxes, masks and points, YOLO26's NMS-free head (nms=False). The
# depth model was trained at 768, but 512 needs less than half the work, and on
# NYU Depth V2's 654 test photos it was as accurate: 58% of pixels within a
# quarter of the true distance, against 57% at 768. Below 512 the meters drift
# far: at 384 only 35% were, with distances typically 1.34 times too far.
# Then it prints each file's size, SHA-256, inputs, outputs and the
# metadata Ultralytics stores inside (task, image size, class names), which
# src/yolo.ts was written from instead of assuming. Ultralytics also stamps the
# export's date into that metadata, so each run's SHA-256 differs; the graph and
# the weights come out the same every time. Files over Cloudflare's 25 MiB limit
# would need splitting, like scripts/owlvit-model.mjs does; all five are under
# it, so the script stops rather than splitting.
#
# Usage, with ultralytics, onnx, onnxslim and onnxruntime installed, from the
# project folder:
#   python scripts/yolo26-export.py <folder for the downloaded .pt files> [output folder]
# The output folder defaults to public/models/yolo26.
import hashlib
import shutil
import sys
from pathlib import Path

import onnx
import onnxruntime as ort
from ultralytics import YOLO

MODELS = {'yolo26n-cls': 224, 'yolo26n': 640, 'yolo26n-seg': 640, 'yolo26n-pose': 640, 'yolo26n-depth': 512}
NMS_FREE = ('yolo26n', 'yolo26n-seg', 'yolo26n-pose')
LIMIT = 25 * 1024 * 1024


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main(work: Path, out: Path) -> None:
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    for name, size in MODELS.items():
        pt = work / f'{name}.pt'
        # nms=False keeps YOLO26's NMS-free head, which gives one box per object. Left out,
        # Ultralytics 8.4 exports the other head, whose overlapping boxes need non-max suppression.
        options = {'nms': False} if name in NMS_FREE else {}
        exported = Path(YOLO(str(pt)).export(format='onnx', imgsz=size, dynamic=False, simplify=True, **options))
        target = out / exported.name
        shutil.copyfile(exported, target)
        n = target.stat().st_size
        if n >= LIMIT:
            sys.exit(f'{target} is {n:,} bytes, over 25 MiB: split it like scripts/owlvit-model.mjs')
        graph = onnx.load(str(target), load_external_data=False)
        session = ort.InferenceSession(str(target), providers=['CPUExecutionProvider'])
        meta = session.get_modelmeta().custom_metadata_map
        print(f'\n{target.name}')
        print(f'  from {pt.name}, SHA-256 {sha256(pt)}')
        print(f'  {n:,} bytes, SHA-256 {sha256(target)}')
        print(f'  opset {max(o.version for o in graph.opset_import if o.domain in ("", "ai.onnx"))}')
        for kind, items in (('input', session.get_inputs()), ('output', session.get_outputs())):
            for t in items:
                print(f'  {kind} {t.name}: {t.type} {t.shape}')
        for key in ('task', 'imgsz', 'stride', 'end2end', 'kpt_shape', 'version', 'license'):
            if key in meta:
                print(f'  {key}: {meta[key]}')
        names = meta.get('names', '')
        print(f'  names: {names[:120]}{"…" if len(names) > 120 else ""}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('Usage: python scripts/yolo26-export.py <folder for the .pt files> [output folder]')
    main(Path(sys.argv[1]), Path(sys.argv[2] if len(sys.argv) > 2 else 'public/models/yolo26'))
