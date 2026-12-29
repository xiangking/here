import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveEnd } from "../src/main/live-end";
import { isEndCall, liveScript } from "../src/main/live-voice";
import type { BackendState } from "../src/shared/backend-types";
import type { LiveControl } from "../src/shared/live";

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_020_000); });
afterEach(() => { vi.useRealTimers(); });

function fixture(status: "ended" | "unverified" | "changed" = "ended", allowed = true) {
  const events: LiveControl[] = [];
  const run = vi.fn(async ([action]: string[]) => action === "inspect"
    ? { status: "live" as const, account: "测试号", started: 1000, pid: 100, elapsed: 20 }
    : { status });
  const end = new LiveEnd(run, async () => allowed, e => events.push(e));
  return { run, end, events };
}

it("uses the actual broadcast start, never waits beyond 110% for a reply", async () => {
  const { run, end, events } = fixture();
  await end.configure(3);
  await vi.advanceTimersByTimeAsync(177_999);
  expect(run).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(run).toHaveBeenLastCalledWith(["end", "100", "1000", "测试号"]);
  expect(events.at(-1)?.ended).toBe(true);
  expect(end.state().message).toContain("超时关播");
  expect(end.active).toBe(false);
});

it("ignores early, unsolicited and stale calls, waits for farewell playback and closes only once", async () => {
  const { run, end } = fixture();
  await end.configure(3);
  const plan = end.current;
  end.requested("early", plan);
  await vi.advanceTimersByTimeAsync(160_000);
  await end.played("early");
  await end.played("unsolicited");
  end.requested("stale", { ...plan! });
  await end.played("stale");
  end.requested("reply", plan);
  expect(run).toHaveBeenCalledTimes(1);
  await end.played("reply");
  expect(end.state().message).toContain("主播关播");
  await end.played("reply");
  await vi.advanceTimersByTimeAsync(50_000);
  expect(run).toHaveBeenCalledTimes(2);
});

it("does not confuse an unverified attempt with a successful shutdown", async () => {
  const { run, end, events } = fixture("unverified");
  await end.configure(3);
  await vi.advanceTimersByTimeAsync(160_000);
  end.requested("reply", end.current);
  await end.played("reply");
  expect(events.at(-1)?.ended).toBe(false);
  await vi.advanceTimersByTimeAsync(18_000);
  expect(run).toHaveBeenCalledTimes(3);
  expect(events.at(-1)?.message).toMatch(/未确认/);
});

it("never retries a changed session or a cancelled timer", async () => {
  const { run, end, events } = fixture("changed");
  await end.configure(3);
  await vi.advanceTimersByTimeAsync(160_000);
  end.requested("reply", end.current);
  await end.played("reply");
  expect(events.at(-1)?.message).toMatch(/变更/);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(run).toHaveBeenCalledTimes(2);
  await end.configure(5);
  end.cancel();
  await vi.advanceTimersByTimeAsync(500_000);
  expect(run).toHaveBeenCalledTimes(3);
});

it("requires confirmation, rejects invalid durations and permits a manual end without a relay", async () => {
  const { end, run } = fixture("ended", false);
  for (const n of [0, -1, 1.5, NaN, Infinity, 1441]) await expect(end.configure(n)).rejects.toThrow();
  expect(run).not.toHaveBeenCalled();
  await end.configure(1);
  await end.configure();
  expect(end.active).toBe(false);
  expect(run).toHaveBeenCalledTimes(2);
  const manual = fixture();
  await manual.end.configure();
  expect(manual.events.at(-1)?.ended).toBe(true);
  expect(manual.end.state().message).toContain("手动关播");
  manual.end.clearResult();
  expect(manual.end.state().message).toBe("");
});

it("uses a system duration, dynamic Markdown clock and a parameterless structured function", () => {
  const state = { active_character_name: "here", config: { characters: [] } } as unknown as BackendState;
  const turn = { kind: "hosting" as const, text: "" };
  const script = liveScript(state, turn, { minutes: 3, elapsed: 180 });
  expect(script.instructions).toContain("今天想直播 3 分钟");
  expect(script.text).toContain("已播 180 秒");
  expect(liveScript(state, turn).instructions).not.toContain("end_live");
  const call = { name: "end_live", arguments: "{}", call_id: "x" };
  expect(isEndCall(call)).toBe(true);
  expect(isEndCall({ ...call, arguments: '{"account":"另一个账号"}' })).toBe(false);
  expect(isEndCall("end_live")).toBe(false);
});
