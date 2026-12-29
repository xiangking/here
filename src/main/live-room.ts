import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import WebSocket from "ws";
import { roomNumber, type LiveEvent } from "../shared/live";

const relayDigest = "4ea265eb39c3d88255a2206b0a0a96f93e3cdf17eb5529493a0553d07363a87c";

function clean(value: unknown, limit: number): string {
  return typeof value === "string" ? value.normalize("NFKC").replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, limit) : "";
}

export class RoomFeed {
  private online = false;
  private seen = new Map<string, number>();

  receive(raw: string, now = Date.now()): LiveEvent | undefined {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m?.event === "live_status") {
      this.online = m.live === true && !m.ended && m.status !== "not_found";
      if (!this.online) this.seen.clear();
      return { kind: "status", status: this.online ? "online" : m.status === "not_found" ? "invalid"
        : ["offline", "ended", "account_offline"].includes(m.status) || m.ended ? "waiting" : "retrying" };
    }
    if (!this.online || !m) return;
    const name = clean(m.user?.nickname || m.user?.nickName || m.user?.displayName, 18) || "观众";
    const uid = String(m.user?.idStr || m.user?.id_str || m.user?.secUid || m.user?.id || name);
    if (m.method === "WebcastMemberMessage") {
      if (this.duplicate("join:" + uid, now, 600_000)) return;
      return { kind: "arrival", name, text: "进入直播间" };
    }
    if (m.method === "WebcastGiftMessage" || m.method === "WebcastLightGiftMessage") {
      // A zero group is the relay's placeholder for an individual gift.
      const identifier = (...values: unknown[]) => values.find(value =>
        (typeof value === "string" && value.trim() && value !== "0") || (typeof value === "number" && value > 0));
      const group = identifier(m.groupId, m.group_id, m.comboId, m.combo_id);
      const message = identifier(m.common?.msgId, m.common?.msg_id, m.msgId, m.msg_id);
      // Light notifications may omit the sender and gift name. A message ID
      // identifies the same event even if a second copy contains user data.
      if (message && this.duplicate("gift:msg:" + message, now, 120_000)) return;
      if (group && this.duplicate("gift:combo:" + uid + ":" + group, now, 120_000)) return;
      const gift = clean(m.gift?.name || m.giftStruct?.name || m.giftInfo?.giftName, 24);
      return { kind: "gift", name, text: "送出" + (gift || "礼物") };
    }
    const text = clean(m.content, 200);
    if (m.method !== "WebcastChatMessage" || !text || this.duplicate("chat:" + uid + ":" + text, now, 15_000)) return;
    return { kind: "comment", name, text };
  }

  private duplicate(key: string, now: number, ttl: number): boolean {
    if ((this.seen.get(key) ?? 0) > now) return true;
    if (this.seen.size >= 1500) this.seen.delete(this.seen.keys().next().value!);
    this.seen.set(key, now + ttl);
    return false;
  }
}

async function freePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, () => {
      const address = server.address();
      server.close();
      if (address && typeof address !== "string") resolve(address.port);
      else reject(new Error("无法分配弹幕端口"));
    });
  });
}

export class LiveRoom {
  private child?: ChildProcess;
  private socket?: WebSocket;
  private retry?: NodeJS.Timeout;
  private closed = false;

  constructor(private readonly emit: (event: LiveEvent) => void) {}

  async connect(input: string, resources: string): Promise<void> {
    const room = roomNumber(input);
    if (!room) throw new Error("请输入抖音直播间数字房间号或完整链接");
    let port = Number(process.env.HERE_DOUYIN_PORT);
    let key = process.env.HERE_DOUYIN_KEY || "";
    if (!port) {
      if (process.platform !== "darwin" || process.arch !== "arm64") {
        throw new Error("请在本机启动 douyinLive 并配置 HERE_DOUYIN_PORT");
      }
      const binary = await promisify(gunzip)(await readFile(join(resources, "douyinLive-darwin-arm64.gz")));
      if (createHash("sha256").update(binary).digest("hex") !== relayDigest) throw new Error("弹幕组件校验失败");
      port = await freePort();
      key = randomBytes(32).toString("hex");
      const dir = await mkdtemp(join(tmpdir(), "here-live-"));
      const cleanup = () => void rm(dir, { recursive: true, force: true }).catch(() => {});
      const bin = join(dir, "douyinLive");
      try {
        await writeFile(bin, binary, { mode: 0o700 });
        if (this.closed) return cleanup();
        const child = this.child = spawn(bin, ["--config", join(resources, "local.yaml"), "--port", String(port)], {
          cwd: dir, stdio: "ignore", env: { PATH: process.env.PATH, HOME: dir, APP_API_KEY: key, APP_CLI_AUTO_UPDATE: "false" },
        });
        const failed = () => {
          if (this.closed) return;
          this.stop();
          this.emit({ kind: "status", status: "failed" });
        };
        child.once("error", failed);
        child.once("exit", failed);
        child.once("close", cleanup);
      } catch (error) { cleanup(); throw error; }
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("无效的弹幕端口");
    const listen = () => {
      if (this.closed) return;
      const feed = new RoomFeed();
      const socket = this.socket = new WebSocket("ws://127.0.0.1:" + port + "/ws/" + room, {
        headers: key ? { Authorization: "Bearer " + key } : {}, handshakeTimeout: 5000, maxPayload: 2 ** 20,
      });
      let alive = true;
      const timer = setInterval(() => {
        if (!alive) return socket.terminate();
        if (socket.readyState === WebSocket.OPEN) { alive = false; socket.send("ping"); }
      }, 25_000);
      socket.on("message", data => {
        alive = true;
        if (this.closed) return;
        const event = feed.receive(data.toString());
        if (!event) return;
        this.emit(event);
        if (event.kind === "status" && event.status === "invalid") this.stop();
      });
      socket.on("error", () => socket.terminate());
      socket.on("close", () => {
        clearInterval(timer);
        if (this.closed) return;
        this.emit({ kind: "status", status: "retrying" });
        this.retry = setTimeout(listen, 4000);
      });
    };
    this.retry = setTimeout(listen, this.child ? 600 : 0);
  }

  stop(): void {
    this.closed = true;
    clearTimeout(this.retry);
    this.socket?.terminate();
    this.child?.kill();
  }
}
