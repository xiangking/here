import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { BackendState } from "../src/shared/backend-types";
import type { PythonSidecar } from "../src/main/python-sidecar";

const harness = vi.hoisted(() => ({ userData: "", workers: [] as any[] }));

vi.mock("electron", () => {
  class FakeWorker {
    private readonly listeners = new Map<string, Set<(...args: unknown[]) => void>>();
    killed = false;
    stdout = { on() {} };
    stderr = { on() {} };

    constructor(readonly env: Record<string, string>) {
      harness.workers.push(this);
    }

    on(event: string, listener: (...args: unknown[]) => void) {
      let listeners = this.listeners.get(event);
      if (!listeners) {
        listeners = new Set();
        this.listeners.set(event, listeners);
      }
      listeners.add(listener);
      return this;
    }

    once(event: string, listener: (...args: unknown[]) => void) {
      const wrapper = (...args: unknown[]) => {
        this.off(event, wrapper);
        listener(...args);
      };
      return this.on(event, wrapper);
    }

    off(event: string, listener: (...args: unknown[]) => void) {
      this.listeners.get(event)?.delete(listener);
      return this;
    }

    emit(event: string, ...args: unknown[]) {
      for (const listener of [...(this.listeners.get(event) || [])]) listener(...args);
    }

    postMessage(message: { type?: string }) {
      if (message.type === "init") {
        queueMicrotask(() => this.emit("message", {
          type: "qwen-audio-agent:gateway-ready",
          origin: "http://127.0.0.1:4567",
        }));
      }
      if (message.type === "stop") {
        queueMicrotask(() => this.emit("message", { type: "stopped" }));
      }
    }

    kill() {
      if (this.killed) return;
      this.killed = true;
      // utilityProcess emits exit after kill() returns; keep it asynchronous
      // so the stop handshake resolves first, as it does in Electron.
      setTimeout(() => this.emit("exit", 0), 5);
    }
  }

  return {
    app: { getPath: () => harness.userData },
    utilityProcess: { fork: (_path: string, _args: string[], options: { env: Record<string, string> }) => new FakeWorker(options.env) },
  };
});

import { RealtimeGateway } from "../src/main/realtime-gateway";

function createSidecar(): PythonSidecar {
  return {
    request: vi.fn(async (method: string, params: { character_name?: string } = {}) => {
      if (method === "realtime_context") {
        return {
          character_name: params.character_name || "Alice",
          assistant: "You are a companion.",
          documents: [],
          recent_conversation: "",
        };
      }
      return {};
    }),
  } as unknown as PythonSidecar;
}

function stateFor(name: string): BackendState {
  return {
    active_character_name: name,
    config: {
      api_config: {
        realtime_api_key: "fixture-key",
        realtime_model: "qwen-audio-3.0-realtime-plus",
        realtime_voice: "",
        realtime_base_url: "",
      },
    },
  } as unknown as BackendState;
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe("realtime gateway lifecycle", () => {
  let userData = "";

  beforeEach(async () => {
    harness.workers.length = 0;
    userData = await mkdtemp(join(tmpdir(), "here-gateway-"));
    harness.userData = userData;
  });

  afterEach(async () => {
    await rm(userData, { recursive: true, force: true });
  });

  it("preserves journals on failed rollback and clears only affected characters after success", async () => {
    const gateway = new RealtimeGateway(createSidecar(), () => {}, () => {});
    await gateway.start(stateFor("Alice"));
    await gateway.start(stateFor("Bob"));
    const profile = (name: string) => join(userData, "realtime", createHash("sha256").update(name).digest("hex").slice(0, 24), "ASSISTANT.md");
    await expect(gateway.changeConversationHistory(async () => { throw new Error("invalid rollback"); })).rejects.toThrow("invalid rollback");
    await access(profile("Alice"));
    await access(profile("Bob"));

    await expect(gateway.changeConversationHistory(async () => ({ result: "ok", characters: ["Alice"] }))).resolves.toBe("ok");
    await expect(access(profile("Alice"))).rejects.toMatchObject({ code: "ENOENT" });
    await access(profile("Bob"));

    await gateway.changeConversationHistory(async () => ({ result: [] }));
    await expect(access(profile("Bob"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("passes the custom Omni voice and service address to the Gateway", async () => {
    const gateway = new RealtimeGateway(createSidecar(), () => {}, () => {});
    const state = stateFor("Alice");
    Object.assign(state.config.api_config, {
      realtime_model: "qwen3.8-omni-flash-realtime",
      realtime_voice: "Mia",
      realtime_base_url: "wss://example.test/realtime",
    });
    await gateway.start(state);
    expect(harness.workers[0].env.QWEN_OMNI_REALTIME_VOICE).toBe("Mia");
    expect(harness.workers[0].env.QWEN_AUDIO_REALTIME_BASE_URL).toBe("wss://example.test/realtime");
    await gateway.stop();
  });

  it("cancels a pending start before it can spawn a worker", async () => {
    const gateway = new RealtimeGateway(createSidecar(), () => {}, () => {});
    let finish!: (state: BackendState) => void;
    const preparing = new Promise<BackendState>(resolve => { finish = resolve; });
    const start = gateway.start(() => preparing);
    const stop = gateway.stop();
    finish(stateFor("Alice"));
    await expect(start).rejects.toThrow("已取消");
    await stop;
    expect(harness.workers).toHaveLength(0);
  });

  it("notifies once when the main process stops the gateway", async () => {
    const onExit = vi.fn();
    const gateway = new RealtimeGateway(createSidecar(), onExit, () => {});
    const connection = await gateway.start(stateFor("Alice"));
    expect(connection.characterName).toBe("Alice");
    expect(harness.workers).toHaveLength(1);

    // This is the config save / character delete path: main stops the worker,
    // so the renderer must receive realtime_stopped and release the microphone.
    await gateway.stop();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(harness.workers[0].killed).toBe(true);

    // The worker's exit event arrives after stop() resolved.
    await wait(30);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("still notifies when the worker exits on its own", async () => {
    const onExit = vi.fn();
    const gateway = new RealtimeGateway(createSidecar(), onExit, () => {});
    await gateway.start(stateFor("Alice"));

    harness.workers[0].emit("exit", 1);
    await wait(0);
    expect(onExit).toHaveBeenCalledTimes(1);
    harness.workers[0].emit("exit", 1);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("does not notify while replacing a worker for a new character", async () => {
    const onExit = vi.fn();
    const gateway = new RealtimeGateway(createSidecar(), onExit, () => {});
    await gateway.start(stateFor("Alice"));

    const second = await gateway.start(stateFor("Bob"));
    expect(second.characterName).toBe("Bob");
    expect(onExit).not.toHaveBeenCalled();

    await wait(30);
    expect(onExit).not.toHaveBeenCalled();

    await gateway.stop();
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
