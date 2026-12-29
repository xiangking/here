import type { LiveFrame } from "../shared/live";
import { decodePcm } from "./realtime-audio";

// Queue PCM as soon as it arrives. The Web Audio clock, not the network
// completion event, determines when the next line may begin.
export class LivePlayback {
  private sources = new Set<AudioBufferSourceNode>();
  private cursor = 0;
  private count = 0;
  private onFrame?: () => void;

  // Electron invoke results may arrive before the last webContents.send.
  async waitForFrames(count: number) {
    if (this.count >= count) return;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("直播音频接收超时")), 3000);
      this.onFrame = () => {
        if (this.count >= count) {
          window.clearTimeout(timer);
          this.onFrame = undefined;
          resolve();
        }
      };
    });
  }
  private drained?: () => void;

  constructor(private readonly audio: AudioContext, readonly id: string, private readonly started: () => void) {}

  get remaining() { return Math.max(0, this.cursor - this.audio.currentTime); }

  push(frame: LiveFrame) {
    const samples = decodePcm(frame.pcm);
    const buffer = this.audio.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);
    const source = this.audio.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.destination);
    this.sources.add(source);
    if (!this.cursor) this.started();
    const start = Math.max(this.cursor, this.audio.currentTime + (this.cursor ? 0.015 : 0.12));
    this.cursor = start + buffer.duration;
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
      if (!this.sources.size) this.drained?.();
    };
    source.start(start);
    this.count++;
    this.onFrame?.();
  }

  finish(): Promise<void> {
    if (!this.cursor) throw new Error("没有收到直播音频");
    if (!this.sources.size) return Promise.resolve();
    return new Promise(resolve => { this.drained = resolve; });
  }

  stop() {
    this.count = Infinity;
    this.onFrame?.();
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.drained?.();
  }
}
