import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HereDesktopApi } from "../src/shared/types";
import { RealtimeVoice } from "../src/renderer/realtime-voice";
import { pcmBase64 } from "../src/renderer/realtime-audio";

const fixture = vi.hoisted(() => ({ events: [] as Record<string, unknown>[], onEvent: null as null | ((event: Record<string, unknown>) => void) }));
vi.mock("qwen-audio-agent/gateway-client-sdk", () => ({
  GatewayClient: class {
    ready = true;
    bufferedAmount = 0;
    constructor(options: Record<string, unknown>) { fixture.onEvent = options.onEvent as typeof fixture.onEvent; }
    start() { fixture.onEvent?.({ type: "voice.ready", inputSampleRate: 16000 }); }
    stop() {}
    send(event: Record<string, unknown>) { fixture.events.push(event); return true; }
  },
}));

describe("realtime voice lifecycle", () => {
  const stopTrack = vi.fn();
  const stopSource = vi.fn();
  const closeAudio = vi.fn(async () => {});
  let api: HereDesktopApi;
  let voice: RealtimeVoice;
  beforeEach(() => {
    fixture.events = []; fixture.onEvent = null;
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("AudioContext", class {
      state = "running";
      currentTime = 0;
      sampleRate = 48000;
      destination = {};
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = closeAudio;
      createMediaStreamSource = () => ({ connect() {}, disconnect() {} });
      createBuffer = (_channels: number, length: number, rate: number) => ({ duration: length / rate, copyToChannel() {} });
      createBufferSource = () => ({ buffer: null, connect() {}, disconnect() {}, start() {}, stop: stopSource, onended: null });
    });
    vi.stubGlobal("AudioWorkletNode", class { port = { onmessage: null }; connect() {} disconnect() {} });
    vi.stubGlobal("navigator", { language: "zh-CN", mediaDevices: {
      getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })),
    } });
    api = { requestMicrophone: vi.fn(async () => {}), startRealtime: vi.fn(async () => ({ url: "ws://127.0.0.1:1234/api/realtime", accessToken: "a".repeat(32), characterName: "Alice" })), stopRealtime: vi.fn(async () => {}) } as unknown as HereDesktopApi;
    voice = new RealtimeVoice(api, () => {}, () => {});
  });
  afterEach(async () => {
    await voice.stop(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks();
  });

  it("sends text without mic permission and enables audio on the same connection only on request", async () => {
    await voice.start(false);
    voice.sendText("hello");
    expect(api.requestMicrophone).not.toHaveBeenCalled();
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    expect(voice.microphoneActive).toBe(false);
    await voice.enableMicrophone();
    expect(voice.microphoneActive).toBe(true);
    expect(api.startRealtime).toHaveBeenCalledOnce();
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledOnce();
  });

  it("ignores a delayed permission grant after cancellation", async () => {
    let grant!: () => void;
    vi.mocked(api.requestMicrophone).mockReturnValue(new Promise<void>(resolve => { grant = resolve; }));
    const starting = voice.start();
    await vi.waitFor(() => expect(api.requestMicrophone).toHaveBeenCalled());
    await voice.stop();
    grant();
    await starting;
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    expect(voice.active).toBe(false);
    expect(api.stopRealtime).toHaveBeenCalledOnce();
  });

  it("clears queued audio and acknowledges cancellation before interrupting", async () => {
    await voice.start();
    fixture.onEvent?.({ type: "audio.delta", responseId: "r1", sampleRate: 24000, audio: pcmBase64(new Float32Array(2400)) });
    voice.interrupt();
    fixture.onEvent?.({ type: "audio.done", responseId: "r1" });
    expect(stopSource).toHaveBeenCalledOnce();
    expect(fixture.events.map(event => event.type)).toEqual(["playback.cancelled", "interrupt"]);
  });

  it("releases a microphone that arrives after the user has ended the call", async () => {
    let resolveMedia!: (media: unknown) => void;
    const media = new Promise(resolve => { resolveMedia = resolve; });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(media as Promise<MediaStream>);
    const starting = voice.start();
    await vi.waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled());
    await voice.stop();
    resolveMedia({ getTracks: () => [{ stop: stopTrack }] });
    await starting;
    expect(stopTrack).toHaveBeenCalledOnce();
    expect(closeAudio).toHaveBeenCalledOnce();
    expect(voice.active).toBe(false);
  });

  it("mutes local playback without cancelling the response", async () => {
    await voice.start();
    voice.sendText("hello");
    voice.setOutputEnabled(false);
    fixture.onEvent?.({ type: "audio.delta", responseId: "r1", sampleRate: 24000, audio: pcmBase64(new Float32Array(20)) });
    fixture.onEvent?.({ type: "audio.done", responseId: "r1" });
    // Muting must not send playback.cancelled: the Gateway would suppress the
    // transcript and drop the reply from history. Silent receipts keep the
    // response lifecycle (and therefore subtitles/history) intact.
    expect(fixture.events).toEqual([
      { type: "input.message", text: "hello" },
      { type: "playback.started", responseId: "r1" },
      { type: "playback.ended", responseId: "r1" },
    ]);
    expect(stopSource).not.toHaveBeenCalled();
  });

  it("still forwards the assistant transcript while muted", async () => {
    const received: Record<string, unknown>[] = [];
    voice = new RealtimeVoice(api, (event) => received.push(event), () => {});
    await voice.start();
    voice.setOutputEnabled(false);
    fixture.onEvent?.({ type: "audio.delta", responseId: "r1", sampleRate: 24000, audio: pcmBase64(new Float32Array(20)) });
    fixture.onEvent?.({ type: "transcript.final", role: "assistant", responseId: "r1", content: "still here" });
    expect(received.some((event) => event.type === "transcript.final" && event.content === "still here")).toBe(true);
  });

  it("leaves the speaking state when the gateway reports idle", async () => {
    const states: string[] = [];
    voice = new RealtimeVoice(api, () => {}, (state) => states.push(state));
    await voice.start();
    fixture.onEvent?.({ type: "audio.delta", responseId: "r1", sampleRate: 24000, audio: pcmBase64(new Float32Array(2400)) });
    fixture.onEvent?.({ type: "voice.state", state: "speaking" });
    expect(states).toContain("speaking");
    fixture.onEvent?.({ type: "voice.state", state: "idle" });
    expect(states.at(-1)).toBe("idle");
    expect(stopSource).toHaveBeenCalledOnce();
    expect(fixture.events.some((event) => event.type === "playback.cancelled")).toBe(false);
  });
});
