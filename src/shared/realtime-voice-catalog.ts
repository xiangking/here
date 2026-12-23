export interface RealtimeVoiceOption {
  id: string;
  label: string;
}

export const DEFAULT_AUDIO_REALTIME_MODEL = "qwen-audio-3.1-realtime-plus";
export const AUDIO_31_VOICE = "longanqian_v3.1";
export const DEFAULT_AUDIO_REALTIME_VOICE = "longanqian";
export const OMNI_WORKSPACE_MODEL = "qwen3.8-omni-flash-realtime";
export const OMNI_WORKSPACE_URL_HINT = "wss://<WorkspaceId>.cn-beijing.maas.aliyuncs.com/api-ws/v1/realtime";

const AUDIO_31_VOICES = [{ id: AUDIO_31_VOICE, label: "Longanqian（longanqian_v3.1，模型默认）" }];

const AUDIO_VOICES: RealtimeVoiceOption[] = [
  { id: DEFAULT_AUDIO_REALTIME_VOICE, label: "Longanqian（longanqian，模型默认）" },
];

const OMNI_38_DEFAULT_VOICE = "Tina";
const OMNI_35_DEFAULT_VOICE = "Ethan";

// Model compatibility follows the Omni table, not the LiveTranslate table:
// https://help.aliyun.com/zh/model-studio/omni-voice-list
const COMMON_OMNI_VOICES: RealtimeVoiceOption[] = [
  { id: "Cindy", label: "林欣宜（Cindy）" },
  { id: "Raymond", label: "林川野（Raymond）" },
  { id: "Ryan", label: "甜茶（Ryan）" },
  { id: "Mia", label: "舒然（Mia）" },
  { id: "Serena", label: "苏瑶（Serena）" },
  { id: "Jennifer", label: "詹妮弗（Jennifer）" },
  { id: "Sunny", label: "四川 · 晴儿（Sunny）" },
  { id: "Rocky", label: "粤语 · 阿强（Rocky）" },
];

const OMNI_38_VOICES: RealtimeVoiceOption[] = [
  { id: OMNI_38_DEFAULT_VOICE, label: "甜甜（Tina）" },
  ...COMMON_OMNI_VOICES,
];

const OMNI_35_VOICES: RealtimeVoiceOption[] = [
  { id: OMNI_35_DEFAULT_VOICE, label: "晨煦（Ethan）" },
  ...OMNI_38_VOICES,
];

/** Omni has its own voice catalog and defaults. */
export function isOmniRealtimeModel(model: string): boolean {
  return /^qwen3\.[0-9]+-omni-/i.test(String(model || "").trim());
}

/**
 * Qwen Audio Agent exposes model defaults, but does not expose a voice-list
 * endpoint. Use documented model-compatible voices and preserve custom IDs.
 */
export function realtimeVoiceOptions(model: string, currentVoice = "", preserveUnknown = true): RealtimeVoiceOption[] {
  const id = String(model || "").trim();
  const options = id === OMNI_WORKSPACE_MODEL
    ? OMNI_38_VOICES
    : id === "qwen3.5-omni-flash-realtime" || id === "qwen3.5-omni-plus-realtime"
      ? OMNI_35_VOICES
      : id.startsWith("qwen-audio-3.1-") ? AUDIO_31_VOICES : AUDIO_VOICES;
  const current = String(currentVoice || "").trim();
  if (preserveUnknown && current && !options.some((option) => option.id === current)) {
    return [{ id: current, label: `当前配置：${current}` }, ...options];
  }
  return options;
}

/**
 * Resolve the voice override that should reach the Gateway.
 *
 * Use the provider default if an audio-only voice is selected for Omni.
 */
export function realtimeVoiceOverride(model: string, currentVoice: string): string {
  const voice = String(currentVoice || "").trim();
  if (!voice) return "";
  if (voice === DEFAULT_AUDIO_REALTIME_VOICE || voice === AUDIO_31_VOICE) {
    if (isOmniRealtimeModel(model)) return "";
    return model.startsWith("qwen-audio-3.1-") ? AUDIO_31_VOICE : DEFAULT_AUDIO_REALTIME_VOICE;
  }
  return voice;
}
