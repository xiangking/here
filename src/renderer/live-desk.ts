import type { ResolvedSprite } from "../shared/backend-types";
import type { HereDesktopApi } from "../shared/types";
import { LiveProgram } from "./live-program";
import { roomNumber, type LiveEvent, type LiveControl, type LiveStatus, type LiveTurn } from "../shared/live";
import { $ } from "./dom";
import { LivePlayback } from "./live-playback";
import { isVideoSprite, selectDisplaySprite } from "./sprite-media";
import "./live.css";

const labels: Record<LiveStatus, string> = {
  connecting: "连接中", waiting: "等待开播", online: "接收中", retrying: "正在重连", invalid: "房间号无效", failed: "弹幕组件启动失败",
};
const standby = "语音待命 · 使用实时语音额度";

export function createLiveDesk(api: HereDesktopApi) {
  const desk = $<HTMLDialogElement>("#live-desk");
  const feed = $<HTMLElement>("#live-feed");
  const empty = feed.firstElementChild!;
  const status = $("#live-status");
  const output = $("#live-voice");
  const room = $<HTMLInputElement>("#live-id");
  const connect = $<HTMLButtonElement>("#live-connect");
  const auto = $<HTMLInputElement>("#live-auto");
  const thanks = $<HTMLInputElement>("#live-thanks");
  const giftStatus = $<HTMLElement>("#live-gifts");
  let received = 0, acknowledged = 0;
  const skip = $<HTMLButtonElement>("#live-skip");
  const test = $<HTMLInputElement>("#live-text");
  const opening = $<HTMLButtonElement>("#live-opening");
  const submit = $<HTMLButtonElement>("#live-test button");
  let host = "";
  let online = false, speaking = false;
  let generation = 0;
  let program = new LiveProgram();
  let automaticTurn: LiveTurn | undefined;
  let timer = 0, nextTurn = 0;
  let audio: AudioContext | undefined;
  let playing: LivePlayback | undefined;

  const minutes = $<HTMLInputElement>("#live-minutes");
  const schedule = $<HTMLButtonElement>("#live-schedule");
  const end = $<HTMLButtonElement>("#live-end");
  const result = $("#live-result");
  const countdown = $("#live-countdown");
  let control: LiveControl = { kind: "control", message: "" };
  let requesting = false;
  let farewell = false;
  $<HTMLElement>("#live-controls").hidden = !api.live.canEnd;

  function showClock() {
    const plan = control.plan;
    if (!plan) { countdown.textContent = ""; return; }
    const elapsed = Math.max(0, Math.floor(Date.now() / 1000) - plan.started);
    const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    const text = "已播 " + clock(elapsed) + " · 最迟 " + clock(plan.minutes * 66) + " 发起关播";
    if (countdown.textContent !== text) countdown.textContent = text;
  }

  function controls() {
    const locked = Boolean(control.closing || requesting);
    minutes.disabled = locked || Boolean(control.plan);
    schedule.disabled = end.disabled = locked;
    if (control.plan) minutes.value = String(control.plan.minutes);
    schedule.textContent = control.plan ? "取消定时" : "启用定时";
    showClock();
  }

  async function operate(action: () => Promise<void>) {
    if (requesting || control.closing) return;
    requesting = true;
    result.textContent = "正在核对直播伴侣…";
    controls();
    try {
      await action();
      if (result.textContent === "正在核对直播伴侣…") result.textContent = "";
    } catch (error) { result.textContent = (error as Error).message; }
    finally { requesting = false; controls(); }
  }
  schedule.addEventListener("click", () => {
    if (control.plan) void operate(() => api.live.cancelPlan());
    else if (minutes.reportValidity()) void operate(() => api.live.end(minutes.valueAsNumber));
  });
  end.addEventListener("click", () => void operate(() => api.live.end()));

  function showGifts() {
    giftStatus.hidden = !online;
    const waiting = program.pendingGifts;
    giftStatus.textContent = [
      "收到礼物 " + received + " 组", "已致谢 " + acknowledged + " 组",
      waiting ? "待致谢 " + waiting + " 组" : "",
    ].filter(Boolean).join(" · ");
  }

  function busy(value: boolean) {
    speaking = value;
    if (!value) automaticTurn = undefined;
    skip.disabled = !value;
    opening.disabled = submit.disabled = value;
    desk.classList.toggle("is-speaking", value);
  }

  function cancel() {
    generation++;
    playing?.stop();
    playing = undefined;
    void api.live.cancel();
    busy(false);
    output.textContent = standby;
    nextTurn = Date.now() + 1000;
  }

  function add(name: string, text: string, kind: "comment" | "arrival" | "gift" | "reply") {
    empty.remove();
    const follow = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 45;
    const row = document.createElement("article");
    row.className = "history-item live-post " + kind;
    const meta = document.createElement("div");
    meta.className = "history-meta";
    const who = document.createElement("strong");
    who.textContent = name;
    meta.append(who);
    const body = document.createElement("p");
    body.textContent = text;
    row.append(meta, body);
    if (kind === "comment") {
      const button = document.createElement("button");
      button.className = "history-revert";
      button.textContent = "回复";
      row.append(button);
      row.title = "点击语音回复";
      row.addEventListener("click", () => {
        if (!speaking) void say("comment", text);
      });
    }
    feed.append(row);
    if (feed.childElementCount > 100) feed.firstElementChild?.remove();
    if (follow) feed.scrollTop = feed.scrollHeight;
  }

  async function say(kind: LiveTurn["kind"], text = "", automatic = false) {
    if (speaking || !desk.open || control.closing) return;
    const token = ++generation;
    const id = crypto.randomUUID();
    const turn = automatic ? program.next() : { kind, text };
    automaticTurn = automatic ? turn : undefined;
    busy(true);
    try {
      const context = audio ??= new AudioContext();
      await context.resume();
      if (generation !== token) return;
      const player = playing = new LivePlayback(context, id, () => {
        void api.live.speaking(true);
        program.begin(turn);
        output.textContent = turn.kind === "comment" ? "正在语音回复 · " + turn.text
          : turn.kind === "opening" ? "正在说开场白" : "正在分享日常";
      });
      output.textContent = turn.kind === "comment" ? "正在回复 · " + turn.text
        : turn.kind === "opening" ? "正在准备开场白" : "正在想说什么";
      // Generate only after the previous audio has played. A speculative reply
      // would become assistant history even if a late gift made us discard it.
      const plan = control.plan;
      const remaining = plan ? plan.started + plan.minutes * 60 - Math.floor(Date.now() / 1000) : Infinity;
      const clip = await api.live.reply({ ...program.context(), ...turn, id });
      if (generation !== token) return;
      await player.waitForFrames(clip.frames);
      if (generation !== token) return;
      const done = clip.endRequested && !clip.frames ? Promise.resolve() : player.finish();
      if (clip.transcript) add(host, clip.transcript, "reply");
      await done;
      if (generation === token) {
        if (plan && plan === control.plan && remaining <= 12 && remaining > 0) farewell = true;
        if (clip.endRequested) await api.live.played(id);
        if (generation !== token) return;
        acknowledged += program.completed(turn, clip.transcript);
        showGifts();
        player.stop();
        playing = undefined;
        void api.live.speaking(false);
        output.textContent = standby;
      }
    } catch (error) {
      if (generation !== token) return;
      cancel();
      stopHosting();
      output.textContent = (error as Error).message;
    } finally {
      if (generation === token) {
        busy(false);
        nextTurn = Date.now();
      }
    }
  }

  function stopHosting() {
    auto.checked = false;
    thanks.disabled = true;
    program.clearPending();
    showGifts();
    if (automaticTurn) cancel();
  }

  function tick() {
    showClock();
    if (control.closing || (farewell && control.plan && Date.now() < (control.plan.started + control.plan.minutes * 60) * 1000)) return;
    if (!online || !auto.checked || speaking || Date.now() < nextTurn || !program.ready()) return;
    void say("hosting", "", true);
  }

  function connection(value?: LiveStatus) {
    const connected = value && !["invalid", "failed"].includes(value);
    room.disabled = Boolean(connected);
    connect.textContent = connected ? "断开弹幕" : "连接";
    connect.title = connected ? "只断开弹幕和主持，保留直播伴侣推流和定时" : "连接直播间";
    connect.className = connected ? "text-button" : "primary-button";
    status.textContent = value ? labels[value] : "本地试播";
    const wasOnline = online;
    online = value === "online";
    status.classList.toggle("online", online);
    if (online && !wasOnline) nextTurn = Date.now() + 1000;
    if (!online) {
      if (value !== "retrying") {
        program = new LiveProgram(program.plan);
        received = acknowledged = 0;
      } else program.clearPending();
      if (!connected) stopHosting();
      if (wasOnline || !value || value === "connecting") {
        cancel();
        feed.replaceChildren(empty);
      }
    }
    showGifts();
  }

  function receive(event: LiveEvent) {
    if (event.kind === "control") {
      if (control.plan?.started !== event.plan?.started) farewell = false;
      control = event;
      result.textContent = event.message;
      if (event.ended) connection();
      controls();
      return;
    }
    if (event.kind === "frame") {
      if (playing?.id === event.id) playing.push(event);
      return;
    }
    if (!desk.open || !room.disabled) return;
    if (event.kind === "status") return connection(event.status);
    if (!online) return;
    const { name, text, kind } = event;
    add(name, text, kind);
    program.receive(event, auto.checked, thanks.checked);
    if (kind === "gift") {
      received++;
      showGifts();
    }
  }

  $("#live-room").addEventListener("submit", async event => {
    event.preventDefault();
    if (room.disabled) {
      connection();
      await api.live.disconnect();
      return;
    }
    const id = roomNumber(room.value);
    if (!id) { status.textContent = "房间号无效"; return; }
    room.value = id;
    if (!control.plan && !control.closing) result.textContent = "";
    connection("connecting");
    try { await api.live.connect(id); }
    catch (error) { connection("failed"); output.textContent = (error as Error).message; }
  });

  $("#live-stage").addEventListener("click", async () => {
    try {
      const { sprites } = await api.backendCall<{ sprites: ResolvedSprite[] }>("resolve_assets", { character_name: host });
      const sprite = selectDisplaySprite(sprites, true);
      if (!sprite?.path) throw new Error("请先设置角色立绘或视频");
      const src = await api.localFileUrl(sprite.path);
      if (!desk.open) return;
      await api.live.stage({ src, video: isVideoSprite(sprite), name: host });
    } catch (error) { output.textContent = (error as Error).message; }
  });

  $("#live-test").addEventListener("submit", event => {
    event.preventDefault();
    const text = test.value.trim();
    if (!text || speaking) return;
    test.value = "";
    add("试播", text, "comment");
    void say("comment", text);
  });
  opening.addEventListener("click", () => void say("opening"));
  skip.addEventListener("click", cancel);
  auto.addEventListener("change", () => {
    if (!auto.checked) stopHosting();
    else {
      thanks.disabled = false;
      if (online) nextTurn = Date.now() + 1000;
    }
  });
  thanks.addEventListener("change", () => {
    if (!thanks.checked) {
      program.clearGifts();
      showGifts();
      if (automaticTurn?.giftGroups) cancel();
    }
  });
  desk.addEventListener("close", () => {
    window.clearInterval(timer);
    connection();
    test.value = "";
    void audio?.close();
    audio = undefined;
    void api.live.stop();
  });

  return {
    get active() { return desk.open; },
    open(name: string, plan: Record<string, unknown> | null) {
      program = new LiveProgram(plan);
      host = name;
      $("#live-host").textContent = host + " · 抖音直播";
      output.textContent = standby;
      desk.showModal();
      if (api.live.canEnd) void api.live.plan().then(receive).catch(error => { result.textContent = error.message; });
      timer = window.setInterval(tick, 150);
    },
    receive,
  };
}
