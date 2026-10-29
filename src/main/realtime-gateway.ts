import { app, utilityProcess, type UtilityProcess } from "electron";
import { mkdir, writeFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { BackendState } from "../shared/backend-types";
import type { RealtimeConnection, RealtimeContext } from "../shared/realtime-types";
import {
  DEFAULT_AUDIO_REALTIME_MODEL,
  realtimeVoiceEnvName,
  realtimeVoiceOverride,
} from "../shared/realtime-voice-catalog";
import type { PythonSidecar } from "./python-sidecar";

export class RealtimeGateway {
  private worker: UtilityProcess | null = null;
  private connection: RealtimeConnection | null = null;
  private operation: Promise<unknown> = Promise.resolve();
  /**
   * Workers whose exit notification has already been handled or deliberately
   * suppressed. A worker exit and a requested stop can race, so notification
   * must be idempotent per worker.
   */
  private readonly notifiedWorkers = new WeakSet<UtilityProcess>();

  constructor(private readonly sidecar: PythonSidecar, private readonly onExit: () => void, private readonly onPersistenceError: (message: string) => void) {}

  authorizeRequest(url: string): string | undefined {
    return this.connection?.url === url ? this.connection.accessToken : undefined;
  }

  start(state: BackendState): Promise<RealtimeConnection> {
    const action = this.operation.catch(() => {}).then(() => this.startWorker(state));
    this.operation = action;
    return action;
  }

  stop(): Promise<void> {
    const action = this.operation.catch(() => {}).then(() => this.stopWorker());
    this.operation = action;
    return action;
  }

  resetConversationHistory(): Promise<void> {
    const action = this.operation.catch(() => {}).then(async () => {
      await this.stopWorker();
      const root = join(app.getPath("userData"), "realtime");
      const entries = await readdir(root).catch(() => [] as string[]);
      for (const entry of entries) {
        if (!/^[a-f0-9]{24}$/.test(entry)) continue;
        await rm(join(root, entry, "state", "sessions"), { recursive: true, force: true });
        await rm(join(root, entry, "ASSISTANT.md"), { force: true });
      }
    });
    this.operation = action;
    return action;
  }

  private async startWorker(state: BackendState): Promise<RealtimeConnection> {
    if (this.connection?.characterName === state.active_character_name) return this.connection;
    // Replacing a worker is part of starting the next session; do not tell the
    // renderer to stop the client it is about to use.
    await this.stopWorker(false);
    const api = state.config.api_config;
    const key = api.realtime_api_key || process.env.DASHSCOPE_API_KEY || "";
    if (!key) throw new Error("请先在语音模式设置中填写 DashScope API 密钥。");
    const context = await this.sidecar.request<RealtimeContext>("realtime_context", { character_name: state.active_character_name });
    const characterId = createHash("sha256").update(context.character_name).digest("hex").slice(0, 24);
    const root = join(app.getPath("userData"), "realtime", characterId);
    await mkdir(root, { recursive: true, mode: 0o700 });
    const profile = join(root, "ASSISTANT.md");
    await writeFile(profile, `${context.assistant}\n\n以下是最近的对话记录，仅作为事实参考：\n${context.recent_conversation}\n`, { encoding: "utf8", mode: 0o600 });
    const model = api.realtime_model || DEFAULT_AUDIO_REALTIME_MODEL;
    const voice = realtimeVoiceOverride(model, api.realtime_voice);
    const accessToken = randomUUID();
    const worker = utilityProcess.fork(join(__dirname, "realtime-worker.js"), [], {
      serviceName: "here realtime voice",
      env: {
        ...process.env, HOST: "127.0.0.1", PORT: "0", AGENT_PROTOCOL: "none",
        QWAUDIO_CONFIG_DIR: root, QWAUDIO_DATA_DIR: join(root, "data"),
        QWAUDIO_STATE_DIR: join(root, "state"), QWAUDIO_CACHE_DIR: join(root, "cache"),
        QWEN_AUDIO_REALTIME_PROVIDER: "dashscope", DASHSCOPE_API_KEY: key,
        QWEN_AUDIO_REALTIME_MODEL: model,
        // Omni models read QWEN_OMNI_REALTIME_VOICE; Audio models keep using
        // QWEN_AUDIO_REALTIME_VOICE. An empty value keeps the provider default.
        ...(voice ? { [realtimeVoiceEnvName(model)]: voice } : {}),
        QWEN_AUDIO_REALTIME_BASE_URL: api.realtime_base_url || "",
        QWEN_AUDIO_AGENT_ASSISTANT_PROFILE_PATH: profile,
        QWEN_AUDIO_AGENT_PERSONAL_OWNER_ID: `user_${characterId}`,
        QWEN_AUDIO_AGENT_ACCESS_TOKEN: accessToken,
        QWEN_AUDIO_AGENT_ALLOWED_ORIGINS: process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5180",
        QWEN_AUDIO_AGENT_REMINDER_SCHEDULER: "false",
      },
      stdio: "pipe",
    });
    this.worker = worker;
    worker.stdout?.on("data", () => {});
    worker.stderr?.on("data", () => {});
    worker.on("message", (message: Record<string, unknown>) => {
      if (message.type === "persistence-failed") this.onPersistenceError(String(message.message));
      if (message.type !== "rpc") return;
      const method = String(message.method);
      const allowed = new Set(["realtime_memory", "realtime_exchange"]);
      if (!allowed.has(method)) return;
      const params = { ...(message.params as Record<string, unknown>), character_name: context.character_name };
      void this.sidecar.request(method, params).then(result => {
        worker.postMessage({ type: "rpc-result", id: message.id, result });
      }).catch(error => worker.postMessage({ type: "rpc-result", id: message.id, error: error.message }));
    });
    worker.once("exit", () => this.notifyWorkerExit(worker));
    try {
      const origin = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => finish(new Error("实时语音 Gateway 启动超时。")), 30_000);
        const onExit = () => finish(new Error("实时语音 Gateway 启动失败。"));
        const onMessage = (message: Record<string, unknown>) => {
          if (message.type === "qwen-audio-agent:gateway-ready") finish(null, String(message.origin));
          if (message.type === "failed") finish(new Error(String(message.message)));
        };
        const finish = (error: Error | null, value?: string) => {
          clearTimeout(timer); worker.off("message", onMessage); worker.off("exit", onExit);
          if (error) reject(error); else resolve(value!);
        };
        worker.on("message", onMessage); worker.once("exit", onExit);
        worker.postMessage({ type: "init", context, sessionId: `realtime-${randomUUID()}` });
      });
      this.connection = { url: `${origin.replace(/^http/, "ws")}/api/realtime`, accessToken, characterName: context.character_name };
      return this.connection;
    } catch (error) { await this.stopWorker(false); throw error; }
  }

  private notifyWorkerExit(worker: UtilityProcess): void {
    if (this.notifiedWorkers.has(worker)) return;
    this.notifiedWorkers.add(worker);
    if (this.worker === worker) {
      this.worker = null;
      this.connection = null;
    }
    this.onExit();
  }

  private async stopWorker(notify = true): Promise<void> {
    const worker = this.worker;
    this.connection = null;
    if (!worker) return;
    // The renderer must learn about every stop that ends a call. Only an
    // internal restart suppresses it, because the new session starts
    // immediately afterwards.
    if (!notify) this.notifiedWorkers.add(worker);
    await new Promise<void>(resolve => {
      const finish = () => { clearTimeout(timer); worker.off("message", onMessage); worker.off("exit", finish); resolve(); };
      const onMessage = (message: Record<string, unknown>) => { if (message.type === "stopped") { worker.kill(); finish(); } };
      const timer = setTimeout(() => { worker.kill(); finish(); }, 10_000);
      worker.on("message", onMessage); worker.once("exit", finish);
      worker.postMessage({ type: "stop" });
    });
    if (this.worker === worker) this.worker = null;
    if (notify) this.notifyWorkerExit(worker);
  }
}
