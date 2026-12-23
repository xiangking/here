import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { _electron } from "playwright";
import { WebSocketServer } from "ws";

const require = createRequire(import.meta.url);
const data = await mkdtemp(join(tmpdir(), "here-realtime-smoke-"));
let profileUsed = false;
const classic = createServer((request, response) => {
  profileUsed ||= request.headers.authorization === "Bearer profile-smoke-fixture";
  request.resume();
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify({
    id: "classic-fixture", model: "fixture", object: "chat.completion", created: 1,
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "经典回复" } }],
  }));
});
await new Promise(ready => classic.listen(0, "127.0.0.1", ready));
const classicUrl = `http://127.0.0.1:${classic.address().port}/v1`;
const upstream = new WebSocketServer({ host: "127.0.0.1", port: 0 });
await new Promise(resolveReady => upstream.once("listening", resolveReady));
const endpoint = `ws://127.0.0.1:${upstream.address().port}/realtime`;
let audioChunks = 0;
let responseNumber = 0;
let lastText = "";
let inputMessages = 0;
upstream.on("connection", socket => {
  const send = event => socket.send(JSON.stringify(event));
  send({ type: "session.created", session: { id: "fixture-session" } });
  socket.on("message", raw => {
    const event = JSON.parse(String(raw));
    if (event.type === "session.update") send({ type: "session.updated", session: event.session });
    if (event.type === "input_audio_buffer.append") audioChunks++;
    if (event.type === "conversation.item.create") {
      lastText = event.item.content?.find(part => part.type === "input_text")?.text || lastText;
      inputMessages++;
      send({ type: "conversation.item.created", item: event.item });
    }
    if (event.type === "response.create") {
      const id = `response_${++responseNumber}`;
      const item = { id: `item_${responseNumber}`, type: "message", role: "assistant", content: [{ type: "audio", transcript: `我记得：${lastText}。` }] };
      send({ type: "response.created", response: { id, status: "in_progress", output: [] } });
      send({ type: "response.output_item.added", response_id: id, output_index: 0, item });
      send({ type: "response.audio_transcript.delta", response_id: id, item_id: item.id, content_index: 0, delta: item.content[0].transcript });
      send({ type: "response.audio.delta", response_id: id, item_id: item.id, content_index: 0, delta: Buffer.alloc(4800).toString("base64") });
      send({ type: "response.audio.done", response_id: id, item_id: item.id, content_index: 0 });
      send({ type: "response.audio_transcript.done", response_id: id, item_id: item.id, content_index: 0, transcript: item.content[0].transcript });
      send({ type: "response.output_item.done", response_id: id, output_index: 0, item });
      send({ type: "response.done", response: { id, status: "completed", output: [item] } });
    }
  });
});

