import { describe, expect, it } from "vitest";
import { createStreamingResampler, decodePcm, pcmBase64 } from "../src/renderer/realtime-audio";

describe("realtime PCM", () => {
  it("keeps resampling continuous across microphone chunks", () => {
    const input = Float32Array.from({ length: 48000 }, (_, index) => Math.sin(index / 100));
    const resampler = createStreamingResampler();
    const chunks: Float32Array[] = [];
    for (let index = 0; index < input.length; index += 2048) chunks.push(resampler.process(input.slice(index, index + 2048), 48000, 16000));
    chunks.push(resampler.flush());
    const result = Float32Array.from(chunks.flatMap(chunk => [...chunk]));
    expect(result).toHaveLength(16000);
    for (let index = 0; index < result.length; index++) expect(result[index]).toBeCloseTo(input[index * 3], 5);
  });

  it("clips and decodes little-endian PCM16", () => {
    const result = decodePcm(pcmBase64(Float32Array.of(-2, -0.5, 0, 0.5, 2)));
    expect(result[0]).toBeCloseTo(-1, 4);
    expect(result[1]).toBeCloseTo(-0.5, 4);
    expect(result[4]).toBeCloseTo(1, 4);
    expect(() => decodePcm(btoa("x"))).toThrow("PCM16");
  });
});
