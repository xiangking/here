import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { roomNumber, type LiveEvent } from "../shared/live";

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
      // A zero group is used for an individual gift.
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

export class LiveRoom {
  private child?: ChildProcess;

  constructor(private readonly emit: (event: LiveEvent) => void) {}

  private startReader(resources: string, room: string) {
    const binary = join(resources, process.platform === "win32" ? "here-live.exe" : "here-live");
    return spawn(binary, [room], {
      stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
      env: { SystemRoot: process.env.SystemRoot },
    });
  }

  connect(input: string, resources: string): void {
    const room = roomNumber(input);
    if (!room) throw new Error("请输入抖音直播间数字房间号或完整链接");
    this.stop();
    const feed = new RoomFeed();
    const child = this.child = this.startReader(resources, room);
    const failed = () => {
      if (this.child !== child) return;
      this.stop();
      this.emit({ kind: "status", status: "failed" });
    };
    child.once("error", failed);
    child.once("close", failed);
    const lines = createInterface({ input: child.stdout });
    lines.on("error", failed);
    lines.on("line", line => {
      if (this.child !== child) return;
      const event = feed.receive(line);
      if (!event) return;
      if (event.kind === "status" && event.status === "invalid") this.stop();
      this.emit(event);
    });
  }

  stop(): void {
    const child = this.child;
    this.child = undefined;
    child?.stdin?.end();
    child?.kill();
  }
}
