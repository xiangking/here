import { app, BrowserWindow, screen } from "electron";
import { join } from "node:path";
import type { BackendState } from "../shared/backend-types";
import type { LiveEvent, LiveStage, LiveTurn } from "../shared/live";
import { liveStageSize } from "./live-size";
import { LiveRoom } from "./live-room";
import { LiveVoice, type LiveTiming } from "./live-voice";

export class LiveSession {
  private room?: LiveRoom;
  private stage?: BrowserWindow;
  private readonly voice = new LiveVoice();
  private speaking = false;

  constructor(private readonly emit: (event: LiveEvent) => void) {}

  get connected() { return Boolean(this.room); }

  async connect(id: string) {
    this.disconnect();
    const room = this.room = new LiveRoom(event => {
      if (this.room !== room) return;
      if (event.kind === "status" && ["failed", "invalid"].includes(event.status)) this.disconnect();
      this.emit(event);
    });
    try {
      const resources = app.isPackaged ? join(process.resourcesPath, "live")
        : join(__dirname, "../../dist/live", process.platform + "-" + process.arch);
      room.connect(id, resources);
    } catch (error) {
      if (this.room !== room) return;
      this.disconnect();
      throw error;
    }
  }

  disconnect() {
    this.cancel();
    this.room?.stop();
    this.room = undefined;
  }

  reply(state: BackendState, turn: LiveTurn & { id: string }, timing?: LiveTiming) {
    return this.voice.reply(state, turn, pcm => {
      this.emit({ kind: "frame", id: turn.id, pcm });
    }, timing);
  }

  setSpeaking(active: boolean) {
    this.speaking = active;
    this.stage?.webContents.send("stage:speaking", active);
  }

  cancel() {
    this.voice.close();
    this.setSpeaking(false);
  }

  async showStage(media: LiveStage, desk?: Electron.Rectangle) {
    if (this.stage) return this.stage.show();
    if (!/^here-local:\/\/asset\//.test(media.src)) throw new Error("请先设置角色立绘或视频");
    const display = desk ? screen.getDisplayMatching(desk) : screen.getPrimaryDisplay();
    const area = display.workArea;
    const { width, height } = liveStageSize(area, display.scaleFactor);
    const stage = this.stage = new BrowserWindow({
      width, height, minWidth: 225, minHeight: 400, frame: false, show: false,
      title: "here · 直播画面", backgroundColor: "#201f28",
      webPreferences: { preload: join(__dirname, "../preload/live-stage.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    stage.setAspectRatio(9 / 16);
    if (desk) {
      const x = desk.x + desk.width + 12;
      const y = Math.max(area.y, Math.min(desk.y, area.y + area.height - height));
      stage.setPosition(x + width <= area.x + area.width ? x : Math.max(area.x, desk.x - width - 12), y);
    }
    stage.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    stage.webContents.on("will-navigate", event => event.preventDefault());
    stage.on("closed", () => { if (this.stage === stage) this.stage = undefined; });
    try {
      if (process.env.VITE_DEV_SERVER_URL) await stage.loadURL(new URL("/live-stage.html", process.env.VITE_DEV_SERVER_URL).href);
      else await stage.loadFile(join(__dirname, "../../dist/renderer/live-stage.html"));
      if (this.stage !== stage) return;
      stage.webContents.send("stage:setup", media);
      stage.webContents.send("stage:speaking", this.speaking);
      stage.showInactive();
    } catch (error) {
      if (!stage.isDestroyed()) stage.destroy();
      throw error;
    }
  }

  stop() {
    this.disconnect();
    this.stage?.destroy();
  }
}
