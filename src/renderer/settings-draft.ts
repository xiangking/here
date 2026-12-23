import type { DesktopState } from "../shared/backend-types";
import { clone } from "./dom";
import { profileMap } from "./settings-html";

export const CUSTOM_REALTIME_VOICE = "__custom__";

export function csvValues(text: string): string[] {
  return text.split(/[,，、\n]+/).map((item) => item.trim()).filter(Boolean);
}

export function characterProfileFromSettings(existing: Record<string, unknown>): Record<string, unknown> {
  const profile = clone(profileMap(existing));
  profile.identity = {
    ...profileMap(profile.identity),
    age: Math.max(18, numeric("character-profile-age", 22)),
    birthday: value("character-profile-birthday"),
    gender: value("character-profile-gender"),
    occupation: value("character-profile-occupation"),
    life_status: value("character-profile-life-status"),
    relationship_to_user: value("character-profile-relationship"),
    first_person: value("character-profile-first-person"),
    user_address: value("character-profile-user-address"),
  };
  profile.personality = {
    ...profileMap(profile.personality),
    mbti: value("character-profile-mbti") || "INFP",
    mbti_style: value("character-profile-mbti-style"),
    custom_traits: csvValues(value("character-profile-traits")),
    flaws: csvValues(value("character-profile-flaws")),
    contrast: value("character-profile-contrast"),
  };
  profile.speech = {
    ...profileMap(profile.speech),
    tone: csvValues(value("character-profile-tone")),
    reply_length: value("character-profile-reply-length"),
    catchphrases: csvValues(value("character-profile-catchphrases")),
  };
  profile.relationship = {
    ...profileMap(profile.relationship),
    stage: value("character-profile-stage"),
    trust_triggers: csvValues(value("character-profile-trust")),
    sadness_triggers: csvValues(value("character-profile-sadness")),
  };
  profile.preferences = {
    ...profileMap(profile.preferences),
    likes: csvValues(value("character-profile-likes")),
    dislikes: csvValues(value("character-profile-dislikes")),
    hobbies: csvValues(value("character-profile-hobbies")),
  };
  profile.boundaries = {
    ...profileMap(profile.boundaries),
    adult: true,
    intimacy_level: value("character-profile-boundary"),
    notes: value("character-profile-boundary-notes"),
  };
  return profile;
}

