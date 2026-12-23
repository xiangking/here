import type { GatewayClient } from "qwen-audio-agent/gateway-client-sdk";
import type { HereDesktopApi } from "../shared/types";
import { createStreamingResampler, decodePcm, pcmBase64 } from "./realtime-audio";
import workletUrl from "./realtime-microphone-worklet.js?url&no-inline";

interface Playback {
  sources: Set<AudioBufferSourceNode>;
  started: boolean;
  done: boolean;
  startTimer?: number;
}

export class RealtimeVoice {
  private client: GatewayClient | null = null;
  private audio: AudioContext | null = null;
  private media: MediaStream | null = null;
  private microphone: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private readonly playback = new Map<string, Playback>();
  private readonly resampler = createStreamingResampler();
  private readonly cancelled = new Set<string>();
  private readonly transcripts = new Set<string>();
  private cursor = 0;
  private inputRate = 16000;
  private generation = 0;
  private microphoneRequested = false;
  private muted = false;
  private ready = false;
  private starting = false;
  private stopPromise: Promise<void> = Promise.resolve();
  private finishConnecting: ((error?: Error) => void) | null = null;

  constructor(
    private readonly api: HereDesktopApi,
    private readonly onEvent: (event: Record<string, unknown>) => void,
    private readonly onState: (state: "connecting" | "listening" | "idle" | "processing" | "speaking" | "stopped", message?: string) => void,
  ) {}

  get active(): boolean { return this.client !== null || this.starting; }

  get microphoneActive(): boolean { return this.microphoneRequested; }

