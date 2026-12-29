import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { _electron } from "playwright";
import { WebSocketServer } from "ws";

const data = await mkdtemp(join(tmpdir(), "here-live-test-"));
const relay = new WebSocketServer({ host: "127.0.0.1", port: 0 });
const voice = new WebSocketServer({ host: "127.0.0.1", port: 0 });
await Promise.all([relay, voice].map(server => new Promise(ready => server.once("listening", ready))));
let publish;
const requests = [];
let sessions = 0;
const errors = [];
let app, page;
relay.on("connection", (socket, req) => {
  assert.equal(req.url, "/ws/123456");
  publish = value => socket.send(JSON.stringify(value));
  publish({ event: "live_status", status: "offline", live: false });
});
const line = "今天剪到一半发现，窗边那只猫比我还会找镜头。";
const gratitude = "谢谢大家的礼物呀，咱们接着说。";
voice.on("connection", (socket, req) => {
  assert.equal(req.headers.authorization, "Bearer fixture-key");
  let timed = false;
  const send = event => socket.send(JSON.stringify(event));
  send({ type: "session.created" });
  socket.on("message", raw => {
    const m = JSON.parse(raw);
    if (m.type === "session.update") {
      sessions++;
      assert.ok(m.session.modalities.includes("audio"));
      assert.match(m.session.instructions, /偶尔回家做做自媒体/);
      timed = Boolean(m.session.tools);
      if (timed) {
        assert.deepEqual(m.session.tools.map(tool => tool.name), ["end_live"]);
        assert.match(m.session.instructions, /今天想直播 3 分钟/);
      }
      send({ type: "session.updated" });
    } else if (m.type === "conversation.item.create") {
      const text = m.item.content[0].text;
      assert.equal(m.item.role, "user");
      assert.match(text, /^## 直播间/);
      requests.push(text);
    } else if (m.type === "response.create") {
      if (timed) {
        assert.equal(m.response.tool_choice, "auto");
        send({ type: "response.function_call_arguments.done", name: "end_live", arguments: "{}", call_id: "test-end" });
        send({ type: "response.done", response: { status: "completed" } });
        return;
      }
      send({ type: "response.audio_transcript.done", transcript: requests.at(-1).includes("### 收到礼物") ? gratitude : line });
      send({ type: "response.audio.delta", delta: Buffer.alloc(168000).toString("base64") });
      send({ type: "response.done", response: { status: "completed" } });
    }
  });
});

try {
  await mkdir("output/live", { recursive: true });
  app = await _electron.launch({
    executablePath: createRequire(import.meta.url)("electron"),
    args: [resolve("tests/fixtures/realtime-app.cjs")],
    env: { ...process.env, HERE_TEST_LIVE_END: "1", HERE_SMOKE_DATA: data, VITE_DEV_SERVER_URL: "", HERE_DOUYIN_PORT: String(relay.address().port) },
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await page.waitForSelector("#app:not(.is-loading)");
  const history = await page.evaluate(async port => {
    const api = window.hereDesktop;
    const state = await api.getState();
    await api.saveConfig({
      api_config: { ...state.config.api_config, realtime_base_url: "ws://127.0.0.1:" + port, realtime_api_key: "fixture-key" },
      system_config: { ...state.config.system_config, screen_context_enabled: false, proactive_contact_enabled: false },
    });
    return state.history;
  }, voice.address().port);
  await page.click("#call-more");
  await page.click("[data-call-action=live]");
  await page.screenshot({ path: "output/live/desk.png" });
  const stageReady = app.waitForEvent("window", { timeout: 8000 });
  await page.click("#live-stage");
  const stage = await stageReady;
  stage.setDefaultTimeout(8000);
  await stage.waitForFunction(() => document.querySelector("video")?.readyState >= 2 || document.querySelector("img")?.naturalWidth > 0);
  assert.equal(await stage.evaluate(() => typeof window.hereDesktop), "undefined");
  await stage.waitForSelector(".call-glyph-hangup[data-call-pixel-ready]");
  assert.equal(await stage.locator(".call-controls .call-control svg").count(), 5);
  assert.equal(await stage.locator("button, input, textarea").count(), 0);
  await page.fill("#live-text", "最近忙什么？");
  await page.click("#live-test button");
  const speakingStage = stage.locator("#live-stage.is-speaking");
  const checkVoice = async () => {
    await speakingStage.waitFor();
    assert.equal(await stage.locator(".dialog-component, .dialog-panel, .dialog-text").count(), 0);
    const text = await stage.locator("body").innerText();
    assert.ok(!text.includes(line) && !text.includes(gratitude));
  };
  await checkVoice();
  await page.locator(".live-post.reply").getByText(line).waitFor();
  await page.click("#live-skip");
  await speakingStage.waitFor({ state: "detached" });
  await page.fill("#live-id", "https://live.douyin.com/123456");
  await page.click("#live-connect");
  await page.getByText("等待开播").waitFor();
  publish({ event: "live_status", status: "online", live: true });
  await page.getByText("接收中").waitFor();
  await page.click("label:has(#live-auto)");
  const user = { nickname: "测试观众小周" };
  publish({ method: "WebcastMemberMessage", user });

  const post = { method: "WebcastChatMessage", user, content: "新视频剪好了吗？" };

  await page.getByText("正在说开场白").waitFor();
  await checkVoice();
  publish({ method: "WebcastChatMessage", user: { nickname: "路人" }, content: "路过看看" });
  publish(post);
  publish(post);
  assert.equal(requests.length, 2);
  const light = { method: "WebcastLightGiftMessage", common: { msgId: "5432" }, giftInfo: { giftId: "12" } };
  publish(light);
  publish(light);
  await page.getByText(/待致谢 1 组/).waitFor();
  await page.getByText("正在分享日常").waitFor();
  await checkVoice();
  assert.equal(await page.locator(".live-post.comment").count(), 2);
  assert.equal(requests[1], "## 直播间\n\n直播已开始。");
  assert.match(requests[2], /### 新弹幕\n- 路人：路过看看\n- 测试观众小周：新视频剪好了吗\?/);
  assert.match(requests[2], /### 收到礼物\n- 观众送出了礼物/);
  assert.doesNotMatch(requests[2], /窗边那只猫/);
  assert.doesNotMatch(await stage.locator("body").innerText(), /测试观众|新视频/);
  await page.screenshot({ path: "output/live/connected.png" });
  await stage.screenshot({ path: "output/live/stage.png" });
  await page.getByText("收到礼物 1 组 · 已致谢 1 组", {exact:true}).waitFor();
  await page.getByText("正在分享日常").waitFor();
  await checkVoice();
  assert.match(requests[3], /暂无新弹幕和礼物/);
  assert.doesNotMatch(requests[3], /玫瑰|新视频|窗边|致谢/);
  assert.equal(sessions, 2); // one preview and one continuous on-air session
  await page.click("label:has(#live-auto)");
  await page.locator(".live-post.comment").last().click();
  await checkVoice();
  publish({ event: "live_status", status: "ended", live: false });
  await page.getByText("等待开播").waitFor();
  await speakingStage.waitFor({ state: "detached" });
  if (process.platform === "darwin") {
    await page.click("#live-schedule");
    await page.getByText(/最迟 3:18/).waitFor();
    await page.click("label:has(#live-auto)");
    publish({ event: "live_status", status: "online", live: true });
    await page.getByText("抖音直播已结束 · 主播关播", {exact:true}).waitFor();
    assert.equal(await page.locator("#live-auto").isChecked(), false);
    assert.equal(await page.locator("#live-id").isDisabled(), false);
    assert.equal(await page.locator("#live-schedule").textContent(), "启用定时");
    console.log("PASS timed end via tool-only voice response and simulated Webcast Mate");
  }
  await page.click("#live-close");
  await page.waitForSelector("#live-desk", { state: "hidden" });
  assert.deepEqual(await page.evaluate(async () => (await window.hereDesktop.getState()).history), history);
  assert.deepEqual(errors, []);
  assert.equal(requests.filter(text => text.includes("### 收到礼物")).length, 1);
  console.log("PASS live desk, local preview, private stage, room events, manual and auto voice, skip and offline cleanup");
} catch (error) {
  if (page && !page.isClosed()) {
    console.error(await page.locator("#live-desk").innerText(), errors);
    await page.screenshot({ path: "output/live/error.png" });
  }
  throw error;
} finally {
  await app?.close();
  for (const server of [relay, voice]) {
    for (const client of server.clients) client.terminate();
    server.close();
  }
  await rm(data, { recursive: true, force: true });
}
