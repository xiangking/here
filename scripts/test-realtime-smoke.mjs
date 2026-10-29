import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { _electron } from "playwright";
import { WebSocketServer } from "ws";

const require = createRequire(import.meta.url);
const data = await mkdtemp(join(tmpdir(), "here-realtime-smoke-"));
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
      const item = { id: `item_${responseNumber}`, type: "message", role: "assistant", content: [{ type: "audio", transcript: "我记得，你喜欢茉莉花茶。" }] };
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
  while (!predicate()) {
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
  await page.evaluate(async ({ endpoint }) => {
    const api = window.hereDesktop;
    const state = await api.getState();
    await api.saveConfig({
      api_config: { ...state.config.api_config, agent_backend: "internal-agent", tts_provider: "none", realtime_api_key: "smoke-fixture-key", realtime_base_url: endpoint },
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
  }, { endpoint });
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
  await page.click("[data-tab='voice']");
  assert.equal(await page.getAttribute("[data-voice-mode='classic']", "aria-pressed"), "true");
  await page.click("[data-voice-mode='realtime']");
  await page.click("#save-settings");
  await page.waitForFunction(() => document.querySelector("#settings-status")?.textContent === "已保存");
  await page.waitForFunction(() => !document.querySelector("#settings-dialog").open);
  console.log("Realtime settings saved");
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
  await page.waitForFunction(async () => (await window.hereDesktop.getState()).history.some(item => item.role === "assistant" && item.text.includes("茉莉花茶")));
  await page.click("#mic-button");
  await page.waitForFunction(() => !document.querySelector("#mic-button")?.classList.contains("is-active"));
  const history = await page.evaluate(async () => (await window.hereDesktop.getState()).history);
  assert.ok(history.some(item => item.role === "user" && item.text.includes("茉莉花茶")), "user transcript must persist");
  assert.ok(history.some(item => item.role === "assistant" && item.text.includes("茉莉花茶")), "played assistant transcript must persist");
  assert.equal(await page.evaluate(async () => (await window.hereDesktop.getState()).config.system_config.voice_mode), "realtime");
  assert.ok(inputMessages > 0);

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
  const gatewayCount = () => application.evaluate(({ app }) => app.getAppMetrics()
    .filter(item => item.serviceName === "here realtime voice").length);
  const gatewayDeadline = Date.now() + 10000;
  while (await gatewayCount() > 0 && Date.now() < gatewayDeadline) {
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  assert.equal(await gatewayCount(), 0, "the stopped Gateway process must exit");
  console.log("Main-initiated stop released the microphone");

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
  assert.equal(await application.evaluate(({ app }) => app.getAppMetrics().filter(item => item.serviceName === "here realtime voice").length), 0, "mode switch must shut down the Gateway process");
  assert.deepEqual(errors, []);
  console.log("PASS: classic default, both mode switches, real Gateway handshake, PCM input/output, text response, persisted transcripts, desktop/compact screenshots");
} catch (error) {
  console.error(appLogs);
  if (page && !page.isClosed()) console.error(await page.locator("#busy-text").textContent());
  throw error;
} finally {
  await application?.close();
  for (const client of upstream.clients) client.terminate();
  await new Promise(resolveClosed => upstream.close(resolveClosed));
  await rm(data, { recursive: true, force: true });
}
