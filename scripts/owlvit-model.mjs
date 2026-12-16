// Prepares OWL-ViT for the Lab's "Finding what you type" lesson.
//
// Input: model_q4f16.onnx from Xenova/owlvit-base-patch32 at revision
// b75f4e52949639c3bb0b96546ea4149482f6e7ef (an ONNX conversion of Google's
// google/owlvit-base-patch32, Apache License 2.0):
// https://huggingface.co/Xenova/owlvit-base-patch32/resolve/b75f4e52949639c3bb0b96546ea4149482f6e7ef/onnx/model_q4f16.onnx
//
// What it changes: the end of the class head takes a detour through 64-bit
// floats (PyTorch's export promoted `torch.where(mask == 0, -1e6, logits)` to
// float64), and ONNX Runtime Web has no float64 Cast, so the model would not
// load. This keeps that step in 32-bit floats: one Cast, one constant and two
// type annotations. The numbers that come out are the same.
//
// Then it splits the file into parts under Cloudflare's 25 MiB limit, which
// src/finder.ts joins in the browser.
//
// Usage, from the project folder: node scripts/owlvit-model.mjs <path to model_q4f16.onnx>
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE_SHA256 = '259c628beee565a1e5f495145b5e1f6839bdf9e209d989d866dd0328f05bb6a0';
const OUT = 'public/models/owlvit-base-patch32/onnx';
const PARTS = 5;

const FLOAT = 1, DOUBLE = 11; // ONNX TensorProto data types
const CAST = '/class_head/Cast';
const CONSTANT = '/class_head/Constant_11_output_0';
const ANNOTATED = new Set(['/class_head/Cast_output_0', '/class_head/Where_output_0']);

const sha256 = data => createHash('sha256').update(data).digest('hex');
const src = readFileSync(process.argv[2] ?? '');
if (sha256(src) !== SOURCE_SHA256) throw new Error('This is not the expected model_q4f16.onnx (its SHA-256 differs).');

// Just enough protobuf to walk the file and rewrite a few fields
function* fields(start, end) {
  let p = start;
  const varint = () => {
    let x = 0n, s = 0n;
    for (;;) { const c = src[p++]; x |= BigInt(c & 0x7f) << s; if (c < 0x80) return x; s += 7n; }
  };
  while (p < end) {
    const at = p, key = Number(varint()), no = key >> 3, type = key & 7;
    if (type === 0) { const v = varint(); yield { no, type, at, end: p, v }; }
    else if (type === 1 || type === 5) { p += type === 1 ? 8 : 4; yield { no, type, at, end: p }; }
    else if (type === 2) { const n = Number(varint()); yield { no, type, at, s: p, e: p + n, end: (p += n) }; }
    else throw new Error(`unexpected wire type ${type}`);
  }
}
function varint(n) {
  const out = [];
  let x = BigInt(n);
  for (; x >= 0x80n; x >>= 7n) out.push(Number(x & 0x7fn) | 0x80);
  out.push(Number(x));
  return Buffer.from(out);
}
const intField = (no, v) => Buffer.concat([varint(no << 3), varint(v)]);
const bytesField = (no, payload) => Buffer.concat([varint((no << 3) | 2), varint(payload.length), payload]);
const text = f => src.toString('utf8', f.s, f.e);
const nameOf = (f, no) => { for (const g of fields(f.s, f.e)) if (g.no === no) return text(g); return ''; };

/** Copies a message, letting `edit` replace any of its fields */
function rewrite(f, edit) {
  const out = [];
  for (const g of fields(f.s, f.e)) out.push(edit(g) ?? src.subarray(g.at, g.end));
  return Buffer.concat(out);
}

const done = { cast: 0, constant: 0, annotations: 0 };
const toFloat = g => (g.no === 1 && g.type === 0 && g.v === BigInt(DOUBLE) ? intField(1, FLOAT) : null);

const model = rewrite({ s: 0, e: src.length }, m => m.no !== 7 ? null : bytesField(7, rewrite(m, g => {
  // NodeProto: its attribute `to` (field 5 > field 3) becomes float
  if (g.no === 1 && nameOf(g, 3) === CAST) {
    return bytesField(1, rewrite(g, a => a.no !== 5 || nameOf(a, 1) !== 'to' ? null : bytesField(5, rewrite(a, v => {
      if (v.no !== 3 || v.v !== BigInt(DOUBLE)) return null;
      done.cast++;
      return intField(3, FLOAT);
    }))));
  }
  // TensorProto: data_type (2) and raw_data (9) become a 32-bit float
  if (g.no === 5 && nameOf(g, 8) === CONSTANT) {
    return bytesField(5, rewrite(g, t => {
      if (t.no === 2 && t.v === BigInt(DOUBLE)) return intField(2, FLOAT);
      if (t.no !== 9 || t.e - t.s !== 8) return null;
      const value = Buffer.alloc(4);
      value.writeFloatLE(src.readDoubleLE(t.s));
      done.constant++;
      return bytesField(9, value);
    }));
  }
  // ValueInfoProto: type (2) > tensor_type (1) > elem_type (1)
  if (g.no === 13 && ANNOTATED.has(nameOf(g, 1))) {
    return bytesField(13, rewrite(g, t => t.no !== 2 ? null : bytesField(2, rewrite(t, tt => tt.no !== 1 ? null : bytesField(1, rewrite(tt, e => {
      const r = toFloat(e);
      if (r) done.annotations++;
      return r;
    }))))));
  }
  return null;
})));

if (done.cast !== 1 || done.constant !== 1 || done.annotations !== 2) throw new Error(`unexpected edits: ${JSON.stringify(done)}`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const size = Math.ceil(model.length / PARTS);
if (size > 25 * 1024 * 1024) throw new Error('parts would be over 25 MiB');
const parts = Array.from({ length: PARTS }, (_, i) => {
  const name = `model_q4f16.onnx.part-${i + 1}`;
  writeFileSync(join(OUT, name), model.subarray(i * size, (i + 1) * size));
  return name;
});
writeFileSync(join(OUT, 'model_q4f16.onnx.parts.json'), `${JSON.stringify({
  file: 'model_q4f16.onnx',
  size: model.length,
  sha256: sha256(model),
  changed: 'The class head works in 32-bit floats instead of 64-bit; see scripts/owlvit-model.mjs',
  source: { sha256: SOURCE_SHA256, size: src.length },
  parts,
}, null, 2)}\n`);
console.log(`Changed ${JSON.stringify(done)}. ${model.length.toLocaleString()} bytes in ${PARTS} parts of up to ${size.toLocaleString()}; sha256 ${sha256(model)}`);
