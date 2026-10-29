import { randomUUID } from "node:crypto";
import type { MemoryDocument, RealtimeContext } from "../shared/realtime-types";

const parent = (process as unknown as { parentPort: {
  postMessage(value: unknown): void;
  on(name: "message", listener: (event: { data: Record<string, unknown> }) => void): void;
} }).parentPort;
const pending = new Map<string, { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout }>();
let gateway: ReturnType<typeof import("qwen-audio-agent/gateway-application")["createGatewayApplication"]> | undefined;
const writes = new Set<Promise<unknown>>();
let initialized = false;

function rpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 30_000);
    pending.set(id, { resolve: value => resolve(value as T), reject, timer });
    parent.postMessage({ type: "rpc", id, method, params });
  });
}

parent.on("message", ({ data }) => {
  if (data.type === "rpc-result") {
    const request = pending.get(String(data.id));
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(String(data.id));
    if (data.error) request.reject(new Error(String(data.error)));
    else request.resolve(data.result);
  } else if (data.type === "stop") {
    if (!gateway) { parent.postMessage({ type: "stopped" }); return; }
    void gateway.close().then(async () => {
      await Promise.allSettled([...writes]);
      parent.postMessage({ type: "stopped" });
    }).catch(error => {
      parent.postMessage({ type: "failed", message: String(error.message) });
    });
  } else if (data.type === "init" && !initialized) {
    initialized = true;
    void initialize(data.context as unknown as RealtimeContext, String(data.sessionId)).catch(error => {
      parent.postMessage({ type: "failed", message: String(error.message) });
    });
  }
});

async function initialize(context: RealtimeContext, sessionId: string): Promise<void> {
  let documents = context.documents;
  const owner = process.env.QWEN_AUDIO_AGENT_PERSONAL_OWNER_ID;
  const assertOwner = (ownerId: string) => {
    if (ownerId !== owner) throw new Error("Invalid realtime memory owner");
  };
  const memoryProvider = {
    describe: () => ({ protocolVersion: 2, key: "here", label: "here character memory", capabilities: { sessionObservation: true } }),
    list(ownerId: string, options: { scope?: string } = {}) {
      assertOwner(ownerId);
      return documents.filter(item => !options.scope || options.scope === "all" || item.scope === options.scope)
        .map(item => ({ ...item, content: item.content.slice(0, 8000) }));
    },
    async apply(ownerId: string, changes: unknown[]) {
      assertOwner(ownerId);
      const result = await rpc<{ changed: number; documents: MemoryDocument[] }>("realtime_memory", {
        character_name: context.character_name, changes,
      });
      documents = result.documents;
      return result;
    },
    async observe(ownerId: string, exchange: { messages: unknown[] }) {
      assertOwner(ownerId);
      await rpc("realtime_exchange", {
        character_name: context.character_name, session_id: sessionId, messages: exchange.messages,
      });
    },
    health: () => ({ ok: true }),
  };
  const { createGatewayApplication } = await import("qwen-audio-agent/gateway-application");
  gateway = createGatewayApplication({ memoryProvider, frontendMcp: null, frontendOpenApi: null, webSearchProvider: null });
  const services = gateway.services;
  // Preserve the Gateway journal and persist only its accepted public conversation.
  // Explicit memory edits can discard the later session-observation batch.
  services.conversationSync.setRecordObserver((message, recordContext) => {
    services.conversationHistory.append(message, recordContext);
    if (!["voice-user", "text-user", "realtime-direct", "agent-presentation"].includes(String(message.source))) return;
    const write = rpc("realtime_exchange", {
      character_name: context.character_name, session_id: sessionId, messages: [message],
    }).catch(error => parent.postMessage({ type: "persistence-failed", message: String(error.message) }));
    writes.add(write);
    void write.finally(() => writes.delete(write));
  });
}
