import type { LiveClip, LiveControl, LiveStage, LiveTurn } from "./live";
import type { RealtimeConnection } from "./realtime-types";
import type { BackendEvent, DesktopState } from "./backend-types";

export interface Attachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface HereDesktopApi {
  live: {
    connect(room: string): Promise<void>;
    disconnect(): Promise<void>;
    end(minutes?: number): Promise<void>;
    cancelPlan(): Promise<void>;
    plan(): Promise<LiveControl>;
    played(id: string): Promise<void>;
    canEnd: boolean;
    stage(media: LiveStage): Promise<void>;
    reply(turn: LiveTurn & { id: string }): Promise<LiveClip>;
    speaking(active: boolean): Promise<void>;
    cancel(): Promise<void>;
    stop(): Promise<void>;
  };
  requestMicrophone: () => Promise<void>;
  startRealtime: () => Promise<RealtimeConnection>;
  stopRealtime: () => Promise<void>;
  getState: () => Promise<DesktopState>;
  backendCall: <T>(method: string, params?: Record<string, unknown>, timeoutMs?: number) => Promise<T>;
  saveConfig: (config: Record<string, unknown>) => Promise<DesktopState>;
  setActiveCharacter: (name: string) => Promise<DesktopState>;
  sendMessage: (request: {
    requestId: string;
    text: string;
    characterName: string;
    attachments: Attachment[];
  }) => Promise<void>;
  stopMessage: () => Promise<void>;
  chooseImages: () => Promise<Attachment[]>;
  captureScreenshots: () => Promise<Attachment[]>;
  chooseFiles: (kind: "background" | "bgm" | "reference" | "character_assets" | "character_image" | "character_animation" | "audio" | "directory") => Promise<string[]>;
  openPath: (path: string) => Promise<string>;
  saveAsset: (sourcePath: string) => Promise<string>;
  clearHistory: () => Promise<[]>;
  copyHistory: () => Promise<void>;
  importCodexPet: () => Promise<unknown | null>;
  localFileUrl: (path: string) => Promise<string>;
  windowAction: (action: "minimize" | "hide" | "close" | "toggle-pin") => Promise<boolean>;
  setIgnoreMouseEvents: (ignore: boolean, forward?: boolean) => void;
  onBackendEvent: (listener: (event: BackendEvent) => void) => () => void;
}