export function value(id: string): string {
  return (document.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${id}`)?.value || "").trim();
}
export function checked(id: string): boolean {
  return Boolean(document.querySelector<HTMLInputElement>(`#${id}`)?.checked);
}
export function numeric(id: string, fallback: number): number {
  const parsed = Number(value(id));
  return Number.isFinite(parsed) ? parsed : fallback;
}
export function parseJson<T>(id: string, fallback: T): T {
  const raw = value(id);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; }
  catch { throw new Error(`${document.querySelector(`label:has(#${id}) span`)?.textContent || id} 不是有效 JSON。`); }
}

function collectSchema(
  state: DesktopState,
  kind: "tts" | "asr" | "t2i",
  provider: string,
  existing: Record<string, unknown>,
  idPrefix: string = kind,
): Record<string, unknown> {
  const output = { ...existing };
  const schema = state.adapter_schemas[kind]?.[provider] || {};
  for (const [key, config] of Object.entries(schema)) {
    const element = document.querySelector<HTMLInputElement | HTMLSelectElement>(`#extra-${idPrefix}-${CSS.escape(key)}`);
    if (!element) continue;
    const type = String((config as Record<string, unknown>).type || "str");
    output[key] = element instanceof HTMLInputElement && element.type === "checkbox"
      ? element.checked
      : ["int", "float", "number"].includes(type) ? Number(element.value) : element.value;
  }
  return output;
}

export function settingsDraft(state: DesktopState, memorySnapshot: DesktopState["memory"]) {
  const apiConfig = clone(state.config.api_config);
  const system = clone(state.config.system_config);
  const characters = clone(state.config.characters);
  const originalCharacterName = state.active_character_name;
  apiConfig.realtime_api_key = value("voice-realtime-key");
  apiConfig.realtime_model = value("voice-realtime-model");
  const voiceChoice = value("voice-realtime-voice");
  apiConfig.realtime_voice = voiceChoice === CUSTOM_REALTIME_VOICE ? value("voice-realtime-custom-voice") : voiceChoice;
  apiConfig.realtime_base_url = value("voice-realtime-url");
  system.voice_mode = value("voice-mode") === "realtime" ? "realtime" : "classic";
  apiConfig.agent_backend = value("agent-backend");
  apiConfig.internal_agent_provider = value("agent-provider");
  apiConfig.internal_agent_model = value("agent-model");
  apiConfig.internal_agent_base_url = value("agent-base-url");
  apiConfig.internal_agent_api_key = value("agent-api-key");
  apiConfig.hermes_streaming = checked("agent-stream");
  apiConfig.hermes_use_internal_memory = checked("agent-memory");
  apiConfig.tts_provider = value("voice-tts-provider");
  apiConfig.tts_speed = numeric("voice-tts-speed", apiConfig.tts_speed);
  apiConfig.tts_split_enabled = checked("voice-split");
  apiConfig.tts_max_sentence_length = numeric("voice-split-length", apiConfig.tts_max_sentence_length);
  apiConfig.t2i_provider = value("image-provider");
  if (apiConfig.t2i_provider === "image-api" && value("image-api-url")) {
    apiConfig.t2i_api_url = value("image-api-url");
  }
  const selfieProviderSelection = value("image-selfie-provider");
  const selfieProvider = selfieProviderSelection || apiConfig.t2i_provider || "image-api";
  apiConfig.selfie_provider = selfieProviderSelection;
  apiConfig.selfie_extra_configs = parseJson("image-selfie-extra", {});
  apiConfig.selfie_extra_configs.width = numeric("image-selfie-width", Number(apiConfig.selfie_extra_configs.width) || 1024);
  apiConfig.selfie_extra_configs.height = numeric("image-selfie-height", Number(apiConfig.selfie_extra_configs.height) || 1024);
  apiConfig.tts_extra_configs[apiConfig.tts_provider] = collectSchema(state,"tts", apiConfig.tts_provider, apiConfig.tts_extra_configs[apiConfig.tts_provider] || {});
  system.asr_provider = value("voice-asr-provider").replaceAll("_", "-");
  apiConfig.asr_extra_configs[value("voice-asr-provider")] = collectSchema(state,"asr", value("voice-asr-provider"), apiConfig.asr_extra_configs[value("voice-asr-provider")] || {});
  apiConfig.t2i_extra_configs[apiConfig.t2i_provider] = collectSchema(state,"t2i", apiConfig.t2i_provider, apiConfig.t2i_extra_configs[apiConfig.t2i_provider] || {});
  if (selfieProvider !== apiConfig.t2i_provider) {
    apiConfig.t2i_extra_configs[selfieProvider] = collectSchema(state,
      "t2i",
      selfieProvider,
      apiConfig.t2i_extra_configs[selfieProvider] || {},
      "selfie-t2i",
    );
  }
  if (apiConfig.t2i_provider === "image-api") {
    apiConfig.t2i_extra_configs["image-api"] = {
      ...apiConfig.t2i_extra_configs["image-api"],
      api_url: apiConfig.t2i_api_url,
    };
  }

  system.ui_language = value("general-language");
  system.base_font_size_px = numeric("general-font-size", system.base_font_size_px);
  system.dialog_box_width_pct = numeric("general-dialog-width", system.dialog_box_width_pct);
  system.dialog_box_height_pct = numeric("general-dialog-height", system.dialog_box_height_pct);
  system.dialog_box_collapsed = !checked("general-dialog");
  system.process_hint_collapsed = !checked("general-process");
  system.input_bar_collapsed = !checked("general-input");
  system.background_path = value("general-background");
  system.bgm_path = value("general-bgm");
  system.music_volumn = numeric("general-volume", system.music_volumn);
  system.theme_color = value("general-theme");
  system.chat_ui_theme_path = value("general-chat-theme-path");
  system.voice_language = value("voice-language");
  system.asr_language = value("voice-asr-language");
  system.asr_whisper_model_size = value("voice-whisper-model");
  system.asr_whisper_device = value("voice-whisper-device");
  system.asr_whisper_compute_type = value("voice-whisper-compute");
  system.sprite_realtime_enabled = checked("image-realtime");
  system.sprite_realtime_prompt_template = value("image-realtime-template");
  system.sprite_realtime_cache_dir = value("image-cache-dir");
  system.proactive_contact_enabled = checked("proactive-enabled");
  system.screen_context_enabled = checked("screen-context-enabled");
  system.screen_context_interval_seconds = numeric("screen-context-interval", Number(system.screen_context_interval_seconds) || 300);
  system.screen_context_display_ids = csvValues(value("screen-context-display-ids"));
  system.proactive_photo_enabled = checked("proactive-photo");
  system.proactive_photo_daily_limit = numeric("proactive-photo-limit", system.proactive_photo_daily_limit);
  system.external_delivery_enabled = checked("proactive-external");
  system.external_delivery_requires_confirmation = checked("proactive-confirm");
  system.external_delivery_audio_enabled = checked("proactive-audio");
  system.external_delivery_channel = value("proactive-channel");
  system.external_delivery_daily_limit = numeric("proactive-limit", system.external_delivery_daily_limit);
  system.external_delivery_quiet_hours = value("proactive-quiet");
  system.chat_delivery_channel = value("proactive-chat-channel");
  system.active_character_name = state.active_character_name;

  const index = characters.findIndex((item) => item.name === state.active_character_name);
  if (index >= 0 && document.querySelector("#character-name")) {
    characters[index] = {
      ...characters[index],
      name: value("character-name"),
      color: value("character-color"),
      sprite_prefix: value("character-prefix"),
      sprite_scale: numeric("character-scale", characters[index].sprite_scale),
      speech_speed: numeric("character-speed", characters[index].speech_speed),
      speech_volume: numeric("character-volume", characters[index].speech_volume),
      visual_reference_image: value("character-reference"),
      visual_identity: value("character-visual"),
      character_setting: value("character-setting"),
      emotion_tags: value("character-emotions"),
      character_profile: document.querySelector("#character-profile-age")
        ? characterProfileFromSettings(characters[index].character_profile)
        : parseJson("character-profile", characters[index].character_profile),
      pronunciation_map: parseJson("character-pronunciation", characters[index].pronunciation_map),
    };
    if (state.active_character_name !== characters[index].name) system.active_character_name = characters[index].name;
  }

  const messaging: Record<string, Record<string, unknown>> = clone(state.messaging || {});
  for (const platform of ["telegram", "discord", "wechat", "feishu", "whatsapp"]) {
    const current = messaging[platform] || {};
    current.enabled = checked(`platform-${platform}-enabled`);
    document.querySelectorAll<HTMLInputElement>(`[id^='platform-${platform}-']:not([type='checkbox'])`).forEach((input) => {
      current[input.id.slice(`platform-${platform}-`.length)] = input.value;
    });
    if (platform === "wechat") current.require_context_token = checked("platform-wechat-require_context_token");
    messaging[platform] = current;
  }

  const pinChanged = checked("general-pin") !== state.window.always_on_top;
  const memory_edits = [];
  for (const kind of ["character", "user"] as const) {
    const field = document.querySelector<HTMLTextAreaElement>("#memory-" + kind)!;
    if (field.value === field.defaultValue) continue;
    const entries = field.value.split(/\n---\n/).map(item => item.trim()).filter(Boolean);
    memory_edits.push({ character_name: originalCharacterName, kind, entries, expected_entries: memorySnapshot[kind] });
  }
  return {
    pinChanged,
    config: {
      api_config: apiConfig, system_config: system, characters, messaging, memory_edits,
      storage: {
        character_memory_dir: value("storage-memory"),
        character_assets_dir: value("storage-assets"),
        copy_memory: checked("storage-copy-memory"),
        copy_assets: checked("storage-copy-assets"),
      },
    },
  };
}
