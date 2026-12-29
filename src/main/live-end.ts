import type { LiveControl, LiveSchedule } from "../shared/live";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

type Broadcast = { status: "live"; pid: number; account: string; started: number; elapsed: number };
type Result = Broadcast | { status: "missing" | "unknown" | "idle" | "ended" | "permission" | "unverified" | "changed" };
export const permissionHint = "请在系统设置 → 隐私与安全性 → 辅助功能中允许 here，然后重试。";
const errors = {
  permission: permissionHint,
  missing: "未找到唯一的抖音直播伴侣，请检查直播伴侣。",
  unknown: "无法识别当前场次，请在直播伴侣中确认并关播。",
  changed: "直播账号或场次已变更，未执行关播。",
  unverified: "未确认关播，请立即检查直播伴侣是否还在推流。",
};

export async function runMate(packaged: boolean, args: string[]): Promise<Result> {
  const file = packaged ? join(process.resourcesPath, "live", "douyin-end") : "/usr/bin/swift";
  const argv = packaged ? args : [join(__dirname, "../../native/DouyinEnd.swift"), ...args];
  try {
    const { stdout } = await promisify(execFile)(file, argv, { timeout: 20_000, maxBuffer: 8192 });
    return JSON.parse(stdout);
  } catch {
    throw new Error(errors.unverified);
  }
}

type Plan = LiveSchedule & { pid: number };

export class LiveEnd {
  private plan?: Plan;
  private timer?: NodeJS.Timeout;
  private closing = false;
  private lastResult = "";
  private configuring = false;
  private pending?: { id: string; plan: Plan };

  constructor(
    private readonly run: (args: string[]) => Promise<Result>,
    private readonly confirm: (session: Broadcast, minutes?: number) => Promise<boolean>,
    private readonly publish: (event: LiveControl) => void,
  ) {}

  get active() { return Boolean(this.plan) || this.closing; }
  get current() { return this.plan; }
  state(message = this.lastResult): LiveControl {
    const plan = this.plan;
    return { kind: "control", message, closing: this.closing,
      plan: plan && { account: plan.account, minutes: plan.minutes, started: plan.started } };
  }

  // This deadline belongs to the main process, independent of the room relay,
  // renderer, and voice connection. Disarming requires an explicit action.
  private arm(plan: Plan) {
    this.lastResult = "";
    this.plan = plan;
    const delay = plan.started * 1000 + plan.minutes * 66_000 - Date.now();
    this.timer = setTimeout(() => {
      if (this.plan === plan) void this.close(plan, "超时");
    }, Math.max(0, delay));
    this.publish(this.state());
  }

  clearResult() {
    if (!this.active) this.lastResult = "";
  }

  cancel() {
    if (this.closing) throw new Error("正在关播");
    clearTimeout(this.timer);
    this.lastResult = "";
    this.plan = this.pending = undefined;
    this.publish(this.state("已取消定时关播"));
  }

  async configure(minutes?: number) {
    if (this.closing || this.configuring) throw new Error("正在处理关播请求");
    if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
      throw new Error("请输入 1 至 1440 的整数分钟数");
    }
    if (minutes !== undefined && this.plan) throw new Error("请先取消已有定时");
    this.configuring = true;
    try {
      const before = this.plan;
      const current = await this.run(["inspect"]);
      if (current.status === "idle") {
        if (before && this.plan === before && !this.closing) this.cancel();
        throw new Error("直播伴侣当前未开播");
      }
      if (current.status !== "live") throw new Error(current.status === "ended" ? errors.unverified : errors[current.status] || errors.unverified);
      if (!current.account || !Number.isSafeInteger(current.pid) || !Number.isSafeInteger(current.started)) throw new Error(errors.unknown);
      if (!await this.confirm(current, minutes) || before !== this.plan || this.closing) return;
      if (minutes !== undefined) {
        this.arm({ minutes, started: current.started, pid: current.pid, account: current.account });
      } else {
        await this.close(current, "手动");
      }
    } finally {
      this.configuring = false;
    }
  }

  // The renderer can acknowledge playback but cannot originate a tool call.
  requested(id: string, plan: Plan | undefined) {
    if (!this.closing && plan && plan === this.plan && Date.now() >= (plan.started + plan.minutes * 60) * 1000) {
      this.pending = { id, plan };
    }
  }

  played(id: string) {
    const pending = this.pending;
    if (!pending || pending.id !== id || pending.plan !== this.plan || this.closing) return;
    this.pending = undefined;
    return this.close(pending.plan, "主播");
  }

  private async close(target: Broadcast | Plan, source: "主播" | "超时" | "手动") {
    if (this.closing) return;
    this.closing = true;
    this.lastResult = source + "关播中…";
    this.publish(this.state());
    let ended = false, message = "", changed = false;
    try {
      const result = await this.run(["end", String(target.pid), String(target.started), target.account]);
      if (result.status === "ended" || result.status === "idle") {
        ended = true;
        message = result.status === "ended" ? "抖音直播已结束 · " + source + "关播" : "直播伴侣已停止推流";
      } else {
        changed = result.status === "changed";
        message = result.status === "live" ? errors.unverified : errors[result.status] || errors.unverified;
      }
    } catch {
      message = errors.unverified;
    }
    this.closing = false;
    this.pending = undefined;
    const plan = this.plan;
    clearTimeout(this.timer);
    this.plan = undefined;
    // If a model-initiated close failed, keep the independent timeout armed.
    if (plan && !ended && !changed && source !== "超时") this.arm(plan);
    this.lastResult = message;
    this.publish({ ...this.state(), ended });
  }
}
