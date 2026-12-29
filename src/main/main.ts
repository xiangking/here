import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  protocol,
  screen,
  shell,
  systemPreferences,
  Tray,
  desktopCapturer,
} from "electron";
import { copyFile, readFile, stat } from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import type { Attachment } from "../shared/types";
import type { BackendEvent, BackendState, DesktopState } from "../shared/backend-types";
import {
  CHARACTER_ANIMATION_EXTENSIONS,
  CHARACTER_ASSETS_EXTENSIONS,
  CHARACTER_IMAGE_EXTENSIONS,
  isLocalAssetExtension,
} from "../shared/asset-extensions";
import { PythonSidecar } from "./python-sidecar";
import { LiveEnd, permissionHint, runMate } from "./live-end";
import { LiveSession } from "./live-session";
import { RealtimeGateway } from "./realtime-gateway";
import { isApplicationUrl } from "./window-security";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "here-local",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

const liveSession = new LiveSession(payload => publish({ event: "live", payload }));
const sidecar = new PythonSidecar();
const realtimeGateway = new RealtimeGateway(
  sidecar,
  () => publish({ event: "realtime_stopped", payload: {} }),
  message => publish({ event: "realtime_error", payload: { message: `实时对话保存失败：${message}` } }),
);
const MAX_LOCAL_FILE_TOKENS = 512;
const localFiles = new Map<string, string>();
let broadcast: LiveEnd;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let backendState: BackendState | null = null;
let windowPreferences = { always_on_top: true, close_to_tray: true };
let persistWindowTimer: NodeJS.Timeout | null = null;
let screenContextTimer: NodeJS.Timeout | null = null;
let screenContextBusy = false;

interface PersistedWindowState {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  always_on_top?: boolean;
}

function rememberLocalFile(token: string, path: string): void {
  localFiles.set(token, path);
  while (localFiles.size > MAX_LOCAL_FILE_TOKENS) {
    const oldest = localFiles.keys().next().value;
    if (oldest === undefined) break;
    localFiles.delete(oldest);
  }
}

function resolveLocalFile(token: string): string | undefined {
  const path = localFiles.get(token);
  if (!path) return undefined;
  localFiles.delete(token);
  localFiles.set(token, path);
  return path;
}

function rendererEntry(): string {
  return join(__dirname, "..", "..", "dist", "renderer", "index.html");
}

function iconPath(): string {
  return join(sidecar.backendRoot, "assets", "system", "picture", "Icon.png");
}

function desktopState(state: BackendState): DesktopState {
  return {
    ...state,
    platform: process.platform,
    app_version: app.getVersion(),
    window: { ...windowPreferences },
  };
}

function windowStatePath(): string {
  return join(app.getPath("userData"), "window-state.json");
}

function loadWindowState(): PersistedWindowState {
  try {
    const value = JSON.parse(readFileSync(windowStatePath(), "utf8")) as PersistedWindowState;
    if (typeof value.always_on_top === "boolean") windowPreferences.always_on_top = value.always_on_top;
    return value;
  } catch {
    return {};
  }
}

function visibleWindowBounds(saved: PersistedWindowState): Electron.Rectangle | undefined {
  if (![saved.x, saved.y, saved.width, saved.height].every((value) => Number.isFinite(value))) return undefined;
  const candidate = {
    x: Number(saved.x),
    y: Number(saved.y),
    width: Math.max(340, Number(saved.width)),
    height: Math.max(560, Number(saved.height)),
  };
  const visible = screen.getAllDisplays().some(({ workArea }) => (
    candidate.x < workArea.x + workArea.width - 80
    && candidate.x + candidate.width > workArea.x + 80
    && candidate.y < workArea.y + workArea.height - 80
    && candidate.y + candidate.height > workArea.y + 80
  ));
  return visible ? candidate : undefined;
}

function persistWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return;
  const bounds = mainWindow.getBounds();
  const value: PersistedWindowState = { ...bounds, always_on_top: mainWindow.isAlwaysOnTop() };
  mkdirSync(dirname(windowStatePath()), { recursive: true });
  writeFileSync(windowStatePath(), `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function scheduleWindowStatePersist(): void {
  if (persistWindowTimer) clearTimeout(persistWindowTimer);
  persistWindowTimer = setTimeout(persistWindowState, 250);
}

function createWindow(): BrowserWindow {
  const savedBounds = visibleWindowBounds(loadWindowState());
  const window = new BrowserWindow({
    width: savedBounds?.width || 351,
    height: savedBounds?.height || 470,
    x: savedBounds?.x,
    y: savedBounds?.y,
    minWidth: 320,
    minHeight: 450,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    show: false,
    resizable: true,
    alwaysOnTop: windowPreferences.always_on_top,
    hasShadow: false,
    title: "here",
    icon: iconPath(),
    webPreferences: {
      preload: join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  window.setMenuBarVisibility(false);
  if (process.platform === "darwin") window.setWindowButtonVisibility(false);
  // The renderer is the only document allowed to drive this window or the IPC
  // surface. Never follow in-window navigation away from the bundled app, and
  // route external links to the system browser instead of the app frame.
  window.webContents.on("will-frame-navigate", event => {
    if (event.isMainFrame && isAppUrl(event.url)) return;
    event.preventDefault();
    if (event.isMainFrame && /^https?:/i.test(event.url)) void shell.openExternal(event.url).catch(() => undefined);
  });
  window.webContents.on("will-redirect", event => {
    if (!event.isMainFrame || !isAppUrl(event.url)) event.preventDefault();
  });
  window.webContents.on("will-attach-webview", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (!isAppUrl(url) && /^https?:/i.test(url)) void shell.openExternal(url).catch(() => undefined);
    return { action: "deny" };
  });
  window.on("close", (event) => {
    if (!isQuitting && windowPreferences.close_to_tray) {
      event.preventDefault();
      window.hide();
    }
  });
  window.webContents.on("render-process-gone", () => liveSession.stop());
  window.webContents.on("did-start-loading", () => liveSession.stop());
  window.on("closed", () => {
    liveSession.stop();
    mainWindow = null;
  });
  window.on("move", scheduleWindowStatePersist);
  window.on("resize", scheduleWindowStatePersist);
  window.once("ready-to-show", () => window.show());
  if (process.env.VITE_DEV_SERVER_URL) {
    void window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void window.loadFile(rendererEntry());
  }
  return window;
}

function showWindow(): void {
  if (!mainWindow) mainWindow = createWindow();
  mainWindow.show();
  mainWindow.focus();
}

function installTray(): void {
  if (tray) return;
  const icon = nativeImage.createFromPath(iconPath()).resize({ width: 18, height: 18 });
  tray = new Tray(icon);
  tray.setToolTip("here");
  refreshTrayMenu();
  tray.on("click", () => {
    if (mainWindow?.isVisible()) mainWindow.hide();
    else showWindow();
  });
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const locale = String(backendState?.config.system_config.ui_language || "zh_CN");
  const labels: Record<string, [string, string, string]> = {
    zh_CN: ["显示 here", "隐藏到后台", "退出"],
    en: ["Show here", "Hide in background", "Quit"],
    ja: ["here を表示", "バックグラウンドに隠す", "終了"],
    ko: ["here 표시", "백그라운드로 숨기기", "종료"],
  };
  const [show, hide, quit] = labels[locale] || labels.zh_CN;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: show, click: showWindow },
    { label: hide, click: () => mainWindow?.hide() },
    { type: "separator" },
    {
      label: quit,
      click: () => {
        app.quit();
      },
    },
  ]));
}

function publish(event: BackendEvent): void {
  if (event.event === "character" && backendState) {
    const name = (event.payload as { name?: string }).name;
    if (name) backendState.active_character_name = name;
  }
  if (event.event === "ready") {
    backendState = event.payload as BackendState;
    scheduleScreenContext();
  }
  if (event.event === "dialog") {
    const payload = event.payload as { text?: string; character_name?: string };
    if (!mainWindow?.isVisible() && Notification.isSupported()) {
      new Notification({
        title: payload.character_name || "here",
        body: payload.text || "",
        icon: iconPath(),
      }).show();
    }
  }
  const contents = mainWindow?.webContents;
  if (contents && isAppUrl(contents.getURL())) contents.send("backend:event", event);
}

async function chooseImages(): Promise<Attachment[]> {
  if (!mainWindow) return [];
  const choice = await dialog.showOpenDialog(mainWindow, {
    title: "选择图片",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }],
  });
  if (choice.canceled) return [];
  const attachments: Attachment[] = [];
  for (const path of choice.filePaths.slice(0, 4)) {
    const info = await stat(path);
    if (info.size > 12 * 1024 * 1024) throw new Error(`${basename(path)} 超过 12 MB。`);
    const extension = extname(path).toLowerCase();
    const mimeType = extension === ".png" ? "image/png"
      : extension === ".webp" ? "image/webp"
        : extension === ".gif" ? "image/gif" : "image/jpeg";
    attachments.push({
      name: basename(path),
      mimeType,
      dataUrl: `data:${mimeType};base64,${(await readFile(path)).toString("base64")}`,
    });
  }
  return attachments;
}

const MICROPHONE_SETTINGS_URL = "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone";

function isMicrophonePermissionError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error || "");
  return /麦克风权限|microphone permission|microphone access|microphone.*denied|not authorized/i.test(text);
}

async function offerMicrophonePermission(): Promise<void> {
  if (process.platform !== "darwin" || !mainWindow || mainWindow.isDestroyed()) return;
  const response = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    title: "需要麦克风权限",
    message: "here 需要访问麦克风才能使用语音输入。",
    detail: "请在系统设置的“隐私与安全性 > 麦克风”中允许 here，然后返回应用重试。",
    buttons: ["打开系统设置", "取消"],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response.response === 0) {
    await shell.openExternal(MICROPHONE_SETTINGS_URL).catch(() => undefined);
  }
}

/** Capture selected displays as bounded PNG attachments. The renderer never gets raw Electron sources. */
function screenCapturePermissionHint(): string {
  if (process.platform === "darwin") {
    return "请在系统设置的“隐私与安全性 > 屏幕录制”中允许 here。";
  }
  if (process.platform === "win32") {
    return "请检查 Windows 的屏幕捕获权限，并允许 here 访问屏幕内容。";
  }
  return "请检查系统的屏幕捕获权限。";
}

async function captureScreenshots(displayIds: string[] = []): Promise<Attachment[]> {
  const displays = screen.getAllDisplays();
  if (!displays.length) throw new Error("未检测到显示器。");
  const selected = displayIds.length
    ? displays.filter((display) => displayIds.includes(String(display.id)))
    : displays;
  if (!selected.length) throw new Error("同桌模式选择的显示器不可用。");
  const max = selected.reduce((size, display) => ({
    // Keep the native capture bounded; high-DPI displays are resized before leaving main.
    width: Math.max(size.width, Math.min(1920, Math.ceil(display.bounds.width * display.scaleFactor))),
    height: Math.max(size.height, Math.min(1080, Math.ceil(display.bounds.height * display.scaleFactor))),
  }), { width: 1, height: 1 });
  let sources: Electron.DesktopCapturerSource[];
  try {
    sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: max,
      fetchWindowIcons: false,
    });
  } catch (error) {
    throw new Error(`无法访问屏幕内容。${screenCapturePermissionHint()}${error instanceof Error ? ` ${error.message}` : ""}`);
  }
  const byDisplay = new Map(selected.map((display) => [String(display.id), display]));
  const attachments = sources
    .filter((source) => {
      const sourceDisplayId = source.display_id || source.id.split(":")[1] || "";
      // Some Linux/Windows Electron builds leave display_id empty. In the default
      // all-display mode, retain those sources rather than silently returning none.
      return sourceDisplayId ? byDisplay.has(sourceDisplayId) : displayIds.length === 0;
    })
    .map((source) => {
      const image = source.thumbnail;
      if (image.isEmpty()) return null;
      const size = image.getSize();
      const width = Math.min(1280, size.width);
      const resized = width < size.width
        ? image.resize({ width, height: Math.round(size.height * width / size.width), quality: "best" })
        : image;
      const png = resized.toPNG();
      return {
        name: `screen-${source.display_id || source.id}.png`,
        mimeType: "image/png",
        dataUrl: `data:image/png;base64,${png.toString("base64")}`,
      } satisfies Attachment;
    })
    .filter((attachment): attachment is Attachment => attachment !== null && attachment.dataUrl.length > 0);
  if (!attachments.length) {
    throw new Error(`无法读取屏幕内容。${screenCapturePermissionHint()}`);
  }
  return attachments;
}

function stopScreenContext(): void {
  if (screenContextTimer) clearTimeout(screenContextTimer);
  screenContextTimer = null;
}

function scheduleScreenContext(): void {
  stopScreenContext();
  const system = backendState?.config.system_config;
  if (!system?.screen_context_enabled) return;
  const intervalMs = Math.max(60, Number(system.screen_context_interval_seconds) || 300) * 1000;
  screenContextTimer = setTimeout(() => void runScreenContextCapture(intervalMs), intervalMs);
}

async function runScreenContextCapture(intervalMs: number): Promise<void> {
  if (screenContextBusy || liveSession.connected) {
    screenContextTimer = setTimeout(() => void runScreenContextCapture(intervalMs), intervalMs);
    return;
  }
  const system = backendState?.config.system_config;
  if (!system?.screen_context_enabled) return;
  screenContextBusy = true;
  try {
    const attachments = await captureScreenshots(Array.isArray(system.screen_context_display_ids)
      ? system.screen_context_display_ids.map(String) : []);
    if (liveSession.connected) return;
    await sidecar.request("observe_screen", {
      character_name: backendState?.active_character_name,
      attachments,
    }, 10 * 60_000);
    publish({
      event: "screen_context",
      payload: { state: "observed", captured_at: new Date().toISOString() },
    });
  } catch (error) {
    publish({
      event: "screen_context",
      payload: { state: "error", message: error instanceof Error ? error.message : String(error) },
    });
  } finally {
    screenContextBusy = false;
    scheduleScreenContext();
  }
}

async function chooseFiles(kind: string): Promise<string[]> {
  if (!mainWindow) return [];
  const choices: Record<string, { title: string; properties: Array<"openFile" | "openDirectory" | "multiSelections">; filters?: Electron.FileFilter[] }> = {
    background: { title: "选择背景图片", properties: ["openFile"], filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] },
    bgm: { title: "选择背景音乐", properties: ["openFile"], filters: [{ name: "Audio", extensions: ["mp3", "ogg", "wav", "m4a", "aac", "flac"] }] },
    reference: { title: "选择视觉参考图", properties: ["openFile"], filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }] },
    character_assets: { title: "选择立绘、逐帧图片或视频", properties: ["openFile", "multiSelections"], filters: [{ name: "Character assets", extensions: CHARACTER_ASSETS_EXTENSIONS }] },
    character_image: { title: "选择立绘图片", properties: ["openFile"], filters: [{ name: "Images", extensions: CHARACTER_IMAGE_EXTENSIONS }] },
    character_animation: { title: "选择动画帧或视频", properties: ["openFile", "multiSelections"], filters: [{ name: "Animation frames or video", extensions: CHARACTER_ANIMATION_EXTENSIONS }] },
    audio: { title: "选择音频", properties: ["openFile"], filters: [{ name: "Audio", extensions: ["wav", "mp3", "ogg", "m4a", "flac"] }] },
    directory: { title: "选择目录", properties: ["openDirectory"] },
  };
  const options = choices[kind];
  if (!options) throw new Error(`Unsupported file picker: ${kind}`);
  const choice = await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? [] : choice.filePaths;
}

async function saveAsset(sourcePath: string): Promise<string> {
  if (!mainWindow || !(await stat(sourcePath)).isFile()) return "";
  const choice = await dialog.showSaveDialog(mainWindow, {
    title: "保存文件",
    defaultPath: basename(sourcePath),
  });
  if (choice.canceled || !choice.filePath) return "";
  await copyFile(sourcePath, choice.filePath);
  return choice.filePath;
}

function isAppUrl(url: string): boolean {
  return isApplicationUrl(url, process.env.VITE_DEV_SERVER_URL, rendererEntry());
}

function isTrustedIpcSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  const mainFrame = mainWindow?.webContents.mainFrame;
  if (!frame || !mainFrame || event.sender !== mainWindow?.webContents) return false;
  // Only the window's main frame may use the desktop bridge; preload scripts
  // in any other frame or window stay isolated from these handlers.
  if (frame.processId !== mainFrame.processId || frame.routingId !== mainFrame.routingId) return false;
  return isAppUrl(frame.url);
}

function assertTrustedIpcSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): void {
  if (!isTrustedIpcSender(event)) throw new Error("拒绝来自非应用页面的调用。");
}

function handleIpc(
  channel: string,
  listener: (event: Electron.IpcMainInvokeEvent, ...args: any[]) => unknown,
): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrustedIpcSender(event);
    return listener(event, ...args);
  });
}

const stateMethods = new Set([
  "get_state", "save_config", "set_active_character", "create_character", "delete_character",
  "upload_character_sprites", "import_character_state_assets", "delete_character_sprite",
]);

async function desktopRequest(method: string, params: Record<string, unknown>, timeout: number) {
  const result = await sidecar.request<unknown>(method, params, timeout);
  if (method === "import_codex_pet") {
    const response = result as { state: BackendState };
    backendState = response.state;
    return { ...response, state: desktopState(response.state) };
  }
  if (!stateMethods.has(method)) return result;
  backendState = result as BackendState;
  return desktopState(backendState);
}

function registerIpc(): void {
  const clearConversationHistory = () => realtimeGateway.changeConversationHistory(async () => ({
    result: await sidecar.request("clear_history"),
  }));

  broadcast = new LiveEnd(args => runMate(app.isPackaged, args), async ({ account, elapsed }, minutes) => {
    const owner = mainWindow;
    if (!owner || owner.isDestroyed()) return false;
    const limit = (minutes ?? 0) * 66;
    const choice = await dialog.showMessageBox(owner, {
      type: "warning", buttons: ["取消", minutes ? "授权本场" : "结束直播"], defaultId: 0, cancelId: 0,
      message: minutes ? "为「" + account + "」设置 " + minutes + " 分钟直播？" : "结束「" + account + "」的抖音直播？",
      detail: "直播伴侣已推流 " + Math.floor(elapsed / 60) + " 分 " + elapsed % 60 + " 秒。" +
        (minutes ? "从实际开播开始算，主播到时可关播，最迟 " + Math.floor(limit / 60) + " 分 " + limit % 60 +
          " 秒时自动发起关播。已超时将立即执行。断开弹幕或退出直播模式后定时仍有效，请保持 here 运行。"
          : "确认后将停止公开推流并断开 here 主持。"),
    });
    return choice.response === 1 && !owner.isDestroyed() && owner === mainWindow;
  }, event => {
    if (event.ended) liveSession.disconnect();
    publish({ event: "live", payload: event });
    if (event.ended === false && mainWindow && !mainWindow.isDestroyed()) {
      void dialog.showMessageBox(mainWindow, { type: "warning", message: "请检查抖音直播伴侣", detail: event.message });
    }
  });
  handleIpc("live:end", (_event, minutes?: number) => {
    if (process.platform !== "darwin") throw new Error("请在直播伴侣中关播。");
    if (!systemPreferences.isTrustedAccessibilityClient(true)) throw new Error(permissionHint);
    return broadcast.configure(minutes);
  });
  handleIpc("live:cancel-plan", () => broadcast.cancel());
  handleIpc("live:plan", () => broadcast.state());
  handleIpc("live:played", (_event, id) => broadcast.played(id));
  handleIpc("live:connect", (_event, room) => {
    broadcast.clearResult();
    return liveSession.connect(room);
  });
  handleIpc("live:disconnect", () => liveSession.disconnect());
  handleIpc("live:stage", (_event, media) => liveSession.showStage(media, mainWindow?.getBounds()));
  handleIpc("live:reply", async (_event, turn) => {
    if (!backendState) throw new Error("后端尚未就绪");
    const plan = liveSession.connected ? broadcast.current : undefined;
    const clip = await liveSession.reply(backendState, turn, plan && {
      minutes: plan.minutes, elapsed: Math.max(0, Math.floor(Date.now() / 1000) - plan.started),
    });
    if (clip.endRequested) broadcast.requested(turn.id, plan);
    return clip;
  });
  handleIpc("live:speaking", (_event, active) => liveSession.setSpeaking(active === true));
  handleIpc("live:cancel", () => liveSession.cancel());
  handleIpc("live:stop", () => liveSession.stop());
  handleIpc("realtime:microphone", async () => {
    if (process.platform === "darwin" && !await systemPreferences.askForMediaAccess("microphone")) {
      await offerMicrophonePermission();
      throw new Error("麦克风权限未开启。请在系统设置中允许 here。");
    }
  });
  handleIpc("realtime:start", () => realtimeGateway.start(async () => {
    const state = await sidecar.request<BackendState>("get_state");
    if (state.config.system_config.voice_mode !== "realtime") throw new Error("请先切换到实时语音模式。");
    await sidecar.request("stop_asr");
    await sidecar.request("stop_chat");
    return state;
  }));
  handleIpc("realtime:stop", () => realtimeGateway.stop());
  handleIpc("state:get", async () => desktopState(await sidecar.request<BackendState>("get_state")));
  handleIpc("backend:call", async (_event, method: string, params = {}, timeoutMs = 30_000) => {
    const allowed = new Set([
      "get_state", "save_config", "set_active_character", "chat", "stop_chat", "clear_history",
      "update_memory", "generate_image", "generate_realtime_sprite", "start_asr", "stop_asr", "save_messaging", "save_storage",
      "pause_asr", "resume_asr", "live_schedule", "resolve_assets", "upload_character_sprites",
      "codex_pet_candidates", "import_codex_pet", "wechat_login_start", "wechat_login_poll",
      "wechat_status", "telegram_discover", "list_models", "dependency_status", "install_dependencies",
      "prepare_asr", "revert_history", "import_character_state_assets", "delete_character_sprite",
      "delete_character",
      "create_character",
    ]);
    if (!allowed.has(method)) throw new Error(`Backend method not allowed: ${method}`);
    if (method === "clear_history") return clearConversationHistory();
    if (["save_config", "set_active_character", "update_memory", "save_storage", "delete_character",
      "create_character", "import_codex_pet"].includes(method)) {
      await realtimeGateway.stop();
    }
    if (method === "start_asr") await realtimeGateway.stop();
    const requestParams: Record<string, unknown> = params && typeof params === "object" && !Array.isArray(params)
      ? { ...(params as Record<string, unknown>) }
      : {};
    // Only the host process may assert that macOS permission was granted.
    // Do not trust a similarly named value from the renderer.
    delete requestParams.__here_macos_microphone_authorized;
    if (method === "revert_history") {
      return realtimeGateway.changeConversationHistory(async () => {
        const { realtime_characters, ...result } = await sidecar.request<
          { realtime_characters: string[] } & Record<string, unknown>
        >(method, requestParams);
        return { result, characters: realtime_characters };
      });
    }
    if (method === "start_asr" && process.platform === "darwin") {
      const granted = await systemPreferences.askForMediaAccess("microphone");
      if (!granted) {
        await offerMicrophonePermission();
        throw new Error("麦克风权限未开启。请在系统设置中允许 here，然后返回应用重试。");
      }
      // The Python sidecar has a separate process identity on macOS. Passing
      // this private marker avoids a second TCC check that can report a false
      // denial after Electron has already received authorization.
      requestParams.__here_macos_microphone_authorized = true;
    }
    try {
      return await desktopRequest(method, requestParams, Math.min(Number(timeoutMs) || 30_000, 10 * 60_000));
    } catch (error) {
      if (method === "start_asr" && isMicrophonePermissionError(error)) {
        await offerMicrophonePermission();
      }
      throw error;
    }
  });
  handleIpc("config:save", async (_event, config: Record<string, unknown>) => {
    const system = config.system_config as Record<string, unknown> | undefined;
    if (config.api_config || config.characters || (system?.voice_mode && system.voice_mode !== backendState?.config.system_config.voice_mode)) {
      await realtimeGateway.stop();
    }
    const state = await sidecar.request<BackendState>("save_config", config, 60_000);
    backendState = state;
    refreshTrayMenu();
    scheduleScreenContext();
    return desktopState(state);
  });
  handleIpc("character:set-active", async (_event, name: string) => {
    await realtimeGateway.stop();
    const state = await sidecar.request<BackendState>("set_active_character", { name }, 60_000);
    backendState = state;
    return desktopState(state);
  });
  handleIpc("chat:send", async (_event, request) => {
    void sidecar.request("chat", {
      request_id: request.requestId,
      text: request.text,
      character_name: request.characterName,
      attachments: request.attachments,
    }, 10 * 60_000).catch((error) => publish({
      event: "chat_error",
      payload: { request_id: request.requestId, message: error.message },
    }));
  });
  handleIpc("chat:stop", () => sidecar.request("stop_chat"));
  handleIpc("images:choose", chooseImages);
  handleIpc("screenshots:capture", (_event, displayIds?: unknown) =>
    captureScreenshots(Array.isArray(displayIds) ? displayIds.map(String) : []));
  handleIpc("files:choose", (_event, kind: string) => chooseFiles(kind));
  handleIpc("path:open", async (_event, path: string) => shell.openPath(path));
  handleIpc("asset:save", (_event, sourcePath: string) => saveAsset(sourcePath));
  handleIpc("history:clear", clearConversationHistory);
  handleIpc("history:copy", async () => {
    const state = await sidecar.request<BackendState>("get_state");
    clipboard.writeText(state.history.map((item) => `${item.character_name}: ${item.text}`).join("\n"));
  });
  handleIpc("codex-pet:import", async () => {
    if (!mainWindow) return null;
    const choice = await dialog.showOpenDialog(mainWindow, {
      title: "选择 Codex Pet 目录",
      properties: ["openDirectory"],
      message: "目录中需要包含 pet.json 和 spritesheet 图片。",
    });
    if (choice.canceled || !choice.filePaths[0]) return null;
    await realtimeGateway.stop();
    return await desktopRequest("import_codex_pet", { path: choice.filePaths[0] }, 120_000);
  });
  handleIpc("local-file:url", async (_event, path: string) => {
    if (!isLocalAssetExtension(extname(path)) || !(await stat(path)).isFile()) {
      throw new Error("Unsupported local asset.");
    }
    const token = randomUUID();
    rememberLocalFile(token, path);
    return `here-local://asset/${token}`;
  });
  handleIpc("window:action", (_event, action: string) => {
    if (!mainWindow) return false;
    if (action === "minimize") mainWindow.minimize();
    if (action === "hide") mainWindow.hide();
    if (action === "close") mainWindow.close();
    if (action === "toggle-pin") {
      windowPreferences.always_on_top = !mainWindow.isAlwaysOnTop();
      mainWindow.setAlwaysOnTop(windowPreferences.always_on_top);
      scheduleWindowStatePersist();
    }
    return mainWindow.isAlwaysOnTop();
  });
  ipcMain.on("window:ignore-mouse", (event, ignore: boolean, forward = true) => {
    if (!isTrustedIpcSender(event)) return;
    mainWindow?.setIgnoreMouseEvents(Boolean(ignore), { forward: Boolean(forward) });
  });
}