async function waitForNode(predicate, message, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (!await predicate()) {
    if (Date.now() > deadline) throw new Error(message);
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
}

let application;
let page;
let appLogs = "";
try {
  application = await _electron.launch({
    executablePath: require("electron"),
    args: [resolve("tests/fixtures/realtime-app.cjs")],
    env: { ...process.env, HERE_SMOKE_DATA: data, VITE_DEV_SERVER_URL: "", HERE_API_MODEL: "fixture" },
  });
  application.process().stderr.on("data", chunk => { appLogs = (appLogs + String(chunk)).slice(-4000); });
  page = await application.firstWindow();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.waitForSelector("#app:not(.is-loading)");
  console.log("UI ready");
  await page.evaluate(async ({ endpoint, classicUrl }) => {
    const api = window.hereDesktop;
    const state = await api.getState();
    await api.saveConfig({
      api_config: { ...state.config.api_config, agent_backend: "internal-agent", tts_provider: "none",
        internal_agent_base_url: classicUrl, internal_agent_api_key: "fixture", hermes_streaming: false,
        realtime_api_key: "smoke-fixture-key", realtime_base_url: endpoint },
      system_config: { ...state.config.system_config, voice_mode: "classic", proactive_contact_enabled: false, screen_context_enabled: false },
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      const audio = new AudioContext();
      window.smokeAudio = audio;
      const oscillator = audio.createOscillator();
      const destination = audio.createMediaStreamDestination();
      oscillator.connect(destination); oscillator.start();
      window.smokeStream = destination.stream;
      return destination.stream;
    } });
  }, { endpoint, classicUrl });
  const savedApi = await readFile(join(data, "python-data", "config", "api.yaml"), "utf8");
  assert.ok(savedApi.includes("here:encrypted:v1:") && !savedApi.includes("smoke-fixture-key"));
  await page.reload();
  await page.waitForSelector("#app:not(.is-loading)");
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      const audio = new AudioContext(); window.smokeAudio = audio;
      const destination = audio.createMediaStreamDestination();
      const oscillator = audio.createOscillator();
      oscillator.connect(destination); oscillator.start();
      window.smokeStream = destination.stream;
      return destination.stream;
    } });
  });
  await page.click("#call-more");
  await page.click("[data-call-action='settings']");
  await page.click("[data-tab='agent']");
  await page.click("#add-profile");
  const row = page.locator("[data-profile]").last();
  await row.locator("input[id$='-name']").fill("local-test");
  await row.locator("input[id$='-url']").fill(classicUrl);
  await row.locator("input[id$='-key']").fill("profile-smoke-fixture");
  await page.selectOption("#agent_profile", { label: "local-test" });
  await page.click("[data-tab='image']");
  await page.selectOption("#image-provider", "openai-gpt-image");
  await page.selectOption("#image-selfie-provider", "");
  await page.fill("#extra-t2i-api_key", "image-smoke-fixture");
  assert.equal(await page.locator("#extra-selfie-t2i-api_key").count(), 0);
  await page.click("[data-tab='voice']");
  assert.equal(await page.getAttribute("[data-voice-mode='classic']", "aria-pressed"), "true");
  await page.click("[data-voice-mode='realtime']");
  await page.selectOption("#voice-realtime-model", "qwen3.5-omni-flash-realtime");
  await page.selectOption("#voice-realtime-voice", "Mia");
  await page.selectOption("#voice-realtime-model", "qwen3.8-omni-flash-realtime");
  assert.equal(await page.inputValue("#voice-realtime-voice"), "Mia");
  assert.match(await page.getAttribute("#voice-realtime-url", "placeholder"), /WorkspaceId/);
  await page.selectOption("#voice-realtime-voice", "__custom__");
  await page.fill("#voice-realtime-custom-voice", "smoke-custom-voice");
  await page.selectOption("#voice-realtime-model", "qwen-audio-3.1-realtime-flash");
  assert.equal(await page.inputValue("#voice-realtime-custom-voice"), "smoke-custom-voice");
  await page.selectOption("#voice-realtime-voice", "");
  await page.evaluate(async () => {
    const api = window.hereDesktop;
    const state = await api.getState();
    await api.backendCall("update_memory", { kind: "user", entries: [...state.memory.user, "background-update"] });
  });
  await page.click("#save-settings");
  await page.waitForFunction(() => document.querySelector("#settings-status")?.textContent === "已保存");
  await page.waitForFunction(() => !document.querySelector("#settings-dialog").open);
  assert.ok(await page.evaluate(async () => (await window.hereDesktop.getState()).memory.user.includes("background-update")));
  console.log("Realtime settings saved without overwriting background memory");
  const settings = await page.evaluate(async () => (await window.hereDesktop.getState()).config.api_config);
  assert.equal(settings.agent_profile, "local-test");
  assert.equal(settings.provider_profiles["local-test"].api_key, "profile-smoke-fixture");
  assert.equal(settings.t2i_extra_configs["openai-gpt-image"].api_key, "image-smoke-fixture");
  const persisted = await readFile(join(data, "python-data", "config", "api.yaml"), "utf8");
  assert.ok(!persisted.includes("profile-smoke-fixture") && !persisted.includes("image-smoke-fixture"));
  console.log("Provider binding and independent image key persisted encrypted");
  const historyItems = () => page.evaluate(async () => (await window.hereDesktop.getState()).history);
  const waitForReply = text => waitForNode(async () => (await historyItems()).some(
    item => item.role === "assistant" && item.text.includes(text)
  ), "Expected persisted reply for " + text);
  const gatewayCount = () => application.evaluate(({ app }) => app.getAppMetrics()
    .filter(item => item.name === "here realtime voice").length);
  assert.ok(await page.isDisabled("#attach-button"));
  await page.fill("#message-input", "仅文字");
  await page.click("#send-button");
  await waitForReply("仅文字");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "待命");
  assert.equal(await gatewayCount(), 1, "the process check must detect the live gateway");
  assert.equal(await page.evaluate(() => Boolean(window.smokeStream)), false);
  assert.equal(audioChunks, 0);
  assert.equal(await page.evaluate(() => document.querySelector("#mic-button").classList.contains("is-active")), false);
  await page.click("#mic-button");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "倾听中" || (
    !document.querySelector("#mic-button")?.classList.contains("is-active") && document.querySelector("#busy-text")?.textContent
  ), null, { timeout: 60000 });
  assert.equal(await page.locator("#call-voice-status").textContent(), "倾听中", await page.locator("#busy-text").textContent());
  console.log("Realtime upstream connected");
  await page.fill("#message-input", "我喜欢茉莉花茶");
  await page.click("#send-button");
  await page.waitForFunction(() => document.querySelector("#dialog-text")?.textContent?.includes("茉莉花茶"));
  assert.equal(lastText, "我喜欢茉莉花茶");
  // The worklet streams PCM asynchronously; wait for the first frame instead
  // of asserting immediately after a text-only round trip.
  await waitForNode(() => audioChunks > 0, "microphone PCM must reach the real Gateway and upstream");
  await waitForReply("茉莉花茶");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "待命");

  const speaker = page.locator("[data-call-toggle='speaker']");
  if (await speaker.getAttribute("aria-pressed") === "false") await speaker.click();
  assert.equal(await speaker.getAttribute("aria-pressed"), "true");
  await page.fill("#message-input", "第二轮测试");
  await page.click("#send-button");
  await page.waitForFunction(() => document.querySelector("#dialog-text")?.textContent?.includes("第二轮测试"));
  await waitForReply("第二轮测试");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "待命");
  await page.click("#call-more");
  await page.click("[data-call-action='history']");
  page.once("dialog", dialog => void dialog.accept());
  await page.locator(".history-item").filter({ hasText: "第二轮测试" }).locator(".history-revert").click();
  await waitForNode(async () => !(await historyItems()).some(item => item.text.includes("第二轮测试")), "second turn must be removed");
  await page.waitForFunction(() => !document.querySelector("#mic-button")?.classList.contains("is-active"));
  await page.click("#history-dialog .dialog-close");
  const history = await page.evaluate(async () => (await window.hereDesktop.getState()).history);
  assert.ok(history.some(item => item.role === "user" && item.text.includes("茉莉花茶")), "user transcript must persist");
  assert.ok(history.some(item => item.role === "assistant" && item.text.includes("茉莉花茶")), "played assistant transcript must persist");
  assert.equal(await page.evaluate(async () => (await window.hereDesktop.getState()).config.system_config.voice_mode), "realtime");
  assert.ok(inputMessages > 0);
  console.log("Muted transcript persisted, playback returned to idle, and live history rolled back");

  // A main-process initiated stop (saving config/characters) must notify the
  // renderer so it stops reconnecting and releases the microphone instead of
  // leaving the call stuck in "connecting".
  await page.click("#mic-button");
  await page.waitForFunction(
    () => document.querySelector("#call-voice-status")?.textContent === "倾听中",
    null,
    { timeout: 60000 },
  );
  await page.evaluate(async () => {
    const state = await window.hereDesktop.getState();
    await window.hereDesktop.saveConfig({ characters: state.config.characters });
  });
  await page.waitForFunction(() => (
    !document.querySelector("#mic-button")?.classList.contains("is-active")
    && document.querySelector("#call-voice-status")?.textContent === "实时语音"
  ), null, { timeout: 20000 });
  const afterMainStop = await page.evaluate(() => ({
    tracks: (window.smokeStream?.getTracks() || []).map(track => track.readyState),
    status: document.querySelector("#call-voice-status")?.textContent,
    micActive: document.querySelector("#mic-button")?.classList.contains("is-active"),
  }));
  assert.deepEqual(afterMainStop.tracks, ["ended"], "main-initiated stop must release the microphone");
  assert.equal(afterMainStop.status, "实时语音");
  assert.equal(afterMainStop.micActive, false);
  const gatewayDeadline = Date.now() + 10000;
  while (await gatewayCount() > 0 && Date.now() < gatewayDeadline) {
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  assert.equal(await gatewayCount(), 0, "the stopped Gateway process must exit");
  console.log("Main-initiated stop released the microphone");

  await page.click("#mic-button");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "倾听中");
  const created = await page.evaluate(async path => window.hereDesktop.backendCall("create_character", {
    name: "TestB", setting: "Test companion", paths: [path],
  }), resolve("src/renderer/public/assets/icon.png"));
  assert.equal(created.active_character_name, "TestB");
  assert.equal(typeof created.window.always_on_top, "boolean");
  await page.waitForFunction(() => window.smokeStream.getTracks().every(track => track.readyState === "ended"));
  await page.fill("#message-input", "新角色");
  await page.click("#send-button");
  await waitForReply("新角色");
  assert.ok(await page.evaluate(async () => (await window.hereDesktop.getState()).history
    .filter(item => item.text.includes("新角色")).every(item => item.context_character_name === "TestB")));
  await page.evaluate(() => window.hereDesktop.stopRealtime());

  await mkdir(resolve("output/realtime-smoke"), { recursive: true });
  for (const [name, width, height] of [["desktop", 1000, 800], ["compact", 375, 720]]) {
    await application.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(...size), [width, height]);
    await page.click("#call-more"); await page.click("[data-call-action='settings']"); await page.click("[data-tab='voice']");
    await page.screenshot({ path: resolve(`output/realtime-smoke/${name}.png`) });
    await page.click("#settings-dialog .dialog-close");
  }
  await page.click("#mic-button");
  await page.waitForFunction(() => document.querySelector("#call-voice-status")?.textContent === "倾听中");
  await page.click("#call-more"); await page.click("[data-call-action='settings']"); await page.click("[data-tab='voice']");
  await page.click("[data-voice-mode='classic']"); await page.click("#save-settings");
  await page.waitForFunction(() => !document.querySelector("#settings-dialog").open);
  assert.equal(await page.locator("#call-voice-status").textContent(), "ASR + TTS");
  assert.equal(await page.evaluate(async () => (await window.hereDesktop.getState()).config.system_config.voice_mode), "classic");
  assert.equal(await gatewayCount(), 0, "mode switch must shut down the Gateway process");
  await page.fill("#message-input", "经典消息");
  await page.click("#send-button");
  await waitForReply("经典回复");
  assert.ok(profileUsed, "Chat must use the selected profile key");
  await page.click("#call-more");
  await page.click("[data-call-action='history']");
  page.once("dialog", dialog => void dialog.accept());
  await page.locator(".history-item").filter({ hasText: "经典消息" }).locator(".history-revert").click();
  await waitForNode(async () => !(await historyItems()).some(item => item.text.includes("经典")), "classic turn must roll back");
  await page.click("#history-dialog .dialog-close");
  console.log("Classic message rolled back without reloading");
  await page.evaluate(() => window.hereDesktop.clearHistory());
  assert.deepEqual(await page.evaluate(async () => (await window.hereDesktop.getState()).history), []);
  const untrustedPath = join(data, "untrusted.html");
  await writeFile(untrustedPath, "<title>Untrusted fixture</title>");
  const untrusted = pathToFileURL(untrustedPath).href;
  assert.equal(await page.evaluate(url => window.open(url) === null, untrusted), true);
  const trustedUrl = page.url();
  assert.equal(await application.evaluate(async ({ BrowserWindow }, url) => {
    const contents = BrowserWindow.getAllWindows()[0].webContents;
    const blocked = new Promise(resolveBlocked => {
      contents.once("will-frame-navigate", event => resolveBlocked(event.defaultPrevented));
    });
    void contents.executeJavaScript(`location.href = ${JSON.stringify(url)}`).catch(() => {});
    return Promise.race([blocked, new Promise(resolveTimeout => setTimeout(() => resolveTimeout(false), 3000))]);
  }, untrusted), true);
  assert.equal(page.url(), trustedUrl);
  // Host-initiated navigation bypasses the renderer navigation event. The
  // IPC origin check must still protect the bridge on the resulting document.
  await application.evaluate(async ({ BrowserWindow }, url) => BrowserWindow.getAllWindows()[0].loadURL(url), untrusted);
  await page.waitForURL(untrusted);
  assert.equal(await page.evaluate(async () => {
    if (!window.hereDesktop) return true;
    try { await window.hereDesktop.getState(); return false; }
    catch (error) { return String(error).includes("拒绝来自非应用页面"); }
  }), true);
  assert.deepEqual(errors, []);
  console.log("PASS: both voice modes, real Gateway handshake, PCM, muted transcripts, idle, history rollback/clear, protected IPC, desktop/compact screenshots");
} catch (error) {
  console.error(appLogs);
  if (page && !page.isClosed()) {
    const status = await page.evaluate(() => document.querySelector("#busy-text")?.textContent).catch(() => null);
    if (status) console.error(status);
  }
  throw error;
} finally {
  await application?.close();
  classic.close();
  for (const client of upstream.clients) client.terminate();
  await new Promise(resolveClosed => upstream.close(resolveClosed));
  await rm(data, { recursive: true, force: true });
}
