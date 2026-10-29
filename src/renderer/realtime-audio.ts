// Adapted from QwenAudio/qwen-audio-agent web/src/realtime/audio.js (Apache-2.0).
export function createStreamingResampler() {
  let inputRate = 0;
  let outputRate = 0;
  let pending = new Float32Array(0);
  let position = 0;
  let totalInput = 0;
  let outputCount = 0;
  const reset = () => {
    inputRate = outputRate = position = totalInput = outputCount = 0;
    pending = new Float32Array(0);
  };
  const emit = (final: boolean) => {
    const ratio = inputRate / outputRate;
    const targetCount = Math.max(1, Math.round(totalInput / ratio));
    const values: number[] = [];
    while ((final ? position < pending.length : position + 1 < pending.length) && outputCount < targetCount) {
      const before = Math.floor(position);
      const fraction = position - before;
      const after = Math.min(pending.length - 1, before + 1);
      values.push(pending[before] * (1 - fraction) + pending[after] * fraction);
      position += ratio;
      outputCount += 1;
    }
    const consumed = Math.min(pending.length, Math.floor(position));
    if (consumed > 0) { pending = pending.slice(consumed); position -= consumed; }
    return Float32Array.from(values);
  };
  return {
    process(input: Float32Array, from: number, to: number): Float32Array {
      if (!input.length) return new Float32Array(0);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from <= 0 || to <= 0) throw new RangeError("Invalid sample rate");
      if (from !== inputRate || to !== outputRate) { reset(); inputRate = from; outputRate = to; }
      if (from === to) return input;
      const next = new Float32Array(pending.length + input.length);
      next.set(pending); next.set(input, pending.length);
      pending = next;
      totalInput += input.length;
      return emit(false);
    },
    flush(): Float32Array {
      if (!inputRate || !outputRate || inputRate === outputRate) { reset(); return new Float32Array(0); }
      const output = emit(true); reset(); return output;
    },
    reset,
  };
}

export function pcmBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, index) => view.setInt16(index * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

export function decodePcm(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  if (binary.length % 2) throw new Error("Invalid PCM16 frame");
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const output = new Float32Array(bytes.length / 2);
  for (let index = 0; index < output.length; index += 1) output[index] = view.getInt16(index * 2, true) / 0x8000;
  return output;
}
