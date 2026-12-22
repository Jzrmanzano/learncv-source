# Exports the YOLO26 nano models the Lab uses, as ONNX files for ONNX Runtime
# Web: the four it offers as a second model in Naming the whole picture, Finding
# objects, Cutting out a person and Tracking a body, and the depth model that
# Guessing distance from one camera runs on its own.
#
# Input: Ultralytics' own weights, from the v8.4.0 release of ultralytics/assets
# (AGPL-3.0, like the ultralytics package itself). Download them into one folder:
# https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n-cls.pt
# and the same address for yolo26n.pt, yolo26n-seg.pt, yolo26n-pose.pt and
# yolo26n-depth.pt. A .pt file is a Python pickle, and opening one runs any code
# stored in it, so before Ultralytics opens any of them the script checks every
# file's SHA-256 against the ones GitHub lists for the release (also in
# public/models/NOTICE.txt). It stops at a missing file instead of letting
# Ultralytics download one, and it keeps Ultralytics offline and from installing
# packages with pip while it works.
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
# The depth model also gets a 16-bit copy, yolo26n-depth-fp16.onnx, for graphics
# cards that do 16-bit math in WebGPU (shader-f16): half the download, and on an
# Intel Iris Xe 186 ms per picture instead of 265, with distances typically 0.6%
# from the 32-bit file's. onnxconverter-common converts it; its input and output
# stay 32-bit, so the page feeds and reads both files the same way.
#
# Usage, with exactly ultralytics 8.4.244 (pip install ultralytics==8.4.244), and
# onnx, onnxslim, onnxruntime and onnxconverter-common installed, from the project folder:
#   python scripts/yolo26-export.py <folder with the downloaded .pt files> [output folder]
# The output folder defaults to public/models/yolo26.
import hashlib
import os
import shutil
import sys
from pathlib import Path

# Ultralytics reads these once, when it is imported. Offline, it downloads nothing;
# without auto-install, a missing package stops the export instead of being
# installed by pip at whatever version is newest that day.
os.environ['YOLO_OFFLINE'] = '1'
os.environ['YOLO_AUTOINSTALL'] = '0'

import onnx
import onnxruntime as ort
import ultralytics
from onnx import TensorProto, helper
from onnxconverter_common import float16
from ultralytics import YOLO

# The version that made the files NOTICE.txt describes. Ultralytics releases on
# PyPI have been hijacked before (8.3.41 and 8.3.42 shipped a crypto-miner in
# December 2024), so change this on purpose, after checking the new release.
ULTRALYTICS = '8.4.244'
RELEASE = 'https://github.com/ultralytics/assets/releases/download/v8.4.0'
MODELS = {'yolo26n-cls': 224, 'yolo26n': 640, 'yolo26n-seg': 640, 'yolo26n-pose': 640, 'yolo26n-depth': 512}
# The SHA-256 GitHub lists for each file of the v8.4.0 release
SOURCE_SHA256 = {
    'yolo26n-cls': '0dd6f8dbc448870ac98a3cbb7156f923f7ce21fed3755d4019169ffffd279e81',
    'yolo26n': '9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef',
    'yolo26n-seg': '361fbfabab285c3237700b6bb91d7ecfa602cd945fffda8dbe1242829b71e73f',
    'yolo26n-pose': 'eb3bb8268828aeaf515cec23a4bfafd793944a86fe9af94ba7823609c14522a9',
    'yolo26n-depth': 'befed1b8561d8b2eaa66274b070cdfc9c44853bda6d6d62a04759f9383af74e9',
}
NMS_FREE = ('yolo26n', 'yolo26n-seg', 'yolo26n-pose')
# Models that also get a 16-bit copy
HALF = ('yolo26n-depth',)
LIMIT = 25 * 1024 * 1024


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def half_copy(src: Path) -> Path:
    """Writes a copy of the model whose weights and work are 16-bit, beside it, and returns its path."""
    model = onnx.load(str(src))
    half = float16.convert_float_to_float16(model, keep_io_types=False)
    g = half.graph
    # The converter's own keep_io_types fails on this graph, so the input and the
    # output are put back to 32-bit by hand, with a Cast at each end
    inp, out = g.input[0], g.output[0]
    names = {inp.name: f'{inp.name}_fp16', out.name: f'{out.name}_fp16'}
    shapes = [[d.dim_value for d in t.type.tensor_type.shape.dim] for t in (inp, out)]
    for n in g.node:
        n.input[:] = [names.get(i, i) for i in n.input]
        n.output[:] = [names.get(o, o) for o in n.output]
    g.input.remove(inp)
    g.output.remove(out)
    g.input.insert(0, helper.make_tensor_value_info(inp.name, TensorProto.FLOAT, shapes[0]))
    g.output.insert(0, helper.make_tensor_value_info(out.name, TensorProto.FLOAT, shapes[1]))
    g.node.insert(0, helper.make_node('Cast', [inp.name], [names[inp.name]], to=TensorProto.FLOAT16))
    g.node.append(helper.make_node('Cast', [names[out.name]], [out.name], to=TensorProto.FLOAT))
    # The converter keeps a few ops in 32-bit behind Casts (Resize, here) but leaves type
    # notes calling their outputs 16-bit, which ONNX Runtime refuses; infer them again
    del g.value_info[:]
    half = onnx.shape_inference.infer_shapes(half, strict_mode=True)
    onnx.checker.check_model(half, full_check=True)
    target = src.with_name(f'{src.stem}-fp16.onnx')
    onnx.save(half, str(target))
    return target


def report(target: Path, pt: Path) -> None:
    """Prints what src/yolo.ts needs to know about one exported file; stops if it is too big to serve."""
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


def check_inputs(work: Path) -> None:
    """Stops unless the pinned Ultralytics is installed and every .pt file is the released one, before any is opened."""
    if ultralytics.__version__ != ULTRALYTICS:
        sys.exit(f'This script needs ultralytics {ULTRALYTICS}, and {ultralytics.__version__} is installed: '
                 f'pip install ultralytics=={ULTRALYTICS}')
    for name in MODELS:
        pt = work / f'{name}.pt'
        if not pt.is_file():
            sys.exit(f'{pt} is missing. Download it from {RELEASE}/{name}.pt')
        if (digest := sha256(pt)) != SOURCE_SHA256[name]:
            sys.exit(f'{pt} is not the file Ultralytics released: its SHA-256 is {digest}, not '
                     f'{SOURCE_SHA256[name]}. Opening it could run code stored in it, so nothing was exported.')


def main(work: Path, out: Path) -> None:
    check_inputs(work)
    out.mkdir(parents=True, exist_ok=True)
    for name, size in MODELS.items():
        pt = work / f'{name}.pt'
        # nms=False keeps YOLO26's NMS-free head, which gives one box per object. Left out,
        # Ultralytics 8.4 exports the other head, whose overlapping boxes need non-max suppression.
        options = {'nms': False} if name in NMS_FREE else {}
        exported = Path(YOLO(str(pt)).export(format='onnx', imgsz=size, dynamic=False, simplify=True, **options))
        target = out / exported.name
        shutil.copyfile(exported, target)
        report(target, pt)
        if name in HALF:
            report(half_copy(target), pt)

if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('Usage: python scripts/yolo26-export.py <folder for the .pt files> [output folder]')
    main(Path(sys.argv[1]), Path(sys.argv[2] if len(sys.argv) > 2 else 'public/models/yolo26'))
