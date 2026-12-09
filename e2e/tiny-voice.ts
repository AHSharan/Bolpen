// A tiny Piper-shaped voice for the browser tests: a real ONNX model (a few hundred bytes, made
// here, never downloaded) with Piper's inputs (sound ids, their count, the three scales) and one
// float output. It turns each sound id into 200 quiet samples, so ONNX Runtime really runs and
// the page really plays sound, without a 63 MB model.

const varint = (n: number): number[] => {
  const out: number[] = [];
  let v = BigInt(n);
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v) b |= 0x80;
    out.push(b);
  } while (v);
  return out;
};
const key = (field: number, wire: number) => varint((field << 3) | wire);
const bytes = (field: number, b: number[]) => [...key(field, 2), ...varint(b.length), ...b];
const text = (field: number, s: string) => bytes(field, [...Buffer.from(s, 'utf8')]);
const int = (field: number, n: number) => [...key(field, 0), ...varint(n)];

const FLOAT = 1;
const INT64 = 7;

/** ValueInfoProto: a named tensor of this type and shape (a string is a dimension of any size). */
const value = (field: number, name: string, type: number, dims: (number | string)[]) =>
  bytes(field, [
    ...text(1, name),
    ...bytes(
      2,
      bytes(1, [
        ...int(1, type),
        ...bytes(
          2,
          dims.flatMap((d) => bytes(1, typeof d === 'number' ? int(1, d) : text(2, d))),
        ),
      ]),
    ),
  ]);

const node = (op: string, inputs: string[], outputs: string[], attrs: number[][] = []) =>
  bytes(1, [...inputs.flatMap((i) => text(1, i)), ...outputs.flatMap((o) => text(2, o)), ...text(3, `${op}_${outputs[0]}`), ...text(4, op), ...attrs.flat()]);

/** TensorProto with raw little-endian data. */
const tensor = (name: string, type: number, dims: number[], raw: Buffer) =>
  bytes(5, [...dims.flatMap((d) => int(1, d)), ...int(2, type), ...text(8, name), ...bytes(9, [...raw])]);

export function tinyVoiceModel(): Buffer {
  const scale = Buffer.alloc(4);
  scale.writeFloatLE(0.001);
  const repeats = Buffer.alloc(16);
  repeats.writeBigInt64LE(1n, 0);
  repeats.writeBigInt64LE(200n, 8);
  const graph = [
    ...node('Cast', ['input'], ['ids'], [bytes(5, [...text(1, 'to'), ...int(3, FLOAT), ...int(20, 2)])]),
    ...node('Tile', ['ids', 'repeats'], ['long']),
    ...node('Mul', ['long', 'scale'], ['output']),
    ...text(2, 'tiny-voice'),
    ...tensor('scale', FLOAT, [], scale),
    ...tensor('repeats', INT64, [2], repeats),
    ...value(11, 'input', INT64, [1, 'n']),
    ...value(11, 'input_lengths', INT64, [1]),
    ...value(11, 'scales', FLOAT, [3]),
    ...value(12, 'output', FLOAT, [1, 'samples']),
  ];
  return Buffer.from([...int(1, 8), ...text(2, 'bolpen-tests'), ...bytes(7, graph), ...bytes(8, [...text(1, ''), ...int(2, 13)])]);
}

/** The voice's .onnx.json: Piper's settings, as much as Bolpen reads. */
export function tinyVoiceConfig(lang: string) {
  return {
    audio: { sample_rate: 22050 },
    espeak: { voice: lang === 'en' ? 'en-gb-x-rp' : lang },
    inference: { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 },
    phoneme_id_map: { _: [0], '^': [1], $: [2], ' ': [3] },
    num_speakers: 1,
  };
}
