import { describe, expect, it } from "vitest";
import {
  DEFAULT_AUDIO_REALTIME_VOICE,
  isOmniRealtimeModel,
  realtimeVoiceEnvName,
  realtimeVoiceOptions,
  realtimeVoiceOverride,
} from "../src/shared/realtime-voice-catalog";

describe("realtime voice catalog", () => {
  it("uses the audio model default voice", () => {
    expect(realtimeVoiceOptions("qwen-audio-3.0-realtime-plus")).toEqual([
      { id: "longanqian", label: "Longanqian（longanqian，模型默认）" },
    ]);
  });

  it("switches to the model default when the current voice is unavailable", () => {
    expect(realtimeVoiceOptions("qwen3.5-omni-flash-realtime", "longanqian", false)[0]?.id).toBe("Ethan");
    expect(realtimeVoiceOptions("qwen3.8-omni-flash-realtime", "longanqian", false)[0]?.id).toBe("Tina");
  });

  it("offers compatible Omni voices without borrowing them for Qwen Audio", () => {
    expect(realtimeVoiceOptions("qwen3.8-omni-flash-realtime").map(option => option.id)).toContain("Mia");
    expect(realtimeVoiceOptions("qwen3.8-omni-flash-realtime").map(option => option.id)).not.toContain("Ethan");
    expect(realtimeVoiceOptions("qwen3.5-omni-plus-realtime").map(option => option.id)).toContain("Ethan");
    expect(realtimeVoiceOptions("qwen-audio-3.0-realtime-plus").map(option => option.id)).not.toContain("Mia");
  });

  it("keeps an existing custom voice visible on first load", () => {
    expect(realtimeVoiceOptions("qwen-audio-3.0-realtime-plus", "my-cloned-voice")[0]).toEqual({
      id: "my-cloned-voice",
      label: "当前配置：my-cloned-voice",
    });
  });

  it("routes the voice override to the variable the selected model reads", () => {
    expect(realtimeVoiceEnvName("qwen-audio-3.0-realtime-plus")).toBe("QWEN_AUDIO_REALTIME_VOICE");
    expect(realtimeVoiceEnvName("qwen-audio-3.0-realtime-flash")).toBe("QWEN_AUDIO_REALTIME_VOICE");
    expect(realtimeVoiceEnvName("qwen3.8-omni-flash-realtime")).toBe("QWEN_OMNI_REALTIME_VOICE");
    expect(realtimeVoiceEnvName("qwen3.5-omni-plus-realtime")).toBe("QWEN_OMNI_REALTIME_VOICE");
    expect(isOmniRealtimeModel("qwen3.5-omni-flash-realtime")).toBe(true);
    expect(isOmniRealtimeModel("qwen-audio-3.0-realtime-plus")).toBe(false);
  });

  it("forwards custom voices and leaves empty values to the provider default", () => {
    expect(realtimeVoiceOverride("qwen3.8-omni-flash-realtime", "my-clone")).toBe("my-clone");
    expect(realtimeVoiceOverride("qwen3.8-omni-flash-realtime", "  ")).toBe("");
    expect(realtimeVoiceOverride("qwen-audio-3.0-realtime-plus", DEFAULT_AUDIO_REALTIME_VOICE)).toBe(DEFAULT_AUDIO_REALTIME_VOICE);
  });

  it("does not force the audio-family default onto an Omni model", () => {
    expect(realtimeVoiceOverride("qwen3.5-omni-flash-realtime", DEFAULT_AUDIO_REALTIME_VOICE)).toBe("");
  });
});