  private async connectMicrophone(audio: AudioContext, generation: number): Promise<void> {
    await this.api.requestMicrophone();
    if (generation !== this.generation) return;
    const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (generation !== this.generation) { media.getTracks().forEach(track => track.stop()); return; }
    this.media = media;
    await audio.audioWorklet.addModule(workletUrl);
    if (generation !== this.generation) return;
    this.source = audio.createMediaStreamSource(media);
    this.microphone = new AudioWorkletNode(audio, "here-realtime-microphone");
    this.microphone.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      if (!this.ready || !this.client?.ready || !this.audio || this.client.bufferedAmount > 65536) { this.resampler.reset(); return; }
      const samples = this.resampler.process(new Float32Array(data), this.audio.sampleRate, this.inputRate);
      if (samples.length) this.client.send({ type: "audio.append", audio: pcmBase64(samples) });
    };
    this.source.connect(this.microphone);
    this.microphone.connect(audio.destination);
  }

  async enableMicrophone(): Promise<void> {
    if (!this.audio || !this.client || !this.ready) throw new Error("实时语音正在连接，请稍后再试。");
    if (this.microphoneRequested) return;
    const generation = this.generation;
    this.microphoneRequested = true;
    this.onState("connecting");
    try {
      await this.connectMicrophone(this.audio, generation);
      if (generation === this.generation) this.onState("listening");
    } catch (error) {
      if (generation !== this.generation) return;
      await this.stop();
      throw error;
    }
  }

  async start(withMicrophone = true): Promise<void> {
    if (this.active) return;
    await this.stopPromise;
    if (this.active) return;
    const generation = ++this.generation;
    this.starting = true;
    this.microphoneRequested = withMicrophone;
    this.onState("connecting");
    try {
      const audio = new AudioContext();
      this.audio = audio;
      await audio.resume();
      if (generation !== this.generation) return;
      const connection = await this.api.startRealtime();
      if (generation !== this.generation) return;
      if (withMicrophone) await this.connectMicrophone(audio, generation);
      if (generation !== this.generation) return;
      const [{ GatewayClient }, { gatewayWebSocketProtocols }] = await Promise.all([
        import("qwen-audio-agent/gateway-client-sdk"), import("qwen-audio-agent/gateway-websocket-auth"),
      ]);
      if (generation !== this.generation) return;
      this.client = new GatewayClient({
        url: connection.url, accessToken: connection.accessToken,
        createSocket: (url: string) => new WebSocket(url, gatewayWebSocketProtocols(connection.accessToken)),
        clientType: "desktop", clientVersion: "0.1.0", clientInstanceId: crypto.randomUUID(),
        locale: navigator.language, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        capabilities: ["input.audio", "input.text", "playback.receipts", "conversation.history", "session.heartbeat", "session.replay"],
        configure: () => ({ voiceEnabled: true, inputEnabled: true, outputEnabled: true, textOnly: false }),
        onEvent: (event: Record<string, unknown>) => {
          if (generation === this.generation) this.handleEvent({ ...event, realtime_session_id: connection.sessionId });
        },
        onStatus: (status: { state: string }) => {
          if (generation !== this.generation) return;
          if (["disconnected", "unavailable"].includes(status.state)) {
            this.ready = false; this.clearPlayback("connection_lost"); this.resampler.reset();
            this.onState("connecting", "实时语音正在重连");
          }
        },
      });
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => this.finishConnecting?.(new Error("实时语音连接超时，请检查 API 密钥、模型和服务地址。")), 45_000);
        this.finishConnecting = (error?: Error) => {
          window.clearTimeout(timer); this.finishConnecting = null;
          if (error) reject(error); else resolve();
        };
        this.client!.start();
      });
    } catch (error) {
      if (generation !== this.generation) return;
      await this.stop();
      throw error;
    } finally { if (generation === this.generation) this.starting = false; }
  }

  stop(stopGateway = true): Promise<void> {
    ++this.generation;
    this.finishConnecting?.(new Error("实时会话已结束。"));
    this.starting = false;
    this.microphoneRequested = false;
    this.ready = false;
    this.clearPlayback("session_closed");
    this.client?.stop(); this.client = null;
    this.microphone?.disconnect(); this.microphone = null;
    this.source?.disconnect(); this.source = null;
    this.media?.getTracks().forEach(track => track.stop()); this.media = null;
    const audio = this.audio; this.audio = null;
    this.resampler.reset(); this.transcripts.clear(); this.cancelled.clear();
    this.onState("stopped");
    this.stopPromise = Promise.all([audio?.close(), stopGateway ? this.api.stopRealtime() : undefined]).then(() => {});
    return this.stopPromise;
  }

  interrupt(): void {
    this.clearPlayback("user_interruption");
    this.client?.send({ type: "interrupt" });
  }

  sendText(text: string): void {
    if (!this.ready || !this.client?.ready) throw new Error("实时语音尚未连接，请稍后再试。");
    this.client.send({ type: "input.message", text });
  }

  setOutputEnabled(enabled: boolean): void {
    this.muted = !enabled;
    if (!enabled) this.silencePlayback();
  }

  private handleEvent(event: Record<string, unknown>): void {
    const type = String(event.type);
    if (type === "voice.ready") {
      this.inputRate = Number(event.inputSampleRate) || 16000;
      this.ready = true; this.finishConnecting?.(); this.onState("listening");
    } else if (type === "voice.state") {
      const voiceState = String(event.state);
      if (voiceState === "listening") this.clearPlayback("user_interruption");
      if (voiceState === "idle") this.stopLocalPlayback();
      if (["listening", "idle", "processing", "speaking"].includes(voiceState)) {
        this.onState(voiceState as "listening" | "idle" | "processing" | "speaking");
      }
    } else if (type === "playback.clear" || type === "response.interrupted") {
      this.clearPlayback(String(event.reason || "user_interruption"));
    } else if (type === "audio.delta") {
      const responseId = String(event.responseId);
      if (this.cancelled.has(responseId)) return;
      // Muting the speaker only silences local output. The response must stay
      // alive so subtitles and history are still recorded, and the Gateway
      // needs playback receipts to flush its transcripts.
      if (this.muted) this.trackSilentPlayback(responseId);
      else this.play(String(event.audio), Number(event.sampleRate) || 24000, responseId);
    } else if (type === "audio.done") {
      const id = String(event.responseId);
      const playback = this.playback.get(id);
      if (playback) { playback.done = true; this.finishPlayback(id); }
    } else if (type === "voice.connection" && event.state === "unavailable") {
      this.ready = false; this.clearPlayback("connection_lost");
      this.onState("connecting", String(event.message || "实时语音连接失败，正在重试"));
    } else if (type === "error") {
      this.onState("connecting", String(event.message || "实时语音连接失败"));
    }
    if (type === "transcript.final") {
      const id = String(event.event_id || `${event.role}:${event.turnId}:${event.responseId}:${event.content}`);
      if (this.transcripts.has(id)) return;
      this.transcripts.add(id);
      if (this.transcripts.size > 500) this.transcripts.delete(this.transcripts.values().next().value!);
    }
    this.onEvent(event);
  }

  private play(base64: string, sampleRate: number, id: string): void {
    const audio = this.audio;
    if (!audio || audio.state !== "running") { this.cancelResponse(id, "playback_unavailable"); return; }
    const samples = decodePcm(base64);
    if (!samples.length) return;
    const buffer = audio.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer; source.connect(audio.destination);
    let playback = this.playback.get(id);
    if (!playback) { playback = { sources: new Set(), started: false, done: false }; this.playback.set(id, playback); }
    playback.sources.add(source);
    const start = Math.max(audio.currentTime + 0.025, this.cursor);
    this.cursor = start + buffer.duration;
    if (!playback.started && playback.startTimer === undefined) {
      playback.startTimer = window.setTimeout(() => {
        if (this.playback.get(id) === playback && !playback.started) {
          playback.started = true;
          this.client?.send({ type: "playback.started", responseId: id });
        }
      }, Math.max(0, (start - audio.currentTime) * 1000));
    }
    source.onended = () => { playback.sources.delete(source); source.disconnect(); this.finishPlayback(id); };
    source.start(start);
  }

  private finishPlayback(id: string): void {
    const playback = this.playback.get(id);
    if (!playback || !playback.done || playback.sources.size) return;
    if (playback.startTimer !== undefined) window.clearTimeout(playback.startTimer);
    if (!playback.started) this.client?.send({ type: "playback.started", responseId: id });
    this.client?.send({ type: "playback.ended", responseId: id });
    this.playback.delete(id);
  }

  private cancelResponse(id: string, reason: string): void {
    if (this.cancelled.has(id)) return;
    this.cancelled.add(id);
    if (this.cancelled.size > 500) this.cancelled.delete(this.cancelled.values().next().value!);
    this.client?.send({ type: "playback.cancelled", responseId: id, reason });
  }

  /** Keep the Gateway's playback lifecycle moving while local audio is muted. */
  private trackSilentPlayback(id: string): void {
    let playback = this.playback.get(id);
    if (!playback) {
      playback = { sources: new Set(), started: false, done: false };
      this.playback.set(id, playback);
    }
    if (!playback.started) {
      playback.started = true;
      this.client?.send({ type: "playback.started", responseId: id });
    }
  }

  /** Stop local audio without telling the Gateway that the response was cancelled. */
  private silencePlayback(): void {
    for (const [id, playback] of this.playback) {
      if (playback.startTimer !== undefined) {
        window.clearTimeout(playback.startTimer);
        playback.startTimer = undefined;
      }
      for (const source of playback.sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      playback.sources.clear();
      // Receipts still have to reach the Gateway so pending transcripts flush.
      if (playback.done) this.finishPlayback(id);
      else this.trackSilentPlayback(id);
    }
    this.cursor = 0;
  }

  /** Drop queued audio that the Gateway already considers finished. */
  private stopLocalPlayback(): void {
    for (const playback of this.playback.values()) {
      if (playback.startTimer !== undefined) window.clearTimeout(playback.startTimer);
      for (const source of playback.sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
    }
    this.playback.clear();
    this.cursor = 0;
  }

  private clearPlayback(reason: string): void {
    for (const [id, playback] of this.playback) {
      this.cancelResponse(id, reason);
      if (playback.startTimer !== undefined) window.clearTimeout(playback.startTimer);
      for (const source of playback.sources) { source.onended = null; source.stop(); source.disconnect(); }
    }
    this.playback.clear(); this.cursor = 0;
  }
}
