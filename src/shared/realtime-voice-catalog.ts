export interface RealtimeVoiceOption {
  id: string;
  label: string;
}

export const DEFAULT_AUDIO_REALTIME_MODEL = "qwen-audio-3.0-realtime-plus";
export const DEFAULT_AUDIO_REALTIME_VOICE = "longanqian";

const AUDIO_VOICES: RealtimeVoiceOption[] = [
  { id: DEFAULT_AUDIO_REALTIME_VOICE, label: "Longanqian（longanqian，模型默认）" },
];

const OMNI_38_DEFAULT_VOICE = "Tina";
const OMNI_35_DEFAULT_VOICE = "Ethan";

const OMNI_38_VOICES: RealtimeVoiceOption[] = [
  { id: OMNI_38_DEFAULT_VOICE, label: "Tina（Tina，模型默认）" },
];

const OMNI_35_VOICES: RealtimeVoiceOption[] = [
  { id: OMNI_35_DEFAULT_VOICE, label: "Ethan（Ethan，模型默认）" },
];

/** The Qwen Omni Realtime family reads its voice override from its own variable. */
export function isOmniRealtimeModel(model: string): boolean {
  return /^qwen3\.[0-9]+-omni-/i.test(String(model || "").trim());
}

export function realtimeVoiceEnvName(model: string): "QWEN_OMNI_REALTIME_VOICE" | "QWEN_AUDIO_REALTIME_VOICE" {
  return isOmniRealtimeModel(model) ? "QWEN_OMNI_REALTIME_VOICE" : "QWEN_AUDIO_REALTIME_VOICE";
}

/**
 * Qwen Audio Agent exposes model defaults, but does not expose a voice-list
 * endpoint. The catalog therefore contains only the documented model default;
 * custom or cloned voice IDs are free-form and preserved as written.
 */
export function realtimeVoiceOptions(model: string, currentVoice = "", preserveUnknown = true): RealtimeVoiceOption[] {
  const id = String(model || "").trim();
  const options = id === "qwen3.8-omni-flash-realtime"
    ? OMNI_38_VOICES
    : id === "qwen3.5-omni-flash-realtime" || id === "qwen3.5-omni-plus-realtime"
      ? OMNI_35_VOICES
      : AUDIO_VOICES;
  const current = String(currentVoice || "").trim();
  if (preserveUnknown && current && !options.some((option) => option.id === current)) {
    return [{ id: current, label: `当前配置：${current}` }, ...options];
  }
  return options;
}

/**
 * Resolve the voice override that should reach the Gateway.
 *
 * An empty value deliberately leaves the provider default in place. Older
 * installations saved the Audio family default while selecting an Omni model;
 * that ID is not a valid Omni voice, so it is ignored instead of overriding
 * the Omni model default with an audio-only voice.
 */
export function realtimeVoiceOverride(model: string, currentVoice: string): string {
  const voice = String(currentVoice || "").trim();
  if (!voice) return "";
  if (isOmniRealtimeModel(model) && voice === DEFAULT_AUDIO_REALTIME_VOICE) return "";
  return voice;
}