app.whenReady().then(async () => {
  protocol.handle("here-local", async (request) => {
    const token = new URL(request.url).pathname.replace(/^\//, "");
    const path = resolveLocalFile(token);
    if (!path) return new Response("Not found", { status: 404 });
    const response = await net.fetch(pathToFileURL(path).toString());
    const headers = new Headers(response.headers);
    headers.set("Access-Control-Allow-Origin", "*");
    return new Response(response.body, { status: response.status, headers });
  });
  registerIpc();
  // Treat only this app's own authenticated loopback connection as a native client.
  // Packaged file:// renderers have an opaque Origin rejected by the Gateway.
  const { session } = await import("electron");
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ["ws://127.0.0.1:*/*"] }, (details, callback) => {
    const contents = mainWindow?.webContents;
    const token = contents && details.webContentsId === contents.id && isAppUrl(contents.getURL())
      ? realtimeGateway.authorizeRequest(details.url) : undefined;
    const headers = { ...details.requestHeaders };
    if (token) {
      for (const key of Object.keys(headers)) if (key.toLowerCase() === "origin") delete headers[key];
      headers.Authorization = `Bearer ${token}`;
    }
    callback({ requestHeaders: headers });
  });
  sidecar.on("event", publish);
  backendState = await sidecar.start();
  scheduleScreenContext();
  mainWindow = createWindow();
  installTray();
  app.on("activate", showWindow);
}).catch((error) => {
  console.error(error);
  dialog.showErrorBox("here 启动失败", error instanceof Error ? error.message : String(error));
  app.quit();
});

let shutdownComplete = false;
app.on("before-quit", (event) => {
  if (!isQuitting && broadcast?.active && dialog.showMessageBoxSync({
    type: "warning", message: "定时关播仍在运行，退出 here 将无法保证关播。",
    buttons: ["保持运行", "仍然退出"], defaultId: 0, cancelId: 0,
  }) !== 1) return event.preventDefault();
  isQuitting = true;
  liveSession.stop();
  stopScreenContext();
  persistWindowState();
  if (shutdownComplete) return;
  event.preventDefault();
  void realtimeGateway.stop().finally(() => {
    shutdownComplete = true;
    sidecar.stop();
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && !windowPreferences.close_to_tray) app.quit();
});
